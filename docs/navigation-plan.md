# Navigation plan: places ships go round

Written 2026-12-09, straight after clouds step 3 was specced (`docs/clouds-plan.md`). Step 1 is
*built* (2026-12-09, Q-127) and step 2 is *built* (2026-12-09, Q-128); see each step's build notes.

## Why

Clouds are terrain (*decided*, `docs/clouds-plan.md`). The choice they offer is to go the long way
round, to put up with the penalty, or not to go there at all. Today every ship flies straight
through every cloud, so that choice belongs to the player alone, and only when flying by hand. Two
things wait on this:

- **Clouds that hurt.** The rule since clouds step 2 is that no cloud may harm a ship while ships
  can only fly straight through. Flammable, frozen, corrosive and micro asteroids all wait on that
  rule (`docs/clouds-plan.md`, *Not in this build*).
- **The user's own layout.** The user has placed a cloud to hide the pirate base and one that damps
  part of a field (their play, 2026-12-09). Traffic should treat both as places with a reason to
  stay out.

Where this comes from: the user's design call in this talk, not play. Whether traffic visibly
bending round a cloud reads well on screen is a **guess**, so step 1 stops for the user to watch
it.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

**One setting on every place** (*decided*)

- Every place gets a navigation setting, set by the system designer: `nav`, one of three values.
  - **through** (the default): nobody treats the place specially. This is how every place behaves
    today, so nothing changes until the designer sets something else.
  - **round**: ships that are passing by fly round it. A ship whose destination is inside it still
    goes in: a miner whose rock is there, a hauler whose stop is there.
  - **keep out**: as round, and when a ship has a choice (which field, which rock, which station,
    which prey) it doesn't pick anything inside. It goes in only when it has no other option, such
    as a station inside the place that is its only stop.
- "Every place" means the world file's places that have a reach: fields, stations, pirate bases and
  clouds (mine). Anchors and spawn points are points, not places to avoid, and bodies already have
  their own keep-out circle (`Sim.keepOutAt`).

**What shape ships go round**

- A cloud: its **true ellipse** (*decided*), turned as it is at that moment. A long, thin wall stays
  a wall.
- Any other place: its reach circle (mine).
- **The ring's hole and the arc's gap count as solid** (mine). Nobody threads a turning gap or aims
  for a hole. Timing a run through a gap belongs to a later satnav upgrade.
- **When the destination is inside the shape, the ship goes in** (mine). For example, a field in a
  ring's hole is reached by crossing the ring. The setting only shapes what a ship passes, never
  where it is going.
- **A small clearance** (mine): paths keep a margin outside each shape, so ordinary drift doesn't
  carry a path inside. A new tweak, `navClearance`, in its own "Navigation" group in
  `src/tuning.ts`. The proposed start is 150 units.

**Who reads it**

- **Every AI ship** (*decided*): traffic, miners, haulers, pirates, defenders, drones, collectors
  and escape pods. Every pilot class in `src/pilot.ts` other than the player's.
- **The chase wins** (*decided*). A ship following a target (a pirate on the player's tail, a
  defender after a pirate, a wingman with the player) follows it inside. The setting shapes routes
  and choices, not pursuit. Keep out still stops a ship from *starting* a hunt for prey that is
  inside.
- **The pirate base's own pirates** go home into it, because home is their destination (mine:
  it falls out of the rule).
- **The player** (*decided*):
  - **Autopilot** (the program that exists) keeps flying straight through.
  - **Autopilot II**, a new program, does everything Autopilot does and also goes round places set
    to round or keep out.
  - **Route planner** (`clickRoute`), which already steers Click to move round what's in the way,
    reads the setting too. A click on a spot inside the place still goes straight in, because
    that spot is where you're headed.

**Out of view** (*decided*: a longer trip is fine)

- A trip record plans the same path round avoided places **once, when the trip starts**, and uses
  that longer length for its time. Its position along the way follows the bent path, as it already
  does round bodies (`TripRecord.path`).
