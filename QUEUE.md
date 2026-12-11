# Queue

<!-- vibeview queue v1. Order = the order tasks go to agents; top is next. Format: see vibeview/FORMAT.md -->

## Q-124 · Bot runs, second half: tell supply, logistics, prices and behaviour apart · spec
- state: queued
- who: pair
- backlog: S-118
- plan: docs/bot-runs-plan.md
- added: 2026-12-04
- after: Q-121, Q-123

Split off Q-111 on 2026-12-04. With the harness built and the starter system in, read the runs: which gap is
supply, logistics, prices or behaviour (perhaps the same seed with one thing changed), and what remedy fits each.
pair: what counts as a gap, and what remedy fits the world, are the user's calls.

## Q-40 · Face cast: first interviews · other
- state: in progress
- who: pair
- after: Q-39
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-26

Bring kept faces into chat, one at a time; the agent follows "The interview" in the plan and writes
each entry in `src/cast.json`. Gus and Pip get interviewed too. Needs the pack format of step 2;
until it is built, write the fields as the plan names them.
pair: the answers are the user's.

## Q-41 · Face cast, steps 2–3: knobs, situations and dealing the cast · build
- state: queued
- who: strong
- after: Q-39, Q-10, Q-40
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-26

Knobs read by chatter, the new situation line kinds, the cast dealt to every base and saved.
Bumps `SAVE_VERSION`. Stops for the user to play.
strong: changes the save format and widens Q-10's regulars record.

## Q-9 · Faces: settle the shapes · other
- state: queued
- who: pair
- backlog: S-40
- plan: docs/chatter-faces-plan.md
- added: 2026-11-23

Little to build: the dev page already puts the open calls side by side. Since the face cast plan
(`docs/face-cast-plan.md`) only Gus's and Pip's calls are left: ask for the letters (Gus's brows and
scar, Pip's lean), put the picks into `src/voices.json`, and delete the options block. Plain traffic
keeps the generic face and the station display becomes the station role's leaning in the pool.
pair: needs the user's picks.

## Done

## Q-130 · Uncharted, step 2: buying charts at stations · build
- state: done
- done: 2026-12-11
- who: cheap
- backlog: S-123
- plan: docs/uncharted-plan.md
- added: 2026-12-09
- after: Q-129, Q-126

Each station knows its family and a bubble (1/10 of its nearest body's orbit, overridable in the designer); offers
priced by sum of orbits squared; "Sold on charts" per thing; a Charts section in the dock shop.
cheap: pure rules with worked numbers, and the tests cover them.

## Q-135 · Cruise speed by hull data, not the hull's name · spec
- state: done
- done: 2026-12-11
- who: pair
- backlog: S-116
- added: 2026-12-10

`Pilot.cruiseSpeed` gave "floater" the click speed and every other hull the drone speed, so `floaterCopy` cruised
at 350 while it burns at a floater's rate. *Decided* 2026-12-11, built in the same thread: no speed per hull; an AI
pilot cruises as fast as its own thrust can stop it within `cruiseRoom` (100), √(2·accel·room). A fixed burn
time was tried first and dropped: it left weak hulls crawling (the Miner Mk3 at 7). Lane haulers keep their lane
speed; a slower or more cautious pilot is persona work, later.
pair: the speeds per hull are the user's.

## Q-126 · Clouds, step 4: clouds on the chart · build
- state: done
- done: 2026-12-11
- who: cheap
- backlog: S-121
- plan: docs/clouds-plan.md
- added: 2026-12-09
- after: Q-125

Found once on screen, drawn as their turned outline where they are now, under every marker.
cheap: small, well specified, and the tests cover it.

## Q-134 · A trip record that runs low on fuel turns for a dock mid-leg · other
- state: done
- who: strong
- backlog: S-116
- added: 2026-12-10
- after: Q-107
- done: 2026-12-10

Found by Q-107: a record only weighs its fuel when a leg ends, so one that counts itself low flies its leg on (one
did for about 1300 s). It should turn for a dock as a flown ship heading home does. Measure with
`src/profile/dryships.ts` before and after; mind parity between flown and records.
strong: records and flown ships have to keep deciding alike.
Built 2026-12-10 (strong lane): `Sim.weighsFuelMidLeg` in `recordTraffic` and `recordFighters`: a record on a
field or fetch-a-tow leg that counts itself low asks its rules again from where it is; the new leg is marked
`weighed` so it isn't re-planned every tick. dryships: cold seed 3 3→2 dry, warmed seed 1 15→8 (mostly dry
stations). Notes in `docs/fuel-plan.md`.

## Q-133 · Cloud hazards, step 3: flammable · build
- state: done
- who: strong
- backlog: S-124
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-09
- after: Q-132
- done: 2026-12-10

Shots can start a ragged burning front that runs out to twice the screen and dies; only the band hurts; miners skip
flammable cloud, fighters don't. Stops for the user to try.
strong: a new moving sim object, its drawing, and the miners' choices.
Built 2026-12-10 (strong lane): pure fronts in `src/fire.ts` (32 rays, seeded speeds, heat from the flammable
amount, fading over the last fifth of `fireReach`), `Sim.ignite` on every shot and once a second per beam,
`Sim.burnFires` after `moveShots` burning flown ships in a band, miners passing flammable cloud over through
`keptOutOfMining`, `Renderer.drawFires`, `Burning!` on the HUD, and flammable in **Cloud here**. To try: P-85.

## Q-132 · Cloud hazards, step 2: frozen and the ice look · build
- state: done
- who: cheap
- backlog: S-124
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-09
- after: Q-131
- done: 2026-12-10

Cold per gun and thruster: idle in the cloud cools, use warms; cold thrusters weak, cold guns misfire; frost on the
ship art, the ice look. Stops for the user to try.
cheap: well specified, numbers given, and the tests cover it.
Built 2026-12-10 (cheap lane): `Module.cold` on every gun and thruster, cooled by `Sim.chillShip` in `moveShip` at
`coldRate` a second in a frozen cloud, warmed at `warmRate` by the thruster that fires or the gun that shoots (a
misfire warms a quarter at once), and thawed at `thawRate` outside and in any dock. `thrustOf(ship, coldThrust)`
scales push and turn by `1 − coldThrust × cold`, for the sim and the drive alike, so a cold ship answers slowly. A
cold gun misfires at `coldMisfire × cold`: nothing fires, no round goes, and the gun keeps its own rate of fire. A
cold beam holds dark for a tenth of a second at a time. `frozen` and the `ice` look join the clouds' kinds and the
designer, the HUD shows `Frozen N%`, and **Cloud here** gains frozen with the ice look. Frost (`drawFrost`) whitens
the cold modules on every hull, the misfire puffs at the muzzle. A save loads warm. Tests: `src/frozen.test.ts` (10)
and the new cases in `src/clouds.test.ts` and `src/designer/world.test.ts`. To try: P-84.

## Q-129 · Uncharted, step 1: the autopilot knows only the chart, and question marks · build
- state: done
- done: 2026-12-10
- who: strong
- backlog: S-123
- plan: docs/uncharted-plan.md
- added: 2026-12-09
- after: Q-128

The player's pilots plan only round charted things; bodies are found at their pull; the star starts charted; a ? at
3/4 of a known orbit round a hidden centre, and a warning when a course crosses one. Stops for the user to try.
strong: changes what the player's autopilot avoids, across ClickPilot and the chart.

## Q-107 · Why ships run dry with fuel on · other
- state: done
- done: 2026-12-10
- who: strong
- backlog: S-116
- added: 2026-12-02

Trace every ship that runs dry from the warmed start, find the main causes, and propose fixes to the
user before building any. What is known and ruled out is in S-116.
strong: long runs, and the cause crosses pilots, records, refuelling and supply. Heavy, for later.

## Q-106 · Laser, slice 3: Planet base unlocks and builds it · build
- state: done
- done: 2026-12-09
- who: cheap
- backlog: S-114
- plan: docs/laser-plan.md
- added: 2026-12-02
- after: Q-105

Ten crystals put the laser on the wanted list; the workshop builds from the ore store.
cheap: well specified, and the tests cover it.
Built 2026-12-09: the shop part's `wants` list, checked as goods come in (`Sim.noteMaterials`,
`buyOre` and `putInto`) with a radio line, the designer's Ideas for materials rows, the workshop
counting the ore store (`heldAt`, `takeFrom`), the laser's recipe at 10 red crystal, 8 steel and 5
silicon carbide in 372 s, Planet base's idea for the laser, and the **Give 10 crystals** dev button.
Tests in `src/laserUnlock.test.ts`.

