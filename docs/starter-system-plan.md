# Starter system plan: prices from the hole, ships that pay their way, four ores

*2026-12-04. Out of the starter system talks (Q-112, backlog S-113), the first on 2026-12-03 and the price
talk on 2026-12-04. Slice 1 (steps 1–4) built 2026-12-04 (Q-118); slice 2 (steps 5–8) built 2026-12-05 (Q-119); slice 3 (steps 9–11) built 2026-12-06 (Q-120); slice 4 (steps 12–17) built 2026-12-06 (Q-121). How materials grow after
this is in `docs/materials-guide.md`.*

## Why

The starter system doesn't sustain itself. Stations go into debt, haulers stand idle, the Moon stations stop
trading by the third game hour, and the user's and the bot's runs ran short of goods (S-118). The user wants to
fix this system rather than make a new one, and bring it in line with the scope the laser builds on: six
stations round the Planet and its bodies, real ores and parts, every good turned into products (*decided*). Once
that is stable, crystals and the laser come in as the new element (*decided*), and the bot tests run (S-118).

Where the premises come from:

- **Measured 2026-12-03** (`docs/flow-view-plan.md`, "Why"), no player, fuel on, seeds 2 and 3:
  - Miners sold ore at about 15.7 each, the hole pays 10, and few ore reached the hole.
  - The hole's account grew about 7,000 credits an hour: the fuel bought from it cost far more than the ore
    sold to it.
  - Miners burned about 0.46 fuel and 0.143 ammo boxes per ore sold.
  - A Moon station to Moon port round trip burned about 23 fuel and carried about 3 ore down, in a bay with
    room for 480. By hour 2, four of six lane haulers were idle, below their tank reserve (`Sim.laneReserve`).
- **Read in `src/items.json`:** part A takes 2 ore (20 credits) and is worth 16; an ammo box takes a part and is
  worth 5. So a station loses money on every part and box it makes.
- **Read in the code:** a station's price reads only its own stock against a target (`src/pricing.ts`), never
  whether its product sells or it has the money.
- **The user's own play:** the escape pod's camera, speed and early prompt (step 9).
- **The user's picture** of who pays for what (step 5): miners, haulers and defenders are their own entities.
- **Guess:** that the prices below give a comfortable system. The numbers are first numbers, "we can always
  adjust later" (the user). The Flow view (`docs/flow-view-plan.md`) with its what-if sliders is how to check
  them, and slice 1 stops for the user to look at it.

## The picture

Items marked *decided* are the user's calls. The rest is proposal.

**The start is very comfortable** (*decided*). The Planet, Planet II and the Moon, six bases, and the Moon port
as the hole. The player can get rich by mining, trading and other jobs, and pirates can pick targets without
things breaking.

**Prices come from the hole**

- **The hole is the anchor** (*decided*). Every planet and moon buys each ore at one price and sells fuel at one
  price (5, as today). A hole already trades every good at worth (`Market.fixed`); that stays.
- **A station's spread is the cost of the distance** (*decided*). It buys ore at the hole price less the carry,
  and sells fuel at the hole price plus the carry. The carry is set so a hauler's round trip pays its fuel at a
  quarter hold (*decided*). For a Moon station: about 23 fuel a round trip is 115 credits, a quarter of 480 is
  120 units, so about 1 credit a unit each way: ore about 9, fuel about 6.
- **The ore floor** (*decided*): a station's ore price never drops below the hole price less the carry. The hole
  always takes the ore off the station, so there is no silent near-zero sale.
- **Every recipe adds value** (*decided* as the direction, from the first talk): what comes out is worth more than
  what goes in, at the hole's prices.
- **Recipes with an output count** (*decided* in effect): part A from 1 ore (about 9 in, 16 out), ammo as several
  boxes from one part, still worth 5 a box, so ammo stays a real cost and the laser's "no ammo" keeps its point
  (*decided*). Today a recipe makes one of its item.

**Ore that a station won't take**

- **Refuse, don't underpay** (*decided*). Auto-sell is on by default, so a low price would run players and miners
  at a loss without their knowing. A station refuses ore only with no money to pay or no room (*decided*), and
  says so before you dock. Docking at a refusing station keeps the ore in the hold.
- **An AI miner whose home refuses** tries the next station or waits; it never flies to the hole (*decided*):
  gravity makes that trip hard, and for now only haulers make it.
