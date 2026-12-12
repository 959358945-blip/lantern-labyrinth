// main.js — the game itself: state, the run loop, movement, wisps,
// pickups, scoring, levels, and the sidebar that counts it all.

import { LEVELS, SCORE, FLARE_SECONDS, HINT_SECONDS, PLAYER_SPEED, WISP_SPEED } from './config.js';
import { carveMaze, dressMaze, findPath, flood, hasWall, neighbours, openings } from './maze.js';
import { drawGame, drawMinimap, lightAt } from './render.js';
import { attachInput, cellAtPixel } from './input.js';
import { sounds, setMuted, isMuted } from './audio.js';
import { stageScreenshot } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const minimapCtx = $('minimap').getContext('2d');

const progress = loadProgress();
let state = null;
let mode = 'menu'; // menu | playing | paused | won | lost
let toastTimer = 0;

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem('lantern-labyrinth') || '{}');
  } catch {
    return {};
  }
}

function saveProgress() {
  try {
    localStorage.setItem('lantern-labyrinth', JSON.stringify(progress));
  } catch { /* private mode: progress simply does not persist */ }
}

/** Build a fresh run of a level: maze, dressing, player, wisps, counters. */
export function newRun(levelIndex, seedOverride = null) {
  const level = LEVELS[levelIndex];
  const seed = seedOverride ?? ('lantern-level-' + (levelIndex + 1));
  const maze = carveMaze(level.cols, level.rows, seed, level.braid);
  const dressed = dressMaze(maze, level, seed);
  const run = {
    levelIndex, level, maze, seed,
    start: dressed.start,
    exit: dressed.exit,
    keySpot: dressed.keySpots[0] ?? null,
    fireflies: dressed.fireflies.map((f, i) => ({ ...f, taken: false, phase: i * 1.7 })),
    thorns: dressed.thorns.map((t, i) => ({ ...t, sprung: false, phase: i * 0.9 })),
    wisps: dressed.wispStarts.map((w, i) => ({
      x: w.x, y: w.y, home: w, target: null, path: [], phase: i * 2.3, chasing: false, repath: 0,
    })),
    player: {
      x: dressed.start.x, y: dressed.start.y,
      cellX: dressed.start.x, cellY: dressed.start.y,
      faceX: 1, faceY: 0, moving: false, queue: [],
    },
    explored: new Set(),
    trail: [],
    particles: [],
    floaters: [],
    time: 0, elapsed: 0, steps: 0, deadEnds: 0, score: 0,
    hearts: 3, hasKey: false, firefliesGot: 0,
    hintsLeft: level.hints, hintPath: [], hintTime: 0,
    flare: 0, hurtTime: 0, invulnerable: 0, finished: false,
    visitedDeadEnds: new Set(),
  };
  revealAround(run, run.player.cellX, run.player.cellY);
  return run;
}

/** Ink every cell the lantern can currently see onto the map. */
function revealAround(run, cx, cy) {
  const radius = Math.ceil(run.level.lantern + (run.flare > 0 ? 5.5 : 0));
  let added = 0;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) continue;
      if (lightAt(run, x, y) <= 0.015) continue;
      const k = x + ',' + y;
      if (!run.explored.has(k)) { run.explored.add(k); added++; }
    }
  }
  if (added) run.score += 0; // map score is tallied at the finish, shown live below
  return added;
}

function mapPercent(run) {
  return Math.round((run.explored.size / run.maze.cells.length) * 100);
}

function liveScore(run) {
  return Math.max(0,
    run.score
    + mapPercent(run) * SCORE.mapPercent
    - run.deadEnds * -SCORE.deadEnd);
}

// ---- movement -----------------------------------------------------------

function tryStep(dir) {
  if (mode !== 'playing' || !state) return;
  const p = state.player;
  p.faceX = dir.x;
  p.faceY = dir.y;
  p.queue = [];
  queueStep(dir, true);
}

