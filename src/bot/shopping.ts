/**
 * What the player bot buys when no journey tells it: weighted dice over everything the dock would
 * sell it and its own loop knows how to use, tilted by what held it back on its last trips, and then
 * the trips before a purchase against those after it (`docs/player-bot-plan.md`, steps 6 to 8).
 *
 * The dice are the bot's own, never the sim's: rolling must not change the world it plays in.
 */
import { computerBudget, fitPrograms, hasSubtype, hullMounts, isDecal, mountTakes, owns, works, type MountId } from "../fitting";
import { isProgram, isSubtype, PARTS, partOf, subtypeOf, type PartId, type Want } from "../parts";
import { programDef, PROGRAM_PARTS } from "../programs";
import type { Base, Ship, Sim } from "../sim";

// Every number here is a guess, for the user to tune.

/** How many of its last trips say what held it back, and how many each side of a purchase are compared. */
export const LAST_TRIPS = 5;
/** Fewer trips than this on either side of a purchase say nothing. */
export const FEWEST_TRIPS = 3;
/** How much likelier a part gets when what it helps with held the bot back. */
export const NEED_WEIGHT = 4;
/** What's left of the weight of a part that costs more than an hour of its earnings. */
export const DEAR_WEIGHT = 0.25;
/** Credits it keeps for repairs and fees. */
export const UPKEEP = 100;
/** How many trips in how many ended full, the share of freed ore picked up, and the shares of a trip spent aiming and flying. */
const FULL_TRIPS = 3;
const PICKED_SHARE = 0.7;
const AIMING_SHARE = 0.25;
const TRAVEL_SHARE = 0.4;
/** The share of the bays' cells an old part may take before it's sold instead of kept there. */
export const SPARE_SHARE = 0.25;
/** The flags: a lift this big from a pick this unlikely, a drop this big, and how flat and dear "no effect" is. */
const LIFT = 0.25;
const UNLIKELY = 0.1;
const FLAT = 0.05;
const DEAR_PRICE = 500;

/** What can hold it back. */
export type Need = "room" | "ore lost" | "aiming" | "travel" | "computer";

/** How the bot's own loop uses a part, and the need it helps with. */
interface UseMark {
  use: string;
  need?: Need;
  /** What has to work already for this one to do anything: programs by id, modules by sub-type. */
  after?: Want[];
}

/**
 * The parts the bot knows how to use, each checked against the code that uses it. A part that isn't
 * here is listed in the report as sold but of no use to the bot, so a gap shows.
 *
 * Left out on purpose: Auto-mine II (`Bot.autoMines` reads the first one alone), the clamp, Face
 * target, Auto targeting, the drone bay, and the programs for flying by hand.
 */
export const USE_MARKS: Partial<Record<Want, UseMark>> = {
  // Modules by sub-type (`docs/module-definitions-plan.md`), so a copy is as much use as its source.
  gun1: { use: "breaks rocks" },
  gun2: { use: "breaks rocks" },
  laser: { use: "breaks rocks" },
  turret: { use: "turns to its aim, so the hull needn't", need: "aiming" },
  cone: { use: "pulls in loose ore ahead", need: "ore lost" },
  allRound: { use: "pulls in loose ore all round", need: "ore lost" },
  bay: { use: "holds ore", need: "room" },
  // The click pilot brakes, trims and steers by whatever thrusters push (`Drive.pushOf`), and so do the
  // bot's own keys without it (`./hands.ts`).
  reverse: { use: "brakes without turning round", need: "travel" },
  strafe: { use: "trims and settles with them", need: "travel" },
  turn: { use: "turns the hull", need: "travel" },
  main: { use: "burns with it", need: "travel" },
  // Flown by the keys until it has it (`docs/player-bot-plan.md`, step 9).
  clickMove: { use: "flies it by clicks rather than the keys", need: "travel" },
  computer: { use: "runs programs", need: "computer" },
  targeting: { use: "picks rocks, for Turret tracking and Auto-mine" },
  turretTracking: { use: "aims the turret at the rock it picked", need: "aiming", after: ["targeting", "turret"] },
  autoMine: { use: "pulls the trigger", after: ["targeting"] },
  // A course is picked on the chart, so the autopilot is no use to a player without it.
  starmap: { use: "where a course is picked" },
  autopilot: { use: "flies it home on a course", need: "travel", after: ["starmap"] },
  tank: { use: "holds fuel" },
};

/** What the bot knows a thing is good for: a program by its id, a module by its sub-type. */
export function useMark(id: PartId): UseMark | undefined {
  if (isProgram(id)) return USE_MARKS[id];
  const subtype = subtypeOf(id);
  return subtype ? USE_MARKS[subtype] : USE_MARKS[id];
}

