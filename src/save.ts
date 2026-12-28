import type { Sim } from "./sim";

/**
 * Bump this whenever what a save holds changes shape, so an old save is turned away
 * rather than loaded into a world it no longer fits.
 */
export const SAVE_VERSION = 33;
/**
 * The oldest save that still loads: `Sim.restore` reads saves from here on into today's shape.
 * Version 11 kept a project's parts and funding loose on it, before construction was generic.
 * Version 12 had no factories at work (`docs/recipes-factories-plan.md`): its stations start idle.
 * Version 13 held module blueprints as flags and kept a hub: they load as blueprint items, and the
 * hub's counts go into the first station with an ore factory.
 * Version 14 had no fuel lines on traffic, nor moves (`docs/fuel-plan.md`, step 3): each line is
 * rolled the first time it's needed, and a world that never ran with fuel on gets its stations'
 * starting fuel then.
 * Version 15 had a stand-in hauler at each base and no lane haulers (`docs/lanes-prices-plan.md`,
 * step 3): the stand-in and what it carried are dropped, and the lanes spawn their haulers fresh.
 * Version 16 had no ammo (`docs/ammo-plan.md`): every ship with Gun 1 gets its keep count of full
 * boxes in its bay, and the bay's tweaks read as their defaults.
 * Version 17 sold hulls by the shop's list (`docs/blueprints-plan.md`, step 1): each station is
 * given the blueprint items for the hulls on its list, so it sells what it sold.
 * Version 18 kept no regulars (`docs/chatter-faces-plan.md`, step 2): Gus and Pip settle afresh
 * once it loads, as strangers.
 * Version 19 had no traders, goods prices on the boards or lane records (`docs/lanes-prices-plan.md`,
 * steps 4 and 5): traffic carries nothing bought and has no mining rate yet, so it mines first;
 * boards post prices at the next dock; lane haulers are flown, wherever they are.
 * Version 20 kept every ammo box in the bay and Gun 2 consumed nothing (`docs/gun-box-plan.md`):
 * each gun that consumes takes the lowest box from its ship's bay into itself.
 * Version 21 sold programs by the shop's list and flags (`docs/blueprints-plan.md`, step 2): each
 * station is given the blueprint items for the programs on its list (every program, with no
 * list), and a program's flag becomes its item.
 * Version 22 had no fuel calls, transfers or rescues (`docs/fuel-plan.md`, step 4): its ships load
 * with none, and a ship already empty starts its call on the first tick.
 * Version 23 had one bay per ship (`docs/cargo-bays-plan.md`, step 1): its hold all goes into the
 * ship's first bay.
 * Version 24 kept no goal fits on wingmen (`docs/wingman-fits-plan.md`, step 5): every wingman
 * loads on Its own list.
 * Version 25 had no pads (`docs/docking-plan.md`, step 1): its ships hold no claim.
 * Version 26 had nothing loose in a bay (`docs/cargo-bays-plan.md`, step 2): its ships load with
 * no loose blocks, everything placed.
 * Version 27 had no drone bays (`docs/drone-bay-plan.md`): its ships load with every bay empty and
 * no drones out.
 * Version 28 had only the player on pads (`docs/docking-plan.md`, step 4): its AI ships hold none and
 * line up once they ask for a dock, and a player saved in a station's old dock box loads undocked
 * beside it.
 * Version 29 had ore B, part A and part B (`docs/starter-system-plan.md`, step 17): whoever held them
 * is paid their worth (`cashRetired`), and a station's carry of part A is dropped.
 * Version 30 had no rides on haulers (`docs/lane-stops-ride-plan.md`, step 6): its player loads
 * flying, and no hauler has said there's room yet.
 * Version 31 had no station growth (`docs/station-growth-plan.md`): its stations load with nothing
 * short, under way or grown, and can grow from there.
 * Version 32 had no bigger frames (`docs/station-arm-plan.md`): its stations load as their layout has
 * them, with none being built.
 */
export const OLDEST_SAVE = 11;

/** Whether a save of this version can be loaded. */
function loads(version: number): boolean {
  return version >= OLDEST_SAVE && version <= SAVE_VERSION;
}

/** Where the two saves live: the one kept for you, and the one you make yourself. */
export const SAVE_SLOTS = { auto: "jam-save-auto", manual: "jam-save-manual" } as const;
export type SaveSlot = keyof typeof SAVE_SLOTS;

/**
 * The saved layout a game plays in (`?dev&layout=<name>`), or null for the shipped world. A layout
 * game saves to its own slots, so it never loads into or over the normal game, and the other way
 * round (`docs/ai-system-plan.md`, step 1).
 */
let saveLayout: string | null = null;

/** From here on, saves go to the slots of this layout (null: the shipped world's own). */
export function useSaveLayout(layout: string | null): void {
  saveLayout = layout;
}

/** Where a slot lives in storage: the shipped game's keys as they always were, a layout's with its name added. */
export function slotKey(slot: SaveSlot, layout: string | null = saveLayout): string {
  return layout ? `${SAVE_SLOTS[slot]}:${layout}` : SAVE_SLOTS[slot];
}

interface SaveFile {
  version: number;
  /** When it was saved, for showing next to Continue and Load. */
  savedAt: number;
  data: Encoded;
}

/**
 * Plain data in which one object can be referred to from many places, as the world's are:
 * a ship is in its pilot, in the ore it shot loose, as a drone's owner. Every object, array,
 * set and map gets an entry in `table`, and a value refers to one by number.
 */
