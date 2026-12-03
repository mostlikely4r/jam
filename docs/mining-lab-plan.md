# Mining lab plan

*2026-12-02. Built 2026-12-03 (Q-103, cheap lane). Backlog S-28.*

## Why

New weapons are coming: the laser (S-114), then a second level of all three guns (S-115). The user's
call is that real balancing is too hard right now: new weapons get rough numbers, and the user plays
with them (*decided*). What can be had is a measurement beside the play: each ship and weapon
variation, flown by the standard AI, timed until its hold is full. "Just 1 ship, equipment,
asteroids" (*decided*).

Where the premises come from:

- The wish is the user's, from the talk on 2026-12-02.
- That the AI's numbers say something useful about a weapon is a **guess**. So the build is the
  smallest version that gives a table, and then it stops for the user to read it.
- The code facts below were read in the source on 2026-12-02, not run.

## The picture

Items marked *decided* are the user's calls. The rest is proposal.

- **A run:** one ship with a chosen fit starts empty in an asteroid field and mines until its hold is
  full (*decided*). It never gets as far as selling.
- **The pilot is the standard traffic AI** (*decided*), unchanged: `DronePilot` in the `traffic` role.
- **Every fit meets the same rocks:** the same small world from the same seed, over several seeds.
- **No one else about:** no pirates, defenders or other traffic.
- **A table, one row per fit:** minutes to a full hold, ore a minute, rounds, fuel, and how runs that
  never filled ended. Ore a minute is the number to compare across hulls, since holds differ in size.
- **In the background, on request.** It logs, and never gates done, like the other `src/profile`
  scripts.
- **Built before the laser,** so today's guns are the baseline and the laser adds a row.

The lab compares fits under the AI. It doesn't say how a weapon feels, or what a player gets out of it.

## The build

One slice, steps 1 and 2. Files: new `src/profile/lab.ts`, `src/profile/lab-run.ts` and
`src/profile/lab.test.ts`, a script line in `package.json`, and `docs/lab-log.md`, which the first run
makes. No game code changes.

### 1. The run (`src/profile/lab.ts`)

Functions only, nothing that runs on import, so the test can use it.

**The world.** `homeSim(seed, …)` from `src/home.ts`: one field of 520 rocks and a station. The station
stays because the pilot needs a home to reckon its fuel by; the run ends before the ship gets there.
Tuning is `DEFAULTS` with `trafficRacers`, `trafficFloaters`, `testDrones`, `pirates` and `defenders` at 0,
`chatter: false`, `trafficRecords: false` (so it is always flown) and `fuel: true`, which is off in
`DEFAULTS`. `src/profile/pack-probe.ts` sets up nearly the same world: copy its shape.

**The ship.** Made with the sim's own private `addTraffic(x, y, model, home)`, reached by a cast the way
`src/profile/ammo-probe.ts` reaches `fireGun`, with `FIRST_BASE` as home. That gives the hull its default
parts, full tanks and ammo boxes, and the pilot its traffic role. Don't use `devChangeHull`: it carries
the old hull's parts over. It starts at the same spot in the field for every fit, at rest against the
field and at least 2,000 from the player's parked ship, because traffic leaves ore near the player
alone (`trafficOreGap`). If a rock is on the spot, use the nearest clear one, found by a fixed search.

**The fit.** Parts go on with `sim.devSet(ship, id, true)`, the turret before the gun, then
`sim.devAmmo(ship)` fills the guns' boxes and the bay. Changing a gun on a ship with several replaces
every one of them. Afterwards, check that the ship really carries the fit asked for: a part that found
no mount makes the fit "can't be fitted", and it is left out of the runs and named under the table.

**The loop.** Each tick: `sim.setView({ x, y, reach: 1500 })` on the ship, so it mines as it does in
view (loose blocks, pauses to pack), then `sim.step()` and `sim.events.length = 0`.

**The end,** whichever comes first:

| End | How it's told |
|---|---|
| full | `sim.oreIn(ship) >= sim.deliveryLoad(ship)`, the pilot's own test (`holdFull`) |
| wrecked | `ship.wrecks` went up |
| out of ammo | `sim.outOfAmmo(ship)` and the pilot is going home (`pilot.isHauling`) |
| low fuel | `pilot.fuelLow(sim)` and it is going home |
| went home | it is going home for another reason, such as a low hull |
| time | the limit, 30 game minutes by default |

Test them in that order. `full` comes first because a full ship goes home too.

**What a run returns:** the end, the seconds, the ore aboard, the hold's size (`deliveryLoad` at the
start), the rounds fired (count `fireGun` calls as `ammo-probe.ts` does), and the fuel burned
(`ship.burnTotal`).

### 2. The fits and the table (`src/profile/lab-run.ts`)

**The fits** are a short readable list at the top of the file, so adding a weapon is adding a line:

