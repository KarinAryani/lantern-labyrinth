// Lantern Labyrinth — game state, input and the run itself.
// You are the last lantern keeper: relight each procedurally carved maze,
// gather the gate keys hidden in its dead ends, and reach the EXIT gate
// before your oil runs dry. Wrong turns burn oil; embers feed the flame;
// the map fills in as you explore, and every run is timed and counted.

import { DIFFICULTIES, levelSpec } from './config.js';
import { Rng } from './rng.js';
import { Maze, CARVERS, braidMaze, deadEnds, farthestCell, findPath, floodDistances } from './maze.js';
import { LanternAudio } from './audio.js';
import { Particles } from './particles.js';
import { drawGame, mazeGeometry, difficultyCardRects } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const audio = new LanternAudio();

const state = {
  screen: 'title',
  difficulty: DIFFICULTIES.flame,
  seed: params.get('seed') || String(Math.floor(Math.random() * 1e9)),
  level: 1,
  spec: null,
  maze: null,
  carverName: '',
  start: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  keys: [],
  embers: [],
  keysHeld: 0,
  keysNeeded: 0,
  embersTaken: 0,
  explored: null,
  exploredFrac: 0,
  lightDist: null,
  lightRadius: 4,
  player: { x: 0.5, y: 0.5, angle: 0, moving: false, stepPhase: 0 },
  time: 0,
  moves: 0,
  score: 0,
  oil: 100,
  par: 0,
  stars: 0,
  hintPath: null,
  hintUntil: 0,
  message: '',
  messageUntil: 0,
  gateOpen: false,
  now: 0,
  particles: new Particles(),
};

let wallSegments = [];
let walkPath = [];
let started = false;
let lastCell = { x: 0, y: 0 };
let oilWarned = false;
let gateWarnedAt = -9;
const keysDown = new Set();

function announce(message) {
  state.message = message;
  state.messageUntil = state.now + 3.4;
  statusEl.textContent = message;
}

function buildLevel(level) {
  const spec = levelSpec(level, state.difficulty);
  const rng = new Rng(`${state.seed}:level:${level}:${state.difficulty.id}`);
  const carver = CARVERS[spec.carverIndex];
  const maze = new Maze(spec.cols, spec.rows);
  carver.carve(maze, rng);
  braidMaze(maze, rng, spec.braid);

  state.level = level;
  state.spec = spec;
  state.maze = maze;
  state.carverName = carver.name;
  state.start = { x: 0, y: spec.rows - 1 };
  const far = farthestCell(maze, state.start.x, state.start.y);
  state.exit = { x: far.x, y: far.y };
  state.keysNeeded = spec.keys;
  state.keys = placeKeys(maze, rng, spec);
  state.embers = placeEmbers(maze, rng, spec);
  state.keysHeld = 0;
  state.embersTaken = 0;
  state.explored = new Uint8Array(spec.cols * spec.rows);
  state.lightDist = new Int32Array(spec.cols * spec.rows).fill(-1);
  state.player = { x: state.start.x + 0.5, y: state.start.y + 0.5, angle: -Math.PI / 2, moving: false, stepPhase: 0 };
  state.time = 0;
  state.moves = 0;
  state.oil = 100;
  state.hintPath = null;
  state.gateOpen = false;
  state.stars = 0;
  started = false;
  oilWarned = false;
  walkPath = [];
  lastCell = { ...state.start };
  wallSegments = collectWallSegments(maze);
  state.par = parRouteLength();
  refreshLight();
}

function placeKeys(maze, rng, spec) {
  const dist = floodDistances(maze, state.start.x, state.start.y);
  const ends = deadEnds(maze)
    .filter((c) => !(c.x === state.exit.x && c.y === state.exit.y))
    .sort((a, b) => dist[maze.index(b.x, b.y)] - dist[maze.index(a.x, a.y)]);
  const chosen = [];
  for (const cell of ends) {
    if (chosen.length >= spec.keys) break;
    if (chosen.every((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) >= 6)) {
      chosen.push({ x: cell.x, y: cell.y, taken: false });
    }
  }
  while (chosen.length < spec.keys) {
    const cell = { x: rng.int(0, spec.cols - 1), y: rng.int(0, spec.rows - 1) };
    if (dist[maze.index(cell.x, cell.y)] > spec.cols
      && chosen.every((c) => c.x !== cell.x || c.y !== cell.y)) {
      chosen.push({ ...cell, taken: false });
    }
  }
  return chosen;
}

