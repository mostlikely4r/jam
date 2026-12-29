# Backlog

<!-- vibeview backlog v1. Format: see vibeview/FORMAT.md. Vision and pillars: docs/vision.md -->

Parked ideas, mostly from 2026-11-04 to 11-20; some have been built since. None are decisions.
S-1 to S-38 moved here from `docs/maybe-later.md` on 2026-11-23, numbered in that file's order.
Check here before calling an idea new, and bring one up only when it bears on the current choice.
Revisits (see `docs/vision.md`) send their leftovers here, as `parked` items.

## S-1 · Click to turn: shared toggle and face on arrival
- status: parked
- area: Movement and aiming

Click to turn is built (right click cancels and turns, left click moves). Still open: making it mutually exclusive with click to move on a shared toggle key, needing the spin stabilizer first, and a way to set "face here on arrival".

## S-2 · Retro as a spin stabilizer upgrade
- status: dropped
- area: Movement and aiming

Retro as an upgrade of the spin stabilizer, or mutually exclusive with it. Retro already includes spin assist in the code.

Dropped 2026-11-26: Retro and Spin stabilizer are separate programs now.

## S-3 · Turret that aims at the mouse
- status: built
- area: Movement and aiming

Turret, user's spec 2026-11-05: aims at the mouse, turns at its own speed relative to the ship (faster than turning the ship, slower if the ship turns the other way). Unsure which gun goes in it, given gun 2's ore effect, or whether it's a new hull that starts with one. Built: turrets aim at the mouse (confirmed 2026-11-26).

## S-4 · Turrets for combat and tracking
- status: built
- area: Movement and aiming

Turrets, earlier: the user says they will exist, just not yet. They rotate fast, so larger slower ships only turn for long distances, and they're a must for combat. They could auto-track the current target (needs target or multi-target selection) or follow the mouse while keys or clicks turn the ship. Built: with the Auto targeting program they track the target (S-63); without it they follow the mouse (S-3). Turrets in combat belong to the hunt work.

## S-5 · Click to move relative to an object
- status: dropped
- area: Movement and aiming

Click to move relative to a clicked object, so it follows a moving rock.

Merged into S-10 (keep at range, orbit) 2026-11-26.

## S-6 · Waypoint queues
- status: parked
- area: Movement and aiming

Waypoints and queues: line up several moves or orders and the ship flies them in turn.

Was "Thrust ramp, front thruster, backward guns, waypoints". Groomed 2026-11-26: the thrust ramp is
built (the Shift throttle), front-only thrusters and backward guns can be made in the hull designer,
the Route planner steers around obstacles; only waypoint queues stay.

## S-7 · Max speed for click to move
- status: built
- area: Movement and aiming

Max speed for click to move, tweakable in an equipment screen. Delivered by S-59 (the top speed tweak).

## S-8 · Radar pulse
- status: parked
- area: Movement and aiming

Radar pulse, raised 2026-11-06: briefly shows relative-motion lines on all nearby rocks, then fades. The same system could ping rich or specific ores. Possible tradeoff: a pulse could give you away to pirates.

## S-9 · Honest stop: throttle, then fuel
- status: built
- area: Movement and aiming

Raised 2026-11-10, after the exact stop shipped: the stop's final settle is a cheat (it eases onto the spot and zeroes speed with no thrust), and the user notices it. The cascade they see: thruster output that scales over time (maybe a shift modifier for fine thrust), the AI using that precise output, the AI needing it (docking), fuel being consumed, then lots of balancing and an open "where does fuel come from". Fuel links to "Fuel and cargo tradeoffs" under Ships and gear. Decided the same day: the cheat bothered the user because nothing visible stopped the ship, not because stopping was free, so only step 1 (a throttle, inspired by KSP) goes ahead. Built 2026-11-10: a Shift throttle and real trim burns. The user approved the base ship's slow settle, with its small turns and a little drift before the final stop. Lesson: the user spots movement that has no visible cause, so honest physics wins over smooth fakes. Fuel is later, not now. The user's reason for it someday: a good coast should be worth something. It punishes the player, who corrects far more than the AI does, but it rewards learning.

## S-10 · RTS-style right click and EVE-style commands
- status: parked
- area: Movement and aiming

From the mouse thread, 2026-11-06: right click read from what's under it (RTS style), shift kept for queueing, EVE-style commands relative to an object (keep at range, orbit).

Includes S-5 (merged 2026-11-26): click to move relative to a clicked object, so the ship follows a moving rock.

## S-11 · Inventory and fitting screen
- status: built
- area: Ships and gear

Inventory and fitting screen: ships have slots, some gear fits only some ships, gear is bought, stored and hauled.

Built since: the inventory and fitting screen (2026-11-13, proper inventory 2026-11-18).

## S-12 · New game with a choice of starting ship
- status: built
- area: Ships and gear

New game with a choice of starting ship. Today it's a panel switch.

Built since: the start menu picks a ship to begin.

## S-13 · Fuel and cargo tradeoffs, drone upgrades
- status: building
- area: Ships and gear

Fuel and cargo tradeoffs, drone upgrades such as cargo. A stronger gun, even though parts should mainly make the game different.

Being built in `docs/fuel-plan.md`: steps 1, 2 and 2b (tanks as modules) are built; step 3, the
supply chain, was rewritten 2026-11-27 on top of spec B1, and its parts 3.1–3.2 (real station
stock, traffic leaving) are built 2026-11-28 (Q-7), and 3.3, out of view, the same day (Q-56);
step 4, running dry, was rewritten 2026-11-30 (who rescues whom among lane haulers, wingmen
and records); its slice 1 in view (calls, transfer, rescue, dev buttons) is built 2026-11-30 (Q-91,
play P-30), and slice 2, records answering calls and the census, the same day (Q-92).

The "drone upgrades" thread became S-107 (wingman goal fits, 2026-11-30, Q-86). Fuel against
cargo as a real tradeoff (tanks and bays sharing room) is still open here.

## S-14 · Tractor beam balance
- status: parked
- area: Ships and gear

Tractor beam is nearly overpowered: balance its range and cost later, not now.

## S-15 · Recovery from a broken module
- status: parked
- area: Ships and gear

Raised 2026-11-21: a recovery system for a broken module you can't pay to repair. A broken gun or thruster early really kills a run; today the only way out is to wreck yourself and go into debt. Found by the no-player bot (`docs/go-home-broken-plan.md`).

Related (2026-11-26): damage levels (S-50, Q-20) and in-flight repair (S-52) come close, but neither helps a pilot with no credits.

## S-16 · Two more fields
- status: dropped
- area: World

Two more fields of different size, rotation and orbit center, so a crowded field means flying to another. Same arc as pirates: first avoid and hide, later fight or ignore. Dropped 2026-11-26: overtaken by the filled system's 183 fields.

## S-17 · Moving rocks for quick ships, slow for floaters
- status: parked
- area: World

Moving rocks suit the quick ship and slow ones suit the floater, so ships pick different targets. The user sees this as a possible feature.

## S-18 · Rocks and breaking pass
- status: parked
- area: World

Rocks and breaking get their own pass, including a gun that changes how rocks break.

## S-19 · Ship collisions
- status: parked
- area: World

Ships colliding with each other. Maybe later.

Was "Buffer zone, nomadic fields, collisions, money sink" (buffer zone, nomadic fields, ship
collisions, drone tiny-delivery behaviour, a money sink for thin fields). Groomed 2026-11-26:
nomadic fields are built; buffer zone, drone tiny deliveries and the money sink were too vague to
call and are dropped; only ship collisions stays.

## S-20 · Drone score handling
- status: dropped
- area: World

Different handling of drone scores later. Fine as a challenge for now.

Dropped 2026-11-26: too vague to act on.

## S-21 · Travel to a small moon with gravity
- status: built
- area: World

Raised 2026-11-05: travel to a different place, such as a small moon with gravity as a hazard and rocks in orbit. Some gear is only sold in certain places, known through a remote inventory search; the trip itself is safe, and the point is what you see on the way. Built (groomed 2026-11-26): moons, travel, gravity and local gear exist, or can be designed in the system designer.

## S-22 · Chatter
- status: built
- area: World

Raised 2026-11-05: chatter. Traffic shows a circular ping and short text in a corner ("going in to dock", "quiet day in the field"); the station greets you nearby and answers traffic ("Roger, cleared to dock"), with a marker on who is talking. Screen range to receive, except a pirate attack, which sends a long-range "mayday" ping.

Built since: the radio log, with faces and the regulars Gus and Pip.

## S-23 · Haulers
- status: built
- area: World

Raised 2026-11-05: haulers. Big rectangles, as long as the station's storage section and a third as wide, arrive from far away decelerating the whole way, rest beside the station, load ore up to a buffer, pay the station credits, then leave very slowly. Would answer the station's negative credits and its unlimited ore pile.

Built since: haulers run the route and bring fuel in.

## S-24 · Thanks over chatter for picked-up ore
- status: built
- area: World

Raised 2026-11-05: ships thank you over chatter when they pick up ore you broke loose, only when it wasn't near your ship (more like stealing). Lines need care, e.g. "I owe you one".

Built since: traffic thanks you over chatter for ore it picks up.

## S-25 · Unlock tiers
- status: built
- area: World

Unlock tiers, agreed in outline 2026-11-05, not built: the shop opens as haulers buy ore over the game. From the start gun 2 and spin stabilizer; about 100 ore: reverse, strafe, turret; about 300: retro, click parts, drones, and the tractor (the user moved it there as borderline overpowered). The user is sleeping on how the new ship gets a better start without the tractor.

Built (groomed 2026-11-26), in another form: stations have unlocked and wanted module lists and buy a wanted blueprint with their credits, which players can pay toward. Hulls and programs are not in it yet: that is S-65 (Q-32). Includes S-27.

## S-26 · Traffic buying and using a turret
- status: dropped
- area: World

Raised 2026-11-05: traffic buying and using a turret.

Merged into S-49 (AI ships on real hulls) 2026-11-26, as a later step.

## S-27 · Station shop unlocks as haulers buy ore
- status: dropped
- area: World

Raised 2026-11-05, left as my call: the station unlocks what its shop can sell as haulers buy its ore, turning the ore pile into progress. Matches "station components that visibly unlock things" in the direction doc.

Merged into S-25 2026-11-26.

## S-28 · Mining lab: ships and weapons measured until the hold is full
- status: built
- plan: docs/mining-lab-plan.md
- area: Testing

Automatic runs over ship and upgrade combinations that report income, damage and so on. Limited by run time and by what the pilot knows how to use.

Builds on the no-player bot (`docs/no-player-runs-plan.md`, `npm run run`), which plays one track today (2026-11-26).

The user's first slice, 2026-12-02: a lab run. One ship, its equipment and asteroids, flown by the
standard AI, measured until its hold is full, over the various ships and weapons.

*Proposal:*
- A script beside `src/profile`, run in the background, never a test that gates done.
- The same rocks for every fit, and several seeds each. No station, pirates or other traffic.
- A table: minutes to a full hold, ore a minute, rounds and fuel used, and why a run ended if the hold
  never filled (a time limit, out of ammo, out of fuel).
- Built before the laser (S-114), so today's guns are the baseline it is compared with.

