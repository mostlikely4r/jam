# Station arm plan

Written 2026-12-28, from the spec talk for Q-151 (backlog S-126). It follows `docs/station-growth-plan.md` (a station builds
a part from its own goods) and Q-150 (the stages at true size, `src/stationStages.ts`), both played and passed. It is the
frame swap that `docs/station-frames-plan.md` left for later.

## Why

The user, 2026-12-25: the size difference with the guide's station is the biggest gap, and getting from now to that pulls
them. It serves *alive without you* and *nothing comes from nowhere* (`docs/vision.md`).

What each premise rests on:

- **Home lacks iron, and so steel:** measured 2026-12-28 on the shipped world with no player, seeds 1 and 2, the first ten
  game minutes only: steel 13 of 40, iron 0 of 200. The three-hour log of 2026-12-06 (`docs/parity-log.md`) has steel 9 and iron 0.
- **A crowded berth is not the reason:** the same runs. Home's berth is in use about 9% of the time, with two haulers there 0.3%.
- **The size pulls:** the user's own look at Q-150 (P-97, passed).
- **That blocks placed one by one, and then a ship that goes for iron, are good to follow is a guess.** So the arm comes
  first, and then it stops for the user.

## The picture

*Decided*, all by the user on 2026-12-28:

- **The arm is there so home can send out its own ship for iron.**
- **It is built from blocks** that ships, or the player, tow into place.
- **Pirates can kill the iron ship, and home rebuilds it from goods.**
- **Only home grows an arm for now.**

*Decided* on 2026-12-25: today's square stays inside the new frame, the inside grows with the outside, and the mouth and
berth move out to the arm's end.

The rest is my proposal. Told to the user in the talk, without objection:

- It costs 12 blocks. The game's block is 5 carbon fibre and 1 steel, 120 s in the workshop: 60 carbon fibre, 12 steel, 24
  minutes at least. Home can spare about 8 steel at the start, so it should stall near block 8 until someone brings iron.
- It starts by itself after ten minutes short of steel. A new game always begins with the plain square.
- The old mouth, berth and shop work until the swap, and the swap waits until nobody is docking or inside.
- The beam is faster in the longer way in, so a ride takes about as long as today.

**Changed while writing the plan:** the talk said the arm grows outward from the square. It can't, if the old mouth and berth
are to go on working: the arm covers both of them, and the way in to them. So it is **put together beside the station, and
slides into place** at the swap.

## The question

After slice 1: **Is watching the arm go up, helping it along, and flying in through it worth having?** It fails if you never
notice it, if the tow is a chore, or if the longer way in annoys. After slice 2: **Do you follow the ship, and mind when it's lost?**

---

## Slice 1: the arm (Opus) *(built 2026-12-28)*

### 1. The frame

A new frame `stationArm` in `src/hulls.json`: the `station` frame with a bigger outline, and three mounts changed. All other mounts
keep their ids and places, so the layout's `spec.parts` go on fitting. `src/hulls.json` is the user's: add this one frame,
change nothing else in it, and if it holds changes that aren't yours, stop and ask.

Sizes below are world units in the station's frame, y down. Divide by 12 (`HULL_UNIT`) for the file.

- **Outline**, one closed line, checked against `checkInterior` on 2026-12-28:
  (-150,150) (-150,-214) (-130,-234) (-48,-234) (-48,-392) (-88,-432) (-170,-432) (-170,-528) (170,-528) (170,-432) (88,-432)
  (48,-392) (48,-234) (130,-234) (150,-214) (150,150).
- **Interior** (same mount). Today's rooms from the first bend on stay: bend (-2,-1) turn 2, straight (-1,-1) turn 0, the hangar and the tube.
  Before them, from the new mouth in: mouth (-2,-8) turn 0; straight (-1,-8) turn 0; bend (0,-8) turn 0; straights (0,-7) to (0,-4)
  turn 1; bend (0,-3) turn 1; straight (-1,-3) turn 0; bend (-2,-3) turn 3; straight (-2,-2) turn 1. No problems found: the mouth is at
  (-170,-480), facing -x, and the way in is 910 units against 290 today.
- **Hauler berth** (`haulerBerth`): at the head's end, the ship nose in, as Q-150 drew it (`armBerth`): x 0, y -540 less the hauler's
  nose, angle 90. Today `berthsOf` (`src/sim.ts`) only knows a ship lying along the station, with the way out to its side. Give
  the berth part's data (`src/frameParts.ts`) an optional `nose: true`: then the way out is straight back from the nose.
