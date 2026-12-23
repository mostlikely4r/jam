# Real flames plan

Written 2026-12-23. Backlog S-128, out of the vision guide (`docs/vision-guide.html`, the Flight
chapter). Drawing only: nothing in the sim, a save or a price changes.

## Why

Every ship has an engine, and today every engine is the same flat orange triangle that flickers at
random. So the thing you look at most says the least: not how heavy the ship is, not who flies it,
not how well.

The user asked for two feelings by name: the small thrusters of Kerbal and Space Engineers, and
Homeworld's glowing trails. They then saw both in the guide and called its graphics "really spot on".

What each premise rests on:

- **The look is liked:** the user's own look at the guide. **That it works in the game is a guess**: more
  ships, more rocks, a smaller ship on screen. So the whole plan is one slice behind a switch.
- **The game already knows all of it:** read in the code. `ship.firing` has each thruster's level,
  0 to 1, and each thruster has a mount with a place and a direction.
- **What it costs in frame time is not known.** It is measured as part of the build.

## The rules

*Decided* are the user's calls (2026-12-23, some made for `docs/working-look-plan.md`). The rest is my
proposal, open to veto.

1. **See things be there, with a reason** (*decided*). A flame, a puff or a trail comes out of a
   thruster that is on the ship, works, and is firing now.
2. **A trail only where the main engine burned.** A coasting ship leaves nothing.
3. **No pirate is given away.** What the player couldn't see leaves nothing they can see.
4. **The hulls and mounts stay as they are** (*decided*).

**No invented partner puffs.** The guide showed a turn as two opposite puffs at once, bow and stern. On
today's hulls that would be a lie: each has one thruster per turning direction, near the back, so
the second puff would come from nothing. The pair is there in time instead: a puff on one side
starts the turn, a silent swing, and a puff on the other side stops it. A hull that is ever given two
turn thrusters for one direction shows both, with no change here.

## What the game draws today

In `src/render.ts`:

- `drawShip` loops over `hullMounts(ship.model)` before the hull is drawn, takes those with a `role`
  whose part works and whose role is in `ship.firing`, and calls `drawFlame`.
- `drawFlame` is one orange triangle, its length random every frame, so it flickers even while paused.
- `drawBlackMarket` calls `drawFlame` too, for the freighter's burn.
- `ship.firing` is cleared and filled again every tick, and there are 120 ticks a second. A frame sees
  only the last one, so a one-tick correction can go undrawn.

## The build

### 1. The switch, and plumes (*built* 2026-12-23)

**The switch.** `realFlames` in `src/tuning.ts`, a checkbox beside `litLook`, labelled "Real flames,
puffs and trails", **default off**. Off draws exactly what is drawn today. It stands apart from
`litLook`, so each look can be judged alone.

**Where the code goes.** A new `src/exhaust.ts` with the maths and the memory, no canvas in it, so it can be
tested, the way `src/litLook.ts` is. The drawing stays in `src/render.ts`.

**The main engine's plume** (role `thrusterMain`):

- A soft tongue of light: white-hot down the middle at the nozzle, the ship's colour round it, fading
  to nothing at the tip. Drawn additively (`lighter`), under the hull, where the triangle is now.
- **The colour** is the one the ship is drawn in: the colour passed to `drawShip`, before `hullTint` wears
  it. Brighten it until its strongest channel is 255, so grey traffic still glows. A pirate burns
  red, a defender green, a lane hauler gold.
- **The size** follows the level: length `(1.6 + 4.2 × level) × mount.scale` ship radii, width
  `(0.75 + 0.45 × level) × mount.scale`. These are the guide's numbers in its own units and too big to
  copy blindly: start at two thirds of them and set them by eye.
- **It breathes, it doesn't flicker:** 7% in length, on the sim's clock (`sim.now`) and the ship's own
  phase (`phaseOf`). Paused, it holds still.

The plume is a picture made once per colour and kept (`plume` in the guide shows the maths), then drawn
stretched. Never build it pixel by pixel in a frame.

**Edge cases.** The black market's freighter gets the same plume in its stripe's red. A mount's
transparency (`alpha`) doesn't dim its plume: light isn't a part. Under 10 pixels of ship, draw the
plume without its breathing and nothing else. The shop, the start cards and the hull designer draw no
flames today and still don't.

### 2. Puffs from the small thrusters (*built* 2026-12-23)

Turn, strafe and reverse thrusters burn short, cold and white (blue-white, about `190,220,255`):

