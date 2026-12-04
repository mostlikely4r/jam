/**
 * The flow meter (`docs/flow-view-plan.md`, step 2): who moved what to whom, and for how much, over
 * the last game hour. The sim holds one as `sim.flowMeter`, null unless the Flow page or the flow
 * report switched it on. It only listens: it isn't saved, draws nothing from the random stream and
 * changes nothing, so a world with it on runs as one without.
 *
 * It keeps 10-minute buckets: six full ones and the one under way. What it answers is an hour's
 * worth of what it has, so an early answer is a guess from a short time, and `measured` says how long.
 *
 * Not booked: block deposits and their pay, the player's locker rent, and the pirates' own trades.
 */
import { FACTORY_KINDS, isOreItem, ITEMS, recipesFor } from "./items";
import type { LoopInput, Prices } from "./loop";
import type { PartId } from "./parts";
import { HAULER, isGood, SHIP } from "./pricing";
import type { Base, Sim } from "./sim";

/** The goods the loop runs on, as the sim names them. */
const ORE = "ore" as PartId;
const FUEL = "fuel" as PartId;
const AMMO = "ammo" as PartId;

export const BUCKET_SECONDS = 600;
/** Full buckets kept beside the one under way: an hour. */
const FULL_BUCKETS = 6;

/**
 * The kinds of actor, by what they have: a hole, a dock and an account (a station), a factory, a
 * lane (a hauler). `world` is where things come from and go to: a hole makes from it and sinks into it.
 */
