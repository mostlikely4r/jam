# Designer defaults plan

Written 2026-11-30, from a product talk with the user (queue Q-43, backlog S-75, inbox I-30). Items
marked *decided* are the user's calls; the rest is proposal, open to veto. Nothing here is built
yet.

## Why

There are two gaps between the hull designer and the game, both minor (S-75, from grooming
2026-11-26).

1. **A hull can't come with a gunned turret.** A mount names one default part (`Mount.default` in
   `src/fitting.ts`). A turret brings a gun mount of its own (`turretGunId(mount)`, `turretGun:<mount>`),
   but nothing can say which gun sits on it. So a hull whose gun mount defaults to a turret comes
   with an empty turret.
   From play on 2026-11-30 (I-30): the designer should also preview the turret with its gun in it.
2. **A hull's default programs don't reach the ship when you change hull.**
   - A new ship gets them: `newFitting` adds `hullInfo(model).programs` to its software and loads
     them.
   - Both ways of changing hull go through `Sim.planHull` → `Sim.changeHull` (`src/sim.ts`): buying
     at a station (`buyHull`, and `handOverHull` when a workshop builds it) and the tab menu's
     switch (`devChangeHull`). That path keeps the programs you have loaded, trims them to the new
     computer (`trimPrograms`), and never gives or loads the new hull's defaults.

Premises: both gaps come from the user's own use of the designer and play (S-75, I-30). Nothing here
is a guess about feel, so the build has no stop to try first.

## The picture

**What a default part comes loaded with** (*decided*: one shared field)

- A mount gets **`defaultInside?: PartId[]`** beside `default`: what the default part holds when a
  bare hull comes from the yard. It's one field for every part that holds something:
  - **A turret** holds one gun. `defaultInside: ["gun2"]` on a mount whose `default` is `turret`
    means the turret comes with Gun 2 on its own gun mount.
  - **A drone bay** (`docs/drone-bay-plan.md`, not built yet) holds its drones. That plan's
    `defaultDrones` becomes this field (this plan updates it).
- **The field only counts when it fits** (proposal):
  - It's read only when `default` is set and takes it.
  - For a turret, only the first entry counts, and only if it's a gun (`mountTakes` on the turret's
    gun mount). Anything else is ignored, the way `hullDefaults` already ignores a default that
    doesn't fit.
- **`hullDefaults(model)`** returns the turret's gun as one more entry, keyed by the turret's gun
  mount (`turretGunId(mount.id)` → the gun) (proposal). Every reader then gets it with no change of
  its own:
  - `newFitting` (new ships, the yard's bare hull, a pod's rebuild at `src/sim.ts` around line 9650);
  - `planHull`, both for the new hull's defaults and for the old hull's own gear (`own`);
  - `hullPartsWorth` in `src/pricing.ts`, so a gunned turret's price counts the gun.
  - A gun on a new ship also gets its box of rounds the way any gun does (`docs/gun-box-plan.md`:
    "1 box in each gun"). The turret's gun is a gun mount, so the same code covers it. Check this
    in a test, not by assumption.
