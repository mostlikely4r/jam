# Clouds plan

Written 2026-11-24, after a talk about a new kind of place. Steps 1–2 built 2026-11-25 and 2026-11-30; steps 3–4 added 2026-12-09, step 3 built the same day, step 4 built 2026-12-11.

Clouds are soft, see-through places you fly into. They aren't solid. Later, each one can do
something to whatever is inside it. The premise that a cloud makes normal mining feel different
is a **guess**: nobody has flown through one. So step 1 is only the look, and it stops for the
user to try.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

**The shape**

- **An ellipse with a width and a height** (*decided*), **turned like the other places**
  (*decided*). The turn is the node's existing `spinPhase`, and `spinPeriod` can slowly spin it,
  as it does for stations.
- **An optional ring** (*decided*): an inner edge that leaves a hole in the middle.
- **A falloff** (*decided*): the edge fades out instead of stopping hard.
- **One strength from 0 to 1 at every point** (mine). The look and every later effect read this
  same number, so the shape is built once. The rule, in the cloud's own turned frame, with
  semi-axes `a = width / 2` and `b = height / 2`:
  - `d = sqrt((x/a)² + (y/b)²)`, so `d = 1` is the edge.
  - `ringInner` and `falloff` are fractions of the edge distance, from 0 to 1. Fractions keep a
    ring and fade the same shape when the ellipse is stretched.
  - Strength is 0 outside (`d ≥ 1`) and 0 inside the hole (`d ≤ ringInner`).
  - It rises from 0 at `ringInner` to 1 at `ringInner + falloff`, holds at 1, then falls from 1
    at `1 − falloff` to 0 at the edge. The middle section always applies (strength 1 there).
    Where the two fades overlap, take the smaller.
  - With `falloff = 0`, the edges are hard. With `ringInner = 0`, there's no hole, and the
    inner fade does nothing.
- **Transparency** (*decided*): `opacity`, 0 to 1, how much the cloud covers at strength 1.
- **Draw order** (*decided*): `drawOrder`, a whole number. Lower draws first, and ties go in
  tree order. It only changes the look (mine).
- **A back and a front layer, for depth** (*decided*). A back cloud is drawn over the planets
  and under the stations, rocks, ore and ships. A front cloud is drawn over the ships. That is
  what hides things.
- **Targets, relative lines and screen pointers stay on top of both layers** (mine). Step 1
  tests whether a harder-to-see world changes mining. Hiding the markers too would be a later,
  separate test.

**Looks and effects are separate** (*decided*)

- A cloud has a look and, from step 2, a list of effects. They aren't tied together: the system
  designer makes them fit.
- **Effects stack** (*decided*): one nebula can give fuel *and* dampen.
- **Density** (*decided* as a word, its meaning mine) is the strength of a cloud's effects, so
  it arrives in step 2. In step 1 only `opacity` shows.

**Two looks to start** (*decided*: two types; which ones is mine)

- **Gas**: a smooth glow in its own colour, with a few soft, seeded puffs inside so it doesn't
  read as a plain disc.
- **Dust**: dimmer and grainy. Many small specks, each as bright as the strength at its spot.
- Each cloud has a `color`. Each look has a default colour, so a new cloud looks right before
  it is touched.

**Not solid, and nobody notices it yet** (*decided* for step 1: no AI)

- Clouds don't collide, carry, count as a start, or count as a POI for anything in the sim.
- Pirates, traffic and drones ignore them. So does the player's ship, apart from what the
  player can see.

## What to build

### Step 1: clouds you can see

**Built 2026-11-25.** What changed from the plan, all small:

- The renderer asks `cloudStops` (in `src/clouds.ts`) where the gradient's stops go, so the drawn
  fade is the same rule `strengthAt` gives rather than a second guess at it. A hard edge (`falloff`
  0) is drawn as two stops a thousandth apart.
- Each look has a default colour (`CLOUD_LOOK_COLORS`), and switching a cloud's look in the panel
  moves it to that look's colour while it is still one of the defaults.
- A cloud's `radius` is worked out from `width` and `height` on load as well, so a hand-edited file
  can't disagree with it.
- Puffs and specks are seeded from the cloud's id in `cloudPuffs` and cached per cloud in the
  renderer, so they are the same every frame and no work is done twice.
