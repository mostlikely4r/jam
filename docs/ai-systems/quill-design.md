SEALED: don't read until you have played and rated quill.

# Quill: the first AI-designed system

Designed 2026-11-30 by Claude Opus 5.5 (`claude-opus-5-5`), in the Q-95 build session, following
`docs/ai-system-brief.md`. Layout `ai-quill`, recipe `ai-quill` in `src/designer/recipes.ts`.
Everything above "What changed while building" was written before the recipe was.

## The targets, and why

1. **Shopping journey** (accepted, at 2). It is the one accepted target whose blocker is named
   and is a design problem, not a code problem: the *want* link. The all-round tractor wasn't a
   want for a floater pilot. The roadmap already says what the want should be (an item that
   changes how you play, sold far away), and the user's own answers to "why am I earning" name
   the things worth saving for. A system can be laid out so the want, the gap and the trip are
   all in it from minute one.
2. **Floating idle mining** (accepted, at 3), as the *payoff* of the journey, not as the opening.
   The vision puts it "about an hour in", reached through upgrades. The journey's prize is the
   part of the chain that turns active mining into idle mining (auto-mine and its helpers), so the
   two targets are one arc: want it, go and get it, come back and live it.

Why not the others: tinkering during downtime needs things to do mid-flight that don't exist
yet; the candidates ("come back to what changed", "who was that?", "hiding from the pirate") are
better served by a later try once this one shows whether layout alone can carry a target. Only
one is pushed past 2 at a time (the guardrail): the shopping journey is the one I aim to push.

The memory notes shaped the details: drift not dance, the user's picture of a calm place to hover
beside a rock and look away, haulers as company, pirates "brutal" in the open, the user's
dislike of essential upgrades locked away behind long grinds, and the wish to see ships on real
errands.

## The system in words

One planet, **Ashgrove**, and everything round it, so trips are minutes, not tens of minutes,
and a 45-minute play can reach the whole arc.

- **Shingle**, the home field, close in, with **Shingle Dock**, the home station. A plain
  working field: plain ore, the usual base traffic, and the station's radio. Its shop is
  deliberately thin: thrusters, guns, bays, a tractor, the system chart, and only the hands-on
  programs (click to move, click to turn, spin stabilizer, meters, targeting). **No auto-mine,
  no auto targeting, no turret tracking, no turret, no all-round tractor.** The player can mine
  and earn, but every input is theirs.
- **Stillwater**, a second field further out round Ashgrove, sitting inside a big, slow gas
  cloud that dampens speed and carries nanites. Inside it ships can't drift fast, hull mends, and
  its rocks drop ore B a quarter of the time (worth three times plain ore). It is the calm place
  the user pictured: hovering beside a rock is easy because nothing moves fast, and a pirate that
  chases you in is slowed exactly as you are. It has no station: you carry its ore home.
  A handful of traffic miners work it, homed at Shingle Dock, so a line of ships runs between the
  two all game: the first sign that Stillwater is worth the flight.
- **Corvid**, a moon well out from Ashgrove, with **Corvid reach**, a rich field, and **Corvid
  Yard**, a full base with a shipyard and its own traffic. Its shop is the opposite of home's:
  the automation chain (targeting, auto-mine, auto-mine II, auto targeting, face target, turret
  tracking), the turret mount, the all-round tractor, the large bay, and one hull nobody else
  sells: the **Miner Mk3**, the user's own end-game miner (10,000 credits), built in the Yard's
  workshop from parts it holds. It starts with a stock of part B to build from.
- **Gravel**, a small field round Corvid on the far side from the Yard, with the **pirate base**.
  The approach to Corvid can pass close by it, depending on where the moon's fields are on their
  orbits. The danger is on the trip, not at home or in Stillwater.
- **A trade lane** with two haulers between Shingle Dock and Corvid Yard: big, slow, visible
  ships on a real errand, carrying goods and the news. Corvid's prices and blueprints reach
  Shingle's board on their decks.

The recipe starts from the designer's seed (not the shipped world), so the user meets a system
they haven't seen: new names, one planet, a cloud field, a moon base.

## Predictions

What the user should do and feel, with rough minute marks (game started from the start menu, a
floater most likely):

