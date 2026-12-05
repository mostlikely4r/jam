# Module definitions plan

Written 2026-12-04 (Q-117, from S-97). Built 2026-12-05 (Q-122): every step.

## Why

From play on 2026-11-30 (inbox I-33, S-97): the user wanted a new, larger fuel tank and found
the hull designer can't add a part or copy one. The set of parts is code (`PARTS` in
`src/parts.ts`, with the `PartId` union); only their stats and drawn art come from the files.
Every new piece of gear today is a code change, and the sim asks for parts by id
(`ship.parts.has("gun1")`, `fit.part === "clamp"`), so a copy of Gun 1 wouldn't even fire.

The fix is the framework's own rule (`AGENTS.md`, `docs/framework.md`): entities are data,
behaviour comes from parts, systems ask about capabilities, never ids.

## The picture

Items marked *decided* are the user's calls; the rest is my proposal, open to veto.

**The words** (*decided*, the user's own):

- **Item**: the physical thing. It floats in space, sits in a bay or locker, is what a shop
  sells and what you drag onto a mount in the inventory screen.
- **Module**: an item while it sits on a mount and does something for the ship.
- **Module definition**: the data. Name, price, stats, icon, art, recipe. "Basic blaster" and
  "Advanced blaster" are two definitions.
- **Sub-type**: one behaviour, in code: `gun1` vs `gun2`, the cone tractor vs the all-round
  one. Both blasters above are `gun1` definitions, and fire the way `gun1` fires, with their
  own numbers.
- **Type**: the behaviour a family shares: gun vs tractor vs tank. Today's `PartKind`.

**The rules**

- **All module definitions are data** (*decided*). The shipped ones too: they can be copied,
  renamed, retuned and deleted like any other. The code holds only types and sub-types: how
  each works, which stats it has and their defaults.
- **A new definition is always a copy** (*decided*) of one that exists. It works like the
  one it came from (same sub-type), with its own name, price, weight, stats, icon, art and
  mounts. Any definition can be copied.
- **The sim asks about sub-types, never definitions** (*decided*): "has a working `gun1`
  module", not "has the part `gun1`".
- **Mount types list the definitions they accept** (*decided*). Today the file keeps it the
  other way round (`partMounts`: part → mount types); it turns to mount type → definitions.
  An item fits a mount when its definition is on the mount type's list.
- **A save holding a definition that's gone drops it and logs it** (*decided*): from fits,
  bays, lockers, station stock, loot and blueprints, with one log line per id and how many
  went. A fitted one leaves its mount empty. No refund.
- **Which stats a definition has comes from its sub-type** (mine). Every definition has the
  common ones: name, short, description, price, blueprint price, weight, tier, held, built in,
  set, shape, volume, explosive, damage thresholds, consumes, icon, art, recipe. A sub-type
  adds its own: a tank's `tank`, a bay's grid, a computer's CPU and RAM, a drone bay's
  `drones`, a main thruster's `power` and `engine`. New stats (fire rate, damage, which ammo)
  are pulled into a sub-type when a feature needs them (*decided* as later: "maybe later
  ammo, fire speed").
- **Where the data lives** (mine): a definition is the module's item in `src/items.json`,
  which already owns its name, price, shape, volume, icon, description and recipe. It gains
  `subtype`, `short` and the stats `partStats` in `src/hulls.json` holds today. The drawn art
  stays in `hulls.json` `partArt`, keyed by definition id, since the hull designer draws it.
- **A copy's name and id** (mine): Copy asks for a name, filled in with "<name> copy". The id
  is made from the name (camelCase, made unique against every item, program and hull id) and
  never changes after; the name can. Today's ids stay as they are, so old saves load as they
  did.
- **What a copy starts with** (mine): everything of its source: stats, icon, art, recipe, and
  a place on every mount type list its source is on. No station sells it until one is given
  its blueprint in the system designer, like any module.
- **Starting from defaults** (mine): the Copy picker also lists each sub-type's code
  defaults, so a sub-type whose definitions were all deleted can get one back.
- **Deleting a definition the files still name** (mine): the designer refuses, and lists
  where: a hull's mount default or `defaultInside`, a station's stock or blueprints in
  `world.json`, a recipe input, a loadout. Clear those, then delete. Saves are the only place
  a gone definition can turn up, and they drop it (above).
- **Code that names a definition names a sub-type instead** (mine): the buy orders
  (`DRONE_BUY_ORDER`, `TRAFFIC_BUY_ORDER`, `TOW_BUY_ORDER`), the bot's shopping list and
  `Sim.crippled`. A buyer wanting a sub-type takes the cheapest definition of it the shop
  sells, which is today's behaviour while each sub-type has one definition.

**Today's parts as types and sub-types** (mine; the builder checks each against the code
that reads it, and a part whose id nothing reads is a plain definition of its type's one
sub-type):

| Type | Sub-types | Today's definitions |
|---|---|---|
| thruster | `main` (power, engine), `reverse`, `strafe`, `turn` | racerMain, floaterMain, landingMain; reverse; strafe; turnThrusters |
| gun | `gun1`, `gun2` | gun1; gun2 |
| turret | `turret` | turret |
| tractor | `cone`, `allRound`, `clamp` | tractor; tractorAll; clamp |
| computer | `computer` (cpu, ram) | basic, flight, nav, combat, command computers |
| section | `bay` (grid) | smallBay, bay, largeBay |
| tank | `tank` (tank) | smallTank, mediumTank, largeTank, droneTank |
| droneBay | `droneBay` (drones) | droneBay |

## The build

One slice: no premise here is a guess about play, it's the user's own need from play plus the
framework rule. **strong**: it changes two designer file formats and every place the sim
reads a part by id.

1. *built* **Types and sub-types in code.** In `src/parts.ts`, a `SUBTYPES` table: each sub-type's
   id, its type, the stats it has beyond the common ones, and the defaults for all of them
   (today's values from `PARTS`). `PartKind` becomes the type. `PartId` widens to `string`
   for definitions; a `SubtypeId` union stays in code. Cockpit glass stays as it is (see
   Not in this build).
2. *built* **Definitions from the file.** `src/items.ts` reads each `module` item's `subtype` and
   stats, falling back to the sub-type's defaults, and builds the definition list that
   `PARTS` is today (the same array, filled in place, so holders see changes). An item with
   no or an unknown `subtype` is skipped with a warning, as a bad item is now. `partOf` keeps
   answering by id; add `subtypeOf(id)` and a sim helper for "has a working module of
   sub-type X" (and "first such mount").
3. *built* **The files move over.** A one-off script (or `npm run world`'s pass) writes `subtype`,
   `short` and every stat into each module item in `src/items.json`, from `PARTS` and
   `hulls.json` `partStats`; `partStats` leaves `hulls.json`. `partMounts` turns into a
   `mountAccepts` map (mount type → definition ids). The readers still take the old shapes,
   so a draft file from before loads, and the next designer Save writes the new ones.
4. *built* **The sim asks sub-types.** Every place that checks a part by id (`sim.ts`, `pilot.ts`,
   `main.ts`, `render.ts`, `drive.ts`, `chart.ts`, `bot/*`, `fitting.ts`; grep for the ids
   in quotes) asks the sub-type instead. Checks on the type (`kind === "turret"`) stay. The
   buy orders and `Sim.crippled` name sub-types. Save migrations that name old ids (v16's
   Gun 1 ammo) stay: old saves only hold the shipped ids.
5. *built* **Saves drop what's gone.** On restore, any fit, bay or locker entry, loose module,
   station stock row, loot drop or blueprint item whose definition doesn't exist is dropped,
   and the log gets one line per id: `save: dropped 3 × bigTank (no such module)`. A dropped
   fitted module leaves its mount empty. No save version bump: the shape doesn't change.
6. *built* **The designer.** On the hull designer's parts page: **Copy** (pick a definition or a
   sub-type's defaults, type a name), **Delete** (refused with the list of places that name
   it, per the rule above) and a name field. The stats shown are the sub-type's. The mount
   types' accepted lists are edited from the mount type (a list of definitions with
   checkboxes, grouped by type), and a part's page shows which mount types take it. Save
   writes `items.json` and `hulls.json` together through the dev server, as now.

### What changed from the plan

- **Cockpit glass keeps `partStats`.** Its edited stats still live in `hulls.json`
  `partStats`, written only when there are any; every module's stats moved to its item.
- **Old items files still load.** `src/legacyParts.ts` holds the sub-type and stats of the 25
  shipped ids, so a module item from before (no `subtype`) is read as it was.
- **Buy orders are wants.** `TRAFFIC_BUY_ORDER`, `DRONE_BUY_ORDER`, `TOW_BUY_ORDER` and the
  pirates' list name sub-types (and programs). `Sim.definitionFor` turns one into the cheapest
  definition the ship's shop sells (a hull's built-in gear only where nothing else is), and a
  ship that already holds one of the sub-type is asked about that one, so a sold-out shop never
  turns a met want into another.