- Tested as below, plus the gradient stops staying in order inside the edge.
- The two clouds are children of the field at `n5`, a short trip from the home field: gas at its
  centre, turning slowly on the back layer; dust circling inside it on the front.
- A node with children can't be turned into a cloud: the panel says why and leaves the kind as it
  was, rather than dropping a tree.

**The world file** (`src/designer/world.ts`)

- Add `"cloud"` to `PLACE_KINDS`.
- New `WorldNode` fields, all used by clouds only: `look` (`"gas" | "dust"`), `color` (a
  `#rrggbb` string), `width`, `height`, `ringInner`, `falloff`, `opacity`, `layer`
  (`"back" | "front"`) and `drawOrder`.
- Set `radius` to `max(width, height) / 2` whenever a cloud's size changes. `reachOf`, the
  designer's picking and the culling all keep working unchanged.
- Add the cloud's defaults to `placeDefaults`: gas, the gas colour, 6000 × 3000, ring 0,
  falloff 0.4, opacity 0.5, back, order 0. `makeChild` gives a new cloud those values.
- In `parseWorld`, read the new fields with those defaults. Clamp `ringInner`, `falloff` and
  `opacity` to 0..1, and keep `width` and `height` above 0.
- In `NODE_KEYS`, add the new keys before `count`. In `stringifyWorld`, leave them out of
  every node that isn't a cloud. **Edge case:** today's `world.json` must save byte for byte
  the same, so no other node may gain a key.
- A cloud has no children. The designer doesn't offer "add child" on one.

**From the world to the game** (`src/designer/link.ts`, `src/sim.ts`)

- In `sim.ts`, add a `CloudSpec` modelled on `AnchorSpec`: `id`, `name`, the shape and look
  fields above, `spinPeriod`, `spinPhase` (in radians) and `orbits`.
- Add a `cloudsFor(world)` modelled on `anchorsFor`, copies included (`count` works). Add it to
  `Layout` and `layoutFor`. `applyTo` sets `sim.clouds`.
- In `linkSummary`, count clouds as real, not "map only".
- Clouds aren't saved with a game: the layout comes from the world on every load, as bodies and
  anchors do. **Note:** `src/start.json` is keyed to the layout. After adding clouds to
  `world.json`, run `npm run world` to re-warm it.

**The strength rule** (new `src/clouds.ts`, pure)

- `cloudStrength(cloud, at, x, y)` follows the rule in the picture. `at` is the cloud's centre
  and turn at that moment. Step 1 doesn't call it in game, but step 2 does, and its tests pin
  down the shape the drawing must match.
- `cloudAt(cloud, time)` gives the centre (from `orbitsAt`) and the turn.

**Drawing** (`src/render.ts`)

- `drawClouds(sim, alpha, layer, visible)`, called twice in `draw()`:
  - back: right after `drawBodies`.
  - front: after the player's ship and pod, before `drawRelative` and `drawTargets`.
- Each cloud is sorted by `drawOrder`. Skip it when its `radius` isn't within view.
- Draw it as one ellipse: translate, rotate, scale by the semi-axes, then fill a unit circle
  with a radial gradient. The gradient's stops sit at `ringInner`, `ringInner + falloff`,
  `1 − falloff` and 1, so the picture matches `cloudStrength`.
- Gas adds its puffs and dust its specks. Both are seeded from the cloud's id, so they are
  the same every frame. Each puff or speck takes the strength at its own spot, so they fade
  with the cloud.
- **Cost:** a front cloud covering the whole screen must not drop the frame rate visibly. Keep
  the specks to a few hundred per cloud on screen, and draw puffs as gradient fills, not
  per-pixel work.

**The designer** (`src/designer/designer.ts`)

- Add "cloud" to the kind lists. A cloud's panel shows look, colour, width, height, ring,
  falloff, opacity, layer and order, plus the usual orbit and spin fields. Spawns and the
  station settings are hidden.
- On the designer map, a cloud is its turned ellipse, outlined in its colour and lightly filled
  at its opacity. A ring shows its inner edge dashed.

**Two clouds to try** (`src/designer/world.json`)

- One gas cloud on the back layer and one dust cloud on the front layer. Put them in a field a
  short trip from the start, not the home field. A new player's first screen stays as it is
  (pillar 4), and they're found by flying.