It shows how fits compare under the AI, not how they feel or what a player gets from them. The
pilot works out one gun range for every gun today, so the laser's spec has to teach it the laser's.

## S-29 · 100-drone swarm test
- status: dropped
- area: Testing

100-drone swarm test.

Dropped 2026-11-26: the profile scripts cover performance.

## S-30 · Far off: name, worm, pirates and more
- status: parked
- area: Far off

**Far off:** worm, pirates, bosses, frequencies, carriers, modules, remote control, phone peeking. (Groomed 2026-11-26: name (JAM) and planets are done.)

## S-31 · Object loading, unloading and persistence
- status: parked
- area: Far off

Object loading, unloading and persistence (raised 2026-11-07). For now, loose ore is simply deleted once it's far from every POI and every ship. The user's rule: removing things is fine when no one will ever see them or know where they could have been. Hauler removal is fine for now.

See also S-64, Nothing vanishes in view (Q-30).

## S-32 · Inventory key
- status: dropped
- area: Far off

Raised 2026-11-10: an inventory key showing the ship's stuff (cargo, credits, parts) as bars and numbers. Later; for now the screen stays clean. Dropped 2026-11-26: the ship screen (I) shows parts and cargo, and the ship art shows cargo and fuel in flight; credits and fuel in the ship screen are S-76.

## S-33 · Mobile and touch support
- status: parked
- area: Far off

Raised 2026-11-10: mobile and touch support. Today only the start menu works on a phone.

## S-34 · Ring of rocks low over the moon
- status: parked
- area: Raised 2026-11-11

Epic: a ring of rocks low over the moon, inside its pull. Not just richer ore: different materials and "something you can't just find so easy". The user called it "a nice epic". Not now.

## S-35 · Goods flow: what's left
- status: parked
- area: Raised 2026-11-11

What is left of the goods flow brainstorm (raised 2026-11-11, held 2026-11-12). Its three dreams:
visible production (ore smelted into panels you can see, bases molded piece by piece), the shop
treasure hunt (a distant shop sells an item cheap, word travels with ships and goes stale), and other
races that trade differently.

Built since: the shopping trip test (all-round tractor only at Planet base, news boards, radio word;
passed), blueprints per base (unlocked and wanted), the generic item system with recipes, the
refinery and clamp tow. Specced: price by place (S-55, Q-23).

Still open:
- per-item stock and shop markdowns, so bargains appear and last hours;
- blueprints as counted things that change hands, can be looted or truly lost;
- visible production beyond the refinery (S-53 is one piece);
- races that make and trade different things.

## S-36 · Rocks colliding in the live field
- status: parked
- area: Raised 2026-11-11

Rocks colliding with each other in the live field (2026-11-12): affordable once only one field is live, but it changes how mining feels, so it's its own feature.

## S-37 · Expansion as a sim
- status: parked
- area: Raised 2026-11-11

Motivation found 2026-11-28 (fuel step 3, P-12): miners leave a station short of fuel only for
another within a tank's reach (about 80,000 on 20 fuel), and today's nearest one with traffic is
173,000 away, so nobody can. The user: "we need a more populated world", and that's the kind of
motivation future features want.

Expansion as a sim (2026-11-13, "that's then, this is now"): the start is one planet; ships (haulers or a new kind) take off and become stations; special stations make traffic and populate nearby fields; ore flows back to the planet to fund the next station further out; maybe the traffic-making bases spread too. The real question behind "where does traffic come from and how does it flow", and the same for bases. Also: a short pre-game simulation so traffic is already en route when the player joins.

## S-38 · Tractor tweak: drag all or targets
- status: parked
- area: Raised 2026-11-11

Raised 2026-11-20 (targeting spec thread): a tractor tweak "drag all / drag targets", since ore B, dropped items and limited cargo make a selective tractor matter; future tractors might drag rocks or ships. Not in the targeting spec.

## S-39 · Faces from a pool, not one drawing each
- status: building
- area: Comms
- plan: docs/face-cast-plan.md

Faces are shapes with numbers in `src/voices.json`, so a new face means writing new numbers. The user's hope (2026-11-23), on seeing four of them: name the parts — lids, rings, stars, carets, brows, mouths, marks — and let a face be assembled from the pool, so hundreds of variants can be generated and the good ones kept. That is also how aliens arrive later: a species is a pool with extra shapes in it, not new art. Needs a plan of its own; step 0 of `docs/chatter-faces-plan.md` built the vocabulary it would draw from. Specced 2026-11-26 as the face cast: rolls on the dev page, kept faces interviewed in chat into people with knobs, and the cast dealt to traffic, defenders, pirates and stations at every base.

## S-40 · Settle the face shapes
- status: building
- area: Comms

The faces are on the radio log, but the shapes aren't settled. Gus reads as the same grump in every mood because his brows sit on his lids; plain traffic was too plain until it got a glint and a mouth with mass. The dev page (key F under `?dev`) puts the open calls side by side — Gus's brows (fixed, none, per mood), his scar (none, slash, cross, stitch, hash), Pip's lean, how much craft plain traffic gets, the station's own display — and the pick goes into `src/voices.json` by hand. Waits on the user pointing at letters.

## S-41 · Regulars who remember you
- status: built
- area: Comms

Gus and Pip are strangers today. Step 2 of `docs/chatter-faces-plan.md`: count meetings, warm the lines up from stranger to regular to friend, save the meetings with the game, and two tweaks beside radio range so the whole arc can be seen in minutes. Their packs get regular and friend lines; a level with no line for a kind falls back a level, then to the shared list.

## S-42 · Clouds: soft places with stacking effects
- status: built
- area: World
- plan: docs/clouds-plan.md

Ellipse clouds (ring, falloff, draw order, opacity, back and front layer) with looks and effects kept apart; one cloud can stack several effects. Step 1 is visuals only; step 2 adds two effects the user picks after flying through one.

## S-43 · Face target faces any target, main or closest
- status: specced
- area: Programs
- effort: S
- from: I-4

Today the face target program only turns toward the main target when it is a rock (`isRock(main)`
in `Sim.faceTarget`, `src/sim.ts`). *Decided* (user, 2026-11-24):
- It faces any target: rock, ship, station, ore, whatever the target list can hold.
- A new tweak picks what it faces: **face main target** (default, as today) or **face closest
  target**, where closest means the nearest entry in the ship's own target list, not the nearest
  object in the world. Closest is re-picked as the ship and targets move.
- Everything else stays as it is: it still yields to a click order, course, turn key or dock.
- No target, no effect.

Tests: faces a non-rock main target; the closest setting picks the nearest listed target and
switches when another gets nearer; an empty list leaves the controls alone.

## S-44 · Cargo bays: buying swaps the smallest, unloading starts at the top
- status: built
- area: Inventory
- effort: M
- from: I-5, I-6

**Buying a bay (I-5).** Bought gear never swaps what's fitted today (`planBuy` / `buyPart` in
`src/sim.ts`). Bays become the exception. *Decided* (user, 2026-11-24):
- With a free bay mount, nothing changes: it goes there.
- Otherwise a bought bay replaces the smallest fitted bay, but only if it is bigger. A bay that
  doesn't add room is never fitted over a larger one; it goes to the hold or locker as today.
- The cargo moves into the new bay (it is bigger, so it fits; keep auto-place).
- The old bay goes into the locker at this station; if the locker has no room, into the new bay
  if it fits there; if neither, the purchase is refused with a clear reason.
- `whereBuyGoes` and the shop hint show the swap before you buy.

**Unloading order (I-6).** *Decided:* goods leave from the top. The top of the bay is the entry
point, and the point is to unblock it first, so ore nearest the entry sells first. Today
`unloadOre` takes the first ore in `ship.hold` order that holds nothing up; keep that rule (ore
that holds something up stays) but choose by nearness to the entry.

Tests: swap over the smallest bay with cargo moved; no swap when the new bay isn't bigger; old bay
to locker, then to the new bay, then refusal; unload order follows the entry.

## S-45 · Small fixes: fitting by mounts, news links, traffic beams, tank art
- status: built
- area: Polish
- effort: S
- from: I-1, I-2, I-3, I-7

Four independent fixes, one change each; all four are built.
- **Fit by mounts (I-7).** *Built 2026-11-25*, with the hull buying fixes: `fits` is gone from
  parts altogether, so mounts alone decide. The racer has a tractor mount but the shop said the
  tractor can't fit: `tractor` carried `fits: ["floater"]` in `src/parts.ts`, which overrode the
  hull's mounts. *Decided:* mounts decide. Drop the hand-written `fits` from `tractor` and `turret` (any other
  part too), so any hull with a matching mount takes the part. Test: the racer can buy and fit
  the tractor.
- **News links (I-1).** *Built 2026-11-30* (Q-13): every board line that names a place to go
  carries its target and is a click that points the destination there — ore to the field it came
  from, a price to the base that has it, the all-round tractor's line included; the board you're
  docked at says "here" and stays words. The lines moved to `src/newsBoard.ts` so a test checks
  each kind (`src/newsBoard.test.ts`).
- **Traffic tractor beams (I-2).** *Built 2026-11-30* (Q-13): every ship that pulls ore draws the
  same beam lines to what it has caught, in `render.ts`; the faint full-range cone stays the
  player's own.
- **Longer tank art (I-3).** *Decided:* fuel tanks draw twice as long on the ship
  (`src/shipArt.ts`). Visual only: grid shape, inventory and fuel held stay the same. Check the
  hulls in the designer that the longer tank still sits on the hull.
  *Settled 2026-11-25 by S-60 (Q-26):* no code needed. Part art width and height reach every
  part now, so a width of 2 on each tank's part page draws it twice as long, and the setting
  shows on the ship, in the designer and in game.

## S-46 · Designer comforts: deselect, zoom, undo, layers, multi-select, part art, turret
- status: built
- area: Ships and gear
- effort: M
- plan: docs/designer-comforts-plan.md

From the user's own use of the hull designer, 2026-11-24. Deselect a mount, wheel zoom, Ctrl-Z
undo, show/hide layers, a multi-select drop-down for long id lists, per-part x/y scale, alpha and
base colours, and the turret drawn as a circle with its gun turning.

## S-47 · Hulls as data, and a shape editor for hulls and parts
- status: built
- area: Ships and gear
- effort: L
- plan: docs/hull-drawing-plan.md

Hull shapes move from code into `src/hulls.json`, a model becomes a name, one edge polygon per
hull plus visual shapes with colour roles, mirror drawing and Shift snap, copy hull, optional
drawn part art. Groundwork for S-48 and S-49.

## S-48 · Hulls for sale at stations, with a trade-in
- status: built
- area: Ships and gear
- effort: M
- plan: docs/hull-buying-plan.md

Per-station lists of the items, programs and hulls it sells; buying a hull replaces yours, the
old one is traded in at full price, your parts move over where they fit, the rest to the locker.

## S-49 · AI ships on real hulls: templates, spawn points, station rebuilds
- status: building
- area: World
- effort: XL
- plan: docs/ai-hulls-plan.md

One kind of ship; AI-only hulls and parts; general loadouts; templates as a role plus a weighted
hull pool; spawn points with faction and home lock; station rebuild entries paid by the owner
first; minimal and complex cargo; today's AI moved onto templates.

Later step (from S-26, 2026-11-26): traffic buys a turret and uses it.

