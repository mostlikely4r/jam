---
name: sim-runs
description: "Which headless sim tool answers which question (npm run bot, flow, census, wander, news, botruns, parity, long, warm, dockchase, profile, lab, economy), their arguments, how long they take, where they log, and which must run in the background. Use before running the game in node to measure the economy, traffic, the bot or performance."
---

# Headless sim runs

All of these run the game in node through `vite-node`. None of them gates done. The exact
arguments are in the doc comment at the top of each script: read it if one below looks wrong.

| Question | Command | Writes |
|---|---|---|
| How does a new game go for a player? | `npm run bot -- [floater\|racer] [hours=6] [seed=1] [--style sweep\|grab] [--dice] [--fuel] [--stalls] [--inputs] [--json]` (`src/bot/run.ts`) | prints |
| Do goods, stocks, lanes and credits flow with no player? | `npm run flow -- [hours=4] [seed=2] [--fuel] [--log=…]` | `docs/parity-log.md` |
| Pirates vs defenders vs traffic, fuel burned, strandings | `npm run census -- [minutes=30] [seed] [flown\|records] [spot ×] [--drones=N] [--fuel] [--json]` | prints |
| Where does traffic wander between fields? | `npm run wander -- [hours=3] [seed] [power] [log]` | `docs/parity-log.md` |
| How fast does news spread between bases? | `npm run news -- [minutes=120] [seed] [layout\|-] [flown]` | prints |
| Long player-bot runs, several seeds | `npm run botruns -- [quick\|long\|night] [--log=…]`, then `npm run botruns -- report [folder]` | data folder + `docs/parity-log.md` |
| Does out of view (records) match in view (flown)? | `npm run parity -- [minutes=60] [seeds=8] [log]` | `docs/parity-log.md` |
| The long tests `npm test` skips | `npm run long -- [log]` | `docs/parity-log.md` |
| How does the click pilot or a course get home? | `npm run dockchase -- [course] [starts] [seed]` | prints |
| How well does each mining fit do under the AI? | `npm run lab -- [minutes=30] [seeds=4] [--only=<text>]` | `docs/lab-log.md` |
| What does a step cost as the world grows? | `npm run profile -- [minutes] [scenario]` | prints |
| Ore cycle calculator | `npm run economy` | prints |
| Re-warm the start every new game begins in | `npm run warm -- [minutes=60] [seed] --ship` (or `npm run world`, which also re-warms) | `src/start.json` |

Pass arguments after `--`. `npm run -s` keeps npm's banner out of logs.

## How to run them

- **Background:** `parity`, `long`, `botruns`, `lab` and multi-hour `flow`/`bot`/`census` runs
  take minutes to hours. Run them with `run_in_background`, output to a log in the scratchpad,
  and read the end when notified. Don't wait on them, and don't make them part of the full check.
- **Frozen copy:** `parity`, `long` and `botruns` are best run on a copy of a commit so work can
  carry on. `botruns` makes its own copy (`space-game-botruns` beside the repo); for the others,
  see the `worktrees` skill. Never link `node_modules` into a copy.
- **Logs are the user's record:** `docs/parity-log.md` and `docs/lab-log.md` are appended to,
  newest first. A run's entry is a finding, not a failure: report what it shows.
  Don't commit someone else's pending log entries inside an unrelated change.
- **Seeds:** compare like with like (same seed, same hours) before and after a change; one seed
  is an anecdote, several are a trend.
