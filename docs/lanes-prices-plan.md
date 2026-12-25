# Lanes and prices plan (spec C)

Written 2026-11-27, from a product talk with the user (roadmap steps 6–8, `docs/roadmap.md`).
Its rule that a lane has two ends was scrapped on 2026-12-02: see `docs/lane-stops-ride-plan.md`.
Slice 1 (steps 1–3) built 2026-11-28; slice 2 (steps 4–6) built 2026-11-29.
Items marked *decided* are the user's calls; the rest is proposal, open
to veto. The words (frame, mount, part, capability, owner, account) are in `docs/framework.md`.
This plan sits on spec A (`docs/station-frames-plan.md`, Q-51), spec B1
(`docs/recipes-factories-plan.md`, Q-52 and Q-53) and the pricing plan (`docs/pricing-plan.md`,
Q-23). It replaces B1's stand-in hauler route, which was written as temporary for this spec.

## Why

After B1, goods are really made and really short, but they move along a stand-in: each base has
one hauler that arrives every `haulerInterval` from its nearest supplier, carrying whatever the
base asks for, at today's fixed prices. Nothing decides where goods *should* go, and a shortage
says nothing to anyone. The ammo plan (`docs/ammo-plan.md`) and fuel step 3
(`docs/fuel-plan.md`) make shortages cost a station its miners. That only means something if
supply answers shortages, and can fail to.

Spec C gives the flow a market. Lanes are drawn by hand, haulers run them on their own account,
prices rise where stock is short, and traders chase the gaps. Then it makes the flow watchable:
lines on the dev map and a long run that logs it.

Premises: the shape is the user's own design (the roadmap talk and this one). The numbers are
guesses: how far prices swing, the spread, a hauler's starting credits, and the default lanes.
That's why slice 1 stops for the user to watch the network run before traders and the records
are built on it.

## The picture

**Who owns a hauler** (*decided*: on its own account)

- **A hauler is a privateer.** It has its own account (spec A's accounts), buys where goods are
  cheap and sells where they're dear. Prices steer it (*decided*).
- **A hauler that can't make a trade pay waits** (*decided*, for now). It sits docked at its end
  and never trades at a loss, checking again every so often (proposal: 30 s). Nothing vanishes,
  no money comes from nowhere, and an idle hauler at a dock is the sign of a dead lane.

**Lanes** (*decided*: authored in the system designer; lanes plus traders)

- **A lane is two stations and a number of haulers** (*decided*: "C", lanes keep their own
  haulers). The user draws it in the system designer and sets the count. Proposal: a new world
  node kind `lane` in `src/designer/world.json` with `from`, `to` (station node ids) and `haulers`,
  drawn on the designer's map as a line between the two, edited on its own page like other nodes.
- **A lane's haulers shuttle between its two ends and never leave it** (*decided*). At each end
  they choose *what* to carry by margin (below).
- **Default lanes** (proposal, designer configuration; the user changes them in the designer):
  - home Station ↔ Planet base, 1 hauler: ore out, parts and ammo back;
  - home Station ↔ moon port, 1 hauler: fuel and blueprints;
  - Planet base ↔ moon port, 1 hauler;
  - Ringside ↔ Planet base, 1 hauler.
- **A lane hauler that's lost** (wrecked by pirates) is replaced after a while (proposal:
  `laneRespawn`, 600 s) with fresh starting credits (proposal: 2,000), money from outside the world,
  booked like other outside money. Who pays for a new hauler belongs to the privateer direction
  below.

**How a lane hauler trades** (proposal for the rule; *decided*: it knows its two ends live)

- **It knows both its ends' prices live** (*decided*): it's the backbone, so it never runs on
  stale news.
- **At an end:** it sells what it carries to this end where the price beats what it paid. Then
  it buys, from this end, the goods that sell for more at the other end, best margin per bay cell
  first, until the bay is full or its credits run down to a reserve (proposal: enough for a tank
  of fuel and one restock of ammo). Then it flies.
- **No margin either way:** it waits (*decided*).
- **Its own fuel and ammo:** lane haulers fly with tanks and refuel at their ends like any ship.
  This is where the fuel plan's "the hauler's own tank" lands.
