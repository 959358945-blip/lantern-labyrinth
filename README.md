# lantern-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/959358945-blip/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/959358945-blip/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth** — eight mazes in the dark. Your lantern lights only a few
corridors; your map inks itself in as you explore and remembers the rest.
Find the brass key, catch fireflies to spend on flares, pull the golden hint
thread, dodge thorns and patrolling shadow wisps, and reach the green exit
gate. Every run is timed, step-counted and scored: dead ends and thorns cost
you, a lit map and a fast finish pay you back.

Play with keyboard and mouse: **WASD** / arrows to walk, click a lit corridor
to pathfind there, **Space** flare, **H** hint thread, **P** pause, **R**
restart, **M** sound. The game is plain static files under `game/` and plays
offline with no build step and no network request.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in / build the dossier the grader reads:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=0y20sx8f&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
