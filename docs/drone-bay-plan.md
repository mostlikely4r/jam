# Drone bay plan

Written 2026-11-30, from a product talk with the user (backlog S-105). Items marked *decided* are the
user's calls; the rest is proposal, open to veto. Slice 1 (steps 1–3) is *built* (2026-12-01, Q-87);
slice 2 (steps 4–7, Q-88) is not.

## Why

Today's "drones" are bought ships that fly their own trips as traffic for you (`DronePilot`,
`Sim.buyDrone`, `tuning.dronePrice`). The user wants a different thing (*decided*): drones that are
**gear, like guns**. They launch from your ship, use your fuel (and ammo, for types that shoot) and
work beside you: shoot rocks, grab ore, attack ships, haul blocks to your clamp, depending on the type.

The first type is the **collector** (*decided*). The idle-mining target in `docs/vision.md` already
pictures "drones or a tractor bring it into the hold". The collector tests whether drones filling
your hold while you look away feels better than the tractor alone.

Premises:

- Where it comes from: the user's own picture of the idle-mining moment, and the wish for gear that
  works for you.
- What's a guess: that a drone throwing ore at your ship is fun to watch and pays off next to the
  tractor. The numbers are guesses too: work radius, throw speed, drone tank, refuel rate.
- That's why step 3 stops for the user to try before the shop, designer and tweak work goes in.

## The picture

**A drone is a small frame carrying ordinary parts** (proposal, agreed in outline).

- The collector is a tiny hull, `collector` in `src/hulls.json`, whose mounts carry:
  - a small engine;
  - turn thrusters;
  - a tractor (the cone `tractor`);
  - a new tiny fuel tank, `droneTank`.
- Its behaviour comes from those parts plus one new pilot, `CollectorPilot`. A later combat drone is
  another small hull with a gun, flown by its own pilot, with no change to the bay.
- The hull is `aiOnly`, with a new hull use `bayDrone` (named "Bay drone" in `HULL_USE_NAMES`), so
  no yard sells it and no traffic flies it. The hull art is a small placeholder the user redraws
  (`docs/hull-art-guide.md`).

**Two items: the bay and the drone** (*decided*: separate items)

- **Drone bay** (`droneBay`, `type: "module"`, a new part kind `droneBay` in `src/parts.ts`). It
  goes on a new mount type `drone bay`. Its capacity is a part stat, `drones: 2`, edited in the
  part designer like a tank's `tank` (*decided*: a module property, set in the part designer;
  the first bay holds 2).
  - Proposed numbers: about 300 credits, recipe 15 parts A at the workshop, shape 2×2.
  - Tweaks on the item: see **Tweaks**.
- **Collector** (`collector`, a new item type `drone` in `ITEM_TYPES` in `src/items.ts`, with
  `hull: "collector"` naming the frame it launches).
  - Proposed numbers: about 80 credits, recipe 4 parts A at the workshop, shape 1×1.
  - It isn't fitted to a mount. It rides inside a drone bay, or in the cargo grid, or in a locker,
    like any item.
- **Where a drone sits** (proposal): on the bay's module, as `Module.drones?: DroneAboard[]` in
  `src/fitting.ts`, beside `loaded`. Each entry is `{ item, wear, fuel }`. It takes no cargo
  cell, the same way a gun's box doesn't (`docs/gun-box-plan.md`).
  - At most `drones` entries per bay.
  - A drone bought, or moved in from the cargo grid in the ship screen, goes into the first bay with
    room. A bought bay comes empty.
- **Which hulls get the mount** (proposal): the floater and the racer each get one empty `droneBay`
  mount, `types: ["drone bay"]`. A new game looks exactly as today until you buy one.

**Launch and recall** (*decided*: hands-off, one key)

- **One key turns the drones active or inactive** (*decided*). Proposal: **V**; G is the clamp,
  K goes to the program screen in `docs/computer-plan.md`. It toggles `ship.dronesOut`.
  - Out: each drone in a working bay launches from the bay mount's spot, one every half second.
  - In: every drone flies home.
  - A floating word ("Drones out" or "Drones in") shows over the ship, and the key does nothing
    with no bay or no drone aboard.
- **A launched drone is a real `Ship`** with `owner` set to your ship. It's flown by
  `CollectorPilot` and kept in a new `sim.bayDrones` list, apart from `sim.drones` (the wingmen).
  It knows its bay: mount id and slot.
