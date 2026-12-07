import file from "./items.json";
import { hasGlyph } from "./glyphs";
import { LEGACY_MODULES } from "./legacyParts";
import { forgetThing, isSubtype, PARTS, partsChanged, registerThing, SUBTYPES, volumeOf, type BayGrid, type HullBlueprintId, type Part, type PartIcon, type PartId, type Shape, type SubtypeId } from "./parts";
import { onProgramsChanged, PROGRAMS, registerTweaks, type ProgramDef, type ProgramTweak } from "./programs";
import type { Tuning } from "./tuning";

/**
 * Items: every good in the game. Each is an ore, a part made from ore, or a module. An item has
 * a shape (what it takes on the player's grid), a volume (what it takes everywhere else), a
 * price, a blueprint price, an icon, and a recipe for what it is made from. Set in the item
 * designer, kept in src/items.json, in the game at once.
 *
 * A module item is a module definition (`docs/module-definitions-plan.md`): it names its sub-type,
 * the behaviour in code it has, and holds every stat it has, from what shows and what it costs to
 * its weight, tier and its sub-type's own (a tank's fuel, a computer's CPU and RAM). The module in
 * `PARTS` is built from it, with the same id. `partOf` answers for every item, so the bay, a
 * locker and a base's store hold one without knowing the difference.
 *
 * A recipe has one shape for every item (`docs/recipes-factories-plan.md`): inputs, conditions,
 * what it yields and its time. Where it runs is its condition, the kind of factory part that may
 * run it: a module is made by a station's workshop when it's bought, and a part by an ore factory
 * (until those exist, at the hub, off-screen). An ore has no recipe.
 */