- Both orbit with that field and overlap part of its rocks, so mining in one is possible.
  Then run `npm run world`.

**Stop here for the user to try:** the five steps under *Step 1 Try it* below.

### Step 2: terrain, one penalty and one gift

**Built 2026-11-30.** What changed from the plan, all small:

- The arc is measured in the cloud's own stretched frame — the unit circle the gradient is drawn
  in — so a wedge stays a wedge however far the ellipse is stretched. The renderer clips to it,
  gas puffs included; dust specks read `cloudStrength` at their own spot in the world instead, so
  they fade at the hole and stop at the arc's ends like the rest of the cloud.
- Dampening is an exponential bleed of the excess: what is past `cloudSpeed` is kept times
  `e^(−cloudDrag × amount × dt)` each tick, so the plan's "decays at `cloudDrag × amount` per
  second" reads as a rate a second and a fast ship coasts down in a few seconds.
- Nanites keep their own timer (`Ship.mendTimer`), not the dock's `repairTimer`, so a cloud and a
  dock can't spend each other's points. With nothing to mend the timer goes back to zero.
- The effect line is in the dev HUD (Tab, `?dev`), the only text HUD the game has.
- `cloudSpeed` 40 is half the floater's cruise (`clickSpeed`, 80); `cloudDrag` 0.5 and `cloudFuel`
  1 as proposed; `cloudRepair` 6.25 is a quarter of the dock's `repairSpeed`.
- `src/designer/world.json` gained only `arc` (360) and `density` (1) on its two clouds, from
  `npm run world`, and `src/start.json` is re-warmed for the new layout key.
- Tested as below, plus `mendInCloud` added to the farside list (`src/farside.ts`): out of view
  nothing mends, and nothing needs to.

Written the same day, after talking about what clouds are for. Build it only after the user has
tried step 1. If step 1 changes their mind, this step changes first.

**What clouds are for** (*decided*): terrain.
- A cloud can lie over a field. The field's rocks hold the rare drops, and the cloud is the
  price of getting them. Clouds never drop anything themselves.
- It can be a stretch you pass through, a ring round a body, or a wall.
- You either fly the long way round, deal with the penalty, or don't go there.
- The inspiration is the old game's force-field wall round the first area, with a gap that
  opened and closed, and a super shield that let you through.

**Who goes through** (*decided*):
- The basic autopilot flies straight through clouds, and so does traffic (mine: the same rule
  for every ship).
- Going round is the player's choice, by hand or with a waypoint.
- So step 2 has **no routing work**, and its two effects must not hurt anyone (mine): a ship
  that can't route round a cloud mustn't be harmed by it.

**The two effects** (*decided*): **dampening** as the penalty and **nanites** as the gift.

**The arc** (mine, for the wall with a gap)

- `arc`, in degrees from 1 to 360, default 360. The cloud covers only that much of the way
  round, centred on its own +x axis, and is empty outside it.
- It turns with the cloud's spin, so a ring with `arc` 330 and a slow `spinPeriod` is a wall
  whose gap comes round now and then.
- The arc's ends are hard (mine; a fade there can come later). `cloudStrength` returns 0
  outside the arc. The renderer clips the ellipse to a wedge, and the designer draws the
  wedge too.

**The effect machinery** (`src/clouds.ts`, `src/sim.ts`)

- A cloud gains `density` (0 to 1, default 1) and `effects`, a list of `{ kind, strength }`.
  `kind` is `"dampening"` or `"nanites"`, and `strength` is 0 to 1. A cloud can hold both
  (*decided*: effects stack).
- At a point, an effect's amount is `strength × density × cloudStrength`. Overlapping clouds
  add up, and the total for each kind is capped at 1 (mine).
- `cloudEffects(clouds, time, x, y)` returns `{ dampening, nanites }`. It's pure and tested.
  It skips any cloud whose `radius` doesn't reach the point.
- Each tick, every flown ship gets its amounts: the player's ship, traffic, fighters, drones
  and haulers. Docked ships are left out.
- **Trip records** (ships out of view) ignore clouds (mine). They're off screen, and neither
  effect changes where a ship ends up by much.
