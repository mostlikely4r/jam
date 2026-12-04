/**
 * One idea of price (`docs/pricing-plan.md`). `worth` is a thing's own number; `price` is what it
 * goes for between two sides, and every trade in the game gets its number here. A screen calls it
 * to show a number; the code doing the trade moves the credits.
 *
 * `price` starts from worth, applies the contract between the two sides if one covers the thing,
 * and otherwise the default rule: a station sells at full worth and buys at a share of it
 * (`stationBuyShare`). A module carries its wear: a damaged one goes for half, a destroyed one for
 * nothing, whoever buys it.
 *
 * Goods (ore, parts, fuel, ammo and blocks) float at a station with a market
 * (`docs/lanes-prices-plan.md`, step 1): its quote is worth times a factor of its stock against its
 * target, it sells at the quote and buys at the quote times `goodsBuyShare`, and it doesn't buy a
 * good it has no target for. A hole's market is fixed: it trades every good at worth.
 */
import { brokenAt, DEFAULT_BROKEN_AT, hullDefaults, hullInfo, type Module } from "./fitting";
import { fullCharges, hullBlueprintFor, isOreItem, itemDef } from "./items";
import { isProgram, partOf, type PartId, type ShipModel } from "./parts";
import type { Tuning } from "./tuning";

/**
 * What a station's goods quotes read: how much of a good it holds and its target for it. A fixed
 * market (a hole) trades every good at worth, whatever it holds.
 */
export interface Market {
  fixed: boolean;
  held(id: PartId): number;
  target(id: PartId): number;
  /** Where a good's price may not go at this station, whatever its stock (`docs/starter-system-plan.md`, step 3). None: the quote alone. */
  bounds?(id: PartId): Bounds;
}

/**
 * The limits on a station's price for a good, set from the hole (`docs/starter-system-plan.md`,
 * step 3): it never buys below `buyFloor` (the hole's ore price less the carry), never pays more
 * than `buyCap` (what the product made from it brings in), never sells below `sellFloor` (ore at
 * its floor, fuel at the hole's price plus the carry), and never above `sellCap` (ore it makes
 * nothing from, which it passes on at its floor). A floor wins over a cap.
 */
export interface Bounds {
  buyFloor?: number;
  buyCap?: number;
  sellFloor?: number;
  sellCap?: number;
}

/**
 * The parties that trade: a ship (the player or an AI, paying from its account), a station, a
 * lane hauler, a deposit, the pirate base, and the black market ship that buys its ore. A
 * station side may carry its market, for goods quotes; without one its goods go at worth.
 */
export type Side =
  | { kind: "ship" }
  | { kind: "station"; base?: unknown; market?: Market }
  | { kind: "hauler" }
  | { kind: "deposit" }
  | { kind: "pirates" }
  | { kind: "market" };

export type SideKind = Side["kind"];

/** The sides as values, for callers that need no more than the kind. */
export const SHIP: Side = { kind: "ship" };
export const STATION: Side = { kind: "station" };
export const HAULER: Side = { kind: "hauler" };
export const DEPOSIT: Side = { kind: "deposit" };
export const PIRATES: Side = { kind: "pirates" };
export const MARKET: Side = { kind: "market" };

/**
 * What is traded: a part, item or program by its id (one module of it; a set's parts each count
 * as one), a module with its wear, a hull with the parts it comes with, or a bare frame.
 */
export type Priced = PartId | Pick<Module, "part" | "wear" | "charges"> | { hull: ShipModel } | { frame: ShipModel };

/**
 * A named exception to the default rule: who sells, who buys, what it covers, and its terms, a
 * share of worth or a flat price each, read from the tuning so the sliders keep working.
 */
export type Contract = {
  name: string;
  seller: SideKind | "any";
  buyer: SideKind | "any";
  covers: (item: Priced) => boolean;
  terms: (tuning: Tuning) => { share: number } | { flat: number };
};

/** The part, item or program a thing is, or null for a hull or a frame. */
export function idOf(item: Priced): PartId | null {
  if (typeof item === "string") return item;
  return "part" in item ? item.part : null;
}

const isOre = (item: Priced): boolean => {
  const id = idOf(item);
  return id !== null && isOreItem(id);
};