- **It goes to the next station** only if that station buys, and the fuel there and home again, at the price it
  would pay, leaves at least half of what the load sells for (*decided*). A 20-ore hold at about 9 sells for
  180: up to about 15 fuel for the trip. Otherwise it mines its hold full and waits near home until the station
  buys again.

**Ships pay their own way** (*decided*, the user's picture)

- Miners, haulers and defenders are their own entities with their own money, like the player. Haulers buy low,
  sell high and buy their own fuel. Defenders differ only in not moving between stations.
- When one dies its station rebuilds it and the ship pays, into debt if need be. The station keeps rebuilding
  however deep the debt.
- A ship in debt, the player included, still gets fuel, ammo and docking. It can't buy from the shop.
- Miners in debt are a signal to us that something is too hard or needs fixing.

**Who lives where: spawn points** (*decided*)

- Spawn points are how NPC ships enter. The default system gets a few by each station, one per role (miners,
  haulers, defenders), rather than ship counts on the station. A ship's home is the station its spawn point sits
  by, and that station rebuilds it.
- A destroyed NPC ship launches an escape pod that travels to the station, where it becomes the rebuild.

**The world** (*decided*; the full tables and the rules for adding more are in `docs/materials-guide.md`)

- Four ores, in order of how common: carbon (the common stuff of every rock), silicon, iron, nickel. The hole
  pays carbon 10, silicon 14, iron 18, nickel 30.
- Where: Moon fields carbon with some silicon; Planet carbon, silicon, some iron; Planet II carbon, iron, some
  nickel.
- Six parts, one per station: Moon makes carbon fibre (carbon) and silicon carbide (silicon + carbon); Planet
  makes steel (iron + carbon) and silicon wafer (silicon); Planet II makes magnet coil (iron + nickel) and circuit
  (silicon + nickel, silicon brought in).
- Each shop makes what it sells, from parts hauled in. Recipes by family, about two thirds of the worth in the
  main part and a third in the second. Beginner gear never needs Planet II.
- An ore, a field's mix, a part and its recipe are data: a new ore later is a new item and recipes, never code.

## What to build

Four slices, each ending with a stop for the user to play. Tests for behaviour build their own small world, as
`AGENTS.md` asks; tests of the shipped files only check they are whole.

### Slice 1: prices from the hole

1. *Built.* **Recipes with an output count.** A recipe in `src/items.json` gains `out` (how many it makes, default 1). The
   factory code that runs recipes makes `out` of the item per run, the designer's item page shows and edits it,
   and the Flow view's loop test (`src/loop.ts`) counts it. Part A becomes 1 ore (`n: 1`), ammo 1 part A with
   `out: 4`. Old saves load unchanged (a recipe is not saved).
   - *As built:* the count was there already, as `yields` (factories, the item page, the Flow view's loop and
     what-if all read it), so no `out` was added: only the data changed, part A to 1 ore and ammo to `yields: 4`.
2. *Built.* **The carry, per station.** Each station with a hole on its lanes gets a carry: the fuel of a hauler's round
   trip from it to its hole, times the hole's fuel price, divided by a quarter of a lane hauler's hold. A new
   tuning value `carryLoadShare` (0.25) is the quarter. *Proposal:* work the round-trip fuel out from the lane's
   length and a hauler's fuel per distance (the same numbers trip records use, `recordFuel…` in
   `src/tuning.ts`) once at world load, not by flying it. Show it on the station tooltip under `?dev` and on the
   Flow page.
   - *As built:* `Sim.carryOf`, from each lane's straight length measured when the lanes are set
     (`Sim.setLanes`) and the rate `fuelPerLength` gives hulls nobody measured (`recordFuelFloater`), read
     whether fuel is on or off so prices don't jump with the switch. Only lanes with haulers count; the nearest
     hole wins. A station with no hauled lane to a hole (Ringside today) has no carry and so no floors. The bodies
     move, so a lane's length is the one at world load: a save loaded at another time measures again. The Flow
     page has a **Carry from the hole** table; the `?dev` station tooltip a `Carry … · ore floor … · fuel at
     least …` line.
