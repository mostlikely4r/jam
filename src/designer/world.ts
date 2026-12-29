/**
 * The layout of a star system as a tree: each thing orbits its parent on a fixed circle (or
 * ellipse, with the parent at a focus) and spins at its own pace. Positions are worked out from time, not added up tick by
 * tick, so any moment can be looked at directly (see docs/open-world-plan.md, 3.2).
 *
 * The system designer edits this. See link.ts for the parts the game flies in.
 */

import { FLAVOURS, type Flavour } from "../skies";
import { clampEccentricity, orbitSpeeds, orbitState, type OrbitShape } from "../kepler";
import { hullBlueprintId, hullOfBlueprintId, itemDef } from "../items";
import { framesFor, hullMounts, newGameHulls, shipModels, type FrameUse, type MountId } from "../fitting";
import { type PartId, type ShipModel, type WantedId } from "../parts";
import { PROGRAMS } from "../programs";
import { DEFAULTS } from "../tuning";
import { treeSum, type ChartStep } from "../charts";
import { frameHas, override, partMount, partOn, readOverrides, resolveParts, type FramePart, type FramePartKind, type MaterialWant, type PartOverrides } from "../frameParts";
import { readNav, type NavSetting } from "../nav";
import { PATCHY_DEFAULTS, PATCHY_RANGES, type CloudEffect, type CloudEffectKind, type CloudLookSpec } from "../clouds";

export const WORLD_VERSION = 1;

/** Bodies are solid and drawn filled. The rest are places, drawn as outlines. */
export const BODY_KINDS = ["star", "planet", "moon", "asteroid"] as const;
export const PLACE_KINDS = ["anchor", "field", "station", "pirate base", "cloud", "spawn point"] as const;
export type NodeKind = (typeof BODY_KINDS)[number] | (typeof PLACE_KINDS)[number];

export const SURFACES = ["none", "damage", "death"] as const;
/** A cloud's looks: a smooth glow, a dimmer grainy one, banks of cover that drift with gaps between them, glinting grit, or pale turning ice. */
export const CLOUD_LOOKS = ["gas", "dust", "patchy", "grit", "ice"] as const;
export type CloudLook = (typeof CLOUD_LOOKS)[number];
/** Which side of the ships a cloud is drawn on: behind the stations, rocks and ships, or over them. */
export const CLOUD_LAYERS = ["back", "front"] as const;
export type CloudLayer = (typeof CLOUD_LAYERS)[number];
/** What a cloud can do to whatever is inside it, as the designer picks it. */
export const CLOUD_EFFECT_KINDS: readonly CloudEffectKind[] = ["dampening", "nanites", "grit", "frozen", "flammable"];
/**
 * The side a spawn point's ships are on (`docs/ai-hulls-plan.md`). For fighters it picks pirate or
 * defender; none leaves a fighter on its template role's own side. Cargo and drones fly on no side yet.
 */
export const SPAWN_FACTIONS = ["none", "pirate", "defender"] as const;
export type SpawnFaction = (typeof SPAWN_FACTIONS)[number];
/** The hulls a new game offers, by name: those `src/hulls.json` marks `newGame`. */
export function shipChoices(): ShipModel[] {
  return newGameHulls();
}
/** A hull name, as the game reads it. */
export type ShipChoice = ShipModel;
export type Surface = (typeof SURFACES)[number];

export interface WorldNode {
  id: string;
  name: string;
  kind: NodeKind;
  /**
   * Stations and pirate bases: the frame it is drawn from, a hull flagged for its kind. Copies share
   * it. Every other kind has none ("").
   */
  frame: ShipModel;
  /** A body's surface, or a place's size. */
  radius: number;
  /** Bodies only: what touching the ground does. */
  surface: Surface;
  /** Bodies only: how far out the pull starts, measured from the centre. 0 for none. */
  pull: number;
  /** Bodies only: from here down to the ground the pull is at full strength. It grows evenly from `pull` to here. */
  pullFull: number;
  /** Bodies only: the full pull, in units/s². */
  pullAccel: number;
  /** Bodies only: how far out the air reaches, from the centre. 0 for none. */
  atmosphere: number;
  /** Bodies only: in the air, faster than this against the ground burns. */
  burnSpeed: number;
  /** Distance from the parent's centre; for an ellipse, its semi-major axis. Ignored for the root. */
  orbitRadius: number;
  /** 0 is a circle. Up to 0.9: the closest point is `orbitRadius × (1 − e)`, the farthest `× (1 + e)`. */
  eccentricity: number;
  /** Degrees: the direction from the parent to the closest point. Means nothing for a circle. */
  periapsisAngle: number;
  /** Seconds per orbit. 0 stands still; negative goes the other way round. */
  orbitPeriod: number;
  /** Where on its orbit it is at time 0, in degrees: the mean longitude, which for a circle is just the angle. */
  orbitPhase: number;
  /** Seconds per turn about its own centre. 0 doesn't spin; negative turns the other way. */
  spinPeriod: number;
  /** Where its spin is at time 0, in degrees. */
  spinPhase: number;
  /** Fields only: how many rocks, how fast they drift at the start, and big ones drifting in per minute. */
  rocks: number;
  rockDrift: number;
  rockInflow: number;
  /**
   * Fields, stations and pirate bases: within `carryFull` of its edge it carries things
   * fully, fading to nothing at `carryNone`. A `carryNone` of 0 carries everything, everywhere.
   */
  carryFull: number;
  carryNone: number;
  /** Places only: the ships a new game can start at. */
  spawns: ShipChoice[];
  /**
   * Stations and pirate bases: what this place has on its frame's mounts that differs from the
   * frame's own, by mount id (`src/frameParts.ts`). A station's shop lists, starting items,
   * storage, turrets, shipyard, projects and radio live here; `stationSettings` reads them.
   * Copies share them. Every other kind has none.
   */
  parts: PartOverrides;
  /** Fields only: the items its rocks drop as well as plain ore, each with its chance on every ore roll. */
  drops: { item: string; chance: number }[];
  /**
   * Fields, stations, pirate bases and clouds: how ships treat it (`docs/navigation-plan.md`).
   * Through, the default, is how every place behaved before; round, ships passing by go round it;
   * keep out, round, and nobody picks anything inside when they have a choice. Copies share it.
   */
  nav: NavSetting;
  /**
   * Clouds only: what it looks like, drawn in order. Each look has its own kind, colour, cover,
   * layer and draw order, and fills the cloud's one outline. None is an invisible effect zone.
   */
  looks: CloudLookSpec[];
  /** Clouds only: how far it reaches the long way and the short way. `radius` follows the longer. */
  width: number;
  height: number;
  /** Clouds only: an inner edge that leaves a hole, as a share of the distance to the edge. 0 is none. */
  ringInner: number;
  /** Clouds only: how far the edge fades, the same share. 0 is a hard edge. */
  falloff: number;
  /**
   * Clouds only: how much of the way round the cloud its body covers, in degrees, 1 to 360,
   * centred on its own +x axis. 360 is all the way round; 330 round a body is a wall with a gap
   * that comes round with the spin. The arc's ends are hard.
   */
  arc: number;
  /** Clouds only: how strongly its effects work where its strength is 1, 0 to 1. */
  density: number;
  /** Clouds only: what it does to whatever is inside it. Each has its own strength, and they stack. */
  effects: CloudEffect[];
  /** Spawn points only: the template its ships are made from, by id (`src/templates.ts`). */
  template: string;
  /** Spawn points only: how many ships it makes when a new game starts. */
  ships: number;
  /** Spawn points only: the side its ships are on. */
  faction: SpawnFaction;
  /** Spawn points only: its ships keep to it. Otherwise their home is the nearest base, as the player's is. */
  homeLocked: boolean;
  /**
   * Stations only: it stands on its parent's surface (`docs/landing-plan.md`), at its `orbitPhase`
   * angle, its up away from the parent's centre; `orbitRadius` and `orbitPeriod` are ignored. Only
   * a station whose parent is a body can be. Left out, it orbits.
   */
  ground?: boolean;
  /**
   * Stations only (`docs/uncharted-plan.md`, step 2): how far round it the station knows what is
   * there, to sell charts of. 0 or missing is the default rule, `chartBubbleOf`.
   */
  chartBubble?: number;
  /**
   * Bodies and places: whether stations sell charts of it. Missing is the default, `chartSoldOf`:
   * yes, but no for a pirate base. One set to no is still found by flying.
   */
  chartSold?: boolean;
  /**
   * Bodies: the sky over it and everything that goes round it (`docs/skies-plan.md`). Missing: whatever lies
   * there already, its parent's or open space's.
   */
  sky?: Flavour;
  /**
   * Stations: the frame it grows into by itself (`docs/station-arm-plan.md`). Missing: it stays as it is.
   */
  growsTo?: ShipModel;
  /** How many go round in this orbit, itself included. Copies are the same thing without children. */
  count: number;
  /** How far each copy may wander from even spacing, as a % of half the gap between them. */
  angleVariance: number;
  /** How far each copy's orbit may be from this one's, as a % of it, in or out. */
  orbitVariance: number;
  children: WorldNode[];
}

