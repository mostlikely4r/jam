# Bot runs plan: long player-bot runs you start by hand and read later

*2026-12-04. Backlog S-118, the first half of Q-111. This half is the harness: how a run starts, what it
records, how it can be stopped, and the report it leaves. The second half, reading which gap is which
(supply, logistics, prices or behaviour) and what remedy fits, waits until the starter system is built
(Q-118 to Q-121) and gets its own spec. Builds on the player bot (`docs/player-bot-plan.md`).*

## Why

The player bot (`src/bot/`, `npm run bot`) plays the player's ship through player inputs only. The user,
2026-12-03: it is a perfect test system. It shows the gaps in logistics, supply and bot behaviour. What's
missing is a proper read of which is which, and runs take too long to do much with inside a session
(S-118). From the user's own runs: with 20 traffic the main station is cleaned out quickly and no hauler
brings fuel fast enough; with that reverted it goes on longer, but eventually things run out; sometimes
the bot doesn't earn enough to come out positive on fuel and ammo.

Measured (`docs/player-bot-plan.md`, step 5 and step 8): one game hour took about 35 minutes of real time
with four runs side by side. Every headless run so far ended before its time: out of ammo, or "stuck" after
15 game minutes without earning, which in both sweep runs happened while the bot was still flying to
Planet base. So a run cut short by its own rule loses the hours after it, and a run that takes hours has
to live outside a session.

The starter system steps (Q-118 to Q-121) change every station price and how miners behave. With the
harness in place first, each step gets a run before and after it.

## The picture

The user double-clicks a script file in the repo root. A window opens and says what it runs: the size,
the commit, the seeds. It copies that commit to a folder of its own, so work in the main checkout can go
on, and runs several bots side by side at low priority so the PC stays usable. Any time, the user can
close the window or press Ctrl+C; nothing recorded so far is lost. When the run ends or is stopped, a
short report sits in a folder of runs and its summary is added to `docs/parity-log.md`, like the other
slow checks. A later session reads the summary cheaply and digs into the data files only when it needs to.

- **Started by hand** (*decided* 2026-12-04): a script file the user clicks. Nothing runs on a schedule.
  The user wants the option to run, not a job that runs by itself.
- **Mostly the long size** (*decided*): the user expects to use the longer runs most.
- **Stopping is safe** (*decided*): the user will stop runs from time to time when they need the machine.
  A stopped run still counts, up to where it got.
- **The report's order** (*decided*, proposed and agreed): per seed first, then what ran out, then the
  bot's books, then what changed since the last run.
- **Stalls don't end a run** (*decided*): a run ends only at its time limit or when the bot truly can do
  nothing. 15 minutes without earning is a stall in the report, not an end.

## The build

### 1. Stalls instead of stuck (`src/bot/bot.ts`) — *built* 2026-12-04

Today `Bot` ends a run as `"stuck"` (`finish(sim, "stuck", ...)`) after `STUCK_MINUTES` (15) game minutes
with no step done and no credits earned, and on several dead ends: no station takes its ore, out of ammo
with no station that has rounds, a broken part no dock can fix.

- **A new option on `Bot`, `stalls: true`** (proposal). Off by default, so J in the game and `npm run bot`
  behave as today; the harness turns it on.
- **With stalls on, nothing that can change later ends the run.** 15 minutes without progress, a station
  that won't take ore, no rounds anywhere, no dock that can fix a part: each starts a **stall** instead.
  The bot keeps flying its current task. Where it had nothing to do (the cases that ended the run), it
  waits where it is and tries its choice again once a game minute (proposal), since stocks and prices move.