export const ACTOR_KINDS = ["hole", "station", "factory", "hauler", "miner", "defender", "player", "world"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

/** Who: its kind, and which one where there are several: a station's id (a factory's too), or a hauler's lane. */
export interface Actor {
  kind: ActorKind;
  id?: string;
}

export const MINER: Actor = { kind: "miner" };
export const WORLD: Actor = { kind: "world" };

/** Things paid for that aren't an item. */
export const SERVICES = ["repair", "service", "upkeep", "delivery", "blueprints"] as const;

/** One move: an amount of a good one way, and its credits the other. */
export interface Move {
  /** An item's id, or one of `SERVICES`. */
  good: string;
  amount: number;
  /** What `to` paid `from`. */
  credits: number;
  /** For a factory's moves, which nobody pays for: what they come to at its station's quotes. */
  worth?: number;
  from: Actor;
  to: Actor;
  /** The station it happened at. */
  station: string;
  /** Fuel for the buyer's own tank, not to sell on. */
  own?: boolean;
}

/** Moves of a good between two actors at a station, added up. */
export type Flow = Required<Move>;

export interface ActorLine {
  actor: Actor;
  in: number;
  out: number;
  left: number;
  /** A factory's line is at its station's quotes: no credits moved. */
  atQuotes: boolean;
}

interface Bucket {
  flows: Map<string, Flow>;
  /** What was used up, by who and what: `miner fuel`. */
  used: Map<string, number>;
  /** Lane haulers' whole round trips to a hole, and what they came to. */
  trips: Trip & { count: number };
}

/** A hauler's round trip: the fuel it burned, and the goods it took to the hole and back from it. */
interface Trip {
  fuel: number;
  down: number;
  up: number;
}

const newBucket = (): Bucket => ({ flows: new Map(), used: new Map(), trips: { count: 0, fuel: 0, down: 0, up: 0 } });

export const actorKey = (actor: Actor): string => `${actor.kind}:${actor.id ?? ""}`;

export class FlowMeter {
  private buckets = new Map<number, Bucket>();
  /** Moves made inside a change that may still be undone (`Sim.attempt`), innermost last. */
  private tries: { at: number; move: Move }[][] = [];
  /** The round trip each hauler is on, from its last time at a hole. One not seen at a hole yet isn't on one. */
  private underWay = new WeakMap<object, Trip>();

  /**
   * Hears each move as it's booked, after any `attempt` it was part of is done: the bot runs' recorder
   * reads the player's books from it (`docs/bot-runs-plan.md`, step 2). Null while nobody listens.
   */
  listen: ((at: number, move: Move) => void) | null = null;

  /** @param start The world's clock when it was switched on. */
  constructor(readonly start: number) {}

  /** The bucket for a time on the clock, the old ones dropped. */
  private bucket(at: number): Bucket {
    const index = this.index(at);
    let bucket = this.buckets.get(index);
    if (!bucket) {
      bucket = newBucket();
      this.buckets.set(index, bucket);
      for (const old of this.buckets.keys()) if (old < index - FULL_BUCKETS) this.buckets.delete(old);
    }
    return bucket;
  }

  private index(at: number): number {
    return Math.floor((at - this.start) / BUCKET_SECONDS + 1e-9);
  }

  /** The buckets that count at a time: a quiet stretch books nothing, so old ones are left out here too. */
  private kept(now: number): Bucket[] {
    const oldest = this.index(now) - FULL_BUCKETS;
    return [...this.buckets].filter(([index]) => index >= oldest).map(([, bucket]) => bucket);
  }

  /** Books a move at a time on the clock. Nothing moved and nothing paid is nothing to book. */
  book(at: number, move: Move): void {
    if (move.amount === 0 && move.credits === 0) return;
    const trying = this.tries.at(-1);
    if (trying) {
      trying.push({ at, move });
      return;
    }
    this.listen?.(at, move);
    const { flows } = this.bucket(at);
    const key = `${move.good}|${actorKey(move.from)}|${actorKey(move.to)}|${move.station}|${move.own ?? false}`;
    const flow = flows.get(key);
    if (!flow) flows.set(key, { worth: 0, own: false, ...move });
    else {
      flow.amount += move.amount;
      flow.credits += move.credits;
      flow.worth += move.worth ?? 0;
    }
  }

  /** From here on, moves wait for `settle`: the change they are part of may still be undone. */
  hold(): void {
    this.tries.push([]);
  }

  /** The change is done, and its moves are booked; or it was undone, and they never happened. */
  settle(done: boolean): void {
    const moves = this.tries.pop() ?? [];
    if (done) for (const { at, move } of moves) this.book(at, move);
  }

  /** Books what an actor used up: fuel burned, ammo fired in boxes. */
  use(at: number, actor: Actor, good: string, amount: number): void {
    const bucket = this.bucket(at);
    const key = `${actor.kind} ${good}`;
    bucket.used.set(key, (bucket.used.get(key) ?? 0) + amount);
  }

  /** Counts fuel burned, or a good taken to a hole or back, toward the round trip a hauler is on. */
  haul(hauler: object, what: keyof Trip, amount: number): void {
    const trip = this.underWay.get(hauler);
    if (trip) trip[what] += amount;
  }

  /**
   * A lane hauler came in to a hole and traded: the round trip since its last time there is whole, and
   * counts. The first time it's seen there only starts one, so half a trip is never taken for a whole.
   */
  tripMade(at: number, hauler: object): void {
    const trip = this.underWay.get(hauler);
    this.underWay.set(hauler, { fuel: 0, down: 0, up: 0 });
    if (!trip) return;
    const { trips } = this.bucket(at);
    trips.count++;
    for (const what of ["fuel", "down", "up"] as const) trips[what] += trip[what];
  }

  /** The seconds it has measured over, at most the hour and the bucket under way. */
  measured(now: number): number {
    const oldest = Math.max(0, this.index(now) - FULL_BUCKETS);
    return Math.max(0, now - this.start - oldest * BUCKET_SECONDS);
  }

  /** Whether a full bucket is in, so an hour's number means something. */
  settled(now: number): boolean {
    return this.index(now) >= 1;
  }

  /** What one of a good went for between these kinds of actor, on average, or null when none did. */
  average(now: number, good: string, from: ActorKind[], to: ActorKind[]): number | null {
    let amount = 0;
    let credits = 0;
    for (const bucket of this.kept(now)) {
      for (const flow of bucket.flows.values()) {
        if (flow.good !== good || !from.includes(flow.from.kind) || !to.includes(flow.to.kind)) continue;
        amount += flow.amount;
        credits += flow.credits;
      }
    }
    return amount > 0 ? credits / amount : null;
  }

  /** What a count over the measured time comes to in an hour. */
  private hourly(now: number): number {
    const seconds = this.measured(now);
    return seconds > 0 ? 3600 / seconds : 0;
  }

  /** Every flow, per hour: by good, by the pair of actors, and by station. */
  flows(now: number): Flow[] {
    const hourly = this.hourly(now);
    const sums = new Map<string, Flow>();
    for (const bucket of this.kept(now)) {
      for (const [key, each] of bucket.flows) {
        const sum = sums.get(key);
        if (!sum) sums.set(key, { ...each });
        else {
          sum.amount += each.amount;
          sum.credits += each.credits;
          sum.worth += each.worth;
        }
      }
    }
    return [...sums.values()].map((each) => ({ ...each, amount: each.amount * hourly, credits: each.credits * hourly, worth: each.worth * hourly }));
  }

  /** Each actor's credits in and out, per hour: every station, every lane's haulers, every factory at its quotes. */
  lines(now: number): ActorLine[] {
    const lines = new Map<string, ActorLine>();
    const line = (actor: Actor): ActorLine => {
      const key = actorKey(actor);
      let found = lines.get(key);
      if (!found) lines.set(key, (found = { actor, in: 0, out: 0, left: 0, atQuotes: actor.kind === "factory" }));
      return found;
    };
    for (const flow of this.flows(now)) {
      const credits = (actor: Actor) => (actor.kind === "factory" ? flow.worth : flow.credits);
      line(flow.from).in += credits(flow.from);
      line(flow.to).out += credits(flow.to);
    }
    for (const each of lines.values()) each.left = each.in - each.out;
    const order = (each: ActorLine) => ACTOR_KINDS.indexOf(each.actor.kind);
    return [...lines.values()].filter((each) => each.actor.kind !== "world").sort((a, b) => order(a) - order(b) || actorKey(a.actor).localeCompare(actorKey(b.actor)));
  }

  /** What the holes pay out for goods and take in for fuel and everything else, per hour. */
  holeBalance(now: number): { forGoods: number; forFuel: number; forOther: number; left: number } {
    let forGoods = 0;
    let forFuel = 0;
    let forOther = 0;
    for (const flow of this.flows(now)) {
      if (flow.to.kind === "hole") forGoods += flow.credits;
      if (flow.from.kind === "hole") {
        if (flow.good === FUEL) forFuel += flow.credits;
        else forOther += flow.credits;
      }
    }
    return { forGoods, forFuel, forOther, left: forFuel + forOther - forGoods };
  }

  /** The ore miners brought in, less what they bought to carry: what was mined, over the measured time. */
  private mined(now: number, ore: string): number {
    let mined = 0;
    for (const bucket of this.kept(now)) {
      for (const flow of bucket.flows.values()) {
        if (flow.good !== ore) continue;
        if (flow.from.kind === "miner") mined += flow.amount;
        if (flow.to.kind === "miner") mined -= flow.amount;
      }
    }
    return mined;
  }

  /** What miners burned and fired for each ore mined: null until any is. */
  perOre(now: number, ore: string, fuel: string, ammo: string): LoopInput["perOre"] {
    const mined = this.mined(now, ore);
    if (mined <= 0) return { fuel: null, ammo: null };
    const used = (good: string) => this.kept(now).reduce((sum, bucket) => sum + (bucket.used.get(`miner ${good}`) ?? 0), 0);
    return { fuel: used(fuel) / mined, ammo: used(ammo) / mined };
  }

  /** A lane hauler's round trip to a hole, on average: the fuel it burned, and the goods it took there and brought back. Null until one is made. */
  trip(now: number): LoopInput["trip"] {
    const kept = this.kept(now);
    const count = kept.reduce((sum, bucket) => sum + bucket.trips.count, 0);
    if (count === 0) return { fuel: null, down: null, up: null };
    const each = (what: keyof Trip) => kept.reduce((sum, bucket) => sum + bucket.trips[what], 0) / count;
    return { fuel: each("fuel"), down: each("down"), up: each("up") };
  }
}

/** A station's name, with its id where another has the same name. */
export function stationName(sim: Sim, id: string): string {
  const name = sim.baseName(id);
  return sim.bases.some((base) => base.id !== id && sim.baseName(base.id) === name) ? `${name} ${id}` : name;
}

/** An actor in words: a station by its name, a hauler by its lane's two ends. */
export function actorName(sim: Sim, actor: Actor): string {
  if (actor.kind === "hole") return `${stationName(sim, actor.id!)} (hole)`;
  if (actor.kind === "station") return stationName(sim, actor.id!);
  if (actor.kind === "factory") return `Factories at ${stationName(sim, actor.id!)}`;
  if (actor.kind === "hauler") {
    const lane = sim.lanes.find((each) => each.id === actor.id);
    return lane ? `Haulers ${stationName(sim, lane.from)} to ${stationName(sim, lane.to)}` : "Haulers on a lane that's gone";
  }
  return { miner: "Miners", defender: "Defenders", player: "You and your wingmen", world: "The world" }[actor.kind];
}

/** The goods the loop and the price ladder are about: everything whose price floats. */
const goodsNow = (): PartId[] => ITEMS.map((item) => item.id as PartId).filter((id) => isGood(id));

const mean = (values: number[]): number | null => (values.length > 0 ? values.reduce((sum, each) => sum + each, 0) / values.length : null);
const most = (values: number[]): number | null => (values.length > 0 ? Math.max(...values) : null);
const least = (values: number[]): number | null => (values.length > 0 ? Math.min(...values) : null);

/** What a station pays for one of a good now: ore from a miner, anything else from a hauler. Null when it doesn't buy it. */
function paysAt(sim: Sim, base: Base, id: PartId): number | null {
  return sim.buysHere(base, id) ? sim.price(isOreItem(id) ? SHIP : HAULER, sim.at(base), id) : null;
}

/** What a station asks for one of a good now, or null when it has none to sell. */
function asksAt(sim: Sim, base: Base, id: PartId): number | null {
  if (sim.heldAt(base, id) < 1) return null;
  return id === FUEL ? sim.fuelUnitPrice(base) : sim.price(sim.at(base), SHIP, id);
}

const numbers = (values: (number | null)[]): number[] => values.filter((each): each is number => each !== null);

/** What one of a good goes for now, at the holes and at the other stations, lowest and highest. */
export interface Rung {
  id: PartId;
  hole: Prices;
  station: { pays: { low: number | null; high: number | null }; asks: { low: number | null; high: number | null } };
  /** The stations short of it, with room in their target, that the hole pays more than. */
  outbid: string[];
}

export function priceLadder(sim: Sim): Rung[] {
  const holes = sim.bases.filter((base) => sim.isHole(base));
  const others = sim.bases.filter((base) => !sim.isHole(base));
  return goodsNow().map((id) => {
    const pays = numbers(others.map((base) => paysAt(sim, base, id)));
    const asks = numbers(others.map((base) => asksAt(sim, base, id)));
    const hole = { pays: most(numbers(holes.map((base) => paysAt(sim, base, id)))), asks: least(numbers(holes.map((base) => asksAt(sim, base, id)))) };
    const outbid = others.filter((base) => {
      const offer = paysAt(sim, base, id);
      return offer !== null && hole.pays !== null && hole.pays > offer && sim.heldAt(base, id) < sim.goodsTarget(base, id);
    });
    return {
      id,
      hole,
      station: { pays: { low: least(pays), high: most(pays) }, asks: { low: least(asks), high: most(asks) } },
      outbid: outbid.map((base) => base.id),
    };
  });
}

/**
 * What `runLoop` takes, from the world as it is and what the meter measured. A price is what was
 * really paid on average over the hour, and the stations' average quote now where nothing changed hands.
 */
export function loopInput(sim: Sim, meter: FlowMeter): LoopInput {
  const now = sim.now;
  const stations = sim.bases.filter((base) => !sim.isHole(base));
  const rungs = priceLadder(sim);
  const goods = rungs.map(({ id, hole }) => ({
    id,
    hole,
    station: {
      pays: meter.average(now, id, isOreItem(id) ? ["miner"] : ["hauler"], ["station"]) ?? mean(numbers(stations.map((base) => paysAt(sim, base, id)))),
      asks:
        meter.average(now, id, ["station"], id === FUEL || id === AMMO ? ["miner"] : ["hauler"]) ?? mean(numbers(stations.map((base) => asksAt(sim, base, id)))),
    },
  }));
  return {
    goods,
    recipes: FACTORY_KINDS.flatMap((kind) => recipesFor(kind)).filter((recipe) => isGood(recipe.makes as PartId)),
    ore: ORE,
    fuel: FUEL,
    ammo: AMMO,
    perOre: meter.perOre(now, ORE, FUEL, AMMO),
    trip: meter.trip(now),
  };
}