/**
 * A trade lane (`docs/lanes-prices-plan.md`, `docs/lane-stops-ride-plan.md`): its stops, stations
 * by the ids the game gives them (`<node id>:<copy>`, the first copy being 0), gone round in order
 * and from the last back to the first, and how many haulers go round them on their own account.
 */
export interface Lane {
  id: string;
  stops: string[];
  haulers: number;
}

export interface World {
  version: number;
  root: WorldNode;
  /** The trade lanes between its stations, drawn by hand. */
  lanes: Lane[];
}

/**
 * Reads a world's lanes: each with its stops and a whole number of haulers, none for a list that
 * isn't one. A lane from before stops (`from` and `to`) reads as those two stops.
 */
export function readLanes(raw: unknown): Lane[] {
  if (!Array.isArray(raw)) return [];
  const lanes: Lane[] = [];
  for (const each of raw as Record<string, unknown>[]) {
    if (typeof each !== "object" || each === null) continue;
    if (typeof each.id !== "string") continue;
    let stops: string[];
    if (Array.isArray(each.stops) && each.stops.every((stop) => typeof stop === "string")) stops = [...(each.stops as string[])];
    else if (typeof each.from === "string" && typeof each.to === "string") stops = [each.from, each.to];
    else continue;
    const haulers = typeof each.haulers === "number" && Number.isFinite(each.haulers) ? Math.max(0, Math.floor(each.haulers)) : 1;
    lanes.push({ id: each.id, stops, haulers });
  }
  return lanes;
}

/** A lane id not yet used in a world. */
export function newLaneId(world: World): string {
  const used = new Set(world.lanes.map((lane) => lane.id));
  let n = 1;
  while (used.has(`l${n}`)) n++;
  return `l${n}`;
}

export function isBody(kind: NodeKind): boolean {
  return (BODY_KINDS as readonly string[]).includes(kind);
}

const TAU = Math.PI * 2;

function rate(period: number): number {
  return period === 0 ? 0 : TAU / period;
}

/** A node's orbit, or a copy's (which has its own size and start), as the shared orbit maths takes it. */
export function orbitShape(node: WorldNode, copy: Pick<Copy, "orbitRadius" | "orbitPhase"> | null = null): OrbitShape {
  return {
    radius: copy?.orbitRadius ?? node.orbitRadius,
    eccentricity: clampEccentricity(node.eccentricity ?? 0),
    periapsis: ((node.periapsisAngle ?? 0) * Math.PI) / 180,
    phase: ((copy?.orbitPhase ?? node.orbitPhase) * Math.PI) / 180,
    period: node.orbitPeriod,
  };
}

/**
 * Where a node goes round its parent: its own orbit, or for a station on its parent's surface
 * (`ground`), still at the parent's radius at its start angle.
 */
export function placeShape(node: WorldNode, parent: WorldNode | null, copy: Pick<Copy, "orbitRadius" | "orbitPhase"> | null = null): OrbitShape {
  const shape = orbitShape(node, copy);
  if (!(node.kind === "station" && node.ground === true && parent && isBody(parent.kind))) return shape;
  return { ...shape, radius: parent.radius, eccentricity: 0, periapsis: 0, period: 0 };
}

/** Rotation about its own centre in radians at time `t`. */
export function spinAngle(node: WorldNode, t: number): number {
  return ((node.spinPhase ?? 0) * Math.PI) / 180 + rate(node.spinPeriod) * t;
}

/** Every node's centre at time `t`, the root at the origin. */
export function positions(world: World, t: number): Map<WorldNode, { x: number; y: number }> {
  const out = new Map<WorldNode, { x: number; y: number }>();
  const visit = (node: WorldNode, px: number, py: number, parent: WorldNode | null) => {
    // The root sits at the middle of everything: its own orbit counts for nothing.
    const at = parent === null ? { x: 0, y: 0 } : orbitState(placeShape(node, parent), t);
    const x = px + at.x;
    const y = py + at.y;
    out.set(node, { x, y });
    for (const child of node.children) visit(child, x, y, node);
  };
  visit(world.root, 0, 0, null);
  return out;
}

/** Speed along its orbit relative to its parent, in units per second: at the closest point and at the farthest, which are the same for a circle. */
export function orbitSpeed(node: WorldNode): { near: number; far: number } {
  return orbitSpeeds(orbitShape(node));
}

/** How near and far from its parent it gets. */
export function orbitDistances(node: WorldNode): { near: number; far: number } {
  const { radius, eccentricity } = orbitShape(node);
  return { near: radius * (1 - eccentricity), far: radius * (1 + eccentricity) };
}

/** Every node with its parent, depth first. */
export function walk(world: World): { node: WorldNode; parent: WorldNode | null; depth: number }[] {
  const out: { node: WorldNode; parent: WorldNode | null; depth: number }[] = [];
  const visit = (node: WorldNode, parent: WorldNode | null, depth: number) => {
    out.push({ node, parent, depth });
    for (const child of node.children) visit(child, node, depth + 1);
  };
  visit(world.root, null, 0);
  return out;
}

export function parentOf(world: World, target: WorldNode): WorldNode | null {
  return walk(world).find((entry) => entry.node === target)?.parent ?? null;
}

/**
 * A first guess at a body's ground and pull for its size. The Floater pushes 84 units/s² and
 * the Racer 420, so a full pull between them traps one and not the other.
 */
