# Wanted plan

Written 2026-11-30, from the user's play the same morning (inbox notes I-17 to I-21, backlog
S-94, queue Q-65). Steps 1–3 are built (Q-82, 2026-11-30); steps 4–5 are built too (Q-83,
2026-12-01). What the tests found and what landed differently is under **Built** at the end.

## Why

The station's **wanted** mark (`Ship.wanted` in `src/sim.ts`: a ship reported for firing on
traffic) is meant to make the law visible: someone misbehaves, defenders hunt it down. In play it
does the opposite (all from the user's play, 2026-11-30):

- Defenders lose interest in a wanted ship more often than not, even when it is close and in
  front of them (I-17).
- The mark never wears out (I-18).
- Wanted traffic seems to flee toward other wanted traffic (I-19).
- A wanted ship sheltering in a station is left alone, which is fine, but then it stays wanted
  forever (I-20).
- Traffic needs friendly fire detection, with a switch in the Tab panel to turn it off (I-21).

The causes below are my reading of the code, not measured; step 1 confirms each with a test
before changing anything.

- **Defenders drop the target** (guess): `FighterPilot.chooseTarget` (`src/pilot.ts`) keeps a
  target only while `sees()` holds, and `sees()` is the vision cone (`visionAngle`, 45°). A close
  ship crossing the nose leaves a 45° cone in a moment, and a nose that swings to brake loses it
  too. The defender then searches `lastSeen` and needs `detectSeconds` in the cone to pick it up
  again.
- **Wanted flees wanted** (from the code): `Sim.threatens` says a wanted ship is a danger to
  everyone, other wanted ships included, and says a defender is a danger to nobody. So a wanted
  hauler runs (to the nearest dock) from other wanted haulers, and never from the defender
  chasing it.
- **Many wanted haulers at all** (guess): traffic mining side by side hits each other by
  accident; three hits get a report (`judgeHit`, `trafficPatience`).

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

- **The fine** (*decided*). A wanted ship that docks at a station pays a fine to that station,
  and the mark is gone. Proposal: the fine is a tuning value `wantedFine`, 150 credits, taken
  from `Sim.accountOf(ship)` and paid into the docking base's `account`. It is paid after the
  ship's load is sold at that dock, so a hauler coming in with ore pays from what it just earned.
- **Can't pay** (*decided*): it stays wanted and is turned out after a short wait, so defenders
  can still catch it. Proposal: `wantedShelterSeconds`, 20 s, then it undocks and goes back to
  work. It doesn't run for a dock again (see below) until it can pay; it pays on its next dock
  that it can afford, which is usually the next sale.
- **Wanted traffic runs from defenders** (*decided*), no longer from other wanted ships. Seeing
  a defender, a wanted hauler that can pay runs for the nearest station to pay its fine; caught
  on the way, it's shot down. One that can't pay doesn't run (nowhere would take it).
- **Defenders hold on** (proposal, pending step 1's finding). The cone is for spotting. Once a
  fighter has a target it keeps it while the target is in vision range with a clear line of
  sight (`inView`), even out of the cone, for up to `keepTargetSeconds` (4 s) at a time; the
  timer resets whenever the target is back in the cone. This holds for pirates and defenders
  alike, since the rule is the same: so pirates on the player get a little stickier too.
- **Friendly fire** (*decided*): traffic and drones hold fire while another ship that isn't
  what they're shooting at sits in the line of fire within shot range. Hits that still happen
  are reported as today. A switch in the Tab panel turns it off (proposal: `holdFireForShips`,
  on by default, in the "Traffic" switches next to "Traffic flees from pirates").
- **The player** (proposal): the same fine. Docking wanted, the fine is taken from the
  player's credits and the station says so in chatter ("Fine of 150 paid. You're clear."). If
  the player can't pay, they stay wanted, are not turned out (forcing the player out of a dock
  is too rough), and the fine is taken the moment they can pay while docked, such as right after
  selling. The `WANTED by the station` status in `src/main.ts` stays as it is.

## What to build

1. **Find the causes, with tests that fail today.** *Built* — see **Built** for what each test
   found. In `src/pilot.test.ts` (it has helpers for chases, such as `chased`):
   - A defender with a wanted hauler 400 ahead, crossing its nose at the hauler's cruise speed:
     it keeps the hauler as its target for 15 s, or until the hauler is dead.
   - Two wanted haulers in view of each other, no defender: neither flees.
   - Two haulers mining one rock from either side, so each one's shots pass the other: no hit
     lands on a ship over 60 s.
   Add a dev tool for trying it: a "Mark nearest hauler wanted" button in the Tab dev panel
   (behind `?dev`), backed by `Sim.devMarkWanted()`, which sets `wanted` on the traffic ship
   nearest the player.
   If the defender test passes today, or fails for another reason than the cone (docking, rocks
   blocking sight, the brake flip), fix that reason instead, and write it in this plan's step 2.
2. **Defenders hold on.** *Built.* `FighterPilot.chooseTarget`: keep the target while `wants` holds and
   it is `inView`, out of the cone for at most `keepTargetSeconds` in a row. Add
   `keepTargetSeconds` to `src/tuning.ts` with a slider in the "Pirate and defender" group.
3. **Friendly fire.** *Built.* Where traffic and drones decide to fire (`ShipPilot.attack`, the
   `controls.fire = aimed && inRange && steady` line in `src/pilot.ts`, and any other place a
   traffic or drone pilot sets `controls.fire`): also require that no other live ship lies within
   its radius plus a shot's width of the shot line, from the muzzle out to the far side of the
   rock it aims at (out to shot range if that's shorter). Its own drones and its owner count as
   ships in the way. A turret reads its turret's line (`ship.aim`). Put the line test on `Sim`
   (`lineOfFireClear(ship, from angle, to distance)`) so other pilots can use it later. Behind
   `tuning.holdFireForShips`, in the "Traffic" switches.

   **Stop here for the user to try** (steps 1–3).

4. **The fine.** *Built.* In `src/sim.ts`:
   - `wantedFine` and `wantedShelterSeconds` in `src/tuning.ts`, sliders in the "Traffic" group.
   - When a wanted ship is docked (each tick it is, after its sale for that dock is done): if its
     account holds `wantedFine`, move it to the base's account, clear `wanted`, and put out a
     chatter line (`src/chatter.ts`, next to `reported`: "<name> paid its fine." / for the player
     "Fine of N paid. You're clear."). Else note when it docked.
   - Traffic and drones that have sat docked and wanted, unable to pay, for
     `wantedShelterSeconds` undock and go back to their work (the pilot drops `fleeing` and
     sheltering for that ship). The player is never turned out.
   - A trip record (`TripRecord`, `Sim.nextLeg`) that is wanted pays the same way when a leg
     ends at a dock; one that can't pay just carries on its trip.
   - Saving: `wanted` is already saved; the "docked since" time doesn't need to be (a loaded
     ship starts the wait again).
5. **Wanted runs from defenders.** *Built.* `Sim.threatens(attacker, target)`: a wanted ship is a danger
   to traffic that isn't wanted; a defender is a danger to a wanted ship that can pay the fine.
   The rest of the flee (`DronePilot.watchForPirates` and `flee`) works as it is: it runs to the
   nearest dock, and the dock is where it pays. Update the comments on `threatens` and
   `watchForPirates` to say who fears whom. The first half (a wanted ship is no danger to another
   wanted one) is **built**, with steps 1–3: step 1's second test needed it, and this plan's
   **How we'll know** has all three of step 1's tests passing after step 3. The defender half is
   built with the rest of this step, in Q-83.

## How we'll know

- Step 1's three tests pass after steps 2–3; they fail on today's code (or the step 1 note says
  why not).
- Step 4: a test docks a wanted hauler with 200 credits: after its sale it is not wanted, its
  account is down by `wantedFine`, the base's up by the same. One with 0 credits and no load
  stays wanted and is undocked after `wantedShelterSeconds`. The player docked wanted with
  enough credits is cleared; without, stays docked and wanted, and is cleared right after
  selling enough. A wanted trip record pays at the end of a leg.
- Step 5: a wanted hauler with credits that sees a defender flees to the nearest dock and is
  cleared there; one without credits doesn't flee; a plain hauler still flees a wanted one.
- `holdFireForShips` off restores today's firing (a test with the two haulers lands hits again).
- `npm test` and `npm run build` pass.
- **Try it** (after step 3): start with `?dev`, fly to a busy field near a station and watch a
  while with Tab's traffic readouts on. Haulers mining near each other pause their guns instead
  of hitting each other, so wanted marks (the blinking light) are rare. To see a chase, fly near a
  hauler by the station, press Tab and "Mark nearest hauler wanted": the defender stays on the wanted ship through turns and passes
  instead of wandering off. **Try it** (after step 5): "Fund nearest hauler", then "Mark nearest
  hauler wanted" (same group), and watch it meet the defender: it bolts for the station, docks, the
  radio says it paid its fine, its light goes out and it goes back to work. As the player, get
  wanted and dock with 150 credits: the fine comes off them and the station says you're clear.
  (The first **Try it** was steps 1–3, P-38; this one is Q-83's, P-41.)

## Needs first

- Exists (checked 2026-11-30): `Ship.wanted`, `Sim.judgeHit`, `Sim.reportWanted`,
  `Sim.threatens`, `Sim.accountOf`, base `account`s, `FighterPilot.chooseTarget`/`sees`/
  `inView`, `DronePilot.watchForPirates`/`flee`, `ShipPilot.attack`, the Tab dev panel and the
  tuning switches in `src/tuning.ts`, trip records in `src/sim.ts`.
- Q-75 (AI designer, `docs/ai-designer-plan.md`) rewrites traffic's decision ladder in
  `DronePilot` into rules. If it is built first, step 5's flee and step 4's turn-out go in as
  conditions on its flee rule rather than edits to `watchForPirates`; the `threatens` change is
  the same either way. Neither waits on the other.

## Not doing

- Defenders attacking ships inside a station: sheltering is fine (*decided*); the fine or the
  turn-out ends it.
- A mark that just fades with time, with no fine.

## Not in this build

- The pirates' own mark (`Ship.marked`, set when a ship shoots a pirate) still lasts until death.
- Fines that grow with what the ship did, or bounties paid to whoever kills a wanted ship.
- The player reporting others (`judgeHit` still skips the player as a victim).
- Friendly fire for pirates and defenders.

## Built

2026-11-30, steps 1–3 (Q-82), one build, stopping for the user to try as planned. `npm test` and
`npm run build` pass. Steps 4–5 are Q-83.

**Step 1, what the tests found.** All three failed on the old code before anything changed.

- *The cone drops the target*, as guessed: a defender whose wanted hauler crosses its nose 400
  ahead at cruise speed let go of it 17 times between 1.7 s and 1.9 s, every drop at about 23°
  off the nose (the cone is 45° wide, so 22.5° a side). Nothing else dropped it: it was in range
  and in clear sight the whole time. (`src/pilot.test.ts`, "a defender keeps a wanted hauler that
  crosses its nose" — it only asserts while the hauler is well inside vision range, since at
  cruise speed it outruns the defender out of range after about four seconds.)
- *Wanted flees wanted*, from the code: two wanted haulers 600 apart, no defender, and one was
  `fleeing` within two seconds.
- *Friendly fire* is real but not from opposite sides of a rock: two haulers mining one rock from
  either side landed no hits at all in 60 s, because the gun's own aim gate keeps a shot within
  0.7 of the rock's radius of its middle, so it hits the rock and stops, and a rock with real
  toughness breaks on the first hit and is gathered as pieces. What does land hits is a ship
  *between* the shooter and its rock — which is what a busy field shows: three hits in a row on
  one hauler, with the shooter 20–40 away and the victim nearer the rock than it. The test builds
  that: the shooter 300 from the rock's edge, another hauler on its line 120 in front, 20 s of
  it. 123 hits on the old code, none with `holdFireForShips` on.

**What landed.**

- **Defenders hold on** (`FighterPilot.chooseTarget`): a new `outOfCone` counter, seconds the
  target has been in view but out of the cone, reset whenever it's back in the cone and when the
  target changes; past `keepTargetSeconds` (4, slider in "Pirate and defender") it lets go as
  before. Pirates get the same stickiness, as the plan said they would.
- **Friendly fire** is `Sim.lineOfFireClear(ship, angle, distance)`: false when another live ship
  is within `SHIP_RADIUS + SHOT_WIDTH` of the line, from behind the muzzle out to `distance`.
  `ShipPilot.attack` asks it for `min(distance to the rock's middle + its radius, the gun's
  range)`, along the nose or, for a turret, along the turret's own line, behind
  `tuning.holdFireForShips` (on, a switch in "Traffic"). The line is shared with the pirates'
  own mining (`FighterPilot.mine`), so pirates hold fire at a rock with a ship in the line too;
  what pirates and defenders do in a fight (`FighterPilot.fight`), the player's own guns and the
  auto-mine programs are untouched.
- **Wanted is no danger to wanted**: the first half of step 5's `threatens` change went in here,
  because step 1's second test needs it and this plan's **How we'll know** has all three of
  step 1's tests passing after step 3. The defender half waits for Q-83.
- **The dev tool**: `Sim.devMarkWanted()` marks the traffic ship nearest the player and returns
  the name the radio gives it; the button "Mark nearest hauler wanted" sits in the Tab dev
  panel's "Pirate and defender" group (`?dev`).

2026-12-01, steps 4–5 (Q-83). `npm test` and `npm run build` pass. Steps 1–3 were played first
(P-38 and P-39 came between), so Q-83 built only the two steps the plan left.

**Step 4, what landed.**

- **The fine** is `Sim.payWantedFine`: with a base found for the ship's dock, its `wanted` set, its
  sale there done and `wantedFine` in its account, the money moves from the ship's account to the
  base's, `wanted` comes off and `Chatter.fined` says so in the station's voice ("Fine of N paid.
  You're clear." for the player, "<name> paid its fine." for traffic).
- **"After its sale" is `Sim.soldOutHere`**: nothing aboard that this dock would still buy (a part
  it doesn't trade, or no room for it, counts as sold). So a hauler pays out of what its load just
  earned, and a record's stay sells first and pays at its end (`recordArrived`, both the dock and
  the trade legs).
- **The pass runs before the pilots think** (`Sim.settleWanted`, before `pilot.update` in
  `step`): the fine comes off before the shop can spend it. For a record the same order holds
  inside `dockVisit`.
- **Not saved:** the "docked since" time is a `WeakMap` on the sim, so a loaded ship starts the
  wait again, as the plan asked, and no save field was added.
- **Turned out:** a wanted traffic ship or drone (never the player) still docked with nothing to
  pay for `wantedShelterSeconds` has its pilot stop sheltering (`DronePilot.stopSheltering`), so
  its mind picks its work up again and it flies out. Nothing teleports it: it undocks the way any
  traffic ship does.
- **Sliders:** "Credits a wanted ship pays a dock to be clear" and "Seconds a wanted ship waits in
  a dock for its fine", in the Traffic group.

**Step 5, what landed.** `Sim.threatens`: a wanted ship is a danger to traffic that isn't wanted
(as before), and a defender is a danger to a wanted ship that has the money for its fine
(`Sim.canPayFine`). One that can't pay doesn't run: it stays where it is and the law comes to it.
Defenders' own targeting is untouched, so they still chase a wanted ship with no money. The
comments on `threatens` and `DronePilot.watchForPirates` say who fears whom.

**The dev tool for this slice**: `Sim.devFundHauler()` gives the traffic ship nearest the player
what a fine costs, with the button "Fund nearest hauler" beside "Mark nearest hauler wanted" in the
Tab dev panel's "Pirate and defender" group (`?dev`). Mark then fund a hauler: it runs for the
station and settles up. `settleWanted` has its line in `src/farside.ts` (in view only: a record
settles at the end of a leg that ends at a dock).

**From the plan.** Two lines of it needed saying differently once the tests were written:

- "the base's up by the same" (step 4): the dock buys the load as well as taking the fine, so its
  account is up by the fine *less* the ore it paid for. The test asserts that net, and the ship's
  account down by the fine out of what the sale left.
- The turn-out test sets `wantedShelterSeconds` to 5 s. At the shipped 20 s a shelter with nothing
  in view calms down on its own after 15 s (`FLEE_CALM_SECONDS`) and leaves first, so the 20 s
  would only ever catch a ship kept sheltering by something it can see.