function queueStep(dir, fromKey = false) {
  const p = state.player;
  const from = p.queue.length ? p.queue[p.queue.length - 1] : { x: p.cellX, y: p.cellY };
  const cell = state.maze.at(from.x, from.y);
  if (hasWall(cell, dir)) {
    if (fromKey && !p.moving) {
      sounds.bump();
      nudge(dir);
    }
    return false;
  }
  p.queue.push({ x: from.x + dir.x, y: from.y + dir.y });
  return true;
}

let nudgeOffset = { x: 0, y: 0, t: 0 };
function nudge(dir) {
  nudgeOffset = { x: dir.x * 0.16, y: dir.y * 0.16, t: 0.16 };
}

function walkToCell(cell) {
  if (mode !== 'playing' || !state) return;
  if (cell.x < 0 || cell.y < 0 || cell.x >= state.maze.cols || cell.y >= state.maze.rows) return;
  if (!state.explored.has(cell.x + ',' + cell.y)) {
    toast('That corridor is still dark — light it first.');
    return;
  }
  const p = state.player;
  const path = findPath(state.maze, { x: p.cellX, y: p.cellY }, cell);
  if (!path.length) return;
  p.queue = path;
  toast(path.length === 1 ? 'One step.' : `Walking ${path.length} steps…`);
}

function updatePlayer(dt) {
  const p = state.player;
  if (nudgeOffset.t > 0) {
    nudgeOffset.t -= dt;
    if (nudgeOffset.t <= 0) nudgeOffset = { x: 0, y: 0, t: 0 };
  }
  if (!p.queue.length) {
    const held = input.heldDirection();
    if (held) {
      p.faceX = held.x;
      p.faceY = held.y;
      queueStep(held);
    }
  }
  p.moving = p.queue.length > 0;
  if (!p.moving) return;
  const target = p.queue[0];
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const dist = Math.hypot(dx, dy);
  const step = PLAYER_SPEED * dt;
  if (dist <= step) {
    p.x = target.x;
    p.y = target.y;
    p.queue.shift();
    arriveAtCell(target.x, target.y);
  } else {
    p.x += (dx / dist) * step;
    p.y += (dy / dist) * step;
    p.faceX = Math.sign(dx);
    p.faceY = Math.sign(dy);
    if (Math.random() < dt * 7) spawnMote(p.x, p.y);
  }
}

/** Everything that happens when the player enters a new cell. */
function arriveAtCell(x, y) {
  const p = state.player;
  p.cellX = x;
  p.cellY = y;
  state.steps++;
  sounds.step();
  state.trail.push({ x, y });
  if (state.trail.length > 90) state.trail.shift();
  revealAround(state, x, y);

  const cell = state.maze.at(x, y);
  const isExit = x === state.exit.x && y === state.exit.y;
  if (openings(cell) === 1 && !isExit && !(x === state.start.x && y === state.start.y)) {
    const k = x + ',' + y;
    if (!state.visitedDeadEnds.has(k)) {
      state.visitedDeadEnds.add(k);
      state.deadEnds++;
      sounds.deadEnd();
      floater(x, y, 'dead end', 'rgba(255,150,150,A)');
    }
  }

  for (const fly of state.fireflies) {
    if (!fly.taken && fly.x === x && fly.y === y) {
      fly.taken = true;
      state.firefliesGot++;
      state.score += SCORE.firefly;
      sounds.firefly();
      burst(x, y, 'rgba(155,231,255,A)', 16);
      floater(x, y, '+150 firefly', 'rgba(155,231,255,A)');
      toast(`Firefly caught — ${state.firefliesGot} of ${state.fireflies.length}. Spend one on a flare (Space).`);
    }
  }

  if (state.keySpot && !state.hasKey && state.keySpot.x === x && state.keySpot.y === y) {
    state.hasKey = true;
    state.score += SCORE.key;
    sounds.key();
    setTimeout(() => sounds.unlock(), 160);
    burst(x, y, 'rgba(255,210,62,A)', 22);
    floater(x, y, 'BRASS KEY!', 'rgba(255,210,62,A)');
    toast('Brass key in hand — the exit gate will open now.');
    updateObjective();
  }

  for (const thorn of state.thorns) {
    if (!thorn.sprung && thorn.x === x && thorn.y === y) {
      thorn.sprung = true;
      state.elapsed += SCORE.thornSeconds;
      state.hurtTime = Math.max(state.hurtTime, 0.45);
      sounds.thorn();
      burst(x, y, 'rgba(217,85,107,A)', 12);
      floater(x, y, `thorns +${SCORE.thornSeconds}s`, 'rgba(255,130,150,A)');
    }
  }

  if (isExit) {
    if (state.level.keys > 0 && !state.hasKey) {
      sounds.bump();
      toast('Locked. The brass key is hidden in a dead end — check your map.');
      floater(x, y, 'LOCKED', 'rgba(255,210,62,A)');
    } else {
      finishLevel();
    }
  }
}

