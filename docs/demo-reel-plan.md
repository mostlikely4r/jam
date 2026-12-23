# Demo reel plan: play items that show themselves, on the PC and on the phone

*2026-12-23. Backlog S-142. Nothing here is built. Its sisters: `docs/play-gate-plan.md` (play items block
less) and `docs/watch-mode-plan.md` (the bot as something to watch).*

## Why

Every build leaves a play item, and what builds on it waits until the user has tried it. The user,
2026-12-23: good for quality, bad for motivation, because there is little time to test one specific thing.

Where the premises come from:

- **The user's own use, told 2026-12-23.** At the PC they mostly look at another screen and have glances to
  spare. On the phone they have longer uninterrupted time to watch. They don't want to play on the phone:
  the sacrifices in input and interface are too big.
- **The open play items, read 2026-12-23.** P-88 (lit hulls) can be judged by looking. P-85 (flammable) and P-89
  (flames) mostly can. P-86 and P-87 are about the chart and the shop and need hands.
- **Measured 2026-12-23**, sim only, in node, no drawing: four small home worlds (`homeSim`, no traffic, no
  bots) stepped on one thread take 20 % of real time. One full game with the bot takes 45 %, four 152 %.
- **Tried 2026-12-23** in the browser preview: a 1280x720 canvas records to mp4 (H.264) and plays back. With
  the pane not on screen `requestAnimationFrame` ran 7 times in 6 s; a 33 ms timer drew 182 frames.

## The picture

- **Play items become scenes in the game** (*decided*): the bot shows the built thing, with text that says
  what you are looking at, and a button to pass or comment.
- **Lines point at something specific** where that helps (*decided*).
- **Passed scenes are skipped from then on** (*decided*).
- **Both screens** (*decided*): live on the PC for glances, recorded for the phone. No playing on the phone.
- **Staged, not waited for** (proposal): a scene sets up its moment in a small world and loops, so any glance
  lands on it. A bot in free play would rarely show the right thing when you look.
- **Side by side** (proposal): where a build sits behind a switch, the scene runs twice from the same seed, off
  and on.

**The limit:** a scene can pass how something looks, not how it feels to fly.

## What to build

### Slice 1: the live reel

**1. A scene** (`src/reel/scene.ts`, new; scenes in `src/reel/scenes/<id>.ts`, one file each). Data plus two
functions:

- `id`, `title`, `seconds` (20 to 40), and `captions`: `{ from, text }`, one short sentence each.
- `pointers`: `{ from, until, label, at(sim) }`, where `at` gives a world position or null.
- `variants`: one or two of `{ label, tuning }`. Two are drawn side by side.
- `make(tuning)`: a sim, from `homeSim` (`src/home.ts`) or another small world, always on the same seed.
- `act(sim, seconds)`: called before every step. It gives the player's orders (`orderMove`, `orderFace`,
  `controls`), or hands the ship to a `DronePilot`, as `src/demo.ts` does.
- `reached(sim)`: whether the thing it is there to show has happened. Read by the test in step 5.

**2. The reel page** (`src/reel/reel.ts`, new). Full screen over the game, which holds still behind it, as it
does behind the designers. One `Renderer` per variant.

- Opened by a **Demo reel** button in the dev panel, and by `?dev&reel`, which goes straight there past the
  start menu, so it can sit on the second screen.
- Readable from a distance: caption at 28 px or more, the item's id and title, "2 of 3".
- A scene plays twice, then the next. The mouse over the page holds the current one.
- With nothing open to show, it says so.
- Stepped with a fixed `TICK`, as `ShipDemo.update` does. It never saves and never touches the game's own sim.

**3. Which scenes play.** An open item in `PLAY.md` names its scene with `- demo: <scene id>`. vibeview already
keeps fields it doesn't know. Open items with a scene play, newest first. A name with no scene behind it is
listed on the page as missing, not dropped.

**4. Pass, Comment, Later.**

- **Pass** passes the item. **Undo** shows for 10 s and reopens it.
- **Comment** opens a text box and holds the reel. Sending marks the item off, with the text as an inbox note.
- **Later** hides it until the page is reloaded.
- The item's own text is one click away. Where it asks for more than looking ("mine for ten minutes"), the
  user still decides whether to pass it.
