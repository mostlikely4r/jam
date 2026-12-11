# Fuel plan

Written 2026-11-20. Steps 1, 2 and 2b are built, 2026-11-23. Step 3 was rewritten 2026-11-27 on
top of spec B1 (`docs/recipes-factories-plan.md`); its parts 3.1, 3.2 and 3.3 are built,
2026-11-28. Step 4 was rewritten 2026-11-30; its slice 1 (4.1 to 4.4) is built, 2026-11-30.

This is an experiment. Every ship and station gets a visible fuel tank, and thrusters burn fuel.
Fuel costs credits and flows from the haulers that bring it to stations, then to ships, then
from ship to ship. The user knows the risk: the AI behaviour comes before anyone has played
with fuel, and the balance between "too hard" and "trivial" is hard to hit. They want to see
how the AI and the balance turn out anyway. The reason for fuel at all (user, earlier): a good
coast should be worth something. It costs the player more than the AI, because the player
corrects far more, but it rewards learning to fly well.

Items marked *decided* are the user's calls. The rest is my proposal, open to veto. Tuning
names (`fuelPrice` and the like) are proposals too, so pick better ones if they turn up.

## How it gets built

- **In four steps, each in its own sessions** (*decided*): build → test → tune → review → next
  step. One step per `/build` thread. Don't start a step until the one before it has been
  played and reviewed.
  - **Build:** only that step's section below.
  - **Test:** `npm test` and `npm run build` pass. Start the step's slow checks in the
    background (the census lines below) and log them to `docs/parity-log.md`.
  - **Tune:** the user plays, using the tab menu lines the step adds. Write the numbers they
    settle on into this plan under that step's "Tuned" note.
  - **Review:** a code review of the step's diff, then a short "Built" note under the step:
    what changed from the plan and what's still open.
- **One off switch for all of it** (*decided*): tuning `fuel`, a line in the tab menu. With it
  off, the game is exactly today's game. Proposal: off by default until the user turns it on
  for good, so the public build doesn't change while the experiment runs. Every test that
  exists today runs with it off and must not change. Fuel tests turn it on.

## The picture

- **Every ship has a tank and thrusters burn from it** (*decided*): the player, drones,
  traffic, pirates, defenders and haulers. **Stations have one too** (*decided*). Both show how
  full they are.
- **Fuel costs credits and flows hauler → station → ship → ship** (*decided*). Every sale adds
  a markup, except ship to ship, which is free (*decided*).
- **Fuel comes from planets and moons** (*decided*). Since spec B1, the moon port's hole makes it
  and haulers carry it to the stations (step 3). The 2026-11-11 picture of haulers landing on a
  body, with fuel cheaper near one, waits for spec C's lanes and prices.
- **Ships go home to refuel when low.** "Low" is a setting in the tab menu (*decided*).
- **A ship that runs dry drifts and pings for help** (*decided*). It keeps its momentum, and
  nothing stops it but another ship.
- **Rescue** (*decided*): the nearest traffic ship with more than 80% fuel comes to help, if
  reaching the stranded ship costs it less than 10% of its fuel.
- **Transfer** (*decided*): two ships near each other trade fuel on their own when one is below
  10% and the other above 50%.
- **Balance comes from measuring** (proposal): step 1 only meters fuel, and tank sizes come from
  what ships actually burn, not from guesses.

## Step 1: meter only

Fuel is counted and nothing else changes. Ships fly exactly as today, switch on or off.

- **Burn rule:** every tick, each thruster that fires burns `fuelPerThrust` × its output × dt.
  The main, reverse, strafe and rotation thrusters all count. Hook it where `Sim` applies a
  ship's thrust (the `pushOf` calls in `src/sim.ts`, around the ship-flying code at ~5290) and
  where the hauler's thrust is set (`hauler.thrust`). One rule for every ship, so the AI and
  the player pay alike.
- **Fuel is an item** (`fuel` in `src/items.json`) so that steps 2–3 can stock, carry and price
  it with the item system that's already there. Proposal: 1 fuel = 1 volume unit.
- **Each ship keeps a burn meter:** burned since its last dock, and its total burn.
- **Trip records** (`TripRecord`, ships out of view) burn by estimate: the flown burn per unit of
  path length for that hull, measured in this step. It follows the same pattern as
  `recordOreRacer`. Proposal: `recordFuelRacer`, `recordFuelFloater` and so on.
- **What to read:**
  - The tab menu shows the player's burn since their last dock.
  - `npm run census` adds burn per trip and per game hour for each kind of ship (player left
    out: the camera is parked), flown and records.
- **Done when:** a table of the measured numbers is written into this plan: burn per typical
  trip for traffic racer and floater, drone, pirate, defender and hauler, plus the user's own
  burn per trip from a play session. Records must come within about 20% of flown.

**Built 2026-11-23.** `fuel` in `src/items.json`; the switch `fuel` (off by default) and
`fuelPerThrust` 0.1 in `src/tuning.ts`, with a "Fuel" group in the tab menu: the switch, the
rates, and a line of the player's burn since their last dock, kept current by the frame loop.
`src/sim.ts` meters every thruster that fired, and the hauler's, and takes the same off
`itemFlow`; each ship keeps `burned` (since its last dock, started again in `unloadOre`) and
`burnTotal`. Records burn as they fly, at `recordFuel*` per 1000 units of path. `npm run census`
prints fuel per kind: all, a trip, an hour, per 1000 flown, flown or as records, and
`--drones=N` puts test drones in the world. New tests in `src/fuel.test.ts`: what fires burns,
the ledger counts it, nothing burns with the switch off or while coasting, a dock starts the
meter again, the meters save, a record burns its path at its hull's rate, and the hauler burns
on its way in.

Where the build differs from this section:

- **Fuel is a `part`, not a type of its own.** `ITEM_TYPES` drives a test that lists the three
types, and *every test that exists today must not change*. Nothing reads a part's type unless
it has a recipe, so fuel is never mined, never made and never asked for by a base: it sits in
a store and a hauler's hold like any item, ready to be stocked and priced in steps 2–3.
- **Metered once, at the end of `moveShip`, from `ship.firing`,** rather than in each `pushOf`
call. That one line covers the main, reverse, strafe and both turning thrusters, counts only
what really pushed (a steadying push that doesn't, or a control with no thruster behind it,
costs nothing), and the same `fuelBurn` rule burns the hauler's thrust after its tick.
- **A record is charged as it flies** (`placeRecord`), not its whole leg as it sets out: a leg
re-planned before the ship had moved a step was charging a trip never made, which showed in the
first census as four times the fuel of the path actually flown.
- **The black market freighter isn't metered.** It isn't in the picture's list of tanks, and
step 3 gives it fuel for the pirate base.

**Measured 2026-11-23**, `npm run census`, the shipped world, camera parked, two seeds of 20
game minutes each, flown. Per-1000 is what the record rates are set from, averaged over the two
seeds, and the two agree within 30%.