interface Encoded {
  root: Value;
  table: Entry[];
}
type Value = null | boolean | number | string | { $: number } | { n: string };
type Entry =
  | { o: Record<string, Value> }
  | { a: Value[] }
  | { s: Value[] }
  | { m: [Value, Value][] };

function encode(root: unknown): Encoded {
  const ids = new Map<object, number>();
  const table: Entry[] = [];
  const value = (item: unknown): Value => {
    if (item === null || item === undefined) return null;
    if (typeof item === "number") return Number.isFinite(item) ? item : { n: String(item) };
    if (typeof item === "string" || typeof item === "boolean") return item;
    if (typeof item !== "object") throw new Error(`Can't save a ${typeof item}`);
    const known = ids.get(item);
    if (known !== undefined) return { $: known };
    const id = table.length;
    ids.set(item, id);
    table.push({ a: [] });
    if (Array.isArray(item)) table[id] = { a: item.map(value) };
    else if (item instanceof Set) table[id] = { s: [...item].map(value) };
    else if (item instanceof Map) table[id] = { m: [...item].map(([key, entry]) => [value(key), value(entry)]) };
    else {
      const fields: Record<string, Value> = {};
      for (const [key, entry] of Object.entries(item)) {
        if (typeof entry !== "function") fields[key] = value(entry);
      }
      table[id] = { o: fields };
    }
    return { $: id };
  };
  return { root: value(root), table };
}

function decode({ root, table }: Encoded): unknown {
  // Make every container first, so references can be filled in whatever order they come.
  const made: unknown[] = table.map((entry) =>
    "o" in entry ? {} : "a" in entry ? [] : "s" in entry ? new Set() : new Map(),
  );
  const value = (item: Value): unknown => {
    if (item === null || typeof item !== "object") return item;
    if ("n" in item) return Number(item.n);
    return made[item.$];
  };
  table.forEach((entry, id) => {
    const into = made[id];
    if ("o" in entry) for (const [key, item] of Object.entries(entry.o)) (into as Record<string, unknown>)[key] = value(item);
    else if ("a" in entry) (into as unknown[]).push(...entry.a.map(value));
    else if ("s" in entry) for (const item of entry.s) (into as Set<unknown>).add(value(item));
    else for (const [key, item] of entry.m) (into as Map<unknown, unknown>).set(value(key), value(item));
  });
  return value(root);
}

/** Saves the world to a slot. Returns whether it worked: storage can be full or switched off. */
export function saveGame(sim: Sim, slot: SaveSlot): boolean {
  try {
    const file: SaveFile = { version: SAVE_VERSION, savedAt: Date.now(), data: encode(sim.snapshot()) };
    localStorage.setItem(slotKey(slot), JSON.stringify(file));
    return true;
  } catch {
    return false;
  }
}

/** What's in a slot, if anything: when it was saved, and whether this version can load it. */
export function saveInfo(slot: SaveSlot): { savedAt: number; fits: boolean } | null {
  try {
    const raw = localStorage.getItem(slotKey(slot));
    if (!raw) return null;
    const file = JSON.parse(raw) as SaveFile;
    return { savedAt: file.savedAt, fits: loads(file.version) };
  } catch {
    return null;
  }
}

/** Loads a slot into the world. Returns whether it worked; if not, the world is left as it was. */
export function loadGame(sim: Sim, slot: SaveSlot): boolean {
  try {
    const raw = localStorage.getItem(slotKey(slot));
    if (!raw) return false;
    const file = JSON.parse(raw) as SaveFile;
    if (!loads(file.version)) return false;
    sim.restore(decode(file.data));
    return true;
  } catch {
    return false;
  }
}

export function forgetSave(slot: SaveSlot): void {
  localStorage.removeItem(slotKey(slot));
}

/** For tests: a save and load through plain JSON, without storage. */
export function roundTrip(sim: Sim, into: Sim): void {
  into.restore(decode(JSON.parse(JSON.stringify(encode(sim.snapshot())))));
}

/**
 * A world that has already run for a while, for new games to start in: traffic on its way
 * and news on the boards. Made ahead of time (npm run warm), as running it takes too long
 * to do when a game starts. It only fits the layout it was made in.
 */
export interface StartFile {
  version: number;
  /** A fingerprint of the layout it was made in (`layoutKey`). */
  layout: string;
  /** Game seconds it ran before a player joins. */
  warmed: number;
  data: Encoded;
}

/** A short fingerprint of a layout's text: any change to the layout changes it. */
export function layoutKey(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length}-${hash.toString(16)}`;
}

/** The world as it is now, as a start for new games. The player's ship is made anew on loading. */
export function makeStart(sim: Sim, layout: string): StartFile {
  return { version: SAVE_VERSION, layout, warmed: sim.warmedUp, data: encode(sim.snapshot()) };
}

/**
 * Puts a start into the world, keeping the world's own tuning, if it fits this version and
 * layout. Returns whether it did; if not, the world is left as it was. The caller then lays
 * the places out at the start's clock and makes the player's ship (`Sim.startPlayer`).
 */
export function loadStart(sim: Sim, file: StartFile | null, layout: string): boolean {
  if (!file || file.version !== SAVE_VERSION || file.layout !== layout) return false;
  try {
    const data = decode(file.data) as { tweaks?: object; tuning?: object; regulars?: unknown };
    // The world keeps its own tuning: a start brings none. Nor regulars: they settle at the
    // new player's home base, which the start doesn't know.
    delete data.tweaks;
    delete data.tuning;
    delete data.regulars;
    sim.restore(data);
    sim.warmedUp = file.warmed;
    return true;
  } catch {
    return false;
  }
}
