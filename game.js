const canvas = document.querySelector("#gameCanvas");
const context = canvas.getContext("2d");
const playerLabel = document.querySelector("#playerLabel");
const scoreLabel = document.querySelector("#scoreLabel");
const comboLabel = document.querySelector("#comboLabel");
const timeLabel = document.querySelector("#timeLabel");
const livesLabel = document.querySelector("#livesLabel");
const startOverlay = document.querySelector("#startOverlay");
const startButton = document.querySelector("#startButton");
const quitButton = document.querySelector("#quitButton");
const powerMessage = document.querySelector("#powerMessage");
const gameOverModal = document.querySelector("#gameOverModal");
const finalScore = document.querySelector("#finalScore");
const saveStatus = document.querySelector("#saveStatus");
const playAgainButton = document.querySelector("#playAgainButton");

const playerName = sessionStorage.getItem("virusDefenderName") || "Defender";
const apiUrl = (window.VIRUS_DEFENDER_API_URL || "").replace(/\/$/, "");
const gameLength = 60;
let width = 0;
let height = 0;
let score = 0;
let lives = 3;
let combo = 1;
let remainingTime = gameLength;
let entities = [];
let particles = [];
let gameRunning = false;
let lastFrameTime = 0;
let spawnTimer = 0;
let secondTimer = 0;
let slowUntil = 0;
let messageTimer;
let serverSession = null;

playerLabel.textContent = playerName;

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = bounds.width;
  height = bounds.height;
  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function updateLabels() {
  scoreLabel.textContent = score.toLocaleString();
  comboLabel.textContent = `x${combo}`;
  timeLabel.textContent = remainingTime;
  livesLabel.textContent =
    `${"♥ ".repeat(lives)}${"♡ ".repeat(3 - lives)}`.trim();
}

function randomEdgePosition() {
  const edge = Math.floor(Math.random() * 4);
  const margin = 35;

  if (edge === 0) return { x: Math.random() * width, y: -margin };
  if (edge === 1) return { x: width + margin, y: Math.random() * height };
  if (edge === 2) return { x: Math.random() * width, y: height + margin };
  return { x: -margin, y: Math.random() * height };
}

function createEntity() {
  const isPowerUp = Math.random() < 0.1;
  const position = randomEdgePosition();
  const difficulty = 1 + (gameLength - remainingTime) * 0.012;
  let type = "virus";

  if (isPowerUp) {
    type = Math.random() < 0.55 ? "mask" : "vaccine";
  }

  entities.push({
    x: position.x,
    y: position.y,
    radius: type === "virus" ? 22 + Math.random() * 8 : 25,
    speed: type === "virus" ? (42 + Math.random() * 28) * difficulty : 38,
    type,
    rotation: Math.random() * Math.PI * 2,
    dead: false,
  });
}

function addParticles(entity, color) {
  for (let index = 0; index < 10; index += 1) {
    particles.push({
      x: entity.x,
      y: entity.y,
      vx: (Math.random() - 0.5) * 170,
      vy: (Math.random() - 0.5) * 170,
      life: 0.55,
      color,
    });
  }
}

function showPowerMessage(message) {
  powerMessage.textContent = message;
  powerMessage.classList.add("show");
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => powerMessage.classList.remove("show"), 1500);
}

function activatePowerUp(entity) {
  if (entity.type === "mask") {
    slowUntil = performance.now() + 5000;
    score += 40;
    showPowerMessage("Mask power: viruses slowed!");
    addParticles(entity, "#087e77");
  } else {
    const viruses = entities.filter(
      (item) => item.type === "virus" && !item.dead,
    );
    viruses.forEach((virus) => {
      virus.dead = true;
      addParticles(virus, "#f16c5d");
    });
    score += 50 + viruses.length * 5;
    showPowerMessage("Vaccine power: screen cleared!");
  }
}

