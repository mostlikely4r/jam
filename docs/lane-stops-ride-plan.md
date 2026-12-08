# Lane stops and hauler ride plan

Written 2026-12-02, from a product talk with the user (backlog S-112). Items marked *decided* are
the user's calls; the rest is proposal, open to veto. Slice 1 (steps 1–3) *built* 2026-12-07;
slice 2 (steps 4–6) *built* 2026-12-08. It sits on
`docs/lanes-prices-plan.md` and replaces its rule that a lane has two ends.

## Why

A player can't find much without the system chart, and the chart draws only what the player has been
near. Its rings give away what a found thing goes round, so it leads from a moon up to its planet,
but nothing points down to a moon or field not seen yet. Riding a hauler gets you around without a
chart, like a bus, and is something to leave running and watch.

A bus has to go somewhere worth going. Today three of the six lanes in `src/designer/world.json`
(`l2`, `l3`, `l5`) end at the Moon port, where the player has no shop and no pad interactions
(*decided*, `docs/landing-plan.md`), and a hauler with nothing worth carrying waits at its dock. So
lanes become lists of stops first, and the ride comes on top.

Premises:

- **That riding is worth it** comes from the user's own play: they already fly beside haulers,
  matching their speed, to see where they go.
- **That a circle trades well enough to keep moving** is a guess. Slice 1 is the smallest version
  that shows it, and stops for the user.
- **The fare, the boarding hold and the radio line's timing** are guesses.
- Haulers cruise at `laneCruiseSpeed` (400), about four minutes per 100,000. Read from the code, not
  measured in flight. This plan doesn't change it.

## The picture

**A lane is a list of stops** (*decided*: the two-ends rule is scrapped)

- `stops: string[]` (station base ids, such as `n7:0`) replaces `from` and `to`. After the last stop
  comes the first again. Two stops is today's back and forth.
- At least two stops, and a station at most once per lane (proposal), so `LanePilot.bound` still says
  where on the lane a hauler is.
- Haulers stay on their lane, own their account, never trade at a loss and wait when nothing pays,
  as today.

**Where the shipped lanes go** (proposal for the routes; *decided*: haulers must go some place you
can do something, or make a round trip)

