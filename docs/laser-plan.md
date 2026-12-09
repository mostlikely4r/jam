# Laser and red crystals plan

*2026-12-02. Slice 1 built 2026-12-06 (Q-104), slice 2 built 2026-12-07 (Q-105), slice 3 built 2026-12-09 (Q-106). Backlog S-114, first piece of S-113 (the growing starter system).*

## Why

The shopping journey (`docs/vision.md`) is stuck at 2 for want of an item that really changes how you
play. A gun that never runs dry might be one. It also pays into idle mining, which no longer stops for
ammo, and it is named there as the first link of the hunt. The crystals it is made of give the world's
wandering traffic something worth finding.

Where the premises come from:

- The laser, the crystals, the close field and the blueprint coming after the material are the user's
  calls, from the talk on 2026-12-02.
- That a slow, short, ammo-free beam is fun is a **guess**. Slice 1 is the laser alone, for the user to
  play with before any crystals exist.
- How often a wanderer reaches the crystal field is a **guess** until slice 2's step 5 measures it.
- The code facts below were read in the source on 2026-12-02, not run.

## The picture

Items marked *decided* are the user's calls. The rest is proposal.

**The laser**

- **A beam, no ammo, about half of Gun 2's damage a second, half the range** (*decided*). In a turret the
  turret's cut stays, so about 200 (*decided*: "I will play with it").
- **It frees ore while it cuts, as Gun 2 does** (*decided*): about as much ore per rock, at half the speed.
  The ore stays with the rock, and nothing is flung.
- **Its cost is being slow and short** (*decided*). Power waits for S-83.
- It goes wherever a gun goes, turrets included, fires with the same button, and works with auto
  targeting, auto-mine and turret tracking.
- The beam stops at the first thing it hits. A ship takes half of what Gun 2 deals it.
- AI pilots know each gun's own reach, so a "Copy my fit" wingman and the lab use it properly. Traffic
  doesn't buy one.

Today's numbers (`src/tuning.ts`), and the laser's:

| | Gun 1 | Gun 2 | Laser |
|---|---|---|---|
| Taken from a rock a second | 7 | 2 | 1 |
| Dealt to a ship a second | 28 | 8 | 4 |
| Reach | 1,210 | 1,210 | 605 |
| Reach in a turret | 403 | 403 | 202 |

**The crystals**

- **Red crystal, an ore found in one field** (*decided*), a **new small field near Planet II**
  (*decided*), since the six bases planned for this region are to be round the Planet and its bodies
  (S-113).
- **Traffic wanders to a random field weighted by distance** (*decided*), so it wanders to this one more
  often than to a far one. It never picks a field past what its tank can do there and back.
- **No scanner or probe yet** (*decided*). You find the field by passing it, or by the news board: when
  traffic sells crystals, the board says which field, and a click sets your course there. Boards do
  this today for Ore B.
- The field's rocks have a faint red glow.

**The unlock**

- **Planet base builds the laser** (*decided*).
- **Its blueprint comes after the material** (*decided*): once Planet base holds 10 crystals, the laser
  joins its **wanted** list and the radio says the base has ideas for these crystals. Before that,
  nothing mentions a laser.
- **The blueprint then comes as every other one does** (*decided*): funded by you or by the station, and
  brought from the moon port by a hauler.
- The 10 crystals stay in stock, and each laser uses up 10. It doesn't matter who brought them.
- Lane haulers and traders don't carry crystals. You bring them, or a miner that found the field sells
  its own load.

## The build

Before editing `src/items.json`, `src/hulls.json` or `src/designer/world.json`, check `git status`: a
change there that isn't yours is the user's work, so stop and ask. Balance numbers are sliders or item
fields.

### Slice 1: the laser by itself