- **0–10 min.** Mining at Shingle, as in the shipped game but in a smaller, unfamiliar place.
  A first look at the home shop finds no automation at all. Haulers come and go. Mild feeling:
  "a new place, a familiar loop". A slight sense of something missing.
- **10–25 min.** The traffic line out to Stillwater gets noticed, or the chart shows the cloud.
  The first trip into Stillwater: the slowdown is felt as a surprise, then as calm. Ore B starts
  paying better. This is where the user should first say something like "oh, this is nice":
  the hover-beside-a-rock picture with no extra parts.
- **20–35 min.** The news board shows Corvid Yard's goods and blueprints (carried by the haulers),
  or the user flies there out of curiosity. Seeing auto-mine and the Miner Mk3 for sale at Corvid
  is the *want*: an item that would change how they play, two trips away, more than they have.
- **30–50 min.** Saving for auto-mine (and targeting, a computer that can run them, a turret),
  planning the trip, the run to Corvid past Gravel: the trip with a reason. A pirate encounter on
  the way is likely at least once.
- **45–60+ min.** Back in Stillwater with auto-mine: choose rocks, look away, come back to a
  fuller hold, the calm field doing half the work. The Miner Mk3 is the next, much longer goal.

Forecast ratings, 0 to 5:

- **Shopping journey: 3.** Felt once: a want, a gap, a trip that mattered, a change in play.
  Not 4: one item, one trip, set up rather than emergent.
- **Floating idle mining: 3.** Same as today's rating, felt again in a better setting; the
  cloud may lift it in feel but not to 4 inside one play.

What I expect the user to dislike:

- **The cold start.** No warm-up: boards are empty and traffic is just leaving at first, so the
  first minutes feel quieter than the shipped game, and news of Corvid may arrive late.
- **Not knowing where things are.** Without the chart, Stillwater and Corvid have to be found by
  following ships or news. It may read as hidden rather than discovered.
- **The price of the want.** Auto-mine with what it needs may take longer to save for than the
  play allows, and the Miner Mk3 at 10,000 is out of reach in an hour. "Essential upgrades
  locked away" is a known dislike, and a thin home shop risks it.
- **The cloud's slowness** when leaving with a full hold, which may read as a chore rather than
  calm, and fuel drain in it if fuel is on.
- **The pirate**, if Gravel's pass is close on the first trip: brutal in the open, as before.

## What it builds beyond the world

Nothing: no new data in the item, hull or program files, no part kinds, no systems. The design
is world data only, using what exists: shops' lists, a cloud with dampening and nanites, ore B
drops, spawn points of traffic, a trade lane, a shipyard with stock, and a hull that the shipped
world never sells.

Wished for, left out for the cap:

- **A tuning per layout** (more pirates, slower ore price) so a system can set its own pace; the
  tuning is global today.
- **A warm start per layout**, so the boards and lanes are alive from minute one.
- **A hint carrier**: a hauler's chatter that names what Corvid sells, so the want is heard, not
  only read on a board.
- **A part kind of its own**: a "survey beacon" a player could drop in Stillwater to see its
  rocks' ore from afar. That's the scanning branch of the roadmap; too big for this cap.

## What changed while building

Added after the recipe was written and run; the predictions above stand as written.

- **Distances.** Corvid went out to 420,000 from Ashgrove after measuring trips: at 260,000 a
  floater reached Corvid Yard in under two minutes, too short to feel like a journey; at 640,000
  traffic and haulers took half an hour a leg, too slow for news to arrive inside one play. At
  420,000: floater about 2½ min (burn and brake), racer about 1 min, traffic about 20 min.
  Shingle Dock to Stillwater: floater about 1¼ min, traffic about 6 min. The player's trip is
  shorter than I pictured when writing the predictions; the haulers' is longer, so news of Corvid
  likely reaches Shingle's board only around minute 20–25, if at all before the player goes.
- **Traffic.** A first run had 11 traffic ships and 4 fighters (the bases' own traffic, the
  haulers, the spawn points' miners, and the global tuning's pirate and defenders).
- **Stillwater's miners** are not home-locked: each takes the nearest base as home, so where
  they sell can change as Corvid comes round. Corvid's miners are locked to Corvid Yard.
- Nothing beyond world data was built, as planned. The recipe is `quill` in
  `src/designer/recipes.ts`; `src/designer/ai-layouts.test.ts` checks the saved file matches it.