- **A second berth mount** `shipBerth` on the head's right end, x 220, y -480, angle 90, with no part on it. Slice 2 fits one.
- The **refinery pad, block pad, service ring and pieces outside** keep their places.

Its look is stage 1 of `src/stationStages.ts` (`ADDS[1]`, `DETAILS[1]`), drawn whenever a station's frame is `stationArm`, with the
real interior in place of `drawRooms`. The dev slider goes on working, from the station's own stage up. A test holds the frame's
outline and the drawing together.

### 2. What can grow, and when

- `StationSpec` gets `growsTo?: ShipModel`, read from the station's node in the system designer, with a select beside its frame. In
  `src/designer/world.json` set it to `stationArm` on `n7` only (*decided*: only home), then run `npm run world`. That is the
  only change to that file. The sim asks "has it a size to grow to?", never "is this home?".
- **It starts** when a station with `growsTo`, not yet that size, has held less than half its target of steel (`growthShortShare`) with
  less than one steel's worth of iron, for `growthShortSeconds` (600) in a row. Keep that count apart from `shortFor`, which goes by expansions.
- Nothing is counted during the warm-up (`warming`), so a new game never begins with an arm under way.
- `stationGrowth` off: nothing starts, no blocks are made, and an arm that stands stays.

### 3. Building it from blocks

- On `Base`: `growingTo: FrameSite | null` and `size: ShipModel | null` (the frame it has grown to). A `FrameSite` is `{ frame, base, build:
  Construction, stage: "building" | "closing" | "sliding", since }`.
- It is a third kind of project beside `Deposit` and `Battery`, told apart by its `frame`. Every place that asks `"guns" in project`
  has to know it: `siteSpot`, `siteSpotAt`, `siteOpen`, `projectPrice`, `accountFor`, `projectBase`, `buildingProject`, `placeBlock`, `catchBlocks`, the
  removal of a project's jobs, `Block.site`, `BlockJob.site`, `TripRecord.site`, `placeTo` in `src/pilot.ts` and the shop's job text
  in `src/main.ts`. Take the type out into one name (`Project`) first.
- Build: `startConstruction(12 × blockSize, purse, blockSize)`. The purse is `armPrice` (tuning, 480: 40 a block), paid by the station's own
  account, held and paid out as every project's is.
- In `buildingProject` it comes last, so a deposit the player paid for goes first.
- While it builds, steel gets a target as an expansion's does (`growthTargets`): the reserve plus what the blocks still need. So
  home's ore factory makes steel when iron comes in, and its price for iron goes up.
- **The assembly place** is the arm's own shape moved 420 to the right: x from 250 to 590, clear of the service ring, the block pad, and the
  old berth and its way in. The 12 blocks are 12 slices of the arm from its foot to its head, each filled as it is set in; the rest is
  a dashed outline (as `drawArriving` does it). `siteSpot` is the middle of the next slice, so blocks go where they show.
- The straight way from the block pad to it clears the station's corner. Check it with a flown tow pilot, a record, and the player's
  "place" order.
- Until the swap it has no collision, as a deposit being built has none.

### 4. The swap

1. **Closing**, once the last block is in. No ship is given a pad or berth (as `devPadsFull` does it); they wait in line. Ships
   docked finish and leave; an AI ship only waiting there (`dockIdle`) leaves after `dockYieldSeconds`, as when others are in line. The
   player is never pushed out. The tooltip says `The arm is ready: waiting for ships to leave`.
2. **Sliding**, once no ship is clamped, on a beam or under the roof, and none is in the space the arm will take or slide
   through. Ships staying in the dock as records don't count. It takes `armSlideSeconds` (12), eased at both ends.
3. **Done:** `size` is set, `growingTo` is null, and the frame and parts are read again. Ships in line go to the new places
   (drop their claims; they claim again). Records staying there are put at the new spot (`stayAt`). Pilots bound for it plan again.

If a ship drifts into the space while it slides, it stops there until it's clear. Nothing is ever crushed or teleported.

- `fitBody` sets `body.frame` from `spec.frame`: a base's must come from `size` on top of it, everywhere (`makeBase`, `fitBody`, `fitBaseParts`,
  loading). Never write into `spec`. The swap must not move or turn the station.