- **A stall** is recorded once when it starts, with the game time, what the bot was doing (its task, and
  where it was heading or waiting: "flying to Planet base", "waiting for rounds at Station", "mining with
  an empty gun"), and the reason in the words the stuck message uses today. It closes at the next progress
  (a step done or credits earned) with its length. A new reason while stalled closes the old stall and
  opens a new one.
- **The run ends early only when the bot can do nothing at all** (proposal for "truly can do nothing"):
  no ammo for any fitted gun, nothing aboard it could sell, and fewer credits than the cheapest box of
  rounds its guns take at any station's price, or than the cheapest repair of what stops it mining. The end
  reason is `"broke"`, with those numbers. A `"goal"` end stays as it is; the harness runs on the dice
  (step 3), which has no goal.
- `RunEnd.why` in `src/bot/log.ts` gains `"broke"` and `"stopped"` (step 4). `BotLog` gains the list of
  stalls, in its text and its JSON.

### 2. What a run records (`src/bot/runlog.ts`, new) — *built* 2026-12-04

A recorder the runner calls once a game minute, appending one JSON line to the seed's data file
(`<run folder>/seed-<n>.jsonl`). Written as it goes, so a run killed at any moment keeps every minute up
to the last one.

- **The first line:** size, seed, track, game hours asked for, commit, start time.
- **Each game minute:**
  - **Each station** (every base in `sim.bases`, named as the Flow view names them, `actorName` in
    `src/flowMeter.ts`): its credits, and the count of every item in its `stock` that it trades or holds
    (`trades` in `src/sim.ts`).
  - **Who took or brought it:** for each station and item, the amount added and taken that minute, by actor
    (the player bot, each traffic ship by its name, each lane hauler, the hole, factories). The sim has no
    such record today. The build adds one hook where a station's stock changes hands (trade, service ring,
    refuel, rearm, repair, refinery, factory), off unless a recorder listens, so the game and the tests pay
    nothing for it. Changes the hook can't put a name to are counted as "other" and listed, never dropped.
  - **The bot:** credits, rounds per gun, fuel, hull, hold, its task and where it is heading.
- **The bot's books, as they happen:** each sale (what, where, credits), and each spend by kind: fuel,
  ammo, repairs, upgrades from the dice, losses from a wreck. Taken from what `Bot` and `BotLog` already
  log where they do; the rest added there.
- **Stalls and the end,** as events, from step 1.
- **On a normal end,** a last line with the end reason and the totals.

### 3. The runner (`src/profile/botruns.ts`, new; `npm run botruns`) — *built* 2026-12-04

`npm run botruns -- [quick|long|night] [--log=docs/parity-log.md]`. The default is `long`.

| Size | Seeds | Game hours each | At once | About (measured speed) |
|---|---:|---:|---:|---|
| quick | 1–4 | 1 | 4 | 35 min |
| long | 1–4 | 4 | 4 | 2½ hours |
| night | 1–8 | 6 | 4 | 7 hours, in two rounds of four |

Sizes and the four at once are proposals, from the measured 35 minutes per game hour with four side by side.

- **Each seed is a child process** running the bot exactly as `src/bot/run.ts` sets up a game today: a new
  game of the shipped world, chatter off, the **floater on the dice** (`--dice`, proposal: the journey ends
  at its goal, the dice play on), the run's seed, stalls on, the recorder on. The shared setup moves into a
  function both `run.ts` and the runner use, so the two can't drift.
- **Low priority:** each child sets its own priority to below normal (`os.setPriority`), so the PC stays
  usable. A run goes slower while the user works; that's accepted.
- **The run folder:** `runs/bot/<YYYY-MM-DD HHmm> <size>/` in the main checkout, git-ignored (add `runs/`
  to `.gitignore`). Holds the data files and `report.md`.
- **A copy of the commit** (proposal, as the other slow checks run on a frozen copy): the runner makes or
  reuses a detached worktree at `../space-game-botruns`, checks out the main checkout's `HEAD` there, and
  runs the children in it. It runs `npm ci` there on first use and whenever `package-lock.json` differs.
  **Never a junction or link to the main `node_modules`**: a forced worktree removal on Windows deletes
  through it, and once wiped the real install. Uncommitted changes in the main checkout are not in the run;
  the window and the report say so ("HEAD c451d7d; 3 files uncommitted, not in this run").