/** The contracts in force, in code for now. The first that matches a trade sets its price. */
export const CONTRACTS: readonly Contract[] = [
  { name: "deposit buys ore", seller: "ship", buyer: "deposit", covers: isOre, terms: (tuning) => ({ flat: tuning.depositPays }) },
  { name: "deposit sells ore", seller: "deposit", buyer: "ship", covers: isOre, terms: (tuning) => ({ flat: tuning.depositSells }) },
  { name: "pirate base sells ore", seller: "pirates", buyer: "ship", covers: isOre, terms: (tuning) => ({ flat: tuning.depositSells }) },
  { name: "black market", seller: "pirates", buyer: "market", covers: isOre, terms: (tuning) => ({ share: tuning.blackMarketShare }) },
];

/** The contract that covers a trade, if any. */
export function contractFor(seller: Side, buyer: Side, item: Priced): Contract | undefined {
  for (const each of CONTRACTS) {
    if ((each.seller === "any" || each.seller === seller.kind) && (each.buyer === "any" || each.buyer === buyer.kind) && each.covers(item)) return each;
  }
  return undefined;
}

/** Whether a thing is a good, whose price floats with a station's stock: an ore, part or ammo item (fuel and blocks are parts). */
export function isGood(item: Priced): boolean {
  const id = idOf(item);
  const type: string | undefined = id === null ? undefined : itemDef(id)?.type;
  return type === "ore" || type === "part" || type === "ammo";
}

/**
 * The factor a station's stock puts on a good's worth: `quoteEmpty` with none, 1 at its target,
 * `quoteFull` at `quoteFullAt` times its target or more, in straight lines between. With no
 * target, anything it holds is above it.
 */
export function stockFactor(held: number, target: number, tuning: Tuning): number {
  const { quoteEmpty, quoteFull, quoteFullAt } = tuning;
  if (target <= 0) return held > 0 ? quoteFull : quoteEmpty;
  const share = Math.max(0, held) / target;
  if (share <= 1) return quoteEmpty + (1 - quoteEmpty) * share;
  const top = Math.max(1 + 1e-9, quoteFullAt);
  if (share >= top) return quoteFull;
  return 1 + (quoteFull - 1) * ((share - 1) / (top - 1));
}

/** A station's quote for one of a good: what it sells it at. Its worth, by its stock against its target unless the market is fixed. */
export function quote(market: Market, id: PartId, tuning: Tuning): number {
  const each = worth(id, tuning);
  return market.fixed ? each : each * stockFactor(market.held(id), market.target(id), tuning);
}

/** What a station sells one of a good at: its quote, at most its sell cap and never below its sell floor, which wins. A fixed market's is its worth. */
export function asks(market: Market, id: PartId, tuning: Tuning): number {
  const each = quote(market, id, tuning);
  if (market.fixed || !market.bounds) return each;
  const { sellFloor, sellCap } = market.bounds(id);
  return Math.max(Math.min(each, sellCap ?? Infinity), sellFloor ?? -Infinity);
}

/** What a station pays for one of a good, from `each` its quote gives: at most its cap, and never below its floor, which wins. */
export function bounded(market: Market, id: PartId, each: number): number {
  if (market.fixed || !market.bounds) return each;
  const { buyFloor, buyCap } = market.bounds(id);
  return Math.max(Math.min(each, buyCap ?? Infinity), buyFloor ?? -Infinity);
}

/** Whether a station buys a good: a fixed market buys anything, any other only what it has a target for. */
export function buysGood(market: Market, id: PartId): boolean {
  return market.fixed || market.target(id) > 0;
}

/**
 * One of a good between two sides, before wear and amount: a station with a market sells at its
 * quote, and buys at the quote times `goodsBuyShare`, except ore from a ship, which is paid in full
 * (the standing ore contract, now at the quote); either way within its bounds (`asks`, `bounded`). A fixed market trades at worth both ways. A
 * station without a market goes at worth, and buys ore in full and other goods at its buy share.
 */
function goodsEach(seller: Side, buyer: Side, id: PartId, tuning: Tuning): number {
  if (seller.kind === "station") return seller.market ? asks(seller.market, id, tuning) : worth(id, tuning);
  if (buyer.kind !== "station") return worth(id, tuning);
  const fromMiner = seller.kind === "ship" && isOreItem(id);
  const market = buyer.market;
  if (!market) return worth(id, tuning) * (fromMiner ? 1 : tuning.stationBuyShare);
  if (market.fixed) return worth(id, tuning);
  return bounded(market, id, quote(market, id, tuning) * (fromMiner ? 1 : tuning.goodsBuyShare));
}

