/**
 * Expansions: what a station can build onto itself when it stays short of something
 * (`docs/station-growth-plan.md`). An expansion is a frame part that goes on a free mount, built from
 * goods the station holds, that makes the item it was short of.
 *
 * This file is the data and the logic on what it's handed, so it is tested without a world. The sim
 * counts the shortages, puts the parts in and reads the station's parts again (`Sim.growStation`).
 */
import { recipesFor } from "./items";
import { targetOf, type FactoryData } from "./factories";
import { hullMounts, type MountId } from "./fitting";
import { framePartRefusal, resolveParts, type FramePart, type PartOverride, type PartOverrides } from "./frameParts";
import type { PartId, ShipModel } from "./parts";

export interface Expansion {
  id: string;
  label: string;
  /** The frame part it adds, with its data. */
  part: NonNullable<PartOverride>;
  /** The item it cures a shortage of. */
  cures: PartId;
  /** What it's built from, as a recipe's inputs. */
  inputs: { item: PartId; n: number }[];
  /** Stock targets the station's other factories get once it stands, for those that can make the item. */
  feeds: Record<string, number>;
}

export const EXPANSIONS: readonly Expansion[] = [
  {
    id: "ammoFactory",
    label: "Ammo factory",
    part: { part: "factory", kind: "ammo", speed: 1, mode: "stock", targets: { ammo: 40 } },
    cures: "ammo" as PartId,
    inputs: [
      { item: "carbonFibre" as PartId, n: 40 },
      { item: "steel" as PartId, n: 8 },
    ],
    // Ammo is made from steel: without it the new factory would stand still.
    feeds: { steel: 10 },
  },
];

/** One being built: on which mount, and what still has to go in, by item. An item that's all in has no entry. */
export interface Growing {
  id: string;
  mount: MountId;
  left: Map<PartId, number>;
}

export function expansionDef(id: string): Expansion | undefined {
  return EXPANSIONS.find((each) => each.id === id);
}

export function startGrowing(def: Expansion, mount: MountId): Growing {
  return { id: def.id, mount, left: new Map(def.inputs.map((each) => [each.item, each.n])) };
}

/** The first mount of a frame, in its own order, that takes an expansion's part and has none on it, or null. */
export function freeMount(def: Expansion, frame: ShipModel, parts: readonly FramePart[]): MountId | null {
  const free = hullMounts(frame).find((mount) => framePartRefusal(frame, mount, def.part.part) === null && !parts.some((part) => part.mount === mount.id));
  return free?.id ?? null;
}

const factories = (parts: readonly FramePart[]): FactoryData[] => parts.flatMap((part) => (part.kind === "factory" ? [part.data] : []));

/** Why a station with these parts can't have an expansion, in words, or null when it can. */
export function expansionRefusal(def: Expansion, frame: ShipModel, parts: readonly FramePart[]): string | null {
  const has = factories(parts);
  if (has.some((data) => data.kind === "hole")) return "a hole doesn't grow";
  if (has.some((data) => recipesFor(data.kind).some((recipe) => recipe.makes === def.cures))) return `it already makes ${def.cures}`;
  if (freeMount(def, frame, parts) === null) return "it has no free mount for it";
  return null;
}

/** How many parts an expansion takes in all, and how many of them are in. */
export function growthCount(def: Expansion, growing: Growing): { total: number; in: number } {
  const total = def.inputs.reduce((sum, each) => sum + each.n, 0);
  let left = 0;
  for (const n of growing.left.values()) left += n;
  return { total, in: Math.max(0, total - left) };
}

/** The part a finished expansion leaves on its mount. It says which expansion it came from, for what that feeds. */
export function grownPart(def: Expansion): NonNullable<PartOverride> {
  return { ...(JSON.parse(JSON.stringify(def.part)) as NonNullable<PartOverride>), expansion: def.id };
}

/**
 * The grown parts a layout still has room for: the layout wins, so one on a mount it has since
 * filled, or no longer has, is dropped. The same object when none is.
 */
export function grownKept(frame: ShipModel, layout: PartOverrides | undefined, grown: PartOverrides): PartOverrides {
  const ids = Object.keys(grown);
  if (ids.length === 0) return grown;
  const filled = resolveParts(frame, layout);
  const mounts = hullMounts(frame);
  const kept = ids.filter((id) => {
    const mount = mounts.find((each) => each.id === id);
    const part = grown[id];
    return mount && part && framePartRefusal(frame, mount, part.part) === null && !filled.some((each) => each.mount === id);
  });
  return kept.length === ids.length ? grown : Object.fromEntries(kept.map((id) => [id, grown[id]]));
}

/** A station's overrides with what it has grown on top. The layout itself is left as it is. */
export function withGrown(layout: PartOverrides | undefined, grown: PartOverrides): PartOverrides | undefined {
  return Object.keys(grown).length === 0 ? layout : { ...layout, ...grown };
}

/**
 * What growth asks a station's factories to keep, by item: what an expansion under way still needs
 * past the reserve, with what the blocks of a bigger frame do (`src/stationSize.ts`), and what the
 * ones that stand are fed with.
 */
export function growthTargets(growing: Growing | null, grown: PartOverrides, reserve: number, blocks: ReadonlyMap<PartId, number> = new Map()): Map<PartId, number> {
  const targets = new Map<PartId, number>();
  const want = (id: PartId, n: number) => targets.set(id, Math.max(targets.get(id) ?? 0, n));
  const needed = new Map(blocks);
  if (growing) for (const [id, left] of growing.left) needed.set(id, (needed.get(id) ?? 0) + wholeLeft(left));
  for (const [id, n] of needed) want(id, reserve + n);
  for (const part of Object.values(grown)) {
    const feeds = typeof part?.expansion === "string" ? expansionDef(part.expansion)?.feeds : undefined;
    for (const [id, n] of Object.entries(feeds ?? {})) want(id as PartId, n);
  }
  return targets;
}

/** What's left of an item in whole ones, minding that it goes in by small fractions. */
export function wholeLeft(left: number): number {
  return Math.ceil(left - 1e-9);
}

/** A to-stock factory's data with its targets raised to these, for what its kind can make. The same object when nothing is. */
export function withTargets(data: FactoryData, wants: ReadonlyMap<PartId, number>): FactoryData {
  if (data.mode !== "stock") return data;
  let targets: Record<string, number> | null = null;
  for (const [id, n] of wants) {
    if (targetOf(data, id) >= n || !recipesFor(data.kind).some((recipe) => recipe.makes === id)) continue;
    targets ??= { ...data.targets };
    targets[id] = n;
  }
  return targets ? { ...data, targets } : data;
}

/** An expansion under way as a save holds it, or null when it's gone from the game or isn't one. What it's built from now is the limit. */
export function readGrowing(saved: unknown): Growing | null {
  if (!saved || typeof saved !== "object") return null;
  const { id, mount, left } = saved as Partial<Growing>;
  const def = typeof id === "string" ? expansionDef(id) : undefined;
  if (!def || typeof mount !== "string" || !(left instanceof Map)) return null;
  const now = new Map<PartId, number>();
  for (const { item, n } of def.inputs) {
    const still = left.get(item);
    if (typeof still === "number" && still > 0) now.set(item, Math.min(n, still));
  }
  return { id: def.id, mount, left: now };
}
