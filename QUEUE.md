# Queue

<!-- vibeview queue v1. Order = the order tasks go to agents; top is next. Format: see vibeview/FORMAT.md -->

## Q-150 · The home station's sizes: see its stages at true size · build
- state: in progress
- who: strong
- backlog: S-126
- added: 2026-12-25

No plan: this entry is the brief. The user, 2026-12-25: the size difference between our stations and the vision guide's
is the biggest gap, and a way from now to that "pulls me". Today's station is 25 hull units wide, about 1.5 haulers; the
guide's grown one is about 4.3 (`docs/vision-guide.html`, Shapes, the "Day one / Years later" slider).
- A dev panel slider that draws the home station in 3 or 4 stages at true size: as it is today, a long arm with a berth at
  its end, a spine of tanks and a refinery tower, then an open ring. Today's frame sits unchanged inside every stage.
- Drawing only: no collision, sim, shop or save. It resets on reload. It takes the light when `litLook` is on.
- The user's rules hold (`docs/working-look-plan.md`): symmetry by default, everything there for a reason, nobody seen in
  windows. Keep the stages out of `src/hulls.json`, which is the user's.
- Show a hauler at the long arm's berth for scale, and add a demo reel scene that steps through the stages.
Stops for the user to try; its play item says `blocks: yes`, since Q-151 starts from the answer: does the size pull, and
which stage is wrong?
strong: it is a look, judged by eye.

## Q-151 · The first big step: a station gets a long arm, built from goods · spec
- state: queued
- who: pair
- after: Q-150
- backlog: S-126
- added: 2026-12-25

The swap to a bigger frame, built from delivered goods (*decided*, `docs/station-frames-plan.md`), for the first stage
the user liked in Q-150. *Proposal:* the new frame holds the old one unchanged, so it reads as an arm added on.
To settle: which need starts it, what it costs and how long it takes, what the player brings (sold goods, or blocks towed
in with the clamp), what the new berth gives, and what happens to docked ships and the interior at the swap.
Builds on `docs/station-growth-plan.md`.
pair: what it is for, and the player's part in it, are the user's.

## Q-152 · The world gets its colour: from plain Asteroids to the new look · spec
- state: queued
- who: pair
- backlog: S-130
- added: 2026-12-25

The user, 2026-12-25: the surprise game is the biggest blocker for the new graphics; perhaps it has to go, or it takes ever
more tricks to get from a basic asteroid clone to the guide's pictures. *Proposal:* one trick. A new game starts flat on black, as
now; the first time you leave the home field, light (`litLook`), flames (`realFlames`) and one coloured sky fade in, and stay.
To settle: is that the moment, does the home field stay plain afterwards, what do old saves get, and is black missed?
Measure frame time in a busy field first: the lit look's plan still asks for it.
pair: it touches a pillar of `docs/vision.md`.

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

## Q-149 · Traffic trades the same ore round and round at one station · build
- state: queued
- who: cheap
- backlog: S-118
- plan: docs/station-growth-plan.md
- added: 2026-12-25

Found while building Q-148 (that plan, "As built"), and there before it: out of view, traffic buys and sells the same
ore over and over at one station (silicon at the first Station, plain ore at Planet yard), thousands of runs an hour.
Find why with a test on a small world first, then fix it: a trader doesn't sell a load back where it just bought it.
Check with `npm run flow` in the background, before and after. No hurry, but Q-124 waits for it: it blurs supply.

## Done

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
