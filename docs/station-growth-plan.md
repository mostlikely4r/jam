# Station growth plan

Written 2026-12-24, from the spec talk for Q-139 (backlog S-126). It follows `docs/working-look-plan.md`
(steps 5 and 6: a station shows its parts outside, and a slider to see it grow), which the user has
tried and passed. Built 2026-12-24 (Q-148); what changed and what the runs say is under **As built**.

## Why

A station that grows is "spot on what I'd love to have" (the user, 2026-12-23). It serves *alive without
you* and *nothing comes from nowhere* in `docs/vision.md`: something changes while you look away, for a
reason you can trace, out of real parts.

What each premise rests on:

- **Growth comes from need:** the user's call (below).
- **Planet yard runs low on ammo, but doesn't run out:** measured 2026-12-24 on today's world, four game hours with
  no player on seeds 1 to 3 (`npm run flow`). Of a target of 30 boxes it holds 2 to 15 at the hourly marks,
  mostly about 10. Innerside comes next, 14 to 20. The logs of 2026-12-06, where both fell to 0, are from before
  the lanes changed.
- **Steel is the scarce part:** the same runs. Planet base, the only station that makes it, holds 15 to 21 of its
  target of 100. Planet yard stays at 9 or 10 of 40, of which it keeps 5 back, and hardly any more arrives.
- **That one station slowly gaining one part is good to watch is a guess.** So this build is one kind of
  expansion, and then it stops for the user.

## The picture

*Decided*, all by the user on 2026-12-24:

- **The stations a new game begins with start as they are today**, or with an expansion they need soon
  already under way, before things stall.
- **New stations can start as a core.** None is built in this plan.
- **The first expansion goes where the need is**, even if that isn't the home station.
- **The player's role in this version is bringing what's missing** and being paid as any trader is.
  No shares, votes or credits put in.
- **Iron stays as scarce as it is.** An expansion may wait a long time for steel if nobody brings iron.

Earlier calls that hold: an upgrade is a part on a mount of the station's own frame
(`docs/station-frames-plan.md`), and it is built from goods, not bought.

The rest is my proposal, open to veto:

- **A need starts it.** A station short of something for ten minutes, that a part it has room for would
  make, starts building that part.
- **It costs parts, not credits:** 40 carbon fibre and 8 steel. (The talk said about 5 steel. Planet yard
  can spare 4 at the start, so 5 would hardly wait at all.) The station buys them at its usual prices.
- **It makes the steel itself, from iron.** A player can't buy steel at any shop, and no lane joins Planet base to
  Planet yard or Innerside, so "bring steel" would be a dead end. But Planet yard's ore factory can run
  the steel recipe, and it lies at the Planet field, which holds iron. While it builds, the station wants
  steel, so its factory makes some whenever iron comes in, and its price for iron goes up by itself.
- **You see it:** a dashed outline outside the station that fills up, and a tooltip that says what it waits for.

## The question

**Is a station that slowly gains a part, for a reason you can see, something you want to follow and
help along?**

It fails if you never notice it, or if it reads as a timer: the reason and what's missing must be clear
from the station itself.

## The build

One slice, in four steps.

### 1. What a station can build (*built*)

A new file, `src/expansions.ts`: data, and logic on what it's handed, so it is tested without a world.

- An **expansion** is an entry: `id`, `label`, the frame part it adds with its data (`part`, as a
  `PartOverride` in `src/frameParts.ts`), the item it `cures` a shortage of, its `inputs` (item and number, as in
  a recipe), and `feeds`: stock targets its other factories get once it stands.
- One entry now, `ammoFactory`: label "Ammo factory"; part `factory`, kind `ammo`, speed 1, mode `stock`, target
  40 ammo (what Planet base and Ringside have); cures `ammo`; 40 `carbonFibre` and 8 `steel`; feeds 10 `steel`.
  The feed is there because ammo is made from steel: without it the new factory would stand still.
- **Which stations can have it:** any whose frame has a free mount that takes the part, that has no factory making the
  cured item, that has a target for that item, and that isn't a hole. Ask those things; never ask which
  station it is. The Moon port is a hole that holds 0 ammo, and must not qualify.
- `feeds` and the target below count only for a factory whose kind can run the recipe. Without one, the station
  has to wait for the part to be brought.

### 2. Needing, building, having (*built*)

On `Base` (`src/sim.ts`):

- `shortFor: Map<PartId, number>`: seconds each curable item has been under **half** of `goodsTarget`. Back
  above it, the count goes to 0.
- `expansion: { id, mount, left: Map<PartId, number> } | null`: the one being built. One at a time.
- `grown: PartOverrides`: the parts it has gained, by mount.

Half, not less: at a quarter (7 boxes) today's Planet yard would seldom start, and the user wants an expansion under
way before things stall. Innerside sits just under half in most runs, so it may start one too, later. That's fine.

