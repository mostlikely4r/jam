# Working look plan

Written 2026-12-23, out of the vision guide (`docs/vision-guide.html`) and the user's answer to its
Shapes section. All six steps are *built* (steps 1 and 2 on 2026-12-23, Q-136; steps 3 and 4 on
2026-12-24, Q-137; steps 5 and 6 on 2026-12-24, Q-138). Nothing is set in stone (the user's words): each
slice ends with the user trying it.

## Why

The guide tried two things on ships at once. The first, light on the hulls' own outlines, the user
loved ("the graphics is really spot on"). The second, new outlines you'd know with the lights off,
they mostly didn't: the shapes leaned on being recognisable and not on making sense.

So this plan takes the light and leaves the shapes. The hulls stay as the user drew them, and what
gets added is only what the game already knows: a part that works, a hold that is filling, a
station that has a refinery. It serves two pillars of `docs/vision.md`: nothing comes from nowhere
(what you see is there) and alive without you (you can see things working).

What each premise rests on:

- **The light looks good:** the user's own look at the guide. **That it looks good in the game is a
  guess**: the game is smaller on screen, darker and busier. So the light is step 1, behind a switch.
- **Pods on the hauler:** the user's own look ("I love").
- **A station made of its working parts reads as a place that grows:** the user loved the guide's
  growing home station. That today's real parts give the same feeling is a guess, tried in slice 3.
- **The game already draws a lot of this:** read in the code, listed below.

## The rules

The user's calls, 2026-12-23, are marked *decided*. The rest is my proposal, open to veto.

1. **The hulls keep the outlines they have** (*decided*: the ship design was better before).
2. **Symmetry is the default** (*decided*: "maybe I am a stickler for symmetry"). An odd part out
   needs a job that explains it. The user's own offset mounts, such as the racer's gun, stay.
3. **See things be there, with a reason** (*decided*). Nothing is drawn on a ship or a station
   that isn't a part, a cargo or a state it really has. No greebles. "Not tons of shit on a ship
   just cause we have to."
4. **Parts stay what they are** (*decided*): seen on the ship, some less obvious than others; they
   break; they have a slot on the ship screen; they can move or give an effect. Every ship has a
   cargo bay, and what's in it can shuffle. No look may hide any of that.
5. **A bit comic is welcome** (*decided*), as long as it makes sense with the game's physics
   (*decided*). A funnel needs gravity, so a station in space has none.
6. **One motion for one state** (mine). A part moves or lights for one thing it does, and rests
   when it isn't doing it.
7. **What you see is what you bump** (mine). Collision uses the outline (`HULL_EDGE`), so nothing
   may look like open space inside it.

## What the game draws today

Build on this; don't draw it twice.

- **Parts on their mounts**, with transparency and layer (`drawVectorShip`, `src/shipArt.ts`), worn,
  broken (hot, sparks, smoke), destroyed (scorched), and frosted.
- **Lights driven by a state** (throttle, shot, approach, running low): `src/artState.ts` and
  `docs/live-shapes-plan.md`.
- **The hold:** placed items on their cells, and loose blocks that tumble with the ship's thrust
  (`drawCargo`, `drawLoose` in `src/render.ts`; `src/looseBay.ts`). Tanks show their level.
- **A lane hauler's load:** plain orange blocks in its two bays, by how full it is.
- **A station:** its frame, ore pile, crates, tank gauge, berth arms with cargo moving, the ring's
  beam, and its rooms when you're inside (`src/stationArt.ts`). Its refinery, factories and shop
  don't show from outside.
- **A rock:** one flat grey by tier, with an outline (`drawRockShape`, `src/render.ts`).

## The build

### 1. Light on the hulls, behind a switch (*built* 2026-12-23)

*As built:* the maths is in `src/litLook.ts` (`bevel`, `lightTone`, `facing`), the drawing in
`drawLitHull` in `src/shipArt.ts`, and the light angle in `Renderer.lightAt` (`src/render.ts`), set
once a frame. Changed from the plan: with several stars in the world it is the **nearest** star to
the view's middle. Drawing flat below 10 pixels reads the canvas's own scale (`getTransform`); a
context that can't say, as in the tests, is taken as big enough.

**The switch.** `litLook` in `src/tuning.ts`, a checkbox like `chatter`, labelled "Lit hulls and
rocks", **default off**. Off draws exactly what is drawn today. It stays off until the user says
otherwise, so a new player sees no change.

**Where the light comes from.** The star: the body of kind `star` in `sim.bodies`. The direction is
from the view's middle to the star, worked out once a frame, so everything on screen agrees. With no
star, light comes from the upper left.

**How a hull takes it.** `src/shipArt.ts` gets `setArtLight(angle | null)`, set and cleared beside
`setArtTime`, with the angle already turned into the ship's own frame. `null` means today's
drawing, so the shop icons, start cards, blueprint and hull designer don't change.

With a light set, `drawHull` does this in place of the flat fill:

- Fill the outline with the hull's own tinted colour, a little darker.
- Along each edge draw a band inward, a facet: bright where it faces the light, dark where it
  faces away. The band is 0.13 of half the hull's width across (0.1 hull radii on
  the racer, 0.5 on the hauler), so a big ship gets a heavier edge.
