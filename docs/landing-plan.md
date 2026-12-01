# Landing plan

Written 2026-11-30, from a talk with the user. Haulers land on the moon to trade with its hole,
and the player can land on it too. It brings back the 2026-11-11 picture of haulers landing on
a body, which `docs/fuel-plan.md` and `docs/lanes-prices-plan.md` parked "until a lane ends at
a body". This plan makes that happen. Steps 1 to 3 are built (2026-12-01).

## Why

The moon's fuel and blueprints come from the **Moon port** (`n81` in
`src/designer/world.json`). It is a station orbiting the Moon (`n2`) 12,000 units out, with
storage, a trade point that buys anything, and a hole factory. Lanes `l2` (Station ↔ Moon port)
and `l3` (Planet base ↔ Moon port) end there. So the goods come out of a station floating in
space, not out of the moon. Pillar 1 ("nothing comes from nowhere") wants to see them come up
from somewhere real.

Second, from the user's own play today: landed on a moon whose surface is `damage`, the ship
"just slides on the surface". Ground has no friction. `bounceOff` in `src/sim.ts` handles only
the push along the surface's normal, so the sideways speed never goes away.

Premises:

- The user's calls are below, from this talk.
- That the lane hauler can hold itself up against the Moon's pull (`pullAccel` 100 at full)
  and touch down softly is a **guess**: nobody has measured its thrust against it.
- The friction and rest numbers are **guesses**.
- That is why step 1 is the ground on its own, for the user to try.

## The picture

- **The moon is the hole, for now** (*decided*). The goods come up from its surface, not from
  a port in orbit. The user: "later it becomes more", so nothing here may rule out bodies
  becoming richer places (more sites, their own goods and prices).
- **The player can land: rest on the surface if done carefully** (*decided*). The site has no
  trade, shop or dock for the player (*decided*: "no pad interactions").
- **A touch that's too fast is a knock by speed** (*decided*): today's `damage` surface. You
  bounce and take hull damage by closing speed over `safeImpactSpeed`, landing on the module
  on the side that touched. A real crash still wrecks you.