- **Authored lists keep definition ids.** The bot's journey (`src/bot/plan.ts`) and the layout
  recipes' unlocked and wanted lists name definitions as data, like a hull's mount default.
- **The parts page edits name and price too**, on the item, and has **Back to shipped stats**.
  Delete is a button on the definition's own page. The fits section there is read only and
  points to the Mount types page, where each type lists the definitions it accepts.
- **Save writes both files** from the one button: hulls first, then items.

## How we'll know

- `npm test` and `npm run build` pass, and `sync-prompts.ts --check` is clean.
- Tests on a small world the test builds itself:
  - a copy of a tank with a bigger `tank` gives a ship that much more fuel;
  - a copy of `gun1` with another weight and price fires like Gun 1, and a ship with only that
    copy isn't crippled;
  - an item fits a mount only when its definition is on the mount type's list; a copy is on
    every list its source was;
  - a save holding a definition since deleted loads, with it gone from the fit, bay, locker,
    stock and blueprints, the mount empty, and one log line per id;
  - the old file shapes (`partStats`, `partMounts`) read the same as the new ones;
  - Delete is refused while a mount default, stock row or recipe names the definition;
  - the copy's id is unique and stays when it's renamed.
- Wholeness of the shipped files: every module item names a sub-type that exists; every id on
  a mount type's list and every mount default is a definition; nothing in the old files is
  silently lost in the move (every `partStats` value lands on its item).
