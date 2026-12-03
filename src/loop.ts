/**
 * The ore and fuel loop as one pure function (`docs/flow-view-plan.md`, step 1). No sim in it: it
 * takes prices, recipes and what is burned, and answers whether the loop feeds itself. The Flow
 * page and the flow report hand it measured numbers, and its tests hand it their own.
 *
 * Everything is per ore mined. A miner burns fuel and ammo for it; ammo is made from ore, so some
 * of the ore goes there; a hauler takes the rest to the hole and brings fuel back. The surplus is
 * what the hole pays for that rest, less what the hole is paid for the fuel it all burned. The
 * prices in between share the surplus out and never change it: the shares add up to it.
 *
 * What can't be said is null with a reason, never NaN or a silent 0.
 */

/** A number, or why there is none. */
export type Said = { value: number } | { value: null; why: string };

/** What each side pays for one of a good and asks for one, or null when it doesn't trade it. */
export interface Prices {
  pays: number | null;
  asks: number | null;
}

export interface LoopGood {
  id: string;
  hole: Prices;
  station: Prices;
}

/** The part of a recipe the loop reads: `recipesFor`'s recipes fit it as they are. */
export interface LoopRecipe {
  makes: string;
  inputs: { item: string; n: number }[];
  yields?: number;
}

export interface LoopInput {
  goods: LoopGood[];
  recipes: LoopRecipe[];
  /** Which goods play the parts: what miners bring in, and what they burn. */
  ore: string;
  fuel: string;
  ammo: string;
  /** What a miner burns for each ore mined, or null when it isn't known. */
  perOre: { fuel: number | null; ammo: number | null };
  /** A hauler's round trip to the hole: the fuel it burns, and the goods it takes there (`down`) and brings back (`up`). */
  trip: { fuel: number | null; down: number | null; up: number | null };
}

/** What a good is best used for now: sold to the hole or a station, or made into something. */
export type BestUse = { use: "hole" | "station"; value: number } | { use: "make"; makes: string; value: number } | { use: null; value: null; why: string };

export interface GoodAnswer {
  id: string;
  /** What its inputs cost at what stations ask, for one. */
  cost: Said;
  /** What the hole pays for one. */
  atHole: Said;
  /** What making one adds at the hole's own prices: below zero, its inputs fetch more there than it does. */
  holeAdds: Said;
  bestUse: BestUse;
  /** What the next buyer gives for one, less what a station pays for it: below zero, the station loses on it. */
  stationMargin: Said;
}

export const LOOP_ACTORS = ["miner", "station", "hauler", "factory"] as const;
export type LoopActor = (typeof LOOP_ACTORS)[number];

export interface LoopAnswer {
  /** Ore that goes into the ammo for each ore mined. Above 1, ammo eats the ore. */
  oreToAmmo: Said;
  surplus: Said;
  /** Each actor's part of the surplus: they add up to it. */
  shares: Record<LoopActor, Said>;
  /** The goods a round trip must take to the hole for the surplus to be zero. */
  breakEvenLoad: Said;
  /** The miner's own test: the fuel it can afford for each ore, ammo paid for. It must burn less. */
  minerFuelLimit: Said;
  goods: GoodAnswer[];
}

const say = (value: number): Said => (Number.isFinite(value) ? { value } : no("the numbers don't add up to one"));
const no = (why: string): Said => ({ value: null, why });

/** Works with what's known: the first that isn't is the answer's reason. */
function from(parts: Said[], work: (values: number[]) => Said | number): Said {
  const values: number[] = [];
  for (const part of parts) {
    if (part.value === null) return part;
    values.push(part.value);
  }
  const result = work(values);
  return typeof result === "number" ? say(result) : result;
}

const known = (value: number | null | undefined, why: string): Said => (value === null || value === undefined ? no(why) : say(value));

