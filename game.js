/* Glidepath — Paper Plane Puzzle
 * Every paper plane launches off the grid in the direction its nose points, but
 * only if its straight-line lane to the edge is clear of other planes. Clear the
 * whole grid to win. Levels are generated in reverse so they are always
 * solvable, and each clear is graded 1–3 stars based on how few moves you used.
 */
(() => {
  "use strict";

  const DIRS = {
    up: { dr: -1, dc: 0 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    right: { dr: 0, dc: 1 },
  };
  const DIR_NAMES = Object.keys(DIRS);

  // Single paper-plane SVG (nose points up); rotated via CSS per direction.
  // Two-tone via fill-opacity gives the folded-paper look while still picking up
  // the per-direction color from `currentColor`.
  const PLANE_SVG =
    '<svg class="plane" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="currentColor" d="M12 2.4 2.9 20.8 12 17.1Z"/>' +
    '<path fill="currentColor" fill-opacity="0.6" d="M12 2.4 21.1 20.8 12 17.1Z"/>' +
    "</svg>";

  const el = {
    board: document.getElementById("board"),
    level: document.getElementById("stat-level"),
    left: document.getElementById("stat-left"),
    moves: document.getElementById("stat-moves"),
    overlay: document.getElementById("overlay"),
    overlayEmoji: document.getElementById("overlay-emoji"),
    overlayStars: document.getElementById("overlay-stars"),
    overlayTitle: document.getElementById("overlay-title"),
    overlayText: document.getElementById("overlay-text"),
    overlayStats: document.getElementById("overlay-stats"),
    overlayNext: document.getElementById("overlay-next"),
    tip: document.getElementById("tip"),
    btnHint: document.getElementById("btn-hint"),
    btnUndo: document.getElementById("btn-undo"),
    btnRestart: document.getElementById("btn-restart"),
    btnNew: document.getElementById("btn-new"),
    btnSound: document.getElementById("btn-sound"),
  };

  const SAVE_KEY = "vector-vanish:v1";

  const state = {
    level: 1,
    size: 4,
    grid: [], // grid[r][c] = direction string | null
    initialGrid: [], // snapshot to allow restart
    remaining: 0,
    moves: 0,
    history: [], // stack of {r,c,dir} for undo
    seed: 0,
    locked: false, // true while an animation is in flight
    sound: true,
  };

  /* ----------------------------- Persistence ----------------------------- */
  function save() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ level: state.level, sound: state.sound })
      );
    } catch (_) {}
  }
  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Number.isInteger(data.level) && data.level > 0) state.level = data.level;
      if (typeof data.sound === "boolean") state.sound = data.sound;
    } catch (_) {}
  }

  /* --------------------------- Level generation -------------------------- */
  // Difficulty curve: grid grows every two levels (4x4 → 7x7), fill density rises.
  function levelConfig(level) {
    const size = Math.min(4 + Math.floor((level - 1) / 2), 7);
    const density = Math.min(0.42 + (level - 1) * 0.03, 0.72);
    const count = Math.max(3, Math.round(size * size * density));
    return { size, count };
  }

  // Generate a guaranteed-solvable board by placing arrows in *reverse* removal
  // order. Each arrow, when placed, gets a direction whose path to the edge is
  // clear of arrows already on the board. Forward removal in opposite order then
  // always succeeds.
  function generateLevel(level) {
    const { size, count } = levelConfig(level);
    const grid = Array.from({ length: size }, () => Array(size).fill(null));

    // Random order of all cells; take the first `count` we can legally fill.
    const cells = [];
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) cells.push([r, c]);
    shuffle(cells);

    let placed = 0;
    for (const [r, c] of cells) {
      if (placed >= count) break;
      const options = DIR_NAMES.filter((dir) => pathClear(grid, r, c, dir, size));
      if (options.length === 0) continue; // can't place a solvable arrow here
      grid[r][c] = options[(Math.random() * options.length) | 0];
      placed++;
    }

    // Tiny boards can come out under-filled; that's fine — still solvable.
    return { grid, size, count: placed };
  }

  // Is the straight path from (r,c) toward `dir`'s edge free of arrows?
  function pathClear(grid, r, c, dir, size) {
    const { dr, dc } = DIRS[dir];
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      if (grid[nr][nc]) return false;
      nr += dr;
      nc += dc;
    }
    return true;
  }

  /* ------------------------------ Rendering ------------------------------ */
  function startLevel(level, regenerate = true) {
    if (regenerate) {
      const gen = generateLevel(level);
      state.size = gen.size;
      state.grid = gen.grid;
      state.initialGrid = gen.grid.map((row) => row.slice());
    } else {
      state.grid = state.initialGrid.map((row) => row.slice());
    }
    state.level = level;
    state.moves = 0;
    state.history = [];
    state.remaining = countArrows(state.grid);
    state.locked = false;
    hideOverlay();
    render();
    updateStats();
    setTip(randomTip());
    save();
  }

  function countArrows(grid) {
    let n = 0;
    for (const row of grid) for (const cell of row) if (cell) n++;
    return n;
  }

  function render() {
    const size = state.size;
    el.board.style.setProperty("--cols", size);
    el.board.innerHTML = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.dataset.r = r;
        cell.dataset.c = c;
        const dir = state.grid[r][c];
        if (dir) {
          cell.classList.add("filled");
          cell.dataset.dir = dir;
          cell.setAttribute("role", "button");
          cell.setAttribute("aria-label", `Paper plane pointing ${dir}`);
          cell.innerHTML = PLANE_SVG;
        }
        el.board.appendChild(cell);
      }
    }
  }

  function cellEl(r, c) {
    return el.board.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
  }

  function updateStats() {
    el.level.textContent = state.level;
    el.left.textContent = state.remaining;
    el.moves.textContent = state.moves;
    el.btnUndo.disabled = state.history.length === 0;
  }

  /* ------------------------------ Gameplay ------------------------------- */
  function onBoardClick(e) {
    const cell = e.target.closest(".cell.filled");
    if (!cell || state.locked) return;
    const r = +cell.dataset.r;
    const c = +cell.dataset.c;
    attemptMove(r, c);
  }

  function attemptMove(r, c) {
    const dir = state.grid[r][c];
    if (!dir) return;
    const cell = cellEl(r, c);

    if (!pathClear(state.grid, r, c, dir, state.size)) {
      // Blocked — shake and beep low.
      cell.classList.remove("blocked");
      void cell.offsetWidth; // restart animation
      cell.classList.add("blocked");
      beep(140, 0.05, "square");
      setTip("Blocked! Clear the planes in its lane first.");
      return;
    }

    // Valid move: animate fire-off, then remove from model.
    state.locked = true;
    state.history.push({ r, c, dir });
    state.grid[r][c] = null;
    state.remaining--;
    state.moves++;
    beep(520 + Math.random() * 120, 0.06, "triangle");

    cell.classList.add("fire-" + dir);
    cell.addEventListener(
      "animationend",
      () => {
        cell.classList.remove("filled", "fire-" + dir);
        cell.removeAttribute("data-dir");
        cell.removeAttribute("role");
        cell.removeAttribute("aria-label");
        cell.innerHTML = "";
        state.locked = false;
        updateStats();
        if (state.remaining === 0) onWin();
      },
      { once: true }
    );

    updateStats();
  }

  // Stars: 3 for a flawless run (no wasted taps), 2 for a little slack, else 1.
  function starRating() {
    const par = countInitial();
    const slack = Math.max(1, Math.ceil(par * 0.25));
    if (state.moves <= par) return 3;
    if (state.moves <= par + slack) return 2;
    return 1;
  }

  function onWin() {
    const stars = starRating();
    const perfect = stars === 3;
    beep(660, 0.08, "triangle");
    setTimeout(() => beep(880, 0.1, "triangle"), 90);
    setTimeout(() => beep(1040, 0.12, "triangle"), 180);

    el.overlayStars.innerHTML = [0, 1, 2]
      .map((i) =>
        i < stars
          ? '<span class="star-on">★</span>'
          : '<span class="star-off">★</span>'
      )
      .join("");
    el.overlayEmoji.textContent = perfect ? "🌟" : "🎉";
    el.overlayTitle.textContent = perfect ? "Flawless Vanish!" : "Grid Cleared!";
    el.overlayText.textContent = perfect
      ? "No wasted taps — every launch counted."
      : pickWinLine();
    el.overlayStats.innerHTML =
      `Cleared in <strong>${state.moves}</strong> moves` +
      ` · par <strong>${countInitial()}</strong>`;
    el.overlayNext.textContent = "Next Level →";
    showOverlay();
    state.level++;
    save();
  }

  function countInitial() {
    return countArrows(state.initialGrid);
  }

  function undo() {
    if (state.history.length === 0 || state.locked) return;
    const last = state.history.pop();
    state.grid[last.r][last.c] = last.dir;
    state.remaining++;
    state.moves++; // undo costs a move, keep it honest
    const cell = cellEl(last.r, last.c);
    cell.classList.add("filled");
    cell.dataset.dir = last.dir;
    cell.setAttribute("role", "button");
    cell.setAttribute("aria-label", `Paper plane pointing ${last.dir}`);
    cell.innerHTML = PLANE_SVG;
    updateStats();
    setTip("Move undone.");
  }

  function hint() {
    if (state.locked) return;
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        const dir = state.grid[r][c];
        if (dir && pathClear(state.grid, r, c, dir, state.size)) {
          const cell = cellEl(r, c);
          cell.classList.remove("hint");
          void cell.offsetWidth;
          cell.classList.add("hint");
          setTip("This plane has a clear lane — launch it!");
          setTimeout(() => cell.classList.remove("hint"), 1700);
          return;
        }
      }
    }
    setTip("No plane is free right now — try Undo.");
  }

  /* ------------------------------ Overlay -------------------------------- */
  function showOverlay() {
    el.overlay.classList.remove("hidden");
    el.overlay.setAttribute("aria-hidden", "false");
  }
  function hideOverlay() {
    el.overlay.classList.add("hidden");
    el.overlay.setAttribute("aria-hidden", "true");
  }

  /* ------------------------------- Audio --------------------------------- */
  let audioCtx = null;
  function beep(freq, dur, type) {
    if (!state.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, audioCtx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur + 0.02);
    } catch (_) {}
  }

  /* ------------------------------- Helpers ------------------------------- */
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const TIPS = [
    "Tap a plane to launch it off the grid — but only if its lane is clear.",
    "Work from the edges inward, like peeling an onion.",
    "Look for planes with a wide-open lane before touching the center.",
    "Every plane you launch can unblock a whole chain of others.",
    "Stuck? Use Undo, or 💡 Hint to spot a free plane.",
  ];
  const WIN_LINES = [
    "Nice sequencing.",
    "Smooth vanish.",
    "The grid is clear!",
    "Chain reaction complete.",
    "On to the next.",
  ];
  function randomTip() { return TIPS[(Math.random() * TIPS.length) | 0]; }
  function pickWinLine() { return WIN_LINES[(Math.random() * WIN_LINES.length) | 0]; }
  function setTip(t) { el.tip.textContent = t; }

  /* -------------------------------- Wire --------------------------------- */
  function init() {
    load();
    el.board.addEventListener("click", onBoardClick);
    el.overlayNext.addEventListener("click", () => startLevel(state.level, true));
    el.btnHint.addEventListener("click", hint);
    el.btnUndo.addEventListener("click", undo);
    el.btnRestart.addEventListener("click", () => startLevel(state.level, false));
    el.btnNew.addEventListener("click", () => startLevel(state.level, true));
    el.btnSound.addEventListener("click", () => {
      state.sound = !state.sound;
      el.btnSound.textContent = state.sound ? "🔊" : "🔇";
      if (state.sound) beep(700, 0.06, "triangle");
      save();
    });
    el.btnSound.textContent = state.sound ? "🔊" : "🔇";

    document.addEventListener("keydown", (e) => {
      if (e.key === "z" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); }
      else if (e.key === "r") startLevel(state.level, false);
      else if (e.key === "h") hint();
      else if (e.key === "n") startLevel(state.level, true);
    });

    startLevel(state.level, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
