# Docking plan

Written 2026-11-30, after a talk the same day (inbox I-31 → S-100, Q-71). Step 1 is *built* (2026-11-30,
Q-77), step 3 is *built* (2026-12-01, Q-97), step 2 is *built* (2026-12-02, Q-78), step 4 is *built* (2026-12-02, Q-79),
step 5 is *built* (2026-12-03, Q-115).

**Why.** The station's dock is a gray-box square beside the station. Any ship floats into it, the
dock's drag (`tuning.dockDrag`) slows it, and it counts as docked (`Sim.dockedAt`, the dock part's
`shape: "box"`). That was always "it works for now". Since lane haulers became normal ships, the
old hauler no longer docks on the side of the station. It uses the same box (user's play, I-31).
The user wants docking to be more involved: a real way in, landing pads, precision for those with
the thrusters for it, a beam for those without, a waiting line, and external docking for big ships
again.

**What rests on a guess.** That flying into a station is fun, and that it stays fun on the tenth
visit, is a **guess**: nobody has flown it. So are the sizes below: a 60-unit room cell, the fees,
and the speeds. Step 1 is the smallest version, for the player alone, and it stops for the user to
try.

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

## The picture

**Three ways in, each its own frame part**

- **The interior: fly in through a mouth, land on a pad** (*decided*). Shop, fitting, repair and
  every other dock service open when you are clamped on a pad. Small ships use it.
- **The service ring: a fly-through field outside the station** (*decided*; the ore intake grew into
  it 2026-12-01, from play P-36 / I-5). Your bay drops its ore there, and a tractor beam visibly
  pulls each chunk into the station; on the same slow pass the station refuels, rearms and repairs
  you. It doesn't count as docking. The everyday loop is mine, a pass through the ring, mine; you
  go inside for the shop.
- **The external berth: big ships clamp to the side** (*decided*). It gives full service. This
  brings back the old hauler docking on the side.
- **Each is a frame part on a mount** (mine, from `docs/framework.md` and
  `docs/station-frames-plan.md`). Systems ask "what has an interior?" or "what has an intake?",
  never "is this the station?".

**Who flies in**

- **The station reads the ship's parts** (*decided*). A ship that can't dock by hand is always
  auto-docked by the station's guidance beam, for a small charge. A ship that can gets the choice:
  auto-dock for the charge, or fly in by hand.
- **"Can dock by hand"** (mine): a working reverse thruster and both strafe thrusters (the
  `thrusterReverse`, `thrusterStrafeLeft` and `thrusterStrafeRight` roles), none damaged. Hulls
  start with those mounts empty (`docs/fitting-plan.md`), so a new player is beamed in. Flying in
  by hand comes with the thrusters, which already feel like upgrades (user's play, first flight).
- **The choice is a ship tweak, Docking: Ask / Auto / By hand** (*decided* as "a tweak or prompt";
  the three values are mine). It lives with the other ship tweaks (where `sellOre` lives). With
  Ask, a small prompt shows when you get your pad: **Auto-dock (N cr)** or **Fly in**, as two
  buttons you click. Ships that can't dock by hand skip the tweak.
- **Can't pay, still beamed** (mine): a ship that can't dock by hand and can't pay the charge is
  beamed in for free. Nobody is stranded outside a station.

**The interior**

- **Different at each station** (*decided*). A simple station has a short way in: a mouth, a bend
  or two, a hangar with pads, and a launch tube. A big hub has more. Each layout is data you edit
  in the designer.
- **Built from snap-together rooms** (*decided*). These are the kinds: mouth, straight corridor,
  bend, junction, hangar (with N pads) and launch tube. Each room carries its own walls and its own
  path line. Rooms connect where their open ends meet.
- **Auto-dock follows the chained path lines** (*decided*). There is no pathfinding through drawn
  walls. The route is a walk through the room graph, from the mouth to the hangar with your pad,
  and from the pad to the tube.
- **A top-down cutaway** (mine). Once you're inside a station's outline, its roof fades to a faint
  outline and you see the rooms, pads, pad numbers and other ships inside. From outside, the roof
  is drawn as now and ships inside are hidden under it, so you see them disappear into the mouth.
- **Walls are a soft bump** (mine): no damage. The part of the ship's speed going into the wall is
  removed, and a little of the rest is lost. This is a methodical game, not a twitch game
  (`docs/vision.md`).
- **The interior has the dock's drag** (mine): `tuning.interiorDrag`, starting at the old
  `dockDrag`. It's a guess to judge in step 1: enough to make precision comfortable, not so much
  that drifting stops being drift.
- **The interior is safe** (mine), as the dock is today. Guns don't fire inside, and nothing
  outside targets a ship inside.
- **Ships pass through each other inside** (mine). Only walls collide in the interior, so a beamed
  ship and a hand-flown one never jam a corridor.

**Pads, landing and the waiting line**

- **Getting close gives you a pad number or a place in line** (*decided*). It happens within
  `tuning.dockClaimRange` of the mouth (a guess: 600). Flying too far away, past
  `tuning.dockLoseRange` (a guess: 1200), loses it.
- **You're free to fly as you want** (*decided*). Nothing stops the player going in before their
  turn. AI ships wait their turn outside (*decided*). They hold in a visible line off the mouth
  (mine).
- **Early in the hangar, you hover** (mine). Your pad is still taken, and you wait until it frees
  up. There's no penalty.
- **Landing** (mine): a ship clamps when its middle is within `tuning.padRadius` (a guess: 14) of
  its **own** pad and it is slower than `tuning.landSpeed` (a guess: 15) for half a second. Its
  speed goes to zero, it snaps onto the pad and keeps its heading. Other pads are just floor.
- **Clamped is docked** (mine). `Sim.dockedAt` returns the station for a ship clamped on one of its
  pads or berths, so every service reading `isDocked` works unchanged.

**Leaving**

- **Any ship flies out by hand, for free** (*decided*, 2026-12-01, from play P-36 / I-6; it was
  only a ship with the thrusters). Any thrust or turn lets the clamps go, so a click to move works
  too, and the ship flies back out through the interior, or out the launch tube. The beam leaves a
  ship on its way out be. Only flying *in* by hand still needs the reverse and strafe thrusters.
- **The automatic launch costs a fee** (*decided*). The station beams the ship to the tube and
  fires it out at `tuning.launchSpeed` (a guess: 250) along the tube's facing. A ship that can't
  dock by hand always launches. It pays the fee if it can, and goes free if it can't (mine, as for
  docking).
- **AI ships choose by their spending habits** (*decided*). Some pay to launch, others fly out
  slowly to save the fee. The same goes for auto-dock against flying in by hand. With the AI
  designer built (`docs/ai-designer-plan.md`), these are two choices in its rule set (mine).
- **The mouth and the tube are on different faces of the station** (mine), so launched ships never
  fly into the line coming in.

**The ore intake**

- **Fly through and the ore goes out** (*decided*). A ship in the intake field, slower than
  `tuning.intakeSpeed` (mine, a guess: 80), with Sell ore on (`Sim.sellsOre`), drops one ore item
  the station buys every `tuning.intakeDrop` seconds (a guess: 0.2). The items leave from the bay's
  entry, nearest the entry first, as unloading does now (S-44). It never stops you or takes a pad
  or a place in line.
- **A beam pulls each chunk in, and you're paid when it arrives** (*decided*). The chunk is drawn
  as its item, on a beam line from the intake's slot, moving at `tuning.intakeBeamSpeed`. On
  arrival it is sold exactly as `Sim.unloadOre` sells one item today: the ledger, the station's
  storage, the board's news and the owner's purse. The price is locked when the chunk leaves the
  bay (mine), so nothing changes while it's in flight.
- **Chunks in the beam are safe** (*decided*). Nothing can tractor, shoot or snatch them, and they
  collide with nothing. If the ship flies off, chunks already out still arrive and pay.
- **At a station with an intake, the pad no longer auto-sells ore** (mine). Ore has one way in.
  Selling by hand in the shop screen, where it exists, stays.
- **Refuel, rearm and repair in the ring too** (*decided*, 2026-12-01: one ring for all four, not
  a spot per service). A ship in the field, below `intakeSpeed`, is served as on a pad today: the
  tank filled, the ammo boxes topped up to the keep count and the hull mended at `repairSpeed`,
  each from the station's stock and paid the same way. Mending takes time, so a damaged ship
  hovers in the ring a while; that's fine. The pad keeps these services too, for a ship that's
  inside anyway.

**The external berth**

- **Which hulls must use a berth is a hull setting** (mine): `hullInfo.docks`, either `"interior"`
  (the default) or `"berth"`, set on the hull's page in the designer. It is not worked out from
  the hull's size. The `hauler` hull gets `"berth"`.
- **The berth is a frame part on the station's existing `berth` mount** (mine). The old hauler
  spot is already a mount on the station frame (`FRAME_MOUNT_TYPES`). The pirate base's black
  market keeps using its own `berth` mount through `padOf`, unchanged.
- **The same rules as pads** (mine): a berth number or a place in line when you get close, an
  auto-clamp for the charge, or a hand approach for ships that can dock by hand. By hand, the ship
  clamps when it is within `tuning.berthRadius` of the berth point, slower than `landSpeed`, and
  within 20° of the berth's facing.
- **Full service** (*decided*). Clamping counts as docked, so the shop, fitting and every other
  service open.
- **Cargo moves visibly** (*decided*). While items move at the berth (a lane hauler's loading at
  `tuning.haulerLoadRate`, a trade), arms or a short beam are drawn between the ship's bay mounts
  and the berth, with blocks moving along them. This is only how it looks: the timing is today's.
- **Leaving a berth is a push off** (mine). There's no tube and no launch fee: the clamps let go
  and the ship flies away.

## The build

### 1. The player flies in (*built* 2026-11-30)

The smallest version the user can try: one interior at every station, player only.

- **A new frame part, `interior`**, on a new mount type `interior`, in `src/frameParts.ts`
  (`FRAME_PARTS`, `FramePartData`) and the kinds in `src/fitting.ts` (`FRAME_PART_KINDS`). Its data:
  - `cell`: world units per room cell. It defaults to `tuning.interiorCell` (60, a guess:
    `SHIP_RADIUS` is 12 and the station is `STATION_HALF * 2` = 300 across, so 5 × 5 cells).
  - `rooms`: a list of `{ kind, x, y, turn }`. `x` and `y` are whole cells from the mount,
    `turn` is 0–3 quarter turns, and a hangar also has `w`, `h` (2–4 cells) and `pads`.
- **A new module `src/interior.ts`**, pure logic so `test:fast` covers it:
  - The room kinds, each with its cells, open edges, walls and path points in its own frame,
    turned by `turn`. Mouth: one cell, open outward and inward. Straight, bend and junction: one
    cell, open on two opposite, two adjacent and three sides. Hangar: `w × h` cells, open where
    its data says, with its pads along the wall facing its entry, one per cell of width, up to
    `pads`. Tube: one by two cells, open inward and outward.
  - `checkInterior(rooms)`: what's wrong with a layout, or nothing. A layout is valid when it has
    exactly one mouth and at least one tube, both opening out of the station's square on
    different faces; at least one hangar; no overlapping cells; every room joined to the mouth;
    and every open end either meeting another room's open end or opening outside (only mouths and
    tubes may do that).
  - `interiorWalls`: the wall segments in station coordinates, and `interiorRoute(from, to)`: the
    path points between two places (the mouth, a pad, the tube), walked through the room graph.