function hitEntity(x, y) {
  if (!gameRunning) return;

  for (let index = entities.length - 1; index >= 0; index -= 1) {
    const entity = entities[index];
    const distance = Math.hypot(x - entity.x, y - entity.y);

    if (distance <= entity.radius + 9 && !entity.dead) {
      entity.dead = true;

      if (entity.type === "virus") {
        score += 10 * combo;
        combo = Math.min(combo + 1, 8);
        addParticles(entity, "#f16c5d");
      } else {
        activatePowerUp(entity);
      }

      updateLabels();
      return;
    }
  }

  combo = 1;
  updateLabels();
}

function drawCell() {
  const centreX = width / 2;
  const centreY = height / 2;
  const pulse = Math.sin(performance.now() / 450) * 3;
  const gradient = context.createRadialGradient(
    centreX - 15,
    centreY - 18,
    4,
    centreX,
    centreY,
    65,
  );
  gradient.addColorStop(0, "#fff9d9");
  gradient.addColorStop(1, "#f5c653");

  context.beginPath();
  context.arc(centreX, centreY, 53 + pulse, 0, Math.PI * 2);
  context.fillStyle = gradient;
  context.fill();
  context.lineWidth = 6;
  context.strokeStyle = "#fffdf8";
  context.stroke();

  context.fillStyle = "#142a2b";
  context.font = "800 12px Arial";
  context.textAlign = "center";
  context.fillText("HEALTHY CELL", centreX, centreY + 4);
}