function placeEmbers(maze, rng, spec) {
  const taken = new Set([
    maze.index(state.start.x, state.start.y),
    maze.index(state.exit.x, state.exit.y),
    ...state.keys.map((k) => maze.index(k.x, k.y)),
  ]);
  const embers = [];
  let guard = 0;
  while (embers.length < spec.embers && guard++ < 4000) {
    const cell = { x: rng.int(0, spec.cols - 1), y: rng.int(0, spec.rows - 1) };
    const idx = maze.index(cell.x, cell.y);
    if (taken.has(idx)) continue;
    taken.add(idx);
    embers.push({ ...cell, taken: false });
  }
  return embers;
}

function collectWallSegments(maze) {
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[maze.index(x, y)];
      if (walls & 1) segments.push([x, y, x + 1, y]);
      if (walls & 8) segments.push([x, y, x, y + 1]);
      if (y === maze.rows - 1 && walls & 4) segments.push([x, y + 1, x + 1, y + 1]);
      if (x === maze.cols - 1 && walls & 2) segments.push([x + 1, y, x + 1, y + 1]);
    }
  }
  return segments;
}

// Par: the shortest honest route — start, each key in nearest order, gate.
function parRouteLength() {
  let at = state.start;
  let total = 0;
  const remaining = [...state.keys];
  while (remaining.length) {
    let best = null;
    for (const key of remaining) {
      const path = findPath(state.maze, at.x, at.y, key.x, key.y);
      if (path && (!best || path.length < best.path.length)) best = { key, path };
    }
    total += best.path.length - 1;
    at = best.key;
    remaining.splice(remaining.indexOf(best.key), 1);
  }
  total += findPath(state.maze, at.x, at.y, state.exit.x, state.exit.y).length - 1;
  return total;
}

function refreshLight() {
  const base = state.difficulty.lightRadius;
  const oilScale = state.oil <= 0 ? 0.42 : state.oil < 22 ? 0.74 : 1;
  state.lightRadius = base * oilScale;
  const cellX = Math.floor(state.player.x);
  const cellY = Math.floor(state.player.y);
  state.lightDist = floodDistances(state.maze, cellX, cellY, Math.ceil(state.lightRadius) + 1);
  let lit = 0;
  for (let i = 0; i < state.explored.length; i++) {
    if (state.lightDist[i] >= 0 && state.lightDist[i] <= state.lightRadius + 0.6) {
      state.explored[i] = 1;
    }
    if (state.explored[i]) lit++;
  }
  state.exploredFrac = lit / state.explored.length;
}

function circleHitsWall(x, y, radius) {
  for (const [x1, y1, x2, y2] of wallSegments) {
    if (x < Math.min(x1, x2) - radius || x > Math.max(x1, x2) + radius) continue;
    if (y < Math.min(y1, y2) - radius || y > Math.max(y1, y2) + radius) continue;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    const px = x1 + t * dx - x;
    const py = y1 + t * dy - y;
    if (px * px + py * py < radius * radius) return true;
  }
  return false;
}