- **Surfaces have friction** (*decided*, from the user's play). A ship on the ground slows to
  the ground's speed and stays put. It rides along with the body as the body moves on its
  orbit.
- **Haulers fly down like you do** (*decided*). They use the same pull and surface rules,
  flown by the pilot: brake against the pull, settle, load, burn back up. What they spend on
  the way is real fuel. Out of view, a lane record pays a fixed landing cost, measured from
  flown landings.
- **A marked landing site** (*decided*). One fixed spot on the surface, where the hole's trade
  is. It is drawn so haulers can be watched converging on it. The player can set down on it
  too (it is plain ground for them) or anywhere else on the moon.

## Step 1: ground you can rest on

*Built 2026-12-01.*

**Friction and rest on `damage` surfaces.** This goes in `touchBodies` in `src/sim.ts` (the
`damage` branch, around the `bounceOff` call near line 9480). The rules apply to every
`damage` body, not only the Moon (mine).

- **Velocity is relative to the body.** `bodySpots` already carries each body's `vx`, `vy`.
- **A ship is on the ground** when it is within `reach + groundSlack` of the body's centre
  (`reach` = body radius + `SHIP_RADIUS`; mine, `groundSlack` a guess: 2 units).
  - The pull keeps it pressed there. No new force is needed to hold it down.
- **Rest** (mine). On the ground, if the closing speed along the normal is under
  `tuning.restSpeed` (a guess: 15), the ship is set onto the surface and the normal part of
  its relative velocity is zeroed. There is no bounce, so it can't jitter. Over `restSpeed`,
  today's `bounceOff` runs unchanged: knock, damage, module hit.
- **Friction** (mine). On the ground, the tangential part of its relative velocity drops by
  `tuning.groundFriction × dt` (a guess: 150 units/s²), down to zero and never past it.
  - Its spin is damped the same way, by `tuning.groundSpinFriction` (a guess: 4 rad/s²), so a
    ship that lands turning doesn't spin on the spot.
- **Thrust still works on the ground.** Thrust that points away from the surface lifts the
  ship off. Sideways thrust slides it against the friction: there is no extra rule for that,
  because friction only removes speed and never adds it.
- **The same rules for every ship** (player, traffic, haulers, pirates), since all ships go
  through `touchBodies`.
- **Unchanged:**
  - `death` surfaces still wreck.
  - `none` surfaces are not solid.
  - Loose ore still burns on solid ground (`burnOreOnBodies`).
  - Held rocks and blocks still bounce via `towImpact`. Friction for those is not in this build.
- **Three new tuning lines** in `src/tuning.ts`, in the same group as `safeImpactSpeed` and
  `bounce`: `restSpeed`, `groundFriction` and `groundSpinFriction`.

**The Moon becomes ground.** Set `n2`'s `surface` from `death` to `damage` in
`src/designer/world.json`, using a layout recipe or the designer, then run `npm run world`.
Other moons and planets keep their surfaces. The designer already sets a body's surface
("Touching the ground means").

**Dev tool:** a dev panel button, **Above the Moon** (Tab with `?dev`).
- It calls a new `Sim.devAbove(bodyId, height)`, which puts the player's ship 1,500 units
  above the body's surface, on the side facing the body's parent, at rest relative to the
  body.
- In step 2 the same button puts you above the landing site.

As built:

- **Where it goes.** `touchBodies` in `src/sim.ts`, as planned: on a `damage` body within
  `reach + 2` of the centre (that slack is `GROUND_SLACK` in `src/sim.ts`, not a tuning line),
  a closing speed over `-restSpeed` and not outward rests the ship on the surface; `restOnGround`
  zeroes the normal part of its speed relative to the body, eats the sideways part at
  `groundFriction` and the spin at `groundSpinFriction`. A ship moving outward keeps its way out
  and gets no friction that tick, so thrust lifts it off (a whisker of it in the first tick is
  not eaten). Anything closing faster than `restSpeed` goes to `bounceOff` untouched.
- **The three tuning lines** are in `src/tuning.ts` under `bounce`, with sliders in the dev
  panel's **Impacts** group: `restSpeed` 15, `groundFriction` 150, `groundSpinFriction` 4.
- **The Moon** was already `damage` in `src/designer/world.json` (`n2`), so nothing moved there
  and `npm run world` wasn't needed.
- **The button** is in the same **Impacts** group. `Sim.devAbove` finds the body by its name (the
  sim keeps bodies by name, not by the designer's id: see `chart:body:${body.name}`), so it's
  `devAbove("Moon", 1500)`. The side facing the parent is the body's last orbit backwards
  (`Sim.towardParent`): the body's own offset from what it goes round.
- **Measured against the pull** (2026-12-01, `sim.shipResponse` × `tuning.thrust` on each hull
  with its default parts): the floater's main thruster gives **77.8 units/s²**, a hull with a real
  thruster gives **420**. The Moon pulls **100** at its surface (`pullAccel`, reached at
  `pullFull` 3,750 from its 3,000 radius). So the starting floater can't lift off the Moon once
  it lands. Nothing was changed for it: the pull is the user's world data and the floater's engine
  is the new-ship tuning. Step 2's hauler check hits the same numbers.

**How we'll know**

- Tests, in a new `src/landing.test.ts`:
  - A ship let go at rest 20 units above a `damage` body settles and stays on the surface for
    30 seconds. Its speed relative to the body stays under 1, and it takes no damage.
  - A ship touching down at 100 units/s sideways and 5 inward stops sliding within
    `100² / (2 × groundFriction)` units, plus slack.
  - A ship hitting at 200 inward bounces and takes the same damage as before this change.
  - A ship on a `death` body is still wrecked.
  - A ship on the ground riding a moving body keeps its spot on the surface (its angle around
    the body's centre is unchanged after 60 s).
  - Thrust away from the surface lifts it off.
- **Try it:** open the game with `?dev`, press Tab, then **Above the Moon**. Let the pull take
  you down and brake to land gently. You come to rest and stay there, no sliding. Thrust up to
  leave. Come in hard on purpose: a knock and hull damage. Tab's tuning holds the three numbers
  to play with.

**Stop here for the user to try.**

## Step 2: the landing site, and haulers flying down

*Built 2026-12-01.*

**The Moon port goes on the ground** (mine). It stays the same station node, `n81`, with the
same parts (storage, trade, hole factory), so lanes `l2` and `l3`, prices and the hole don't
change.

- **A new station field, `ground: true`**, in `src/designer/world.ts`, saved in `world.json`
  and shown in the designer as a checkbox, "On the parent's surface".
  - A grounded station sits on its parent's surface at its `orbitPhase` angle, at the parent's
    radius, turned so its up points away from the parent's centre.
  - It is fixed to the parent (no orbit of its own). `orbitRadius` and `orbitPeriod` are
    ignored, and the designer greys them out.
  - It rides the moon's orbit because it is the moon's child, as stations already ride their
    parents.
  - Placement goes where a station's spot is worked out (`src/designer/link.ts` and the sim's
    `bodyAt`/`onBody` path). The builder finds the one place both read.
- **The site's frame** (mine): a new frame, `landing site`, in `src/hulls.json`.
  - It is a low flat slab, wider than tall, with a row of small lights each side that blink
    slowly. The builder draws a plain version and the user redraws it later in the hull
    designer.
  - Its dock box sits on top of the slab, big enough for one hauler standing upright (the
    builder sizes it from the hauler hull).
  - `n81` gets `frame: "landing site"`.
- **Its dock is for lane haulers only** (*decided*: the player has no pad interactions).
  - `Sim.dockedAt` (`src/sim.ts`, near line 7017) skips a grounded station's dock for any ship
    that is not a lane hauler bound for it.
  - For the player and traffic it is ground and a slab to collide with. Nothing opens, the
    ship isn't "docked", and the pull keeps acting.
  - Ask by capability: a dock with `for: "lane haulers"` on the frame's dock, not "is this the
    Moon port".
  - A docked ship isn't pulled (`pullTowardBodies` skips docked ships), so a hauler in the
    site's dock box holds still as in any dock.

**The hauler lands like a rocket** (mine). This goes in `LanePilot.update` in `src/pilot.ts`,
used when its bound station is grounded:

- **Approach.** It travels as today, to a point above the site: the dock's "before" point
  raised to `tuning.landingHover` (a guess: 400 units) above the surface. It arrives there
  matching the moon's velocity.
- **Descent.** It turns nose up, away from the moon's centre, with its main thruster pointing
  down. It throttles so its relative speed along the up axis follows a falling target: from
  `laneCruiseSpeed` high up down to `tuning.landSpeed` (a guess: 20) at the dock box. It
  corrects sideways drift with small turns of the nose.
  - The braking sum includes the pull. That means `pullAt(body, distance)` from `src/sim.ts`
    goes into the pilot's stopping distance, which `travel()` leaves out today.
- **Down.** It counts as docked once it is in the dock box (`dockedAt`). From there today's
  dock code runs unchanged: `laneTrade`, loading, waiting.
- **Take-off.** Nose up, full main thrust, until it is out of the body's `pull` range, or
  `landingHover` above the site and climbing faster than the pull can stop. Then `travel()`
  to the other end, as today.
- **What it burns is real fuel**, from its own tank (the lanes plan's hauler tank).
- **Can't climb** (edge case): if the hauler's forward thrust is below the body's full
  `pullAccel`, it would never get up.
  - Measure first: a test asserts the hauler hull's forward acceleration, loaded to a full
    bay, beats the Moon's `pullAccel` with a margin (mine: 1.5×).
  - If it doesn't, stop and report the numbers to the user, rather than quietly lowering the
    pull or boosting the hull.

- **Measured, and the user's call** (2026-12-01). The hauler hull's forward push, with its four
  racer mains, is **33 units/s²** (`tuning.thrust` 420 × `shipResponse` 1/50.9 × four mains'
  push): a third of the Moon's 100, and the rule wants 150. Same units: both are velocity
  change per second. Four ways out went to the user: a lighter hauler, a weaker Moon, a landing
  engine for the site's haulers, or a lighter hull for them.
  - **A landing engine that only the site's lane haulers carry** (*decided*). The Moon's pull and
    the hauler hull and weight stay as they are. It's a new module, `landingMain` in
    `src/items.json` and `src/parts.ts`, sized from the 1.5× rule: a main thruster's new `power`
    (what every thruster on the ship is multiplied by, the racer's main being 1) is 5, so the
    hauler gives **165**, 1.65× the pull. The site's dock names it (`engine: "landingMain"` on
    the frame's dock), and a lane hauler serving a place whose dock names an engine gets it on
    every main mount (`Sim.fitLaneEngine`), new or from a save. Like the other main engines it is
    `builtIn`, and no shop sells it (`held`).

**Dev tool:** **Above the Moon** now puts you above the site.

As built:

- **Grounded stations.** `ground: true` on a station node (`src/designer/world.ts`), saved only
  when true, read only for a station. `stationsFor` (`src/designer/link.ts`) places one through
  `groundedAt`: the parent body's own chain of orbits plus one that stands still at the body's
  radius plus half the frame's height (`stationHalves`), so the slab's bottom is on the ground,
  not its middle. Its spin is its start angle and never turns; its chart ring is that circle. It
  rides the body's orbit because its orbits are the body's plus its own. `StationSpec.ground`
  names the body for the sim (`Sim.groundOf`). The designer has the checkbox "On the parent's
  surface" for a station on a body, and greys out the orbit radius, period, shape and spin; its
  map draws it on the surface (`placeShape`).
- **The frame** is `landingSite` ("Landing site") in `src/hulls.json`: a slab 5 × 50 hull units
  (60 × 600 world), eight amber lights on its top that sweep outward from the middle, the dock
  box 150 above its middle with half-size 120 (a hauler is about 190 long and 95 wide), storage,
  a trade point and a factory mount for the hole. The user redraws it in the hull designer.
- **Its box.** Every station used to be a 300 square to bump into; now its box is its frame's
  outline's bounds (`stationHalves`), for ships and for rocks. The plain station's is the same
  square as before.
- **Who docks.** The dock has `for: "lane haulers"`. `Sim.dockOpenTo` lets only a lane hauler
  bound for it in; `dockedAt` skips it for anyone else, and `nearestDock` leaves it out (so it's
  nobody's home or rebuild yard) unless it's the only station.
- **The flight** (`LanePilot` in `src/pilot.ts`), worked out from where the hauler is, nothing
  saved:
  - **Approach**: `travel()` to the column's top, not to a hover point 400 above the site. The
    route planner keeps out of the body's keep-out circle (its pull reach × 1.05 + 200, 8,075
    for the Moon) and can't aim inside it, so the column starts just outside (`siteColumn`,
    `SITE_TOP_SHARE` 1.02). `landingHover` isn't a tuning line.
  - **Descent** while on the column (above the body, no higher than its top, within 1,000 of the
    line): nose held along the site's up, the main thruster throttled to hold the speed target
    plus the pull, the reverse when it needs to go down faster (above the pull there is nothing
    to fall with), the strafe thrusters keeping it on the line. Sideways drift is corrected by
    strafing, not by turning the nose: simpler and steadier. The target falls from
    `laneCruiseSpeed` to `tuning.touchdownSpeed` (20; `landSpeed` was already the pad landing's)
    at the top of the dock box, braking on half of what it has over the pull.
  - **Docked** at the site it holds its nose up (the dock holds it still, and a docked ship isn't
    pulled); the plain hold would turn it to brake and leave it tilted.
  - **Take-off**: inside any body's pull (`climbingOut`, by `pullStart`, not the keep-out
    circle, which a route grazing it would trip) it climbs nose up at cruise speed with no
    drift, then `travel()` takes it on.
  - One flown round trip, home to the site and back: about 160 s there, 410 s in all.
- **Dev tool.** `devAbove` finds the body's landing site and puts you on its column.

**How we'll know**

**How we'll know**

- Tests, in `src/landing.test.ts`:
  - A flown lane hauler on `l2`, started docked at Station, reaches the site, docks, trades
    (fuel moves from the site's storage into its hold), takes off and docks back at Station.
    It takes no hull damage on the way, within a time limit the builder sets from one run.
  - The thrust-against-pull check above.
  - The player, put inside the site's dock box at rest, is not docked
    (`isDocked() === false`) and nothing opens.
  - A grounded station keeps its spot on the surface as the moon moves (it stays at the same
    angle and radius from the moon's centre over a few minutes of clock).
- **Try it:** `?dev`, Tab, **Above the Moon**. Speed time up in the dev panel until a hauler
  comes in. Watch it turn nose up and settle onto the lit slab, sit while it loads, then burn
  back up. Land beside it yourself and see that nothing opens.

## Step 3: out of view

*Built 2026-12-01.*

**A landing costs a fixed amount of fuel** (*decided* 2026-11-11, kept): `tuning.landingFuel`,
one figure.

- **Measured, not guessed.** A probe flies the step-2 hauler test five times, logs the fuel
  spent from the hover point to docked and from docked back to the hover point, and the
  average becomes the default. Its output goes to `docs/parity-log.md`, like the other slow
  checks.
- **The records charge it.** A `lane` record's leg (`src/farside.ts`, `recordLanes`) whose end
  is a grounded station pays `landingFuel` once on arrival and once on leaving, on top of its
  per-leg fuel. A record with too little fuel strands as a record does today.
- **In view and out of view match.** A hauler that comes on screen mid-landing is flown again
  from where its record says it is, as traffic records are today. If it is between the hover
  point and the site, it starts the descent.

As built:

- **Measured**: `src/profile/landing.ts` flies the step-2 test's landing five times with the moon
  at five places round the orbit, so the hauler comes in on a different line each time
  (`siteWorld` in `src/profile/siteWorld.ts`, shared with the tests; the seed alone changed
  nothing). About 3.5 fuel down (25 s) and 1.0 up (14 s): `landingFuel` is **2.27**, the average
  of the ten legs. The first run is in `docs/parity-log.md`.
- **The records charge it** in `laneArrived`: on a leg's arrival at a grounded station, and when
  it leaves one. Leaving, the record sets out from the column's top, so the jump out of the
  pull isn't also charged by the leg's distance.
- **In view and out of view.** A record is never placed inside a body's keep-out circle
  (`putRecord`), so one bound for the site waits at the circle's edge at its column until its
  arrival. Woken there, it is on the column and starts the descent. The climb and descent take
  no time in a record; their fuel is what they cost.

**How we'll know**

- A test that a `lane` record bound for the site pays `landingFuel` at each end and still
  trades.
- A no-player run of an hour (background, `src/profile`) shows lane `l2` and `l3` moving fuel
  and blueprints at about the rate they did before this plan (`Sim.laneLog`). It's logged,
  not gating.
- **Try it:** fly far from the Moon, speed time up, come back. The site's storage and
  Station's fuel stock have moved as if haulers kept flying.

## Needs first

- **Lanes and lane haulers** (`docs/lanes-prices-plan.md`, all six steps): built 2026-11-28
  and 29. `LanePilot` and the `lane` record exist.
- **The hauler's own tank**: built with the lanes plan. Lane haulers fly with tanks and refuel
  at their ends (`docs/lanes-prices-plan.md`, "Its own fuel and ammo"). The site refuels them
  from its hole's stock like any end.
- **Body pull and surfaces** (`pullTowardBodies`, `touchBodies`, `Surface` in `src/sim.ts`):
  built.
- **The docking plan** (Q-77 to Q-79, queued, not built) changes how ships dock at stations:
  pads, interiors, the beam. A grounded site has no interior and keeps the plain dock box.
  Whichever lands second makes sure Q-79's "everyone docks the new way" skips grounded
  stations.
- **The AI designer** (Q-75, Q-76, queued): if it lands first, the landing becomes actions in
  its rules instead of code in `LanePilot`. The behaviour above is the spec either way.
- **Save:** no new saved state is expected. The landing phase is worked out from where the
  hauler is. `world.json` changes, so run `npm run world` to re-warm `src/start.json`. Tests
  that assume the Moon port's old orbit (12,000 out) need their positions updated, not their
  meaning.

## Not in this build

- **Trading at the site for the player**, or any pad interaction (*decided*: not now).
- **More sites, other bodies as holes, bodies with their own goods and prices** ("later it
  becomes more").
- **Friction for held rocks and blocks** touching the ground.
- **Atmosphere on landing**: the Moon has none. Landing on a planet with air (burn) is later.
- **Traffic, pirates or defenders choosing to land.** They follow the ground rules if they
  touch, but none land on purpose.
- **Spinning bodies** (`spinPeriod` > 0) carrying ships round: the Moon's is 0. A grounded
  station on a spinning body is left for when one exists.

## Not doing

- **A scripted descent** (a fixed path, fading into the surface). Haulers fly down under the
  same rules as the player (*decided*).
- **Death over a landing speed.** A too-fast touch is a knock by speed (*decided*).
- **Landing anywhere for haulers.** They use the marked site (*decided*).
