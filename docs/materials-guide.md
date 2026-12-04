# Materials: how ores, parts and products fit, and how to add more

Written 2026-12-04, out of the starter system talk (Q-112, backlog S-113). The user's own calls are marked
*decided*; the rest is proposal. Numbers are first numbers, to adjust after play.

Read this before adding an ore, a part or a product, before placing a new station or field, and when a
recipe or a price looks wrong on the Flow view. The system as it stands works; this is how to grow it
without breaking it.

## The chain

Ore is mined from rocks, a station turns ore into parts, a shop turns parts into products (modules, ammo,
hulls), and what nobody wants goes down to the hole. Fuel comes up out of the hole. Every step is data: an
ore, a field's mix of ores, a part, a product and its recipe live in the files, never in code (*decided*).
A new material is a new item and its recipes.

## The starter system (*decided*)

The Planet, Planet II and the Moon, with six bases and the Moon port as the hole. It is very comfortable:
the player can get rich mining, trading and doing other jobs, and pirates can pick targets without things
breaking. Nothing in it may depend on a place outside it.

**Ores**, in order of how common. Carbon is the common stuff of every rock.

| Body | Its fields hold |
|---|---|
| Moon (the start) | carbon, some silicon |
| Planet | carbon, silicon, some iron |
| Planet II | carbon, iron, some nickel |

**What the hole pays for each ore** (*decided*, first numbers): carbon 10, silicon 14, iron 18, nickel 30.
Carbon stays at 10 because it is the beginner's living; nickel at three times carbon is the reason to go to
Planet II.

**Parts and where they are made.** One part per station.

| Part | From | Made at | Goes into |
|---|---|---|---|
| Carbon fibre | carbon | Moon | thrusters, bays, tanks, drones, hulls |
| Silicon carbide | silicon + carbon | Moon | guns, thrusters |
| Steel | iron + carbon | Planet | guns, bays, tanks, ammo, hulls |
| Silicon wafer | silicon | Planet | computers |
| Magnet coil | iron + nickel | Planet II | tractors, clamp |
| Circuit | silicon + nickel (silicon brought in) | Planet II | computers, tractors, drones |

**Products.** Each shop makes what it sells, from parts hauled in (*decided*). A family of modules shares
a pair of parts: about two thirds of its worth in the main part, a third in the second.

| Family | Main part | Second part |
|---|---|---|
| Guns (Gun 1, Gun 2, turret) | steel | silicon carbide |
| Thrusters (mains, reverse, strafe, turn) | silicon carbide | carbon fibre |
| Bays and tanks (drone bay and tank too) | carbon fibre | steel |
| Tractors and clamp | magnet coil | circuit |
| Computers (flight, nav, combat, command) | circuit | silicon wafer |
| Basic computer | silicon wafer | carbon fibre |
| Collector drone | carbon fibre | circuit |
| Ammo | steel, 1 into 10 boxes, 5 each (*proposal*, so it adds value) | |
| Hulls | carbon fibre | steel |

## Rules for adding

1. **Every recipe adds value.** What comes out is worth more than what goes in, at the hole's own prices.
   If the ore in a part fetches more than the part, nobody should make it (the loop test in
   `docs/flow-view-plan.md` checks this).
2. **The hole is the anchor** (*decided*). Every planet and moon buys ore and sells fuel at one price. A
   station's price is the hole's, less (buying) or plus (selling) the cost of the distance, set so a
   hauler's round trip pays its fuel at a quarter hold.
3. **Beginner gear stays local.** What a new player needs (Gun 1, the small bay and tank, thrusters, the
   basic computer, ammo) is made only from parts of the start's nearest bodies. A route that breaks must
   never strand a new player.
4. **The rare ore goes into the upgrades.** Each new, rarer material feeds gear that changes how you play,
   not gear that is just stronger. That is the pull to go farther (Quill's lesson: a far shop with the items
   that change how you play made the want).
5. **No product from one station.** A product needs parts from at least two places, so goods move and
   every stop has a reason to exist. The one exception is a single-part consumable like ammo.
6. **Every part has a use.** A new part goes into at least two families, or it waits until it does.
7. **Comfort comes before reach.** A new material comes in only once what is there is stable on the
   Flow view: no station starved, miners not sinking into debt.

## Where new materials go

**Inside the starter system first** (*decided*, the user's plan). Two harder-to-find fields round the main
planet hold red and blue crystals. They become spots for new stations, so the system grows from within.
Red crystals make the laser (`docs/laser-plan.md`); blue make a better tractor.

**Then the other planets** (*decided*, direction only). Stations go out to them and need supplying, then
bases on their moons and planets bring stability and comfort. Their materials lead to new parts, hulls and
possibilities: rarer metals such as gold and platinum, and fantastical ones such as red crystals (perhaps
ruby) and blue crystals.

**Placing one** (*proposal*):

- Rarer means farther, or harder to find, from where the player starts.
- A new ore comes with a field that holds it, mixed with the common ores, and a station near it that makes
  its plain part. An alloy that needs it can sit elsewhere and bring it in.
- A new part goes into a family that exists, as a second part or as a better tier, before it gets a family
  of its own.
- Name it for what it is, loosely real where that helps: the name should hint at what it goes into.
