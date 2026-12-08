---
name: drive-game
description: "Run JAM in the browser preview and drive it: start the dev server, get past the start menu, reach the sim through window.game, set up a test state with the sim's dev* methods, speed time up, run the J bot, and screenshot. Use before verifying any change in the running game."
---

# Driving the game in the preview

## Start it

- `preview_start` with `{name: "dev"}` (`.claude/launch.json`: vite on port 5199, strict port).
  Never start the dev server through Bash.
- Navigate to `http://localhost:5199/?dev`. `?dev` shows the tuning panel, the status lines and
  every pointer; without it the dev keys below do nothing.
- `?dev&layout=<name>` starts in `src/designer/layouts/<name>.json` instead of the shipped world,
  with saves of its own. Use this for a test world you build yourself.
- The game opens on a start menu ("Pick your ship"). Click a `Fly the <ship>` button (find it with
  `find`), or load a save from the same menu.

## Reach the sim

`src/main.ts` puts a handle on `window` in every build, not only dev:

```js
window.game.sim             // the Sim: the player's ship is sim.ship
window.game.restart()       // a new game
window.game.setTimeScale(n) // 1, 10, 30... the same as the dev panel's Time button
window.game.getFps()
```

Run it with `javascript_tool`. Return small values, not the whole sim, which is huge and circular.

## Set up a state

The sim has many `dev*` methods and flags (dock somewhere, drain ammo, wreck a hauler, fill a
station, give a part). They change often, so list them from the source instead of guessing:

```
node .claude/skills/drive-game/list-dev.mjs          # all of them
node .claude/skills/drive-game/list-dev.mjs dock     # filtered by name
```

It prints `file:line  name(signature)  // first line of its doc`. Read the method before using it
if the doc line doesn't settle what it does. Common ones:

- `sim.devSet(sim.ship, "<partId>", true)`: give or remove a part (also used in tests).
- `sim.devDock(id?)`: dock the player, at a named station or the nearest.
- `sim.devChangeHull(sim.ship, model)`, `sim.devGiveDroneBay()`, `sim.devDrainAmmo(sim.ship, left)`.
- Flags such as `sim.devHandDock` and `sim.devPadsFull` are plain booleans: set them.

The dev panel (Tab with `?dev`) has buttons for many of these; they call the same methods.

## Keys worth knowing (with `?dev`)

- **Tab**: dev panel. **R**: restart. **J**: start/stop the player bot in the running game.
- **Esc / P**: pause. **B**: shop when docked. **C**: chart, if the ship has a starmap.

## Missing a dev tool?

When a state is slow to reach by hand, add a `dev*` method on the sim or a dev-panel button,
behind `?dev` (AGENTS.md: "Dev tools are welcome"), and name it in the plan and the reply.

## Show the result

Check text first (`read_page`, `get_page_text`, `read_console_messages`). Take a `computer`
screenshot as proof for visual changes. The game draws on a canvas, so `read_page` sees only the
HTML around it (menus, panels, shop); for what's on the canvas, read the sim state or screenshot.