/** The raw ore in one of an item, down its recipes. */
function oreIn(input: LoopInput, id: string, above: readonly string[] = []): Said {
  if (id === input.ore) return say(1);
  if (above.includes(id)) return no(`${id} is made from itself`);
  const recipe = input.recipes.find((each) => each.makes === id);
  if (!recipe || recipe.inputs.length === 0) return no(`${id} isn't made from ${input.ore}`);
  return from(
    recipe.inputs.map((each) => oreIn(input, each.item, [...above, id])),
    (each) => recipe.inputs.reduce((sum, { n }, i) => sum + n * each[i], 0) / (recipe.yields ?? 1),
  );
}

export function runLoop(input: LoopInput): LoopAnswer {
  const good = (id: string) => input.goods.find((each) => each.id === id);
  const holePays = (id: string) => known(good(id)?.hole.pays, `the hole has no price for ${id}`);
  const holeAsks = (id: string) => known(good(id)?.hole.asks, `the hole doesn't sell ${id}`);
  const stationPays = (id: string) => known(good(id)?.station.pays, `no station buys ${id}`);
  const stationAsks = (id: string) => known(good(id)?.station.asks, `no station sells ${id}`);
  const { ore, fuel, ammo } = input;

  const burned = known(input.perOre.fuel, "no ore mined yet, so no fuel per ore");
  const shot = known(input.perOre.ammo, "no ore mined yet, so no ammo per ore");
  const tripFuel = known(input.trip.fuel, "no hauler has made a round trip to the hole yet");
  const down = known(input.trip.down, "no hauler has made a round trip to the hole yet");
  const up = known(input.trip.up, "no hauler has made a round trip to the hole yet");

  // Without ammo burned it doesn't matter what ammo is made of.
  const oreToAmmo = shot.value === 0 ? say(0) : from([shot, oreIn(input, ammo)], ([boxes, each]) => boxes * each);

  // Round trips for each ore mined: enough to take what's left of it down, and enough to bring the
  // miner's fuel up, whichever is more. A trip does both.
  const trips = from([oreToAmmo, burned, down, up], ([eaten, f, d, u]) => {
    const left = Math.max(0, 1 - eaten);
    if (left > 0 && d <= 0) return no("haulers take nothing to the hole");
    if (f > 0 && u <= 0) return no("haulers bring nothing back from the hole");
    return Math.max(left > 0 ? left / d : 0, f > 0 ? f / u : 0);
  });
  const haulerBurns = trips.value === 0 ? say(0) : from([trips, tripFuel], ([n, f]) => n * f);

  // Ammo that takes more ore than there is leaves a lack of it, at what the hole pays for ore.
  const surplus = from([oreToAmmo, holePays(ore), holeAsks(fuel), burned, haulerBurns], ([eaten, pays, asks, f, h]) => (1 - eaten) * pays - asks * (f + h));

  // What each takes in less what it pays out. Each payment is one actor's cost and another's income,
  // so the sum is the surplus whatever the prices in between.
  const paysOre = stationPays(ore);
  const asksOre = stationAsks(ore);
  const paysFuel = stationPays(fuel);
  const asksFuel = stationAsks(fuel);
  // Ammo nobody burns costs nothing, whatever its price is or isn't.
  const paysAmmo = shot.value === 0 ? say(0) : stationPays(ammo);
  const asksAmmo = shot.value === 0 ? say(0) : stationAsks(ammo);
  const shares: Record<LoopActor, Said> = {
    miner: from([paysOre, burned, asksFuel, shot, asksAmmo], ([p, f, af, a, aa]) => p - f * af - a * aa),
    station: from([paysOre, asksOre, burned, paysFuel, asksFuel, shot, paysAmmo, asksAmmo], ([p, ao, f, pf, af, a, pa, aa]) => ao - p + f * (af - pf) + a * (aa - pa)),
    hauler: from([oreToAmmo, holePays(ore), asksOre, burned, paysFuel, holeAsks(fuel), haulerBurns], ([eaten, hp, ao, f, pf, hf, h]) => (1 - eaten) * (hp - ao) + f * (pf - hf) - h * hf),
    factory: from([shot, paysAmmo, oreToAmmo, asksOre], ([a, pa, eaten, ao]) => a * pa - eaten * ao),
  };

  // The load on the way down that just pays: the trips the rest of the money buys, with what's left of the ore in them.
  const breakEvenLoad = from([oreToAmmo, holePays(ore), holeAsks(fuel), burned, tripFuel, up], ([eaten, pays, asks, f, t, u]) => {
    const left = 1 - eaten;
    if (left <= 0) return no("ammo eats all the ore");
    const spare = left * pays - asks * f;
    if (spare <= 0) return no("mining alone burns more than the ore brings in");
    if (f > 0 && u <= 0) return no("haulers bring nothing back from the hole");
    const cost = asks * t;
    if (cost <= 0) return no("a round trip costs nothing, so any load pays");
    if (f > 0 && (f / u) * cost > spare) return no("too little fuel comes back on a trip for any load down to pay");
    return (left * cost) / spare;
  });

  const minerFuelLimit = from([paysOre, asksFuel, shot, asksAmmo], ([p, af, a, aa]) => (af > 0 ? (p - a * aa) / af : no("fuel costs nothing, so the miner can burn any amount")));

  return { oreToAmmo, surplus, shares, breakEvenLoad, minerFuelLimit, goods: input.goods.map((each) => goodAnswer(input, each, holePays, stationAsks)) };
}

