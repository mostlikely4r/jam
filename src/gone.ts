/**
 * A save that holds a module definition since deleted (`docs/module-definitions-plan.md`, step 5)
 * drops it on load, from fits, bays, lockers, loose drops, station stock and blueprints, and logs
 * one line per id with how many went. A fitted one leaves its mount empty. No refund. Works on the
 * save's data before the sim reads it, so nothing in the game ever meets an id with no definition.
 */
import { hullOfBlueprintId } from "./items";
import { isKnown, isProject, isSubtype, type PartId } from "./parts";

type Counts = Map<string, number>;

/** A ship as a save holds it: what's fitted, and what rides in its bay. */
interface SavedShip {
  fit?: Record<string, { part: PartId; drones?: { item: PartId }[] } | undefined>;
  hold?: { module: { part: PartId } }[];
}

/** A goal fit, as a wingman's save holds it: the definition it wants on each mount. */
interface SavedGoal {
  fit?: Record<string, PartId | undefined>;
}

/** Whatever a blueprint list may hold besides a definition: a program, a project, the drone flag, a hull. */
function knownBlueprint(id: string): boolean {
  return isKnown(id) || isProject(id as never) || id === "drone" || hullOfBlueprintId(id) !== null;
}

function count(gone: Counts, id: string, n = 1): void {
  gone.set(id, (gone.get(id) ?? 0) + n);
}

/** Takes what has no definition out of a ship: off its mounts and out of its bay. */
function cleanShip(ship: SavedShip | null | undefined, gone: Counts): void {
  if (!ship) return;
  for (const [mount, module] of Object.entries(ship.fit ?? {})) {
    if (!module) continue;
    if (!isKnown(module.part)) {
      count(gone, module.part);
      delete ship.fit![mount];
      continue;
    }
    if (module.drones) module.drones = module.drones.filter((drone) => isKnown(drone.item) || (count(gone, drone.item), false));
  }
  if (Array.isArray(ship.hold)) ship.hold = ship.hold.filter((item) => isKnown(item.module.part) || (count(gone, item.module.part), false));
}

/** Takes what has no definition out of a count map (a station's stock, a hauler's load). */
function cleanCounts(map: unknown, gone: Counts): void {
  if (!(map instanceof Map)) return;
  for (const [id, n] of [...map.entries()] as [string, number][]) {
    if (isKnown(id)) continue;
    count(gone, id, typeof n === "number" && n > 0 ? n : 1);
    map.delete(id);
  }
}

/** Takes what has no definition out of a blueprint list (a set or a map keyed by id). */
function cleanBlueprints(list: unknown, gone: Counts): void {
  if (!(list instanceof Set) && !(list instanceof Map)) return;
  for (const id of [...list.keys()] as string[]) {
    if (knownBlueprint(id)) continue;
    count(gone, id);
    list.delete(id);
  }
}

/** A goal fit without the definitions that are gone: each such mount wants nothing. */
function cleanGoal(goal: SavedGoal | null | undefined, gone: Counts): void {
  for (const [mount, id] of Object.entries(goal?.fit ?? {})) {
    if (id === undefined || isKnown(id)) continue;
    count(gone, id);
    delete goal!.fit![mount];
  }
}

/**
 * Goods retired from the items file, each with its worth when it went (`docs/starter-system-plan.md`,
 * step 17): ore B, part A and part B gave way to the four ores and six parts. A save that holds any
 * pays whoever held them their worth before `dropGone` takes them out.
 */
export const RETIRED_WORTH: Readonly<Record<string, number>> = { oreB: 30, partA: 16, partB: 90 };

/** What a held list of retired goods is worth, counting each held thing once. */
function retiredIn(ids: Iterable<[string, number]>): number {
  let worth = 0;
  for (const [id, n] of ids) if (!isKnown(id as PartId) && RETIRED_WORTH[id] !== undefined && n > 0) worth += RETIRED_WORTH[id]! * n;
  return worth;
}

/** The retired goods in a ship's bay, as id and count pairs. */
function heldIn(ship: SavedShip | null | undefined): [string, number][] {
  return Array.isArray(ship?.hold) ? ship!.hold.map((item) => [item.module.part, 1]) : [];
}

/** The retired goods in a count map (a station's stock or ore, a hauler's load). */
function countedIn(map: unknown): [string, number][] {
  return map instanceof Map ? ([...map.entries()] as [string, number][]).filter(([, n]) => typeof n === "number") : [];
}

