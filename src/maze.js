// maze.js — carving the labyrinth and answering questions about it:
// where the exit, key and fireflies hide, and the true path between cells.

import { makeRandom } from './random.js';

export const DIRS = [
  { x: 1, y: 0, name: 'east' },
  { x: -1, y: 0, name: 'west' },
  { x: 0, y: 1, name: 'south' },
  { x: 0, y: -1, name: 'north' },
];

const key = (x, y) => x + ',' + y;

/**
 * Carve a maze with a recursive backtracker, then "braid" it: knock through
 * a few dead-end walls so the maze has loops to escape a wisp through.
 * Cells carry walls as a bitmask: 1 east, 2 west, 4 south, 8 north.
 */
export function carveMaze(cols, rows, seed, braid) {
  const rand = makeRandom(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) cells.push({ x, y, walls: 15, seen: false });
  }
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, 0)];
  at(0, 0).seen = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: inside(cols, rows, cell.x + d.x, cell.y + d.y) ? at(cell.x + d.x, cell.y + d.y) : null }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = rand.pick(options);
    knockThrough(cell, next, d);
    next.seen = true;
    stack.push(next);
  }
  braidDeadEnds(cells, cols, rows, rand, braid);
  for (const cell of cells) delete cell.seen;
  return { cols, rows, cells, at };
}

function inside(cols, rows, x, y) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

function knockThrough(a, b, d) {
  if (d.x === 1) { a.walls &= ~1; b.walls &= ~2; }
  if (d.x === -1) { a.walls &= ~2; b.walls &= ~1; }
  if (d.y === 1) { a.walls &= ~4; b.walls &= ~8; }
  if (d.y === -1) { a.walls &= ~8; b.walls &= ~4; }
}

function braidDeadEnds(cells, cols, rows, rand, braid) {
  for (const cell of cells) {
    if (openings(cell) !== 1 || rand.next() > braid) continue;
    const walls = DIRS.filter((d) =>
      hasWall(cell, d) && inside(cols, rows, cell.x + d.x, cell.y + d.y));
    if (!walls.length) continue;
    const d = rand.pick(walls);
    knockThrough(cell, cells[(cell.y + d.y) * cols + (cell.x + d.x)], d);
  }
}

/** How many ways out of a cell (1 means dead end, 3+ means junction). */
export function openings(cell) {
  return DIRS.filter((d) => !hasWall(cell, d)).length;
}

export function hasWall(cell, d) {
  if (d.x === 1) return (cell.walls & 1) !== 0;
  if (d.x === -1) return (cell.walls & 2) !== 0;
  if (d.y === 1) return (cell.walls & 4) !== 0;
  return (cell.walls & 8) !== 0;
}

/** Open neighbours of a cell, as {x, y, dir}. */
export function neighbours(maze, x, y) {
  const cell = maze.at(x, y);
  return DIRS
    .filter((d) => !hasWall(cell, d))
    .map((d) => ({ x: x + d.x, y: y + d.y, dir: d }));
}

/** Breadth-first distances (and parents) from a start cell. */
export function flood(maze, start) {
  const dist = new Map([[key(start.x, start.y), 0]]);
  const parent = new Map();
  const queue = [start];
  while (queue.length) {
    const cell = queue.shift();
    const d = dist.get(key(cell.x, cell.y));
    for (const next of neighbours(maze, cell.x, cell.y)) {
      const k = key(next.x, next.y);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      parent.set(k, cell);
      queue.push(next);
    }
  }
  return { dist, parent };
}

/** The true shortest path between two cells, start excluded, goal included. */
export function findPath(maze, from, to) {
  const { dist, parent } = flood(maze, from);
  if (!dist.has(key(to.x, to.y))) return [];
  const path = [];
  let cell = { x: to.x, y: to.y };
  while (!(cell.x === from.x && cell.y === from.y)) {
    path.unshift(cell);
    cell = parent.get(key(cell.x, cell.y));
  }
  return path;
}

/**
 * Dress a carved maze for a level: the exit is the farthest cell from the
 * start, the key hides in a deep dead end off the true path, fireflies
 * reward detours, thorns guard junctions and wisps start far away.
 */
export function dressMaze(maze, level, seed) {
  const rand = makeRandom(seed + ':dress');
  const start = { x: 0, y: maze.rows - 1 };
  const { dist } = flood(maze, start);
  const byDistance = [...maze.cells].sort(
    (a, b) => dist.get(key(b.x, b.y)) - dist.get(key(a.x, a.y)));
  const exit = { x: byDistance[0].x, y: byDistance[0].y };
  const truePath = new Set(findPath(maze, start, exit).map((c) => key(c.x, c.y)));
  const taken = new Set([key(start.x, start.y), key(exit.x, exit.y)]);

  const place = (candidates, count) => {
    const spots = [];
    for (const cell of rand.shuffled(candidates)) {
      if (spots.length >= count) break;
      const k = key(cell.x, cell.y);
      if (taken.has(k)) continue;
      taken.add(k);
      spots.push({ x: cell.x, y: cell.y });
    }
    return spots;
  };

  const deadEnds = maze.cells.filter(
    (c) => openings(c) === 1 && dist.get(key(c.x, c.y)) > 6);
  const keySpots = level.keys
    ? place(deadEnds.filter((c) => !truePath.has(key(c.x, c.y))), level.keys)
    : [];
  const detours = maze.cells.filter(
    (c) => dist.get(key(c.x, c.y)) > 4 && !truePath.has(key(c.x, c.y)));
  const fireflies = place(detours.length >= level.fireflies ? detours : maze.cells, level.fireflies);
  const junctions = maze.cells.filter(
    (c) => openings(c) >= 3 && dist.get(key(c.x, c.y)) > 5);
  const thorns = place(junctions, level.thorns);
  const farCells = byDistance.slice(0, Math.max(12, maze.cells.length / 5));
  const wispStarts = place(farCells, level.wisps);

  return { start, exit, keySpots, fireflies, thorns, wispStarts, solution: [...truePath] };
}
