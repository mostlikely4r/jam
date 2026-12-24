import { isProgram, partOf, PARTS, SHIP_MODELS, subtypeOf, type Part, type PartIcon, type PartId, type ShipModel, type SubtypeId, type ThrusterRole } from "./parts";
import shipFile from "./hulls.json";
import { hasGlyph } from "./glyphs";
import { droneHull, itemDef, onGridEdge, resetModuleStats, useHulls } from "./items";
import { programDef, type ProgramTweak, type TweakPicks } from "./programs";
import type { Placed } from "./grid";
import { TEMPLATES, useTemplates, type Template } from "./templates";

/**
 * Where things fit on a hull. Each hull has a list of mounts, kept in src/hulls.json and changed
 * with the hull designer: as shipped, six thrusters, a gun, a tractor, a computer and a cargo bay.
 * A mount supports some mount types and a part fits some: it goes on where they share one.
 * A turret brings a gun mount of its own while it's on.
 * A decal mount only shows a look: a ship gets a random decal part that fits it, and nothing
 * real is ever fitted there.
 */
export type MountId = string;

export interface Mount {
  id: MountId;
  /** What the ship screen calls it. */
  name: string;
  /** For a thruster: which control fires it. Without one, a thruster on it never fires. */
  role?: ThrusterRole;
  /** The mount types it supports: a part goes on if it fits one of them. */
  types: string[];
  /** Where it sits on the hull, in ship radii: x toward the nose, y to the right. */
  x: number;
  y: number;
  /**
   * Which way what's on it faces, in degrees from the nose, clockwise: where a thruster's
   * flame goes (so it pushes the other way), where a gun fires, where a tractor's dish looks.
   */
  angle: number;
  /** How big what's on it is drawn. Looks only. */
  scale: number;
  /** How transparent what's on it is drawn in game: 0 invisible, 1, the default, solid. */
  alpha?: number;
  /**
   * Which layer what's on it is drawn on in game: 0, the default, at the hull level with the
   * other parts; below 0, underneath the hull itself, so only what sticks out past its edge shows.
   */
  order?: number;
  /** What a bare hull comes from the yard with on this mount. Must be a part that fits it. */
  default?: PartId;
  /**
   * What that default part comes holding, on the mount it holds things on: a turret's gun, or the
   * drones a drone bay comes with. One field for every part that holds something, and only what
   * fits counts, the way a default that doesn't fit is ignored.
   */
  defaultInside?: PartId[];
  /** A decal mount: shows a random decal part that fits it, for looks only. Nothing real goes on it. */
  decal?: boolean;
  /**
   * A frame's mount: the frame part a bare frame comes with on it, and that part's data
   * (`src/frameParts.ts`). A place in the world can override both (`StationSpec.parts`).
   */
  framePart?: FramePartKind;
  data?: Record<string, unknown>;
  /**
   * A frame's mount: where what's on it shows outside the frame, in hull radii, or nowhere without
   * one (`docs/working-look-plan.md`, step 5). The spot is where the piece touches the frame's edge,
   * and `angle` is which way is out from there, in degrees as the mount's.
   */
  outside?: MountPlace;
}

/**
 * The parts that go on a frame rather than a ship: what a station, the pirate base and a field
 * deposit can do. See `src/frameParts.ts`; kept here because a mount names one.
 */
export const FRAME_PART_KINDS = ["dock", "storage", "trade", "battery", "shop", "refinery", "repair", "shipyard", "projects", "radio", "blackMarket", "factory", "interior", "intake", "berth"] as const;
export type FramePartKind = (typeof FRAME_PART_KINDS)[number];

/** Where a mount sits and faces. */
export type MountPlace = Pick<Mount, "x" | "y" | "angle" | "scale">;

/**
 * What a hull is used for. The flags are kept for the parts of the game that will pick hulls by them.
 * The last three make it a frame for something that stands still: the system designer's frame picker
 * offers it for that node, and it never shows in a ship shop or the start menu.
 */
export const HULL_USES = ["newGame", "sold", "traffic", "defender", "pirate", "drone", "hauler", "station", "pirateBase", "deposit", "bayDrone"] as const;
export type HullUse = (typeof HULL_USES)[number];
export const HULL_USE_NAMES: Record<HullUse, string> = {
  newGame: "New game",
  sold: "Sold",
  traffic: "Traffic",
  defender: "Defender",
  pirate: "Pirate",
  drone: "Wingman",
  hauler: "Lane hauler",
  station: "Station",
  pirateBase: "Pirate base",
  deposit: "Field deposit",
  bayDrone: "Bay drone",
};
/** The uses that make a hull a frame for a station, the pirate base or a deposit rather than a ship. */
export const FRAME_USES = ["station", "pirateBase", "deposit"] as const satisfies readonly HullUse[];
export type FrameUse = (typeof FRAME_USES)[number];

/**
 * A set of programs a hull is likely to fly with: what a loop needs to work (core) and what
 * makes it comfortable (comfort). Names come from the designer.
 */
export interface Loadout {
  name: string;
  core: PartId[];
  comfort: PartId[];
}

/** What a hull has besides its mounts. */
export interface HullInfo {
  /** The programs a ship of this hull comes with, loaded into its computer in order, each that fits its CPU and RAM. */
  programs: PartId[];
  /** The loops this hull is meant for, each with the programs it needs and the ones that help. */
  loadouts: Loadout[];
  /** What the hull is used for. */
  usedBy: HullUse[];
  /** The name people read. Without one, its id in words. The id never changes, so saves and worlds needn't follow. */
  name?: string;
  /** Credits a bare hull costs at a yard. Without one, the game's own rebuild cost. */
  price?: number;
  /** Credits a station pays for this hull's blueprint. Without one, 1.5 times what the hull sells for (`hullBlueprintWorth`). */
  blueprintPrice?: number;
  /** The weight of the bare hull. Without one, the game's base weight. */
  weight?: number;
  /** How many hull points it has. Without one, `MAX_HULL`. */
  hull?: number;
  /** For AI ships only: no shop sells it, no station funds its blueprint, and a new game never offers it. */
  aiOnly?: boolean;
  /**
   * How it docks at a station (`docs/docking-plan.md`, step 4): `interior` flies in and lands on a
   * pad, `berth` clamps to an external berth. Without one, `interior`.
   */
  docks?: "interior" | "berth";
}

/**
 * The stats of a part the parts page can edit, kept in the ship file over the code's own in
 * `parts.ts`. Only the ones that differ from the code's are kept. A module's shape, price and
 * icon are its item's, so they aren't here: the item designer owns those.
 */
export type PartStats = Partial<Pick<Part, "weight" | "tier" | "bay" | "cpu" | "ram" | "drones" | "set" | "explosive" | "damagedAt" | "brokenAt" | "shape" | "icon">>;

/**
 * How a part draws, over the code's own art in `shipArt.ts`: its drawing stretched, faded, or in
 * other colours. Kept in the ship file, and only the values that differ from the default. A part
 * with drawn shapes of its own uses those instead of the code's drawing.
 */
export interface PartArt {
  /** How wide its drawing is against the code's, 0.2 to 4. */
  scaleX?: number;
  /** How tall its drawing is against the code's, 0.2 to 4. */
  scaleY?: number;
  /** A transparency multiplier, 0 to 1. */
  alpha?: number;
  /** The metal it's made of, the colour of its edge, its shade and its glass, as `#rrggbb`. */
  metal?: string;
  rim?: string;
  shade?: string;
  glass?: string;
  /** Shapes of its own, drawn at its own origin facing the nose, instead of the code's drawing. */
  shapes?: ArtShape[];
}

/** Whether an item stands behind a part, and owns its shape, price and icon. */
export function itemOwned(id: PartId): boolean {
  return itemDef(id) !== undefined;
}

/**
 * What src/hulls.json holds: the mount types, which each part fits, which parts are decals,
 * each hull's outline, shapes and mounts, and what else each hull has.
 */
export interface ShipFile {
  mountTypes: string[];
  /** Each mount type's list of the module definitions it accepts: an item fits a mount when its definition is on one of its types' lists. */
  mountAccepts?: Record<string, PartId[]>;
  /** A file from before definitions kept it the other way round: each part's mount types. Read, never written. */
  partMounts?: Partial<Record<PartId, string[]>>;
  /** The parts flagged as decals: looks only, and only for decal mounts. */
  decalParts?: PartId[];
  /** Each hull, by name: a hull is just a name, and this is the list of them. */
  hulls: Record<string, Hull>;
  hullInfo?: Record<string, HullInfo>;
  /**
   * A file from before definitions kept the stats that differed from the code's here: read and put
   * on the definitions, never written. A definition's stats are its item's in src/items.json now.
   */
  partStats?: Partial<Record<PartId, PartStats>>;
  /** How each part draws, where that differs from the code's own art on the parts page. */
  partArt?: Partial<Record<PartId, PartArt>>;
  /** The AI ship templates: a role and a weighted pool of hulls each (`src/templates.ts`). */
  templates?: Template[];
}

/** A point in hull units: x toward the nose, y to the right, a hull radius being one. */
export type HullPoint = [number, number];

/** What a shape's colour comes from: the ship's own colour, worked out once per role. */
export const SHAPE_ROLES = ["body", "shade", "rim", "glass"] as const;
export type ShapeRole = (typeof SHAPE_ROLES)[number];
export const SHAPE_ROLE_NAMES: Record<ShapeRole, string> = {
  body: "Body",
  shade: "Shade (a darker panel)",
  rim: "Rim (the lit edge)",
  glass: "Glass and glow",
};