- **Collision** already goes by the outline (`stationHit`, `sweepOutline`). What still assumes a square of `STATION_HALF` is
  `src/pilot.ts` (`aimsAtPad`, `pastPadFace`, and the two circles round a station in the avoidance), `src/main.ts` (hover), and the box
  in `src/sim.ts` that a followed place is framed by. Use the frame's reach or halves there. For the plain square the numbers must come
  out as now, so that nothing else changes how it flies.
- **The beam:** its speed inside a station is `beamSpeed` × (way in ÷ 290), never below 1×. The fees stay as they are.
- `stationArm` is `size` only if the layout still says `growsTo` that frame. Otherwise the station is as the layout has it.

### 5. Seeing it

- **Tooltip** (`stationTip`): `Building: a long arm, 7 of 12 blocks`, then what it waits for, worded as an expansion's is (`Waiting for 4 steel
  (needs iron)`), or `A block waits to be towed` when one is at the pad.
- **The shop's job** reads `Long arm: 5 blocks to go`, with the deposit and pay as today.
- *Extra A.* **Radio lines** through `stationSays` (`src/chatter.ts`): when it starts (that it is short of steel and builds an arm) and when it
  stands. One line each, and only within the range other station lines have.
- *Extra C.* **Dev buttons**, in Station growth, on the station `growthStation` gives: **Start arm**, **Add a block**, **Finish arm** (all blocks in; the swap
  still runs). Each says what it did, or why it can't.
- *Extra D.* **Demo scene** `station-arm` (`src/reel/scenes/`, on `homeSim`): blocks towed in one by one, the arm slides over, a hauler takes the
  new berth, and the player rides in through it.

### 6. Saves

Raise `SAVE_VERSION`. `takeSaved` reads `size`, `growingTo` and the steel count, empty when missing. A save made before this must load, with home
square, and be able to start one. Blocks and jobs keep pointing at the same site after loading. Re-warm with `npm run world`.

### How we'll know, slice 1

Tests, on small worlds the tests build themselves:

- The frame: its interior has no problems, every room and way in lies inside the outline, and it has every mount the `station` frame has.
- Steel short with iron at hand, or for under ten minutes, starts nothing; ten minutes starts one; a station without `growsTo` never does.
- Twelve blocks finish it. The ledger adds up: parts taken are parts in, and the purse is paid out whole.
- A block for the arm is placed by a flown tow ship, by a record, and by the player's order.
- The swap waits for a docked player, and sends idle AI ships off. Afterwards the station hasn't moved, ships dock at the new mouth and berth
  and can leave, and nobody is inside a wall.
- An old save loads. One saved in each stage loads, and finishes.
- A ride in by beam takes the time it took before, within a second.
- On the plain square, the docking and avoidance tests that exist pass unchanged.

**In the background:** `npm run flow -- 4 <seed>` on seeds 1 and 2, with a line added for the arm. Write here when it started, when it
stalled, and **whether any ship towed a block with no player there**. Home has two traffic ships, so perhaps none turns tow ship. If no
block is placed in four hours, that is a finding to bring to the user, not something to patch.

*Result, 2026-12-28, at f4e1a71, seeds 1 and 2, four hours each, fuel off: no block was towed.* In both the arm started at 0.17 h, the moment the ten
minutes were up, and two blocks went to the pad within the hour and stayed there: 0 of 72 parts in after four hours. Steel stood at 11 (seed 1) and
15 (seed 2) of a target of 50, iron at 0 and 1, carbon fibre at 99 and 98 of 150. Home had 2 traffic ships and no tow ship at every hour. A floater
rolls for tow ship only once it has bought all its other upgrades, at `towShipChance` (25%) a stay. So as it is, the player tows the
arm, or nobody does. Not patched: the user's call.

**Try it**

1. `npm run dev`, open with `?dev`, start a game at home. Tab, Station growth: **Start arm**, then **Bring its parts**. Hover the station.
2. Take a block in the shop (you need a clamp), undock, press `G` at the pad and tow it to the dashed shape beside the station.
3. **Add a block** a few times, then **Finish arm**. Undock, and watch it slide over.
4. Dock again: fly in through the arm, or let the beam take you.
5. Was the tow worth doing? Is the way in too long? Did you see why it was building?

**Stop here for the user to try. The answer changes what comes next.**

---

## Slice 1b: home's ships help (cheap) *(built 2026-12-28)*

*Decided 2026-12-28, after the flow runs above:* home's ships help, slowly, so the arm grows with nobody there, and faster if you help. How is a proposal.

1. **One ship at a time.** While a base's `growingTo` is `building` and a block with no carrier waits at its pad, one of that base's own traffic ships turns
   tow ship at its next stop there. It needn't have bought its other upgrades, and there is no `towShipChance` roll. Never one if the base already
   has a tow ship (`towShareFull`), and never a ship with an owner. This goes in `considerTow` (`src/pilot.ts`), which every stop already asks,
   in view and as a trip record. It asks for a `FrameSite`, never for home by name; deposits and turrets keep today's rule.
2. **It pays its own way,** by `buyTow` as now: Tow control, then the clamp, keeping its buffer. While it can't afford them it goes on mining and selling;
   check that a `towShip` without its clamp does, in view and as a record. No gifts from the station.
3. **Any hull that takes the clamp.** Today only a `floater` turns. Home's two ships may both be something else, so look at what they are on seeds 1 and
   2 first. Go by whether the hull's mount takes a clamp, not by its name, if tow runs fly well on it; if they don't, stop and ask.
4. **It stays a tow ship** afterwards, as they do now. It must not leave home with no miner: with a single traffic ship, it doesn't turn.
5. **Slowly** means one block a stop, as now. Don't add a turn back for the next block, or a second ship.

**How we'll know:** a test on a small world for each rule: one ship turns and only one, none without a block waiting, none with a single ship, one too poor
goes on mining and buys later, and blocks go in by a flown ship and by a record. Existing seeded tests don't change; if one does, stop and ask. Then
`npm run flow -- 4 <seed>` on seeds 1 and 2 in the background, written here: when the first block went in, how many are in at each hour, and home's traffic and ore.

**Expect it to stall on steel.** After four hours home held 11 (seed 1) and 15 (seed 2), keeps 5 back, and had no iron to make more. With the two blocks at
the pad that is about 8 and 12 blocks of 12. The iron ship of slice 2 berths on the arm, so it can't help before the arm stands. If it stalls, that
is a finding for the user; don't change steel, prices or the block's recipe to get round it.

No play item that blocks: slice 2 goes on after it.

## Slice 2: the iron ship (DeepSeek)

Look: `mockups/iron-ship.html`. Before you start, read *As built* at the end of this plan, if slice 1 left one.

**The idea in one line:** it is an ordinary traffic miner (`DronePilot`) with a station for an owner, so mining, trips out of view, fuel,
fleeing and repair are the code that is there.

### Requirements

1. **Its berth.** Fit a `berth` part on `shipBerth` of `stationArm` in `src/hulls.json`, with data `keeps: "station ship"` (`src/frameParts.ts`, an optional field). In
   `freeSpot`, `dockWay` and `dockOf` (`src/sim.ts`) no other ship is given a berth with `keeps`, and `dockKind` gives this ship `"berth"` and that one's
   index. *Check:* with the hauler berth taken, a second hauler waits in line and never takes it.
2. **What marks it.** `DronePilot.stationShip: boolean` (`src/pilot.ts`), false for all others, saved and loaded beside `towShip` in `snapshot` and in the
   pilot reader. It lives in `sim.traffic`, with `ship.home` the station's id. *Check:* saved and loaded, it is still one.
3. **Building it.** On `Base`: `shipLeft: Map<PartId, number> | null`. When a station has a `keeps` berth and no station ship (none flying, none in a pod on its way
   home), it starts at 20 `carbonFibre` and 3 `steel`. Parts go in as in `buildExpansion`, but **may use the reserve**, so that a station with no steel to spare can
   still replace it. All in: the ship is made with `addTraffic(…, "floater", base.id)`, `stationShip` true, on its berth. *Check:* with 60
   carbon fibre and 4 steel it is built. With 0 steel it waits, and is built once 3 come in.
4. **Its money is the station's.** `accountOf(ship)` answers the home station's account for a station ship. So what it is paid for ore and what it pays for repairs come
   out even. *Check:* after a trip the station's credits have changed by nothing, and its iron has gone up.
5. **It shops for nothing.** `buys` is `"nothing"`. It never trades, tows, takes block jobs, goes to a rescue, or moves home (`moveHome`, `leaveIfShort`,
   `shortOfAmmo`), and doesn't count in `towShareFull`. *Check:* one test each for moving, towing and trading.
6. **When it goes.** It stays at its berth while the station has steel for half its target or more, **or** holds 10 iron or more. A new role `stationMiner` in
   `src/minds.json`: strategies `flee`, `repair`, `supply`, `standBy`, `haul`, `mine`, `docking`. New strategy `standBy`: trigger `ironEnough` ("Its station has steel or iron enough"),
   true only with an empty hold; action `standBy` ("Stays at its station's berth"), relevance 35. Write the words in `TRIGGERS` and `ACTIONS` (`src/minds.ts`), and
   the code beside `waitForHull` in `src/pilot.ts`. Out of view it is the record leg `"hold"`, which exists (`recordLeg`). `src/minds.json` is the user's: add the
   role and the strategy only. *Check:* in view and as a record, it stays with 10 iron there and leaves with 0.
7. **Where it goes.** In `pickField`, a station ship picks among the fields whose drops hold `iron` (`Sim.dropsOf`), the cheapest round trip by the costs there now, with no
   wandering. With no such field in reach it stays. *Check:* between a near field without iron and a far one with it, it picks the far one.
8. **It comes home.** Its load always sells at its own station: `chooseBuyer` sets nothing else. It unloads clamped on its berth, not at the service ring. *Check:* its iron ends in `base.ore`.
9. **Steel is made from it.** A station with a `keeps` berth keeps a steel target of 20 for its ore factory, by the same way as `feeds` (`growthTargets`, `withTargets`). *Check:* iron in, steel out.
10. **Losing it.** Killed, its pod flies home as every ship's does (`launchNpcPod`). When the pod is in, the station starts at 3: it must **not** join `lostTraffic`. *Check:* killed by
    the dev button, no `lostTraffic` entry, and a new one is built from goods.
11. **Tooltips and berth.** Two lamps by the berth, and the ship as an outline that fills while it is built, as in the mockup. The station's tooltip: `Building: iron ship, 12 of 23 parts` and `Waiting for 2 steel (needs iron)`, by the same lines as an expansion's.
12. *Extra B.* **Name and errand.** Hovering the ship shows its name (`Chatter.nameOf`, which every ship has), `Home's iron ship` with the station's name, and one of `at its berth`, `going
    for iron`, `mining`, `bringing 14 iron home`, `running from pirates`. A rebuilt ship is a new ship with a new name. *Check:* the text in each state.