- **The frame's own layout** in `src/hulls.json`, on the station frame's new `interior` mount: a
  mouth, one or two bends, a 2 × 2 hangar with 2 pads, and a tube out another face. It is placed
  on the faces the old dock box doesn't use.
- **Station collision with an interior**, in `Sim.moveShipWithCollision`, where today's code
  sweeps the `STATION_HALF` box (`sweepBox`). For a ship inside the station's square, or coming
  in through the mouth, the box gives way to the interior's walls. Outside, the square stays
  solid except at the mouth's and the tube's openings. Walls are the soft bump above. Rocks,
  loot and other ships outside still meet the solid square.
- **Docking state on the ship**: `ship.dock`, which is `null` or
  `{ station, kind: "pad", index, stage }`, where `stage` is `"claimed" | "beamIn" | "clamped" |
  "beamOut"`. `Sim.dockedAt(ship)` returns the station for `"clamped"`. At a station with an
  interior, the player is docked only when clamped: the old box no longer counts for the player
  there.
- **Claiming**: within `dockClaimRange` of the mouth, the player gets the first free pad. In step 1
  only the player uses pads, so there is no line. Past `dockLoseRange`, the claim is dropped.
- **The Docking tweak** (Ask / Auto / By hand) and the prompt with two buttons. Add `canDockByHand(ship)`
  to `Sim`: the roles above, working.
