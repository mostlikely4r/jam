# Cargo bays plan

Written 2026-11-30, from play the same day (inbox I-29 → S-99, Q-70). A ship has had one cargo bay
since the inventory plan, and the hauler hull was drawn with only one. This plan lets a hull carry
several bays, then brings back the loose cargo the item system took out (`docs/item-system-plan.md`,
"Loose, bouncing ore in the bay. A later step (*decided*)"), now as real blocks that can clog the
entry. Steps 1 and 2 are built (2026-11-30), step 3 on 2026-12-01.

Items marked *decided* are the user's calls. The rest is my proposal.

## The picture

**Several bays**

- **Each bay is its own grid with its own entry** (*decided*). Nothing passes from one bay to
  another in flight. Packing stays the same small puzzle, once per bay.
- **Only haulers get more than one bay for now** (*decided*). The `hauler` hull gets a second
  cargo-bay mount; player hulls keep one. Any hull the user draws in the designer may have as many
  bay mounts as they place.
- **Scooped things go into the first bay, in mount order, front to back** (mine), whose entry
  is open and has room. Unloading keeps S-44's rule inside each bay (nearest the entry first), bay
  by bay in the same order.
- **The ship screen shows each bay's grid side by side** (mine), and docked you can drag items
  between bays like between bay and locker. In flight each bay draws its own box.
- **A lane hauler's room stays `tuning.haulerVolume`** (mine, from the code: lane haulers carry
  `LanePilot.items` against that number, 480 volume, not their bay grid). Its bays are where that
  load is drawn: in view, each bay box shows blocks filling it in proportion to the load. Making
  the bays the hauler's real room would change the lanes' whole economy, and that waits for a
  reason to want it.

**Loose blocks**

- **Every scooped item arrives loose** (*decided*): ore, ammo boxes, dropped modules, anything
  the tractor brings in.
- **Loose items are blocks in their own shape that turn as they tumble, and they can clog the
  entry** (*decided*).
- **The bay's room is physical for the player** (*decided*). The bay is full when nothing more can
  get through the entry. This reverses "Physics deciding ore capacity" in the inventory plan's
  Not doing list, on purpose.
- **You clear a clog by placing** (mine): clicking a loose block snaps it into the nearest cell
  where it sticks, as placing works today. Thrust and turning throw loose blocks about, so a short
  burn can shake a clog loose.