/** The kinds of shape a hull or a part can be drawn with. */
export const SHAPE_KINDS = ["polygon", "circle", "rect", "ellipse", "arc", "ring", "wedge"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/**
 * A shape's gradient: its own role's colour at one end, `to` or clear at the other. A line fade
 * runs between two points; a round one from a middle outward. Points are in the shape's own units.
 */
export interface ShapeFade {
  /** Straight across, or from a middle outward. */
  type: "line" | "round";
  /** The role it fades to. Without one it fades to clear. */
  to?: ShapeRole;
  /** A line fade's two ends: the full colour at `from`, `to` at `end`. They also give its direction. */
  from?: HullPoint;
  end?: HullPoint;
  /** A round fade's middle, which can sit off the shape's centre, so a dome's highlight leans one way. */
  x?: number;
  y?: number;
  /** The reach where a round fade has got to `to`. */
  reach?: number;
}

/**
 * How a shape changes colour on its own: it flashes `colour` for `on` seconds, rests `off` seconds,
 * and starts again, which is all a nav light is. A shape without one is drawn in its role's colour.
 */
export interface ShapeBlink {
  /** The flash colour, as `#rrggbb`. */
  colour: string;
  /** The rest colour, as `#rrggbb`. Left out, the shape rests in its role's colour. */
  rest?: string;
  /** Seconds the flash lasts: more than 0. */
  on: number;
  /** Seconds at rest between flashes: 0 or more. */
  off: number;
  /** Seconds the shape's cycle is shifted by, so two lights on one ship can take turns. */
  offset?: number;
  /** A pulse: the flash swells up and back down. Left out, the flash snaps on and off. */
  fade?: boolean;
  /** What drives it, where something other than the clock does. Left out, it blinks on its timing. */
  drive?: ShapeDrive;
}

/** How near a dock an approach light lights up, in world units, where its shape gives no range. */
export const APPROACH_RANGE = 600;
/** How full of an item counts as running low, 0 to 1, where its shape gives no line: the tank art's red. */
export const LOW_SHARE = 0.25;

/**
 * What drives a shape's colour change or its spin, instead of the clock: an amount (the throttle),
 * a switch (approaching a dock, running low on an item), or an event (a shot). On a part the state
 * is that part's own where it has one, its thruster's firing or its gun's shot; on a hull, the
 * whole ship's.
 */
export type ShapeDrive =
  /** The main thruster's firing on a hull, or the part's own thruster's: an amount, 0 to 1. */
  | { state: "throttle" }
  /** On while a dock is within `range` (world units, left out `APPROACH_RANGE`) and the ship is closing on it. */
  | { state: "approach"; range?: number }
  /** On while the ship holds `share` or less (0 to 1, left out `LOW_SHARE`) of what it can of `item`. */
  | { state: "low"; item: string; share?: number }
  /** One flash on each shot: the part's own gun's, or any gun's on a hull. A colour change only. */
  | { state: "fired" };

/** The states a drive can name, in the order the designer lists them. */
export const DRIVE_STATES = ["throttle", "approach", "low", "fired"] as const;

/**
 * A shape turning on its own about a pivot: a dish or a gyro ring. Steady at `speed`, or driven by
 * a state, easing toward the speed that state asks for.
 */
export interface ShapeSpin {
  /** Degrees a second, clockwise; negative turns the other way. Never 0. */
  speed: number;
  /** The pivot, in the shape's own units. Left out, the shape's own centre. */
  x?: number;
  y?: number;
  /** What drives it: the throttle scales its speed, a switch runs it at full or stops it. Never a shot. */
  drive?: Exclude<ShapeDrive, { state: "fired" }>;
}

/**
 * A shape drawn on a hull or a part: shading, a panel, a decal or a lit edge. A hull's are in hull
 * radii, the units mounts use; a part's are in the same units, a twelfth of one.
 */
export interface ArtShape {
  kind: ShapeKind;
  /** Which of the ship's colours it takes. */
  role: ShapeRole;
  /** Draw order: lower draws first, and 0 is the hull level. */
  order?: number;
  /** A transparency multiplier, 0 to 1. */
  alpha?: number;
  /** Clipped to the hull's edge. Shading is. Parts have no edge, so nothing of theirs clips. */
  clip?: boolean;
  /** A polygon's points. A rim shape is stroked through them, open with two points, else closed. */
  points?: HullPoint[];
  /** A circle's, a rect's, an ellipse's or an arc's middle. */
  x?: number;
  y?: number;
  /** A circle's reach: also a ring's outer edge and an arc's or a wedge's radius. */
  r?: number;
  /** An ellipse's two radii. */
  rx?: number;
  ry?: number;
  /** A rect's size, in the frame its `angle` turns. */
  w?: number;
  h?: number;
  /** A rect's corner radius, up to half its shorter side. Left out, the corners are square. */
  corner?: number;
  /** A rect's or an ellipse's turn, degrees clockwise. */
  angle?: number;
  /** An arc's or a wedge's start and end, degrees clockwise from +x. */
  from?: number;
  to?: number;
  /** A ring's hole radius: more than 0 and less than `r`. */
  inner?: number;
  /** A polygon drawn as a line through its points, not closed back to the first. Any role. */
  open?: boolean;
  /** A gradient from its own role's colour. Without one the shape is one flat colour. */
  fade?: ShapeFade;
  /** Drawn only while the part it's on works: under its broken at. A hull has no wear. */
  working?: boolean;
  /** The colour change it blinks or pulses to. Without one it keeps its role's colour. */
  blink?: ShapeBlink;
  /** A halo round it, in the shape's own units: more than 0. Tied to the flash where there is one. */
  glow?: number;
  /** Turning on its own about a pivot. Without one it holds still. */
  spin?: ShapeSpin;
  /** A line's width: a rim shape's, an arc's or an open line's. Without one, the hull edge's own. */
  width?: number;
}

/**
 * Where a spinning shape turns about, in its own units: its spin's pivot where it has one, else its
 * own centre, which is its middle for the kinds that have one and the middle of a polygon's points.
 */
export function spinPivot(shape: ArtShape): HullPoint {
  if (shape.spin?.x !== undefined && shape.spin.y !== undefined) return [shape.spin.x, shape.spin.y];
  if (shape.kind === "polygon") {
    const points = shape.points ?? [];
    if (points.length === 0) return [0, 0];
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }
  return [shape.x ?? 0, shape.y ?? 0];
}

/** Where a cargo pod sits on a hull, in hull radii: its middle, its length along the hull and its width across. */
export interface HullPod {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One hull as the ship file keeps it. */
export interface Hull {
  /** The outline: the clip line every hull shape clips against, and what collisions will use. */
  edge: HullPoint[];
  /** Shading, panels and decals drawn over the body, and any lit edges of their own. */
  shapes: ArtShape[];
  /** Where things go on it. */
  mounts: Mount[];
  /** Where a lane hauler's cargo pods sit, where the hull has them (`docs/working-look-plan.md`, step 3). */
  pods?: HullPod[];
}

/** One fitted part: what it is and how worn. */
export interface Module {
  part: PartId;
  /** 0 is as new. From its part's damaged at it works worse, from broken at it stops, and at 1 it's destroyed. */
  wear: number;
  /** An item that holds charges (an ammo box): the rounds left in it. Without one, it's full. */
  charges?: number;
  /**
   * A gun that consumes ammo: the rounds in the box it holds itself (`docs/gun-box-plan.md`). It
   * takes no bay cell. Without one, the gun holds no box: 0 rounds.
   */
  loaded?: number;
  /**
   * A drone bay: the drones aboard it (`docs/drone-bay-plan.md`), at most its part's `drones`.
   * They take no cargo cell. One that's out flying isn't here until it's home.
   */
  drones?: DroneAboard[];
  /**
   * How cold it has gone in a frozen cloud, 0 warm to 1 fully cold (`docs/cloud-hazards-plan.md`,
   * step 2). Only guns and thrusters have one. Not saved: a loaded game is warm.
   */
  cold?: number;
}

/** A drone riding in a drone bay: what it is (its item), how worn its frame is, and the fuel in its tank. */
export interface DroneAboard {
  item: PartId;
  wear: number;
  fuel: number;
}

/** Everything a ship carries that isn't ore: its fitted modules and its pilot's programs. */
export interface Fitting {
  fit: Partial<Record<MountId, Module>>;
  /** Programs the pilot owns. They go wherever the pilot goes, and need a computer to run. */
  software: Set<PartId>;
  /** The programs loaded in the computer, in the order they were loaded. */
  programs: PartId[];
  /** The pilot's pick for each tweak of each program they own. Missing reads as the default. */
  tweaks: TweakPicks;
  /** What works right now: every working module's part and every running program. Kept up by `refresh`. */
  parts: Set<PartId>;
  /** Modules placed on the cargo bay's grid, taking room from the ore. */
  hold: Placed[];
  /** Ore locked in place in the bay, one cell each: part of the ship's ore, but it stays put. */
  oreBlocks: { x: number; y: number }[];
  /** The decal part each decal mount shows. Looks only. A ship without one shows the first that fits. */
  decals?: Partial<Record<MountId, PartId>>;
}

/** Where a part stops working, as wear, unless it sets its own `brokenAt`. */
export const DEFAULT_BROKEN_AT = 0.5;
/** Where a part starts working worse, as wear, unless it sets its own `damagedAt`. */
export const DEFAULT_DAMAGED_AT = 0.25;
/** The share of its push a damaged thruster still gives. A tuning value. */
export const DAMAGED_THRUST = 0.6;

/** A module's damage level: as new or worn a little, damaged (works, but worse), broken (stops) or destroyed. */
export type WearLevel = "fine" | "damaged" | "broken" | "destroyed";

/** The wear at which this part stops working. */
export function brokenAt(id: PartId): number {
  return partOf(id)?.brokenAt ?? DEFAULT_BROKEN_AT;
}

/** The wear at which this part starts working worse: never past where it breaks. */
export function damagedAt(id: PartId): number {
  return Math.min(partOf(id)?.damagedAt ?? DEFAULT_DAMAGED_AT, brokenAt(id));
}

/** How damaged a part is at this wear. */
export function wearLevel(id: PartId, wear: number): WearLevel {
  if (wear >= 1) return "destroyed";
  if (wear >= brokenAt(id)) return "broken";
  if (wear >= damagedAt(id)) return "damaged";
  return "fine";
}

/** Whether a pair of thresholds can go on a part: both within 0 and 1, damaged at no later than broken at. */
export function validThresholds(damaged: number, broken: number): boolean {
  return Number.isFinite(damaged) && Number.isFinite(broken) && damaged >= 0 && broken <= 1 && damaged <= broken && broken > 0;
}

export const THRUSTER_ROLES: ThrusterRole[] = ["thrusterMain", "thrusterReverse", "thrusterStrafeLeft", "thrusterStrafeRight", "thrusterRotateLeft", "thrusterRotateRight"];

/** How far behind the middle the turn thrusters pushed sideways when turning was tuned. */
const STANDARD_TURN_LEVER = 0.7;

const finite = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** A mount read from a file, with anything missing filled in. */
function readMount(raw: Partial<Mount>, index: number): Mount {
  const mount: Mount = {
    id: typeof raw.id === "string" && raw.id ? raw.id : `mount${index + 1}`,
    name: typeof raw.name === "string" && raw.name ? raw.name : `Mount ${index + 1}`,
    types: strings(raw.types),
    x: finite(raw.x, 0),
    y: finite(raw.y, 0),
    angle: finite(raw.angle, 0),
    scale: finite(raw.scale, 1),
  };
  if (raw.role && THRUSTER_ROLES.includes(raw.role)) mount.role = raw.role;
  if (typeof raw.default === "string" && PARTS.some((part) => part.id === raw.default)) mount.default = raw.default;
  const inside = strings(raw.defaultInside).filter((id): id is PartId => PARTS.some((part) => part.id === id) || isDrone(id as PartId));
  if (inside.length > 0) mount.defaultInside = inside;
  if (typeof raw.alpha === "number" && Number.isFinite(raw.alpha) && raw.alpha < 1) mount.alpha = Math.max(0, raw.alpha);
  if (typeof raw.order === "number" && Number.isFinite(raw.order) && raw.order !== 0) mount.order = raw.order;
  if (raw.decal === true) mount.decal = true;
  if (typeof raw.framePart === "string" && (FRAME_PART_KINDS as readonly string[]).includes(raw.framePart)) mount.framePart = raw.framePart;
  if (raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)) mount.data = JSON.parse(JSON.stringify(raw.data)) as Record<string, unknown>;
  const outside = readOutside(raw.outside);
  if (outside) mount.outside = outside;
  return mount;
}

/** A mount's outside place read from a file: a finite spot, its angle 0 and its scale 1 unless it says so, or none. */
function readOutside(raw: unknown): MountPlace | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { x, y, angle, scale } = raw as Partial<MountPlace>;
  const at = { x: finite(x, NaN), y: finite(y, NaN), angle: finite(angle, 0), scale: finite(scale, 1) };
  return Number.isFinite(at.x) && Number.isFinite(at.y) && at.scale > 0 ? at : undefined;
}

