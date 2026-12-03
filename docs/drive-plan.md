# Drive plan

Written 2026-12-02 for Q-66 (backlog S-95). AI pilots fly any hull by the thrusters actually
fitted to it, through one drive module, instead of arithmetic written for the racer. Step 1 is
*built* (2026-12-02, Q-99); step 2 is *built* (2026-12-03, Q-100).

## Why

From play (2026-11-30, inbox I-22, I-28, I-37): haulers on a long trip flicker four thrusters the
whole way (left, right, reverse and one turn), favour reverse for long moves, and a slow hauler
design seems to turn very quickly under the AI.

**Measured** (2026-12-01, a shipped-world lane hauler, 420 s flown, records off):

- Its main thrusters were lit on **0%** of 48,000 moving ticks. It flew **tail-first 99%** of
  the time. The reverse was lit while the ship sped up on 11,326 ticks, and it flipped on and off
  6,680 times, about once every 60 ms. Reverse wasn't a bias: it was the drive, and the four
  mains never fired.
- Turn rate is honest in the physics. Spin gained per turning tick was 0.00199 rad/s for the AI
  and 0.01266 for the player, against formulas of 0.00114 and 0.01077. The difference is each
  hull's own rotate-mount push (1.75× on the hauler, 1.175× on the floater), which the pilot's
  sums leave out. So the AI reckons with the wrong turn speed, even though the ship turns as its
  hull says.
- The braking sums say 18,000 units and 91 s for the hauler to stop on its reverse, where a flip
  and a burn on its mains would take 6,200 units and 21 s.

**Causes**, all in `src/pilot.ts` (`ShipPilot`):

1. **The reverse trap.** `steer` picks a way per correction (`fastestWay`: direct, nose or
   reverse). Picking "reverse" leaves the nose 180° off the need. The next correction starts
   with the nose already there, so reverse costs no turn and wins again. On a long trip the small
   corrections never let the mains win.
2. **Braking never weighs a flip onto the mains.** `braking` assumes the reverse if one is fitted,
   with a fixed 0.3 s flip (`REVERSE_BRAKE_SECONDS`).
3. **The sums leave out the fitted push.** `turnTo`, `flipSeconds`, `turnTime`, `braking` and
   `stoppingSpeed` use one tuning number per role (`thrust`, `reverseThrust`,
   `rotationThrust`). `moveShip` (`src/sim.ts`) multiplies each role by the summed push of the
   mounts fitted to it (`thrustOf` in `src/fitting.ts`): the hauler's four mains push eight
   times one. `waysAlong` and `fastestWay` already use the fitted push, so the pilot's own sums
   disagree with each other.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

- **One drive module over the fitted thrusters** (mine). A new file, `src/drive.ts`, owns how a
  ship turns a needed velocity change into controls (thrust, strafe, turn). Every pilot calls
  it: drones, traffic, fighters, lane haulers, collectors and the player's own autopilot
  (`ClickPilot`). It reads only what is fitted: `thrustOf(ship)` for each role's summed push
  and turn, `sim.shipResponse(ship)` for weight and engine power, and the tuning per-role
  numbers, multiplied exactly as `moveShip` multiplies them. Any hull the designer makes flies
  without code for that hull.
- **The nose belongs to the work while it has some** (*decided*, 2026-12-02). That's a fixed gun
  aiming, or a tractor cone on its catch. The drive then moves the ship around that nose with
  whatever pushes in a useful direction: strafe, reverse, mains at an angle. With no work, the
  drive owns the nose and lines its strongest push up with the need.
- **Work starts once the target is in reach** (*decided*, 2026-12-02): a little inside the gun's
  or tool's reach, so the turn is done by the time it can fire. It ends once the target is out of
  that reach. The approach, and a run away, belong to the drive.
- **A drawn facing is work too** (mine). A click order's `face`, the facing hold you drew,
  keeps the nose as it does today.
- **The landing site's upright flight stays its own** (mine). `flyUpright` (descent and climb at
  a landing site, `docs/landing-plan.md`) already holds the nose along the site's up and mixes
  main and strafe. It keeps doing that, but asks the drive for its push numbers (it has its own
  `pushes` today), so there's one source.

