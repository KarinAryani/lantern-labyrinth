// Rendering for Lantern Labyrinth: the fogged maze under the keeper's
// lantern, the filling map, the timed-and-counted HUD, and every screen.

import { VIEW, MAZE_BOX, PANEL, DIFFICULTIES, formatTime } from './config.js';
import { DIRS } from './maze.js';
import { drawMotes } from './particles.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

export function mazeGeometry(spec) {
  const cell = Math.min(MAZE_BOX.width / spec.cols, MAZE_BOX.height / spec.rows);
  return {
    cell,
    ox: MAZE_BOX.x + (MAZE_BOX.width - cell * spec.cols) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.height - cell * spec.rows) / 2,
    width: cell * spec.cols,
    height: cell * spec.rows,
  };
}

export function difficultyCardRects() {
  return Object.keys(DIFFICULTIES).map((id, i) => ({
    id, x: 300 + i * 236, y: 452, width: 212, height: 104,
  }));
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill = 'rgba(10, 24, 36, 0.88)') {
  rounded(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 210, 240, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, { size = 16, color = '#eaf6ff', weight = 600, align = 'left', spacing = 0 } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, y);
  ctx.restore();
}

export function drawGame(ctx, state) {
  drawBackdrop(ctx, state);
  drawMaze(ctx, state);
  drawTopHud(ctx, state);
  drawSidePanel(ctx, state);
  if (state.message && state.now < state.messageUntil) drawToast(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  if (state.screen === 'pause') drawPause(ctx, state);
  if (state.screen === 'win') drawWin(ctx, state);
}

function drawBackdrop(ctx, state) {
  const grad = ctx.createRadialGradient(640, 330, 120, 640, 360, 900);
  grad.addColorStop(0, '#10293c');
  grad.addColorStop(0.55, '#081826');
  grad.addColorStop(1, '#03080f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.3) % VIEW.width;
    const y = (i * 97.7) % VIEW.height;
    ctx.globalAlpha = 0.12 + 0.3 * Math.abs(Math.sin(state.now * 0.6 + i));
    ctx.fillStyle = '#bfe6ff';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.restore();
}

function drawTopHud(ctx, state) {
  panel(ctx, 28, 20, 1224, 68);
  text(ctx, 'LANTERN LABYRINTH', 52, 54, { size: 25, weight: 800, color: '#ffd9a0', spacing: 2 });
  const chips = [
    ['LEVEL', `${state.level} · ${state.spec.theme.name.replace('The ', '')}`],
    ['TIME', formatTime(state.time)],
    ['MOVES', String(state.moves)],
    ['SCORE', String(state.score)],
  ];
  let x = 430;
  for (const [label, value] of chips) {
    text(ctx, label, x, 40, { size: 11, color: '#8fc3dd', weight: 700, spacing: 2 });
    text(ctx, value, x, 64, { size: 22, weight: 800 });
    x += label === 'LEVEL' ? 218 : 128;
  }
  // Lantern oil: the clock a wrong turn spends.
  const oilX = 1096;
  text(ctx, 'LANTERN OIL', oilX, 40, { size: 11, color: '#8fc3dd', weight: 700, spacing: 2 });
  rounded(ctx, oilX, 54, 128, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  const oilFrac = Math.max(0, Math.min(1, state.oil / 100));
  rounded(ctx, oilX, 54, 128 * oilFrac, 14, 7);
  ctx.fillStyle = state.oil < 22 ? '#ff6b5e' : '#ffb347';
  ctx.fill();
}

function cellRect(geo, x, y) {
  return [geo.ox + x * geo.cell, geo.oy + y * geo.cell, geo.cell, geo.cell];
}

function drawMaze(ctx, state) {
  const { spec, maze, explored } = state;
  const geo = mazeGeometry(spec);
  const theme = spec.theme;
  panel(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.width + 16, MAZE_BOX.height + 16, 'rgba(5, 14, 22, 0.92)');

  ctx.save();
  rounded(ctx, geo.ox, geo.oy, geo.width, geo.height, 8);
  ctx.clip();
  ctx.fillStyle = theme.fog;
  ctx.fillRect(geo.ox, geo.oy, geo.width, geo.height);

  // Floors: only where the lantern has been. Unexplored stays drowned dark,
  // pricked with faint glints so the fog itself reads as a place.
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      const [cx, cy, cell] = cellRect(geo, x, y);
      if (!explored[maze.index(x, y)]) {
        if ((x * 31 + y * 17) % 13 === 0) {
          ctx.fillStyle = 'rgba(150, 200, 235, 0.16)';
          ctx.fillRect(cx + cell * 0.46, cy + cell * 0.46, 2, 2);
        }
        continue;
      }
      ctx.fillStyle = (x + y) % 2 ? theme.floor : theme.floorAlt;
      ctx.fillRect(cx, cy, cell + 0.5, cell + 0.5);
      const light = state.lightDist[maze.index(x, y)];
      if (light >= 0) {
        const glow = Math.max(0, 1 - light / (state.lightRadius + 1.6));
        ctx.fillStyle = `rgba(255, 190, 110, ${(glow * 0.34).toFixed(3)})`;
        ctx.fillRect(cx, cy, cell + 0.5, cell + 0.5);
      }
    }
  }

  drawEmbers(ctx, state, geo);
  drawKeys(ctx, state, geo);
  if (state.hintPath && state.now < state.hintUntil) drawHintTrail(ctx, state, geo);
  drawWalls(ctx, state, geo);
  drawStartMarker(ctx, state, geo);
  drawKeeper(ctx, state, geo);
  drawExitGate(ctx, state, geo);
  state.particles.draw(ctx);
  drawLanternGlow(ctx, state, geo);
  ctx.restore();

  rounded(ctx, geo.ox, geo.oy, geo.width, geo.height, 8);
  ctx.strokeStyle = 'rgba(160, 220, 250, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawWalls(ctx, state, geo) {
  const { spec, maze, explored } = state;
  const theme = spec.theme;
  const wallWidth = Math.max(3.2, geo.cell * 0.17);
  const segments = [];
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      if (!explored[maze.index(x, y)]) continue;
      const [cx, cy, cell] = cellRect(geo, x, y);
      if (maze.hasWall(x, y, DIRS[0])) segments.push([cx, cy, cx + cell, cy]);
      if (maze.hasWall(x, y, DIRS[3])) segments.push([cx, cy, cx, cy + cell]);
      if (y === spec.rows - 1 && maze.hasWall(x, y, DIRS[2])) segments.push([cx, cy + cell, cx + cell, cy + cell]);
      if (x === spec.cols - 1 && maze.hasWall(x, y, DIRS[1])) segments.push([cx + cell, cy, cx + cell, cy + cell]);
    }
  }
  ctx.save();
  ctx.lineCap = 'round';
  for (const [pass, color, width, dy] of [
    [0, theme.wallShadow, wallWidth + 2.4, 2.2],
    [1, theme.wall, wallWidth, 0],
    [2, theme.wallTop, Math.max(1.4, wallWidth * 0.38), -wallWidth * 0.24],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + dy);
      ctx.lineTo(x2, y2 + dy);
    }
    ctx.stroke();
    void pass;
  }
  ctx.restore();
}

