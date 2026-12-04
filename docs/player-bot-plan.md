# Player bot plan: a player that earns, shops and says why

*2026-12-03. Slice 1 (steps 1–5) built and played 2026-12-03; steps 5a and 5b built and played 2026-12-03; slice 2 (steps 6–8) built 2026-12-03, waiting for the user to read a report; slice 3 (step 9) built 2026-12-04, waiting for the user to watch a racer. Backlog S-117. It replaces how the bot in `src/bot/` decides
(`docs/no-player-runs-plan.md` is the first version).*

## Why

The bot plays the player's own ship: with J in the game (`?dev`), and headless with `npm run bot`. It
was written before the docking rework, and it no longer works in the shipped game. The user's main
purpose for it is to see how "a player" would do, with progression as part of that (*decided*). They
will also let it fly their own save sometimes, as a live tester (*decided*).

Where the premises come from:

- **Measured 2026-12-03**, shipped world, floater, seed 1:
  - Placed near Station with 4 ore and forced to go home, it was beamed to a pad and sat clamped for
    about 5 game minutes with the ore unsold. `Sim.intakeOnly` keeps ore aboard on a pad where the
    station has a service ring, and the bot doesn't know the ring. Station, n83:0, Planet base and
    Ringside have one; the Moon port has none, and `Sim.dockKind` is null there.
  - In a normal run it went home as "full" with 1 ore. For the player, `Sim.cargoSpace` is 0 only while
    nothing can get in through an entry, and otherwise at least 1.
  - The headless run managed about 2 game seconds a real second, with another session busy on the
    machine. `npm run bot` prints only at the end, so a run that is cut off shows nothing.
  - All 27 tests in `src/bot/bot.test.ts` passed throughout.
- **The user's own play, told 2026-12-03:** how they mine and go home in a floater (step 2). The same day
  they called the bot's clicks odd: it shoots a near asteroid, fetches 1 ore, repeats, and clicks behind
  asteroids to reach the ore.
- **Where that came from, read in the history:** "own ore before the next shot" is `docs/bot-mining-plan.md`'s
  wording of a complaint that ore was left behind; the clicks behind rocks are `fetch` aiming 150 or 250
  past the ore, and `clearRun` slipping round a rock. In a logged run of about 9 game minutes it gave 198 moves
  for ore and 247 for rocks, against 16 bursts of fire.
- **Read in the source:** the facts about mounts, programs and the shop below.
- **Guesses:** that weighted dice find combinations worth knowing about, that before/after trips show a
  part's effect, and every number marked *guess*. So slice 1 is the earning loop alone and slice 2 is
  the dice, each with a stop for the user.

## The picture

Items marked *decided* are the user's calls. The rest is my proposal, open to veto.

**A player's hands**

- **Player inputs only** (*decided*): orders, keys, fire, the ship screen, the dock prompt and the shop.
  It may read what a player can see. `BOT_CALLS` and its test keep the surface pinned; each new call is
  added there on purpose.
- **It starts from any save**, mid-flight or docked, with whatever is in the hold.

**A brain like traffic's** (mine)

- **A role in `src/minds.json`,** run by `think` in `src/minds.ts`, with its own triggers and actions.
  It can be tuned on the Minds page, and its choices read as a Mind log.

**Live use** (mine)

- **It says what it's doing on screen:** role, job, the trigger behind it, what it's saving for, and
  the last lines of its log.
- **J gives the ship back at any moment:** orders stopped, trigger released, no turn key held.
- **Stuck** (15 game minutes without earning, buying or more ore aboard): it says why on screen and
  hands back the ship. Headless, the run ends.
- **No end in live use:** a finished journey doesn't stop it. Headless, `--journey` runs end at the goal,
  as today; other runs end at the time limit.

**Progression**

- **It spends credits on upgrades on any save, journey or not** (*decided*). A toggle may come later
  (*decided*).
- **Weighted dice over everything it could buy and use**, thrusters included (mine; the user asked for
  some randomness that is logged, and for surprising combinations to be tried and flagged). What held it
  back tilts the odds. Nothing it can use drops to zero.
- **It may replace working parts** (*decided*), Gun 1 for Gun 2, say. It keeps the old part when there
  is room to store it. It doesn't change hull in this build.
- **A journey comes first where one is switched on;** the dice take over when it's finished or the hull
  has none. On for `npm run bot -- floater` unless `--dice` is given; off for J, with a switch in the dev
  panel.
- **Every purchase is measured** by the trips before and after, and surprises are flagged. A flag is a
  hint, not proof: rocks, prices and pirates change between trips.