- **Traffic in view packs now and then, so you can watch it** (*decided*: "slowly pack so you can
  see it move about and they take a moment to pack it from time to time"). Out of view nothing
  changes (mine): fixed room and instant auto-place.

## What to build

### Step 1: several bays (*built* 2026-11-30)

- **Data:** `Placed` (`src/grid.ts`) gains `bay: MountId`, the bay mount it sits in. `ship.hold`
  stays one list; `ItemPlace { at: "hold"; index }` still indexes it.
- **`src/sim.ts`:** `bayGrid(ship)` becomes `bays(ship): { mount: MountId; grid: BayGrid }[]`, in
  mount order, without destroyed ones. Every reader of `bayGrid` (14 in `src/sim.ts`, 2 in
  `src/inventory.ts`, 1 in `src/render.ts`) moves to it, working per bay: `cargoSpace` is the sum
  of each bay's room reachable from its own entry, `bayTotal` the sum of the grids, `packed`,
  `floatingIn`, `holdSpotFor`, `autoPlace`, `settleHold` and `repackHold` take the bay.
  `placeInBay` tries the bays in order. A destroyed bay lets only its own items drift out.
- **Hulls:** `src/hulls.json` gives the `hauler` hull a second mount of type `cargo bay`, placed
  along its long body; the user can move it in the designer. The hull designer
  (`src/designer/hulls.ts`) already adds mounts; check it allows a second `cargo bay` mount and
  draws each one's box.
- **Art:** `bayBox` / `drawBay` in `src/shipArt.ts` draw one box per bay mount. A lane hauler in
  view fills its boxes front to back with blocks, in proportion to `haulerVolumeUsed / haulerVolume`.
- **Ship screen** (`src/inventory.ts`): one grid per bay, side by side in mount order, each with its
  entry marked. Drag between bays when docked.
- **Buying a bay** (S-44, Q-15): "the smallest fitted bay" picks among all bays. Nothing else in S-44
  changes; Q-15 builds it after this.
- **Cargo picks** stay one set per ship (`src/items.ts` already says so).
- **Save:** `SAVE_VERSION` 23. An older save's hold all goes into the first bay. Regenerate
  `src/start.json` (`npm run world`).
- **Dev:** the dev panel's hull switch (`devChangeHull`, `src/main.ts`) already puts the player in
  the hauler, which is how to try two bays by hand.

*Tests:* two bays each fill from their own entry; scooping overflows from bay 1 into bay 2 when bay
1 is full or its entry blocked; destroying bay 2 frees only its items; `cargoSpace` sums both;
dragging between bays when docked; S-44's smallest-bay pick sees both bays; an old save loads into
the first bay; a one-bay ship behaves exactly as before (the existing bay tests pass unchanged).

*Try it:* `npm run dev` with `?dev`, Tab, switch your hull to the hauler. Open the ship screen (two
bay grids), fly out and mine: ore fills the front bay, then the back one. Watch a lane hauler leave
a station: its two boxes show its load.

**Stop here for the user to try.**

**As built (step 1):**

- `Placed.bay` is optional: lockers share the type and have no bay. Every hold item has one.
  `Spot` gains an optional `bay` too, so a drop or a bought part names the bay it goes in (the
  first bay without one).
- **Front to back** is by each mount's `x` (toward the nose first), the hull's mount order where
  two sit level. The hauler's second mount is `section2`, "Front cargo bay", at `x` -1.4, ahead of the
  first; the user can move it in the designer, and the order follows.
- `bayGrid` is gone: `bays(ship)` and `bayOf(ship, mount)` replace it. `settleHold` keeps each bay
  that still fits and repacks only the bays that don't; items whose bay is gone drift in flight,
  and docked go to another bay first, then the locker. `repackHold` can repack one bay (an ammo
  box leaving a sealed pocket repacks only its own bay).
- **A destroyed module no longer drops ore down to the free room** (`dropOre(ship, cargoSpace)`
  after any destroyed module, a leftover from when ore was a count). The destroyed bay's own
  items drift out through `settleHold`; that was needed for "only its own items".
- `bayBox` became `bayBoxes` (one per cargo bay mount, or one empty well mid-hull for a hull with
  none); `bayBox` is the first. The designer preview draws one per mount.
- **Save version is 24**, not 23: 23 was already taken by fuel step 4 (Q-91).
- The S-44 smallest-bay test isn't written: S-44 (Q-15) isn't built yet, so there is no pick to
  test. Q-15 should test that it picks among all bays.

### Step 2: loose blocks for the player (*built* 2026-11-30)

- **Loose blocks:** a new `src/looseBay.ts` (the old `src/cargoBin.ts`, removed in 52f1321, is a
  reference for the feel). Each loose item is a body in its bay's box frame: `{ module, x, y, angle,
  vx, vy, spin }`, a rectangle the size of its cells. It collides with the box walls, with placed
  items and with other loose blocks, and feels the ship's acceleration and turning as forces in the
  box frame. Damped, and asleep when slow, so a quiet bay costs nothing. Seeded, so tests repeat.
- **`Ship.loose: LooseBlock[]`**, per bay. Loose items are the ship's cargo: they count, they sell
  (loose first, then placed, as the old locked ore did), they drift out at death or when their bay
  is destroyed.
- **Getting in is physical:** a scooped item enters if its block, set just inside the entry, would
  overlap no loose block and no placed item. If it would, the tractor holds the item at the mouth
  for `tuning.entryWait` (3 s, mine), trying again each tick, then lets it go to drift free. That is
  the clog. `cargoSpace` for the player becomes "can the next item get in", and the tractor and
  meters read that. Placed items keep all of today's rules.
- **Placing:** clicking a loose block, in flight or on the ship screen, snaps it into the nearest
  cell where it sticks (same rules as today's placing; it may block the entry, the player's choice).
  If no such cell exists, nothing happens and the screen says so. Docked, loose blocks can be
  dragged like any item.
- **Ship screen:** draws the loose blocks on the bay grid where they are, each frame, lit up as the
  old loose ore was.
- **AI ships are unchanged in this step:** they keep instant auto-place.
- **Save:** loose blocks save with their place and turn (`SAVE_VERSION` 24).

*Tests:* a scooped item arrives loose; a block over the entry stops the next item, which waits
`entryWait` and then drifts; placing a loose block snaps it to a sticking cell and clears the
entry; thrust moves loose blocks; selling takes loose before placed; death and a destroyed bay set
loose blocks adrift; a save round-trips them; an AI miner still auto-places.

*Try it:* `npm run dev`, mine a field with the tractor. Ore and loot tumble in the bay box; keep
scooping until the entry clogs and the tractor holds a piece at the mouth. Burn hard to shake it,
or click a block to place it, and scoop again.

**Stop here for the user to try.**

**As built (step 2):**

- **`src/looseBay.ts`** holds the physics: each block a rectangle in its bay's grid frame, in cells,
  knocked about by separating axes with a little bounce and grip, damped, asleep after half a
  second still, and woken by a push or a knock. The ship's acceleration reaches it through
  `FEEL` (0.04 cells a second a second per world unit), turned into each bay's frame by its mount's
  facing; the ship's turning flings blocks out from the bay's middle. The physics is deterministic;
  only a block's sideways drift and spin as it comes in use the sim's seeded random.
- **Getting in:** a block is set touching the entry's edge, long side along it, tried from the
  entry's middle outward in quarter cells; it comes in at 6 cells a second, so the next can follow a
  beat later. An item that can't get in is held at the mouth (`Loose.mouth`, the first bay's mount)
  for `tuning.entryWait`, then let go with a small kick, and the tractor leaves it be for another
  `entryWait`, at least a second (`Loose.spurned`), so it doesn't catch it straight back. "Bay entry clogged" floats
  over the ship once a piece has waited half a second (not while the last piece is still clearing
  the way in). A flung piece of several items comes in one at a time.
- **Room:** `intakeOpen(ship)` (a piece of ore could get in through some entry) is what the
  player's tractor goes by. The player's `cargoSpace` is 0 while that's false, else the old
  reachable room less the loose blocks' cells, at least 1. Placed items keep all their rules and
  don't see loose blocks: a placed item set over one shoves it aside.
- **Placing:** `placeLoose(ship, index)`. In flight, a left click on your own ship places the block
  nearest the pointer (cells are a few pixels on screen, so the ship is the target); on the ship
  screen a click on a lit block places it. With no spot, "No spot where it sticks" floats over the
  ship and shows on the screen. Docked (or with `fitAnywhere`), a loose block drags like any item:
  a new `ItemPlace` `{ at: "loose" }` that `toHold`, `toLocker` and `sellItem` take; fitting
  straight from loose is refused, place it first.
- **Selling:** the dock's unloading and a deposit take loose ore first. A loose ammo box doesn't
  feed the guns until it's placed.
- **Gone:** a wreck sets loose blocks adrift with the rest; a destroyed bay's loose blocks drift
  out (docked: another bay, then the locker), as its placed items do. A hull change packs loose
  blocks in with the rest of the cargo.
- **Save version is 26**, not 24: 24 and 25 were taken by step 1 and wingman fits. Older saves
  load with nothing loose. `src/start.json` is regenerated.
- **Dev:** Tab, New ship group, **Scoop 5 ore loose** (`devScoopLoose`) brings ore in through the
  entry without mining, to try a clog; `entryWait` is a tweak in the same group.
- AI ships are untouched: `ship.loose` stays empty for them, and only the player's ship runs the
  bay physics (`shakeLoose`, in view or not: the player is always flown).
- **After play (2026-12-01, P-35 / I-3):** loose blocks are 75% of their placed size
  (`LOOSE_SCALE` in `src/looseBay.ts`), so they slide in and past each other better; their room in
  the bay still counts at full size. A test of the feel. The user isn't sold on the loop yet:
  keeping the ship screen open to place blocks isn't a long-term answer. Auto-packing is parked as
  S-109.

### Step 3: traffic packs in view (*built* 2026-12-01)

- AI ships that scoop (miners, traffic), while in view, get loose blocks as the player does.
- **Packing:** when its entry clogs, or it holds `tuning.packAfter` (4, mine) loose blocks, the ship
  stops working and coasts (controls off), and its loose blocks snap one at a time into the spots
  `autoPlace` picks, `tuning.packEach` (1 s, mine) apart. Then it goes back to work.
- **Crossing the edge of view:** going out, its loose blocks are auto-placed at once (what won't
  place goes adrift, as `repackHold` does today). Coming in, what's placed stays placed.
- An AI in view packs as well as auto-place, just later, so it carries about what it carries out of
  view; the in-view rules (`docs/in-view-plan.md`) keep anything from vanishing.

*Tests:* an in-view miner's scooped ore arrives loose; it pauses to pack at `packAfter` or a clog,
then resumes; leaving view auto-places its loose blocks; a probe run of an in-view and an
out-of-view miner over the same field carries within 10% (log to `docs/parity-log.md`).

*Try it:* `npm run dev`, park near a field with miners at work. Watch their bay boxes fill with
tumbling blocks, and now and then a miner drift a moment while its blocks click into place.

**As built (step 3):**

- **Who:** any AI ship with a bay, on screen (`Sim.scoopsLoose`: `inView` and a bay). Only ore:
  AI ships still pick up nothing else. With no view set (tests, no-player runs, the bots) nothing is
  on screen, so those keep instant auto-place.
- **Getting in:** each piece it touches comes in through an entry as the player's do (`enterBay`).
  No hold at the mouth: a piece that can't get in yet stays out there touching and is tried next
  tick. The tractor and its pilot go by `cargoSpace`, which for an AI ship now takes its loose
  blocks' cells off its room.
- **Packing:** `Ship.packing` (seconds to the next snap; absent when not packing) starts at
  `tuning.packAfter` loose blocks, or once no entry has been open for half a second (the same beat
  as the player's clog note, so the last block clearing the way doesn't count). `moveShip` zeroes
  its controls while it packs, as it does for a critical ship, so it coasts and holds fire; it
  scoops nothing meanwhile. Each `tuning.packEach` the first loose block goes where `holdSpotFor`
  (auto-place, front bay first) puts it, or adrift if nowhere. Both tweaks are in the dev panel
  beside `entryWait`. Docked, or out of view, everything loose is placed at once.
- `packing` saves with the ship; no save version change (an older save simply has none).
- `farside.ts`: `packLoose` (in view only) and `scoopsLoose` (on the `IN_VIEW` list).
- **Probe:** `npx vite-node src/profile/pack-probe.ts [minutes] [seeds]` runs the home world's test
  drone with the camera on it and with no view, seed by seed, and compares ore delivered; result in
  `docs/parity-log.md`: over 4 seeds of 30 minutes, in view carried 6.5% less (316 ore against
  338), within the plan's 10%.

## How we'll know

The tests in each step, `npm test` and `npm run build`. The question this plan answers: does
loose, clogging cargo make scooping a small, physical choice (when to place, when to shake) rather
than admin? **It fails if** clearing clogs feels like a chore on every trip; then raise `entryWait`
or make the entry wider before dropping the idea.

## Needs first

- Nothing unbuilt. The bay grids, auto-place, the hauler hull, `devChangeHull` and the in-view
  rules exist. S-44 (Q-15) builds after step 1.

## Not in this build

- **Docking the old hauler:** Q-71 (S-100).
- **Collision fitting the hull:** Q-69 (S-98).
- **Bays as a lane hauler's real room**, and a second bay on player hulls.
- **Per-bay settings** (an ammo-only bay, say). One set of cargo picks per ship.
- **Items passing between bays in flight.**
