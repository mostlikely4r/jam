import type { GlyphId } from "./glyphs";

/**
 * A part's icon: a glyph drawn in its two colours, in a border-coloured frame, with the mark
 * in the bottom-right corner (at most its first 3 characters). Chosen in the part designer
 * over the code's default.
 */
export interface PartIcon {
  glyph: GlyphId;
  primary: string;
  secondary: string;
  border: string;
  /** Free text drawn in the corner, such as `*`, `+`, `!`, `2` or `360`. */
  mark?: string;
  /** Items only: the colour an item glows when it floats loose in the world. */
  glow?: string;
}

/**
 * A thing's id: a module definition's (any id the items file gives one), an item's or a
 * program's. Definitions are data (`docs/module-definitions-plan.md`), so this is any string;
 * the behaviours in code are the sub-types, `SubtypeId`.
 */
export type PartId = string;

/**
 * Where a part goes: on a mount of that kind, or (a program) into a computer's CPU and RAM.
 * Programs are software: they belong to the pilot, not the ship, and have their own records
 * (see src/programs.ts).
 */
export const PART_KINDS = ["thruster", "gun", "turret", "tractor", "computer", "section", "tank", "program", "cockpit", "droneBay", "item"] as const;
export type PartKind = (typeof PART_KINDS)[number];

/**
 * The hulls there are, read from the ship file: a model is just a name. The file's own list, in
 * its own order, and empty until `useShipFile` has read it. Filled in place, so everything
 * holding the array sees a hull added or removed. The racer is the quick ship with an arrow
 * shape; the floater is slow and square. The rest are drawn in the hull designer.
 */
export const SHIP_MODELS: string[] = [];
/** A hull, by the name the ship file gives it. */
export type ShipModel = string;

/** How many cells something takes on a grid, unturned: `w` across, `h` down. */
export interface Shape {
  w: number;
  h: number;
}

/** A cell on a grid: x across from the left, y down from the top. */
export interface Cell {
  x: number;
  y: number;
}

/**
 * A cargo bay's grid, front up: its size in cells and its entry, which sits on an edge, `size`
 * cells long from its cell (across on the top or bottom edge, down a side).
 */
export interface BayGrid extends Shape {
  entry: Cell & { size?: number };
}

export interface Part {
  id: PartId;
  label: string;
  /** For compact lists of what a ship has. */
  short: string;
  price: number;
  /** Added to the ship's weight, which divides all of its thrust. */
  weight: number;
  /** A cargo bay: the grid it holds, in cells, with the one cell on its edge everything comes in through. */
  bay?: BayGrid;
  /** A fuel tank: how much fuel it holds (docs/fuel-plan.md). A ship's tank is the sum of its own. */
  tank?: number;
  /**
   * A drone bay: how many drones it carries (`docs/drone-bay-plan.md`). Each rides on the bay's
   * module, not in the cargo grid. Edited on the parts page.
   */
  drones?: number;
  description: string;
  /** 0 = sold from the start, 1 and 2 = once haulers have bought enough of the station's ore. */
  tier: 0 | 1 | 2;
  /**
   * Nobody sells its blueprint: only a base that holds one can sell the part, whatever the
   * tier and whether or not shops need blueprints. Which bases hold it is set in the designer.
   */
  held?: boolean;
  kind: PartKind;
  /** A module's sub-type: the behaviour in code it has (`SUBTYPES`). Programs, items and cockpit glass have none. */
  subtype?: SubtypeId;
  // Which mounts it goes on is in src/hulls.json: each mount type lists the definitions it accepts.
  /** Sold and fitted this many at a time, one per mount (a pair of strafe thrusters). Without this, 1. */
  set?: number;
  /** A main thruster sets the power of all a ship's thrusters: the racer's full, the floater's a fraction. */
  engine?: ShipModel;
  /**
   * A main thruster's power over the racer's full, which is 1: what every thruster on its ship is
   * multiplied by. Left out, 1 (or the floater's fraction for a floater engine).
   */
  power?: number;
  /** A computer: the CPU it has for programs that calculate fast (docs/computer-plan.md). */
  cpu?: number;
  /** A computer: the RAM it has for programs that hold a lot of information. */
  ram?: number;
  /** Part of a hull as it comes from the yard. Only sold to fill a mount that has none. */
  builtIn?: boolean;
  /** The cells it takes in a bay or locker, unturned. Programs and cockpit glass have none. */
  shape?: Shape;
  /** Items only: how much room it takes where it is stored. Without one, its shape's area. */
  volume?: number;
  /** When the ship it's on explodes, it goes up too, wearing every other module by this many hull points. */
  explosive?: number;
  /**
   * Damage levels (docs/damage-levels-plan.md), as wear from 0 to 1. From `damagedAt` it still
   * works, but worse; from `brokenAt` it stops; at 1 it's destroyed. Without them, the defaults
   * in `fitting.ts`.
   */
  damagedAt?: number;
  brokenAt?: number;
  /**
   * What it uses up as it works, from where its ship stores it: Gun 1 one round of ammo a shot,
   * from the boxes in the bay (`docs/ammo-plan.md`). Its item in src/items.json says so; this is
   * the default before that file is read.
   */
  consumes?: { item: string; each: number };
  /** How it shows in the shop, on the blueprint and in the bay: glyph, colours and mark. */
  icon: PartIcon;
}

