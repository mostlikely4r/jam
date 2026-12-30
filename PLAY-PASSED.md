# Play passed

<!-- vibeview play-passed v1. Passed items moved out of PLAY.md, newest first. Format: see vibeview/FORMAT.md -->

## Passed

## P-91 · Working look: pods on the hauler, a gun kick and a warm nozzle
- from: Q-137
- plan: docs/working-look-plan.md
- added: 2026-12-24
- demo: working-look
- passed: 2026-12-24

`npm run dev`, open with `?dev`, dock at the Station, press **Hauler here** in the dev panel. Watch the pods go on
and off, then follow it to its next stop. Can you tell what it carries? Then fire your gun and look for the kick,
and burn to see the nozzle warm.

## P-85 · Flammable: a shot lights a ragged front of flame
- from: Q-133
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-10
- passed: 2026-12-24

1. `npm run dev` with `?dev`. In the dev panel (Tab), under Clouds, pick **flammable** and press **Cloud here**.
2. Fire at a rock (or at nothing): sooner or later a shot catches, with a whump, and a ragged ring of flame runs
   out from you. The HUD says `Burning!` while you're in its band.
3. Punch through it to the burned-out side, or outrun it on full burn.
4. Lure a pirate in and let it shoot. Watch the miners: they no longer pick rocks under the cloud.
5. Does the front read as fire, and as something you can cross? Is 120 a second and a 300 band the right danger?

## P-87 · Charts for sale at stations
- from: Q-130
- plan: docs/uncharted-plan.md
- added: 2026-12-11
- passed: 2026-12-24

1. With **Forget the chart** pressed (dev panel, Tab, with `?dev`) and the System chart fitted, dock at the home
   Station. A Charts section offers a few things, from 1 to about 160 credits.
2. Buy one and open the chart: it's there. Press **Buy all**.
3. Ride or fly to the Planet base, dock, and see a different, pricier list.
4. In the designer (O), turn on **Chart bubbles**, widen the home Station's bubble, and see its list grow. Set a
   field to not sold, and it's gone from every list.
5. Do the prices feel right? Is what a station knows too little, or too much?

## P-86 · Clouds on the chart: found once seen, drawn where they are now
- from: Q-126
- plan: docs/clouds-plan.md
- added: 2026-12-11
- passed: 2026-12-24

1. Start a new game, open the chart (C) and look for clouds before flying anywhere: none.
2. Fly until a cloud's edge is on screen, then open the chart. It's there, in its colour, with any gap where the
   wall's gap is now.
3. Speed time up with the chart open and watch a turning wall's gap come round.

## P-88 · Lit hulls and rocks
- from: Q-136
- plan: docs/working-look-plan.md
- added: 2026-12-23
- demo: lit-hulls
- passed: 2026-12-24

`npm run dev`, open with `?dev`, fly the Floater to a rock. Tab, tick **Lit hulls and rocks**. Turn on
the spot: the bright edge should stay on the star's side while the ship turns under it. Look at the
plain rocks: cut stone, or still an umbrella? Tick it off and on a few times. Do you want it on for good?

## P-89 · Real flames, puffs and trails
- from: Q-141
- plan: docs/real-flames-plan.md
- added: 2026-12-23
- demo: real-flames
- passed: 2026-12-24

`npm run dev`, open with `?dev`, press Tab and tick **Real flames, puffs and trails**.

1. Fly the Racer: burn, let go, burn again. The line should have a gap where you coasted.
2. Turn a quarter and stop. A puff on one side, quiet, then one on the other. Does it feel like a small
   nozzle doing work?
3. Press **Hauler here** and watch it leave. Does it feel heavier than you?
4. Slide **Trails last** to 0, then to 15. Which would you keep?
5. Mine for ten minutes with it on. If you want to turn it off, that is the answer.

## P-90 · Demo reel: judge play items at a glance
- from: Q-144
- plan: docs/demo-reel-plan.md
- added: 2026-12-24
- passed: 2026-12-24

`npm run dev`, open `http://localhost:5173/?dev&reel` on your second screen and work on something else. When you
glance over, can you tell in a few seconds what you're looking at? Pass or comment on one, and see it leave the reel.
(vibeview must be running for Pass and Comment; Undo shows for 10 s after a Pass.)

## P-83 · The autopilot knows only the chart, and the question marks
- from: Q-129
- plan: docs/uncharted-plan.md
- added: 2026-12-10
- passed: 2026-12-10

1. `npm run dev` with `?dev`. In the dev panel (Tab), under Chart, press **Forget the chart**.
2. Open the chart (C): the star is there. Fly toward the Planet and watch question marks appear as found things
   show their partial orbits.
3. Set an autopilot course across a **?**: the panel warns, and the ship says "Uncharted ahead".
4. Let it fly. When the hidden body is found, the course swerves round it.
5. Is the warning a tension, or a nag? Is the swerve in time? Bodies are now found at 4× their keep-out reach
   (`bodyFeel`, in the tuning panel), not the plan's 1.5, which crashed a fast ship: does that find them too early?

## P-84 · Frozen: cold guns fumble, cold thrusters lag
- from: Q-132
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-10
- passed: 2026-12-10

1. `npm run dev` with `?dev`. In the dev panel (Tab), under Clouds, pick **frozen** and press **Cloud here**.
2. Coast for twenty seconds: frost creeps over your guns and thrusters, and the HUD says `Frozen N%`.
3. Burn: the ship answers sluggishly at first, then comes up as the engines warm.
4. Fire at a rock: a couple of dry puffs of frost, then shots.
5. Is twenty seconds the right time to go cold? Does a cold start read as sluggish, or as broken? Is the ice look a
   frozen cloud to you?

## P-82 · Planet base's floaters fly straight to their field
- from: Q-107
- plan: docs/fuel-plan.md
- added: 2026-12-10
- passed: 2026-12-10

`npm run dev`, new game, and fly to Planet base. Watch its two slow floaters leave the dock: each should cross the 8k
to its field in a couple of minutes and mine there, rather than drift off along the planet's orbit. Does traffic
round the planet look busy and purposeful now?

## P-81 · Ten crystals at Planet base unlock the laser
- from: Q-106
- plan: docs/laser-plan.md
- added: 2026-12-09
- passed: 2026-12-10

`npm run dev` with `?dev`. In the dev panel (Tab), under Rocks, press **Give 10 crystals**. Fly to Planet base (or
mine them at Red shoal, near Planet II) and sell them there. Expect the radio to say the base has ideas for them,
then the laser in its shop, fundable; fund it, wait for the hauler, and buy one. Does the moment read: the radio
line, then the laser in the shop? And is the price and the wait worth what a laser does?

## P-80 · Autopilot II and the Route planner bend round a round cloud
- from: Q-128
- plan: docs/navigation-plan.md
- added: 2026-12-09
- passed: 2026-12-10

1. In the dev panel, give yourself Autopilot II.
2. Open the chart and set a course to a field on the far side of the round cloud. The dashed line bends round it,
   and the ship flies that way.
3. Swap back to Autopilot: the line is straight and the ship flies through.
4. With Click to move and the Route planner, right-click past the cloud, then inside it.

## P-79 · Micro asteroids: streaks, near misses, then hits on your leading side
- from: Q-131
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-09
- passed: 2026-12-10

`npm run dev` with `?dev`. In the dev panel (Tab), under Clouds, pick micro asteroids and press **Cloud here**.
Drift slowly: short streaks, no hits. Speed up: the streaks lengthen, near misses spark off your hull, then hits
land on your leading side. Fly backwards through it and watch the engines take the hits. Does the warning come
early enough to back off?

## P-76 · Ride a hauler: board, stay aboard through the Moon, get off
- from: Q-102
- plan: docs/lane-stops-ride-plan.md
- added: 2026-12-08
- passed: 2026-12-09

`npm run dev` with `?dev`, dock at the Station, press **Hauler here** in the dev panel (Tab), then **Ride along**
on the bar at the foot of the screen. Watch the trip, stay aboard through a Moon landing and ride home. Ride again
and get off at Planet base. Is it nice to leave running?

## P-77 · Patchy cover: banks drift over the rocks
- from: Q-125
- plan: docs/clouds-plan.md
- added: 2026-12-09
- passed: 2026-12-09