- **Blueprints on order** (B1's funding flow, unchanged up to the order): a funded blueprint
  becomes a want at the station, at the hole's price plus a delivery fee (proposal: 20%). A lane
  hauler with an end at a hole buys it there and delivers it, paid by the station. If no lane
  reaches a hole, a trader can bring it by news.

**Traders** (*decided*: "C", traffic now, dedicated traders later)

- **Today's traffic miners trade when it pays better** (*decided*). Today's trade run
  (`chooseTrade` and `trade` in `src/pilot.ts`, rolled by `tradeChance`, buying ore at a deposit
  or the pirate base) becomes a choice by earnings (proposal): at a dock, a miner compares what
  mining earns it (its own average credits per minute over its last few loads) with the best trade
  it knows of (margin × bay room ÷ trip time, from news). It trades when that's better by a margin
  (proposal: 20%), and decides again at its next dock. A trading boom means fewer miners on the
  rocks, and that shows.
- **Any station, deposit or the pirate base can be a source or a buyer** for a trade, by price.
- **Dedicated trader ships** arrive later with Q-19's AI hulls and spawn points (*decided*), not
  in this build.

**What traders know** (*decided*: by news)

- **Traders steer by news** (*decided*), today's `Report`s that ships and station boards swap at
  every dock and drop after `newsLife`. A trader may race to a shortage and find it already filled.
- **Boards post goods prices** (proposal): at every dock swap a station's board adds a report for
  each good it trades, its sell price and its buy price (a `buys` field next to `price` on
  `Report`), seen now. Today a board only posts the modules nobody else sells.
- **The player reads the same news** in the dock, as they do today (proposal). Nothing new to
  learn: a fresh report is simply worth more.

**Prices from stock** (*decided*: goods now, modules later from their inputs)

- **On Q-23's one price function** (`price(seller, buyer, item, amount)` and `worth(item)`,
  `docs/pricing-plan.md`). Spec C adds stock to it for goods and changes nothing else in it.
- **Goods float** (*decided*): ore, parts, fuel, ammo and blocks (items of type `ore`, `part`,
  `ammo`, and the block). Modules, hulls and programs keep Q-23's flat rule.
- **Modules follow later** (*decided*): once factories make them from goods, a module's price comes
  from what its inputs cost. Not in this build.
- **The swing** (proposal, tuning): a station's quote for a good is its worth × a factor of its
  stock against its target (B1's targets, the station's wants):
  - at target, 1×; empty, 2×; at twice the target or more, 0.5×;
  - straight lines between those points.
- **The spread** (proposal): a station sells a good at its quote and buys at its quote ×
  `goodsBuyShare` (proposal: 0.9). Haulers earn between stations whose stocks differ, not at one
  station. Q-23's 60% buy-back stays for used modules, hulls and programs.
- **A station buys only what it wants:** a good it has no target for, it doesn't buy.
- **Holes stay fixed** (B1, *decided*): a hole trades anything at its worth, never floating.
- **Ore from miners** (proposal): Q-23's standing ore contract becomes "the station's ore quote",
  paid in full (no spread), so mining income follows the station's need.
- **Miners pick where to sell ore** (proposal): leaving a field with a full bay, a miner sells
  where its news says ore pays best, minus the trip, within a safe fuel range, with its home
  counted a little higher (proposal: 10%). Today it sells at the nearest station.
- **The pirate base and deposits** keep their prices (`depositPays`, `depositSells`,
  `blackMarketShare`) as Q-23's contracts.

**Out of view** (proposal, from the simulation levels design)

- **A lane hauler's trip is a trip record** (`TripRecord` in `src/sim.ts`, a new goal `lane`):
  it departs, arrives by route time, and trades at arrival against the end's real storage and
  prices. A trader's trade is the existing `trade` record, now with prices.

**Watching it** (roadmap step 8)

- **The dev map** (`src/chart.ts` with `?dev`) draws each lane as a line between its stations,
  thicker by goods moved in the last hour, with a dot for each hauler on it and a mark on an idle
  one. B1's station cards add each good's quote.
- **A no-player flow log** (background only, never gates done): a new `src/profile/flow.ts` runs
  hours of game time and logs per station, per hour, its stocks and quotes, miners moved in and
  out, trades made and hauler waits, to `docs/parity-log.md`. Starving is measured, never a
  failure (*decided*, roadmap).