- A small jet at the mount, along the way it faces, about 1.3 radii long at full level times
  `mount.scale`. Reverse gets twice the length: it is a brake and should look like one.
- **It lingers 0.12 s** after its last firing, fading, so a one-frame correction is seen and a train of
  tiny ones doesn't strobe.
- **Bits of it drift off:** while it fires, now and then a soft round puff leaves the nozzle, with the
  ship's own speed plus a push the way the jet goes, growing and fading over 0.3 to 0.6 s. At most 40
  at once per ship and 300 in all; the oldest goes first.

So precision looks like precision: a careful docking is a row of small white taps.

### 3. Trails where the main engine burned (*built* 2026-12-23)

**What it looks like.** A ribbon from each main nozzle, in the plume's own colour with a thin pale core,
widening a little and fading with age. Where the engine was off there is a gap. Its brightness follows
the level it was burned at. The hauler has four main engines, so it draws four lines.

**What it remembers.** For each ship, per main mount, points of place, level and time. One every 0.1 s
of sim time while the engine burns, plus one as it starts and one as it stops. A point is dropped once it is
older than the trail's life, and there are never more than 220 per mount. Kept in a `Map` by ship, a ship leaving
it when its last point is gone, so a destroyed ship's trail fades out behind it. Cleared for a new `Sim`. Never saved.
Time is the drawn moment, `sim.now - (1 - alpha) * TICK`, as `drawGritStreaks` uses.

**A mark stays where it was made, in what carries the ship.** Fields and stations move and turn, and take
ships along (`Sim.carry`). Without care, the trail of a ship working in a field slides away sideways.
So each point is stored in one of two ways, by the ship's `frameShare` when it is made:

- **Fully carried (1):** relative to `ship.frame`, its place and rotation, as `ghosts` does for a pirate last
  seen, and drawn from that frame's interpolated place. A `Deposit` doesn't turn: rotation 0. The point keeps
  that frame, also after the ship has left it.
- **Partly or not (under 1):** between places a ship moves with a blend of them, so no single frame is right.
  Store the world place less the ship's `carriedX`, `carriedY`, and draw it with what they are now
  (interpolated from `prevCarriedX`, as `drawDust` does). Over a few seconds that is close enough.

A line that crosses from one to the other joins up: both give the same place at the moment of crossing.
Puffs that drift off (step 2) use the same storage.

**How long.** A slider, `trailSeconds`, "Trails last (seconds)", 0 to 20, **4 to start with**. At 0 there are
plumes and puffs and no trails, so the user can judge them apart.

**Where in the picture.** After the back clouds and before the stations: under stations, rocks, ore and
ships, so a trail never hides something you want to click. The front clouds hide them, as they do ships.

**Who leaves one.** Every ship `drawShip` draws, except drones: a swarm would scribble the screen full.
Pass that in as an argument from `drawDrone` and the bay drones' call; don't ask what the ship is.

**Pirates.** Points are only added inside `drawShip`, and an unseen pirate never gets there
(`drawFighter` returns at its ghost). When a ship wasn't drawn for more than 0.25 s of sim time, its next
point starts a new piece, so no line joins the two sightings and shows where it hid. The points it left
while in sight stay until they fade: the player saw those being made.

**Edge cases.**

- At Time ×30 a frame is longer than 0.25 s, so there are no trails. At ×10 there are. That is fine.
- A jump (a new ship, `devDock`, a load) breaks the ribbon by the same rule, or by a distance no ship
  could have flown in the time between.
- In a dock or under a roof nothing fires, so nothing is drawn.
- A ship out of view becomes a record. Its trail goes on fading, and starts fresh when it returns.
- Several ticks can pass between frames. Reading `ship.firing` once a frame is enough: no hook in the sim.

**Stop here for the user to try.** All three steps are one slice.

## How we'll know

**Tests** (`src/exhaust.test.ts`), on ships and frames the test builds itself:

- A coasting ship adds no points; a burn adds them; a burn, a coast and a burn give two pieces.
- Points older than the trail's life are gone, and there are never more than the most allowed.
- In a frame that moves and turns, a point's place holds still relative to that frame.
- Partly carried, a coasting ship with no speed of its own stays beside its last point.
- A destroyed ship's points fade out and then its entry is gone.
- A gap of over 0.25 s between draws, or a jump, starts a new piece.
- With `trailSeconds` 0 nothing is remembered.
- A jet is still there 0.1 s after its last firing and gone after 0.12 s.
- A broken thruster gives no plume, puff or point.
- Two turn thrusters on one direction both puff; one puffs alone.
- The brightened colour keeps its hue and has a channel at 255.