/** Whether a ship has a want working: a program loaded, or a working module of the sub-type. */
function hasWorking(ship: Ship, want: Want): boolean {
  return isSubtype(want) && !isProgram(want) ? hasSubtype(ship, want) : ship.parts.has(want);
}

/** One trip, from one sale to the next, less the time spent shopping. */
export interface Trip {
  credits: number;
  seconds: number;
  inputs: number;
  /** Ore its shots freed, and how much of that it picked up. */
  freed: number;
  picked: number;
  rounds: number;
  hullLost: number;
  /** Seconds spent turning on a rock in range without firing, and flying to and from the field. */
  aiming: number;
  travel: number;
  /** Why it went home: "the hold is full", and whether it was wrecked on the way. */
  ended: string;
  full: boolean;
}

/** A thing it bought, and how many trips it had made by the time it was fitted. */
export interface Purchase {
  part: PartId;
  /** The parts it replaced. */
  replaced: PartId[];
  price: number;
  /** The odds it was picked at, or null for a journey's step. */
  odds: number | null;
  /** How many trips were done when it went on. */
  trip: number;
  at: number;
  /** False when the ship wouldn't take it. */
  fitted: boolean;
}

/** What the dice picked, and why, for the log. */
export interface Pick {
  part: PartId;
  odds: number;
  /** The likeliest others, with their odds. */
  others: { part: PartId; odds: number }[];
  /** The needs that tilted the odds, in words: "room, 4 of 5 trips full". */
  needs: string[];
}

/** What one dock could sell it. */
export interface Offer {
  candidates: { part: PartId; price: number }[];
  /** A program it could use but the computer has no room for. */
  noRoom: PartId[];
  /** Sold here, and the bot has no use for it. */
  unmarked: PartId[];
}

/** The bot's own dice: small, seeded, and nothing to do with `sim.random`. */
export function botDice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whether it has a part already: fitted, owned as a program, in the bay, or in the locker here. */
function has(sim: Sim, ship: Ship, base: Base, id: PartId): boolean {
  if (owns(ship, id) || ship.hold.some((item) => item.module.part === id)) return true;
  return !!sim.lockers.get(base.id)?.items.some((item) => item.module.part === id);
}

/** How much a bay or a tank holds: what makes one better than another. Null for any other part. */
function sizeOf(id: PartId): number | null {
  const part = partOf(id);
  if (part.bay) return part.bay.w * part.bay.h;
  return part.kind === "tank" ? (part.tank ?? 0) : null;
}

/**
 * The mount a bay or a tank belongs on: a free one, or else the smallest one it's bigger than. Null
 * when it would be no gain. Any other part goes where the game puts it: undefined.
 */
export function mountFor(ship: Ship, id: PartId): MountId | null | undefined {
  const size = sizeOf(id);
  if (size === null) return undefined;
  let best: { mount: MountId; size: number } | null = null;
  for (const mount of hullMounts(ship.model)) {
    if (mount.decal || !mountTakes(mount, id)) continue;
    const held = ship.fit[mount.id];
    if (!held) return mount.id;
    const there = sizeOf(held.part) ?? Infinity;
    if (there < size && (!best || there < best.size)) best = { mount: mount.id, size: there };
  }
  return best?.mount ?? null;
}

/**
 * Whether fitting a part is a step up that leaves the ship able to work: a computer has to keep every
 * program it runs and knows how to use (Click to move above all) and not be a smaller one, a bay or a
 * tank has to be a bigger one, and a cone tractor is nothing beside an all-round one.
 */
export function worthFitting(ship: Ship, id: PartId): boolean {
  if (isProgram(id)) return true;
  const part = partOf(id);
  if (part.kind === "computer") {
    const budget = { cpu: part.cpu ?? 0, ram: part.ram ?? 0 };
    const now = computerBudget(ship);
    if (budget.cpu <= now.cpu && budget.ram <= now.ram) return false;
    const { dropped } = fitPrograms(ship.programs, budget);
    return !dropped.some((program) => program === "clickMove" || USE_MARKS[program]);
  }
  if (subtypeOf(id) === "cone" && hasSubtype(ship, "allRound")) return false;
  return mountFor(ship, id) !== null;
}

/**
 * Whether the ship can still do its work: a working gun and a bay, and Click to move where it flew by
 * clicks (`byClicks`). A ship that never had it flies by the keys.
 */
export function canWork(ship: Ship, byClicks: boolean): boolean {
  let gun = false;
  let bay = false;
  for (const module of Object.values(ship.fit)) {
    if (!works(module)) continue;
    const part = partOf(module.part);
    if (part.kind === "gun") gun = true;
    if (part.bay) bay = true;
  }
  return gun && bay && (!byClicks || ship.parts.has("clickMove"));
}