/** A good on its own: what it costs to make, what it fetches at the hole, and its best use. */
function goodAnswer(input: LoopInput, good: LoopGood, holePays: (id: string) => Said, stationAsks: (id: string) => Said): GoodAnswer {
  const { id } = good;
  const recipe = input.recipes.find((each) => each.makes === id);
  const sum = (each: (id: string) => Said): Said => {
    if (!recipe) return no("nothing makes it");
    if (recipe.inputs.length === 0) return no("made from nothing");
    return from(
      recipe.inputs.map(({ item }) => each(item)),
      (values) => recipe.inputs.reduce((total, { n }, i) => total + n * values[i], 0) / (recipe.yields ?? 1),
    );
  };
  const cost = sum(stationAsks);
  const atHole = holePays(id);
  const holeAdds = from([atHole, sum(holePays)], ([made, inputs]) => made - inputs);

  // What one brings when it's made into something: what that fetches, less its other inputs.
  const made = (price: (id: string) => Said): { makes: string; value: number }[] =>
    input.recipes.flatMap((each) => {
      const mine = each.inputs.filter(({ item }) => item === id).reduce((total, { n }) => total + n, 0);
      if (mine <= 0) return [];
      const others = each.inputs.filter(({ item }) => item !== id);
      const value = from([price(each.makes), ...others.map(({ item }) => stationAsks(item))], ([fetches, ...costs]) => (fetches * (each.yields ?? 1) - others.reduce((total, { n }, i) => total + n * costs[i], 0)) / mine);
      return value.value === null ? [] : [{ makes: each.makes, value: value.value }];
    });
  /** What a product fetches from whoever pays most for it, the hole or a station. */
  const fetches = (item: string): Said => {
    const other = input.goods.find((each) => each.id === item);
    const offers = [other?.hole.pays, other?.station.pays].filter((each): each is number => each !== null && each !== undefined);
    return offers.length > 0 ? say(Math.max(...offers)) : no(`nobody buys ${item}`);
  };

  const uses: Exclude<BestUse, { use: null }>[] = made(fetches).map((each) => ({ use: "make", ...each }));
  if (good.hole.pays !== null) uses.push({ use: "hole", value: good.hole.pays });
  if (good.station.pays !== null) uses.push({ use: "station", value: good.station.pays });
  const bestUse = uses.reduce<BestUse>((best, each) => (best.value === null || each.value > best.value ? each : best), { use: null, value: null, why: "nobody buys it" });

  // After the station: the hole, what it's made into, or whoever burns it, who pays what the station asks.
  const next = made(fetches).map((each) => each.value);
  if (good.hole.pays !== null) next.push(good.hole.pays);
  if ((id === input.fuel || id === input.ammo) && good.station.asks !== null) next.push(good.station.asks);
  const stationMargin =
    good.station.pays === null ? no(`no station buys ${id}`) : next.length === 0 ? no("nobody buys it after the station") : say(Math.max(...next) - good.station.pays);

  return { id, cost, atHole, holeAdds, bestUse, stationMargin };
}