- They go through vibeview, which already does `pass`, `off` and `reopen` on `POST /api/projects/space-game/play`,
  with the archive and the commit. The page can't call it from another origin, so `vite.config.ts` gains
  `/__play`: GET returns vibeview's project view, POST forwards those three ops only, with the
  `X-Vibeview: 1` header, to `http://127.0.0.1:4870`. It refuses a POST that isn't JSON or that comes from
  another origin.
- On a version conflict: read again and retry once. With vibeview not running, the reel still plays and the
  buttons say why they are off.
- An agent never presses them. They are the user's word.

**5. The first two scenes, and the test.**

- `lit-hulls` for P-88: a floater beside a rock, turning on the spot. `litLook` off and on. A pointer to the
  bright edge. A home world has no star, so the light comes from the upper left; the caption says so.
- `real-flames` for P-89: a racer burns, coasts, burns, then turns a quarter and stops. `realFlames` off and on.
  Pointers to the gap in the trail and to each puff.
- Add `- demo:` to those two items in `PLAY.md`.
- `src/reel/scenes.test.ts` runs every scene without drawing and checks that `reached` comes true within
  `seconds`. Passed scenes stay in the repo, so this also says when a later build breaks an old demo.

**6. House rules.** `src/reel/` is a dev tool: loaded on demand from `main.ts`, and added to the pattern in
`scripts/boundaries.mjs`. In `AGENTS.md`, Workflow, outside the vibeview blocks, one line: a build with
something to see adds a scene and names it in its play item.

**Stop here for the user to try.** That a glance is enough to judge by is a guess until then.

### Slice 2: the same scenes on the phone

**7. Record.** A **Record** button on the reel page, and `?dev&reel&record=<scene id>` for an agent.

- Draws scenes to a 1280x720 canvas, captions and pointers included, and records it with `MediaRecorder` as mp4,
  or webm where mp4 isn't supported.
- **Paced by a timer, not `requestAnimationFrame`**, which nearly stops when the page isn't on screen.
- Posts the file to the dev server (`/__reel`), which writes `runs/reel/<scene id>.mp4` and a small `.json` with
  the commit, date and length. Scene ids are checked against `^[\w-]+$`. `runs/` is git-ignored.
- Written in the **main checkout**, also from a worktree (`git rev-parse --git-common-dir`), since that is the
  folder vibeview serves.

**8. Watch on the vibeview page** (in `~/Desktop/vibeview`, its own commit).

- `GET /api/projects/:id/reel/<file>`: only `.mp4` and `.webm` inside that project's `runs/reel`, with range
  requests, so a phone can seek. It sits behind the same access check as the rest.
- A play card with a recording shows the video above its Pass and "off" buttons, which exist, and its commit's
  date, so an old recording can be told from a new one.
- **Watch all** plays the open ones in a row, with the buttons under the video.

**9. Agents record.** The line in `AGENTS.md` from step 6 grows: record the scene at the end of the build.
A failed recording is named in the reply and never holds up the build.

**Stop here for the user to try, on the phone.**

## How we'll know

- **Tests:** step 5's scene test. `/__play` forwards only the three ops and refuses another origin. The reel's order
  and what it skips, from play text the test writes. In vibeview: a path outside `runs/reel` is refused, a range
  request gets the right bytes.
- **In the running game:** the reel plays both scenes, side by side and in step. Try Pass and Undo against a
  copy of the project's files, never the user's own `PLAY.md`.
- **Cost:** the frame time with two variants on screen, written here. Target: 60 frames a second on the user's machine.
- **Try it, slice 1:** `npm run dev`, open `http://localhost:5173/?dev&reel` on your second screen and work on
  something else. When you glance over, can you tell in a few seconds what you're looking at? Pass or comment
  on one, and see it leave the reel.
- **Try it, slice 2:** open vibeview on the phone, press **Watch all**, and pass one from the couch.

## Needs first

Built: `homeSim`, `ShipDemo`, `Renderer` on any canvas, `litLook`, `realFlames`, and vibeview's play ops. vibeview had
uncommitted changes on 2026-12-23, `src/web/Project.tsx` among them: slice 2 must not fold them into its commit.

## Not in this build

- Scenes for P-85, P-86 and P-87. P-85 is a good third once the reel is liked.
- Several scenes at once as a wall. The numbers allow about four small ones, before drawing.
- The bot's free play on the reel: `docs/watch-mode-plan.md`.

## Not doing

- **Playing on the phone** (*decided*).
- **Passing by silence:** an item nobody judged stays open.