/** The controls a thruster can answer to: which one fires it is up to its mount. */
export type ThrusterRole = "thrusterMain" | "thrusterReverse" | "thrusterStrafeLeft" | "thrusterStrafeRight" | "thrusterRotateLeft" | "thrusterRotateRight";

/**
 * The icon colour families, one per kind of part, so a shop grid reads by category at a glance:
 * the frame (border) carries the family, the glyph colours the ship art's own tones.
 */
const ENGINE_COLORS: PartIcon = { glyph: "engineLarge", primary: "#8c9bb2", secondary: "#bec8d8", border: "#f0a868" };
const GUN_COLORS: PartIcon = { glyph: "gun", primary: "#5a6272", secondary: "#bec8d8", border: "#e88a8a" };
const TRACTOR_COLORS: PartIcon = { glyph: "coneBeam", primary: "#467870", secondary: "#96e6d2", border: "#7fdfe6" };
const COMPUTER_COLORS: PartIcon = { glyph: "chip", primary: "#2e3d59", secondary: "#8fb4ff", border: "#8fb4ff" };
const BAY_COLORS: PartIcon = { glyph: "crate", primary: "#566274", secondary: "#c8d4e8", border: "#f0d86a" };
const TANK_COLORS: PartIcon = { glyph: "gauge", primary: "#6a5a3a", secondary: "#ffd479", border: "#e0a83a" };
const DRONE_COLORS: PartIcon = { glyph: "crate", primary: "#3d4f63", secondary: "#9fe0c0", border: "#9fe0c0" };
const COCKPIT_COLORS: PartIcon = { glyph: "kite", primary: "#2b4a74", secondary: "#a0d7ff", border: "#a0d7ff" };

/**
 * The behaviours in code (`docs/module-definitions-plan.md`): a module definition names one of
 * these, works the way it works, and has its stats. Gun 1 and a copy of it renamed "Advanced
 * blaster" are two definitions of the `gun1` sub-type. The sim asks about sub-types, never about
 * definitions: "has a working `gun1` module", not "has the part `gun1`".
 */
export const SUBTYPE_IDS = ["main", "reverse", "strafe", "turn", "gun1", "gun2", "laser", "turret", "cone", "allRound", "clamp", "computer", "bay", "tank", "droneBay"] as const;
export type SubtypeId = (typeof SUBTYPE_IDS)[number];

/** The stats a sub-type adds to the ones every definition has: a tank's fuel, a bay's grid, a computer's CPU and RAM. */
export const SUBTYPE_STATS = ["power", "engine", "cpu", "ram", "bay", "tank", "drones"] as const;
export type SubtypeStat = (typeof SUBTYPE_STATS)[number];

/** What a definition is, before it has an id: every stat a module has, its sub-type's defaults included. */
export type Definition = Omit<Part, "id" | "kind" | "subtype">;

/** A sub-type: its type, the stats it has beyond the common ones, and the defaults for all of them. */
export interface Subtype {
  id: SubtypeId;
  /** The behaviour its family shares: a gun, a tractor, a tank. */
  type: PartKind;
  /** What it calls itself in the designer's pickers. */
  name: string;
  stats: SubtypeStat[];
  defaults: Definition;
}

/**
 * Every sub-type, with the code's defaults: what a definition takes for anything its file leaves
 * out, and what the designer's Copy starts from when it copies a sub-type rather than a definition.
 */
