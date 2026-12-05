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