export function bodyDefaults(
  kind: NodeKind,
  radius: number,
): Pick<WorldNode, "surface" | "pull" | "pullFull" | "pullAccel" | "atmosphere" | "burnSpeed"> {
  const bare = { atmosphere: 0, burnSpeed: 0 };
  if (kind === "star") return { surface: "death", pull: radius * 4, pullFull: radius * 2, pullAccel: 300, atmosphere: radius * 1.5, burnSpeed: 0 };
  if (kind === "planet") return { surface: "death", pull: radius * 2.5, pullFull: radius * 1.25, pullAccel: 150, atmosphere: radius * 1.15, burnSpeed: 300 };
  if (kind === "moon") return { surface: "death", pull: radius * 2.5, pullFull: radius * 1.25, pullAccel: 100, ...bare };
  if (kind === "asteroid") return { surface: "damage", pull: 0, pullFull: 0, pullAccel: 0, ...bare };
  return { surface: "none", pull: 0, pullFull: 0, pullAccel: 0, ...bare };
}

/**
 * A place's own settings, as the game starts them. Places carry only what's near them, so
 * open space between them carries nothing: a spinning station carrying everything would
 * sweep a ship far out sideways faster than it can fly.
 */
/** The colour each look comes in, so a new cloud looks right before anyone touches it. */
export const CLOUD_LOOK_COLORS: Record<CloudLook, string> = { gas: "#7fb2e6", dust: "#b9a089", patchy: "#9aa3b5", grit: "#b8a98f", ice: "#d8f0ff" };

/** A new look of a kind: in that kind's colour, half covering, on the back layer, with patchy's own settings as they come. */
export function newCloudLook(kind: CloudLook): CloudLookSpec {
  return { kind, color: CLOUD_LOOK_COLORS[kind], opacity: 0.5, layer: "back", drawOrder: 0, ...(kind === "patchy" ? { ...PATCHY_DEFAULTS } : {}) };
}

/** A new cloud: one gas look, in the colour gas comes, half covering; six thousand across. */
export const CLOUD_DEFAULTS: Pick<WorldNode, CloudKey> = {
  looks: [newCloudLook("gas")],
  width: 6000,
  height: 3000,
  ringInner: 0,
  falloff: 0.4,
  arc: 360,
  density: 1,
  effects: [],
};

/** A new spawn point's settings: no template yet, five ships, on no side, home locked. */
export const SPAWN_POINT_DEFAULTS: Pick<WorldNode, SpawnPointKey> = { template: "", ships: 5, faction: "none", homeLocked: true };

/** A cloud's reach, as picking, drawing and culling read it: half its longer side. */
export function cloudRadius(width: number, height: number): number {
  return Math.max(width, height) / 2;
}

/** The frame use a node of this kind is drawn from, or null for a kind that has no frame. */
export function frameUse(kind: NodeKind): FrameUse | null {
  return kind === "station" ? "station" : kind === "pirate base" ? "pirateBase" : null;
}

/** The frame a new node of this kind starts with: the first hull flagged for it, or "" for a kind with none. */
export function defaultFrame(kind: NodeKind): ShipModel {
  const use = frameUse(kind);
  if (!use) return "";
  const usual = use === "station" ? "station" : "pirateBase";
  const frames = framesFor(use);
  return frames.includes(usual) ? usual : (frames[0] ?? usual);
}

/** The frames a node of this kind can be drawn from: none for a kind without a frame. */
export function framesForKind(kind: NodeKind): ShipModel[] {
  const use = frameUse(kind);
  return use ? framesFor(use) : [];
}

/** A node's frame read from a file: one flagged for its kind, or its kind's default. */
function readFrame(kind: NodeKind, raw: unknown): ShipModel {
  const use = frameUse(kind);
  if (!use) return "";
  return typeof raw === "string" && framesFor(use).includes(raw) ? raw : defaultFrame(kind);
}

export function placeDefaults(kind: NodeKind): Pick<WorldNode, PlaceKey> {
  // A new station has its frame's parts as they come: a shipyard, no projects and no radio until the designer says.
  // Every place gets its own effects and looks lists: a new cloud's effects are empty, and no two clouds may share either.
  const none = { frame: defaultFrame(kind), ...CLOUD_DEFAULTS, looks: CLOUD_DEFAULTS.looks.map((look) => ({ ...look })), effects: [] as CloudEffect[], ...SPAWN_POINT_DEFAULTS, parts: {}, drops: [], nav: "through" as NavSetting };
  if (kind === "field") return { rocks: 520, rockDrift: 12, rockInflow: 1, ...CARRY.field, ...none };
  if (kind === "station" || kind === "pirate base") return { rocks: 0, rockDrift: 0, rockInflow: 0, ...CARRY.station, ...none };
  return { rocks: 0, rockDrift: 0, rockInflow: 0, carryFull: 0, carryNone: 0, ...none };
}

type PlaceKey = "frame" | "rocks" | "rockDrift" | "rockInflow" | "carryFull" | "carryNone" | "parts" | "drops" | "nav" | CloudKey | SpawnPointKey;

/**
 * A station's settings as the designer shows them, one value each: read from the parts on its
 * frame at its place, and written back as that place's overrides (`writeStationSettings`).
 */
export interface StationSettings {
  /** Wrecked ships are rebuilt at the nearest station with a shipyard. */
  shipyard: boolean;
  /** Cells of storage: the player's lockers and the station's store of whole modules come out of it. */
  storage: number;
  /** The modules it starts able to sell. None, and it sells no module at all. */
  unlocked: PartId[];
  /** The modules, programs and hulls (`hull:<model>`) whose blueprints it buys when it can afford them, and a player may fund. */
  wanted: WantedId[];
  /** The programs it starts able to sell, as blueprint items in its storage. One it buys the blueprint for later is sold as well. */
  programs: PartId[];
  /** The hulls it sells, by name. None, and it sells no hull. */
  hulls: ShipModel[];
  /** The items in its store when the game starts (they come from nowhere). */
  items: { item: string; n: number }[];
  /**
   * Materials it has ideas for (`docs/laser-plan.md`, slice 3): once it holds `n` of the item,
   * what it wants joins its wanted list, once.
   */
  wants: MaterialWant[];
  /** Whether it builds projects: a deposit by its field, and turrets for itself and the deposit. */
  projects: boolean;
  /** Whether its news (new blueprints, projects built) goes out on the radio. */
  radio: boolean;
  /** Its own turrets, once built: how many, the arc they stand in (degrees), and how far out. */
  guardCount: number;
  guardArc: number;
  guardDistance: number;
  /** Whether it makes parts from ore, to stock, for itself and the stations whose haulers come to it. */
  oreFactory: boolean;
  /** How fast its hole makes what it makes, or null for a station with no hole. */
  holeRate: number | null;
}

/** What an ore factory a station is given in the designer starts as: to stock, keeping carbon fibre, the plain part, in hand. */
export const ORE_FACTORY = { kind: "ore", speed: 1, mode: "stock", targets: { carbonFibre: 100 } } as const;

/** A station's first factory of a kind, as fitted at its place. */
function factoryOf(parts: readonly FramePart[], kind: string): FramePart<"factory"> | undefined {
  return parts.find((part): part is FramePart<"factory"> => part.kind === "factory" && part.data.kind === kind);
}

/** Where a station's ore factory goes: the mount that holds it, or else the first factory mount left empty. */
function oreFactoryMount(node: Pick<WorldNode, "frame" | "parts">): MountId | null {
  const parts = resolveParts(node.frame, node.parts);
  const own = factoryOf(parts, "ore");
  if (own) return own.mount;
  return hullMounts(node.frame).find((mount) => mount.types.includes("factory") && !parts.some((part) => part.mount === mount.id))?.id ?? null;
}