**1. One place for a gun's numbers.** *Built.* A new `src/guns.ts` answers, for a gun part and whether it's in a
turret: shot or beam, its reach, how often it fires, what a hit takes from a rock and from a ship, and
whether it frees ore as it hits. Gun 1 and Gun 2 answer exactly what they do today, from the same
tuning. Then every reader asks it instead of doing its own sum:

- `Sim.gunLine`, `Sim.fireGun` and `Sim.trackedRock` in `src/sim.ts`. `trackedRock` uses the reach of that
  turret's gun; with several turrets, the longest.
- `ShipPilot.attack` and `FighterPilot.fight` in `src/pilot.ts`, and the reach in `src/bot/bot.ts`.
- `Sim.crippled`, which names `gun1` and `gun2` today: a ship is crippled with no working part of kind
  gun.

Nothing changes in play at this point, and the tests that were there pass untouched.

**2. The beam.** *Built.*

- The part `laser` (kind gun, no `consumes`): its id in `src/parts.ts`, its item in `src/items.json`, and
  its mounts in `src/hulls.json`, the same as Gun 2's. Shape 1×2, price 1,500, blueprint price 1,125, its
  recipe left to slice 3. Until then it has part A alone (20), so the item is whole.
- **Bites.** A beam bites 4 times a second. A bite takes 0.25 from a rock's `hp`, frees plain ore with a
  quarter of `preciseChance` through `releaseOre`, and breaks the rock with nothing flung when its `hp`
  runs out. On a ship a bite deals 1. Sliders: bites a second, a bite's share of a Gun 2 hit, and the
  laser's share of the gun range (0.5).
- **The line.** At each bite, cast from the muzzle along the gun's line for its reach, and take the
  nearest of rock, ship and station outline, with the rules shots follow: `sameSide`, `safeAtDock`,
  stations in the way. Take the hit code out of the shot loop (`src/sim.ts` about 12603–12621, and
  `shootShip`) into helpers that take the hit's spot, its damage and who fired, so shots and beams share
  one set of rules, wanted marks and distress among them. Loose ore doesn't stop it.
- **Its own wait.** Holding fire today gives every gun the longest wait of those that fired. A beam next
  to a Gun 2 would lose half its bites, so a beam keeps only its own wait (`gunCooldowns`) and never adds
  to `ship.cooldown`. Auto-mine the same.
- **No flight time.** A beam hits where it points: `likelyHit` with lead, and the pilots' aim, use no
  flight time for it.
- **Drawing.** The sim keeps each lit beam's start and end for the renderer, worked out every tick so it
  follows the ship, and cleared when the gun isn't firing. It isn't saved. `src/render.ts` draws a thin
  bright red line with a soft edge and sparks at the end. A quiet hum in `src/audio.ts` while the player's
  is lit, not a shot sound four times a second.

**3. The AI at short range.** *Built.* In `ShipPilot.attack` the pilot stands off at 300 and starts shooting up to
150 further out. For a ship whose longest reach is a beam's, it stands off at the smaller of 300 and 0.6 of
the reach, starts within 0.3 of the reach beyond that (never more than 150), and measures "in range" to
the rock's surface. Ships with today's guns fly as today. If Q-100 is built by then, it has its own idea
of "a little inside the gun's reach": give it the number from `src/guns.ts`.

**4. The lab.** *Built.* Add the laser to the guns in `src/profile/lab-run.ts` (`docs/mining-lab-plan.md`), run it in
the background, and put the laser's rows beside the guns' in the reply.

**Dev tool:** the dev panel's Parts group (Tab with `?dev`) puts any part on. Check the laser is listed
there; if it isn't, add it.

**Stop here for the user to try.**

**What slice 1 changed from the plan** (2026-12-06):

- Module definitions became data after this plan was written (Q-122), so the laser is a new sub-type
  `laser` in `src/parts.ts` with its definition in `src/items.json`, and the `gun` mount type accepts it
  in `src/hulls.json`. No station sells it yet: it's on nobody's unlocked list.