**Start.** At **600 s** short, and with no expansion under way, it takes the first entry that cures the item, on
the first free mount in the frame's order.

**While it builds**, in `buildProjects`, beside the station's own turrets, which already go in straight from stock:

- Each tick, for each item still to go: take what the station can spare past `stationReserveParts`, up to
  `depositBuildRate` a second for all together, with `spendParts(base, …, "construction")` so the ledger and the flow
  meter book it. Each item goes in on its own, so carbon fibre doesn't wait for steel.
- `goodsTarget` for an item still to go is its usual target plus what is left, so quotes rise and haulers, traders and the
  player are asked for it. `needsItem` agrees with it.
- An item one of its to-stock factories could make gets a target there of `stationReserveParts` plus what is left, if
  that is more than it has. Do this where the sim reads a factory's data (`factoryData`), so `pickStockJob`,
  `oreMakes` and `goodsTarget` all see the same. `pickStockJob` already passes over a recipe with no inputs, so
  Planet yard goes on making wafers while it has no iron. `factoryData` is read often: don't build a new
  object each call when nothing is added.

**Done.** When nothing is left, the part goes in `grown`, `expansion` is null, and the station's parts and
factories are read again.

- `fitBody` resolves parts from `spec.parts` at every fit. A base's must be resolved from `spec.parts` with
  `grown` on top, everywhere: `makeBase`, `fitBody`, `placeInterior` in `fitBase`. Never write into `spec`: that is the layout.
- Reading the parts again mid-game must not move the station: `fitBody` also sets its place and `px`/`py`, so split the
  parts out of it. The dock, berth, ring, pad and interior caches are keyed by the `parts` array, so it needs a new
  array. Factories at work keep their jobs (`syncFactories` keeps them by mount).

**Edge cases**

- The designer later fits something on a grown mount: the layout wins. Drop the grown part on load.
- An expansion saved under an id that no longer exists: drop it. Its parts are gone.
- The shortage ends by itself while it builds: carry on. It needed it once.
- A station in debt still builds from what it holds. It buys as it does today.

**Tuning** (`src/tuning.ts`, a "Station growth" group): `stationGrowth` (on), `growthShortShare` 0.5,
`growthShortSeconds` 600. Off: nothing starts and nothing under way goes on; what has grown stays.

**Saves.** `takeSaved` reads the three fields, empty when missing, so an older save goes on and can grow.
Raise `SAVE_VERSION`, and re-warm the start with `npm run warm -- 60 1 --ship`. That leaves the world
file alone.

**In the warm-up** a station may start an expansion, but no parts go in. So a new game can begin with one under way
and never with one already finished. Set a flag inside `warmUp`, cleared when it ends.

### 3. Seeing it (*built*)

- **Its own place outside.** Today all factory mounts carry the same `outside` place and share one block, so a
  second factory only adds a row of lamps. Give `factory2` on the `station` frame in `src/hulls.json` its own place:
  `x -12.5, y 8.4, angle 180, scale 1`, on the pad side, mirroring the shop with the refinery's jaw between them.
  Check on screen that it clears the jaw and the corner. `src/hulls.json` is the user's: change only that field,
  and if it holds changes that aren't yours, stop and ask.
- `stationPieces` (`src/stationPieces.ts`) then draws one block for each different place, each with a row of lamps for the
  factories that share it. Planet base and Ringside, which have a second factory, get a second block too.
- **Under way:** the piece of the part being built, at its mount's place, with `shown` as the share of all its parts that
  are in, from 0.02 so the outline shows at once. `drawArriving` already draws that. It is drawn from the
  sim's state and has nothing to do with the dev slider, which still works on finished pieces.
- **The tooltip** (`stationTip`): `Building: Ammo factory, 44 of 48 parts`, and under it, for what it can't get
  on with, `Waiting for 4 steel`. If its own factory could make that and lacks an ore, name it:
  `Waiting for 4 steel (needs iron)`.
- A frame whose mount has no place outside still builds, with only the tooltip to show it.

### 4. Trying it quickly (*built*)

- **Dev panel**, in the "Station growth" section that has the slider, for the station you're docked at, else the
  nearest: **Start expansion** (skips the ten minutes) and **Bring its parts** (puts what's left in its
  stock, with no credits moved, so it fills at its usual rate). Both say what they did, or why they can't.
- **Demo reel scene** `station-grows` (`src/reel/scenes/`, on `homeSim`): a station low on ammo starts its
  factory, the carbon fibre goes in, it waits for steel, iron is sold to it, its ore factory makes the steel, the
  block fills, and its lamps run. The captions say what it waits for.

**Stop here for the user to try.** The answer changes what comes next, so its play item blocks.

## As built