| Kind | Burn a trip | Burn an hour | Burn per 1000 flown | Trips an hour |
|---|---:|---:|---:|---:|
| Traffic, racer | 4.5 | 380 | 0.21 | 85 |
| Traffic, floater | 12.4 | 260 | 0.26 | 21 |
| Drone (a racer hull, `--drones=2`) | 4.9 | 250 | 0.33 | 51 |
| Pirate | 3.5 | 310 | 0.32 | 88 |
| Defender | 23 | 180 | 0.12 | 9 |
| Hauler | 18.2 | 327 | 0.58 | 18 |

The drone row is one run with two test drones, which are racer hulls, not the drone hull. The
hauler's "trip" is one visit, from coming in to leaving.

**The player's own burn, from the first play session (2026-11-23): 5–8 fuel a trip.** Not a
census number: a person at the controls, in the starter ship, on short first trips. It is well
under the floater traffic's 12.4, which is a good sign for the plan's reason for fuel, that a
good coast should be worth something.

The same two seeds as records, with the rates above:

| Kind | Burn a trip | Burn an hour | Trips an hour |
|---|---:|---:|---:|
| Traffic, racer | 4.9 | 238 | 17 |
| Traffic, floater | 15.2 | 91 | 2 |
| Pirate | 4.2 | 164 | 13 |
| Defender | 17 | 42 | 0.5 |
| Hauler | 18.2 | 327 | 18 |

**On the 20% the section asks for:** a trip comes close (racer +9%, floater +23%, pirate +20%,
defender -26%), but an hour does not: records burn 30–65% less, because a flown ship also
moves about inside its field, and that wandering is both distance and fuel, while a record's
path is only travel between places. A single per-path rate can't match both: matching the hour
would put a record's trip about 80% above a flown one. Left as it is, for the user to decide
(the options are under "Not in this build"): step 2's tank sizing only needs the trip numbers,
and the per-hour gap is the record/travel difference the parity log already tracks, not
something fuel introduced.

**Not in this build:**

- Tanks, the visible bars, refuelling, `fuelReturn`, and the save of a tank: step 2.
- Haulers going to a body, the station's fuel stock, prices and markups: step 3.
- Running dry, the ping, rescue and transfer: step 4.
- A tank for the black market freighter, and any decision on the per-hour gap above. The
  question for the user: leave records cheaper per hour, or add a burn for a record's time in
  its field, the way `recordOreRacer` stands in for mining it?

**Tuned 2026-11-23.** The user flew the first few trips with the switch on: 5–8 fuel a trip, so
the scale stands (`fuelPerThrust` 0.1, a tenth of a unit a second at full thrust), and the four
record rates stay as measured. The one number they settled on for step 2 is the starting tank.

**Try it:** turn `fuel` on in the Fuel group of the tab menu (`?dev`, then Tab) and the line
above the rates shows what a trip burns; keep Tab open to watch it climb.

## Step 2: tanks and refuelling

- **Tank size per hull** goes in `src/hulls.json`: **20 for every hull's default layout**
  (*decided* 2026-11-23). Everyone works the same, so a racer, a floater, a pirate, a defender
  and a drone all start with 20, and the tank is raised later (a medium or large one, or the
  starting number) if the numbers say it should be. Ships start full. A tank that can't hold a
  trip home from the furthest field is too small: 20 is only 1.6 of a traffic floater's trips,
  so if that turns out unplayable the fix is its default layout in step 2b, or `fuelReturn` here.
  The hauler's own tank comes with step 3, where it first pays for its fuel.
- **Visible** (*decided*):
  - Every ship draws a small fuel bar beside its hull in `src/render.ts`. Proposal: shown for
    ships near the camera, like the other ship markers.
  - The player also gets a gauge in the HUD.
  - The station draws its tank with a fill level. In this step its stock is unlimited, so the
    station's tank shows full.
- **Empty tank:** thrusters don't fire. The ship drifts. Rescue doesn't exist until step 4, so
  for now the tab menu has a "fill tank" button for the player.
- **Refuelling at a dock:**
  - Docking fills the tank at `fuelPrice` per unit, or as much as the ship can afford.
  - Traffic pays from its own credits.
  - Defenders are paid for by their home base, the same way their pay works today.
  - Pirates refuel at the pirate base from pirate credits.
  - Drones refuel at a dock and the player pays.
  - Records do the same in their dock-visit `update`.
- **Going home when low** (*decided*, the setting itself):
  - Tab menu line `fuelReturn`. Proposal: it's a margin, not a flat percentage. A ship heads
    home when its fuel is below (its burn estimate for the trip home) × `fuelReturn`. Default
    1.5. Setting it near 1 makes strandings happen, which is how the user will force step 4's
    behaviour to show.
  - The trip-home estimate is the route planner's path length × the hull's burn per unit length
    from step 1.
  - It's the same decision in `src/pilot.ts` for flown ships and records.
  - Pirates go to the pirate base and defenders to their home base.
- **Save:** each ship's fuel. `src/save.ts` round-trips it.
- **Tests:**
  - A ship with an empty tank doesn't accelerate.
  - Docking charges the price and fills up.
  - A ship below its threshold picks home over its field.
  - With the switch off, nothing burns and the existing suite passes untouched.
- **Try in game:** turn fuel on, play a few trips, and watch your gauge and the traffic bars.
  Lower `fuelReturn` until traffic cuts trips short.

**Built 2026-11-23.** The tank is `fuel` on every ship, 20 by default (`TANK` in
`src/fitting.ts`, with `hullInfo[model].tank` there for a hull to say its own). A dock fills it
at `fuelPrice` 5 a unit, as far as the ship can pay: its own credits, its owner's, its base's
for a defender, the pirate base's for a pirate, and the dock it filled at keeps the money. An
empty tank fires nothing, turning included, so the ship drifts. Ships head home when their fuel
is under `fuelReturn` 1.5 trips home, the route planner's path at the hull's per-1000 burn,
checked every couple of seconds; it's the same rule in `src/pilot.ts` for flown ships and in the
record legs. Every ship draws a thin tank bar under its hull and the station draws its tank, full
for now. The tab menu's Fuel group has `fuelPrice`, `fuelReturn`, the player's tank and burn, and
a **Fill the tank** button, since rescue is step 4. `src/farside.ts` says what refuelling does
out of view: a record fills up during its dock visit, run all at once.

**Added 2026-12-02, a dry station is not the end of the trip** (`Sim.fuelStopFor`): a miner low on
fuel with an empty hold used to wait at the nearest dock even when that couldn't fill it. Now it
goes on home if its fuel covers the trip with half the usual margin (1.25 times the estimate), else
to the nearest other station with fuel it can reach and pay for, else it waits. Records do the same.
In one cold 10-minute run of the shipped world, stays over 15 s in Station's ring fell from 27 to 7;
traffic that ran dry was 11 before and 10 after. The estimate doesn't count dodging rocks, and it is
far too low for `floaterCopy` (one trip burned 4.8 times it).

**Added 2026-12-02, fields out of fuel range aren't picked** (`DronePilot.fieldsInReach`): out to the
field and on to the nearest dock, times `fuelReturn`, has to fit the tank, with what the dock is
about to sell counted in; with none in reach, the one that costs least. It guards the random far
picks; it isn't why ships run dry. In one 15-minute run from the warmed start no pick was beyond the
tank even without it, and 12 ships ran dry with it and 12 without.