/** A station's settings, from the parts on its frame with its place's overrides on top. */
export function stationSettings(node: Pick<WorldNode, "frame" | "parts">): StationSettings {
  const parts = resolveParts(node.frame, node.parts);
  const shop = partOn(parts, "shop")?.data;
  const storage = partOn(parts, "storage");
  const battery = partOn(parts, "battery")?.data;
  return {
    shipyard: partOn(parts, "shipyard") !== undefined,
    storage: storage ? (storage.data.cells ?? DEFAULTS.stationStorage) : 0,
    unlocked: [...(shop?.unlocked ?? [])],
    wanted: [...(shop?.wanted ?? [])],
    programs: shop ? [...(shop.programs ?? allPrograms())] : [],
    hulls: [...(shop?.hulls ?? [])],
    items: (shop?.items ?? []).map((each) => ({ ...each })),
    wants: (shop?.wants ?? []).map((each) => ({ ...each, wanted: [...each.wanted] })),
    projects: partOn(parts, "projects") !== undefined,
    radio: partOn(parts, "radio") !== undefined,
    guardCount: battery?.count ?? DEFAULTS.stationGuardCount,
    guardArc: battery?.arc ?? DEFAULTS.stationGuardArc,
    guardDistance: battery?.distance ?? DEFAULTS.stationGuardDistance,
    oreFactory: factoryOf(parts, "ore") !== undefined,
    holeRate: factoryOf(parts, "hole")?.data.speed ?? null,
  };
}

/**
 * Writes a station's settings as its place's overrides: only what differs from its frame's own
 * parts, so a station that is just its frame has none. A setting its frame has no mount for is
 * dropped. Overrides the settings don't cover (its factories' data, its trade point, a part
 * taken off) are kept as they are.
 */
export function writeStationSettings(node: Pick<WorldNode, "frame" | "parts">, settings: StationSettings): void {
  const { frame } = node;
  const kept = node.parts ?? {};
  const parts: PartOverrides = { ...kept };
  const flags: FramePartKind[] = ["shipyard", "projects", "radio"];
  // What the settings cover is written afresh. A shop, storage or battery taken off stays off.
  const off = (kind: FramePartKind, mount: MountId) => kept[mount] === null && !flags.includes(kind);
  for (const kind of [...flags, "storage", "shop", "battery"] as const) {
    const mount = partMount(frame, kind);
    if (mount && !off(kind, mount)) delete parts[mount];
  }
  const put = (kind: FramePartKind, entry: PartOverrides[string]) => {
    const mount = partMount(frame, kind);
    if (mount && entry !== undefined && !off(kind, mount)) parts[mount] = entry;
  };
  // A part that is only there or not: fitted where the frame lacks it, emptied where the frame has it.
  const flag = (kind: FramePartKind, on: boolean) => put(kind, on === frameHas(frame, kind) ? undefined : on ? override(kind) : null);
  flag("shipyard", settings.shipyard);
  flag("projects", settings.projects);
  flag("radio", settings.radio);
  put("storage", override("storage", { cells: Math.max(0, Math.floor(settings.storage)) }));
  // Each shop list is written where it differs from the frame's own shop, an empty one too: a
  // station set to stock nothing must not get the frame's starting stock back.
  const own = partOn(resolveParts(frame), "shop")?.data;
  const differs = (list: readonly unknown[], frameList: readonly unknown[] | undefined) => JSON.stringify(list) !== JSON.stringify(frameList ?? []);
  const shop: Record<string, unknown> = {};
  if (differs(settings.unlocked, own?.unlocked)) shop.unlocked = [...settings.unlocked];
  if (differs(settings.wanted, own?.wanted)) shop.wanted = [...settings.wanted];
  if (!sellsEveryProgram(settings.programs)) shop.programs = [...settings.programs];
  if (differs(settings.hulls, own?.hulls)) shop.hulls = [...settings.hulls];
  if (differs(settings.items, own?.items)) shop.items = settings.items.map((each) => ({ ...each }));
  if (differs(settings.wants, own?.wants)) shop.wants = settings.wants.map((each) => ({ ...each, wanted: [...each.wanted] }));
  if (Object.keys(shop).length > 0) put("shop", { part: "shop", ...shop });
  const guards: Record<string, number> = {};
  if (settings.guardCount !== DEFAULTS.stationGuardCount) guards.count = Math.max(0, Math.floor(settings.guardCount));
  if (settings.guardArc !== DEFAULTS.stationGuardArc) guards.arc = settings.guardArc;
  if (settings.guardDistance !== DEFAULTS.stationGuardDistance) guards.distance = settings.guardDistance;
  if (Object.keys(guards).length > 0) put("battery", { part: "battery", ...guards });
  const oreMount = oreFactoryMount(node);
  if (oreMount) {
    const has = factoryOf(resolveParts(frame, parts), "ore") !== undefined;
    const frameOwn = hullMounts(frame).find((mount) => mount.id === oreMount)?.framePart === "factory";
    if (settings.oreFactory && !has) parts[oreMount] = { part: "factory", ...JSON.parse(JSON.stringify(ORE_FACTORY)) };
    if (!settings.oreFactory && has) {
      if (frameOwn) parts[oreMount] = null;
      else delete parts[oreMount];
    }
  }
  const hole = factoryOf(resolveParts(frame, parts), "hole");
  if (hole && settings.holeRate !== null) parts[hole.mount] = { ...(parts[hole.mount] ?? { part: "factory", ...hole.data }), part: "factory", speed: Math.max(0, settings.holeRate) };
  node.parts = parts;
}

/** Changes some of a station's settings, keeping the rest. */
export function changeStation(node: Pick<WorldNode, "frame" | "parts">, change: Partial<StationSettings>): void {
  writeStationSettings(node, { ...stationSettings(node), ...change });
}

/** A cloud's own settings. Left out of every node that isn't a cloud, so other layouts save as they always did. */
type CloudKey = "looks" | "width" | "height" | "ringInner" | "falloff" | "arc" | "density" | "effects";
type SpawnPointKey = "template" | "ships" | "faction" | "homeLocked";

/** Every program there is, by id, in the programs file's order: what a station sells unless its list says otherwise. */
export function allPrograms(): PartId[] {
  return PROGRAMS.map((program) => program.id as PartId);
}

/** Whether a station's program list is every program there is, so the file can leave it out. */
function sellsEveryProgram(programs: readonly string[]): boolean {
  return allPrograms().every((id) => programs.includes(id));
}

/** Default carrying, from each place's edge: full out to the first, fading to nothing by the second. */
export const CARRY = {
  field: { carryFull: 2000, carryNone: 8000 },
  station: { carryFull: 2000, carryNone: 6000 },
} as const;

/** Places still carrying everywhere, as every place did before carrying had a range, get the defaults. */
export function limitCarrying(world: World): void {
  const visit = (node: WorldNode) => {
    const isPlace = node.kind === "field" || node.kind === "station" || node.kind === "pirate base";
    if (isPlace && node.carryFull === 0 && node.carryNone === 0) Object.assign(node, node.kind === "field" ? CARRY.field : CARRY.station);
    node.children.forEach(visit);
  };
  visit(world.root);
}

/** A copy's own place: its orbit and where on it it is at time 0, in degrees. */
export interface Copy {
  orbitRadius: number;
  orbitPhase: number;
}