**How the drive decides** (mine):

- **A trip profile, not per-tick picks.** For a `flyTo` it works out, from distance and closing
  speed, which of two ways it will stop:
  - flip and brake on the mains: the time to turn half a circle at the hull's real turn rate,
    plus the burn at the mains' real push;
  - brake on the reverse now: no turn, at the reverse's real push.

  It picks the shorter stopping distance. `stoppingSpeed` and `stoppingDistance` give the
  numbers for the way it picked, so the speed cap a pilot flies to matches how it will brake.
- **A sticky orientation.** Once it has picked which push to line up with the need (nose
  forward for the mains, tail forward for the reverse), it keeps that pick until a different one
  would be clearly better: the new one beats the kept one by a margin (start at 25%, a guess)
  over the whole remaining correction, the turn included. Small corrections on a long trip are
  then made with what's already lined up plus strafe, not by turning round each time.
- **A per-tick mix.** Each tick, with the nose where it is, it finds the thrust and strafe
  settings whose combined push (the parallelogram of the two axes, at their real fitted sizes)
  lies closest to the need, and fires that. A strafe that also pushes forward counts for what it
  does, as `waysAlong` does now. It never fires a pair against itself.
- **Turn sums use the rotate mounts' real push.** `turnTo`, the flip time and any turn time use
  `rotationThrust × response × thrustOf(ship).turn[role]`, the number `moveShip` applies. A hull
  with weak rotate mounts gets a longer flip, so flipping onto its mains is weighed honestly.
- **What it replaces.** `steer`, `fastestWay`, `waysAlong`, `directWay`, `correctDirectly`,
  `pushWhileTurning`, `braking`, `flipSeconds`, `turnTime`, `stoppingSpeed`,
  `stoppingDistance`, `turnTo`, `flightNose` and `coastNose` fold into the drive, or become thin
  calls to it. `flyTo` and `travel` keep their shape (route, speed cap, along and across the
  heading) and hand the need, the work's nose (or none) and a coasting nose to the drive.

**The three-thruster case** (from the queue entry): the collector drone has one main and two
rotate thrusters, no reverse or strafe. The drive has to fly it as well as today: with nothing
else to push with, every correction is turn-then-burn, and the sticky pick is always "mains".

## What to build

1. **The drive, flying every pilot by its fitted thrusters.** *Built* 2026-12-02 (Q-99); what
   changed from the plan is under **Step 1 as built**.
   - New `src/drive.ts` with the module above: the real per-role pushes and turn rate, the trip
     profile (flip onto the mains, or reverse now), the sticky orientation and the per-tick mix.
   - `ShipPilot` in `src/pilot.ts` calls it from `steer`, `brake` and `flyTo`, and the helpers
     listed under "What it replaces" go into it or call it. The nose rules stay as they are today
     for this step: whatever `flightNose`, `coastNose` and a drawn facing return is passed to the
     drive as the work's nose.
   - `LanePilot.pushes` (used by `flyUpright`) reads the drive's numbers.
   - A probe, `src/profile/drive.ts` (run in the background, logs to `docs/parity-log.md`, never
     gates done): flies a shipped-world lane hauler for 420 s with records off and logs main-lit
     share, tail-first share, reverse lit while speeding up, thruster on/off flips per second, and
     spin gained per turning tick against `rotationThrust × response × turn push`. The same run
     at the commit before this step gives the "before" column.
   - **Stop here for the user to try.** The premises are measured, but whether the result
     *looks* right (a hauler flying nose first, a quiet burn, a flip to brake) is the user's eye.