function drawStartMarker(ctx, state, geo) {
  const cx = geo.ox + (state.start.x + 0.5) * geo.cell;
  const cy = geo.oy + (state.start.y + 0.5) * geo.cell;
  ctx.save();
  ctx.strokeStyle = 'rgba(234, 246, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'START', cx + geo.cell * 0.42, cy, { size: Math.max(9, geo.cell * 0.3), align: 'left', color: 'rgba(234,246,255,0.8)', weight: 700 });
  ctx.restore();
}

function drawEmbers(ctx, state, geo) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const ember of state.embers) {
    if (ember.taken || !state.explored[state.maze.index(ember.x, ember.y)]) continue;
    const cx = geo.ox + (ember.x + 0.5) * geo.cell;
    const cy = geo.oy + (ember.y + 0.5) * geo.cell + Math.sin(state.now * 2.6 + ember.x * 1.7 + ember.y) * 2;
    const r = geo.cell * 0.17;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 3.4);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.85)');
    glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawKeyIcon(ctx, cx, cy, scale, color = '#ffd166') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - 6 * scale, cy, 5.2 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 1.5 * scale, cy);
  ctx.lineTo(cx + 11 * scale, cy);
  ctx.moveTo(cx + 6 * scale, cy);
  ctx.lineTo(cx + 6 * scale, cy + 5 * scale);
  ctx.moveTo(cx + 11 * scale, cy);
  ctx.lineTo(cx + 11 * scale, cy + 6.5 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawKeys(ctx, state, geo) {
  for (const key of state.keys) {
    if (key.taken || !state.explored[state.maze.index(key.x, key.y)]) continue;
    const cx = geo.ox + (key.x + 0.5) * geo.cell;
    const cy = geo.oy + (key.y + 0.5) * geo.cell + Math.sin(state.now * 2.2 + key.x) * 2.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, geo.cell * 0.85);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.5)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, geo.cell * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawKeyIcon(ctx, cx, cy, Math.max(0.85, geo.cell / 30));
  }
}