/** The same numbers from the same text every time, so copies scatter the same way on every load. */
function seeded(text: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < text.length; i++) state = Math.imul(state ^ text.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The copies of a node beyond itself: evenly spaced round its orbit, then scattered. */
export function copiesOf(node: WorldNode): Copy[] {
  const count = Math.max(1, Math.floor(node.count));
  const random = seeded(node.id);
  const spacing = 360 / count;
  const copies: Copy[] = [];
  for (let i = 1; i < count; i++) {
    const angle = random() * 2 - 1;
    const radius = random() * 2 - 1;
    copies.push({
      orbitPhase: node.orbitPhase + i * spacing + (angle * node.angleVariance * spacing) / 200,
      orbitRadius: node.orbitRadius * (1 + (radius * node.orbitVariance) / 100),
    });
  }
  return copies;
}

/** Where every copy is at time `t`, by the node it copies. */
export function copyPositions(
  world: World,
  t: number,
  at: Map<WorldNode, { x: number; y: number }> = positions(world, t),
): Map<WorldNode, { x: number; y: number }[]> {
  const out = new Map<WorldNode, { x: number; y: number }[]>();
  for (const { node, parent } of walk(world)) {
    if (!parent || node.count <= 1) continue;
    const centre = at.get(parent)!;
    out.set(
      node,
      copiesOf(node).map((copy) => {
        const at = orbitState(placeShape(node, parent, copy), t);
        return { x: centre.x + at.x, y: centre.y + at.y };
      }),
    );
  }
  return out;
}

let nextId = 1;

export function newId(world: World): string {
  const used = new Set(walk(world).map((entry) => entry.node.id));
  while (used.has(`n${nextId}`)) nextId++;
  return `n${nextId++}`;
}

/** A sensible first guess for a new child: small, just outside its parent and siblings. */
export function makeChild(world: World, parent: WorldNode, kind: NodeKind): WorldNode {
  const outermost = parent.children.reduce(
    (far, child) => Math.max(far, child.orbitRadius * (1 + child.eccentricity) + child.radius),
    Math.max(parent.radius, parent.pull),
  );
  const radius =
    kind === "star" ? 100000
    : kind === "planet" ? 12000
    : kind === "moon" ? 3000
    : kind === "asteroid" ? 600
    : kind === "field" ? 5200
    : kind === "cloud" ? cloudRadius(CLOUD_DEFAULTS.width, CLOUD_DEFAULTS.height)
    : kind === "spawn point" ? 1500
    : 300;
  const orbitRadius = Math.round(outermost + radius * 3 + 2000);
  // Kepler-ish: further out goes round slower. Only a starting point.
  const orbitPeriod = Math.round(3600 * Math.pow(orbitRadius / 20000, 1.5));
  return {
    id: newId(world),
    name: kind[0].toUpperCase() + kind.slice(1),
    kind,
    radius,
    ...bodyDefaults(kind, radius),
    ...placeDefaults(kind),
    spawns: [],
    orbitRadius,
    eccentricity: 0,
    periapsisAngle: 0,
    orbitPeriod,
    orbitPhase: 0,
    spinPeriod: 0,
    spinPhase: 0,
    count: 1,
    angleVariance: 0,
    orbitVariance: 0,
    children: [],
  };
}

/**
 * Today's game, with the planet the field circles made real. The station and pirate base
 * use the game's defaults: field radius plus their distance from its edge. The planet is
 * about ten screens across, and the field far enough out to keep the station clear of its
 * pull. The field's orbit time keeps it at the speed it has always moved at.
 */
export function seedWorld(): World {
  const node = ({ id, name, kind, ...fields }: Partial<WorldNode> & Pick<WorldNode, "id" | "name" | "kind">): WorldNode => ({
    id,
    name,
    kind,
    radius: 0,
    surface: "none",
    pull: 0,
    pullFull: 0,
    pullAccel: 0,
    atmosphere: 0,
    burnSpeed: 0,
    ...placeDefaults(kind),
    spawns: [],
    orbitRadius: 0,
    eccentricity: 0,
    periapsisAngle: 0,
    orbitPeriod: 0,
    orbitPhase: 0,
    spinPeriod: 0,
    spinPhase: 0,
    count: 1,
    angleVariance: 0,
    orbitVariance: 0,
    children: [],
    ...fields,
  });
  const field = node({
    id: "field",
    name: "Field",
    kind: "field",
    radius: 5200,
    orbitRadius: 60000,
    orbitPeriod: 10800,
    spinPeriod: 1800,
    children: [
      node({ id: "station", name: "Station", kind: "station", radius: 300, orbitRadius: 10200, orbitPeriod: 900, orbitPhase: 180, spinPeriod: 300 }),
      node({ id: "pirates", name: "Pirate base", kind: "pirate base", radius: 200, orbitRadius: 9200, orbitPeriod: 900 }),
    ],
  });
  // The home station builds projects and is on the radio.
  changeStation(field.children[0], { projects: true, radio: true });
  const planet = node({
    id: "planet",
    name: "Planet",
    kind: "planet",
    radius: 12000,
    ...bodyDefaults("planet", 12000),
    orbitRadius: 3000000,
    orbitPeriod: 36 * 3600,
    spinPeriod: 6 * 3600,
    children: [field],
  });
  return { version: WORLD_VERSION, root: node({ id: "star", name: "Star", kind: "star", radius: 150000, ...bodyDefaults("star", 150000), children: [planet] }), lanes: [] };
}

/** A field's drops read from a file: each an item id with a chance from above 0 up to 1. */
function readDrops(raw: unknown): { item: string; chance: number }[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((each): each is { item: string; chance: number } => !!each && typeof each.item === "string" && typeof each.chance === "number" && Number.isFinite(each.chance) && each.chance > 0)
    .map((each) => ({ item: each.item, chance: Math.min(1, each.chance) }));
}

/**
 * A station saved before its settings were parts on its frame: its loose fields, as they read
 * then, written as overrides. Missing ones are what a new station had.
 */
function legacyStation(raw: Record<string, unknown>, frame: ShipModel): PartOverrides {
  const num = (key: string, missing: number) => (typeof raw[key] === "number" && Number.isFinite(raw[key]) ? (raw[key] as number) : key in raw ? 0 : missing);
  const node = { frame, parts: {} as PartOverrides };
  writeStationSettings(node, {
    shipyard: typeof raw.shipyard === "boolean" ? raw.shipyard : true,
    storage: num("storage", DEFAULTS.stationStorage),
    unlocked: isModuleList(raw.unlocked),
    wanted: isWantedList(raw.wanted),
    // A station saved without a program list sells every program, as it did before it had one.
    programs: "programs" in raw ? isProgramList(raw.programs) : allPrograms(),
    hulls: isHullList(raw.hulls),
    items: readItems(raw.items),
    wants: [],
    projects: raw.projects === true,
    radio: raw.radio === true,
    oreFactory: false,
    holeRate: null,
    guardCount: Math.max(0, Math.floor(num("guardCount", DEFAULTS.stationGuardCount))),
    guardArc: num("guardArc", DEFAULTS.stationGuardArc),
    guardDistance: num("guardDistance", DEFAULTS.stationGuardDistance),
  });
  return node.parts;
}

/** A place's overrides read from a file, or turned from the loose fields of an older one. Only stations and pirate bases have any. */
function readParts(kind: NodeKind, raw: Record<string, unknown>, frame: ShipModel): PartOverrides {
  if (frameUse(kind) === null) return {};
  if (!("parts" in raw)) return kind === "station" ? legacyStation(raw, frame) : {};
  const parts = readOverrides(raw.parts);
  // A shop's lists hold only what there is: module items, programs, the hulls ships fly, real items.
  for (const entry of Object.values(parts)) {
    if (entry?.part !== "shop") continue;
    if ("unlocked" in entry) entry.unlocked = isModuleList(entry.unlocked);
    if ("wanted" in entry) entry.wanted = isWantedList(entry.wanted);
    if ("programs" in entry) entry.programs = isProgramList(entry.programs);
    if ("hulls" in entry) entry.hulls = isHullList(entry.hulls);
    if ("items" in entry) entry.items = readItems(entry.items);
    if ("wants" in entry) entry.wants = readWants(entry.wants);
  }
  return parts;
}

/** A station's starting items read from a file: each an item id and a whole number of at least 1. */
function readItems(raw: unknown): { item: string; n: number }[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((each): each is { item: string; n: number } => !!each && typeof each.item === "string" && typeof each.n === "number" && Number.isFinite(each.n) && each.n >= 1)
    .map((each) => ({ item: each.item, n: Math.floor(each.n) }));
}

/** A shop's ideas for materials read from a file: a real item, a whole number of it, and what it wants then. */
function readWants(raw: unknown): MaterialWant[] {
  if (!Array.isArray(raw)) return [];
  return (raw as MaterialWant[])
    .filter((each) => !!each && typeof each.item === "string" && itemDef(each.item) !== undefined && typeof each.n === "number" && Number.isFinite(each.n) && each.n >= 1)
    .map((each) => ({ item: each.item, n: Math.floor(each.n), wanted: isWantedList(each.wanted) }))
    .filter((each) => each.wanted.length > 0);
}

/** A station's module lists read from a file: the module items there are. */
function isModuleList(raw: unknown): PartId[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw.filter((id): id is string => typeof id === "string" && (itemDef(id)?.type === "module" || itemDef(id)?.type === "drone"));
  return [...new Set(ids)] as PartId[];
}

/** A station's wanted list read from a file: the module items and programs there are, and `hull:<model>` for the hulls ships fly. */
function isWantedList(raw: unknown): WantedId[] {
  if (!Array.isArray(raw)) return [];
  const hulls = shipModels().map(hullBlueprintId) as string[];
  const programs = allPrograms() as string[];
  const ids = raw.filter(
    (id): id is string => typeof id === "string" && (itemDef(id)?.type === "module" || itemDef(id)?.type === "drone" || programs.includes(id) || (hullOfBlueprintId(id) !== null && hulls.includes(id))),
  );
  return [...new Set(ids)] as WantedId[];
}

/** A station's program list read from a file: the programs there are. */
function isProgramList(raw: unknown): PartId[] {
  if (!Array.isArray(raw)) return [];
  const known = allPrograms();
  return [...new Set(raw.filter((id): id is PartId => typeof id === "string" && known.includes(id as PartId)))];
}

/** A station's hull list read from a file: the hulls there are, by name. */
function isHullList(raw: unknown): ShipModel[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id): id is ShipModel => typeof id === "string" && shipModels().includes(id)))];
}

