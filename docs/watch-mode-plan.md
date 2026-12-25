# Watch mode plan: the bot as something to look at, and what it found

*2026-12-23. Backlog S-144. Slice 1 (steps 1–5) and slice 2 (steps 6–7) *built* 2026-12-25. Builds on the player bot (`docs/player-bot-plan.md`) and the bot
runs (`docs/bot-runs-plan.md`).*

## Why

The user glances at the J bot when they can't play, and wants more of it (2026-12-23): variation in what it
does, a log and a short reel of what happened, findings that flow back to the agents, and several views to focus
on or cycle through. They did this before with WoW bots, nine views on one screen, and are "a bot fanatic".

What exists: J flies the ship on any save, with one routine (mine, sell, shop). Its log goes to the console when it
stops. Only `npm run botruns` keeps files and a report.

Measured 2026-12-23, sim only: one full game with the bot takes 45 % of one thread, four take 152 %. So **several
full games at once don't fit on the page's one thread**. One game with several things to look at does.

## The picture

- **A few routines, at random or in turn** (*decided*).
- **What happened, kept after the run** (*decided*).
- **Findings flow back when conditions are met** (*decided*). Which conditions, and where to, is proposal.
- **One game, a camera that cycles** (proposal): traffic ships are bots with real errands already. Following
  one from its rock to its station costs next to nothing.
- **PC and phone** (*decided*): live with short glances on the PC, a longer recording on the phone.

## What to build

### Slice 1: watch (*built* 2026-12-25)

**1. Watch mode** (*built*). A **Watch** button in the dev panel, and `?dev&watch`. It starts a **new game of its own** and
never writes a save: the autosave in `main.ts` is off while it runs. Leaving it goes back to the start menu.

**2. The camera follows any ship** (*built*). `Renderer` gains `follow: Ship | null`; null is the player, as now.
`sim.setView(renderer.viewArea())` already wakes the world around what the camera shows. A followed ship that is
destroyed is watched for as long as the player's own wreck is, then the camera moves on.

**3. Routines** (*built*; `src/bot/watch.ts`, new), each a few minutes, the next picked by seeded dice and never the
same twice running:

- the bot mines and sells; the bot on its hull's journey; the bot mining the other way (`grab`);
- follow a miner from its rock to its station; follow a lane hauler to its next stop;
- follow the nearest fight, when there is one.

The bot keeps flying the player's ship while the camera is elsewhere. Keys: next view, hold this one, back to
the bot. The build picks free ones and shows them on screen.

**4. What just happened** (*built*). A large line says who you're watching and what it is doing. Under it, the last five
moments: a sale, a purchase, a part broken, a wreck, a stall, a fight. They come from `BotLog` and `sim.events`.

**5. The end of a run** (*built*). Stopping shows "this is what happened": length, credits earned, purchases, wrecks,
stalls, and the moments with their times. The dev server keeps it as `runs/watch/<date time>.json` with the seed and
commit, and the page lists the last ten.

**Stop here for the user to try.** Whether it is still nice to glance at after an hour is the question.

**As built, and what differs:**

- **A page of its own**, like the demo reel, with its own sim, renderer and copy of the user's tweaks: nothing of the
  user's game runs or changes under it. Opening it from a running game first saves that game as the one to continue, as
  New game does; from then on nothing is saved. It loads on demand and `scripts/boundaries.mjs` keeps it out of the
  game a player gets.
- **The world** is the warmed-up start with fresh dice (`sim.reseed`), so two runs differ. The seed also picks the
  hull. A run keeps the tweaks it ran with, since the seed alone doesn't say what world it was.
- **`setView` wakes a second place:** with the camera away, the world round the bot stays awake too, or the bot would
  fly among sleeping rocks. Sim only, one view cost 495 ms a game second and a hauler elsewhere as well 550 to 650
  (2026-12-25). The sim alone varied from 500 to 820 in the same session, so that difference is not settled. In the
  browser pane the game ran at 15 frames a second and watch mode at 12.
- **Keys:** N next, H hold, B back to the bot, Esc stops and then closes; buttons for each. The wheel zooms.
- **Times:** a bot routine lasts 4 minutes; a followed ship is watched until its errand is done and 8 seconds more, at
  most 8 minutes for a miner, 6 for a hauler and 4 for a fight. A trip with over 5 minutes left isn't joined. A fight
  is three times as likely to be picked as another view, being rare and short.
- **Moments:** sales within 20 seconds are one, since a dock pays for a hold in parts. A bot that can't go on says so,
  and the camera then stays with the others.