## Q-128 · Navigation, step 2: Autopilot II and the Route planner · build
- state: done
- done: 2026-12-09
- who: strong
- backlog: S-122
- plan: docs/navigation-plan.md
- added: 2026-12-09
- after: Q-127

A second autopilot program that plans round places, the Route planner reading the setting, and the bent course on
the chart.
strong: works inside the player's ClickPilot, the most tangled pilot.

## Q-131 · Cloud hazards, step 1: micro asteroids, streaks and the grit look · build
- state: done
- done: 2026-12-09
- who: strong
- backlog: S-124
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-09
- after: Q-127, Q-125

Hits above a safe speed on the leading side, AI holds the safe speed, grit streaks and near misses round every ship,
the grit look, and a Cloud here dev button. Stops for the user to try.
strong: the first effect that hurts ships, across the ship step, pilots and the farside list.

## Q-127 · Navigation, step 1: the place setting, and AI ships that go round · build
- state: done
- who: strong
- backlog: S-122
- plan: docs/navigation-plan.md
- added: 2026-12-09
- done: 2026-12-09

Every place gets through, round or keep out. AI ships go round round places (clouds by their true ellipse), keep
out drops targets inside from their choices, the chase wins, records plan round at the start and never wake inside.
Stops for the user to try.
strong: crosses every pilot, trip records and the farside list.

## Q-125 · Clouds, step 3: many looks per cloud, and patchy cover that drifts · build
- state: done
- who: strong
- backlog: S-121
- plan: docs/clouds-plan.md
- added: 2026-12-09
- done: 2026-12-09

Looks become a list on each cloud (kind, colour, opacity, layer, order), a new patchy look whose banks drift,
and the designer's looks list. Stops for the user to try.
strong: changes the world file's shape and migrates the user's own world.json.

## Q-102 · Lane stops and hauler ride, steps 4–6: ride a hauler · build
- state: done
- who: strong
- backlog: S-112
- plan: docs/lane-stops-ride-plan.md
- added: 2026-12-02
- after: Q-101
- done: 2026-12-08

Board a hauler at a station with your ship, pay a small fare a leg, get off where you like.
strong: a new ship state across moving, docking, records and the save format.

## Q-101 · Lane stops and hauler ride, steps 1–3: lanes as lists of stops · build
- state: done
- who: strong
- backlog: S-112
- plan: docs/lane-stops-ride-plan.md
- added: 2026-12-02
- after: Q-79
- done: 2026-12-07

A lane becomes a list of stops haulers go round, the trading rule looks at every stop ahead, and the
designer, dev chart and shipped lanes follow. Stop after step 3 for the user to try.
strong: rewrites how haulers trade, in view and out, and edits the user's world file.

## Q-105 · Laser, slice 2: red crystals and wandering traffic · build
- state: done
- who: strong
- backlog: S-114
- plan: docs/laser-plan.md
- added: 2026-12-02
- after: Q-104, Q-121
- done: 2026-12-07

Measure departures, weight wandering by distance, the crystal, its field and glow, and drops out of view.
strong: changes trip records, traffic's field choice and the user's world file.

## Q-121 · Starter system, steps 12–17: four ores, six parts, six stations · build
- state: done
- who: strong
- backlog: S-113
- plan: docs/starter-system-plan.md
- added: 2026-12-04
- after: Q-120
- done: 2026-12-06

Carbon, silicon, iron, nickel; six parts; two new stations; recipes by family; shops make what they sell; old saves load.
Stops for the user to play.
strong: touches the save format and removes part A as the stations' currency.

## Q-104 · Laser, slice 1: the laser by itself · build
- state: done
- who: strong
- backlog: S-114
- plan: docs/laser-plan.md
- added: 2026-12-02
- after: Q-103
- done: 2026-12-06

A gun's numbers in one place, the beam, and AI pilots that know its reach. Stops for the user to play.
strong: rewires the firing code every gun and pilot shares.

## Q-120 · Starter system, steps 9–11: spawn points and escape pods · build
- state: done
- who: strong
- backlog: S-113
- plan: docs/starter-system-plan.md
- added: 2026-12-04
- after: Q-119
- done: 2026-12-06

The player pod fixes from play, NPC pods to their home station, every NPC from spawn points, the side and role rule.
Stops for the user to play.
strong: the pod becomes a real flight and NPC losses travel, in view and as records.

## Q-119 · Starter system, steps 5–8: refusing ore, miners that move, ships that pay · build
- state: done
- who: strong
- backlog: S-113
- plan: docs/starter-system-plan.md
- added: 2026-12-04
- after: Q-118
- done: 2026-12-05

Visible refusal, refused miners go to the next station or wait, rebuilds charged to the ship, defenders own their money, debt.
Stops for the user to play.
strong: pilot behaviour, accounts and records out of view all change.

## Q-122 · Module definitions: copy, retune and delete modules in the designer · build
- state: done
- who: strong
- backlog: S-97
- plan: docs/module-definitions-plan.md
- added: 2026-12-04
- done: 2026-12-05

Every module is a definition in items.json naming a code sub-type; the sim asks sub-types; mount types list what they accept; saves drop gone definitions.
strong: changes two designer file formats and every place the sim reads a part by id.

## Q-123 · Bot runs: long player-bot runs started by hand, safe to stop, with a report · build
- state: done
- who: strong
- backlog: S-118
- plan: docs/bot-runs-plan.md
- added: 2026-12-04
- done: 2026-12-04

Stalls instead of stuck, a per-minute recorder with who took each stock, the runner on a frozen copy, the report and
its log entry, two script files.
strong: changes the bot's end rules and adds a stock hook inside the sim that must cost nothing when off.

## Q-118 · Starter system, steps 1–4: prices from the hole · build
- state: done
- who: strong
- backlog: S-113
- plan: docs/starter-system-plan.md
- added: 2026-12-04
- done: 2026-12-04

Recipes with an output count, a carry per station, ore floor and fuel from the hole price, stations pay only from money they hold.
Stops for the user to play.
strong: changes the price of every station trade without breaking a seeded run.
Built 2026-12-04: `Sim.carryOf`, `Sim.priceBounds` and `Bounds` in `src/pricing.ts`, `Sim.paysFor`, the Flow page's
**Carry from the hole** table, `carryLoadShare` in the tuning; part A from 1 ore, ammo 4 a run. Tests in
`src/carry.test.ts`. Play item P-67. The review raised two, both wrong (every ore payment debits the station; the loop
already counts `yields`).

## Q-111 · Player bot runs, first half: the harness you start by hand · spec
- state: done
- who: pair
- backlog: S-118
- plan: docs/bot-runs-plan.md
- added: 2026-12-03
- done: 2026-12-04

Settle how bot runs happen outside sessions, what they record, and how to read which gap is which.
Split 2026-12-04: started by hand from a script file, long runs mostly, safe to stop, a report in a set order,
stalls don't end a run. Specced: docs/bot-runs-plan.md; build is Q-123. Reading the causes is Q-124, after Q-121.

## Q-117 · Parts as data: a new part, and a copy of one · spec
- state: done
- who: pair
- backlog: S-97
- added: 2026-12-03
- done: 2026-12-04

The fourth item of S-97, split off Q-68 on 2026-12-03 because it isn't a designer fix: the set of
parts is still code (`PARTS` in `src/parts.ts`), and only their stats and drawn art come from the
ship file. A new, larger fuel tank means a part as data: a list the designer adds to and copies
from, mounts naming parts the file holds, and the sim reading them by id. Decisions, not mechanics:
which fields are a part's own, what a copy is called, what a save holding an edited part does.
pair: what a part is, and what may be copied, are the user's calls.
Specced 2026-12-04: docs/module-definitions-plan.md. Types, sub-types (code) and module definitions (data); build is Q-122.

## Q-112 · The starter system: bring the shipped world in line with its scope · spec
- state: done
- who: pair
- backlog: S-113
- added: 2026-12-03
- plan: docs/starter-system-plan.md
- after: Q-113
- done: 2026-12-04

Design the next version of the current system together: iterate on the shipped world rather than start a new
AI-designed one. S-113 has the scope the laser was meant to build on, and under "The system first" what to bring.
When the build is queued, add it to Q-111's `after:`, since the bot tests come once the system is there.
pair: what the world should be is the user's call.
The first talk (2026-12-03) is in S-113 under "The first design talk". Next: the price system, with the flow view.

Specced 2026-12-04 in four slices (Q-118 to Q-121); materials guide in docs/materials-guide.md.