function drawExitGate(ctx, state, geo) {
  const { exit, spec } = state;
  if (!state.explored[state.maze.index(exit.x, exit.y)] && !state.gateOpen) return;
  const [cx0, cy0, cell] = cellRect(geo, exit.x, exit.y);
  const cx = cx0 + cell / 2;
  const unlocked = state.keysHeld >= state.keysNeeded;
  const pulse = 0.75 + 0.25 * Math.sin(state.now * 3.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, cy0 + cell / 2, 0, cx, cy0 + cell / 2, cell * 1.7);
  glow.addColorStop(0, unlocked ? `rgba(93, 242, 184, ${0.55 * pulse})` : 'rgba(255, 209, 102, 0.34)');
  glow.addColorStop(1, 'rgba(93, 242, 184, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx0 - cell, cy0 - cell, cell * 3, cell * 3);
  ctx.restore();

  // The gate itself: two pillars, an arch, and light spilling through.
  const w = cell * 0.78;
  const h = cell * 0.92;
  const gx = cx - w / 2;
  const gy = cy0 + cell - h;
  ctx.fillStyle = unlocked ? spec.theme.exit : '#8a6d3b';
  rounded(ctx, gx, gy, w, h, w * 0.42);
  ctx.fill();
  const doorGrad = ctx.createLinearGradient(gx, gy, gx, gy + h);
  doorGrad.addColorStop(0, unlocked ? '#eafff4' : '#5c4a26');
  doorGrad.addColorStop(1, unlocked ? spec.theme.exit : '#3a2d16');
  ctx.fillStyle = doorGrad;
  rounded(ctx, gx + w * 0.14, gy + h * 0.1, w * 0.72, h * 0.9, w * 0.34);
  ctx.fill();
  if (!unlocked) {
    ctx.strokeStyle = '#d9c08a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(gx + 2, gy + h * 0.34);
    ctx.lineTo(gx + w - 2, gy + h * 0.58);
    ctx.moveTo(gx + w - 2, gy + h * 0.34);
    ctx.lineTo(gx + 2, gy + h * 0.58);
    ctx.stroke();
  }
  // Label pill: the way out is findable at a glance, even shrunk.
  const label = unlocked ? 'EXIT' : `EXIT · ${state.keysNeeded - state.keysHeld} KEY${state.keysNeeded - state.keysHeld > 1 ? 'S' : ''}`;
  ctx.font = `800 ${Math.max(11, cell * 0.42)}px ${FONT}`;
  const labelW = ctx.measureText(label).width + 16;
  const labelY = Math.max(geo.oy + 13, gy - 15);
  rounded(ctx, cx - labelW / 2, labelY - 12, labelW, 24, 12);
  ctx.fillStyle = unlocked ? spec.theme.exit : '#ffd166';
  ctx.fill();
  text(ctx, label, cx, labelY + 1, { size: Math.max(11, cell * 0.42), weight: 800, color: '#06231a', align: 'center' });
}

function drawHintTrail(ctx, state, geo) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  state.hintPath.forEach((cellPos, i) => {
    const cx = geo.ox + (cellPos.x + 0.5) * geo.cell;
    const cy = geo.oy + (cellPos.y + 0.5) * geo.cell;
    const pulse = 0.45 + 0.4 * Math.sin(state.now * 5 - i * 0.55);
    ctx.globalAlpha = Math.max(0.12, pulse);
    ctx.fillStyle = '#a8ecff';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2.4, geo.cell * 0.11), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawKeeper(ctx, state, geo) {
  const p = state.player;
  const cx = geo.ox + p.x * geo.cell;
  const cy = geo.oy + p.y * geo.cell;
  const bob = p.moving ? Math.sin(p.stepPhase * 2) * geo.cell * 0.045 : Math.sin(state.now * 2) * 1.2;
  const r = geo.cell * 0.34;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.95, r * 0.85, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  cloak.addColorStop(0, '#ff9d5c');
  cloak.addColorStop(1, '#c94f30');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.15 + bob);
  ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.1 + bob, cx + r * 0.78, cy + r * 0.95);
  ctx.quadraticCurveTo(cx, cy + r * 0.62, cx - r * 0.78, cy + r * 0.95);
  ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.1 + bob, cx, cy - r * 1.15 + bob);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#7a2d1c';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.52 + bob, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(p.angle) * r * 0.14, cy - r * 0.46 + bob, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held toward the way the keeper faces.
  const lx = cx + Math.cos(p.angle) * r * 1.05;
  const ly = cy + Math.sin(p.angle) * r * 0.55 + bob + Math.sin(state.now * 3.1) * 1.6;
  ctx.strokeStyle = '#5c3a1e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(p.angle) * r * 0.5, cy - r * 0.1 + bob);
  ctx.lineTo(lx, ly - r * 0.42);
  ctx.stroke();
  ctx.fillStyle = '#3a2a16';
  rounded(ctx, lx - r * 0.3, ly - r * 0.42, r * 0.6, r * 0.84, 3);
  ctx.fill();
  const flame = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 0.5);
  flame.addColorStop(0, '#fff6d8');
  flame.addColorStop(0.55, '#ffc46b');
  flame.addColorStop(1, 'rgba(255, 140, 40, 0.15)');
  ctx.fillStyle = flame;
  rounded(ctx, lx - r * 0.2, ly - r * 0.3, r * 0.4, r * 0.6, 3);
  ctx.fill();
  ctx.restore();
  drawMotes(ctx, cx, cy, geo.cell * state.lightRadius * 0.72, state.now);
}

