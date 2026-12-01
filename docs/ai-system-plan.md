# AI system plan

Written 2026-11-30, from the Q-94 spec session (backlog S-77). Steps 1 and 2 *built* 2026-11-30 (Q-95);
step 3 done 2026-12-01 (Q-96): result in `docs/ai-systems/log.md`, the road paused (*decided*).

## Why

People keep saying an AI can't design a game that is fun. The user wants to test that on JAM:
have an AI design a whole system, then play it and judge. The premise is the thing being tested,
so it rests on a guess by design; the plan is the smallest fair version of the test, and stops
for the user to play.

## The picture

Items marked *decided* are the user's calls in the spec session. The rest is my proposal.

- **An agent designs first, a procedure later** (*decided*). A strong model, in its own session,
  designs one system. A procedure (code with dice) comes later, if at all, built from the moves
  that worked.
- **It may change anything** (*decided*): the world (bodies, fields, stations, what they sell and
  want), the designer data (items, hulls, programs) and code (new part kinds and the systems that
  read them), following `AGENTS.md` and `docs/framework.md` like any build.
- **It reads the repo and the user's memory** (*decided*): `docs/vision.md` first, the docs,
  code, `BACKLOG.md`, and the user's Claude memory notes for this project
  (`~/.claude/projects/C--Users-sebas-Desktop-space-game/memory/`, index in `MEMORY.md`), so it
  designs for this player.
- **It picks its aim** (*decided*): one or two experience targets from `docs/vision.md` (accepted
  ones or candidates), and says why. Whether it chooses well is part of the test.
- **Predict, then play** (*decided*). Before the user plays, the agent writes which targets it
  aims at and what the user should feel, and when. The user plays, rates each target on the 0–5
  scale and notes where it missed. The gap between prediction and play is the result.
- **Sealed and size-capped** (*decided*). The user plays blind: the design and its predictions
  sit in a file the user doesn't open until after playing. The cap: it must be buildable in one
  build session, the full check passes, and everything new lives behind the layout (below).
- **A saved layout, not the shipped world** (*decided*). The system is written to
  `src/designer/layouts/<name>.json` by a layout recipe and played through a `?dev` URL switch.
  The shipped world stays exactly as it is unless the user later says "ship it".
- **Behind the layout** (mine): new code and data may only show up in a game started in that
  layout. The shipped world plays the same: no new item, hull or program is sold, unlocked,
  carried or dropped anywhere in it. New behaviour is a new part kind that only the layout's
  stations, ships or places carry, so the shipped world simply never meets it.
- **A layout game has its own saves** (mine): a game started in a layout saves to slots keyed by
  the layout's name, so it never loads into or over the normal game, and vice versa.

## What to build

### 1. Play a saved layout (mine) — *built*

A dev URL switch: `?dev&layout=<name>` starts a new game in `src/designer/layouts/<name>.json`
instead of the shipped world.

- `src/main.ts`: read `layout` next to `dev` (only with `?dev`). Fetch the file the way the
  designer's Load does (`/__world?layout=<name>`, `src/designer/designer.ts` `loadFile`), parse it
  with `parseWorld`, and hand it to the designer (its `replace` is private today: add a small
  public way in, such as `designer.useWorld(world)`) so `layOut()` and
  `restart()` use it. `layoutKey` will differ from `start.json`'s, so the game starts cold, from
  scratch, with no warm-up: that is expected and fine for a first try. Mention it in the status
  line or the dev panel: "Layout <name>, cold start".
- A missing or unreadable file: say so on screen ("No layout <name>") and start the shipped
  world, never a blank game.
- Saves: `src/save.ts` slot keys (`SAVE_SLOTS`, `jam-save-auto` and `jam-save-manual`) get the
  layout name added when one is given, such as `jam-save-auto:ai-<name>` (the shipped game's keys
  stay exactly as they are, so existing saves still load). Loading a normal save in a
  layout game, or the other way round, can't happen because they never see each other's slots.
- Tests: the save key with and without a layout (existing keys unchanged); a layout game
  restarted keeps its layout.

### 2. Write the brief, then the first design (sealed) — *built*

**The brief**: `docs/ai-system-brief.md`, what any designing agent follows, now and for later
tries. It says, in the agent's words to itself:

- Read `docs/vision.md`, `AGENTS.md`, `docs/framework.md`, `docs/roadmap.md`, `BACKLOG.md`, the
  user's memory notes (path above), and as much code as the design needs.
- Pick one or two experience targets and say why those.
- Design one system for a new game: what is there, what the player does in the first 10, 30 and
  60 minutes, what is alive without them.
- You may change anything, inside the cap: one build session, full check passes, everything new
  behind the layout, the shipped world unchanged (`npm run world` leaves `world.json` and
  `start.json` as they are).
- Write the design and the predictions to the sealed file **before** building, then build it,
  then add what changed while building under a heading of its own (don't rewrite the
  predictions).