/** A hull's settings read from a file, with anything missing or unknown left out. */
function readHullInfo(raw: Partial<HullInfo> | undefined): HullInfo {
  const programs = strings(raw?.programs).filter((id): id is PartId => programDef(id) !== undefined);
  const usedBy = strings(raw?.usedBy).filter((use): use is HullUse => (HULL_USES as readonly string[]).includes(use));
  // The stats are always present as keys, so a file without one clears a value read before.
  const stat = (key: "price" | "blueprintPrice" | "weight" | "hull"): number | undefined => {
    const value = raw?.[key];
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
  };
  // An empty name is no name: the id's words stand in.
  const name = typeof raw?.name === "string" && raw.name.trim() !== "" ? raw.name.trim() : undefined;
  const info: HullInfo = { programs: [...new Set(programs)], loadouts: readLoadouts(raw?.loadouts), usedBy, name, price: stat("price"), blueprintPrice: stat("blueprintPrice"), weight: stat("weight"), hull: stat("hull"), aiOnly: undefined, docks: undefined };
  if (raw?.aiOnly === true) info.aiOnly = true;
  if (raw?.docks === "berth") info.docks = "berth";
  return info;
}

/** A hull's loadouts read from a file: a name, program ids the game knows, and no repeated names. */
function readLoadouts(raw: unknown): Loadout[] {
  if (!Array.isArray(raw)) return [];
  const loadouts: Loadout[] = [];
  const names = new Set<string>();
  for (const each of raw as Partial<Loadout>[]) {
    if (!each || typeof each.name !== "string" || each.name === "" || names.has(each.name)) continue;
    names.add(each.name);
    const list = (value: unknown) => [...new Set(strings(value).filter((id): id is PartId => programDef(id) !== undefined))];
    loadouts.push({ name: each.name, core: list(each.core), comfort: list(each.comfort) });
  }
  return loadouts;
}

/** The ship file the game shipped with, as read. */
export const SHIPPED_SHIPS: ShipFile = JSON.parse(JSON.stringify(shipFile)) as ShipFile;

/**
 * Cockpit glass's editable stats as the code in `parts.ts` ships them: glass isn't a module
 * definition, so a ship file's `partStats` still sit on top of these for it.
 */
const GLASS_STATS = new Map(
  PARTS.filter((part) => part.subtype === undefined).map((part) => [
    part.id,
    {
      weight: part.weight,
      tier: part.tier,
      ...(part.shape !== undefined ? { shape: { ...part.shape } } : {}),
      icon: { ...part.icon },
    } as PartStats,
  ]),
);

/**
 * Puts a part's stats back: a definition's as the shipped items file has them, or, for one it
 * hasn't got (a copy), as its sub-type's defaults; cockpit glass's as the code has them. A
 * definition's shape, price and icon are its item's: the Items page owns those.
 */
export function resetPartStats(id: PartId): void {
  const part = PARTS.find((each) => each.id === id);
  if (part?.subtype !== undefined) return resetModuleStats(id);
  const base = GLASS_STATS.get(id);
  if (!part || !base) return;
  for (const key of ["set", "explosive", "damagedAt", "brokenAt"] as const) delete part[key];
  if (base.shape) part.shape = { ...base.shape };
  else delete part.shape;
  part.icon = { ...base.icon! };
  part.weight = base.weight!;
  part.tier = base.tier!;
}

/** Cockpit glass's stats that differ from the code's own, to keep in the ship file. Definitions keep theirs in the items file. */
function partStatsNow(): NonNullable<ShipFile["partStats"]> {
  const out: NonNullable<ShipFile["partStats"]> = {};
  for (const part of PARTS) {
    const base = GLASS_STATS.get(part.id);
    if (part.subtype !== undefined || !base) continue;
    const diff: PartStats = {};
    for (const key of ["weight", "set", "explosive", "damagedAt", "brokenAt"] as const) {
      if (part[key] !== base[key]) diff[key] = part[key];
    }
    if (part.shape && JSON.stringify(part.shape) !== JSON.stringify(base.shape)) diff.shape = { ...part.shape };
    if (JSON.stringify(part.icon) !== JSON.stringify(base.icon)) diff.icon = { ...part.icon };
    if (part.tier !== base.tier) diff.tier = part.tier;
    if (Object.keys(diff).length > 0) out[part.id] = diff;
  }
  return out;
}

/** The cell on a grid's edge nearest to this one: where a bay's entry has to be. */
export const onEdge = onGridEdge;

/**
 * Sits a file's stats for a part over its own, skipping anything invalid: cockpit glass's over
 * the code's, and a definition's (from a file from before definitions) over its item's.
 */
function applyPartStats(id: PartId, stats: PartStats): void {
  const part = PARTS.find((each) => each.id === id);
  if (!part || part.kind === "program") return;
  for (const key of ["weight", "cpu", "ram", "explosive"] as const) {
    const value = stats[key];
    if (value !== undefined && Number.isFinite(value) && value >= 0) part[key] = value;
  }
  applyThresholds(part, stats);
  // A drone bay holds a whole number of drones, one at least.
  if (part.drones !== undefined && stats.drones !== undefined && Number.isInteger(stats.drones) && stats.drones >= 1) part.drones = stats.drones;
  const cells = (value: unknown, min: number) => typeof value === "number" && Number.isInteger(value) && value >= min;
  const bay = stats.bay;
  if (part.bay && bay && cells(bay.w, 1) && cells(bay.h, 1) && bay.entry && cells(bay.entry.x, 0) && cells(bay.entry.y, 0)) {
    const size = cells(bay.entry.size, 1) ? (bay.entry.size as number) : 1;
    part.bay = { w: bay.w, h: bay.h, entry: { ...onEdge(bay.w, bay.h, bay.entry), ...(size > 1 ? { size } : {}) } };
  }
  // A module's shape and icon are its item's: the item designer owns them.
  if (itemOwned(id)) {
    if (stats.set !== undefined && Number.isFinite(stats.set) && stats.set >= 1) part.set = Math.round(stats.set);
    if (stats.tier === 0 || stats.tier === 1 || stats.tier === 2) part.tier = stats.tier;
    return;
  }
  const shape = stats.shape;
  if (shape && cells(shape.w, 1) && cells(shape.h, 1)) part.shape = { w: shape.w, h: shape.h };
  if (stats.tier === 0 || stats.tier === 1 || stats.tier === 2) part.tier = stats.tier;
  if (stats.set !== undefined && Number.isFinite(stats.set) && stats.set >= 1) part.set = Math.round(stats.set);
  applyIcon(part, stats.icon);
}

/** Sits a file's damage thresholds over the part's own, as a pair, and only if they make sense together. */
function applyThresholds(part: Part, stats: PartStats): void {
  if (stats.damagedAt === undefined && stats.brokenAt === undefined) return;
  const damaged = stats.damagedAt ?? part.damagedAt ?? DEFAULT_DAMAGED_AT;
  const broken = stats.brokenAt ?? part.brokenAt ?? DEFAULT_BROKEN_AT;
  if (!validThresholds(damaged, broken)) return;
  if (stats.damagedAt !== undefined) part.damagedAt = damaged;
  if (stats.brokenAt !== undefined) part.brokenAt = broken;
}

/** Sits a designed icon over the code's own, skipping anything invalid. */
function applyIcon(part: Part, icon: PartIcon | undefined): void {
  if (!icon || typeof icon !== "object" || !hasGlyph(String(icon.glyph))) return;
  const colour = (value: unknown): value is string => typeof value === "string" && value !== "";
  if (!colour(icon.primary) || !colour(icon.secondary) || !colour(icon.border)) return;
  const mark = typeof icon.mark === "string" ? icon.mark : "";
  part.icon = { glyph: icon.glyph, primary: icon.primary, secondary: icon.secondary, border: icon.border, ...(mark ? { mark } : {}) };
}

/**
 * The parts' art as it is now, kept in the ship file only where it differs from the code's own
 * drawing: stretched, faded or in other colours. Changed in place by the hull designer.
 */
export const PART_ART: Partial<Record<PartId, PartArt>> = {};

/**
 * Puts a part's art back as the game ships it: the shapes of the file's own drawing where it has
 * one (the cockpits, the tractor), and nothing, so the code's drawing returns, where it hasn't.
 */
export function resetPartArt(id: PartId): void {
  const shipped = SHIPPED_SHIPS.partArt?.[id];
  if (shipped) PART_ART[id] = cleanPartArt(shipped);
  else delete PART_ART[id];
}

/** The part of an art someone set that says something, with anything invalid or at the default left out. */
function cleanPartArt(art: PartArt): PartArt {
  const clean: PartArt = {};
  const scale = (value: unknown): number | undefined =>
    typeof value === "number" && Number.isFinite(value) && value >= 0.2 && value <= 4 && value !== 1 ? value : undefined;
  const colour = (value: unknown) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined);
  const scaleX = scale(art.scaleX);
  const scaleY = scale(art.scaleY);
  if (scaleX !== undefined) clean.scaleX = scaleX;
  if (scaleY !== undefined) clean.scaleY = scaleY;
  if (typeof art.alpha === "number" && Number.isFinite(art.alpha) && art.alpha >= 0 && art.alpha < 1) clean.alpha = art.alpha;
  const metal = colour(art.metal);
  const rim = colour(art.rim);
  const shade = colour(art.shade);
  const glass = colour(art.glass);
  if (metal) clean.metal = metal;
  if (rim) clean.rim = rim;
  if (shade) clean.shade = shade;
  if (glass) clean.glass = glass;
  const shapes = readShapes(art.shapes);
  if (shapes.length > 0) clean.shapes = shapes;
  return clean;
}

/** Sits a file's art for a part over the code's own drawing, skipping anything invalid. */
function applyPartArt(id: PartId, art: PartArt): void {
  if (!PARTS.some((part) => part.id === id && part.kind !== "program")) return;
  const clean = cleanPartArt(art);
  if (Object.keys(clean).length > 0) PART_ART[id] = clean;
}

/** The parts' art that differs from the code's own, to keep in the ship file. */
function partArtNow(): NonNullable<ShipFile["partArt"]> {
  const out: NonNullable<ShipFile["partArt"]> = {};
  for (const [id, art] of Object.entries(PART_ART) as [PartId, PartArt][]) {
    const clean = cleanPartArt(art);
    if (Object.keys(clean).length > 0) out[id] = clean;
  }
  return out;
}

/** The mount types there are. Changed in place by the hull designer. */
export const MOUNT_TYPES: string[] = [];
/**
 * Each mount type's list of the definitions it accepts (`docs/module-definitions-plan.md`). Changed
 * in place by the hull designer, through `setAccepts` and the rest, which keep `partMounts` in step.
 */
export const MOUNT_ACCEPTS: Record<string, PartId[]> = {};
/** The mount types each definition fits, worked out from `MOUNT_ACCEPTS`: rebuilt when it changes. */
let FITS: Map<PartId, string[]> | null = null;

/** Call after changing `MOUNT_ACCEPTS` by hand. */
export function acceptsChanged(): void {
  FITS = null;
}

