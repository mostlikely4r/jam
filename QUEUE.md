# Queue

<!-- vibeview queue v1. Order = the order tasks go to agents; top is next. Format: see vibeview/FORMAT.md -->

## Q-147 · Watch mode, steps 6–7: a run's reel, and findings to the inbox · build
- state: in progress
- who: strong
- after: Q-145, Q-146
- backlog: S-144
- plan: docs/watch-mode-plan.md
- added: 2026-12-23

Clips around moments, and one note for a snag seen on two seeds. Stops for the user to try.
strong: writes into the user's inbox, so what counts must be right.

## Q-124 · Bot runs, second half: tell supply, logistics, prices and behaviour apart · spec
- state: queued
- who: pair
- backlog: S-118
- plan: docs/bot-runs-plan.md
- added: 2026-12-04
- after: Q-121, Q-123

Split off Q-111 on 2026-12-04. With the harness built and the starter system in, read the runs: which gap is
supply, logistics, prices or behaviour (perhaps the same seed with one thing changed), and what remedy fits each.
pair: what counts as a gap, and what remedy fits the world, are the user's calls.

## Q-40 · Face cast: first interviews · other
- state: in progress
- who: pair
- after: Q-39
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-26

Bring kept faces into chat, one at a time; the agent follows "The interview" in the plan and writes
each entry in `src/cast.json`. Gus and Pip get interviewed too. Needs the pack format of step 2;
until it is built, write the fields as the plan names them.
pair: the answers are the user's.

## Q-41 · Face cast, steps 2–3: knobs, situations and dealing the cast · build
- state: queued
- who: strong
- after: Q-39, Q-10, Q-40
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-26

Knobs read by chatter, the new situation line kinds, the cast dealt to every base and saved.
Bumps `SAVE_VERSION`. Stops for the user to play.
strong: changes the save format and widens Q-10's regulars record.

## Q-9 · Faces: settle the shapes · other
- state: queued
- who: pair
- backlog: S-40
- plan: docs/chatter-faces-plan.md
- added: 2026-11-23