- **Home is the bay.** A drone docks when it's within reach of the bay mount's spot. Its ship is
  removed, and its entry goes back on the module with the fuel and wear it came back with.
- **Collisions** (proposal): a drone never collides with its own ship or its fellow drones. Your
  shots pass through your own drones, the same `ownerRoot` rule auto-targeting already uses. Rocks,
  other ships and their shots hit it as they hit any ship.

**What the collector does** (*decided*: the collision course, not fly-back)

- **Its work area**: a circle round your ship, `droneWorkRadius` (proposal: 600, a guess, larger
  than `tractorRange` 175, so it works past where your own beam reaches).
- **Picking ore**: it picks the nearest loose ore in that circle that nobody holds (`ore.caughtBy`
  empty) and nobody has just thrown. It flies there and catches the ore with its tractor
  (`caughtBy` = the drone).
- **The throw.** Once the ore is caught and close (proposal: within 40):
  - It sets the ore's velocity to your ship's velocity plus `droneThrowSpeed` (proposal: 60, a
    guess) aimed at where your ship will be when the ore arrives.
  - It lets go and marks the ore `thrownBy` with a time.
  - It carries nothing home (*decided*). Your ship's normal pickup (`collectOre`, by touch) takes
    the ore in, and your own tractor catches it too if fitted.
- **A miss**: ore that misses drifts on. Once it's been thrown longer than `droneThrowSeconds` ago
  (proposal: 8), any drone may catch it again.
- **The drone holds no ore.** It has no cargo bay. `collectOre` and `tractorOn` skip bay drones, so
  it never fills a hold of its own.
- **Nothing to do**: with no ore in reach, or your bay full (`cargoSpace` 0), it holds station
  beside your ship. It doesn't throw ore you can't take.
- **Who it can't help**: drones work only while your ship is outside a station. Docking and map
  trips recall them (below).
- **No guns, no fleeing** (*decided*). Calling them back when a pirate is near is your choice.

**Fuel** (*decided*: its own tank, refilled from the ship)

- A drone burns fuel from its own `droneTank` the way any ship does (`burnFuel`). Proposed
  capacity: 2, set like `smallTank`'s `tank: 10` in `src/parts.ts`.
- It comes home on its own when its fuel is below what it needs to get back plus a margin
  (proposal: a quarter of its tank).
- **In the bay it refuels from your ship's tanks** (*decided*) at `droneRefuelRate` (proposal: 0.5
  fuel a second). The fuel moves from your tanks (`burnTanks`) into the drone's entry, so nothing
  is made from nowhere.
  - While `dronesOut` is on, a full drone goes out again.
- **The fuel reserve tweak** (*decided*: default 50%): drones take fuel only while your ship's fuel
  is above the bay's reserve. Below it, a drone that comes home stays in until you refuel.
- With `tuning.fuel` off, drones fly free, like everything else.

**Leaving with drones out** (*decided*: auto-recall, the trip waits)

- **Docking or starting a map trip with drones out recalls them first.** The docking or trip waits
  while they come in, and you can watch them. Proposal: the docking or autopilot step holds until
  every drone is in or can't come (fuel 0, or destroyed).
- **Flying away by hand**: drones follow you home to the bay. One that runs dry drifts as a ship
  with an empty tank. Fly onto it to take it back in, if the bay has room.
  - If it's left beyond `oreForgetDistance`, it's lost (*decided* earlier: for this slice, left
    behind means lost).
- **The dock**: drones never stay out while you're docked. Docking with drones out also turns
  `dronesOut` off.

**Destroyable** (*decided*)

- A drone has hull points: `hull` on the collector's `HullInfo` (proposal: 20).
  - Rock hits and shots damage it as any ship.
  - At 0 it's wrecked through the usual `wreckShip`. Whatever survives drops as loot (the fitting
    plan's rule), which is the "little scrap". Its entry leaves the bay for good.
- **Pirates** (proposal): `isDanger` and pirates' target choice treat a drone as its owner. A
  pirate that would go for you will shoot your drones too.

**Tweaks** (on the `droneBay` item's `tweaks`, like the cargo bay's Keep ammo boxes)

- **Collect: Any loose ore / Targeted only** (*decided*: a tweak; default Any, proposal).
  - "Targeted only" picks only loose ore that is in your ship's `targets`.
  - With none targeted, the drones hold station.
- **Fuel reserve: 0% / 25% / 50% / 75%** (*decided*: default 50%).