`npm run dev` with `?dev`, open the designer (O) and pick a cloud over rocks, such as the one hiding the pirate
base. Under its looks, **+ look** → patchy, set it to the front layer with opacity 1, cover 0.6 and
drift 0.15; keep its gas look on the back. Start a new game (R) and fly into the field. Banks drift over the
rocks and gaps open and close. Mine for a few minutes: is keeping track of the rocks a game or a chore? Turn
drift and cover up and down in the designer and watch the game follow.

## P-78 · Traffic goes round clouds set to round, and keeps out of keep-out ones
- from: Q-127
- plan: docs/navigation-plan.md
- added: 2026-12-09
- passed: 2026-12-09

`npm run dev` with `?dev`, open the designer (O). Set the damping cloud in the field to **round** and the pirate
base's cloud to **keep out** (each place's **Ships** group). Start a new game (R), open the chart (C) and speed time
up near the field. Traffic curves round the damping cloud instead of crossing it; miners stop working rocks inside
the pirate-base cloud; pirates still fly home into it. Fly into the keep-out cloud with a pirate on your tail: it
follows you in. Watch the **Nav count** line at the top of the dev panel (Tab): "came into view inside" stays at 0.
Does traffic bending round a cloud read well on screen?

## P-74 · Red crystals: a glowing field, and the news of it
- from: Q-105
- plan: docs/laser-plan.md
- added: 2026-12-07
- passed: 2026-12-08

`npm run dev` with `?dev`, Tab, Rocks: press **To the crystals**. Look for the red glow before you read any
label, and mine a few. Then **Send a miner there**, and watch the news board at the dock it sells at. Click
the line.

## P-75 · Haulers go round circles of stops
- from: Q-101
- plan: docs/lane-stops-ride-plan.md
- added: 2026-12-07
- passed: 2026-12-08

`npm run dev` with `?dev`. Open the chart (C) and speed time up. Three haulers go round Station, Planet base and
Moon port, and two round the second Station, Station and Moon port; Ringside and Planet yard have circles through
the Moon port too. Look for rings on haulers that wait. In the designer, open a station's Trade lanes and add a stop.

## P-73 · Starter system: four ores, six parts, six stations
- from: Q-121
- plan: docs/starter-system-plan.md
- added: 2026-12-06
- passed: 2026-12-07

