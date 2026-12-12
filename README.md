# lantern-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/KarinAryani/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/KarinAryani/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth** — you are the last lantern keeper. Relight the drowned
maze, gather the gate keys hidden in its dead ends, and reach the marked
EXIT gate before your lantern oil runs dry.

## The game

- **A maze you can see, a map that fills as you go.** Your lantern light
  spills through corridors (a flood through open passages, not a circle),
  explored halls stay lit on the side map, and the rest stays drowned dark.
- **A way out worth finding.** The EXIT gate sits in the corridor-farthest
  cell, chained until you hold every gate key — keys hide in the deepest
  dead ends, so the route bends away from the exit before it earns it.
- **Timed and counted.** Every run shows time, moves, score, oil and the
  par route; stars grade your route against par and the oil you kept.
- **Wrong turns cost something.** Oil drains as you walk (sprinting burns
  it faster); low oil shrinks your light, empty oil slows you. Embers in
  side corridors refill oil and score. A hint trail (H) lights the way to
  the next key for −150.
- **Mazes that get harder for a reason.** Three carving algorithms rotate
  by level — River Carver (backtracker), Shattered Stone (Kruskal), Moss
  Growth (Prim) — grids grow, braiding adds loops, themes change, and
  Ember / Flame / Inferno difficulties trade light radius against score.
- **Feel.** Smooth continuous movement with wall sliding, click-to-walk
  pathfinding through lit corridors, particles, dust motes, lantern
  flicker, and a fully synthesised WebAudio pad with chimes — no assets,
  no network, seeded mazes (`?seed=anything` replays a labyrinth).

Controls: WASD / arrows to walk, Shift to sprint, click a lit corridor to
walk there, H hint, R restart, P pause, M mute.

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes the hand-in
```

Static files only under `game/`; `main.ts` (Node 22) copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` via
`vendor/makefun-game.ts`. MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