## S-50 · Damage levels: damaged, broken, destroyed
- status: building
- area: Ships and gear
- effort: M
- plan: docs/damage-levels-plan.md

Per-part thresholds for a middle "works, but worse" level, a look per level, a weaker damaged
thruster first and other kinds after.

## S-51 · Endless spawning from a spawn point
- status: parked
- area: World

From the 2026-11-24 hull designer talk: a spawn point that keeps its count topped up (pirates,
creatures), not just seeding the new game. Waits on S-49's one-shot spawn points.

## S-52 · Repair damaged parts in flight
- status: parked
- area: Ships and gear

From the 2026-11-24 hull designer talk: a damaged part (S-50's middle level) can be fixed in
flight. Open: what does the repairing (a repair part, a program, a drone) and what it costs
(time, parts, power). Broken parts still need a station.

## S-53 · The refinery cuts the rock up with a laser, and the ore flows out
- status: parked
- area: World
- from: the user's play of the clamp tow, 2026-11-24

A whole rock on a station's refinery pad reads as just a rock shrinking. Wanted later: a beam
cutting into it and the ore streaming from the rock into the station, so the payout is something
to watch. Today it pays an ore every few seconds with a sound and floating credits
(`docs/clamp-tow-plan.md`, step 1).

## S-54 · Pilots as people: call-sign plus mood emote, pixel busts for people you know
- status: parked
- area: Comms
- from: a design talk on the faces, 2026-11-24

The glowing robot-screen faces read as AI, not as people flying ships. Tried in throwaway
prototypes (not in the game):

- Flat vector head-and-shoulders busts: rejected, "too childish, like Peppa Pig".
- **Call-sign plus emote** ("looks decent"): every pilot has a picture they chose, generated from a
  seed and biased by job (stitched squadron patch, mascot, slanted name tag, a rare text face), and
  beside it a neon mood emote in their own colour and eye style. The picture says who, the emote
  how they feel. Side by side reads best on the radio; a corner badge loses the mood at 28px.
  Call-signs avoid square frames so they don't look like part icons. Reference: Warframe's KIM
  chat avatars.
- **Pixel busts drawn by code**: a 48-pixel grid, automatic outlines and two-tone shading, with tiny
  eye, brow and mouth stamps. They read as real people at 2x and above with clear moods, but the
  moods are lost at radio size. They fit a contact card for regulars you know, as the payoff of
  S-41. Weaker than hand-drawn (pi-emote) mainly in hair and head size.
- Art sources checked: Avatars In Pixels can't be used (no commercial use, website avatars only).
  AI images could make a fixed set of portraits for regulars, with moods redrawn by inpainting,
  but not a kit of parts.

Parked by the user: the current faces will do for now. Aliens would use the same split: an
unreadable call-sign, and an emote whose features (crest, antennae, glow) you learn to read.

## S-55 · One price for everything: worth, a station's buy share, and contracts
- status: built
- area: Ships and gear
- effort: L
- plan: docs/pricing-plan.md
- from: the user's questions on the hull shop's prices, 2026-11-25

A single `price(seller, buyer, item, amount)` over an item's worth. Stations buy back at 60%; a
hull is worth its frame plus its parts; ore keeps full price by a standing contract; the hauler,
deposit and black market deals become contracts. Closes the hull-swap money loop.

## S-56 · Hull pictures sized to the hull
- status: built
- area: Inventory
- from: the user trying hull buying, 2026-11-25

Bigger hulls don't fit their pictures: the ship screen's blueprint, the shop's hull icon and the
start menu cards draw every hull at a scale made for a racer-sized ship. Scale each picture to the
hull's own outline (and its mounts). Maybe part of a later inventory rework.

Queued as Q-45, built 2026-12-03 (cheap lane): `hullArtReach` and `hullPictureSpan` in
`src/shipArt.ts` measure a hull by its own outline and mounts, and the three pictures size to that.
A hull inside the old racer-sized box keeps the size it had, so the pictures look as they did for
the racer; a bigger one is drawn smaller and shows whole.

## S-57 · Hull designer: ellipse and arc shapes, and a default decal
- status: built
- plan: docs/hull-shapes-plan.md
- area: Ships and gear
- from: the user trying hull buying, 2026-11-25

A shape is a polygon, a circle or a rect. The dome cockpit's art has a turned ellipse and the
tractor's an arc, which exist only in the code's own art (`src/shipArt.ts`), so the editor can't
make or match them. Wanted: an ellipse shape (two radii and a turn) and an arc (a radius, start
and end angles, a line width), each with handles in the shape editor; and an "add default decal"
button that adds the polygon our hulls' default shapes use as a decal.

## S-58 · Many mounts: every turret and tractor counts
- status: built
- area: Ships and gear
- effort: M
- plan: docs/many-mounts-plan.md
- from: I-1, I-3, I-9

Only the first turret takes a gun, only one tractor works and its cone ignores the mount. Each
turret gets its own gun slot and angle; each tractor its own cone from its mount. Also answers I-9:
any part on any mount it fits works once the code stops expecting one of each.

## S-59 · Click move: the faster way, thrust while turning, a top speed tweak
- status: built
- area: Movement and aiming
- effort: M
- plan: docs/click-move-thrust-plan.md
- from: I-2, I-14

The click pilot compares turn-and-burn with pushing direct from the real thrusters, fires what
helps while it turns, and Click to move gets a top speed tweak.

## S-60 · Ship art fixes: tanks drain front to back, part art everywhere, hull tint by share
- status: built
- area: Polish
- effort: S
- plan: docs/ship-art-fixes-plan.md
- from: I-4, I-5, I-6

Three independent fixes in `src/shipArt.ts` and `src/render.ts`. The second makes S-45's longer
tank a designer setting.

## S-61 · Dock shop fixes: shift-click sells, programs ignore parts, your credits on top
- status: built
- area: Inventory
- effort: S
- plan: docs/dock-shop-fixes-plan.md
- from: I-8, I-10, I-11

Three small fixes to the dock shop and ship screen. Selling modules back already returns the
station's parts, so I-10's second half needs no change.

## S-62 · Dev tools: programs and hull switch in the tab menu, fit anywhere, hull names
- status: built
- area: Testing
- effort: S
- plan: docs/dev-tools-plan.md
- from: I-7, I-16

The tab menu's Parts group gives programs, switches hull and can allow fitting in flight; the
designer gives a hull a shown name beside its id.

## S-63 · Auto targeting: next main target rule, and a program that picks
- status: built
- area: Programs
- effort: M
- plan: docs/auto-targeting-plan.md
- from: I-13

A Targeting tweak for which target becomes main next (order, nearest, in front, collision), and
an Auto targeting program with a max range, so idle mining doesn't stop when the queue runs dry.

## S-64 · Nothing vanishes in view
- status: built
- area: World
- effort: M
- plan: docs/in-view-plan.md
- from: I-15

The sim watches the camera, not just the ship, and no sleep, record or forget rule takes anything
the player can see. The guess: it was seen with the camera away from the ship (the pod ride).

## S-65 · Blueprints for programs and hulls
- status: built
- area: World
- effort: L
- plan: docs/blueprints-plan.md
- from: I-12

Stations get unlocked and wanted lists for programs and hulls, as for modules: funded by the
player or the station, brought by the hauler.

## S-66 · Music: funk under the work
- status: built
- area: Sound
- effort: M
- plan: docs/music-plan.md

Licensed tracks (CC0 or CC BY only) play while the ship is at work, with a now-playing line,
credits and a small music menu. Disco, soul and funk; the Digital Love astronaut in the flow.

## S-67 · Music later: hunt music, place tracks, station and pirate radio
- status: parked
- area: Sound
- effort: L

Rockier music when the player commits to a hunt (never as a warning); tracks only heard at one
place; music from stations that fades with distance, and pirates with their own station, heard
before they're seen. Details in `docs/music-plan.md`, Not in this build.

## S-68 · Chatter faces swing to the music
- status: built
- area: Sound
- effort: S
- priority: P1
- plan: docs/chatter-faces-sway-plan.md

While a track plays, the little faces in front of the radio log sway or bob along with it. The
user, 2026-11-25, after first playing with music: "one thing we definitely need soonish".
Builds on S-66 (music) and the faces of `docs/chatter-faces-plan.md`. Specced 2026-11-25: hand-set
`bpm` per track, a nod per voice, the beat read off the audio position. Built 2026-11-25: the faces
turn inside their screens to six tracks' tempos, a different nod per voice, and the gallery previews
any of them; more kinds of nod to come (S-70).

## S-69 · Station personalities, heard in their music
- status: idea
- area: Sound
- effort: L

Each station has a personality, say a loving mother or a formal butler, and it shows in how it
talks and in the music that starts once you linger docked and shop. Docked, the work music
fades (S-66); after a while the station's own music comes in. The user, 2026-11-25. Touches the
station's voice in `src/voices.json` (`docs/chatter-faces-plan.md`) and the place tracks of S-67.

## S-70 · More ways to sway
- status: idea
- area: Sound
- effort: S

The faces of S-68 have three ways to nod: `yaw` (a head turning left and right), `pitch` (up and
down) and `tilt` (a roll), plus `still`. Every **new** face should be able to pick from more than
those three. The user's call, 2026-11-25, on seeing the first build: "new faces should get more
variations of sway".

Ideas to try, in the same pure shape: a lag or follow-through, the mood marks arriving a beat late
so a nod has weight; a lean (a shift with a one-sided squash, like a shrug); a double-take, or a
turn that holds for a bar; a rate that isn't a whole number of beats (a half-beat sway drifting
across the bar); and moods colouring the motion, once S-68's "the nod is the character" is tested
by play. `Nod` in `src/sway.ts` is the place: `kind` grows a value and `swayAt` gives it a pose,
and both the gallery preview and the `sway` block in `src/voices.json` pick it up with no other
change.

Groomed 2026-11-26: wait for the face cast (Q-39), which changes how faces are rolled, and fold it in there.

## S-71 · Live elements on hulls and parts
- status: built
- plan: docs/live-shapes-plan.md
- area: Ships and gear
- from: the Q-24 spec talk, 2026-11-26

