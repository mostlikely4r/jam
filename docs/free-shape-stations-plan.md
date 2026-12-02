# Free-shape stations plan

Written 2026-12-02, after a talk the same day that followed the docking plan's step 2 (Q-78,
`docs/docking-plan.md`). Backlog S-110. Step 1 is *built* (2026-12-02, Q-98).

**Why.** Every station is a 300 × 300 square to the game, whatever its frame looks like. The room
editor (docking step 2) only lets rooms sit inside that square (`STATION_HALF` in `interiorPlace`,
`src/sim.ts`), and outside, ships, rocks and shots meet a box: the bounds of the frame's outline
(`stationHalves`), or the plain square. The user wants to draw a station of any shape and give it
an interior that fits. Q-69 already made ships collide by their drawn outline; stations never did.

**What rests on a guess.** That a square grid of rooms fitted into a curved outline, joined to open
space by short throats, is easy to lay out and reads well in flight: nobody has tried it. The sizes
below (how long a throat may be) are guesses too. The step stops for the user to try.

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

## The picture

- **Truly free shapes** (*decided*). A station frame's drawn outline (`HULL_EDGE`, edited in the
  hull designer) is the station: its interior must fit inside it, and outside, things collide with
  it. Round hubs, stars, crescents, anything one closed line can draw.
- **No holes** (*decided*). An outline stays one closed line. A ring with open space in its middle
  is not in this step.
- **The interior fits inside the outline** (mine). A room's cells must lie wholly inside the
  outline. What lies between the rooms and the hull is solid structure, as the parts of the square
  outside the rooms are today.
- **Mouths and tubes reach open space through a throat** (*decided*: "an automatic throat"). The
  mouth's way out (and each tube's) carries its corridor straight on, the cell's width, until it
  leaves the outline. Its walls are drawn, and the hull is open where it comes out. The drawn shape
  is never changed. So a mouth can sit a little in from a curved edge and still work.
- **A throat may be at most `THROAT_REACH` cells long** (mine; a guess: 2). Further in, the mouth
  sits too deep, and the layout is refused, as any other problem is.
- **Stations collide by their outline** (*decided*), with gaps where throats come out. Ships that
  fly interiors find the gaps; rocks and shots meet the outline whole (mine), as they meet the solid
  square today, so a rock never drifts into a mouth.
- **The grid is fitted in the hull designer** (mine): by moving the frame's `interior` mount (where
  cell (0, 0) is) and by the interior part's `cell` size. Both exist.
- **The plain square keeps working as now** (mine). With the square outline, a mouth on the edge has
  a throat of length 0, and everything behaves as it does after docking step 2.
- **Every station, not one frame** (mine, from `AGENTS.md`'s "systems ask about capabilities"):
  collision and interiors read each station's own frame outline. No code names a frame.

## The build

### 1. Stations of any shape (one slice, *built* 2026-12-02)

**Geometry, in `src/interior.ts`** (pure, so `test:fast` covers it):

- `InteriorPlace` loses `half` and gets `outline`: the frame's outline in station units
  (`HULL_EDGE` points times `HULL_UNIT`), the same axes as the rooms (x forward, y to the right).
  `interiorPlace` in `src/sim.ts` fills it from `hullEdge(frame)`. A frame with no outline gets the
  `STATION_HALF` square, so nothing without one changes.
- **A cell is inside** when its square lies wholly inside the outline: its four corners are inside
  and no outline edge crosses it. Replaces `insideSquare`.
- `cellRange` covers the outline's bounds, for the room editor's grid.
- **The throat.** For an outer end (a mouth's or a tube's way out), walk out from the cell's edge
  along the end's side: the throat is the strip one cell wide from that edge to where both of the
  strip's side lines have left the outline. Its length is the farther of the two crossings. It needs:
  - to leave the outline within `THROAT_REACH` cells, a constant in `src/interior.ts`;
  - no room cell in the strip;
  - not to cross another throat;
  - not to come back in: past its exit, the strip stays outside the outline for one more cell.
  `checkInterior` names a failure ("The mouth at (-2, -2) has no way out within 2 cells"),
  replacing "doesn't open out of the station". A room's other open end facing a cell outside the
  outline is still "opens outside: only mouths and tubes may".
- **The mouth's and the tube's face** for the rule "the tube opens on a different face from the
  mouth" stays the side its way out points along (0–3).
- `interiorWalls` gives, besides the room walls:
  - each throat's two side walls, from the cell's edge to where each side line crosses the outline;
  - the outline itself, cut open between each throat's two crossings.
  This replaces the square outline cut at the mouth and tube. `moveInInterior` already collides
  with whatever `walls` holds.
- `interiorSpots`: the mouth's and each tube's `Opening` move to the throat's exit (the middle
  between its two crossings), so the approach point (`interiorOf`: 1.5 cells out from the mouth),
  the beam's catch and the launch all start there.