function movePlayer(dx, dy, dt, sprinting) {
  const speed = (sprinting ? 6.9 : 4.7) * (state.oil <= 0 ? 0.76 : 1);
  const radius = 0.3;
  const stepX = dx * speed * dt;
  const stepY = dy * speed * dt;
  let moved = false;
  if (stepX && !circleHitsWall(state.player.x + stepX, state.player.y, radius)) {
    state.player.x += stepX;
    moved = true;
  }
  if (stepY && !circleHitsWall(state.player.x, state.player.y + stepY, radius)) {
    state.player.y += stepY;
    moved = true;
  }
  state.player.moving = moved;
  if (moved) {
    started = true;
    const targetAngle = Math.atan2(dy, dx);
    let turn = targetAngle - state.player.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    state.player.angle += turn * Math.min(1, dt * 14);
    const before = Math.floor(state.player.stepPhase);
    state.player.stepPhase += dt * speed * 1.55;
    if (Math.floor(state.player.stepPhase) !== before) audio.footstep(sprinting);
    const geo = mazeGeometry(state.spec);
    state.particles.trail(geo.ox + state.player.x * geo.cell, geo.oy + state.player.y * geo.cell);
  }
  return moved;
}

function onEnterCell(cellX, cellY) {
  state.moves++;
  for (const ember of state.embers) {
    if (!ember.taken && ember.x === cellX && ember.y === cellY) {
      ember.taken = true;
      state.embersTaken++;
      state.oil = Math.min(100, state.oil + 13);
      state.score += Math.round(50 * state.difficulty.scoreScale);
      audio.ember();
      burstAtCell(cellX, cellY, '#ffb347');
      announce('Ember lit — oil +13, score +50');
    }
  }
  for (const key of state.keys) {
    if (!key.taken && key.x === cellX && key.y === cellY) {
      key.taken = true;
      state.keysHeld++;
      state.score += Math.round(250 * state.difficulty.scoreScale);
      audio.key();
      burstAtCell(cellX, cellY, '#ffd166');
      if (state.keysHeld >= state.keysNeeded) {
        state.gateOpen = true;
        audio.gateUnlock();
        announce('All gate keys gathered — the EXIT gate is open!');
      } else {
        announce(`Gate key ${state.keysHeld} of ${state.keysNeeded} — keep exploring`);
      }
    }
  }
  if (cellX === state.exit.x && cellY === state.exit.y) {
    if (state.keysHeld >= state.keysNeeded) winLevel();
    else if (state.now - gateWarnedAt > 4) {
      gateWarnedAt = state.now;
      audio.bump();
      announce(`The gate is chained — ${state.keysNeeded - state.keysHeld} key(s) still hidden in dead ends`);
    }
  }
}

function burstAtCell(cellX, cellY, color) {
  const geo = mazeGeometry(state.spec);
  state.particles.burstAt(geo.ox + (cellX + 0.5) * geo.cell, geo.oy + (cellY + 0.5) * geo.cell, color);
}

function winLevel() {
  const oilBonus = Math.round(Math.max(0, state.oil) * 5);
  const routeBonus = Math.max(0, Math.round((state.par * 1.6 - state.moves) * 4));
  state.score += Math.round((500 + oilBonus + routeBonus) * state.difficulty.scoreScale);
  state.stars = state.moves <= state.par * 1.25 && state.oil > 25 ? 3
    : state.moves <= state.par * 1.8 ? 2 : 1;
  state.screen = 'win';
  audio.win();
  burstAtCell(state.exit.x, state.exit.y, '#5df2b8');
  burstAtCell(state.exit.x, state.exit.y, '#ffd166');
  announce(`Level ${state.level} relit in ${state.moves} moves — ${state.stars} stars`);
  saveBest();
}

function saveBest() {
  try {
    const key = `lantern-labyrinth-best-${state.difficulty.id}`;
    const best = JSON.parse(localStorage.getItem(key) || '{}');
    if (!best.level || state.level > best.level) {
      localStorage.setItem(key, JSON.stringify({ level: state.level, score: state.score }));
    }
  } catch { /* private mode: bests simply do not persist */ }
}

function showHint() {
  if (state.screen !== 'play') return;
  const cellX = Math.floor(state.player.x);
  const cellY = Math.floor(state.player.y);
  const targets = state.keys.filter((k) => !k.taken);
  let best = null;
  for (const target of targets.length ? targets : [state.exit]) {
    const path = findPath(state.maze, cellX, cellY, target.x, target.y);
    if (path && (!best || path.length < best.length)) best = path;
  }
  if (!best) return;
  state.hintPath = best;
  state.hintUntil = state.now + 5;
  state.score = Math.max(0, state.score - 150);
  audio.hint();
  announce(targets.length ? 'Hint trail lit — follow it to a gate key (−150)' : 'Hint trail lit — follow it to the EXIT gate (−150)');
}

