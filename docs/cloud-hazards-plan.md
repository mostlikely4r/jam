# Cloud hazards plan: micro asteroids, frozen and flammable

Written 2026-12-09. This is the next round of effects after `docs/clouds-plan.md` (steps 1–4) and
`docs/navigation-plan.md`. All three steps are *built* (2026-12-09, 2026-12-10, 2026-12-10).

## Why

Clouds are terrain (*decided*, `docs/clouds-plan.md`): go round, pay the price, or don't go. Steps 1–2
gave the price as dampening, which slows you and costs fuel. The user's play (2026-12-09) found
dampening "exactly as you'd imagine": no big problem for mining, but a real consideration when low
on fuel. Clouds that hurt were held back until ships could go round them. The navigation plan gives
them that, so harmful effects can come now (*decided*).

The user picked three (*decided*):

- **Micro asteroids:** the faster you go, the more damage you take.
- **Frozen:** idle weapons and thrusters go cold, so they respond slowly or misfire.
- **Flammable:** a shot starts a fire that sweeps out and hurts ships in its path.

Where this comes from: the user's wish list and this talk. How each one feels is a **guess**, so each
step is one effect and stops for the user to try.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

**Shared rules**

- Each is a new `CloudEffectKind` next to `dampening` and `nanites`: `"grit"`, `"frozen"` and
  `"flammable"`. An effect's amount at a point is `strength × density × cloudStrength`, stacked across
  clouds and capped at 1, exactly as step 2 does it (`cloudEffects` in `src/clouds.ts`).
  `CloudAmounts` gains the three kinds.
- **Effects and looks stay separate** (*decided*). Two new looks come with this plan (grit and ice),
  but the designer pairs them with effects, or uses them alone.
- **Nobody docked is touched**, as with step 2's effects.
- **Out of view**, each effect gets a line in `src/farside.ts` saying what stands in for it. They're
  given per effect below.
- **Tweaks** go in the "Clouds" tuning group, with each effect's own subheading in the labels.

### Micro asteroids (`grit`)

- **A safe speed** (*decided*): below `gritSpeed`, nothing hits. Above it, hits come at a rate of
  `gritRate × amount × ((speed − gritSpeed) / gritSpeed)²` a second, drawn from the sim's seeded
  random numbers. Speed is the ship's own `vx, vy`, without what its field carries, as dampening reads
  it.
- **Where a hit lands** (mine): on the side the ship is moving toward, at the hull's edge in that
  direction, with a little spread. A ship drifting backwards takes the hits on its engines.
- **What a hit does:** it takes `gritDamage` off the hull and wears the module nearest that spot
  through `damageModule`, as a rock knock does. Starting values (mine): `gritSpeed` 50 (a little
  over half the floater's cruise of 80), `gritRate` 1, `gritDamage` 1.5 (under half a shot, whose
  `shotDamage` is 4).
- **You can see what might happen** (*decided*): see "Streaks" below.
- **AI ships** (mine): an AI ship inside grit, and not chasing, holds its speed to `gritSpeed`. It
  knows the place. A chasing ship doesn't, and pays for it. This also keeps what happens in view and
  out of view close.
- **Out of view:** records ignore grit. Ships out of view aren't chasing, and AI ships in view hold
  the safe speed, so neither side takes damage from it.

**Streaks** (*decided*)

- While a ship is in grit, short grit streaks stream past it on screen. It applies to every flown
  ship on screen, not only the player's.
  - **How many** follows the amount.
  - **How long** each streak is follows the ship's speed against `gritSpeed`. They're short and pale
    when slow, and longer and brighter near the safe speed.
  - **Near misses:** from 80% of `gritSpeed`, a few streaks spark off the hull's edge as near misses.
    These are only a look, so you see the danger before the first real hit.
  - A real hit makes a brighter spark at the spot it lands, as a rock knock does.
- They're drawn in `src/render.ts` round each ship, seeded per ship and frame time, with no sim state.
  There are at most a few dozen per ship.

**The grit look** (*decided*)

- A new look kind, `"grit"`: small, hard specks that glint. They are sharper and fewer than dust, and
  each catches the light now and then with a short glint, seeded per speck and timed by the clock.
  Default colour (mine): a warm grey, `#b8a98f`.
- It goes into the looks list from clouds step 3 like any other look. Its seeded specks follow
  `cloudPuffs`.

### Frozen