Little to build: the dev page already puts the open calls side by side. Since the face cast plan
(`docs/face-cast-plan.md`) only Gus's and Pip's calls are left: ask for the letters (Gus's brows and
scar, Pip's lean), put the picks into `src/voices.json`, and delete the options block. Plain traffic
keeps the generic face and the station display becomes the station role's leaning in the pool.
pair: needs the user's picks.

## Done

## Q-146 · Watch mode, steps 1–5: routines, a camera that cycles, what happened · build
- state: done
- done: 2026-12-25
- who: strong
- backlog: S-144
- plan: docs/watch-mode-plan.md
- added: 2026-12-23

Built: `?dev&watch` plays a new game with the bot and moves the camera between it, miners, haulers and fights. Stopping
shows what happened and keeps it in `runs/watch`. Plan: `docs/watch-mode-plan.md`.

## Q-148 · Station growth, steps 1–4: a station short of ammo builds its own factory · build
- state: done
- done: 2026-12-24
- who: strong
- backlog: S-126
- plan: docs/station-growth-plan.md
- added: 2026-12-24

Built: a station short of ammo for ten minutes builds an ammo factory from its own stock, shown outside as it fills.
Plan: `docs/station-growth-plan.md`.

## Q-145 · Demo reel, steps 7–9: the same scenes recorded for the phone · build
- state: done
- who: strong
- after: Q-144
- backlog: S-142
- plan: docs/demo-reel-plan.md
- added: 2026-12-23
- done: 2026-12-24

Built Record on the reel (`?dev&reel&record=<scene id>` for agents), and in vibeview the video on a play card and
Watch all. Plan: `docs/demo-reel-plan.md`.

## Q-139 · The home station really grows · spec
- state: done
- done: 2026-12-24
- who: pair
- after: Q-138
- backlog: S-126
- plan: docs/station-growth-plan.md
- added: 2026-12-23

Specced: growth comes from need, so the first expansion is an ammo factory at Planet yard, not home. Plan: `docs/station-growth-plan.md`.

## Q-138 · Working look, steps 5–6: a station shows what it does · build
- state: done
- done: 2026-12-24
- who: strong
- after: Q-137
- backlog: S-125
- plan: docs/working-look-plan.md
- added: 2026-12-23

Built: tanks, refinery, factory and shop outside the stations that have them, the light on frames, and a dev slider; play item P-92 and scene `station-works`. Plan: `docs/working-look-plan.md`.

## Q-137 · Working look, steps 3–4: pods on the hauler, two parts that move · build
- state: done
- done: 2026-12-24
- who: cheap
- backlog: S-125
- plan: docs/working-look-plan.md
- added: 2026-12-23

Built: pod places on the hull, pods shared by volume and sliding at a berth, a gun kick and a warming nozzle; play item P-91 and scene `working-look`. Plan: `docs/working-look-plan.md`.

## Q-144 · Demo reel, steps 1–6: play items as live scenes with Pass and Comment · build
- state: done
- who: strong
- backlog: S-142
- plan: docs/demo-reel-plan.md
- added: 2026-12-23
- done: 2026-12-24

Built the reel (`?dev&reel`, or Demo reel in the dev panel), scenes for P-88 and P-89, Pass, Comment and Later
through vibeview. Plan: `docs/demo-reel-plan.md`.

## Q-143 · Play items block less: only when the answer matters · build
- state: done
- who: strong
- backlog: S-143
- plan: docs/play-gate-plan.md
- added: 2026-12-23
- done: 2026-12-24

Built in vibeview (e53f606): a play item holds the next entry only with `blocks: yes`, `off`, or two unplayed
builds stacked; plan docs/play-gate-plan.md.

## Q-141 · Real flames: plumes, puffs and trails, behind a switch · build
- state: done
- done: 2026-12-23
- who: strong
- backlog: S-128
- plan: docs/real-flames-plan.md
- added: 2026-12-23

Built: `src/exhaust.ts` (trail, jet and puff memory) and plumes, jets, puffs and trails in `src/render.ts`, behind
`realFlames` with a `trailSeconds` slider. Plan: `docs/real-flames-plan.md`. Play item P-89.

## Q-142 · Real flames: plumes, puffs and trails, behind a switch · spec
- state: done
- done: 2026-12-23
- who: pair
- backlog: S-128
- plan: docs/real-flames-plan.md
- added: 2026-12-23

## Q-136 · Working look, steps 1–2: light on hulls and rocks, behind a switch · build
- state: done
- done: 2026-12-23
- who: strong
- backlog: S-125
- plan: docs/working-look-plan.md
- added: 2026-12-23

`litLook`, default off: hull edges and rock faces lit from the star, on today's outlines. Stops for the user to try.
strong: it is a look, judged by eye, and it draws every frame.

Built: the `litLook` switch (default off), hull edge bands and a lit edge line from the nearest star, rocks cut
into faces on an off-centre ring. See the plan for what changed.

## Q-140 · Working look: ships, hauler, stations and rocks that show what they do · spec
- state: done
- done: 2026-12-23
- who: pair
- backlog: S-125
- plan: docs/working-look-plan.md
- added: 2026-12-23

## Q-130 · Uncharted, step 2: buying charts at stations · build
- state: done
- done: 2026-12-11
- who: cheap
- backlog: S-123
- plan: docs/uncharted-plan.md
- added: 2026-12-09
- after: Q-129, Q-126

Each station knows its family and a bubble (1/10 of its nearest body's orbit, overridable in the designer); offers
priced by sum of orbits squared; "Sold on charts" per thing; a Charts section in the dock shop.
cheap: pure rules with worked numbers, and the tests cover them.

## Q-135 · Cruise speed by hull data, not the hull's name · spec
- state: done
- done: 2026-12-11
- who: pair
- backlog: S-116
- added: 2026-12-10

`Pilot.cruiseSpeed` gave "floater" the click speed and every other hull the drone speed, so `floaterCopy` cruised
at 350 while it burns at a floater's rate. *Decided* 2026-12-11, built in the same thread: no speed per hull; an AI
pilot cruises as fast as its own thrust can stop it within `cruiseRoom` (100), √(2·accel·room). A fixed burn
time was tried first and dropped: it left weak hulls crawling (the Miner Mk3 at 7). Lane haulers keep their lane
speed; a slower or more cautious pilot is persona work, later.
pair: the speeds per hull are the user's.

## Q-126 · Clouds, step 4: clouds on the chart · build
- state: done
- done: 2026-12-11
- who: cheap
- backlog: S-121
- plan: docs/clouds-plan.md
- added: 2026-12-09
- after: Q-125

Found once on screen, drawn as their turned outline where they are now, under every marker.
cheap: small, well specified, and the tests cover it.

## Q-134 · A trip record that runs low on fuel turns for a dock mid-leg · other
- state: done
- who: strong
- backlog: S-116
- added: 2026-12-10
- after: Q-107
- done: 2026-12-10

Found by Q-107: a record only weighs its fuel when a leg ends, so one that counts itself low flies its leg on (one
did for about 1300 s). It should turn for a dock as a flown ship heading home does. Measure with
`src/profile/dryships.ts` before and after; mind parity between flown and records.
strong: records and flown ships have to keep deciding alike.
Built 2026-12-10 (strong lane): `Sim.weighsFuelMidLeg` in `recordTraffic` and `recordFighters`: a record on a
field or fetch-a-tow leg that counts itself low asks its rules again from where it is; the new leg is marked
`weighed` so it isn't re-planned every tick. dryships: cold seed 3 3→2 dry, warmed seed 1 15→8 (mostly dry
stations). Notes in `docs/fuel-plan.md`.

## Q-133 · Cloud hazards, step 3: flammable · build
- state: done
- who: strong
- backlog: S-124
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-09
- after: Q-132
- done: 2026-12-10

Shots can start a ragged burning front that runs out to twice the screen and dies; only the band hurts; miners skip
flammable cloud, fighters don't. Stops for the user to try.
strong: a new moving sim object, its drawing, and the miners' choices.
Built 2026-12-10 (strong lane): pure fronts in `src/fire.ts` (32 rays, seeded speeds, heat from the flammable
amount, fading over the last fifth of `fireReach`), `Sim.ignite` on every shot and once a second per beam,
`Sim.burnFires` after `moveShots` burning flown ships in a band, miners passing flammable cloud over through
`keptOutOfMining`, `Renderer.drawFires`, `Burning!` on the HUD, and flammable in **Cloud here**. To try: P-85.

## Q-132 · Cloud hazards, step 2: frozen and the ice look · build
- state: done
- who: cheap
- backlog: S-124
- plan: docs/cloud-hazards-plan.md
- added: 2026-12-09
- after: Q-131
- done: 2026-12-10

Cold per gun and thruster: idle in the cloud cools, use warms; cold thrusters weak, cold guns misfire; frost on the
ship art, the ice look. Stops for the user to try.
cheap: well specified, numbers given, and the tests cover it.
Built 2026-12-10 (cheap lane): `Module.cold` on every gun and thruster, cooled by `Sim.chillShip` in `moveShip` at
`coldRate` a second in a frozen cloud, warmed at `warmRate` by the thruster that fires or the gun that shoots (a
misfire warms a quarter at once), and thawed at `thawRate` outside and in any dock. `thrustOf(ship, coldThrust)`
scales push and turn by `1 − coldThrust × cold`, for the sim and the drive alike, so a cold ship answers slowly. A
cold gun misfires at `coldMisfire × cold`: nothing fires, no round goes, and the gun keeps its own rate of fire. A
cold beam holds dark for a tenth of a second at a time. `frozen` and the `ice` look join the clouds' kinds and the
designer, the HUD shows `Frozen N%`, and **Cloud here** gains frozen with the ice look. Frost (`drawFrost`) whitens
the cold modules on every hull, the misfire puffs at the muzzle. A save loads warm. Tests: `src/frozen.test.ts` (10)
and the new cases in `src/clouds.test.ts` and `src/designer/world.test.ts`. To try: P-84.

## Q-129 · Uncharted, step 1: the autopilot knows only the chart, and question marks · build
- state: done
- done: 2026-12-10
- who: strong
- backlog: S-123
- plan: docs/uncharted-plan.md
- added: 2026-12-09
- after: Q-128

The player's pilots plan only round charted things; bodies are found at their pull; the star starts charted; a ? at
3/4 of a known orbit round a hidden centre, and a warning when a course crosses one. Stops for the user to try.
strong: changes what the player's autopilot avoids, across ClickPilot and the chart.