`npm run dev`, start at the Moon, mine: your hold shows carbon and some silicon. Sell at the Moon station, buy
Gun 2, then fly to Planet II with a tractor and mine nickel (Ringside now sits on its outer ring, Innerside on the
inner one, Planet yard in the Planet's field). On `?dev` Flow, watch steel go from the Planet to the Moon shops and
coils and circuits come in from Planet II. Load an old save: a word over your ship says what its retired goods sold
for.

## P-71 · Starter system: your pod flies, NPC pods go home, ships from spawn points
- from: Q-120
- plan: docs/starter-system-plan.md
- added: 2026-12-06
- passed: 2026-12-06

`npm run dev`, fly a racer into a pirate (or with `?dev`, Tab, **Refusal and rebuilds**, **Wreck my ship**, undocked).
Expect the camera on your pod at once, no fade, a quick flight with speed dust, and no launch prompt until the pod is
in and you've picked a hull. With `?dev`, **Wreck nearest ship** on a miner or defender: its pod flies to its home
station (on screen you see it; off screen it goes by the clock) and the ship launches from there once the pod is in.
In the system designer (O), each station's field has a "miners" and a "defenders" spawn point; the side box says what
it makes.

## P-72 · Laser: a short red beam that never runs dry
- from: Q-104
- plan: docs/laser-plan.md
- added: 2026-12-06
- passed: 2026-12-06

`npm run dev` with `?dev`, a floater with a turret. In the dev panel (Tab), pick Laser beside **Put on** and press it.
Float up to a rock (Tab, **Rocks**, **Next to a rock** puts you 150 off one) and hold fire, then try it with auto
targeting and auto-mine. Expect a red beam, ore drifting loose as it cuts, and no ammo used. Judge: is 200 a pleasant
distance or a chore? Is it worth having beside Gun 2?

## P-70 · Starter system: stations that won't buy, miners that move, ships that pay
- from: Q-119
- plan: docs/starter-system-plan.md
- added: 2026-12-05
- passed: 2026-12-05

`npm run dev` with `?dev`. Dock at a station, Tab, **Refusal and rebuilds**: **Fill this station** (or **Empty its
account**). Undock, mine, and point at the station: its tooltip says "Not buying ore". Dock with ore: "Not buying ore"
floats over your ship once and your ore stays aboard. Watch its miners on the Flow page and the map: they take their
load to the next station that buys when the fuel is worth it, else fill their hold and wait at home. **Wreck nearest
ship** destroys the nearest miner or defender: it comes back from its station and its credits drop by the rebuild
(the Flow page's **Debt** table shows who is below zero). Go below zero yourself: fuel, ammo and repairs still come,
the shop's cells say "In debt".

## P-69 · Hull designer: copy a module, retune it, delete it
- from: Q-122
- plan: docs/module-definitions-plan.md
- added: 2026-12-05
- passed: 2026-12-05

`npm run dev` with `?dev`, open the hull designer (H), parts page. Pick **Large fuel tank**, **Copy**, name it "Big
tank", set its fuel to twice the large tank's, its price higher, Save. In the system designer (O) give your home
station its blueprint. Dock, buy **Big tank**, drag it onto a fuel tank mount: the fuel gauge's top grows by the new
amount. Then copy **Gun 1** as "Advanced blaster" with a higher price, buy it, fit it, and shoot a rock: it fires like
Gun 1. Delete one the files still name (a hull's default, say): it is refused, with where it is named.

## P-66 · Flow view: try prices on the loop, and watch the surplus turn
- from: Q-114
- plan: docs/flow-view-plan.md
- added: 2026-12-04
- passed: 2026-12-04

`?dev`, fuel on, Tab, **Traffic**, **Flow**, **What if**. The panel came up with its sliders starting from the measured
numbers, the Measured/What if table beside them, and **Back to measured** restored them (15 goods down, 1 ore in)
after I had moved them. What the item expects did not happen: **goods taken down 100 and ore in 0.15 moved the surplus
from −6.5 only to −3.2**, the hauler from −4.2 to −0.3, and then stopped moving — past about 50 goods down the trips
are set by the fuel the miner burns and the hauler brings back, not by the load. What does turn it positive, one
slider: **ore at the hole 15** (+1.5, hauler +2.6) or **fuel an ore 1.0** (+1.5, miner +1.3); 60 goods back gives −0.6.
So the plan's load is not the lever in this world; the burn is.

**Copy numbers** can't be seen working here — the preview's clipboard is closed to the page and it says so ("Could not
copy: the clipboard isn't open to the page"), which is the right failure — so I read the text it hands over instead.
It carried the prices, recipes, burns, the trip, the loop with a reason for every "can't say", and each good's margin:
enough for the price talk but for one thing, where it came from. A commit later it now starts "Measured 0 game minutes
so far: rough until 10 are in, fuel on" (`204c07d`), which is what a paste needs to be read twice.

## P-67 · Starter system: prices from the hole, and stations that pay only what they hold
- from: Q-118
- plan: docs/starter-system-plan.md
- added: 2026-12-04
- passed: 2026-12-04

`?dev`, fuel on in the dev panel, Tab, **Traffic**, **Flow**, time at ×30. The page came up with its sections, and the
**Carry from the hole** table listed Station n7:0 (carry 1, ore floor 9, pays at most 9, fuel at least 6), Station
n83:0 (1.5 / 8.5 / 8.5 / 6.5), Planet base (3.3 / 6.7 / 16 / 8.3) and **Ringside none**, as the plan says. The preview
tab draws no frames out of sight, so the hour itself came from `npm run flow -- 1 2 --fuel` (log entry 2026-12-04 21:17):

- Every lane hauler ended the hour red: −1,565, −1,464, −1,555, −1,446, −270 and −35 credits.
- A round trip burns 32.78 fuel, takes **13.69 goods down** and brings 28.31 back, and breaks even at **28.19 down**:
the 14-against-28 measured.
- Surplus per ore mined −5.93: miner +3.34, station −0.65, hauler −9.17, factory +0.55.
- Ammo was 0 at both Stations by the hour (40 and 43 at Planet base and Ringside), and Moon port's ore and part A 0.

The judgement: **the load, not the carry and not the prices.** The hauler's hold is 480 and the carry is costed over a
quarter of it, but the lanes hand it about 14 ore a trip, so it pays 164 credits of fuel to make 14 on ore and 28 on
the fuel it brings back, about −122 a trip. Making the loads real is supply — more ore mined per station, and something
worth carrying down — which is Q-119's and Q-121's half of this plan. Turning `carryLoadShare` first would only hide it.

## P-68 · Bot runs: start one by hand, stop it, read the report
- from: Q-123
- plan: docs/bot-runs-plan.md
- added: 2026-12-04
- passed: 2026-12-04

Double-click `bot-runs-quick.bat`. The window names the commit and four seeds and says `fuel on`; after a few
minutes Ctrl+C, and `runs/bot/<newest>/report.md` says each seed was stopped and how far it got, with the same
summary at the top of `docs/parity-log.md`. Then `bot-runs-long.bat` and leave it.

Passed 2026-12-04 by hand: a stop at 0:00 of 1:00 wrote its report and log entry without a stammer, the long run
was started and left going, and the agent's own checks had already shown the console lines, the frozen copy being
reused, and a killed run's report rebuilt from its data files ("stopped at 0:23 of 1:00").

## P-65 · Player bot: a racer flown by the keys
- from: Q-110
- plan: docs/player-bot-plan.md
- added: 2026-12-04
- passed: 2026-12-04

`npm run dev` with `?dev`, start a new **Racer** (no Click to move) and press **J**. Watch it fly by the keys: it turns
its nose, burns, coasts with the nose already round, and turns right round to brake, as you would without a reverse
thruster. It parks by a rock, shoots, scoops (worse than the floater: about half of what it frees), then goes home round
the station to the ring and sells. Out of rounds, it scoops what lies there first. Judge: does it fly like a player on
the keys would, and is the turning-round-to-brake too much to watch?

## P-63 · Hull pictures: the hauler and your own copy show whole now
- from: Q-45
- added: 2026-12-03
- passed: 2026-12-04

`npm run dev` with `?dev`. Dev panel (Tab) -> pick **Hauler** (or your **Floater Copy**) -> **Switch
hull**, then press I and look at the blueprint: the whole ship, with its ports, inside the box, and
the racer still drawn as it was. The same picture sizes the shop's hull cell (docks that list a hull
bigger than the racer: that cell used to spill out of its square) and the start menu cards (a bigger
hull marked for the new game zooms out to fit, the racer and floater keep the framing they had).
Judge: does the big hull read at that size, or would you rather it filled more and cropped a tip?

## P-62 · Docking: sitting in the ring is no place any more
- from: Q-115
- plan: docs/docking-plan.md
- added: 2026-12-03
- passed: 2026-12-04

`npm run dev` with `?dev`. Dev panel (Tab), **To the ring, worn**: drift into the ring and drop your
ore. No pad number and no "In line" shows. Then **To the mouth**: "Pad 1" shows, or your place in line.

## P-64 · Hull designer: hold the ship's scale, snap to the grid, bigger parts
- from: Q-68
- added: 2026-12-03
- passed: 2026-12-04

`npm run dev` with `?dev`, then open the hull designer (H). The viewbar has a new **Scale** slider:
drag it and the ship's size stays where you put it while you drag a shape further out (left alone,
the view keeps fitting the drawing as before; **Fit (0)** goes back to that). The Shift snap now
follows the blueprint grid, which gains a finer level as you zoom in: hold Shift and drag a mount
and it lands on a grid line (a quarter of a radius on a hull, a whole one on the hauler), then zoom
in and watch the lines come closer and the snap with them. A part's size goes past 4: pick the
hauler's rotate thruster (size 4) and press `+` a few times, or Ctrl+wheel.

Judge: does holding the scale stop the shrinking-while-you-draw, and is snapping to the grid the
step you wanted, or too coarse on the hauler until you zoom in? Is a quarter of a radius right for a
hull, or would you rather its lines were a twentieth?

## P-56 · Drone bay: buying a collector into the bay, Collect: Targeted only, wingman names
- from: Q-88
- plan: docs/drone-bay-plan.md
- added: 2026-12-03
- passed: 2026-12-04

`npm run dev` with `?dev`, dock at the home station and open the shop. The **Drones** header sits
between Cargo bays and Fuel tanks with a Collector cell: fit a drone bay (dev panel: **Give drone
bay**) and buy a collector with room in the bay — it goes aboard, full; sell the bay or fill it and
the collector goes in your cargo grid like any item. Buy the bay itself under Cargo bays. Then right
click the bay in the ship screen (I) for **Collect**: pick **Targeted only**, target a piece of loose
ore (left click it) and press **V**. The drones should go for that piece alone and hold station with
nothing targeted; **Any loose ore** goes back to the nearest. Judge: is Targeted only worth the
second option, and does the shop's Drones header read right? Also glance for the word "drone" where a
wingman is meant: the shop's **New wingman** cell, the radio's **Your wingman 1**, the tab menu's
**Wingmen** group, and a hull named **Wingman**.

## P-61 · Player bot: it rolls for its upgrades and measures each one
- from: Q-109
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- passed: 2026-12-03

`npm run dev`, open with `?dev`, start a floater with a few hundred credits and press **J**. It flies to a dock to
look at the shop and logs what it wants, with the odds ("wants cargo bay (57 %); ...; need: room"), saves up, buys
it and fits it. When it stops, the console has the report. Then read a background report
(`npm run bot -- floater 3 1 --dice`): do the picks and the flags say anything you didn't know?

## P-54 · Mining lab: a table of fits timed to a full hold
- from: Q-103
- plan: docs/mining-lab-plan.md
- added: 2026-12-03
- passed: 2026-12-03

Nothing to fly: read the table. `npm run lab -- 30 2 --only=floater` prints one row per floater fit,
best ore a minute first, in about a minute; or open `docs/lab-log.md` for the first full run (all
fits, four seeds). Judge: does the order match how those ships feel when you fly them? Where it
doesn't, is it the AI or the weapon? For one: the racer tops the table because its hold is 7 ore, so
its row is 18 seconds of the opening rush, not a steady run. And `floaterCopy` never fills on two of
its four seeds, out of fuel at 47 ore on one small tank. That tells us whether the lab is worth
leaning on for the laser's numbers.

## P-58 · Small fixes from play: dropping, the arrows at any zoom, the miner, the numbers
- from: Q-67
- added: 2026-12-03
- passed: 2026-12-03

`npm run dev`. Seven small things from your 2026-11-30 play notes (S-96), each too small for a
screen of its own:

- Drop something from the hold in flight (I, the item, **Drop**): it drifts off behind you instead
  of coming straight back in.
- Zoom in and out with the wheel: the home and field arrows keep their reach, so zooming in no
  longer pulls them away. Pin a station as home at its dock: the nearest-field arrow stays up.
- Right click anywhere but a designer text field: no browser menu, ever.
- Watch a drone or a traffic miner shoot a rock with a piece of ore behind it: it breaks that rock
  up first rather than fly through it. The dev arrows say which it's doing (`?dev`).
- A station tooltip's **Room** now reads `412.3 free of 500`, not a run of digits.
- The ship screen's fuel tanks: these already followed the tank since Q-44. If they still look
  stuck while the screen is open, say so.

## P-59 · Flow view: follow the ore, the fuel and the money
- from: Q-113
- plan: docs/flow-view-plan.md
- added: 2026-12-03
- passed: 2026-12-03

`npm run dev`, open with `?dev`, switch fuel on in the dev panel, then Tab, **Traffic**, **Flow**. The **Time** button
on the page goes to ×10 and ×30: let a game hour pass with the page open. Expect ore going to stations and
little of it to the hole, fuel coming out, and haulers red. Pick one good at the top to see it alone; point at a
"can't say" for why. Judge: can you follow one ore from rock to hole, and see where the loop breaks?

## P-60 · Player bot: ore that drifts, and one burn home
- from: Q-116
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- passed: 2026-12-03

`npm run dev`, open with `?dev`, start a floater and press **J**. Watch loose ore that drifts off: it either goes and
gets it on one order, or leaves it. Then watch it go home: one burn, a coast, and the corrections only once the
station is in sight. Getting out of the field and round rocks still takes a few drags. Judge: does it
let the right ore go, and does the way home look like yours now?

## P-57 · Player bot: it mines, sells in the ring and says what it's doing
- from: Q-108
- plan: docs/player-bot-plan.md
- added: 2026-12-03
- passed: 2026-12-03
- off: I-1

`npm run dev`, open with `?dev`, start a floater and press **J**. Watch the panel bottom right: it parks by
a large asteroid, breaks it up, sweeps up the ore, then flies to the station's ring and the ore goes in on
the beam. Press **J** halfway and fly on yourself. Then press **J** on your own save. In the dev panel (Tab),
under **Traffic**, **Bot journey** makes it buy its way along the floater's journey. Judge: does it mine
like a player now, and where does it still look odd? It stops at each ore rather than flying through
it, because a click further past misses more often than not. On the Minds page, role **Player bot**,
swap **Player: sweep** for **Player: grab** to see the old order of work. Headless, the home station ran out of
ammo about 10 minutes into a new game, so expect the bot to go looking for rounds. Judge that too: is it
what you want a new floater player to meet?

## P-53 · Everyone docks the new way: lines, berths, traffic through the ring
- from: Q-79
- plan: docs/docking-plan.md
- added: 2026-12-02
- passed: 2026-12-03
- off: I-2

`npm run dev`, with `?dev` for the dev panel. Sit by your home station for a few minutes. Miners pass
through the intake and turn back. Others line up off the mouth, go in one by one, and some come out
of the tube fast while others crawl out of the mouth. A lane hauler clamps to the side and its cargo
moves along the arms. Fly into the line yourself: you get your place, "In line: 2nd". To get a line
at once: dev panel (Tab), tick **Pads full**, press **To the mouth**, watch, untick it. Judge: does
the station feel busy or jammed, do the AI ships look like they know what they're doing, and is the
berth (beside the mouth now) in a good place? Is 20 × the fee the right purse for paying?

## P-55 · Pirates come in nose first and swing onto you only in reach
- from: Q-100
- plan: docs/drive-plan.md
- added: 2026-12-03
- passed: 2026-12-03

`npm run dev`, open with `?dev`, and pick a fight with a pirate: they hunt the mining field and
the lanes, and the dev panel's Time ×10 gets you there sooner. Judge: it comes in nose on its
course, swings its nose onto you only once you're about a shot's reach away, and turns away to run
on its mains when it breaks off. Its flames should be one burn at a time, not a flicker of four
thrusters, and it shouldn't sit with its nose pinned on you so hard that it can't brake.

## P-52 · A round station: its hull, its throats, its room editor
- from: Q-98
- plan: docs/free-shape-stations-plan.md
- added: 2026-12-02
- passed: 2026-12-02

`npm run dev` with `?dev`. In the system designer (O), pick Planet base and set its frame to Round
station; leave with Esc. Fly at the station: you bump its round hull, not a square. In the dev panel
(Tab) press **To the mouth**: the beam carries you in through the short throat in the hull wall to a
pad. Press **Launch**: out through the tube's throat on the far side. Then in the hull designer (H),
pick Round station, select the Interior mount and open **Interior rooms**: the mouth's throat is the
blue strip out to the hull on the left. Remove the mouth, put a Straight where it was and a Mouth
one cell further out: its throat shrinks to a sliver. Put another Mouth on the free cell under the
hangar, left of the tube, facing left: two cells from the hull, its strip turns red and the problems
list says it has no way out within 2 cells. Judge: is fitting rooms into a round hull quick, and do
the throats read as docking tunnels? (The round frame is a plain draft, yours to redraw; no place
uses it.)

## P-51 · Haulers fly nose first and brake on their mains
- from: Q-99
- plan: docs/drive-plan.md
- added: 2026-12-02
- passed: 2026-12-02

`npm run dev`, open with `?dev`, find a lane hauler on its way (the chart shows the lanes) and
follow it. Expect it to fly nose first with its main flames lit, coast quietly, then turn round
once and brake on its mains before the station. No flicker of four thrusters, and no long
tail-first run. Judge: does the brake read as a quiet, steady burn, and does anything else (traffic
at a field, the autopilot, collectors) now fly worse?

## P-47 · Haulers land on the Moon's lit slab
- from: Q-85
- plan: docs/landing-plan.md
- added: 2026-12-01
- passed: 2026-12-02

`?dev`, Tab, **Above the Moon**: you're over the landing site, the lit slab on the Moon that the
Moon port now is. Speed time up in the dev panel until a lane hauler comes in. Watch it turn nose
up and settle onto the slab, sit while it loads, then burn back up. Land beside it yourself and see
that nothing opens. Then fly far off, speed time up and come back: the site's storage and Station's
fuel stock have moved as if haulers kept flying. The site's haulers carry a new landing engine
(five times the power) so they can climb off; nobody sells it. Judge: does the descent read as a
landing, and is the slab (a plain draft, yours to redraw) in the right place?

## P-42 · Face target: any target, main or closest
- from: Q-14
- plan: BACKLOG.md S-43
- added: 2026-12-01
- passed: 2026-12-02

Load Targeting and Face target and pick two or more targets (Ctrl-click adds), not only rocks: a
ship, a station, loose ore. Face target turns the nose to the main one. Right-click Face target and
set **Faces** to **Closest target**: the nose follows the nearest pick and swings to another as it
gets nearer. With nothing picked it leaves the controls alone. Judge: does Closest feel useful in
a field, or does the nose swing too eagerly between picks?

## P-45 · Traffic packs its bays in view
- from: Q-74
- plan: docs/cargo-bays-plan.md
- added: 2026-12-01
- passed: 2026-12-02

`npm run dev`, park near a field with miners at work. Watch their bay boxes fill with tumbling
blocks, and now and then a miner drift a moment while its blocks click into place. The dev panel
(Tab with `?dev`) has two tweaks beside the tractor's: **Traffic in view packs at this many loose
blocks** and **seconds per block**. Judge: does the pause read as a miner packing, and is it often
enough to notice without miners looking stuck?

## P-50 · Interiors in the designer: a second hangar off a junction
- from: Q-78
- plan: docs/docking-plan.md
- added: 2026-12-02
- passed: 2026-12-02

`npm run dev` with `?dev`. In the system designer (O), pick a station (Planet base, under Planet
field) and open its **Interior** group. Click the bend by the mouth and press Delete, pick
**Junction** and place it there (right-click to turn it until it opens up, down and right), put a
**Straight** under it and a **Hangar** under that. The hangar's door opens by itself and its pads
read 3 and 4. Break it (delete the mouth): the problems list says why, and **Save to file** refuses
and names the station. **Use the frame's** puts it back. Make it whole again, save, leave with Esc
and fly there (**To the mouth** in the dev panel): the second hangar is there, pads 3 and 4. The
hull designer (H) has the same editor for the station frame, under the **Interior** mount's
**Interior rooms**. Judge: is placing, turning and removing rooms quick enough to lay out a
station by hand?

## P-44 · Collision fits the hull's outline
- from: Q-69
- plan: BACKLOG.md S-98
- added: 2026-12-01
- passed: 2026-12-01

`npm run dev` with `?dev`. Switch to the big hauler (Tab, the hull switch) and fly it into a rock
and into a station: it should touch with its drawn outline, nose, side and tail, not a small circle
at its middle. Shots hit where the hull is drawn too, and a small hull now collides smaller than
before. Station interiors still use the old circle. Judge: does bumping a rock with the big hull
look and feel right, and do small hulls now slip through gaps they shouldn't?

## P-48 · A bigger cargo bay swaps the small one out, and your ore comes along
- from: Q-15
- plan: BACKLOG.md S-44
- added: 2026-12-01
- passed: 2026-12-01

`npm run dev`, dock at Station with your hull's own small bay showing and buy a **Cargo bay** (250):
the shop's tile says it replaces your small cargo bay, and it does at once, with the ore you carry
still aboard in the bigger grid. Buy a **Large cargo bay** (600) next: the two bays you bought
earlier, the cargo bay in there, goes to your locker here. Then dock with a bay full of ore and
watch it sell: what sits nearest the entry goes first, so the way in clears before the rest. Judge:
does the shop's line make the swap clear before you pay, and does the big bay feel like it was
fitted rather than patched on?

## P-43 · Computer step 2: the Targeting suite at a discount
- from: Q-81
- plan: docs/computer-plan.md
- added: 2026-12-01
- passed: 2026-12-01

Dock at a station that sells the three targeting programs and find the **Targeting suite** among
the Programs in the shop. Buy Targeting alone first: the suite's price drops by Targeting's share
and its tooltip names what you already own. Buy the suite: the other two arrive and load as far
as the computer fits. Packages are edited on the designer's Programs page. Judge: does a package
read as a deal worth taking, and is 20% the right size?

## P-46 · Drone bay: a collector throws ore at you
- from: Q-87
- plan: docs/drone-bay-plan.md
- added: 2026-12-01
- passed: 2026-12-01

`npm run dev` with `?dev`, new game in the floater. Open the dev panel (Tab) and press **Give drone
bay**. Fly into a field, hover beside a rock and shoot it until loose ore drifts away. Press **V**:
two small drones leave your ship, fly out to the ore and throw it back at you, and the ore count in
your hold climbs without you moving. Press V again and they come home. Start a map trip while
they're out: the trip waits for them. Open the ship screen (I): the bay shows both drones and their
fuel. Is watching ore come at you fun? Does it beat the tractor alone? Tune radius, throw speed and
fuel in the tab menu's Bay drones group.

## P-49 · Credits and fuel on the ship screen
- from: Q-44
- added: 2026-12-01
- passed: 2026-12-01

`npm run dev`, then open the ship screen (I): under `SHIP - <hull>` it now reads `Credits 1,234`
and `Fuel 120 of 240`, in the same words the bay's heading uses. Ask a station for fuel and watch
the fuel number climb; sell ore and watch the credits one. With fuel switched off in the tab menu,
the fuel line goes away as the tanks do. Judge: are the two lines where you look for them, and is
the wording right?

## P-41 · Wanted: the fine, and a hauler that runs from the law
- from: Q-83
- plan: docs/wanted-plan.md
- added: 2026-12-01
- passed: 2026-12-01

`npm run dev` with `?dev`. Fly near a hauler by a station, press Tab and, in the dev panel's
**Pirate and defender** group, **Fund nearest hauler** and then **Mark nearest hauler wanted**:
it bolts for the station, docks, the radio says it paid its fine, its light goes out and it goes
back to work. Mark one without funding it and it doesn't run: it stays where it is and the
defender comes to it. As the player, get wanted and dock with 150 credits: the fine comes off them
and the station says you're clear. With nothing to pay, you stay wanted in the dock and are never
turned out (traffic is). Sliders: "Credits a wanted ship pays a dock to be clear" and "Seconds a
wanted ship waits in a dock for its fine", in the Traffic group. Judge: is the fine the right
weight, and does a wanted ship read as running for the dock rather than wandering?

## P-40 · Minds: tune traffic's rules and watch one think
- from: Q-75
- plan: docs/ai-designer-plan.md
- added: 2026-12-01
- passed: 2026-12-01

Run `npm run dev` and open the game with `?dev`. Pause, open **Minds (dev)**, pick **Traffic →
Repair**, and set "hull below" from 30 to 90. Fly to a station's field, target a traffic miner
(left click), press Tab and turn on **Mind log** (Traffic group), then **Hurt target**. The log
shows `stop: mine ← goHome (60) [hullBelow]` and the miner turns for its dock (one with nothing
aboard and no credits can't pay for a repair, so the rule stays quiet). Set it back to 30, hurt
another: it keeps mining. Then lower **Flee** below **Haul** (relevance under 40) and watch a laden
miner keep hauling past a pirate. Out of view, ships still decide the old way until Q-76. Judge:
does it read as purposeful, and does the log make clear why a ship did what it did?

## P-39 · Service ring: a slow pass drops ore, refuels, rearms and repairs
- from: Q-97
- plan: docs/docking-plan.md
- added: 2026-12-01
- passed: 2026-12-01

1. `npm run dev`, open the game with `?dev`, start a new game.
2. Open the dev panel (Tab) and press **To the ring, worn** (next to **To the mouth**): you're at
   rest just outside your station's service ring, the dashed blue circle on its far side, with a
   fifth of a tank, no rounds, two thirds of a hull and 5 ore aboard.
3. Fly slowly through the field (under 80). The ring lights up; the chunks float off on the beam
   into the station and your credits tick up as each one lands; the tank and ammo fill and the hull
   mends. Hover a moment if the mending isn't done. You're not docked: B doesn't open the shop.
4. Fly through it fast: nothing happens.
5. Judge: does a pass through the ring feel like the everyday stop, between two mining runs? Is
   the field the right size, and the speed limit right? (Sliders in the Station group.)

## P-35 · Loose blocks: scoop until the bay clogs, then shake or place
- from: Q-73
- plan: docs/cargo-bays-plan.md
- added: 2026-11-30
- off: I-3
- passed: 2026-12-01

`npm run dev`, mine a field with the tractor. Ore and loot tumble in the bay box; keep scooping
until the entry clogs and the tractor holds a piece at the mouth ("Bay entry clogged" over the ship).
Burn hard to shake it, or click a block to place it (left click on your ship places the block
nearest the pointer; on the ship screen, I, click a lit block), and scoop again. With `?dev`, Tab,
New ship group: **Scoop 5 ore loose** brings ore in without mining, and **Seconds the tractor holds
a piece at a clogged bay** sets `entryWait`. Does clearing a clog feel like a small choice, or a
chore on every trip?

## P-36 · Docking step 1: fly into a station
- from: Q-77
- plan: docs/docking-plan.md
- added: 2026-11-30
- off: I-2, I-4, I-5, I-6
- passed: 2026-12-01

1. `npm run dev`, open the game with `?dev`, start a new game.
2. Open the dev panel (Tab, Parts group) and press **To the mouth**. "Pad 1" shows at the bottom,
   and with the starting ship (no strafe or reverse thrusters) the beam catches you. 10 credits go,
   and you're carried through the bend, seeing the station's inside, onto pad 1. You're docked:
   B opens the shop.
3. Press **Launch (10 cr)**: you're carried to the tube and fired out the far side.
4. Tick **Can dock by hand** in the dev panel, press **To the mouth** again, and pick **Fly in**.
   Steer through the corridor (walls bump you, no damage), hover over pad 1 and settle: it clamps.
5. Thrust off the pad and fly out the way you came, for free.
6. Judge: is flying in fun, and would it still be on the tenth visit? Is the interior roomy
   enough? Are the fees about right? (The numbers are sliders in the Station group.)

## P-31 · Play the AI-designed system Quill, blind
- from: Q-95
- plan: docs/ai-system-plan.md
- added: 2026-11-30
- off: I-1
- passed: 2026-12-01

Run `npm run dev`, open `http://localhost:5173/?dev&layout=ai-quill`, and play a new game from the
start for at least 45 minutes, without reading `docs/ai-systems/quill-design.md`. Expect a system
you haven't seen. Then write your play note (`docs/ai-systems/quill-play.md`, Q-96) before the seal
is opened.

## P-34 · Wingman goal hulls: a floater wingman, built while it waits
- from: Q-90
- plan: docs/wingman-fits-plan.md
- added: 2026-11-30
- passed: 2026-12-01

`npm run dev` with `?dev`, new game. Use **Wingmen rich** (Tab, Parts group), buy a wingman at
home, then switch your own hull to the floater at a yard that sells it (or with the dev hull
switch) and fit it as you like. In the shop's Wingmen section press **Copy my fit** on the
wingman, then **Wingmen dock now**. At a dock that sells the floater it orders one once your credits
cover the hull and the goal parts that won't carry over; its row says "Waiting for its new floater
hull at …" while it sits in the dock, then it flies out a floater and buys the rest of your fit over
its next docks. Docked somewhere that doesn't sell the floater, the row says "(hull not sold here)".
Save and load: the goal is still there. Does watching a wingman become a different ship feel like
yours, and is the wait in the dock too long?

## P-38 · Ground you can rest on: land on the Moon and stay there
- from: Q-84
- plan: docs/landing-plan.md
- added: 2026-12-01
- passed: 2026-12-01

`npm run dev`, press Tab (with `?dev`), then **Above the Moon**. Let the pull take you down and
brake to land gently: you come to rest and stay there, no sliding. Thrust up to leave. Come in
hard on purpose: a knock and hull damage. Tab's **Impacts** group holds the three numbers to play
with. Leave in a hull with real thrusters, not the starting floater: its main thruster gives 78
units/s², the Moon pulls 100 at its surface, so a floater that lands there can't lift off (worth
your call: the Moon's pull, the floater's engine, or land in the racer).

## P-37 · Computers with CPU and RAM, and the program screen (K)
- from: Q-80
- plan: docs/computer-plan.md
- added: 2026-11-30
- passed: 2026-12-01

`npm run dev`, new game as the racer, press K. The bars read 0 of 3 CPU and 0 of 4 RAM. Dock, buy
the chart and the autopilot: both load and fill the computer exactly. Buy Targeting: it stays
owned, and the screen says "needs 2 more RAM". Buy the Navigation computer and load Targeting. In
flight, press K and change a Targeting tweak. (Credits: the dev panel's money buttons, Tab with
`?dev`; its "Ignore CPU and RAM" switch lets any program load and run.) Does choosing a computer
feel like choosing a way to play?

## P-30 · Running dry: the call, the fuel beam, a rescue
- from: Q-91
- plan: docs/fuel-plan.md
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev` with `?dev`, turn fuel on in the tab menu's Fuel group, and fly to the starter
station's field. Press **Strand a miner**: that miner stops and drifts, an orange ring pulses out of
it, and the radio says "Running on fumes out here". Within a few seconds a nearby miner over 80% full
says "On my way. Hold tight.", flies over, matches its drift, and an orange beam joins them until the
stranded one has its trip home; then "There you go, safe flight." and both go back to work. Press
**Empty my tank** to try it yourself ("Out of fuel: calling for help" over your ship). Turn off
"Player gives fuel" and fly next to a stranded ship: no beam. Does a stranded ship read at a glance,
and does the rescue look like help, not a glitch? Watch the miner after: in a browser test a Miner
Mk3 filled to its trip home × 1.5 burned it within a thousand units and called again. Should the
transfer stop higher (a share of the tank), or `fuelReturn` be raised? Range, speed and rate are in
the Fuel group.

## P-33 · Wingman fits: Copy my fit, and a tow wingman
- from: Q-89
- plan: docs/wingman-fits-plan.md
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev` with `?dev`, new game in the racer. Earn or use **Wingmen rich** (Tab, Parts group),
then buy two wingmen at home (the shop's wingman cell). Swap your own Gun 1 for Gun 2 and buy a cargo
bay. Open the shop's Wingmen section and press **Copy my fit** on wingman 1: its row says it waits
for its next dock. Press **Wingmen dock now** in the dev panel. Wingman 1 takes the goal, and over
its next docks its fit icons fill in to match yours while wingman 2 keeps its own list. For a tow
wingman, fit a clamp and load Tow control yourself, copy, and watch it start towing rocks. Is giving
a wingman your fit and watching it fill in worth it, or is it admin? Does a tow wingman read as
yours?

## P-32 · Two cargo bays on the hauler
- from: Q-72
- plan: docs/cargo-bays-plan.md
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev` with `?dev`, Tab, switch your hull to the hauler. Open the ship screen (two bay
grids), fly out and mine: ore fills the front bay, then the back one. Watch a lane hauler leave
a station: its two boxes show its load.

## P-27 · News board links, and traffic tractor beams
- from: Q-13
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev`, with traffic on. Find a traffic miner scooping loose ore: it now draws the same faint
teal lines to each piece that the player's tractor draws, and only the player's beam shows the wide
cone at full range. Then dock and read the news board: the ore lines still click to their field, and
a line naming another station (the all-round tractor at the pirate base, a goods price) clicks to
point the destination there, while the board's own "here" lines stay plain words. Does the traffic
beam read as the same beam, and do the board's lines look clickable?

## P-29 · The designer's Comes with, and a hull's programs on a change
- from: Q-93
- plan: docs/designer-defaults-plan.md
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev`, open the hull designer (Tab, hull designer page), and pick the floater. On its gun
mount, set Bare hull comes with to Turret mount: a **Comes with** select appears. Pick Gun 2 and the
preview shows the turret with the gun in it. Back to Gun 2 as the default: Comes with goes away.
Save, start a new game in the floater: you have a turret with Gun 2 on it and a full box of rounds.
Then in a game where you fly the racer, open the tab menu and switch to the floater: its default
programs (click move, click turn) are yours and loaded in the free slots, and anything you had
loaded is still loaded. Does the select appear and clear where you'd expect it, and do the programs
come with the hull?

## P-28 · Defenders hold on, and traffic holds fire
- from: Q-82
- plan: docs/wanted-plan.md
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev` with `?dev`. Fly to a busy field near a station and watch a while with Tab's traffic
readouts on: haulers mining near each other pause their guns instead of hitting each other, so
wanted marks (the blinking light) are rare. To see a chase, fly near a hauler by the station, press
Tab and "Mark nearest hauler wanted": the defender stays on the wanted ship through turns and
passes instead of wandering off. Do the guns pause where they should, and does the chase hold?

## P-26 · Clouds: a wall with a gap that damps, and gas that mends
- from: Q-12
- plan: docs/clouds-plan.md
- added: 2026-11-30
- passed: 2026-11-30

`npm run dev` with `?dev`, and open the designer (O). Pick the Front dust cloud by the field and turn
it into a ring round it: Hole's edge 0.7, Arc 300, a slow Spin period (180, three minutes a turn), and an effect:
dampening at 1. Pick the Gas cloud and give it nanites at 1. Then a new game (R) with traffic on and
fly to that field. Fly in fast: you sink to the cap and the fuel meter drops faster while you burn
(the dev HUD names Dampening and its amount). Wait for the gap and fly through it: no drag. Take a
knock from a rock and drift inside the gas: the hull mends slowly, then a worn module, and nothing is
charged for it. Does a slow cloud read as terrain you choose to cross, or a place to avoid? Is the
cap (40, half the floater's usual cruise of 80) and the extra fuel right for the field's rare drops, and
is 300 degrees and a three-minute turn the right wait for the gap? All four numbers are in the Tab
menu's Clouds group, and each cloud's own density and effect strengths are in the designer.

## P-25 · Ammo shortage: miners take trade runs, then move away
- from: Q-55
- plan: docs/ammo-plan.md
- added: 2026-11-29
- passed: 2026-11-30

`?dev`, open the chart (C). In the system designer, turn Planet base's ammo factory off and speed up
time. The home Station's ammo bar falls. Its miners take trade runs, then move to Ringside one by
one, saying so on the radio, and the Station's card counts them out. (A miner moves to the nearest
station holding ammo, so while Planet base still has its stock they may go there first. With fuel
on, only within a tank's reach.)

## P-24 · Program blueprints: fund the star map at Planet base
- from: Q-61
- plan: docs/blueprints-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev` with `?dev`, new game. Tab, "Dock at" Planet base: the shop's programs show the star
map as a blueprint with "fund" and its price (263). Give yourself money in the dev panel, fund it,
undock and wait for the hauler from the moon port (the time speed-up helps); dock again and the star
map is for sale. Every other station still sells every program. In the world designer, Planet
base's Blueprints group has the new "Wanted programs" list.

## P-22 · Traders: miners chase the quotes, prices on the boards, the flow log
- from: Q-58
- plan: docs/lanes-prices-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev` with `?dev`, open the chart (C), and let it run a while (or speed up time). Some
miners stop mining and run goods between stations, chasing the quotes (Tab menu, traffic: "Traffic
trades when a trade beats its mining by" sets how readily). Lane lines thicken with what moved this
hour, and each station card says how much. Dock and read the news board: goods prices from other
stations, what each sells and buys at, with how old they are. Then start `npm run flow` in the
background and read the hours in `docs/parity-log.md`. Do traders show up, and do they help the
station that's short?

## P-21 · Damage levels: a damaged thruster pushes weaker before it stops
- from: Q-20
- plan: docs/damage-levels-plan.md
- added: 2026-11-29
- off: I-2, I-3
- passed: 2026-11-29

`npm run dev`, fly the racer into rocks a few times until the main thruster sparks: it still
pushes, more weakly (60%). A few more hits: it glows hot and stops. Dock: it's repaired. In the
part designer (H, Parts page), pick the main thruster and drag "Draw it worn" under Stats to see
the three looks; "Damaged at" and "Broken at" there set where each level starts. Does the middle
level read as hurt, and is a lazier ship worth the in-between?

## P-16 · Ammo: boxes in the bay, Gun 1 runs dry, the dock restocks
- from: Q-54
- plan: docs/ammo-plan.md
- added: 2026-11-28
- off: I-1
- passed: 2026-11-29

`npm run dev`, new game in the racer (the floater's Gun 2 needs no ammo). Open the ship screen (I):
three ammo boxes sit in the bay with their rounds. Mine as you like: the boxes count down, the
lowest first. Fill the bay and dock: the ore sells and the boxes fill back to three. Then hold Space
at nothing until it runs dry: a dry click, "Out of ammo", and a grey Gun 1. Right click the bay to
try Sell ore off and a different box count. Do 3 boxes feel right next to a full bay, is the click
and "Out of ammo" enough of a sign, and do the box price and the cells they take feel fair? Tune
the rounds per box and the stations' ammo target in the tab menu's Ammo group, which also has
"Fill my ammo boxes (free)" and "Down to 3 rounds" to get to the dry click quickly; the shop's Ammo
cell buys a box's worth of rounds.

## P-23 · Gun box: a box in each gun, the reload, Gun 2 consumes
- from: Q-64
- plan: docs/gun-box-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev`, new game in the racer. Open the ship screen (I): the gun shows 20 rounds, the bay
holds 2 boxes. Hold Space at nothing until the gun's box runs out: a short reload ("Reloading" over
the ship, a clack, the gun's icon dims and clears), then the gun shows 20 again and the bay has one
box less, with its cell free. Fill the bay with ore and keep mining: the gun still fires. Dock: the
ore sells, the gun's box tops up, then the bay goes back to 2 boxes. Right click the bay and set
Keep ammo boxes to 0: the next dock leaves the bay empty for ore with the gun full. Try the floater
too: Gun 2 now uses the same boxes. With `?dev`, the Tab menu's Ammo group has "Down to 3 rounds"
(each gun's box to 3, a few shots to a reload) and the reload time to tune. Is 1.5 s a fair beat,
audible and visible enough? Does a box in Gun 2 last long enough?

## P-15 · Lanes: haulers trade goods between stations, priced by stock
- from: Q-57
- plan: docs/lanes-prices-plan.md
- added: 2026-11-28
- off: I-1
- passed: 2026-11-29

`npm run dev` with `?dev`, open the chart (C). The four lanes show as lines, with a hauler dot on
each, ringed while it waits idle. Dock at the home Station: the shop's goods show prices, and part
A costs more when the station's card shows its bar low. In the system designer, turn Planet base's
ore factory off and speed up time: part A's quote climbs at the Station, and the Station–Planet
base hauler ends up idle at Planet base with nothing worth carrying. Tune the swing, the spread,
the starting credits and the default lanes here (Parts and Haulers in the tab menu; lanes on each
station's designer page); the dev panel's Haulers group can wreck the nearest hauler to see it
replaced.

## P-20 · Gus and Pip warm up to you
- from: Q-10
- plan: docs/chatter-faces-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev` with `?dev`, a new game (a save from before has Gus and Pip as strangers again). Tab
opens the dev panel: in Traffic, set "Meetings before a regular knows you" to 1 and "Meetings
before a regular is a friend" to 2. Stay near your home base and its field: within radio range of
Gus or Pip counts as a meeting, once every five minutes, and a thanks for ore you broke loose counts
one more. "Meet the regulars once more" in the same group adds one now and shows their counts.
Listen as Gus's "Quiet. Good." becomes "You again, kid." and then "Glad it's you out here, kid." Does it feel like they
come to know you, and is the pace (3 and 10 meetings) about right?

## P-19 · AI hulls: a spawn point of five pirates in the pirate hull
- from: Q-19
- plan: docs/ai-hulls-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev` with `?dev`. In the hull designer (H), the new Templates page: add a template, say
"Raiders", role Pirate, and pick the Pirate hull for its pool (add another hull and weights to mix
them). In the system designer (O), add a child of kind "spawn point" near the start field: template
Raiders, 5 ships, side pirate, home locked. New game (R): five pirate-hull ships hang around that
point and chase you like today's pirates. Untick home locked and they go off to patrol the first
field as today's do. Does seeding the world by hand feel like it makes it more alive? The Hulls
page also has an "AI only" box under Used by, which keeps a hull out of shops and the start menu.

## P-18 · Hull blueprints: fund a hull at Planet base, the hauler brings it
- from: Q-32
- plan: docs/blueprints-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev` with `?dev`, a new game (an older save keeps its stations' old wants). Tab opens the
dev panel: "Dock at" with Planet base picked takes you there. The shop's Hulls row shows the floater
you can't buy yet: hover it for "Not sold here yet: its blueprint" and its price (1.5 times the
hull, about 2,655). Give money, click to fund it: "Paid, coming with the next hauler". Undock and
wait for the hauler to fetch it from the moon port and dock (the dev panel's Time ×30 helps). Dock
again: the floater is for sale. Is the price right for what a new hull is worth to you, and does
the wait feel like a trip's worth? The hull page in the designer has a blueprint price field to tune.

## P-17 · Nothing vanishes in view: every rule asks the screen
- from: Q-60
- plan: docs/in-view-plan.md
- added: 2026-11-29
- passed: 2026-11-29

`npm run dev`, with traffic on. Die near a busy station or field (fly into a rock at speed) and
watch the pod ride home: ships, rocks and loose ore along the way stay drawn. Zoom all the
way out near the pirate base when the black market is due: it comes in and leaves past the
screen's edge, never popping in or out. Does anything still vanish in view?

## P-6 · Auto targeting: a stale pick no longer freezes the search
- from: Q-42
- plan: docs/auto-targeting-plan.md
- added: 2026-11-27
- passed: 2026-11-28

Buy Targeting, Auto-mine and Auto targeting, set Auto targeting's Max range to 300 (right click it
in the ship screen, I) and pick a rock from a few hundred out. Mine it, then drift on the other
way: the pick behind you falls out of reach, a fresh rock gets a box behind it, and the one you
picked stays main. With several picked, only the tail grows and the box on your main target never
jumps. Then check it still feels right with Max range on Lock range: while anything is picked,
nothing is added, as before.

## P-5 · State lights and spin: throttle, approach, running low, firing
- from: Q-59
- plan: docs/live-shapes-plan.md
- added: 2026-11-27
- passed: 2026-11-28

`npm run dev`, open the designer (`?dev`), Hulls page, pick your racer. Add a thin rect along the
back, Colour change driven by Throttle, flash colour orange, glow 0.1: move the State row's throttle
slider and it brightens. Add a small circle on the nose driven by Approach, snap, on 0.2, off 0.4:
toggle Approach and it blinks. On the Parts page, add a circle on the tank's art driven by Running
low, item fuel; on gun 1's art, one driven by Firing, on 0.15, fade: press Fire and it flashes and
dies away. Add a small rect, Spin 90, driven by Approach: it winds up when Approach is on and winds
down when it's off. Save and fly: burn and watch the stripe, fly at the station and see the nose
blink, mine with auto-mine and see each gun flash on its own shot, burn the tank under a quarter and
see the lamp (fuel on). Then drop what you don't want (tools only).

## P-13 · Fuel out of view: the far station's traffic thins too
- from: Q-56
- plan: docs/fuel-plan.md
- added: 2026-11-28
- passed: 2026-11-28

The same as P-12 with the camera far from the home Station: `npm run dev`, turn on `fuel` in the
tab menu, `?dev`, set the home Station short (the Fuel group's "Nearest station's fuel to 5%" while
you're near it, or the moon port's fuel rate down in the system designer) and fly well away, with
time sped up. Fly back after a while: its traffic has thinned the same way, and its dev card on the
chart counts the miners out. Out there you hear none of it. As P-12 found, a move needs a station
within a tank's reach, so in today's world most miners stay.

## P-14 · Pricing: stations buy back at 60%, hulls are frame plus parts
- from: Q-23
- plan: docs/pricing-plan.md
- added: 2026-11-28
- passed: 2026-11-28

Start a racer, dock, open the shop. Hover a part you own: its sell value is 60% of what the shop
asks. Open Ship and locker, sell a Gun 2 from the locker: 150 credits for a 250 part. Sell ore:
the same as before. Put a hull on a station's list (world designer, Sells group, then `npm run
world`) and look at its price in the Hulls category: frame plus parts. Crash: the rebuild offer
costs the racer's frame plus its parts (1,370 with no frame price set). The buy share is a slider
in the tab menu's Parts group. Watch the AI too: a rebuild is now 1,370 to 2,430, while a drone
still costs 500 to buy and the pirate base starts with 800, so drones, pirates and poor traffic
may now be lost for good when wrecked (the plan's **Found in the build**).

## P-12 · Fuel stock: the station's tank drains, and its miners move away
- from: Q-7
- plan: docs/fuel-plan.md
- added: 2026-11-28
- passed: 2026-11-28

`npm run dev`, `?dev`, turn on `fuel` in the tab menu, and open the chart (C): every station's
card has a Fuel bar, and the station's tank art beside its hull is full. Fly near the home
Station and press "Nearest station's fuel to 5%" in the tab menu's Fuel group (or turn the moon
port's Hole rate down in the system designer and speed up time). The tank art drains to a sliver.
As its miners dock, they say they're moving to another station ("Fuel's down to 5% here. I'm
moving to Ringside."), sometimes one answers that it'll hold out, the station signs them off, and
its card counts them out one by one. Dock there yourself: "No fuel here". Does the tank read at a
glance? Do miners leave at a pace that feels like a shortage, not a stampede? Is the chatter clear
about why? The band (10% to 25%) and the target (200) are the tune's.

## P-11 · Factories, the moon port and haulers with a real supplier
- from: Q-53
- plan: docs/recipes-factories-plan.md
- added: 2026-11-28
- passed: 2026-11-28

`?dev`, open the chart. Planet base's card shows its ore factory turning ore into part A, and the
moon port's card shows fuel and blueprints at a rate (at ×1 it makes the blueprints first, then
fuel). Fund a blueprint at the Station: the next hauler brings it, and the module shows up in the
shop. In the system designer, untick Planet base's Ore factory: the Station's card says its parts
now come from Ringside. Untick Ringside's too and speed up time (dev panel, Parts, "Time ×1" cycles
×10 and ×30): the Station's part A falls, its card says "no supplier", and the shop starts refusing.

## P-10 · The workshop: buys build behind a short bar
- from: Q-52
- plan: docs/recipes-factories-plan.md
- added: 2026-11-28
- passed: 2026-11-28

`npm run dev`, `?dev`, start a racer. Tab, Parts: "Dock at nearest station" and "Give money".
Open the shop (B) and buy a gun 2: a green bar fills along its cell for about 8 s (a gun 1 is about
3 s), then it's in your bay; its tooltip says how long is left. Buy something the station lacks
the parts for: refused, same words as before. Buy something and undock before the bar fills: it
waits in your locker there. Then the chart (C; it needs the System chart program: Tab, Parts,
Give program): the Station's card shows "Workshop ×20: making …" with a ring while it builds, idle after. Does a few
seconds of build feel right, and is the bar where the eye is? The times are the numbers to tune.

## P-7 · Station frames: everything plays as before, and the frames in the designer
- from: Q-51
- plan: docs/station-frames-plan.md
- added: 2026-11-28
- passed: 2026-11-28

`npm run dev`, play a few minutes: dock, sell ore, take a block job, watch a hauler and the
pirates. It all looks and works as before. Then open the designer (`?dev`), Hulls page: the
station, the pirate base and the deposit are frames you can zoom out to, with their dock, pads,
berths and turrets as mounts. Try fitting a shop to the deposit: it's refused. On the system
designer, pick the station node: it shows its frame, and the shop lists sit on its parts.

## P-8 · Face pool: roll faces for each role, keep the ones that read as someone
- from: Q-39
- plan: docs/face-cast-plan.md
- added: 2026-11-28
- passed: 2026-11-28

`npm run dev`, open `?dev`, press F. At the top, pick a role and press Roll 24, a few batches per
role. Hover or click a face for its four moods. Do most rolls read as a person in all four moods
at 26px? Does each role look like a kind at a glance? Would you keep one in five, or fewer? Keep
the good ones: they go on the Shelf below, where you set their sway against the page's sway
preview (tick sway), and save to `src/cast.json`. Say what to tune: styles, leanings, dials.

## P-9 · Nothing vanishes in view: the camera is the viewer
- from: Q-30
- plan: docs/in-view-plan.md
- added: 2026-11-28
- passed: 2026-11-28

`npm run dev`, with traffic on. Die near a busy station or field (fly into a rock at speed) and
watch the wreck, then the pod's ride home: ships and rocks along the way stay drawn, and no rock
pops up on screen. Fly fast past a field. Zoom all the way out next to a station and wait for a
hauler to leave (that one may still vanish: step 2 fixes it). Does anything else still vanish in
view, and where was the camera when it did?

## P-4 · Auto targeting: pick and mine without clicking
- from: Q-31
- plan: docs/auto-targeting-plan.md
- added: 2026-11-26
- passed: 2026-11-26

Buy Targeting, Auto-mine and Auto targeting (or give them from the tab menu's Parts group). Stop in
a field, right click Auto targeting in the ship screen (I) and set Max range to 300: a turret
reaches about 400, so 300 is the mining setting (600 or more is for the hull's own gun). Don't click
anything: the nearest rock gets a box and the guns start; when it's mined out, the next one does.
Then right click Targeting and try Next main target: pick three rocks, mine the main one out, and
see which takes its place under Nearest, Most in front and Collision.

## P-3 · Lights in the designer: blink, glow, and out of step
- from: Q-38
- plan: docs/live-shapes-plan.md
- added: 2026-11-26
- passed: 2026-11-26

`npm run dev`, open the designer (`?dev`), Hulls page, pick your racer. Add a small circle near a
wingtip, set Colour change to snap, flash colour bright red, rest colour dark red, on 0.15, off 1.2,
glow 0.08: it blinks in the preview. Add a second on the other wingtip in green with offset 0.6: they
take turns. Set one to fade: it breathes. Save, fly, and look at traffic on the same hull: their
lights blink out of step with yours. Then drop the lights again if you don't want them yet (tools
only).

## P-2 · Hull shapes: the new kinds, the default shade, the cockpits as shapes
- from: Q-36
- plan: docs/hull-shapes-plan.md
- added: 2026-11-26
- passed: 2026-11-26

`npm run dev`, play a moment: the cockpits and the tractor look as before, and a damaged tractor's
glow still goes out. Then open the designer (`?dev`), Hulls page: copy the racer and press **Add
default shade**: a shading like the defender's appears; add an ellipse, drag its radius handles and
turn it; give it a round gradient to clear and drag the gradient's middle to one side: it looks
like a lit dome. On the Parts page, pick the dome cockpit: its glass and glint are now shapes you
can drag.

## P-1 · Click move: thrust while turning, top speed
- from: Q-29
- plan: docs/click-move-thrust-plan.md
- added: 2026-11-26
- passed: 2026-11-26

Buy reverse and strafe for the floater, set Click to move's top speed to 200 (right click the
program in the ship screen, I), then right click a spot behind and to the side. The ship should
start moving at once, sliding while it turns, and not pass 200. Also: does the slower cap make
click moves feel calmer?
