# Computer plan

Written 2026-11-30, from a talk with the user. Step 1 *built* 2026-11-30 (Q-80), step 2 *built*
2026-12-01 (Q-81).

## Why

Today a computer runs 2, 4 or 6 programs (basic, flight and navigation computer), and every program
takes one slot. With 16 programs, a slot count says nothing about what a program is: the spin
stabilizer weighs the same as the autopilot. The targeting plan (`docs/targeting-plan.md`) already
left "the computer rework" for later.

The user's idea (*decided*): computers have **CPU** and **RAM**, and programs need some of each.
CPU is for programs that do fast calculations (the autopilot avoiding rocks, turret tracking). RAM
is for programs that hold a lot of information (the system chart, targeting). Programs can be
bought as **packages**, such as a Targeting suite, at a discount. Programs move to **their own
screen**, out of the inventory.

Premise: the user's own design, not yet played. Two budgets only beat a slot count if computers
differ in *shape*, so that choosing one is choosing a way to play. That is a guess until played,
so step 1 is the smallest version to try, and packages wait for it.

## The picture

**Computers**

- **A computer has CPU and RAM** instead of slots (*decided*).
- **Computers lean** (*decided*). High CPU is combat and movement; high RAM is navigation and
  mining. The floater starts with a fair amount of both; the racer starts low on both. The racer
  then buys a high-CPU computer to stay twitchy and fight, or a high-RAM one to haul and navigate
  (the chart), or pays a lot for a computer that does both well (*decided*).
- The five computers (proposal; numbers are a first guess, to balance after play). Existing ids
  are kept, so fitted computers in saves and the item recipes in `src/items.json` stay valid:

  | id | name | CPU | RAM | price | who has it |
  |---|---|---|---|---|---|
  | `basicComputer` | Basic computer | 3 | 4 | 150 (built in) | racer, defender, drone, pirate, hauler |
  | `flightComputer` | Flight computer | 6 | 6 | 500 | floater |
  | `combatComputer` (new) | Combat computer | 10 | 3 | 800 | for sale |
  | `navComputer` | Navigation computer | 3 | 10 | 800 | for sale (and the `floaterCopy` test hull) |
  | `commandComputer` (new) | Command computer | 10 | 10 | 2500 | for sale, ideally at a far base |

  The icon's `mark` stops being the slot count: proposal `C` for combat, `N` for navigation, `+`
  for command, none for basic and flight. The descriptions say what the computer leans to.

**Programs**