Shapes that move or react, so ships look alive: blink (nav lights, a beacon, with a period and a
phase), pulse (a slow glow), lights that follow the ship's state (throttle, turning, firing,
damage), spin (a dish or a gyro ring turning on its own), and a glint lit by the star as the ship
turns. The drawing code would get a small "now" (time and the ship's state) once, then each
behaviour is a field on a shape. It serves the reveal: a faint blinking light on the first ship you
only notice on your tenth flight. Its own spec session (the user's call). Particles emitted from
shapes are parked here too: they cost more (emitters per ship, many ships on screen). The shape
kinds it builds on are in `docs/hull-shapes-plan.md`.

First slice specced 2026-11-26 (`docs/live-shapes-plan.md`): colour change (snap or fade) and
glow as options on any shape, each ship on its own timing, tools only. The rest moved out:
state lights to S-72, spin to S-73, the glint and particles to S-74.

## S-72 · Lights that follow the ship's state
- status: built
- plan: docs/live-shapes-plan.md
- area: Ships and gear
- from: the S-71 spec talk, 2026-11-26

Shapes that change with what the ship is doing: throttle, turning, firing, low fuel, damage, or a
docking light that only blinks on approach. Builds on S-71's first slice
(`docs/live-shapes-plan.md`): a state rule would drive the same "how lit" amount that colour
change and glow use, so no new drawing is needed. The user chose looks first, so this waits until
that slice has been played.

Queued as Q-46 (2026-11-26); specced 2026-11-27 as slice 2 of `docs/live-shapes-plan.md`, built by Q-59.

## S-73 · Spinning shapes
- status: built
- plan: docs/live-shapes-plan.md
- area: Ships and gear
- from: the S-71 spec talk, 2026-11-26

A shape that turns on its own, such as a dish or a gyro ring, with a speed and a pivot. Another
option on any shape, like S-71's colour change and glow, using the same art clock and per-ship
phase (`docs/live-shapes-plan.md`).

Queued as Q-46 (2026-11-26); specced 2026-11-27 as slice 2 of `docs/live-shapes-plan.md`, built by Q-59.

## S-74 · Star glint and particles from shapes
- status: parked
- area: Ships and gear
- from: S-71, 2026-11-26

Two later ideas from S-71. A glint on a shape lit by the star as the ship turns. Particles emitted
from shapes, which cost more: an emitter per ship, with many ships on screen.

## S-75 · Designer defaults reach the ship: turret guns and default programs
- status: built
- plan: docs/designer-defaults-plan.md
- area: Ships and gear
- effort: S
- from: grooming, 2026-11-26

Two gaps between the hull designer and the game, both minor. The designer can't set a gun as a
turret mount's default part, so a hull can't come with a gunned turret. And the hull's Default
programs don't reach the ship: neither buying the hull at a station nor switching to it from the tab
menu loads them.

From play on 2026-11-30 (I-30): the designer should also preview the turret with the gun in it.

## S-76 · Credits and fuel level in the ship screen
- status: built
- area: Ships and gear
- effort: S
- from: grooming, 2026-11-26 (S-32)

The ship screen (I) shows parts and cargo but not your credits or how much fuel is in the tanks.
Add both. Minor. In flight the ship art already shows cargo and fuel, which is enough there.

## S-77 · Road to a fun system designed by AI or procedure
- status: parked
- plan: docs/ai-system-plan.md
- area: World
- from: grooming, 2026-11-26

People keep saying AI can't design a game that is fun. The user wants to test that: have an AI (or
a procedure) design a system that is fun to play, then play it. The road starts with a proper
session (pair) that sets up how a system gets designed this way, what "fun" is measured against
(the experience targets in `docs/vision.md`) and a first system to try. Builds on the system
designer and the layout recipes (`npm run layout`).

Parked 2026-12-01 after the first try, Quill (`docs/ai-systems/log.md`): the user says it proved
the concept, but the game is too much in flux for a fair test. Next try, once the core loop is
steady: the brief asks how the player learns each place exists, and stations mustn't starve.

## S-109 · Auto-packing: loose blocks lock in when they settle against the side
- status: parked
- area: Ship
- from: inbox I-3, 2026-12-01

From play P-35: the loose-block loop isn't convincing yet, and keeping the ship screen open to
place blocks isn't a long-term solution. Idea: auto-packing, where a loose block that hits or
settles against the side locks in place as if placed. On for starter ships; a better packer as a
late-game upgrade. Parked until the 75% loose size (`LOOSE_SCALE`) has been played.

## S-108 · Small stations with only outside pads
- status: idea
- area: World
- from: inbox I-5, 2026-12-01

From play P-36: maybe some stations simply have their pads outside, and only the bigger ones have
an interior to fly into. Parked until the service ring (docking step 3) is played: with the ring
doing the everyday work, see whether going inside for the shop still feels like a chore.

## S-78 · Station frames: a station is a hull, its behaviour parts
- status: built
- area: World
- effort: L
- plan: docs/station-frames-plan.md
- from: the roadmap talk, 2026-11-27

A station's core is who (name, owner, account), where (an anchor) and a frame with mounts, drawn in
the hull designer. Everything else is a part: dock, shop, storage, lockers, fuel tanks, refinery,
repair, factories, turrets. Today's base becomes a frame that plays the same; then dock, counted
storage and a trade point become parts, pulled by the second station. Words and rules in
`docs/framework.md`. Spec A (Q-47).

## S-79 · One recipe for every item, factories and holes
- status: built
- area: World
- effort: L
- plan: docs/recipes-factories-plan.md
- from: the roadmap talk, 2026-11-27

Inputs, conditions (a factory, a blueprint, later power or a place), output and time, for ore,
materials, parts, fuel, hulls, programs and station parts. A factory part runs recipes. Planet bases
are holes: they take and give anything at a fixed price. First goods: ore → parts, parts → ammo,
parts → guns or thrusters. Spec B1 (Q-48); reshapes Q-7 and Q-32.

## S-80 · Ammo for gun 1
- status: built
- area: Ships and gear
- effort: M
- plan: docs/ammo-plan.md
- from: the roadmap talk, 2026-11-27

*Decided:* a consumable so goods keep flowing, and the answer to "what is my gun shooting". Gun 1
uses ammo; one gun stays ammo-free so idle mining can't run dry. Fuel's twin: a part consumes an
item from where the ship stores it. Later ammo types carry damage types for the hunt. Spec B2 (Q-50).
Specced 2026-11-27 in `docs/ammo-plan.md`: boxes with rounds in the cargo bay, an empty Gun 1 stops,
and the ammo-free gun is the laser, bought later, not needed for idle mining. Builds Q-54, Q-55.

## S-81 · Trade lanes, prices from stock, and watching the flow
- status: built
- area: World
- effort: L
- plan: docs/lanes-prices-plan.md
- from: the roadmap talk, 2026-11-27

Lanes drawn in the system designer (authored, *decided*), run by haulers by stock and wants; prices
rise as a base runs short; stock bars and lane lines on the dev map, and a no-player run logging
stocks over hours. A starving station is measured and shown, never fixed or gated. Spec C (Q-49);
reshapes Q-23.

## S-82 · Ore types and ore per rock, then scanning
- status: parked
- area: World
- plan: docs/roadmap.md
- from: the roadmap talk, 2026-11-27

More ore types, each wanted by different recipes; a rock's ore fixed when it is made (or known
after a scan); then scanning, which only matters once ores differ. Built after the factories, from
the demand end. S-8's radar pulse is a cousin.

## S-83 · Power and the fitting puzzle
- status: parked
- area: Ships and gear
- plan: docs/roadmap.md
- from: the roadmap talk, 2026-11-27

Guns use little energy but need ammo; lasers use no ammo but need an expensive reactor or rule out a
power-hungry tractor; ion thrusters use no fuel but need power. Solar panels, reactors, uranium or a
fusion fuel slot into recipes and transport. Power at a base is a recipe condition, on a ship a
budget: two designs that may share items.

## S-84 · The far base that builds the end-game miner from goods
- status: parked
- area: World
- plan: docs/roadmap.md
- from: the roadmap talk, 2026-11-27

*Decided:* the end-game miner is sold somewhere else, and that base builds it from parts it
actually holds; short of them, you wait or bring them. Heard of through news that ships carry, late
and going stale. Pushes idle mining to 4 and gives the shopping journey its want.

## S-85 · A transport AI that draws lanes, and a network that grows
- status: parked
- area: World
- plan: docs/roadmap.md
- from: the roadmap talk, 2026-11-27

Lanes are authored first. Later a god transport AI draws them before or during the game, and later
still bases choose their own factories by what pays (see S-37, expansion as a sim).

## S-86 · Where the pirate base gets its ammo
- status: parked
- area: World
- plan: docs/ammo-plan.md
- from: the ammo talk, 2026-11-27

Spec B2 tops the pirate base's ammo up from nothing, as its fuel is today. Its real supply could be
raiding haulers or the black market, as part of the living economy (pirates, defenders, traffic
and money as one loop).

## S-87 · Operations and factions: going broke and getting bought
- status: parked
- area: World
- plan: docs/lanes-prices-plan.md
- from: the lanes and prices talk, 2026-11-27

*Decided* direction: a privateer system, every actor on its own account. An actor that goes broke
gets bought: a station buys a broke hauler, a station buys another broke station, a planet buys a
station and later auctions it to a new actor. Spec C keeps owners as data that can change hands.
Later factions and operations grow from this; see S-37 (expansion as a sim).

## S-88 · Restore test:fast speed by excluding newer sim-heavy suites
- status: built
- area: Testing
- priority: P2
- effort: S
- risk: Low
- added: 2026-11-29

`npm run test:fast` is documented as ~1.5s for pure-logic suites, but currently runs 42 files (639 tests) in **14.08s** (44.42s worker CPU time). Newer simulation-heavy suites were never added to the `--exclude` glob in `package.json`: `src/fuel.test.ts` (12.1s), `src/ammo.test.ts` (10.5s), `src/tow.test.ts` (6.9s), `src/face-pool.test.ts` (3.6s), and `src/designer/homepair.test.ts` (2.6s). Adding them to the `test:fast` exclude list will restore ~1–2s iteration speed.

Built 2026-11-30: `fuel`, `ammo`, `tow`, `face-pool`, `homepair` and `shipped` left `test:fast` (fuel alone had grown to 36 s). It now takes about 8 s, of which the tests themselves are about one: the rest is vitest starting workers, so the 1.5 s in AGENTS.md was out of reach and now reads 8 s. A reporter, `src/profile/fast-reporter.ts`, names any file over 2 s at the end of each `test:fast` run, so the next sim-heavy suite shows up the first time it slows the list down.

## S-89 · Fix pilot.test.ts 30s timeouts and Vitest worker RPC starvation
- status: idea
- area: Testing
- priority: P1
- effort: S
- risk: Low
- added: 2026-11-29

In a full `npm test` run (56 files, 1,173 tests, 395.56s wall time), `src/pilot.test.ts` timed out at `30000ms` on `drone > still completes trips with reverse` and `drone > still completes trips with strafe`, even though both pass in isolation (`13,020ms` and `16,426ms`). The run also hit an unhandled `[vitest-worker]: Timeout calling "onTaskUpdate"` error. Long synchronous `run(sim, ...)` loops (420s+ of 60Hz ticks; 141 tests across 21 files have custom `>= 1000ms` timeouts) block the worker event loop and starve Vitest RPC heartbeats under full-suite CPU contention. Needs a look at yielding between simulation chunks, shortening the 420s trip horizon where possible, or bumping/splitting the affected tests.

## S-90 · Split multi-hour conservation and parity runs out of npm test
- status: built
- area: Testing
- priority: P2
- effort: M
- risk: Low
- added: 2026-11-29

`npm test` currently takes **395.56s** (~6.6 min wall time, 1,261.20s worker CPU time) rather than ~2.5 min, dominated by a few long-horizon simulation tests: `src/items.test.ts` (**393.7s** across 4 two-game-hour `conservation` tests taking 68s–102s each) and `src/records.test.ts` (**142.6s**, with `sells about as much ore as flown traffic does` taking **126.0s**), followed by `src/sim.test.ts` (104.9s), `src/chart.test.ts` (54.1s), and `src/turnaway.test.ts` (49.8s). Moving or gating the multi-hour conservation and 20-minute parity runs (e.g. to `test:long` or `src/profile/`) would bring `npm test` back toward ~2 minutes without losing the invariant checks.