/**
 * A cloud's looks as a file holds them. A cloud saved before it had a list (`look`, `color`,
 * `opacity`, `layer`, `drawOrder` on the node) gets one look made of those, so nothing placed
 * changes how it looks. A bad kind or layer falls back to the default look's, shares are kept in
 * their ranges, and an entry that isn't an object is dropped.
 */
function readLooks(raw: Record<string, unknown>): CloudLookSpec[] {
  const fallback = CLOUD_DEFAULTS.looks[0];
  const read = (entry: Record<string, unknown>, kindKey: "kind" | "look"): CloudLookSpec => {
    const kind = (CLOUD_LOOKS as readonly unknown[]).includes(entry[kindKey]) ? (entry[kindKey] as CloudLook) : fallback.kind;
    const number = (key: string, otherwise: number) => (typeof entry[key] === "number" && Number.isFinite(entry[key]) ? (entry[key] as number) : otherwise);
    const look: CloudLookSpec = {
      kind,
      color: typeof entry.color === "string" && /^#[0-9a-f]{6}$/i.test(entry.color) ? entry.color.toLowerCase() : CLOUD_LOOK_COLORS[kind],
      opacity: Math.min(1, Math.max(0, number("opacity", fallback.opacity))),
      layer: (CLOUD_LAYERS as readonly unknown[]).includes(entry.layer) ? (entry.layer as CloudLayer) : fallback.layer,
      drawOrder: Math.round(number("drawOrder", fallback.drawOrder)),
    };
    if (kind === "patchy") {
      for (const key of ["bankSize", "cover", "drift"] as const) {
        const [low, high] = PATCHY_RANGES[key];
        look[key] = Math.min(high, Math.max(low, number(key, PATCHY_DEFAULTS[key])));
      }
    }
    return look;
  };
  // Saved before a cloud had a list of looks: its one look was on the node itself.
  if (!Array.isArray(raw.looks)) return [read(raw, "look")];
  return raw.looks.flatMap((entry) => (typeof entry === "object" && entry !== null && !Array.isArray(entry) ? [read(entry as Record<string, unknown>, "kind")] : []));
}

/** The kinds with a reach that ships can go round: fields, stations, pirate bases and clouds. */
export function hasNav(kind: NodeKind): boolean {
  return kind === "field" || kind === "station" || kind === "pirate base" || kind === "cloud";
}