- **The beam**: within `tuning.beamCatch` (a guess: 150) of the mouth and slower than
  `tuning.beamCatchSpeed` (a guess: 60), a ship set to auto is caught. It pays
  `tuning.autoDockFee` (a guess: 10 credits) if it can, then is carried along `interiorRoute` at
  `tuning.beamSpeed` (a guess: 60), without turning (*decided* after play, I-4), and clamped on its
  pad with the heading it was caught with. Leaving by the beam, it turns only in the launch tube,
  to face out. A ship that can
  dock by hand cancels the beam with any thrust, without a refund. Input is ignored for a ship
  that can't.
- **Landing by hand**, **hovering**, **leaving** (thrust off the pad for free, or **Launch (N cr)**
  for `tuning.launchFee`, a guess: 10) and **can't pay, still served**, all as in the picture.
- **Drawing**, in `src/render.ts` and `src/stationArt.ts`: the cutaway (the roof faded while the
  player is inside the square), the room floors and walls, the pads with their numbers (yours
  highlighted), the beam as a line along the route while you're being carried, and ships inside
  hidden under the roof when seen from outside. The mouth and tube openings show on the hull
  from outside.
- **The HUD** shows "Pad 2" while claimed. The dock-click autopilot (`docs/dock-click-plan.md`) and
  `Sim.dockPoint` aim the player at the mouth's approach point, outside the mouth, when the
  station has an interior.