- Don't spoil it: commit messages, the queue entry, the reply to the user and any file the user
  sees before playing say only that system `<name>` is ready and how to play it.

**The sealed file**: `docs/ai-systems/<name>-design.md`, the first line `SEALED: don't read until
you have played and rated <name>.` It holds:

- The targets chosen and why.
- The system in words, and the recipe that makes it.
- Predictions: what the user should do and feel, with rough minute marks; a forecast rating 0–5
  for each chosen target; what it expects the user to dislike.
- What it built beyond the world (data, part kinds, systems), and what it wished it had but left
  out for the cap.

**The first design**: a fresh session, strong model, follows the brief. It picks the system's
name itself (one word, no hint of the design). It makes:

- a layout recipe `ai-<name>` in `src/designer/recipes.ts`, starting from the seed or the shipped
  world as it likes, run with `npm run layout -- ai-<name> --save ai-<name>`;
- the saved layout `src/designer/layouts/ai-<name>.json`;
- any data and code its design needs, each with tests like any build.

The `/build` review (codex) may read the sealed file and the diff: it's not the user. Its reply
to the user is the **Try it** line below, filled in, plus how long it thinks the user should play
before rating (at least 30 minutes, its call above that).

**Stop here for the user to try.**

### 3. Play, rate, open the seal (with the user) — *done*

A pair session after the user has played.

1. The user writes, before opening the seal, a play note: `docs/ai-systems/<name>-play.md`, with
   how long they played, a 0–5 rating for every experience target that came up (not only the
   chosen ones, which they don't know yet) and what was fun and what wasn't, in their words.
2. Open the sealed file together. Compare: targets chosen against targets felt, forecast against
   rating, predicted moments against what happened.
3. Write the result to `docs/ai-systems/log.md`, one entry per try: date, name, model, targets,
   forecast and rating side by side, the user's verdict (fun or not, in one line), what to keep.
4. The user decides: ship it (it becomes the shipped world), keep it as a layout, another try
   (a new brief change, a new name), or stop the road here. Each part of the design worth keeping
   becomes a backlog item.

## How we'll know

- Step 1: unit tests for the save keys and the layout restart; `npm test` and `npm run build`
  pass; `?dev&layout=nope` shows "No layout nope" and runs the shipped world.
- Step 2: the full check passes; `npm run world` leaves `src/designer/world.json` and
  `src/start.json` unchanged; a new game in the shipped world still finds none of the new items,
  hulls or programs for sale (a test that walks the shipped world's stations, if the design added
  any); the sealed file exists with all four parts.
- Step 3: the log entry exists with forecast and rating side by side.
- **Try it**: run `npm run dev`, open `http://localhost:5173/?dev&layout=ai-<name>`, and play a
  new game from the start for the time the agent named, without reading
  `docs/ai-systems/<name>-design.md`. Expect a system you haven't seen. Then write your play note.

## What changed from the plan (steps 1–2)

- Step 1: the designer takes a layout through `useWorld(world, note)`. While a layout is in play
  the designer's draft in the browser is left alone: edits made in it aren't kept as the draft, so
  a layout game never writes over the user's own designer work. Its Save and Warm up buttons are
  off too (review finding), so a layout is never written over `src/designer/world.json`. The note ("Layout <name>, cold
  start", or "No layout <name>") shows on the start menu, in the pause menu and at the top of the
  dev status lines. Saves go through `slotKey` in `src/save.ts`; the layout name is used as is, so
  `?dev&layout=ai-<name>` saves to `jam-save-auto:ai-<name>`.
- Step 2: the brief is `docs/ai-system-brief.md`; the first design is sealed in
  `docs/ai-systems/`. Its saved layout has a test (`src/designer/ai-layouts.test.ts`) that it is
  what its recipe makes, names only things there are, and runs. It added no item, hull or program,
  so there is no shipped-world shop walk to add.

## Needs first

- Saved layouts and their loader: exist (`npm run layout -- <recipe> --save <name>`,
  `src/designer/layout.ts`; `/__layouts` and `/__world?layout=` in the dev server, used by the
  designer's Load).
- Save slots in `src/save.ts` and the cold start when the layout differs from `start.json`'s:
  exist (`restart()` in `src/main.ts`).
- The experience targets and their 0–5 scale: `docs/vision.md`.
- Nothing queued has to land first. The design will meet whatever is built on the day it runs.

## Not in this build

- A procedure that rolls systems (*decided*: later, from the moves that worked).
- More tries, other models, or comparing an agent's design with a rolled one.
- Warming a layout (a `start.json` per layout); the first try starts cold.
- No-player runs measured against the targets' numbers; the judge is the user's play.

## Not doing

- Showing the user the design before they play (*decided*: sealed).
- Putting the designed system into the shipped world straight away (*decided*: a saved layout).