export const SUBTYPES: Record<SubtypeId, Subtype> = {
  main: {
    id: "main",
    type: "thruster",
    name: "Main thruster",
    stats: ["power", "engine"],
    defaults: {
      engine: "racer",
      builtIn: true,
      shape: { w: 2, h: 2 },
      label: "Main thruster",
      short: "main",
      price: 300,
      weight: 0,
      description: "Full power for every thruster on the ship",
      tier: 0,
      icon: { ...ENGINE_COLORS, glyph: "engineLarge" },
    },
  },
  reverse: {
    id: "reverse",
    type: "thruster",
    name: "Reverse thruster",
    stats: [],
    defaults: { shape: { w: 1, h: 2 }, label: "Reverse thruster", short: "rev", price: 200, weight: 0.15, description: "Brake without flipping", tier: 1, icon: { ...ENGINE_COLORS, glyph: "reverse" } },
  },
  strafe: {
    id: "strafe",
    type: "thruster",
    name: "Strafe thrusters",
    stats: [],
    defaults: { set: 2, shape: { w: 1, h: 2 }, label: "Strafe thrusters", short: "strafe", price: 300, weight: 0.25, description: "Move sideways", tier: 1, icon: { ...ENGINE_COLORS, glyph: "strafe" } },
  },
  turn: {
    id: "turn",
    type: "thruster",
    name: "Turning thrusters",
    stats: [],
    defaults: { set: 2, builtIn: true, shape: { w: 1, h: 1 }, label: "Turning thrusters", short: "turn", price: 100, weight: 0, description: "Turn the ship", tier: 0, icon: { ...ENGINE_COLORS, glyph: "turn" } },
  },
  gun1: {
    id: "gun1",
    type: "gun",
    name: "Gun 1: quick, flings ore",
    stats: [],
    defaults: {
      builtIn: true,
      shape: { w: 1, h: 2 },
      label: "Gun 1",
      short: "gun1",
      price: 100,
      weight: 0,
      description: "A quick gun. Breaks rocks and sometimes flings ore off, worth more",
      tier: 0,
      icon: { ...GUN_COLORS, glyph: "gun", mark: "1" },
      consumes: { item: "ammo", each: 1 },
    },
  },
  gun2: {
    id: "gun2",
    type: "gun",
    name: "Gun 2: slow, frees ore in the rock",
    stats: [],
    defaults: {
      shape: { w: 1, h: 2 },
      label: "Gun 2",
      short: "gun2",
      price: 250,
      weight: 0.05,
      description: "A slower gun that hits free ore that stays with the rock. No flung ore",
      tier: 0,
      icon: { ...GUN_COLORS, glyph: "gun", mark: "2" },
      consumes: { item: "ammo", each: 1 },
    },
  },
  laser: {
    id: "laser",
    type: "gun",
    name: "Laser: a short beam, no ammo",
    stats: [],
    defaults: {
      shape: { w: 1, h: 2 },
      label: "Laser",
      short: "laser",
      price: 1500,
      weight: 0.05,
      description: "A slow, short beam that never runs dry. Frees ore that stays with the rock",
      tier: 0,
      icon: { ...GUN_COLORS, glyph: "gun", mark: "L" },
    },
  },
  turret: {
    id: "turret",
    type: "turret",
    name: "Turret",
    stats: [],
    defaults: { shape: { w: 2, h: 2 }, label: "Turret mount", short: "turret", price: 300, weight: 0.1, description: "Your gun turns to follow the mouse, with a third of its range", tier: 1, icon: { ...GUN_COLORS, glyph: "turret" } },
  },
  cone: {
    id: "cone",
    type: "tractor",
    name: "Tractor: a cone ahead",
    stats: [],
    defaults: { shape: { w: 2, h: 2 }, label: "Tractor beam", short: "tractor", price: 300, weight: 0.1, description: "Catches loose ore ahead and pulls it in", tier: 2, icon: { ...TRACTOR_COLORS, glyph: "coneBeam" } },
  },
  allRound: {
    id: "allRound",
    type: "tractor",
    name: "Tractor: all round",
    stats: [],
    defaults: {
      shape: { w: 2, h: 2 },
      label: "All-round tractor",
      short: "tractor 360",
      price: 600,
      weight: 0.1,
      description: "Catches loose ore all round, not just ahead",
      tier: 2,
      held: true,
      icon: { ...TRACTOR_COLORS, glyph: "ringBeam", mark: "360" },
    },
  },
  clamp: {
    id: "clamp",
    type: "tractor",
    name: "Clamp",
    stats: [],
    defaults: { shape: { w: 2, h: 2 }, label: "Clamp", short: "clamp", price: 350, weight: 0.1, description: "Holds one rock and flies it with you. G grabs and lets go", tier: 2, icon: { ...TRACTOR_COLORS, glyph: "magnet" } },
  },
  computer: {
    id: "computer",
    type: "computer",
    name: "Computer",
    stats: ["cpu", "ram"],
    defaults: { cpu: 3, ram: 4, shape: { w: 1, h: 1 }, label: "Computer", short: "comp", price: 150, weight: 0, description: "CPU and RAM for programs", tier: 0, icon: { ...COMPUTER_COLORS, glyph: "chip" } },
  },
  bay: {
    id: "bay",
    type: "section",
    name: "Cargo bay",
    stats: ["bay"],
    defaults: {
      shape: { w: 2, h: 3 },
      label: "Cargo bay",
      short: "bay",
      price: 250,
      weight: 0.1,
      bay: { w: 4, h: 5, entry: { x: 1, y: 0, size: 2 } },
      description: "Room for more ore, for a little more weight",
      tier: 1,
      icon: { ...BAY_COLORS, glyph: "crate" },
    },
  },
  tank: {
    id: "tank",
    type: "tank",
    name: "Fuel tank",
    stats: ["tank"],
    defaults: { tank: 20, shape: { w: 2, h: 2 }, label: "Fuel tank", short: "tank", price: 320, weight: 0, description: "Holds fuel", tier: 1, icon: { ...TANK_COLORS, mark: "20" } },
  },
  droneBay: {
    id: "droneBay",
    type: "droneBay",
    name: "Drone bay",
    stats: ["drones"],
    defaults: { drones: 2, shape: { w: 2, h: 2 }, label: "Drone bay", short: "drones", price: 300, weight: 0.05, description: "Carries drones. V sends them out and calls them home", tier: 1, icon: { ...DRONE_COLORS, mark: "2" } },
  },
};