/** What the dock it's at would sell it now, sorted into what it can use, what won't fit, and what it has no use for. */
export function offerAt(sim: Sim, ship: Ship, base: Base): Offer {
  const offer: Offer = { candidates: [], noRoom: [], unmarked: [] };
  for (const { id, kind } of [...PARTS, ...PROGRAM_PARTS]) {
    if (kind === "cockpit" || kind === "item" || isDecal(id)) continue;
    // Tanks are the fuel experiment's: off, the shop doesn't show them.
    if (kind === "tank" && !sim.tuning.fuel) continue;
    if (has(sim, ship, base, id) || !sim.sellsHere(ship, id)) continue;
    const mark = useMark(id);
    if (!mark) {
      offer.unmarked.push(id);
      continue;
    }
    const needs = [...(mark.after ?? []), ...((programDef(id)?.needs ?? []) as PartId[])];
    if (needs.some((part) => !hasWorking(ship, part))) continue;
    if (!worthFitting(ship, id)) continue;
    if (isProgram(id) && fitPrograms([...ship.programs, id], computerBudget(ship)).dropped.length > 0) {
      offer.noRoom.push(id);
      continue;
    }
    offer.candidates.push({ part: id, price: sim.partPrice(id, base) });
  }
  return offer;
}

function total(trips: readonly Trip[], of: (trip: Trip) => number): number {
  return trips.reduce((sum, trip) => sum + of(trip), 0);
}

const percent = (share: number): string => `${Math.round(share * 100)} %`;

/** What held it back over its last trips, each with the reason in words. */
export function needsOf(trips: readonly Trip[], noRoom: readonly PartId[] = []): Map<Need, string> {
  const needs = new Map<Need, string>();
  const last = trips.slice(-LAST_TRIPS);
  const full = last.filter((trip) => trip.full).length;
  if (full >= FULL_TRIPS) needs.set("room", `room, ${full} of ${last.length} trips full`);
  const freed = total(last, (trip) => trip.freed);
  const picked = total(last, (trip) => trip.picked);
  if (freed > 0 && picked < freed * PICKED_SHARE) needs.set("ore lost", `ore lost, ${percent(picked / freed)} of what it freed picked up`);
  const seconds = total(last, (trip) => trip.seconds);
  const aiming = total(last, (trip) => trip.aiming);
  if (seconds > 0 && aiming > seconds * AIMING_SHARE) needs.set("aiming", `aiming, ${percent(aiming / seconds)} of its time`);
  const travel = total(last, (trip) => trip.travel);
  if (seconds > 0 && travel > seconds * TRAVEL_SHARE) needs.set("travel", `travel, ${percent(travel / seconds)} of its time`);
  if (noRoom.length > 0) needs.set("computer", `computer, no room for ${noRoom.map((id) => partOf(id).label.toLowerCase()).join(" or ")}`);
  return needs;
}

/** Credits an hour over some trips, or null with no time in them. */
export function creditsAnHour(trips: readonly Trip[]): number | null {
  const seconds = total(trips, (trip) => trip.seconds);
  return seconds > 0 ? (total(trips, (trip) => trip.credits) * 3600) / seconds : null;
}

/** The odds of each candidate, likeliest first. Nothing it can use is ever at zero. */
export function oddsOf(candidates: readonly { part: PartId; price: number }[], needs: ReadonlyMap<Need, string>, anHour: number | null): { part: PartId; odds: number }[] {
  const weighed = candidates.map(({ part, price }) => {
    const need = useMark(part)?.need;
    let weight = need && needs.has(need) ? NEED_WEIGHT : 1;
    if (anHour !== null && price > anHour) weight *= DEAR_WEIGHT;
    return { part, weight };
  });
  const sum = weighed.reduce((all, each) => all + each.weight, 0);
  return weighed.map(({ part, weight }) => ({ part, odds: weight / sum })).sort((a, b) => b.odds - a.odds);
}

/** Rolls once for what it wants next, or null when the dock has nothing for it. */
export function rollFor(offer: Offer, trips: readonly Trip[], dice: () => number): Pick | null {
  if (offer.candidates.length === 0) return null;
  const needs = needsOf(trips, offer.noRoom);
  const odds = oddsOf(offer.candidates, needs, creditsAnHour(trips.slice(-LAST_TRIPS)));
  let left = dice();
  const picked = odds.find((each) => (left -= each.odds) < 0) ?? odds[odds.length - 1];
  // Only a need that some candidate answers has tilted anything.
  const tilted = [...needs].filter(([need]) => offer.candidates.some(({ part }) => useMark(part)?.need === need));
  return { ...picked, others: odds.filter((each) => each !== picked).slice(0, 3), needs: tilted.map(([, why]) => why) };
}