function update(dt) {
  state.now += dt;
  state.particles.update(dt);
  if (state.screen !== 'play') return;

  let dx = 0;
  let dy = 0;
  if (keysDown.has('left')) dx -= 1;
  if (keysDown.has('right')) dx += 1;
  if (keysDown.has('up')) dy -= 1;
  if (keysDown.has('down')) dy += 1;
  const sprinting = keysDown.has('sprint');
  if (dx || dy) {
    walkPath = [];
    const len = Math.hypot(dx, dy);
    movePlayer(dx / len, dy / len, dt, sprinting);
  } else if (walkPath.length) {
    const target = walkPath[0];
    const tx = target.x + 0.5 - state.player.x;
    const ty = target.y + 0.5 - state.player.y;
    const dist = Math.hypot(tx, ty);
    if (dist < 0.09) walkPath.shift();
    else movePlayer(tx / dist, ty / dist, dt, sprinting);
  } else {
    state.player.moving = false;
  }

  if (started) {
    state.time += dt;
    state.oil -= state.difficulty.oilDrain * dt * (sprinting && state.player.moving ? 1.9 : 1);
    if (state.oil < 22 && !oilWarned) {
      oilWarned = true;
      audio.oilLow();
      announce('Oil low — the light is shrinking. Find an ember!');
    }
    if (state.oil <= 0) state.oil = 0;
  }

  const cellX = Math.floor(state.player.x);
  const cellY = Math.floor(state.player.y);
  if (cellX !== lastCell.x || cellY !== lastCell.y) {
    lastCell = { x: cellX, y: cellY };
    onEnterCell(cellX, cellY);
  }
  refreshLight();
}

function startGame(difficultyId) {
  if (difficultyId) state.difficulty = DIFFICULTIES[difficultyId];
  state.score = 0;
  buildLevel(1);
  state.screen = 'play';
  audio.ensure();
  announce(`Level 1 — ${state.spec.theme.name}. Find ${state.keysNeeded} gate keys, then the EXIT gate.`);
  canvas.focus();
}

function nextLevel() {
  buildLevel(state.level + 1);
  state.screen = 'play';
  announce(`Level ${state.level} — ${state.spec.theme.name}, carved by ${state.carverName}.`);
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

window.addEventListener('keydown', (event) => {
  audio.ensure();
  if (KEYMAP[event.code]) {
    keysDown.add(KEYMAP[event.code]);
    event.preventDefault();
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    if (state.screen === 'title') startGame();
    else if (state.screen === 'win') nextLevel();
    event.preventDefault();
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (state.screen === 'play') state.screen = 'pause';
    else if (state.screen === 'pause') state.screen = 'play';
  } else if (event.code === 'KeyR' && state.screen !== 'title') {
    buildLevel(state.level);
    state.screen = 'play';
    announce('Level restarted — same labyrinth, fresh oil.');
  } else if (event.code === 'KeyH') {
    showHint();
  } else if (event.code === 'KeyM') {
    announce(audio.toggleMute() ? 'Sound off' : 'Sound on');
  } else if (state.screen === 'title' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    startGame(['ember', 'flame', 'inferno'][Number(event.code.slice(-1)) - 1]);
  }
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) keysDown.delete(KEYMAP[event.code]);
});

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (canvas.width / rect.width);
  const y = (event.clientY - rect.top) * (canvas.height / rect.height);
  if (state.screen === 'title') {
    const card = difficultyCardRects().find((c) => x >= c.x && x <= c.x + c.width && y >= c.y && y <= c.y + c.height);
    startGame(card ? card.id : undefined);
    return;
  }
  if (state.screen === 'win') { nextLevel(); return; }
  if (state.screen === 'pause') { state.screen = 'play'; return; }
  // Click-to-walk: pathfind through corridors the lantern has already lit.
  const geo = mazeGeometry(state.spec);
  const cellX = Math.floor((x - geo.ox) / geo.cell);
  const cellY = Math.floor((y - geo.oy) / geo.cell);
  if (!state.maze.inside(cellX, cellY)) return;
  if (!state.explored[state.maze.index(cellX, cellY)]) {
    announce('That corridor is still dark — walk closer to light it first.');
    return;
  }
  const path = findPath(state.maze, Math.floor(state.player.x), Math.floor(state.player.y), cellX, cellY);
  if (path && path.length > 1) {
    walkPath = path.slice(1);
    started = true;
  }
});