/** Whether an id names a sub-type. */
export function isSubtype(id: string): id is SubtypeId {
  return (SUBTYPE_IDS as readonly string[]).includes(id);
}

/**
 * Every part there is: the module definitions the items file holds (`src/items.ts` fills them
 * in, in the file's order), then cockpit glass, which is looks only and stays in code. The same
 * array, filled in place, so everything holding it sees a definition added, copied or deleted.
 */
export const PARTS: Part[] = [
  // Cockpit glass: looks only. In the hull designer these are flagged as decals, which only go
  // on decal mounts and are never sold or fitted for real.
  {
    id: "cockpitKite",
    kind: "cockpit",
    label: "Kite cockpit",
    short: "kite",
    price: 0,
    weight: 0,
    description: "A pointed glass canopy. Looks only",
    tier: 0,
    icon: { ...COCKPIT_COLORS, glyph: "kite" },
  },
  {
    id: "cockpitBar",
    kind: "cockpit",
    label: "Bar cockpit",
    short: "bar",
    price: 0,
    weight: 0,
    description: "A wide glass strip across the front. Looks only",
    tier: 0,
    icon: { ...COCKPIT_COLORS, glyph: "bar" },
  },
  {
    id: "cockpitDome",
    kind: "cockpit",
    label: "Dome cockpit",
    short: "dome",
    price: 0,
    weight: 0,
    description: "A round glass bubble. Looks only",
    tier: 0,
    icon: { ...COCKPIT_COLORS, glyph: "dome" },
  },
  {
    id: "cockpitVisor",
    kind: "cockpit",
    label: "Visor cockpit",
    short: "visor",
    price: 0,
    weight: 0,
    description: "A narrow slit of glass. Looks only",
    tier: 0,
    icon: { ...COCKPIT_COLORS, glyph: "visor" },
  },
];

/** Whether a part is for fitting and selling: cockpit glass is looks only. */
export function isGear(part: Part): boolean {
  return part.kind !== "cockpit";
}

/** The cells a part takes, unturned: its own shape, or one cell for anything without one. */
export function shapeOf(id: PartId): Shape {
  return PARTS_BY_ID.get(id)?.shape ?? { w: 1, h: 1 };
}

/** A part by its id. */
export function partOf(id: PartId): Part {
  return PARTS_BY_ID.get(id)!;
}

/** The sub-type a module definition is, or undefined for anything that isn't a module (or isn't there). */
export function subtypeOf(id: PartId): SubtypeId | undefined {
  return PARTS_BY_ID.get(id)?.subtype;
}

/** Whether anything by this id is in play: a module definition, an item, a program or cockpit glass. */
export function isKnown(id: PartId): boolean {
  return PARTS_BY_ID.has(id);
}