// ---- wisps --------------------------------------------------------------

function updateWisps(dt) {
  for (const wisp of state.wisps) {
    const p = state.player;
    const distToPlayer = Math.hypot(p.x - wisp.x, p.y - wisp.y);
    const canSee = distToPlayer < state.level.lantern + 1.6 && state.flare <= 0;
    wisp.chasing = canSee;
    wisp.repath -= dt;
    if (wisp.repath <= 0) {
      wisp.repath = canSee ? 0.45 : 1.4;
      const from = { x: Math.round(wisp.x), y: Math.round(wisp.y) };
      const goal = canSee
        ? { x: p.cellX, y: p.cellY }
        : wanderTarget(wisp);
      wisp.path = findPath(state.maze, from, goal);
    }
    if (wisp.path.length) {
      const target = wisp.path[0];
      const dx = target.x - wisp.x;
      const dy = target.y - wisp.y;
      const dist = Math.hypot(dx, dy);
      const speed = WISP_SPEED * (canSee ? 1.22 : 0.8);
      if (dist <= speed * dt) {
        wisp.x = target.x;
        wisp.y = target.y;
        wisp.path.shift();
      } else {
        wisp.x += (dx / dist) * speed * dt;
        wisp.y += (dy / dist) * speed * dt;
      }
    }
    if (distToPlayer < 0.55 && state.invulnerable <= 0 && mode === 'playing') {
      catchPlayer(wisp);
    }
  }
}

function wanderTarget(wisp) {
  const from = { x: Math.round(wisp.x), y: Math.round(wisp.y) };
  const { dist } = flood(state.maze, from);
  const near = state.maze.cells.filter((c) => {
    const d = dist.get(c.x + ',' + c.y);
    return d >= 5 && d <= 11;
  });
  if (!near.length) return wisp.home;
  const cell = near[Math.floor(Math.random() * near.length)];
  return { x: cell.x, y: cell.y };
}

function catchPlayer(wisp) {
  state.hearts--;
  state.hurtTime = 0.9;
  state.invulnerable = 2.2;
  sounds.wisp();
  burst(state.player.cellX, state.player.cellY, 'rgba(177,140,255,A)', 24);
  // the wisp dissolves back to its hollow, giving you room to run
  wisp.x = wisp.home.x;
  wisp.y = wisp.home.y;
  wisp.path = [];
  if (state.hearts <= 0) {
    loseLevel();
  } else {
    floater(state.player.cellX, state.player.cellY, 'a heart lost!', 'rgba(255,130,150,A)');
    toast(`The wisp caught you — ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left.`);
  }
}

// ---- tools: flare and hint thread ---------------------------------------

function useFlare() {
  if (mode !== 'playing') return;
  if (state.flare > 0) { toast('The flare is still burning.'); return; }
  if (state.firefliesGot <= 0) {
    toast('A flare costs one firefly — catch one first.');
    return;
  }
  state.firefliesGot--;
  state.flare = FLARE_SECONDS;
  sounds.flare();
  revealAround(state, state.player.cellX, state.player.cellY);
  burst(state.player.cellX, state.player.cellY, 'rgba(255,220,140,A)', 34);
  toast('Flare! The whole neighbourhood is lit — memorise it.');
}

