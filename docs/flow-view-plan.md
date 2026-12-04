# Flow view plan: see the goods, the money and the loop

*2026-12-03. Slice 1 (steps 1 to 5) built 2026-12-03, slice 2 (step 6) built 2026-12-04. Backlog S-119, out of the starter system talk (Q-112, S-113). The price
system itself is not decided here: this is the tool to decide it with.*

## Why

The starter system doesn't sustain itself, and nobody can see why from inside the game. The user wants
to see the flow of goods as a diagram in the game, with tests on prices, to find where the logic breaks
(*decided*), before prices, recipes or stations change (*decided*).

Where the premises come from:

- **The loop is the user's own reasoning** (2026-12-03): fuel goes from the hole through middlemen to
  miners, ore comes back through middlemen, and the margins on the way pay for repairs, losses, upgrades
  and expansion.
- **Measured 2026-12-03**, no player, fuel on, the first game hour, seeds 2 and 3, after the 20 extra
  miners were taken out (`5909786`). Throwaway scripts, not in the repo:
  - Miners sold 832 and 872 ore at about 15.7 credits each on average. The hole (the Moon port) pays 10.
    65 and 73 ore reached it, and no parts or ammo.
  - The hole's account grew by about 7,000 credits in that hour: fuel bought from it costs the system far
    more than it earns back.
  - Miners burned about 0.46 fuel and 0.143 ammo boxes per ore sold (seed 2).
  - A round trip between a Moon station and the port burned about 23 fuel. It brought about 3 ore down
    and 25 to 30 fuel back, in a bay with room for 480.
  - After two hours (seed 2 only) four of the six lane haulers held less than the reserve they must keep for a tank
    (`Sim.laneReserve`) and stood idle. By hour 3 the two Moon field stations traded next to nothing.
- **Read in `src/items.json`:** part A costs 20 in ore and is worth 16; an ammo box costs a part and is
  worth 5; most modules are about 25% over their ingredients.
- **Guess:** that seeing it as a diagram is enough to settle the price system. Slice 1 stops for the user
  to try it.

## The picture

Items marked *decided* are the user's calls. The rest is proposal.

**What the hole does**

- **Out of the hole: fuel** (*decided*), and other things only if really needed to keep things from
  breaking (*decided*).
- **Into the hole: excess ore, excess parts, excess ammo and excess modules**, the last two if that is a
  thing (*decided*).
- **Others pay more than the hole, so goods flow to them first** (*decided*): stations and miners, then the
  hole takes what is left over.

So the hole's price is the floor under every good. The view shows, for each good, who pays what, and marks
a good red when the hole outbids someone who needs it.

**The loop test**

- **Surplus:** what the hole pays for everything sent to it, less what it is paid for the fuel that miners
  and haulers burn to get it there. Above zero, the loop feeds itself.
- **The margins don't make surplus, they share it out.** So the second question is whether every actor
  (miner, station, hauler, factory) ends above zero.
- **The miner's share of the test:** fuel burned per ore < credits earned per ore ÷ credits paid per fuel,
  less what ammo costs.
- **Processing must add value at the hole's own prices.** If the ore in a part fetches more than the part,
  nobody should make parts for the hole.

**What it doesn't do:** it changes no price, recipe or behaviour. With the page closed and the meter off
the game runs exactly as before.

## The build

Before editing, check `git status`: a change in a designer file that isn't yours is the user's work.
This plan needs no edit to one.

### Slice 1: the loop, the meter, the page

**1. The loop as one pure function.** *(built)* A new `src/loop.ts`, with no sim in it. It takes a plain object:

- for each good: what the hole pays and asks (or null), and what a station pays and asks;
- the recipes (inputs, yield), as `recipesFor` gives them;
- fuel and ammo boxes burned per ore mined; fuel per hauler round trip and goods carried each way.