**The shop and the hull's defaults**

- **Both items are sold at home** for this slice (*decided*). Built at the home station's workshop
  from their recipes, they show in its shop like any module and item, and replacement collectors
  are bought the same way. No unlock tier.
- **A hull's default equipment can come with drones in its bays** (*decided*).
  - The mount field `defaultInside?: PartId[]` (`docs/designer-defaults-plan.md`, the one field
    for what a default part holds; it replaced this plan's own `defaultDrones`) holds
    them. It's edited in the hull designer (`src/designer/hulls.ts`) next to the mount's default
    part, and shown only when that default is a drone bay.
  - A bare hull from the yard, a new game and every AI ship then start with those drones in that
    bay, full of fuel, the way a default tank comes full.
  - AI ships carry them but don't launch them in this build.

**Names** (*decided*)

- Every player-facing "drone" that means today's bought ships becomes **"wingman"**. That covers:
  - the shop cell (`src/main.ts`, "Earns for you");
  - the radio names (`src/chatter.ts`, "Your drone 1" → "Your wingman 1");
  - `HULL_USE_NAMES.drone` and the templates name;
  - the tab menu group "Drones".
- Code names (`DronePilot`, `sim.drones`, `dronePrice`, the `drone` hull) stay as they are; the
  AI designer plan turns `DronePilot` into roles.
- "Drone" from now on means bay drones.

## The build

### Slice 1: a collector you can try

**1. The items and the mount.** *built*

- In `src/parts.ts`: the part kind `droneBay`, the `drones` stat and the `droneTank` part
  (`kind: "tank"`, `tank: 2`). `drones` goes into `PartStats` so the parts page edits it.
- In `src/items.ts`: the item type `drone` with its `hull` field.
- In `src/items.json`: `droneBay`, `droneTank` and `collector`, with recipes, prices and icons.
- In `src/hulls.json`:
  - the `drone bay` mount type and `partMounts.droneBay`;
  - the `collector` hull (mounts with defaults: `floaterMain`, `turnThrusters`, `tractor`,
    `droneTank`; `aiOnly`, `usedBy: ["bayDrone"]`, `hull: 20`);
  - an empty `droneBay` mount on the floater and the racer.
- Run `npm run world` if the world file needs re-warming.
- `Module.drones` in `src/fitting.ts`.
- The ship screen (`src/inventory.ts`) shows each drone in the bay as its icon on the bay's tile,
  with its fuel. Dragging a collector from the grid onto the bay puts it in, and dragging it out
  takes it out.

**2. Launch, collect, refuel, recall.** *built*

- `ship.dronesOut` and the V key (`src/main.ts`).
- `sim.bayDrones` and `CollectorPilot` in `src/pilot.ts`, covering:
  - the work circle, the throw and `thrownBy`;
  - holding station;
  - going home on low fuel;
  - docking into the bay and refuelling there against the reserve.
- The collision exceptions with the owner, and pirates treating drones as their owner.
- The auto-recall: docking and map trips wait. Picking up a dry drone by touch.
- A wrecked drone leaves the bay.
- New tuning in `src/tuning.ts`, in a new tab-menu group "Bay drones":
  - `droneWorkRadius` 600
  - `droneThrowSpeed` 60
  - `droneThrowSeconds` 8
  - `droneRefuelRate` 0.5
  - `droneLaunchGap` 0.5
- The fuel reserve tweak on the bay item. "Collect" waits for step 5, so it always reads Any.

**3. Saves and the dev button.** *built*

- `SAVE_VERSION` goes from 22 to 23, and `Module.drones` is saved.
- A save made with drones out stores them as if docked: the fuel and wear they have, back in their
  bay. `dronesOut` is saved too, so they launch again on load.
- An older save loads with every bay empty (there were none).
- A `?dev` button in the dev panel, **Give drone bay**, fits a drone bay with two full collectors
  on your ship's drone bay mount (the "Give" pattern of `devSet`).

**What changed from the plan in slice 1** (built 2026-12-01):

- `SAVE_VERSION` went from 27 to 28, not 22 to 23: the plan's numbers were stale. Drones out are
  saved as a list of `{ owner, mount, aboard }` beside the ships and put back in their bays on load,
  rather than by copying the ship.
- Ore a drone threw carries `thrownAt` (the clock time), not `thrownBy`.
- The fuel reserve tweak is `reserve` on the `droneBay` item, kept under the ship's `drones` picks
  (`DRONE_TWEAKS`), as the cargo bay's are under `cargo`. Right click on the bay in the ship screen.
- `droneTank` fits the ordinary `fuel tank` mount type; no mount type of its own.
- The collector hull has `weight: 0.5` (a guess, to make it nimble) and no computer: its pilot needs
  none. `fitting.test`'s "every hull has a computer" check skips bay drone hulls.
- The collector's tractor is on while its owner has room (`cargoSpace` > 0); the ship's own pickup
  and tractor are unchanged. A drone holds no ore because it has no cargo bay.
- Docking waits through `Sim.dockedAt`: while a ship has a drone out that can still come home (fuel
  left, not going up), it doesn't count as docked, and being in a dock recalls the drones. A course
  (`ClickPilot`, a map trip) holds with its controls off and recalls them the same way.
- A drone taken out of the bay to the cargo grid gives its fuel back to the ship's tanks (an item holds
  none); one moved in starts empty and fills from the tanks. A bay with drones aboard or out can't
  come off its mount or be sold.