function useHint() {
  if (mode !== 'playing') return;
  if (state.hintsLeft <= 0) { toast('No hint thread left on this level.'); return; }
  const goal = state.level.keys > 0 && !state.hasKey && state.keySpot
    ? state.keySpot
    : state.exit;
  state.hintsLeft--;
  state.hintPath = findPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, goal);
  state.hintTime = HINT_SECONDS;
  sounds.hint();
  toast(goal === state.keySpot ? 'The thread leads to the brass key…' : 'The thread leads to the exit…');
}

// ---- particles and floaters ---------------------------------------------

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 1.8;
    state.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.5,
      life: 0.55 + Math.random() * 0.5, maxLife: 1.05,
      size: 2 + Math.random() * 3, color,
    });
  }
}

function spawnMote(x, y) {
  state.particles.push({
    x: x + 0.5 + (Math.random() - 0.5) * 0.5,
    y: y + 0.5 + (Math.random() - 0.5) * 0.5,
    vx: (Math.random() - 0.5) * 0.25, vy: -0.35 - Math.random() * 0.3,
    life: 0.8, maxLife: 0.8, size: 1.8, color: 'rgba(255,205,110,A)',
  });
}

function floater(x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
}

function updateFx(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 1.1 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const floater of state.floaters) floater.life -= dt;
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

// ---- level flow ----------------------------------------------------------

function startLevel(index, seedOverride = null) {
  state = newRun(index, seedOverride);
  mode = 'playing';
  input.clearHeld();
  hideBanner();
  $('level-name').textContent = `Level ${index + 1} · ${state.level.name}`;
  updateObjective();
  toast(state.level.blurb);
  syncHud();
}

function updateObjective() {
  const text = state.level.keys > 0 && !state.hasKey
    ? 'The exit gate is locked — find the brass key in a dead end.'
    : state.level.keys > 0
      ? 'Key in hand. Reach the green exit gate.'
      : 'Find the glowing green exit gate.';
  $('objective-text').textContent = text;
}

function finishLevel() {
  if (state.finished) return;
  state.finished = true;
  mode = 'won';
  $('toast').classList.add('hidden');
  updateObjective();
  sounds.win();
  burst(state.exit.x, state.exit.y, 'rgba(94,224,138,A)', 46);
  const underPar = Math.max(0, Math.round(state.level.par - state.elapsed));
  const finalScore = liveScore(state)
    + SCORE.finishBase
    + underPar * SCORE.parSecond
    + state.hearts * SCORE.heartKept;
  state.score = finalScore;
  const stars = state.elapsed <= state.level.par && state.hearts === 3 ? 3
    : state.elapsed <= state.level.par * 1.6 ? 2 : 1;
  const prev = progress[state.levelIndex] ?? {};
  progress[state.levelIndex] = {
    bestTime: Math.min(prev.bestTime ?? Infinity, Math.round(state.elapsed * 10) / 10),
    bestScore: Math.max(prev.bestScore ?? 0, finalScore),
    stars: Math.max(prev.stars ?? 0, stars),
  };
  progress.unlocked = Math.max(progress.unlocked ?? 1, state.levelIndex + 2);
  saveProgress();
  const last = state.levelIndex === LEVELS.length - 1;
  showBanner({
    kicker: last ? 'THE LABYRINTH IS LIT' : 'LEVEL COMPLETE',
    title: last ? 'You lit the whole labyrinth!' : 'Through the gate!',
    text: last
      ? 'Every corridor inked, every gate opened. The lantern is yours now — replay any level for a faster, brighter run.'
      : `${state.level.name} is behind you. The next maze is bigger, and the dark is deeper.`,
    stars,
    stats: runStats(),
    actions: [
      ...(last ? [] : [{ label: `Next: ${LEVELS[state.levelIndex + 1].name} →`, primary: true, run: () => startLevel(state.levelIndex + 1) }]),
      { label: 'Replay level', run: () => startLevel(state.levelIndex) },
      { label: 'All levels', run: showMenu },
    ],
  });
  syncHud();
}

