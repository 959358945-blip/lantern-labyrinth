// config.js — the eight levels of the labyrinth and their palettes.
// Difficulty grows for a reason: bigger mazes, a dimmer lantern, then keys,
// thorns and patrolling shadow wisps join one at a time.

export const TILE = 46; // world pixels per maze cell

export const LEVELS = [
  {
    name: 'First Glow', cols: 15, rows: 11, lantern: 4.6, braid: 0.10,
    keys: 0, fireflies: 5, thorns: 0, wisps: 0, hints: 3, par: 55,
    theme: theme('#2b3a6e', '#3d5296', '#1a2447', '#f7e3ae', '#ffb042'),
    blurb: 'A small garden maze at dusk. Learn the lantern, ink your map, find the green gate.',
  },
  {
    name: 'Hedge Rows', cols: 17, rows: 13, lantern: 4.3, braid: 0.08,
    keys: 0, fireflies: 6, thorns: 3, wisps: 0, hints: 3, par: 80,
    theme: theme('#1f4d3a', '#2f7355', '#123326', '#e8f2c8', '#ffd23e'),
    blurb: 'Thorn patches bite five seconds off your run. Watch where the light falls.',
  },
  {
    name: 'The Brass Key', cols: 19, rows: 13, lantern: 4.1, braid: 0.07,
    keys: 1, fireflies: 6, thorns: 4, wisps: 0, hints: 3, par: 110,
    theme: theme('#4d3566', '#6b4d8f', '#2c1d42', '#f0dcff', '#ffb042'),
    blurb: 'The exit gate is locked. The brass key hides in a dead end worth finding.',
  },
  {
    name: 'Wisp Hollow', cols: 21, rows: 15, lantern: 3.9, braid: 0.06,
    keys: 1, fireflies: 7, thorns: 5, wisps: 1, hints: 3, par: 140,
    theme: theme('#27355c', '#3a4f8a', '#141d38', '#dbe7ff', '#9be7ff'),
    blurb: 'A shadow wisp patrols the corridors. It hunts by lantern-light — keep moving.',
  },
  {
    name: 'Ember Court', cols: 23, rows: 15, lantern: 3.8, braid: 0.06,
    keys: 1, fireflies: 8, thorns: 7, wisps: 2, hints: 2, par: 170,
    theme: theme('#5c2e24', '#8a4636', '#381a12', '#ffe3c2', '#ff8a3d'),
    blurb: 'Two wisps, hot stone, and a lantern that barely reaches the next turning.',
  },
  {
    name: 'The Sunken Stair', cols: 25, rows: 17, lantern: 3.6, braid: 0.05,
    keys: 1, fireflies: 8, thorns: 8, wisps: 2, hints: 2, par: 205,
    theme: theme('#1d4a52', '#2c6e7a', '#0f2c33', '#d2f4f0', '#5ee0c8'),
    blurb: 'Flooded halls where every wrong turn is a long, wet walk back.',
  },
  {
    name: 'Thorn Cathedral', cols: 27, rows: 19, lantern: 3.5, braid: 0.05,
    keys: 1, fireflies: 9, thorns: 11, wisps: 3, hints: 2, par: 245,
    theme: theme('#3d2b52', '#5a4180', '#211633', '#eadcff', '#c99aff'),
    blurb: 'Three wisps drift between the pillars. Flares are precious here.',
  },
  {
    name: 'Heart of the Labyrinth', cols: 31, rows: 21, lantern: 3.4, braid: 0.04,
    keys: 1, fireflies: 10, thorns: 13, wisps: 4, hints: 2, par: 300,
    theme: theme('#333d63', '#4c5c96', '#171f3d', '#ffe9bb', '#ffb042'),
    blurb: 'The great maze itself. Light it all, or slip through the dark — your map remembers.',
  },
];

function theme(wall, wallTop, floor, paper, accent) {
  return { wall, wallTop, floor, paper, accent };
}

export const SCORE = {
  firefly: 150,
  key: 250,
  mapPercent: 6, // per percent of the maze inked onto your map
  deadEnd: -25, // a wrong turn costs something
  thornSeconds: 5,
  finishBase: 1000,
  parSecond: 8, // per second under par at the finish
  heartKept: 200,
};

export const FLARE_SECONDS = 4.5;
export const HINT_SECONDS = 3.2;
export const PLAYER_SPEED = 5.4; // cells per second
export const WISP_SPEED = 2.35; // cells per second, slower than you — barely