3. *Built.* **Station prices from the hole.** In `src/pricing.ts`, a station's goods quote keeps floating with its stock
   (`stockFactor`), but:
   - its buying price for an ore never goes below the hole's price for that ore less the carry (the floor);
   - its selling price for fuel never goes below the hole's fuel price plus the carry.
   - *Proposal:* it sells ore it has no use for to haulers at the floor, so a hauler's margin on it is the carry.
   - *Proposal:* its ore price is also capped at what the part made from it is worth per ore, so a station never
     pays more for an ingredient than the product brings in (the first talk's proposal).
   - *As built:* the limits are `Bounds` on a station's market (`src/pricing.ts`: `asks` for what it sells at,
     `bounded` for what it pays), filled in by `Sim.priceBounds`. Both proposals are in. The cap is the best of
     the recipes its own factories run with that ore, at worth, less the other inputs at worth; ore it makes
     nothing from (the Moon stations, which have only a workshop) is worth to it only its floor, so it pays the
     floor and sells it on at the floor whatever its stock (a sell cap), so a hauler's margin on it is the
     carry. Ore it does make something from still floats with its stock when sold, never below the floor. The
     floor wins over the cap. The raw stock quote still sets what a
     station pays a hauler for fuel, so a station full of fuel doesn't keep buying it.
4. *Built.* **Money it has.** A station only pays for ore out of credits it holds; with too few, or no room
   (`storageFree` below one ore), it refuses (step 6 makes refusal visible).
   - *As built:* `Sim.paysFor` and `Sim.takesOre` (which replaced `roomForOre`): the dock, the ring's beam (its
     unpaid chunks counted), the refinery, traders and lane haulers all stop selling ore to a station that can't
     pay. A hole always pays. A ship on the station's own account (a defender, until step 7 gives it its own)
     pays itself and is never refused. The tooltip says "Can't pay for your N ore" where it said "No room".
   - *Tests that changed:* several tests built small worlds where a station bought on credit or a hauler's
     whole margin was ore at half price; they now give their stations the credits for the load, and two lane
     tests (`flowMeter.test.ts`) a smaller `carryLoadShare`: on a 20,000 lane the carry is under half a credit
     and rounds away. That rounding is real for very short lanes in the world too; the shipped lanes are long
     enough (carry about 1 to 2.7).

**How we'll know:** unit tests on a small built world: a station's ore price at full stock equals the floor, not
below; a station with no credits buys nothing; a recipe with `out: 4` makes four; the carry grows with lane
length. `npm run flow` and the Flow page show part A and ammo adding value and the hole's surplus above zero.
`npm test` and `npm run build` pass.

**Try it:** `npm run dev` with `?dev`, fuel on in the dev panel, Tab, **Traffic**, **Flow**, time at ×30 for a
game hour. Expect the Moon stations still trading at hour one, haulers not red, part A and ammo green. Point at a
station: its carry and ore floor show.

**Stop here for the user to try.**

*Read 2026-12-04, playing it (P-67, fuel on, seed 2, one game hour, `npm run flow -- 1 2 --fuel`):* the carry and the
floors came out as the steps intend — Station n7:0 carry 1 and ore floor 9, Station n83:0 1.5 and 8.5, Planet base
3.3 and 6.7, Ringside none — and ore does reach the hole (4,370 credits of it in the hour). What does not hold is the
trip: every lane hauler ended the hour in the red (−1,446 to −1,565 on the lanes to the hole), because a round trip
takes **13.69 goods down where it needs 28.19 to break even** while burning 32.78 fuel. The carry is costed over a
quarter of a hauler's hold (120 units) and the lanes give it about 14 ore a trip, so the loss is the load, not the
price: slice 2's supply (more ore per station, something worth carrying down) has to move before the carry or
`carryLoadShare` is turned.

### Slice 2: refusing ore, miners that move, ships that pay

5. *Built.* **Refusing, visibly.** A station that won't buy ore (no credits, no room) says "not buying ore" on its tooltip
   and in its dock screen. The player's auto-sell on docking (`Sim.unloadOre`) sells nothing there and says so
   once; the ore stays in the hold.
   - *As built:* `Sim.oreRefusal` ("no room" or "no credits", about one plain ore at its price; a hole always
     buys). The tooltip has a `Not buying ore: …` line under the name, the dock screen's locker column a note,
     and a refused auto-sell, at a pad or on a ring's beam, floats `Not buying ore: …` over the ship once a
     docking (a `bayNote`). Traffic reads the same refusal before it sets off (`DronePilot.refusedAhead`), and
     `Sim.oreBuyer` passes over a station that says it isn't buying.