export const ITEM_TYPES = ["ore", "part", "module", "blueprint", "ammo", "drone"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** n of an item, as a recipe takes it in. */
export interface Ingredient {
  item: string;
  n: number;
}

/** The kinds of factory part there are: what a recipe's `factory` condition names. */
export const FACTORY_KINDS = ["workshop", "ore", "hole", "ammo"] as const;
export type FactoryKind = (typeof FACTORY_KINDS)[number];

/** What a recipe needs that it doesn't use up. */
export interface RecipeConditions {
  /** The kind of factory part that may run it. */
  factory: FactoryKind;
  /** A blueprint item its station must hold: a module's own. Held, never used up. */
  blueprint?: string;
}

/** The id of a blueprint item: a module's or a program's, or a hull's from its `hull:<model>` id. */
export function blueprintItemId(module: string): string {
  return `blueprint:${module}`;
}

/** The module a blueprint item is for, or null when the id isn't a module's blueprint item. */
export function blueprintFor(id: string): string | null {
  if (!id.startsWith("blueprint:") || hullBlueprintFor(id) !== null || programBlueprintFor(id) !== null) return null;
  return id.slice("blueprint:".length);
}

/** The program a blueprint item is for, `blueprint:<program>`, or null when it isn't a program's. */
export function programBlueprintFor(id: string): string | null {
  if (!id.startsWith("blueprint:")) return null;
  const program = id.slice("blueprint:".length);
  return PROGRAMS.some((each) => each.id === program) ? program : null;
}

/** What share of a program's price its blueprint costs a station. */
export const PROGRAM_BLUEPRINT_SHARE = 0.75;

/**
 * What a station saves up for to sell a hull: `hull:<model>`, beside module and program ids in its
 * `wanted`, ordered and paid lists. Its item is `blueprintItemId` of it, `blueprint:hull:<model>`;
 * the `hull:` part keeps the drone hull apart from the drone's own flag.
 */
export function hullBlueprintId(model: string): HullBlueprintId {
  return `hull:${model}`;
}

/** The hull a `hull:<model>` id is for, or null when it isn't one. */
export function hullOfBlueprintId(id: string): string | null {
  return id.startsWith("hull:") ? id.slice("hull:".length) : null;
}

/** The hull a blueprint item is for, `blueprint:hull:<model>`, or null when it isn't a hull's. */
export function hullBlueprintFor(id: string): string | null {
  return id.startsWith("blueprint:hull:") ? id.slice("blueprint:hull:".length) : null;
}

/** Seconds of work at speed 1 a hole takes over one blueprint: at speed 1, one a minute, well ahead of the haulers that fetch them. */
export const BLUEPRINT_TIME = 60;

/**
 * What an item is made from, one shape for every item: the items it takes in (used up), what it
 * needs that isn't used up, how many it makes, and how long that takes.
 */
export interface Recipe {
  inputs: Ingredient[];
  conditions: RecipeConditions;
  /** How many it makes. Without one, 1. */
  yields?: number;
  /** Seconds of work at speed 1: a factory part at speed 20 takes a twentieth of it. */
  time: number;
}

/**
 * A recipe's time when the file gives none: a module takes 12 s for each item it takes in (a
 * gun 1 worth 5 inputs is a minute of work, 3 s at a workshop's speed 20), a part 2 s for each it makes.
 */
export function defaultRecipeTime(type: ItemType, inputs: Ingredient[], yields: number): number {
  if (type === "module") return 12 * inputs.reduce((sum, each) => sum + each.n, 0);
  return 2 * yields;
}

/** The factory that runs an item's recipe when the file names none: a module's workshop, anything else an ore factory. */
export function defaultFactory(type: ItemType): FactoryKind {
  if (type === "ammo") return "ammo";
  return type === "module" ? "workshop" : "ore";
}

/**
 * What a part uses up as it works (`docs/framework.md`, "What parts consume"): `each` of an item
 * from where its entity stores it, per use. Gun 1 takes one round of ammo a shot from the bay.
 */
export interface Consumes {
  item: string;
  each: number;
}

/**
 * Where a cargo bay's tweaks are kept in a ship's picks: one set per ship, however many bay
 * modules it has, since the bay is one grid. Temporary: the picks become a program with the
 * computer rework (`docs/ammo-plan.md`).
 */
export const CARGO_TWEAKS = "cargo";

/** Where a drone bay's tweaks are kept in a ship's picks, as the cargo bay's are: one set per ship. */
export const DRONE_TWEAKS = "drones";

/** The hull a drone item launches as, or null when the id isn't a drone's. */
export function droneHull(id: string): string | null {
  const item = itemDef(id);
  return item?.type === "drone" ? (item.hull ?? null) : null;
}

/** The stats every module definition has beyond what any item has, and the ones its sub-type adds. */
export const MODULE_STATS = ["short", "weight", "tier", "held", "builtIn", "set", "explosive", "damagedAt", "brokenAt", "power", "engine", "cpu", "ram", "bay", "tank", "drones"] as const;
export type ModuleStat = (typeof MODULE_STATS)[number];

export interface ItemDef extends Partial<Pick<Part, ModuleStat>> {
  id: string;
  name: string;
  type: ItemType;
  description: string;
  shape: Shape;
  /** How much room it takes in a station's storage or a hauler. Without one, its shape's area. */
  volume?: number;
  /** What a station pays whoever sells it one, and asks for it in its shop. */
  price: number;
  /** What a station pays for the blueprint, if it's a module. */
  blueprintPrice: number;
  icon: PartIcon;
  /** What it's made from. Ores have none. */
  recipe?: Recipe;
  /**
   * It holds charges: rounds, up to a full count (`tuning.ammoRounds`), used up one at a time. A
   * box with some left stays as it is; an empty one is gone.
   */
  charges?: boolean;
  /** A module that uses something up as it works: what, and how much a use. */
  consumes?: Consumes;
  /** A module's tweaks, in a program's shape: a cargo bay's are the ship's `cargo` picks. */
  tweaks?: ProgramTweak[];
  /** A drone (`docs/drone-bay-plan.md`): the hull it launches as, from a drone bay. */
  hull?: string;
  /** A module: the behaviour in code it has. Its stats are the rest of `MODULE_STATS`. */
  subtype?: SubtypeId;
  /**
   * Brought by hand (`docs/laser-plan.md`, step 7): lane haulers and traffic's trade runs leave it
   * alone when they choose goods. Whoever mines it still sells it.
   */
  handCarried?: boolean;
  /** The rocks of a field that drops it have a faint glow, in its icon's glow colour. */
  glowsInRock?: boolean;
}

export interface ItemsFile {
  items: ItemDef[];
}

/** A recipe with what it makes: the shape the rest of the game reads. */
export interface AppliedRecipe extends Recipe {
  makes: string;
}

/** What the lookup `thingOf` answers with, for a part, an item or a program alike. */
export interface Thing {
  id: PartId;
  label: string;
  description: string;
  shape: Shape;
  volume: number;
  price: number;
  icon: PartIcon;
  /** Whether it's in the items file at all. */
  isItem: boolean;
  /** What kind of item it is, or null for a part with no item behind it (a decal). */
  type: ItemType | null;
}

/** The items there are. Changed in place by the item designer. */
export const ITEMS: ItemDef[] = [];

/** The items by id, and the recipes worked out from them: rebuilt whenever the file is read. */
const BY_ID = new Map<string, ItemDef>();
let RECIPES: AppliedRecipe[] = [];
let ORE_ITEMS: ItemDef[] = [];

/** The icon of an item whose own is missing or unreadable. */
const FALLBACK_ICON: PartIcon = { glyph: "crate", primary: "#566274", secondary: "#c8d4e8", border: "#f0d86a" };

const finite = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const cells = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1;
const colour = (value: unknown): value is string => typeof value === "string" && value !== "";

/** An icon read from a file: the glyph must exist and the colours be there, else the fallback. */
function readIcon(raw: Partial<PartIcon> | undefined): PartIcon {
  if (!raw || !hasGlyph(String(raw.glyph)) || !colour(raw.primary) || !colour(raw.secondary) || !colour(raw.border)) return { ...FALLBACK_ICON };
  const mark = typeof raw.mark === "string" ? raw.mark : "";
  return { glyph: raw.glyph!, primary: raw.primary, secondary: raw.secondary, border: raw.border, ...(mark ? { mark } : {}), ...(colour(raw.glow) ? { glow: raw.glow } : {}) };
}

/** The part a module item is: the module in `PARTS` that has this id. A module is the one item that is a part as well. */
function modulePart(id: string): Part | undefined {
  return PARTS.find((each) => each.id === id && each.subtype !== undefined);
}

/** Warned once each: a module item the file gives no sub-type, or one the code hasn't got. */
const WARNED_MODULES = new Set<string>();

/**
 * A module item's sub-type: the one it names, or (an items file from before definitions) the one
 * the code kept for its id. Null, with a warning, when it has neither: the item is skipped.
 */
function readSubtype(id: string, raw: unknown): SubtypeId | null {
  if (typeof raw === "string" && isSubtype(raw)) return raw;
  const legacy = LEGACY_MODULES[id]?.subtype;
  if (legacy && raw === undefined) return legacy;
  if (!WARNED_MODULES.has(id)) {
    WARNED_MODULES.add(id);
    console.warn(`jam: module "${id}" in src/items.json ${raw === undefined ? "names no sub-type" : `names a sub-type there is no code for ("${String(raw)}")`}; it's left out`);
  }
  return null;
}

/**
 * A module item's stats, each the file's where it's valid, else (a file from before definitions)
 * what the code kept for its id, else its sub-type's default. Only its sub-type's own stats are
 * read: a tank has no CPU.
 */
function readModuleStats(id: string, subtype: SubtypeId, raw: Record<string, unknown>): Pick<ItemDef, ModuleStat> {
  const legacy = (LEGACY_MODULES[id]?.subtype === subtype ? LEGACY_MODULES[id] : undefined) as Record<string, unknown> | undefined;
  const base = SUBTYPES[subtype].defaults as Record<string, unknown>;
  const own = new Set<string>(SUBTYPES[subtype].stats);
  const pick = <T>(key: string, valid: (value: unknown) => value is T): T | undefined => {
    for (const from of [raw, legacy, base]) if (from && valid(from[key])) return from[key];
    return undefined;
  };
  const atLeast = (min: number) => (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= min;
  const whole = (min: number) => (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= min;
  const fraction = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
  const text = (value: unknown): value is string => typeof value === "string" && value !== "";
  const flag = (value: unknown): value is boolean => typeof value === "boolean";
  const tier = (value: unknown): value is 0 | 1 | 2 => value === 0 || value === 1 || value === 2;
  const grid = (value: unknown): value is BayGrid => {
    const bay = value as BayGrid | undefined;
    return !!bay && whole(1)(bay.w) && whole(1)(bay.h) && !!bay.entry && whole(0)(bay.entry.x) && whole(0)(bay.entry.y);
  };
  const stats: Pick<ItemDef, ModuleStat> = { short: pick("short", text) ?? id, weight: pick("weight", atLeast(0)) ?? 0, tier: pick("tier", tier) ?? 0 };
  if (pick("held", flag)) stats.held = true;
  if (pick("builtIn", flag)) stats.builtIn = true;
  const set = pick("set", whole(1));
  if (set !== undefined) stats.set = set;
  const explosive = pick("explosive", atLeast(0));
  if (explosive !== undefined) stats.explosive = explosive;
  // Damage levels go as a pair, and only if they make sense together.
  const damagedAt = pick("damagedAt", fraction);
  const brokenAt = pick("brokenAt", fraction);
  if (damagedAt === undefined || brokenAt === undefined || damagedAt <= brokenAt) {
    if (damagedAt !== undefined) stats.damagedAt = damagedAt;
    if (brokenAt !== undefined) stats.brokenAt = brokenAt;
  }
  if (own.has("power")) {
    const power = pick("power", (value): value is number => atLeast(0)(value) && (value as number) > 0);
    if (power !== undefined) stats.power = power;
  }
  if (own.has("engine")) {
    const engine = pick("engine", text);
    if (engine !== undefined) stats.engine = engine;
  }
  if (own.has("cpu")) stats.cpu = pick("cpu", atLeast(0)) ?? 0;
  if (own.has("ram")) stats.ram = pick("ram", atLeast(0)) ?? 0;
  if (own.has("tank")) stats.tank = pick("tank", atLeast(0)) ?? 0;
  if (own.has("drones")) stats.drones = pick("drones", whole(1)) ?? 1;
  if (own.has("bay")) {
    const bay = pick("bay", grid)!;
    const size = whole(1)(bay.entry.size) ? bay.entry.size : 1;
    stats.bay = { w: bay.w, h: bay.h, entry: { ...onGridEdge(bay.w, bay.h, bay.entry), ...(size > 1 ? { size } : {}) } };
  }
  return stats;
}

/** The cell on a grid's edge nearest to this one: where a bay's entry has to be. */
export function onGridEdge(w: number, h: number, cell: { x: number; y: number }): { x: number; y: number } {
  const x = Math.max(0, Math.min(w - 1, Math.round(cell.x)));
  const y = Math.max(0, Math.min(h - 1, Math.round(cell.y)));
  if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return { x, y };
  const gaps = [x, w - 1 - x, y, h - 1 - y];
  const side = gaps.indexOf(Math.min(...gaps));
  return side === 0 ? { x: 0, y } : side === 1 ? { x: w - 1, y } : side === 2 ? { x, y: 0 } : { x, y: h - 1 };
}

/**
 * A recipe read from a file, or null when it takes in nothing real. An older file calls the
 * inputs `from` and gives no time or conditions: those then come from the item's type.
 */
function readRecipe(raw: unknown, type: ItemType, known: (id: string) => boolean): Recipe | null {
  const data = raw as { inputs?: unknown; from?: unknown; conditions?: { factory?: unknown }; yields?: unknown; time?: unknown } | undefined;
  const list = Array.isArray(data?.inputs) ? (data!.inputs as Ingredient[]) : Array.isArray(data?.from) ? (data!.from as Ingredient[]) : null;
  const named = data?.conditions?.factory;
  // Only a hole's recipe takes in nothing: anything else that does is no recipe.
  if (!list || (list.length === 0 && named !== "hole")) return null;
  const inputs = list
    .filter((each): each is Ingredient => !!each && known(each.item) && Number.isInteger(each.n) && each.n >= 1)
    .map((each) => ({ item: each.item, n: each.n }));
  if (inputs.length !== list.length) return null;
  const yields = Number.isInteger(data!.yields) && (data!.yields as number) >= 1 ? (data!.yields as number) : 1;
  const factory = (FACTORY_KINDS as readonly unknown[]).includes(named) ? (named as FactoryKind) : defaultFactory(type);
  const time = typeof data!.time === "number" && Number.isFinite(data!.time) && data!.time >= 0 ? data!.time : defaultRecipeTime(type, inputs, yields);
  return { inputs, conditions: { factory }, ...(yields > 1 ? { yields } : {}), time };
}

/** The blueprint items there are: one for every module, program and hull, worked out from them, never in a file. */
let BLUEPRINT_ITEMS: ItemDef[] = [];

/** The hulls there are, as the hull file has them: what their blueprint items are worked out from. */
let HULLS: { model: string; name: string }[] = [];

/**
 * A module's blueprint item: 1×1, priced at the module's blueprint price, the module's icon with
 * a blueprint mark, made by a hole from nothing.
 */
function blueprintItem(module: ItemDef): ItemDef {
  return {
    id: blueprintItemId(module.id),
    name: `${module.name} blueprint`,
    type: "blueprint",
    description: `What a station's workshop needs to make the ${module.name.toLowerCase()}. Held, never used up`,
    shape: { w: 1, h: 1 },
    price: module.blueprintPrice,
    blueprintPrice: 0,
    icon: { ...module.icon, mark: "BP" },
    recipe: { inputs: [], conditions: { factory: "hole" }, time: BLUEPRINT_TIME },
  };
}

/**
 * A hull's blueprint item: 1×1, the plain blueprint glyph with the blueprint mark, made by a hole
 * from nothing. Its price is the hull's blueprint price, which reads the tuning and the hull's own
 * gear, so `worth` in `src/pricing.ts` answers for it (`hullBlueprintWorth`); the 0 here isn't read.
 */
function hullBlueprintItem(hull: { model: string; name: string }): ItemDef {
  return {
    id: blueprintItemId(hullBlueprintId(hull.model)),
    name: `${hull.name} hull blueprint`,
    type: "blueprint",
    description: `What a station needs to sell the ${hull.name.toLowerCase()} hull. Held, never used up`,
    shape: { w: 1, h: 1 },
    price: 0,
    blueprintPrice: 0,
    icon: { glyph: "blueprint", primary: "#2f6fb4", secondary: "#e8f1ff", border: "#9cc4ef", mark: "BP" },
    recipe: { inputs: [], conditions: { factory: "hole" }, time: BLUEPRINT_TIME },
  };
}

/**
 * A program's blueprint item: 1×1, priced at a share of the program's price, the program's icon
 * with the blueprint mark, made by a hole from nothing.
 */
function programBlueprintItem(program: ProgramDef): ItemDef {
  return {
    id: blueprintItemId(program.id),
    name: `${program.name} blueprint`,
    type: "blueprint",
    description: `What a station needs to sell the ${program.name.toLowerCase()} program. Held, never used up`,
    shape: { w: 1, h: 1 },
    price: Math.round(program.price * PROGRAM_BLUEPRINT_SHARE),
    blueprintPrice: 0,
    icon: { ...program.icon, mark: "BP" },
    recipe: { inputs: [], conditions: { factory: "hole" }, time: BLUEPRINT_TIME },
  };
}

/** Every item in play: the file's, and the blueprint items worked out from its modules, the programs and the hulls. */
function allItems(): ItemDef[] {
  return [...ITEMS, ...BLUEPRINT_ITEMS];
}

/**
 * An item read from a file, or null when it has no usable id: an ore or a part can't take a
 * part's id, a program's or another item's, and a module takes the id of the module it is.
 */
function readItem(raw: Partial<ItemDef> | undefined, taken: Set<string>, known: (id: string) => boolean): ItemDef | null {
  if (!raw || typeof raw.id !== "string" || raw.id === "" || taken.has(raw.id)) return null;
  // A blueprint item is worked out from its module: a file's item can't be one.
  const type: ItemType = (ITEM_TYPES as readonly string[]).includes(raw.type as string) && raw.type !== "blueprint" ? (raw.type as ItemType) : "part";
  const id = raw.id;
  // Nothing takes a program's id or cockpit glass's; a module names the behaviour in code it has.
  if (PROGRAMS.some((program) => program.id === id) || PARTS.some((part) => part.id === id && part.subtype === undefined)) return null;
  const subtype = type === "module" ? readSubtype(id, raw.subtype) : null;
  if (type === "module" && !subtype) return null;
  taken.add(id);
  const shape = raw.shape && cells(raw.shape.w) && cells(raw.shape.h) ? { w: raw.shape.w, h: raw.shape.h } : { w: 1, h: 1 };
  const volume = typeof raw.volume === "number" && Number.isFinite(raw.volume) && raw.volume > 0 ? raw.volume : undefined;
  const price = Math.max(0, finite(raw.price, 0));
  return {
    id,
    name: typeof raw.name === "string" && raw.name ? raw.name : id,
    type,
    ...(subtype ? { subtype, ...readModuleStats(id, subtype, raw as Record<string, unknown>) } : {}),
    description: typeof raw.description === "string" ? raw.description : "",
    shape,
    ...(volume !== undefined ? { volume } : {}),
    price,
    blueprintPrice: Math.max(0, finite(raw.blueprintPrice, Math.round(price * 0.75))),
    icon: readIcon(raw.icon),
    ...(raw.recipe ? { recipe: readRecipe(raw.recipe, type, known) ?? undefined } : {}),
    ...(raw.charges === true ? { charges: true } : {}),
    ...(raw.handCarried === true ? { handCarried: true } : {}),
    ...(raw.glowsInRock === true ? { glowsInRock: true } : {}),
    ...(readConsumes(raw.consumes, known) ?? {}),
    ...(readTweaks(raw.tweaks) ?? {}),
    ...(type === "drone" && typeof raw.hull === "string" && raw.hull !== "" ? { hull: raw.hull } : {}),
  };
}

/** What a module consumes, read from a file: an item there is, at least 1 a use. */
function readConsumes(raw: unknown, known: (id: string) => boolean): { consumes: Consumes } | null {
  const data = raw as Partial<Consumes> | undefined;
  if (!data || typeof data.item !== "string" || !known(data.item)) return null;
  const each = typeof data.each === "number" && Number.isInteger(data.each) && data.each >= 1 ? data.each : 1;
  return { consumes: { item: data.item, each } };
}

/** A module's tweaks, read from a file in a program's shape: only whole ones, each default one of its options. */
function readTweaks(raw: unknown): { tweaks: ProgramTweak[] } | null {
  if (!Array.isArray(raw)) return null;
  const tweaks = raw
    .filter((each): each is ProgramTweak => !!each && typeof each.id === "string" && Array.isArray(each.options) && each.options.length > 0)
    .map((each) => {
      const options = each.options.filter((option) => option && typeof option.id === "string").map((option) => ({ id: option.id, name: typeof option.name === "string" ? option.name : option.id }));
      const fallback = options[0]?.id ?? "";
      return { id: each.id, name: typeof each.name === "string" ? each.name : each.id, options, default: options.some((option) => option.id === each.default) ? each.default : fallback };
    })
    .filter((each) => each.options.length > 0);
  return tweaks.length > 0 ? { tweaks } : null;
}

/** The item as a part, which is how `partOf` and everything holding an ore or a part sees it. */
function asPart(item: ItemDef): Part {
  return {
    id: item.id as PartId,
    kind: "item",
    label: item.name,
    short: item.name,
    price: item.price,
    weight: 0,
    description: item.description,
    tier: 0,
    shape: { ...item.shape },
    ...(item.volume !== undefined ? { volume: item.volume } : {}),
    icon: { ...item.icon },
  };
}

/**
 * The module a module item is: the item is the definition, so everything the module has comes
 * from it, its type from its sub-type. An `into` from before is filled again rather than
 * replaced, so anything holding it sees the change.
 */
function moduleOf(item: ItemDef, into: Part | undefined): Part {
  const subtype = item.subtype!;
  const part: Part = {
    id: item.id,
    kind: SUBTYPES[subtype].type,
    subtype,
    label: item.name,
    short: item.short ?? item.id,
    price: item.price,
    weight: item.weight ?? 0,
    description: item.description,
    tier: item.tier ?? 0,
    shape: { ...item.shape },
    ...(item.volume !== undefined ? { volume: item.volume } : {}),
    icon: { ...item.icon },
    ...(item.consumes ? { consumes: { ...item.consumes } } : {}),
  };
  for (const key of MODULE_STATS) {
    if (key === "short" || key === "weight" || key === "tier" || item[key] === undefined) continue;
    const value = item[key];
    Object.assign(part, { [key]: key === "bay" ? JSON.parse(JSON.stringify(value)) : value });
  }
  if (!into) return part;
  for (const key of Object.keys(into)) delete (into as unknown as Record<string, unknown>)[key];
  return Object.assign(into, part);
}

/**
 * A module item with its stats as its module has them now: the parts page edits the module, so
 * that is what the file keeps. Every stat goes into the file, so a copy is whole in itself.
 */
function withModuleStats(item: ItemDef): ItemDef {
  const part = modulePart(item.id);
  if (!part) return item;
  const { subtype: _subtype, ...rest } = item;
  for (const key of MODULE_STATS) delete (rest as Record<string, unknown>)[key];
  const { id, name, type, ...after } = rest;
  const stats: Partial<Pick<Part, ModuleStat>> = {};
  for (const key of MODULE_STATS) if (part[key] !== undefined) Object.assign(stats, { [key]: part[key] });
  return { id, name, type, subtype: part.subtype, ...stats, ...after };
}

/** Puts an items file into play: the items, and `partOf` answering for each of them. */
export function useItemsFile(data: Partial<ItemsFile> | undefined): void {
  for (const item of ITEMS) if (item.type !== "module") forgetThing(item.id as PartId);
  const taken = new Set<string>();
  const raw = Array.isArray(data?.items) ? data!.items : [];
  // A recipe may take in an item the file lists further down, so every id it names counts.
  const declared = new Set(raw.map((each) => each?.id).filter((id): id is string => typeof id === "string"));
  const known = (id: string) => declared.has(id) || PARTS.some((part) => part.id === id);
  const items = raw.map((each) => readItem(each, taken, known)).filter((item): item is ItemDef => item !== null);
  ITEMS.splice(0, ITEMS.length, ...items);
  // The module definitions are the module items, in the file's order, with cockpit glass after them.
  const before = new Map(PARTS.filter((part) => part.subtype !== undefined).map((part) => [part.id, part]));
  const modules = items.filter((item) => item.type === "module").map((item) => moduleOf(item, before.get(item.id)));
  const glass = PARTS.filter((part) => part.subtype === undefined);
  PARTS.splice(0, PARTS.length, ...modules, ...glass);
  partsChanged([...before.keys()].filter((id) => !modules.some((part) => part.id === id)));
  itemsChanged();
}

/**
 * Puts the hulls there are into play as blueprint items: what the hull file's loader calls each
 * time its hulls change, so this file needn't read the fitting code.
 */
export function useHulls(hulls: { model: string; name: string }[]): void {
  HULLS = hulls.map((hull) => ({ ...hull }));
  itemsChanged();
}

/** Works the blueprint items, recipes and lookups out again from the items, programs and hulls in play. */
function itemsChanged(): void {
  for (const item of BLUEPRINT_ITEMS) forgetThing(item.id as PartId);
  BLUEPRINT_ITEMS = [
    ...ITEMS.filter((item) => item.type === "module").map(blueprintItem),
    ...PROGRAMS.map(programBlueprintItem),
    ...HULLS.map(hullBlueprintItem),
  ];
  BY_ID.clear();
  for (const item of allItems()) BY_ID.set(item.id, item);
  for (const item of allItems()) if (item.type !== "module") registerThing(asPart(item));
  RECIPES = allItems()
    .filter((item) => item.recipe)
    .map((item) => applied(item.id, item.recipe!));
  ORE_ITEMS = itemsOf("ore");
  // A cargo bay's tweaks are the ship's one set of cargo picks: the first bay item that has them says what they are.
  const bay = ITEMS.find((item) => item.tweaks && modulePart(item.id)?.bay);
  registerTweaks(CARGO_TWEAKS, bay?.tweaks ?? []);
  // A drone bay's tweaks likewise: one set per ship, from the first drone bay item that has them.
  const drones = ITEMS.find((item) => item.tweaks && modulePart(item.id)?.kind === "droneBay");
  registerTweaks(DRONE_TWEAKS, drones?.tweaks ?? []);
}

/** The items file as it is now, to save. */
export function itemsFileNow(): ItemsFile {
  return JSON.parse(JSON.stringify({ items: ITEMS.map(withModuleStats) })) as ItemsFile;
}

/** The items file the game shipped with, as read. */
export const SHIPPED_ITEMS: ItemsFile = JSON.parse(JSON.stringify(file)) as ItemsFile;
useItemsFile(SHIPPED_ITEMS);
// A program's blueprint item is worked out from the program: the program designer changing one changes it.
onProgramsChanged(itemsChanged);

/**
 * Puts a definition's stats back as the shipped items file has them, or, for one it hasn't got (a
 * copy), as its sub-type's defaults. What shows and what it costs are the Items page's, and stay.
 */
export function resetModuleStats(id: string): void {
  const part = modulePart(id);
  if (!part) return;
  const shipped = SHIPPED_ITEMS.items.find((item) => item.id === id && item.type === "module");
  const same = shipped && (shipped.subtype ?? LEGACY_MODULES[id]?.subtype) === part.subtype;
  const stats = readModuleStats(id, part.subtype!, same ? (shipped as unknown as Record<string, unknown>) : {});
  for (const key of MODULE_STATS) delete part[key];
  Object.assign(part, JSON.parse(JSON.stringify(stats)));
}

/** The item with this id, if there is one. */
export function itemDef(id: string): ItemDef | undefined {
  return BY_ID.get(id);
}

/** Every item of one type. */
export function itemsOf(type: ItemType): ItemDef[] {
  return allItems().filter((item) => item.type === type);
}

/** The ore items there are: what loose ore bodies and a bay's grid hold. */
export function oreItems(): ItemDef[] {
  return ORE_ITEMS;
}

/** Whether an item is brought by hand only: no lane hauler or trade run picks it as a good. */
export function isHandCarried(id: string | PartId): boolean {
  return itemDef(id)?.handCarried === true;
}

/** Whether an item is one whose field's rocks glow. */
export function glowsInRock(id: string | PartId): boolean {
  return itemDef(id)?.glowsInRock === true;
}

/** Whether an item holds charges (rounds), and so a full count of them. */
export function hasCharges(id: string | PartId): boolean {
  return itemDef(id)?.charges === true;
}

/** How many charges a full one holds: `ammoRounds` for anything that has charges, else 0. */
export function fullCharges(id: string | PartId, tuning: Pick<Tuning, "ammoRounds">): number {
  return hasCharges(id) ? Math.max(1, Math.round(tuning.ammoRounds)) : 0;
}

/** Whether a thing is an ore: what the tractor catches and a station buys as ore rather than as stock. */
export function isOreItem(id: string | PartId): boolean {
  return itemDef(id)?.type === "ore";
}

/** A part, an item or a program by its id, as one thing: its label, shape, volume, price and icon. */
export function thingOf(id: PartId): Thing | undefined {
  const item = itemDef(id);
  if (item) return { id, label: item.name, description: item.description, shape: item.shape, volume: volumeOf(id), price: item.price, icon: item.icon, isItem: true, type: item.type };
  const part = PARTS.find((each) => each.id === id);
  if (!part) return undefined;
  return { id, label: part.label, description: part.description, shape: part.shape ?? { w: 1, h: 1 }, volume: volumeOf(id), price: part.price, icon: part.icon, isItem: false, type: null };
}

/** A recipe with what it makes. */
function applied(makes: string, recipe: Recipe): AppliedRecipe {
  const conditions: RecipeConditions = { ...recipe.conditions };
  // A module is made only where its blueprint is held.
  if (itemDef(makes)?.type === "module") conditions.blueprint = blueprintItemId(makes);
  return { makes, inputs: recipe.inputs, conditions, ...(recipe.yields !== undefined ? { yields: recipe.yields } : {}), time: recipe.time };
}

/** The recipe that makes an item, if there is one. */
export function recipeFor(makes: string): AppliedRecipe | undefined {
  const item = itemDef(makes);
  return item?.recipe ? applied(makes, item.recipe) : undefined;
}

/**
 * The recipes a kind of factory part may run: the ones whose `factory` condition names it. One
 * list for every recipe, filtered by the factory that asks.
 */
export function recipesFor(factory: FactoryKind): AppliedRecipe[] {
  return RECIPES.filter((recipe) => recipe.conditions.factory === factory);
}

/** The modules there are, as items. */
export function moduleItems(): ItemDef[] {
  return itemsOf("module");
}

/**
 * What a station's shop lists hold (`docs/drone-bay-plan.md`, step 4): the modules it fits out a
 * ship with, and the drones that ride in a drone bay.
 */
export function saleItems(): ItemDef[] {
  return [...itemsOf("module"), ...itemsOf("drone")];
}

/** The ids of every module: what a station's blueprint lists hold. */
export function moduleIds(): PartId[] {
  return itemsOf("module").map((item) => item.id as PartId);
}

/** The ids of every drone: the items a drone bay's mount carries, and what a shop sells them as. */
export function droneIds(): PartId[] {
  return itemsOf("drone").map((item) => item.id as PartId);
}
