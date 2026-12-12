// input.js — keyboard and mouse: hold a direction to keep walking,
// tap to step once, click a lit corridor to pathfind there.

import { TILE } from './config.js';
import { cameraFor } from './render.js';

const KEY_DIRS = {
  arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
};

/**
 * Wire input into the game callbacks:
 * onDirection(dir), onAction(name), onClickCell(cell).
 * Returns the set of currently held directions, most recent last.
 */
export function attachInput(canvas, { onDirection, onAction, onClickCell }) {
  const held = [];
  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if (KEY_DIRS[k]) {
      event.preventDefault();
      if (!event.repeat) {
        held.push(k);
        onDirection(KEY_DIRS[k]);
      }
      return;
    }
    if (k === ' ' || k === 'enter') { event.preventDefault(); onAction('flare'); }
    else if (k === 'h') onAction('hint');
    else if (k === 'p' || k === 'escape') onAction('pause');
    else if (k === 'r') onAction('restart');
    else if (k === 'm') onAction('sound');
  });
  window.addEventListener('keyup', (event) => {
    const k = event.key.toLowerCase();
    const i = held.indexOf(k);
    if (i >= 0) held.splice(i, 1);
  });
  window.addEventListener('blur', () => { held.length = 0; });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    onClickCell(px, py);
  });

  // touch swipe: a flick in a direction walks that way
  let touchStart = null;
  canvas.addEventListener('touchstart', (event) => {
    touchStart = event.touches[0];
  }, { passive: true });
  canvas.addEventListener('touchend', (event) => {
    if (!touchStart) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - touchStart.clientX;
    const dy = end.clientY - touchStart.clientY;
    touchStart = null;
    if (Math.hypot(dx, dy) < 24) return;
    onDirection(Math.abs(dx) > Math.abs(dy)
      ? { x: Math.sign(dx), y: 0 }
      : { x: 0, y: Math.sign(dy) });
  }, { passive: true });

  return {
    /** The direction to keep walking while keys are held, or null. */
    heldDirection() {
      const k = held[held.length - 1];
      return k ? KEY_DIRS[k] : null;
    },
    clearHeld() { held.length = 0; },
  };
}

/** Which maze cell a canvas pixel points at, given the current camera. */
export function cellAtPixel(state, px, py) {
  const cam = cameraFor(state);
  return {
    x: Math.floor((px + cam.x) / TILE),
    y: Math.floor((py + cam.y) / TILE),
  };
}