**Added 2026-12-10, why ships ran dry (Q-107):** traced with `src/profile/dryships.ts` (every ship
that runs dry: its last stop, its burn since by task, when it counted itself low). With 12 traffic
ships now, the warmed start had 3 dry in 15 minutes, all on trips under way at the switch, and 1 in
the 30 minutes after settling; cold starts had 4 and 6 in 30 minutes. Every one was a record. The
one cause that kept coming back was the route planner: with no body across the line, it planned in
the star's frame, so Planet base and its field n9, 8k apart and both carried by the planet at about
130 a second, were a chase a floater (cruising at 80) can't win, and the plan settled on waiting
for the field to come round: 3,575 s, a 285k path, 74 fuel for a 20 tank. Two changes:

- `Pilot.plan`: with no body in the way, the route is planned in the frame of the body the target
  moves slowest against (the planet, here). The trip is now 109 s and 4.2 fuel. This holds with
  fuel off too: those floaters had spent an hour on every trip to their field.
- `DronePilot.fieldsInReach`: the way out is measured along the planned route, not the straight
  line, and a route that never settles is out of reach.

Left for later: a record re-checking its fuel mid-leg (Q-134; one flew on low for about 1300 s),
`cruiseSpeed` by hull data rather than the name "floater" (Q-135), and trips under way when fuel
is switched on in a running world.

**Built 2026-12-11, cruise by thrust (Q-135):** an AI pilot's cruise is no longer a speed per name
(80 for "floater", 350 for the rest) but what its own thrust can stop it from within `cruiseRoom`:
√(2·accel·room), `Sim.cruiseSpeed`. A weak hull or one with a rock in tow cruises slower, by the
square root of its thrust; lane haulers keep `laneCruiseSpeed`.

**Built 2026-12-10, a record weighs its fuel mid-leg (Q-134):** a flown ship's mind checks its tank
every tick and turns for a dock the moment it counts itself low; a record only asked at the end of a
leg. Now a traffic, pirate or defender record bound out (to a field, or to fetch a rock to tow) that
counts itself low mid-leg asks its rules again from where it is, as at a stop (`Sim.weighsFuelMidLeg`).
The new leg is marked `weighed`, so one its rules keep it on is flown out rather than re-planned
every tick. Legs already bound for a dock or a trade, mining stays (no burn) and lane haulers are
left as they were. `src/profile/dryships.ts`, 30 game minutes: cold seed 3 went from 3 dry to 2 (the
one gone counted itself low 410 s into a field leg); warmed seed 1 after 15 settled went from 15
dry-outs to 8, most of both the same ships stuck at a station with no fuel in stock (supply, not
this). Test: `src/fuel.test.ts`, "turns a record for a dock mid-leg".

Where the build differs from this section:

- **`src/hulls.json` is untouched, on purpose:** the user's own uncommitted hull work is in that
  file, so the number is the code's default instead of five hull entries. `hullInfo[model].tank`
  is read and the designer can set it; step 2b brings the tanks that make it moot.
- **Docking fills at once** rather than at a rate: the section says "docking fills the tank", and
  a rate would have meant another knob for the tune step to chase.
- **The player's gauge is the dev HUD line and the tab-menu line**, not a new always-on HUD
  element: the game's HUD is the `?dev` one, and an always-on gauge is a public-build change that
  waits for fuel to be on by default.
- **The census leaves fuel off** and takes `--fuel` to turn it on, because fuel changes how ships
  behave now and `npm run parity` has to keep comparing the world it always did. Step 1's numbers
  come back with `npm run census -- 20 1 flown 1 --fuel`.

**Tests:** five more in `src/fuel.test.ts`: no acceleration or turn on an empty tank, docking
charges and fills (and only as far as the money goes), nothing at a dock with the switch off, a
low tank heads home instead of out to its field, and a record with a low tank picks a dock over
its field. The save test now checks the tank round-trips too.

**Tuned 2026-11-23.** The user played with fuel on and found it good as it stood, so the numbers
stay: `fuelPrice` 5, `fuelReturn` 1.5, 20 a tank. Traffic still sells what it did without fuel (a
10 game-minute census: 95 ore, against about 96 a 10 minutes before), and the per-1000 burns came
back where step 1 measured them. Two things to keep an eye on as the supply chain lands: what a
fill costs a trader against the money it saves for parts, and whether a floater's 20 still lets it
work a trip, since 12.4 a trip is most of a tank.

## Step 2b: tanks as modules

**Decided 2026-11-23**, after step 2: the tank becomes a module like the cargo bay, so it can be
upgraded, damaged and destroyed, and so a ship's range is a fitting choice.

- **Two tank mounts on every hull** (*decided*): a little either side of the cargo bay, placed by
  eye in the hull designer. A large bay and large tanks may overlap a little: it's art, not a
  rule. All five hulls take tanks (*decided*).
- **Tank parts** (proposal): small 10, medium 20 and large 40 fuel, one per mount. The default
  layout of every hull keeps **20**, as two smalls, so step 2's numbers carry over. Pirates start
  with a medium either side (**40**) and defenders with a large either side (**80**) (*decided*
  2026-11-23: both mounts carry the same tank). The player's ladder: 20 → 30 → 50 (a medium
  beside a small) → 40 → 60 → 80.

  **Built 2026-11-23.** Two mounts on every hull, `tankLeft` and `tankRight`, either side of the
  cargo bay and faded to `alpha` 0.45 so the level reads through the hull; `smallTank`, `mediumTank`
  and `largeTank` are parts of their own kind, `tank`, with item entries and recipes of their own.
  A bare hull carries two smalls (pirates a medium each, defenders a large each). The tanks weigh
  nothing for now, so nothing anyone flies handles differently from step 2: a tank's weight is a
  lever left for the tune, not one taken by surprise.

- **Capacity is the sum of the fitted tanks.** Every hull's bare fit carries its tanks: without
  that, a ship has no tank and can't move. Only the upgrade needs the AI to learn to buy tanks.
- **Damaged** (*decided*): the tank that took the hit slowly loses its fuel, a leak. The ship
  keeps the rest: its other tank, or nothing.
- **Destroyed** (*decided*): the fuel in that tank is gone with it.
- **A tank is not a `section`**: `bayBox` in `src/shipArt.ts` draws a cargo well at any fitted
  module of that kind, so a tank on its own mount would get a phantom bay.
- **The bar moves onto the tank**: the tank art fills as it drains, and the hull's bar from step 2
  goes. What a hull's fill level is when it has two tanks is a sum, drawn as a level in each.
- **Tests:** capacity is the sum of the fitted tanks; a damaged tank leaks into nothing rather
  than staying put; a destroyed one takes its fuel with it; the default layouts still hold 20.