13. *Extra A.* **Radio.** `stationSays` one line when it is lost and one when a new one is launched.
14. *Extra C.* **Dev buttons**, in Station growth: **Send iron ship** (goes once, whatever the stocks) and **Lose iron ship** (`wreckShip`, as `devWreckHauler` does it). Each says what it
    did, or why it can't.
15. *Extra D.* **Demo scene** `iron-ship`: it leaves its berth, mines, comes back, the steel is made.
16. **Saves.** Raise `SAVE_VERSION`. A save from slice 1 loads, and starts building the ship. *Check:* a test that strips the new fields from a snapshot and loads it.

### Don't touch, and when to stop

- Don't change how other traffic picks fields, sells or docks. The seeded tests that exist must pass without new numbers.
- Don't change `src/designer/world.json`, prices, or the drops of any field.
- **Stop and ask** if `src/hulls.json` or `src/minds.json` holds changes that aren't yours, if a record can't unload at a berth without a change to how others do, or
  if an existing seeded test changes.

### How we'll know, slice 2

The checks above, then `npm test` and `npm run build`. In the background `npm run flow -- 4 <seed>` on seeds 1 and 2: write here how many trips it made,
how much iron came home, and home's steel at each hour, beside the 9 to 13 of before. Only the Planet field and Planet II's rings
hold iron, at 12% and 25% of drops, and all are far from home, so a load will be mostly plain ore. If steel doesn't rise, that is a finding.