- **A warm start** (roadmap open end): the warm-up that already makes `src/start.json` (`npm run
  warm`, the designer's "Warm up a start" button, `npm run world`) runs long enough that every lane
  has made a round trip, so a new game starts with stocks and haulers in motion.

**Must not rule out: going broke and getting bought** (*decided* direction, not built)

The user's direction is a privateer system: every actor has its own account, and an actor that
goes broke gets bought. A station buys a broke hauler, a station buys another broke station, a
planet buys a station and later auctions it to a new actor. Parked as S-87. This build must leave
it open: **a hauler's owner and a station's owner are data that can change hands**, never fixed
when the entity is made, and a lane counts haulers without owning them.

## The build

Two slices, every step committed on its own.

### Slice 1: prices, lanes, lane haulers

**1. Prices from stock.** *Built 2026-11-28.* In Q-23's `price`: the goods quote, the spread, holes fixed, a station
not buying what it doesn't want, ore from miners at the quote. The dock and shop show the quotes.
B1's station dev cards add each good's quote. Tuning lines (tab menu): the three swing points and
`goodsBuyShare`. Today's hauler contracts (`haulerMarkup`, "station buys from its hauler") stay
until step 3 removes the stand-in.

As built: a station side carries its `Market` (`Sim.at(base)`); a station's target for a good
(`Sim.goodsTarget`) is the largest that applies of `oreTarget` (new, 200, where its trade point buys
ore), `stationPartsTarget` for part A, its fuel target (fuel on, not a fuel maker), `itemTarget` for
its workshop's inputs, and its to-stock factories' targets. A station is a hole when it has a hole
factory. Refuelling at a dock costs `fuelPrice` times the fuel factor, so the slider stays. The
dock's ore offer quotes each ore on the stock with the ones before it in. Tests that read a fixed
ore or fuel price now run with flat quotes (`quoteEmpty` and `quoteFull` at 1).

**2. Lanes in the designer.** *Built 2026-11-28.* The `lane` node in `src/designer/world.ts` and `world.json` (with
`npm run world` after), its page and its line on the designer's map (`src/designer/designer.ts`),
passed to the game through the layout (`src/designer/link.ts`). Add the default lanes. The dev map
draws lane lines.

As built: lanes are a top-level `lanes` list in `world.json` (id, `from`, `to`, `haulers`), not a
node in the orbit tree, since a lane has no orbit; its ends are the game's station ids
(`<node id>:<copy>`). They're edited on each station's page (a "Trade lanes" group: the station
at the other end, the hauler count, add and delete) and drawn on the designer's map, brighter for
the selected station's, dashed with no haulers. The layout passes them on (`lanesFor`,
`Sim.setLanes`), dropping any whose end isn't a station. Lanes aren't saved; the layout has them.