2. **The work owns the nose once in reach.** *Built* 2026-12-03 (Q-100); what changed from the plan
   is under **Step 2 as built**.
   - `FighterPilot`: `look` (its lead on the target) is the work's nose only while the target is
     inside `shotSpeed × shotLife × 0.9` less a margin for the turn. Outside that, the nose is
     the drive's, for the approach or a run. It fires as today, when lined up and in reach.
   - `DronePilot.attack` (mining) already flies the approach with a free nose and aims only
     within `FIRING_DISTANCE + 150`: check it goes through the drive the same way, and that a
     turret ship (`ship.aim`, nose free) leaves the nose to the drive throughout.
   - `CollectorPilot`: its tractor's work holds the nose only inside `tractorRange`.
   - A click order's drawn facing keeps the nose whenever it is set.

## How we'll know

- **Unit tests** (new `src/drive.test.ts`, on small worlds the test builds itself, per
  `AGENTS.md`: no counts or names from the shipped files):
  - A hull with four mains and one reverse, flown on a long straight trip, flies nose first
    most of the way and brakes by flipping onto its mains (main-lit share well above the reverse
    share; tail-first share under a third).
  - A racer-like hull with a strong reverse and a short hop still brakes on the reverse without
    turning, as now.
  - Chatter: on a long trip, thruster on/off flips stay under one per second averaged.
  - Turn: for a hull whose rotate mounts push 1.75× one, the drive's predicted turn time matches
    the flown one within 10%.
  - The collector (main plus two rotate) still catches ore and comes home.
  - A fighter beyond reach of its target flies with its nose on its heading; inside reach the
    nose leads the target, and it fires.
- **The existing suites pass:** `npm test` (pilot, drone, traffic, landing, fuel suites fly these
  pilots for minutes) and `npm run build`.
- **The probe** (`src/profile/drive.ts`), before and after, logged to `docs/parity-log.md`.
- **Try it:** `npm run dev`, open with `?dev`, find a lane hauler on its way (the chart shows the
  lanes) and follow it. Expect it to fly nose first with its main flames lit, coast quietly, then
  turn round once and brake on its mains before the station. No flicker of four thrusters, and
  no long tail-first run. After step 2, pick a fight with a pirate: it comes in nose on its
  course, swings its nose onto you only once you're about a shot's reach away, and turns away to
  run on its mains when it breaks off.

**Needs first**

- `thrustOf` with summed pushes per role and rotate-mount turn (`src/fitting.ts`): exists.
- `shipResponse` with the main part's `power` (`src/sim.ts`, from the landing engine): exists.
- Lane haulers, fighters, collectors and `ClickPilot` all extend `ShipPilot`: they do.
- The landing fix of 2026-12-02 (`flyUpright` reads speed relative to its carrier, commit
  91d330e): built. The drive must keep that.

**Not doing**

- No per-hull or per-model code ("if hauler"). The fitted thrusters are the only input.
- Not changing the physics in `moveShip` or the tuning numbers: the ship already turns and
  pushes as its hull says. Only the pilot's reckoning changes.

## Step 1 as built

`src/drive.ts` holds the drive; every `ShipPilot` owns one (`pilot.drive`), and `steer`, `turnTo`,
`flipSeconds`, `turnTime`, `stoppingSpeed` and `stoppingDistance` are thin calls to it.
`fastestWay`, `waysAlong`, `directWay`, `correctDirectly`, `pushWhileTurning` and `braking` are
gone. Where it differs from the picture above, and why:

- **Each tick fires the closest push, each control for its own share.** The plan's "parallelogram"
  is taken literally: the thrust and strafe throttles whose push this tick comes closest to the
  need, each clamped to 0–1 on its own. A control that wasn't firing needs 8% of its push to start
  and one that was stops under 1%, so slivers don't flicker.
- **The lined-up push still waits for the nose.** Firing the push being lined up while the nose
  is far off made a main-only hull chase its own need in circles on a short move (the old code's
  reason for its burn window). So the window stays: the lined push fires within 0.12 rad and keeps
  going to 0.6; while the nose comes round, other pushes help only when they lie straight along
  the need.
- **A trip's brake is its own mode.** `flyTo` knows when the speed it can still stop from is what
  holds it back. Then it brakes the way the trip profile worked that speed out for (`brakeWay`),
  whatever size the need started at: a brake that starts as a small correction otherwise picked
  the reverse and kept it while the need grew. It follows the falling speed at part throttle (a
  steady burn at about half throttle, not bursts), coasts through its flip without other pushes
  (the profile counted that coast), and leaves drift across the heading to a correction of its own
  once it passes the tolerance.