/** Puts a definition on a mount type's list, or takes it off. */
export function setAccepts(type: string, id: PartId, on: boolean): void {
  const list = (MOUNT_ACCEPTS[type] ??= []);
  const at = list.indexOf(id);
  if (on && at < 0) list.push(id);
  if (!on && at >= 0) list.splice(at, 1);
  acceptsChanged();
}

/** A copy goes on every list its source is on (`docs/module-definitions-plan.md`). */
export function acceptLike(id: PartId, source: PartId): void {
  for (const list of Object.values(MOUNT_ACCEPTS)) if (list.includes(source) && !list.includes(id)) list.push(id);
  acceptsChanged();
}

/** Takes a definition off every list: it's gone. */
export function acceptNowhere(id: PartId): void {
  for (const list of Object.values(MOUNT_ACCEPTS)) {
    const at = list.indexOf(id);
    if (at >= 0) list.splice(at, 1);
  }
  acceptsChanged();
}

/**
 * The accepted lists a file holds: its `mountAccepts`, or, from a file from before definitions,
 * its `partMounts` turned round, each type listing the parts in the order the file named them.
 */
export function readAccepts(file: Pick<ShipFile, "mountAccepts" | "partMounts">): Record<string, PartId[]> {
  const out: Record<string, PartId[]> = {};
  if (file.mountAccepts && typeof file.mountAccepts === "object") {
    for (const [type, list] of Object.entries(file.mountAccepts)) out[type] = [...new Set(strings(list))];
    return out;
  }
  for (const [id, types] of Object.entries(file.partMounts ?? {})) {
    for (const type of strings(types)) {
      const list = (out[type] ??= []);
      if (!list.includes(id)) list.push(id);
    }
  }
  return out;
}
/** The parts flagged as decals: looks only, and only for decal mounts. Changed in place by the hull designer. */
export const DECAL_PARTS: PartId[] = [];
/** Each hull's mounts, by hull name. The arrays are changed in place, so everything holding them sees it. */
export const HULL_MOUNTS: Record<string, Mount[]> = {};
/** Each hull's outline, by hull name: what it's filled with, clipped against and edged with. */
export const HULL_EDGE: Record<string, HullPoint[]> = {};
/** The shapes drawn on each hull, by hull name: shading, panels and decals over the outline. */
export const HULL_SHAPES: Record<string, ArtShape[]> = {};
/** Each hull's cargo pod places, by hull name (`docs/working-look-plan.md`, step 3). */
export const HULL_PODS: Record<string, HullPod[]> = {};
/** What else each hull has: its default programs and what it's used for. Changed in place by the hull designer. */
export const HULL_INFO: Record<string, HullInfo> = {};

/** Hull names already warned about, so a ship drawn every frame doesn't flood the console. */
const NO_SUCH_HULL = new Set<string>();

/**
 * A hull the game can fly, by name: the racer when a save or a world names one the file hasn't
 * got, so an old or edited file falls back rather than crashing.
 */
export function hullNamed(model: ShipModel): ShipModel {
  if (HULL_MOUNTS[model]) return model;
  const fallback = HULL_MOUNTS.racer ? "racer" : Object.keys(HULL_MOUNTS)[0] ?? "";
  if (!NO_SUCH_HULL.has(model)) {
    NO_SUCH_HULL.add(model);
    console.warn(`jam: no hull called "${model}" in src/hulls.json; the ${fallback || "nothing"} stands in for it`);
  }
  return fallback;
}

/** A hull's mounts, falling back as `hullNamed` does. */
export function hullMounts(model: ShipModel): Mount[] {
  return HULL_MOUNTS[hullNamed(model)] ?? [];
}

/** A hull's outline, falling back as `hullNamed` does. */
export function hullEdge(model: ShipModel): HullPoint[] {
  return HULL_EDGE[hullNamed(model)] ?? [];
}

/**
 * How far a hull's outline reaches from its middle along a direction, in hull units (a hull radius
 * being one). The direction is the hull's own: nose along +x, as the outline is drawn. A collision
 * meets the edge where it is drawn from the side it touches: the furthest point of the outline that
 * way, not a racer-sized circle round the middle. A hull with no outline, or a direction from its
 * middle, reaches one.
 */
export function hullReach(model: ShipModel, dx: number, dy: number): number {
  const edge = hullEdge(model);
  if (edge.length < 3) return 1;
  const length = Math.hypot(dx, dy);
  if (length === 0) return 1;
  const x = dx / length;
  const y = dy / length;
  let reach = -Infinity;
  for (const [px, py] of edge) reach = Math.max(reach, px * x + py * y);
  // The middle inside the outline always has something ahead; one is the fallback for a hull
  // whose points all sit behind a direction (an edited outline gone off its middle).
  return reach > 0 ? reach : 1;
}

/**
 * The furthest a hull's outline reaches in any direction, in hull units: no `hullReach` is ever
 * more, so a collision missed at this circle is missed by the outline too, and the outline's own
 * reach need only be worked out for what comes this close.
 */
export function hullMaxReach(model: ShipModel): number {
  let reach = 1;
  for (const [px, py] of hullEdge(model)) reach = Math.max(reach, Math.hypot(px, py));
  return reach;
}

/** The shapes drawn on a hull, falling back as `hullNamed` does. */
export function hullShapes(model: ShipModel): ArtShape[] {
  return HULL_SHAPES[hullNamed(model)] ?? [];
}

/** The cargo pod places on a hull, falling back as `hullNamed` does. */
export function hullPods(model: ShipModel): HullPod[] {
  return HULL_PODS[hullNamed(model)] ?? [];
}

/** The hull points every hull has unless its own say otherwise. */
export const MAX_HULL = 100;

/** A hull's own record: its default programs, loadouts and uses. */
export function hullInfo(model: ShipModel): HullInfo {
  return HULL_INFO[hullNamed(model)] ?? { programs: [], loadouts: [], usedBy: [] };
}

/** The hulls a new game offers: those the file marks `newGame`, in the file's order. */
/** Whether a hull is a frame for something that stands still: a station, the pirate base or a deposit. */
export function isFrame(model: ShipModel): boolean {
  return hullInfo(model).usedBy.some((use) => (FRAME_USES as readonly HullUse[]).includes(use));
}

/** The hulls ships fly: every hull but the frames of things that stand still. */
export function shipModels(): ShipModel[] {
  return SHIP_MODELS.filter((model) => !isFrame(model));
}

/** The frames a node of this use can be drawn from: the hulls flagged for it. */
export function framesFor(use: FrameUse): ShipModel[] {
  return SHIP_MODELS.filter((model) => hullInfo(model).usedBy.includes(use));
}

/** The hulls a ship of some use is built on, in the file's order: the first is the one the game picks. */
export function hullsFor(use: HullUse): ShipModel[] {
  return SHIP_MODELS.filter((model) => hullInfo(model).usedBy.includes(use));
}

export function newGameHulls(): ShipModel[] {
  return SHIP_MODELS.filter((model) => hullInfo(model).usedBy.includes("newGame") && !hullInfo(model).aiOnly);
}

/** Whether a hull is for AI ships only: never sold, funded or offered to the player. */
export function isAiOnly(model: ShipModel): boolean {
  return hullInfo(model).aiOnly === true;
}

/** The hulls the player can come to own: every ship hull but the AI-only ones, in the file's order. */
export function playerHulls(): ShipModel[] {
  return shipModels().filter((model) => !isAiOnly(model));
}

/** A hull's name as people read it: its own name from the ship file, or its id in words, `racerCopy` being "Racer Copy". */
export function hullName(model: string): string {
  return HULL_INFO[model]?.name ?? hullIdName(model);
}

/** A hull's id in words, for when it has no name of its own: `racerCopy` is "Racer Copy". */
export function hullIdName(model: string): string {
  const words = model
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== "");
  if (words.length === 0) return model;
  return words.map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase()).join(" ");
}

/** The hull points a ship of this model has: its own, or `MAX_HULL`. */
export function hullMax(model: ShipModel): number {
  return HULL_INFO[hullNamed(model)]?.hull ?? MAX_HULL;
}

/** The point pairs of an outline or a polygon, with anything that isn't a finite pair left out. */
function readPoints(raw: unknown): HullPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: HullPoint[] = [];
  for (const each of raw as unknown[]) {
    if (!Array.isArray(each) || each.length !== 2) continue;
    const [x, y] = each as unknown[];
    if (typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)) points.push([x, y]);
  }
  return points;
}

/**
 * One shape read from a file, with anything invalid or missing dropped: a polygon needs three
 * points (two for a rim line or an open one), a circle a reach, a rect a size, an ellipse both
 * radii, an arc or a wedge a radius and two different angles, a ring a hole inside its reach.
 */
function readShape(raw: Partial<ArtShape>): ArtShape | null {
  if (!raw || typeof raw !== "object") return null;
  const kind = raw.kind;
  if (!SHAPE_KINDS.includes(kind as ShapeKind)) return null;
  const role = (SHAPE_ROLES as readonly string[]).includes(raw.role as string) ? (raw.role as ShapeRole) : "body";
  const shape: ArtShape = { kind: kind as ShapeKind, role };
  // A reach, a size or a line's width: a number, and more than nothing.
  const size = (value: unknown, min: number): number | undefined =>
    typeof value === "number" && Number.isFinite(value) && value >= min ? value : undefined;
  const number = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
  if (typeof raw.order === "number" && Number.isFinite(raw.order) && raw.order !== 0) shape.order = raw.order;
  if (typeof raw.alpha === "number" && Number.isFinite(raw.alpha) && raw.alpha >= 0 && raw.alpha < 1) shape.alpha = raw.alpha;
  if (raw.clip === true) shape.clip = true;
  const fade = readFade(raw.fade);
  if (fade) shape.fade = fade;
  if (raw.working === true) shape.working = true;
  const blink = readBlink(raw.blink);
  if (blink) shape.blink = blink;
  const glow = number(raw.glow);
  if (glow !== undefined && glow > 0) shape.glow = glow;
  const spin = readSpin(raw.spin);
  if (spin) shape.spin = spin;
  if (kind === "polygon") {
    const points = readPoints(raw.points);
    const open = raw.open === true;
    // A rim line needs only two points, and so does an open one; anything filled needs three.
    const fewest = open || role === "rim" ? 2 : 3;
    if (points.length < fewest) return null;
    shape.points = points;
    if (open) shape.open = true;
    const width = size(raw.width, 0.05);
    if ((role === "rim" || open) && width !== undefined) shape.width = width;
    return shape;
  }
  const x = number(raw.x);
  const y = number(raw.y);
  if (x === undefined || y === undefined) return null;
  shape.x = x;
  shape.y = y;
  // A rim shape of any kind is a line, so it can have a width of its own, as an arc can. Kept last,
  // where the file has it, so saving writes the keys in the order they came.
  const rimWidth = size(raw.width, 0.05);
  const lined = (done: ArtShape): ArtShape => {
    if (role === "rim" && rimWidth !== undefined) done.width = rimWidth;
    return done;
  };
  if (kind === "circle") {
    const r = size(raw.r, 0.01);
    if (r === undefined) return null;
    shape.r = r;
    return lined(shape);
  }
  if (kind === "ellipse") {
    const rx = size(raw.rx, 0.01);
    const ry = size(raw.ry, 0.01);
    if (rx === undefined || ry === undefined) return null;
    shape.rx = rx;
    shape.ry = ry;
    if (number(raw.angle) !== undefined && raw.angle !== 0) shape.angle = raw.angle;
    return lined(shape);
  }
  if (kind === "ring") {
    const r = size(raw.r, 0.01);
    const inner = size(raw.inner, 0.01);
    if (r === undefined || inner === undefined || inner <= 0 || inner >= r) return null;
    shape.r = r;
    shape.inner = inner;
    return lined(shape);
  }
  if (kind === "arc" || kind === "wedge") {
    const r = size(raw.r, 0.01);
    const from = number(raw.from);
    const to = number(raw.to);
    if (r === undefined || from === undefined || to === undefined || from === to) return null;
    shape.r = r;
    shape.from = from;
    shape.to = to;
    // An arc is a line, so it can have a width of its own. A wedge is a slice, filled.
    if (kind === "arc" && rimWidth !== undefined) shape.width = rimWidth;
    return lined(shape);
  }
  const w = size(raw.w, 0.01);
  const h = size(raw.h, 0.01);
  if (w === undefined || h === undefined) return null;
  shape.w = w;
  shape.h = h;
  if (number(raw.angle) !== undefined && raw.angle !== 0) shape.angle = raw.angle;
  const corner = size(raw.corner, 0.01);
  if (corner !== undefined) shape.corner = Math.min(corner, Math.min(w, h) / 2);
  return lined(shape);
}