/** The roll in one line: "wants reverse thruster (12 %); cargo bay 40 %, turret mount 9 %; need: room, 4 of 5 trips full". */
export function pickText(pick: Pick): string {
  const label = (id: PartId) => partOf(id).label.toLowerCase();
  const parts = [`wants ${label(pick.part)} (${percent(pick.odds)})`];
  if (pick.others.length > 0) parts.push(pick.others.map((each) => `${label(each.part)} ${percent(each.odds)}`).join(", "));
  if (pick.needs.length > 0) parts.push(`need: ${pick.needs.join("; ")}`);
  return parts.join("; ");
}

// Before and after.

/** What some trips come to, for a row of the report. */
export interface Side {
  trips: number;
  creditsAnHour: number;
  tripSeconds: number;
  /** Share of the ore it freed that it didn't pick up. */
  oreLost: number;
  inputsAMinute: number;
}

export type Flag = "surprise" | "no effect" | "worse";

/** A purchase with the trips either side of it; null sides are "too few trips". */
export interface Effect {
  purchase: Purchase;
  before: Side | null;
  after: Side | null;
  flag: Flag | null;
}

function sideOf(trips: readonly Trip[]): Side | null {
  const seconds = total(trips, (trip) => trip.seconds);
  if (trips.length < FEWEST_TRIPS || seconds <= 0) return null;
  const freed = total(trips, (trip) => trip.freed);
  return {
    trips: trips.length,
    creditsAnHour: creditsAnHour(trips) ?? 0,
    tripSeconds: seconds / trips.length,
    oreLost: freed > 0 ? Math.max(0, 1 - total(trips, (trip) => trip.picked) / freed) : 0,
    inputsAMinute: (total(trips, (trip) => trip.inputs) * 60) / seconds,
  };
}

function flagOf(purchase: Purchase, before: Side, after: Side): Flag | null {
  if (before.creditsAnHour <= 0) return null;
  const change = after.creditsAnHour / before.creditsAnHour - 1;
  if (change <= -LIFT) return "worse";
  if (change >= LIFT && purchase.odds !== null && purchase.odds < UNLIKELY) return "surprise";
  if (purchase.price >= DEAR_PRICE && Math.abs(change) <= FLAT) return "no effect";
  return null;
}

/**
 * Each purchase against the trips since the one before it and until the next one, at most
 * `LAST_TRIPS` on each side: the nearest to it. One that never went on changed nothing, so it
 * neither ends a stretch of trips nor gets compared.
 */
export function effectsOf(purchases: readonly Purchase[], trips: readonly Trip[]): Effect[] {
  const fitted = purchases.filter((purchase) => purchase.fitted);
  return purchases.map((purchase) => {
    const at = fitted.indexOf(purchase);
    if (at < 0) return { purchase, before: null, after: null, flag: null };
    const from = at > 0 ? fitted[at - 1].trip : 0;
    const to = at + 1 < fitted.length ? fitted[at + 1].trip : trips.length;
    const before = sideOf(trips.slice(from, purchase.trip).slice(-LAST_TRIPS));
    const after = sideOf(trips.slice(purchase.trip, to).slice(0, LAST_TRIPS));
    return { purchase, before, after, flag: before && after ? flagOf(purchase, before, after) : null };
  });
}

/** A purchase's row of the report. */
export function effectText({ purchase, before, after, flag }: Effect): string {
  const label = (id: PartId) => partOf(id).label.toLowerCase();
  const what = `${label(purchase.part)}${purchase.replaced.length > 0 ? ` for ${purchase.replaced.map(label).join(" and ")}` : ""}`;
  const head = `${what}, ${purchase.price} cr, ${purchase.odds === null ? "journey" : `odds ${percent(purchase.odds)}`}`;
  if (!purchase.fitted) return `${head}: not fitted`;
  if (!before || !after) return `${head}: too few trips`;
  const change = (of: (side: Side) => string) => `${of(before)} → ${of(after)}`;
  return [
    `${head}: ${change((side) => String(Math.round(side.creditsAnHour)))} cr/h`,
    `trip ${change((side) => `${Math.round(side.tripSeconds)} s`)}`,
    `ore lost ${change((side) => percent(side.oreLost))}`,
    `inputs a minute ${change((side) => side.inputsAMinute.toFixed(1))}${flag ? `  [${flag}]` : ""}`,
  ].join(", ");
}