/**
 * Pays every holder of a retired good its worth, in place, before `dropGone` takes the goods out:
 * a ship from its bay into its credits (the player's locker into the player's), a station from its
 * stock and ore store into its account, a hauler from its load, the pirate base from its ore. Loose
 * ones belong to nobody and simply go. Logs one line, and answers what the player was paid.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function cashRetired(data: any, log: (line: string) => void = (line) => console.warn(line)): number {
  if (!data || typeof data !== "object") return 0;
  let total = 0;
  const pay = (holder: { credits?: number } | null | undefined, worth: number): number => {
    if (!holder || worth <= 0) return 0;
    holder.credits = (holder.credits ?? 0) + worth;
    total += worth;
    return worth;
  };
  let player = pay(data.ship, retiredIn(heldIn(data.ship)));
  if (data.lockers instanceof Map) {
    for (const locker of data.lockers.values() as Iterable<{ items?: { module: { part: PartId } }[] }>) {
      if (Array.isArray(locker?.items)) player += pay(data.ship, retiredIn(locker.items.map((item) => [item.module.part, 1])));
    }
  }
  for (const pilot of [...(data.drones ?? []), ...(data.traffic ?? [])]) pay(pilot.ship, retiredIn(heldIn(pilot.ship)));
  for (const ship of data.fighters ?? []) pay(ship, retiredIn(heldIn(ship)));
  for (const hauler of data.laneHaulers ?? []) pay(hauler.ship, retiredIn([...heldIn(hauler.ship), ...countedIn(hauler.items)]));
  for (const base of data.bases ?? []) pay(base.account, retiredIn([...countedIn(base.stock), ...countedIn(base.ore)]));
  const pirate = retiredIn(countedIn(data.pirateOre));
  if (pirate > 0 && typeof data.pirateCredits === "number") {
    data.pirateCredits += pirate;
    total += pirate;
  }
  // The stores and loads keep no count of a retired good past here: `dropGone` takes them out, and the ore stores here.
  for (const base of data.bases ?? []) cleanCounts(base.ore, new Map());
  cleanCounts(data.pirateOre, new Map());
  if (Array.isArray(data.ores)) data.ores = data.ores.filter((drop: { item?: PartId }) => drop.item === undefined || isKnown(drop.item));
  if (total > 0) log(`save: retired goods (ore B, part A, part B) paid out at their worth, ${total} credits in all, ${player} to you`);
  return player;
}

/**
 * Drops every definition a save names that isn't there any more, in place, and logs each id once
 * with how many went. Answers the counts, by id.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dropGone(data: any, log: (line: string) => void = (line) => console.warn(line)): Counts {
  const gone: Counts = new Map();
  if (!data || typeof data !== "object") return gone;
  const pilots = [...(data.drones ?? []), ...(data.traffic ?? [])];
  cleanShip(data.ship, gone);
  for (const pilot of pilots) {
    cleanShip(pilot.ship, gone);
    // What it buys is programs and sub-types; an older save may name a definition.
    if (Array.isArray(pilot.wishlist)) pilot.wishlist = pilot.wishlist.filter((want: string) => isSubtype(want) || isKnown(want) || (count(gone, want), false));
    cleanGoal(pilot.goal, gone);
    cleanGoal(pilot.pendingGoal?.goal, gone);
  }
  for (const ship of data.fighters ?? []) cleanShip(ship, gone);
  for (const hauler of data.laneHaulers ?? []) {
    cleanShip(hauler.ship, gone);
    cleanCounts(hauler.items, gone);
  }
  for (const battery of data.batteries ?? []) for (const guard of battery.guns ?? []) cleanShip(guard.gun, gone);
  for (const each of data.bayDrones ?? []) cleanShip(each.owner, gone);
  if (data.lockers instanceof Map) {
    // A locker is its rows and the items placed in it; an older save may hold the list alone.
    for (const locker of data.lockers.values() as Iterable<{ items?: { module: { part: PartId } }[] }>) {
      if (Array.isArray(locker?.items)) locker.items = locker.items.filter((item) => isKnown(item.module.part) || (count(gone, item.module.part), false));
    }
  }
  if (Array.isArray(data.loot)) data.loot = data.loot.filter((drop: { item: PartId; count?: number }) => isKnown(drop.item) || (count(gone, drop.item, drop.count ?? 1), false));
  for (const base of data.bases ?? []) {
    cleanCounts(base.stock, gone);
    cleanBlueprints(base.blueprints, gone);
    cleanBlueprints(base.wanted, gone);
    cleanBlueprints(base.blueprintPaid, gone);
    cleanBlueprints(base.blueprintsOrdered, gone);
  }
  for (const [id, n] of gone) log(`save: dropped ${n} × ${id} (no such module)`);
  return gone;
}