6. **Where a refused miner goes.** In `Sim.oreBuyer` (`src/sim.ts`) and the miner's pilot (`src/pilot.ts`, the
   `unloading` task): if home refuses, pick the nearest station that buys, whose round-trip fuel (there and home,
   at the fuel price it would pay there) is at most half of what the load sells for there. Never a hole. With
   none, it mines its hold full, then parks near home and checks again every so often; when home buys, it docks
   and sells. A record (out of view, `src/farside.ts`) follows the same rule at its visit.
   - *Built.* *As built:* the turned-away dice (wait, deposit, mine, station, by weights) are gone; one rule,
     `DronePilot.refused`, decides, flown and as a record: the nearest station by `Sim.refusedOreBuyer` (never a
     hole, buys what is aboard now, within its fuel, and fuel there and home at its price there at most
     `refusedFuelShare`, 0.5, of what the load sells for there); else a deposit with room (kept from the dice,
     since a deposit is a buyer); else, once a load, back to the rocks; else it waits at home. The wait is
     docking at home with its pad yielded to anyone in line (`dockIdle`), looking every 10 seconds whether home
     buys; a record waits as a stay at home's dock visited again every few seconds, whose visit sells when home
     buys. It decides before the trip when the station it's bound for already refuses, and still holds
     `turnAwaySeconds` in a dock that stops buying while it's there. With fuel off the fuel costs nothing, so
     the nearest station that buys wins. The radio lines say "not buying" instead of "store's full".
     A load bought on a trade is never sold back at the station it was bought at (Q-149):
     `DronePilot.boughtAt` (saved, with `sellAt`) keeps that station, `Sim.oreSale` says the station
     takes nothing back from the load, and `Sim.unloadOre` keeps it aboard there; a load bought at
     home waits there for another buyer rather than selling back home.
7. *Built.* **Ships pay for their rebuild.** `Sim.spendBaseParts` today charges the station's own account to itself and the
   rebuilt ship starts clean. Instead the rebuilt ship carries its old account: the rebuild's price comes off its
   credits, into debt if need be, and the station is paid. The station still spends its parts on it and still
   needs them in stock: with too few, the rebuild waits.
   - **Defenders get their own account.** `Sim.accountOf` stops sending a defender's money to its station.
   - **A lost defender is rebuilt on its own.** Today it is only rebuilt while a lost miner is waiting too (the
     early `return` in `spendBaseParts`); each lost ship is rebuilt in its own turn.
   - *As built:* a lost ship waits in its station's `lostTraffic` as a `LostShip` (its hull, its credits, and
     whether it was a defender; an old save's bare hull names load as traffic with no credits). Traffic lost
     where the nearest yard has the parts is still rebuilt at once, as before, now into debt if need be; short of
     parts, it waits at that yard. A defender always waits at its home. `spendBaseParts` rebuilds the first in
     line once the parts beyond the reserve are there: the new ship takes on the old credits and pays the price
     to the station (`chargeRebuild`). The old rule that built a station a defender from nothing whenever it lost
     traffic is gone: a station has the defenders it started with, rebuilt when lost. With its own account a
     defender's fuel, ammo and repairs are its own; nothing pays it yet, so it sinks into debt (the station's
     upkeep line on the Flow page went with it).
8. *Built.* **Debt.** A ship below zero still gets fuel, ammo and docking (*proposal:* and repairs, which are a docking
   service). It can't buy from the shop: shop cells say why. The player is held to the same rule.
   - *Proposal:* the Flow view shows the total debt of all ships, since a sale on credit pays the station in full
     while the buyer goes below zero, so debt makes money. It shows the debt by role too (miners, haulers,
     defenders), because miners in debt are the signal to fix something.
   - *As built:* fuel, ammo (the dock's top-up and the shop's ammo cell) and repairs come on credit for anyone
     but a pirate, so a ship's money no longer limits them; docking was already free to a ship that can't pay its
     fee, and still is. `Sim.shopRefusal` is the shop's one rule: below zero, `IN_DEBT` ("In debt: the shop sells
     nothing until it's paid off") for modules, programs, packages and hulls; else "Not enough credits" below the
     price. Both proposals are in: `Sim.debtByRole` (miners, lane haulers, defenders, you, lost ships waiting
     counted with their role), a **Debt** table on the Flow page, and a `debt:` line in `npm run flow`.
   - *Dev tools* (dev panel, **Refusal and rebuilds**): **Fill this station** and **Empty its account** while
     docked, **Wreck nearest ship** (traffic or defender).