- Places that move or turn during the trip aren't re-planned out of view.
- **Never inside where it shouldn't be** (the user's concern, *decided*): when a record becomes a
  flown ship as the camera comes near (`Sim.wakeRecord`, and the pod hand-off in the pod step), it
  checks its spot. If it is inside a shape it avoids, and that shape doesn't hold its destination,
  it is placed where its path crosses that shape's edge, on the near side, plus the clearance. Then
  it flies on round it. This is the same move the record placement already makes for bodies'
  keep-out circles (the loop in the record position code, just before `wakeRecord`).
- On screen, a cloud may drift over a ship. That ship leaves by the shortest way out and then goes
  round. A player may see a ship coming *out* of a cloud, but never one sitting in or crossing one it
  avoids.

**What the player sees** (*decided*)

- The setting itself is never shown in the game: not on the chart, not in the HUD. The player learns
  it from how traffic behaves.
- Autopilot II's course on the chart is drawn as its planned path, bends included, so the player
  can see why a trip is longer. Plain Autopilot keeps today's straight dashed line.
- The system designer shows the setting in each place's panel, and the map marks it: a dashed edge
  for round, a hatched edge for keep out (mine).

## What to build

### Step 1: the setting, and AI ships that go round (*built* 2026-12-09)

**The world file** (`src/designer/world.ts`, `src/designer/designer.ts`)

- New `WorldNode` field `nav`: `"through" | "round" | "keep out"`, default `"through"`. Places with a
  reach have it: fields, stations, pirate bases and clouds.
- In `parseWorld`, an unknown or missing value reads as `"through"`. In `stringifyWorld`, `nav` is
  left out when it is `"through"`. **Edge case:** today's `world.json` must save byte for byte the
  same. Add `nav` to `NODE_KEYS` after `drops` and before the cloud keys.
- Copies share it, as they share other settings.
- The designer panel of each of those kinds gets a "Ships" picker with three options, each explained
  in a line: through, "round: ships passing by fly round it", "keep out: round, and nobody picks
  anything inside it when they have a choice". The designer map draws a round place's edge dashed
  and a keep-out place's edge hatched. Clouds use their ellipse, everything else its reach circle.
- The link (`src/designer/link.ts`) carries `nav` onto the game's place: the `Poi` of fields,
  stations and the pirate base, and the `CloudSpec`.

**Shapes to go round** (new `src/nav.ts`, pure, plus `src/route.ts`)

- An obstacle is a circle `{ x, y, radius }` or an ellipse `{ x, y, a, b, turn }`, each with the
  `nav` value it came from and an identity, so a ship can tell whether its destination is in it.
- `insideObstacle(o, x, y)` and `edgeToward(o, from, to)`: whether a point is inside, and where the
  segment from inside to outside crosses the edge.
- **Going round an ellipse:** map into the ellipse's own frame, scaled so it becomes the unit
  circle, plan there with the existing `pathAround`, and map the corners back. Straight lines stay
  straight under that map, so a path that clears the circle clears the ellipse. The clearance is
  added to both semi-axes before the map. The path's length is measured back in the world, not in
  the scaled frame.
- `Sim.navObstaclesAt(time, ship, destination)` lists the obstacles a ship avoids at that moment:
  every place set to round or keep out, minus any whose shape holds the destination, and minus the
  ship's chase target's place while it is chasing.

**Flown ships** (`src/sim.ts`, `src/pilot.ts`)

- `Sim.cornerToward` today finds the next corner round the first body in the way. Widen it to take
  the ship's obstacles as well: the first thing in the way, body or place, is the one to go round
  first. Its "already inside, climb out first" branch covers a ship that a cloud drifted over: it
  leaves by the nearest edge.
- Every AI pilot that calls `cornerToward` or `routeAround` passes its destination, so the place
  holding it is left out. A pilot in a chase passes its prey's position, so the prey's place is left
  out too.
- The planner used for trips (`planRoute` via the pilot's route method, `src/pilot.ts` near
  `planRoute(`) plans round the first obstacle in the way, as it does for bodies. Several obstacles
  are handled one after another, as the ship reaches each corner. That is how bodies work today.

**Keep out in choices**

