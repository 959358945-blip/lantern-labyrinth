// render.js — drawing the labyrinth: stone walls with lit tops, a lantern
// that pushes back the dark, explored corridors remembered dimly, and the
// sidebar map that inks itself in as you explore.

import { TILE } from './config.js';
import { hasWall, DIRS } from './maze.js';

const VIEW_W = 920;
const VIEW_H = 760;

/** Camera centred on the player, clamped so the maze fills the frame. */
export function cameraFor(state) {
  const worldW = state.maze.cols * TILE;
  const worldH = state.maze.rows * TILE;
  const px = (state.player.x + 0.5) * TILE;
  const py = (state.player.y + 0.5) * TILE;
  return {
    x: worldW <= VIEW_W ? (worldW - VIEW_W) / 2 : clamp(px - VIEW_W / 2, -24, worldW - VIEW_W + 24),
    y: worldH <= VIEW_H ? (worldH - VIEW_H) / 2 : clamp(py - VIEW_H / 2, -24, worldH - VIEW_H + 24),
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** How brightly a cell is lit right now: 1 in the lantern glow, 0 in the dark. */
export function lightAt(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const radius = state.level.lantern + (state.flare > 0 ? 5.5 : 0);
  const flicker = 1 + Math.sin(state.time * 7.3) * 0.025 + Math.sin(state.time * 13.7) * 0.015;
  const d = Math.hypot(dx, dy) / (radius * flicker);
  if (d >= 1) return 0;
  return Math.pow(1 - d, 1.35);
}

export function drawGame(ctx, state) {
  const cam = cameraFor(state);
  ctx.save();
  ctx.fillStyle = '#0d1126';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.translate(-cam.x, -cam.y);
  drawFloor(ctx, state);
  drawHintThread(ctx, state);
  drawBreadcrumbs(ctx, state);
  drawPickups(ctx, state);
  drawExitGate(ctx, state);
  drawWalls(ctx, state);
  drawWisps(ctx, state);
  drawPlayer(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();
  drawDarkness(ctx, state, cam);
  drawVignette(ctx, state);
}

function cellRect(x, y) {
  return [x * TILE, y * TILE, TILE, TILE];
}

function drawFloor(ctx, state) {
  const { maze, level, explored } = state;
  for (const cell of maze.cells) {
    const known = explored.has(cell.x + ',' + cell.y);
    // explored corridors stay readable in dim memory-light; the lantern is brighter
    const light = Math.max(lightAt(state, cell.x, cell.y), known ? 0.46 : 0);
    if (!known && light <= 0) continue;
    const [rx, ry] = cellRect(cell.x, cell.y);
    ctx.fillStyle = shade(level.theme.floor, 0.72 + light * 1.05);
    ctx.fillRect(rx, ry, TILE, TILE);
    // stone slab seams and a worn centre, chequered by cell parity
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(rx + 0.5, ry + 0.5, TILE - 1, TILE - 1);
    if ((cell.x + cell.y) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(rx + 4, ry + 4, TILE - 8, TILE - 8);
    }
    if (light > 0.25) {
      ctx.fillStyle = `rgba(255,196,96,${(light - 0.25) * 0.16})`;
      ctx.fillRect(rx, ry, TILE, TILE);
    }
  }
}

function drawWalls(ctx, state) {
  const { maze, level, explored } = state;
  const thickness = 11;
  for (const cell of maze.cells) {
    const known = explored.has(cell.x + ',' + cell.y);
    const light = Math.max(lightAt(state, cell.x, cell.y), known ? 0.5 : 0);
    if (!known && light <= 0) continue;
    const [rx, ry] = cellRect(cell.x, cell.y);
    for (const dir of DIRS) {
      if (!hasWall(cell, dir)) continue;
      // draw each shared wall once: east and south of a cell, plus the rim
      if (dir.name === 'west' && cell.x > 0) continue;
      if (dir.name === 'north' && cell.y > 0) continue;
      const horiz = dir.y !== 0;
      const wx = horiz ? rx - thickness / 2 : rx + (dir.x > 0 ? TILE - thickness / 2 : -thickness / 2);
      const wy = horiz ? ry + (dir.y > 0 ? TILE - thickness / 2 : -thickness / 2) : ry - thickness / 2;
      const ww = horiz ? TILE + thickness : thickness;
      const wh = horiz ? thickness : TILE + thickness;
      ctx.fillStyle = shade(level.theme.wall, 0.5 + light * 0.85);
      roundRect(ctx, wx, wy, ww, wh, 4);
      ctx.fill();
      ctx.fillStyle = shade(level.theme.wallTop, 0.55 + light * 0.95);
      if (horiz) roundRect(ctx, wx, wy, ww, 4.5, 2);
      else roundRect(ctx, wx, wy, 4.5, wh, 2);
      ctx.fill();
      if (light > 0.3) {
        ctx.fillStyle = `rgba(255,205,110,${(light - 0.3) * 0.35})`;
        if (horiz) ctx.fillRect(wx, wy, ww, 2.5);
        else ctx.fillRect(wx, wy, 2.5, wh);
      }
    }
    // corner posts where walls meet, so junctions read instantly
    ctx.fillStyle = shade(level.theme.wallTop, 0.6 + light * 0.8);
    ctx.beginPath();
    ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPickups(ctx, state) {
  const t = state.time;
  for (const fly of state.fireflies) {
    if (fly.taken) continue;
    const light = Math.max(lightAt(state, fly.x, fly.y), state.flare > 0 ? 0.5 : 0);
    if (light <= 0.02) continue;
    const cx = (fly.x + 0.5) * TILE + Math.sin(t * 2.1 + fly.phase) * 7;
    const cy = (fly.y + 0.5) * TILE + Math.cos(t * 2.7 + fly.phase) * 6;
    glowDot(ctx, cx, cy, 13, 'rgba(155,231,255,', 0.5 * light + 0.2);
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,245,255,0.85)';
    ctx.lineWidth = 1.6;
    const flap = Math.sin(t * 16 + fly.phase) * 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx - 8, cy - 5 - flap);
    ctx.moveTo(cx, cy); ctx.lineTo(cx + 8, cy - 5 + flap);
    ctx.stroke();
  }
  for (const thorn of state.thorns) {
    if (lightAt(state, thorn.x, thorn.y) <= 0.03) continue;
    const cx = (thorn.x + 0.5) * TILE;
    const cy = (thorn.y + 0.5) * TILE;
    ctx.strokeStyle = thorn.sprung ? 'rgba(120,90,70,0.55)' : '#a33d4d';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + thorn.phase;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4);
      ctx.quadraticCurveTo(
        cx + Math.cos(a + 0.5) * 13, cy + Math.sin(a + 0.5) * 13,
        cx + Math.cos(a) * 17, cy + Math.sin(a) * 17);
      ctx.stroke();
    }
    ctx.fillStyle = thorn.sprung ? '#6e5546' : '#d9556b';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  }
  if (state.keySpot && !state.hasKey) {
    const k = state.keySpot;
    if (lightAt(state, k.x, k.y) > 0.02 || state.flare > 0) {
      const cx = (k.x + 0.5) * TILE;
      const cy = (k.y + 0.5) * TILE + Math.sin(t * 2.4) * 3;
      glowDot(ctx, cx, cy, 26, 'rgba(255,210,62,', 0.55);
      drawKeyGlyph(ctx, cx, cy, 1.15, t);
    }
  }
}

function drawKeyGlyph(ctx, cx, cy, scale, t) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 1.8) * 0.18);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-7, 0, 6.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0); ctx.lineTo(15, 0);
  ctx.moveTo(10, 0); ctx.lineTo(10, 7);
  ctx.moveTo(15, 0); ctx.lineTo(15, 9);
  ctx.stroke();
  ctx.restore();
}