- **The profile reads nose first or tail first, not the nose's angle.** Which push faces the motion
  goes by whether the ship flies nose first or tail first (with hysteresis), so a racer moving
  backwards with its reverse still stops on its mains without turning. A cap that moved with
  every turn of the nose turned the need, and the nose with it, round and round at low speed.
- **Smaller pieces.** `flyTo`'s tolerance is never more than half the speed it means to fly at, so
  a slow last stretch (a drone coming into its bay through the dock's drag) still gets flown. A
  click order coasting in to brake keeps turning its nose round instead of letting the spin run. A
  drawn facing holds the nose between burns, as before. The numbers are worked out once a tick.
- **Routing uses the hull's own size.** `routeAround` cleared station corners and rocks by a
  racer's radius. A lane hauler at a station's corner, past the dock face by a racer's measure,
  ran straight at the berth and was held against the corner for good. It now uses
  `hullMaxReach × SHIP_RADIUS`. This is outside the plan; it showed when haulers stopped flying
  tail first.
- **Tests.** `src/drive.test.ts` covers the long trip (nose first, brakes on the mains, under one
  thruster flip a second), the profile, the short reverse hop, the turn prediction (within 10%)
  and the three-thruster hull. The fighter test is step 2's. Two existing tests changed what they
  measure: the blind floater's rock test also checks it ends short of the rock (the bounce happens
  inside a tick), and the tow test judges both flights against the station's corners rather than
  against each other.
- **Probe.** `src/profile/drive.ts`; before and after are in `docs/parity-log.md`.

**Not in this build**

- Out-of-view records (`Sim.recordTraffic`, trip times and `recordFuel*`) aren't re-measured
  here. If haulers get much faster in view, re-run the parity check and adjust the records then.
- Programs or tweaks that choose a pilot's drive style (careful, fuel-saving, fast) belong to the
  AI designer work (`docs/` AI designer plans), not this one.

## Step 2 as built

The work's nose is now the nose, not a suggestion (`Drive.steer`). While a pilot passes one, every
change is made with the pushes that help from where the nose already points, and the nose turns
only onto the work's own aim; a trip's brake waits until the work lets go. That is the picture's
*decided* pillar made concrete, and the step's bullets lean on it: without it the fighter's nose
still swung off its target to line up a push inside the gun's reach. It is the one change here that
the step did not spell out.

- **The fighter.** `fight` sets the gun's lead as the nose only inside `shotSpeed × shotLife × 0.9`
  less the ground it closes while coming round (`closing speed × Drive.turnTime` of the angle to
  the lead). Outside that, `look` is null and the drive has the nose for the approach and the run.
  The old "look where you're going" fallback is gone, since the drive already flies nose first.
- **The collector.** Its tractor's nose became the work's (it was the coasting nose), so the cone
  holds the ore through a correction instead of only between them, and only while the ore is
  inside `tractorRange`. That needed `sim` in `flightNose`, which now takes it.
- **Checked, unchanged.** The mining `attack` already passes its aim as the work's nose only
  inside `FIRING_DISTANCE + 150`, and a turret hull leaves the nose free throughout. A click
  order's drawn facing already wins whenever it is set. The drone, traffic, turret and collector
  suites fly all of these; they pass.
- **Tests.** `src/drive.test.ts`: with a work nose a change astern is made by the reverse without
  turning, and with none the drive turns round and burns its mains. `src/pilot.test.ts`: a
  pirate's nose is the drive's beyond the gun's reach and its lead's inside it, where it fires.
  `src/dronebay.test.ts`: the tractor's nose holds the ore inside `tractorRange` and not beyond.

**Not in this build**

- Out-of-view fighter records (`Sim.recordFighters`) aren't re-measured. The change is in what a
  fighter does with the nose in view; if fights start running long, look there first.
