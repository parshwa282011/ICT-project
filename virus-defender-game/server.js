const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 3000;
const databaseUrl = process.env.DATABASE_URL;
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:5500"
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
app.use(express.json({ limit: "10kb" }));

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
    CREATE INDEX IF NOT EXISTS scores_leaderboard_index
    ON scores (score DESC, created_at ASC)
  `);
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

app.post("/api/scores", async (request, response, next) => {
  try {
    const name = cleanName(request.body.name);
    const score = Number(request.body.score);

    if (!name) {
      return response.status(400).json({ error: "Please enter a valid name." });
    }

    if (!Number.isInteger(score) || score < 0 || score > 1000000) {
      return response.status(400).json({ error: "That score is not valid." });
    }

    const result = await database.query(
      `
        INSERT INTO scores (name, score)
        VALUES ($1, $2)
        RETURNING id::text, name, score, created_at AS date
      `,
      [name, score],
    );

    const entry = result.rows[0];

    await database.query(`
      DELETE FROM scores
      WHERE id NOT IN (
        SELECT id
        FROM scores
        ORDER BY created_at DESC
        LIMIT 500
      )
    `);

    response.status(201).json({ message: "Score saved.", entry });
  } catch (error) {
    next(error);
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