It answers, per ore mined: the surplus, each actor's share, the load a round trip needs to break even, and
for each good its cost to make, its value at the hole and its best use. Every "can't say" (no hole price,
nothing carried) is null with a reason, never NaN or a silent 0.

**2. The meter.** *(built)* A new `src/flowMeter.ts`, held by the sim as `sim.flowMeter`, null unless switched on.
It isn't saved and draws nothing from the random stream. It books each move as: good, amount, credits, from
whom, to whom, the station. Moves to book, all in `src/sim.ts`:

- ore from miners (`buyOre`, `refineBase`), trades by traffic (`traderBuy`, `traderSell`);
- lane haulers: each pick up and drop (`laneTrade`, through `takeFrom` and `putInto`), each arrival
  (`logLane`) and the fuel they take (`refuel`), told apart from miners, defenders and pirates
  (`laneHaulerOf`, `faction`);
- ammo (`restockAmmo`, `buyRounds`), what factories take and put (`factoryStore`), modules (`supply`,
  `takeBack`) and repairs;
- what a hole takes out of the world and makes.

It keeps the last game hour in 10-minute buckets, and answers flows per hour by good and by pair of actors,
each actor's credits in and out, the hole's credits in and out, and the inputs `src/loop.ts` needs. Actors
are asked for by what they have (a hole, a factory, a lane), not by station name.

**3. The Flow page.** *(built)* A new `src/designer/flow.ts`, opened by a **Flow** button in the dev panel's Traffic
group (Tab with `?dev`), closed with Esc, styled like the other dev pages. Opening it switches the meter on,
and it stays on until the game is reloaded. Until a full bucket is in, it says how long it has measured. It
shows:

- **The diagram:** hole, haulers, stations, factories, miners, with an arrow per good, its width the amount
  an hour. Each arrow has its amount and its average price. A picker chooses all goods, or one.
- **Each actor's line:** earned, spent, left over per hour. Red below zero.
- **The loop line:** the surplus per ore, each share, and the break-even load against the real one.
- **The price ladder per good:** what it costs to make, what stations pay now (the lowest and the highest),
  what the hole pays. Red when made at a loss, or when the hole outbids a station short of it.
- **The hole's balance:** credits out for goods, credits in for fuel.

**4. Tests** *(built)*, on numbers and a small world the test builds itself, never the shipped files:

- `src/loop.test.ts`: a loop that works; haulers too empty; ammo that eats the ore; a station paying more than
  the next buyer gives; a part worth less than its ore; no hole price. The shares always add up to the surplus.
- `src/flowMeter.test.ts`: a miner's sale, a lane trip and a factory run are each booked once, with the right
  credits; the same seed with the meter on and off gives the same world; old buckets drop off.

**5. The report.** *(built)* `npm run flow` (`src/profile/flow.ts`) switches the meter on and adds the loop line, each
actor's line and the hole's balance to every hour it logs. Background only, never gates done.

**Stop here for the user to try.**

**As built, where it differs or adds:**

- The surplus is per ore mined, as if all the ore ammo leaves went to the hole at the loads measured. Trips are
  counted for whichever leg needs more of them: the ore down or the miner's fuel up.
- "Per ore mined" is measured from what miners sell, less what they bought to carry, not at the rock.
- A round trip counts only when it's whole: from one time at a hole to the next, per hauler.
- The hour is six full 10-minute buckets and the one under way, so 60 to 70 minutes.
- A factory has no account: its line is what it made less what it took, at its station's quotes.
- Also booked, so an account adds up: deposits, blueprints, delivery fees, services, and a defender's costs as
  its station's. Not booked: block deposits and their pay, locker rent, the pirates' own trades. The report says
  what an account moved by that the meter missed; in two hours of seed 2 that was nothing.
- The ladder's best use of a good is among goods only, not modules.
- The page has the time speed button too, since it covers the dev panel's. The world runs on behind it.