function drawExitGate(ctx, state) {
  const { exit } = state;
  const cx = (exit.x + 0.5) * TILE;
  const cy = (exit.y + 0.5) * TILE;
  const light = Math.max(lightAt(state, exit.x, exit.y), 0.62); // the gate always glimmers
  const locked = state.level.keys > 0 && !state.hasKey;
  const pulse = 0.75 + Math.sin(state.time * 3.2) * 0.25;
  glowDot(ctx, cx, cy, 44, locked ? 'rgba(255,176,66,' : 'rgba(94,224,138,', 0.5 * pulse * light + 0.12);
  // stone arch
  ctx.fillStyle = shade(state.level.theme.wallTop, 0.7 + light * 0.6);
  roundRect(ctx, cx - 19, cy - 20, 8, 40, 3); ctx.fill();
  roundRect(ctx, cx + 11, cy - 20, 8, 40, 3); ctx.fill();
  roundRect(ctx, cx - 19, cy - 24, 38, 9, 4); ctx.fill();
  // the doorway itself: dawn light, or a locked grate
  const grad = ctx.createLinearGradient(cx, cy - 16, cx, cy + 20);
  if (locked) { grad.addColorStop(0, '#4a3410'); grad.addColorStop(1, '#241806'); }
  else { grad.addColorStop(0, '#eaffef'); grad.addColorStop(0.55, '#8ff0ae'); grad.addColorStop(1, '#2e9e5b'); }
  ctx.fillStyle = grad;
  roundRect(ctx, cx - 11, cy - 16, 22, 36, 9); ctx.fill();
  if (locked) {
    ctx.strokeStyle = '#c98f2e';
    ctx.lineWidth = 3;
    for (const dx of [-6, 0, 6]) {
      ctx.beginPath(); ctx.moveTo(cx + dx, cy - 15); ctx.lineTo(cx + dx, cy + 19); ctx.stroke();
    }
    drawKeyGlyph(ctx, cx, cy + 2, 0.62, 0);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', cx, cy - 28);
    // rising motes in the doorway light
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 5; i++) {
      const my = cy + 16 - ((state.time * 14 + i * 9) % 32);
      ctx.beginPath();
      ctx.arc(cx + Math.sin(state.time * 2 + i * 2.4) * 6, my, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHintThread(ctx, state) {
  if (state.hintPath.length < 2 || state.hintTime <= 0) return;
  const alpha = Math.min(1, state.hintTime / 0.8) * 0.95;
  ctx.save();
  ctx.strokeStyle = `rgba(255,210,62,${alpha})`;
  ctx.lineWidth = 4.5;
  ctx.setLineDash([2, 11]);
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,176,66,0.9)';
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.moveTo((state.player.x + 0.5) * TILE, (state.player.y + 0.5) * TILE);
  for (const cell of state.hintPath) {
    ctx.lineTo((cell.x + 0.5) * TILE, (cell.y + 0.5) * TILE);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBreadcrumbs(ctx, state) {
  ctx.fillStyle = 'rgba(255,233,187,0.34)';
  for (const crumb of state.trail) {
    ctx.beginPath();
    ctx.arc((crumb.x + 0.5) * TILE, (crumb.y + 0.5) * TILE, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWisps(ctx, state) {
  for (const wisp of state.wisps) {
    const cx = (wisp.x + 0.5) * TILE;
    const cy = (wisp.y + 0.5) * TILE + Math.sin(state.time * 3 + wisp.phase) * 3;
    glowDot(ctx, cx, cy, 34, 'rgba(140,100,255,', 0.42);
    // a ragged shadow body with a trailing tail
    ctx.fillStyle = 'rgba(38,26,74,0.94)';
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 14, Math.PI, 0);
    for (let i = 0; i <= 4; i++) {
      const tx = cx + 14 - i * 7;
      const ty = cy + 12 + Math.sin(state.time * 6 + wisp.phase + i * 1.7) * 4;
      ctx.lineTo(tx, ty);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(177,140,255,0.8)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // cold eyes that track the player
    const look = Math.atan2(state.player.y - wisp.y, state.player.x - wisp.x);
    const ex = Math.cos(look) * 3.5;
    const ey = Math.sin(look) * 2.5;
    ctx.fillStyle = '#d9c8ff';
    for (const dx of [-5.5, 5.5]) {
      ctx.beginPath(); ctx.arc(cx + dx + ex, cy - 6 + ey, 2.7, 0, Math.PI * 2); ctx.fill();
    }
    if (wisp.chasing) {
      ctx.fillStyle = 'rgba(255,120,150,0.95)';
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', cx, cy - 26);
    }
  }
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const cx = (p.x + 0.5) * TILE;
  const cy = (p.y + 0.5) * TILE;
  const bob = p.moving ? Math.abs(Math.sin(state.time * 11)) * 3.2 : Math.sin(state.time * 2.2) * 1.1;
  glowDot(ctx, cx, cy - 4, 58, 'rgba(255,190,80,', 0.5);
  // soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  const hurt = state.hurtTime > 0 && Math.floor(state.time * 14) % 2 === 0;
  // cloak
  ctx.fillStyle = hurt ? '#e8e2ff' : '#b8433a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 17 - bob);
  ctx.quadraticCurveTo(cx + 14, cy - 8 - bob, cx + 11, cy + 15);
  ctx.quadraticCurveTo(cx, cy + 19, cx - 11, cy + 15);
  ctx.quadraticCurveTo(cx - 14, cy - 8 - bob, cx, cy - 17 - bob);
  ctx.fill();
  ctx.fillStyle = hurt ? '#ffffff' : '#8f2f29';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 17 - bob);
  ctx.quadraticCurveTo(cx + 7, cy - 6 - bob, cx + 5, cy + 15);
  ctx.quadraticCurveTo(cx, cy + 17, cx - 5, cy + 15);
  ctx.quadraticCurveTo(cx - 7, cy - 6 - bob, cx, cy - 17 - bob);
  ctx.fill();
  // hood and face
  ctx.fillStyle = '#7c2822';
  ctx.beginPath(); ctx.arc(cx, cy - 13 - bob, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath(); ctx.arc(cx + p.faceX * 2, cy - 12 - bob, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#33231a';
  for (const dx of [-2.6, 2.6]) {
    ctx.beginPath();
    ctx.arc(cx + dx + p.faceX * 2.4, cy - 12.5 - bob + p.faceY * 1.4, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  // the lantern, held out toward the facing direction
  const lx = cx + p.faceX * 15 + (p.faceX === 0 ? 12 : 0);
  const ly = cy - 2 - bob + p.faceY * 8;
  ctx.strokeStyle = '#5a3c14';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(cx + p.faceX * 6, cy - 6 - bob); ctx.lineTo(lx, ly - 8); ctx.stroke();
  glowDot(ctx, lx, ly, 24, 'rgba(255,205,100,', 0.85);
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, lx - 5, ly - 7, 10, 14, 3); ctx.fill();
  ctx.strokeStyle = '#7a4d10';
  ctx.lineWidth = 2;
  roundRect(ctx, lx - 5, ly - 7, 10, 14, 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lx - 5, ly); ctx.lineTo(lx + 5, ly); ctx.stroke();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color.replace('A', String(alpha));
    ctx.beginPath();
    ctx.arc(particle.x * TILE, particle.y * TILE, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    const alpha = Math.max(0, floater.life / floater.maxLife);
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = floater.color.replace('A', String(alpha));
    ctx.strokeStyle = `rgba(10,10,24,${alpha * 0.8})`;
    ctx.lineWidth = 3.5;
    const fx = (floater.x + 0.5) * TILE;
    const fy = (floater.y + 0.5) * TILE - (1 - alpha) * 34;
    ctx.strokeText(floater.text, fx, fy);
    ctx.fillText(floater.text, fx, fy);
  }
}

function drawDarkness(ctx, state, cam) {
  // darkness with a lantern-shaped hole punched in it
  const px = (state.player.x + 0.5) * TILE - cam.x;
  const py = (state.player.y + 0.5) * TILE - cam.y;
  const radius = (state.level.lantern + (state.flare > 0 ? 5.5 : 0)) * TILE * 1.12;
  const grad = ctx.createRadialGradient(px, py, radius * 0.18, px, py, radius);
  grad.addColorStop(0, 'rgba(5,6,18,0)');
  grad.addColorStop(0.55, 'rgba(5,6,18,0.08)');
  grad.addColorStop(0.85, 'rgba(5,6,18,0.38)');
  grad.addColorStop(1, 'rgba(4,5,16,0.58)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawVignette(ctx, state) {
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(3,4,12,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.hurtTime > 0) {
    ctx.fillStyle = `rgba(190,40,60,${Math.min(0.3, state.hurtTime * 0.35)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

/** The sidebar map: only what you have seen, inked in parchment tones. */
export function drawMinimap(ctx, state) {
  const { maze, explored } = state;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#0a0d1e';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w / maze.cols, h / maze.rows);
  const ox = (w - maze.cols * scale) / 2;
  const oy = (h - maze.rows * scale) / 2;
  for (const cell of maze.cells) {
    if (!explored.has(cell.x + ',' + cell.y)) continue;
    const rx = ox + cell.x * scale;
    const ry = oy + cell.y * scale;
    ctx.fillStyle = (cell.x + cell.y) % 2 ? '#e6d3a3' : '#dcc491';
    ctx.fillRect(rx, ry, scale + 0.5, scale + 0.5);
  }
  ctx.strokeStyle = '#4a3a1c';
  ctx.lineWidth = Math.max(1.4, scale * 0.16);
  ctx.beginPath();
  for (const cell of maze.cells) {
    if (!explored.has(cell.x + ',' + cell.y)) continue;
    const rx = ox + cell.x * scale;
    const ry = oy + cell.y * scale;
    if (hasWall(cell, DIRS[0])) { ctx.moveTo(rx + scale, ry); ctx.lineTo(rx + scale, ry + scale); }
    if (hasWall(cell, DIRS[2])) { ctx.moveTo(rx, ry + scale); ctx.lineTo(rx + scale, ry + scale); }
    if (cell.x === 0 && hasWall(cell, DIRS[1])) { ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + scale); }
    if (cell.y === 0 && hasWall(cell, DIRS[3])) { ctx.moveTo(rx, ry); ctx.lineTo(rx + scale, ry); }
  }
  ctx.stroke();
  const dot = (x, y, color, r, glow) => {
    if (glow) glowDot(ctx, ox + (x + 0.5) * scale, oy + (y + 0.5) * scale, r * 3.2, glow, 0.65);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * scale, oy + (y + 0.5) * scale, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const fly of state.fireflies) {
    if (!fly.taken && explored.has(fly.x + ',' + fly.y)) dot(fly.x, fly.y, '#57c8e8', 2.6);
  }
  if (state.keySpot && !state.hasKey && explored.has(state.keySpot.x + ',' + state.keySpot.y)) {
    dot(state.keySpot.x, state.keySpot.y, '#e8a812', 4, 'rgba(255,210,62,');
  }
  dot(state.exit.x, state.exit.y, '#2e9e5b', 5, 'rgba(94,224,138,');
  ctx.strokeStyle = '#eaffef';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(ox + state.exit.x * scale + 1, oy + state.exit.y * scale + 1, scale - 2, scale - 2);
  for (const wisp of state.wisps) {
    if (explored.has(Math.round(wisp.x) + ',' + Math.round(wisp.y))) {
      dot(wisp.x, wisp.y, '#8a63e8', 3.6, 'rgba(140,100,255,');
    }
  }
  // you, with a pulsing ring
  dot(state.player.x, state.player.y, '#fff3cf', 4.4, 'rgba(255,190,80,');
  ctx.strokeStyle = `rgba(255,176,66,${0.65 + Math.sin(state.time * 4) * 0.3})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (state.player.x + 0.5) * scale, oy + (state.player.y + 0.5) * scale,
    scale * (0.62 + Math.sin(state.time * 4) * 0.1), 0, Math.PI * 2);
  ctx.stroke();
}

function glowDot(ctx, cx, cy, radius, rgbaPrefix, alpha) {
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, rgbaPrefix + alpha + ')');
  grad.addColorStop(1, rgbaPrefix + '0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Multiply a #rrggbb colour's brightness, for lantern falloff. */
export function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}