| Lane | Stops | Haulers |
|---|---|---|
| `l1` | Station `n7:0` → Planet base `n10:0` → Moon port `n81:0` | 3 (today's `l1`, `l2`, `l3`) |
| `l5` | second Station `n83:0` → Station `n7:0` → Moon port `n81:0` | 2 (today's `l5`, `l6`) |
| `l4` | Ringside `n24:0` → Planet base `n10:0` | 1, as today |

*Built differently (decided at the build, 2026-12-07):* by the build the world had grown to 11
lanes, the Moon port had become the hole, and `l7`–`l11` weren't in the table. The user chose to
fold them into circles too, so no lane turns round at the Moon port:

| Lane | Stops | Haulers |
|---|---|---|
| `l1` | Station `n7:0` → Planet base `n10:0` → Moon port `n81:0` | 3 (was `l1`, `l2`, `l3`) |
| `l4` | Ringside `n24:0` → Planet base `n10:0` → Moon port `n81:0` | 2 (was `l4`, `l7`) |
| `l5` | second Station `n83:0` → Station `n7:0` → Moon port `n81:0` | 2 (was `l5`, `l6`) |
| `l8` | Planet yard `n92:0` → Innerside `n95:0` → Moon port `n81:0` | 3 (was `l8`, `l9`, `l10`) |
| `l11` | Planet yard `n92:0` → second Station `n83:0` | 1, as it was |

`l2`, `l3` and `l6` go. The first circle: ore to the city (Planet base), parts on to the Moon, fuel
home. What a hauler really carries is still decided by prices. No lane turns round at the Moon port.

**How a hauler trades on a circle** (proposal)

- The **stops ahead** of a stop are the others, in travel order.
- **Sell** as today: whatever fetches more here than it cost.
- **Buy** first the blueprints any stop ahead has on order, then the goods that sell for more at any
  stop ahead, best margin per cell first, within today's bay room and fuel reserve. A good's margin
  is the best over the stops ahead.
- **Go** to the next stop when something aboard sells at a stop ahead, or when a load it has room
  and money for waits on a later leg: from a stop ahead to one after it, up to and including this
  stop. Otherwise wait `laneWait` and ask again.
  *Built wider:* from a stop ahead to any other stop of the lane, this one too. With the rule as
  written, a hauler at A on A → B → C waits for good when the only work is a blueprint from C for B
  (C → B is past A again), so the lane stops with work on it. For two stops it is the same rule.
- With two stops this is exactly today's rule.

**The ride**

- **Your ship docks to the hauler and comes along** (*decided*).
- **Boarding is at a station**, while a hauler is in and has a load to go with. The station screen
  shows `Ride along to Moon port, 5 credits`: the next stop's name, never where it is (*decided*).
  The row is there from the start of the game.
- **It's cheap** (*decided*). Proposal: `rideFare` 5 credits a leg, from your account to the
  hauler's, paid as it leaves each stop.
- **You stay on until you get off** (*decided*: get off at the city or the park, or ride the round
  trip home). Staying aboard needs no input.
- **The Moon port is the sight:** you ride down, stay aboard and ride up again. You can't get off in
  a pull your ship can't climb out of. `docs/landing-plan.md` says the starting floater can't
  lift off the Moon.
- **A hauler with a rider doesn't get stuck** (proposal): after one `laneWait` with nothing worth
  carrying it flies to its next stop anyway. It still never trades at a loss.
- **An oblivious player learns it's possible** before the starting station gets boring, but not as
  the first thing (*decided*). Proposal: after three ore sales, the next time a hauler is loading at
  the station you're docked at, its pilot says once on the radio that there's room to ride along.

## The build

### Slice 1: lanes as lists of stops

**1. The data.** *Built.*

- `LaneSpec` (`src/sim.ts`) and `Lane` (`src/designer/world.ts`) get `stops` in place of `from` and
  `to`. `readLanes` reads an old lane's `from` and `to` as two stops, so saved layouts still load.
- One helper says whether a lane can run: every stop is a station in this world, with no repeats
  and at least two. `lanesFor` (`src/designer/link.ts`) and `Sim.setLanes` use it. A lane with a
  missing stop is left out whole, as today.
- `laneEnds` becomes `laneStops(hauler): Base[] | null`, and a new `nextStop(hauler, here)` gives
  the following one. Move every reader over: `fetchedByLane`, `servedByLane`, `laneTrade`,
  `lanesRoundTripped`, `runLanes`, `addLaneHauler`, `fitLaneEngine`, `laneArrived` (all
  `src/sim.ts`), `LanePilot.update` (`src/pilot.ts`), `src/chart.ts`, `src/profile/flow.ts`,
  `src/profile/start.ts` and `src/designer/recipes.ts`.
- `fitLaneEngine` looks at every stop, so a hauler with a landing site anywhere on its circle gets
  the engine for it.
- `addLaneHauler` starts a lane's first haulers at its stops in turn, so three on a circle begin
  spread out. A replacement for a lost one starts at the first stop.
- `lanesRoundTripped` asks for one arrival more than the lane has stops (three for two stops, as
  today) and leaves a lane out by its longest leg.
- A save's hauler whose lane is gone goes the way `runLanes` takes it today. One whose `bound` is no
  longer a stop of its lane is bound for the lane's first stop.

**2. Trading on a circle.** *Built.* The rule above, in `laneTrade`, for flown haulers and records alike
(`laneStay` calls it). `laneArrived` sends a record to `nextStop`.

**3. The designer, the dev chart and the shipped lanes.** *Built.*

- `laneRows` (`src/designer/designer.ts`) shows each lane through a station as its stops in order,
  each a select, with a button to add a stop, one to remove a stop, the hauler count and the lane's
  ×. A lane down to two stops can't lose one.
- `drawLanes` and the dev chart draw every leg. A two-stop lane is one line. A station's card names
  the lane's other stops.
- Edit the lanes in `src/designer/world.json` to the table above and run `npm run world`. That file
  is the user's: check `git status` first, change only `lanes`, and ask if it holds changes that
  aren't yours.

**Stop here for the user to try.** Do the circles keep moving, or does a hauler sit idle? Are the
routes right?

*Slice 1 as built (2026-12-07):*

- The lane rule, the world table and `lanesRoundTripped` are as above, with the two changes marked
  *built differently* and *built wider* in **The picture**.
- A station's carry (`carryOf`) is the fuel for once round a lane through a hole, not twice the
  straight line to it. For two stops it is the same. On a circle it is longer, so the floors and
  spreads of the stations on circles went up.
- The first warm-up of the new world (`npm run world`, one game hour): 38, 20, 55 and 30 arrivals
  on the four circles, 8 on Planet yard–second Station. Every lane moved.
- Stops are edited in the designer's station page. The other stops of a lane show on the dev
  chart's station card as `Lane to B, C`.
- Saved layouts with `from` and `to` lanes (such as `src/designer/layouts/ai-quill.json`) load as
  two stops and are left as they are on disk.

### Slice 2: the ride

**4. Aboard.** *Built.*

- `Ship.riding?: { hauler: Ship }`, on the player's ship only.
- Each tick, after the hauler has moved, the ship takes its position, speed, heading and frame, with
  previous values set so drawing stays smooth. It is drawn on top of the hauler, at its middle.
- While riding, the flight controls, guns, tractor and flight programs do nothing, the ship burns no
  fuel, and it isn't docked. It adds no weight to the hauler (proposal), so landings fly as they do
  today. The camera, the ship screen and the chart work, and places and bodies passed are
  discovered as in flight, since `discover` reads the ship's position.
- It collides with nothing, shots pass it and fighters don't pick it. The hauler is as open to
  attack as ever.
- A hauler with a rider is always flown, never a trip record, wherever the camera is, and doesn't
  answer fuel calls.
- `src/farside.ts` lists any new step part, as in view only: the rider is always on a flown hauler.

**5. Boarding, stops and getting off.** *Built.*

- `Sim.rideFrom(ship)` gives the hauler the docked player can board, or null. It needs a hauler
  docked at the same station that has traded, isn't waiting and isn't on a rescue. With several, the
  one that leaves first.
- While the player is docked where a hauler is loading, its stay lasts at least `rideHold` (20 s,
  proposal), so there's time to see the row and press it.
- The row is greyed, with the reason, when you can't pay, your drones are out, or you're towing.
- Boarding undocks the player from their pad and puts them on the hauler. The first fare is paid when
  it leaves.
- While riding, a small panel shows the next stop's name, the fare and **Get off**.
- **Get off** lets go: the ship keeps the hauler's speed and is moved clear of its outline. At a
  station it is set off the station's way in, matched to the station, and docks as usual.
- Get off is greyed, with "Too heavy to lift off here", inside a body's pull that is stronger than
  your main thrusters (`pullAt` against `Drive.pushOf`, or the same sum for the player's ship).
- **Can't pay the next leg:** you're let off at that stop, unless Get off is greyed there. Then the
  leg is free.
- **The hauler is wrecked, or removed** by `runLanes` or by the haulers setting: you're let go where
  you are, at its speed, unhurt by the wreck.

**6. Saves and the radio line.** *Built.*

- `riding` is saved by the hauler's ship. Raise `SAVE_VERSION` by one (29 today; check it at the
  build). An older save loads not riding. If the hauler isn't in the save, the ship loads let go.
- The radio line, in `src/chatter.ts`, said once per game. What it has said and the count of sales
  are saved. With `tuning.chatter` off there's no line, and the row still shows.
- Tuning: `rideFare` 5 and `rideHold` 20, in the tab menu beside the lane hauler's settings.
- A `?dev` button in the dev panel, **Hauler here**, brings the nearest lane hauler to the player's
  station, loaded and ready to leave.

*Slice 2 as built (2026-12-08):*

- The row and the riding panel sit on the dock bar at the foot of the screen (beside Launch while
  docked), not inside the shop, so the row shows without opening the shop. Boarding is pressing it.
- While riding, the ship is out of `Sim.ships`: nothing pulls, shoots, steers round or picks it.
  It skips its own docking, flight, body contact and gunnery each tick, and after every ship has
  moved it takes the hauler's place (`Sim.ride`). Clamp and drone keys do nothing aboard.
- "At a station", for getting off, is the hauler on a pad or berth there, in line, on the beam, or
  in a dock zone of the old kind. Anywhere else you're let go at its speed, set clear of both
  outlines: straight up out of a body's pull, else off the hauler's side.
- The three-sales count is the ship's own `trips` (a hold sold empty), which saves with it. What
  the radio has said is `Sim.rideHintSaid`.
- `rideHold` counts from the hauler's trade at the stop, so a player who docks late gets what's
  left of it. A hauler's `waited` (its one wait with a rider) is saved; when it traded isn't.
- `SAVE_VERSION` is 31.

## How we'll know

**Slice 1**, in `src/lanes.test.ts` and the designer's tests, on small worlds the tests build:

- A hauler on three stops visits them in order and comes round to the first, flown and as a record.
- It buys at A what only C wants, carries it past B and sells it at C.
- It leaves A empty when the only load worth carrying runs from B to C, and waits when none is.
- A blueprint ordered at B and made at C reaches B.
- A two-stop lane trades as before: the existing lane tests pass with only their data changed.
- An old `from`/`to` lane reads as two stops. A lane with a repeated or missing stop doesn't run.
- A landing site at any stop gets the hauler its engine.
- Three haulers on a three-stop lane start at three stops.
- `src/profile/flow.ts` run in the background, logged to `docs/parity-log.md`: moves and waits per
  lane, before and after. It never gates done.

**Slice 2**, in a new `src/ride.test.ts`:

- Boarding, one leg and getting off: the fare moves from you to the hauler, and no fuel is burned.
- A round trip with no input ends back at the first station.
- The row names the next stop, and isn't there for a waiting hauler.
- Getting off is refused in a pull the ship can't climb, and allowed in one it can.
- Out of money: let off at a station, carried free from the landing site.
- A hauler with a rider leaves after one wait, stays flown with the camera far away, and answers no
  fuel call.
- The hauler wrecked or its lane removed: the ship is free, whole, at the hauler's speed.
- A save made while riding loads riding, and an older one loads not riding.
- The radio line comes once, after the third sale, and not again after a load.

Full check: `npm test`, then `npm run build`.

**Try it, slice 1:** `npm run dev` with `?dev`. Open the chart (C) and speed time up. Three haulers go
round Station, Planet base and Moon port, and two round the second Station, Station and Moon port.
Look for rings on haulers that wait. In the designer, open a station's Trade lanes and add a stop.

**Try it, slice 2:** `npm run dev` with `?dev`, dock at the Station, press **Hauler here** in the dev
panel (Tab), then **Ride along**. Watch the trip, stay aboard through a Moon landing and ride home.
Ride again and get off at Planet base. Is it nice to leave running?

## Needs first

- Lane haulers and their records (`docs/lanes-prices-plan.md`), the landing site
  (`docs/landing-plan.md`) and berths for haulers (`docs/docking-plan.md` step 4, Q-79). All built,
  checked 2026-12-02. Q-79's play item P-53 is still open, so slice 1 waits for it.

## Not in this build

- Boarding a hauler in flight, riding traffic, and wingmen riding along.
- A lane that calls at one station twice on a round.
- Timetables, and choosing a destination.
- Any shop or pad interaction at the Moon port.
- Changing hauler speed.
- The bigger picture this is the first piece of: S-113.

## Not doing

- **Leaving your ship behind and travelling as a passenger.** The ship comes along.
- **Showing the next stop on the chart.** You learn where it is by going.
