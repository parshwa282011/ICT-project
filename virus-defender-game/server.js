const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 3000;
const databaseUrl = process.env.DATABASE_URL;
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  "http://localhost:3000,http://127.0.0.1:5500,https://parshwa282011.github.io"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!databaseUrl) {
  console.error(
    "DATABASE_URL is required. Add your Render Postgres internal URL.",
  );
  process.exit(1);
}

const database = new Pool({
  connectionString: databaseUrl,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

app.set("trust proxy", 1);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("This website is not allowed to use the score API."));
    },
    methods: ["GET", "POST"],
  }),
);
app.use(helmet());
app.use(express.json({ limit: "10kb" }));

const gameStartLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many games started. Please wait a few minutes." },
});

const scoreLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many score submissions. Please wait a few minutes." },
});

app.get("/", (request, response) => {
  response.json({ message: "Virus Defender score API is online." });
});

async function initializeDatabase() {
  await database.query(`
    CREATE TABLE IF NOT EXISTS scores (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(18) NOT NULL,
      score INTEGER NOT NULL CHECK (score >= 0 AND score <= 1000000),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await database.query(`
    CREATE TABLE IF NOT EXISTS game_sessions (
      id UUID PRIMARY KEY,
      token_hash CHAR(64) NOT NULL,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      used_at TIMESTAMPTZ
    )
  `);

  await database.query(`
    CREATE INDEX IF NOT EXISTS scores_leaderboard_index
    ON scores (score DESC, created_at ASC)
  `);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function cleanName(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .slice(0, 18);
}

app.get("/api/leaderboard", async (request, response, next) => {
  try {
    const result = await database.query(`
      SELECT id::text, name, score, created_at AS date
      FROM scores
      ORDER BY score DESC, created_at ASC
      LIMIT 10
    `);

    response.json({ scores: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/api/game/start",
  gameStartLimiter,
  async (request, response, next) => {
    try {
      const id = crypto.randomUUID();
      const token = crypto.randomBytes(32).toString("hex");

      await database.query(
        "INSERT INTO game_sessions (id, token_hash) VALUES ($1, $2)",
        [id, hashToken(token)],
      );

      response.status(201).json({ sessionId: id, sessionToken: token });
    } catch (error) {
      next(error);
    }
  },
);

app.post("/api/scores", scoreLimiter, async (request, response, next) => {
  let client;

  try {
    client = await database.connect();
    const name = cleanName(request.body.name);
    const score = Number(request.body.score);
    const sessionId = request.body.sessionId;
    const sessionToken = request.body.sessionToken;

    if (!name) {
      return response.status(400).json({ error: "Please enter a valid name." });
    }

    if (!Number.isInteger(score) || score < 0 || score > 1000000) {
      return response.status(400).json({ error: "That score is not valid." });
    }

    if (
      typeof sessionId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(sessionId) ||
      typeof sessionToken !== "string" ||
      !/^[0-9a-f]{64}$/i.test(sessionToken)
    ) {
      return response
        .status(400)
        .json({ error: "A valid game session is required." });
    }

    await client.query("BEGIN");

    const sessionResult = await client.query(
      `
        SELECT token_hash, started_at, used_at,
               EXTRACT(EPOCH FROM (NOW() - started_at)) AS elapsed_seconds
        FROM game_sessions
        WHERE id = $1
        FOR UPDATE
      `,
      [sessionId],
    );

    if (sessionResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Game session not found." });
    }

    const session = sessionResult.rows[0];
    const suppliedHash = Buffer.from(hashToken(sessionToken), "hex");
    const storedHash = Buffer.from(session.token_hash, "hex");
    const tokenMatches =
      suppliedHash.length === storedHash.length &&
      crypto.timingSafeEqual(suppliedHash, storedHash);
    const elapsedSeconds = Number(session.elapsed_seconds);
    const maximumPossibleScore = Math.ceil(elapsedSeconds / 0.35) * 80 + 500;

    if (!tokenMatches || session.used_at) {
      await client.query("ROLLBACK");
      return response
        .status(403)
        .json({ error: "This game session is not valid." });
    }

    if (
      elapsedSeconds < 2 ||
      elapsedSeconds > 90 ||
      score > maximumPossibleScore
    ) {
      await client.query("ROLLBACK");
      return response
        .status(422)
        .json({ error: "The submitted score is not possible." });
    }

    const result = await client.query(
      `
        INSERT INTO scores (name, score)
        VALUES ($1, $2)
        RETURNING id::text, name, score, created_at AS date
      `,
      [name, score],
    );

    const entry = result.rows[0];

    await client.query(
      "UPDATE game_sessions SET used_at = NOW() WHERE id = $1",
      [sessionId],
    );

    await client.query(`
      DELETE FROM scores
      WHERE id NOT IN (
        SELECT id
        FROM scores
        ORDER BY created_at DESC
        LIMIT 500
      )
    `);

    await client.query(`
      DELETE FROM game_sessions
      WHERE started_at < NOW() - INTERVAL '1 day'
    `);

    await client.query("COMMIT");

    response.status(201).json({ message: "Score saved.", entry });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }
    next(error);
  } finally {
    if (client) {
      client.release();
    }
  }
});

app.use((error, request, response, next) => {
  if (error.message === "This website is not allowed to use the score API.") {
    return response.status(403).json({ error: error.message });
  }

  console.error(error);
  response
    .status(500)
    .json({ error: "The server could not complete that request." });
});

async function startServer() {
  try {
    await initializeDatabase();
    app.listen(port, () => {
      console.log(`Virus Defender is running on port ${port}`);
    });
  } catch (error) {
    console.error("Could not connect to PostgreSQL:", error.message);
    await database.end();
    process.exit(1);
  }
}

startServer();