- **Each program needs CPU and RAM; either can be 0** (*decided*).
- How the 16 programs sort (proposal, following the user's rule): *choosing* is RAM, *doing* is
  CPU. Mining sits on both sides: choosing rocks (targeting, auto target, the chart) is RAM, and
  hitting them (tracking, auto-mine) is CPU, so a hands-off miner wants both, which is why the
  floater has both. First numbers:

  | program | CPU | RAM | | program | CPU | RAM |
  |---|---|---|---|---|---|---|
  | spinStabilizer | 1 | 0 | | autoMine2 | 3 | 0 |
  | retro | 2 | 0 | | meters | 0 | 1 |
  | targeting | 0 | 2 | | clickMove | 2 | 0 |
  | relativeLines | 0 | 1 | | clickRoute | 2 | 0 |
  | turretTracking | 2 | 0 | | clickTurn | 1 | 0 |
  | autoMine | 2 | 0 | | starmap | 0 | 3 |
  | autoTarget | 1 | 2 | | towControl | 2 | 0 |
  | faceTarget | 1 | 0 | | autopilot | 3 | 1 |

  Checks on these numbers: the racer's basic computer runs starmap + autopilot (3 CPU, 4 RAM)
  exactly, as its two slots do today, so the long trip still works. The floater's mining loadout
  (click move, click turn, spin, meters, targeting, relative lines) takes 4 CPU and 4 RAM of its
  6/6, which leaves room for auto-mine.

**Loading** (*decided*: loaded means reserved)

- A loaded program always reserves its full CPU and RAM, running or not. Loading and unloading
  stay a dock-only act (`sim.fitsHere`), as today.
- A program loads only if the loaded programs plus it fit **both** budgets.
- `ship.programs` stays an ordered list. When the budget shrinks (computer swapped, hull bought or
  switched, a save from before this change) the list is walked in load order: each program that
  still fits stays, and the rest go back to owned (proposal). The same walk decides what runs.
- A damaged computer runs nothing, and a destroyed one loads nothing, as with slots today
  (`programSlots` / `computerSize` in `src/fitting.ts`).
- `needs` is unchanged: Relative lines still needs Targeting loaded to do anything.

**Packages**

- **A package is a set of programs bought together at a discount** (*decided*). The first is the
  **Targeting suite**: Targeting, Relative lines and Auto target (*decided*), at 20% off
  (proposal).
- **Owning part of it** (*decided*): the package costs the sum of the programs you don't own yet,
  minus the discount. A package you own entirely isn't offered.
- **Where** (proposal): packages are defined on the designer's Programs page and saved in
  `src/programs.json`. A station offers a package only when it sells every program in it (holds
  each one's blueprint item, `blueprint:<program>`). Each program is priced at that station's
  price for it.
- Buying gives the missing programs to the pilot, and loads them in the package's order as far as
  the computer fits them, as a single program buy does. The station is paid as for single program
  sales. AI ships don't buy packages (proposal).
- A package is only a way to buy; it is never an item, a blueprint or a program of its own.

**The program screen**

- **Programs get their own screen** (*decided*), out of the inventory (I). Its key is **K**
  (proposal: P is pause, and K is free). It opens docked and in flight.
- What it shows (proposal):
  - a **CPU bar** and a **RAM bar** (used of total), with "computer down" when it's damaged;
  - the **loaded** programs, in load order, each with its icon, name, CPU and RAM, and a warning
    when a program it needs isn't loaded;
  - the **owned** programs not loaded, each with what it would cost; one that doesn't fit says
    what's short ("needs 2 more RAM");
  - each program's **tweaks** inline under it, as option pickers, changeable any time (they work
    in flight today, `docs/targeting-plan.md`). The right click menu on inventory chips goes.
- Clicking a program loads or unloads it when `fitsHere` allows; elsewhere the screen says
  "load programs in a dock".
- The inventory's Programs section goes; in its place a one-line note: "Programs: K".

## The build

### 1. CPU and RAM, the computers, the program screen

*Built* 2026-11-30. What changed from the plan, in the building:

- The two new computers also needed an entry in `src/hulls.json`'s `partMounts` (`computer`), or
  no mount takes them.
- `shortOf(ship, id)` (what a program lacks, as CPU and RAM) sits beside `canLoad`; the program
  screen, the shop's tooltip and the bot's reason text read it.
- The pilot's `makeRoom` takes the program it makes room for, and unloads until that fits.
- A save is trimmed by `fitPrograms` as it's read (`restore`), unless its computer is destroyed:
  that keeps its list for the repair, as in play. No new saved fields; `SAVE_VERSION` unchanged.
- The cargo bay keeps the right click tweak menu in the inventory; only the programs' use of it
  moved, as inline pickers on the program screen.
- The dev switch is kept off the ship (`setDevNoLimit`), so it is never saved.
- The Navigation computer's recipe follows its new price (40 part A, 480 s), as every module's
  recipe does (`src/items.test.ts`).
- `src/designer/layouts/ai-quill.json` was saved again from its recipe: it starts from the shipped
  world, so its stations gained the Combat computer too.

**Data**

- `Part` (`src/parts.ts`): `slots` becomes `cpu` and `ram`, on the five computers above (two new
  parts: `combatComputer`, `commandComputer`, each with an item in `src/items.json` like
  `navComputer`'s, recipe included). Update the `PartStats` keys in `src/fitting.ts` (`slots` in
  the lists at about lines 126, 488, 503, 533, 583) and the hull designer's stat line
  (`src/designer/hulls.ts`, about line 1393): two stats, "CPU" and "RAM".
- `ProgramDef` (`src/programs.ts`): `cpu` and `ram`, read defensively in `readProgram` (missing or
  bad is 0, never negative). The designer's Programs page edits both. `src/programs.json` gets the
  numbers above.
- Stations: put `combatComputer` where `navComputer` is unlocked, and `commandComputer` at one far
  base only, in `src/designer/world.json` through the world designer or by script, then
  `npm run world`.

**Rules** (`src/fitting.ts`)

- `computerBudget(ship)`: `{ cpu, ram }` of the fitted computer unless it's destroyed (replaces
  `computerSize`). `runningBudget(ship)`: the same, but zero unless it works (replaces
  `programSlots`).
- `programsUse(ids)`: the summed CPU and RAM.
- `canLoad(ship, id)`: owned, not loaded, and fits both budgets with what's loaded. `loadProgram`
  (about line 1450) uses it.
- `fitPrograms(ids, budget)`: walks in order, keeps each that fits; returns kept and dropped.
  `trimPrograms` and `refresh` (which programs run) use it.
- A new hull's default programs (`newFitting`, about line 1258) load in order as far as they fit.

**Call sites that count slots today** (each moves to `canLoad` or `fitPrograms`):

- `src/sim.ts`: `wouldUse` (about line 4880); the hull trade's `unloaded` (about line 5662, the
  programs `fitPrograms` drops for the new hull); `devSet` (about line 6157: if the program doesn't
  fit, fit `commandComputer`, then load it).
- `src/pilot.ts` `makeRoom` (about line 1527): unload Click turn first, then the last loaded,
  until Tow control fits.