/** Whether a module definition by this id is in play: the items file has it. */
export function isDefinition(id: PartId): boolean {
  return PARTS_BY_ID.get(id)?.subtype !== undefined;
}

/** The definitions of one sub-type, in the file's order. */
export function definitionsOf(subtype: SubtypeId): Part[] {
  return PARTS.filter((part) => part.subtype === subtype);
}

/**
 * The cheapest definition of a sub-type, a hull's own gear (`builtIn`) only where it has nothing
 * else: what code that fits a sub-type outright (a pirate's thrusters) takes. Undefined when none is left.
 */
export function cheapestOf(subtype: SubtypeId): PartId | undefined {
  const all = definitionsOf(subtype);
  const pool = all.some((part) => !part.builtIn) ? all.filter((part) => !part.builtIn) : all;
  return pool.reduce<Part | undefined>((best, part) => (!best || part.price < best.price ? part : best), undefined)?.id;
}

/** A program goes into a computer's CPU and RAM and belongs to the pilot. Anything else is fitted. */
export function isProgram(id: PartId): boolean {
  return PARTS_BY_ID.get(id)?.kind === "program";
}

const PARTS_BY_ID = new Map(PARTS.map((part) => [part.id, part]));

/**
 * Lets `partOf` answer for an item or a program as well, so everything that holds a module (the
 * bay, the locker, a base's store, loot) takes them without knowing the difference. Neither is
 * in `PARTS`, so nothing that lists the parts lists them. See src/items.ts and src/programs.ts.
 */
export function registerThing(part: Part): void {
  PARTS_BY_ID.set(part.id, part);
}

/** Puts `partOf` in step with `PARTS` after the items file filled it in: what `src/items.ts` calls. */
export function partsChanged(gone: PartId[]): void {
  for (const id of gone) PARTS_BY_ID.delete(id);
  for (const part of PARTS) PARTS_BY_ID.set(part.id, part);
}

/** Takes an item out of what `partOf` answers for. */
export function forgetThing(id: PartId): void {
  if (!PARTS.some((part) => part.id === id)) PARTS_BY_ID.delete(id);
}

/** Whether an id is an item rather than a part. */
export function isItem(id: PartId): boolean {
  return PARTS_BY_ID.get(id)?.kind === "item";
}

/** How much room a part or item takes where it is stored: its volume, or else the area of its shape. */
export function volumeOf(id: PartId): number {
  const part = PARTS_BY_ID.get(id);
  if (part?.volume !== undefined) return part.volume;
  const { w, h } = shapeOf(id);
  return w * h;
}

/**
 * What a buyer asks for (`docs/module-definitions-plan.md`): a program by its id, or a module by
 * its sub-type. A buyer wanting a sub-type takes the cheapest definition of it the shop sells
 * (`Sim.definitionFor`).
 */
export type Want = PartId | SubtypeId;

/** The order a drone buys in: its gun and engine work first, its comfort comes last. */
export const DRONE_BUY_ORDER: Want[] = ["spinStabilizer", "reverse", "strafe", "retro", "meters"];

/**
 * What traffic and the player's drones buy, in order: only what their autopilot makes good
 * use of. Click parts and retro add little to it, so they're left out. A hull that isn't here
 * buys nothing.
 */
export const TRAFFIC_BUY_ORDER: Record<string, Want[]> = {
  racer: ["reverse", "strafe", "spinStabilizer", "bay"],
  floater: ["cone", "turret", "reverse", "strafe", "spinStabilizer", "bay"],
  defender: [],
  drone: [],
  pirate: [],
};

/** What a floater that turns tow ship buys, in order, after everything else on its list. */
export const TOW_BUY_ORDER: Want[] = ["towControl", "clamp"];

/** What the station builds on site from its own parts, rather than having a hauler bring it. */
export const PROJECTS = ["deposit", "stationGuards", "depositGuards"] as const;
export type ProjectId = (typeof PROJECTS)[number];

/** A hull's blueprint, as a station saves up for it: `hull:<model>` (`hullBlueprintId` in `src/items.ts`). */
export type HullBlueprintId = `hull:${string}`;

/** What the station saves up for in one queue: blueprints for its shop, and projects it builds. */
export type BlueprintId = PartId | "drone" | ProjectId | HullBlueprintId;

/** What a station can want: the modules and the hulls whose blueprints it would buy. */
export type WantedId = PartId | HullBlueprintId;

export function isProject(id: BlueprintId): id is ProjectId {
  return (PROJECTS as readonly BlueprintId[]).includes(id);
}