/** A `#rrggbb` colour as the file writes one, or undefined for anything else. */
function cssColour(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const colour = value.trim();
  return /^#[0-9a-f]{6}$/i.test(colour) ? colour.toLowerCase() : undefined;
}

/**
 * A shape's colour change read from a file, or none where it can't work, so the shape stays still:
 * it needs a flash colour and a flash longer than nothing, and a rest between flashes of 0 or more.
 * A rest colour it can't read is left out, so the shape rests in its role's colour; so is an offset.
 */
function readBlink(raw: unknown): ShapeBlink | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const blink = raw as Partial<ShapeBlink>;
  const colour = cssColour(blink.colour);
  const on = finiteOrUndefined(blink.on);
  const off = finiteOrUndefined(blink.off);
  if (colour === undefined || on === undefined || on <= 0 || off === undefined || off < 0) return undefined;
  const read: ShapeBlink = { colour, on, off };
  const rest = cssColour(blink.rest);
  if (rest !== undefined) read.rest = rest;
  const offset = finiteOrUndefined(blink.offset);
  if (offset !== undefined && offset !== 0) read.offset = offset;
  if (blink.fade === true) read.fade = true;
  const drive = readDrive(blink.drive);
  if (drive) read.drive = drive;
  return read;
}

/**
 * What drives a shape, read from a file, or none where it can't work, so the shape keeps its clock:
 * a state nobody knows, or a running-low with no item to watch. A range of nothing or less and a
 * line outside 0 to 1 are left out, so the defaults apply.
 */
function readDrive(raw: unknown): ShapeDrive | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const drive = raw as { state?: unknown; range?: unknown; item?: unknown; share?: unknown };
  switch (drive.state) {
    case "throttle":
    case "fired":
      return { state: drive.state };
    case "approach": {
      const range = finiteOrUndefined(drive.range);
      return range !== undefined && range > 0 ? { state: "approach", range } : { state: "approach" };
    }
    case "low": {
      if (typeof drive.item !== "string" || drive.item.trim() === "") return undefined;
      const share = finiteOrUndefined(drive.share);
      return share !== undefined && share >= 0 && share <= 1 ? { state: "low", item: drive.item, share } : { state: "low", item: drive.item };
    }
    default:
      return undefined;
  }
}

/**
 * A shape's spin read from a file, or none where it can't turn: a speed that isn't a number other
 * than 0. A pivot coordinate it can't read is left out, so the shape's centre applies, and a shot
 * can't drive a spin, so that drive is left out and it turns steadily.
 */
function readSpin(raw: unknown): ShapeSpin | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const spin = raw as Partial<ShapeSpin>;
  const speed = finiteOrUndefined(spin.speed);
  if (speed === undefined || speed === 0) return undefined;
  const read: ShapeSpin = { speed };
  const x = finiteOrUndefined(spin.x);
  const y = finiteOrUndefined(spin.y);
  // A pivot is a point: half of one is no pivot at all.
  if (x !== undefined && y !== undefined) {
    read.x = x;
    read.y = y;
  }
  const drive = readDrive(spin.drive);
  if (drive && drive.state !== "fired") read.drive = drive;
  return read;
}

/** A number from a file, or undefined for anything that isn't one. */
const finiteOrUndefined = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

/**
 * A shape's gradient read from a file, or none where it can't work: a type nobody knows, points
 * it hasn't got, a reach of nothing, or a `to` that isn't a role. The shape is then flat.
 */
function readFade(raw: unknown): ShapeFade | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const fade = raw as Partial<ShapeFade>;
  if (fade.type !== "line" && fade.type !== "round") return undefined;
  let to: ShapeRole | undefined;
  if (fade.to !== undefined) {
    if (!(SHAPE_ROLES as readonly string[]).includes(fade.to as string)) return undefined;
    to = fade.to as ShapeRole;
  }
  const point = (value: unknown): HullPoint | undefined => {
    if (!Array.isArray(value) || value.length !== 2) return undefined;
    const [x, y] = value as unknown[];
    return typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y) ? [x, y] : undefined;
  };
  if (fade.type === "line") {
    const from = point(fade.from);
    const end = point(fade.end);
    if (!from || !end) return undefined;
    return { type: "line", ...(to ? { to } : {}), from, end };
  }
  const value = (each: unknown): number | undefined => (typeof each === "number" && Number.isFinite(each) ? each : undefined);
  const x = value(fade.x);
  const y = value(fade.y);
  const reach = value(fade.reach);
  if (x === undefined || y === undefined || reach === undefined || reach <= 0) return undefined;
  return { type: "round", ...(to ? { to } : {}), x, y, reach };
}

/** The shapes a hull or a part is drawn with, read from a file. */
function readShapes(raw: unknown): ArtShape[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Partial<ArtShape>[]).map(readShape).filter((shape): shape is ArtShape => shape !== null);
}

/**
 * A hull's outline read from a file. An outline is the one thing a hull can't do without, so a
 * file that has none for a hull the shipped file knows falls back to the shipped one.
 */
function readEdge(raw: unknown, model: string): HullPoint[] {
  const edge = readPoints(raw);
  if (edge.length >= 3) return edge;
  return readPoints(SHIPPED_SHIPS.hulls?.[model]?.edge);
}

/** A hull's cargo pod places read from a file: each a finite spot with a positive size. */
function readPods(raw: unknown): HullPod[] {
  if (!Array.isArray(raw)) return [];
  const pods: HullPod[] = [];
  for (const each of raw as Partial<HullPod>[]) {
    if (!each || typeof each !== "object") continue;
    const x = finite(each.x, NaN);
    const y = finite(each.y, NaN);
    const w = finite(each.w, NaN);
    const h = finite(each.h, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(w > 0) || !(h > 0)) continue;
    pods.push({ x, y, w, h });
  }
  return pods;
}

/**
 * Puts a ship file into play: mount types, which parts fit them, every hull's outline, shapes,
 * mounts and stats. A hull is just a name: the file's list is `SHIP_MODELS`.
 */
export function useShipFile(file: ShipFile): void {
  MOUNT_TYPES.splice(0, MOUNT_TYPES.length, ...strings(file.mountTypes));
  for (const type of Object.keys(MOUNT_ACCEPTS)) delete MOUNT_ACCEPTS[type];
  Object.assign(MOUNT_ACCEPTS, readAccepts(file));
  acceptsChanged();
  // Cockpit glass starts as the code has it, then the file's stats sit on top. A definition's are its
  // item's; a file from before definitions kept the ones that differed from the code's here, and they go on its item.
  for (const id of GLASS_STATS.keys()) resetPartStats(id);
  for (const [id, stats] of Object.entries(file.partStats ?? {}) as [PartId, PartStats][]) applyPartStats(id, stats);
  // The same for how they draw.
  for (const id of Object.keys(PART_ART) as PartId[]) delete PART_ART[id];
  for (const [id, art] of Object.entries(file.partArt ?? {}) as [PartId, PartArt][]) applyPartArt(id, art);
  DECAL_PARTS.splice(0, DECAL_PARTS.length, ...strings(file.decalParts).filter((id): id is PartId => PARTS.some((part) => part.id === id && part.kind !== "program")));
  // The hulls: the file's names, in its order, and each one's outline, shapes and mounts.
  const hulls = (file.hulls ?? {}) as Record<string, Partial<Hull>>;
  const models = Object.keys(hulls).filter((model) => model !== "");
  SHIP_MODELS.splice(0, SHIP_MODELS.length, ...models);
  for (const model of Object.keys(HULL_MOUNTS)) {
    if (models.includes(model)) continue;
    delete HULL_MOUNTS[model];
    delete HULL_EDGE[model];
    delete HULL_SHAPES[model];
    delete HULL_PODS[model];
    delete HULL_INFO[model];
  }
  for (const model of models) {
    const hull = hulls[model] ?? {};
    // A draft kept before hulls nested their mounts has the mounts array itself.
    const raw = Array.isArray(hull) ? (hull as unknown as Mount[]) : hull.mounts;
    const mounts = (Array.isArray(raw) ? raw : []).map(readMount);
    // The arrays are kept and filled, so everything holding one sees the change.
    (HULL_MOUNTS[model] ??= []).splice(0, HULL_MOUNTS[model].length, ...mounts);
    (HULL_EDGE[model] ??= []).splice(0, HULL_EDGE[model].length, ...readEdge(hull.edge, model));
    (HULL_SHAPES[model] ??= []).splice(0, HULL_SHAPES[model].length, ...readShapes(hull.shapes));
    (HULL_PODS[model] ??= []).splice(0, HULL_PODS[model].length, ...readPods(hull.pods));
    Object.assign((HULL_INFO[model] ??= { programs: [], loadouts: [], usedBy: [] }), readHullInfo(file.hullInfo?.[model]));
  }
  useTemplates(file.templates, models);
  hullsChanged();
}

/** Tells the items the hulls there are now, so each has its blueprint item. Call it after adding, removing or renaming a hull. */
export function hullsChanged(): void {
  useHulls(SHIP_MODELS.map((model) => ({ model, name: hullName(model) })));
}
useShipFile(SHIPPED_SHIPS);

/**
 * A hull draft kept from before the shipped file grew: the shipped hulls, mount types and part
 * fits it hasn't got are put in, so the game still finds the hulls its code and world name
 * (a draft from before station frames has no "station"). What the draft has stays as it is.
 * A hull taken out in the draft comes back too: a draft can't tell taken out from added since.
 * Returns the filled-in file and the names of the hulls put back.
 */
