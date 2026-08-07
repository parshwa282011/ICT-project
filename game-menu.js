const playForm = document.querySelector("#playForm");
const playerNameInput = document.querySelector("#playerName");
const nameError = document.querySelector("#nameError");
const leaderboard = document.querySelector("#leaderboard");
const serverMessage = document.querySelector("#serverMessage");
const refreshButton = document.querySelector("#refreshScores");
const modal = document.querySelector("#instructionsModal");
const openInstructions = document.querySelector("#openInstructions");
const closeInstructions = document.querySelector("#closeInstructions");
const understoodButton = document.querySelector("#understoodButton");
const apiUrl = (window.VIRUS_DEFENDER_API_URL || "").replace(/\/$/, "");

function escapeText(value) {
  const container = document.createElement("span");
  container.textContent = value;
  return container.innerHTML;
}

async function loadLeaderboard() {
  leaderboard.innerHTML = '<li class="loading-row">Loading scores...</li>';
  serverMessage.textContent = "";

  try {
    const response = await fetch(`${apiUrl}/api/leaderboard`);

    if (!response.ok) {
      throw new Error("Leaderboard request failed.");
    }

    const data = await response.json();

    if (data.scores.length === 0) {
      leaderboard.innerHTML =
        '<li class="empty-row">No scores yet. Be the first!</li>';
      return;
    }

    leaderboard.innerHTML = data.scores
      .map(
        (entry, index) => `
          <li>
            <span class="rank">${index + 1}</span>
            <span class="player-name">${escapeText(entry.name)}</span>
            <span class="player-score">${entry.score.toLocaleString()}</span>
          </li>
        `,
      )
      .join("");
  } catch (error) {
    leaderboard.innerHTML =
      '<li class="empty-row">Leaderboard unavailable</li>';
    serverMessage.textContent = "Make sure the Node.js server is running.";
  }
}

function setModal(open) {
  modal.classList.toggle("open", open);
  modal.setAttribute("aria-hidden", String(!open));
}

playForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const playerName = playerNameInput.value
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .slice(0, 18);

  if (playerName.length < 2) {
    nameError.textContent = "Please enter at least two letters or numbers.";
    playerNameInput.focus();
    return;
  }

  sessionStorage.setItem("virusDefenderName", playerName);
  window.location.href = "game.html";
});

playerNameInput.addEventListener("input", () => {
  nameError.textContent = "";
});

openInstructions.addEventListener("click", () => setModal(true));
closeInstructions.addEventListener("click", () => setModal(false));
understoodButton.addEventListener("click", () => setModal(false));
refreshButton.addEventListener("click", loadLeaderboard);
modal.addEventListener("click", (event) => {
  if (event.target === modal) {
    setModal(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setModal(false);
  }
});

const savedName = sessionStorage.getItem("virusDefenderName");

if (savedName) {
  playerNameInput.value = savedName;
}

loadLeaderboard();