- **The hull designer** (`src/designer/hulls.ts`, the mount's default select around line 1090):
  - Under a mount's default part, a second select, **Comes with**, appears only when that default
    can hold something. In this build that's a turret, whose options are the guns that fit its gun
    mount, plus "nothing".
  - Saving writes `defaultInside` into `src/hulls.json` through the designer's Save, like
    `default`. Clearing the default part clears `defaultInside` too.
- **The designer previews the turret with its gun** (*decided*, I-30). The preview builds the ship
  from the hull's defaults, so it shows the gun once `hullDefaults` includes it. If the designer's
  preview draws from its own list of defaults rather than `hullDefaults`, it reads the new field
  the same way.

**A hull's default programs on a hull change** (*decided*: you get them, and they fill free slots)

- **Changing hull gives you its default programs.** On `changeHull`, every program in
  `hullInfo(model).programs` you don't own is added to your software. Programs go with the pilot
  (the fitting plan), so they're yours from then on, as a new game's are.
- **They load into free slots only** (*decided*):
  - First, as today, your loaded programs carry over, trimmed to the new computer.
  - Then the hull's default programs that aren't loaded are installed in the hull's order, while
    the computer has room (`computerSize`, `install` in `src/fitting.ts`).
  - Programs you already ran are never unloaded to make room for a default.
- **Both paths alike** (*decided*): `buyHull` (at once, or when `handOverHull` hands over a built
  hull) and `devChangeHull` both end in `changeHull`, so the rule lives there once.
- **AI ships** that change hull (the wingman plan's hull swap, `docs/wingman-fits-plan.md` step 4)
  go through the same `changeHull`, so they get the same rule.
- When the computer plan (Q-80) turns slots into CPU and RAM, "free slots" means "what still fits".
  Whichever lands second keeps the rule in its own terms.

## The build

One slice.

**1. `defaultInside` and the turret's gun.** *built*

- `Mount.defaultInside` in `src/fitting.ts`.
- `hullDefaults` adds the turret's gun entry.
- The designer's **Comes with** select, saving the field, and the preview with the gun.
- No hull in `src/hulls.json` changes. The user sets it in the designer.

**2. Default programs on a hull change.** *built* In `changeHull`: add the new hull's default programs to
software, then install them into free slots after `trimPrograms`.

**3. The drone bay plan follows.** *built, in the spec's commit.* In `docs/drone-bay-plan.md`,
`defaultDrones` became `defaultInside`.

## How we'll know

- **Unit tests:**
  - `src/fitting.test.ts`:
    - A hull whose gun mount defaults to a turret with `defaultInside: ["gun2"]` gives
      `hullDefaults` a `turretGun:<mount>` entry of `gun2`.
    - A new ship of it has Gun 2 on the turret, with a full box.
    - A `defaultInside` gun on a mount whose default isn't a turret is ignored, and so is a non-gun
      entry on a turret.
  - `src/pricing.test.ts`: that hull's worth includes the gun.
  - `src/hullbuy.test.ts`:
    - Buying a hull whose default programs you don't own adds them to your software and loads
      them into free slots.
    - Programs you had loaded stay loaded. With no free slot, the defaults are owned but not
      loaded.
    - The same through `devChangeHull`, and through a workshop-built hull handed over.
  - The designer: a test in the designer's suites that saving a mount with **Comes with** set
    writes `defaultInside`, and that clearing the default clears it.
- **Existing suites** pass: `fitting`, `hullbuy`, `shop`, `save`, `pricing`, and the designer's.
  Hulls without the field behave as today.
- Full check: `npm test`, then `npm run build`.

**Try it:** `npm run dev`, open the hull designer, pick the floater. On its gun mount, set the
default to Turret mount: a **Comes with** select appears. Pick Gun 2: the preview shows the turret
with the gun in it. Save, start a new game in the floater: you have a turret with Gun 2. Then, in a
game where you fly the racer, open the tab menu and switch to the floater. Its default programs
(click move, click turn) are now yours and loaded in any free slots. The programs you ran before
are still loaded.

## Needs first

- Turrets with their own gun mount (`turretGunId`, built), hull buying and `planHull`/`changeHull`
  (`docs/hull-buying-plan.md`, built), the gun's own box (`docs/gun-box-plan.md`, built). Checked
  2026-11-30.
- Nothing queued is needed first.

## Not in this build

- **Drones in a bay's `defaultInside`**: the drone bay's build (Q-88) fills that in.
- **Defaults for what else a part holds** (a gun's ammo type, a tank's starting fuel): fuel and
  ammo come full by today's rules.
- **CPU and RAM** for "what fits": the computer plan (Q-80).

## What changed from the plan

- **The designer's saves are tested, not its page.** The suite has no DOM (no jsdom in the project),
  so the plan's "a test in the designer's suites" became: the rule that drops what a default no
  longer holds is `pruneDefaultInside` in `src/fitting.ts`, tested in `src/fitting.test.ts`, and
  `src/designer/shipped.test.ts` checks what Save writes (`shipFileNow`) and what the reader keeps
  on the next load. The page itself (the **Comes with** select appearing and clearing) has no test;
  P-29 asks the user to look.
- **The workshop's hand-over is tested in `src/factories.test.ts`**, where the workshop's own tests
  live, not in `src/hullbuy.test.ts`.

## Not doing

- **A turret-only field** (`turretGun`). One shared field covers turrets and drone bays.
- **Defaults replacing your loaded programs** on a hull change. They only fill free slots.