**How we'll know:** tests on a small world: a full station refuses and a docked miner keeps its ore; a miner
whose home refuses goes to a near station that buys and not to one whose fuel would eat over half the load, nor to
a hole; a rebuilt miner's credits drop by the rebuild price; a lost defender is rebuilt with no lost miner
waiting; a ship in debt refuels but can't buy a module.

**Try it:** `npm run dev` with `?dev`. A new dev button **Fill this station** (dev panel, while docked) fills
its storage, and **Empty its account** takes its credits. Dock with ore: the station says it isn't buying, your
ore stays. Watch its miners on the Flow page and the map go to the next station or wait. **Wreck nearest ship**
(dev panel) destroys the nearest NPC: its station's tooltip shows the rebuild, and the ship's credits go down.

**Stop here for the user to try.**

### Slice 3: spawn points and escape pods

9. *Built.* **The player's pod** (*decided*, from play). Today (`Sim.launchPod`, `Sim.movePod`, `Sim.planPod`):
   - **Camera:** it goes to the pod the moment the pod appears, with no fade.
   - **Flight:** after the explosion the pod flies to its station with at least the racer's acceleration and
     braking, as a real flight with proper speed dust, not a route timed by the clock (`podSpeed`,
     `POD_MIN_FLIGHT_SECONDS`).
   - **Prompts:** no ship or landing-pad prompt (today the launch prompt, 10 credits) until the pod is in.
   - *As built:* the camera rides `Sim.podView` from the tick the pod pops out; with a pod there is no wreck
     watch and no fade (the flash and the burst stay). The pod drifts clear for a second
     (`POD_DRIFT_SECONDS`) and until the ship has gone up, then flies itself (`Sim.flyPod`): it steers for
     the next corner round a body (`cornerToward`) or for the dock, matching the dock's motion, braking in
     time, at a bare racer's main thrust (`podAccel`, a new tuning `podThrust` as a multiplier of at least 1)
     up to `podSpeed` as its top speed; within 40 units it is in. The speed dust streams at the pod's speed.
     The route timed by the clock (`POD_MIN_FLIGHT_SECONDS`, the path) is gone. The prompt came from the lost
     ship being docked on a pad at once: it now waits undocked until the pod is in (`respawn`), and the dock
     pad readout is hidden while there is a pod.
10. *Built.* **NPC pods.** A destroyed miner, hauler or defender launches the same pod. Today an NPC loss only joins the
    nearest station's `lostTraffic` (`src/sim.ts`, where a ship is lost). *Proposal:* the pod goes to the ship's
    home station, and the rebuild (step 7) starts when the pod is in. A pod is not shot at and carries nothing.
    Out of view a pod is a trip record that arrives by the clock.
    - *As built:* `Sim.pods` (`NpcPod`, saved; an old save has none). A lost miner's pod makes for its home
      if that has a shipyard, else the nearest yard; a defender's for its home; a lane hauler's for its lane's
      first end. The pod carries the `LostShip` (hull, credits, and now its spawn point `post` and worked
      `field`, so the rebuilt ship keeps to them). It drifts a second, then is flown with the player's pod's
      flight in view, and out of view is a record placed along a straight line by the clock, in after
      `podFlightSeconds` (a flown pod's best time, speeding up and braking, or cruising at `podSpeed`); a
      record that comes into view is flown again (`moveNpcPods`, in `IN_VIEW`). In: a miner whose station
      has the parts is rebuilt at once, as slice 2 did at the moment of loss; otherwise, and a defender
      always, it waits in `lostTraffic` for `spendBaseParts`. A lane hauler's lane waits (`laneLost` at
      `POD_PENDING`) and counts down `laneRespawn` from when its pod is in. A ship the player owns, and a
      test drone, are still rebuilt at the nearest yard at once, with no pod. Pods are drawn like the
      player's, pointing the way they go; nothing targets them.