- **One run at a time:** a lock file in the copy. A second start while one runs says so and exits.
- **What the window shows:** the size, commit and seeds at the start; then, once a game hour per seed,
  one line (seed, game time, credits, any open stall); and where the report is.

### 4. Stopping safely — *built* 2026-12-04

- Ctrl+C or closing the window ends the children. The data files are already whole up to their last
  game minute (step 2).
- The runner rewrites `report.md` from the data files every 5 real minutes (proposal) and at the end. On
  Ctrl+C it writes it once more, marked "stopped at 1:47 of 4:00" per seed, end reason `"stopped"`.
- A window closed outright may not get that last write. So the report is built from the data files alone
  (`npm run botruns -- report [folder]`, the latest folder by default), and the runner, when it starts, first
  finishes the report and log entry of any earlier run folder that has none.
- **No resume** (proposal): a stopped run can't be continued; the next one starts fresh.

### 5. The report (`report.md`, and its summary in `docs/parity-log.md`) — *built* 2026-12-04

Built from the data files only. Top to bottom (*decided* order):

1. **One line per seed:** how long it lasted against its limit, why it ended (time, broke, stopped by the
   user), credits an hour, and its stalls: how many, the total time, and the longest with what the bot was
   doing.
2. **What ran out, and when:** per station, each item whose stock hit zero, with the game minute it first
   did, the total minutes it stayed empty, and per seed if they differ. Then who took the most of it in the
   hour before it ran out (from step 2's record).
3. **The bot's books:** per seed, earned against spent on fuel, ammo, repairs, upgrades and wrecks.
4. **Changes since the last run of the same size:** against the newest earlier folder of that size that
   isn't from the same commit; only lines that moved. Moved means (*guess*, to tune once read): a different
   end reason, credits an hour 10 % or more apart, a stock that runs out now and didn't then or the other
   way round, or a first-empty minute 10 or more game minutes apart. A run stopped early is compared only
   up to where it got, and says so.

The head of the report names the size, commit, uncommitted note, start and end time, and the real time
it took. `docs/parity-log.md` gets the same report minus section 3's per-seed detail, newest first under
the header as `npm run flow` writes it, ending "Looked at: not yet." The detail stays in the run folder.

### 6. The script files — *built* 2026-12-04

Two files in the repo root, beside `start_server.bat`: `bot-runs-long.bat` (`npm run botruns -- long`) and
`bot-runs-quick.bat` (`npm run botruns -- quick`), each ending in `pause` so the window stays open to read.
Night is `npm run botruns -- night` typed, or a copy of the long file with the word changed. They `cd` to
their own folder first, so they work from a double-click.

### As built (2026-12-04, Q-123)

What differs from the steps above, and why:

- **The stock hook** is one optional `who` on the sim's count helper (`addTo`), and `Sim.stockWatch`, null
  unless a recorder listens. Each place a station's stock or ore store changes passes who did it: a ship, the
  account that paid, or a word for the station's own work (`factory`, `refinery`, `blocks`, `construction`,
  `start`). Changes inside an `attempt` the sim may undo are told only once it's done. The recorder names
  them: the bot, `Miner 3` (traffic by a number of its own, first seen first: traffic has no names with
  chatter off), `Defender 1`, a lane's haulers as the Flow view names them, `Factories at X` or `X (hole)`.
  What has no `who` (a save loaded, the designer's dev buttons) is `other`.
- **The bot's books** come from the flow meter, which already books every payment with its good: the recorder
  switches one on and listens (`FlowMeter.listen`). A payment to the bot is a sale; one from it is fuel, ammo
  (what guns consume), repairs, a wreck (paid while the ship is down) or else upgrades. Added up per game
  minute, a line each by kind, good and station, so a long run's file doesn't grow by a line an ore.
- **The report's code** is `src/bot/report.ts`, beside the recorder, so it can be tested without the runner.
  Besides what ran out, it lists items a station trades and never had, in one line.
- **Broke** checks rounds and a broken gun only, the two things that stop it mining. "The cheapest repair" of a
  gun worn but not destroyed is a hull point's repair cost; a destroyed one is the part's price.
- **The runner's children** run `botruns.ts child ...` in the copy, by the copy's own `vite-node`. The run
  folder's `.logged` marks a run whose summary is in the log.
- **Fuel on** (added the same day, after the first run was read): `DEFAULTS.fuel` is off, so the run as built
  booked 0 fuel for every seed and never saw a tank, a fuel price or a station's fuel stock — the one thing
  S-118 is mostly about. The runs now ask for it on (`botGame(track, seed, { fuel: true })`), the run's first
  data line and the report's head say `fuel on`, and the window says it at the start. `npm run bot -- --fuel`
  gives a one-off run the same world; the shipped default stays off, and the tests and the parity scripts are
  untouched.
  **The first fuel-on run** (`2026-12-04 2058 quick`, commit 9dd5365, log entry in `docs/parity-log.md`) against
  the fuel-off one at `1911`: credits an hour fell 60 % to 92 % on every seed (1,197/1,962/1,700/648 →
  450/162/362/261), fuel took 700 of the 909 credits the bot earned, two seeds ended `broke`, and the bot's net
  was +0, +1, −1,770 and +0. That is the shortage S-118 describes, reproduced on four seeds: the fuel numbers
  were missing from the harness, not from the world.

## How we'll know

- **Tests** (`src/bot/bot.test.ts`, on a small world the test builds, as the bot tests do):
  - With stalls on, a bot with no station that has rounds stalls instead of ending, and goes on when rounds
    arrive (the test adds them); the stall closes with its length.
  - 15 minutes without progress with stalls on is a stall, not an end; with stalls off it still ends as today.
  - With no ammo, nothing to sell and too few credits, the run ends `"broke"`.
- **Tests** (`src/bot/runlog.test.ts`, new): the recorder writes one line a minute; a file cut off mid-line
  (as a killed run leaves it) still reads up to its last whole line; every change to a station's stock over
  a short run is named by an actor or listed as "other", and the adds and takes add up to the change in
  stock.
- **Tests** for the report: built from two hand-written data files, it puts the sections in order, marks a
  stopped seed, lists a stock's first empty minute, and the changes section lists only lines that moved.
- **The hook costs nothing off:** `npm test` time doesn't move, and `src/profile/parity.ts` gives the same
  numbers on one seed before and after (background, never gates done).
- **A quick run in the background** after the build, its folder and log entry named in the reply.
- **Try it:** double-click `bot-runs-quick.bat`. The window names the commit and four seeds and prints a line
  per seed as each game hour passes. After a few minutes, press Ctrl+C: open the newest folder in
  `runs/bot/` and read `report.md`, which says each seed was stopped and how far it got, and the top of
  `docs/parity-log.md` has the same summary. Then start `bot-runs-long.bat` and leave it.

## Needs first

- The player bot on the dice with its log: built (`src/bot/`, `npm run bot -- floater <h> <seed> --dice`,
  Q-108, Q-109; the racer Q-110).
- The Flow view's actor names: built (`actorName` in `src/flowMeter.ts`, Q-113).
- Nothing waits on Q-118 to Q-121: the harness runs on whatever world the commit has. Its numbers mean most
  once the starter system is in, and that is when the second half is specced.

## Not in this build

- **Telling the causes apart:** supply, logistics, prices or behaviour, perhaps by running the same seed
  with one thing changed (free ammo, no defenders, a stock that never runs out), and what remedy fits each.
  The second half of Q-111, specced after Q-121.
- **A scheduled start:** the user may want one later; the runner takes no input, so a scheduled task could
  call the same script.
- **The racer, and a warmed world:** the runs fly the floater in a new game. Either can be a size or option
  later.
- **The mining lab's bot** (S-28) and the bot flying the user's own save.

## Not doing

- **Resuming a stopped run:** it would mean saving the whole world mid-run. A partial run counts as it is.
- **Ending a run on a long stall:** a stall is often exactly the gap the run is for (*decided*).