- **Traffic is untouched in this step.** Traffic keeps docking in the old box, which stays at
  every station until step 4. This is temporary, and the code that keeps it is marked for step 4.
- **Save**: the next save version (`SAVE_VERSION` in `src/save.ts`). A player clamped on a pad
  loads clamped on that pad. Anything else inside (claimed, beamed, hovering) loads at the
  mouth's approach point at rest, with the claim dropped.
- **Dev tools** (behind `?dev`, in the dev panel): **To the mouth**, which puts you at rest at the
  nearest station's approach point with a pad claimed. `Sim.devDock` now clamps you on a pad, not
  in the box. And a switch for **Can dock by hand** that pretends the thrusters are fitted, so
  both ways can be tried without shopping.
- **Tests**: `src/interior.test.ts` covers the default layout passing `checkInterior`, and each
  failure (no mouth, two mouths, the tube on the mouth's face, a room cut off, an overlap, an open
  end facing a wall). It also covers the route from mouth to each pad and from each pad to the
  tube staying inside the rooms, and the walls having no gaps except at the mouth and tube.
  `src/dock.test.ts` (new, sim-level) covers:
  - claiming within range and losing it past `dockLoseRange`
  - the beam carrying a ship to its pad and clamping it, with the fee taken
  - free docking when the ship can't pay
  - a hand landing clamping only on its own pad and only when slow
  - a wall bump doing no damage
  - launching out of the tube at `launchSpeed` with the fee taken
  - thrusting off the pad costing nothing
  - `dockedAt` only while clamped
  - a save and load while clamped and while beamed in
  - traffic still docking in the box.

**What changed from the plan in the build:**

- **The plain home has no interior.** `homeSim`'s station (the tests and the title demo) leaves its
  frame's interior off (`Home.stationInterior`, false), so the many tests that dock the player in
  the box keep doing so; `src/dock.test.ts` turns it on. The shipped world's stations all have the
  frame's interior. Temporary: step 4 takes the box away and those tests move to pads.
- **Tests that dock the player at a station with an interior** (extra test stations, the shipped
  world) now clamp it on a pad with `Sim.dockInside`, which `Sim.devDock` and a rebuild use too.
- **`Sim.dockPoint` is unchanged**, since traffic aims at it. The player's course to a station
  (`orderTravel`) aims at the mouth's approach point instead, and `Sim.approachPoint` gives it.
- **`ship.dock` names its base by id**, not the station object, so it saves as it is.
- **The Docking tweak sits with Sell ore** on each cargo bay item in `src/items.json`.
- **A hangar's openings are `doors`** in its own cells (`{ x, y, side }`), the first being its
  entry; its pads stand along the wall facing that entry, at the cells' middles.
- **Hovering** needs no code yet: only the player claims pads, so its pad is never taken.
- **Ships inside hidden under the roof** needs no code yet: only the player goes inside, and the
  roof opens for them.
- **An invalid layout** (by `checkInterior`) leaves the station without an interior, docking in
  its box, with a console warning. Step 2 makes that the frame's layout instead.
- **A save from before (version 25)** with the player in the box of a station that now has an
  interior loads clamped on a pad there.
- Wall collision for the player near an interior station is circle-against-segments in short
  steps (`moveInInterior`), the station's outline included, open at the mouth and the tube.

**Stop here for the user to try.**

**Try it (step 1):**
1. `npm run dev`, open the game with `?dev`, start a new game.
2. Open the dev panel (Tab) and press **To the mouth**. "Pad 1" shows, and with the starting
   ship (no strafe or reverse thrusters) the beam catches you. 10 credits go, and you're carried
   through the bends, seeing the station's inside, onto pad 1. The shop opens.
3. Press **Launch**: you're carried to the tube and fired out the far side.
4. Switch **Can dock by hand** on in the dev panel, go to the mouth again, and pick **Fly in**.
   Steer through the corridor (walls bump you, no damage), hover over pad 1 and settle: it clamps.
5. Thrust off the pad and fly out the way you came, for free.
6. Judge: is flying in fun, and would it still be on the tenth visit? Is the interior roomy
   enough? Are the fees about right?

**Changed after play (2026-12-01):** leaving by hand is free for every ship (I-6): any thrust or
turn on the pad lets go, and the pad line reads "thrust off for free, or Launch" for everyone.
The beam no longer turns the ship along the way (I-4): it keeps its heading and turns only in
the launch tube.

### 2. Interiors per station, in the designer (*built* 2026-12-02)

- **A room editor** in the designer (`src/designer/designer.ts`), in a station frame's view and
  in a place's view:
  - the station's square as a grid of cells
  - a palette of room kinds; click to place, right-click to turn, Delete to remove
  - a hangar's `w`, `h` and `pads` in its own fields
  - the problems `checkInterior` finds, listed live; the routes from the mouth to each pad and
    to the tube, drawn faintly.