*Decided* 2026-11-30: the background route. The multi-hour conservation seeds and the long
records parity test leave `npm test` for a `src/profile` script, as `npm run parity` does: it runs
in the background, logs to `docs/parity-log.md` and never gates done. Accepted cost: a change can
break conservation and still count as done until the next background run shows it.

Built 2026-11-30: the four conservation seeds and the flown-versus-records test stay where they are, behind `LONG` (`src/testing.ts`), so `npm test` lists them as skipped. `npm run long` (`src/profile/long.ts`) turns them on, runs just them and adds an entry to `docs/parity-log.md`; its first run took 7 min, all five passing (seeds 50–133 s each, records 236 s). That is about ten minutes of worker time out of every `npm test`.

## S-91 · Agent tooling: long scripts never go through shell quoting
- status: idea
- area: Tooling
- priority: P2
- effort: S
- risk: Low
- added: 2026-11-29

On this Windows machine the agent's Bash tool (Git Bash, `bash -c`) sometimes rejects a long quoted heredoc with "unexpected EOF while looking for matching `''", although quotes inside `<<'EOF'` are plain text. Short heredocs with the same characters (apostrophes, backticks, `${`) pass, so the cause is still unknown: maybe how the tool hands a long multi-line command to bash. Research a structural fix rather than a habit: bisect a failing script to find the trigger, then pick one: a rule in the shared AGENTS block (`~/Desktop/vibeview`) that file contents go through the Write tool and are run by a one-line command, a small edit helper script kept in the repo (`scripts/`), or a hook that flags long heredocs. Done when the cause is known and the chosen fix is in the shared prompts.

## S-92 · Full test run ends on a vitest worker timeout
- status: built
- area: Testing
- priority: P1
- effort: S
- risk: Low
- added: 2026-11-29

