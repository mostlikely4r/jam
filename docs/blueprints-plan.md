# Blueprints for programs and hulls plan

Written 2026-11-25, from an inbox note (I-12). Rewritten 2026-11-29 after Q-53 made a module's
blueprint an item (`docs/recipes-factories-plan.md`, step 3 and its Rewrites section). Nothing
here is built yet.

## Why

The note (*decided*, the user's own words): "Programs and hulls should have blueprints which
station can 'want' or 'have unlocked'."

Today the three kinds of thing a station sells work three ways:

- **Modules** have the full model, as items since Q-53. A module's blueprint is the item
  `blueprint:<module>` (worked out from the module in `src/items.ts`, `blueprintItem`, never in
  the file): 1×1, held in a station's storage, never used up. A station sells a module only while
  it holds the item (`Sim.holdsBlueprint`), and its workshop makes the module only with it. The
  station spec (`src/designer/world.json`, the world designer's station page, "Blueprints" group,
  `designer.ts:865`) lists the modules it starts with (`unlocked`, seeded as items) and the ones it
  `wanted`. A wanted one can be funded by the player in the shop (`Sim.fundBlueprint`) or by the
  station from its own credits (`blueprintQueue`); once paid it is on order, the next hauler buys
  it at the nearest hole (the moon port, whose hole factory makes every blueprint item from
  nothing) and `deliverBlueprints` puts it into storage. Its price is the module item's
  `blueprintPrice`, set on the item page (`designer/hulls.ts:1634`).
- **Programs** still use flags in `Base.blueprints` and the shop part's `programs` list (every
  program when it has none). With the `stationUnlocks` switch on (off by default) a program above
  tier 0 needs a flag too, bought the same way, but there is no "wanted": any program on the list
  can be funded.
- **Hulls** follow the shop part's `hulls` list (`Sim.hullsSold`) and nothing more. A station can
  never come to sell a new hull.

The note asks for one model for all three; the recipes plan's Rewrites say it is the item model,
not a second unlock system (*decided*, there). It feeds two of the vision's threads: the shopping
journey (a far station's hull is worth the trip) and "your work becomes something" (a station you
fund comes to sell what you paid for).

## The picture

- **Programs and hulls get blueprint items** (*decided*, the Rewrites), worked out like a module's,
  never in a file: `blueprint:<program>` for each program and `blueprint:hull:<model>` for each
  hull (proposal; the `hull:` part keeps the `drone` hull apart from the `drone` flag below). Each
  is 1×1, held, never used up, with the program's or hull's icon (a hull's: the plain blueprint
  glyph if it has none) and the "BP" mark, made by a hole from nothing in `BLUEPRINT_TIME`.
  `blueprintFor` keeps answering for modules; a hull's blueprint reads back to its model through
  its own helper.
- **A station sells a program or hull only while it holds the item** (*decided*, the note):
  `unlocked` reads `holdsBlueprint` for programs, and `hullsSold` reads it for hulls.
- **The station lists become what it starts with** (proposal, agreed): the shop part's `programs`
  and `hulls` lists are seeded as blueprint items in storage when the world is built, as
  `unlocked` modules are. A station with no program list starts with every program's item, so the
  stations nobody has set up keep selling what they sell today. A station with no hull list starts
  with none, as today.
- **One `wanted` list** (proposal, agreed): the station spec's `wanted` takes programs and hulls
  beside modules. The world designer's station page shows it in three groups (modules, programs,
  hulls). Only what is wanted can be funded, for all three.
- **Tiers stop gating programs** (proposal, agreed): `stationUnlocks`' tier rule for programs goes;
  "wanted" does that job. The switch keeps its other work (the drone and projects).
- **Prices.** A program's blueprint stays 75% of its price (`BLUEPRINT_SHARE`). A hull's
  blueprint is **1.5 × `hullPrice(model)`** by default (*decided*), with an optional
  `blueprintPrice` on the hull (hull page, beside its price): empty means the default, a number is
  used as is (*decided*: the designer can tweak it later). The blueprint item's own price is the
  blueprint price, as a module's is.