- Shortages are looked at once a second, not every tick. The item an expansion under way will cure isn't counted.
- A grown part keeps the id of its expansion in its data (`expansion`), which is how the sim knows what it feeds.
- What services already owe (`partCarry`) is kept back too, so building never dips under the reserve.
- An expansion under way whose mount the layout has since filled moves to another free mount. It is dropped if there is
  none, or if the station now makes the item itself.
- A part being built where a block already stands (the `factory` mount shares the workshop's place) draws no outline:
  it would cover the block. The tooltip still tells.
- The tooltip stops naming an ore once the last of the item it waits for is being made.
- **Bring its parts** puts in what's missing past the reserve, so it can always finish.
- `npm run flow` says when a station starts and finishes an expansion, and how far each is, every hour.
- **A new game begins with Planet yard's ammo factory already under way**, with the start warmed on 2026-12-24.
- Found on the way, and there before this build: out of view, traffic buys and sells the same ore over and over at one
  station (silicon at the first Station, plain ore at Planet yard), thousands of runs an hour. It blurs what
  the runs below say about supply. **Fixed in Q-149.** A station that refuses a bought load (no room or no credits)
  sent it to the nearest buyer, often the station it had just bought at. The pilot keeps that station
  (`boughtAt`, saved), `Sim.oreSale` says the station takes nothing back from it (so the dock, the ring, the
  refusal's next buyer and the wait at home all pass it over), and `Sim.unloadOre` keeps the load aboard there.
  On the shipped world, seed 2, 30 game minutes out of view: 818 trader runs before, 2 after
  (`src/turnaway.test.ts`, "a load bought on a trade, refused").

**The runs so far** (seeds 1 to 3, stopped after the first hour or so): Planet yard started at 0.50, 0.62 and 0.60 h.
At 1 h seeds 1 and 2 had 44 and 41 of 48 parts in, waiting for steel with 11 and 17 iron in store but no plain ore, which steel also
takes. So what a player has to bring may be carbon, not iron; the tooltip names it.

## How we'll know

**Tests**, `src/expansions.test.ts` and the sim, on small worlds the tests build themselves:

- Short for under ten minutes starts nothing; a refill in between starts the count again; ten minutes starts one.
- None starts at a hole, at a station with no free mount, at one that already makes the item, or with the switch off.
- Parts go in only past the reserve, item by item, and the ledger adds up: parts taken are parts in.
- While it builds the station's target and its quote for steel are higher, and with an ore factory its price for iron is too.
- With iron sold to it, its ore factory makes the steel and the expansion finishes. With none it waits, and its factory goes
  on making its other product.
- Finished, the station has the part, makes ammo from steel, and hasn't moved. The layout's `spec` is unchanged.
- It survives saving and loading half built and finished. A save without the fields loads.
- A grown part on a mount the layout has since filled is dropped.
- After a warm-up no station has a finished expansion.
- Pieces: two factories at one place share a block, at two places they get two; one under way shows its share.

**In the background:** `npm run flow -- 4 <seed>` on seeds 1 to 3, after. Before, at 4 h, seeds 1, 2, 3:
Planet yard ammo 10, 10, 2 and steel 9, 9, 10; Innerside ammo 14, 14, 14; Planet base steel 18, 16, 15. Write here when Planet yard and
Innerside started, how far each got with no player, and whether Planet base got less iron. A station that is
still waiting after four hours is a finding, not a failure.

**Try it**

1. `npm run dev`, open with `?dev`, start a new game and fly to Planet yard (opposite Planet base). Hover it. If it isn't
   building yet, press **Start expansion** in the dev panel, Station growth.
2. Look at the side with the refinery's jaw: a dashed block, filling. The tooltip says what it waits for.
3. Mine what the tooltip says it needs (iron, or carbon) and sell it there, or press **Bring its parts**. Watch it finish, and its lamps start.
4. Did you want to help it along? Was it clear why it was building? What should a station grow next?

## Needs first

All built: station frames and parts, factories and recipes, the pieces outside, the demo reel, and the four ores and six parts.

## Not in this build

- **An expansion for the home station.** It isn't short of ammo. What it lacks is steel, and the part that would fit
  that is a berth for a crew that goes after iron: new behaviour, my suggestion for the second expansion.
- **A new station that starts as a core** and grows from there (*decided* as a direction), for instance at the crystal fields.
- **A stake:** shares, payouts, a say in what comes next (S-137). It needs two or three expansions to choose between.
- **More iron, or a lane that carries steel to these stations.** What the runs say about supply belongs to Q-124.
- Bigger frames, a ring, and a place to stay. *Sketched* 2026-12-25 (Q-150): **Station size** in the dev panel draws three
  bigger stages at true size, from `src/stationStages.ts`. The parts are wide enough
  for rooms, and the mouth, berth and tube move out to their ends; the service ring and the pads keep their places. Building one is Q-151.
- A radio line or news when a station starts or finishes one.
- Buying parts such as steel over the counter.
