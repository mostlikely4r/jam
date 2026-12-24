# Play

<!-- vibeview play v1. Things to try when you next play or use the project: one item per build
that wants a human look. Format: see vibeview/FORMAT.md -->

## P-94 · A station short of ammo builds its own factory
- from: Q-148
- plan: docs/station-growth-plan.md
- added: 2026-12-24
- demo: station-grows
- blocks: yes

1. `npm run dev`, open with `?dev`, start a new game and fly to Planet yard (opposite Planet base). Hover it. It should be
   building already; if not, press **Start expansion** in the dev panel, Station growth.
2. Look at the side with the refinery's jaw: a dashed block, filling. The tooltip says what it waits for.
3. Mine what the tooltip says it needs (iron, or carbon) and sell it there, or press **Bring its parts**. Watch it
   finish, and its lamps start.
4. Did you want to help it along? Was it clear why it was building? What should a station grow next?

## Passed

## P-93 · Demo reel on the phone: watch a build and pass it
- from: Q-145
- plan: docs/demo-reel-plan.md
- added: 2026-12-24
- demo: station-works
- passed: 2026-12-24

Open vibeview on the phone, press **Watch all**, and pass this one from the couch. The video is an example, the
station from P-92. Can you read the captions with the phone upright, and tell what you're looking at? Does it
play smoothly over mobile data, and can you skip back in it?

## P-92 · Working look: a station shows what it does, and grows
- from: Q-138
- plan: docs/working-look-plan.md
- added: 2026-12-24
- demo: station-works
- passed: 2026-12-24

`npm run dev`, open with `?dev`, and tick **Fuel** in the dev panel (the tanks only show with it). Fly round the
Station, then to the Planet base. Can you tell what each does? In the panel, Feature test tools, Station growth, drag
**Station parts shown** from left to right. Is that the growth you had in mind, and what should come next?

## P-91 · Working look: pods on the hauler, a gun kick and a warm nozzle
- from: Q-137
- plan: docs/working-look-plan.md
- added: 2026-12-24
- demo: working-look
- passed: 2026-12-24

`npm run dev`, open with `?dev`, dock at the Station, press **Hauler here** in the dev panel. Watch the pods go on
and off, then follow it to its next stop. Can you tell what it carries? Then fire your gun and look for the kick,
and burn to see the nozzle warm.

## P-85 · Flammable: a shot lights a ragged front of flame
- from: Q-133
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-10
- passed: 2026-12-24

1. `npm run dev` with `?dev`. In the dev panel (Tab), under Clouds, pick **flammable** and press **Cloud here**.
2. Fire at a rock (or at nothing): sooner or later a shot catches, with a whump, and a ragged ring of flame runs
   out from you. The HUD says `Burning!` while you're in its band.
3. Punch through it to the burned-out side, or outrun it on full burn.
4. Lure a pirate in and let it shoot. Watch the miners: they no longer pick rocks under the cloud.
5. Does the front read as fire, and as something you can cross? Is 120 a second and a 300 band the right danger?

## P-87 · Charts for sale at stations
- from: Q-130
- plan: docs/uncharted-plan.md
- added: 2026-12-11
- passed: 2026-12-24

1. With **Forget the chart** pressed (dev panel, Tab, with `?dev`) and the System chart fitted, dock at the home
   Station. A Charts section offers a few things, from 1 to about 160 credits.
2. Buy one and open the chart: it's there. Press **Buy all**.
3. Ride or fly to the Planet base, dock, and see a different, pricier list.
4. In the designer (O), turn on **Chart bubbles**, widen the home Station's bubble, and see its list grow. Set a
   field to not sold, and it's gone from every list.
5. Do the prices feel right? Is what a station knows too little, or too much?

## P-86 · Clouds on the chart: found once seen, drawn where they are now
- from: Q-126
- plan: docs/clouds-plan.md
- added: 2026-12-11
- passed: 2026-12-24

1. Start a new game, open the chart (C) and look for clouds before flying anywhere: none.
2. Fly until a cloud's edge is on screen, then open the chart. It's there, in its colour, with any gap where the
   wall's gap is now.
3. Speed time up with the chart open and watch a turning wall's gap come round.

## P-88 · Lit hulls and rocks
- from: Q-136
- plan: docs/working-look-plan.md
- added: 2026-12-23
- demo: lit-hulls
- passed: 2026-12-24

`npm run dev`, open with `?dev`, fly the Floater to a rock. Tab, tick **Lit hulls and rocks**. Turn on
the spot: the bright edge should stay on the star's side while the ship turns under it. Look at the
plain rocks: cut stone, or still an umbrella? Tick it off and on a few times. Do you want it on for good?

## P-89 · Real flames, puffs and trails
- from: Q-141
- plan: docs/real-flames-plan.md
- added: 2026-12-23
- demo: real-flames
- passed: 2026-12-24

`npm run dev`, open with `?dev`, press Tab and tick **Real flames, puffs and trails**.

1. Fly the Racer: burn, let go, burn again. The line should have a gap where you coasted.
2. Turn a quarter and stop. A puff on one side, quiet, then one on the other. Does it feel like a small
   nozzle doing work?
3. Press **Hauler here** and watch it leave. Does it feel heavier than you?
4. Slide **Trails last** to 0, then to 15. Which would you keep?
5. Mine for ten minutes with it on. If you want to turn it off, that is the answer.

## P-90 · Demo reel: judge play items at a glance
- from: Q-144
- plan: docs/demo-reel-plan.md
- added: 2026-12-24
- passed: 2026-12-24

`npm run dev`, open `http://localhost:5173/?dev&reel` on your second screen and work on something else. When you
glance over, can you tell in a few seconds what you're looking at? Pass or comment on one, and see it leave the reel.
(vibeview must be running for Pass and Comment; Undo shows for 10 s after a Pass.)

## P-83 · The autopilot knows only the chart, and the question marks
- from: Q-129
- plan: docs/uncharted-plan.md
- added: 2026-12-10
- passed: 2026-12-10

1. `npm run dev` with `?dev`. In the dev panel (Tab), under Chart, press **Forget the chart**.
2. Open the chart (C): the star is there. Fly toward the Planet and watch question marks appear as found things
   show their partial orbits.
3. Set an autopilot course across a **?**: the panel warns, and the ship says "Uncharted ahead".
4. Let it fly. When the hidden body is found, the course swerves round it.
5. Is the warning a tension, or a nag? Is the swerve in time? Bodies are now found at 4× their keep-out reach
   (`bodyFeel`, in the tuning panel), not the plan's 1.5, which crashed a fast ship: does that find them too early?