- **Each gun and thruster module gets a cold level** from 0 to 1 (`Module.cold`, not saved, as
  `mendTimer` isn't). It applies to the ship's own guns, turrets, main engines and turning thrusters.
- **Inside a frozen cloud**, a module that isn't being used gets colder at `coldRate × amount` a
  second. **Using it warms it** at `warmRate` a second, inside or out. **Outside**, everything thaws at
  `thawRate` a second. Starting values (mine): `coldRate` 0.05 (idle to fully cold in 20 s at full
  amount), `warmRate` 0.5 (two seconds of use from fully cold), and `thawRate` 0.03.
- **Thrusters are slow to work** (*decided*): a thruster delivers `1 − coldThrust × cold` of its
  thrust, with `coldThrust` 0.7. So a cold engine starts at 30% and comes up as it warms. Turning and
  braking feel sluggish after coasting.
- **Guns misfire** (*decided*): each shot from a gun has a chance of `coldMisfire × cold` to fail,
  with `coldMisfire` 0.8. A misfire fires nothing, uses no ammo, and still warms the gun by a quarter.
  The beam laser counts as firing while it's on; a cold one flickers instead of holding, with the same
  chance each tenth of a second.
- **You can see it** (mine): frost creeps over a cold module on the ship's art, with whiteness that
  follows its cold level. A misfire gives a small puff of frost at the muzzle, with no shot.
- **AI ships** aren't told about it. Traffic flying through keeps its engines busy, so mostly its
  guns suffer, and a pirate waiting in a frozen cloud fumbles its first shots.
- **Out of view:** records ignore it. Fights out of view are settled by their measured dice, and
  frozen guns aren't in those.

**The ice look** (*decided*)

- A new look kind, `"ice"`: small, pale crystals, each a tiny six-pointed star, that slowly turn and
  twinkle, seeded per crystal and timed by the clock. They're drawn like dust specks, with a
  different shape. Default colour (mine): `#d8f0ff`.

### Flammable

- **A shot can start a fire** (*decided*): every shot fired inside flammable cloud has a chance of
  `fireChance × amount` to start a fire at the muzzle, with `fireChance` 0.3. That covers every gun
  and turret of every ship, the player's included. The beam laser rolls once a second while it's on.
  A new fire can't start within `fireBand` of a burning front.
- **A fire is a burning front, not a filled area** (*decided*). A ragged ring of flame runs outward
  from where it started:
  - **It's non-uniform** (*decided*): the front's distance from its start is kept in, say, 32
    directions. Each direction advances at `fireSpeed × its own seeded factor` (0.6 to 1.4, varied
    smoothly round the ring), scaled by the flammable amount at the front in that direction. Where
    the amount is 0, that part of the front stops.
  - **Behind the front it's burned out and safe.** Only the band of flame, `fireBand` deep, hurts.
  - **It dies out at about twice the screen's range** (*decided*): `fireReach` from its start, fading
    over the last fifth. Default (mine): twice the half-diagonal of the widest zoom.
  - **It doesn't use up the cloud** (*decided*). Once a fire has blazed through, another can start
    the same way.
- **A ship in the band** takes `fireDamage × the band's heat` a second, as hull and module wear on
  the side facing the fire. That includes the ship that started it. Starting values (mine):
  `fireSpeed` 120 (faster than the floater's cruise, so you outrun it only on full burn),
  `fireBand` 300, `fireDamage` 3.
- **You can escape both ways** (mine): run ahead of the front, or punch through the band to the
  burned-out side for a second or two of damage.
- **AI** (*decided*):
  - **Miners don't choose to mine inside a flammable cloud.** For rock and field picks, flammable cloud
    counts as keep out (`docs/navigation-plan.md`), whatever the place's own setting. The rocks under
    a flammable cloud are left to the player.
  - **Fighters don't hold fire.** A fight in a flammable cloud lights it up, and a pirate can be lured
    in to burn.
  - **The player gets no protection.** Your shots ignite it like anyone's.
- **Fires are sim objects** (`Sim.fires`), cheap and few. They run everywhere, but only flown ships
  are hurt. Out of view nobody fires a gun, so no fire starts there. A fire that is burning when the
  camera leaves runs out on its own. Fires aren't saved: a fire burning at a save is gone on load
  (mine).
- **Drawing:** the front is drawn as a ragged band of flame along its 32 points, with a hot edge and a
  smoky inner side, flickering by time. It's drawn on the front layer, over the ships, under the HUD
  markers. The burned-out inside isn't drawn.

## What to build

### Step 1: micro asteroids, streaks and the grit look — *built* 2026-12-09

- `src/clouds.ts`: `"grit"` in `CloudEffectKind` and in `CloudAmounts`. `"grit"` in the look kinds,
  with its colour and its specks.
- `src/designer/world.ts`, `src/designer/designer.ts`: the new effect and look kinds in the lists and
  in the panel's explanation lines.
- `src/sim.ts`: in the ship step where `inCloud` is read, a grit roll for each flown ship, and a hit
  through `damageModule` plus the hull. The AI speed hold sits in the pilots' speed cap
  (`src/pilot.ts`, where `cruiseSpeed` and `speedCap` are read), skipped while chasing.
- `src/render.ts`: the streaks, the near misses and the grit look.
- `src/tuning.ts`: `gritSpeed`, `gritRate`, `gritDamage`.
- `src/farside.ts`: the line for grit.
- **Dev tool** (`?dev`): a dev panel button **Cloud here** that puts a cloud round the player, with
  a picker for the effect (and later steps' effects) at full strength. It goes when the game
  restarts. It's quicker than flying to one.

**Stop here for the user to try.**

**As built, and where it differs from the above:**

- The roll is `Sim.gritHits`, called from `moveShip` after dampening. No random number is drawn
  below the safe speed, so a ship that keeps slow changes nothing downstream. A hit pushes a
  `grit` event at the spot it lands; the renderer sparks there and the player hears a short tick.
- The spread is about 25 degrees either side of straight along the motion.
- **AI hold** (changed): `flyTo` lets drift across its heading build up to half its speed before
  it corrects, so holding exactly `gritSpeed` along the heading came out at about 1.1 times it.
  In grit an AI ship aims at 0.9 of `gritSpeed` and lets no more than a quarter of it build up
  across, which keeps the total under (`GRIT_HOLD`, `GRIT_DRIFT` in `src/pilot.ts`). It's skipped
  through `knowsGrit()`: a fighter with a target, and the player's own autopilot (`ClickPilot`),
  which isn't an AI ship and flies at the speed it was given.
- The out-of-view line sits on `moveShip` in `src/farside.ts`, where the roll lives.
- **The grit look:** 140 specks (dust has 320), each a small diamond with its own glint beat of
  5 s, glinting for 6% of it as a cross of light. Its glow is drawn at 0.3 of the look's opacity:
  the specks are what you see.
- **Streaks** (`Renderer.drawGritStreaks`): up to 28 at a full cloud, in a ring six ship radii
  across (wider round a big hull), drawn after the ships and under the front cloud layer. Up to 4
  near misses at the safe speed. The grit also drifts its own way at 10 a second, seeded per ship,
  so a ship sitting still sees it go by and the flow turns smoothly as the ship gets going.
- **Cloud here** is in its own "Clouds" section of the dev panel, with a picker over every effect
  kind (dampening and nanites too). It's a 4000-wide still cloud, `Sim.devCloudHere(kind)`.
- The HUD's cloud line shows "Micro asteroids N%, safe under S" while in grit.
- Tests: `src/grit.test.ts` (left out of `test:fast`: it runs the sim), and grit cases in
  `src/clouds.test.ts` and `src/designer/world.test.ts`.

### Step 2: frozen and the ice look — *built* 2026-12-10

- `src/clouds.ts`: `"frozen"`, and the `"ice"` look.
- `src/fitting.ts` (`Module`): `cold`, left out of the save.
- `src/sim.ts`:
  - cooling, warming and thawing each tick for every flown ship's guns and thrusters;
  - thrust scaled where thrust is worked out (`thrustOf` and the drive);
  - the misfire roll where a gun fires;
  - the laser's flicker where it holds its beam.
- `src/render.ts`: frost on the ship art per module, the misfire puff, and the ice look.
- `src/tuning.ts`: `coldRate`, `warmRate`, `thawRate`, `coldThrust`, `coldMisfire`.
- `src/farside.ts`: the line for frozen.
- The **Cloud here** button gains frozen.

**Stop here for the user to try.**

**As built, and where it differs from the above:**

- **The cold step is in `moveShip`** (`Sim.chillShip`), beside dampening and grit, so it covers every
  flown ship: the player's, the traffic's and the bay drones'. No step part of its own, so no new
  line in `src/farside.ts`; the line for it went into `moveShip`'s own note.
- **A dock is warm.** A ship on its pad takes the step with no frozen cloud over it, so what came in
  cold thaws there.
- **Warming splits by how a thing is used.** A thruster is working while its control fired this
  tick, so it warms at `warmRate` a second. A gun is used by its shot, so a shot warms it by
  `warmRate ÷ its shots a second` (`fireGun`), which comes to the same rate held on its trigger; a
  beam that's held warms by the tick (`chillShip`), since it bites several times a second. The
  misfire's quarter (`MISFIRE_WARM` in `src/sim.ts`) is what turns a couple of dry clicks into
  shots: a fumble warms far faster than its shot would.
- **A misfire keeps the gun's own rate.** It returns the wait a shot would, so holding the trigger
  gives a dry click at the gun's rate, not one a tick.
- **The beam's dark spell is held** (`FLICKER_SECONDS` 0.1, `Sim.flickers`): the roll comes each
  tenth of a second and a failed one keeps the beam dark for that tenth. Rolled per tick instead, it
  would strobe faster than anyone can see. On a dark tick neither the beam nor its bite is there.
- **`thrustOf` takes the cold factor** (`thrustOf(ship, coldThrust)`), so one place scales push and
  turn alike, and every caller that doesn't pass it reads the thrusters as warm: `moveShip` and the
  drive pass `tuning.coldThrust`. The drive plans with the weakened push, so a cold ship flies as
  slow as it really is; no pilot was told about the cold itself.
- **`cold` is cleared on load** (`Sim.restore`), so a save made with a cold ship loads warm: the
  field is on `Module`, and a ship's fit is saved whole.
- **Frost** is `drawFrost` in `src/shipArt.ts`, drawn over every outside part in `drawVectorShip` and
  over a turret and its gun in the renderer, seeded by the mount so it stays put frame to frame.
- **The ice look** is 120 crystals, each a six-pointed star turning and twinkling on its own seeded
  beat, drawn like dust specks.
- **HUD and dev tool:** the HUD shows `Frozen N%`; **Cloud here** puts the ice look on a frozen
  cloud.
- Tests: `src/frozen.test.ts` (10, left out of `test:fast`'s exclude list: it runs in under a
  second), and the `frozen` and `ice` cases in `src/clouds.test.ts` and
  `src/designer/world.test.ts`.

### Step 3: flammable — *built* 2026-12-10

- `src/clouds.ts`: `"flammable"`.
- New pure `src/fire.ts`: a fire's start, its seed, its 32 front distances, a step that advances
  them, and the heat at a point. Tested without the sim.
- `src/sim.ts`:
  - `fires`, and the ignition roll where a gun fires and the laser holds;
  - the fire step, and damage to flown ships in a band;
  - the "no new fire within the band of a front" rule.
- `src/pilot.ts`: the miners' picks treat flammable cloud as keep out, through the same check that
  navigation step 1 adds for keep-out places.
- `src/render.ts`: the burning front.
- `src/tuning.ts`: `fireChance`, `fireSpeed`, `fireBand`, `fireReach`, `fireDamage`.
- `src/farside.ts`: the line for fires.
- The **Cloud here** button gains flammable.

**Stop here for the user to try.**

**As built, and where it differs from the above:**

- **`src/fire.ts`** holds a fire as its start, its age, and per ray a speed factor, a front distance and
  a heat. The factors are four slow sine waves round the ring with seeded phases, mapped onto 0.6–1.4,
  so neighbours are alike. A ray's heat is the flammable amount at its front, faded over the last
  fifth of `fireReach`; under 0.03 it goes out **for good**, even if the cloud drifts back. A fire is
  dropped once every ray is out. Its start is fixed in the world: a drifting cloud moves under it.
- **Ignition** is `Sim.ignite`, called after a shot leaves `fireGun` (so a misfire lights nothing)
  and from `burnBeam` once a second per beam (`BEAM_SPARK_SECONDS`, `Sim.beamSparks`), after the
  frozen flicker. Nothing is drawn from the seeded numbers outside flammable cloud. Station guards
  aren't ships and don't ignite.
- **The fire step** is `Sim.burnFires`, right after `moveShots`. It burns the player (unless riding),
  the flown AI ships and nothing docked. A ship in several bands takes the hottest one. Damage is
  `fireDamage × heat × dt` each tick, on the hull and as wear on the module facing the fire's start.
- **Out of view:** `burnFires` runs everywhere (`out: "everywhere"` in `src/farside.ts`): fires are
  cheap, and no record is ever in a band.
- **Miners:** `Sim.keptOutOfMining` is `keptOut` or any flammable amount; `choosable(…, mining)`
  reads it for `pickField`, and the drones' ore and rock picks call it directly. Nobody else treats
  flammable cloud as keep out. The rock pick also had a slip fixed on the way: a kept-out rock
  farther than the nearest kept-out one could be taken as the best; now a kept-out rock is only ever
  the fallback.
- **`fireReach`** is 6000 (the widest zoom is 0.35, so a 1920×1080 screen's half-diagonal is about
  3150 world units there).
- **Drawing:** `Renderer.drawFires`, after the front cloud layer and before the markers. The front is
  broken into four pieces a ray, each licking in and out by the clock; each piece of the band shades
  from flame at the front to clear smoke inside, under a wide orange glow and a thin bright edge. An
  `ignite` event gives a burst of orange sparks and a soft whump.
- **HUD and dev tool:** the HUD shows `Flammable N%`, and `Burning!` while the player is in a band.
  **Cloud here** gains flammable, drawn as a warm gas (`#e6a35c`) until it has a look of its own.
- **Not saved:** `fires` is cleared on `reset` and `restore`.
- Tests: `src/fire.test.ts` (8), `src/flammable.test.ts` (12, under a second, so it stays in
  `test:fast`), and flammable cases in `src/clouds.test.ts` and `src/designer/world.test.ts`.

## How we'll know

- `src/clouds.test.ts`: each new kind adds up across overlapping clouds, is capped at 1, and is 0
  where its cloud doesn't reach.
- `src/designer/world.test.ts`: the new effect kinds and look kinds survive a round trip, and an
  unknown one is dropped.
- Step 1, `src/sim.test.ts` on a small world the test builds:
  - A ship below `gritSpeed` takes no hits over a long stretch.
  - A ship above it takes some, more at a higher speed.
  - A hit lands on the side it's moving toward: a ship moving backwards wears an engine, not the
    nose.
  - An AI ship inside holds `gritSpeed`. A chasing one doesn't.
  - A docked ship takes nothing.
- Step 2:
  - An idle engine in a frozen cloud gets colder, and burning it warms it.
  - A cold engine's thrust is lower by `coldThrust × cold`.
  - A cold gun misfires at about `coldMisfire × cold` over many shots, uses no ammo on a misfire,
    and warms.
  - Outside, everything thaws.
- Step 3, `src/fire.test.ts`:
  - A front advances.
  - Its directions differ.
  - It stops where the amount is 0.
  - It fades out at `fireReach`.
  - The heat is 0 behind the band and ahead of it.
- Step 3, `src/sim.test.ts`:
  - A shot in flammable cloud can start a fire, and one outside never does.
  - A ship in the band loses hull. One behind it doesn't.
  - A miner given a choice skips rocks inside flammable cloud.
  - A second fire can start after the first is out.
- `npm test` and `npm run build` pass after each step.

**Try it, step 1:**

1. `npm run dev` with `?dev`. In the dev panel (Tab), press **Cloud here** with micro asteroids.
2. Drift slowly: short streaks, no hits.
3. Speed up: the streaks lengthen, sparks of near misses show, then hits land on your leading side.
4. Fly backwards through it and watch the engines take the hits.
5. Does the warning come early enough to back off?

**Try it, step 2:**

1. Press **Cloud here** with frozen, and coast for twenty seconds: frost creeps over the modules.
2. Burn: the ship answers sluggishly, then comes up.
3. Fire at a rock: a couple of dry puffs, then shots.

**Try it, step 3:**

1. Press **Cloud here** with flammable, and fire at a rock.
2. A ragged ring of flame runs out from you. Punch through it to the burned-out side, or outrun it.
3. Lure a pirate in and let it shoot.

## Needs first

- **Navigation step 1** (Q-127): AI ships that go round, and the keep-out check the flammable rule for
  miners reuses. Harmful effects wait for it (*decided*, clouds plan step 2).
- **Clouds step 3** (Q-125): the looks list, which the grit and ice looks join.
- Everything else exists: `cloudEffects`, `damageModule`, `refresh`, the drive's thrust, the gun's
  fire path and the laser's beam, `src/farside.ts`, and the dev panel.

## Not doing

- **A filled blaze** (*decided*: a burning front). The inside of a passing fire is safe.
- **Fires that use up the cloud** (*decided*). A cloud can burn again and again.
- **Fighters holding fire in flammable cloud** (*decided*).
- **Hits that come at any speed** (*decided*: there's a safe speed).

## Not in this build

- **Counters** (*decided* as their own specs): shields or armour against grit, heaters against
  frozen, fire suppression. Each has a use outside clouds too.
- **A flammable look** (mine): a warm, oily sheen, if play shows that gas in a warm colour doesn't
  say "this burns".
- **The other wish-list effects:** dense (hiding from sensors), corrosive, electrical storm, current,
  magnetic, target disruption, and rich nebula with a scoop.
- Fires spreading into a neighbouring flammable cloud. Today a front only moves through the
  flammable amount, which already covers overlapping clouds. A gap between clouds stops it.