## Q-114 · Flow view, step 6: what-if sliders · build
- state: done
- who: cheap
- backlog: S-119
- plan: docs/flow-view-plan.md
- added: 2026-12-03
- after: Q-113
- done: 2026-12-04

Sliders on the Flow page that rerun the loop test on tried numbers.
cheap: one panel over a function that is already tested.
Built 2026-12-04: `src/whatIf.ts` (the deep copy the sliders edit, a slider's reach, the copied text) and the
**What if** panel on the Flow page. Tests in `src/whatIf.test.ts`. Play item P-66.
The review raised three: one fixed (the measured column is now the same snapshot the sliders start from), two
dismissed (an empty box meaning none is the point; a recipe's amount is never unmeasured, so 0 there is the try).

## Q-110 · Player bot, step 9: the racer, flown by keys · build
- state: done
- who: strong
- backlog: S-117
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- after: Q-109
- done: 2026-12-04

A small flyer on the keys for ships without Click to move.
strong: flying by hand with missing thrusters is fiddly, and the tests only partly cover it.
Built 2026-12-04: `src/bot/hands.ts` flies by the keys without Click to move (turns round to brake), the actions
only say where; J and `npm run bot -- racer` work on the dice. Two racer hours ran to the end, about 1,700 cr an hour.
Play: P-65.

## Q-68 · Hull designer: scale slider, snap by grid level, bigger part scale · build
- state: done
- who: cheap
- backlog: S-97
- added: 2026-11-30
- done: 2026-12-03

Three designer fixes; the fourth (a new part, and copying one) is Q-117, a spec of its own.
Built 2026-12-03 (cheap lane): the viewbar has a **Scale** slider that holds how many radii the view
is across (`heldAcross`), so drawing further out no longer shrinks the ship under you; unset, the
view fits the drawing and **Fit (0)** goes back to that. The blueprint grid gains a finer level as
you zoom in, and the Shift snap follows it: a mount or a shape point lands on a line, a quarter of a
radius on a hull at its usual zoom and finer the further in you go. Everything that isn't the snap
steps as it did. A part's size clamps at 20 instead of 4, and one notch of `+`/`−` or Ctrl+wheel
grows with the part. The rules are in `src/designer/blueprint.ts` with
`src/designer/blueprint.test.ts` (11 tests: the slider's mapping, the grid's levels, the size clamp
and the notch). To try: P-64.

## Q-45 · Hull pictures sized to the hull · build
- state: done
- who: cheap
- backlog: S-56
- added: 2026-11-26
- done: 2026-12-03

Bigger hulls don't fit their pictures. Scale the ship screen's blueprint, the shop's hull icon and
the start menu cards to each hull's own outline (and its mounts) instead of a racer-sized scale.
Built 2026-12-03 (cheap lane): `hullArtReach`/`hullPictureSpan` in `src/shipArt.ts` measure a hull by
its own outline and mounts, and the blueprint (`src/inventory.ts`), the shop's hull cell
(`src/main.ts`) and the start menu card (`src/demo.ts`) size to that. A hull inside the racer-sized
box these pictures were drawn in keeps its size (the racer is unchanged, the floater 9% smaller); a
bigger one is drawn to fit, so the user's `floaterCopy` and the hauler show whole instead of cropped.
The designer's own fit reads the same reach now. To try: P-63.

## Q-115 · Docking, step 5: a place only when you're nearer the mouth than the ring · build
- state: done
- who: cheap
- backlog: S-100
- plan: docs/docking-plan.md
- added: 2026-12-03
- done: 2026-12-03

From play of P-53 (inbox I-2): sitting in the ring to drop ore also claimed a pad. Player only.
cheap: one rule in one method, and the tests cover it.

## Q-109 · Player bot, steps 6–8: weighted dice, and each purchase measured · build
- state: done
- who: strong
- backlog: S-117
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- after: Q-108
- done: 2026-12-03

It rolls for its next upgrade, tilted by what held it back, and compares the trips before and after.
Stops for the user to read one report.
strong: judgement on which parts the bot really knows how to use.

## Q-116 · Player bot, steps 5a–5b: ore that drifts, and one burn home · build
- state: done
- who: strong
- backlog: S-117
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- done: 2026-12-03

From play of P-57 (inbox I-1): it chases where ore was, and corrects its course home all the way. Before
Q-109, whose dice measure trips.
strong: flying judged by measured trips, which the tests only partly cover.

## Q-113 · Flow view, steps 1–5: the loop, the meter and the Flow page · build
- state: done
- who: strong
- backlog: S-119
- plan: docs/flow-view-plan.md
- added: 2026-12-03
- done: 2026-12-03

A dev page that shows goods, prices and who profits, and tests of the ore and fuel loop. Changes no price.
Stops for the user to try.
strong: hooks every trade in the sim without changing a seeded run.
Built 2026-12-03 (strong lane): `src/loop.ts`, `src/flowMeter.ts`, the Flow page and more lines in `npm run flow`.
The review raised three: one fixed (only whole round trips count), two dismissed. Play item P-59.

## Q-67 · Small fixes from play: drop, labels, autopilot, home pin, fuel, right click, decimals · build
- state: done
- who: cheap
- backlog: S-96
- added: 2026-11-30
- done: 2026-12-03

Seven independent fixes; the list is the S-96 text in BACKLOG.md.
Built 2026-12-03 (cheap lane). A dropped item lands past the ship's scoop reach and is left alone
for two seconds, so it no longer comes straight back in. The tutorial arrows keep their two
screens at any zoom, so zooming in no longer takes them away, and home has its own manual bit, so
pinning one at the dock leaves the nearest-field arrow up (`Sim.destinationManual` and
`homeManual` replace `pointersManual`; an old save reads as both). The miner shoots up the rock
that stands between it and the ore it wants, instead of flying through it. Right click never
opens the browser menu anywhere but a designer text field. Floats the player reads go through
`shown()`: a tenth after the point, two where a tenth would read as nothing. The fuel tanks on
the ship screen were already live: Q-44 (2026-12-01) put `ship.fuel` in the screen's rebuild key.
The review raised two, both dismissed: `pullOre` already skips a spurned piece for the player, and the
old single flag meant both slots were manual together, so reading it as both is faithful.
Play item P-58.

## Q-108 · Player bot, steps 1–5: mining like a player, and the earning loop · build
- state: done
- who: strong
- backlog: S-117
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- done: 2026-12-03

The J bot decides by a role in the minds file, sells in the service ring, clears a clogged entry and says
what it's doing on screen. Stops for the user to try.
strong: rewires how the bot decides, and adds to the user's minds file.
Built 2026-12-03 (strong lane). `sweep` and `grab` are two strategies on the Minds page. The review found
nothing. Headless, every run still ends on ammo or money, not on the bot's hands: see the plan. Play item P-57.

## Q-88 · Drone bay, steps 4–7: sold at home, Collect tweak, hull defaults, wingman · build
- state: done
- who: cheap
- backlog: S-105
- plan: docs/drone-bay-plan.md
- added: 2026-11-30
- after: Q-87
- done: 2026-12-03

cheap: data, one designer field, one tweak and text renames; the plan names the tests.
Built 2026-12-03 (cheap lane): the shop has a Drones header, and a collector bought there goes into
a drone bay with room (full) or the cargo grid like any item; a station’s shop lists hold drone
items, and the plain home sells the lot. Collect is Any loose ore / Targeted only, on the bay. A
hull’s bay can come with drones in it (the hull designer’s "Comes with drones"), full, for a new
ship, an AI ship, a hull switch and a bare hull. "Drone" for today’s bought ships is now "wingman"
everywhere a player reads it, the hull’s own name included. To try: P-56.

## Q-100 · Drive, step 2: the work owns the nose once in reach · build
- state: done
- who: cheap
- backlog: S-95
- plan: docs/drive-plan.md
- added: 2026-12-02
- done: 2026-12-03
- after: Q-99

cheap: well specified, three pilots and the tests the plan names.

## Q-103 · Mining lab: ships and weapons timed to a full hold · build
- state: done
- who: cheap
- backlog: S-28
- plan: docs/mining-lab-plan.md
- added: 2026-12-02
- done: 2026-12-03

One ship, its fit and asteroids, flown by the traffic AI: a background script and a table per fit.
Stops for the user to read the first table.
cheap: well specified, a script beside the other probes, no game code.
Built 2026-12-03 (cheap lane): `npm run lab` (`vite-node src/profile/lab-run.ts [minutes=30] [seeds=4]
[--only=<text>]`) flies each fit of `FITS` from empty to a full hold and prints one row a fit, best
o re a minute first; it appends the table to `docs/lab-log.md` with the date and commit. The first
full run is there: 20 fits, 4 seeds, 80 runs in 182 s. The racer and floater hold 7 (their own small
bay) so they fill in under a minute; the user's `floaterCopy` holds 47 on one small tank and 5 of its
8 runs ended low on fuel. No run came near the 30-minute limit. To try: P-54. `src/profile/lab.test.ts`
holds the rules (same fit and seed, same run twice; a short limit ends as time; a part with no mount
is named; every fit of a seed meets the same rocks).

## Q-79 · Docking, step 4: everyone docks the new way · build
- state: done
- who: strong
- backlog: S-100
- plan: docs/docking-plan.md
- added: 2026-11-30
- after: Q-78, Q-97, Q-75, Q-98
- done: 2026-12-02

strong: moves all traffic and lane haulers to pads, lines and berths, removes the box dock, touches the save format.

## Q-98 · Free-shape stations: interiors and collision follow the drawn outline · build
- state: done
- who: strong
- backlog: S-110
- plan: docs/free-shape-stations-plan.md
- added: 2026-12-02
- after: Q-78
- done: 2026-12-02

strong: new polygon collision for every station (ships, rocks, shots) and throat geometry; one slice, stops for the user to try.

## Q-99 · Drive, step 1: every pilot flies by its fitted thrusters · build
- state: done
- who: strong
- backlog: S-95
- plan: docs/drive-plan.md
- added: 2026-12-02
- done: 2026-12-02

strong: replaces the steering every AI pilot and the autopilot share, with judgement on the sticky pick; stops for the user to try.

## Q-66 · AI thrusters: one drive module over the fitted thrusters · spec
- state: done
- done: 2026-12-02
- who: pair
- backlog: S-95
- plan: docs/drive-plan.md
- added: 2026-11-30

Back to the designer lane on 2026-12-01, after a probe of a shipped-world lane hauler. The
symptoms in S-95 are one thing: the pilot's arithmetic is written for a hull with one unit of push
per role, and the hauler's four mains sum to eight times one (`thrustOf`). Measured over 420 s of
flying: main lit 0% of 48,000 moving ticks, tail-first 99% of the time, reverse lit while speeding
up 11,326 ticks, and 6,680 reverse on/off flips. Cause in `src/pilot.ts`: (1) `steer` picks its way
per tick, and picking "reverse" holds the nose 180° off the need, so the next tick picks reverse
again; (2) `braking` (617) assumes braking on the reverse part with a hard 0.3 s flip and never
weighs flipping to brake on the mains; (3) `turnTo`, `flipSeconds`, `turnTime`, `braking` and
`stoppingSpeed` leave out the push magnitudes `moveShip` applies — measured 1.75× on the hauler's
rotate mounts, 1.175× on the floater's.

The spec to write: a drive module over the fitted push set. Per-tick mix from the parallelogram of
thrust and strafe; a sticky orientation that lines the strongest push at the need; and the trip
profile — flip and brake on the mains, or brake on reverse now, from distance and closing speed.
Every pilot calls it, and `flightNose`, `coastNose`, `waysAlong`, `fastestWay` and `braking` fold
into it. The nose belongs to the work while it has some (a gun, a tractor cone), and the drive
moves the ship around that nose with what it has; with no work, the drive owns it (*decided*,
2026-12-02). Work starts once the target is a little inside the gun's or tool's reach, so the turn
is done when it can fire, and ends once out of it: the approach and a run away are the drive's
(*decided*, 2026-12-02). The collector (main plus two rotate) is the three-thruster case that must
still come out right.

Maybe the tests: chatter count, tail-first share, and spin gained per turning tick against the
hull's own physics.

## Q-78 · Docking, step 2: interiors in the designer · build
- state: done
- done: 2026-12-02
- who: strong
- backlog: S-100
- plan: docs/docking-plan.md
- added: 2026-11-30
- after: Q-97

strong: a designer editor across two save files. Stop after step 2 for the user to try.

## Q-76 · AI designer, step 3: out of view through the same rules · build
- state: done
- who: strong
- backlog: S-101
- plan: docs/ai-designer-plan.md
- added: 2026-11-30
- done: 2026-12-02
- after: Q-75

strong: changes how trip records decide (`Sim.startRecord`, `nextLeg`) and the far-side list.

## Q-44 · Credits and fuel level in the ship screen · build
- state: done
- done: 2026-12-01
- who: cheap
- backlog: S-76
- added: 2026-11-26

Minor. Show the player's credits and the fuel level (amount and capacity) in the ship screen (I),
in the same style as its other numbers.
cheap: a small UI addition with a clear outcome.

## Q-15 · Cargo bays: buying swaps the smallest, unloading starts at the top · build
- state: done
- done: 2026-12-01
- who: cheap
- after: Q-72
- backlog: S-44
- added: 2026-11-24

The decided spec is the S-44 text in BACKLOG.md: a bigger bay bought replaces the smallest, cargo
moves over, the old bay to the locker; ore nearest the entry sells first.
cheap: the spec is settled in S-44.
Built 2026-12-01 (cheap lane): a bay bought with every bay mount taken replaces the smallest fitted
bay it adds room over (`planSwap` in `src/sim.ts`), the cargo repacked into the bigger grid; the old
bay goes to the locker here, else into the new bay, else the buy is refused with the reason.
`whereBuyGoes` answers "swap" and the shop's line names what it replaces. Ore now sells nearest the
entry first, bay by bay (`nextOreOut`, and `entryDistance` in `src/grid.ts`). The double-full
refusal is kept but can't be reached with the shipped bay sizes (a bay one size up always has room
for the one it replaces). To try: P-48.

## Q-74 · Cargo bays, step 3: traffic packs in view · build
- state: done
- done: 2026-12-01
- who: strong
- after: Q-73, Q-75
- backlog: S-99
- plan: docs/cargo-bays-plan.md
- added: 2026-11-30

AI scoopers in view get loose blocks and pause to pack; out of view unchanged; a parity probe.
strong: in-view rules and a probe to judge.

## Q-87 · Drone bay, steps 1–3: a collector you can try · build
- state: done
- done: 2026-12-01
- who: strong
- backlog: S-105
- plan: docs/drone-bay-plan.md
- added: 2026-11-30

The drone bay and collector items, V launches and recalls, the collector throws ore at your ship,
refuels from your tanks above the reserve, auto-recall before docking and trips, saves, the dev
button Give drone bay. Stop after step 3 for the user to try.
strong: a new item type, a new pilot flying owned ships, and the save format.
Built 2026-12-01 (strong lane, worktree): drone bay and collector items, V, the collector's
throw, refuelling above the reserve, docking and courses waiting for drones, saves (version 28),
and the dev button Give drone bay. To try: P-46.

## Q-85 · Landing, steps 2–3: the landing site, haulers flying down, out of view · build
- state: done
- done: 2026-12-01
- who: strong
- backlog: S-104
- plan: docs/landing-plan.md
- added: 2026-11-30
- after: Q-84

The Moon port on the surface as a grounded station with a lit slab, its dock for lane haulers
only; lane haulers land nose up against the pull; records pay a measured landing cost.
strong: new pilot flight against the pull, world.json and designer fields, trip records.
Built 2026-12-01 (strong lane, worktree): the hauler was short of the Moon's pull (33 vs 150), so on the
user's call the site's lane haulers carry a new landing engine (power 5, 165). Commit names it; see the plan's as-built notes.

## Q-69 · Collision fits the hull's outline · build
- state: done
- done: 2026-12-01
- who: cheap
- backlog: S-98
- added: 2026-11-30

Find where a ship's collision size comes from and make it match the hull's drawn outline, for every
hull, not only the racer. A test: a big hull (the user's new hauler) collides where its outline is.
cheap: a bug with a measurable outcome.
Built 2026-12-01 (cheap lane, worktree): every physical collision used a fixed 12-unit circle;
now `hullReach` (fitting.ts) / `shipReach` (sim.ts) give the outline's edge in each direction, for
rocks, stations, ground, shots and towed rocks. Left on the circle: station interior walls, click
and targeting radii, line of fire, ore pickup.

## Q-81 · Computer, step 2: packages · build
- state: done
- done: 2026-12-01
- who: cheap
- backlog: S-102
- plan: docs/computer-plan.md
- added: 2026-11-30
- after: Q-80

Program packages at a discount, priced by what you don't own yet; the Targeting suite first.
cheap: well specified, the tests cover it.
Built 2026-12-01 (cheap lane, worktree): packages in `src/programs.ts`/`programs.json` (Targeting
suite, 20%), `packagePrice`/`buyPackage` in `src/sim.ts`, shop tiles, a Packages section in the designer.

## Q-14 · Face target faces any target, main or closest · build
- state: done
- done: 2026-12-01
- who: cheap
- backlog: S-43
- added: 2026-11-24

The decided spec is the S-43 text in BACKLOG.md: any target, a main/closest tweak (main by
default), no target no effect.
cheap: the spec is settled in S-43.
Built 2026-12-01 (cheap lane, worktree): `faceTargetOf` in `src/sim.ts` faces any Targetable; the
Faces tweak (Main target default, Closest target) is on Face target in `src/programs.json`.

## Q-83 · Wanted, steps 4–5: the fine, wanted runs from defenders · build
- state: done
- done: 2026-12-01
- who: cheap
- backlog: S-94
- plan: docs/wanted-plan.md
- added: 2026-11-30
- after: Q-82

A wanted ship pays a fine on docking or is turned out; wanted traffic fears defenders, not each other.
cheap: clear rules and tests; touches money and trip records but not the save format.
Built 2026-12-01: `wantedFine` (150) comes off a wanted ship's account into the dock's once its sale
there is done, the mark goes and the station says so; a traffic ship or drone that can't pay is
turned out after `wantedShelterSeconds` (20), the player never is; a trip record settles at the end
of a leg at a dock. The law is a danger only to a wanted ship that can pay, so the broke ones
don't run. Dev button "Fund nearest hauler". For the user to try: P-41.

## Q-75 · AI designer, steps 1–2: the engine, traffic as rules, the Minds page · build
- state: done
- done: 2026-12-01
- who: strong
- backlog: S-101
- plan: docs/ai-designer-plan.md
- added: 2026-11-30

strong: rewrites traffic's decision ladder in `DronePilot` and touches the save format.
Moved ahead of Q-74 (2026-12-01): the loose-block loop is unsettled, so Q-74 builds on these rules later. Stop after step 2 for the user to try.

## Q-97 · Docking, step 3: the service ring · build
- state: done
- done: 2026-12-01
- who: strong
- backlog: S-100
- plan: docs/docking-plan.md
- added: 2026-12-01
- after: Q-77, Q-72

The ore intake grown into one ring that also refuels, rearms and repairs on a slow pass, for the
player; built before step 2 (inbox I-5). Stop for the user to try.
strong: a new sale path through the ledger and the save format, and the dock services asking a new question.

## Q-96 · AI system, step 3: play, rate, open the seal · other
- state: done
- done: 2026-12-01
- who: pair
- after: Q-95
- backlog: S-77
- plan: docs/ai-system-plan.md
- added: 2026-11-30

After the user has played blind: their play note, then open the sealed design together, compare
forecast and rating, write docs/ai-systems/log.md, decide what's next.
pair: needs the user's play and verdict.

## Q-84 · Landing, step 1: ground you can rest on · build
- state: done
- done: 2026-12-01
- who: cheap
- backlog: S-104
- plan: docs/landing-plan.md
- added: 2026-11-30

Friction and rest on `damage` surfaces, the Moon becomes ground, the dev button Above the Moon.
Stop for the user to try.
cheap: one function in the sim, three tuning lines, the tests named in the plan cover it.

## Q-80 · Computer, step 1: CPU and RAM, the computers, the program screen · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-102
- plan: docs/computer-plan.md
- added: 2026-11-30

Slots become CPU and RAM budgets, two new computers, programs get costs, a program screen on K.
strong: touches fitting, the AI ships, the shop, the designer and a new screen. Stop after step 1 for the user to try.

## Q-73 · Cargo bays, step 2: loose blocks for the player · build
- state: done
- done: 2026-11-30
- who: strong
- after: Q-72
- backlog: S-99
- plan: docs/cargo-bays-plan.md
- added: 2026-11-30

Scooped items tumble as blocks, the entry clogs, click to place; the bay room is physical for the player.
strong: new physics, feel-driven, and the save format again.

## Q-77 · Docking, step 1: the player flies in · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-100
- plan: docs/docking-plan.md
- added: 2026-11-30

Interior frame part, rooms, beam, pads, launch tube, for the player only; traffic keeps the old box.
strong: new station collision, docking state on the ship and the save format. Stop after step 1 for the user to try.

## Q-90 · Wingman fits, steps 4–5: the hull swap and saves · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-107
- plan: docs/wingman-fits-plan.md
- added: 2026-11-30
- after: Q-89

strong: hull orders handed to an AI ship, workshop timing and the save format.

## Q-92 · Fuel, step 4.5–4.6: records answer calls, the census · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-13
- plan: docs/fuel-plan.md
- added: 2026-11-30
- after: Q-91

strong: wakes trip records into flown ships, in the records code.

## Q-72 · Cargo bays, step 1: several bays · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-99
- plan: docs/cargo-bays-plan.md
- added: 2026-11-30

One grid per bay mount, the hauler gets a second bay, the ship screen shows each bay, save version 23.
strong: reaches every bay reader and the save format.

## Q-89 · Wingman fits, steps 1–3: goals, job from the parts, the Wingmen list · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-107
- plan: docs/wingman-fits-plan.md
- added: 2026-11-30

Each wingman gets a goal fit (Copy my fit / Its own list) set at a dock and taken at its next dock;
its wishlist becomes what's missing; a clamp plus Tow control makes it a tow ship. Dev buttons
Wingmen rich and Wingmen dock now. Stop after step 3 for the user to try.
strong: changes the traffic pilot's buying and tow rules, plus a new dock-screen section.

## Q-95 · AI system, steps 1–2: play a saved layout, the brief, the first sealed design · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-77
- plan: docs/ai-system-plan.md
- added: 2026-11-30

A `?dev&layout=<name>` switch with its own save slots, then a fresh agent follows the brief and
designs, seals and builds the first system. Its reply names only the system and how to play it.
strong: the design is the test, and it may add code anywhere behind the layout.

## Q-91 · Fuel, step 4.1–4.4: running dry in view, the call, transfer, rescue · build
- state: done
- done: 2026-11-30
- who: strong
- backlog: S-13
- plan: docs/fuel-plan.md
- added: 2026-11-30

A ship with an empty tank calls for help (ring, radio, HUD); ships trade fuel at under 10% / over
50%; the nearest traffic, wingman or lane hauler over 80% comes if the trip costs under 10%. Dev
buttons Empty my tank and Strand a miner. Stop after 4.4 for the user to try.
strong: a new rescue behaviour in two pilots, ship-to-ship transfer and the save format.

## Q-93 · Designer defaults: the turret's gun, default programs on a hull change · build
- state: done
- done: 2026-11-30
- who: cheap
- backlog: S-75
- plan: docs/designer-defaults-plan.md
- added: 2026-11-30

`Mount.defaultInside` (a turret's gun, later a bay's drones) with the designer's Comes with select
and preview; changing hull gives you its default programs and loads them into free slots.
cheap: two small, well specified changes; the plan names every test.

## Q-94 · Road to a fun system designed by AI or procedure · spec
- state: done
- done: 2026-11-30
- plan: docs/ai-system-plan.md
- backlog: S-77
- added: 2026-11-30

## Q-43 · Designer defaults reach the ship: turret guns and default programs · spec
- state: done
- done: 2026-11-30
- plan: docs/designer-defaults-plan.md
- who: pair
- backlog: S-75
- added: 2026-11-26

Minor. Let a turret mount take a gun as its default part in the hull designer, and load the hull's
Default programs into the computer (as far as it has slots) when the hull is bought at a station or
switched to from the tab menu. Find where a new hull's default parts are fitted and do the programs
the same way, in both paths; a test for each path.
pair: the spec decides where a turret's gun default lives (the turret mount's own field, or an
entry for the gun mount a turret brings) and how both paths load the hull's Default programs.
Found while orienting: `hullDefaults()`/`newFitting()` in `src/fitting.ts` already install
`hullInfo(model).programs`, and both switch paths go through `planHull` → `Sim.changeHull`
(`src/sim.ts`), which keeps `programs: []`; `buyHull` and the tab menu's `devChangeHull` are the
two callers.

Also (I-30, 2026-11-30): the designer previews the turret with that gun in it.

## Q-86 · Fuel and cargo tradeoffs, drone upgrades · spec
- state: done
- done: 2026-11-30
- plan: docs/wingman-fits-plan.md
- backlog: S-13
- added: 2026-11-30

## Q-82 · Wanted, steps 1–3: defenders hold on, friendly fire · build
- state: done
- done: 2026-11-30
- who: cheap
- backlog: S-94
- plan: docs/wanted-plan.md
- added: 2026-11-30

Tests that show the causes first, then fighters keep a target out of the cone and traffic holds
fire with a ship in the way (switch in Tab). Stop after step 3 for the user to try.
cheap: well specified pilot changes, the tests named in the plan cover them.

Built 2026-11-30: the three tests in `src/pilot.test.ts` failed on the old code first (a defender
let go of a hauler crossing its nose, wanted fled wanted, and 123 shots hit a hauler in the line)
and pass now. `FighterPilot.chooseTarget` keeps a target in view but out of the cone for
`keepTargetSeconds` (4, a slider); `Sim.lineOfFireClear` holds traffic's and drones' guns when a
ship is in the line out to the rock's far side, behind `holdFireForShips` (a switch);
`threatens` no longer calls a wanted ship a danger to another wanted one (step 5's first half,
needed by step 1's test). Dev tool: "Mark nearest hauler wanted" in Tab's "Pirate and defender"
group (`Sim.devMarkWanted`). Stops for the user to try: P-28.

## Q-65 · Pirates and defenders: chase, wear-off, shelter, friendly fire · spec
- state: done
- done: 2026-11-30
- who: pair
- backlog: S-94
- added: 2026-11-30

One plan for inbox notes I-17 to I-21, from play on 2026-11-30. The open calls are in S-94.
pair: how the pirate mark ends is the user's call.
Specced 2026-11-30 as `docs/wanted-plan.md`: fine at the dock, wanted runs from defenders,
defenders hold their target, traffic holds fire with a ship in the way. Builds are Q-82, Q-83.

## Q-13 · Small fixes: fitting by mounts, news links, traffic beams, tank art · build
- state: done
- done: 2026-11-30
- who: cheap
- backlog: S-45
- added: 2026-11-24

Four independent fixes; the decided spec is the S-45 text in BACKLOG.md, and all four are built
(the fourth, tank art, settled by S-60). Built 2026-11-30: the board's lines moved to
`src/newsBoard.ts`, each carrying where its click points the destination (ore to its field, a price
to the base that has it, "here" staying words), with four tests; and in `render.ts` every ship that
pulls ore draws its beam lines, the faint full-range cone still the player's own. The drawn beam is
for a look: P-27.

## Q-71 · Docking redesign · spec
- state: done
- done: 2026-11-30
- who: pair
- backlog: S-100
- plan: docs/docking-plan.md
- added: 2026-11-30

Plan a full redesign of docking; the floor is that the old hauler docks again.
pair: how docking should feel is the user's call.

## Q-70 · Several cargo bays, and the old hauler's bays · spec
- state: done
- done: 2026-11-30
- who: pair
- backlog: S-99
- plan: docs/cargo-bays-plan.md
- added: 2026-11-30

Plan how a ship holds more than one cargo bay, and bring back the old hauler's bays. Q-15 waits on
it, since its "buying swaps the smallest" assumes the bay model this settles.
pair: the bay model is the user's call.

Specced 2026-11-30: separate bays (hauler only), then loose blocks that clog the entry, then traffic packing in view. Builds are Q-72, Q-73, Q-74.

## Q-12 · Clouds, step 2: dampening, nanites and the arc · build
- state: done
- done: 2026-11-30
- who: cheap
- backlog: S-42
- plan: docs/clouds-plan.md
- added: 2026-11-24

The effect machinery, a gap that turns with the cloud, dampening as the penalty and nanites as the
gift. Ships fly straight through. Waits on the user flying step 1 (Q-11).
cheap: precise plan; step 1 is played.

Built 2026-11-30: `cloudEffects` in `src/clouds.ts` (each effect is its strength times the density
times the cloud's strength there, stacked and capped at 1), the arc in degrees from 1 to 360 in the
shape and in the drawing, dampening as a bleed of the speed past `cloudSpeed` plus more fuel,
nanites mending the hull then worn modules for nothing, the designer's density, arc and effects
panel with a wedge on its map, and the effect line in the dev HUD. Stops for the user to try:
P-26, passed 2026-11-30.

## Q-62 · Full test run ends on a vitest worker timeout · other
- state: done
- done: 2026-11-30
- who: cheap
- backlog: S-92
- added: 2026-11-29

Make `npm test` exit 0: every test passes, but the run ends on `[vitest-worker]: Timeout calling
"onTaskUpdate"`, on clean HEAD too. Steps to try and done-when are in S-92. Top of the queue: until
it's fixed no build can pass the full check as AGENTS.md writes it.
cheap: config and measuring, no game code.

Built 2026-11-30: a long test blocks the worker's event loop, so vitest's 60 s reply deadline runs
out before the worker reads the reply. Measured: one test alone taking 76 s reproduced it with
nothing else running, so no pool or worker count could have helped, and vitest exposes no knob for
that deadline. The `run` helpers are async now and hand the loop a turn every 300 sim ticks, through
`breathe` and `breatheNow` in `src/testing.ts`, in all 16 test files that had one; the per-file
`afterEach` yields became `afterEach(breathe)`. Three full runs in a row exit 0 with all 1,248 tests
in them; the slowest test went from 152 s to 99 s and the run from 304 s to 251–259 s.

## Q-55 · Ammo, steps 5–6: no ammo at the dock, and out of view · build
- state: done
- done: 2026-11-29
- who: strong
- after: Q-54, Q-64
- backlog: S-80
- plan: docs/ammo-plan.md
- added: 2026-11-27

Slice 2: a miner that gets no ammo takes another job, else moves home for good, else waits;
drones and defenders wait. Trip records are charged rounds and restock at their dock visit.
strong: changes traffic's decisions and the out-of-view records.

## Q-61 · Blueprints for programs and hulls, step 2: programs · build
- state: done
- done: 2026-11-29
- who: strong
- backlog: S-65
- plan: docs/blueprints-plan.md
- added: 2026-11-29
- after: Q-32

Program blueprint items, the station list as starting items, the tier rule gone, old flags migrated.
strong: migrates saved program flags to items.

## Q-64 · Gun box: a box in each gun, reloading, Gun 2 consumes · build
- state: done
- who: strong
- backlog: S-93
- plan: docs/gun-box-plan.md
- added: 2026-11-29
- done: 2026-11-29

Each consuming gun holds one box and reloads from the bay after a pause; Gun 2 uses the same box;
Keep ammo boxes counts the bay only (default 2); save version 21. One slice, then a play item.
strong: changes the ammo model, the save format and what traffic and records read.

## Q-63 · Ammo: Gun 2 consumes, and a box in each gun · spec
- state: done
- done: 2026-11-29
- who: strong
- backlog: S-93
- plan: docs/gun-box-plan.md
- added: 2026-11-29

From inbox I-1 (P-16). The gun's own box is so a full hold of ore doesn't mean emptying the ammo:
the user caught themselves shooting just to pick up a last ore. Spec before Q-55, which builds
no-ammo-at-the-dock and out-of-view ammo on top of this.
strong: changes the ammo model that traffic, fighters and records all read.

## Q-58 · Lanes and prices, steps 4–6: traders, out of view, the flow log · build
- state: done
- done: 2026-11-29
- who: strong
- after: Q-57
- backlog: S-81
- plan: docs/lanes-prices-plan.md
- added: 2026-11-27

Slice 2: traffic trades by earnings and news, boards post goods prices, miners pick where to sell,
lane trip records, the no-player flow log and a warm start with lanes in motion.
strong: traffic decisions, out-of-view records and the news format.

## Q-20 · Damage levels · build
- state: done
- done: 2026-11-29
- who: cheap
- backlog: S-50
- plan: docs/damage-levels-plan.md
- added: 2026-11-24

Stands alone. Step 1 (thresholds, looks, weaker thruster) stops for the user to try.
cheap: stands alone and the plan is precise.

## Q-10 · Faces: familiarity · build
- state: done
- done: 2026-11-29
- who: strong
- backlog: S-41
- plan: docs/chatter-faces-plan.md
- added: 2026-11-23

Step 2 of the plan: meetings, the stranger to regular to friend levels, saved with the game, and the
two tweaks. Regular and friend lines go into the two packs in `src/voices.json`. Bump
`SAVE_VERSION`.
strong: changes the save format (bumps SAVE_VERSION).

## Q-19 · AI hulls: templates and spawn points · build
- state: done
- who: strong
- backlog: S-49
- plan: docs/ai-hulls-plan.md
- added: 2026-11-24
- done: 2026-11-29

Step 1 (templates and a spawn point) stops for the user to try. Waits on Q-17.
strong: wide: templates, spawning, and part ids moving from code to data.

## Q-32 · Blueprints for programs and hulls, step 1: hulls · build
- state: done
- who: strong
- backlog: S-65
- plan: docs/blueprints-plan.md
- added: 2026-11-25
- done: 2026-11-29
- after: Q-53

Plan rewritten 2026-11-29 to the item model. Hull blueprint items, one `wanted` list, 1.5× default
price with a hull-page field. Stops for the user to fund a hull. Bumps `SAVE_VERSION`.
strong: changes the save format (bumps SAVE_VERSION).

## Q-60 · Nothing vanishes in view, step 2: the in-view check on every rule · build
- state: done
- who: strong
- after: Q-30
- backlog: S-64
- plan: docs/in-view-plan.md
- added: 2026-11-28
- done: 2026-11-29

The reach check on each sleep, record and forget rule in the plan's table, and `farside.ts`'s
list to match. Waits on the user trying step 1 (P-9): what they still see vanish may change it.
strong: touches every out-of-view rule at once; parity must hold.

## Q-54 · Ammo, steps 1–4: measure, the box, Gun 1 consumes, the bay's settings and the factory · build
- state: done
- who: strong
- after: Q-53
- backlog: S-80
- plan: docs/ammo-plan.md
- added: 2026-11-27
- done: 2026-11-28

Slice 1: a probe sets rounds per box, ammo boxes with charges in the bay, Gun 1 draws a round a
shot and stops when dry (click, "Out of ammo", grey icon), Sell ore and Keep ammo boxes on the
bay, the dock restocks, the ammo factory on Planet base and Ringside. Stops for the user to try.
strong: touches firing for every pilot, the dock services and the save format.

## Q-57 · Lanes and prices, steps 1–3: prices from stock, lanes, lane haulers · build
- state: done
- who: strong
- after: Q-53, Q-23
- backlog: S-81
- plan: docs/lanes-prices-plan.md
- added: 2026-11-27
- done: 2026-11-28

Slice 1: goods quotes from stock on Q-23's price function, lanes drawn in the system designer,
lane haulers on their own account trading by margin and waiting when nothing pays; B1's stand-in
route removed. Stops for the user to watch the network.
strong: replaces the hauler system, touches prices, the designer and the save format.

## Q-23 · Pricing: one price function, then the new rules · build
- state: done
- who: strong
- backlog: S-55
- plan: docs/pricing-plan.md
- added: 2026-11-25
- done: 2026-11-28
- after: Q-49

Spec C (`docs/lanes-prices-plan.md`) is written and needs no rewrite here: this builds as planned,
and spec C's step 1 (Q-57) then adds stock to goods prices inside `price()`.
Step 1 moves every price into `price()` with no change in play and stops for a check; step 2
brings the 60% buy share, frame-plus-parts hulls and the contracts, then stops for the user to try.
strong: moves every price into one function.

## Q-56 · Fuel step 3, part 3.3: out of view · build
- state: done
- who: strong
- after: Q-7
- backlog: S-13
- plan: docs/fuel-plan.md
- added: 2026-11-27
- done: 2026-11-28

Trip records refuel from the station's real stock at their dock visit and leave by the same line.
strong: the out-of-view records and farside table.

## Q-7 · Fuel step 3, parts 3.1–3.2: real station stock, and traffic leaving · build
- state: done
- who: strong
- after: Q-53
- backlog: S-13
- plan: docs/fuel-plan.md
- added: 2026-11-23
- done: 2026-11-28

Step 3 rewritten 2026-11-27 on top of spec B1: stations sell fuel only from real stock the
stand-in hauler brings from the moon port; the station's tank shows its fill; each miner leaves
for good when the stock falls below its own line (10–25%), with chatter shared with the ammo plan.
Stops for the user to try.
strong: touches refuelling, traffic's homes, chatter and the save format.

## Q-53 · Recipes and factories, steps 3–6: blueprint items, holes, the hub gone · build
- state: done
- who: strong
- after: Q-52
- backlog: S-79
- plan: docs/recipes-factories-plan.md
- added: 2026-11-27
- done: 2026-11-28

Slice 2: blueprints as items, the moon port hole, the hub removed with the stand-in hauler route to
the nearest ore factory, blocks as items. Watch starving on the dev cards; don't fix it.
strong: removes the hub and rewires haulers, blueprints and the save format.

## Q-52 · Recipes and factories, steps 1–2: recipe shape, factory part, super factory · build
- state: done
- who: strong
- after: Q-51
- backlog: S-79
- plan: docs/recipes-factories-plan.md
- added: 2026-11-27
- done: 2026-11-28

Slice 1: recipes get time and conditions, a factory part with working/waiting state, each station's
workshop builds bought modules and hulls behind a short progress bar, dev cards on the chart. Stops
for the user to try the build times.
strong: sits on spec A's parts, changes buying and the save format.

## Q-30 · Nothing vanishes in view, step 1: the camera is the viewer · build
- state: done
- done: 2026-11-28
- who: strong
- backlog: S-64
- plan: docs/in-view-plan.md
- added: 2026-11-25

Rests on a guess about where it was seen: step 1 (the camera as the viewer) stops for the user
to try.
strong: rests on a guess about where things are seen, so the ground is unclear.

## Q-39 · Face cast, step 1: the pool and the roll page · build
- state: done
- done: 2026-11-28
- who: strong
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-26

Stops for the user to roll and keep faces on the dev page (F under `?dev`).
strong: rests on a guess (that parts knowing their moods roll faces worth keeping); design by eye.

## Q-51 · Station frames: place and body, capabilities as parts, owners, construction · build
- state: done
- done: 2026-11-28
- who: strong
- backlog: S-78
- plan: docs/station-frames-plan.md
- added: 2026-11-27

All four steps, each playing the same and committed on its own: the station, pirate base and
deposit as frames (converted exactly, looks-the-same test), every capability a part, owner and
account, then the deposit's construction made generic. Bumps `SAVE_VERSION` to 12. No stop; the
Try it is one look at the end.
strong: wide refactor of the sim's station code and the save format.

## Q-42 · Auto targeting: keep one pick inside its Max range · build
- state: done
- who: cheap
- after: Q-31
- backlog: S-63
- plan: docs/auto-targeting-plan.md
- added: 2026-11-26
- done: 2026-11-27

Q-31's step leaves the queue alone while anything at all is picked, so a ship floating slowly keeps a
rock behind it and never takes a fresh one. Decided 2026-11-26: the gate is the program's own Max
range instead — pick again while nothing picked is inside it, pushed to the tail, never moving the
head — so the program stays blind to what reads the queue (guns now, a tractor or a scan later).
Never gate it on a consumer's reach. The plan's Built section and the try-it lines say 300 now, since
600 is past a turret. One condition in `Sim.autoTarget`, one line in `Sim.autoTargetPick`, and tests
for both halves: adds while nothing picked is in range, adds nothing while one is, and the head is
never replaced.
cheap: one rule, on top of Q-31's step; the plan names it.

Built 2026-11-27: `Sim.pickedInReach` is the gate, the pick goes on the tail, and the three tests
the entry asked for are in `src/targeting.test.ts`.

## Q-59 · Live shapes, slice 2: state lights and spinning shapes · build
- state: done
- who: strong
- backlog: S-72, S-73
- plan: docs/live-shapes-plan.md
- added: 2026-11-27
- done: 2026-11-27

The plan's second slice: shapes driven by the ship's state (throttle, approach, running low on a
named item, firing), a part's light reading its own mount, spin with a pivot that is steady or
driven and eases, an ArtState snapshot so stations can use it later, and the designer's Driven by,
Spin and State controls. Tools only: no lights on any hull.
strong: touches the sim (a shot record), the renderer and the art's drawing contract, with
state kept across frames.

## Q-46 · Live shapes, slice 2: state lights and spinning shapes · spec
- state: done
- who: pair
- backlog: S-72, S-73
- plan: docs/live-shapes-plan.md
- added: 2026-11-26
- done: 2026-11-27

Slice 1 (Q-38) is played and passed. Spec the next slice: lights driven by the ship's state
(throttle, turning, firing, low fuel, damage, a docking light on approach), using the same "how lit"
amount as colour change and glow; and shapes that spin with a speed and pivot on the same art clock
and per-ship phase.
pair: design choices on which states and how they show.

## Q-49 · Materials flow, spec C: lanes, prices and watching · spec
- state: done
- who: pair
- backlog: S-81
- plan: docs/lanes-prices-plan.md
- added: 2026-11-27
- done: 2026-11-27

Roadmap steps 6–8: trade lanes drawn in the system designer and run by haulers, prices from stock
and wants (rewrites Q-23), stock bars and lane lines on the dev map, a no-player run logging stocks
over hours. Starving stations are measured, not fixed.
pair: design calls on lanes and prices.

## Q-50 · Materials flow, spec B2: ammo · spec
- state: done
- who: pair
- backlog: S-80
- plan: docs/ammo-plan.md
- added: 2026-11-27
- done: 2026-11-27

Roadmap step 5: the ammo item, gun 1 naming its ammo, where the ship keeps it, running out. The
consuming half generalises fuel ("a part consumes an item from where its entity stores it") and
doesn't touch stations, so it can be specced before spec A; only making ammo needs B1 (Q-48).
pair: the ammo rules are design calls.

## Q-48 · Materials flow, spec B1: recipes, factories and holes · spec
- state: done
- done: 2026-11-27
- backlog: S-79
- plan: docs/recipes-factories-plan.md
- added: 2026-11-27

## Q-47 · Materials flow, spec A: framework and station frames · spec
- state: done
- done: 2026-11-27
- backlog: S-78
- plan: docs/station-frames-plan.md
- added: 2026-11-27

## Q-31 · Auto targeting · build
- state: done
- who: cheap
- backlog: S-63
- plan: docs/auto-targeting-plan.md
- added: 2026-11-25
- done: 2026-11-26

Step 2 stops for the user to try idle mining with it.
cheap: precise plan on top of targeting that is already built.

## Q-8 · Faces: the combining pool · spec
- state: done
- done: 2026-11-26
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-23

## Q-38 · Live shapes: colour change and glow · build
- state: done
- who: cheap
- backlog: S-71
- plan: docs/live-shapes-plan.md
- after: Q-36
- added: 2026-11-26
- done: 2026-11-26

One build, no stop: blink and glow on any shape, a phase per ship, the glow's cost measured, then
the designer's fields. Tools only: no lights put on any hull.
cheap: precise plan on top of the shape code Q-36 built; the tests pin the timing rules.

## Q-37 · Live shapes: colour change and glow · spec
- state: done
- done: 2026-11-26
- backlog: S-71
- plan: docs/live-shapes-plan.md
- added: 2026-11-26

## Q-36 · Hull designer shapes: new kinds, gradients, default shade, code art to the file · build
- state: done
- done: 2026-11-26
- who: cheap
- backlog: S-57
- plan: docs/hull-shapes-plan.md
- added: 2026-11-26

One build, no stop: the shape kinds and fade, the editor's handles, part colours, then the cockpit
and tractor art moved into the file with a looks-the-same test.
cheap: precise plan, and the old drawing kept as a test fixture catches any drift.

## Q-24 · Hull designer: ellipse and arc shapes, a default decal · spec
- state: done
- done: 2026-11-26
- backlog: S-57
- plan: docs/hull-shapes-plan.md
- added: 2026-11-25

## Q-11 · Clouds, step 1: clouds you can see · build
- state: done
- done: 2026-11-26
- backlog: S-42
- plan: docs/clouds-plan.md
- added: 2026-11-24

A new place kind: a turned ellipse with a ring and falloff, two looks (gas, dust) on a back or
front layer. Visuals only, no effects, no AI. Stops for the user to fly through one. Step 1 is
built (`cf39eea`): this waits on their try, so it isn't work for an agent.

## Q-6 · Route: the ring round the station, then look ahead · build
- state: done
- done: 2026-11-26
- plan: docs/look-ahead-plan.md
- added: 2026-11-23

Two separate numbers in `ShipPilot.routeAround`, both measured by `npm run dockchase`. Ring first.
Nothing built yet.

## Q-29 · Click move: the faster way, thrust while turning, top speed · build
- state: done
- backlog: S-59
- plan: docs/click-move-thrust-plan.md
- added: 2026-11-25
- done: 2026-11-26

Step 1 (the top speed tweak) stops for the user to try; step 3 stops again.

## Q-28 · Dev tools: tab menu programs, hull switch, fit anywhere, hull names · build
- state: done
- done: 2026-11-25
- backlog: S-62
- plan: docs/dev-tools-plan.md
- added: 2026-11-25

Tools for testing, not for players. Stands alone. Built 2026-11-25: a program picker and a hull
switch in the Parts group, a "Fit anywhere" switch, and a hull's own name in the designer.

## Q-35 · Chatter faces swing to the music · build
- state: done
- done: 2026-11-25
- backlog: S-68
- plan: docs/chatter-faces-sway-plan.md
- added: 2026-11-25

## Q-34 · Chatter faces swing to the music · spec
- state: done
- done: 2026-11-25
- backlog: S-68
- plan: docs/chatter-faces-sway-plan.md
- added: 2026-11-25

## Q-27 · Many mounts: every turret and tractor counts · build
- state: done
- done: 2026-11-25
- backlog: S-58
- plan: docs/many-mounts-plan.md
- added: 2026-11-25

Turrets first, then tractors. Bumps `SAVE_VERSION`. Built 2026-11-25: each turret has its own gun
mount and angle, each tractor its own cone, and `SAVE_VERSION` is 11.

## Q-26 · Ship art fixes: tank drain, part art everywhere, hull tint · build
- state: done
- done: 2026-11-25
- backlog: S-60
- plan: docs/ship-art-fixes-plan.md
- added: 2026-11-25

Three small fixes, one commit each. The second makes the tank item of Q-13 a designer setting.
Built 2026-11-25.

## Q-25 · Dock shop fixes: shift-click sells, programs ignore parts, your credits · build
- state: done
- done: 2026-11-25
- backlog: S-61
- plan: docs/dock-shop-fixes-plan.md
- added: 2026-11-25

Three small fixes, one commit each. Stands alone. Built 2026-11-25.

## Q-33 · Music: funk under the work · build
- state: done
- done: 2026-11-25
- backlog: S-66
- plan: docs/music-plan.md
- added: 2026-11-25

Both steps built 2026-11-25 (step 1 tried), with four Kevin MacLeod tracks. Docked, the track is
held and picks up on undocking (the user's call after the first try). Later: S-67, S-68, S-69.

## Q-18 · Hull buying · build
- state: done
- done: 2026-11-25
- backlog: S-48
- plan: docs/hull-buying-plan.md
- added: 2026-11-24

Station sell lists, then buying with trade-in. Built and tried 2026-11-25; the fixes from the try
are in 58936d4, the rest went to Q-24, S-56 and the pricing plan (Q-23).

## Q-17 · Hulls as data, and the shape editor · build
- state: done
- done: 2026-11-24
- backlog: S-47
- plan: docs/hull-drawing-plan.md
- added: 2026-11-24

Shapes into src/hulls.json, a model becomes a name, then the editor. Today's hulls must look the
same. Waits on Q-16.

## Q-16 · Designer comforts · build
- state: done
- done: 2026-11-24
- backlog: S-46
- plan: docs/designer-comforts-plan.md
- added: 2026-11-24

Editor only: deselect, wheel zoom, undo, layer toggles, the multi-select, part art, the turret circle.
Stands alone; the drawing plan leans on its undo and layers.

## Q-22 · Clamp tow, slice 2, steps 3–4: tow traffic and blocks · build
- state: done
- done: 2026-11-24
- plan: docs/clamp-tow-plan.md
- added: 2026-11-24

A few traffic floaters turn tow ships (whole rocks home, block jobs first); the deposit and its
turrets get built from blocks carried to the site, for a deposit and pay. Q-21 is played and
done, so the autopilot it flies with is settled.

## Q-21 · Clamp tow, slice 2, step 2: safe towing program · build
- state: done
- done: 2026-11-24
- plan: docs/clamp-tow-plan.md
- added: 2026-11-24

The `towControl` program: the autopilot keeps a towed rock under the safe bump speed, routes
round with room for it, and delivers it to the refinery pad. Played and approved.

## Q-5 · Clamp tow, first slice · build
- state: done
- done: 2026-11-24
- plan: docs/clamp-tow-plan.md

## Q-4 · Fuel step 2b: tanks as modules · build
- state: done
- done: 2026-11-23
- backlog: S-13
- plan: docs/fuel-plan.md

## Q-2 · Fuel step 2: tune · other
- state: done
- done: 2026-11-23
- backlog: S-13
- plan: docs/fuel-plan.md

## Q-3 · Fuel step 2: review · other
- state: done
- done: 2026-11-23
- backlog: S-13
- plan: docs/fuel-plan.md

## Q-1 · Fuel step 2: test and commit · test
- state: done
- done: 2026-11-23
- backlog: S-13
- plan: docs/fuel-plan.md