**Built 2026-11-23.** `Sim.fuelMax` is the sum of a ship's working tanks, and each ship keeps its
fuel per tank (`tankFuel`), the total in `fuel` as before so everything that reads it, the
planner included, is untouched. Burning drains the tanks in proportion, so they stay level; a
damaged tank leaks its own fuel at `fuelLeak` (0.01 a second of what it holds, in the tab menu's
Fuel group) until it is empty, and the other tank keeps what it has; a destroyed tank's fuel is
gone with it, and both losses go into `itemFlow`, so the ledger still adds up. `src/shipArt.ts`
draws a tank on its mount, filled to the hull's own level, in its mount's transparency; a tank
whose mount is faded is a ghost inside the hull. The step 2 bar under the hull is gone, the dock
fills each tank's room, and the ship screen's Fuel tanks row and the shop's new header sell them.

Where the build differs from this section:

- **The tanks are drawn only with fuel on.** With the switch off the game is the one before fuel,
  tanks and all: no tank art on a ship, no tanks in a station's shop, and no station spending its
  credits on a tank blueprint. That's the same rule as everything else in the plan.
- **The leak is a share of the tank a second**, not a fixed rate: a large tank leaks faster in
  absolute terms, at the same fraction. It is in the tab menu's Fuel group, so the tune can move
  it. A leak isn't counted in a ship's own burn meters: those count what its thrusters burned.
- **Nothing re-fills a destroyed tank's fuel**, and nothing needs to: a dock replaces the tank and
  then fills it, as it fills any tank that's come aboard.
- **The AI doesn't buy tanks yet.** It keeps the tanks its hull came with; only the player
  upgrades. That was the section's own point (`Only the upgrade needs the AI to learn to buy tanks`).
- **Tanks weigh nothing.** A hull's tanks are in everyone's bare fit, so weight there would have
  re-tuned every ship in the game. The bays keep their weight; a tank's is the tune's to add.

**Tests:** six in `src/fuel.test.ts`'s "tanks as modules": every bare hull's tanks and what they
add up to (20 for the three working hulls, 40 for pirates, 80 for defenders), a medium fitted
alongside a small making 30, a damaged tank leaking to nothing while the other keeps its fuel, a
destroyed one losing its fuel and its room, no tanks in the shop while the switch is off, and each
tank's fuel in a save. Two fitting tests now name the tanks in a bare hull's fit.

**Not in this build:**

- The AI buying or upgrading tanks, and the shop pricing that would need: step 3 or later.
- Tanks weighing anything: the tune's, if the numbers say.
- The station's tank drawing its real fill: step 3 makes it finite.

**Try in game:** fit a large tank beside a large bay and see whether the overlap reads; get a
pump loose and watch one tank drop.

## Step 3: the supply chain

Rewritten 2026-11-27, after spec B1 (`docs/recipes-factories-plan.md`) changed where fuel comes
from, and after the ammo talk (`docs/ammo-plan.md`), whose moving rule fuel shares. It replaces the
2026-11-11 version: haulers landing on the nearest body and a fixed landing cost. B1's stand-in
route replaced that trip, and it comes back with spec C's lanes if haulers ever fly to a body
again (see **Not in this step**).

### Why

Since step 2, a station's fuel comes from nowhere: `refuel` in `src/sim.ts` fills any tank at
`fuelPrice`, and the station's tank art is always drawn full. B1 makes fuel real at its source.
The moon port's hole factory makes it at a rate, and its stand-in hauler carries it to the
stations (B1, "Fuel's stand-in pair is Q-7's"). This step makes the stations' end real: a station
holds fuel stock, sells only what it holds, and can run short. When it runs low, its traffic
leaves (*decided*): "if you let ammo or fuel run dry you lose your traffic", the lesson future
player-owned stations will teach.

Premises: the rules are the user's own, from the 2026-11-27 talk. The numbers are guesses: the
stock target, and the band of lines at which miners leave. That's why the step stops after its
first half for the user to watch it.

### The picture

**Stations hold real fuel**

- **Fuel is the `fuel` item in a station's storage** (spec A's storage part). Haulers bring it
  through B1's stand-in route, up to a stock target (proposal: `fuelStationTarget`, 200 units, read
  by B1's `needsItem` and `itemTarget`).
- **The dock fills tanks from that stock** (proposal): `refuel` takes `fuel` items out of the
  station's storage and no longer makes them from nothing. The price stays today's `fuelPrice`
  (spec C, Q-49, brings prices from stock). Who pays is unchanged: the ship, its owner, a
  defender's station, or the pirate base.
- **The station's tank art shows its real fill** (proposal): the stock against its target. Today
  `drawTank` in `src/render.ts` is always drawn full.
- **An empty station** (proposal): ships take what's left and then wait docked, as today's
  `refuel` already stops when the purse does. The dock screen says "No fuel here".
- **The pirate base keeps fuel from nothing** (proposal, temporary), booked in `itemFlow`, as its
  ammo does in the ammo plan. Its real supply is S-86.

**Traffic leaves before it's too late**

- **Fuel is hard and ammo is soft** (*decided*). A ship without ammo can still take a job or fly
  away, so ammo waits until a miner gets none (`docs/ammo-plan.md`). A ship without fuel can't fly,
  so a miner leaves **while the station can still fill its tank**, when the stock falls below a
  line (*decided*: "10%/25%").
- **Each miner has its own line** (proposal): rolled once, between 10% and 25% of the station's
  fuel target, when the pilot is made, and saved. The nervous ones leave first, and the patient
  ones hold on until 10%. A late hauler costs a station a few miners. A long shortage costs it
  all of them.
- **Leaving** (*decided*: move away, for good, as in the ammo plan): at a dock visit, after the dock
  has filled its tank, a traffic miner whose home station's stock is below its line moves. Its new
  home (`ship.home`) is the nearest other station whose fuel stock is above that miner's own line,
  and that its full tank can reach (the route-and-burn estimate of `burnHome` in `src/pilot.ts`).
  It works that station's field (`ownField`) from then on. It moves again only if its new home
  runs low too, and never moves back on its own (*decided*). With nowhere to go, it stays.
- **Drones and defenders never move** (proposal, as for ammo): they wait at their station.
  Pirates never run short here.

**The chatter** (*decided*: "a chatter between traffic, and station optionally")

Shared with the ammo plan: whichever of this step and the ammo plan's step 5 (Q-55) is built
first writes it, and the other reuses it.

- **The leaving miner says why and where** (proposal for the words), as a radio line through the
  `chatter` event (`src/chatter.ts`, `src/radio.ts`): "Tank's down to 15% here. I'm moving to
  Ringside." For ammo: "No rounds left here. I'm off to Planet base." The number and the station
  are real.
