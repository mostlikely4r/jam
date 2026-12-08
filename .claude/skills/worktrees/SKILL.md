---
name: worktrees
description: "Safe git worktree handling in this repo on Windows: making a scratch or frozen copy of a commit (baselines, parity runs), installing its node_modules, and removing it without wiping the main checkout's node_modules. Use before any git worktree add, remove or prune."
---

# Worktrees

## The rule

**Never give a worktree a junction or symlink to the main checkout's `node_modules`.** On Windows,
`git worktree remove --force` follows the junction and deletes what it points at: on 2026-12-02 it
emptied the real `node_modules`, and `npm run dev` failed with "'vite' is not recognized".

## Make one

```
git worktree add --detach "<path>" <commit>
cd "<path>" && npm ci
```

- `--detach` for a frozen copy (baseline, parity, long runs); a branch only when the work will be
  committed there.
- Scratch copies for comparisons go beside the repo (`../space-game-<purpose>`), as `parity` and
  `botruns` do. `.claude/worktrees/` belongs to the app's own sessions.
- `npm ci` in the copy is the cost of safety. Never skip it with a link.

## Remove one

1. `git worktree list` and check that the path is the one you made, and that it isn't a session's
   worktree that is still in use (`.claude/worktrees/<name>`: ask before removing one of those).
2. Check for a link first: `cmd //c dir "<path>"` and look for `<JUNCTION>` or `<SYMLINKD>`
   next to `node_modules`. If there is one, remove only the link with
   `cmd //c rmdir "<path>\node_modules"` (rmdir on a junction removes the link, not the target).
3. `git worktree remove "<path>"`. Use `--force` only after step 2, and only for a copy with no
   work worth keeping. Uncommitted changes there are lost.
4. `git worktree prune` to forget copies that were deleted by hand.
5. Afterwards confirm the main checkout is whole: `node_modules/.bin/vite` exists. If it doesn't,
   `npm ci` in the main checkout restores it. Tell the user it happened.