- Wherever a pilot picks among options, a target inside a keep-out place (and not the only option)
  is dropped from the list before it picks. The known places it picks:
  - a miner choosing a field, and a rock within a field (`src/pilot.ts`, the field and rock picks
    near the two `cornerToward(... field.poi ...)` calls);
  - traffic and pods choosing a station to dock or sell at;
  - pirates choosing prey (a hunt isn't started on a ship inside);
  - wanderers choosing where to go.
- The builder lists every other pick they find and applies the same rule, naming each in the plan's
  build notes.
- Haulers' lane stops are authored, not chosen, so they always go (mine).

**Out of view** (`src/sim.ts`, `src/farside.ts`)

- When a record's trip is planned, its path goes round the obstacles at the start time, one after
  another, and its length sets `arrive`.
- The record placement code (just before `wakeRecord`) adds avoided shapes to its push-out, after the
  bodies. A spot inside a shape it avoids moves to the shape's near edge along the path, plus the
  clearance. It does the same for a pod's record when the pod comes into view.
- Add the new step part, if any, to `src/farside.ts` with its out-of-view answer.

**Dev tool** (`?dev`)

- In the dev panel (Tab), a **Nav count** line: how many times, since the game started, a ship came
  into view inside a place it avoids (after the push-out, so it should read 0), and how many ships
  are inside one right now. The user and the builder can watch it while playing.

**Stop here for the user to try.**

**Build notes, step 1** (2026-12-09):

- Every shape is one kind: a turned ellipse (`NavObstacle` in `src/nav.ts`), a reach circle being one with both
  axes the same. `pathRound`, `cornerRound`, `routeRound`, `edgeToward`, `insideObstacle` and `leaveAlong` do the
  maths; the sim lists the places (`Sim.navPlaces`, once a tick) and drops the destination's
  (`Sim.navObstaclesFor`). `navObstaclesAt(time, ship, destination)` became `navObstaclesFor(destination)` at the
  present moment: nothing needed another time, and no chase goes through it (below).
- **Flown:** `Sim.cornerToward` takes the obstacles, so `ShipPilot.travel` (miners, traffic, haulers, tow and block
  runs, lane haulers, drones) goes round; the first met, body or place, goes first. Its inside branch climbs out
  by the nearest edge. Fighters never went round bodies (their trips are `flyTo`), so their trip home and their
  patrol legs go through a new `flyRound` that bends round places only, bodies as before. Chases (fight, search,
  answering a call, rescue, collectors following their owner) stay on `flyTo` and follow anywhere: the chase wins
  by not asking. Pods flown in view (NPC and the player's) pass their dock's obstacles to `cornerToward`.
- **Records:** `ShipPilot.plan` bends each leg of the body route round the places (`routeRound`) and adds the
  extra length's time to `arrive`, so every record leg, trip estimate and fuel estimate counts the detour.
  `Sim.putRecord` pushes the ship out of a place it avoids after the bodies (`Sim.leavePlaces`, the nearer
  crossing of its path, plus the clearance). An NPC pod's out-of-view line is still straight and timed straight;
  when it comes into view it is pushed out the same way. `navWokeInside` counts any that still came into view
  inside.
- **Keep out in choices:** `Sim.choosable` and `Sim.keptOut`. Applied to: a miner's field pick
  (`pickField`, which the wander and home-field picks read too); a rock in its field (one inside only when none
  is outside) and loose ore (left alone inside); a station to sell at (`oreBuyer`, `refusedOreBuyer`, and the
  nearest dock when it has no buyer, via `nearestDock(..., choosing)`); both ends of a trade (`bestTrade`); a
  pirate's or defender's prey (no hunt starts on a ship inside); a fighter's patrol spot. Not applied: the dev
  panel's send-to (a one-off order), home and fuel stops (authored), lane stops (authored), an NPC pod's home.
- **Dev tool:** the Nav count line sits at the top of the dev panel (Tab), always shown with `?dev`.
- **Tests:** the sim scenarios went into a new `src/navigation.test.ts` (sim-heavy, so in the fast suite's exclude
  list), not `src/sim.test.ts`. The record checks call `putRecord` directly. Probe: `npm run navprobe` (new, logs to
  `docs/parity-log.md`).
- **Review** (Codex): (1) a place's detour in a record's plan doesn't also go round bodies: left, since a record's
  plan only ever went round the one nearest body and placement already pushes it out of every body's circle;
  (2) the dev send-to skips keep out: left, it's a one-off order; (3) the Nav count measures the true shape, not
  the shape plus clearance: left, the clearance is a margin, not the place.

### Step 2: Autopilot II and the Route planner (*built* 2026-12-09)

**The program** (`src/programs.json`, `src/sim.ts`)

- New program `autopilot2`, "Autopilot II": "As Autopilot, and plans round places it should go
  round". Proposed (mine): tier 3, CPU 4, RAM 1, price 1600 (twice Autopilot's 800). Same icon
  glyph as Autopilot, with the mark the designer uses for a second level.
- It stands in for Autopilot. Every check of `parts.has("autopilot")` (in `Sim.orderTravel`,
  `orderTravelDeposit`, the chart's "No autopilot fitted" line, the help lines in `src/main.ts`, the
  pilot's `needs` check in `src/pilot.ts`) goes through one `Sim.autopilotOf(ship)` that answers
  `"autopilot" | "autopilot2" | null`, as `autoMineOf` does for Auto-mine.
- Shops: add `autopilot2` next to `autopilot` in the shop lists of `src/designer/world.json` that
  sell it, by script, then `npm run world`. Before that, check `git status` for an unsaved designer
  change in `world.json`: that is the user's work. If there is one, say so and ask.

**Flying** (`src/pilot.ts`, `ClickPilot`)

- With Autopilot II, the course's corners come from `cornerToward` with the ship's obstacles, as AI
  ships get in step 1. Its destination's place is left out.
- With plain Autopilot, nothing changes: bodies only.
- **Route planner:** when `clickRoute` is loaded and the move isn't a straight one, Click to move
  also passes the obstacles. A clicked spot inside a place is the destination, so that place is
  left out.

**The chart** (`src/chart.ts`)

- With Autopilot II, the course line is the planned path: the ship, then each corner, then the
  target, still dashed. It is planned at most every half second, not every frame. Plain Autopilot
  keeps the straight line.

**Stop here for the user to try.**

**Build notes, step 2** (2026-12-09):

- **Tier 2, not 3:** a part's tier is `0 | 1 | 2` in `src/parts.ts`, so Autopilot II is tier 2 like Autopilot.
  The rest as proposed: CPU 4, RAM 1, 1600, the autopilot glyph with the mark "II".
- **Shops:** no shop lists programs by name (each sells every program), so Autopilot II is on sale wherever
  Autopilot is. The one list that names `autopilot` is a station's `wanted` (blueprints it buys); `autopilot2`
  went in after it.
- `Sim.autopilotOf` answers for the course order, the deposit course, the chart's panel line, the help lines, the
  click pilot's own check. The J bot reads its fit for either level instead: it may use only what a player can, and
  `autopilotOf` isn't on its list. Unloading one level keeps a course while the other is
  still loaded (`dropOrderFor`).
- **Flying:** `ClickPilot.avoiding` answers the places for a course with Autopilot II, and for a click move with
  the Route planner (not a straight one, a hand-over or a placing); otherwise none, as before. A course already
  went through `travel`, so Autopilot II's corners come from `cornerToward` with bodies and places. A click move
  now goes through `flyRound`, which is `flyTo` when there is nothing to go round, so a plain click and a click
  without the planner fly exactly as before; with the planner it bends round places only, not bodies (a click
  never went round bodies).
- **Chart:** `ClickPilot.plannedCourse` follows `cornerToward` from corner to corner (at most 40), and the chart
  plans it again every half second (`PLAN_EVERY`), drawing from where the ship and the place are now.
- **Tests:** in `src/navigation.test.ts` (its own describe), not `src/sim.test.ts`, beside step 1's.

## How we'll know

- `src/nav.test.ts` (part of `npm run test:fast`):
  - `insideObstacle` agrees with `cloudStrength > 0` for a cloud with no hole and a full arc, at many
    points.
  - A path round a long, thin turned ellipse clears it at every sampled point along every leg, and
    is shorter than a path round its bounding circle.
  - A path from outside to a point inside the ellipse doesn't bend round it (the destination rule).
  - `edgeToward` from a point inside lands on the edge plus the clearance.
- `src/designer/world.test.ts`:
  - `nav` survives a round trip for each kind that has it.
  - An unknown value reads as through, and through isn't written.
  - The shipped `world.json` saves byte for byte as before when no place has `nav` set. This checks
    the file is whole, not what is in it.
- `src/sim.test.ts`, on a small world the test builds:
  - A miner flying between two fields with a round cloud between them goes round it; with the cloud
    set to through, it flies straight.
  - The same miner bound for a field inside the cloud goes in.
  - With two fields, one inside a keep-out cloud, the miner picks the other. With only that one, it
    goes in.
  - A pirate chasing a ship follows it into a keep-out cloud. A pirate choosing prey ignores a ship
    sitting inside one.
  - A ship that a cloud is moved over leaves by the nearest edge.
  - A trip record's `arrive` is later with a round cloud across its line than without one.
  - A record woken at a spot inside a cloud it avoids ends up outside it, on the near side, and a
    record whose destination is inside stays where it is.
- **Probe** (step 1, run in the background with output to a log, as other slow checks are): a
  warmed start with the user's world, every place a cloud sets to round, an hour of game time with
  the camera sweeping across the field. The "came into view inside" count must be 0. Log it to
  `docs/parity-log.md`.
- Step 2, `src/sim.test.ts`:
  - The player with Autopilot II, sent across a round cloud, goes round it. With plain Autopilot it
    goes through.
  - Autopilot II's order is accepted wherever Autopilot's is.
  - Click to move with the Route planner goes round a round cloud. A click inside it goes in.
- `npm test` and `npm run build` pass after each step.

**Try it, step 1:**

1. `npm run dev` with `?dev`, and open the designer (O).
2. Set the damping cloud in the field to **round**, and the pirate base's cloud to **keep out**.
3. Start a new game (R), open the chart (C) and speed time up near the field.
4. Traffic curves round the damping cloud instead of crossing it. Miners stop working rocks inside
   the pirate-base cloud. Pirates still fly home into it.
5. Fly into the keep-out cloud with a pirate on your tail: it follows you in.
6. Watch the **Nav count** line in the dev panel (Tab): "came into view inside" stays at 0.

**Try it, step 2:**

1. In the dev panel, give yourself Autopilot II.
2. Open the chart and set a course to a field on the far side of the round cloud. The dashed line
   bends round it, and the ship flies that way.
3. Swap back to Autopilot: the line is straight and the ship flies through.
4. With Click to move and the Route planner, right-click past the cloud, then inside it.

## Needs first

- Clouds steps 1–2 (built). Clouds steps 3–4 (Q-125, Q-126) aren't needed: this plan reads a cloud's
  shape, not its looks. Build either first.
- Everything else exists: `pathAround` and `planRoute` (`src/route.ts`), `Sim.cornerToward` and
  `keepOutAt`, `TripRecord.path` and the record push-out round bodies, `wakeRecord`, the Route
  planner (`clickRoute`), `autoMineOf` as the pattern for a second-level program, and the chart's
  course line.

## Not doing

- **Chasers stopping at the edge** (*decided*: the chase wins). A keep-out place isn't a refuge from
  a ship that is already on your tail.
- **Showing the setting to the player** (*decided*), on the chart or anywhere else in the game.
- **Re-planning records as clouds move** (*decided*: a longer trip planned once is fine). The
  wake-up rule covers what it misses.

## Not in this build

- **Autopilot only plots round what it has charted** (*decided* as the next spec, 2026-12-09).
  Autopilot II plans round a place the player has never found. The following spec limits it to
  charted places, which depends on clouds step 4 (clouds on the chart).
- **Threading gaps and holes.** A satnav-style upgrade that offers, per obstacle, round or through,
  and times a turning gap.
- **Reading the player's counters** to suggest a route (`docs/clouds-plan.md`).
- **Harmful cloud effects** (flammable, frozen, corrosive, micro asteroids). They can now be specced,
  since AI ships can go round.
- **Per-ship-kind settings** (only pirates keep out, for example).