function loseLevel() {
  mode = 'lost';
  sounds.lose();
  showBanner({
    kicker: 'THE LANTERN GOES OUT',
    title: 'Caught by the dark',
    text: 'The wisps keep this maze — for now. Your map was filling nicely; run it again and spend a flare when they close in.',
    stats: runStats(),
    actions: [
      { label: 'Try again', primary: true, run: () => startLevel(state.levelIndex) },
      { label: 'All levels', run: showMenu },
    ],
  });
}

function runStats() {
  return [
    ['TIME', formatTime(state.elapsed)],
    ['STEPS', String(state.steps)],
    ['MAP LIT', mapPercent(state) + '%'],
    ['FIREFLIES', `${state.fireflies.filter((f) => f.taken).length}/${state.fireflies.length}`],
    ['DEAD ENDS', String(state.deadEnds)],
    ['SCORE', String(state.score)],
  ];
}

function showMenu() {
  mode = 'menu';
  if (!state) state = newRun(0);
  const unlocked = Math.min(LEVELS.length, progress.unlocked ?? 1);
  showBanner({
    kicker: 'LANTERN LABYRINTH',
    title: 'Light the way out',
    text: 'Eight mazes in the dark. Your lantern lights a few corridors; your map remembers the rest. '
      + 'Find keys, catch fireflies, dodge shadow wisps — and reach the green gate before the wisps reach you.',
    levels: LEVELS.map((level, i) => ({
      index: i,
      name: level.name,
      locked: i >= unlocked,
      best: progress[i]?.bestTime ? `best ${formatTime(progress[i].bestTime)} · ${'★'.repeat(progress[i].stars ?? 1)}` : '',
      current: state.levelIndex === i,
    })),
    actions: [
      { label: `▶ Play level ${Math.min(unlocked, LEVELS.length)}`, primary: true, run: () => startLevel(Math.min(unlocked, LEVELS.length) - 1) },
    ],
  });
}

function togglePause() {
  if (mode === 'playing') {
    mode = 'paused';
    showBanner({
      kicker: 'PAUSED',
      title: 'The lantern waits',
      text: state.level.blurb,
      stats: runStats(),
      actions: [
        { label: 'Keep exploring', primary: true, run: () => { mode = 'playing'; hideBanner(); } },
        { label: 'Restart level', run: () => startLevel(state.levelIndex) },
        { label: 'All levels', run: showMenu },
      ],
    });
  } else if (mode === 'paused') {
    mode = 'playing';
    hideBanner();
  }
}

// ---- banner and toast ----------------------------------------------------

function showBanner({ kicker, title, text, stats = null, stars = 0, levels = null, actions = [] }) {
  $('banner-kicker').textContent = kicker;
  $('banner-title').textContent = title;
  $('banner-text').textContent = text;
  const statsBox = $('banner-stats');
  statsBox.innerHTML = '';
  if (stars) {
    const el = document.createElement('div');
    el.className = 'stars';
    el.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    statsBox.appendChild(el);
  }
  for (const [label, value] of stats ?? []) {
    const el = document.createElement('div');
    el.className = 'bstat';
    el.innerHTML = `<label>${label}</label><strong>${value}</strong>`;
    statsBox.appendChild(el);
  }
  const grid = $('level-grid');
  grid.innerHTML = '';
  for (const level of levels ?? []) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'level-tile' + (level.current ? ' current' : '');
    tile.disabled = level.locked;
    tile.innerHTML = `<span class="num">${level.locked ? '🔒' : level.index + 1}</span>`
      + `<span class="name">${level.name}</span>`
      + `<span class="best">${level.best}</span>`;
    tile.addEventListener('click', () => startLevel(level.index));
    grid.appendChild(tile);
  }
  const actionsBox = $('banner-actions');
  actionsBox.innerHTML = '';
  for (const action of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = action.primary ? 'big-button' : 'ghost-button';
    button.textContent = action.label;
    button.addEventListener('click', action.run);
    actionsBox.appendChild(button);
  }
  $('banner').classList.remove('hidden');
}

