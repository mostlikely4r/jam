# Queue

<!-- vibeview queue v1. Order = the order tasks go to agents; top is next. Format: see vibeview/FORMAT.md -->

## Q-160 · Nightly: tests fails · build
- state: queued
- who: strong
- nightly: tests
- added: 2026-12-29

strong: found after it landed; first decide whether the code or the check is wrong. Run `npm test`.
It broke with 96cf02f (First colour: plan for the one moment plain Asteroids turns into the new look (Q-152)). It says: × drone > a drone the player bought > earns for the player 30339ms

## Q-157 · First colour, slice 1: lit rocks that are cheap enough · build
- state: in progress
- who: strong
- backlog: S-130
- plan: docs/first-colour-plan.md
- added: 2026-12-28

Lit rocks cost about 25 ms a frame in the home field zoomed right out. Bring that to 4 or less, looking the same, with a dev button that times it.
strong: graphics judged by eye, and how to get all the way down isn't known yet.

## Q-158 · First colour, slice 2: the Blackcurrant sky, and a look that can be part way · build
- state: queued
- who: strong
- after: Q-157
- backlog: S-130
- plan: docs/first-colour-plan.md
- added: 2026-12-28

The guide's moving sky behind the game, and light and flames that can fade, behind dev switches. The user tries it before slice 3.
strong: graphics judged by eye while building.

## Q-159 · First colour, slice 3: the moment you leave home · build
- state: queued
- who: cheap
- after: Q-158
- backlog: S-130
- plan: docs/first-colour-plan.md
- added: 2026-12-28

The first trip beyond the home station turns the plain look into the new one over 20 seconds, once a game. Old saves, two dev buttons and a reel scene.
cheap: exact rules with a check for each, a mockup, and no drawing code.

## Q-155 · Station arm, slice 2: home's own ship goes for iron · build
- state: queued
- who: cheap
- after: Q-156
- backlog: S-126
- plan: docs/station-arm-plan.md
- added: 2026-12-28

A station-owned miner with its own berth on the arm. Pirates can kill it, and home rebuilds it from goods.
cheap: it reuses mining and trips as they are, with a check for each rule and a mockup.

## Q-124 · Bot runs, second half: tell supply, logistics, prices and behaviour apart · spec
- state: queued
- who: pair
- backlog: S-118
- plan: docs/bot-runs-plan.md
- added: 2026-12-04
- after: Q-121, Q-123, Q-149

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
- who: cheap
- after: Q-39, Q-10, Q-40
- backlog: S-39
- plan: docs/face-cast-plan.md
- added: 2026-11-26

Knobs read by chatter, the new situation line kinds, the cast dealt to every base and saved.
Bumps `SAVE_VERSION`. Stops for the user to play.
cheap: precise plan, and it names the save, deal and chatter tests; it still bumps the save format.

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

## Q-152 · The world gets its colour: from plain Asteroids to the new look · spec
- state: done
- done: 2026-12-28
- who: pair
- backlog: S-130
- plan: docs/first-colour-plan.md
- added: 2026-12-25

The user, 2026-12-25: the surprise game is the biggest blocker for the new graphics; perhaps it has to go, or it takes ever
more tricks to get from a basic asteroid clone to the guide's pictures. *Proposal:* one trick. A new game starts flat on black, as
now; the first time you leave the home field, light (`litLook`), flames (`realFlames`) and one coloured sky fade in, and stay.
To settle: is that the moment, does the home field stay plain afterwards, what do old saves get, and is black missed?
Measure frame time in a busy field first: the lit look's plan still asks for it.
pair: it touches a pillar of `docs/vision.md`.

## Q-156 · Station arm, slice 1b: home's ships tow the blocks, slowly · build
- state: done
- done: 2026-12-28
- who: cheap
- after: Q-154
- backlog: S-126
- plan: docs/station-arm-plan.md
- added: 2026-12-28

One of home's own traffic ships turns tow ship while an arm's block waits at the pad, on any hull that takes the clamp, paying
its own way; deposits and turrets keep the old rule. Flow runs on seeds 1 and 2 are in `runs/q156-flow-1.log` and
`runs/q156-flow-2.log`. Plan: `docs/station-arm-plan.md`.

## Q-154 · Station arm, slice 1: blocks go on, the arm stands, the way in moves out · build
- state: done
- done: 2026-12-28
- who: strong
- backlog: S-126
- plan: docs/station-arm-plan.md
- added: 2026-12-28

Home builds a long arm from 12 towed blocks beside itself, and swaps to the bigger frame once everyone has left.
Waits for the user to play it (P-98) before slice 2.

## Q-151 · The first big step: a station gets a long arm, built from goods · spec
- state: done
- done: 2026-12-28
- who: pair
- backlog: S-126
- plan: docs/station-arm-plan.md
- added: 2026-12-25

Specced: `docs/station-arm-plan.md`, built in two slices, Q-154 and Q-155.

## Q-153 · Nightly: tests fails · build
- state: done
- done: 2026-12-28
- who: strong
- nightly: tests
- added: 2026-12-26

The check was wrong, not Q-149's code. Vitest's worker timeout from Q-62 was back: `src/bot/bot.test.ts` never gave
the event loop a turn, so on a busy PC it ran past 60 s. Every test file now gives a turn after each test
(`src/testSetup.ts`); record in S-92.

## Q-149 · Traffic trades the same ore round and round at one station · build
- state: done
- done: 2026-12-25
- who: cheap
- backlog: S-118
- plan: docs/station-growth-plan.md
- added: 2026-12-25

Built: a station that refused a bought load (no room or no credits) sent it to the nearest buyer, often the station it
had just bought at, so it bought and sold the same load there forever. `DronePilot.boughtAt` (saved, with `sellAt`) keeps
that station; `Sim.oreSale` takes nothing back there and `Sim.unloadOre` keeps the load aboard. In `src/turnaway.test.ts`.

## Q-150 · The home station's sizes: see its stages at true size · build
- state: done
- done: 2026-12-25
- who: strong
- backlog: S-126
- added: 2026-12-25

Built: **Station size** in the dev panel (Station growth) draws the nearest station as it is, with a long arm, with tanks and a
refinery tower, or with an open ring. Drawing only. Redrawn the same day after the user's first look: wide parts off the sides, 6
haulers across, with rooms inside, and the mouth, berth and tube moved out to the new ends. Layout: `src/stationStages.ts`.

## Q-147 · Watch mode, steps 6–7: a run's reel, and findings to the inbox · build
- state: done
- done: 2026-12-25
- who: strong
- after: Q-145, Q-146
- backlog: S-144
- plan: docs/watch-mode-plan.md
- added: 2026-12-23

Built: a watch run keeps clips of its moments, played on the end screen and in vibeview under Bot runs. A stall, snag or
broke end on two seeds becomes one inbox note. Plan: `docs/watch-mode-plan.md`.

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
