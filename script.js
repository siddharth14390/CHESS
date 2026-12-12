
const game = new Chess();

const board = document.getElementById("board");
const level = document.getElementById("level");

const pieces = {
  wk:"♔", wq:"♕", wr:"♖", wb:"♗", wn:"♘", wp:"♙",
  bk:"♚", bq:"♛", br:"♜", bb:"♝", bn:"♞", bp:"♟"
};

const values = {
  p:100, n:310, b:330, r:500, q:900, k:20000
};

let selected = null;
let targets = [];
let flipped = false;
let thinking = false;
let gameOver = false;
let lastMove = null;

let stats = JSON.parse(
  localStorage.getItem("ca-stats") ||
  '{"games":0,"wins":0,"rating":1000,"name":"Guest"}'
);

function saveStats() {
  localStorage.setItem("ca-stats", JSON.stringify(stats));
  updateStats();
}

function updateStats() {
  document.getElementById("rating").textContent = stats.rating;
  document.getElementById("player-elo").textContent = stats.rating + " ELO";
  document.getElementById("games").textContent = stats.games;
  document.getElementById("wins").textContent = stats.wins;

  document.getElementById("winrate").textContent =
    stats.games ? Math.round(stats.wins / stats.games * 100) + "%" : "—";

  document.getElementById("player-name").textContent =
    stats.name.toUpperCase();
}

function render() {
  board.innerHTML = "";

  const files = flipped
    ? ["h","g","f","e","d","c","b","a"]
    : ["a","b","c","d","e","f","g","h"];

  const ranks = flipped
    ? [1,2,3,4,5,6,7,8]
    : [8,7,6,5,4,3,2,1];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {

      const square = files[c] + ranks[r];
      const piece = game.get(square);

      const cell = document.createElement("button");
      cell.className = "square " +
        (((files[c].charCodeAt(0) - 97) + ranks[r]) % 2 === 0
          ? "light" : "dark");

      if (selected === square) cell.classList.add("selected");

      if (lastMove &&
          (lastMove.from === square || lastMove.to === square)) {
        cell.classList.add("last-move");
      }

      if (targets.includes(square)) {
        cell.classList.add(piece ? "capture-hint" : "hint");
      }

      if (piece) {
        const span = document.createElement("span");
        span.className = "piece " +
          (piece.color === "w" ? "white-piece" : "black-piece");

        span.textContent = pieces[piece.color + piece.type];
        cell.appendChild(span);
      }

      if (c === 0 || r === 7) {
        const coord = document.createElement("span");
        coord.className = "coord";
        coord.textContent = c === 0 ? ranks[r] : files[c];
        cell.appendChild(coord);
      }

      cell.addEventListener("click", () => playSquare(square));
      board.appendChild(cell);
    }
  }

  showMoves();
  updateTurn();
}

function playSquare(square) {
  if (thinking || gameOver || game.turn() !== "w") return;

  const piece = game.get(square);

  if (selected && targets.includes(square)) {
    const move = game.move({
      from: selected,
      to: square,
      promotion: "q"
    });

    if (move) {
      lastMove = {from:move.from, to:move.to};
      selected = null;
      targets = [];

      render();
      checkGame();

      if (!gameOver) {
        setTimeout(computerMove, 300);
      }
      return;
    }
  }

  if (piece && piece.color === "w") {
    selected = square;

    targets = game.moves({
      square: square,
      verbose: true
    }).map(move => move.to);

  } else {
    selected = null;
    targets = [];
  }

  render();
}

function showMoves() {
  const history = game.history();

  const list = document.getElementById("moves");

  if (!history.length) {
    list.innerHTML = '<p class="empty">Your moves will appear here.</p>';
    return;
  }

  let html = "";

  for (let i = 0; i < history.length; i += 2) {
    html += `
      <div class="move-line">
        <span>${i / 2 + 1}.</span>
        <span>${history[i] || ""}</span>
        <span>${history[i + 1] || ""}</span>
      </div>
    `;
  }

  list.innerHTML = html;
}