- The world file, the parser, the stringifier and the spec carry `arc`, `density` and
  `effects`, which are left out of nodes that aren't clouds, as in step 1. A cloud with no
  effects saves no `effects` key.

**Dampening** (*decided*: it slows a ship above a certain speed and costs extra fuel)

- **Speed** is the ship's own `vx, vy`: the speed it shows, without what its field carries.
  That's mine, and the builder should check it reads right in a carried field.
- Above `cloudSpeed`, the excess decays at `cloudDrag × amount` per second. Speed under the
  cap is untouched. This is a drag on the excess, not a hard limit, so a fast ship coasts down
  to the cap in a few seconds rather than hitting a wall.
- While thrusting inside, fuel burns `1 + cloudFuel × amount` times faster. With the fuel
  switch off, only the drag applies.
- New tweaks in `src/tuning.ts`, in their own "Clouds" group: `cloudSpeed`, `cloudDrag` and
  `cloudFuel`. The proposed starting values are half the floater's usual cruising speed, 0.5
  and 1 (double the burn at full amount). They're one value for every cloud for now (mine);
  per-cloud values can come later if terrain needs variety.

**Nanites** (the user's idea: a cloud that repairs the ship)

- Inside, a ship mends at `cloudRepair × amount` points per second. A new tweak; the proposal
  is a quarter of the dock's `repairSpeed`, so docking stays the quick fix.
- It mends in the dock's order (`nextRepair`): the hull a point at a time, then worn modules.
- It never replaces a destroyed module (mine: nanites mend, they don't build). It's free, with
  no credits, upkeep or parts.
- Build it as its own small function next to `repairHull`. Don't route it through the dock's
  paying path.

**Showing it**

- On the player's HUD, a line names each effect on the ship and its amount while above 0, for
  example "Dampening 60%" and "Nanites 30%" (mine).
- A cloud with effects shows them on its tooltip in the designer.
- The designer panel adds density, arc and an effects list: add a kind, set its strength,
  remove it.

**Stop here for the user to try.**

### Step 3: many looks per cloud, and patchy cover that drifts

**Built 2026-12-09.** What changed from the plan, all small:

- `CLOUD_LOOKS` keeps its name; `CloudLook` is still the kind's name in the world file, and the look
  itself is `CloudLookSpec` in `src/clouds.ts`, shared by the world node and `CloudSpec`.
  `newCloudLook(kind)` in `world.ts` makes a look in its kind's colour, half covering, on the back
  layer, with patchy's settings when it is patchy; the panel's "+ look" picker uses it.
- `cloudPuffs(seed, kind)` takes the seed (`id:index`) and the kind rather than a cloud.
- A patchy look draws no glow of its own under its banks: the gaps between banks are clear.
- Banks: brightness 0.9 to 1, so a bank at opacity 1 hides what is under it; each wanders up to
  0.22 of the cloud's radius from its home and swells by a quarter of its size; a bank pushed past
  0.85 is drawn back to 0.85. The 1.6 overlap stands: cover 0.6 with banks of 0.22 gives 20 banks
  and leaves gaps. Turning cover up adds banks and keeps the old ones where they were.
- Cost: the frame rate in the preview was the same with a front patchy look filling the screen as
  without it.
- `src/designer/world.json`'s three clouds each became one look with their old values, and
  `src/start.json` is re-warmed.

Written 2026-12-09, after the user played step 2 and placed three clouds of their own in a
field: one to make the field look spooky, one to hide the pirate base ("can't see nothing in
there") and one that damps part of the field.

**Where this comes from**

- From the user's play: dampening worked as imagined. It was no big problem for mining, but a
  real consideration when low on fuel.
- From the user's play: what was missing was **a cloudier area**, with gaps you can see through.
  The rest of the area would be cover, so mining becomes a game of paying attention and keeping
  track of where the rocks might be under it.
- **A guess:** cover that drifts makes that game work. Nobody has flown it yet, so this step stops
  for the user to try.

**The picture**

- **One cloud can carry several looks** (*decided*), just as it already carries several effects.
  Any cloud can combine any looks with any effects.
- **The shape is shared** (*decided*): width, height, turn, spin, ring, falloff and arc belong to
  the cloud. Every look and every effect fills the same outline.
- **Each look carries its own settings** (*decided*):
  - `kind`: gas, dust or patchy.
  - `color`.
  - `opacity`.
  - `layer`: back or front.
  - `drawOrder`.
  - The settings that belong to its kind.

  Giving each look its own layer is what lets one cloud have a soft glow behind the rocks and
  patchy cover over the ships.
- **A new look, patchy** (*decided*): banks of cover with gaps you can see through between them.
- **The patches drift** (*decided*): the banks slowly move through the cloud, so gaps open and
  close. A rock that was in sight goes under cover, and one that was hidden comes out.
- **The patches are only a look** (*decided*). Effects keep reading the smooth `cloudStrength` and
  ignore the banks. A designer who wants a real gap in an effect places more than one cloud
  (*decided*).
- **Deterministic** (mine): where the banks are follows from the cloud's id and the sim clock
  alone. The same moment always looks the same, and nothing new is saved.

**The world file** (`src/designer/world.ts`)

- `look`, `color`, `opacity`, `layer` and `drawOrder` leave the cloud node. A new `looks` list
  takes their place. Each entry is:

      { kind, color, opacity, layer, drawOrder, bankSize?, cover?, drift? }

  The last three belong to patchy looks only, and a look of another kind saves without them.
- `CLOUD_LOOKS` gains `"patchy"`, and `CLOUD_LOOK_COLORS` gains a colour for it (mine: a cool grey,
  `#9aa3b5`).
- **Patchy's settings** (names and starting values mine):
  - `bankSize`: a bank's radius, as a share of the cloud's own unit circle. 0.05 to 0.6, default
    0.22.
  - `cover`: how much of the cloud the banks cover, 0.1 to 1, default 0.6. It sets how many banks
    there are (see the drawing).
  - `drift`: how fast the banks move, in the cloud's own radii per minute. 0 to 1, default 0.15.
    0 is still banks.
- **Loading an older file** (mine): a cloud without `looks` gets a list of one look, built from its
  old `look`, `color`, `opacity`, `layer` and `drawOrder` with today's defaults. Nothing the user
  has placed changes its look.
- **Saving:** only `looks` is written. The old five keys are never written again. In `CLOUD_KEYS`
  and `NODE_KEYS`, `looks` takes the place of the five, where `look` used to be. A look's own keys
  are written in the order above.
- **Clamping** follows step 1's rules. Shares are clamped to their ranges, a bad kind or layer
  falls back to the default look's, and a look that isn't an object is dropped.
- **A cloud may hold no looks** (mine). It is then an invisible effect zone. The designer map
  still draws its outline, so the designer can find it.
- `CLOUD_DEFAULTS` gives a new cloud one gas look, as today.
- The recipes in `src/designer/recipes.ts` (Stillwater haze, and any other recipe that sets `look`
  or `color` on a cloud) write a `looks` list instead.
- After the change, run `npm run world`. It rewrites `src/designer/world.json` into the new shape
  and re-warms `src/start.json`. **Before running it**, check `git status` for an unsaved designer
  change in `world.json`: that is the user's work. If there is one, say so and ask before going
  on.

**From the world to the game** (`src/sim.ts`, `src/designer/link.ts`, `src/clouds.ts`)

- `CloudSpec` loses `look`, `color`, `opacity`, `layer` and `drawOrder`, and gains
  `looks: CloudLookSpec[]`, with the same fields as the world entry.
- `CloudShape` in `src/clouds.ts` drops `look`. The shape doesn't need it, and `cloudPuffs` takes
  the look instead.
- `cloudsFor` copies the list. Effects, `cloudEffects`, dampening and nanites are unchanged.

**Drawing** (`src/render.ts`, `src/clouds.ts`)

- `drawClouds(sim, alpha, layer, visible)` draws looks, not clouds. It gathers every look on that
  layer from every cloud and sorts them by `drawOrder`. Ties go by the cloud's place in the list,
  then the look's place in its cloud. Each look is drawn with its cloud's shape, turn, ring and
  arc clip, exactly as a whole cloud is drawn today.
- Gas and dust draw as they do now, each with its own colour and opacity.
- Puffs and specks are seeded from `id + ":" + index` of the look and cached under that key. Two
  looks of the same kind in one cloud then don't sit on top of each other.
- **Patchy**, worked out in `src/clouds.ts` and kept pure:
  - `cloudBanks(cloudId, index, look, time)` returns the banks at that moment, each as `{ x, y,
    size, brightness }` in the cloud's unit circle, like `CloudPuff`.
  - The count is `round(cover × 1.6 / bankSize²)`, capped at 80. The 1.6 is a guess, there to
    allow for overlap, so `cover` reads roughly as the share covered. The builder tunes it by eye
    and notes the value.
  - Each bank has a seeded home and wanders on its own slow closed loop round it: two seeded
    sines on x and y, with periods set by `drift`. Each bank also swells and shrinks a little on
    its own seeded period. Then gaps open and close even where two banks never cross. Homes are
    kept inside 0.85 of the edge, as puffs are.
  - Each bank is drawn as a radial gradient fill with a firm core and a soft rim, so at opacity 1
    a bank hides what is under it. The pirate-base cloud needs that.
  - Each bank's alpha is `look.opacity × strengthAt(cloud, its distance) × its brightness`, so
    banks fade at the falloff and the hole. The arc's wedge clips them, as it clips puffs.
- **Cost:** no more than 80 gradient fills per patchy look on screen, and no per-pixel work. A
  front patchy cloud covering the whole screen must not drop the frame rate visibly. Check it with
  the `?dev` frame counter, or by timing `draw()` in the browser.
- Targets, relative lines and screen pointers stay on top of every look, as in step 1.

**The designer** (`src/designer/designer.ts`)

- The cloud panel replaces its look, colour, opacity, layer and order fields with a **looks list**,
  in the same style as the effects list. Each look has a row with:
  - its kind, which can be changed;
  - its colour, opacity, layer and order;
  - for patchy, bank size, cover and drift;
  - a remove button.

  Below the list is an "add look" picker.
- Switching a look's kind moves it to that kind's colour while it still has one of the default
  colours, as switching does today.
- On the designer map, a cloud's outline and fill take its first look's colour and opacity. A
  cloud with no looks is outlined in the cloud kind's colour (`#9fc8ff`) with no fill.
- The tree row's tooltip names the looks as well as the effects.

**Stop here for the user to try.**

### Step 4: clouds on the chart

*Built* 2026-12-11. What changed from the plan:

- Navigation reads the key as well: a cloud set to round or keep out now carries `chart:cloud:<id>`
  in `navPlaces`, so Autopilot II and the Route planner go round only the clouds the player has
  found, as `docs/uncharted-plan.md` meant once this step landed. The navigation tests chart their
  cloud first, and one checks that an unfound cloud is planned straight through.
- `devChartEverything` (dev panel) charts every cloud too; `devForgetChart` already forgot them.
- The chart draws a hole with an even-odd fill, so the hole stays empty.

The chart (C, `src/chart.ts`) draws only what the player has found. Clouds join it the same way
(*decided*).

- **Found once any of it has been on screen** (*decided*), the rule anchors already use in
  `Sim.discover`: the cloud's centre comes within the screen's half-size plus its `radius`. The
  player doesn't need to fly inside it.
- The key is `chart:cloud:<id>`, kept in `discovered`, so it saves with the game like the other
  chart keys. The save shape doesn't change, so `SAVE_VERSION` stays as it is. Add
  `sim.chartSeenCloud(cloud)` next to `chartSeenAnchor`.
- **Drawn as its outline** (*decided*):
  - its turned ellipse, with the ring's hole and the arc's wedge;
  - filled faintly in its first look's colour (mine: alpha `min(0.25, opacity)`), with a thin
    outline in the same colour;
  - no puffs, specks, banks or layers.

  A cloud with no looks is outlined in `#9fc8ff`, with no fill.
- **Drawn where it is now** (*decided*): its centre and turn come from `cloudAt(cloud, sim.now)`,
  so the chart shows where a turning wall's gap is at this moment.
- **It gives nothing away** (*decided*): the chart draws the cloud and nothing under it that the
  player hasn't found. The pirate base stays off the chart until visited, as today.
- **Order** (mine): clouds are drawn first, under orbits, bodies, places and labels, so they never
  cover a marker.
- `fit()` counts found clouds with their `radius`, as it counts anchors.
- No label and no click on a cloud for now (mine).
- With `?dev`, the chart follows whatever it does for unfound anchors today. It adds no dev rule
  of its own.

## How we'll know

- `src/clouds.test.ts` (part of `npm run test:fast`):
  - `cloudStrength` is 1 at the centre with no ring and 0 at and beyond the edge.
  - It's 0 inside the hole.
  - Falloff halfway gives 0.5.
  - A ring with overlapping fades takes the smaller.
  - `falloff` 0 gives a hard edge.
  - A turned cloud (90°) swaps width and height.
  - A long, thin cloud reaches along its width but not across it.
- `src/designer/world.test.ts`:
  - A cloud survives `stringifyWorld` → `parseWorld`.
  - Bad numbers clamp.
  - The shipped `world.json` minus its clouds saves with no cloud keys on any other node.
- `src/designer/link.test.ts`: `cloudsFor` gives one spec per copy, with orbits that follow
  the parent field.
- `npm test` and `npm run build` pass.
- **Step 2:**
  - `src/clouds.test.ts`:
    - `cloudStrength` is 0 outside the arc and follows the cloud's turn.
    - `cloudEffects` adds up two overlapping clouds and caps the total at 1.
    - A cloud with both effects gives both.
    - A cloud with no effects gives 0.
  - `src/sim.test.ts`:
    - A ship above `cloudSpeed` in a dampening cloud loses speed toward the cap. Below the cap
      it keeps its speed. The same ship outside is untouched.
    - Thrusting inside with the fuel switch on burns more than the same thrust outside.
    - A damaged ship in a nanite cloud regains hull first, then module wear. A destroyed
      module stays destroyed, and no credits move.
    - Docked ships and trip records are untouched.
  - **Try it:**
    1. In the designer (O), turn the front dust cloud into a ring round the field: `ringInner`
       0.7, `arc` 300, a slow spin, dampening at 1.
    2. Fly in fast: you sink to the cap and the fuel meter drops faster.
    3. Wait for the gap and fly through it: no drag.
    4. Add nanites at 1 to the gas cloud, take a knock from a rock, and drift inside: the hull
       mends slowly.
- **Step 1 Try it:**
  1. `npm run dev`, open the game with `?dev`, start a new game and fly to the field with the
     clouds.
  2. The gas cloud glows behind the rocks.
  3. The dust cloud hides rocks, ore and your ship as you fly into it. Your targets and
     pointers stay visible.
  4. Mine a rock inside it and judge whether it feels harder, or just different.
  5. Press O for the designer: change a cloud's size, turn, ring, falloff, opacity and layer,
     and see the game follow.
- **Step 3:**
  - `src/designer/world.test.ts`:
    - A cloud with three looks, one of each kind, survives `stringifyWorld` → `parseWorld`.
    - A node in the old shape (`look`, `color`, `opacity`, `layer`, `drawOrder`, no `looks`)
      loads as one look with those values, and saves with `looks` and none of the old five keys.
    - Bad look values clamp or fall back. A non-object look is dropped.
    - A gas or dust look saves without `bankSize`, `cover` and `drift`.
    - A cloud with an empty `looks` list survives a round trip.
    - The shipped `world.json` loads with every cloud holding at least the looks it had, and no
      node that isn't a cloud gains a key. This checks the file is whole, not what is in it.
  - `src/designer/link.test.ts`: `cloudsFor` carries every look, in order.
  - `src/clouds.test.ts`:
    - `cloudBanks` gives the same banks for the same id, index and time.
    - It gives different banks for another index.
    - Every bank's centre stays within 0.85 of the edge at many times.
    - With `drift` 0, the banks are the same at two times.
    - With `drift` above 0, at least one bank has moved after a minute.
    - The count follows `cover` and `bankSize` and stops at the cap.
    - `cloudEffects` gives the same amounts for a cloud with a patchy look as for one with a gas
      look. That pins down "look only".
  - **Try it:**
    1. `npm run dev` with `?dev` and open the designer (O).
    2. Pick a cloud over rocks, such as the one you made to hide the pirate base.
    3. Add a patchy look on the front layer: opacity 1, cover 0.6, drift 0.15. Keep its gas look
       on the back.
    4. Start a new game (R) and fly into the field.
    5. Banks drift over the rocks, and gaps open and close. A rock you saw goes under, and another
       comes out.
    6. Mine for a few minutes and judge whether keeping track of the rocks is a game or a chore.
    7. Turn drift and cover up and down in the designer and watch the game follow.
- **Step 4:**
  - `src/chart.test.ts`:
    - A cloud far from the ship isn't on the chart.
    - Once the ship's screen reaches its edge, it is, without the ship going inside.
    - The key survives a save and load.
    - Finding a cloud that sits over an unvisited place doesn't put that place on the chart.
  - **Try it:**
    1. Start a new game, open the chart (C) and look for clouds before flying anywhere: none.
    2. Fly until a cloud's edge is on screen, then open the chart. It's there, in its colour,
       with any gap where the wall's gap is now.
    3. Speed time up with the chart open and watch a turning wall's gap come round.
- `npm test` and `npm run build` pass after each step.

## Needs first

- Nothing unbuilt. Every piece this plan uses exists: `anchorsFor` and `AnchorSpec`, `orbitsAt`,
  the designer's kind lists, `npm run world` and the `?dev` designer (key O).
- Step 3 builds on steps 1–2 (built, played as P-26). Step 4 uses `Sim.discover`'s anchor rule,
  `chartSeenAnchor` and the chart's `fit()`, all of which exist.

## Not doing

- **No AI awareness in step 1** (*decided*). Pirates still see you inside a cloud.
- **Clouds don't drop items** (*decided*). Rare drops come from fields and rare stations.
- **No harmful effect while ships fly straight through** (mine). Damage clouds wait for
  routing.
- **Effects aren't tied to looks** (*decided*). There are no fixed "corrosive nebula" types:
  the designer combines a look with effects.
- **No gaps in effects from the patchy look** (*decided*). The banks are only what you see, and
  effects stay smooth. Real gaps in an effect come from placing more than one cloud.
- **No shape per look** (*decided*). Every look fills the cloud's one outline.

## Not in this build

- **The navigation road** (*decided* as a direction, several builds away):
  - Basic autopilot: straight through (step 2).
  - A navigation upgrade offers, per obstacle on the route, going round or through, like a car
    satnav's route choices but per obstacle.
  - A later upgrade reads your modules and suggests the best route from your counters.
  - Traffic needs the same choice before any cloud may hurt ships.
- **Counters** (mine): each harmful effect gets a module that cancels it, like the super
  shield that passes the wall. A cloud then becomes a gate that opens with gear.
- **Per-cloud dampening values** (speed cap, drag, fuel), if one global set proves too plain.
- **Effect ideas, parked:**
  - Dense (visibility for sensors, so you can hide from pirates).
  - Corrosive (damage over time).
  - Micro asteroids: a chance of damage that grows with speed, countered by shields, armour
    or auto-repair. A speed limit like dampening, but different enough to matter long term
    (*decided*).
  - Electrical storm: modules briefly offline (EMP) rather than broken.
  - Rich nebula: fuel collected with a scoop. Needs fuel step 3 and a scoop module.
  - Current: pushes ships along the long axis, so the shape's turn is its direction.
  - Magnetic: gathers loose ore over time.
  - Target disruption: randomly drops targets.
  - Flammable (the user's, 2026-12-09): firing a weapon inside starts a fire that spreads over
    an area and hurts ships in its path.
  - Frozen (the user's, 2026-12-09): weapons and thrusters left unused for a while are slow to
    respond or misfire.
  - All of these stay on the user's wish list. Effects that hurt a ship flying straight through
    (corrosive, micro asteroids, frozen) wait for navigation. Flammable is milder: only ships that
    fire start a fire.
- **Navigation, its own spec** (*decided* 2026-12-09): a toggle on **every** place, not only on
  clouds, set by the system designer. With it on, ships that aren't going into that place fly
  round it on the way somewhere else, and they don't pick its inside as a destination when they
  have a choice.
- **Counters, their own specs** (*decided* 2026-12-09): each counter has a use outside clouds too.
- **Clouds made by the auto system designer** (*decided* 2026-12-09): a separate spec. This
  replaces the earlier "recipes that scatter clouds".
- Hiding the HUD markers inside a front cloud.
- A label or click on a cloud in the chart.