- `racer` and `floater`, each with Gun 1 and Gun 2, with and without the turret, and with no tractor,
  `tractor` or `tractorAll`. What a hull can't take is left out by the check in step 1 (the racer has no
  turret mount, for one).
- `floaterCopy`, the big four-turret floater in the user's hull file, as it comes and with Gun 1 in
  every turret.

Hulls are the user's and change: one that is gone is named under the table, and the rest still run.

**The table,** one row per fit, best ore a minute first:

| Column | |
|---|---|
| Fit | hull, gun, turret, tractor |
| Hold | ore to a full hold |
| Filled | runs that filled, out of the seeds |
| Minutes | median minutes to full, over the runs that filled |
| Ore a minute | all ore over all minutes, every run counted |
| Rounds / ore | rounds fired per ore aboard |
| Fuel / ore | fuel burned per ore aboard |
| Other ends | such as "2 low fuel, 1 time" |

A dash where there is nothing to divide by.

**Running it:** `npm run lab`, which is `vite-node src/profile/lab-run.ts [minutes=30] [seeds=4]`, plus
`--only=<text>` for the fits whose name holds that text. It prints the table and appends it to
`docs/lab-log.md` with the date and commit, as `src/profile/drive.ts` does, and how long it took.

**Stop here for the user to try.**

## Built (2026-12-03, Q-103)

As planned: `src/profile/lab.ts` (the run), `src/profile/lab-run.ts` (the fits and the table),
`src/profile/lab.test.ts` (five rules, 1.4 s), `npm run lab`, and `docs/lab-log.md`, made by the first
run. No game code changed. The first full run (30 min at most, seeds 1..4, 80 runs) took 182 s.

What the build settled or found:

- **The hull's own fit is the base,** as `addTraffic` makes it. Neither the racer nor the floater comes
  with a tractor, so "no tractor" is that mount left empty; `floaterCopy` keeps its `tractorAll` (and
  its turrets with Gun 2 in them) as it comes.
- **A gun in every turret is one call a turret.** `devSet` puts a gun on the next turret without one,
  so a fit can name `everyGun` and the run calls it until the count stops growing.
- **The holds are small:** the hulls' own bay gives 7 ore to the racer and the floater, so those runs
  fill in 18–50 s and their ore a minute rests on the opening rush. `floaterCopy`'s is 47.
- **The floaterCopy fits end low on fuel** (2 and 3 low fuel of 4): 47 ore to fill on its one small
  tank. That is the runs saying why they stopped, not a fault to tune away here.
- **No run came near 30 minutes:** the longest (the floaterCopy with a gun in every turret, filled in
  one seed) was 3.5 min, so the time limit is a guard, not a cost.
- **Rounds per ore** spreads the guns as they are meant to: Gun 2 1.6–2.4, Gun 1 3.4–5.6.

## How we'll know

- **Test** (`src/profile/lab.test.ts`, kept under 2 s): the same fit and seed give the same run twice, over
  a short time limit; a short limit ends as `time`; a fit the hull has no mount for comes back as
  can't be fitted; two fits with the same seed start among the same rocks. Use hulls and parts by asking
  the data for one that fits or doesn't, not by a list copied from the user's files.
- **The full check** passes: `npm test`, then `npm run build`.
- **A first full run** in the background, its table in `docs/lab-log.md`. Read it for nonsense before
  handing over: a fit that never fills, or one that fires nothing, is named in the reply with its
  likely cause. Don't change the pilot or the tuning to fix it.
- **Try it:** run `npm run lab -- 30 2 --only=floater`, or open `docs/lab-log.md` for the full table. Expect
  a row per floater fit, best first. Judge: does the order match how those ships feel when you fly them?
  Where it doesn't, is it the AI or the weapon? That tells us whether to lean on the lab for the laser.

## Needs first

Nothing unbuilt. It uses `homeSim`, `addTraffic`, `devSet`, `devAmmo`, `setView` and `deliveryLoad`, all
there on 2026-12-02. Q-100 (drive, step 2) changes how the AI flies while it works, so numbers from
before and after it don't compare: the commit in the log tells them apart.

## Not in this build

- **The laser's row.** It comes with the laser. The pilot works out one gun range for every gun today
  (`ShipPilot.attack` in `src/pilot.ts`, from `shotSpeed × shotLife`) and stands off at 300, so the laser's
  plan has to teach it the laser's reach, 200 in a turret.
- **The second-level guns** (S-115), for the same reason.
- **Income and damage** over whole trips, from S-28's first wording.
- **Fights:** weapons against ships.
- **The player's way of flying.** The bot (`docs/no-player-runs-plan.md`) is the tool for that.

## Not doing

- Balancing weapons by the lab's numbers alone, or a test that fails when a number moves: the user
  plays and decides.
