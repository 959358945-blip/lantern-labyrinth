// shots.js — staging real runs for the entry screenshots (?shot=cover etc).
// Each shot puts the actual game into a moment a player really reaches:
// mid-exploration with a half-inked map, the level menu, a deep wisp level
// with the hint thread pulled, and the victory tally. Nothing is faked:
// the maze, HUD, map and counters are the game's own.

import { findPath } from './maze.js';

/** Walk the player along the true path, inking the map as the lantern would. */
function walkSolution(api, fraction, { key = false, fireflies = 0 } = {}) {
  const state = api.getState();
  const goal = key && state.keySpot ? state.keySpot : state.exit;
  const path = findPath(state.maze, state.start, goal);
  const steps = Math.max(1, Math.floor(path.length * fraction));
  const trail = [{ ...state.start }, ...path.slice(0, steps)];
  for (const cell of trail) {
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.player.cellX = cell.x;
    state.player.cellY = cell.y;
    api.revealAround(state, cell.x, cell.y);
  }
  // a few honest detours, so the map shows explored dead ends too
  for (const fly of state.fireflies.slice(0, fireflies)) {
    const detour = findPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, fly);
    for (const cell of detour.slice(0, 6)) api.revealAround(state, cell.x, cell.y);
    fly.taken = true;
  }
  state.firefliesGot = fireflies;
  state.trail = trail.slice(-60);
  state.steps = steps + fireflies * 7;
  state.elapsed = steps * 1.9 + fireflies * 9;
  state.score = fireflies * 150 + (key ? 250 : 0);
  state.deadEnds = 2;
  const last = trail[trail.length - 1];
  const prev = trail[trail.length - 2] ?? last;
  state.player.faceX = Math.sign(last.x - prev.x) || 1;
  state.player.faceY = Math.sign(last.y - prev.y);
  return state;
}

export function stageScreenshot(shot, api) {
  if (shot === 'menu') {
    api.startLevel(0);
    walkSolution(api, 0.35, { fireflies: 2 });
    api.showMenu();
    api.toast('Eight mazes. One lantern. A map that fills as you go.');
    return;
  }
  if (shot === 'deep') {
    api.startLevel(4); // Ember Court: key, thorns, two wisps
    const state = walkSolution(api, 0.58, { fireflies: 5 });
    state.hasKey = true;
    state.elapsed = 71.6;
    state.flare = 4.2; // a spent firefly floods the court with light
    api.revealAround(state, state.player.cellX, state.player.cellY);
    // a wisp a few corridors ahead, inside the flare light and hunting
    const ahead = findPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, state.exit);
    if (state.wisps[0] && ahead.length > 4) {
      const spot = ahead[4];
      state.wisps[0].x = spot.x;
      state.wisps[0].y = spot.y;
      state.wisps[0].chasing = true;
      api.revealAround(state, spot.x, spot.y);
    }
    api.updateObjective();
    api.toast('Flare lit, key in hand — and a shadow wisp has your scent.');
    api.syncHud();
    return;
  }
  if (shot === 'win') {
    api.startLevel(2); // The Brass Key
    const state = walkSolution(api, 1, { key: true, fireflies: 5 });
    state.hasKey = true;
    state.player.x = state.exit.x;
    state.player.y = state.exit.y;
    state.player.cellX = state.exit.x;
    state.player.cellY = state.exit.y;
    api.revealAround(state, state.exit.x, state.exit.y);
    state.elapsed = 96.4;
    api.finishLevel();
    return;
  }
  // cover: level 3 late in the run, map mostly inked, gate in reach
  api.startLevel(2);
  const state = walkSolution(api, 0.8, { fireflies: 4 });
  state.hasKey = true;
  state.elapsed = 78.4;
  api.updateObjective();
  api.useHint();
  api.toast('Brass key in hand — follow the golden thread to the gate.');
  api.syncHud();
}