- **Closing the tab** keeps the run too, with its last 300 moments.
- **Demo:** the scene `watch-mode` shows the camera alone, through a new optional `follow` on a scene.
- **Saves checked by hand, in the browser** (2026-12-25): with a saved game and an autosave in storage, both slots hashed
  the same at the start of a run, after it and back at the start menu. No automated test: it would need the whole page.
- **The sim is as fast as before:** three paired runs of the shipped world, same CPU time and the same flight.
- **Not seen in the shipped world:** a fight. None was on in the minutes probed; a test covers its moment.

### Slice 2: the reel of a run, and findings (*built* 2026-12-25)

**6. Clips** (*built*). While watching, record in pieces of 20 s, and keep the pieces around a moment. At the end, those are the
run's reel: at most 10 minutes, the rarest kinds of moment first, shown in order of time. It uses the recorder,
the folder rules and the vibeview page of `docs/demo-reel-plan.md`, steps 7 and 8. Keep the last five runs' clips.
Measure the frame time with and without recording first, and write it here. If it costs too much, record
at 960x540.

**7. Findings become inbox notes, not tasks** (proposal; *built*). A task made by a bot would skip the user's say, and noise
would fill the queue.

- **What counts:** a stall, a snag or a `broke` end with the same reason, seen on two or more seeds. Watch runs and
  `npm run botruns` both count. The reason is compared with its numbers and ship names taken out.
- **The note:** what the bot was doing, the reason in its own words, each seed with commit and game time, and the
  command that repeats it.
- **Once each:** `runs/findings.json` remembers what was sent. A known one adds to its count there and sends nothing.
- **At most three notes a run.** The rest are named in the report.
- Sent through vibeview's inbox op. With vibeview not running, they wait in `runs/findings.json`.

**Stop here for the user to try.**

**As built, and what differs:**

- **What recording costs** (2026-12-25, the app's browser pane at 1920x900, 12 s stretches in turn): 11.6 ms of page work a
  frame with clips on, 11.4 with them off, 30 frames a second both ways (the pane's own limit that day). So 1280x720 stays.
- **A clip counts only when the camera was there.** The bot sells while the camera is on a hauler: that piece would show
  the hauler. A moment within 5 s of a piece's edge keeps the piece beside it too.
- **Sent as they are done**, not at the end (`src/bot/clips.ts`, `clipStore.ts`): most evenings end by closing the tab, and
  only the piece that is on, or still being sent, is lost then. The ten minutes and the five runs are kept to as each clip arrives. What is
  rare is counted within the run; of equals the latest stay.
- **A run's reel is a row of files**, `runs/reel/run-<date>-<time>-<seed>-<second>.mp4`, with one `.json` note, and is played one
  after the other: on the end screen, and in vibeview under **Bot runs**. Joining them into one file would need
  a video tool the repo hasn't got.
- **It copies the picture just drawn**, with a strip under it that says who is on and what happened. While the page is out
  of sight the game stands still, and so does the recording. **Clips on** in the bar switches it off.
- **Findings** are in `src/bot/findings.ts`. A run and seed count once per reason. A finding that was only named may be sent
  by the next run that has it. Notes that waited go first, within the same three. Before sending one it looks
  for it in the inbox, so a lost answer doesn't make two.
- **Snags** are new in the watch report and in the bot runs' data files; neither had them.
- **Repeating one:** a bot run's seed with `npm run bot -- floater 4 <seed> --dice --fuel --stalls` (`--stalls` is new), which was
  the same to the credit. A watch run's with `?dev&watch=<seed>` (new), with the tweaks it ran with; the camera wakes
  other places each time, so it drifts from there. The note says so.
- **The bot runs that were there before** aren't gone through: they are from 2026-12-04, on old code.
- **Trying it on a copy:** `REEL_PLAY_DIR` and `REEL_VIBEVIEW` as for the reel. With only the first, notes wait. An agent
  that opens `?dev&watch` without them can leave real notes.

## How we'll know

- **Tests:** the routine dice never repeat and are the same for a seed. The camera falls back when its ship is
  gone. Moments come out of a small world the test builds. Two seeds with one reason make one note, a third
  makes none, one seed alone makes none, and a fourth new reason in a run is only named.
- **In the running game:** the save slots in storage are byte for byte the same after a watch run.
- **Try it, slice 1:** open `?dev&watch` on the second screen for an evening of other work. Do you still look?
- **Try it, slice 2:** watch a run's reel on the phone, and read the notes it left. Were they worth a note?

## Needs first

- Slice 1: nothing. The bot, its log and `setView` are built.
- Slice 2: `docs/demo-reel-plan.md`, slice 2.

## Not in this build

- **A wall of full games** (S-145): each needs a thread of its own.
- **Bot characters, and "while you were away"** (S-146).