**In the running game:** with the switch off, `drawFlame` is called as before and the exhaust memory
stays empty. Check a paused game holds still. Take a screenshot of a racer turning, a floater braking
and a hauler leaving.

**Cost.** Time the whole frame with the switch off and on, same view, with as much traffic and as many
rocks as can be had, several runs each, nothing else heavy running. Target: at most 2 ms a frame more.
If it is over, draw fewer points first, then fewer layers. Write the numbers here.

**Try it:** `npm run dev`, open with `?dev`, press Tab and tick **Real flames, puffs and trails**.

1. Fly the Racer: burn, let go, burn again. The line should have a gap where you coasted.
2. Turn a quarter and stop. A puff on one side, quiet, then one on the other. Does it feel like a small
   nozzle doing work?
3. Press **Hauler here** and watch it leave. Does it feel heavier than you?
4. Slide **Trails last** to 0, then to 15. Which would you keep?
5. Mine for ten minutes with it on. If you want to turn it off, that is the answer.

## As built (2026-12-23)

- **Where:** `src/exhaust.ts` holds the maths and the memory (`Exhaust`: trail points per main
  mount, lingering jets, drifting puffs; `nozzles`, `glowColor`, `plumePixels`, `plumeSize`,
  `breath`). `src/render.ts` draws: `drawExhaust` from `drawShip`, `drawPlume`, `drawJet`,
  `drawTrails` (after the back clouds), `drawPuffs` (before the first ships). `realFlames` and
  `trailSeconds` are in `src/tuning.ts`, in the dev panel's Traffic box.
- **A trail line runs up to the nozzle** while the engine burns: the newest point is the nozzle
  now, not kept, so the ribbon doesn't lag a tenth of a second behind.
- **Puffs** leave at about 14 a second at full level (a faint trim still makes some), each pushed
  3.5 to 7.5 radii a second the way the jet goes, plus the ship's own speed, kept in its frame
  the same way as trail points.
- **The breathing** is two slow sines (about 2 Hz and 0.8 Hz), not the guide's 10 Hz, which read as
  a flicker.
- **Under 10 pixels of ship** (zoomed far out): the plume holds still, and there are no jets and
  no puffs. Trails still draw: a reading of "nothing else" as the plume's extras, since far out is
  where trails are most worth seeing. Change it if that reads wrong.
- **Switching it off** clears the memory, so nothing old shows when it is ticked again.
- **Sizes** are the guide's at two thirds, as proposed, and not yet set by eye in play: a hauler's
  plumes look short for its size, which is its mounts' scale. `plumeSize` and `TRAIL_LAYERS` are
  the knobs.

**Cost** (measured 2026-12-23 in the browser preview, pane hidden, so a rough guide): the new
drawing (`drawExhaust`, `drawTrails`, `drawPuffs` together) took 0.95 ms a frame with 13 ships about
and 4 s trails, before the trail was batched. Trails alone on a test memory of ribbons all in view:

| Trails | Points in view | First draw | Batched fills, 3 layers | And every other old point |
|---|---|---|---|---|
| 20 s, 30 ships burning | 6000 | 17 ms | 9.4 ms | 6.0 ms |
| 4 s, 30 ships burning | 1200 | | | 1.7 ms |
| 4 s, 8 ships burning | 320 | | | 0.4 ms |

So at the default 4 s it keeps under the 2 ms target even with 30 ships burning in view. At 15 to
20 s with a crowd burning it doesn't: that is the slider's far end, there for trying.

## Needs first

Nothing. `ship.firing`, mounts with roles, the ship's `frame` and `frameShare`, and `litLook`'s pattern are all built. The
next slice of `docs/working-look-plan.md` (Q-137) touches the same drawing code, so build one at a time.

## Not in this build

- **A cost measured with the game in front of someone**, the pane visible and nothing else heavy
  running. The numbers above come from a hidden preview.

- **Following a trail, and coasting to hide** (S-129). That is a rule for the sim and needs these to be
  liked first. Nothing here is read by any pilot.
- **The nozzle warming with the throttle:** step 4 of `docs/working-look-plan.md`.
- **Light from an engine falling on hulls and rocks**, heavier engines taking longer to reach full push (that
  is the sim), and sounds.
- **Turning it on by default:** after the user has played it.
- **Turn thrusters at both ends of a hull**, for real pairs of puffs. The hulls are the user's.

## Not doing

- **Puffs from places without a thruster.**
- **A trail while coasting**, or one that marks every ship on the chart.