/** Reads a saved world, or null when it doesn't look like one. Missing numbers become 0. */
export function parseWorld(text: string): World | null {
  try {
    const data = JSON.parse(text) as { version?: unknown; root?: unknown; lanes?: unknown };
    if (data.version !== WORLD_VERSION || typeof data.root !== "object" || data.root === null) return null;
    const kinds = [...BODY_KINDS, ...PLACE_KINDS] as string[];
    const read = (raw: Record<string, unknown>): WorldNode | null => {
      if (typeof raw.id !== "string" || typeof raw.kind !== "string" || !kinds.includes(raw.kind)) return null;
      const num = (key: string, missing = 0) =>
        typeof raw[key] === "number" && Number.isFinite(raw[key]) ? (raw[key] as number) : key in raw ? 0 : missing;
      const children = Array.isArray(raw.children) ? raw.children.map((child) => read(child as Record<string, unknown>)) : [];
      if (children.some((child) => child === null)) return null;
      const kind = raw.kind as NodeKind;
      // Saved before bodies had ground and full pull: those come from the kind's defaults.
      const defaults = bodyDefaults(kind, num("radius"));
      const places = placeDefaults(kind);
      // A cloud's own numbers: a bad one falls back to the default rather than to nothing.
      const cloudNum = (key: CloudKey) =>
        typeof raw[key] === "number" && Number.isFinite(raw[key]) ? (raw[key] as number) : (places[key] as number);
      const share = (key: CloudKey) => Math.min(1, Math.max(0, cloudNum(key)));
      const width = Math.max(1, cloudNum("width"));
      const height = Math.max(1, cloudNum("height"));
      // A cloud's effects: each a known kind and a share of it. A bad one is dropped, as the shape's are.
      const effects: CloudEffect[] = Array.isArray(raw.effects)
        ? raw.effects.flatMap((each) => {
            if (typeof each !== "object" || each === null) return [];
            const { kind, strength } = each as Record<string, unknown>;
            if (!CLOUD_EFFECT_KINDS.includes(kind as CloudEffectKind)) return [];
            return [{ kind: kind as CloudEffectKind, strength: typeof strength === "number" && Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 1 }];
          })
        : [];
      const frame = readFrame(kind, raw.frame);
      return {
        id: raw.id,
        name: typeof raw.name === "string" ? raw.name : raw.kind,
        kind,
        frame,
        radius: kind === "cloud" ? cloudRadius(width, height) : num("radius"),
        surface: (SURFACES as readonly unknown[]).includes(raw.surface) ? (raw.surface as Surface) : defaults.surface,
        pull: num("pull", defaults.pull),
        pullFull: num("pullFull", defaults.pullFull),
        pullAccel: num("pullAccel", defaults.pullAccel),
        atmosphere: num("atmosphere", defaults.atmosphere),
        burnSpeed: num("burnSpeed", defaults.burnSpeed),
        rocks: num("rocks", places.rocks),
        rockDrift: num("rockDrift", places.rockDrift),
        rockInflow: num("rockInflow", places.rockInflow),
        carryFull: num("carryFull"),
        carryNone: num("carryNone"),
        spawns: Array.isArray(raw.spawns) ? shipChoices().filter((ship) => (raw.spawns as unknown[]).includes(ship)) : [],
        parts: readParts(kind, raw, frame),
        drops: readDrops(raw.drops),
        nav: hasNav(kind) ? readNav(raw.nav) : "through",
        looks: kind === "cloud" ? readLooks(raw) : places.looks,
        width,
        height,
        ringInner: share("ringInner"),
        falloff: share("falloff"),
        // An arc of 360 is all the way round; 0 or less would be no cloud at all, so it starts at 1.
        arc: Math.min(360, Math.max(1, cloudNum("arc"))),
        density: share("density"),
        effects,
        template: typeof raw.template === "string" ? raw.template : places.template,
        ships: Math.max(0, Math.floor(num("ships", places.ships))),
        faction: (SPAWN_FACTIONS as readonly unknown[]).includes(raw.faction) ? (raw.faction as SpawnFaction) : places.faction,
        homeLocked: typeof raw.homeLocked === "boolean" ? raw.homeLocked : places.homeLocked,
        ...(kind === "station" && raw.ground === true ? { ground: true } : {}),
        // Kept only when it says something of its own, so a node without one is the node it always was.
        ...(kind === "station" && typeof raw.chartBubble === "number" && Number.isFinite(raw.chartBubble) && raw.chartBubble > 0 ? { chartBubble: raw.chartBubble } : {}),
        ...(typeof raw.chartSold === "boolean" && raw.chartSold !== chartSoldDefault(kind) ? { chartSold: raw.chartSold } : {}),
        ...(isBody(kind) && (FLAVOURS as readonly unknown[]).includes(raw.sky) ? { sky: raw.sky as Flavour } : {}),
        ...(kind === "station" && typeof raw.growsTo === "string" && raw.growsTo !== frame && framesForKind(kind).includes(raw.growsTo) ? { growsTo: raw.growsTo } : {}),
        count: Math.max(1, Math.floor(num("count", 1))),
        angleVariance: num("angleVariance"),
        orbitVariance: num("orbitVariance"),
        orbitRadius: num("orbitRadius"),
        eccentricity: clampEccentricity(num("eccentricity")),
        periapsisAngle: num("periapsisAngle"),
        orbitPeriod: num("orbitPeriod"),
        orbitPhase: num("orbitPhase"),
        spinPeriod: num("spinPeriod"),
        spinPhase: num("spinPhase"),
        children: children as WorldNode[],
      };
    };
    const root = read(data.root as Record<string, unknown>);
    return root && { version: WORLD_VERSION, root, lanes: readLanes(data.lanes) };
  } catch {
    return null;
  }
}

/**
 * The order a node's keys are written in: the order `parseWorld` reads them. Fixed, so saving
 * a layout changes only the lines that changed, however the node was made.
 */
const NODE_KEYS: (keyof WorldNode)[] = [
  "id", "name", "kind", "frame", "radius", "surface", "pull", "pullFull", "pullAccel", "atmosphere", "burnSpeed",
  "rocks", "rockDrift", "rockInflow", "carryFull", "carryNone", "spawns", "parts", "drops", "nav", "looks", "width", "height", "ringInner", "falloff", "arc", "density", "effects",
  "template", "ships", "faction", "homeLocked", "ground", "chartBubble", "chartSold", "sky", "growsTo",
  "count", "angleVariance", "orbitVariance", "orbitRadius", "eccentricity", "periapsisAngle", "orbitPeriod", "orbitPhase",
  "spinPeriod", "spinPhase", "children",
];

/** The cloud's own settings, in the order they're written. Only a cloud keeps them. */
const CLOUD_KEYS: CloudKey[] = ["looks", "width", "height", "ringInner", "falloff", "arc", "density", "effects"];

/** A look's keys in the order they're written. Patchy's own three are left out of any other kind. */
const LOOK_KEYS: (keyof CloudLookSpec)[] = ["kind", "color", "opacity", "layer", "drawOrder", "bankSize", "cover", "drift"];
const PATCHY_KEYS: (keyof CloudLookSpec)[] = ["bankSize", "cover", "drift"];

/** A look as it is written: its keys in the fixed order, and patchy's own only on a patchy look. */
function orderedLook(look: CloudLookSpec): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of LOOK_KEYS) {
    if (look[key] === undefined) continue;
    if (PATCHY_KEYS.includes(key) && look.kind !== "patchy") continue;
    out[key] = look[key];
  }
  return out;
}

/** A spawn point's own settings. Only a spawn point keeps them. */
const SPAWN_POINT_KEYS: SpawnPointKey[] = ["template", "ships", "faction", "homeLocked"];

/** A node's keys in the fixed order, then anything else it carries, as it came. */
function ordered(node: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of NODE_KEYS) {
    if (!(key in node)) continue;
    // Only a station or a pirate base has a frame.
    if (key === "frame" && frameUse(node.kind as NodeKind) === null) continue;
    // Only a station or a pirate base has parts, and only when its place says something of its own.
    if (key === "parts" && (frameUse(node.kind as NodeKind) === null || Object.keys(node.parts as object).length === 0)) continue;
    // Only a cloud has a cloud's settings: every other node saves without them, as it always did.
    if ((CLOUD_KEYS as string[]).includes(key) && node.kind !== "cloud") continue;
    if ((SPAWN_POINT_KEYS as string[]).includes(key) && node.kind !== "spawn point") continue;
    // Through is every place's default, and the only setting a kind without a reach has: left out.
    if (key === "nav" && (node.nav === "through" || !hasNav(node.kind as NodeKind))) continue;
    // A chart bubble of the default rule, and charts sold as the kind's default, are left out.
    if (key === "chartBubble" && (node.kind !== "station" || !((node.chartBubble as number) > 0))) continue;
    if (key === "chartSold" && (node.chartSold === undefined || node.chartSold === chartSoldDefault(node.kind as NodeKind))) continue;
    if (key === "sky" && (!isBody(node.kind as NodeKind) || !node.sky)) continue;
    // Only a station grows, and into another frame than its own.
    if (key === "growsTo" && (node.kind !== "station" || !node.growsTo || node.growsTo === node.frame)) continue;
    out[key] = key === "looks" ? (node.looks as CloudLookSpec[]).map(orderedLook) : node[key];
  }
  for (const key of Object.keys(node)) if (!(NODE_KEYS as string[]).includes(key)) out[key] = node[key];
  return out;
}