function drawLanternGlow(ctx, state, geo) {
  const cx = geo.ox + state.player.x * geo.cell;
  const cy = geo.oy + state.player.y * geo.cell;
  const radius = geo.cell * (state.lightRadius + 1.1);
  const flicker = 1 + Math.sin(state.now * 7.3) * 0.012 + Math.sin(state.now * 13.7) * 0.008;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * flicker);
  glow.addColorStop(0, 'rgba(255, 205, 130, 0.30)');
  glow.addColorStop(0.45, 'rgba(255, 170, 90, 0.13)');
  glow.addColorStop(1, 'rgba(255, 150, 70, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();
}

function drawSidePanel(ctx, state) {
  panel(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height);
  const x = PANEL.x + 22;
  text(ctx, 'MAP', x, PANEL.y + 30, { size: 19, weight: 800, color: '#ffd9a0', spacing: 3 });
  text(ctx, 'fills as you explore', x + 64, PANEL.y + 31, { size: 13.5, color: '#8fc3dd' });
  text(ctx, `${Math.round(state.exploredFrac * 100)}% lit`, PANEL.x + PANEL.width - 22, PANEL.y + 30,
    { size: 15, weight: 800, align: 'right', color: state.spec.theme.accent });
  drawMinimap(ctx, state, x, PANEL.y + 52, PANEL.width - 44, 196);

  let y = PANEL.y + 276;
  text(ctx, 'OBJECTIVE', x, y, { size: 12, weight: 800, color: '#8fc3dd', spacing: 2 });
  y += 26;
  const objective = state.keysHeld >= state.keysNeeded
    ? 'The gate is open — walk into the light!'
    : `Find ${state.keysNeeded - state.keysHeld} more gate key${state.keysNeeded - state.keysHeld > 1 ? 's' : ''} in the dead ends, then reach the EXIT gate.`;
  y = wrapText(ctx, objective, x, y, PANEL.width - 44, 19, { size: 15.5, color: '#eaf6ff' }) + 8;

  // Key pips.
  text(ctx, 'GATE KEYS', x, y, { size: 12, weight: 800, color: '#8fc3dd', spacing: 2 });
  const pipGap = state.keysNeeded > 4 ? 36 : 44;
  for (let i = 0; i < state.keysNeeded; i++) {
    drawKeyIcon(ctx, x + 112 + i * pipGap, y, 1.05, i < state.keysHeld ? '#ffd166' : 'rgba(255,209,102,0.28)');
  }
  y += 34;
  const stats = [
    ['Par route', `${state.par} moves`],
    ['Embers lit', `${state.embersTaken} / ${state.embers.length}`],
    ['Carver', state.carverName],
    ['Difficulty', state.difficulty.label],
  ];
  for (const [label, value] of stats) {
    text(ctx, label, x, y, { size: 14.5, color: '#8fc3dd' });
    text(ctx, value, PANEL.x + PANEL.width - 22, y, { size: 14.5, weight: 700, align: 'right' });
    y += 25;
  }
  y += 6;
  ctx.strokeStyle = 'rgba(140, 210, 240, 0.22)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(PANEL.x + PANEL.width - 22, y);
  ctx.stroke();
  y += 26;
  const controls = [
    'WASD / arrows — walk    Shift — sprint',
    'Click a corridor — walk there',
    'H — hint trail (−150)    R — restart',
    'P — pause    M — mute',
  ];
  for (const line of controls) {
    text(ctx, line, x, y, { size: 13.5, color: '#b9d9ea' });
    y += 22;
  }
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { spec, maze, explored } = state;
  const cell = Math.min(w / spec.cols, h / spec.rows);
  const ox = x + (w - cell * spec.cols) / 2;
  const oy = y + (h - cell * spec.rows) / 2;
  rounded(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(3, 10, 17, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 210, 240, 0.3)';
  ctx.stroke();
  for (let cy = 0; cy < spec.rows; cy++) {
    for (let cx = 0; cx < spec.cols; cx++) {
      if (!explored[maze.index(cx, cy)]) continue;
      ctx.fillStyle = spec.theme.floorAlt;
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.4, cell + 0.4);
    }
  }
  ctx.strokeStyle = spec.theme.wallTop;
  ctx.lineWidth = Math.max(1, cell * 0.16);
  ctx.beginPath();
  for (let cy = 0; cy < spec.rows; cy++) {
    for (let cx = 0; cx < spec.cols; cx++) {
      if (!explored[maze.index(cx, cy)]) continue;
      const px = ox + cx * cell;
      const py = oy + cy * cell;
      if (maze.hasWall(cx, cy, DIRS[0])) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (maze.hasWall(cx, cy, DIRS[3])) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (cy === spec.rows - 1 && maze.hasWall(cx, cy, DIRS[2])) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (cx === spec.cols - 1 && maze.hasWall(cx, cy, DIRS[1])) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of state.keys) {
    if (!key.taken && explored[maze.index(key.x, key.y)]) dot(key.x, key.y, '#ffd166', Math.max(2.2, cell * 0.24));
  }
  if (explored[maze.index(state.exit.x, state.exit.y)] || state.gateOpen) {
    const pulse = 1 + 0.25 * Math.sin(state.now * 4);
    dot(state.exit.x, state.exit.y, spec.theme.exit, Math.max(3.4, cell * 0.36) * pulse);
    const exitLabelX = Math.max(x + 20, Math.min(x + w - 20, ox + (state.exit.x + 0.5) * cell));
    text(ctx, 'EXIT', exitLabelX, Math.max(y + 10, oy + state.exit.y * cell - 9),
      { size: 10.5, weight: 800, align: 'center', color: spec.theme.exit });
  }
  dot(state.player.x - 0.5, state.player.y - 0.5, '#ffffff', Math.max(3, cell * 0.3));
  dot(state.player.x - 0.5, state.player.y - 0.5, '#ff9d5c', Math.max(1.8, cell * 0.18));
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, style) {
  ctx.font = `${style.weight ?? 600} ${style.size}px ${FONT}`;
  const words = value.split(' ');
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      text(ctx, line, x, y, style);
      y += lineHeight;
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) text(ctx, line, x, y, style);
  return y + lineHeight;
}

