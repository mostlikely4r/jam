/**
 * One idea of price (`docs/pricing-plan.md`). `worth` is a thing's own number; `price` is what it
 * goes for between two sides, and every trade in the game gets its number here. A screen calls it
 * to show a number; the code doing the trade moves the credits.
 *
 * `price` starts from worth, applies the contract between the two sides if one covers the thing,
 * and otherwise the default rule: a station sells at full worth and buys at a share of it
 * (`stationBuyShare`). A module carries its wear: a damaged one goes for half, a destroyed one for
 * nothing, whoever buys it.
 */
import { DAMAGED_AT, hullDefaults, hullInfo, type Module } from "./fitting";
import { isOreItem, itemDef } from "./items";
import { isProgram, partOf, type PartId, type ShipModel } from "./parts";
import type { Tuning } from "./tuning";

/**
 * The parties that trade: a ship (the player or an AI, paying from its account), a station, a
 * station's hauler, a deposit, the pirate base, and the black market ship that buys its ore. A
 * station side may name its base, for rules that read the station (none yet).
 */
export type Side =
  | { kind: "ship" }
  | { kind: "station"; base?: unknown }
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
export type Priced = PartId | Pick<Module, "part" | "wear"> | { hull: ShipModel } | { frame: ShipModel };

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
const anything = (): boolean => true;

/** The contracts in force, in code for now. The first that matches a trade sets its price. */
export const CONTRACTS: readonly Contract[] = [
  // Keeps mining income where it is: ore sold at the dock or cut at the refinery pad pays in full.
  { name: "standing ore contract", seller: "ship", buyer: "station", covers: isOre, terms: () => ({ share: 1 }) },
  { name: "hauler buys ore", seller: "station", buyer: "hauler", covers: isOre, terms: (tuning) => ({ share: tuning.haulerMarkup }) },
  { name: "station buys from its hauler", seller: "hauler", buyer: "station", covers: anything, terms: () => ({ share: 1 }) },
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

/** What a part, item or program sells for as a whole (a set as the set): items and programs as they say, other parts by the price scale. */
function listPrice(id: PartId, tuning: Tuning): number {
  const part = partOf(id);
  return itemDef(id) || isProgram(id) ? part.price : Math.round(part.price * tuning.partPriceScale);
}

/** One module's worth of a part: a set's parts share the set's price. */
function moduleWorth(id: PartId, tuning: Tuning): number {
  return listPrice(id, tuning) / (partOf(id).set ?? 1);
}

/** A bare frame's worth: the price set in the hull designer, or the tuning's rebuild cost. */
export function frameWorth(model: ShipModel, tuning: Tuning): number {
  return hullInfo(model).price ?? tuning.rebuildCost;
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

/** A module's wear in a trade: working full, damaged half, destroyed nothing. */
export function wearShare(wear: number): number {
  return wear < DAMAGED_AT ? 1 : wear < 1 ? 0.5 : 0;
}

/**
 * What `amount` of a thing goes for from `seller` to `buyer`, rounded once at the end. A
 * contract's terms if one covers it; otherwise a station buying from anyone but a station pays
 * its buy share, and every other trade is at full worth.
 */
export function price(seller: Side, buyer: Side, item: Priced, amount: number, tuning: Tuning): number {
  const terms = contractFor(seller, buyer, item)?.terms(tuning);
  let each: number;
  if (terms && "flat" in terms) each = terms.flat;
  else {
    const share = terms ? terms.share : buyer.kind === "station" && seller.kind !== "station" ? tuning.stationBuyShare : 1;
    each = worth(item, tuning) * share;
  }
  if (typeof item === "object" && "wear" in item) each *= wearShare(item.wear);
  return Math.round(each * amount);
}