export function stringifyWorld(world: World): string {
  // A spin start angle of 0, and a circular orbit, are left out, so layouts from before they existed read and save the same.
  const left = ["spinPhase", "eccentricity", "periapsisAngle"];
  // So are no drops, and a cloud with no effects, for the same reason.
  const lists = ["drops", "effects"];
  const isNode = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value) && "kind" in value && "children" in value;
  const replacer = (key: string, value: unknown) => {
    if ((left.includes(key) && value === 0) || (lists.includes(key) && Array.isArray(value) && value.length === 0)) return undefined;
    // A station that orbits, as every one did before grounded ones, saves without it.
    if (key === "ground" && value !== true) return undefined;
    return isNode(value) ? ordered(value) : value;
  };
  return JSON.stringify(world, replacer, 2) + "\n";
}

/** The chain from the root down to a node, both included. */
export function pathTo(world: World, target: WorldNode): WorldNode[] {
  const find = (node: WorldNode, trail: WorldNode[]): WorldNode[] | null => {
    const here = [...trail, node];
    if (node === target) return here;
    for (const child of node.children) {
      const found = find(child, here);
      if (found) return found;
    }
    return null;
  };
  return find(world.root, []) ?? [];
}

/** How far a body reaches: its pull when it has one, else its surface. */
export function reachOf(node: WorldNode): number {
  return isBody(node.kind) ? Math.max(node.radius, node.pull) : node.radius;
}

/** How far from its centre a node and all that goes round it reach, at their farthest: what its sky covers. */
export function familyReach(node: WorldNode): number {
  return Math.max(node.radius, ...node.children.map((child) => {
    // Copies wander in and out from the orbit they share.
    const orbit = Math.max(child.orbitRadius, ...copiesOf(child).map((copy) => copy.orbitRadius));
    return orbit * (1 + child.eccentricity) + familyReach(child);
  }));
}

/**
 * The smallest gap between `place`'s edge and `body`'s reach as they move, and the time it
 * happens. Only motion below their nearest shared parent matters, so the time span and step
 * come from those orbits alone. Negative means it passes inside.
 */
export function closestApproach(world: World, body: WorldNode, place: WorldNode): { gap: number; at: number } {
  const a = pathTo(world, body);
  const b = pathTo(world, place);
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared++;
  const below = [...a.slice(shared), ...b.slice(shared)];
  const moving = below.map((node) => Math.abs(node.orbitPeriod)).filter((period) => period > 0);
  if (moving.length === 0) moving.push(1);
  const span = Math.max(...moving);
  // An eccentric orbit swings round its closest point faster than a circle of its period does.
  const quickest = Math.max(...below.map((node) => (1 + node.eccentricity) ** 2 / (1 - node.eccentricity ** 2) ** 1.5));
  const step = Math.min(...moving) / 360 / quickest;
  const samples = Math.min(200000, Math.ceil(span / step));
  const relative = (chain: WorldNode[], t: number) => {
    let x = 0;
    let y = 0;
    for (const node of chain) {
      const at = orbitState(orbitShape(node), t);
      x += at.x;
      y += at.y;
    }
    return { x, y };
  };
  const belowA = a.slice(shared);
  const belowB = b.slice(shared);
  const gapAt = (t: number) => {
    const pa = relative(belowA, t);
    const pb = relative(belowB, t);
    return Math.hypot(pa.x - pb.x, pa.y - pb.y) - reachOf(body) - place.radius;
  };
  let best = { gap: Infinity, at: 0 };
  for (let i = 0; i <= samples; i++) {
    const t = (span * i) / samples;
    const gap = gapAt(t);
    if (gap < best.gap) best = { gap, at: t };
  }
  // The samples can step over a sharp pass, so look closer round the best of them when an orbit is eccentric.
  if (quickest > 1) {
    let low = best.at - span / samples;
    let high = best.at + span / samples;
    for (let i = 0; i < 40; i++) {
      const one = low + (high - low) / 3;
      const two = high - (high - low) / 3;
      if (gapAt(one) < gapAt(two)) high = two;
      else low = one;
    }
    const at = (low + high) / 2;
    const gap = gapAt(at);
    if (gap < best.gap) best = { gap, at };
  }
  return best;
}

// --- Charts for sale (`docs/uncharted-plan.md`, step 2) ---------------------------------------

/** Whether stations sell charts of a kind of thing unless it says otherwise: everything but a pirate base. */
export function chartSoldDefault(kind: NodeKind): boolean {
  return kind !== "pirate base";
}

/** Whether stations sell charts of this thing: its own setting, or its kind's default. */
export function chartSoldOf(node: Pick<WorldNode, "kind" | "chartSold">): boolean {
  return node.chartSold ?? chartSoldDefault(node.kind);
}

/**
 * How far a node is from its parent for a chart's price: its orbit radius, or for a station on its
 * parent's surface, the parent's radius. The root's own orbit counts for nothing.
 */
function treeOrbit(world: World, node: WorldNode, parent: WorldNode | null): number {
  return node === world.root ? 0 : placeShape(node, parent).radius;
}

/**
 * The chain from the root down to a node, both included, each with its distance from its parent
 * as `treeOrbit` measures it: what the game's specs carry to price charts. A copy (`copy` 1 and
 * up) is its own last step, `<node>:<copy>`, at its original's distance: it counts as its original,
 * but isn't it, so it is no one's ancestor.
 */
export function chartTreeOf(world: World, node: WorldNode, copy = 0): ChartStep[] {
  const chain = pathTo(world, node);
  return chain.map((each, i) => ({
    node: each === node && copy > 0 ? `${each.id}:${copy}` : each.id,
    orbit: treeOrbit(world, each, i > 0 ? chain[i - 1] : null),
  }));
}

/**
 * The distance between two nodes along the tree (`treeSum`): the sum of orbits from each up to
 * their nearest common ancestor, that ancestor's own orbit not included. It doesn't change as
 * things go round.
 */
export function orbitSum(world: World, a: WorldNode, b: WorldNode): number {
  return treeSum(chartTreeOf(world, a), chartTreeOf(world, b));
}

/**
 * How far round it a station knows what is there: its own override, or 1/10 of its nearest body's
 * orbit round that body's parent. When the nearest body is the star (or there is no body above it),
 * 1/10 of the station's own orbit sum up to it, so it doesn't change with time.
 */
export function chartBubbleOf(world: World, node: WorldNode): number {
  if (node.chartBubble !== undefined && node.chartBubble > 0) return node.chartBubble;
  return defaultChartBubble(world, node);
}

/** `chartBubbleOf` without the override: what the designer shows as the default. */
export function defaultChartBubble(world: World, node: WorldNode): number {
  const chain = pathTo(world, node);
  for (let i = chain.length - 2; i >= 0; i--) {
    const above = chain[i];
    if (!isBody(above.kind)) continue;
    if (above.kind === "star" || i === 0) return orbitSum(world, node, above) / 10;
    return treeOrbit(world, above, chain[i - 1]) / 10;
  }
  return orbitSum(world, node, world.root) / 10;
}
