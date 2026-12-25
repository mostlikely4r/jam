# JAM

Browser game, TypeScript + Vite. Read `docs/vision.md` first: the pillars and the experience
targets that decide what comes next. Parked ideas live in `BACKLOG.md` (vibeview format).

The repo is public and may hold plans and parked ideas; whoever reads it chooses to be spoiled.
Only the README and what a new player sees in the game stay free of later features.

Hull art has its own guide: `docs/hull-art-guide.md`, for drawing a hull, placing its mounts and
matching a draft to a test. Materials have one too: `docs/materials-guide.md`, for adding an ore,
a part or a product and placing it.

## Commands

- `npm run dev`: play locally
- `npm test`: unit suite (vitest, about two and a half minutes). Must pass before a change counts
  as done.
- `npm run test:fast`: the suites that don't run the sim for long, about 8 s, most of it vitest
  starting up. Use it while iterating. It names any file over 2 s: add a sim-heavy one to its
  exclude list in `package.json`.
- `npm run build`: typecheck, the editor-boundary check, then build. Must pass too.
- `npm run layout -- <recipe>`: make sectors from recipes in `src/designer/recipes.ts`
- `npm run world`: rewrite `src/designer/world.json` in its fixed key order and re-warm `src/start.json`.
  Run it after editing the world file by hand or by script.
- `npm run parity` and the other `src/profile` scripts are slow checks. Run them in the
  background; they log results and never gate done. `npm run long` runs the long tests `npm test`
  skips (the conservation seeds, flown against records) and logs them to `docs/parity-log.md`.
<!-- vibeview:commands start -->
- **Project files:** `QUEUE.md` (the order tasks go to agents), `BACKLOG.md` (the pool of ideas
  and features), `INBOX.md` (quick notes) and `PLAY.md` (what waits for the user to try) are
  plain markdown, edited by hand or from the vibeview page. Format and agent rules:
  `~/Desktop/vibeview/FORMAT.md`; check a file with `node ~/Desktop/vibeview/scripts/check.ts
  <file>`, see what your model may take with `... check.ts --pick QUEUE.md`, and what can run in
  each lane with `... check.ts --ready QUEUE.md`.
<!-- vibeview:commands end -->

## Sessions

- Talk and small changes (under about 3 turns to explain, 1–2 files): build in the same thread.
- Longer design debates, or a mind changed mid-chat: `/spec` writes the plan, then `/build`
  it in a fresh thread, so rejected ideas don't leak into the code.
- `/next` takes the top task from `QUEUE.md` and runs the flow for its stage (spec, build,
  test, other).
- The commands are Markdown in `.claude/commands/`; `.pi/settings.json` loads that directory, so
  pi exposes them too. The same files are used in the user's other projects; what differs per
  project lives in the Workflow section below. Their source is `~/Desktop/vibeview/prompts/`:
  change them there and run `node scripts/sync-prompts.ts` in vibeview; never edit a copy here.

## Architecture

The code is moving from proof of concept to framework: entities closed for change, open for
extension. The words and the shape are in `docs/framework.md`, the road in `docs/roadmap.md`.

- **Entities are data:** a frame (hull), the parts on its mounts, an anchor or motion, an account.
  Ships and stations are both frames.
- **Behaviour comes from parts.** A new behaviour is a new part kind plus the system that reads it;
  nothing existing changes.
- **Systems ask about capabilities, never types:** "what has a dock?", not "is this the station?".
- **A part declares what it consumes** (fuel, ammo, later power); every item has one recipe shape
  (inputs, conditions, output, time).
- **Pulled, not up front:** turn a behaviour into a part when a feature needs it. Don't add new code
  written for one station, ship or item; where old code like that stays, it is temporary.

## Workflow

Read by `/spec` and `/build`.

- **Plans:** `docs/<name>-plan.md`, in the style of `docs/fitting-plan.md`. Plans stay after they
  are built, as a record of why. Mark the user's own calls *decided*; the rest is proposal.
- **Private:** nothing that spoils a surprise goes in the README or what a new player sees.
- **Designer files:** `src/hulls.json`, `src/items.json`, `src/programs.json`, `src/minds.json`
  and `src/designer/world.json` are what the designer's Save buttons write, through the dev server,
  straight into the files. A change in one that isn't yours is the user's work, never a leftover:
  do not revert it (`git checkout`, `git restore`, a stash) or fold it into a commit of your own —
  say what it holds and ask.