- **Same funding, same delivery**: the player funds in the shop, the station may fund from its own
  credits, the next hauler brings it from the hole, the radio says so. A station's own funding
  takes a hull last (proposal, agreed): only once it holds every module and program it wants.
- **The moon port's hole** makes the new items too: its target `blueprint: 1` covers every item of
  type `blueprint`. At ×1 that adds 16 programs and 10 hulls' worth of minutes before it has one of
  each; fine for now (it is read as stock, and the haulers' trips are longer).
- **The drone and the projects keep their flags** in `Base.blueprints`; nothing needs them as items
  yet.
- **Saves**: bump `SAVE_VERSION` (17 → 18). An older save's program flags become items (as module
  flags did, `sim.ts:1941`), and a station from an older save is seeded from its spec's hull list,
  so the hulls it sold it still sells. Ordered and part-paid hull and program blueprints save in
  `blueprintsOrdered` and `blueprintPaid` as modules' do.

## The build

### 1. Hulls

- `src/items.ts`: hull blueprint items, worked out from the hull file (the build picks where the
  derivation runs so items don't import the fitting code in a loop), with the id helpers.
- `src/fitting.ts` / `src/hulls.json`: optional `blueprintPrice` on a hull; the hull page gets the
  field (empty = default, shown as the 1.5× figure).
- `src/sim.ts`: `hullsSold` reads the items; `blueprintPrice`, `canOrder`, `blueprintQueue` and
  `shopLists` handle hull ids (wanted only, last in the station's own queue); `deliverBlueprints`
  puts the item into storage; world build seeds the hull list as items.
- `src/main.ts`: the shop's hull rows (`hullOffers`) show a wanted hull with "fund" and what's
  left, like a module's blueprint row; a hull on order says so.
- `src/designer/world.ts` and `designer.ts`: `wanted` accepts hulls; the station page lists them.
- `src/save.ts`: version 18, the migration above.
- A test world (or `world.json` by hand, then `npm run world`) puts one wanted hull at Planet base.

Stop here for the user to try: fund a hull at a station and fly it once the hauler has been.

### 2. Programs

The same for programs: items, the list read as the starting items, `wanted` taking programs and
its designer group, the tier rule gone, the old flags migrated. The shop's program rows show a
wanted program with "fund".

## How we'll know

- Tests (`src/hullbuy.test.ts`, `src/shop.test.ts`, `src/items` tests): a hull's blueprint item
  exists for every hull with the right price (default and set); a wanted hull isn't for sale, can
  be funded, arrives with the next hauler (and at once with `haulers` off) and is then for sale; a
  hull neither held nor wanted isn't listed; a station's own queue takes a hull only after its
  wanted modules and programs. The same for a program; a station with no program list sells every
  program; a program off the wanted list can't be funded. Saves: a version 17 save keeps its
  stations' hulls and programs for sale, and a funded-but-undelivered hull blueprint survives a
  save.
- `npm run parity` (background, logged): stations' own funding changes their spending; read the
  log, it doesn't gate.
- `npm test` and `npm run build`.
- **Try it:** at Planet base the shop shows a hull you can't buy yet, with "fund" and its price.
  Give yourself money from the dev panel (Tab with `?dev`), fund it, undock and wait for the
  hauler to fetch it from the moon port and dock (the dev panel's time speed-up helps). Dock again:
  the hull is for sale.

## Needs first

Blueprint items, holes and the hub gone (Q-53, built 2026-11-28). Hull buying (Q-18, built). The
pricing plan (Q-23) routes prices through `price()`; `hullPrice` already does.

## Not in this build

- Blueprints a player owns and carries (the "software is yours" idea for programs): a different
  thing from a station's.
- Stations wanting things because of what the player does (S-27).
- A blueprint page of its own in the designer, or a program's blueprint price field: asked about,
  not needed yet.
- The drone's and projects' blueprints as items.

## Not doing

- **No separate `wantedPrograms` / `wantedHulls` lists**: one `wanted` list for all three.
- **No second unlock system** of flags for programs and hulls: they are items, like modules.