## The build

### Slice 1: the earning loop

#### 1. The player's vocabulary

- **`src/minds.ts`:** add `PLAYER_TRIGGERS` and `PLAYER_ACTIONS` beside `TRIGGERS` and `ACTIONS`, and an
  optional `vocabulary: "player"` on a role and on a strategy (missing: traffic's). `cleanFile` and
  `mindsText` must keep it, and a file without it must come out byte for byte as before.
- **`src/minds.json`:** append one role, `player`, and its strategies. Touch nothing already there: it is
  the user's file. Check `git status` first, and if it holds changes that aren't yours, ask.
- **`src/designer/minds.ts`:** list the triggers and actions of the vocabulary the strategy being edited
  belongs to, and only offer a role strategies of its own vocabulary.
- **`src/bot/bot.ts`:** `Bot` gets a `mind: Mind` and `static readonly MIND: Vocabulary<Bot>`. `step(sim)`
  keeps its bookkeeping (wrecks, damage, own ore, breaks, progress), then calls `think`. Today's methods
  become the actions, with `home` behind `sell` and `goToDock`. How it mines and flies out and home is new: step 2.
  Every action is in view only.

Starting rules (relevance is *guess*, and the user's to tune):

| Trigger | Action | Relevance |
|---|---|---|
| `wrecked` (pod, or choosing a hull) | `rebuild` (today's `down`) | 100 |
| `onPad` with work to do there | `useDock`: repair, wait for an order, shop | 80 |
| `onPad` | `leaveDock` | 70 |
| `moduleBroken`, `hullBelow` [30] | `goToService` | 60 |
| `fuelBelow` [30 % of `fuelMax`, only with `tuning.fuel` on], `gunsDry` | `goToService` | 60 |
| `holdFull` | `sell` | 50 |
| `entryClogged` | `clearEntry` | 45 |
| `wantsShop` | `goToDock` | 40 |
| default | `mine` | 0 |

`wantsShop`: an empty hold, nothing of its own still on the beam, and enough credits for what it wants.
In slice 1 the only thing it wants is the journey's next step, when a journey is on.

#### 2. Mining like a player

It follows what the user does by hand. The numbers are *guess*, kept together at the top of the file.

**Picking a target**
- The nearest large asteroid or cluster that doesn't move much: score size and the rocks close by it,
  less distance and drift.
- A medium one when the bay is nearly full (a large one's ore wouldn't fit).
- Small ones are ignored, unless one is right in front and near.

**Going there**
- One double click (`orderMove` with no drift) close in front of it, on the side the ship comes from.
- Nothing slow nearby: a drag that matches the target's drift.
- Once the braking burn is done, or while it ends, it turns by hand and starts shooting. It doesn't stop
  first, and drifting on into the asteroid gently (under `safeImpactSpeed`) is fine: it picks up ore.

**Shooting, then scooping**
- It keeps shooting the rock and its pieces while any is in reach and not flying away too fast. A single
  loose ore doesn't stop it.
- It goes to scoop when nothing there is worth shooting, or the ore lying loose would fill the bay.
- It scoops piles, not pieces: one pass through the most ore, then the next. What drifts off fast is left.
- **Clicks for ore:** the line goes through the ore, and the click never lands on or behind a rock. A click
  order may stop short of its spot, so measure that first. Where ore lies against a rock, a slow move
  straight in that may touch it. At most one order every 3 seconds for the same pile.
- It packs when the entry clogs (step 3), then picks its next target.

**Home**
- Bay full: straight to the station when the way out is clear. Deep in the field, out of the field first,
  by the clearest side, and then to the station.
- A drag towards the station, and once it's in view (`SIGHT`) a double click on the drop spot, the service
  ring. If the way there would hit the station or a rock, first a spot outside that gives a straight path.

**Out again**
- It allows for the station's orbit: it aims for the part of the field the station will be near after a
  usual trip, so the way home stays short. On a map where the station hardly moves this comes to nothing.

**Two orders of work, to compare** (mine). The above is the strategy `sweep`, the default. The old order, each
piece of ore before the next shot, stays as `grab`, with the same new clicks. `npm run bot -- floater 1 1
--style grab` runs it. The user doesn't want a bot that only plays like them, and this measures whether
sweeping really pays better.

#### 3. The hold: clogged or full

- `entryClogged`: `!sim.intakeOpen(ship)` and at least one loose block.
- `clearEntry` does what a left click on your own ship does (`src/main.ts`, the `placeLoose` call): one
  block at most every half second (*guess*), then looks again. A block that won't place is left, and
  it shakes instead: short turns each way for up to 10 seconds (*guess*).
- `holdFull`: the entry is still closed after `clearEntry` has done all it can, or closed with nothing
  loose. It then stays true until some ore has left the ship, so it doesn't flap on the way home.
- Never use `cargoSpace(ship) < 1` as "full".

#### 4. Selling, service and docks

- **`sell` and `goToService`** fly to a service ring: `ringOf(body)` gives its place in the station's
  axes, `onBody` the world's. A click order to its middle, again as the station moves, arriving under
  `tuning.intakeSpeed` (80). Wait in the ring while ore still leaves, and then until `sim.onBeam(ship)`
  is false. For service, also wait while `sim.canRepair(ship)` is true or fuel or rounds are still going up.
- **Which station:** the nearest with a working ring, kept until it's done there. A station with no ring
  is used only when its dock is open to the player (`dockOpenTo`), as today: the pad or zone sells.
- **The station won't take the ore** (nothing leaves for 60 seconds): the next nearest ring, once each.
  None left is stuck, with the reason "no station takes my ore".
- **The Sell ore tweak is off:** it turns it on with `setTweak` and logs it, since the player would too.
- **`goToDock`:** a click on `sim.dockPoint(false, station, ship)`. With the Docking tweak on Ask, it
  answers with `sim.chooseDocking("auto")`; with By hand, it sets Auto and logs that. It gives no orders
  while the beam has the ship.
- **`leaveDock`:** `sim.launch()` from a pad or berth; from a dock zone, the way out it has today
  (`wayOut`). If it's on a pad with ore the pad won't sell, it leaves and goes to the ring.
- **A module the dock can't fix** stays a stall with its reason, as today.
- `BOT_CALLS` grows by the calls above and no others.

#### 5. On screen, and headless

- **`src/main.ts`:** while the bot plays, a panel like the Mind log's shows what "Live use" lists. J off
  calls a new `Bot.release(sim)` that stops orders, fire and turning. On a stall the panel keeps the
  reason until the next J or key press.
- **`toggleBot` no longer needs a journey.** It needs Click to move working (`parts.has("clickMove")`).
  Without it, it says "the bot can't fly this ship without Click to move yet" and leaves the ship alone:
  the racer comes with no programs, and is slice 3.
- **`src/bot/run.ts`:** print events as they happen (inputs only with `--inputs`), and say once a game hour
  how fast it runs.

**Built 2026-12-03 (steps 1–5).** What came out differently:

- **Click orders, measured:** a bare floater, 40 clicks each, at ore 250 to 700 out. A click up to 20 past the
  ore took it every time, in about 28 s. From 90 past on, the ship passes at speed and some 40 wide of the
  line: 16 of 40 at 120, in about 16 s. So a click lands 20 past, and `scoop` is a stop at the ore rather
  than a fast pass.
- **The Sell ore and Docking tweaks** are set with `setCargoTweak`; `setTweak` only does programs.
- **The trigger for work on a pad** is called `workOnPad`.
- **`BOT_CALLS`** also gained `price`, `hullPrice`, `ordersAt` and `turretOff`: the old bot called them, but no
  test had watched it dock.
- **A click on a ring** already goes round the station by itself (`ClickPilot`), so the only spot the bot adds is
  past a rock.
- **The trip out** allows for the station's orbit by at most 60° round the field: further is a way through the rocks.
- **Headless the journey is always on.** `--dice` comes with slice 2.
- **No rounds, or no repair, at a station:** it goes on to the next one, each tried once until one serves it. None
  left, or nothing to pay with, is stuck with that reason. The plan had no rule for it.

**Headless, 2026-12-03** (shipped world, floater, `npm run bot -- floater 1 <seed> --style <style>`). The "again and
again with no stall" check is **not met**:

| Run | Sales | Ended at | Why |
|---|---|---|---|
| sweep, seed 1 | 4 | 0:39 | no rounds at either Station, 15 minutes into the flight to Planet base |
| sweep, seed 2 | 4 | 0:40 | the same |
| grab, seed 1 | 0 | 0:12 | out of ammo, 0 cr |
| grab, seed 2 | 3 | 0:26 | a wreck put it at -1,769 cr, then out of ammo |

- **Measured:** in seed 1 the first station's ammo stock went from 28 boxes to 0 by 10½ game minutes, and the bot
  took 7 rounds of that, a third of a box. By 13½ minutes it couldn't repair a hull point for a ship with 56 cr either: a
  2 cr point needs parts A it didn't have. In seed 2 the ammo was gone by 9½ minutes.
- **Not known:** who takes the ammo (traffic restocks there is my guess), and whether a save that has run for
  hours does the same.
- **The two styles can't be compared yet:** ammo ends every run first, and one grab run earned 794 cr an hour on an
  earlier version of the fixes. A flight of over 15 minutes also counts as stuck, by the plan's own rule.

**Stop here for the user to try.**

### Slice 1, after play (specced 2026-12-03)

**The user's play of slice 1 (P-57), 2026-12-03:**

- A few times ore flew slowly off, and the bot flew to where it had been a few seconds before, or gave a drag and
  cancelled it too soon. The user burns towards such ore by hand, or lets it float away if it's too much trouble.
- Going back to the station takes a lot of fuel. In open space it often corrects its course, because the station
  moves. *Decided*: burn once, and adjust when in sight or closer.
- Many drags to avoid asteroids, "which is cool when it works". The user turns sideways and burns by hand there.

**Read in the source, as the likely causes:**

- `scoop` leads ore by at most `ORE_LEAD` (4 s), and its click ends at rest on a spot that stays put, while a click
  at ore took about 28 s when measured (above). It may give a new order for the same ore every `PILE_SECONDS`
  (3 s), which replaces a drag still being flown.
- `dragHome` points at where the ring is now, and drags again once the ship's motion is 0.12 rad off it.
- **Measured 2026-12-03**, shipped world, floater start: the first station moves about 54 units a second against its
  field's middle, and the bot cruises at 170.

The numbers below are *guess*, kept with the others at the top of `src/bot/bot.ts`.

#### 5a. Ore that drifts (*built* 2026-12-03)

- **Slow ore** (under 8 units a second, `DRIFTING`): as now.
- **Drifting ore:** one drag that meets it. The spot is where the ore will be when the ship gets there, and the
  drawn velocity is the ore's own plus a slow closing speed (`NUDGE_SPEED`) along the line to it, through `drift`.
  Work out the meeting time from the distance and the ship's speed, not a fixed 4 s, and measure it as the
  click orders were.
- **The drag is left alone** until it's flown, or the ore is gone, or its path has changed by more than
  `SAME_PILE` (it was hit, or a tractor has it). `PILE_SECONDS` alone never replaces it.
- **Let go:** ore that can't be met within 20 s, or that drifts off faster than 40, is ignored from the start,
  as the user lets it float away. `CHASE_SECONDS` stays as the backstop.
- The rules about rocks stay: no order ends on or behind one, and ore lying against one gets the slow move.
- `sweep` and `grab` both go through `scoop`, so both get this.

#### 5b. Home on one burn (*built* 2026-12-03)

- **Aim ahead:** the first drag home points at where the ring will be when the ship arrives at `CRUISE_SPEED`,
  from the station's motion against what carries the ship. `fieldAim` reads the station's motion the same way
  (`x - px`); a player sees it on screen.
- **Then coast.** Beyond `SIGHT` (1200) there's no new drag, except when:
  - a rock is ahead (the slip past it stays as it is),
  - it has just left the field or slipped past a rock, and has to head for home again,
  - the coast has died (under half of `CRUISE_SPEED`, as now), or
  - on its present course it would pass the ring by more than `SIGHT`, so it would never see it.
- **Within `SIGHT`:** the double click on the ring, as now, and again only as its spot moves off, as now.
- With the autopilot, the course stays as it is.

#### Checks

- **`src/bot/bot.test.ts`**, on small worlds: ore drifting at 20 is picked up with one order; a drag for ore isn't
  replaced while it's flown; ore drifting off at 60 is left; with a station that moves across its way, the bot
  comes home with one drag before `SIGHT` and sells; a rock on the way still gets a slip past it.
- **Headless, in the background:** `npm run bot -- floater 1 1 --inputs > <log>`, seeds 1 and 2, before and after. Compare
  moves given per trip home, ore picked up and credits an hour, and write them here. Where fuel is on, also the
  fuel used per trip home. The runs end early on ammo (the table above), so compare trips, not hours.
- **Try it:** `npm run dev`, open with `?dev`, start a floater and press **J**. Watch loose ore that drifts off: it either
  goes and gets it on one order, or leaves it. Then watch it go home: one burn, a coast, and the corrections only
  once the station is in sight.

**Built 2026-12-03 (5a–5b).** What came out differently:

- **The drag for drifting ore** starts on the ore itself and has exactly the ore's velocity, with no closing speed and
  no lead: an order's spot moves at the drawn velocity from the click on, so a lead counts twice. Measured, a bare
  floater, 60 pieces 250 to 700 out, drifting 8 to 45: this took 56, in about 13 s; with any closing speed, 25 to 32;
  today's click with 4 s of lead, 8.
- **Why clicks for ore were repeated** (a cause the spec missed): the bot remembered the ore's place in the
  world, but the field moves, so ore that lay still seemed to have moved. It now compares with the order's own
  spot, which the world carries along (`oreOrderStands`).
- **Ore is let go** when it opens faster than 40, or `distance / (60 - opening speed)` is over 20 s.
- **The lead home** stops where the station starts to carry the ship, from halfway to the field's edge or
  its `carry.full`: `leadOn` and `passes` in `src/bot/field.ts`. A lead over the whole way overshot and burned
  more fuel than before. While a drag is still burning, its course is judged by the heading it was given.

**24 paired trips home** (old bot against new, same starts, shipped world, floater, full hold, fuel on, no traffic or
pirates; fuel is what was burned, so the ring's refuelling doesn't count):

| | Drags | Fuel | Seconds | Trips with a hull hit |
|---|---|---|---|---|
| old | 130 | 121 | 1,395 | 8 |
| new | 79 | 90 | 1,156 | 9 |

One old trip (34 fuel, 390 s) makes up much of that: without it, fuel is 86 against 76. Most of the drags left are
out of the field and round its rocks, which 5b doesn't change. The hull hits are there too.

**Hour runs** (`npm run bot -- floater 1 <seed> --inputs`, shipped world, fuel off; one run each, and the bot's world
differs from run to run once it flies differently, so this is a hint and not proof):

| Run | Ended | Sales | Drags home | Ore picked up / freed | Credits an hour | Hull lost |
|---|---|---|---|---|---|---|
| before, seed 1 | 0:42, 15 minutes without earning | 6 | 36 | 130 / 170 | 1,746 | 25 |
| before, seed 2 | the hour | 7 | 88 | 133 / 183 | 1,885 | 96 |
| after, seed 1 | 0:48, out of ammo with no money | 9 | 28 | 158 / 202 | 1,915 | 130 |
| after, seed 2 | 0:38, out of ammo with no money | 9 | 30 | 138 / 184 | 1,855 | 127 |

- **Both after runs were wrecked** (0:41 and 0:33); the new hull cost 1,770 cr they didn't have, and they ended soon after.
  Seed 2, replayed: a pirate shot it from about 300 away while it sat mining. Seed 1 went the same way by its
  log (wrecked while shooting a rock), but wasn't replayed. Fleeing is "Not in this build".
- **In that replay it also hit rocks three times on the way home** (23 hull in all, at 120 to 190 a second).
  The paired trips above had hull hits about as often before.

- **Found by tracing the build:** a nudge at ore lying against a rock coasted on up to 700 past it, because its order
  still counted as standing. It now has its own time (`NUDGE_START`).
- **Same ore, more than one order:** in 2 × 20 game minutes traced before that last fix, 7 pieces got a second order
  after the first had ended. A drag that matched ore's drift and stopped 120 short of it was one of them.

#### Not in 5a and 5b

- **Dodging by hand** (nose sideways and a burn on the keys): slice 3's `hands.ts` brings flying by keys. The drags
  round rocks stay until then.

### Slice 2: the dice

#### 6. What it could buy (`src/bot/shopping.ts`, new) (*built* 2026-12-03)

- **Candidates:** every part and program the dock it's at would sell this ship now (`sim.sellsHere`),
  that it doesn't own, and that has a **use mark**: a small table, part id → how the bot benefits. Hulls,
  packages and wingmen are out.
- **Use marks start with** what its loop already exercises: the guns, the turret, the tractors, the bays,
  the reverse and strafe thrusters and the other thrusters the shop sells, the computers, Targeting,
  Turret tracking, Auto-mine and the autopilot (with the chart), and tanks while `tuning.fuel` is on.
  Check each against the code before marking it: the click pilot has to fly by that thruster, say.
- **Unmarked parts are listed in the report** ("sold here, the bot has no use for it"), so a gap shows.
- **A program that won't fit the computer** (`fitPrograms` drops something) is not a candidate, but is
  counted as a need for a better computer. A program it bought is loaded. It never unloads Click to move.
- **A part that needs another** (Turret tracking needs Targeting and a turret) is a candidate only once
  the other is working.

#### 7. The roll (*built* 2026-12-03)

- **What held it back,** over its last 5 trips (*guess*). Each need that shows makes its parts 4 times as
  likely (*guess*):

  | Need | Shows when | Tilts |
  |---|---|---|
  | Room | at least 3 trips ended with a full hold | bays |
  | Ore lost | it picked up under 70 % of the ore its shots freed | tractors |
  | Aiming | over 25 % of a trip goes on turning in range without firing | turret, Turret tracking |
  | Travel | over 40 % of a trip goes on flying to and from the field | thrusters, autopilot |
  | Computer | a marked program wouldn't fit | computers |

- **Every candidate starts at weight 1.** One that costs more than an hour of its recent earnings gets a
  quarter. Never zero.
- **It rolls once, then saves up for that.** It rolls again when it has bought it, or when two visits in a
  row find the shop can't sell it.
- **Its own seeded dice,** never `sim.random`, which would change the world it plays in. Headless: from the
  run's seed. With J: a new seed each time, shown in the log.
- **Logged each time:** the pick, its odds, the three likeliest, and the needs that tilted it.
  "wants reverse thruster (12 %); bay 40 %, tractor 18 %, turret 9 %; need: room, 4 of 5 trips full".
- **Buying and swapping:** `buyPart` puts the player's gear on a free mount, or else into the bay or
  locker, and never swaps it on (a bigger bay is the exception). So it then fits it with `fitItem`, waiting
  in the dock for a workshop order first. The old part stays in the bay or locker if there's room,
  else it's sold with `sellItem`. If the new part can't be fitted, the old one stays on, and the refusal
  is a snag. A part left in the bay takes ore room, so prefer the locker.
- **It never ends up unable to work:** no swap may leave it without a working gun, Click to move or a bay.
- **Upkeep first:** it keeps 100 credits (*guess*) for repairs and fees.

#### 8. Before and after (*built* 2026-12-03)

- **A trip** runs from one sale to the next. `BotLog` keeps for each: credits earned, seconds, inputs, ore
  freed and picked up, rounds, hull lost, and how it ended.
- **A purchase's effect** compares the trips since the purchase before it with the trips until the next
  one, at most 5 on each side. Under 3 on either side is "too few trips".
- **Report** (text and `--json`), a row per purchase: what, what it replaced, price, odds, then credits an
  hour, trip time, ore lost and inputs a minute, before → after.
- **Flags** (thresholds *guess*): `surprise`, credits an hour up 25 % or more from a pick with odds under
  10 %; `no effect`, 500 credits or more and within 5 % either way; `worse`, down 25 % or more.
- The report says above the table that flags are hints, and that "no effect" may mean the bot uses the part badly.
- With J, the panel shows the last purchase's row and the console gets the report when the bot stops.

**Built 2026-12-03 (steps 6–8).** What came out differently, or the plan left open:

- **When it looks at a shop.** It sells in the ring, so it only docks to shop. With nothing picked and over 100 cr it
  flies to a dock once to look, and rolls there. A shop with nothing for it is looked at again after 5 trips (*guess*).
- **A shop that can't sell the pick:** it makes a sale before it asks again, so the two visits aren't a minute apart.
- **A step up only.** A bay or tank has to be bigger than the smallest one it would replace (it goes on that mount), a
  cone tractor isn't bought over an all-round one, and a computer has to run every marked program that's loaded and
  have more CPU or RAM. Anything else isn't a part it could use, so it isn't at zero odds: it's no candidate.
- **The old part** goes to the locker, else stays in the bay if it takes at most a quarter of the cells (*guess*),
  else it's sold. Only the very module that came off: a spare of the player's own is left alone.
- **Turret tracking without Auto-mine** left the turret where it was: the bot only picked a rock with Auto-mine on, and
  stopped aiming once tracking worked. It now picks the rock it shoots. The floater journey had the same gap, for the
  step between the two.
- **Not marked:** Auto-mine II (the bot only reads the first), the clamp, drone bay and drone tank, Face target, Auto
  targeting, Route planner, Retro, Spin stabilizer, Click to turn, Relative lines, meters and Tow control.
- **A trip leaves out the shopping:** time in a dock and on the way to one doesn't count, or the workshop's wait would
  make every part look worse. A trip it began with ore aboard isn't counted.
- **Buying two things in one visit** gives "too few trips" for the first: there are no trips between them. On a save
  with a lot of credits that's most of the rows.
- **A part that won't go on** is a row that says "not fitted", and doesn't split the trips.
- `BOT_CALLS` gained `toLocker`, `sellItem` and `sellsHere`.

**Headless, 2026-12-03** (`npm run bot -- floater 3 <seed> --dice`, shipped world, fuel off; one run each):

- **Seed 1** bought the turret mount (300, odds 9 %), the tractor beam (300, 36 %, need: ore lost) and a cargo bay
  over the small one (250, 57 %, need: room, 5 of 5 trips full). A wreck at 0:30 cost 1,770 cr, and at 0:36 it was
  out of ammo with nothing to pay for rounds.
  - Turret mount: 3745 → 2952 cr/h, ore lost 45 % → 24 %, inputs a minute 87.7 → 71.8.
  - Tractor beam: 2952 → 2964 cr/h, ore lost 24 % → 19 %, inputs a minute 71.8 → 32.9.
  - Cargo bay: 2964 → 2495 cr/h, trip 113 s → 163 s.
  - No flags. Only the inputs a minute moved much, and that is the wear on the player's hand, not the money.
- **Seed 2** bought a large cargo bay (600) at 0:18, then rolled the reverse thruster (67 %, need: travel, 41 % of its
  time). Twice the shop had none ("no reverse thruster to be had here", the stock was out), so it rolled again
  and bought Targeting (250) at 0:45. From 0:20 every trip ended "out of ammo": Station ran short of rounds, as in
  the slice 1 runs.
- **What it says:** ammo stock, not the parts, still decides how long a run lasts. A bigger bay made trips longer
  and earned less an hour: each trip waits longer for a full hold, while the rounds run out the same.

**Stop here for the user to read one report.**

### Slice 3: a ship flown by keys

#### 9. The racer (*built* 2026-12-04)

- Where Click to move isn't working, the bot flies with the keys: it sets `sim.controls` (thrust, strafe,
  turn) itself, from a small flyer in `src/bot/hands.ts` that takes a spot and an arrival speed. It does
  without any thruster the ship doesn't have: with no reverse thruster, it turns round to brake.
- The actions ask `hands.ts` to go somewhere and don't know which way it flies.
- Don't run `ClickPilot` without its program: a player couldn't.
- `toggleBot`'s refusal goes, and `npm run bot -- racer` works, on the dice.

**Built 2026-12-04.** What came out differently, or the plan left open:

- **One surface for both:** `Hands` in `src/bot/hands.ts`, with a click (come to rest on a spot) and a drag (end up
  moving at a drawn velocity against the surroundings), a stop, and what the click pilot already answered (standing,
  its spot, flying or stopping). `ProgramHands` gives the click pilot's orders; `KeyHands` flies the keys. The bot picks
  by `parts.has("clickMove")` each tick, so a racer that buys Click to move goes over to clicks by itself.
- **The keys are all or nothing,** as a player's are: thrust, strafe and turn at -1, 0 or 1. It plans the approach as
  "as fast as it can still stop in the room left", where the stop costs a turn right round first without a reverse
  thruster, and coasts with the nose already turned for the brake. It learns its thrusters' push from its own burns
  (*guess*: starting from what the tuning says), as a player feels a new ship. Numbers *guess*, at the top of the file.
- **Measured** on a bare racer, empty space: a spot 900 behind it in 19 s, 700 to the side in 15 s, 2,500 ahead in 20 s
  (top 400), each to within its 30 and under 12 a second. A spot only 60 off needed a creep speed (`KEY_CREEP`, 10),
  or it never started.
- **Round a station:** the click pilot goes round a station to a ring by itself; on the keys the bot clicks a corner
  of the station first (`roundStation`). From the far side the corner it picks is one the ring is in a straight line
  from. Without that, from behind the station it sat at the near corner, re-clicking it.
- **The autopilot's course** is the click pilot's, so on the keys it drags home even with the autopilot fitted.
- **Out of ammo** (the first headless runs ran dry in the first minute or two: the racer starts with few rounds): it scoops what lies
  loose before it goes for rounds, and doesn't pick a rock while dry. Before, it went home leaving its ore, and with no
  credits yet called that stuck. This holds for the floater too.
- **A trip out that would pass its field** gets another leg. Before, only a coast that had died did, and a leg that
  ended off its heading (a key order given up as stuck) coasted on: one early run ended 70,000 past the field.
- **The end of a run lets go of everything,** as J off does: the game drops the bot on the tick it ends, and a held
  burn would have flown on. (Found by the review.)
- **The dice:** Click to move is a use mark now ("flies it by clicks rather than the keys", need: travel), and the
  "can still work" check asks for Click to move only of a ship that had it. The thrusters' marks no longer name the
  click pilot.
- **Inputs** count the bot's orders and turns as before; the key presses that fly an order aren't counted one by one.

**Headless, 2026-12-04** (`npm run bot -- racer 1 <seed> --inputs`, shipped world, fuel off, on the dice; one run each,
before the fix for a trip out passing its field):

| Run | Ended | Trips home | Sales | Credits an hour | Ore picked up / freed | Hull lost |
|---|---|---|---|---|---|---|
| seed 1 | the hour | 21 (10 out of ammo, 8 full) | 17 | 1,765 | 144 / 272 | 97 |
| seed 2 | the hour | 24 (15 out of ammo, 7 full) | 17 | 1,607 | 137 / 278 | 95 |

- Seed 1 bought a flight computer (500, 7 %) and was flagged `worse`; seed 2 rolled a combat computer the shop
  didn't have. Both racers broke gun 1 and lost about 95 hull; from 0:32 Station ran out of rounds, as for the floater.
- About half the ore its shots free is picked up, against three quarters for the floater after 5a and 5b: the keys scoop worse.
- An earlier run, before the fixes above, ended stuck at 0:00 with 11 ore freed and none picked up (out of ammo), and
  another flew 70,000 past the field.

## How we'll know

**Checks**

- `npm test` and `npm run build`. `scripts/boundaries.mjs` gets the new `src/bot` modules in its pattern.
- **`src/bot/bot.test.ts`:** the old tests that still describe the loop stay; those that pin the old mining
  rules change with step 2. New ones, on small worlds the
  test builds:
  - A station **with a service ring** and pads: it sells its hold in the ring and gets paid. This is the
    test that was missing.
  - Starting clamped on a pad with ore, it launches and sells in the ring.
  - It shoots a broken rock's pieces before it fetches a lone ore, then scoops the pile; a small rock off to
    the side is ignored; a nearly full bay picks a medium rock.
  - No order for ore ends on or behind a rock, and the same pile isn't clicked twice within 3 seconds.
  - From deep in a field it leaves the field before it heads for the station.
  - A clogged entry gets cleared, and isn't "full"; a really full bay is.
  - The dock prompt is answered; a ring that takes nothing sends it on, then stalls with the reason.
  - J off (`release`) leaves no order, fire or turn behind.
  - `BOT_CALLS` still pins the surface, and the same seed still plays the same run.
- **`src/minds.test.ts`:** the player's words match `Bot.MIND`; the file round-trips with and without
  `vocabulary`; every action and trigger in the player role is known.
- **`src/bot/shopping.test.ts`:** needs tilt the odds, nothing usable is at zero, the seed repeats the
  rolls, the world's dice are untouched, a swap keeps or sells the old part and never leaves the ship
  without a gun, and the three flags on made-up trips.
- **Headless, in the background:** `npm run bot -- floater 1 1 > <log>`. Slice 1 is right when it sells in the
  ring again and again with no stall. Run both styles on seeds 1 and 2, and log credits an hour, moves
  a burst of fire and ore picked up. A one-hour run took about half an hour of real time when measured.

**Try it**

- **Slice 1:** `npm run dev`, open with `?dev`, start a floater and press J. Watch the panel: it parks by a large
  asteroid, breaks it up, sweeps up the ore, then flies to the station's ring and the ore goes in on the beam. Press J halfway and fly on yourself. Then
  press J on your own save.
- **Slice 2:** press J on a floater with a few hundred credits and watch it pick something, with the odds.
  Then read a background report: do the picks and the flags say anything you didn't know?
- **Slice 3:** press J in a new racer, with no Click to move, and watch it mine and sell.

Each slice adds its **Try it** to `PLAY.md`.

## Needs first

All built, checked 2026-12-03: the service ring (Q-97), everyone docking the new way (Q-79), loose blocks
(Q-73), the rules engine and Minds page (Q-75, Q-76), computers with CPU and RAM (Q-80). The laser
(Q-104 to Q-106) changes the gun code but isn't needed: whichever is built second reads the gun's
reach the way the other left it.

## Not in this build

- Fleeing, fighting, trading, towing, landing and wingmen: later rules and actions.
- **Traffic's mining.** It also takes each ore within 800 before its next shot, and goes for the nearest rock
  whatever its size (`DronePilot.chooseTargets`). Looked at once the two styles have been compared.
- Choosing a field or a buyer by price: it uses the nearest.
- Buying a hull or a package.
- A switch to stop it spending on your save (the user: maybe later).
- The player bot in the mining lab, to confirm a flag on the same rocks.
- Faster headless runs.

## Not doing

- **Reusing traffic's pilot** for the player's ship: it flies past the player's controls, so a stall would
  say nothing about playing by hand.
- **Traffic's buy lists** (`TRAFFIC_BUY_ORDER`): short, racer and floater only, and without programs.
- **Learning from results:** the dice don't change by what paid off. The user reads the report.