- **Dev tools are welcome:** when trying or testing something in the game is slow by hand (flying
  to a station, earning credits, waiting out a timer), add a dev tool for it rather than doing
  without: a button in the dev panel (Tab with `?dev`), a `?dev` overlay, a `dev*` method on the
  sim. Keep it behind `?dev`, out of what a new player sees, and name it in the plan and the reply
  so the user can use it too.
- **Demo reel:** a build with something to see adds a scene for it (`src/reel/scenes/`, see
  `docs/demo-reel-plan.md`) and names it in its play item with `- demo: <scene id>`. Once the build
  is committed, record the scene for the phone: open `?dev&reel&record=<scene id>` in the preview and
  wait for the page's "Recorded …" line (it takes as long as the scene). It writes `runs/reel/`, which
  git ignores. If it fails, say so in the reply; it never holds up the build.
- **Quick check:** `npm run test:fast`.
- **Full check:** `npm test`, then `npm run build`. Both must pass.
- **Background only:** `npm run parity` and the `src/profile` scripts, with output to a log.
- **Tests and the shipped world:** the shipped world, hulls and items are the user's, in flux.
  A test of them checks they are whole (every name points at something there, nothing is
  silently dropped), never what is in them: no counts, names or lists copied from the files.
  Behaviour is tested on a small world the test builds itself.

<!-- vibeview:workflow start -->
- **Queue and inbox:** `QUEUE.md` is the order tasks go to agents (top is next), each in a tier
  (`who:`) and able to run once its `after:` entries are built and played; `BACKLOG.md` holds
  the pool of ideas and features; `INBOX.md` holds quick notes the user sent from the vibeview
  page; `PLAY.md` lists what waits for the user to try. When the user asks what is open or what's
  next, read all four, but `QUEUE.md` and `PLAY.md` only down to `## Done` / `## Passed`: the
  finished entries are history. Then follow `~/Desktop/vibeview/FORMAT.md` for the format and for
  triaging notes with the user. Triage one note at a time, with the user: fix it now, queue it,
  backlog it or drop it; delete the note in the same change, and name the id it became in the
  commit message (`inbox: I-3 → F-41`) — or in the handoff, where the operator owns commits.
- **Claim and land:** `node ~/Desktop/vibeview/scripts/land.ts claim Q-<n>` claims a queue entry on the
  main branch, and `land.ts` alone lands a worktree's committed work there; threads take turns. Use
  them instead of doing either by hand, and land finished work yourself: nobody may come back to
  merge it. An entry already `in progress` is another thread's: go past it without mentioning it.
  `check.ts --ready` prints `unlanded:` for a branch whose queue work never reached the main branch.
- **Review:** `/build`'s review runs on pi, with read-only tools, before you commit. From the
  repo, name the plan, the checks you ran and every file you touched, in any repo:

      node ~/Desktop/vibeview/scripts/review.ts --plan <plan> --checks "<what ran>" <files>

  It takes a few minutes: run it in the background with its output in a log. If its first model
  fails, it goes on to the backup by itself: mention that in one line, and never wait for a fix
  or try one. What this project wants judged besides the plan and this file is under **Review also
  against**, if it has that line.
- **Heavy checks:** run a full test suite, or any check over about a minute, as `node
  ~/Desktop/vibeview/scripts/heavy.ts <command>`, in the background with its output in a log: one runs
  at a time on this PC and the rest wait, so threads don't slow each other into timeouts.
- **A commit, push or tool call the guard stops** (`scripts/guard.ts` in vibeview) broke a rule without
  exceptions: do what it says instead. `GUARD_OK=1` is only for what the user asked for in so many words.
- **Build notes:** never go in `AGENTS.md`; how a thing works now goes where the project's
  `AGENTS.md` says (a file per area, read on demand). It stays under 16 KB.
- **Shared files:** the commands in `.claude/commands/` and this block come from
  `~/Desktop/vibeview`. The full check must leave
  `node ~/Desktop/vibeview/scripts/sync-prompts.ts --check` clean (exits 1 on a drifted prompt or
  block); fix the drift in vibeview, never in the copy here.
<!-- vibeview:workflow end -->
- **Commits:** the agent commits. Once a change is finished and the full check passes, commit it
  without asking, one commit per change with a clear message, and name the commit in the reply.
  Don't commit when checks fail, work is half done, or a decision from the user is pending.
  Ask before pushing.