11. *Built.* **Spawn points for every NPC.** Every station's ships come from spawn points in `src/designer/world.json`, one
    per role by each of the six stations (haulers by the stations on lanes). This retires the start code that
    gives every station with a shop `trafficRacers`, `trafficFloaters` and `defenders` from the tuning
    (`Sim.fieldsShips` and the traffic start in `src/sim.ts`). A spawn point's ships keep that station as home
    (`homeLocked`) and are rebuilt there.
    - **The side and the role** (*proposal*, the `n82` mix-up: a template whose role was `cargo` made miners
      though its spawn point said defenders): the spawn point's side wins for defenders and pirates, and the
      template's role decides the rest. The designer shows the resulting job beside the spawn point.
    - The counts are first numbers, set in the designer; *proposal:* about as many miners per station as today.
    - *As built:* the shipped world has two spawn points at the centre of the field of each of the four
      stations with a shop (the Moon's two, Planet base, Ringside; the Moon port, a hole, fields nobody):
      "miners" (the Traffic template, 2 ships, no side) and "defenders" (a new **Defenders** template in
      `src/hulls.json`, racers, 1 ship, side defender), both home locked, so their home is the station by
      the field. A world with any spawn point gets no ships from `trafficRacers`, `trafficFloaters` and
      `defenders`; a world with none (the tests' small worlds, the demo) still does, so the tuning keys stay.
      **Haulers stay on their lanes** (each lane's `haulers` count): a spawn point has no lane to give
      them. `spawnJob` (`src/templates.ts`) is the side-and-role rule, read by the sim and by the designer,
      which shows "Makes …" under the side. A home-locked defender patrols its point, so the shipped
      defenders now patrol their station's field rather than round the station.

**How we'll know:** tests on a small world: an NPC destroyed launches a pod that reaches its home and the ship
comes back from there; nothing is rebuilt before the pod arrives; a spawn point with side `defender` and a cargo
template makes defenders. The player's pod: the camera is on the pod in the tick it launches; no rebuild prompt
before it is in; it arrives in about the time a racer would take. World whole-ness test: every spawn point names
a template there and sits by a station.

**Try it:** `npm run dev`, fly a racer into a pirate. Expect the camera on your pod at once, a quick flight with
speed dust, and the launch prompt only at the station. With `?dev`, **Wreck nearest ship** on a miner: its pod
flies home and the miner launches from there later.

*As built:* a dev button **Wreck my ship** (dev panel, **Refusal and rebuilds**, undocked) gives the hull out where
you are, to watch the pod without a pirate.

**Stop here for the user to try.**

### Slice 4: the world

12. *Built.* **Ores as data.** The item `ore` becomes **Carbon** (name and description; its id stays `ore`, so
    `PLAIN_ORE`, saves and every field's default drop keep working). New ore items: silicon, iron, nickel, with
    hole prices 14, 18, 30 (carbon 10). A field's mix is its `drops` list (`{ item, chance }`, which ore B uses
    today), set on the starter fields: Moon fields silicon; Planet field silicon and iron; Planet II rings iron and
    nickel, the rarer one at a lower chance. Ore B retires from the starter system.
    - *As built:* `ore` is named Carbon; `silicon`, `iron` and `nickel` are new ore items. Drops: the Moon's
      three fields silicon 0.2; the Planet field silicon 0.25 and iron 0.12; both of Planet II's rings iron
      0.25 and nickel 0.1. Ore B is gone from the items file altogether, so Bulwark's far ring and the layout
      recipes (`src/designer/recipes.ts`, `ai-quill.json`) drop nickel where they dropped ore B.
13. *Built.* **Six parts.** New part items, each with its recipe (*proposal* for the numbers, worth about 1.6 times the
    ore in it, as part A is today):

    | Part | Recipe | Worth |
    |---|---|---|
    | Carbon fibre | 1 carbon | 16 |
    | Silicon wafer | 1 silicon | 22 |
    | Silicon carbide | 1 silicon + 1 carbon | 38 |
    | Steel | 1 iron + 1 carbon | 45 |
    | Circuit | 1 silicon + 1 nickel | 70 |
    | Magnet coil | 1 iron + 1 nickel | 77 |

    Part A and part B retire.
    - *As built:* as the table, ids `carbonFibre`, `siliconWafer`, `siliconCarbide`, `steel`, `circuit`,
      `magnetCoil`, made by the ore factory kind. Part A and part B are gone from the items file.
14. *Built.* **Six stations.** Two new stations, one at the Planet and one at Planet II, so there are two at each of the
    Moon, the Planet and Planet II besides the Moon port. Each station's factory makes one part (its factory
    `targets`): Moon carbon fibre and silicon carbide; Planet steel and silicon wafer; Planet II magnet coil and
    circuit. Lanes join every station to its hole, and the haulers carry parts between bodies. Each gets its spawn
    points (step 11). Placing the new stations is the user's in the designer; *proposal:* each by a field of its
    body, Planet II's on the inner ring.
    - *Found while building:* Planet II had no station. Ringside sat at Ferrum, Bulwark's moon. *Decided*
      (2026-12-06): Ringside moves to Planet II's outer ring with its spawn points, and the two new stations
      go one at the Planet and one on Planet II's inner ring. Bulwark and Ferrum keep their fields, with no
      station.
    - *As built:* **Planet yard** (Planet field, opposite Planet base) and **Innerside** (Planet II's inner
      ring), copies of Ringside's shape, each with a miners and a defenders spawn point. Each station's ore
      factory makes its one part to stock (target 100): Moon `Station` carbon fibre, the other Moon station
      silicon carbide, Planet base steel, Planet yard silicon wafer, Ringside magnet coil, Innerside circuit.
      Planet base and Ringside keep their ammo factories. Lanes, one hauler each: the old six, plus Ringside,
      Planet yard and Innerside to the Moon port, Innerside to Planet yard (silicon for circuits), and Planet
      yard to the second Moon station. A station sits on a counted ring's first copy, as stations on fields do.
      The positions are first places: move them in the designer.
    - *As built:* a station's ore cap (step 3) now reads only the recipes its factory has a target for: with
      one part a station, the Moon's carbon-fibre station valued carbon at what steel would bring, since its
      ore factory could run steel's recipe.
15. *Built.* **Products from the six parts.** Each module family's recipe (the table in `docs/materials-guide.md`): about
    two thirds of the module's worth in its main part and a third in the second, with the inputs worth about 80%
    of the module, so it adds value. Ammo: 1 steel, `out: 10` at worth 5 (*proposal*: with steel at 45, four
    boxes would lose value; ten keep a box at 5 and the recipe above water). Hulls: carbon fibre and steel.
    *Proposal:* a project block from steel and carbon fibre.
    - *As built:* the recipes were worked out by the family table: for each module, the smallest run
      (`yields`) whose inputs, two thirds of the worth in the main part and a third in the second, rounded to
      whole parts and at least one of each, come to at most 90% of what it makes. Most make one; the small bay
      and the basic computer make two a run, the collector three and the drone tank four, so a cheap item
      never takes a whole circuit or steel. Inputs come out at 70–90% of worth. The laser sits with the guns
      until crystals come (laser slice 2). Ammo is 1 steel into 10. The block is 5 carbon fibre and 1 steel,
      and a hull is made of blocks' worth (step 16). A test checks every recipe adds value at worth.
16. *Built.* **Shops make what they sell.** A sale takes the module's recipe parts out of the station's stock; a module
    whose parts are short shows as not in stock in that shop only. Part A as the station's one currency for
    services goes: `Sim.partA`, `stockFor`, `spendPartA` and `stationPartsTarget` read the recipe of what is made
    or mended instead. *Proposal:* a repair spends a share of the module's recipe parts, by the wear mended; a
    rebuild spends the hull's recipe.
    - *As built:* the shop already made a module from its recipe at the moment of sale (the workshop every
      station frame carries), so this step was the services. `Sim.serviceParts(credits, about)` is the one
      rule: a service spends the recipe of what it mends or makes, scaled by its credits over that thing's
      worth; anything with no recipe of its own (a hull point, a rebuild, a hull, a drone, the station's own
      turrets) spends the block's recipe, carbon fibre and steel. A repaired or replaced module spends its own
      recipe, a module broken down for its parts gives its recipe back, and ammo with none in store comes out
      of its own steel. A base's fractional carry is now one per part (`partCarry`). The tuning keys keep their
      names with a per-part meaning: `stationStartParts` (now 10) of each part a station's services and
      workshop use, `stationPartsTarget` (now 40) of each service part, `stationReserveParts` (now 5) of each
      service part held back from rebuilds and projects. `serviceCreditsPerPart` is gone. A station also keeps
      at least one run of the dearest recipe its workshop may run of each part, so the command computer's 19
      circuits can be held. A hull takes the block's recipe time for each block's worth.
17. *Built.* **Saves.** `SAVE_VERSION` goes up. A save holding retired items (ore B, part A, part B) loads them as their
    worth in credits to whoever held them, and says so once.
    - *As built:* `SAVE_VERSION` 30. `cashRetired` (`src/gone.ts`) runs before `dropGone` on load and pays,
      at each good's last worth (ore B 30, part A 16, part B 90): a ship for its bay, the player for its
      lockers, a station for its stock and ore store, a lane hauler for its load, the pirate base for its ore.
      Loose ones belong to nobody and go. A `Retired goods sold: +N credits` note floats over the player's
      ship once, and the console logs the total.

**How we'll know:** the Flow page and `npm run flow` over three game hours, seeds 2 and 3: no station with an
empty part for long, the hole's surplus above zero, miners' average credits rising, every recipe green. Tests on a
small built world: a station with two parts in stock sells a module needing both and not one missing one; a field
with an iron drop yields iron. World whole-ness tests: every recipe input names an item, every station's factory
target has a recipe, every field drop names an ore. A save from before step 17 loads.

**Try it:** `npm run dev`, start at the Moon, mine: your hold shows carbon and some silicon. Sell at the Moon
station, buy Gun 2, then fly to Planet II with a tractor and mine nickel. On `?dev` Flow, watch steel go from the
Planet to the Moon shops and coils and circuits come in from Planet II.

**Stop here for the user to try.** Then laser slice 2 (Q-105) and the bot tests (S-118) can run on it.

## Needs first

- **Flow view, steps 1–6** (`docs/flow-view-plan.md`): built (Q-113, Q-114). Slices 1 and 4 are judged on it.
- **Spawn points and templates** (`docs/ai-hulls-plan.md`): built; `Sim.spawnFromPoints`, `src/designer/world.ts`.
- **Field drops** (`drops: [{ item, chance }]` on a field): built, used by ore B in `src/designer/recipes.ts`.
- **The escape pod** (`Sim.launchPod`): built; slice 3 changes it.
- Nothing here waits on an unbuilt plan.

## Not doing

- **A station paying almost nothing for ore** instead of refusing: auto-sell would hide the loss (*decided*).
- **AI miners flying to the hole** with their ore: only haulers make that trip, for now (*decided*).
- **Ship counts on the station** instead of spawn points (*decided*).
- **Ammo so cheap it doesn't count** (ten boxes at 2 or less): it would take away the laser's point (*decided*).

## Not in this build

- **A money sink** for a healthy system (S-120): parked until money piles up on the Flow view.
- **Crystals and the laser's world** (Q-105, Q-106, `docs/laser-plan.md`): after this is stable.
- **Rarer ores and the other planets** (gold, platinum, blue crystals, stations further out):
  `docs/materials-guide.md` says how they fit.
- **Hull sizes and which hulls the player can buy** (S-113's "3 sizes of hull"): later.
- **Why ships run dry with fuel on** (Q-107): may shrink after slice 1; trace it after.
- **Slice 1's open ends** (2026-12-04): Ringside has no hauled lane to a hole, so no carry and no floors; a lane's
  length is measured once, at world load, while the bodies move; and in a no-player flow run (seed 2, fuel on) ore
  now reaches the hole but lane haulers were still in the red in hour one, carrying about 14 down a trip against
  28 to break even. For the user's look (P-67) before slice 2.
- **Slice 2's open ends** (2026-12-05): a defender has its own account but nothing pays it yet (no bounty, no
  wage), so every defender sinks into debt by its fuel, ammo and repairs, and the Flow page's **Debt** table will
  show it; a lane hauler's loss is still replaced by its lane after `laneRespawn` and charged to no one; traffic is
  still rebuilt at the nearest yard, not its home (step 10 moves that); a wingman the player owns is still rebuilt
  only while the player can pay, never into debt on its own; docking stays free to a ship that can't pay its fee,
  rather than charged into debt. For the user's look (P-70) before slice 3.
- **Slice 3's open ends** (2026-12-06): lane haulers still come from their lanes, not spawn points; a ship the
  player owns is still rebuilt at once with no pod; the tuning's ship counts still start a world with no spawn
  points; pods aren't on the map or the Flow page. For the user's look before slice 4.
- **Slice 4's open ends** (2026-12-06): the new stations' places, names and the lanes between bodies are
  first picks for the user to move in the designer; Bulwark and Ferrum have no station now; recipes and part
  prices are the first numbers, to judge on the Flow page; services and hulls spend the block's recipe as
  the hull family, with no recipe per hull; the stations' parts targets (`stationPartsTarget`,
  `stationReserveParts`, `stationStartParts`) were retuned by guess, not measured.
- **Bot runs as a standing test** (Q-111): after slice 4.
