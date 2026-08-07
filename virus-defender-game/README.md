# Virus Defender

Virus Defender is a single-player COVID-19-themed browser game. Its frontend files sit beside the main website files for GitHub Pages, while this folder contains the separate Render backend.

## Included features

- Responsive menu and game screens
- Player name entry
- Canvas-based game with increasing difficulty
- Combo scoring and three lives
- Mask and vaccine power-ups
- Node.js and Express server
- Server-side score validation
- Top-ten leaderboard
- Scores saved permanently in PostgreSQL

## Project structure

```text
ICT-project/
├── game-menu.html        # Game menu and leaderboard
├── game.html             # Canvas game
├── style.css             # One stylesheet for the website and game
├── game-config.js        # Public Render API address
├── game-menu.js
├── game.js
├── build-static.js       # Builds only safe static files for Render
├── render.yaml           # Repository-root Render Blueprint
└── virus-defender-game/
    ├── package.json
    ├── package-lock.json
    └── server.js         # PostgreSQL score API
```

## Run everything locally

1. Open a terminal in this folder.
2. Install the dependencies:

   ```bash
   npm install
   ```

3. Set `DATABASE_URL` to a PostgreSQL connection string. For example:

   ```bash
   export DATABASE_URL="postgresql://user:password@localhost:5432/virus_defender"
   ```

4. Start the server:

   ```bash
   npm start
   ```

5. Serve the main project folder with a static development server and open `game-menu.html`. Put `http://127.0.0.1:5500` in `game-config.js` only if your API uses that address.

## Host the frontend on GitHub Pages

1. Push the main project files to the repository used by GitHub Pages.
2. Deploy the Node server first by following the next section.
3. Open `game-config.js` and enter the deployed server URL:

```javascript
window.VIRUS_DEFENDER_API_URL = "https://your-server.example.com";
```

4. Commit and push that change. All frontend links are relative, so the game works under a GitHub Pages repository path such as `username.github.io/virus-defender/`.

## Deploy the Node.js server and PostgreSQL on Render

The repository-root `render.yaml` creates the static site and isolated API, then securely asks for the existing database URL:

1. Push the entire project repository to GitHub.
2. In Render, select **New > Blueprint** and connect the repository.
3. Render reads `render.yaml` and creates `virus-defender-site` and `virus-defender-api`.
4. When Render asks for `DATABASE_URL`, paste the existing database's rotated **internal URL**. Render stores it as a private environment variable, not in GitHub.
5. `ALLOWED_ORIGINS` is already configured for `https://parshwa282011.github.io` and the Render static site.
6. Make sure the web service and database use the same Render region.
7. Deploy the Blueprint.

The database password never belongs in `render.yaml`, `game-config.js`, or any committed file.

If you create the resources manually instead, configure the web service with:

- Build command: `npm install`
- Start command: `npm start`
- `DATABASE_URL`: the Render database's **internal URL**
- `ALLOWED_ORIGINS`: your exact GitHub Pages origin

You can allow more than one frontend by separating origins with commas:

```text
https://username.github.io,http://127.0.0.1:5500
```

The server uses Render's `PORT` environment variable automatically. It creates the `scores` table and leaderboard index the first time it connects. SQL parameters are used when inserting player data.

Render's free PostgreSQL databases currently expire after 30 days. A paid Render database or another PostgreSQL provider is required if you need the leaderboard to remain online longer.

## API

- `GET /api/leaderboard` returns the ten highest scores.
- `POST /api/game/start` creates a short-lived, one-use game session.
- `POST /api/scores` accepts a score with the session ID and secret token.

The server rejects missing, expired, reused and impossible game sessions. PostgreSQL keeps the latest 500 valid scores, and the menu displays the highest ten.