`npm test` passes every test (1219 on 2026-11-29) but exits 1 on one unhandled error, `[vitest-worker]: Timeout calling "onTaskUpdate"`, so the full check can't pass as written. It happens on a clean checkout of HEAD too, three runs out of three, near the end of the run after the long conservation tests (seeds 1–4, about a minute each). Likely the busy workers miss vitest's RPC deadline under load. Try, in order: give the slow suites their own pool or fewer threads (`poolOptions`, `maxWorkers` in `vite.config.ts`'s `test` block), raise the RPC timeout if vitest exposes one, or split the slowest tests out to a background check like `npm run parity`. Done when `npm test` exits 0 three runs in a row, without dropping any test from the run.

Built 2026-11-30 (Q-62): it wasn't load. `src/records.test.ts`'s longest test alone, with nothing else running, reproduced the error at 76 s, which showed the worker blocking its own event loop past vitest's 60 s reply deadline; that deadline is birpc's default in the worker and no config reaches it, so neither fewer workers nor a bigger `maxWorkers` would have helped. The fix is at the source: every `run` helper in the test suite hands the worker a turn of the event loop every 300 sim ticks (`breathe`/`breatheNow` in `src/testing.ts`), which is behaviour-neutral for the sim because it reads no wall clock. Three full runs exit 0 with all 1,248 tests; the slowest test fell from 152 s to 99 s and the run from 304 s to about 255 s, since a 30 s timeout that used to eat the drone test is gone too. S-90's split of the multi-hour runs is still the way to bring the suite back to minutes.

Back 2026-12-26, fixed 2026-12-28 (Q-153): `src/bot/bot.test.ts` came later and never yielded. Its 68 tests take about 40 s on a quiet PC and passed 60 s on a busy one, which reproduced the error with that file alone. `src/testSetup.ts`, a setup file for every test file, now gives a turn after each test, so a new suite can't forget it; a single long test still needs `breatheNow` in its loop.

## S-93 · Ammo: Gun 2 consumes too, and each gun holds a box of its own
- status: built
- area: Ships and gear
- effort: M
- from: inbox I-1, playing P-16, 2026-11-29

Gun 2 uses ammo as Gun 1 does. Each gun holds one box itself, so a new ship starts with 1 box in
the gun and 2 in the bay. Why (the user's): with every box in the bay, a full hold of ore means
emptying the ammo first; playing P-16 they found themselves firing the gun just to make room for a
last ore. The gun's own box keeps a ship armed with no ammo taking cells. Open for the spec:
reloading from the bay (when, how long), a dry gun with no box aboard, what the dock refills first,
how it shows, and Q-55's no-ammo-at-the-dock and out-of-view rules with magazines in them.

## S-94 · Pirates and defenders: chase, wear-off, shelter, friendly fire
- status: building
- plan: docs/wanted-plan.md
- area: World

From play on 2026-11-30 (inbox I-17 to I-21):
- Defenders lose interest in pirate-marked traffic more often than not, even close and in front.
- The pirate mark never wears out.
- A pirate flees toward other pirate-marked traffic.
- Pirates sheltering in the station are left alone, which is fine, but then they stay pirates
  forever. Either the mark wears out (they pay a fine), they get killed at some point, or they
  keep flying so they can be killed later.
- Traffic needs friendly fire detection, with a flag in the tab menu to turn it off.

## S-95 · AI thrusters: one drive module over the fitted thrusters
- status: built
- area: Movement and aiming
- queued: Q-99
- plan: docs/drive-plan.md

From play on 2026-11-30 (inbox I-22, I-28, I-37):
- Haulers on a long trip flicker four thrusters the whole way: left, right, reverse and one turn.
- Haulers favour reverse thrusters for long-range moves.
- AI turn thrusters seem stronger than the player's: a slow hauler design turns very quickly under
  the AI.

Probed 2026-12-01 on a shipped-world lane hauler, 420 s flown, records off: main lit 0% of 48,000
moving ticks; tail-first 99% of the time; reverse lit while the ship speeds up on 11,326 ticks; and
6,680 reverse on/off flips, one every ~60 ms. So it is not a bias for reverse — the reverse
thruster is the drive, and the four mains never fire. Turn rate is honest for both: spin gained a
turning tick was 0.00199 rad/s for the AI and 0.01266 for the player against formulas of 0.00114
and 0.01077, each hull's own ratio of its rotate mount's push.

Two causes, both in `src/pilot.ts`. `steer` chooses its way per tick, and "reverse" holds the nose
180° off the need, so the next decision picks reverse again — a positive-feedback trap. And the
cost models (`braking`, `flipSeconds`, `turnTime`, `stoppingSpeed`) use one tuning number per role
with no mount push magnitude, so they cannot tell a hull with four mains (8× one) from the racer
they were written for. Braking is assumed to be on reverse with a 0.3 s flip, never a flip to brake
on the mains — 18,000 units and 91 s for the hauler against 6,200 and 21 s.

Wanted: one drive module over the fitted push set — per-tick mix, a sticky orientation that lines
the strongest push at the need, and the brake choice from distance and closing speed — called by
every pilot. Specced as Q-66 in the designer lane.

## S-96 · Small fixes from play: drop, labels, autopilot, home pin, fuel, right click, decimals
- status: built
- area: Ships and gear
- built: 2026-12-03 (Q-67)

From play on 2026-11-30 (inbox I-23, I-24, I-34, I-35, I-36, I-38, I-39):
- Dropping an item picks it up again right away.
- At some point the 'home' label disappears when zooming in, while it shows zoomed out. Same for
  the field.
- The autopilot bot moves to ore while the asteroid it was firing at still blocks it; it should
  shoot that rock up completely first.
- Pin as home clears the nearest-field indicator; it should keep it (setting a destination on the
  map may still clear it).
- The inventory screen doesn't live-update the fuel tanks while it is open.
- Right click anywhere on the screen should never open the browser's menu: it does nothing or does
  game stuff.
- Floating numbers shown to the player (like the station 'room' in the tooltip) get one digit after
  the point, two at most where really needed.

Built 2026-12-03 (Q-67). A dropped item is put past the ship's scoop reach and left alone for two
seconds. The tutorial arrows' reach is measured at the default zoom, so zooming in doesn't take one
away; the home slot has a manual bit of its own, so pinning home keeps the nearest-field arrow.
The miner shoots up the rock between it and the ore it wants rather than fly through it. Right
click is taken by the document, but for a designer text field. Numbers go through `shown()`: a
tenth after the point, two where one would read as nothing. The ship screen's fuel tanks already
followed the tank: Q-44 had put it in the screen's rebuild key the day before.

## S-97 · Hull designer: scale slider, snap by grid level, add and copy parts, bigger part scale
- status: built
- plan: docs/module-definitions-plan.md
- area: Ships and gear

From play on 2026-11-30 (inbox I-26, I-27, I-32, I-33):
- A slider for the ship's scale, instead of auto scale from the furthest point, which keeps moving
  while you draw.
- Snapping changes with the grid: when the grid goes to a different level, the snap step follows.
- Adding a new part, or copying an existing one (like a new, larger fuel tank), isn't possible yet.
- 4 should not be the largest scale for parts.

The first, second and fourth are built (Q-68, 2026-12-03). The third isn't a designer fix: a part's
set is code, so it is Q-117, a spec of parts as data.

## S-98 · Collision fits the hull's outline
- status: built
- area: World

From play on 2026-11-30 (inbox I-25): larger ships seem to have limited collision; the user's new
hauler collides with less than its drawn hull. Maybe the same racer-sized scale as S-56.

## S-99 · Several cargo bays, and the old hauler's bays
- status: built
- area: Ships and gear

From play on 2026-11-30 (inbox I-29): support for multiple cargo bays on one ship, and for the old
hauler's cargo bays. Touches S-44 (Q-15), which waits on it.

## S-100 · Docking redesign
- status: built
- area: Ships and gear
- plan: docs/docking-plan.md

From play on 2026-11-30 (inbox I-31): a full redesign of the docking system, at least enough to get
the old hauler docking back.

## S-101 · AI designer: strategies, triggers and actions
- status: built
- area: AI
- plan: docs/ai-designer-plan.md

From a talk on 2026-11-30: shape what AI ships do from the designer, modelled on the user's cmangos
playerbots engine. Roles are lists of strategies, strategies are trigger → actions rules with a
relevance; triggers and actions are code, the designer composes them. Traffic first, one rule set
in and out of view, a Mind log behind `?dev`.

## S-102 · Computer rework: CPU, RAM and program packages
- status: built
- area: Programs
- plan: docs/computer-plan.md

From a talk on 2026-11-30: computers have CPU and RAM instead of slots and lean one way (combat or
navigation); programs need either or both; packages like the Targeting suite at a discount, priced
by what you don't own; programs move to their own screen.

## S-103 · Programs switched on in flight
- status: parked
- area: Programs

Parked 2026-11-30 from the computer rework: load more than fits at the dock, and only programs
switched on use CPU and RAM, toggled in flight between phases (chart and autopilot for the trip,
auto-mine at the belt). Would make the computer something to do during downtime.

## S-104 · Landing on moons: the moon is the hole
- status: built
- area: World
- plan: docs/landing-plan.md

From a talk on 2026-11-30: the Moon port goes onto the Moon's surface as a marked landing site;
lane haulers fly down and up under the real pull; the player can land anywhere on the moon (no pad
interactions); a too-fast touch is a knock by speed; ground gets friction. Later bodies become more.

## S-105 · Drone bay: drones as gear that launch from your ship
- status: built
- area: Ships and gear
- queued: Q-87, Q-88
- plan: docs/drone-bay-plan.md

From a talk on 2026-11-30: drones that are gear like guns, launched from a drone bay module, using
the ship's fuel (and ammo for types that shoot); destroyable. First type the collector: catches
loose ore and throws it on a collision course with your ship. Today's bought drones become
"wingman" to the player.

## S-106 · Fly-back drones: carry ore or blocks home to the bay
- status: parked
- area: Ships and gear

Parked 2026-11-30 from the drone bay talk: a drone that carries what it catches back and unloads in
the bay, for what a throw can't do: blocks to your clamp, rare pieces you don't want to risk, ore
picked up at speed. The collector throws instead (docs/drone-bay-plan.md).

## S-111 · Traffic and wingmen launch their bay drones
- status: idea
- area: Ships and gear

From a talk on 2026-12-02. The drone bay plan (S-105, `docs/drone-bay-plan.md`) leaves AI ships out:
after Q-88 a hull can come with drones aboard, but only the player's ship sends them out. Wanted:
traffic and wingmen use theirs too. What it needs (proposal):
- `Sim.launchDrones` goes over traffic as well as the player's ship and the wingmen.
- A rule for when: out while mining, in before leaving or when a pirate is near. Probably one of the
  AI designer's rules.
- A way to get them: the hull's defaults (Q-88, step 6), or the bay and collectors in the buy order;
  for wingmen, a bay and its drones in the goal fit (`docs/wingman-fits-plan.md` leaves them out).
- Out of view: trip records fly no drones, so a miner with drones has to earn the same there as in
  view.

Comes after Q-88.

## S-112 · Lanes as lists of stops, and riding a hauler
- status: built
- area: World
- plan: docs/lane-stops-ride-plan.md

From a talk on 2026-12-02: you dock your ship to a hauler and ride it like a bus, to explore without
the chart or to leave running. Lanes become lists of stops, so a hauler can make a round trip. First
piece of S-113.

## S-113 · The growing starter system: stations, crystals and the laser
- status: built
- plan: docs/starter-system-plan.md
- area: World

The picture from a talk on 2026-12-02. The user's ideas, thought out loud, not decisions, except where
marked. Suggestions from the agent are marked *proposal*. It draws on S-37 (expansion), S-84 (the far
base), S-87 (going broke), S-82 (ore types) and S-83 (power).

- **Two progressions side by side:** the player's rags to riches, and the world building stations as
  you play. Credits must always have something useful to buy, and growth mustn't run away (200
  stations in 50 hours) or feel cheap because the player drives it too early. Later the player may
  take a major part.
- **A living start, then slow growth:** a starter system of perhaps 20 stations, with room for a new
  one about every hour, slow enough to witness one being built. *Proposal:* no timer. Real parts,
  longer hauls, upkeep and good spots running out slow it down, and one building site near the player
  is the cheapest test.
- **A six-station economy round the Planet, the Moon and Planet II:** two stations at each, perhaps 2
  big factory stations with sparse fields further off and 4 small ones with fields close by. Roughly 3
  ores and 9 parts make today's modules and 3 sizes of hull (the player can buy 2). Four stations are
  there today and Planet II has none. *Proposal:* start with about 4 parts. Every stop should be worth
  getting off at, worth seeing, or on the way to one that is.
- **Two far fields with new ore:** red crystals make lasers (a gun with no ammo), blue crystals make
  the tractor. A station is built at one about 10 hours in, or after enough crystals are sold and
  research starts. *Proposal:* by amount sold, not by time; red first, then blue; keep the basic
  tractor as it is and use blue for a better one; the laser needs a cost besides its price.
- **Traffic wanders to distant fields with a low chance** (*decided*), so discovery is a matter of
  time, and the player can be the driving force or not. Watch: a tank covers about 80,000 (S-37's
  note), so wanderers may need bigger ones.
- **Filling in the chart:** riding haulers (S-112) comes first. Later, buying the locations of stations
  and bodies, and a way to find unknown places such as fields: a probe or a scan, not settled.
  *Proposal:* a wanderer who comes home with crystals knows where they came from, so you can buy the
  spot or follow them.

**The system first** (the user, 2026-12-03, after the player bot runs): fix the current system, as the first step.
Iterate on it rather than have the AI designer make a new one like Quill, bring it more in line with the scope
above that the laser builds on, and once it is there run the bot tests (S-118) and see if things break.

To bring to the design session (Q-112):
- **Spawn point `n82`** (done 2026-12-03, the user's call): taken out of `src/designer/world.json`. It made 20
  miners homed at the first station, not defenders: its template's id is "Defneders" but its name is "Traffic" and
  its role `cargo`, which ignores the faction. That is why no big defender spawn showed.
- **The shortages:** what ran out in the user's runs and the bot's is in S-118. Those bot runs had the 20 extra miners,
  so it isn't known how much of it is theirs.
- **Quill's lessons** (`docs/ai-systems/log.md`): a far shop with the items that change how you play made the want; a place
  nobody can find doesn't exist for the player; stations mustn't starve; the trip felt long and empty.
- **Where the laser goes:** its slice 2 puts a crystal field near Planet II and slice 3 an unlock at Planet base. Does Q-105
  wait for this system? Slice 1 (Q-104) doesn't touch the world.

**The first design talk** (Q-112, 2026-12-03). Numbers and where they come from are in `docs/flow-view-plan.md`.
- *Decided:* the 20 extra miners are gone. See the flow before changing prices: the flow view (S-119).
- *Decided:* the hole gives fuel, and other things only if really needed. It takes excess ore, parts, ammo and
  modules, and others pay more than it does, so goods go to them first.
- *Not stuck on* today's prices, recipes or who makes what (the user).
- *Proposal:* a station never pays more for an ingredient than the product brings in, never sells below cost and
  only spends money it has. *Open:* whether a station may refuse your ore.
- *Proposal, on hold:* part A from 5 ore into 4, ammo from 1 part into 4 boxes. In throwaway runs of three game
  hours it cut the stations' debt from about 18,600 to 7,400; the Moon stations still ran dry.
- *Seen in the code:* a station's lost defender is only replaced while a lost miner is waiting too
  (`Sim.spendBaseParts`). Every station with a shop gets 1 racer, 1 floater and 1 defender, one global setting;
  *proposal:* a number per station.

**The price talk** (Q-112, 2026-12-04). First numbers, to adjust after play (the user: "we can always adjust later").
- *Seen:* the stations don't run out of room; they can't sell on. Their price reads only their own stock against a
  target, never whether the product sells or they have the money. Part A costs 20 in ore and is worth 16; an ammo
  box costs a part and is worth 5.
- *Decided:* the hole is the anchor. Every planet and moon buys ore at one price (10) and sells fuel at one price
  (5), as today; every other price follows from them.
- *Decided:* a station's spread from the hole is the cost of the distance. It buys ore at the hole price less the
  carry and sells fuel at the hole price plus it. The carry is set so a hauler's round trip pays its fuel at a
  quarter hold: a Moon station (about 23 fuel a round trip, a 480 bay) is about 1 a unit each way, so ore about 9
  and fuel about 6.
- *Decided:* part A from 1 ore (about 9 in, 16 out). Ammo from 1 part into 4 boxes, worth 5 each (16 in, 20 out).
  Ammo stays a real cost, so the laser's "no ammo" keeps its point.
- *Expected:* a miner keeps about 5.5 of 9 per ore; all ore turns into parts before it goes to the hole, and about
  60% more money enters per ore. A money sink is needed once the system is healthy.
- *Seen in the code:* a recipe makes one of its item; 4 boxes from a part needs an output count in the recipe.
- *Decided:* a station refuses ore rather than pay a price that runs players and miners at a loss without their
  knowing, since auto-sell is on by default. *Decided:* its ore price never drops below the hole price less the
  carry (the hole always takes it from the station), and it refuses, shown before you dock, only with no money or
  no room. Docking at a refusing station keeps the ore in the hold.
- *Decided:* an AI miner whose home refuses tries the next station or waits; it doesn't fly to the hole. Gravity
  makes that trip hard, and for now only haulers make it.
- *Decided:* it goes to the next station only if that station buys and the fuel there and home, at the price it
  would pay, leaves at least half of what the load sells for (a 20-ore hold at about 9: up to about 15 fuel).
  Otherwise it mines its hold full and waits near home until the station buys again.
- *Decided (the user's picture):* miners, haulers and defenders are their own entities with their own money, like
  the player. When one dies its station rebuilds it, and the ship pays, into debt if need be. Defenders differ only
  in that they don't move between stations. A station keeps rebuilding however deep the debt.
- *Decided:* a station keeps giving fuel, ammo and docking to a ship in debt, the player included; a ship in debt
  can't buy from the shop. Miners in debt are a signal to us that something is too hard or needs fixing.
- *Seen in the code:* a rebuild today charges the station's own account to itself (it spends only parts) and the new
  ship starts clean, with no debt. A defender earns into its station's account (`accountOf`). A lost defender is
  only rebuilt while a lost miner is waiting too (`Sim.spendBaseParts`).
- *Seen in the code:* a sale on credit pays the station in full while the buyer goes below zero, so debt makes money.
  *Proposal:* the Flow view shows the total debt, so it shows how much money came in that way.
- *Decided:* spawn points are how NPC ships enter; the default system gets a few by each station (one per role:
  miners, haulers, defenders) rather than ship counts on the station. A ship's home is the station its spawn point
  sits by, and that station rebuilds it. *Proposal (n82):* the spawn point's side wins for defenders and pirates,
  the template's role decides the rest.
- *Decided:* a destroyed NPC ship launches an escape pod that travels to the station, where it becomes the rebuild.
  *Proposal:* to its home station, and the rebuild starts when the pod is in. Today an NPC loss only joins the
  nearest station's `lostTraffic`; nothing travels.
- *Decided (the player's pod, from play):* the camera goes to the pod the moment it appears, no fade. After the
  explosion it flies with at least the racer's acceleration and braking to its station, with proper speed dust
  (today a route timed by the clock, slow and unclear). No ship or landing-pad prompt until it is in (today the
  launch prompt, 10 credits, shows while it is still on its way).
- *Decided:* the laser waits for a slightly bigger system: 6 stations, all round the Planet or its bodies; 3 ores;
  6 parts made from them; and those all turned into products (modules, ammo) before they are sold at the hole. When
  that is stable, crystals and the laser come in as the new element. Laser slice 1 (Q-104) doesn't touch the world;
  slice 2 (Q-105) waits for this system's build.
- *Decided:* real names. Four ores, in order of how common: carbon (the common stuff of every rock), silicon, iron,
  nickel. Where (*proposal*, agreed as a setup): Moon fields carbon with some silicon; Planet carbon, silicon, some
  iron; Planet II carbon, iron, some nickel.
- *Decided:* six parts. Carbon fibre (carbon: hulls, bays, tanks); silicon wafer (silicon: computers, programs);
  steel (iron + carbon: hulls, guns, ammo casings); silicon carbide (silicon + carbon: barrels, nozzles, armour);
  magnet coil (iron + nickel: tractors, clamps); circuit (silicon + nickel: computers, targeting, tractors). No
  product comes from one station.
- *Decided:* account for more to come, not fleshed out now: other systems bring rarer ores (gold, platinum) and
  fantastical ones (red crystals, perhaps ruby; blue crystals), leading to new modules. So an ore, a field's mix of
  ores, a part and its recipe are data; a new ore is a new item and a recipe, never new code.
- *Decided:* the start (the Planet, Planet II and the Moon, six bases) is very comfortable: the player can get rich
  by mining, trading and other jobs, and pirates can pick targets without things breaking. Placement as proposed:
  Moon carbon fibre and silicon carbide (all local); Planet steel and silicon wafer (all local); Planet II magnet
  coil and circuit (silicon brought in). Trade starts with the products.
- *The user's plan, restated:* two of the harder-to-find fields round the main planet hold red and blue crystals and
  become spots for new stations, so the system grows from within. Later the other planets are peopled by stations
  that need supply, then bases on moons and planets for more stability and comfort; the new materials lead to new
  parts, hulls and possibilities.
- *Decided:* each shop makes what it sells, from parts hauled in. A part running short shows as one missing item in
  one shop, not a category gone everywhere.
- *Decided:* recipes by family, about two thirds of the worth in the main part and a third in the second; beginner
  gear never needs Planet II. The table, and how to add materials later, is in `docs/materials-guide.md`.
- *Decided:* the hole pays carbon 10, silicon 14, iron 18, nickel 30. First numbers, to adjust if they look off.

## S-114 · Red crystals and the laser
- status: built
- plan: docs/laser-plan.md
- area: World

First slice of S-113, with S-82 and S-83 behind it; agreed as the next spec on 2026-12-02. One far
field with red crystals, one laser, one station that builds it from crystals it actually holds. Blue
crystals, founded stations and the six-station economy wait.

- **The laser** (the user's rough numbers): a beam, no ammo, about half of Gun 2's damage per second,
  half the range. Its cost besides the price is being slow and short (agreed); power waits for S-83.
- **Today's numbers:** every hit takes 1 from a rock and 4 from a ship. Gun 1 fires 7 a second, Gun 2
  fires 2. Range is about 1,210, and a turret cuts it to a third, about 400. So the laser is about
  1 a second on rocks, with a range of 605, or 200 in a turret if the turret's cut stays.
- **Range in a turret:** 200, the turret's cut stays (*decided* 2026-12-02). Real balancing is too hard
  now; the user will play with it. The mining lab (S-28) gives numbers to compare with.
- **Ore:** it frees ore while it cuts, about as much per rock as Gun 2 (*decided* 2026-12-02).

## S-115 · Second level of the three guns: spray gun, railgun, arc laser
- status: idea
- area: Ships and gear

The user's general ideas, 2026-12-02: a direction, not decisions. Each is a different way to play, not
only a stronger gun. After the laser (S-114).

- **Spray gun** (from Gun 1): a 30 degree cone with auto fire, less damage a shot but a higher damage
  per second, its own cheaper ammo in boxes of 100. It is also the missing half of "spray and swoop"
  in `docs/shopping-trip-test.md`.
- **Railgun** (from Gun 2): charges for at least 3 seconds, longer range, and one shot breaks the
  asteroid and gives the ore you'd normally get. Its own ammo in boxes of 10.
- **Arc laser** (from the laser): sweeps a 90 degree arc for 2 seconds, like a laser in a turret firing
  as it turns, then a 10 second cooldown.

Open:
- Spray gun: does "auto fire" mean holding the button, or firing by itself?
- Railgun: does one shot also break the pieces, down to ore?
- Arc laser: it fires 2 seconds in 12, so it needs about six times the laser's damage, or several rocks
  in the arc, to keep up with it.
- All: a gun already names its ammo item, but rounds per box and damage per hit are one number for
  every gun today.

## S-116 · Why ships run dry with fuel on
- status: idea
- effort: L
- area: Ships and gear

Put off by the user on 2026-12-02 as a heavy task for later. Found while tracing long stays in the
service ring after Q-79. Fuel is off by default, so it only shows with it on. The notes on the two
fixes made on the way are in `docs/fuel-plan.md`, "Added 2026-12-02".

**Measured, shipped world, fuel switched on, player parked by Station:**
- From the warmed start (`src/start.json`): 5 of 24 traffic ships ran dry in about 10 game minutes,
  12 of 23 or 24 in 15, so it seems to build up. The warmed start loads its own saved world: two seeds
  gave the same run, so vary something else for a second sample.
- A cold start misleads: every miner has 0 credits and can't buy fuel. Use the warmed start.

**Not the main cause:**
- Stations out of fuel: with endless stock everywhere, a cold run had 30 dry-outs against 20. Station's
  own stock does drain, though: 200 to 4 in 10 minutes from the warmed start.
- Fields out of range: no pick was beyond the tank in 15 minutes with the new check (98a5beb) off, and
  12 ships ran dry with it and 12 without.
- A bigger reserve alone: `fuelReturn` 5 for 1.5 gave 4 dry ships for 5.

**Leads, none proven to be the main one:**
- Trips already under way when fuel is switched on: four of the first five were on very long ones. That
  is the test's own switch, and anyone's who turns fuel on in a running world. Start the count after
  those have landed, or re-warm a start with fuel on.
- `floaterCopy` has no burn of its own (`Sim.fuelPerLength` gives it the floater's) and burns about
  twice a floater's; one trip burned 4.8 times its estimate. All three in each cold run on seed 3 ran dry.
- Fleeing: one racer burned about 10 fuel in 75 s while making little way.
- The low-fuel line is only the trip home × `fuelReturn`, often 1 to 3 of 20 units, and the estimate
  doesn't count dodging rocks. Ships ran dry thousands of units from home.
- Ships out of view travel on with an empty tank, and are stranded when they come into view.

**To do:** for each ship that runs dry, log its fuel, credits and the station's stock at its last stop,
what it burned since by task, and when it counted itself low. Sort the ships by cause, then propose
fixes, the biggest first. The probe scripts used so far were throwaway and are gone; a kept one
belongs in `src/profile`, run in the background.

**Done by Q-107 (2026-12-10):** the kept probe is `src/profile/dryships.ts`. The main cause was the route
planner, not fuel: places side by side on a planet's orbit were planned in the star's frame, where the
planet outruns a floater, so Planet base's floaters flew an hour-long chase (285k, 74 fuel) to a field 8k
away. Fixed in `Pilot.plan` and `fieldsInReach`; details in `docs/fuel-plan.md`, "Added 2026-12-10".
Left: a record re-checking its fuel mid-leg (Q-134), cruise speed by hull data (Q-135), and trips under
way at the switch, which settle once fuel is on by default and the start is warmed with it.

**Done by Q-134 (2026-12-10):** a record bound out re-weighs its fuel mid-leg and turns for a dock as a flown
ship does. What the probe shows next is supply: ships docked at a station with no fuel in stock, again and again.

## S-118 · Player bot runs as a standing test: supply, logistics, bot behaviour
- status: building
- plan: docs/bot-runs-plan.md
- area: Testing

Specced 2026-12-04, first half: the harness (docs/bot-runs-plan.md), built 2026-12-04 (Q-123, play P-68). Telling the causes apart is Q-124, after Q-121.

The user, 2026-12-03: the bot is a perfect test system. It shows the gaps in logistics, supply and bot
behaviour; what's missing is a proper read of which is which, and how to remedy each. The base works. Runs
take too long to do much in sessions, so they need a way to run periodically and to give up their information.

**What the user saw in their own runs**
- With 20 traffic the main station is cleaned out quickly, and no hauler brings fuel fast enough.
- With that reverted it goes on longer, but eventually things run out.
- Sometimes the bot simply doesn't earn enough to come out positive on fuel and ammo.

**What the headless runs measured** (details in `docs/player-bot-plan.md`, under step 5)
- The home station's ammo went from 28 boxes to 0 in about 10 game minutes, the bot taking 7 rounds of it. Soon
  after, it had no parts A for repairs. Nobody has traced who takes them.
- A game hour took about 35 minutes of real time with four runs side by side.
- Those runs used the committed world: 20 extra miners (spawn point `n82`, in the starting field since `c4f72ed`, now out)
  and the default first racer and floater. The user confirmed the same day that the spawn point was never deleted.
  The runs are to be redone once the system is fixed (Q-112), so read these numbers as a first look.

**To settle in the spec**
- **When it runs:** a scheduled job on this machine, or started by hand and left, on a frozen commit as the other slow
  checks are (`docs/parity-log.md`). How many seeds and hours, and what fits a night.
- **What it records:** per station over time, each stock and who took or brought it; the bot's income against what it
  spends on fuel, ammo and repairs; each stop with its reason.
- **How to tell the causes apart:** supply (the stock isn't there), logistics (it exists, but haulers don't bring it),
  prices (it's there, and the bot can't afford it), or behaviour (the bot could have and didn't). Perhaps the same seed
  with one thing changed: free ammo, no defenders, or a stock that never runs out.
- **How it comes back:** a short report a session can read cheaply, and changes since the last run.
- **Whether a long flight counts as stuck:** 15 minutes without earning ended both sweep runs on the way to a station.
- **Whether Q-109 waits for this:** its before-and-after comparisons would mostly measure shortages.

## S-117 · Player bot: a player that earns, shops and says why
- status: built
- plan: docs/player-bot-plan.md
- area: Testing

From a talk on 2026-12-03: the J bot (`?dev`, `npm run bot`) shows how "a player" would do, progression
included, through player inputs only. It can't sell at a station with a service ring today. Earning loop
built and played; weighted dice for upgrades with each purchase measured built 2026-12-03 (Q-109). Next:
the racer. Later: fleeing, trading, towing, hulls, and the bot in the mining lab (S-28).

## S-107 · Wingman goal fits: shape your wingmen
- status: built
- area: Ships and gear
- plan: docs/wingman-fits-plan.md

From a talk on 2026-11-30 (S-13's drone upgrades): each wingman gets a goal fit, copied from your
own ship (hull, modules, programs), set at a dock and taken at its next dock; it buys toward it with
your money and sells what it replaces; its job follows its parts (clamp + Tow control = tow ship).

## S-119 · Flow view: goods, money and the ore and fuel loop in the game
- status: built
- plan: docs/flow-view-plan.md
- area: World

A dev page with a live diagram of goods and prices, each actor's profit, and a loop test used by the page and the
tests. The user, 2026-12-03: see the flow, and test prices on it to see where the logic breaks. From S-113.

## S-110 · Free-shape stations
- status: built
- area: Ships and gear
- plan: docs/free-shape-stations-plan.md

From a talk on 2026-12-02 after docking step 2: a station frame of any drawn shape (no holes), its
interior fitted inside the outline with automatic throats for mouths and tubes, and stations
colliding by their outline instead of a box.

## S-120 · A money sink for a healthy system
- status: parked
- area: World

From the price talk (Q-112, S-113, 2026-12-04). Part A from 1 ore lets about 60% more money in per ore that reaches
the hole. While the system starves that helps; once it is healthy, money piles up unless something spends it:
repairs, lost ships, upgrades, building projects. Parked until play or the Flow view (S-119) shows money piling up.

## S-121 · Clouds, step 3: many looks, drifting patchy cover, and the chart
- status: built
- area: World
- plan: docs/clouds-plan.md

From the user's play, 2026-12-09: dampening worked as imagined (it matters when low on fuel), but a cloudier area
was missing, with gaps you see through and rocks you keep track of under cover. Each cloud gets a list of looks
(any mix with any effects), a patchy look whose banks drift (look only), and clouds join the chart once seen.

## S-122 · Navigation: places ships go round or keep out of
- status: built
- area: Movement and aiming
- plan: docs/navigation-plan.md

The user, 2026-12-09: a setting on every place for the system designer, through, round or keep out. AI ships and a
second autopilot program go round; clouds by their true ellipse; the chase wins; ships out of view never turn up
inside. Next after it: the autopilot only plots round what the player has charted.

## S-123 · Uncharted: the autopilot knows only the chart, and stations sell charts
- status: built
- area: World
- plan: docs/uncharted-plan.md

The user, 2026-12-09: the autopilot doesn't plan round what isn't charted, but warns at a ? where a known orbit must
have a centre. Stations with the System chart fitted sell what they know (family plus a bubble), priced by the sum of
orbits squared. The first system stays a small learning place; transports take you to stations that know more.

## S-124 · Cloud hazards: micro asteroids, frozen and flammable
- status: built
- area: World
- plan: docs/cloud-hazards-plan.md

The user, 2026-12-09: the first clouds that hurt, now that ships can go round (S-122). Micro asteroids above a safe
speed with streaks that warn, frozen guns and thrusters that misfire and lag, and a ragged burning front a shot can
start. Grit and ice join the looks. Counters are their own specs.

## S-125 · Working look: ships, hauler, stations and rocks that show what they do
- status: built
- plan: docs/working-look-plan.md
- area: World

The user, 2026-12-23, after the vision guide: love the lit look, keep the hulls' own outlines, symmetry by default, and
see things be there with a reason. Cargo pods on the hauler, stations that look like their work, better light on plain rocks.

## S-126 · The home station grows, part by part
- status: building
- plan: docs/station-arm-plan.md
- area: World

The guide's growing station (a core and a berth, then a place to stay, tanks, a refinery, a ring) is "spot on what I'd
love to have" (the user, 2026-12-23). Open: what adds a part, who pays, what it gives, and buying a stake with a say in
the next one. Earlier calls: an upgrade is a part on an outside mount; a bigger frame is built from goods
(`docs/station-frames-plan.md`). Step 6 of `docs/working-look-plan.md` lets the user see it first.

*Decided* 2026-12-24: the starting stations begin as they are, or with an expansion they need already under way; new
stations can start as a core; the first expansion goes where the need is; the player brings what's missing and is paid
for it, with a stake later (S-137); iron stays scarce. Left for after the first one is played: an expansion for home
(*proposal*: a berth for a crew that goes after iron) and a new station that grows from a core.

The user, 2026-12-25: the size difference with the guide's station is the biggest gap, and getting from now to that pulls
them. Queued: see the stages at true size (Q-150), then the first bigger frame (Q-151). *Proposal* for later: a tank spine, a
refinery tower and a ring, each for a need the station has.

*Decided* 2026-12-25, the user's idea: as a station expands so does its interior, into the arms and the ring, so the way to the
shop and to new facilities gets longer and more involved. As always, that is seen and not felt unless you want it: the station
pulls you in and out, for a price. The mouth, tube and berth move outward with the growth. *Proposal:* the beam pulls faster in a
bigger station, so a ride lasts about as long as today, and its price grows with the distance; the service ring stays outside, so
selling ore never needs the trip.

*Decided* 2026-12-28: the first bigger size is a long arm, there so home can send out its own ship for iron. It is built from towed
blocks, only home gets one for now, and pirates can kill the ship, which home then rebuilds from goods. Plan:
`docs/station-arm-plan.md` (Q-154, Q-155); the first expansion's is `docs/station-growth-plan.md`.

## S-127 · What the Marmalade, the Ark and the Lathe do
- status: idea
- area: World

Big ships and aliens from the vision guide. The user, 2026-12-23: they make me wonder what they will do, and inspire some
interesting ways they can be used. Function over form: settle what each does before drawing it again. Aliens should be
strange and do things differently, but once you see it work: "oh, so that's how that works".

## S-128 · Real flames, turn puffs and trails where fuel was burned
- status: built
- plan: docs/real-flames-plan.md
- area: Ships and gear

From the vision guide (`docs/vision-guide.html`, Flight), whose graphics the user called "really spot on". Plumes instead
of the orange triangle, puffs that start and stop a turn, and a ribbon only where fuel was burned, so a coasting ship
leaves none. *Proposal:* smallest test is the drawing alone, behind a switch. Watch busy fields: trails should fade fast.

## S-129 · Trails you can follow, and coasting to hide
- status: idea
- area: World

From the vision guide (Flight, Tools). *Proposal:* a burn's trail cools with age and pirates and hunters can follow it;
engines off leaves nothing. One rule for hunting and hiding, no detection meter. Changes the sim, so it comes after S-128.
Smallest test: trails that last, with one pirate at the end of one.

## S-130 · Coloured skies: every region its own flavour
- status: building
- area: World
- plan: docs/first-colour-plan.md

From the vision guide (Skies). Six palettes, named as jam flavours in our own files. *Proposal:* a new game still opens on
black with white dots, and the first colour is what you find on leaving the home field. Smallest test: one coloured place.
Open: whether the user would miss the black. Clouds (S-121) are already there; this is the sky behind them.
Queued as a spec with the lit look and flames (Q-152): one moment where the plain look gives way.
Built: the Blackcurrant sky and that moment (Q-157 to Q-159). Left: the other five skies, one at a time, once this one is liked.

## S-131 · Scale: a camera that settles, and giants that arrive shadow first
- status: idea
- area: World

From the vision guide (Size). *Proposal:* a bigger ship rests at a wider zoom, and the first undock in one settles slowly.
Something huge is noticed in order: its sound, its shadow over your hull, an edge with windows, then the whole.
Smallest test: a hauler's shadow passing over your ship.

## S-132 · New radio heads that jam in character
- status: idea
- area: Comms

From the vision guide (Radio). The user, 2026-12-23: today's heads are "the best I could get the agent make", "I like your
own one much better", and "animate.. Jam.. personality". One drawing kit; each head looks at who speaks, its mouth moves by
syllable, something loose follows late, and each jams its own way. People stay voices and heads: none are seen in the
world (*decided*). First settle how it fits the face work under way (S-39, S-40, S-70), so there is one set of faces.

## S-133 · Your own assistant on the radio
- status: idea
- area: Comms

The user's idea, 2026-12-23: "perhaps the player can have it's own 'ai assistant' jamming". From the vision guide (Radio),
*proposal:* the face of your ship's computer, a dot in the first ship and a face with a better computer. It mostly nods,
says one dry line when something changed, and knows only what your ship knows, so it never gives away a hiding pirate.
Builds on S-132.

## S-134 · Music the game composes from riffs
- status: idea
- area: Sound

The user, 2026-12-23: "how to make the music.. generate?.. some composing? How does it flow together". The vision guide
(The score) has one to play with: short riffs as data, picked by ear, that the game arranges by place, key and tempo; one
tune, recognisable everywhere. *Proposal:* a bench to keep or bin riffs comes first. Nobody has listened to it for long
yet, and that is the test. Today's tracks (S-66) stay. Place tracks (S-67) and station personalities (S-69) could use it.

## S-135 · The working yard plays along
- status: idea
- area: Sound

From the vision guide (The band). *Proposal:* each job is an instrument, driven by what is really working, so a starving
yard goes quiet before you read why. Never a warning about pirates. Smallest test: refinery and cargo clamps as
percussion on the playing track's own tempo. The full version needs S-134.

## S-136 · Jobs: being a small part of something bigger
- status: idea
- area: World

The user's wish for the vision guide: taking part in a bigger world. The guide (Lives, Loops) has eight, each with its
smallest test, among them a shift on a big ship, a patrol wing, crossing with a fleet and bounty hunting. *Proposal:* a
shift is one clear task that ends with pay and can be left early. It must run fine at half attention, or it fights idle
mining. Open: which one first, and one at a time. The big ships wait for S-127.

## S-137 · A stake in what others run
- status: idea
- area: World

From the vision guide (Lives: Shareholder, Moon works). *Proposal:* own a share of a station and tip what it builds next,
or set the price at the Moon's fuel plant and watch traffic answer. Smallest test: two upgrades offered at one station.
Goes with a station that grows (S-126) and owners that change hands (S-87).

## S-138 · That was mine: goods that remember who handled them
- status: idea
- area: World

From the vision guide (One rock). *Proposal:* a batch keeps the names of the hands it passed through, so a plate on a
station reads back to a rock you broke. Stamp batches, not pieces, and only what passed through your hands or was built in.
Serves pillar 1. Open: what it costs in the sim and the save.

## S-139 · Tools that open places
- status: idea
- area: Ships and gear

From the vision guide (Tools): a new part changes what the known map means, not how big your numbers are. Its examples are
a drive that leaves no trail, an arm to swing on heavy things, a light for thick cloud, and a wreck you enter with your
ship by matching its spin. *Proposal:* pick one place you can't use yet, then the part that opens it.

## S-140 · The story as an album, neighbours and the quiet frequency
- status: idea
- area: World

From the vision guide (Album); spoilers there. Eight steps, each a wider view of the world, with no quest log. Peoples with
their own rhythm and language (see `docs/chatter-faces-plan.md`), and an unseen hand between two of them, after Solar
Winds. All *proposal*; the user hasn't reacted to it yet. Far off: it needs neighbours first (S-127).

## S-141 · Screens and touch: the world is the interface first
- status: idea
- area: Interface

From the vision guide (Screen and media). *Proposal:* flat, bold screens like a record sleeve, with the console font kept to
the dev panel; rare big moments are held, not clicked (undocking, signing); you hear things through your own hull. Buying a
part shows it on your ship first. Smallest test: hold to undock, with the clamps letting go one by one.

## S-142 · Demo reel: play items that show themselves
- status: built
- plan: docs/demo-reel-plan.md
- area: Testing

The user, 2026-12-23: little time to test, so let the bot demo each built thing in the game, with text, pointers and
pass/comment. Live for glances at the PC, recorded for longer watching on the phone. No playing on the phone.

## S-143 · Play items block less
- status: built
- plan: docs/play-gate-plan.md
- area: Testing

The user, 2026-12-23: every item needing a pass before we go on is good for quality and bad for motivation. A vibeview change.

## S-144 · Watch mode: bot routines, a cycling camera, and what it found
- status: built
- plan: docs/watch-mode-plan.md
- area: Testing

The user, 2026-12-23: variation to glance at, a log and small history reel after a run, and findings that flow back to
the agents.

## S-145 · A wall of bots: several full games at once
- status: idea
- area: Testing

The user, 2026-12-23, with a picture of their WoW bots: nine views on one screen, focus on one or cycle. Measured that day,
sim only: one full game with the bot takes 45 % of a thread and four take 152 %, so each game needs a thread of its own,
and drawing has to work there too. After watch mode (S-144) is liked. A wall of small scenes fits already.

## S-146 · More uses for the bot: characters, and while you were away
- status: idea
- area: Testing

*Proposal*, 2026-12-23; the user hasn't reacted yet. Characters: a cautious, a greedy and a wandering bot on the same
seed, compared. While you were away: a bot flies a copy of your save and shows what happened, without touching the save.