/** What a part, item or program sells for as a whole (a set as the set): items and programs as they say, other parts by the price scale. */
function listPrice(id: PartId, tuning: Tuning): number {
  const part = partOf(id);
  return itemDef(id) || isProgram(id) ? part.price : Math.round(part.price * tuning.partPriceScale);
}

/** One module's worth of a part: a set's parts share the set's price. A hull's blueprint item is worth its blueprint price. */
function moduleWorth(id: PartId, tuning: Tuning): number {
  const hull = hullBlueprintFor(id);
  if (hull !== null) return hullBlueprintWorth(hull, tuning);
  return listPrice(id, tuning) / (partOf(id).set ?? 1);
}

/** A bare frame's worth: the price set in the hull designer, or the tuning's rebuild cost. */
export function frameWorth(model: ShipModel, tuning: Tuning): number {
  return hullInfo(model).price ?? tuning.rebuildCost;
}

/** How many times a hull's own worth its blueprint is, where the hull page sets no blueprint price (*decided*). */
export const HULL_BLUEPRINT_SHARE = 1.5;

/** What a hull's blueprint costs a station: the hull page's blueprint price, or 1.5 times the hull's worth. */
export function hullBlueprintWorth(model: ShipModel, tuning: Tuning): number {
  return hullInfo(model).blueprintPrice ?? Math.round(HULL_BLUEPRINT_SHARE * worth({ hull: model }, tuning));
}

/** The worth of the parts a hull comes with, one module on each mount. */
export function hullPartsWorth(model: ShipModel, tuning: Tuning): number {
  let sum = 0;
  for (const part of Object.values(hullDefaults(model)) as PartId[]) sum += moduleWorth(part, tuning);
  return sum;
}

/**
 * A thing's own number, before any trade: one module of a part (wear doesn't change it), a frame,
 * or a hull, which is its frame plus the parts it comes with.
 */
export function worth(item: Priced, tuning: Tuning): number {
  if (typeof item === "string") return moduleWorth(item, tuning);
  if ("frame" in item) return frameWorth(item.frame, tuning);
  if ("hull" in item) return frameWorth(item.hull, tuning) + hullPartsWorth(item.hull, tuning);
  return moduleWorth(item.part, tuning);
}

/** A module's wear in a trade: working full (damaged too), broken half, destroyed nothing. */
export function wearShare(wear: number, part?: PartId): number {
  const broken = part ? brokenAt(part) : DEFAULT_BROKEN_AT;
  return wear < broken ? 1 : wear < 1 ? 0.5 : 0;
}

/**
 * What `amount` of a thing goes for from `seller` to `buyer`, rounded once at the end. A
 * contract's terms if one covers it; then a good to or from a station by its quote (`goodsEach`);
 * otherwise a station buying from anyone but a station pays its buy share, and every other trade
 * is at full worth.
 */
export function price(seller: Side, buyer: Side, item: Priced, amount: number, tuning: Tuning): number {
  const terms = contractFor(seller, buyer, item)?.terms(tuning);
  let each: number;
  if (terms && "flat" in terms) each = terms.flat;
  else if (!terms && isGood(item) && (seller.kind === "station" || buyer.kind === "station")) each = goodsEach(seller, buyer, idOf(item)!, tuning);
  else {
    const share = terms ? terms.share : buyer.kind === "station" && seller.kind !== "station" ? tuning.stationBuyShare : 1;
    each = worth(item, tuning) * share;
  }
  if (typeof item === "object" && "wear" in item) each *= wearShare(item.wear, "part" in item ? item.part : undefined);
  // A box with charges goes for the rounds left in it.
  if (typeof item === "object" && "part" in item && item.charges !== undefined) each *= chargeShare(item.part, item.charges, tuning);
  return Math.round(each * amount);
}

/** The share of a full one that a box with this many charges is: 1 for anything without charges. */
export function chargeShare(id: PartId, charges: number | undefined, tuning: Tuning): number {
  const full = fullCharges(id, tuning);
  if (full <= 0 || charges === undefined) return 1;
  return Math.max(0, Math.min(1, charges / full));
}
