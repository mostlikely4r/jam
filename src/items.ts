import file from "./items.json";
import { hasGlyph } from "./glyphs";
import { forgetThing, PARTS, registerThing, volumeOf, type HullBlueprintId, type Part, type PartIcon, type PartId, type Shape } from "./parts";
import { onProgramsChanged, PROGRAMS, registerTweaks, type ProgramDef, type ProgramTweak } from "./programs";
import type { Tuning } from "./tuning";

/**
 * Items: every good in the game. Each is an ore, a part made from ore, or a module. An item has
 * a shape (what it takes on the player's grid), a volume (what it takes everywhere else), a
 * price, a blueprint price, an icon, and a recipe for what it is made from. Set in the item
 * designer, kept in src/items.json, in the game at once.
 *
 * A module is an item and a part at once, with the same id: the item owns what shows and what it
 * costs (shape, volume, price, blueprint price, icon, description, recipe), and the module in
 * `PARTS` keeps what makes it a module (its kind, the mounts it fits, its stats, weight, tier and
 * wear). `partOf` answers for every item, so the bay, a locker and a base's store hold one
 * without knowing the difference.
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
 * gun 1, 5 part A, is a minute of work, 3 s at a workshop's speed 20), a part 2 s for each it makes.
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

export interface ItemDef {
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
  const part = PARTS.find((each) => each.id === id);
  return part && part.kind !== "cockpit" ? part : undefined;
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
  if (type === "module") {
    if (!modulePart(id)) return null;
  } else if (PARTS.some((part) => part.id === id) || PROGRAMS.some((program) => program.id === id)) return null;
  taken.add(id);
  const shape = raw.shape && cells(raw.shape.w) && cells(raw.shape.h) ? { w: raw.shape.w, h: raw.shape.h } : { w: 1, h: 1 };
  const volume = typeof raw.volume === "number" && Number.isFinite(raw.volume) && raw.volume > 0 ? raw.volume : undefined;
  const price = Math.max(0, finite(raw.price, 0));
  return {
    id,
    name: typeof raw.name === "string" && raw.name ? raw.name : id,
    type,
    description: typeof raw.description === "string" ? raw.description : "",
    shape,
    ...(volume !== undefined ? { volume } : {}),
    price,
    blueprintPrice: Math.max(0, finite(raw.blueprintPrice, Math.round(price * 0.75))),
    icon: readIcon(raw.icon),
    ...(raw.recipe ? { recipe: readRecipe(raw.recipe, type, known) ?? undefined } : {}),
    ...(raw.charges === true ? { charges: true } : {}),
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
 * Sits an item over the module it is: the item owns what shows and what the module costs, the
 * module keeps what makes it a module.
 */
function applyToModule(part: Part, item: ItemDef): void {
  part.label = item.name;
  part.description = item.description;
  part.price = item.price;
  part.shape = { ...item.shape };
  if (item.volume !== undefined) part.volume = item.volume;
  else delete part.volume;
  part.icon = { ...item.icon };
  // What it uses up is the item's to say, so the designer can change it.
  if (item.consumes) part.consumes = { ...item.consumes };
  else delete part.consumes;
}

/** Puts an items file into play: the items, and `partOf` answering for each of them. */
export function useItemsFile(data: Partial<ItemsFile> | undefined): void {
  for (const item of ITEMS) forgetThing(item.id as PartId);
  const taken = new Set<string>();
  const raw = Array.isArray(data?.items) ? data!.items : [];
  // A recipe may take in an item the file lists further down, so every id it names counts.
  const declared = new Set(raw.map((each) => each?.id).filter((id): id is string => typeof id === "string"));
  const known = (id: string) => declared.has(id) || PARTS.some((part) => part.id === id);
  const items = raw.map((each) => readItem(each, taken, known)).filter((item): item is ItemDef => item !== null);
  ITEMS.splice(0, ITEMS.length, ...items);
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
  for (const item of allItems()) {
    const part = modulePart(item.id);
    if (part) applyToModule(part, item);
    else registerThing(asPart(item));
  }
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
  return JSON.parse(JSON.stringify({ items: ITEMS })) as ItemsFile;
}

/** The items file the game shipped with, as read. */
export const SHIPPED_ITEMS: ItemsFile = JSON.parse(JSON.stringify(file)) as ItemsFile;
useItemsFile(SHIPPED_ITEMS);
// A program's blueprint item is worked out from the program: the program designer changing one changes it.
onProgramsChanged(itemsChanged);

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
