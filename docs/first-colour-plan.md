# First colour plan

Written 2026-12-28 (Q-152, backlog S-130). JAM starts as plain Asteroids and, once, turns into the look of
`docs/vision-guide.html`. Three slices: make the lit rocks cheap, make the sky, then the moment itself.

## Why

The user, 2026-12-25: the surprise game is the biggest blocker for the new graphics. Lit hulls and rocks (`litLook`)
and real flames (`realFlames`) are built, and both play items (P-88, P-89) passed on 2026-12-24, but they are off by default because a new
player should see plain Asteroids. So one moment carries the player from one look to the other, and pillar 4 of `docs/vision.md` ("looks
simple, turns deep") stands as it is.

What each premise rests on:

- **The light and flames look good in the game:** the user played both and passed them.
- **The lit look is too slow today:** measured, below.
- **A coloured sky looks good behind the game:** a guess. The user liked it in the guide, but the game's screen is smaller
  and busier. So slice 2 ends with the user trying it.
- **Fading in over empty dark feels like a reward:** a guess, tried in slice 3.

## The picture

You mine, sell at the station, buy a part. White dots on black. One day you set out for somewhere else. The field is behind you, the
station has gone off the screen, and there is only you. Your engine's flame goes soft and warm, and an edge of
light finds your hull. Then, slowly, the black behind the stars turns out not to be black. It stays that way.

## The rules

1. **The moment is out in the empty dark, on the first trip beyond the home station** (*decided*, 2026-12-28).
2. **It happens once a game and stays** (mine). Home is lit too when you return, under the same sky.
3. **One sky first: Blackcurrant, everywhere** (mine). It is the guide's home flavour, "nearly black, with colour you only notice after a while".
4. **A new game always starts plain** (mine), whatever was played before in the same browser.
5. **An old save that has been beyond home opens in colour, with no fade** (mine). One that hasn't gets the moment.
6. **Your ship first, then the world, then the sky** (*extra*, kept by the user).
7. **It waits until you are looking** (*extra*, kept by the user).
8. **Nothing says it.** No message, no sound, and nothing in the README or the help.

## Measured, 2026-12-28

`Renderer.draw` at 1920×1080 on the user's PC (GTX 1080 Ti), in the browser preview with the pane hidden, so a rough guide. Median ms
a frame, each frame flushed to the GPU by copying the canvas into a WebGL texture and reading one pixel. The home field had
its real 520 rocks.

| View | Plain | Flames | Lit | Both |
|---|---|---|---|---|
| Zoom 0.8, 19 rocks in view | 4.2 | 4.4 | 8.8 | 9.1 |
| Zoom 0.35 (widest), 102 rocks, 16 ships | 7.4–8.0 | 7.7–8.1 | 30.7–35.5 | 31.0–34.3 |
| Zoom 0.35, 100 rocks, 2 ships | 4.6 | 4.7 | 29.5 | 29.4 |

- Flames cost nearly nothing. The rocks are the cost: about 15.5 faces each, every one its own path, fill and hairline stroke.
- An experiment, same view with 99 rocks: plain 3.9, lit 26.9. With the whole outline filled first in the tier's grey and the
  hairlines dropped, 12.8. With rocks under 20 pixels drawn flat as well, 10.6.
- Stretching a 480×270 picture over the screen costs the same as the black fill (0.7). Making the moving sky picture was **not** timed.

## The build

### Slice 1: lit rocks that are cheap enough (Opus) — *built 2026-12-29 (Q-157)*

**What was built.** Every rock's faces go to the graphics card in one batch (`src/rockLayer.ts`), drawn by WebGL on a see-through
picture that is laid over the screen; the outlines are still canvas strokes on top. This is not the picture per rock that step 3 suggests:
it is worked out anew each frame, so nothing is cached, pops or blurs, and it is cheaper. Where a rock lies over an earlier one, its faces are laid back over that
one's outline first. One WebGL canvas serves all `Renderer`s. With no WebGL, or while its context is lost, rocks are drawn face by face as before.
The refinery's one rock always is.

**Time the drawing** is in the dev panel under Feature test tools, Rocks (`src/drawTiming.ts`). The game holds still while it runs (a few seconds).
Each round moves the view on by a 60th of a second, so rocks turn as in play.

**Measured, 2026-12-29**, `homeSim` seed 7 at its densest spot, 1920×1080, same PC, preview pane. Median ms a frame, two runs:

| View | Plain | Lit | Flames | Both |
|---|---|---|---|---|
| Before: zoom 0.35, 122 rocks | 6.1 | 56.8 | 6.2 | 58.0 |
| Before: zoom 0.8, 31 rocks | 3.8 | 13.3 | 4.1 | 14.0 |
| After: zoom 0.35, 122 rocks | 4.3, 4.1 | 5.5, 5.2 | 4.6, 4.3 | 5.7, 5.2 |
| After: zoom 0.8, 31 rocks | 3.4, 3.2 | 4.4, 3.9 | 3.6, 3.4 | 4.5, 4.2 |

So lit costs 1.1 to 1.2 ms more zoomed out (target 4) and 0.7 to 1.0 at zoom 0.8 (target 2). Compared with the old drawing at zoom 0.35, 0.8 and 2:
the same picture, less the faint dark seams the old one had at 0.35.

**For slice 2:** the page already has this one WebGL context, on a canvas that `drawRockFaces` clears each time. The sky can have its own or share it, but
not that canvas's picture while rocks are being laid. Light part way reaches the rocks through `lightTone` in `RockMesh.fill` and the outline in `strokeLitRock`.

Files: `drawRockShape` and `ROCK_LIT_MIN_PIXELS` in `src/render.ts`, `src/litLook.ts`, `src/litLook.test.ts`.

1. **A way to measure that stays.** A dev panel button, **Time the drawing**, that draws the present view 200 times on a canvas of its own
   at 1920×1080, once plain, once lit, once with flames and once with both, taking turns, flushed as above, and shows
   the medians and the rocks in view. It must not touch the running game or its save.
2. **The target** (mine): lit costs at most 2 ms more than plain at zoom 0.8, and at most 4 ms more at zoom 0.35 with about 100 rocks in view.
3. **How.** Start from the experiment: fill the outline first, then the faces with no hairline, so a seam shows
   grey and not black. That alone isn't enough. The next idea is to keep each lit rock as a small picture and redraw it only when the light has turned a few degrees
   in its own frame, or the zoom has changed; keep the number of pictures bounded and let go of rocks that are gone. The builder may find better.
4. **It must look the same.** Compare with today at zoom 0.35, 0.8 and 2, side by side with the reel scene `lit-hulls`. No popping as a rock turns,
   no blur at zoom 2, no dark seams. If the target and the look can't both be had, keep the look at zoom 0.8 and up, and say so.
5. With `litLook` off, a rock makes the same canvas calls as before. `rock.shape` isn't touched.
6. Write the new numbers here, and fill in the **Cost** note in `docs/working-look-plan.md`.

### Slice 2: the Blackcurrant sky, and a look that can be part way (Opus) — *built 2026-12-29 (Q-158), waits for the user to try (P-99)*

**What was built,** and what differs from the steps below:

- **The look** is `Renderer.look` (`src/look.ts`). The switches put their part at 1 whatever it says; full strength is pixel for pixel what the switches give.
- **Light part way:** `setArtLight(angle, strength)`. Fills slide from their own colour to the lit one (`litTone`); the bands along an edge come in by
  transparency, since a second solid coat hardened the outline's soft edge at once; painted shadows and the all-round rim go as the light comes.
  Checked on every hull and frame, flat against 0.4% and 99.6% against full: no step above 6 of 255. Rocks zoomed right out differ by up to 14 of 255 on a few edge pixels,
  as the graphics card starts drawing them.
- **Flames part way:** each ship's by `own` or `world`, its trail and puffs too.
- **The sky** (`src/sky.ts`) has one WebGL canvas for the page, apart from the rocks' one; both go through `src/webgl.ts`, which looks after a lost context.
  Each renderer keeps its own small picture. The sky slides one screen height for every 60,000 units flown. The noise's lattice wraps every 1,024 cells, so it is
  as sharp at 5 million units as at home. Paused, it holds still, but **Sky brightness** shows at once.
- **Sky brightness** starts at 0.4, where the guide is 1.
- A piece still being built on a station stays filled with black: it reads as a drawing of what's to come.
- Reel scene: `coloured-sky`.

**Cost,** by **Time the drawing**, which now has a sky number: median ms a frame at 1920×1080.

| View | Plain | Lit | Flames | Sky | All |
|---|---|---|---|---|---|
| Zoom 0.35, 88 rocks | 3.9 | 4.8 | 3.8 | 4.9 | 5.8 |
| Zoom 0.8, 22 rocks | 3.1 | 3.8 | 3.1 | 4.0 | 4.8 |

The sky is 0.9 to 1.0 ms (target 1). A median hides the one frame in five or so that redraws the small picture: timed alone, that one costs 0.2 ms more than the others.

**For slice 3:** set `renderer.look`; a new `Renderer` starts at `PLAIN`.


Files: new `src/sky.ts` and `src/look.ts`, `src/render.ts`, `src/shipArt.ts`, `src/litLook.ts`, the station art files that read `artLightNow`,
`src/tuning.ts`.

1. **The look as three strengths.** `src/look.ts`, pure, with no canvas:

   ```ts
   export interface Look { own: number; world: number; sky: number } // each 0 (plain) to 1 (full)
   export const PLAIN: Look;  // all 0
   export const FULL: Look;   // all 1
   ```

   `Renderer` gets a public `look: Look`, `PLAIN` to start with. `own` is the player's ship: its light and flames. `world` is the light and flames of everything else.
   `sky` is the sky.
2. **The switches force it.** `litLook` on puts all light at 1, `realFlames` on puts all flames at 1, and a new switch `colouredSky` ("Coloured sky")
   puts the sky at 1. Off means "as `look` says", which in this slice is always plain. All three stay off by default, so nothing
   changes for a player, and the reel scenes that use them work as they do now.
3. **Light part way.** At strength 0 a hull, rock or station draws as today with no light, at 1 as today with it, and between them there is no visible jump, at the
   ends either. *Proposal:* `setArtLight(angle, strength = 1)`, with `lightTone`'s brightness pulled toward the base colour by the
   strength; the shade shapes and the rim line, which lit hulls draw differently, must fade too.
4. **Flames part way.** The old flame fades out as the new plume, jet, puffs and trail fade in, per ship by `own` or `world`. Trails and puffs are remembered
   from the moment a ship's strength is above 0.
5. **The sky.** The guide's `SKY` shader (`docs/vision-guide.html`, from the comment "sky, planet: WebGL drawn small"), drawn by WebGL to a small
   picture 480 wide at the screen's shape, redrawn at most about 11 times a second, and stretched over the screen. It is drawn after the black fill
   and before `drawStars`, with alpha `sky`.
   - Colours, dark to light: `#120c22`, `#33285c`, `#7a4a78`, `#c9b8ff`.
   - Its sun is on the side the light comes from (`Renderer.lightAt`), so sky and hulls agree.
   - It slides very slowly with the ship, far slower than the dust and without jumps, however far the ship is from the world's middle. Mind the
     shader's precision: world positions run into the millions.
   - It moves with frame time and holds still while the game is paused.
   - One darkness knob in the dev panel, "Sky brightness". Start darker than the guide: ore, shots and arrows must read as well as on black.
   - The stars stay on top. With no WebGL, a still gradient of the same colours. A lost WebGL context falls back to that too.
   - One WebGL context for the page however many `Renderer`s there are (the start cards and the reel make several).
6. **Cost:** at most 1 ms a frame more at 1920×1080, by slice 1's button, which gets a sky line. Write it here.
7. Planets and moons still hide the sky behind them, and clouds lie over it. The chart and the shop don't change.

**Stop here for the user to try.** The answer changes what comes next: how dark the sky is, and whether they want it at all.

### Slice 3: the moment (DeepSeek) — *built 2026-12-29 (Q-159), waits for the user to try (P-100)*

**What was built,** all nine steps as written. Worth knowing:

- The line is `Sim.homeLine()`: 12,150 in the shipped world, as reckoned below. The reel scene reads it too.
  Only stations with a dock count, as in `nearestBase`; with none, the field's reach alone, so a layout without docks still runs.
- The scene starts 1,300 inside the line, not just inside it, so the Racer crosses at 3.8 s, on its caption. No other scene's ship crosses its line.
- The drawing is slice 2's, unchanged, so **Time the drawing** was not run again: its numbers above stand.
- Checked in the browser: crossing with the chart open holds the fade until it closes, then it takes 20 seconds; home is in colour on the way back;
  both dev buttons; a new game after a coloured one is plain.

Needs slice 2 played. Mockup: `mockups/first-colour.html` (drag the slider: the three strengths, when each starts, what is on screen, and the
two dev buttons). The drawing is all done in slice 2; this slice only decides the three numbers. Don't touch `src/shipArt.ts`, `src/sky.ts` or how
anything in `src/render.ts` is drawn. If the look seems to need that, stop and ask.

**In the sim** (`src/sim.ts`). Two keys in the `discovered` set, which is saved already: `look:left` (the player has left home) and `look:seen` (the fade
has played to its end).

1. **Leaving home.** At the end of `discover()`: if `look:left` isn't there, `this.down` is null, there is a field (`this.extraFields.length > 0`), and the ship is further
   from `this.field` than `1.5 × max(this.field.reach, the distance from this.field to the station nearest it)`, add `look:left`. The nearest station is
   `this.nearestBase(this.field.x, this.field.y)`; with no stations at all use `field.reach` alone. Name the 1.5 `LEAVE_HOME`, a constant with a comment.
   In the shipped world that is about 12,150: the station is 8,100 out, and the next field is some 30,000 away.
   *Check:* on a `homeSim`, a ship put just inside doesn't get the key, and just outside does. At the station it doesn't. With `down` set it doesn't.
2. **However you travel.** Flying, the autopilot and a ride on a hauler all count: only the ship's place matters.
   *Check:* the test moves the ship by position alone.
3. **A new game starts plain.** `reset` empties `discovered` already. `startPlayer()` also deletes both keys, since a new game loads `src/start.json` through `restore`.
   *Check:* `makeStart` from a sim that has both keys, then `loadStart` and `startPlayer`: neither is there.
4. **Old saves.** `snapshot()` gets `look: true`, with a comment like the ones on `ammoStocked` and `gunBoxes`. In `restore`, after `discovered` is read, if `data.look` is missing and
   the save has charted a place beyond home, add both keys. "A place beyond home" is a key starting `chart:extra:` that isn't the first field's
   (`chart:extra:${this.extraFields[0]?.spec.id}`), or a key starting `chart:outpost:` that isn't the station nearest that field. Bodies, anchors, clouds and the
   pirate base don't count: some are seen or found from home.
   *Check:* an old snapshot (delete `look`) with only home keys gets neither; one with another field's key gets both; a **new** snapshot with another field's key and no
   `look:left` gets neither. The last matters because charts can be bought (`src/charts.ts`) without going anywhere.
   **Don't bump `SAVE_VERSION`:** `loadStart` turns away a start of another version, and nothing here changes a shape.

**The fade** (`src/look.ts`). A class `LookFade`, with no canvas and no DOM:

5. `reset(sim)`: at its end if `sim.discovered` has `look:seen`, otherwise at 0.
6. `update(sim, seconds, watching)`: does nothing until `look:left` is there. Then it adds `seconds` only while `watching`. At 20 seconds it adds `look:seen` and stays at `FULL`.
   `look` gives the present strengths, each a smoothstep:

   | Strength | From | To |
   |---|---|---|
   | `own` | 0 s | 4 s |
   | `world` | 3 s | 10 s |
   | `sky` | 6 s | 20 s |

   *Checks:* `PLAIN` before the key; the strengths at 0, 2, 4, 10 and 20 s; not moving while not watched, and going on from there after; a save taken half
   way loads to a fade that starts again from 0 (it has `look:left` and not `look:seen`); one taken after the end loads at `FULL`.
7. **In `src/main.ts`:** one `LookFade`. `reset` it at the end of `restart()` and in `resumeFrom()` after the load. In `frame`, just before `renderer.draw`, `update` it with real frame seconds
   (not times `timeScale`), then `renderer.look = fade.look`. `watching` is: in a game (`inGame`), not `paused`, `chart.isOpen` false, `reel` not open, and `document.hidden` false.
   *Check:* by hand, in the preview: open the chart before the line, cross it, close the chart, and only then does it start.
8. **Dev panel** (*extra*, kept by the user), a section "First colour" beside "Chart", with `devButton`:
   - **Play the moment:** turns `litLook`, `realFlames` and `colouredSky` off (a dev save may have them on, and they would hide it), calls `sim.devLook("left")`, then `fade.reset(sim)`. The fade starts where you are.
   - **Back to plain:** the same three off, `sim.devLook("plain")`, then `fade.reset(sim)`.

   Save the tuning and rebuild the panel after, as other buttons that change switches do. `devLook(to)` on the sim deletes both keys and, for `"left"`, adds `look:left`. Out beyond the line,
   "Back to plain" would start the moment again on the next tick: say so in the button's tooltip.
9. **Demo reel scene** (*extra*, kept by the user): `src/reel/scenes/first-colour.ts`, id `first-colour`, listed in `scenes/index.ts`; copy the shape of `real-flames.ts`. The Racer starts just inside the
   line, at rest against its field, and burns outward from 1 s, crossing within 4 s. 30 seconds, one variant with an empty label and no tuning, zoom 0.8. `reached` is `sim.discovered.has("look:left")`.
   Captions: 0 s "A new game looks like plain Asteroids." · 4 s "Then you leave home for the first time." · 9 s "Your ship warms up first." · 15 s "The black was never quite black." · 25 s "It stays."
   The reel must show the fade: where `src/reel/reel.ts` and `src/reel/record.ts` make a pane with its `Renderer`, give the pane a `LookFade` too, and in
   `src/reel/draw.ts` update it (always watching) and set `pane.renderer.look` before the draw. A scene whose ship never leaves home stays plain, so the others don't change.

## How we'll know

- The checks named above, in `src/look.test.ts`, `src/save.test.ts` and the reel's `scenes.test.ts`. Build test worlds with `homeSim`; never read counts or names from the shipped world.
- `npm test`, then `npm run build`.
- The numbers from **Time the drawing**, written into this plan.

**Try it**

- *Slice 2:* `npm run dev`, open with `?dev`, Tab, and tick **Lit hulls and rocks**, **Real flames** and **Coloured sky**. Mine for five minutes near home, then zoom right out in the field. Does the
  ore still stand out? Is it too purple, or too dark to notice? Drag **Sky brightness** until it's right and tell us the number. Then untick the sky: do you miss the black?
- *Slice 3:* start a new game. Sell a load, then set out for another field and just watch. You shouldn't need telling when it happens. To see it again: Tab, First colour, **Play the moment**.
  Does it feel like you found something, and is 20 seconds too slow or too quick?

## Needs first

Built: `litLook`, `realFlames`, the `discovered` set, the demo reel. Slice 2 waits for slice 1, and slice 3 for slice 2 to be played.

## Not in this build

- **The other five skies** and what they belong to (S-130). One at a time, once this one is liked.
- **Taking out the plain drawing or the switches.** The plain look is what a new game starts with.
- **The start cards and watch mode:** both show the plain look. Watch mode in colour is a question for later.
- **A sound or a note of music at the moment.**

## Not doing

- **Setting it off at the field's edge.** The station is outside it, so the first sale would do it.
- **Bumping the save version** for this.
