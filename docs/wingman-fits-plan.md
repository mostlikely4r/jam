# Wingman fits plan

Written 2026-11-30, from a product talk with the user (queue Q-86, backlog S-13's "drone upgrades",
split off as S-107). Items marked *decided* are the user's calls; the rest is proposal, open to veto.
Slice 1 (steps 1–3) built 2026-11-30 (Q-89); slice 2 (steps 4–5) built 2026-11-30 (Q-90).

"Wingman" is the player's name for the ships you buy that fly trips for you: in code still
`DronePilot`, `sim.drones` and `Sim.buyDrone` (`docs/drone-bay-plan.md` renames only the text the
player reads). "Drone" in this plan means those code names, never bay drones.

## Why

S-13, an early note, asked for "drone upgrades such as cargo". Here is what exists today:

- Your wingmen already buy upgrades by themselves. A wingman has `buys = "upgrades"`, and
  `DronePilot.shop` buys `sim.wishlistFor(ship)[0]` with your money whenever you keep
  `tuning.droneBuffer` (500) after the purchase.
- You have no say in what they become. Every wingman is a racer (`Sim.addDrone` defaults to
  `"racer"`) and buys down `TRAFFIC_BUY_ORDER`.
- `considerTow` skips any ship with an owner, so a wingman never becomes a tow ship.

The user chose (*decided*) to make wingmen something you shape. That follows pillar 3: "alive
without you, and more and more yours". Each wingman gets a **goal fit** and grows into it by
itself.

Premises:

- Where it comes from: the user's call in this talk, and their love of visible, purposeful traffic.
- What's a guess: that choosing a goal and watching a wingman grow into it is fun rather than admin.
  The user's word was "I suppose".
- That's why step 3 stops for the user to try, before the hull swap (the heavier half) is built.

## The picture

**A goal fit per wingman** (*decided*)

- Each wingman has a goal, `DronePilot.goal: GoalFit | null`, and buys toward it by itself, with
  your money, above `droneBuffer`, as today.
- `null` means **Its own list**: today's behaviour, and the default for a new wingman.
- **A goal holds**:
  - the hull (*decided*: hull and modules);
  - the part on each mount;
  - the programs loaded (proposal: Tow control is a program, so a tow fit needs it).
  - As data: `{ model: ShipModel; fit: Partial<Record<MountId, PartId>>; programs: PartId[] }`.
    Wear, ammo, fuel and the hold aren't part of it.
- **"Copy my fit"** (*decided*: the only way to make a goal for now). It snapshots your own ship's
  hull, the part on each mount and your loaded programs into that wingman's goal. To give a wingman
  a tow fit, you fly one yourself once and copy it.