export function topUpShipFile(draft: ShipFile, shipped: ShipFile): { file: ShipFile; added: string[] } {
  const file = JSON.parse(JSON.stringify(draft)) as ShipFile;
  const missing = <T>(have: T[], from: T[]) => from.filter((each) => !have.includes(each));
  file.mountTypes = [...strings(file.mountTypes), ...missing(strings(file.mountTypes), strings(shipped.mountTypes))];
  // The shipped mount types' lists it hasn't got go in; the ones it has stay as they are.
  file.mountAccepts = { ...readAccepts(shipped), ...readAccepts(file) };
  delete file.partMounts;
  file.hulls ??= {};
  const added = Object.keys(shipped.hulls ?? {}).filter((model) => !(model in file.hulls));
  for (const model of added) {
    file.hulls[model] = JSON.parse(JSON.stringify(shipped.hulls[model]));
    const info = shipped.hullInfo?.[model];
    if (info) (file.hullInfo ??= {})[model] = JSON.parse(JSON.stringify(info));
  }
  // So do the shipped templates it hasn't got, by id.
  const templates = Array.isArray(file.templates) ? file.templates : [];
  const newTemplates = (shipped.templates ?? []).filter((each) => !templates.some((had) => had.id === each.id));
  if (newTemplates.length > 0) file.templates = [...templates, ...JSON.parse(JSON.stringify(newTemplates))];
  return { file, added };
}

/** The ship file as it is now, to save. */
export function shipFileNow(): ShipFile {
  const hulls: Record<string, Hull> = {};
  for (const model of SHIP_MODELS) {
    const pods = HULL_PODS[model] ?? [];
    hulls[model] = {
      edge: HULL_EDGE[model] ?? [],
      shapes: HULL_SHAPES[model] ?? [],
      mounts: HULL_MOUNTS[model] ?? [],
      ...(pods.length > 0 ? { pods } : {}),
    };
  }
  return JSON.parse(
    JSON.stringify({ mountTypes: MOUNT_TYPES, mountAccepts: acceptsNow(), decalParts: DECAL_PARTS, hulls, hullInfo: HULL_INFO, ...glassStats(), partArt: partArtNow(), ...(TEMPLATES.length > 0 ? { templates: TEMPLATES } : {}) }),
  ) as ShipFile;
}

/** Whether a ship has no tank fitted at all: nothing to burn, and nothing to fill. */
export function tankless(ship: Fitting & { model: ShipModel }): boolean {
  return tankMounts(ship).length === 0;
}
/** A fuel tank on a mount: how much it holds, and how worn it is (from a leak to gone). */
export interface TankMount {
  mount: Mount;
  /** The fuel it holds, full. */
  capacity: number;
  wear: number;
}

/**
 * The fuel tanks a ship has fitted and not destroyed, in the hull's order. A damaged one is still
 * a tank: it holds fuel, and slowly loses it (see the leak in `Sim`). A destroyed one is a stub
 * that holds nothing, so its room is gone with its fuel.
 */
export function tankMounts(ship: Fitting & { model: ShipModel }): TankMount[] {
  const tanks: TankMount[] = [];
  for (const mount of hullMounts(ship.model)) {
    const module = ship.fit[mount.id];
    if (!module || module.wear >= 1) continue;
    const capacity = partOf(module.part).tank ?? 0;
    if (capacity > 0) tanks.push({ mount, capacity, wear: module.wear });
  }
  return tanks;
}

/** How much fuel a ship's tanks hold between them: its range in one number. */
export function tankCapacity(ship: Fitting & { model: ShipModel }): number {
  return tankMounts(ship).reduce((held, tank) => held + tank.capacity, 0);
}

/** What a ship's tanks hold, full, as the amount in each mount. */
export function fullTanks(ship: Fitting & { model: ShipModel }): Partial<Record<MountId, number>> {
  const held: Partial<Record<MountId, number>> = {};
  for (const tank of tankMounts(ship)) held[tank.mount.id] = tank.capacity;
  return held;
}

/**
 * The same fuel, shared out over the tanks as they are now: each takes a share in proportion to
 * what it holds. Used when a ship's fuel arrives without its tanks (an older save), and when the
 * fitting changes under it.
 */
export function shareTanks(ship: Fitting & { model: ShipModel }, fuel: number): Partial<Record<MountId, number>> {
  const tanks = tankMounts(ship);
  const capacity = tanks.reduce((held, tank) => held + tank.capacity, 0);
  const held: Partial<Record<MountId, number>> = {};
  let left = Math.max(0, fuel);
  tanks.forEach((tank, i) => {
    const share = i === tanks.length - 1 ? left : capacity > 0 ? (fuel * tank.capacity) / capacity : 0;
    const amount = Math.max(0, Math.min(tank.capacity, share, left));
    held[tank.mount.id] = amount;
    left -= amount;
  });
  return held;
}

/** Whether a part is a decal: it shows on decal mounts for looks only, and is never fitted for real. */
export function isDecal(id: PartId): boolean {
  return DECAL_PARTS.includes(id);
}

/** Kept for the hull designer's callers: nothing is cached any more. */
export function mountsMoved(): void {}

export function mountOf(model: ShipModel, id: MountId): Mount | undefined {
  return hullMounts(model).find((mount) => mount.id === id);
}

/** Cockpit glass's edited stats, kept in the ship file only when there are some. */
function glassStats(): Pick<ShipFile, "partStats"> {
  const stats = partStatsNow();
  return Object.keys(stats).length > 0 ? { partStats: stats } : {};
}

/** The accepted lists as they are now, to save: one per mount type, in the types' order, without the empty ones. */
function acceptsNow(): Record<string, PartId[]> {
  const out: Record<string, PartId[]> = {};
  for (const type of MOUNT_TYPES) if ((MOUNT_ACCEPTS[type] ?? []).length > 0) out[type] = [...MOUNT_ACCEPTS[type]];
  return out;
}

/** The mount types a definition fits: those whose list has it. */
export function partMounts(id: PartId): string[] {
  if (!FITS) {
    FITS = new Map();
    for (const [type, list] of Object.entries(MOUNT_ACCEPTS)) for (const each of list) FITS.set(each, [...(FITS.get(each) ?? []), type]);
  }
  return FITS.get(id) ?? [];
}

/** Whether a part can go on a mount: they share a mount type, and both are decals or neither is. */
export function mountTakes(mount: Mount, id: PartId): boolean {
  if ((mount.decal === true) !== isDecal(id)) return false;
  const fits = partMounts(id);
  return mount.types.some((type) => fits.includes(type));
}

/** The decal parts a decal mount can show on a hull. */
export function decalChoices(mount: Mount): PartId[] {
  if (!mount.decal) return [];
  return PARTS.filter((part) => mountTakes(mount, part.id)).map((part) => part.id);
}

/** The decal a ship shows on a mount: the one it was given, or else the first that fits. */
export function decalOf(ship: { model: ShipModel; decals?: Partial<Record<MountId, PartId>> }, mount: Mount): PartId | null {
  const choices = decalChoices(mount);
  const own = ship.decals?.[mount.id];
  return own && choices.includes(own) ? own : choices[0] ?? null;
}

/** Which way a mount faces, in radians in the ship's frame. */
export function facing(mount: MountPlace): number {
  return (mount.angle * Math.PI) / 180;
}

/**
 * What a ship's thrusters do where they sit. A pushing thruster pushes the way its flame doesn't
 * go, at full strength whichever way that is. A turn thruster turns by its lever: how far from
 * the middle it pushes across, against the lever it was tuned at, so one moved closer in or
 * turned away turns less, and one turned right round turns the other way. Two on the same
 * control add up. Only working thrusters count.
 */
export interface Thrust {
  /** The push of each control's thrusters together, in the ship's frame (x to the nose, y to the right). */
  push: Partial<Record<ThrusterRole, { x: number; y: number }>>;
  /** How hard each turn control turns, against the tuned turn. Negative turns the other way. */
  turn: { thrusterRotateLeft: number; thrusterRotateRight: number };
  /** The controls with a working thruster on them. */
  has: Set<ThrusterRole>;
}

/** What one thruster mount does: its push, and as a turn thruster, its turn. */
export function mountThrust(mount: Mount): { push: { x: number; y: number }; turn: number } {
  const away = facing(mount) + Math.PI;
  // Rounded, so a thruster facing straight back pushes straight ahead and nothing sideways.
  const push = { x: Math.round(Math.cos(away) * 1e9) / 1e9 + 0, y: Math.round(Math.sin(away) * 1e9) / 1e9 + 0 };
  // Turning right is clockwise: the lever's sign for a right turn is positive.
  const lever = mount.x * push.y - mount.y * push.x;
  const turn = (mount.role === "thrusterRotateLeft" ? -lever : lever) / STANDARD_TURN_LEVER;
  return { push, turn };
}

export function thrustOf(ship: Fitting & { model: ShipModel }, coldThrust = 0): Thrust {
  const thrust: Thrust = { push: {}, turn: { thrusterRotateLeft: 0, thrusterRotateRight: 0 }, has: new Set() };
  for (const mount of hullMounts(ship.model)) {
    const role = mount.role;
    if (!role) continue;
    const module = ship.fit[mount.id];
    if (!works(module) || partOf(module.part).kind !== "thruster") continue;
    const full = mountThrust(mount);
    // A damaged thruster still fires, at a share of its push. A cold one pushes less, and comes up
    // as it warms (`docs/cloud-hazards-plan.md`, step 2): `coldThrust` is the share one loses cold.
    const share = (damaged(module) ? DAMAGED_THRUST : 1) * (1 - coldThrust * Math.min(1, Math.max(0, module.cold ?? 0)));
    const push = { x: full.push.x * share, y: full.push.y * share };
    const turn = full.turn * share;
    thrust.has.add(role);
    if (role === "thrusterRotateLeft" || role === "thrusterRotateRight") thrust.turn[role] += turn;
    else {
      const sum = thrust.push[role];
      thrust.push[role] = sum ? { x: sum.x + push.x, y: sum.y + push.y } : push;
    }
  }
  return thrust;
}

/**
 * What every hull of a model comes with from the yard: each mount's default part, and what that
 * part comes holding on its own mount (a turret's gun), where each still fits. Set per mount in
 * the hull designer. A drone bay's drones aren't here: they ride in the bay (`hullDefaultDrones`).
 */
export function hullDefaults(model: ShipModel): Partial<Record<MountId, PartId>> {
  const defaults: Partial<Record<MountId, PartId>> = {};
  for (const mount of hullMounts(model)) {
    if (mount.default && mountTakes(mount, mount.default)) defaults[mount.id] = mount.default;
    const inside = defaultInsideOf(mount);
    if (inside && !isDrone(inside.part)) defaults[inside.mount.id] = inside.part;
  }
  return defaults;
}

/**
 * The drones a bare hull's drone bays come with, full: each bay mount's `defaultInside` drones, up
 * to what the bay carries. Set per mount in the hull designer, beside the bay it comes with.
 */
export function hullDefaultDrones(model: ShipModel): Partial<Record<MountId, PartId[]>> {
  const drones: Partial<Record<MountId, PartId[]>> = {};
  for (const mount of hullMounts(model)) {
    if (!mount.default || partOf(mount.default).kind !== "droneBay" || !mountTakes(mount, mount.default)) continue;
    const capacity = partOf(mount.default).drones ?? 0;
    const inside = (mount.defaultInside ?? []).filter((part) => isDrone(part)).slice(0, capacity);
    if (inside.length > 0) drones[mount.id] = inside;
  }
  return drones;
}