**Try it**

1. `npm run dev`, open with `?dev`. Station growth: **Start arm**, **Finish arm**, and wait for the ship (or **Bring its parts**).
2. **Send iron ship**, click it, and follow it out and back. Hover it now and then.
3. **Lose iron ship**. Look at the berth, and at the station's tooltip.
4. Did you follow it? Did losing it matter?

## As built, slice 1

What slice 2 needs to know, and where the build differs from the text above.

- **Where things are.** `src/stationSize.ts` holds what a frame grows from (`FRAME_GROWTHS`, data keyed by frame: blocks, shape, where it is put together) and
  `FrameSite`. The rest is in `src/sim.ts`: `countSizeShort` and `startFrameSite` (when), `frameNeeds` (parts), `swapFrame`, `slideBlocked` and `putFrameOn` (the swap),
  `frameLook` (drawing). `Project` is the one name for a deposit, a battery or a frame. Tests: `src/arm.test.ts`.
- **Berths.** The arm's `haulerBerth` has `{ nose: true }` in its berth data: a ship lies nose in and backs straight off. `shipBerth` is on the hull, empty.
- **Money.** It starts only if the station can pay the 480 and still keep `stationCashBuffer`, as for a blueprint: at zero it couldn't buy the iron it waits for.
- **Targets.** Both steel and carbon fibre are raised by what the blocks not yet made need. Iron's price isn't raised apart: at none of it the quote is at its top already.
- **Ships in line** keep their claims and places while the dock is closed, and wait at the new mouth, rather than losing them.
- **The slide** keeps its own time (`FrameSite.slid`), so it stops while a ship is in its way and goes on from there.
- **The beam** is quicker on the long way in, only past its first leg and only going in, so a ride takes what it took. A ship flying itself in by hand takes about 65 s
  from the mouth to the pad: it still flies at `handDockSpeed`.