**3. Lane haulers.** *Built 2026-11-28.* A lane spawns its count of haulers at its `from` end, each with its own
account and starting credits, flown in view like traffic (proposal: a `LanePilot` in
`src/pilot.ts`, on the hauler's current hull and berth). They trade as under **How a lane hauler
trades**, refuel and restock ammo like anyone, wait when nothing pays, and are replaced after
`laneRespawn` when lost. Blueprint orders become wants that lane haulers fill. Remove B1's stand-in
route (supplier by capability, the per-base hauler every `haulerInterval`) and the hauler
contracts it used. Fuel step 3 and the ammo plan, if built by then, keep working: their "the
hauler brings it" tests now run over a lane. The dev map shows hauler dots and idle marks.

As built (the user's call on 2026-11-28: a real ship, flown all the way, over keeping the old
freighter with a timed trip between its ends):

- **A ship on a new hull.** `src/hulls.json` gains a "Hauler" hull, used by `hauler` (a new hull
  use), with two large tanks and a large bay; the game takes the first hull marked for that use. It
  is ship-sized like every ship (`SHIP_RADIUS`), so it docks at the dock like traffic, not at the
  berth; the user can reshape it in the hull designer. The old freighter's art, the berth flight
  and the per-base timer are gone, with `haulerFirst`, `haulerInterval`, `haulerMarkup` and the
  two hauler contracts.
- **`LanePilot`** (`src/pilot.ts`) holds at its end's dock while it trades, loads
  (`haulerLoadRate` items a second) or waits, and otherwise flies to the other end with traffic's
  route skills, at `laneCruiseSpeed` (1500, new). Its cargo is counted by item, with what it paid
  for each lot, not laid out in its bay. It refuels and is repaired at its ends like anyone, from
  its own account (`Sim.accountOf`, so a new owner's account once it has one).
- **The trade** (`Sim.laneTrade`): blueprints for this end handed over (the station pays the
  hauler's price plus `laneDeliveryFee`, 20%); goods sold one at a time while the price beats
  what was paid; then the other end's ordered blueprints bought here, then goods one at a time by
  the best margin per cell, each on prices with what's moved so far counted, until the bay
  (`haulerVolume`) is full or its credits are down to the reserve (a tank at this end's fuel price,
  with fuel on). It goes when what it carries sells there for more than it paid, or the other end
  has a load worth bringing back; otherwise it waits (`laneWait`, 30 s, new) and asks again.
  Lane trades go by the station's targets and storage, not its trade point (which lists only ore
  on the station frame, and is what miners sell through).
- **Blueprints.** A module's blueprint a lane will fetch (a lane with haulers ends at the station
  and some hole makes it) is paid for on delivery: what was funded for it goes to the station when
  it's ordered. A station no lane serves still gets it at once, out of nothing, as before; program
  and drone blueprints come with any lane hauler there. Ringside's only lane goes to Planet base,
  which is no hole, so its module blueprints wait until traders (step 4) can bring them.
- **Lost and replaced.** A wrecked lane hauler is gone with its cargo (booked in the ledger) and
  its lane gets a new one at its first end after `laneRespawn` with `laneStartCredits`. A lane
  removed or turned down in the designer drops the extra. Dev panel (Haulers): "Wreck the nearest
  lane hauler".
- **Always flown** in this slice (`farside.ts` says so; step 5 makes them records). They don't
  wake fields: only the camera, traffic, drones and fighters do, so haulers parked at four stations
  don't keep four fields of rocks moving (that had doubled the step's cost).
- **Watching.** The dev chart draws a dot per lane hauler, ringed while it's idle; each station's
  dev card lists its lanes with their haulers and how many are idle. The station's tooltip and the
  shop's heading show the next lane hauler's arrival.
  After the first play (I-1, 2026-11-29): lane haulers weren't drawn in flight at all, only on the
  dev chart. They now draw like traffic in a freighter tan, with an off-screen pointer of their
  own. They flashed in and out, so `laneCruiseSpeed` went from 1500 to 400 (traffic cruises at
  350) and `haulerLoadRate` from 8 to 2 items a second, so a docked hauler visibly sits there.
- **Saves:** version 16. Lane haulers keep their ship, lane, where they're bound, cargo, what they
  paid and their wait; lost ones keep their replacement time. An older save drops the stand-in and
  spawns the lanes' haulers fresh.
- **Tests** that read the stand-in now run over a lane: `standin.test.ts` (lane haulers: margins,
  no loss, reserve, loss and replacement, owners, saves), `items.test.ts`, `fuel.test.ts`,
  `pilot.test.ts`, `stations.test.ts`, `turnaway.test.ts`.

**Stop here for the user to try.** Watch the network for a while on the dev map. Do goods reach
the home Station? Does a hauler idle where it should, and do the quotes read? The swing, the
spread, the starting credits and the default lanes get tuned here, before traders lean on them.

### Slice 2: traders, out of view, the log

**4. Traders and news prices.** *Built 2026-11-29.* Boards post goods prices (`Report.buys`). Traffic chooses mining or
trading by earnings, and trades between any two sources and buyers by news, replacing the
`tradeChance` roll. Miners choose where to sell ore. Radio chatter for a trade run is optional
(proposal: none in this build).

As built:

- **Boards.** At every dock swap a station's board posts, for each good it holds one of or buys, a
  report with `price` (what it sells one at) and `buys` (what it buys one at, 0 if it doesn't),
  seen now (`isGoodsReport`). Prices travel with ships like other news, but nobody says them on
  the radio: only word of a module is worth a line. The dock's news board shows them as "sells at
  …, buys at …". Lane haulers swap news at their ends too, flown or as records, so prices travel
  along the lanes; without that, word of other stations hardly moved, since miners sell at home.
- **Traders** (`Sim.bestTrade`, `DronePilot.chooseTrade`). At a dock, once it has swapped news
  there, traffic weighs the best trade it knows of: bought at a deposit or the pirate base at their
  standing prices (known to all, live stock), or at a station by its news, and sold at a station
  whose news says it buys for more. Each is worth its margin on as many as fit and it can pay for
  (keeping `trafficBuffer`), over a rough trip (straight-line distance at its cruise, plus 30 s for
  the two stops), within its fuel. It trades when that beats its mining rate, the credits a second
  its last four mined loads earned, by `tradeEdge` (0.2, new; `tradeChance` is gone). With no mined
  load yet it mines. A trade's own sale doesn't count toward its mining rate.
- **What traffic carries:** ore, and parts but fuel and blocks (fuel and ammo would mix with its
  own tanks and boxes; blocks go by clamp). Bought ore is an ordinary haul to the trade's station
  (`sellAt`), and nothing else's dock buys it on the way. Bought parts are carried (`carrying`)
  and sold there at whatever the station pays by then: a race lost to a filled shortage is a loss.
  What the buyer won't take goes home and is left in storage at the plain buy share, so no bay
  fills with a load nobody wants. At a station it buys one at a time while each costs less than it
  means to sell for. A load bought at a station is never sold back there: the pilot keeps the station it
  came from (`boughtAt`, saved with where the load sells), `Sim.oreSale` takes nothing back there, and
  `Sim.unloadOre` keeps the load aboard there (Q-149).
- **Miners pick where to sell ore** (`Sim.oreBuyer`): leaving a field with a load, the station
  whose news pays most for what's aboard, less the trip at its mining rate, within fuel, home
  counted `homeOreBonus` (0.1, new) higher. Docked, damaged or short of fuel, it sells at the
  nearest as before, and a far buyer is dropped if it runs low on the way.
- **Saves** (version 20): traffic's carried parts, mining rates and a bought load's flag; lane
  records; the lane log. A version 19 save loads with traffic mining first and nothing bought.

**5. Out of view.** *Built 2026-11-29.* The `lane` trip record. Trade records with prices. `src/farside.ts` gets the
lane hauler and its trade (in view: flown; out: records), and the test that guards that table
passes.

As built: out of view, by the same distances as traffic, a lane hauler is a `lane` record
(`Sim.recordLanes`): a leg to the end it's bound for by route time, then a stay `docked` there
(a new record stage), where it swaps news, refuels and is mended from its own account, and trades
against the station's real storage and prices (`laneTrade`). It stays for its loading time, or
waits `laneWait` and asks again, as a flown one does. The camera, or a flown fighter nearby, makes
it a ship again; a pirate keeping watch out of view can spot one, as it spots traffic. A trader's
record buys at a station in its dock, then takes a `dock` leg to where it sells.

**6. Watching.** *Built 2026-11-29.* The flow log (`src/profile/flow.ts`), the lane line thickness by goods moved, and
the warm start made long enough for a round trip on every lane.

As built: `Sim.laneLog` keeps what each lane's haulers moved at their ends over the last hour; the
dev chart draws a lane 1.5 px wide with nothing, thicker with the square root of what moved
(`laneWidth`, at most 8), and the station's dev card says how many moved this hour. `npm run flow
-- [hours] [seed] [--fuel]` runs the shipped world with the player parked far off, so everything
runs as records, and logs per game hour each station's goods (held/target @quote), miners moved
and traffic, each lane's haulers, idle ones and what it moved, and the hour's trader runs and lane
waits, newest first in `docs/parity-log.md`. The warm start runs its 60 minutes and on, at most 60
more, until every lane has made a round trip (come in to an end three times, its spawn the first)
or has settled with its haulers idle: a dead lane never round-trips, and waiting is its state.

### Saves

One more `SAVE_VERSION` than whatever it is when this is built (B1 13, the ammo plan 14, fuel
step 3 one more), in step 3: lane haulers as ships with their accounts, their lane and their
waiting state. In step 4: reports' `buys`. Lanes live in `world.json`, not the save. An older
save: the stand-in hauler is dropped, and the lanes spawn their haulers fresh.

## How we'll know

- **Unit tests** (new, `src/lanes.test.ts` and `src/prices.test.ts` unless suites fit better):
  - Quotes: at target 1× worth, empty 2×, at twice the target 0.5×, straight between. The station
    buys at the quote × `goodsBuyShare` and doesn't buy what it has no target for. A hole's price
    never moves. Modules keep Q-23's flat rule.
  - A miner selling ore gets the station's ore quote.
  - A lane hauler at an end sells what pays, buys the best margin per cell first, keeps its
    reserve, and waits when nothing pays, without trading at a loss. It refuels at its ends.
  - A wrecked lane hauler is replaced after `laneRespawn` with fresh credits.
  - A funded blueprint is fetched from the hole by a lane hauler and paid for by the station.
  - A trader picks trading over mining only when a known trade pays better by the margin, steers
    by news (a stale report can send it to a filled shortage), and decides again at its next dock.
  - Out of view: a lane record arrives by route time and trades against real storage.
  - Owners: giving a hauler or a station a new owner mid-game leaves it working, trading from the
    new owner's account (the must-not-rule-out, guarded by a test).
- **Existing suites:** `stations.test.ts`, `shop.test.ts`, `sim.test.ts`, `farside.test.ts`,
  `records.test.ts`, `pilot.test.ts`, `save.test.ts`, `designer/world.test.ts` and the B1, fuel
  and ammo suites pass. They change only where they read the stand-in route or a fixed goods price.
- **The flow log** (background): a few hours with no player, logged per hour. A station starving
  is measured, never a failure.
- Full check: `npm test`, then `npm run build`.

**Try it (slice 1):** `npm run dev` with `?dev`, open the chart (C). The four lanes show as lines,
with a hauler dot moving on each. Dock at the home Station: the shop's goods show prices, and part
A costs more when the station's card shows its bar low. In the system designer, turn Planet base's
ore factory off and speed up time: part A's quote climbs at the Station, and the Station–Planet
base hauler ends up idle at Planet base with nothing worth carrying.

**Try it (slice 2):** the same, a while longer (Tab menu: `tradeEdge` and `homeOreBonus` under traffic). Some miners stop mining and run goods between
stations, chasing the quotes. Read the news in the dock: goods prices from other stations, with
how old they are. Then start `npm run flow` (step 6 adds the script) in the background and read
the hours in `docs/parity-log.md`.

## Needs first

- **Spec A built** (Q-51): owners and accounts, storage, trade points. Queued, not built.
- **Spec B1 built** (Q-52, Q-53): factories, holes, targets, the dev cards, and the stand-in route
  this replaces. Queued, not built.
- **Q-23 built** (`docs/pricing-plan.md`): the one price function, `worth`, contracts. Queued, can
  run now that this spec is written. Step 1 waits for it.
- News (`Report`, boards, `newsLife`), trip records, the warm start and the system designer exist.
- The ammo plan (Q-54, Q-55) and fuel step 3 (Q-7, Q-56) are not needed first. If they're built
  first, step 3 moves their supply onto lanes.

## Not in this build

- **Going broke and getting bought** (S-87): stations buying broke haulers or stations, a planet
  auctioning a station to a new actor. Operations and factions.
- **Dedicated trader ships** on their own hulls and spawn points: Q-19.
- **Module prices from their inputs:** once modules are made from goods in the shop's eyes.
- **A transport AI that draws lanes, and a network that grows:** S-85.
- **Haulers landing on a body** (fuel plan's 2026-11-11 call): if a lane ever ends at a body.
- **The pirate base's real supply** (raids, the black market): S-86.
- **Chatter for trade runs.** A trade run to a station says nothing on the radio; one to a deposit
  or the pirates still has its old outbound line.
- **Traffic trading fuel, ammo or blocks:** lane haulers carry those; traffic's tanks and boxes
  would need telling apart from cargo first.
- **Traders weighing a real route:** a trade is costed by straight-line distance at cruise, cheap
  enough to weigh every pair at every dock. The flow log shows whether that misleads them.

## Not doing

- **No money from nowhere to keep a lane running.** A hauler that can't trade at a profit waits
  (*decided*); only a lost hauler's replacement brings outside money, for now.
- **No live prices for traders.** Traders go by news; only lane haulers know their two ends live
  (*decided*).
- **No floating prices for modules, hulls or programs** in this build (*decided*: goods now).
- **No station-owned haulers.** Haulers trade on their own account (*decided*).