**First numbers** (hour 1, fuel on, seed 2; they agree with **Why**): fuel 0.52 and 0.16 ammo boxes an ore, the
hole's account up 7,066. A round trip burns 30 fuel for 2.4 goods down and 32 back, and needs 24 down to break
even. Surplus -39 an ore, nearly all of it the haulers'.

### Slice 2: what if

**6. Sliders on the Flow page.** *(built)* A **What if** panel starts from the measured numbers: the hole's prices, each
good's price, recipe amounts and yields, the margins, fuel per trip and the load. Moving one runs
`src/loop.ts` again and shows its answer beside the measured one, and **Back to measured** resets. It never
writes to the game or a file. **Copy numbers** puts them on the clipboard as text, to bring to the price talk.

**As built, where it differs or adds:**

- `src/whatIf.ts` holds what isn't the page: the deep copy of the measured input the sliders edit, a slider's
  reach, and the text **Copy numbers** copies. `src/whatIf.test.ts` tests those, including the plan's own try
  below, on numbers of its own.
- The panel stands below the tables, under a **What if** button in the header, so the page opens as it was.
- The sliders start from the numbers measured when the panel opened or last reset, not from the ones moving
  under them, and the panel says how long ago that was. The **Measured** column beside the tried one is that same
  snapshot, so the two differ only by what the sliders move, however long the world runs on behind the page.
- The margins are the answer, not a slider: each good's station margin and what making it adds at the hole are
  shown measured → what if, since they follow from the prices and recipes the sliders move.
- Everything `runLoop` reads has a slider, including goods nobody trades and numbers nothing has measured yet
  (the box alone, empty). That is how a what-if answers where the measurement still says "can't say".

## How we'll know

- `npm test` and `npm run build` pass, with the tests above in them.
- With the meter off, a seeded run is the same as before the change.
- The hour 1 report agrees roughly with the numbers under **Why**, if the world hasn't changed since. A big
  difference is looked into, not explained away.
- **Try it (slice 1):** `npm run dev`, open with `?dev`, switch fuel on in the dev panel, speed time up for a
  game hour with the page open (Tab, Traffic, **Flow**). Expect ore going to stations and little of it to the
  hole, fuel coming out, and haulers red. Judge: can you follow one ore from rock to hole, and see where the
  loop breaks?
- **Try it (slice 2):** set the round trip's load to 100 and an ammo box's ore to 0.3, and watch the surplus
  turn positive. The load is **goods taken down**; an ammo box's ore is the part recipe's **ore in**, at 0.15 for
  two parts a box.
  - *Read 2026-12-04* (P-66, fuel on, a 12-minute sample): it does **not** turn positive — the surplus goes from
    −6.5 to −3.2 and the hauler's share from −4.2 to −0.3, and then stops moving: past about 50 goods down the
    trips are set by the fuel the miner burns and the hauler brings back (`f / up`), not by the load. The numbers
    that do break the loop are 15 an ore at the hole (+1.5, hauler +2.6), 1.0 fuel an ore burned (+1.5, miner
    +1.3) or 60 goods back a trip (−0.6, hauler +0.5). So the load is the lever the plan expected, and the burn
    is the one that matters.

## Needs first

- The goods quotes (`src/pricing.ts`), lanes (`docs/lanes-prices-plan.md`) and factories
  (`src/factories.ts`): all exist.
- Nothing queued has to land first. Q-101 (lanes as lists of stops) changes `laneTrade`: whichever is built
  second fits the other.

## Not in this build

- **The price system** (Q-112): what a station pays, whether it may refuse your ore, where money enters, and
  how much the hole buys. Open, and decided with this view.
- **Sending excess parts, ammo and modules to the hole.** Today a factory stops at its target, so excess hardly
  arises, and lane haulers carry goods, not modules. The view shows it; the rule comes with the prices.
- The recipes for part A and ammo: tried, not decided.
- Fuel mined from fields, and running without holes: later (the user's picture).
- Anything a new player sees.