- **Going round a station** (`stationCircle` in `src/pilot.ts`) goes by its frame's own reach, and the J bot by its outline.
- **Without `growsTo`** in the layout, a station that has its arm is the plain square again, and one still building gives back the deposits and the purse.
- **Tow ships** take a block when they stop at the station, as for any project: one that has just set a block in doesn't turn back for the next.
- **Dev panel**, Station growth: **Start arm** (gives the station the money it lacks), **Bring its parts** (now also for the blocks), **Add a block**, **Finish arm**.
  `npm run flow` has `size:` lines: started, each block, the swap, and who tows.

## As built, slice 1b

- **The rule** is in `DronePilot.considerTow` (`src/pilot.ts`), asking `Sim.frameTowWanted(base)` (`src/sim.ts`): the base's
  `growingTo` is a site still being built (with growth on) and a block for it waits at the pad with no carrier. It turns at
  the ship's next stop there, with no `towShipChance` roll and no bought-list check, on any hull whose mount takes the clamp
  (seed 1's home ships are a drone and a racer; seed 2's a racer and a floater). It asks for a `FrameSite` only, so deposits
  and turrets keep the old floater rule.
- **Keep a miner:** only when the base's own traffic fleet (`homeBaseOf` is the base) has more than one ship;
  `towShareFull` still holds the tow share.
- **Clamp unlocked:** the frame rule asks `unlocked(clamp)` first, so a ship never turns to sit unable to buy the clamp
  after Tow control.
- **Buying and towing** are the existing `buyTow` and tow-run code; nothing changed there.
- **Tests** are in `src/arm.test.ts`, in the describe "home's ships tow the arm's blocks".
- **Flow runs:** 4 game hours each on seeds 1 and 2, fuel off, run 2026-12-28; output in `runs/q156-flow-1.log` and
  `runs/q156-flow-2.log`. *Seed 1 (home's ships: a drone and a racer):* the arm started at 0.17 h, a block at the pad; by
  hour 1 there were 2 blocks at the pad and 1 tow ship at home (the drone turned at its stop). **No block went in in four
  hours** (0 of 72 parts, and no ship ever towed a block for it). Home's steel 10 → 11 → 11 → 11 → 11 of 50, ore 40 → 8 →
  11 → 4 → 0 of 200, carbon fibre 10 → 100 → 100 → 100 → 99 of 150, traffic 2 every hour. Through the first hour the drone
  was still mining and selling and had not yet bought Tow control (400), on its 400 buffer. *Seed 2 (home's ships: a racer
  and a floater):* the arm started at 0.17 h; by hour 1 there were 2 blocks at the pad and 1 tow ship at home, and it stayed
  that way to hour 4. **No block went in** (0 of 72 parts). Home's steel 10 → 13 → 9 → 9 → 8 of 50, ore 40 → 2 → 30 → 46 →
  45 of 200, carbon fibre 10 → 100 → 100 → 100 → 100 of 150, traffic 2 every hour. Not patched: a finding for the user.

## Needs first

All built: blocks and tow control, station frames and parts, interiors and berths, expansions, trip records, the demo reel.
Slice 2 needs slice 1 built and played.

## Not in this build

- An arm for any other station. Nearly all are short of steel too, and would compete for it.
- The tanks, tower and ring (stages 2 and 3), each for a need of its own.
- New rooms with something in them: the arm has a way through, no shops.
- A beam that costs more for a longer way in (*proposal* in S-126).
- Taking an arm down again.
- Hiring the player, or defenders, to escort the iron ship.