function updateTurn() {
  const white = game.turn() === "w";

  document.getElementById("turn").textContent =
    gameOver ? "GAME OVER" :
    white ? "WHITE TO MOVE" : "BLACK TO MOVE";

  document.getElementById("player-turn").textContent =
    white ? "White · Your turn" : "White · Waiting";

  if (!gameOver) {
    document.getElementById("status").textContent =
      thinking ? "Computer is thinking..." :
      white ? "Your turn — make a move." : "Computer to move.";
  }
}

function evaluate() {
  let score = 0;
  const position = game.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = position[r][c];

      if (!piece) continue;

      let value = values[piece.type];

      const center =
        3.5 - Math.abs(3.5 - c) +
        3.5 - Math.abs(3.5 - r);

      value += center * 3;

      score += piece.color === "b" ? value : -value;
    }
  }

  return score;
}

function chooseComputerMove() {
  const moves = game.moves({verbose:true});

  if (!moves.length) return null;

  const strength = Number(level.value);
  const randomness = Math.max(0, 1 - (strength - 100) / 3100);

  if (Math.random() < randomness * 0.82) {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  let bestMove = null;
  let bestScore = -Infinity;

  for (const move of moves) {
    game.move(move);

    let score = evaluate();
    const replies = game.moves({verbose:true});

    if (replies.length) {
      let worstReply = Infinity;

      for (const reply of replies) {
        game.move(reply);
        worstReply = Math.min(worstReply, evaluate());
        game.undo();
      }

      score = worstReply;
    }

    game.undo();

    score += Math.random() * (1 + randomness * 60);

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove;
}

function computerMove() {
  if (gameOver || game.turn() !== "b") return;

  thinking = true;
  updateTurn();

  setTimeout(() => {
    const move = chooseComputerMove();

    if (move) {
      const result = game.move(move);
      lastMove = {from:result.from, to:result.to};
    }

    thinking = false;
    selected = null;
    targets = [];

    render();
    checkGame();

  }, 250);
}

function checkGame() {
  if (!game.game_over()) return;

  gameOver = true;

  let message = "Game drawn.";

  if (game.in_checkmate()) {
    if (game.turn() === "b") {
      message = "Checkmate! You win!";
      stats.wins++;
      stats.rating = Math.min(3200, stats.rating + 12);
    } else {
      message = "Checkmate! Computer wins.";
    }
  } else if (game.in_stalemate()) {
    message = "Draw — stalemate.";
  } else if (game.in_threefold_repetition()) {
    message = "Draw — repetition.";
  } else if (game.insufficient_material()) {
    message = "Draw — insufficient material.";
  }

  stats.games++;
  saveStats();

  document.getElementById("status").textContent = message;
  updateTurn();
}

function newGame() {
  game.reset();

  selected = null;
  targets = [];
  lastMove = null;
  flipped = false;
  thinking = false;
  gameOver = false;

  render();

  document.getElementById("status").textContent =
    "New game — you play White.";
}

document.getElementById("new-game").onclick = newGame;

document.getElementById("undo").onclick = () => {
  if (thinking || game.history().length === 0) return;

  game.undo();

  if (game.turn() === "b") game.undo();

  const history = game.history({verbose:true});

  lastMove = history.length
    ? {from:history[history.length-1].from,
       to:history[history.length-1].to}
    : null;

  selected = null;
  targets = [];
  gameOver = false;

  render();
};

document.getElementById("flip").onclick = () => {
  flipped = !flipped;
  render();
};

document.getElementById("resign").onclick = () => {
  if (gameOver || !game.history().length) return;

  gameOver = true;
  stats.games++;
  saveStats();

  document.getElementById("status").textContent =
    "You resigned. Start a new game.";

  updateTurn();
};

level.oninput = () => {
  document.getElementById("level-value").textContent = level.value;
  document.getElementById("bot-elo").textContent = level.value + " ELO";
};

const modal = document.getElementById("auth-modal");

document.getElementById("login-open").onclick = () => {
  modal.classList.remove("hidden");
};

document.getElementById("login-close").onclick = () => {
  modal.classList.add("hidden");
};

document.getElementById("demo-signin").onclick = () => {
  const name = document.getElementById("display-name").value.trim();

  if (!name) {
    document.getElementById("auth-message").textContent =
      "Please enter a display name.";
    return;
  }

  stats.name = name;
  saveStats();

  document.getElementById("auth-message").textContent =
    "Local profile created!";

  modal.classList.add("hidden");
};

updateStats();
render();
