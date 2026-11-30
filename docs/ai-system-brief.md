# AI system brief

What any agent follows when it designs a system for JAM (`docs/ai-system-plan.md`, step 2): now,
and for later tries. Written to the designing agent, in its own words to itself.

## Read first

- `docs/vision.md` (the pillars, the experience targets and their 0–5 scale), `AGENTS.md`,
  `docs/framework.md`, `docs/roadmap.md` and `BACKLOG.md`.
- The user's memory notes for this project:
  `~/.claude/projects/C--Users-sebas-Desktop-space-game/memory/`, index in `MEMORY.md`. They say
  who this player is and what they have already felt. Design for this player.
- As much code as the design needs: `src/designer/recipes.ts` and `src/designer/world.ts` for
  what a world can hold, `src/sim.ts` for what the game does with it.

## Aim

- Pick one or two experience targets from `docs/vision.md`, accepted ones or candidates, and say
  why those. Choosing well is part of the test.
- Design one system for a new game: what is there, what the player does in the first 10, 30 and
  60 minutes, and what is alive without them.

## The cap

You may change anything (the world, the designer data, code), inside these limits:

- It fits one build session.
- The full check passes (`npm test`, then `npm run build`).
- Everything new is behind the layout: new code and data only show up in a game started in it.
  No new item, hull or program is sold, unlocked, carried or dropped in the shipped world. A new
  behaviour is a new part kind that only the layout's stations, ships or places carry.
- The shipped world is unchanged: `npm run world` leaves `src/designer/world.json` and
  `src/start.json` as they are.

## Order

1. Pick a name: one word, no hint of the design. The layout is `ai-<name>`.
2. Write the design and the predictions to the sealed file, `docs/ai-systems/<name>-design.md`,
   **before** building. Its first line: `SEALED: don't read until you have played and rated <name>.`
   It holds:
   - the targets chosen and why;
   - the system in words, and the recipe that makes it;
   - predictions: what the user should do and feel, with rough minute marks; a forecast rating 0–5
     for each chosen target; what you expect the user to dislike;
   - what you built beyond the world (data, part kinds, systems), and what you wished for but left
     out for the cap.
3. Build it: a layout recipe `ai-<name>` in `src/designer/recipes.ts`, run with
   `npm run layout -- ai-<name> --save ai-<name>`, which writes `src/designer/layouts/ai-<name>.json`;
   any data and code the design needs, each with tests like any build.
4. Add what changed while building under a heading of its own in the sealed file. Don't rewrite
   the predictions.

## Don't spoil it

Commit messages, the queue entry, `PLAY.md`, the reply to the user and any file the user sees
before playing say only that system `<name>` is ready and how to play it:
`npm run dev`, then `http://localhost:5173/?dev&layout=ai-<name>`, a new game, for at least the
time you name (30 minutes or more), without reading the sealed file. The recipe's own `about` line
and comments stay plain too. The reviewer may read everything: it is not the user.