- The Parts group in the dev panel is sliders, not a way to fit a part, so the tool is a new **Put on**
  row in the dev panel's top tools, beside **Add to bay**: any module, free, onto a mount that takes it.
- `src/guns.ts` has `gunOf` (one mount's gun) and `pilotGun` (the longest reaching gun a pilot flies
  by). Pilots keep their old turret rule: a ship with a turret judges every gun at turret reach. A
  fighter's reach still ignores the turret, as `FighterPilot.fight` always did. The player bot asks the
  same `pilotGun`, and its shopping list counts the laser as breaking rocks.
- Shots keep the damage the tuning gives them (`shotDamage`), as `gunOf` says for Gun 1 and Gun 2. A
  shot still wears the module nearest where it was the tick before it struck, as before; a bite wears
  the one nearest where it lands.
- Its recipe for now is 75 part A in 900 seconds, not 20: the items file's rule makes a part-A-only recipe
  follow the price (1,500 ÷ 20 credits a part). Step 12 replaces it with 20 part A and 10 crystals, and
  that step then has to square the rule.
- The AI-designed layout ai-quill sells every module at its yard by its recipe, so it sells the laser
  now: its saved file was made again (`npm run layout -- ai-quill --save ai-quill`). The shipped world
  sells it nowhere.
- Bites, like shots, are counted in whole ticks, so a rate that doesn't divide the tick rate comes out a
  little under: 4 a second is exact.

### Slice 2: crystals and wandering

**5. Measure first.** *Built.* A background script in `src/profile` runs the shipped world for a few game hours
with the player parked, and logs traffic departures an hour from the stations round the Planet, how many
wandered, where to, and how many wanderers got there. Log to `docs/parity-log.md`. Run it again after
step 6.

**6. Wandering weighted by distance.** *Built.* In `DronePilot.pickField` (`src/pilot.ts`) the wander branch picks
evenly from every open field but the current one. Instead, weight each by 1 / (trip seconds from the
stop)², with a floor of 60 seconds, the power a slider. With fuel on, leave out fields where a trip there
and back, × `fuelReturn`, is more than a full tank. With none left, it doesn't wander. `fieldWanderChance`
stays 0.02: report what the measurement says and let the user set it.

**7. The crystal.** *Built.* The item `redCrystal` (type ore, 1×1, price 60, a red diamond icon), its id in
`src/parts.ts` too, and two new optional item fields:

- `handCarried`: lane haulers and traffic's trade runs skip it when they choose goods.
- `glowsInRock`: rocks of a field that drops it get a faint glow in the icon's glow colour, drawn in
  `drawRocks`. Which fields glow is worked out once per layout, not per rock per frame.

**8. Out of view.** *Built.* Two things in today's code would break pillar 1:

- `Sim.takeOre`, the mining of a trip record, only ever gives plain ore. It must roll the field's `drops`
  too, at the rate breaking rocks gives them, into the same load. A field without drops draws nothing
  more from the random stream, so seeded runs stay as they are.
- `Sim.postOreNews` announces every ore the field drops, whether or not the ship sold any. It must
  announce only an ore that was really sold in that sale.

Both change Ore B for the better as well. Check the sleep, record and forget table in `src/farside.ts`
still says what happens.

**9. The field.** *Built.* A new small field under Planet II in `src/designer/world.json`: about 150 rocks, radius
2,500, on an orbit clear of the two rings, `drops` of `redCrystal` at chance 0.15. Then `npm run world`.
Its own commit, so the user can move or drop it.

**Dev tools:** a **To the crystals** button, and one that sends the nearest traffic ship to the crystal
field on its next trip, so the news can be tried without waiting.

**Stop here for the user to try.**

**What slice 2 changed from the plan** (2026-12-07):

- Items are data now, so the crystal has no id in `src/parts.ts`: it is the item `redCrystal` in
  `src/items.json` alone. `handCarried` and `glowsInRock` are ticks on the item page of the hull designer.