- **A staying miner sometimes answers** (proposal: one chance in two, a miner of the same station
  that's docked or in its field): "I'll hold out a while longer."
- **The station signs off plainly** (*decided*: plain to start, which matches today's chatter):
  "Copy, safe flight." Later the reply depends on the station's personality (*decided*), through
  the face cast's knobs (`docs/face-cast-plan.md`, Q-39 to Q-41). Not in this step.

### The build

**3.1. Real stock.** *Built 2026-11-28.* With `fuel` on: `refuel` takes from the station's `fuel` storage and stops at
none. Add the station fuel target through B1's targets, so the stand-in hauler brings fuel from
the moon port. The station's tank art draws its real fill. The dock screen says "No fuel here" at
zero. The pirate base's fuel comes from nothing, booked in `itemFlow`.

**3.2. Leaving, and the chatter.** *Built 2026-11-28.* Each traffic pilot rolls its line (saved). At a dock visit,
after refuelling: the line check, the choice of new home, the move (`ship.home`, the pilot's
`working` field) and the chatter. Write the move as one function shared with the ammo plan's step
5 (proposal: `Sim.moveHome(pilot, reason)`), so both shortages move ships the same way. The dev
card (B1's, on the chart with `?dev`) shows each station's fuel bar and the miners moved in and
out.

**Stop here for the user to try.** Does the station's tank read at a glance? Do miners leave at
a pace that feels like a shortage and not a stampede? Is the chatter clear about why? The band
(10% to 25%) and the target get tuned here.

**What changed from the plan in 3.1–3.2** (built 2026-11-28):

- **Stations start with fuel.** The plan didn't say where a station's first fuel comes from, and
  at ×1 the moon port's hole makes every blueprint before any fuel (about 20 minutes), so a
  station starting empty would have sold nothing for that long. The first tick the world runs with
  fuel on, every station that doesn't make its own gets its target of fuel, from nowhere, like the
  items a station starts with (`stockFuel`, a listed hole in the ledger, not booked). A switch
  turned on part-way through a game finds the stations stocked the same way, once (`fuelStocked`,
  saved). The moon port starts with none and makes its own.
- **The target is `fuelStationTarget`** (200) in the tab menu's Fuel group, with the band as
  two sliders, `fuelLeaveLow` 0.10 and `fuelLeaveHigh` 0.25. What's rolled and saved is each
  miner's place in the band (0 to 1, `fuelLine` on the pilot), so moving the sliders moves every
  line at once. It's rolled the first time it's needed, not when the pilot is made: rolling at the
  start would have changed the world's dice for every game, fuel off included. That also covers
  "an older save rolls a line on load".
- **The hauler fetches fuel before parts**, from the nearest hole that makes it, after any
  blueprints on order, up to the target less what's held and aboard, as far as the hole holds.
  The hole is paid the item's price (5), and the station pays the hauler the same as for parts:
  what its credits or this visit's ore cover, the rest staying aboard (`away`) for next time. A
  world with no hole that makes fuel brings none.
- **Fuel stock is fractional.** A tank fills by what it's short, so a station's stock is 183.6
  rather than whole units; the dock screen and the dev card show it rounded down.
- **The moon port sells fuel too**, from its own stock, to anyone who docks there: the dock is
  generic. Its tank art shows its stock against its hole's own target (100).
- **The dock screen's line** reads "Fuel here: 143 of 200", or "No fuel here" at none, under the
  pin button, only with fuel on.
- **The check runs once a stay**, after the dock has filled the tank as far as it will (full, out
  of stock, or out of money), only for traffic docked at its own station. A miner moved away
  remembers the stations it left (`movedFrom`, saved) and never picks one of them again;
  "nearest" is straight-line distance between the stations, and "reach" is the route planner's
  path to that dock at the hull's burn against what's in the tank.
- **`Sim.moveHome(pilot, to, reason, share)`** is the shared move, with `reason` "fuel" or
  "ammo" (`ShortOf`) for the ammo plan's step 5 to call. The ammo line is written in the chatter
  already, unused until then.
- **The chatter:** "Fuel's down to 5% here. I'm moving to Ringside." (the station's stock, and the
  link on the line points at the new station), a staying miner of the same station, docked or in
  its field, answers "I'll hold out a while longer." one time in two, and the old station says
  "Copy, safe flight."
- **Dev card:** a Fuel bar against the target, even at none, and "Miners moved: 1 in, 2 out" on
  every station with traffic, with fuel on. **Dev tools:** two buttons in the tab menu's Fuel
  group, "Nearest station's fuel to 5%" and "to full", to try a shortage without waiting one out.
- **Saves are version 15.**
- **A record's dock visit already refuels from the real stock**, since it runs the same `refuel`.
  It doesn't move yet: that, and only sending the chatter in earshot, is 3.3.

**Tests:** ten in `src/fuel.test.ts`'s "the supply chain": stations stocked once fuel is on (and
on a switch turned on later), a dock filling from stock and stopping at none, the hauler bringing
fuel from the moon port as far as the hole holds, pirates fuelled from nothing and booked, the
tank's share and the dev card's bar; lines rolled in the band and saved, a move with its chatter,
sign-off, dev card count and save, a miner staying above its line or with nowhere to go, never
moving back or beyond its tank's reach, and drones and defenders never moving.

**No-player run:** `npx vite-node src/profile/fuelstock.ts [minutes] [every]` prints each
station's stock, traffic and moves; its first hour is in `docs/parity-log.md`. At default numbers
nobody ran short: the home Station fell to 42 of 200 before its hauler came, the far ones barely
moved. A shortage needs the play item's dev button or a slower hole.

**Played 2026-11-28** (P-12): the mechanics are approved as built. Nobody moved, and that's the
world, not the rule: a tank of 20 reaches about 77,000 (floater) to 95,000 (racer), and the nearest
station with traffic is Planet base, 173,000 from the home Station (the moon port, 51,600 out, takes
no miners; Ringside is 4.5 million). A miner with nowhere in reach stays, and at an empty station it
waits docked for the hauler. The user's call: the move stays a real flight that needs range, and a
more populated world, stations within a tank of each other, is the motivation for what comes next
(S-37). `src/profile/fuelshort.ts` replays it: the home Station at 5%, its miners watched.

**To watch in the tune:** fuel is the hauler's first unload, so it spends the station's credits
before parts do; a station short of money now buys fuel and goes without part A. Spec C's prices
are where that gets settled.

**3.3. Out of view.** *Built 2026-11-28.* Trip records refuel at their dock visit (`dockVisit`, `fighterArrived` in
`src/sim.ts`) from the station's real stock, run the same line check and move, and send the
chatter only when the player can hear it. `src/farside.ts`'s `refuel` line says so. A record's
own tank still never runs dry out there (step 2).

**What changed from the plan in 3.3** (built 2026-11-28):

- **Only traffic's dock visit** (`dockVisit`) runs the check. `fighterArrived` refuels as before
  and moves nobody, since defenders and pirates never move.
- **The same function:** the visit calls `leaveIfShort` once its refuelling loop is over and before
  the pilot picks its next field, so a move sends the record's next trip to the new home's field.
  A record's stay starts a fresh check (`newStay` clears `fuelChecked`), as a flown miner's does on
  leaving the dock.
- **Earshot:** `moveHome` says nothing at all for a record the player couldn't hear (`hears`, the
  radio's own range), the staying miner's answer and the station's sign-off included. A flown
  miner's move is said as before and the radio filters it.
- **Tests:** two in `src/fuel.test.ts`'s "traffic leaving": a record at its dock visit refuels
  from the real stock, moves with its counts and field, says nothing out of earshot, and checks
  afresh at its next visit; and a record in earshot (a wide radio range) says its line.
- **Played:** P-13 waits for the user, as the Try it (3.3) line below.

### Saves

One more `SAVE_VERSION` than whatever it is when this step is built (B1 makes it 13, the ammo plan
14), in 3.2: each traffic pilot's line. Station fuel stock is already saved in spec A's storage.
An older save rolls a line for every traffic pilot on load.

### How we'll know

- **Unit tests** (in `src/fuel.test.ts`):
  - A dock fills a tank from the station's stock, takes the units out of storage, and stops at
    none. An empty station leaves the ship docked and short.
  - The stand-in hauler brings fuel from the moon port up to the station's target.
  - A miner whose line is above the stock moves after it fills up, to the nearest station above
    its line that it can reach. One whose line is below stays. With nowhere to go, it stays.
  - Lines are rolled between 10% and 25% and saved. A save without them rolls them on load.
  - A drone and a defender never move. The pirate base's fuel comes from nothing, and the ledger
    (`itemFlow`) balances.
  - A move sends the miner's line with the real number and station, and the station's sign-off.
  - Out of view (3.3): a record at its dock visit refuels from stock and moves by the same rule.
- **Existing suites:** `fuel.test.ts`, `farside.test.ts`, `records.test.ts`, `pilot.test.ts`,
  `save.test.ts` and `sim.test.ts` pass. With `fuel` off, nothing changes.
- **No-player run** (background, `docs/parity-log.md`): a few hours with fuel on. Per station, its
  fuel stock over time and the miners moved in and out. A station emptied of traffic is measured,
  never a failure.
- Full check: `npm test`, then `npm run build`.

**Try it (3.1–3.2):** `npm run dev`, turn on `fuel` in the tab menu, `?dev`, open the chart (C).
In the system designer, turn the moon port's fuel rate down and speed up time. The home Station's
tank art drains. Miners start saying they're moving to another station, the station signs them
off, and its card counts them out one by one. Dock there yourself at zero: "No fuel here".

**Try it (3.3):** the same with the camera far from the home Station. Fly back after a while: its
traffic has thinned the same way.

### Needs first

- **Spec A built** (Q-51): storage, owners and accounts. Queued, not built.
- **Spec B1 built** (Q-52, Q-53): the moon port's hole making fuel, the stand-in route, targets
  and the dev cards. Queued, not built. This step waits for Q-53.
- Fuel steps 1, 2 and 2b (built): `refuel`, `fuelLow`, `burnHome`, record charging per leg.
- Chatter (`src/chatter.ts`, `src/radio.ts`, exists).

### Not in this step

- **Haulers landing on a body** and its fixed landing cost (*decided* 2026-11-11): B1's stand-in
  route replaced the trip. They return with spec C's lanes if a lane ends at a body.
- **The hauler's own tank:** stand-in haulers stay unmetered until spec C's lanes.
- **Prices and markups** (source → hauler → station → ship): spec C, Q-49.
- **The pirate base's real fuel:** S-86.
- **Personality in the station's reply:** the face cast.
- **Running dry and rescue:** step 4, unchanged.

## Step 4: running dry

Rewritten 2026-11-30, when the user asked whether traffic would ever refuel ships that run out. The
2026-11-20 rules stand: they are the user's. Since then lanes and lane haulers (`docs/lanes-prices-plan.md`),
wingmen (the player's bought ships, `docs/wingman-fits-plan.md`), trip records and wanted ships have
come in. This rewrite says who rescues whom among them. Slice 1 (4.1 to 4.4) is built, 2026-11-30;
slice 2 (4.5, 4.6) too, the same day.

### Why

With fuel on, a ship whose tank is empty already fires nothing and drifts on what it had (`canFire`
in `src/sim.ts`). That's the "out of fuel" rule, built in step 2. But nothing comes for it, and
nobody hears it, so a stranded ship drifts until it hits something or leaves the world.

The user's picture (*decided*, 2026-11-20): a stranded ship calls for help, a nearby ship with fuel
to spare comes and shares it, and nothing rescues it by magic.

Premises:

- Where it comes from: the user's rules from the fuel talk, and their question on 2026-11-30.
- What's a guess: how often ships run dry in normal play. Traffic goes home at `fuelReturn` × the
  trip home, and a record never runs dry out of view. Strandings may be rare for AI ships and come
  mostly from the player, or from a station that runs out (the user's 20-miner test on 2026-11-30
  drained the starter station fast).
- The thresholds (80%, 10%, 50%) are the user's. The ping's look and the transfer rate are guesses.
- That's why the build stops after the in-view slice for the user to try.

### The picture

**Out of fuel** (*decided*, built in step 2): the thrusters stop and the ship drifts with its
momentum. Nothing changes here.

**The ping** (*decided*; details proposal)

- A ship whose tank reaches 0 with `tuning.fuel` on starts a **fuel call**: `Ship.fuelCall`, the
  time it started, cleared once its fuel is above 0 again.
- Many ships can call at once. It's separate from `sim.distress`, which is one call at a time for
  defenders.
- **How it shows** (proposal):
  - a slow pulse ring on the ship, in the fuel colour (`#ffb03a`), drawn in `src/render.ts` like
    the other ship markers;
  - one radio line when the call starts, through the `chatter` event (`src/chatter.ts`), with the
    ship's own name: "Running on fumes out here. Anyone spare some fuel?";
  - the player's own call shows in the HUD as "Out of fuel: calling for help".
- **A calling ship stays flown** (proposal): it isn't put to sleep as a trip record while it calls,
  the same way ships near the viewer stay awake (the wake checks around `src/sim.ts` line 7111). Its
  drift is then real physics, and a rescuer can meet it.

**Who comes** (*decided* rule: nearest with more than 80% fuel, if the trip costs less than 10% of
its tank; proposal for who counts)

- **Rescuers** are flown ships:
  - traffic (`sim.traffic`);
  - wingmen (`sim.drones`, ships with an owner);
  - lane haulers (`LanePilot`).
- A rescuer must have a working tank over 80% full, and the burn to reach the drifting ship must be
  under 10% of its tank (`fuelPerLength` × the distance to where the drifter will be, as `burnHome`
  estimates a trip).
- Ships that never go:
  - defenders and pirates: they guard and hunt;
  - bay drones (`docs/drone-bay-plan.md`);
  - a ship that is docked, towing (`towRock` or a clamp hold), fleeing, or carrying a block job;
  - the player.
- **One rescuer per call.** It's chosen from the eligible ships, nearest first, checked every
  `fuelRescueCheck` seconds (proposal: 2). The call keeps its rescuer, and others ignore it.
  - If the rescuer is wrecked, or drops under the rules on the way, the call is open again.
- **The rescue itself.** The rescuer flies to the drifting ship, matches its velocity and holds
  alongside. Proposal: the pilot's own "fly to a moving point" code, as fighters chase a target.
  - The transfer does the rest. When the call clears, the rescuer goes back to what it was doing.
  - A lane hauler keeps its cargo, and its lane job waits.
- **The rescuer's radio line** (proposal): "On my way. Hold tight." when it's chosen, and "There you
  go, safe flight." when the call clears. These are heard only when the player could hear them.
- **Wanted ships** (`docs/wanted-plan.md`) are rescued like anyone (proposal). Fuel is mercy, not
  justice, and a defender doesn't rescue anyone anyway.
- **Nobody comes** (*decided*): the ship drifts on. It can hit things, and it waits for anyone
  passing. Nothing rescues it by magic.

**Transfer** (*decided* rule; details proposal)

- Two ships within `fuelTransferRange` (proposal: 60) of each other, with relative speed under
  `fuelTransferSpeed` (proposal: 15), trade fuel when one is below 10% and the other above 50%. It's
  free, with no markup.
- **Who trades with whom** (proposal): the player, wingmen, traffic, lane haulers and defenders with
  each other; pirates only with pirates. Bay drones never trade (they refuel in their bay).
- **How it flows**: at `fuelTransferRate` (proposal: 2 fuel a second), from the giver's tanks
  (`burnTanks`) into the receiver's. Nothing is made or lost. It's drawn as a beam between the
  ships in the fuel colour, like the tractor beam, with the giver's ship as the source.
- **When it stops**, at the first of:
  - the receiver has enough for its trip home × `fuelReturn`;
  - the giver would drop to 50%;
  - they drift apart.
  - That keeps fuel from flowing back and forth, and rescuers from bleeding themselves dry. A
    receiver over 10% never pulls from someone else.
- **The player** gives and receives like anyone else. The tab-menu line `fuelPlayerGives`
  (default on, in the Fuel group) lets them stop giving.
- **A ship already heading home**: a receiver goes home as soon as the transfer stops. It now has
  its trip home × `fuelReturn`, and the usual go-home rule does the rest.

**Out of view** (slice 2)

- **Out of view a record never runs dry** (built, step 3.3): it burns only what its legs were
  charged and refuels at its dock visit. So a record never calls.
- **A calling ship far from the player** stays flown (above), so it's already "in view" in the sim's
  sense. What slice 2 adds is **rescuers that are records**: an eligible record (the same rules,
  with its tank as the record carries it) answers a call by waking up as a flown ship where its
  record says it is, then flying the rescue in full.
- Proposal: a call within `fuelRecordReach` (proposal: 8000) of an eligible record wakes the
  nearest one. A rescue is rare, so waking one ship is cheaper and simpler than a record trip to a
  moving point.
- **The census** (`npm run census`) counts, per game hour, flown and records: strandings, rescues,
  time spent calling, and fuel transferred.

### The build

#### Slice 1: in view

**4.1. The call.** *Built 2026-11-30.* `Ship.fuelCall`, starting at an empty tank (fuel on) and clearing above 0. The
pulse ring, the radio line, the HUD line for the player. A calling ship isn't put to sleep as a
record. Saved with the ship.

**4.2. Transfer.** *Built 2026-11-30.* The rule above, run every tick for close pairs. Proposal: only ships under 10%
look for a partner, so the check is cheap. Add the beam, `fuelPlayerGives`, and the new tuning
`fuelTransferRange`, `fuelTransferSpeed` and `fuelTransferRate` in the tab menu's Fuel group.

**4.3. Rescue.** *Built 2026-11-30.*

- In `src/pilot.ts`, choosing the rescuer and flying alongside, for `DronePilot` (traffic and
  wingmen) and `LanePilot`, with the radio lines and the return to work.
- If the AI designer (Q-75) has landed first, this is one trigger and one action in its rule set
  rather than a new branch in `DronePilot.update`.
- Add `fuelRescueCheck` to the Fuel group.

**4.4. Dev buttons** *Built 2026-11-30* (`?dev`, the dev panel's Fuel group):

- **Empty my tank** sets the player's fuel to 0.
- **Strand a miner** empties the tank of the nearest flown traffic ship, so a rescue can be watched
  without waiting.

**Stop here for the user to try** (a play item). Does a stranded ship read at a glance? Does the
rescue look like help, not a glitch? Does the transfer stop where it should? Tune the range, speed
and rate in the Fuel group.

**What changed from the plan in 4.1–4.4** (built 2026-11-30):

- **One pass a tick, `Sim.runDry`**, after the ships have moved and docked: calls, then transfers,
  then the rescues that are over, then (every `fuelRescueCheck` seconds) rescuers for open calls.
  With fuel off it does nothing, and the tick the switch goes off it clears every call, transfer and
  rescue.
- **A docked ship doesn't call.** One at 0 in a dock waits for the station's fuel, which is the
  lane hauler's job (see **Not in this step**); a rescuer flying into a dock would be no help.
- **The player's call** is a line over the player's ship, "Out of fuel: calling for help", in the
  fuel colour, while it lasts (the game has no player HUD beyond the dev one, which says it too, and
  "Taking fuel" while a transfer runs). The player's call says nothing on the radio; anyone else's
  says the plan's line, and a lane hauler's speaks as "Hauler", as its other lines do.
- **The call clears the tick after the first fuel arrives**, and the transfer goes on past it: the
  rescuer stays alongside until the transfer stops, then says "There you go, safe flight." (only if
  it is still alongside, so a rescuer beaten to it by a passer-by says nothing) and goes back to
  work.
- **Staying flown:** a ship out of fuel in the open (`callsForFuel`), and a pilot on a rescue, never
  becomes a trip record, fighters included, from the tick it runs dry rather than the tick after.
- **"Drops under the rules on the way"** reads as: wrecked, docked, put to sleep, fleeing, or down
  to the 50% it never gives below. Not 80%: the trip itself burns some of that, and the rule chose it
  knowing so.
- **The trip's cost** is the straight line to where the caller's drift puts it by the time the
  rescuer gets there at `droneCruiseSpeed`, at the hull's `fuelPerLength`, not the route planner's
  path: rescues are short, and a route a tick per candidate is dear.
- **Wingmen** are drones with an owner. Test drones (no owner) trade but don't answer calls. Bay
  drones don't exist yet, so nothing excludes them.
- **The taker's need** is its pilot's own trip-home estimate × `fuelReturn` (`homeNeed`, the number
  `fuelLow` already used, made every couple of seconds), capped at a full tank. The player's comes
  from the click pilot.
- **Transfers pick the nearest giver**, and run only while the two stay within range and under the
  relative speed. What the taker's tanks take is what the giver's give up (`pourIn`, then
  `drainTanks`), so the ledger doesn't move.
- **Flying the rescue** is the pilots' own `flyTo` at a moving ship, arriving 40 short at its speed, so the beam shows between the hulls
  (`RESCUE_SLACK`), in `ShipPilot.flyRescue`, first thing in `DronePilot.update` (after fleeing) and
  `LanePilot.update`. The AI designer (Q-75) hadn't landed.
- **Look:** the pulse ring is drawn with the ship's other standing marks; the beam is a fuel-coloured
  line from giver to taker with a bead running along it, drawn with the tractor lines.
- **Tuning** in the Fuel group: `fuelTransferRange` 60, `fuelTransferSpeed` 15, `fuelTransferRate`
  2, `fuelRescueCheck` 2, and the switch `fuelPlayerGives` (on). **Dev:** "Empty my tank" and "Strand
  a miner" in the Fuel group; with no flown traffic out of a dock the latter says so over the ship.
- **Saves are version 23:** the call and the transfer on the ship, the rescue on the pilot.
  `src/start.json` re-warmed.

- **Unmeasured hulls burn the floater's rate** (*decided*, 2026-11-30): `fuelPerLength` knew only
  the racer, floater, pirate and defender, and gave every other hull (the Miner Mk3 `floaterCopy`,
  drones, lane haulers) 0, so their trip home was free, they never felt low, and a transfer to one
  stopped at once. Now any hull without its own number uses `recordFuelFloater`. That changes what
  those hulls' records are charged with fuel on, too.

**To watch in the tune:** in the browser, a stranded Mk3 filled to its trip home × `fuelReturn`
(about 3 of 20, 8,000 from home) burned it in its first thousand units and called again, 7,500 out.
The estimate is the record rate per 1000, and a flown ship speeding up and braking burns far more
than that over a short stretch. Either the stop wants a floor (a share of the tank) or `fuelReturn`
higher, or the hull its own measured rate: the play item asks.

**Tests:** twelve in `src/fuel.test.ts`'s "running dry", the unmeasured hull's rate among them: the call (drift kept, cleared by fuel,
nothing on the radio for the player), a traffic call on the radio and kept out of the records, the
nearest ship over 80% in reach chosen and only one (not a nearer one at 70%, not one past 10% of its
tank), a wrecked rescuer freeing the call for the next, no docked, towing or fleeing ship, defender,
pirate or player sent, a transfer to the trip home with the total unchanged and no flow back, the
giver's 50% and drifting apart and a fast pass, Player gives fuel and pirates with pirates only, fuel
off, a whole rescue flown, and a rescue and call kept in a save.

#### Slice 2: out of view

**4.5. Records answer calls.** *Built 2026-11-30.* An eligible record within `fuelRecordReach` wakes and flies the
rescue.

**4.6. Census.** *Built 2026-11-30.* The counts above in `npm run census`, logged to `docs/parity-log.md` in the
background. It never gates done.

**What changed from the plan in 4.5–4.6** (built 2026-11-30):

- **Records compete with flown ships, nearest first.** `sendRescuers` looks at the flown rescuers
  and the sleeping ones together; a record counts only within `fuelRecordReach` (8000, in the Fuel
  group) of where the caller will be, on top of the 10%-of-its-tank rule. Chosen, it wakes
  (`wakeRecord`, or `wakeLane` for a lane hauler) where its record has it, and then flies as any
  rescuer, staying flown while it rescues.
- **Which records may wake** (`sleepingRescuers`): traffic and lane haulers out on a leg or working
  a field. Not one docked at a lane's end, and not one on a tow or block job, as for flown ships.
  Nor a record within `RECORD_DOCK_CLEAR` (200) of a dock's edge: one at the end of its leg in sits
  there undocked, and woken the turning station took it into the dock the next tick, which ended the
  rescue; asleep again, it was again the nearest. The first census showed it as a loop: 116 rescues
  for 33 strandings in an hour, 86 of them ended docked a tick after waking. After the fix: 24 for
  25 (`docs/parity-log.md`, 2026-11-30).
  The tank is what the record carries (`ship.fuel`, burned as it moves).
- **The census** (`npm run census -- <minutes> <seed> flown|records --fuel`) prints one "running
  dry" line, each count with its rate an hour: strandings, rescues by flown ships, rescues by woken
  records, calls that ended with fuel, seconds spent calling, and fuel given ship to ship
  (`Sim.fuelGiven`, unsaved). `--json` carries them too. Flown or records is the run, as for the
  census's other numbers.
- **Not tested:** a lane hauler's record waking for a call; it uses the same choice and `wakeLane`.

### Saves

`Ship.fuelCall` and a pilot's rescue (the call it answers) are plain data and save with the ship and
pilot (`src/save.ts` saves the object graph whole). `SAVE_VERSION` goes up by one. An older save
loads with no calls: a ship that was already empty starts its call on the first tick.

### How we'll know

- **Unit tests** (in `src/fuel.test.ts`):
  - A ship that runs its tank empty drifts at its speed and starts a call. Refuelling clears it.
  - The nearest traffic ship over 80% whose trip costs under 10% of its tank becomes the rescuer.
    A nearer one at 70%, or one too far, doesn't. Two eligible ships: only one goes.
  - A wrecked rescuer frees the call, and the next eligible ship takes it.
  - Docked, towing, fleeing ships, defenders, pirates and the player never go.
  - A transfer starts at under 10% and over 50% within range and under the relative speed. It
    stops at the trip home × `fuelReturn`, or at the giver's 50%, or on drifting apart. It doesn't
    flip back. The total fuel of the two ships is unchanged.
  - The player gives when `fuelPlayerGives` is on and not when it's off.
  - Pirates trade only with pirates.
  - A calling ship isn't put to sleep as a record.
  - Slice 2: a record in reach wakes and rescues, and one out of reach doesn't. *Built:* "wakes a
    sleeping record in reach" in `src/fuel.test.ts`.
- **Existing suites** (`fuel`, `pilot`, `records`, `lanes`, `save`, `sim`) pass. With fuel off,
  nothing calls, gives or takes.
- Full check: `npm test`, then `npm run build`.

**Try it:** `npm run dev` with `?dev`, turn fuel on in the tab menu's Fuel group, and fly to the
starter station's field. Press **Strand a miner**: that miner stops and drifts, a pulse ring shows,
and the radio says it's out. Within a few seconds a nearby miner says it's on its way, flies over,
matches its drift, and a fuel beam joins them until the stranded one has enough to get home. Then
both go back to work. Press **Empty my tank** to try it yourself. Turn off "Player gives fuel" and
fly next to a stranded ship: no beam.

### Needs first

- Fuel steps 1 to 3 (built 2026-11-23 to 11-28), lane haulers (`LanePilot`, Q-58, built), wingmen
  (`sim.drones` with an owner, built). Checked 2026-11-30.
- Nothing queued is needed first. If the AI designer's build (Q-75) lands first, the rescue goes into
  its rule set (4.3).

### Not in this step

- **Lane haulers giving from the fuel they carry as cargo.** Rescuers give from their own tanks.
- **Pirates answering calls to hunt stranded ships** (see Not doing).
- **A paid rescue** (a fee, or a station selling a fuel run). Transfers are free.
- **A station out of fuel** sending for help: its supply is lanes (more lane haulers on the
  station ↔ moon port lane is the lever, in the system designer).

## Not doing

- Real gravity-well flight for landing. Landing costs a fixed amount per body.
- Pirates answering fuel pings to hunt stranded ships. A fun idea, not part of this.
- Extra fuel tank modules: those are step 2b. Tanks as explosive modules stay here, for the
  fitting plan's explosive tank to build on later.
- Turning fuel on for the public build before the user has played it.