- A thin pale line on the outer edges that face the light. It replaces the all-round rim line.
- Skip the hull's shapes with the role `shade`: they are a painted shadow and would argue with
  the real one. Every other shape draws as today.

`bevel`, `body` and `tone` in `docs/vision-guide.html` do this and can be read for the maths. Take the
maths, not its colours: a pirate stays red and a defender green, and `hullTint` still shows wear.

**Parts are not shaded.** Their colours say how worn they are, so they stay as they are.

**Edge cases:** outlines with inward corners (the racer's tail) must not get bands that cross; clip
to the outline. A ship under about 10 pixels long gets the flat fill. Station frames, deposits
and the pirate base use `drawFrame` and are left for step 5.

**The house rule changes with it.** In `docs/hull-art-guide.md`, the section "Flair by character,
not by symmetry" says not to mirror out of tidiness. Rewrite it to rule 2 above, dated, saying the
user changed it on 2026-12-23.

### 2. Light on the rocks (*built* 2026-12-23)

*As built:* `rockFaces` and `rockFaceLight` in `src/litLook.ts`, drawn in `drawRockShape`. Faces
are zipped to the ring: each outline edge to the ring corner it faces, with a triangle across where
that corner changes. Each face also gets a hairline in its own colour to close the canvas's seams,
and the outline keeps its stroke, dimmer (0.55), so a rock still reads against the dark.

The user's note on the guide: the shading on the plain lump and the pair was the weak spot, and
the other rocks were better. Those two were shaded as slices meeting in one middle point, like an
umbrella. So: **no fan.**

Under the same switch, `drawRockShape` draws a rock as cut faces:

- An inner ring of 4 to 6 corners at 35–65% of the way out, uneven and off-centre, picked by a
  seed made from the rock's own `shape` numbers, so a rock looks the same every time.
- Triangles between the outline and that ring, and the ring itself as one flat top face.
- Each face one flat tone by how it faces the light, with a small fixed difference of its own.
  The top face stays the tier's own grey, so tier 0, 1 and 2 are still told apart.
- The light stays put while the rock turns, so its faces brighten and dim. That is the effect.

The faces are worked out once a rock and kept in a `WeakMap` keyed by its `shape` array. A rock
under about 8 pixels across draws flat. The rock in a refinery uses the same function and gets it for
free. `rock.shape` itself isn't touched: it is what the rock collides with.

**Stop here for the user to try** (steps 1 and 2 are one slice).

### 3. Pods on the hauler (*built* 2026-12-24)

*As built:* the pod places are `HullPod` on `Hull`, read into `HULL_PODS` in `src/fitting.ts`
(`hullPods`), and included by `shipFileNow` and `copyHull`. The maths and the slide live in
`src/pods.ts` (`podCounts`, `podLayout`, `PodBoard`, `haulerPods`), tested in `src/pods.test.ts`.
`drawCargo` skips bay blocks only for a lane hauler on a hull with pods; `drawPods` in
`src/render.ts` draws the cradles and pods clipped to the hull outline, in the item's icon primary
(or the ore colour). The ten places in `src/hulls.json` are listed in fill order, front pair first
from x 1.8 back to -5.8, y ±1.4, 1.75 by 2.4. A changed pod slides 0.6 s, one after another; the
near side is the side toward the berth. A demo reel scene, `working-look`, shows the pods changing
while the Racer fires and burns.

*Decided:* the pods. Mine: how they work.

- **Ten pods, two rows of five**, on the deck between the engines and the cab, inside today's outline,
  mirrored. They cover the two bays, whose blocks a lane hauler no longer shows.
- **A pod is real cargo.** Pods filled = the load's share of `tuning.haulerVolume`
  (`haulerVolumeUsed`), of ten, rounded up, so any load at all shows one. They are shared over
  `LanePilot.items` by volume, biggest remainder first. A pod wears its item's own colour (its
  icon's primary, as `ringLook` does; the ore colour without one). With more kinds than pods, the
  smallest aren't shown.
- **An empty place shows its cradle:** two low rails and a clamp at each side, on dark deck. It
  is not see-through (rule 7): the hull is still there to bump into.
- **Pods hold still.** Items keep a fixed order, by id, and fill from the front, so a sale takes
  pods off the end of its colour and doesn't reshuffle the rest more than it must.
- **They arrive and leave at the berth.** When the count changes while it is clamped, a pod slides
  between its place and the near side over 0.6 s, one after another. Away from a berth, or first seen
  mid-trip, they are simply there.

**Where it lives.** The places are data on the hull: an optional `pods` list (`x`, `y`, `w`, `h` in hull
radii) beside `edge`, `shapes` and `mounts` in `src/hulls.json`, read in `useShipFile`
(`src/fitting.ts`). The hull designer must keep the field when it saves and copy it with Copy hull;
editing it there is not in this build. Drawing asks "does this hull have pods and is a lane hauler
flying it?", never "is this the hauler?". Any other pilot of such a hull sees its bays as today.
`src/hulls.json` is the user's file: add only this field, and if the file has changes that
aren't yours, stop and ask.

Starting places: columns with their middles at x -5.8, -3.9, -2, -0.1 and 1.8, each 1.75 long, rows from 0.2 to 2.6 on both
sides. Check them on screen against the thrusters (`y` ±3.25) and tanks (`x` 4), which must stay
visible, and against the engines.

### 4. Two parts that show they work (*built* 2026-12-24)

*As built:* `gunKick` in `src/shipArt.ts` moves a gun back 0.12 of its 8.5-unit length, lined back
to zero at 0.15 s after its shot, applied in `drawFitted` and `drawTurret` (along the turret's own
aim). `WarmMemory` in `src/artState.ts` warms a nozzle at once to its own throttle and cools it
linearly over `WARM_COOL` (1 s); the renderer keeps one per ship and the designer preview one of
its own. The glow is drawn in `drawFitted` inside the nozzle's mouth, in its own warmer colour,
and skipped on a broken or destroyed part. Neither shows in still art. Tested in
`src/partMotion.test.ts`.

Only two, both reading states that exist (`ArtState`), drawn in `drawFitted` and `drawTurret`:

- **A gun kicks back** when it fires: 0.12 of its own length, back in place 0.15 s after the shot
  (`shotAgo` on its own mount). A turret's gun kicks along its own aim.
- **A thruster's nozzle warms** with its own throttle and cools over about a second after. The
  warm colour must not be mistaken for the "broken" hot: keep it inside the nozzle's mouth, and
  don't show it on a broken part.

Neither depends on `litLook`. Still art (`artTime` null) shows neither.

**Stop here for the user to try** (steps 3 and 4 are one slice).

### 5. A station shows what it does (*built* 2026-12-24)

*As built:* `Mount.outside` in `src/fitting.ts` (`readOutside`); the pieces in `src/stationPieces.ts`
(`stationPieces` picks them from the fitted parts, `drawPiece` draws one), drawn by `drawStationArt`
under the frame. A piece's place is where it touches the edge, and its angle is which way is out.
Placed on the `station` frame: the refinery's jaw in the middle of the pad side with the shop beside it
toward the mouth, tanks and factory either side of the tube below. They reach 40 to 70 units out, under
the quarter (75).

- **Factories share one block**, with a row of lamps for each factory part; the lit lamp runs along the
  row of a part at work. All three factory mounts carry the same place, so whichever is fitted shows it.
- **Tanks only with fuel on**, which is off by default. The old gauge stays for a frame with fuel but no
  place for tanks (the moon port).
- **`roundStation` has no places yet**: nothing in the world uses it, and its mouth opens on its
  refinery pad's side, so that needs a look of its own first.
- **Lit frames** (`drawLitFrame` in `src/stationArt.ts`): stations and deposits. Their own rim stays,
  dimmer (0.55), as on rocks. The pirate base has no shapes, so there is nothing to light.

An upgrade is a part on an outside mount (*decided* earlier, `docs/station-frames-plan.md`). Six
stations share one frame today and look alike, though their parts differ. Draw the parts a station
has on its outside, and each looks like its work, without a shape invented for looks.

- **The piece's place is data:** a station mount can carry `outside: { x, y, angle, scale }`, in hull
  radii, kept by the hull designer as in step 3. A mount without it shows nothing outside. A piece draws only if
  the station has that part (`partOn`). Never ask which station it is.
- **Pieces touch the hull** and draw under the frame, so they read as bolted on. They have no
  collision, as parts don't (*decided* earlier, `docs/hull-drawing-plan.md`), so keep them close in:
  at most a quarter of the frame's width out.
- **They keep clear of traffic:** no piece over a mouth, tube, berth, dock, service ring, refinery pad
  or block pad. Get those from `sim.interiorOf`, `berthsOf`, `ringOf` and the pads' own functions.

The first four pieces, and the one state each shows:

| part | what it is outside | what shows it working |
|---|---|---|
| storage (with fuel on) | a pair of round tanks on a short spine | the fuel level, replacing today's gauge |
| refinery | a jaw toward its refinery pad, with a furnace slit | the slit glows while `base.refining` is set |
| factory | a closed block with a row of lamps, one per factory part | a lamp runs along the row while that part works (`Base.factories`) |
| shop | a block with windows | nothing: the lights are on |

Windows are only ever lights: nobody is seen in them (*decided*). Every station in the world gets
this from its own parts, and one with no refinery shows none. With `litLook` on, frame and pieces take
the light as hulls do; off, they draw flat in the station's greys.

### 6. See it grow (*built* 2026-12-24)

*As built:* `Renderer.stationShown`, 0 to 1, set by **Station parts shown** in the dev panel under
Feature test tools, Station growth. `shownPieces` gives each piece the station has an equal part of the
slider. The demo reel scene is `station-works`: tanks draining and filling, a rock refined and two
factories at work, flat and lit side by side.

The user wants the home station's progression as the guide showed it (*decided* as a direction): a core
and a berth, then a place to stay, tanks, a refinery, more. Before building the real thing, let them see
it on their own station.

- **A dev panel slider**, "Station parts shown": from bare frame
  to everything, for the station nearest the player. Order: shop, storage, factory, refinery.
- **It only changes the drawing.** The sim, the shop and the save don't know. It resets on reload.
- **A piece arriving** is drawn as its dashed outline filling up, as `drawConstruction` does for
  a frame, over the slider's range for that piece.

**Stop here for the user to try.** What they say here is the brief for the real growth (S-126).

## How we'll know

**Tests**, on small hulls and worlds the test builds itself, never on what the shipped files contain:

- With no light set, `drawHull` makes the same canvas calls as before.
- With a light, an edge facing it is brighter than the opposite edge, and turning the ship half
  round swaps them. No band leaves the outline, on a hull with an inward corner too.
- A rock's faces are the same for the same `shape`, cover the whole outline, and don't all meet
  in one point.
- Pods: no load gives none, any load at least one, a full one ten; the shares follow volume; the
  order is stable when one item is sold; a hull without `pods` draws its bays as before.
- `pods` and `outside` survive reading, the designer's save and Copy hull.
- A gun's kick is gone 0.15 s after a shot; a broken thruster shows no warmth; still art shows neither.
- A station with a refinery draws its piece, one without doesn't, and it glows only while refining.
- The slider changes nothing in a saved game.

**Cost.** Time `Renderer.draw` with `litLook` off and on, in a dense field with traffic on screen, same
view, several runs each, with nothing else heavy running. Target: at most 2 ms a frame more on the
user's machine. If it's over, raise the sizes under which things draw flat. Write the numbers here.

*Slice 1, 2026-12-23, rough:* `Renderer` isn't reachable from the page, so this timed the whole
frame callback (sim and draw) in the dev preview, Floater beside a rock with 9 rocks near, 2.5 s a
run, 3 runs each. Off: medians 19.6, 18.1, 17.4 ms. On: 18.1, 19.7, 17.0 ms. The difference is
inside the noise. Not yet measured in a dense field with traffic on screen: do that if the user
keeps it on.

*Dense field, 2026-12-29 (Q-157):* 122 rocks in view at zoom 0.35 cost 51 ms a frame more with the light on. Now that the graphics card draws the
faces in one batch it is 1.2 ms more, and 1.0 or less at zoom 0.8 with 31 rocks. No size had to be raised. The numbers and how: `docs/first-colour-plan.md`, slice 1.
Time any view with **Time the drawing** in the dev panel's Rocks tools.

**Try it**

- *Slice 1:* `npm run dev`, open with `?dev`, fly the Floater to a rock. Tab, tick **Lit hulls and rocks**.
  Turn on the spot: the bright edge should stay on the star's side while the ship turns under
  it. Look at the plain rocks: cut stone, or still an umbrella? Tick it off and on a few times.
  Do you want it on for good?
- *Slice 2:* dock at the Station, press **Hauler here** in the dev panel. Watch the pods go on and off,
  then follow it to its next stop. Can you tell what it carries? Then fire your gun and look for the
  kick, and burn to see the nozzle warm.
- *Slice 3:* `?dev`, and tick **Fuel** in the dev panel (the tanks only show with it). Fly round the
  Station, then to the Planet base. Can you tell what each does? In the panel, Feature test tools,
  Station growth, drag **Station parts shown** from left to right. Is that the growth you had in mind, and what should come next?

## Needs first

All built: live shapes and states (`docs/live-shapes-plan.md`), station frames, free-shape stations,
berths and the refinery. Slices 2 and 3 wait for the slice before to be played.

## Not in this build

- *After slice 1:* a cost measure in a dense field (done since, see **Cost**), and turning `litLook` on by
  default, both waiting on the user's look (P-88).

- **The home station really growing** (S-126): what adds a part, who pays, what it gives, how the
  player takes a stake. Its own spec, after slice 3 is played. Earlier calls that hold: an upgrade is a
  part on an outside mount, and a bigger frame is built from delivered goods, not bought.
- **The Marmalade, the Ark and the Lathe** (S-127). *Decided:* function first. They come back once we
  know what they do. An alien may do things differently, but once you see it work you should
  think "oh, so that's how that works".
- **New kinds of rock.** The shape is what a rock collides with, and what it holds should be the reason.
- Glowing exhaust, trails, coloured skies, the new radio heads and the composer: other parts of the guide,
  each its own spec.
- Editing `pods` and `outside` by dragging in the hull designer.

## Not doing

- **The guide's new outlines** for the Racer, Floater, Hauler, Pirate and Defender.
- **Stations shaped to be recognised** (funnel, flower, skull, anchor). They come from what a station does.
- **Making ships lopsided for character.**