- `interiorRoute`: a mouth's and a tube's outer path node moves to the throat's exit, so the beam
  carries a ship along the throat.

**Collision, in `src/sim.ts`:**

- **A station's solid is its outline** for every station in `this.docks`, at every place that sweeps
  the box today:
  - ships, in `moveShipWithCollision` (the `sweepBox` against `stationHalves` plus `shipReach`).
    The ship is a circle of its `shipReach` toward the station, as Q-69 gives it. The hit's normal
    is the edge's outward normal; the ship rests on the surface and `bounceOff` runs as now.
  - rocks, in the rock-against-station sweep (`stationHalves` plus the rock's radius), with the same
    push-out for a rock already inside;
  - shots, in `moveShots` (the `STATION_HALF` box);
  - `insideSquare` (where the cutaway and the interior's nearness ask "inside the station?"),
    which becomes "inside the outline".
  One shared helper does it: a swept circle (radius 0 for shots) against a closed polygon, giving
  the first hit's time and normal, or "inside" with the shortest way out. Rocks and shots use the
  whole outline; a ship that flies interiors near a station with one keeps using
  `moveInInterior`, whose walls have the gaps.
- **How far a station reaches** for targeting (`targetSpot`'s `radius: STATION_HALF`) is the
  outline's farthest point from the middle.
- `stationHalves` stays for what wants a box around the outline: the landing site's ground and its
  callers. Nothing else changes for the landing site, whose outline is its slab.
- **Traffic is untouched**: it docks in the old box beside the station until docking step 4, and
  its pilots' aim (`aimsAtBerth` and the `STATION_HALF` box near `DOCK_ARRIVAL_SLACK`) stays.
  That's temporary; step 4 moves traffic to the mouth.

**Drawing:**

- `src/stationArt.ts` and `src/render.ts`: the throats' floors and walls show in the cutaway, and
  the roof opens while the player is inside the outline (not the square). The roof is the frame's
  own drawn art, so it already has the shape.
- The room editor (`src/designer/rooms.ts`) draws the frame's outline in place of the square, the
  cells it allows, and each throat as a strip from its cell to where it comes out, red when it
  fails. It gets the outline through `placeOf` (`src/designer/interiors.ts`).

**A draft frame to try it on** (mine): a new hull `roundStation` in `src/hulls.json`, used by
stations, with a round outline of about 12 points and a little larger than the square
(about 180 units out from its middle), the station frame's mounts copied over, and an interior laid
out with a mouth and a tube that need throats. No place uses it. It is a plain draft for the user
to redraw (`docs/hull-art-guide.md`).

**Tests:**

- `src/interior.test.ts`: on a round outline, a cell inside passes and one crossing the edge fails;
  a mouth one cell in from the curve gets a throat whose exit is on the outline, and one three cells
  in fails; a throat blocked by a room fails; a tube's throat that would come back into the outline
  (a crescent's horns) fails. The walls have no gaps except at throats. The route from the mouth to
  each pad starts at the throat's exit. The square outline gives the same walls, spots and routes
  as before this change (zero-length throats).
- `src/dock.test.ts` or a new `src/outline.test.ts` (sim-level, on a small world with a station on
  the draft frame, built by the test):
  - a ship flying at the outline where the box's corner would have been passes the corner, and one
    flying at the curve bounces off the curve's normal;
  - a rock drifting into a throat's exit bounces off it;
  - a shot stops at the outline;
  - the beam carries the player through a throat to a pad, and launches it out through a tube's
    throat;
  - the plain square station behaves as before (the existing docking and collision tests pass).
- `src/designer/interiors.test.ts`: every frame's own layout passes (`frameLayoutProblems`),
  `roundStation`'s included.

**Stop here for the user to try.**

**As built** (where it differs from the above, or says more):

- The outline geometry is its own pure module, `src/outline.ts` (inside, nearest edge, ray
  crossings, a box inside, and the swept circle `sweepOutline`); `src/interior.ts` and the sim both
  use it. `stationOutline(frame)` in `src/sim.ts` gives a frame's outline in world units and its
  reach, worked out again when the hull designer moves its points.
- **Where a way out opens** is where the throat's *middle line* leaves the outline, not the middle
  between its side lines' exits. On a straight edge they are the same point; on a curve the middle
  between the exits sits inside the hull (on the round draft, 8 units in under the -x point), so the
  approach, the beam's catch and the launch would start inside it.
- **"Comes back in"** counts crossings: each of the throat's three lines (its two sides and its
  middle) meets the outline exactly once from the room's edge to a cell past the exit. The plain
  "strip stays outside" test refused a round hull, whose curve bulges past the side lines' exits
  between them; that bulge is the stretch the throat opens.
- **The outline is cut** between the two exits along the way round that passes through the
  throat's own strip, so the gap includes that bulge.
- The throat's floor is drawn in the cutaway and in the room editor, which also draws the outline,
  only the cells wholly inside it, and a failing throat in red (out to `THROAT_REACH` when it never
  leaves the hull). Its scale fits the outline's widest reach.
- **Every station in `docks` collides by its outline**, so the pirate base (a 16-point circle) now
  meets ships and shots at its round hull rather than its box, and the landing site's shots meet its
  slab rather than the 300 square they met before. Neither takes an interior yet.
- **Rocks:** only a towed or caught rock meets a station (loose rocks pass through, as before); the
  test checks the outline is whole for them through `clearOfStations`, the same sweep, aimed into a
  throat's exit.
- **The draft frame** `roundStation`: twelve points 15 hull units out, the station's mounts with its
  dock (27.5) and service ring (15) moved out to the larger hull, and a mouth one cell in from the
  -x point (a throat of about 1.4 cells) into a 2 × 2 hangar, with a tube out the +y side (a short
  throat). The sim tests use a round frame of their own, so they don't lean on the draft.
- The tests: `src/interior.test.ts` (the square laid out exactly as before, the round hull's
  cells, throats, walls and routes, a room in the way, a U whose throat crosses into its other arm)
  and `src/outline.test.ts` (the sweep; a ship passing where the box's corner was and bouncing off
  the curve along its normal; a shot stopped at the hull; a rock's path into a throat blocked; the
  beam in through the mouth's throat and the launch out through the tube's).

## How we'll know

- `npm test` and `npm run build` pass, with the tests above.
- In the game, the draft round station has no invisible box corners: a ship slides round its curve.
- **Try it:** `npm run dev` with `?dev`. In the system designer (O), pick Planet base and set its
  frame to `roundStation`; leave with Esc. Fly at the station: you bump its round hull, not a
  square. In the dev panel (Tab) press **To the mouth**: the beam carries you in through the short
  throat in the hull wall to a pad. Press **Launch**: out through the tube's throat on the far side.
  Then in the hull designer (H), pick Round station, select the Interior mount and open
  **Interior rooms**: the mouth's throat is the blue strip out to the hull on the left. Remove the
  mouth, put a Straight where it was and a Mouth one cell further out: its throat shrinks to a
  sliver. Put another Mouth on the free cell under the hangar, left of the tube, facing left: two
  cells from the hull, its strip turns red and the problems list says it has no way out within 2
  cells. Judge: is fitting rooms into a round hull quick, and do the throats read as
  docking tunnels?

## Needs first

- **Docking step 2 (Q-78)**: the room editor and the place overrides. Built 2026-12-02; its play
  item P-50 is open, so this waits until the user passes it.
- **Collision fits the hull's outline (Q-69)**: `shipReach`, used for the ship's side of the
  collision. Built 2026-12-01.
- Everything else exists: `HULL_EDGE` and `hullEdge`, `stationHalves`, `moveInInterior`, the
  interior part's `cell`, the dev panel's **To the mouth** and **Launch**.

## Not doing

- **No holes** (*decided*): no rings with open middles in this step.
- **The drawn outline is never cut or reshaped** (*decided*: throats instead): the hull isn't
  notched to meet the grid, and a layout isn't refused for a mouth that misses the edge as long as
  a throat reaches it.

## Not in this build

- **Outlines with holes**: true rings, an outline as a list of loops.
- **The pirate base and the deposit** keep their box and ring: they don't take interiors yet.
- **Traffic in free-shape stations**: docking step 4 (Q-79) moves traffic to mouths and pads; it
  comes after this, so it learns the final shapes.
- **Rocks and shots through throats**: they meet the whole outline.
- **Throats that bend**: a throat runs straight from its room.