- **Per station** (*decided*): the frame's layout is the default, saved to `src/hulls.json` by the
  hull Save. A place can keep its own layout as a part override (`PartOverrides`, by the
  `interior` mount's id), saved to `src/designer/world.json` by the world Save. There is a
  **Use the frame's** button to drop a place's own layout.
- **An invalid layout can't be saved.** The Save button says why. A file holding one anyway (hand
  edited) loads as the frame's layout, with a console warning naming the place.
- **Tests**: an override's layout reaches the sim; an invalid one falls back to the frame's;
  `npm run world` keeps the key order with an interior in it.
- **Try it (step 2):** in the designer (O), pick a station, add a second hangar off a junction,
  save, fly there: the new hangar is there, with its pads numbered after the first hangar's.

**What changed from the plan in the build:**

- **One editor, two hosts.** `src/designer/rooms.ts` (`RoomEditor`) is the canvas, palette, fields
  and problem list; it hands each new layout to its host. The hull designer shows it as an
  **Interior rooms** section under a frame's `interior` mount, and writes the mount's data. The
  system designer shows it as an **Interior** group on a station place, and writes the place's
  override (`src/designer/interiors.ts`: `setOwnInterior`, `ownsInterior`). A place starts on its
  frame's layout; its first edit gives it its own. **Use the frame's** shows only while it has one.
- **A hangar's doors follow its neighbours** (`fitDoors` in `src/interior.ts`): every side of its
  cells that another room's open end faces is a door, so the editor never asks for doors. The entry
  stays the one it was while it's still a door; **Next entry** picks another, which moves the pads
  to the wall facing it. A new hangar comes unturned (its size and doors say all a turn would), and
  turning one doesn't change the turn the next room is placed with.
- **Rooms aren't moved**, only placed, turned and removed. Pads are numbered in room order, so a
  new hangar's pads come after the others'.
- **The Save refusals** are `frameLayoutProblems` (hull Save) and `worldLayoutProblems` (world Save,
  and the warm-up, which saves first). They check at the default `interiorCell`. Each names the
  frame or place and what's wrong.
- **The fallback is in `Sim.fitBase`** (`placeInterior` in `src/sim.ts`): a place's own layout that
  `checkInterior` refuses is swapped for its frame's, with one console warning naming the place.
  A frame's own bad layout still leaves the station on its box, as in step 1.
- **In the hull designer, each room edit is one step to undo** (Ctrl+Z), recorded at once rather
  than after a burst.
- `src/designer/rooms.ts` is in the editor-boundary check (`scripts/boundaries.mjs`).
- Seen while trying it, not changed: pressing O in the system designer closes it, and the game's own
  O at once opens it again (`main.ts`'s key handler runs after the designer's). Esc and **Back to
  the game** work.

**Stop here for the user to try.**

### 3. The service ring, for the player (built before step 2, *decided* 2026-12-01; *built* 2026-12-01)

The ore intake below, plus refuel, rearm and repair in the same field. Queued ahead of step 2
because it changes the loop every trip; the room editor is a designer tool and can wait.

- **Served in the ring** (mine): the dock's own methods (`refuel`, `restockAmmo`, `repairHull` in
  `src/sim.ts`) run for a ship in a station's ring as for a docked one. They find their station
  through one question (where `isHome` and `serviceBase` ask today) that learns about the ring;
  the code isn't copied. The ring doesn't open the shop or count as docked (`dockedAt` unchanged).
- **Tests** (besides the intake's below): a slow pass refuels, rearms and mends, paid and from
  stock; a fast pass does none of it; the ring doesn't count as docked.

- **A new frame part, `intake`**, on a new mount type `intake`, with data `{ size }`. The field is
  a circle of radius `size` centred `size` out from the mount, away from the station. The mount is
  its slot, where chunks go in. The station frame gets one in `src/hulls.json`, on a face away from
  the mouth and the tube.
- **The drop, the beam and the sale** as in the picture: a new list of inbound chunks on `Sim`,
  stepped each tick, each with its item, its locked price, the payer and the station. The sale
  reuses the per-item body of `Sim.unloadOre`, pulled into a shared method, not copied. With
  several bays (`docs/cargo-bays-plan.md`), each bay drops from its own entry, in mount order.
- **At a station with an intake, a clamped player's ore no longer auto-sells** (`unloadOre`
  skips it). Traffic is untouched until step 4.
