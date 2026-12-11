# Uncharted plan: the autopilot knows only the chart, and stations sell charts

Written 2026-12-09, straight after the navigation plan (`docs/navigation-plan.md`). Step 1 *built*
2026-12-10 (Q-129); step 2 *built* 2026-12-11 (Q-130).

## Why

The chart (C) shows only what the player has found. The autopilot doesn't follow that rule today: it
steers round every body in the system, found or not (`Sim.cornerToward` loops over all bodies). So
it knows things the player doesn't, and the chart is never a reason to go looking.

The user's call (2026-12-09): **the autopilot plans only round what is charted.** That makes the
chart matter for travel, and it gives the player two ways to fill it in: fly and find, or buy what a
station knows. The first system stays a small learning place. Riding or following a transport to
another station is how you learn more (*decided*).

Where this comes from: the user's design call in this talk, not play. Whether the warnings read as a
tension and not as nagging, and whether the prices feel right, are **guesses**. Both steps stop for
the user to try.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

**The player's pilots plan only round what is charted** (*decided*)

- The player's Autopilot and Autopilot II (`docs/navigation-plan.md`, step 2) plan round a body or a
  place only once the chart has it. The Route planner on Click to move follows the same rule (mine,
  for one rule across the player's pilots).
- AI ships aren't affected. They live here and know the system.
- Flying by hand isn't affected. The player sees what the screen shows.

**Found in time** (*decided*: found at the pull or the air, not only by sight of the ground)

- Today a body is charted from `bodySight` (4) of its radii out, or at its atmosphere's edge. The
  pull reaches much further, and routes keep clear of it (`keepOutRadius`). If a body were found
  only that close, the swerve would come too late.
- New rule: a body is charted once the ship is within `max(radius × bodySight, atmosphere,
  keepOutRadius(body) × bodyFeel)`. `bodyFeel` is a new tweak next to `bodySight`, starting at 1.5
  (mine). In the game's terms, you feel the pull before it bites.
- **The autopilot re-plans the moment a body is charted** (*decided*). A course through an unknown
  planet then becomes a late, hard swerve and a longer trip, not a lost ship.

**The star is always charted** (*decided*)

- A new game starts with every `star` body charted, and a loaded save gains it too. Planets' orbits
  then show as full rings once the planet itself is found.

**A question mark where something must be** (*decided*)

- When the chart shows only a short arc of an orbit, because the thing is found but what it orbits
  isn't (`Chart.ringFound` false), the player knows there is a centre in there.
- The chart draws a circle round that hidden centre at **3/4 of the orbit's radius**, with a big
  **?** inside it (*decided*). If several found things orbit the same hidden centre, the circle
  takes the smallest of their orbits (mine: the tightest known orbit says the most).
- The circle and the **?** go away once the centre is charted.
- **The warning** (*decided*): when the autopilot's course crosses a question-mark circle, the player
  is told it might be dangerous (wording mine):
  - in the chart's panel when the course is set: "Course crosses uncharted space";
  - as the short word over the ship (`Sim`'s status word, the one the autopilot already uses for
    what it is waiting on) as the ship nears the circle: "Uncharted ahead".

  The course still flies. The warning doesn't stop it.

**Buying charts at stations** (*decided*)

- Only with the **System chart** program (`starmap`) fitted (*decided*). Without it, the station has
  no charts to offer.
- **What a station knows** (*decided*):
  - **Its own family:** the chain of bodies above it, up to the star, even where they lie outside
    its bubble.
  - **Its bubble:** a circle centred on the station. Its radius is 1/10 of the orbit radius of the
    station's **nearest body**, the first planet or moon up its chain, round that body's parent. When
    the nearest body is the star, which has no orbit, the radius is 1/10 of the station's own
    distance to the star.
  - Examples from today's world: the home Station (nearest body the Moon) gets 18,100, the Planet
    base and Planet yard (the Planet) get 163,800, and Ringside and Innerside (Planet II) get 8,635.
  - **The system designer can override it per station** (*decided*). The default is the rule above.
    The small first system is intended: its station knows little (*decided*).
- **What can be sold** (*decided*): bodies (planets, moons), fields, stations and clouds that lie
  inside the bubble **at the moment the shop opens** (mine: things orbit, so what a station can see
  changes), plus the family chain. Things already charted aren't offered.
- **"Sold on charts"** (*decided*): a yes/no setting on every body and place in the designer, default
  yes. The pirate base defaults to no. A place set to no is never sold anywhere, but it can still be
  found by flying.
- **Price** (*decided*: it grows with distance, squared, and nearby fields cost about 5):
  - The distance is the **sum of orbits** along the tree: from the station up to where the two chains
    meet, then down to the thing. It is not the distance in space, so a price never changes as
    things go round.
  - `price = max(1, round(chartPrice × (orbitSum / chartPriceAt)²))`, with two tweaks: `chartPrice`
    5 and `chartPriceAt` 43,900, the home Station's neighbour fields today.
  - From the home Station that gives: neighbour fields 5, the Moon 11, the Moon port 16, the Planet
    159, the Planet base 242, Planet II 289, and the next planet out, Ember, about 18,700.
- **Buy one or buy all** (mine): each offer is bought on its own, or "Buy all" takes every offer at
  the full sum. There are no discounts. The price is the same whichever station sells it.
- A bought chart is the same as a found one: it goes into `discovered` under the same key, and saves
  with the game. No save change and no `SAVE_VERSION` bump.

**In the system designer** (*decided*)

- Each station's panel shows its bubble radius as worked out, with an override field. Empty means
  the default.
- A "Show chart bubbles" toggle on the map draws each station's bubble as a faint circle round it.
- Every body's and place's panel has the "Sold on charts" setting.

## What to build

### Step 1: the autopilot knows only the chart, and the question marks (*built* 2026-12-10)

**What changed from the plan while building:**

- **`bodyFeel` defaults to 4, not 1.5.** The long check (a ship on plain Autopilot at cruise, about
  2,500 a second, heading straight at an unknown body the shipped Planet's size and pull) hit the
  ground at 1.5, 2 and 2.5, grazed it at 3 (360 to spare) and cleared it at 4 (2,700 to spare). For
  the shipped Planet, 4 × its keep-out is about 127,000, some ten radii. It is still a tweak (1 to
  5); whether it finds things too early is part of the try.
- **Clouds count as charted** for the player's pilots until clouds step 4 (Q-126) gives them a
  chart key: `Sim.chartSeenCloud` says yes for now, so Autopilot II still bends round a round cloud
  as P-80 passed. (Step 4 built 2026-12-11: a cloud now counts only once found, `chart:cloud:<id>`.) Fields, stations and the pirate base count only once charted
  (`NavObstacle.chart`, read by `navObstaclesFor(destination, charted)`).
- `uncharted`, `crossesUncharted` and `centreAt` live in a small module of their own,
  `src/uncharted.ts`, which `src/chart.ts` re-exports. The pilot needs them for the status word,
  and shouldn't pull in the chart's drawing code. The chart's `ringFound` now uses `centreAt`.
- A hidden centre that is empty space (a frame's middle with nothing there) gets no question mark:
  there is nothing to find, so it would never go away.
- The panel warns about the course being flown (its planned way for Autopilot II, the straight line
  for Autopilot) and, before a course is set, about the straight way to a picked place.
- "Uncharted ahead" is looked for every half second of game time on a course, toward the next corner
  the pilot steers for, as far ahead as `routeAround` looks.
- Tests are in `src/uncharted.test.ts` rather than `sim.test.ts` and `chart.test.ts`. The long flight
  past an unknown planet is in it behind `LONG`, and `npm run long` runs it.

**Finding** (`src/sim.ts`, `src/tuning.ts`)

- In `Sim.discover`, a body's sight becomes `max(radius × bodySight, atmosphere,
  keepOutRadius(body) × bodyFeel)`. Add `bodyFeel` (1 to 5, step 0.1, default 1.5) under
  `bodySight` in the tuning panel.
- A new game and a loaded save add `chart:body:<name>` for every body whose kind is `star`.

**Planning** (`src/sim.ts`, `src/pilot.ts`)

- `Sim.cornerToward` and the nav obstacles (`Sim.navObstaclesAt`, from the navigation plan) take an
  optional `charted` filter. With it, a body counts only when `chartSeenBody` is true, a place only
  when `chartSeenPoi` is true, and a cloud only when `chartSeenCloud` is true.
- The player's `ClickPilot` passes the filter for Autopilot, Autopilot II and the Route planner. AI
  pilots don't pass it.
- The autopilot already asks for the next corner every tick, so a body charted mid-trip is steered
  round from that tick on. Check that it does, and that a body found inside its keep-out circle
  takes the existing "already inside, climb out first" branch.

**Question marks** (`src/chart.ts`)

- After the orbits are drawn, gather every hidden centre: the centre of a partial ring (`ringFound`
  false) for a found thing. For each centre, keep the smallest orbit radius seen. Draw a faint circle
  at 3/4 of it and a large **?** in its middle. Both scale with the zoom. The **?** keeps a minimum
  screen size, so it reads when zoomed out.
- Hidden centres move with time, as everything else on the chart does: use `sim.now`.
- A pure helper, `uncharted(sim, time)`, returns the circles `{ x, y, radius }`. The chart draws them,
  and the warning reads them.

**The warning** (`src/chart.ts`, `src/sim.ts`)

- When a course is set from the chart, if the straight line from the ship to the target (Autopilot)
  or the planned path (Autopilot II) crosses an `uncharted` circle, the panel says "Course crosses
  uncharted space".
- In flight, while an autopilot course is active and the next stretch of its path (its look-ahead, as
  `routeAround` measures it) enters a circle, the ship's status word reads "Uncharted ahead". Only
  the player's ship gets it.

**Dev tool** (`?dev`)

- A dev panel button **Forget the chart**: clears every `chart:` key except the star's, to try
  this from any save. And **Chart everything**, to get back.

**Stop here for the user to try.**

### Step 2: buying charts at stations (*built* 2026-12-11)

**What changed from the plan while building:**

- **Every spec carries its tree chain**, not only stations': `chartTree`, root first, each step a node
  id and its distance from its parent (`src/charts.ts`, `ChartStep`). Bodies, fields, stations, the
  pirate base and clouds have one; `chartSold: false` rides along only when not sold, and the pirate
  base always says which. A world without the designer (the plain home) has no chains and sells
  nothing.
- **Copies:** a copy's last step is its own, `<node>:<copy>`, at its original's orbit. So a copy
  prices like its original from anywhere else, but isn't anyone's ancestor, and from its original it
  is two orbits away.
- **A grounded station** is its parent's radius from it, not its unused `orbitRadius`.
- **Family** is every ancestor that can be sold, a field included (a station on a field knows it),
  not only bodies. The star is charted from the start, so it never shows.
- **The bubble** is measured centre to centre. Anchors and spawn points aren't sold.
- The pure parts: `treeSum`, `chartPrice`, `chartOffers` in `src/charts.ts`; `orbitSum`,
  `chartBubbleOf`, `defaultChartBubble`, `chartTreeOf`, `chartSoldOf` in `src/designer/world.ts`.
  A purchase is booked in the flow meter as the good `chart`.
- The map toggle reads **Chart bubbles**, to fit the time bar. Its checkboxes were stretched to the
  label's width, which pushed the text over the clock (the Ships toggle had it too); fixed.
- Worked numbers from today's world: as the plan says, except the Moon port is 12, not 16 (the world
  has moved since).
- Tests: `src/charts.test.ts` (in `npm run test:fast`) and two in `src/designer/world.test.ts`.

**The world file** (`src/designer/world.ts`, `src/designer/designer.ts`, `src/designer/link.ts`)

- New node fields:
  - `chartBubble`: stations only, a number. 0 or missing means the default rule. Not written when 0.
  - `chartSold`: bodies and places, a boolean. The default is true, or false for a pirate base. It is
    written only when it differs from its default.

  Today's `world.json` saves byte for byte the same.
- `chartBubbleOf(world, node)`, pure: the override, or 1/10 of the nearest body's orbit radius, or for
  a star 1/10 of the station's distance to it. "Distance" here is the station's own orbit sum up to
  the star, so it doesn't change with time.
- `orbitSum(world, a, b)`, pure: the sum of `orbitRadius` from each node up to their nearest common
  ancestor (that ancestor's own orbit not included). Copies (`count`) count as their original.
- The designer panel and map additions from the picture. The toggle is kept with the designer's
  other view toggles.
- The link carries `chartBubble` (resolved to a number) and the world-tree path for each station, and
  `chartSold` for each body and place, onto the game's specs.

**Offers** (`src/sim.ts`, new pure `src/charts.ts`)

- `chartOffers(sim, base)`: when the ship is docked at `base` and has `starmap`, every body, field,
  station and cloud that has `chartSold` set, isn't charted, and is in the base's family or within
  its bubble now. Each offer has its chart key, its kind, its name and its price from `orbitSum`.
  Sorted by price.
- `sim.buyChart(key)` and `sim.buyAllCharts()`: check the credits, take them through the account
  (`accountOf`), add the key to `discovered`, and put a line in the ledger the way other purchases do.
- Clouds are offered only once clouds step 4 has given them a chart key (`chart:cloud:<id>`).

**The dock screen** (`src/main.ts`, `src/shop.ts`)

- A **Charts** section in the dock shop, after Programs. It shows only with `starmap` fitted and at
  least one offer. Each offer is a cell with a glyph for its kind, its name, and its price on the
  tooltip, in the same style as the other cells. Clicking a cell buys it. A "Buy all (N credits)"
  button heads the section. An offer the player can't afford is dimmed, as other cells are.
- After buying, the chart (C) shows the bought thing at once, with its orbit.

**Dev tool:** the **Forget the chart** button from step 1 makes the shop full again.

**Stop here for the user to try.**

## How we'll know

- Step 1, `src/sim.test.ts` and `src/chart.test.ts`, on a small world the test builds:
  - A body is charted from `keepOutRadius × bodyFeel` when that is further than its sight.
  - A new game has the star charted, and so does a loaded save.
  - The player's autopilot, sent past an uncharted planet, plans no corner round it. Once the planet
    is charted, the next tick's corner goes round it.
  - An AI ship on the same trip goes round it either way.
  - `uncharted` gives a circle at 3/4 of the smallest known orbit round a hidden centre, and none
    once the centre is charted.
  - A course across an `uncharted` circle gets the warning, and one that misses it doesn't.
  - Over a long run with the camera following the player's autopilot through an unknown planet's
    system, the ship never touches the surface. Run it in the background, with output to a log, as
    other slow checks are.
- Step 2, `src/charts.test.ts` (part of `npm run test:fast`) and `src/designer/world.test.ts`:
  - `orbitSum` on a small tree: siblings, cousins, a node and its own ancestor, and copies.
  - `chartBubbleOf`: a station under a moon, under a field under a planet, and one whose nearest body
    is the star. An override wins.
  - Prices: `chartPriceAt` gives `chartPrice`, double the distance gives four times, never below 1.
  - Offers: family included even when outside the bubble; something outside the bubble left out;
    `chartSold` false left out; already charted left out; nothing at all without `starmap`.
  - Buying takes the credits, charts the thing, and refuses when the credits are short. "Buy all"
    takes the sum.
  - `chartBubble` and `chartSold` survive a round trip, and the shipped world saves as before. This
    checks the file is whole, not what is in it.
- `npm test` and `npm run build` pass after each step.

**Try it, step 1:**

1. `npm run dev` with `?dev`. In the dev panel (Tab), press **Forget the chart**.
2. Open the chart (C): the star is there. Fly toward the Planet and watch question marks appear as
   found things show their partial orbits.
3. Set an autopilot course across a **?**: the panel warns, and the ship says "Uncharted ahead".
4. Let it fly. When the hidden body is found, the course swerves round it.
5. Is the warning a tension, or a nag? Is the swerve in time?

**Try it, step 2:**

1. With **Forget the chart** pressed and the System chart fitted, dock at the home Station. A Charts
   section offers a few things for about 5 to 20 credits.
2. Buy one and open the chart: it's there. Press **Buy all**.
3. Ride or fly to the Planet base, dock, and see a different, pricier list.
4. In the designer (O), turn on "Show chart bubbles", widen the home Station's bubble, and see its
   list grow. Set a field to not sold, and it's gone from every list.

## Needs first

- **Navigation step 2** (Q-128): Autopilot II and the nav obstacles the `charted` filter narrows.
  Step 1 can't be finished without them.
- **Clouds step 4** (Q-126): clouds' chart keys. Step 2 offers clouds only once that exists. Without
  it, step 2 still sells bodies, fields and stations.
- Everything else exists: `Sim.discover` and the `chart:` keys, `keepOutRadius`, `bodySight`,
  `Chart.ringFound` and the partial orbits, the dock shop's categories, the `starmap` program, and
  `accountOf`.

## Not doing

- **A station knowing everything under its parent** (rejected by the user): a station round the star
  would sell every planet. The bubble replaces it.
- **Randomness in what a station knows.** It's a fixed rule, so players can learn it.
- **Prices from distance in space.** Sum of orbits, so a price doesn't change as things go round.

## Not in this build

- Shady sellers who know the pirate base, or other places not sold on charts.
- Charts as an item: selling, trading, or giving charts to other players or ships.
- Stations that sell better charts as they grow (a station upgrade).
- AI ships that need charts of their own.