- `src/bot/bot.ts` (about lines 628 and 637): the same check and the reason text ("not enough
  RAM: 3 of 4 in use").
- `src/main.ts`: the shop's program rows (about line 1373) use `canLoad`, and show CPU and RAM in
  the tooltip; the dev panel's "Give program" note (about line 1587).
- `src/designer/hulls.ts` `computerSlots` (about line 247) and the loadout table: own and largest
  are budgets now, a loadout is checked on both, and a misfit says which one is short.

**The program screen**

- A new screen (its own module, say `src/programScreen.ts`), opened with K, built from
  `src/inventory.ts`'s `programs()` and its tweak menu code, which move there. The inventory keeps
  a one-line note. The help list in `src/main.ts` (about line 422) gets a K line, and the "Right
  click a program in the ship screen (I)" text in the Targeting and Click move descriptions in
  `src/programs.json` points to the program screen (K) instead.

**Saves**

- No new saved fields: computer ids are kept and `ship.programs` stays a list. A save from before
  is trimmed on load by `fitPrograms`. Bump `SAVE_VERSION` only if the build adds a field.

**Dev tool**

- A dev panel switch (Tab with `?dev`), "Ignore CPU and RAM": with it on, the player's computer
  loads and runs any program. Name it in the reply.

Stop here for the user to try.

### 2. Packages

*Built* 2026-12-01. What changed from the plan, in the building:

- The shop's tile for a package draws as a crate: a package has no icon of its own in the file,
  which keeps it what the plan says it is, only a way to buy. Its name, price, programs (with the
  ones you own marked) and saving are in its tooltip, as a program's details are.
- The designer's Packages section picks one package from a list and edits it, as the Programs
  section picks a program. A new package starts with the first two programs and a 20% discount,
  since the reader drops one with fewer than two.
- The package price is rounded to whole credits, so it stays a credit figure like every other
  price; the discount is clamped to 0–0.9 as the plan says.
- The package tests live in `src/packages.test.ts`, on a world the test builds itself, rather
  than in `src/shop.test.ts` (which is pure, with no sim).

- `src/programs.json` gets `packages: { id, name, description, programs: string[], discount }[]`;
  `src/programs.ts` reads them defensively: unknown program ids dropped, a package left with fewer
  than two programs dropped, the discount clamped to 0–0.9. Add the Targeting suite.
- The designer's Programs page (`src/designer/hulls.ts`) gets a Packages section: add, rename,
  pick programs, set the discount, delete; saved with the programs.
- `sim.packagePrice(base, packageId, ship)`: the sum of the station's prices for the programs the
  pilot doesn't own, times (1 − discount); `undefined` if the station doesn't sell every program
  in it, or the pilot owns them all.
- `sim.buyPackage(ship, packageId)`: refused in flight, when not offered, or when the credits
  fall short; otherwise pays the station as for program sales, gives the missing programs, and
  loads them in order as far as they fit.
- The shop lists offered packages beside the programs: a tile with the package's name and price,
  and a tooltip listing its programs, which ones you own, and the saving.

## How we'll know

- `src/fitting.test.ts`: `canLoad` refuses on CPU alone and on RAM alone; `fitPrograms` keeps a
  later small program after skipping a big one; a damaged computer runs nothing but keeps its
  loaded list; a destroyed one loads nothing; a new racer loads starmap and autopilot together; a
  hull swap to a smaller computer drops the right programs.
- `src/programs.test.ts`: `cpu` and `ram` read as 0 when missing or bad; packages drop unknown
  programs and sets under two.
- `src/shop.test.ts` (or `sim.test.ts`): a package's price with none, some and all of it owned; not
  offered where one program's blueprint is missing; buying gives and loads what fits.
- `src/pilot.test.ts` and the bot tests that cover Tow control and program buying still pass.
- Full check: `npm test`, then `npm run build`.
- **Try it** (after step 1): `npm run dev`, new game as the racer, press K. The bars read 0 of 3
  CPU and 0 of 4 RAM. Dock, buy the chart and the autopilot: both load and fill the computer
  exactly. Buy Targeting: it stays owned, and the screen says "needs 2 more RAM". Buy the
  Navigation computer and load Targeting. In flight, press K and change a Targeting tweak.
  (Credits: the dev panel's money buttons, Tab with `?dev`.)
- **Try it** (after step 2): dock at a station that sells the three targeting programs, find the
  Targeting suite in the shop, buy Targeting alone first, and see the suite's price drop by
  Targeting's share; buy the suite and see the other two arrive.

## Needs first

- Program blueprint items (Q-61): built 2026-11-29.
- Q-43 (designer default programs reach the ship) is queued and loads defaults "as far as it has
  slots". Whichever lands second makes it use `fitPrograms`.

## Not in this build

- **Switching programs on and off in flight**, with only running programs using the budget:
  parked as S-103. Loaded means reserved for now (*decided*).
- Balance: every number in the tables above is a first guess.
- Program blueprints for packages, and AI ships buying packages.
- Computers as items that differ in more than CPU and RAM (heat, power, damage).

## Not doing

- Programs that take slots, or slots beside CPU and RAM: the budgets replace slots.
- A package as a program or item of its own: it is only a way to buy several.