- **Drawing**: the field (a dashed ring, like the deposit's trading ring in `src/stationArt.ts`),
  the beam lines and the chunks riding them.
- **Save**: chunks in flight are saved with their price and payer. Otherwise, on load they would be
  paid or lost, and neither is right.
- **Tests**: the drop happens only inside the field, below `intakeSpeed`, with Sell ore on; it
  happens only for items the station buys; payment comes on arrival at the locked price; a chunk
  ignores tractors and guns; chunks keep arriving after the ship leaves; the ledger stays balanced
  (the economy's flow tests); and a save and load with chunks in flight.
- **Try it (step 3):** fly slowly through the field by your home station with a load of ore, low
  on fuel and ammo and a little damaged. The chunks float off on the beam into the station and
  your credits tick up as each one lands; the tank and ammo fill and the hull mends. Fly through
  fast: nothing happens. With `?dev`, the dev panel's **To the ring, worn** (next to
  **To the mouth**) puts you at rest just outside the nearest ring, on its far side, with a fifth
  of a tank, no rounds, two thirds of a hull and 5 ore scooped.

**What changed from the plan in the build:**

- **The question is `Sim.servingBase(ship)`**: the base it's docked at, or else the one whose ring
  it's in (`Sim.ringBase`). `serviceBase` asks it first, and `refuel`, `restockAmmo` and
  `repairHull` (through `canRepair`) run where `servedHere` holds: home as before, or in a ring.
  Only the player is served at rings (`Sim.servedAtRings`); step 4 drops that.
- **"Slower than `intakeSpeed`"** is the ship's own speed, which is already against the station
  that carries it, as the beam's catch speed is.
- **The ring sits on the station's +x face** (mount `intake`, size 120), where the old dock box
  still is for traffic until step 4: the mouth is on −y, the tube on +y, and the refinery pad and
  hauler berth on −x.
- **The plain home has no ring** (`Home.stationIntake`, false), as it has no interior: its tests
  fly the player past the station. `src/intake.test.ts` turns both on.
- **Ore drops on the dock's own timer** (`ship.unloadTimer`, every `intakeDrop` seconds), from the
  mount of the bay the item is in. It takes the same next item `unloadOre` takes (loose first, then
  placed ore that holds nothing up), through `nextOreOut`. A station's room counts the ore already
  on its beam, so nothing lands without room.
- **The sale is `Sim.buyOre`**, shared by the dock's unloading and the beam's landing.
- **Rearming waits for the ore** in the ring as at the dock, while the beam still takes it. On a
  pad at a station with a ring, the ore stays aboard and doesn't hold rearming up.
- **Save**: chunks are a list on the sim (`intakeChunks`), saved with the ship they pay (a
  reference, as the save keeps them). A save without the list loads with none, so the save
  version stays 27 and `src/start.json` is unchanged.
- **Out of view**: chunks land wherever the camera is (`pullIntakeChunks` in `src/farside.ts`).
- **Tuning**: `intakeSpeed` 80, `intakeDrop` 0.2 and `intakeBeamSpeed` 120, all sliders in the
  Station group.

**Stop here for the user to try.**

### 4. Everyone docks the new way (*built* 2026-12-02)

- **Traffic is served at the ring.** A miner passes through the ring for its ore, fuel, ammo
  and repairs and goes back to its field without docking. Only one with something else to do
  (upgrades, a trade: its pilot's existing checks) then lines up for a pad.
- **Pads with a line**: claiming as in the picture. The first free pad goes to the ship that
  claimed first. Others get a place in line, shown to the player as "In line: 3rd". AI ships in
  line hold at spots off the mouth, spaced along the approach, and move up as the line moves. A
  pad frees when its ship lifts off.
- **AI ships fly it**: a ship that can't dock by hand is beamed. One that can chooses beam or hand,
  and launch or fly out, through the AI designer's rule set (`docs/ai-designer-plan.md`) as two
  choices. The default rule picks the paid way when the purse holds well over the fee (a
  guess: 20 ×), and the free way otherwise. By hand, the pilot steers along `interiorRoute`'s
  points with its existing `travel` and `hold`.
- **Berths**: the `berth` frame part on the station's `berth` mount. `hullInfo.docks` is shown on
  the designer's hull page, and the `hauler` is set to `"berth"`. A ship whose hull says
  `"berth"` claims the berth, not a pad, with its own line. The berth has its approach, beam,
  hand clamp, full service and cargo arms as in the picture. Lane haulers (`LanePilot`) use it.
- **The old box goes.** Station frames lose their `dock` part with `shape: "box"`. `dockOf` gives
  the mouth's approach point for a station with an interior. `Sim.dockPoint` and every pilot
  aiming at the dock (`src/pilot.ts`: `aimsAtBerth`, `pastDockFace`, `DOCK_ARRIVAL_SLACK`) aim at
  the mouth's approach, or the berth's approach for a berth hull. The pirate base keeps its
  ring dock (`shape: "ring"`), and the deposit is unchanged.
- **Out of view is unchanged.** Trip records (`Sim.startRecord`) still stay at a station for their
  stay, with no line. Only ships in view fly the interior.
- **Save**: the next save version. Each ship's `ship.dock` is saved; the lines are rebuilt from
  the claims in claim order.
- **Tests**:
  - two ships claiming one free pad: the first gets it, the second waits in line and gets it when
    the first lifts off
  - a ship in line losing its place past `dockLoseRange`
  - an AI that can't dock by hand being beamed and paying
  - an AI choosing the free way when short of money
  - a hauler clamping at the berth and trading there (the lane tests in `src/lanes.test.ts` pass
    against the berth)
  - a miner delivering at the intake without docking
  - nothing in the sim reading the dock box any more
  - the existing traffic, fuel, ammo and lane tests passing.
  - **Background**: `npm run parity` to a log (`docs/parity-log.md`). Docking now takes longer, so
    the economy may shift. That is expected, and it's logged, not a gate.
- **Try it (step 4):** sit by your home station for a few minutes. Miners pass through the intake
  and turn back. Others line up off the mouth, go in one by one, and some come out of the tube
  fast while others crawl out of the mouth. A lane hauler clamps to the side and its cargo moves
  along the arms. Fly into the line yourself: you get your place, "In line: 2nd".
  Dev panel: **Pads full** (by **To the mouth**) gives out no pad or berth, so everyone who comes
  to dock lines up, you too; untick it and the line moves.

**What changed from the plan in the build:**

- **The berth mount moved.** It was on the station's −x face, where the refinery pad stands. On
  `station` and `roundStation` it's now on the −y side, beside the mouth. A ship lies along its
  mount's facing. The `dock` mounts stay, bare.
- **`shape: "ring"` (a dock zone) stays for places without pads**: the pirate base and the landing
  site, which had a box too. A zone counts only for a ship with no pad or berth to go to there. An
  old `shape: "box"` on a place or in a layout is left out when its parts are read.
- **The plain home keeps a switch** (`Home.stationInterior`, off): it has a dock zone there, like a
  landing site, so the many tests of what happens in a dock needn't fly a ship in. Not temporary
  any more. The title demo and the docking tests (`src/docking.test.ts`, `dock.test.ts`,
  `intake.test.ts`) use the real interior. Test stations beside it are the real frame.
- **The rule set's two choices** are a **Docking** strategy in `src/minds.json` with one trigger,
  **purse over the fee** (20 ×), and two instant actions, **pay the beam** and **pay the launch**.
  It also holds **wait for the beam** (ore still on its way in, not paid for yet) and **dock to
  shop** (an upgrade it can pay for, or a new goal, at most every 3 minutes). Defenders and lane
  haulers have no rule set, so the same 20 × is in their pilots.
- **A ship on a pad leaves by its pilot no longer asking for that dock.** One that only waits there
  (for ammo, a hull, a load) while others are in line gives its place up after
  `dockYieldSeconds` (20) and joins the line at the back.
- **By hand, an AI ship steers along the route itself** (`ShipPilot.flyDock`, at `handDockSpeed`),
  not with `travel` and `hold`, which plan for open space. One that takes far too long is carried
  the rest of the way by the beam, free, so no corridor is ever blocked.
- **AI ships don't bump the interior's walls unless they fly by hand**; to the rest the station is
  its outline. Ships under the roof aren't drawn while the roof is closed to you.
- **A player who lifts off holds no pad** on the way out: the pad is free at once. It can set down
  again on one nobody has or waits for.
- **A hull bigger than the small ships couldn't get in by hand** (found after the build, in a soak):
  the solid outline stopped it at its own reach, before the interior's walls took over. It hung off
  the mouth until the free beam took it, holding its pad for a minute or more. Now the walls take
  over from that far out, by the mouth and the tubes, for the player too.
- **The berth has no launch tube and no launch fee**: it pushes a ship off. Its beam in costs the
  auto-dock fee.
- **A trip record's stay is kept on the ship** (`ship.dock.stage: "stay"`), since no box says it's
  docked any more. One that comes into view takes a free place, or joins the line.
- **Replaced traffic, defenders and new lane haulers start on a pad or at the berth** when one is free.
- **Save version 29.** Claims are kept with the time they were made, so the lines are too. The
  version 25 rule that put a player saved in the box on a pad is gone: they load undocked beside it.
- **A lane hauler can still overshoot a station whose berth is on its far side** and come back
  round, as it did with the box. It takes about a minute, some 30 s longer than the box did in one
  traced arrival, since the berth is a tighter target.

### 5. A place only near the mouth (specced 2026-12-03; *built* 2026-12-03)

From the user's play of step 4 (P-53): sitting at the ring just to drop ore gives you a pad or a place in
line. *Decided*: the player only gets a place when closer to the mouth.

**Measured 2026-12-03**, shipped world: at every station with a ring and a mouth, the ring's middle is 418 from
the mouth (386 from the berth's way in) and its near edge about 300. `dockClaimRange` is 600, so the whole ring
claims.

- **The rule** (mine, for "closer to the mouth"): in `Sim.claimDock`, the player claims at a station with a
  ring (`ringOf`) only where it's nearer to the way in (`dockWay`) than to the ring's middle. `dockClaimRange`
  and `CLAIM_LEAVING_SPEED` still hold on top. A station without a ring is as now.
- **On the way past** (mine): the player who claimed near the mouth and then flies into the ring's circle loses
  the place, whether it was a pad or the line. Only a plain claim: `dock.stage` is `"claimed"`, with no `hand`
  and no `out`. Clamped, on the beam or lifting off is untouched. Between the two, a claim is kept to
  `dockLoseRange`, as now, so it doesn't flicker on the line between mouth and ring.
- **AI ships are unchanged:** they claim only where their pilot asks for the dock (`Ship.dockFor`).
- **The player bot** flies as the player. `goToDock` clicks the mouth's approach point, 458 from the ring, so it
  still gets its pad there.
- **Tests** (`src/dock.test.ts`, on its small world, with a ring on the station): at rest in the ring, no claim;
  nearer the mouth, a claim; claimed and then into the ring, the claim is gone and the next in line gets the pad;
  clamped stays clamped; without a ring, claimed at 400 as today; an AI ship bound for the dock claims beside
  the ring as before.
- **Try it (step 5):** `npm run dev`, with `?dev`. Dev panel (Tab), **To the ring, worn**: drift into the ring and
  drop your ore. No pad number and no "In line" shows. Then **To the mouth**: "Pad 1" shows, or your place in line.

**What changed from the plan in the build:**

- **The rule is a half-plane, as written.** Where the player may claim is everything nearer the mouth than the
  ring's middle, so on the mouth's own line the claim starts about 209 out (half the 418 between them) rather
  than at `dockClaimRange` (600). Past the ring, `dockClaimRange` is what counts, as before.
- **`Sim.inRing`** is the one reading of "in the ring's circle" (within the ring's `size` of its middle): the
  claim refuses there, and the `claimed` stage gives the place up there. Anything else in `dockStep` (clamped,
  `beamIn`/`beamOut`, a hand landing, lifting off) never reaches it.
- **The plain home has no ring**, so its tests had none: `dock.test.ts`'s world now takes settings, and the step's
  tests turn `stationIntake` on. The traffic they wait on is flown (`trafficRecords: false`) so a racer teleported
  to the mouth really docks.

## How we'll know

- `npm test` and `npm run build` pass after each step, with the tests named in each step.
- The **Try it** of each step works as written.
- After step 4, `npm run parity` runs in the background, and its result is logged in
  `docs/parity-log.md`.

## Needs first

- **The AI designer, steps 1–2 (Q-75)**, before step 4. Step 4 gives traffic two choices in its
  rule set, and Q-75 rewrites the same decision ladder in `DronePilot`. It isn't built yet.
- **Several cargo bays (Q-72)**, before step 3, so the intake drops from each bay's entry. It isn't
  built yet. If it lands later, the intake reads the single bay and Q-72 extends it.
- **Collision fits the hull's outline (Q-69)** would make the interior's sizes honest for bigger
  hulls. It isn't needed first: `interiorCell` is a tuning value and step 1 is where it's judged.
- Everything else exists: frame parts and mounts (`src/frameParts.ts`), part overrides per place,
  `dockOf`, `padOf`, the station's `berth` mount, `Sim.unloadOre`, the ship tweaks, the dev panel
  and `Sim.devDock`.

## Not doing

- **No damage from walls** (mine). Bumping is part of learning the way in, not a punishment.
- **No forced precision** (*decided*). Every ship can be beamed in. Flying it is a choice for
  those with the thrusters.
- **The queue isn't enforced on the player** (*decided*). There are no doors, and nothing blocks
  going in early.
- **Nothing in the intake beam can be stolen** (*decided*).
- **"Too big for the interior" isn't computed from size** (mine). It's the hull's own setting.

## Not in this build

- **Service rooms**: a hub with the shop, fitting and hull swaps in rooms of their own. For now,
  any pad gives every service.
- **Bigger stations**: a frame larger than the `STATION_HALF` square, so a hub's interior can
  sprawl. Today every station frame is one size. Specced 2026-12-02 as free-shape stations
  (`docs/free-shape-stations-plan.md`, Q-98), queued before step 4.
- **Recipes that build interiors** (`npm run layout`), as they build sectors.
- **Paying to jump the line** (priority clearance), perhaps as a unique item. It was raised and
  left open.
- **Pirates snatching ore from the intake beam**, as a later idea.
- **Small ships using a clamp to place parts and move large cargo containers** (*decided* as
  "later"), next to the clamp-tow work (`docs/clamp-tow-plan.md`).
- **Lines and interiors out of view**: trip records skip them.
- **Docking at the pirate base**: it keeps its ring.