/**
 * A new ship of a hull: its default parts, the drones its drone bays come with, its computer's
 * default programs, and a decal on each decal mount, picked with `random` (0 up to 1).
 */
export function newFitting(model: ShipModel, random: () => number = Math.random): Fitting {
  const fitting: Fitting = { fit: {}, software: new Set(), programs: [], parts: new Set(), hold: [], oreBlocks: [], decals: {}, tweaks: {} };
  for (const [mount, part] of Object.entries(hullDefaults(model)) as [MountId, PartId][]) fitting.fit[mount] = { part, wear: 0 };
  for (const [mount, aboard] of Object.entries(hullDefaultDrones(model)) as [MountId, PartId[]][]) {
    const module = fitting.fit[mount];
    if (!module) continue;
    module.drones = aboard.map((item) => ({ item, wear: 0, fuel: droneTankCapacity(item) }));
  }
  refresh(fitting);
  for (const id of hullInfo(model).programs) {
    fitting.software.add(id);
    install(fitting, id);
  }
  for (const mount of hullMounts(model)) {
    const choices = decalChoices(mount);
    if (choices.length > 0) fitting.decals![mount.id] = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
  }
  return fitting;
}

/** The mounts holding a turret, in the hull's order: every one has its own gun. */
export function turretMounts(ship: Fitting & { model: ShipModel }): Mount[] {
  return hullMounts(ship.model).filter((mount) => {
    const module = ship.fit[mount.id];
    return module !== undefined && partOf(module.part).kind === "turret";
  });
}

/** The mount holding the first turret, if one is on. */
export function turretMount(ship: Fitting & { model: ShipModel }): Mount | null {
  return turretMounts(ship)[0] ?? null;
}

/** The prefix of a turret's own gun mount: a turret on a mount brings one, named after the mount. */
const TURRET_GUN = "turretGun:";

/** The gun mount a turret's mount brings. */
export function turretGunId(mount: MountId): MountId {
  return `${TURRET_GUN}${mount}`;
}

/** Whether a mount id is the gun mount a turret brings. */
export function isTurretGun(mount: MountId): boolean {
  return mount.startsWith(TURRET_GUN);
}

/** The gun mount a turret on this mount brings: where its gun sits. */
function turretGunMount(base: Mount): Mount {
  return { id: turretGunId(base.id), name: "Turret gun", types: ["gun"], x: base.x, y: base.y, angle: base.angle, scale: base.scale };
}

/**
 * The mount a default part holds things on: a turret's own gun mount, or for a drone bay the bay
 * itself, since its drones ride in it. Null for a part that holds nothing, for a mount with no
 * default, and for a default that doesn't fit.
 */
export function insideMountOf(mount: Mount): Mount | null {
  if (!mount.default || !mountTakes(mount, mount.default)) return null;
  const kind = partOf(mount.default).kind;
  if (kind === "turret") return turretGunMount(mount);
  if (kind === "droneBay") return mount;
  return null;
}

/** Whether a part is a drone: a small frame that rides in a drone bay (`docs/drone-bay-plan.md`). */
export function isDrone(part: PartId): boolean {
  return itemDef(part)?.type === "drone";
}

/**
 * What a bare hull's default part comes holding, where it fits: a turret's gun, or a drone bay's
 * first drone. One field for every part that holds something, so the designer edits them alike.
 */
export function defaultInsideOf(mount: Mount): { mount: Mount; part: PartId } | null {
  const inside = insideMountOf(mount);
  const part = mount.defaultInside?.[0];
  if (!inside || !part) return null;
  if (isDrone(part)) return partOf(mount.default!).kind === "droneBay" ? { mount: inside, part } : null;
  return mountTakes(inside, part) ? { mount: inside, part } : null;
}

/**
 * After a mount's default part changes: what the new default can't hold is dropped, so a turret's
 * gun doesn't linger beside a gun that holds nothing, nor a drone beside a bay that holds none.
 * The designer runs this on every pick.
 */
export function pruneDefaultInside(mount: Mount): void {
  const held = insideMountOf(mount);
  const bay = mount.default !== undefined && partOf(mount.default).kind === "droneBay";
  const capacity = bay ? (partOf(mount.default!).drones ?? 0) : Infinity;
  const kept = (mount.defaultInside ?? [])
    .filter((part) => held !== null && (bay ? isDrone(part) : mountTakes(held, part)))
    .slice(0, capacity);
  if (kept.length > 0) mount.defaultInside = kept;
  else delete mount.defaultInside;
}

/**
 * What a drone item's own tanks hold, full: its hull's default tanks. Zero for anything that isn't
 * a drone with a hull here.
 */
export function droneTankCapacity(item: PartId): number {
  const model = droneHull(item);
  if (!model || !shipModels().includes(model)) return 0;
  return Object.values(hullDefaults(model)).reduce<number>((sum, part) => sum + (part ? (partOf(part).tank ?? 0) : 0), 0);
}

/** The mounts a ship has now: its hull's, plus a gun mount for every turret that's on. */
export function mountsOf(ship: Fitting & { model: ShipModel }): Mount[] {
  const mounts = hullMounts(ship.model);
  const turrets = turretMounts(ship);
  if (turrets.length === 0) return mounts;
  const guns = turrets.map(turretGunMount);
  return [...mounts, ...guns];
}

/** The working tractor modules of a ship, each with its mount. The clamp is no beam. */
export function tractorMounts(ship: Fitting & { model: ShipModel }): { mount: Mount; module: Module }[] {
  return mountsOf(ship).flatMap((mount) => {
    const module = ship.fit[mount.id];
    return works(module) && partOf(module.part).kind === "tractor" && subtypeOf(module.part) !== "clamp" ? [{ mount, module }] : [];
  });
}

/**
 * The mounts a tweak that repeats per mount covers on this ship: each mount holding a working
 * part of the tweak's kind, a turret's gun mount included. A plain tweak covers none. The menu
 * shows a row for each, and the sim reads each one's pick.
 */
export function tweakMounts(ship: Fitting & { model: ShipModel }, tweak: Pick<ProgramTweak, "each">): Mount[] {
  if (!tweak.each) return [];
  return mountsOf(ship).filter((mount) => {
    const module = ship.fit[mount.id];
    return works(module) && partOf(module.part).kind === tweak.each;
  });
}

/** Below its part's broken at: it does its job, if perhaps worse (`damaged`). */
export function works(module: Module | undefined): module is Module {
  return module !== undefined && module.wear < brokenAt(module.part);
}

/** Damaged: it still works, but worse. */
export function damaged(module: Module | undefined): boolean {
  return module !== undefined && wearLevel(module.part, module.wear) === "damaged";
}

/** Broken: it stops working, but isn't destroyed. Repaired at a station. */
export function broken(module: Module | undefined): boolean {
  return module !== undefined && wearLevel(module.part, module.wear) === "broken";
}

export function destroyed(module: Module | undefined): boolean {
  return module !== undefined && module.wear >= 1;
}

/** The fitted computer, wherever it's mounted. */
function computerOf(ship: Fitting): Module | undefined {
  return Object.values(ship.fit).find((module) => module && partOf(module.part).kind === "computer");
}

/** A computer's CPU and RAM, or what a set of programs takes of them. */
export interface Budget {
  cpu: number;
  ram: number;
}

const NO_BUDGET: Budget = { cpu: 0, ram: 0 };
/** What the dev switch "Ignore CPU and RAM" gives: room for every program there is. */
const NO_LIMIT: Budget = { cpu: Infinity, ram: Infinity };
/** The ships whose computer the dev switch "Ignore CPU and RAM" is on for. Kept off the ship, so it's never saved. */
const DEV_NO_LIMIT = new WeakSet<Fitting>();

/** Dev only: whether this ship's computer loads and runs any program, whatever its CPU and RAM. */
export function devNoLimit(ship: Fitting): boolean {
  return DEV_NO_LIMIT.has(ship);
}

/** Dev only: turns "Ignore CPU and RAM" on or off for this ship. Turning it off trims what no longer fits. */
export function setDevNoLimit(ship: Fitting, on: boolean): void {
  if (on) DEV_NO_LIMIT.add(ship);
  else DEV_NO_LIMIT.delete(ship);
  trimPrograms(ship);
}

function budgetOf(computer: Module): Budget {
  const part = partOf(computer.part);
  return { cpu: part.cpu ?? 0, ram: part.ram ?? 0 };
}

/** The fitted computer's CPU and RAM, whether it works or not: what can be loaded into it. None if destroyed. */
export function computerBudget(ship: Fitting): Budget {
  if (DEV_NO_LIMIT.has(ship)) return NO_LIMIT;
  const computer = computerOf(ship);
  return computer && !destroyed(computer) ? budgetOf(computer) : NO_BUDGET;
}

/** The fitted computer's CPU and RAM if it works: what the loaded programs can run on. */
export function runningBudget(ship: Fitting): Budget {
  if (DEV_NO_LIMIT.has(ship)) return NO_LIMIT;
  const computer = computerOf(ship);
  return works(computer) ? budgetOf(computer) : NO_BUDGET;
}

/** The CPU and RAM a set of programs takes together. */
export function programsUse(ids: Iterable<PartId>): Budget {
  const use = { cpu: 0, ram: 0 };
  for (const id of ids) {
    const program = programDef(id);
    use.cpu += program?.cpu ?? 0;
    use.ram += program?.ram ?? 0;
  }
  return use;
}

/**
 * Walks the programs in order and keeps each that still fits with the ones kept before it; the
 * rest are dropped. A later small program can stay after a big one is skipped.
 */
export function fitPrograms(ids: readonly PartId[], budget: Budget): { kept: PartId[]; dropped: PartId[] } {
  const kept: PartId[] = [];
  const dropped: PartId[] = [];
  const use = { cpu: 0, ram: 0 };
  for (const id of ids) {
    const need = programsUse([id]);
    if (use.cpu + need.cpu <= budget.cpu && use.ram + need.ram <= budget.ram) {
      use.cpu += need.cpu;
      use.ram += need.ram;
      kept.push(id);
    } else dropped.push(id);
  }
  return { kept, dropped };
}

/** What a program would need beyond what's free in the computer: zero in both when it fits. */
export function shortOf(ship: Fitting, id: PartId): Budget {
  const budget = computerBudget(ship);
  const use = programsUse(ship.programs.filter((each) => each !== id));
  const need = programsUse([id]);
  return { cpu: Math.max(0, use.cpu + need.cpu - budget.cpu), ram: Math.max(0, use.ram + need.ram - budget.ram) };
}

/** Whether the pilot can load this program now: owned, not loaded, and fits both CPU and RAM with what's loaded. */
export function canLoad(ship: Fitting, id: PartId): boolean {
  if (!ship.software.has(id) || ship.programs.includes(id)) return false;
  const short = shortOf(ship, id);
  return short.cpu === 0 && short.ram === 0;
}

/** Works out what the ship can use right now. Call after any change to its modules or programs. */
export function refresh(ship: Fitting): void {
  ship.parts.clear();
  for (const module of Object.values(ship.fit)) if (works(module)) ship.parts.add(module.part);
  fitPrograms(ship.programs, runningBudget(ship)).kept.forEach((id) => ship.parts.add(id));
}