function hideBanner() {
  $('banner').classList.add('hidden');
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  toastTimer = 3.4;
}

// ---- HUD -----------------------------------------------------------------

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function syncHud() {
  if (!state) return;
  $('stat-time').textContent = formatTime(state.elapsed);
  $('stat-steps').textContent = String(state.steps);
  $('stat-map').textContent = mapPercent(state) + '%';
  $('map-pct').textContent = mapPercent(state) + '% lit';
  $('stat-score').textContent = String(mode === 'won' ? state.score : liveScore(state));
  $('inv-key').textContent = state.level.keys === 0 ? 'no lock here' : state.hasKey ? 'in hand ✓' : 'not yet';
  $('item-key').className = 'item' + (state.hasKey ? ' got' : state.level.keys === 0 ? ' dim' : '');
  $('inv-fireflies').textContent = `${state.firefliesGot} / ${state.fireflies.length}`;
  $('inv-hearts').textContent = '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 3 - state.hearts));
  $('inv-hints').textContent = state.hintsLeft > 0 ? `${state.hintsLeft} left` : 'spent';
}

// ---- wiring and the run loop ---------------------------------------------

const input = attachInput(canvas, {
  onDirection: tryStep,
  onAction: (name) => {
    if (name === 'flare') useFlare();
    else if (name === 'hint') useHint();
    else if (name === 'pause') togglePause();
    else if (name === 'restart' && state) startLevel(state.levelIndex);
    else if (name === 'sound') toggleSound();
  },
  onClickCell: (px, py) => walkToCell(cellAtPixel(state, px, py)),
});

function toggleSound() {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? '♪ Sound off' : '♪ Sound on';
  if (!isMuted()) sounds.hint();
}

$('btn-flare').addEventListener('click', useFlare);
$('btn-hint').addEventListener('click', useHint);
$('btn-pause').addEventListener('click', togglePause);
$('btn-restart').addEventListener('click', () => state && startLevel(state.levelIndex));
$('btn-menu').addEventListener('click', showMenu);
$('btn-sound').addEventListener('click', toggleSound);

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state) {
    state.time += dt;
    if (mode === 'playing') {
      state.elapsed += dt;
      if (state.flare > 0) {
        state.flare -= dt;
        revealAround(state, state.player.cellX, state.player.cellY);
      }
      if (state.hintTime > 0) state.hintTime -= dt;
      if (state.hurtTime > 0) state.hurtTime -= dt;
      if (state.invulnerable > 0) state.invulnerable -= dt;
      updatePlayer(dt);
      updateWisps(dt);
      revealAround(state, state.player.cellX, state.player.cellY);
    }
    updateFx(dt);
    const p = state.player;
    const drawState = nudgeOffset.t > 0
      ? { ...state, player: { ...p, x: p.x + nudgeOffset.x, y: p.y + nudgeOffset.y } }
      : state;
    drawGame(ctx, drawState);
    drawMinimap(minimapCtx, state);
    syncHud();
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.add('hidden');
  }
  requestAnimationFrame(frame);
}

// Boot: a screenshot staging (?shot=cover|menu|deep|win) or the menu.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
state = newRun(0);
if (shot) {
  stageScreenshot(shot, {
    startLevel, showMenu, finishLevel, useHint, useFlare, updateObjective,
    getState: () => state,
    setMode: (m) => { mode = m; },
    hideBanner, toast, syncHud, revealAround, arriveAtCell,
  });
} else {
  showMenu();
}
syncHud();
requestAnimationFrame(frame);