// Screenshot staging: ?shot=cover|gate|win|deep&seed=… walks the keeper
// along the honest route (keys first, then the gate) so each screenshot is
// a real moment of play — fog, filling map, timer and counters included.
function stageShot(kind) {
  const setups = {
    cover: { difficulty: 'flame', level: 2, fraction: 0.78, untilExitLit: true },
    gate: { difficulty: 'flame', level: 1, fraction: 1, holdBack: 2 },
    win: { difficulty: 'flame', level: 3, fraction: 1 },
    deep: { difficulty: 'inferno', level: 6, fraction: 0.52 },
  };
  const setup = setups[kind] || setups.cover;
  state.difficulty = DIFFICULTIES[setup.difficulty];
  state.score = 0;
  buildLevel(setup.level);
  state.screen = 'play';
  started = true;

  const route = [];
  let at = state.start;
  const remaining = [...state.keys];
  while (remaining.length) {
    let best = null;
    for (const key of remaining) {
      const path = findPath(state.maze, at.x, at.y, key.x, key.y);
      if (path && (!best || path.length < best.path.length)) best = { key, path };
    }
    route.push(...best.path.slice(1));
    at = best.key;
    remaining.splice(remaining.indexOf(best.key), 1);
  }
  route.push(...findPath(state.maze, at.x, at.y, state.exit.x, state.exit.y).slice(1));

  let steps = Math.min(route.length, Math.floor(route.length * setup.fraction));
  if (setup.holdBack) steps = Math.max(0, route.length - setup.holdBack);
  const walkStep = (i) => {
    const cell = route[i];
    state.player.x = cell.x + 0.5;
    state.player.y = cell.y + 0.5;
    const next = route[i + 1];
    if (next) state.player.angle = Math.atan2(next.y - cell.y, next.x - cell.x);
    state.time += 0.41;
    state.oil -= state.difficulty.oilDrain * 0.41;
    lastCell = { ...cell };
    onEnterCell(cell.x, cell.y);
    refreshLight();
  };
  for (let i = 0; i < steps; i++) walkStep(i);
  // The cover must show the marked way out: keep walking the honest route
  // until the lantern actually lights the gate cell.
  while (setup.untilExitLit && steps < route.length - 6
    && !state.explored[state.maze.index(state.exit.x, state.exit.y)]) {
    walkStep(steps++);
  }
  state.now = 12.4;
  state.particles.list = [];
  burstAtCell(Math.floor(state.player.x), Math.floor(state.player.y), '#ffcf87');
  if (kind === 'gate' || kind === 'cover') {
    announce(state.keysHeld >= state.keysNeeded
      ? 'All gate keys gathered — the EXIT gate is open!'
      : `${state.keysHeld} of ${state.keysNeeded} gate keys lit — mind the oil!`);
  }
  refreshLight();
}

buildLevel(1);
if (params.get('shot')) stageShot(params.get('shot'));
else if (params.get('level')) {
  state.difficulty = DIFFICULTIES[params.get('difficulty')] || state.difficulty;
  buildLevel(Math.max(1, Number(params.get('level')) || 1));
  state.screen = 'play';
}

let lastFrame = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  if (!params.get('shot')) update(dt);
  else state.now += dt * 0.25; // staged shots breathe slowly, state stays put
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
canvas.focus();