/**
 * The mounts a part would go on, each taking one of a set: none if it can't be fitted. Of the
 * mounts it fits, empty ones come first, then the hull's order.
 */
export function mountsFor(ship: Fitting & { model: ShipModel }, id: PartId): MountId[] {
  const part = partOf(id);
  // Decals and cockpit glass are looks only: never fitted for real.
  if (part.kind === "program" || part.kind === "cockpit" || isDecal(id)) return [];
  // A gun takes the first turret without one, then a free mount of its own, then swaps onto a turret.
  if (part.kind === "gun") {
    const spots = mountsOf(ship).filter((mount) => !mount.decal && mountTakes(mount, id));
    const empty = spots.filter((mount) => !ship.fit[mount.id]);
    const armed = spots.filter((mount) => {
      const held = ship.fit[mount.id];
      return held !== undefined && partOf(held.part).kind === "gun";
    });
    const pick = empty.find((mount) => isTurretGun(mount.id)) ?? empty[0] ?? armed.find((mount) => isTurretGun(mount.id)) ?? armed[0];
    return pick ? [pick.id] : [];
  }
  const mounts = hullMounts(ship.model).filter((mount) => mountTakes(mount, id));
  const ids = [...mounts.filter((mount) => !ship.fit[mount.id]), ...mounts.filter((mount) => ship.fit[mount.id])].map((mount) => mount.id);
  // A set keeps the hull's order, so a pair goes on left then right.
  const set = part.set ?? 1;
  if (ids.length < set) return [];
  const chosen = new Set(ids.slice(0, set));
  return mounts.map((mount) => mount.id).filter((mount) => chosen.has(mount));
}

/**
 * Whether a ship has a working module of this sub-type (`docs/module-definitions-plan.md`): the
 * sim asks this, never for a definition by id, so a copy of Gun 1 fires like Gun 1.
 */
export function hasSubtype(ship: Pick<Fitting, "parts">, subtype: SubtypeId): boolean {
  for (const id of ship.parts) if (subtypeOf(id) === subtype) return true;
  return false;
}

/** Whether the ship has the part on, or (a program) owns it, working or not. */
export function owns(ship: Fitting, id: PartId): boolean {
  if (isProgram(id)) return ship.software.has(id);
  return Object.values(ship.fit).some((module) => module?.part === id);
}

/**
 * Puts a part on its mounts. What was there comes off and is returned, except that a gun
 * makes way for a turret by moving onto it, and moves back off when the turret goes.
 */
export function fitPart(ship: Fitting & { model: ShipModel }, id: PartId, wear = 0): Module[] {
  const mounts = mountsFor(ship, id);
  if (mounts.length === 0) return [];
  const off: Module[] = [];
  for (const mount of mounts) {
    const old = ship.fit[mount];
    if (old) off.push(old);
    ship.fit[mount] = { part: id, wear };
  }
  // A gun that was on the turret's own mount moves up onto the new turret.
  if (partOf(id).kind === "turret") {
    const gun = off.find((module) => partOf(module.part).kind === "gun");
    if (gun) {
      ship.fit[turretGunId(mounts[0])] = gun;
      off.splice(off.indexOf(gun), 1);
    }
    // Swapping one turret for another, the gun stays on: its mount is the same.
  }
  refresh(ship);
  return off;
}

/** Takes whatever is on a mount off, and returns it. A turret's gun drops back onto the turret's mount. */
export function unfit(ship: Fitting & { model: ShipModel }, mount: MountId): Module | null {
  const module = ship.fit[mount];
  if (!module) return null;
  delete ship.fit[mount];
  if (partOf(module.part).kind === "turret") {
    const gun = ship.fit[turretGunId(mount)];
    delete ship.fit[turretGunId(mount)];
    if (gun) ship.fit[mount] = gun;
  }
  refresh(ship);
  return module;
}

/** Every mount holding this part. */
export function mountsHolding(ship: Fitting, id: PartId): MountId[] {
  return (Object.entries(ship.fit) as [MountId, Module | undefined][]).filter(([, module]) => module?.part === id).map(([mount]) => mount);
}

/** Loads a program the pilot owns into the computer, if its CPU and RAM fit. Returns whether it went in. */
export function install(ship: Fitting, id: PartId): boolean {
  if (!canLoad(ship, id)) return false;
  ship.programs.push(id);
  refresh(ship);
  return true;
}

export function uninstall(ship: Fitting, id: PartId): boolean {
  const at = ship.programs.indexOf(id);
  if (at < 0) return false;
  ship.programs.splice(at, 1);
  refresh(ship);
  return true;
}

/** After the computer changes, the loaded programs that no longer fit go back to owned, walked in load order. */
export function trimPrograms(ship: Fitting): void {
  const { kept } = fitPrograms(ship.programs, computerBudget(ship));
  ship.programs.splice(0, ship.programs.length, ...kept);
  refresh(ship);
}

/** The mount whose module a hit at this spot (relative to the ship, in world units) lands on. */
export function nearestMount(ship: Fitting & { model: ShipModel; angle: number }, dx: number, dy: number, radius: number): MountId | null {
  const cos = Math.cos(-ship.angle);
  const sin = Math.sin(-ship.angle);
  const x = (dx * cos - dy * sin) / radius;
  const y = (dx * sin + dy * cos) / radius;
  let best: MountId | null = null;
  let bestDistance = Infinity;
  for (const mount of mountsOf(ship)) {
    if (!ship.fit[mount.id] || destroyed(ship.fit[mount.id])) continue;
    const distance = Math.hypot(mount.x - x, mount.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = mount.id;
    }
  }
  return best;
}

// ---------- drawing a hull or a part's shapes ----------

/** A number rounded to a grid, for the drag that snaps with Shift. */
export function onGrid(value: number, step: number): number {
  const rounded = Math.round(value / step) * step;
  // Clean, so 0.30000000000000004 never reaches the file.
  return Math.round(rounded * 1e6) / 1e6;
}

/** Two points the same place, either side of the middle line, give or take rounding. */
const samePlace = (a: HullPoint, b: HullPoint): boolean => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/**
 * A point's twin across the hull's middle line (hulls face +x, so the line is y = 0): the other
 * point of the shape at the same x and the opposite y. -1 when the shape has no twin for it,
 * which is what a point on the line, or an odd shape, has.
 */
export function twinOf(points: HullPoint[], index: number): number {
  const at = points[index];
  if (!at) return -1;
  const twin: HullPoint = [at[0], -at[1]];
  if (samePlace(at, twin)) return -1;
  return points.findIndex((point, i) => i !== index && samePlace(point, twin));
}

/**
 * The points after one is dragged to `at`: with mirroring on, its twin across the middle line
 * moves with it, and a point dragged onto the line stays single there.
 */
export function dragPoint(points: HullPoint[], index: number, at: HullPoint, mirror: boolean, step = 0): HullPoint[] {
  if (!points[index]) return points;
  const next = points.map((point): HullPoint => [...point] as HullPoint);
  const twin = mirror ? twinOf(points, index) : -1;
  const snapped: HullPoint = step > 0 ? [onGrid(at[0], step), onGrid(at[1], step)] : [at[0], at[1]];
  next[index] = snapped;
  if (twin >= 0) next[twin] = [snapped[0], -snapped[1]];
  return next;
}

/**
 * The points after a new one is added on the segment from `after` to the one past it: with
 * mirroring on, its twin goes on the segment that mirrors that one too, so the shape stays even.
 * A point added on the middle line, or a shape without a mirroring segment, gets no twin.
 */
export function addPoint(points: HullPoint[], after: number, at: HullPoint, mirror: boolean, step = 0): HullPoint[] {
  const count = points.length;
  if (count === 0 || after < 0 || after >= count) return points;
  const snapped: HullPoint = step > 0 ? [onGrid(at[0], step), onGrid(at[1], step)] : [at[0], at[1]];
  const next = points.map((point): HullPoint => [...point] as HullPoint);
  next.splice(after + 1, 0, snapped);
  if (!mirror || snapped[1] === 0) return next;
  // The segment the twin belongs on joins the twins of this segment's two ends.
  const ends = [points[after], points[(after + 1) % count]];
  const twins = ends.map((end) => points.findIndex((point) => samePlace(point, [end[0], -end[1]])));
  if (!ends.every((end) => Math.abs(end[1]) > 1e-9) || twins.some((index) => index < 0)) return next;
  const [a, b] = twins;
  const where = b === (a + 1) % count ? a + 1 : a === (b + 1) % count ? a : -1;
  if (where < 0) return next;
  // The first insert may have moved the segment the twin goes after, so count from the twin end.
  const shift = after + 1 < where ? 1 : 0;
  next.splice(where + shift, 0, [snapped[0], -snapped[1]]);
  return next;
}

/**
 * The points after one is removed: its twin goes with it, and a polygon keeps at least three.
 * Returns the points it was given when nothing can be removed.
 */
export function removePoint(points: HullPoint[], index: number, mirror: boolean): HullPoint[] {
  if (!points[index] || points.length <= 3) return points;
  const twin = mirror ? twinOf(points, index) : -1;
  if (twin >= 0 && points.length <= 4) return points;
  const drop = new Set([index, ...(twin >= 0 ? [twin] : [])]);
  return points.filter((_, i) => !drop.has(i)).map((point): HullPoint => [...point] as HullPoint);
}

/** A shape's points after `flip` puts it on the other side of the middle line: x stays, y turns. */
export function flipPoints(points: HullPoint[]): HullPoint[] {
  return points.map(([x, y]): HullPoint => [x, -y]);
}

/**
 * A hull copied from another: its outline, shapes, mounts and stats, under a name of its own.
 * What it's used for starts empty, so a copy doesn't quietly join the new game's ships. The copy
 * is a copy: changing it leaves the hull it came from alone.
 */
/**
 * Takes a hull out of play: its name, outline, shapes, mounts and stats. What the hull designer's
 * Remove does; a ship or a world that still names it falls back as `hullNamed` says.
 */
export function removeHull(model: ShipModel): void {
  const at = SHIP_MODELS.indexOf(model);
  if (at < 0) return;
  SHIP_MODELS.splice(at, 1);
  delete HULL_MOUNTS[model];
  delete HULL_EDGE[model];
  delete HULL_SHAPES[model];
  delete HULL_PODS[model];
  delete HULL_INFO[model];
  // A template can't pick a hull that's gone.
  for (const template of TEMPLATES) template.hulls = template.hulls.filter((hull) => hull.model !== model);
  hullsChanged();
}

export function copyHull(from: ShipModel, to: ShipModel): void {
  const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  if (HULL_MOUNTS[to]) return;
  SHIP_MODELS.push(to);
  HULL_MOUNTS[to] = copy(HULL_MOUNTS[from] ?? []);
  HULL_EDGE[to] = copy(HULL_EDGE[from] ?? []);
  HULL_SHAPES[to] = copy(HULL_SHAPES[from] ?? []);
  HULL_PODS[to] = copy(HULL_PODS[from] ?? []);
  const info = copy(HULL_INFO[from] ?? { programs: [], loadouts: [], usedBy: [] });
  info.usedBy = [];
  // A copy is its id's words for a name until the designer gives it one of its own.
  delete info.name;
  HULL_INFO[to] = info;
  hullsChanged();
}