- A dry drone doesn't call for fuel and nobody comes to fill it: you fly onto it.
- Bay drones aren't wingmen: they're in `sim.ships` (drawn, shot at, targetable), but not in the
  flown `pilots` list, so selling, repairs, rescues and records never touch them.
- The ship screen shows each drone on the bay's port, dimmed while it fills; the tooltip lists fuel,
  how many are out and the room left. Drag a drone icon to the grid or locker; drag a collector onto
  the bay, or press "To drone bay".
- New tuning group "Bay drones" with the five sliders; `farside.ts` lists the four new step parts and
  `CollectorPilot` as running everywhere (they only ever work round the player).

**Stop here for the user to try** (a play item, P-46). Is watching ore come at you fun? Does it beat the
tractor alone? Are the radius, throw speed and fuel right? Tune them in the tab menu's Bay drones
group.

### Slice 2: the shop, the hull's defaults, the Collect tweak, the names

**4. Sold at home.** *built*

Both items are in the home station's stock and recipes, as modules are today.
Buying a collector with a bay that has room puts it in the bay. Otherwise it goes into the cargo
grid like any item.

**5. The Collect tweak.** *built*

Any / Targeted only, read by `CollectorPilot`.

**6. Hull defaults.** *built*

- Drones in `Mount.defaultInside` and the **Comes with** editor for a drone bay in the hull
  designer (the field and the turret's case come from `docs/designer-defaults-plan.md`).
- Every way a ship gets its default fit fills those drones (`makeShip`, the yard's bare hull, the
  pod's bare-hull choice).
- The designer's Save writes it into `src/hulls.json`.

**7. Wingman.** *built*

The player-facing renames under **Names**.

**What changed from the plan in slice 2** (built 2026-12-03):

- The shop has a **Drones** header of its own, between Cargo bays and Fuel tanks
  (`SHOP_CATEGORIES` in `src/shop.ts`), with a cell per drone item the station lists. It wasn't
  said where the collector shows; the bay's own cell stays under Cargo bays.
- A station's shop lists (`unlocked`, `wanted`) now hold drone items as well as modules:
  `src/designer/world.ts` keeps them and the designer's Blueprints lists offer them
  (`saleItems()`). The plain home's station sells the lot, drones included (`src/home.ts`).
- `saleRecipe` (`src/sim.ts`) is the recipe of a drone as well as a module's, so a station spends
  its parts on one and a stop with a workshop builds it to order. A buy into a bay is a `BuyPlan`
  and an `OrderPlan` of its own (`{ where: "bay" }`), so an order handed over later is stowed.
- A drone needs no blueprint at all: `unlocked` answers from the station's own list and `canOrder`
  refuses one, so no station funds a drone's blueprint or carries one.
- Drones on order for a bay reserve its room (`dronesOnOrder`), and one that finds the bay full when
  it's handed over goes where a buy would put it now, rather than nowhere.
- `hullDefaultDrones(model)` is what fills a bay's drones, beside `hullDefaults` for the parts
  (a drone id never comes back from `hullDefaults`: it isn't on a mount). `newFitting` fills them,
  so every ship born with a hull gets them, and `planHull` does the same for a hull bought or
  switched to. The tank figure moved to `droneTankCapacity` in `src/fitting.ts`.
- `insideMountOf` answers a drone bay's own mount, so the designer's one **Comes with** field
  edits either a turret's gun or, under the label "Comes with drones", a drone bay's drones.
- The `drone` hull's own name in `src/hulls.json` is now **Wingman**, since the shop's Wingmen list
  shows the hull each one flies.
- Also renamed for a player: the tab menu's group and its sliders, the HUD's wingman pointers, and
  the dev readout's line. The bay drones keep the word "drone" everywhere.

**Try it:** `npm run dev` with `?dev`, dock at the home station and open the shop. The **Drones**
header has a Collector cell: with a drone bay fitted and room in it, buying one puts it in the bay;
otherwise it goes in your cargo grid. Right click the bay in the ship screen (I) for **Collect**:
try **Targeted only**, target a piece of loose ore and press **V**; the drones go for that piece
only, and hold station when you've picked none. A new game in the floater should say **wingman**
wherever it used to say drone for the ships that earn for you.

## How we'll know

- **Unit tests** (a new `src/dronebay.test.ts`, with `src/testing.ts` helpers):
  - Fitting a bay and two collectors: V launches two ships owned by yours, half a second apart. V
    again brings both home, and the bay holds both with the fuel they came back with.
  - Loose ore 400 from a hovering ship: a drone catches it and throws it, and the ore ends up in
    your hold without your tractor. The drone's own hold stays empty.
  - Ore your bay has no room for isn't thrown. The drones hold station.
  - Thrown ore that misses can't be caught again within `droneThrowSeconds`, then can.
  - A drone low on fuel comes home and refuels from your tanks. Your fuel drops by what it gained.
  - With your fuel under the reserve, it stays in.
  - Docking with drones out: no docking until both are in. The same for starting an autopilot trip.
  - A drone with an empty tank drifts and can be picked up by touch into a bay with room.
  - A drone at 0 hull is wrecked, drops its surviving parts as loot, and its entry is gone from the
    bay.
  - Your own shots pass through your drones. A pirate that would attack you also targets them.
  - Saves: drones out are stored docked with their fuel. A version 22 save loads with empty bays.
  - Slice 2: Targeted only takes only targeted ore. A hull with drones in `defaultInside` starts with them in
    its bay, full. The shop sells both items at home. No player-facing string says "drone" for a
    wingman.
- **Existing suites** pass (`fitting`, `items`, `shop`, `save`, `pilot`, `fuel`, `sim`). The floater
  and racer gain an empty mount and nothing else.
- Full check: `npm test`, then `npm run build`.

**Try it:** `npm run dev` with `?dev`, new game in the floater. Open the dev panel (Tab) and press
**Give drone bay**. Fly into a field, hover beside a rock and shoot it until loose ore drifts away.
Press **V**: two small drones leave your ship, fly out to the ore and throw it back at you, and the
ore count in your hold climbs without you moving. Press V again and they come home. Start a map
trip while they're out: the trip waits for them. Open the ship screen (I): the bay shows both
drones and their fuel.

## Needs first

- The fuel tanks (`docs/fuel-plan.md`, built), item tweaks on modules (the cargo bay's Keep ammo
  boxes, built), `Ship.owner` and `ownerRoot` (built), and loose ore as a target (`Targetable`
  includes `Loose`, built). Checked 2026-11-30.
- Nothing queued is needed first. If **Cargo bays, step 1** (Q-72) or **Computer, step 1** (Q-80)
  lands first, keep their mounts and the program screen's K, and leave V for the drones.

## Not in this build

- **Fly-back collecting** (S-106): a drone that carries ore or blocks home and unloads in the bay,
  for blocks to your clamp, rare pieces and fast flight.
- **Other drone types**: mining drones (a gun, using your ammo), combat drones for the hunt, block
  haulers for clamp slice 2.
- **AI ships launching drones** (they carry default drones but don't use them yet).
- **Orders to drones**: a rock, a patch, a target beyond the Collect tweak.
- **Bigger bays, a carrier hull** with a large bay pre-fitted.
- **Selling the bay only at the far base** for the shopping journey.
- **Recovering a lost drone** left far behind, and others picking it up.

## Not doing

- **Drones that cost nothing to fly.** Drones burn fuel from the start.
- **Drones that can't be destroyed.** They can be from the start.
- **A bay drawn into the hull's art with its size set in the hull designer.** The bay is a module,
  and its size is a part stat.
- **Keeping "drone" for today's bought ships.** They're wingmen to the player.