- A grep for the old ids in quotes in `src/` (outside tests, the save migrations and the
  data files) comes back empty.

**Try it:** `npm run dev` with `?dev`, open the hull designer (H), parts page. Pick **Large
fuel tank**, **Copy**, name it "Big tank", set its fuel to twice the large tank's, its price
higher, Save. In the system designer (O) give your home station its blueprint. Dock, buy
**Big tank**, drag it onto a fuel tank mount: the fuel gauge's top grows by the new amount.
Then copy **Gun 1** as "Advanced blaster" with a higher price, buy it, fit it, and shoot a
rock: it fires like Gun 1.

## Needs first

- Nothing unbuilt. The item system (`docs/item-system-plan.md`) is built: every module already
  has its item in `src/items.json` (checked 2026-12-04: all 25 gear parts do).
- Q-104 (the laser, `docs/laser-plan.md`) adds `laser` as a part in `src/parts.ts`. Built
  after this, it becomes a `laser` sub-type of type gun plus a definition in `items.json`; its
  builder should read this plan first. Built before, this plan's step 1 takes it in like any
  other part.

## Not in this build

- New stats on sub-types (fire rate, damage, which ammo a gun takes): pulled when a feature
  needs them.
- Renaming the shipped definitions ("Basic blaster"): the user's to do in the designer once
  this is built.
- Cockpit glass as definitions: it's looks, not a module, and isn't sold. It stays as it is.
- Programs (`src/programs.json`) and frame parts (`src/frameParts.ts`): their own records.
- A new sub-type from the designer: behaviour is code.

## Not doing

- **A blank new part by type** with no source: every definition is a copy.
- **Turning a deleted definition into its original on load**: considered; the user chose drop
  and log.