function drawVirus(entity) {
  context.save();
  context.translate(entity.x, entity.y);
  context.rotate(entity.rotation);
  context.strokeStyle = "#bc4e43";
  context.lineWidth = 4;

  for (let index = 0; index < 10; index += 1) {
    const angle = (Math.PI * 2 * index) / 10;
    context.beginPath();
    context.moveTo(
      Math.cos(angle) * entity.radius * 0.7,
      Math.sin(angle) * entity.radius * 0.7,
    );
    context.lineTo(
      Math.cos(angle) * entity.radius * 1.18,
      Math.sin(angle) * entity.radius * 1.18,
    );
    context.stroke();
  }

  context.beginPath();
  context.arc(0, 0, entity.radius * 0.75, 0, Math.PI * 2);
  context.fillStyle = "#f16c5d";
  context.fill();

  context.fillStyle = "#9d3d34";
  for (let index = 0; index < 5; index += 1) {
    const angle = index * 1.7;
    context.beginPath();
    context.arc(
      Math.cos(angle) * entity.radius * 0.35,
      Math.sin(angle) * entity.radius * 0.35,
      3,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.restore();
}

function drawPowerUp(entity) {
  context.save();
  context.translate(entity.x, entity.y);
  context.beginPath();
  context.arc(0, 0, entity.radius, 0, Math.PI * 2);
  context.fillStyle = entity.type === "mask" ? "#087e77" : "#508ac7";
  context.fill();
  context.strokeStyle = "#ffffff";
  context.lineWidth = 4;
  context.stroke();
  context.fillStyle = "#ffffff";
  context.font = "700 11px Arial";
  context.textAlign = "center";
  context.fillText(entity.type === "mask" ? "MASK" : "VAX", 0, 4);
  context.restore();
}

function drawParticles(deltaTime) {
  particles.forEach((particle) => {
    particle.life -= deltaTime;
    particle.x += particle.vx * deltaTime;
    particle.y += particle.vy * deltaTime;
    context.globalAlpha = Math.max(particle.life * 2, 0);
    context.beginPath();
    context.arc(particle.x, particle.y, 4, 0, Math.PI * 2);
    context.fillStyle = particle.color;
    context.fill();
  });
  context.globalAlpha = 1;
  particles = particles.filter((particle) => particle.life > 0);
}

function updateEntities(deltaTime, now) {
  const centreX = width / 2;
  const centreY = height / 2;
  const speedFactor = now < slowUntil ? 0.45 : 1;

  entities.forEach((entity) => {
    if (entity.dead) return;
    const angle = Math.atan2(centreY - entity.y, centreX - entity.x);
    entity.x += Math.cos(angle) * entity.speed * speedFactor * deltaTime;
    entity.y += Math.sin(angle) * entity.speed * speedFactor * deltaTime;
    entity.rotation += deltaTime;

    if (Math.hypot(entity.x - centreX, entity.y - centreY) < 65) {
      entity.dead = true;

      if (entity.type === "virus") {
        lives -= 1;
        combo = 1;
        addParticles(entity, "#f16c5d");
        updateLabels();

        if (lives <= 0) {
          endGame();
        }
      }
    }
  });

  entities = entities.filter((entity) => !entity.dead);
}

function drawBackground() {
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#cde6e0";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#9bcfc544";
  context.lineWidth = 1;

  for (let x = 30; x < width; x += 45) {
    for (let y = 30; y < height; y += 45) {
      context.beginPath();
      context.arc(x, y, 2, 0, Math.PI * 2);
      context.stroke();
    }
  }
}

function gameLoop(now) {
  if (!gameRunning) return;
  const deltaTime = Math.min((now - lastFrameTime) / 1000, 0.04);
  lastFrameTime = now;
  spawnTimer += deltaTime;
  secondTimer += deltaTime;

  const spawnDelay = Math.max(
    0.42,
    1.05 - (gameLength - remainingTime) * 0.008,
  );
  if (spawnTimer >= spawnDelay) {
    spawnTimer = 0;
    createEntity();
  }

  if (secondTimer >= 1) {
    secondTimer -= 1;
    remainingTime -= 1;
    updateLabels();

    if (remainingTime <= 0) {
      endGame();
      return;
    }
  }

  updateEntities(deltaTime, now);
  drawBackground();
  drawCell();
  entities.forEach((entity) => {
    if (entity.type === "virus") drawVirus(entity);
    else drawPowerUp(entity);
  });
  drawParticles(deltaTime);
  requestAnimationFrame(gameLoop);
}

async function createServerSession() {
  const response = await fetch(`${apiUrl}/api/game/start`, {
    method: "POST",
  });

  if (!response.ok) {
    throw new Error("A secure game session could not be created.");
  }

  serverSession = await response.json();
}

async function saveScore() {
  try {
    if (!serverSession) {
      throw new Error("No secure game session exists.");
    }

    const response = await fetch(`${apiUrl}/api/scores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: playerName,
        score,
        sessionId: serverSession.sessionId,
        sessionToken: serverSession.sessionToken,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Score could not be saved.");
    }

    saveStatus.textContent = "Your score is now on the leaderboard.";
  } catch (error) {
    saveStatus.textContent =
      "Your score could not be saved. Check the server and try again.";
  }
}

function endGame() {
  if (!gameRunning) return;
  gameRunning = false;
  finalScore.textContent = score.toLocaleString();
  gameOverModal.classList.add("open");
  gameOverModal.setAttribute("aria-hidden", "false");
  saveScore();
}

async function startGame() {
  startButton.disabled = true;
  playAgainButton.disabled = true;

  try {
    await createServerSession();
  } catch (error) {
    startButton.disabled = false;
    playAgainButton.disabled = false;
    showPowerMessage("Cannot reach the game server");
    return;
  }

  score = 0;
  lives = 3;
  combo = 1;
  remainingTime = gameLength;
  entities = [];
  particles = [];
  spawnTimer = 0;
  secondTimer = 0;
  slowUntil = 0;
  gameRunning = true;
  startButton.disabled = false;
  playAgainButton.disabled = false;
  startOverlay.classList.add("hidden");
  gameOverModal.classList.remove("open");
  gameOverModal.setAttribute("aria-hidden", "true");
  saveStatus.textContent = "Sending score to the leaderboard...";
  updateLabels();
  lastFrameTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function pointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: event.clientX - bounds.left,
    y: event.clientY - bounds.top,
  };
}

canvas.addEventListener("pointerdown", (event) => {
  const position = pointerPosition(event);
  hitEntity(position.x, position.y);
});

startButton.addEventListener("click", startGame);
playAgainButton.addEventListener("click", startGame);
quitButton.addEventListener("click", () => {
  if (
    !gameRunning ||
    window.confirm("Quit this game and return to the menu?")
  ) {
    window.location.href = "game-menu.html";
  }
});
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
updateLabels();
drawBackground();
drawCell();