function drawToast(ctx, state) {
  const label = state.message;
  ctx.font = `700 19px ${FONT}`;
  const w = ctx.measureText(label).width + 44;
  const x = MAZE_BOX.x + MAZE_BOX.width / 2 - w / 2;
  panel(ctx, x, MAZE_BOX.y + 16, w, 42, 'rgba(8, 26, 38, 0.94)');
  text(ctx, label, MAZE_BOX.x + MAZE_BOX.width / 2, MAZE_BOX.y + 38, { size: 19, weight: 700, align: 'center', color: '#ffe9b0' });
}

function dimOverlay(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(3, 9, 16, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, state) {
  dimOverlay(ctx, 0.58);
  text(ctx, 'LANTERN', 640, 168, { size: 92, weight: 900, align: 'center', color: '#ffd9a0', spacing: 6 });
  text(ctx, 'LABYRINTH', 640, 252, { size: 92, weight: 900, align: 'center', color: '#eaf6ff', spacing: 10 });
  text(ctx, 'You are the last lantern keeper. Relight the drowned maze, gather the gate keys',
    640, 318, { size: 20, align: 'center', color: '#cfe9f7' });
  text(ctx, 'from its dead ends, and reach the EXIT gate before your oil runs dry.',
    640, 346, { size: 20, align: 'center', color: '#cfe9f7' });
  text(ctx, 'Every run is timed and counted — wrong turns burn oil, embers feed the flame.',
    640, 382, { size: 16.5, align: 'center', color: '#8fc3dd' });
  for (const card of difficultyCardRects()) {
    const diff = DIFFICULTIES[card.id];
    const selected = state.difficulty.id === card.id;
    panel(ctx, card.x, card.y, card.width, card.height,
      selected ? 'rgba(64, 42, 14, 0.95)' : 'rgba(10, 24, 36, 0.92)');
    if (selected) {
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 3;
      rounded(ctx, card.x, card.y, card.width, card.height, 16);
      ctx.stroke();
    }
    text(ctx, diff.label, card.x + card.width / 2, card.y + 30,
      { size: 26, weight: 900, align: 'center', color: selected ? '#ffd166' : '#eaf6ff', spacing: 2 });
    text(ctx, diff.tagline, card.x + card.width / 2, card.y + 58,
      { size: 13.5, align: 'center', color: '#a9cede' });
    text(ctx, `${diff.keys} gate keys · light ${diff.lightRadius.toFixed(1)}`,
      card.x + card.width / 2, card.y + 82, { size: 13, align: 'center', color: '#8fc3dd' });
  }
  text(ctx, 'Click a flame to begin  ·  WASD / arrows or click-to-walk  ·  H hint  ·  Shift sprint',
    640, 606, { size: 16, align: 'center', color: '#b9d9ea' });
  text(ctx, 'Seeded mazes: add ?seed=anything to the address to replay a labyrinth.',
    640, 638, { size: 13.5, align: 'center', color: '#6f9db8' });
}

function drawPause(ctx, state) {
  dimOverlay(ctx, 0.55);
  panel(ctx, 440, 250, 400, 210);
  text(ctx, 'PAUSED', 640, 310, { size: 44, weight: 900, align: 'center', color: '#ffd9a0', spacing: 4 });
  text(ctx, `Level ${state.level} · ${formatTime(state.time)} · ${state.moves} moves`,
    640, 356, { size: 18, align: 'center', color: '#cfe9f7' });
  text(ctx, 'P or Esc to keep walking · R to restart the level',
    640, 398, { size: 15, align: 'center', color: '#8fc3dd' });
}

export function drawStars(ctx, cx, cy, stars, scale = 1) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 64 * scale;
    ctx.save();
    ctx.translate(x, cy);
    ctx.scale(scale, scale);
    ctx.beginPath();
    for (let point = 0; point < 10; point++) {
      const r = point % 2 ? 11 : 26;
      const angle = -Math.PI / 2 + point * Math.PI / 5;
      ctx[point ? 'lineTo' : 'moveTo'](Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fillStyle = i < stars ? '#ffd166' : 'rgba(255, 209, 102, 0.18)';
    ctx.fill();
    ctx.strokeStyle = i < stars ? '#ffedb0' : 'rgba(255,209,102,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawWin(ctx, state) {
  dimOverlay(ctx, 0.5);
  panel(ctx, 390, 150, 500, 430, 'rgba(8, 28, 34, 0.96)');
  text(ctx, 'THE GATE OPENS', 640, 212, { size: 42, weight: 900, align: 'center', color: '#5df2b8', spacing: 2 });
  text(ctx, `Level ${state.level} relit — ${state.spec.theme.name}`,
    640, 252, { size: 17, align: 'center', color: '#cfe9f7' });
  drawStars(ctx, 640, 308, state.stars, 1);
  const rows = [
    ['Time', formatTime(state.time)],
    ['Moves', `${state.moves}  (par ${state.par})`],
    ['Map lit', `${Math.round(state.exploredFrac * 100)}%`],
    ['Embers', `${state.embersTaken} / ${state.embers.length}`],
    ['Oil left', `${Math.max(0, Math.round(state.oil))}%`],
    ['Score', String(state.score)],
  ];
  let y = 366;
  for (const [label, value] of rows) {
    text(ctx, label, 480, y, { size: 17, color: '#8fc3dd' });
    text(ctx, value, 800, y, { size: 17, weight: 800, align: 'right' });
    y += 30;
  }
  text(ctx, 'Enter / click — descend to the next labyrinth',
    640, y + 14, { size: 16, weight: 700, align: 'center', color: '#ffd9a0' });
}