- The measurement is `npm run wander -- [hours] [seed] [power] [log]` (`src/profile/wander.ts`). It ran
  after step 6 was in: the run with the power at 0 stands in for the even pick from before (the tank
  check aside). Both runs are in `docs/parity-log.md`.
- The new slider is `fieldWanderPower` (2). The floor of 60 seconds is fixed. A full tank there and
  back is measured straight, from the dock to the field and back, × `fuelReturn`; the pick also stays
  inside the fields its tank covers today, as every pick does.
- Out of view, each drop rolled counts toward the load the record wanted, as a drop caught in view takes
  room in the hold: a record brings home about as much as before, some of it crystals.
- A deposit sale, a dock sale and a chunk landing at the intake all name the ores really in them.
- The field is **Red shoal**, on Planet II, orbit 31,000 (the outer ring reaches 25,500), period
  14,000 s. Its rocks glow in the crystal's icon glow colour. Which fields glow is worked out once a
  tick at most rather than once per layout, so a tick in the designer shows at once (review).
- Dev tools: **To the crystals** and **Send a miner there**, in the dev panel's Rocks group. The second
  sends the traffic miner nearest you to the nearest glowing field on its next trip out of a dock.
- What the measurement found (`docs/parity-log.md`, 2026-12-07): with the power at 2, nearly every wander
  goes to the fields round the Planet and Planet II, and Red shoal gets a share; at 0, wanders went
  anywhere in the system. The counts are inflated by a few low-fuel records that bounce in and out of a
  stop and pick a field each time (Q-107's trouble), so `fieldWanderChance` stays 0.02 until that is
  fixed and measured again.
- The materials guide puts the crystal fields "round the main planet"; this plan's *decided* line puts
  this one near Planet II, and that is where it went.

### Slice 3: Planet base

**10. Wants after a material.** *Built.* A new list in the shop part's data (`src/frameParts.ts`): when the station
holds `n` of `item`, `wants` joins its wanted list. Any station can have one. Check it when the station
takes in goods. The station's `wanted` set is saved already, so it happens once, and it holds after the
crystals are used. Nothing happens if the station already wants or holds it. The radio says so once. The
designer's station page gets the list, beside Wanted. Planet base gets 10 `redCrystal` → `laser`.

**11. The workshop uses ore.** *Built.* What a station buys as ore goes in `base.ore`, but the workshop reads and
takes its inputs from `base.stock`, so crystals would never count. `hasInputsFor`, `missingFor`, `supply`
and `orderModule` in `src/sim.ts` must count both stores (`heldAt`) and take ore first (`takeFrom`). A
refund goes back to the store it came from.

**12. The laser's recipe.** *Built.* It becomes 20 part A and 10 `redCrystal` in the workshop, 372 seconds. Hold the
price at 1,500 and adjust after play.

**Checks while building:** `blueprintQueue` returns nothing with the `stationUnlocks` switch off. See how
the shipped game has it, and say in the reply whether the station saves up for the laser by itself or
only the player can fund it.

**Dev tool:** a **Give 10 crystals** button, with no room meaning fewer.

**Stop here for the user to try.**

**What slice 3 changed from the plan** (2026-12-09):

- The recipe is 10 `redCrystal`, 8 steel and 5 silicon carbide in 372 s, not 20 part A and 10 crystals:
  part A went with the starter system (Q-121), and the laser's recipe had become the guns' family pair,
  18 steel and 11 silicon carbide in 900 s. The crystals are a third input, and the pair came down so
  the recipe still adds value at 1,500 (its inputs are worth 1,150, 77% of the module). A station with
  a workshop is not an "ore factory": `Sim.hasOreFactory` leaves the workshop out, since the laser's
  recipe now takes an ore and the old-save hub migration looks for the ore factory.
- The check runs in two places, which is where a station takes goods in: `Sim.buyOre` (every ore sale,
  at the dock or on the service ring's beam) and `Sim.putInto` (a trade point's sale, a lane hauler's).
  What it adds is saved with the station's wanted set, so it holds after the crystals are used.
- A blueprint the station sells or already holds counts as had: nothing happens for it.
- **Only the player can fund the laser in the shipped game.** `blueprintQueue` returns nothing while
  `stationUnlocks` is off, and the shipped tuning (`src/tuning.ts`) has it off: the station never saves
  up for a blueprint by itself. Fund it in Planet base's shop once the radio says the base has ideas.
- Refunds: the only refund of an order hands back the whole module, not its inputs. What `attempt` could
  lose was the ore store, since it snapshots the station's stock: it now puts the ore back too, which is
  what "a refund goes back to the store it came from" comes to in today's code.
- Dev tool: **Give 10 crystals** (the dev panel's Rocks group) puts 10 of a good into your bay, as far as
  there is room: the one a station's idea waits for, that station not holding or wanting what the idea
  names yet — `redCrystal` in the shipped world. It names the good from the world, so a designer who
  changes Planet base's idea gets that good instead, and it gives nothing once the idea is used.

## How we'll know

Tests run on small worlds they build themselves, never on what's in the shipped files.

- **Slice 1:** Gun 1 and Gun 2 have the same reach, rate and damage through `src/guns.ts` as before. A
  laser takes 1 a second from a rock, and a second Gun 2 beside it doesn't slow it. It reaches 605, and
  202 in a turret, and not past. It stops at a ship in front of a rock, and at a station. Over many rocks
  it frees about as much ore as Gun 2, within 15%. It uses no ammo. A ship with only a laser isn't crippled.
  Shooting traffic with it marks you as a shot does. An AI miner with a turret laser fills its hold.
- **Slice 2:** wandering picks nearer fields more often, and never one past the tank. A trip record in a
  field with drops brings some home, and one without draws no extra random numbers. News goes up only for
  an ore really sold. Lane haulers and traders leave a `handCarried` item alone.
- **Slice 3:** 9 crystals change nothing, the 10th adds the laser to the wanted list, once, and it
  survives a save and load. The workshop builds from ore in the ore store, and says what's missing
  without it.
- **The full check** after each slice: `npm test`, then `npm run build`. `npm run parity` in the background
  after slice 2, since it changes records.

**Try it, slice 1:** `npm run dev` with `?dev`, a floater with a turret. In the dev panel (Tab), Parts, put
the laser on. Float up to a rock and hold fire, then try it with auto targeting and auto-mine. Expect a
red beam, ore drifting loose as it cuts, and no ammo used. Judge: is 200 a pleasant distance or a chore?
Is it worth having beside Gun 2?

**Try it, slice 2:** `npm run dev` with `?dev`, Tab, Rocks: press **To the crystals**. Look for the red glow
before you read any label, and mine a few. Then **Send a miner there**, and watch the news board at the dock
it sells at. Click the line.

**Try it, slice 3:** mine 10 crystals, or press **Give 10 crystals**, and sell them at Planet base. Listen
for the radio, find the laser in the shop, fund it, wait for the hauler and buy one.

## Needs first

- **The mining lab** (`docs/mining-lab-plan.md`, Q-103), so today's guns are the baseline. Not built yet.
- Blueprints as items (Q-32, Q-61), the news board and field drops. All in the code on 2026-12-02.
- Q-100 (drive, step 2) touches `ShipPilot.attack` too. Either order works; don't run both at once.

## Not in this build

- Power on a ship or a station (S-83).
- Blue crystals and the better tractor, research at a station, and new stations (S-113).
- The second level of the guns (S-115). `src/guns.ts` is where their numbers would go.
- Scanners, probes and buying the location of a field.
- The six-station layout.
- Traffic buying lasers, and pirates or defenders using them.

## Not doing

- A special ship whose job is prospecting: ordinary traffic finds the field.
- A station asking for crystals before anyone has brought any.
