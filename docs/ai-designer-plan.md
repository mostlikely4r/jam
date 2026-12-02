# AI designer plan: strategies, triggers and actions for traffic

Written 2026-11-30, from a talk about a designer for what AI ships do. Steps 1 and 2 built
2026-12-01 (Q-75), ahead of Q-74 on purpose: see **What changed in the build**. Step 3 built
2026-12-02 (Q-76).

## Why

The user wants to shape what AI ships do from the designer, the way hulls, items and programs are
shaped there now. Today every decision is code. Traffic's whole mind is the if-ladder in
`DronePilot.update` (`src/pilot.ts`, around line 1057): flee, deliver parts, mark the load for
home on low hull, low fuel or dry guns, repair, shop, wait for ammo, tow, trade, haul, mine. Its
thresholds are constants (`LOW_HULL = 30`, `SHORT_CREDITS`, `LONG_TRIP`). Changing how traffic
behaves means editing that ladder.

Where the premises come from:

- **The model** is the one the user codes in their day job on cmangos playerbots (their own
  practice, not a guess): a strategy is a list of *trigger → actions with a priority* ("hull below
  50% → move to repair, priority 10"). Reference source, on the user's machine:
  `C:\Games\SPP_Classics_V2\SPP_Server\builds\mangos-classic\src\modules\PlayerBots\playerbot\strategy\Engine.cpp`
  and `strategy/generic/NonCombatStrategy.cpp`. Reading it is optional; this plan says what to
  take.
- **That tuning rules in the designer beats editing the ladder in code**, and that traffic flown by
  rules looks as purposeful as today, is a guess. So the first slice is the smallest version the
  user can tune and watch, and stops there.
- It serves the "alive without you" pillar (`docs/vision.md`): traffic is the most visible life in
  the world.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

**The words**

- **Value:** a named fact about a pilot and its world, read by code: hull %, cargo vs a full load,
  fuel low, guns dry, docked, a threat in view. A value may have **no answer** at a level (a
  threat in view means nothing out of view); a trigger on such a value never fires there.
- **Trigger:** a named test on values, written in code, with at most one number the designer can
  set ("hull below [30] %"). True or false.
- **Action:** a named thing a pilot does, written in code. Either **instant** (buy at the shop:
  done the moment it runs) or a **job** that runs until done or failed ("haul the load home":
  fly, dock, sell). Each action says, in code:
  - `isUseful` (worth doing now) and `isPossible` (can be done now, at this level);
  - its **prerequisites** (actions that must succeed first: selling needs docking) and
    **alternatives** (tried when it's impossible or fails: repair at home, else at the nearest
    base);
  - `stop`, run when a higher rule takes over (a tow lets go of its rock);
  - from step 3, which **levels** it runs at: in view, out of view, or both.
- **Rule:** one trigger (with its number) → one or more actions, each with a **relevance** (the
  priority).
- **Strategy:** a named list of rules, plus **default actions** for when no rule fires (mine).
- **Role:** an ordered list of strategies. A pilot has one role.

**Who writes what**

- **Triggers, actions and values are written in code: the vocabulary. The designer composes them**
  (*decided*, option b). In the designer you add and remove rules, pick a trigger and set its
  number, pick actions and set their relevance, set default actions, make and copy strategies, and
  choose which strategies a role uses and in what order. A new behaviour is a new trigger or action
  in code; nothing existing changes (the framework rule in `AGENTS.md`).
- **Not a behaviour tree** (*decided* in the talk: prerequisites and alternatives give sequences and
  fallbacks without one).

**How a pilot decides** (mine, adapted from playerbots' `Engine::DoNextAction`)

- At each **decision moment** the engine checks the role's rules in order, collects every action
  whose trigger fired, adds the default actions at relevance 0, and tries them from the highest
  relevance down. An action that is not useful or not possible is skipped (logged). One with
  unmet prerequisites pushes them first, a little above its own relevance. One that is impossible
  or fails pushes its alternatives. The first that starts wins.
- **A running job keeps its relevance.** It is only replaced when a fired rule's action has a
  strictly higher relevance; then the job's `stop` runs. A job that ends (done, failed) opens a new
  decision moment. This is the commitment today's `hauling` flag gives by hand: once a ship turns
  for home with its load it goes, until something more urgent comes up.
- **When decisions happen:** in view, the triggers are checked every tick (a dozen cheap tests per
  ship), but only a higher relevance changes anything. Out of view (step 3), at each stop of the
  ship's trip record, as records already decide today.
- **No event triggers in this build.** Being attacked stays what it is today, a value (the pilot is
  reporting an attacker). playerbots' armed external events and its relevance multipliers are left
  out.
- **No states** (combat, non-combat) in this build: traffic doesn't fight. Rules that only make
  sense at a dock use a "docked" trigger.

**Out of view: one rule set** (mine; the user left this call to me)

- The same role drives a ship whether it is flown or a trip record. Each action has an in-view form
  (it flies) and, where it makes sense, an out-of-view form (it sets the record's next leg, as
  `Sim.nextLeg` in `src/sim.ts` does today). An action with no out-of-view form says
  `isPossible = false` there, so the engine skips to the next rule. Values with no answer out of
  view make their triggers silent there.
- There is no per-rule "also out of view" flag and no separate off-screen rule set: the simpler
  off-screen behaviour falls out of what each action and value can do. Under load, decisions only
  wait longer; records still move by the clock.

**Watching it think**

- A **Mind log** behind `?dev` (*the user asked for this in the talk*): for the main target (the
  Targeting program's pick), its role, its running job and relevance, and its last 20 lines, in the
  playerbots style:
  `do: haul (40) [holdFull]`, `try: trade impossible (30)`, `try: shop useless (55)`,
  `stop: mine ← flee (90) [threatSeen]`, `no action`.

## The build

### 1. The engine, and traffic's ladder as rules (*built* 2026-12-01)

- **`src/minds.ts`** (new): the engine, the value, trigger and action registries, loading and
  checking the file, and the per-pilot mind state (role, running job, its relevance, the log).
  The log is a ring of 20 lines per pilot, kept only when `?dev` is on.
- **`src/minds.json`** (new): roles and strategies, shaped like this:

  ```json
  {
    "roles": [{ "id": "traffic", "name": "Traffic", "strategies": ["flee", "deliver", "repair", "supply", "shop", "tow", "haul", "trade", "mine"] }],
    "strategies": [
      { "id": "repair", "name": "Repair", "rules": [
        { "trigger": "hullBelow", "value": 30, "actions": [{ "action": "goHome", "relevance": 60 }] },
        { "trigger": "crippled", "actions": [{ "action": "goHome", "relevance": 60 }] },
        { "trigger": "canRepairHere", "actions": [{ "action": "repair", "relevance": 70 }] }
      ], "defaults": [] }
    ]
  }
  ```

- **Port `DronePilot.update`'s ladder** into triggers and actions, one per branch, with the
  sub-decisions staying in code inside the actions: `chooseField`, `chooseTrade`/`tradePays`,
  `turnsAway`/`turnAwayWeights`, `considerTow`, `chooseBuyer`, `dropLoad`. A starting vocabulary,
  to be checked against the code (the ladder is the truth):

  | Today (`DronePilot.update`) | Trigger | Action | Relevance |
  |---|---|---|---|
  | `watchForPirates` / reporting → `flee` | `threatSeen`, `reporting` | `flee` (lets go of a tow on start) | 90 |
  | `carrying` → `deliver` | `carryingParts` | `deliverParts` | 80 |
  | empty, `canRepair` → hold at dock | `canRepairHere` | `repair` | 70 |
  | hull below `LOW_HULL` or crippled, can afford → `hauling` | `hullBelow` (30), `crippled` | `goHome` | 60 |
  | empty, `atShop` → `shop` | `atShopEmpty` | `shop` (instant) | 55 |
  | `fuelLow`, guns dry out of dock → `hauling` | `fuelLow`, `gunsDry` | `goHome` | 60 |
  | `dryAndIdle` → wait for ammo | `dryAndIdle` | `waitForAmmo` | 50 |
  | `towReady` → `tow` | `towReady` | `tow` | 45 |
  | full load → `hauling` | `holdFull` | `haul` | 40 |
  | empty, not hauling → `chooseField`, `chooseTrade` → `trade` | `emptyAndFree` | `trade` (useful only if a trade pays) | 30 |
  | otherwise → `mine` | (default) | `mine` | 0 |

  `goHome` and `haul` are the same job (take the load to a buyer, as `haul` does today) with a
  different reason; a job started for a low hull isn't dropped when the hull is fixed mid-trip,
  just as `hauling` isn't today. The relevance numbers are my proposal; what counts is that the
  order reproduces today's ladder exactly.
- **One role per kind of `DronePilot`.** `DronePilot` also flies the player's drones and the test
  drones (`addDrone`, and the drone set-up around `src/sim.ts` line 6187). Their differences are the
  `buys` and `flees` fields: these become roles (a role without `flee` doesn't flee; "buy drones"
  and "buy upgrades" are two shop actions). `tuning.trafficFlees` stays a global switch, read inside
  the `threatSeen` trigger. `addTraffic` and `addDrone` set the role.
- **Saves:** the saved pilot (`src/sim.ts` around line 1603 and the restore around 1715) gets
  `role`. A save without it derives the role from `buys` and `flees`. Bump the save version only if
  `src/save.ts` needs it for a new field.
- **Bad data never crashes:** an unknown trigger, action or strategy name in the file is skipped
  with a console warning; a role whose rules and defaults offer nothing possible holds at its dock,
  or heads home if undocked, and logs `no action`.
- **Out of view is unchanged in this step:** records still decide through `Sim.nextLeg` and
  `startRecord`. With the shipped file they match the rules, because the rules reproduce the ladder.
- **The Mind log:** a toggle in the dev panel (Tab, with `?dev`), "Mind log", and an overlay with
  the main target's lines as above.
- **Dev tool, "Hurt target"** in the dev panel: takes 25% of the main target's hull, so a
  repair rule can be tried without starting a fight (shooting traffic makes you wanted).

### 2. The Minds page in the designer (stop here for the user to try) (*built* 2026-12-01, P-40)

- **`src/designer/minds.ts`** (new): a "Minds" page opened from the pause menu's dev entries, next
  to Faces (`openFaces` in `src/main.ts`), and listed in `EDITORS` in `scripts/boundaries.mjs`.
- **Layout:** roles on the left; the picked role's strategies in order (add from the list, remove,
  move up and down); the picked strategy's rules on the right. A rule is a trigger picker (its
  number field when it takes one), then its actions, each an action picker and a relevance field.
  Below the rules, the default actions. Make a new strategy, copy one, delete one (refused while a
  role uses it). Each trigger and action shows its one-line description from code; each action
  shows its prerequisites and alternatives, read-only.
- **Live, then saved,** the way the program editor works in `src/designer/hulls.ts`
  (`PROGRAMS_DRAFT_KEY`, `useProgramsFile`): every edit applies to the running game at once through
  a draft in localStorage (`jam-minds-draft`), and Save posts to a new `/__minds` endpoint that
  writes `src/minds.json` (add it to the list at `vite.config.ts` line 64 and to the watch ignore
  list at line 133). Keys written in a fixed order, so a save of an unchanged file changes nothing.
- **A designer file:** add `src/minds.json` to the "Designer files" line in `AGENTS.md` (outside
  the vibeview markers), so agents treat changes in it as the user's work.
- **Out of view still runs the old decisions** until step 3, so an edit shows only on ships near
  you. Say so on the page, in one line.

*Played for:* tuning traffic in the Minds page, does it read as purposeful, and does the log make
it clear why a ship did what it did?

### 3. Out of view through the same rules (*built* 2026-12-02)

- Each action declares its levels. At each stop, `Sim.startRecord` / `nextLeg` ask the engine with
  the level "out of view" instead of running their own ladder. The legs they build stay as today:
  `dock`, `field` (mining by the clock), `trade`, `tow`, `block`, waiting for ammo. `flee` runs in
  view only; `shop` and `repair` run at a dock stop either way.
- Values with no out-of-view answer (`threatSeen`) return "no answer". Being caught by a pirate out
  of view stays with `recordFighters`' dice, as today.
- `src/farside.ts` gets a line for the engine; `pilot.update`'s `far` note changes from "records
  call the same decisions" to "records ask the same mind".
- The Minds page marks actions that run in view only, and drops step 2's one-line warning.

## How we'll know

- **Before the port** (step 1), a table test in `src/minds.test.ts`: about fifteen situations
  (full hold, hull 20% with ore, hull 20% broke, docked and damaged, fuel low, guns dry and idle,
  pirate in view, carrying parts, tow-ready, trade pays, nothing) and what today's `DronePilot`
  does in each. Written against the old code first, it must still pass after the port.
- Engine tests in `src/minds.test.ts`: highest relevance wins; a running job is not replaced by an
  equal or lower relevance, and is by a higher one (its `stop` runs); not useful and not possible
  are skipped; prerequisites run first; alternatives on impossible and on failure; unknown names
  are skipped with a warning; `no action` holds at the dock.
- The existing suites pass unchanged: `src/pilot.test.ts`, `src/sim.test.ts`, `src/records.test.ts`,
  and the fuel, ammo, tow and turn-away tests.
- Step 2: a file round-trip test (load, save, same text); a sim test where raising `hullBelow` to 90
  sends a traffic miner at 80% hull home.
- Step 3: `src/farside.test.ts` passes with the new line; a records test where a role without the
  `trade` strategy never trades out of view.
- `npm run parity` in the background after steps 1 and 3, compared with the last entry in
  `docs/parity-log.md`. It never gates done.
- `npm test` and `npm run build` pass.

**Try it:** run `npm run dev` and open the game with `?dev`. Pause, open **Minds**, pick
**Traffic → Repair**, and set "hull below" from 30 to 90. Fly to a station's field, target a
traffic miner (left click), press Tab and turn on **Mind log** (in the Traffic group), then **Hurt
target**. The log shows `stop: mine ← goHome (60) [hullBelow]` and the miner turns for its dock
(a miner with nothing aboard and no credits can't pay for a repair, so the rule stays quiet). Set it back to 30, hurt
another: it keeps mining. Then lower **Flee** below **Haul** and watch a laden miner keep hauling
past a pirate.

## What changed in the build

Built 2026-12-01 in `src/minds.ts`, `src/minds.json`, `DronePilot.MIND` in `src/pilot.ts`, the
Minds page `src/designer/minds.ts`, and the Mind log and Hurt target in the dev panel's Traffic group.

- **Built before Q-74,** not after: the user swapped them on 2026-12-01 (the loose-block loop is
  unsettled). Q-74 adds its packing rules on top of these.
- **Relevance numbers** differ from the table so the order is exactly the ladder's: flee 90,
  rescue 85 (the ladder's fuel-call branch, missing from the table), deliverParts 80, repair 70,
  shop 68 (instant), waitForHull 66 (the wingman's hull order, missing from the table),
  waitForAmmo 64, tow 62, goHome 60, haul 40, trade 30, mine 0. A test run of 3 seeds by 240 s
  matched the old ladder's positions, tasks and dice exactly.
- **Instant actions run and the looking goes on** to a job, as shopping did mid-ladder; the first
  job that starts wins.
- **A `hauling` trigger** (in the Haul strategy) keeps a load bound for a buyer once it is: a haul
  that mining running dry, a bought load or a turn-away started, or one interrupted by a flee.
- **A running job also ends once it's no longer useful** (a met prerequisite, a repair done), not
  only when its `done` says so.
- **`report` is its own strategy** (reporting → flee), in every role, so drones and wingmen still
  run home to report an attacker when Flee is taken out.
- **Roles:** `traffic`, `wingman` (the player's drones), `testDrone`, `demo` (the title screen's
  ship). A pilot's role comes from its `buys` and `flees` unless set (`roleFor`); `buys` stays,
  read by the choices inside actions. Saves keep `role`; no version bump.
- **No value registry:** triggers read the pilot directly. A trigger may answer null ("no
  answer"), which never fires, ready for step 3.
- **`hullBelow` is in hull points,** as `LOW_HULL` was, not a share: most hulls have 100.
- **`isHauling`** also says yes when a goHome rule fired but something more urgent ran first, so
  a trip record still starts it home, as the ladder's flag did.
- **The log:** a decision repeated tick after tick logs once; a job replaced logs
  `stop: old ← new (relevance) [trigger]`; prerequisites log `need:`, alternatives `else:`.
  The Try it line is corrected to that.
- **The Minds page** opens from the pause menu, "Minds (dev)", with no key; Esc closes it.

### Step 3, as built

Built 2026-12-02 in `think`'s new `level` (`src/minds.ts`), each action's `far` form in
`DronePilot.MIND` and `DronePilot.decideLeg` (`src/pilot.ts`), and `Sim.recordLeg` (`src/sim.ts`).

- **An action's out-of-view form is `far`,** beside `run`; it sets the record's next leg through
  `Sim.recordLeg` (one leg per action: `deliverParts`, `trade`, `haul`, `tow`, `mine`,
  `waitForAmmo`, `waitForHull`, `repair`, and `hold` for no action). An action without one is
  impossible out of view. The words carry `inViewOnly` (flee, rescue) for the Minds page, and a
  test holds the two together.
- **Triggers get the level:** `threatSeen`, `reporting` and `rescuing` answer null out of view.
- **No running job out of view:** each stop decides afresh (nothing to beat, nothing stopped); the
  pick becomes the job a flown ship carries on with when it comes into view.
- **`startRecord`'s mining check is now `mine`'s far form:** in its working field, not at a dock,
  with room in the hold, it mines on where it is; otherwise it flies to its field. A docked ship
  still becomes a dock stay first, as before.
- **The order is now the rules', not the old far ladder's.** Out of view a trader or a ship
  carrying parts that is hurt or short of fuel now goes home first, and a laden ship with dry guns
  out of a dock turns home, as flown ones already did. These are the differences parity may show.
- **New out of view:** a wingman with a hull on order waits at (or flies to) the workshop's dock;
  a repair still going when its stay ran long keeps it docked; no action holds at a dock or heads
  home. Shopping runs once more at the stop, as one more docked tick would.
- **The Mind log** marks out-of-view lines `far `: `far do: haul (40) [holdFull]`.
- **Tests** are in `src/minds.test.ts` ("out of view, through the same rules"), not
  `src/records.test.ts`: they use its one-racer world. The role without `trade` is one of them.

## Needs first

- **Q-74 (cargo bays, step 3: traffic packs in view)** changes `DronePilot`'s hauling; this plan
  rewrites the same ladder, so it waits until Q-74 is built.
- These exist (checked 2026-11-30): the Targeting program's main target (`src/programs.json`,
  `targeting`), the dev panel on Tab with `?dev` (`src/devtools.test.ts`), the pause menu's dev
  entries (`openFaces` in `src/main.ts`), the designer save endpoints in `vite.config.ts`, the
  program draft pattern in `src/designer/hulls.ts`, trip records (`TripRecord`, `Sim.startRecord`,
  `Sim.nextLeg` in `src/sim.ts`) and `src/farside.ts`.

## Not doing

- A behaviour-tree editor: prerequisites and alternatives cover what it would add.
- A per-rule "also out of view" flag, or a separate out-of-view rule set.
- playerbots' relevance multipliers and armed external events.

## Not in this build

- Other pilots on minds: pirates and defenders (`FighterPilot`), lane haulers (`LanePilot`), the
  player's autopilot (`ClickPilot`). Pirates are next once Q-65 is specced; they bring states
  (fight, travel, docked).
- Scores instead of fixed relevance (utility AI), for choices like where to sell or which field.
  Today's own scoring stays inside the actions.
- Editing prerequisites and alternatives in the designer, and continuers (playerbots' follow-up
  actions).
- Showing a ship's intent in the world (chatter, emotes) from its running job.
- Roles chosen per hull or per spawn point (`docs/ai-hulls-plan.md`'s templates could name a role).