**Where you set it** (*decided*: at a dock, picked up at the wingman's next dock)

- The dock screen (the shop, B, in `src/main.ts`) gets a **Wingmen** section. It shows one row per
  wingman of yours. Each row has:
  - its number (the radio's "Your wingman 1"), its hull and its current fit as icons;
  - its goal: "Its own list" or the copied hull and icons, with what's still missing dimmed;
  - two buttons: **Copy my fit** and **Its own list**.
  - Proposal: the row also shows "Waiting: new goal at next dock" until the wingman has it.
- **The order waits for the wingman's next dock** (*decided*):
  - Setting a goal stores it as `DronePilot.pendingGoal`.
  - The wingman takes it as its `goal` the next time it docks at any station. The station network
    carries it, which keeps pillar 1's "remote orders need a carrier".
  - Setting a goal again before then replaces the pending one.
- You can do this at any dock where you're docked, and there's no fee (proposal).

**How a wingman reaches its goal** (proposal, except where marked)

- **Its wishlist becomes "what's missing from the goal"**. With a goal, `wishlistFor` returns, in
  this order:
  1. the goal's hull, if it differs (step 4);
  2. each mount whose fitted part isn't the goal's, in the goal hull's mount order;
  3. each goal program it doesn't own.
- Each entry is filtered by what the station can sell, as today (`wouldUse`, `canBuy`).
  Without a goal, it's today's list.
- **It buys one thing per dock visit**, as today, through `buyPart` (and `buyHull` in step 4),
  keeping the buffer.
- **A part it can't buy here** (not sold, no stock, no inputs) is skipped. It buys the next one and
  tries again at the next dock.
- **Parts on the goal hull's mounts that the current hull lacks wait** until the hull is swapped.
  On a racer with a floater goal, it buys what fits the racer now, but never a part the goal
  replaces later. Proposal: once a hull is in the goal, it buys nothing for mounts the goal hull
  doesn't have.
- **Old parts are sold to the station, with the money going to you** (*decided*). That's today's
  rule for anyone but the player in `buyPart`, and the same goes for a replaced hull (step 4). It
  never puts anything in your locker.
- **A goal that matches the ship** is reached: it buys nothing more and keeps flying. If a part is
  destroyed, it's on the list again, so the wingman buys it back.

**The job follows the parts** (*decided*)

- A wingman that has a working clamp and owns Tow control becomes a tow ship, using today's
  traffic tow code (`towShip`, `buyTow`, `towControl`, `src/pilot.ts`).
- Without both, it mines, as today. Losing either one turns it back into a miner.
- So `considerTow`'s owner check changes: an owned ship doesn't *roll* to become a tow ship (no
  `towShipChance`, no `towShareFull`). It is one exactly when its parts say so.
- A tow wingman's money is still yours. Its earnings go to your account as a mining wingman's do
  (proposal, as today for anything a wingman earns).

**The hull swap** (*decided*: the goal includes the hull; proposal for the rules)

- **When it can afford the swap.** A wingman buys the goal hull only when your credits above the
  buffer cover the hull's price after trade-in (`planHull`'s `net`), plus every goal part on the
  new hull's mounts that doesn't carry over. It never ends up on a bare hull halfway through.
- **Ordering and waiting.** It orders through `buyHull`, at a station whose yard sells that hull.
  - With a workshop, the hull is built over time (`HullOrder`). The order gains `for`, the wingman's
    ship, and the wingman waits docked there until the order is done.
  - `handOverHull` hands the finished hull to the ship named in `for` (today: the player only).
  - Without a workshop, `changeHull` swaps it at once.
- **What happens to the old fit.** On the swap, what carries over moves across (`planHull`). What
  doesn't fit the new hull is sold to the station with the money to you, instead of going to a
  locker (`plan.locker` is sold for a wingman's ship).
- **If no station it visits sells the hull**, it never swaps. The row shows the hull in the goal
  as "not sold here" when you're docked somewhere that doesn't sell it.

**Saves.** `goal` and `pendingGoal` are plain data on the pilot and are saved with it. Pilots are
already saved whole (`src/save.ts`). `SAVE_VERSION` goes up by one. An older save loads with every
wingman on Its own list.

## The build

### Slice 1: goals for modules and programs

**1. The goal and the wishlist.** *Built 2026-11-30.*

- `GoalFit`, `goal` and `pendingGoal` on `DronePilot`.
- `pendingGoal` becomes `goal` when the wingman docks.
- `wishlistFor` builds the goal list for a ship with a goal, holding back mounts the goal hull
  doesn't have.
- Nothing else in `DronePilot.shop` changes.

**2. Job from the parts.** *Built 2026-11-30.* `considerTow` and the tow code accept an owned ship that has a working
clamp and owns Tow control, with no roll. A wingman without both, or one that loses either, goes
back to mining.

**3. The Wingmen section and the dev button.** *Built 2026-11-30.*

- The rows, "Copy my fit" and "Its own list" in the dock screen (`src/main.ts`), along with their
  state in the shop's change key (`state` around `src/main.ts` line 993).
- A `?dev` button, **Wingmen rich**, adds 20,000 credits to your account so wingmen buy fast. A
  second button, **Wingmen dock now**, sends every wingman to its home dock, so goals take
  effect without waiting for a trip.

**What the build changed from the plan (slice 1):**

- `pendingGoal` is a `GoalOrder` (`{ goal: GoalFit | null }`) rather than a bare fit, so "Its own
  list" waits for the next dock the same way a copied fit does.
- `wishlistFor` lists a goal part only where buying it would land it on mounts the goal wants that
  part on. That covers "mounts the goal hull doesn't have" and "never a part the goal replaces
  later". A gun the shop would put on a free gun mount the goal leaves empty is held back for now.
- A destroyed goal part is on the list, but the shop can't sell the same part onto its own mount:
  the dock's repair replaces it (at home), as for any ship. The wingman skips to the next thing.
- A wingman's goal shopping takes the first entry this station sells (`Sim.sellsHere`) and waits
  if it can't afford it; with Its own list it shops as before.
- It loads the goal's programs it owns, and unloads programs not in the goal to make room.
- A wingman tows while it has a working clamp and owns Tow control (`towShip` is set from the parts
  every tick); its block jobs keep `droneBuffer`, not traffic's buffer (`Sim.bufferOf`).
- Goals are not saved yet: a reload puts every wingman back on Its own list (step 5).
- **Dev tools** (`?dev`, Tab, Parts group): **Wingmen rich** (`Sim.devWingmenRich`, +20,000
  credits) and **Wingmen dock now** (`Sim.devWingmenDock`, every wingman jumps into its home dock).

**Stop here for the user to try** (a play item). Is giving a wingman your fit and watching it fill
in worth it, or is it admin? Does a tow wingman read as yours?

### Slice 2: the hull and saves

**4. The hull swap.** *Built 2026-11-30.*

- The goal hull is first on the wishlist when it differs.
- The affordability rule (the hull plus the parts that don't carry over).
- `HullOrder.for` and `handOverHull` for wingmen, with the wingman waiting docked while its hull is
  built.
- A wingman's leftover parts are sold, not put in a locker.
- The "not sold here" note on the row.

**5. Saves.** *Built 2026-11-30.* The version bump, and older saves loading with no goals.

**What the build changed from the plan (slice 2):**

- The hull is not an entry in `wishlistFor`, which stays a list of parts (chatter and the turn-away
  weights read it). `DronePilot.shopForOwner` checks the goal hull first: at a dock that sells it,
  the wingman saves for the whole swap (`Sim.goalHullCost`) and buys nothing else there; at a dock
  that doesn't, it buys goal parts as before.
- A wingman's cargo the new bays can't take is sold too (`HullPlan.sold`), with the parts that have
  no mount, rather than refusing the swap.
- A wingman's hull order doesn't count as the player's: it isn't in their order bars
  (`ordersAt`) and doesn't stop them ordering a hull of their own (`hullOnOrder`). Each wingman
  has at most one (`Sim.hullOrderFor`).
- A wingman lost before its hull is done is paid back, as the player is when the ship the hull
  was for is gone.
- A wingman with a hull on order that finds itself out of that dock (it fled, say) flies back to it.
- The row says "Waiting for its new <hull> hull at <station>" while one is on order, and
  "(hull not sold here)" after the goal's hull where you're docked.

## How we'll know

- **Unit tests** (a new `src/wingmen.test.ts`):
  - A wingman with a pending goal takes it at its next dock and not before. Setting a second goal
    before then replaces the first.
  - With a goal, `wishlistFor` lists the goal's missing modules in mount order, then missing
    programs. A matched goal lists nothing. Without a goal, it's today's list.
  - A destroyed part that's in the goal is on the list again.
  - It buys only above `droneBuffer`. The replaced part is sold to the station and your credits go
    up by its value.
  - A racer wingman with a floater goal buys nothing for mounts the floater lacks.
  - A wingman with a clamp and Tow control tows, with no roll. Taking the clamp off turns it back
    into a miner.
  - Slice 2:
    - It doesn't order the hull until your credits cover the hull's net plus the parts that don't
      carry over.
    - With a workshop, it waits docked and is handed its hull when the order is done.
    - Leftovers are sold, never put in a locker.
    - A save keeps goals and pending goals. An older save loads with none.
- **Existing suites** pass (`pilot`, `shop`, `hullbuy`, `tow`, `save`, `sim`). Traffic without an
  owner keeps its roll to become a tow ship.
- Full check: `npm test`, then `npm run build`.

**Try it:** `npm run dev` with `?dev`, new game in the racer. Earn or use **Wingmen rich**, then
buy two wingmen at home (the shop's wingman cell). Swap your own Gun 1 for Gun 2 and buy a cargo
bay. Open the shop's Wingmen section and press **Copy my fit** on wingman 1: its row says it waits
for its next dock. Press **Wingmen dock now** in the dev panel. Wingman 1 takes the goal, and over
its next docks its fit icons fill in to match yours while wingman 2 keeps its own list. For a tow
wingman, fit a clamp and load Tow control yourself, copy, and watch it start towing rocks.

## Needs first

- Hull buying (`docs/hull-buying-plan.md`, built and tried 2026-11-25), the clamp and Tow control
  (`docs/clamp-tow-plan.md` slice 1, built 2026-11-24), and traffic tow ships (`towShip`,
  `buyTow`, built). Checked 2026-11-30.
- The text name "wingman" comes from `docs/drone-bay-plan.md` step 7 (Q-88). If that hasn't landed,
  this build may use the word in its own new text anyway. It doesn't wait on the drone bay.

## Not in this build

- **Named fits** ("miner", "tow ship"), a library or a fitting editor for goals.
- **Changing goals from far away** (in flight, by courier or comms range).
- **More jobs following parts** (a hauler wingman carrying blocks, a guard), beyond mining and
  towing.
- **Bay drones in a goal fit**: once the drone bay exists, a copied bay and its drones would be
  part of the goal.
- **Fuel against cargo** as a real tradeoff (S-13's first thread): tanks and bays sharing room.
  Left in S-13 for the cargo-bays work.

## Not doing

- **Fitting wingmen by hand** module by module. The goal does it.
- **Putting a wingman's old parts in your locker.** They're sold.
- **A job setting separate from the fit.** The job follows the parts.
- **Goals that apply at once in flight.** A wingman picks a goal up at its next dock.
