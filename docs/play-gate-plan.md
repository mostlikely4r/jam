# Play gate plan: a play item blocks only when the answer matters

*2026-12-23. Backlog S-143. Built 2026-12-24 (Q-143), vibeview commit e53f606. The change is in
`~/Desktop/vibeview`, not in the game; the plan is here because the talk was.*

## Why

A queue entry waits while any entry in its `after:` is not done, **or is done with its play item still
open**. The user, 2026-12-23: good for quality, bad for motivation when there is no time to test. They want
play items to block future slices less strictly (*decided*).

Read from the files that day: five items open, one of them holding anything. P-88 holds Q-137, and Q-138 and
Q-139 wait behind it.

## The rule (proposal)

An entry waits on a done `after:` entry only when one of these is true:

1. **Its open play item says `- blocks: yes`.** Whoever builds it sets that when the plan says the answer changes
   what comes next, for example a slice that rests on a guess.
2. **Its open play item is marked `off`.** Something didn't feel right, so nothing builds on it.
3. **Two unplayed builds already sit under it.** Along any chain of `after:`, at most two done entries with open
   play items may stack up. The third waits, so a dislike never costs more than two builds.

"Not done" holds as it does today. An open item with no `blocks` field doesn't block, old ones included.

With this in, Q-137 can run at once, and Q-138 waits until P-88 or Q-137's own item is passed.

## What to build

1. *built.* **`src/shared/lanes.ts`, `readiness`:** the rule above. The chain is followed through done entries, archived ones
   included, by their own `after:`; it must survive a loop. A new reason, `stack`, beside `not done` and `play`,
   and `describeWaits` says it: "waits on Q-137 (two unplayed: P-88, P-90)".
2. *built.* **`src/server/play.ts`** and the types: `blocks` is a known field, `yes` or absent. Anything else is a warning.
3. *built.* **The page:** a play card that blocks says what it holds up.
4. *built.* **`FORMAT.md`:** the `after` paragraph, the `PLAY.md` fields and "For agents".
5. *built.* **`prompts/spec.md` and `prompts/build.md`:** a "stop here for the user to try" step says whether the answer
   changes the next slice, and the build sets `blocks: yes` only then. Then `node scripts/sync-prompts.ts`.

**This changes all the user's projects**, since the format and prompts are shared. The sync writes into their
checkouts: touch only the synced files, leave other changes there alone, and name every project changed in
the reply.

## How we'll know

- **Tests** (`test/lanes.test.ts`): an open item without `blocks` lets the next entry run; with `blocks: yes` it waits;
  `off` waits; two unplayed in a chain hold the third; passing either frees it; an archived entry in the chain
  counts; a loop in `after:` ends.
- vibeview's own full check, and `node scripts/sync-prompts.ts --check` is clean.
- **Try it:** open the space game's page. Q-137 says **can run**, and Q-138 says what it waits on.

## Needs first

Nothing. vibeview had uncommitted changes on 2026-12-23, `src/web/Lanes.tsx` and `Project.tsx` among them. They are
the user's: don't fold them into this commit.

## What changed from the plan

- **A holding item deeper in the chain holds too** (from review): if a done entry under the `after:` id has an
  open item with `blocks: yes` or `off` (say it was marked off after the next slice was built), the entry waits
  with reason `play`, naming that item. Otherwise a third build could still land on top of a dislike.
- The chain counts open items through played entries too: a passed entry in the middle doesn't reset it.
- A `blocks` value other than `yes` shows the item raw with a warning, like a bad `from`, so it holds nothing
  until it is fixed.
- The page: a play card shows a `blocks` chip and "holds Q-137, Q-138" (the entries it holds, by id); a
  queue entry's waits chip marks `stack` waits with ▶ like `play` ones. `check.ts --ready` lists `· blocks`.
- The prompt sync went out early: another thread ran `sync-prompts.ts` while these prompt edits were
  uncommitted, and committed them into every project with its own claim-at-once change (here `81b86a6`). The
  `· blocks` line in `check.ts` likewise landed in that thread's vibeview commit `a1e5974`.
- **Checked:** the space game's queue, read by `check.ts --ready`: Q-137 can run.

## Not doing

- **Dropping play items**, or passing them after some days. They stay on the list until the user has judged them.
