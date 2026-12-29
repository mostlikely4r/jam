import type { BodySky } from "./skies";
import { Chatter, type FaceKey, type Regular } from "./chatter";
import { type BayGrid, type BlueprintId, cheapestOf, definitionsOf, type Part, isGear, isItem, isProgram, isProject, isSubtype, PARTS, partOf, PROJECTS, subtypeOf, TOW_BUY_ORDER, TRAFFIC_BUY_ORDER, volumeOf, type PartId, type ShipModel, type Want, type WantedId } from "./parts";
import { droneHull, DRONE_TWEAKS, blueprintItemId, CARGO_TWEAKS, PROGRAM_BLUEPRINT_SHARE, fullCharges, ITEMS, hasCharges, hullBlueprintId, hullOfBlueprintId, isHandCarried, glowsInRock, isOreItem, itemDef, recipeFor, recipesFor, type AppliedRecipe, type FactoryKind } from "./items";
import { copyPicks, packageDef, pickOf, PROGRAMS, setPick as setTweakPick } from "./programs";
import { cashRetired, dropGone } from "./gone";
import { gunOf, type Gun } from "./guns";
import { hasSubtype, computerBudget, fitPrograms, facing, hullEdge, wearLevel, fitPart, hullInfo, hullMax, hullMounts, hullMaxReach, hullReach, isDecal, isTurretGun, mountTakes, mountsOf, thrustOf, tractorMounts, turretGunId, turretMounts, type Mount, type Fitting, type MountPlace, hullDefaults, hullDefaultDrones, hullName, hullsFor, install, isAiOnly, playerHulls, shipModels, type Module, type MountId, mountsFor, mountsHolding, nearestMount, newFitting, owns, refresh, trimPrograms, unfit, uninstall, works, fullTanks, shareTanks, tankCapacity, tankMounts, damaged, droneTankCapacity, isDrone, type DroneAboard } from "./fitting";
import { Drive } from "./drive";
import { ClickPilot, CollectorPilot, DRONE_THROW_REACH, DronePilot, FacePilot, FighterPilot, LanePilot, LOW_HULL, type GoalFit, type GoalOrder, type TurnAway } from "./pilot";
export { MAX_HULL } from "./fitting";
import { pathAround } from "./route";
import { cornerRound, insideObstacle, leaveAlong, routeRound, type NavObstacle, type NavSetting } from "./nav";
import { pickHull, spawnJob, templateOf, type TemplateRole } from "./templates";
import { newFactory, orderJobs, progressOf, targetOf, tickFactory, type Factory, type FactoryData, type FactoryJob, type FactoryStore, type HullOrder, type ModuleOrder, type OrderPlan, type WorkOrder } from "./factories";
import { frameMountSpot, HULL_UNIT, partOn, partSpot, readOverrides, resolveParts, tradeNames, type FramePart, type FramePartData, type FramePartKind, type PartOverrides } from "./frameParts";
import { EXPANSIONS, expansionDef, expansionRefusal, freeMount, type Growing, growthCount, growthTargets, grownKept, grownPart, readGrowing, startGrowing, wholeLeft, withGrown, withTargets, type Expansion } from "./expansions";
import { checkInterior, interiorCells, interiorRoute, interiorSpots, interiorThroats, interiorWalls, type InteriorPlace, type InteriorSpots, type Point, type Room, type RoomKind, type Wall } from "./interior";
import { insideOutline, nearOutline, outlineReach, sweepOutline, type Outline as Loop } from "./outline";
import { closestApproach as closestMeeting, type Motion } from "./relative";
import { blocksIn, type FrameGrowth, frameGrowth, type FrameSite, inSlideWay, nextSlice, readFrameSite, slideOffset } from "./stationSize";
import { addParts, constructionFromOld, finishConstruction, isBuilt, placeBlock as setBlockIn, startConstruction, type Construction } from "./construction";
import { accountOf as ownedAccount, type Account, type Agent, type Owned, ownerLoop } from "./owners";
import { orbitState } from "./kepler";
import { autoPlace, canPlace, cellsOf, entryDistance, floatsAfterRemoval, footprint, reachable, reachableCells, sticks, usedCells, type GridSpec, type Placed } from "./grid";
import { pilotKind, type StepProfile } from "./profile/step";
import { enteringBlock, entryPose, FEEL, looseCells, snapSpot, stepBay, type LooseBlock } from "./looseBay";
import { type Fire, fireOut, heatAt, nearFront, startFire, stepFire } from "./fire";
import { chartOffers, type ChartStep } from "./charts";
import { cloudAt, cloudEffects, NO_CLOUD_EFFECTS, type CloudAmounts, type CloudEffect, type CloudEffectKind, type CloudLookSpec } from "./clouds";
import { applyTuning, changedTuning, DEFAULTS, type ThrusterId, type Tuning } from "./tuning";
import { FlowMeter, WORLD, type Actor } from "./flowMeter";
import { asks as asksOf, buysGood, chargeShare, DEPOSIT, HAULER, hullBlueprintWorth, isGood, MARKET, type Bounds, type Market, PIRATES, price as priceOf, type Priced, SHIP, type Side, STATION, stockFactor, worth as worthOf } from "./pricing";
import { shown } from "./shown";

export const TICK = 1 / 120;
/** Seconds a ship sits slow over its own pad before it clamps (`docs/docking-plan.md`). */
const LAND_SECONDS = 0.5;
/** How often a station's shortages are looked at, in ticks: once a second (`docs/station-growth-plan.md`). */
const SHORT_CHECK_TICKS = 120;
const NO_NEEDS: ReadonlyMap<PartId, number> = new Map();
/** How fast the beam turns a ship along its route, in radians a second. */
const BEAM_TURN = 3;
/** Seconds an AI pilot stops asking for a dock before its ship gives up its claim there, or leaves its pad. */
const DOCK_UNASKED = 0.5;
/** How far off a berth its beam's route begins, and how far off a ship comes to before that, in world units. */
const BERTH_ENTRY = 90;
/** How long the plain station's way in to a pad is: the beam carries a ship through a longer one that much faster (`docs/station-arm-plan.md`). */
const PLAIN_WAY_IN = 290;
const BERTH_APPROACH = 180;
/** How near the berth's own facing a ship has to point to clamp there by hand. */
const BERTH_FACING = (20 * Math.PI) / 180;
/** How near its approach an AI ship starts on its way in by hand. */
const HAND_START = 40;
/** A ship moving away from a mouth faster than this claims no pad there. */
const CLAIM_LEAVING_SPEED = 5;
/**
 * A sleeping field wakes when the camera, or any ship, comes this far past its edge, and
 * a waking one sleeps once they're all further than the second. Both well past what the
 * widest zoom shows, so nobody sees rocks come or go; the gap stops it flickering.
 */
export const FIELD_WAKE_DISTANCE = 6000;
export const FIELD_SLEEP_DISTANCE = 9000;
/**
 * Traffic, pirates and defenders further than the second from the camera become trip
 * records, and a record nearer than the first a flown ship again. Both past the widest zoom.
 */
export const TRAFFIC_WAKE_DISTANCE = 10000;
/** How long a defender's watch lasts as a record when nothing happens: for good, in a way JSON can save. */
const FOREVER = 1e9;
/** Where the player's ship waits during `warmUp`: far past everything, so all of it is out of view. */
const WARM_UP_AWAY = 4e6;
/**
 * How far out the player has left home (`docs/first-colour-plan.md`, slice 3): this many times as far from the first
 * field as its edge or its nearest station, whichever is further. Past the station, well short of the next field.
 */
const LEAVE_HOME = 1.5;
export const TRAFFIC_SLEEP_DISTANCE = 12000;
export const SHIP_RADIUS = 12;
/** The dev panel's Cloud here (`docs/cloud-hazards-plan.md`): its id, and how wide it is. */
const DEV_CLOUD_ID = "dev cloud here";
const DEV_CLOUD_SIZE = 4000;
/**
 * Frost (`docs/cloud-hazards-plan.md`, step 2): a gun that misfires warms by this much all at once, a
 * quarter of the way from fully cold to warm. It is what turns a couple of dry clicks into shots.
 */
const MISFIRE_WARM = 0.25;
/** Frost: seconds a beam that flickers stays dark, so the flicker shows instead of strobing every tick. */
const FLICKER_SECONDS = 0.1;
/** Flammable (`docs/cloud-hazards-plan.md`, step 3): seconds between a held beam's rolls to start a fire. */
const BEAM_SPARK_SECONDS = 1;

/**
 * How far a ship's outline reaches from its middle, in world units, toward a direction in world
 * axes: its hull's edge turned the way the ship faces and scaled to the world's size. A collision
 * meets this, so a long hauler touches things where its hull is drawn, not at a racer-sized circle
 * round its middle.
 */
export function shipReach(ship: { model: ShipModel; angle: number }, dx: number, dy: number): number {
  const cos = Math.cos(ship.angle);
  const sin = Math.sin(ship.angle);
  return hullReach(ship.model, dx * cos + dy * sin, -dx * sin + dy * cos) * SHIP_RADIUS;
}

/**
 * How far out a landing site's column starts, as a share of its body's keep-out radius: just
 * outside it, so the route planner's path there never cuts inside (`docs/landing-plan.md`).
 */
export const SITE_TOP_SHARE = 1.02;
/** How far above a body's surface a ship still counts as on its ground (`docs/landing-plan.md`, step 1). */
const GROUND_SLACK = 2;
/** A shot's own width: a ship this close to the line is in the way even if the point passes beside it. */
const SHOT_WIDTH = 2;

/**
 * Where a mount sits, in world units: the ship's own spot plus the mount's offset, turned round
 * with the ship.
 */
export function mountSpot(ship: { x: number; y: number; angle: number }, mount: MountPlace): { x: number; y: number } {
  const cos = Math.cos(ship.angle);
  const sin = Math.sin(ship.angle);
  const x = mount.x * SHIP_RADIUS;
  const y = mount.y * SHIP_RADIUS;
  return { x: ship.x + x * cos - y * sin, y: ship.y + x * sin + y * cos };
}
/** How far a held rock's edge stays from the ship's own: the clamp arm's length. */
export const TOW_GAP = 6;
/** The fastest a caught rock is steered in at, and how near the refinery spot counts as arrived. */
const CATCH_LANDING = 40;
const CATCH_ARRIVE = 60;
/**
 * A caught rock goes round the station, not through it: how far off the radial it will head when
 * it has to go round (radians), and how straight a line it will take to the pad when it needn't.
 */
const CATCH_TURN = 0.35;
const CATCH_ALIGN = 0.35;
/** How near its bay's spot a drone coming home docks (`docs/drone-bay-plan.md`). */
const DRONE_DOCK_REACH = 20;
/** A drone heads home with its trip home and this share of its tank left. */
const DRONE_FUEL_MARGIN = 0.25;
/** How long a word to the player stays on the screen. */
const NOTE_SECONDS = 2.5;
/** How far beyond the two outlines a ship let go of by its hauler is set, so they don't touch (`docs/lane-stops-ride-plan.md`). */
const RIDE_CLEAR_GAP = 10;
/** Loads the player sells before a hauler's pilot says once that there's room to ride along. */
const RIDE_HINT_SALES = 3;
const ORE_RADIUS = 5;
const PICKUP_MARGIN = 10;
/** How far off a ship an item it drops lands: past the ship's own scoop reach, so it's let go of. */
const DROP_OFFSET = SHIP_RADIUS + ORE_RADIUS + PICKUP_MARGIN + 10;
/** Seconds a dropped item drifts before a ship's tractor may take it back (`S-96`). */
const DROP_SPURNED = 2;
const TIER_RADIUS = [18, 34, 60];
const ORE_KINDS = 3;
export const STATION_HALF = 150;
export const DEPOSIT_HALF = 70;
/** How far from a turret's center its shots start. */
const GUARD_BARREL = 30;
/** How far outside the field a pirate starts, on the far side from the station. */
/** How long a hit ship keeps calling for help. */
const DISTRESS_SECONDS = 10;
/** Size of the pirates' round docking zone. */
export const PIRATE_BASE_RADIUS = 200;
/** How fast a wreck's cargo drifts away. */
const WRECK_ORE_SPEED = 15;
/**
 * How near a hand-over counts: a rock to the refinery's pad, a block to its site. The length of a
 * station's dock, as it was when the dock's place was a number rather than a mount.
 */
export const HAND_OVER_REACH = 300;
/** A construction block's reach: a square crate as big across as a tier-1 rock, and as heavy and tough. */
export const BLOCK_RADIUS = 34;
/** How near the pad a ship with a job takes its block: the pad's whole working area, dock side and all. */
const BLOCK_PAD_REACH = HAND_OVER_REACH * 1.2;
/** The most a project's site catch steers a block in at, and how near counts as arrived (as the refinery's). */
const SITE_LANDING = 40;
/** Far enough from the station's center to clear both boxes at any rotation. */
export const STATION_REACH = 450;
/** A deposit's size, for pointing at it and picking it: its ring around the middle. */
export const DEPOSIT_REACH = 150;
/** How many screens out the tutorial pair's arrows reach. A set indicator has no such limit. */
const POINTER_SCREENS = 2;
/** The items that are ore, until items have a type flag of their own (docs/items-plan.md). */
/** Plain ore, the item every rock gives: what the tuning's credits-per-ore used to be. */
export const PLAIN_ORE = "ore" as PartId;
/**
 * The construction block (`docs/recipes-factories-plan.md`, step 6). Its recipe is also the stuff of
 * hulls and of any service that mends or makes nothing with a recipe of its own
 * (`docs/starter-system-plan.md`, step 16): carbon fibre and steel.
 */
const BLOCK = "block" as PartId;
/** Parts in a block when the items file gives the block no recipe. */
const DEFAULT_BLOCK_PARTS = 10;
/** How far back the lane log keeps what lane haulers moved: an hour, for the dev chart's line widths. */
const LANE_LOG_SECONDS = 3600;
/** Fuel: what every thruster burns, and what the haulers bring in (see docs/fuel-plan.md). */
const FUEL = "fuel" as PartId;
/** Ammo: boxes of rounds in the bay, what Gun 1 fires (`docs/ammo-plan.md`). The gun reads what it consumes from its part, never this. */
const AMMO = "ammo" as PartId;
/** Seconds a trade spends at its two stops, docking, buying and selling, on top of the flying, when a trader weighs it. */
const TRADE_STOP_SECONDS = 30;
/** Before a full station's name in its tooltip: the store has no room for your ore. */
const FULL_CROSS = "\u2715";
const STILL = { vx: 0, vy: 0 };
const UNLOAD_SECONDS = 0.1;
/** Seconds a miner with no ammo waits at home before it asks again what to do instead (ammo step 5). */
const AMMO_RECHECK = 5;
/** How far outside the field a drifting-in rock starts, and how fast it comes. */
const INFLOW_START_DISTANCE = 1500;
const INFLOW_SPEED = 25;
/** A rock doesn't start closer to the player than this, so none appears on screen. */
const INFLOW_CLEAR_OF_PLAYER = 2000;
/** How far past the screen's edge something still counts as in view: nothing sleeps, turns into a record or is forgotten inside it. */
export const VIEW_MARGIN = 1000;
const INFLOW_TIER = 2;

/** Seconds as a clock reading, for a wait that's coming: "3:20". */
function clockText(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export interface Controls {
  /** -1 (reverse) to 1 (forward). */
  thrust: number;
  /** -1 (left) to 1 (right), without turning. */
  strafe: number;
  /** -1 (left) to 1 (right). */
  turn: number;
  fire: boolean;
  /** Used by drones. The player's retro is the switch in the tuning panel. */
  retro: boolean;
  /** Whether a spin stabilizer, if fitted, may act when not turning. */
  stabilize: boolean;
}

export interface Body {
  x: number;
  y: number;
  /** Velocity relative to the nearest POI, which also carries the body along. */
  vx: number;
  vy: number;
  /** Position at the previous tick, for render interpolation. */
  px: number;
  py: number;
}

export type Faction = "pirate" | "defender";

/**
 * Something a pointer or the chart holds on to: a place, a deposit, a body, or a spot in space.
 * The handles are live, so an arrow follows what it names round its orbit; a point never moves.
 * A handle to something gone reads as nothing at all.
 */
export interface Target {
  poi?: Poi;
  deposit?: Deposit;
  body?: SolidBody;
  point?: { x: number; y: number };
}

/** Whether two targets are the same thing: one handle, or the same spot in space. */
function sameTarget(a: Target | null, b: Target | null): boolean {
  if (!a || !b) return false;
  if (a.poi && b.poi) return a.poi === b.poi;
  if (a.deposit && b.deposit) return a.deposit === b.deposit;
  if (a.body && b.body) return a.body === b.body;
  if (a.point && b.point) return a.point.x === b.point.x && a.point.y === b.point.y;
  return false;
}

/**
 * A ship's place at a station (`docs/docking-plan.md`): a pad of its interior, or a berth outside.
 * Claimed near the way in, at once or after a wait in line, then beamed in or flown in by hand,
 * clamped (docked), and beamed or flown out.
 */
export interface ShipDock {
  /** The base whose place it is, by id. */
  base: string;
  kind: "pad" | "berth";
  /** Which pad or berth, from 0: the HUD shows it from 1. -1 without one: in line, or on its way out. */
  index: number;
  /** `stay` is a trip record's stay in a dock out of view: docked, with no place of its own. */
  stage: "claimed" | "beamIn" | "clamped" | "beamOut" | "stay";
  /** When it claimed, on the clock: the line goes by it. */
  since?: number;
  /** The answer to the Ask prompt, once given, or an AI pilot's own choice: for the way in, and afresh for the way out. */
  choice?: "auto" | "hand";
  /** The beam's route in the station's axes, and how far along it the ship is. */
  route?: Point[];
  along?: number;
  /** On the beam out through the launch tube, to be fired out at its end. */
  tube?: boolean;
  /** Seconds it has sat slow over its pad, toward clamping. */
  settle?: number;
  /** Clamped: which way it faces, against the station's own turn. */
  heading?: number;
  /** Lifted off, on its way out: it holds no pad and no place in line. */
  out?: boolean;
  /** An AI ship's way in or out by hand: its route in the station's axes, the point it's flying to, and how long it has been at it. */
  hand?: { route: Point[]; leg: number; seconds: number };
  /** An AI ship's: seconds since its pilot last asked for this dock, and seconds it has only been waiting while others are in line. */
  unasked?: number;
  idle?: number;
  /** An AI ship on its place, about to leave: its pilot chooses how. */
  leaving?: boolean;
}

/** A station's interior worked out for the sim: its layout, where it sits, its walls and its places, all in the station's axes. */
export interface StationInterior {
  rooms: Room[];
  place: InteriorPlace;
  walls: Wall[];
  spots: InteriorSpots & { mouth: NonNullable<InteriorSpots["mouth"]> };
  /** The cells' middles and kinds, for drawing the floor. */
  cells: (Point & { kind: RoomKind })[];
  /** Each way out's floor through the hull, as the corners of its strip. */
  throats: Point[][];
  /** The spot off the mouth a ship comes to before going in. */
  approach: Point;
}

export interface Ship extends Body, Fitting {
  model: ShipModel;
  /** Pirates and defenders. Everyone else is null. */
  faction: Faction | null;
  /** Where the last shot to hit this ship came from, until something reads it. */
  shotFrom: { x: number; y: number } | null;
  controls: Controls;
  /** The ship whose account this one shares, or null if it keeps its own. */
  owner: Ship | null;
  /** Goes below zero when a wreck is rebuilt on credit. Earnings pay it back. */
  credits: number;
  /** All credits this ship has earned, whichever account they went to. */
  earned: number;
  /** All credits spent on repairs and rebuilds. */
  upkeep: number;
  repairTimer: number;
  /** Seconds of a cloud's nanites saved up toward mending the next point (`docs/clouds-plan.md`, step 2). Not saved. */
  mendTimer: number;
  trips: number;
  /** What it has heard of what's sold where, passed on at every dock it visits. */
  news: Report[];
  /** The base it last swapped news with on this stay in a dock, or null once it's out. */
  newsFrom: string | null;
  wrecks: number;
  damageTaken: number;
  /** What carries this ship the most: an open deposit it's inside, or a POI, or the nearest if none does. */
  frame: Poi | Deposit;
  /** How much of that POI's motion carried the ship on the last tick, from 0 to 1. */
  frameShare: number;
  /** How far the POIs turned the ship on the last tick. */
  carriedTurn: number;
  /** How far the POIs have carried the ship in all, and as of the tick before: the dust drifts with it. */
  carriedX: number;
  carriedY: number;
  prevCarriedX: number;
  prevCarriedY: number;
  /** How hard it's burning in a body's air this tick, 0 to 1, for drawing. */
  burning: number;
  unloadTimer: number;
  angle: number;
  prevAngle: number;
  spin: number;
  hull: number;
  /** Seconds until the guns fire together again, on Space: they wait on the slowest. */
  cooldown: number;
  /** Seconds until each gun mount may fire on its own, as auto-mine fires them. Not saved. */
  gunCooldowns: Map<MountId, number>;
  /**
   * Seconds left of each gun mount's reload (`docs/gun-box-plan.md`): the box it took from the bay
   * is in the gun already, but it doesn't fire until this runs out. A mount not reloading isn't in it.
   */
  reloads: Map<MountId, number>;
  /**
   * Seconds since each gun mount last fired, for lights that flash on a shot. A mount that hasn't
   * fired isn't in it. Not saved: a loaded game has no recent shots.
   */
  shotAgo: Map<MountId, number>;
  /** Which way each turret points, relative to the nose, by its gun mount. None without a turret. */
  turretAngles: Partial<Record<MountId, number>>;
  prevTurretAngles: Partial<Record<MountId, number>>;
  /** The world spot the turrets turn toward, or null to face their own way. */
  aim: { x: number; y: number } | null;
  /**
   * What the ship has picked, the main target first and the rest of the queue after it.
   * A rock that breaks hands its place to the pieces; anything that leaves the world, or goes
   * past the lock range, drops out. Targets aren't saved: a loaded game starts with none.
   */
  targets: Targetable[];
  /** Thrusters that fired on the last tick, and how hard: 0 to 1 of their full output. */
  firing: Map<ThrusterId, number>;
  /** It hit a pirate, so every pirate attacks it on sight, cargo or not. Until it dies. */
  marked: boolean;
  /** Reported for attacking traffic: defenders come for it and traffic flees it. Until it dies. */
  wanted: boolean;
  /** When a pirate last wrecked it, or null. It won't trade with pirates for a while after. */
  pirateKilledAt: number | null;
  /** The field it was nearest when that happened: a `MiningField` id. */
  pirateKilledIn: string | null;
  /**
   * The base a ship belongs to, by id: a defender guards near there and is paid from there, and
   * the player's home arrow points there. Null: the nearest, which is the tutorial pair's station
   * until the player sets an indicator, and no arrow at all once they have.
   */
  home: string | null;
  /**
   * The spawn point it keeps to, by id, when that point locks its ships' home (`docs/ai-hulls-plan.md`):
   * a fighter patrols there rather than its field. None for every other ship.
   */
  post?: string;
  /** What the destination arrow points at, or null. A live handle: it follows what it names. */
  destination: Target | null;
  /** The field the ore aboard was mined in, for the news a sale puts up. Null: not mined. */
  oreField: string | null;
  /** The rock or block its clamp is holding and flying with it, or null (`docs/clamp-tow-plan.md`). */
  tow: Rock | Block | null;
  /** Its pad or berth at a station, or place in line for one, and how far it has got with it (`docs/docking-plan.md`), or null. */
  dock: ShipDock | null;
  /** An AI ship's: the base its pilot is docking at this tick, by id, or null. Its pilot sets it afresh each tick. */
  dockFor: string | null;
  /** An AI ship's: docked with nothing to do but wait, this tick, so it gives its place up to a line (`Sim.leaveStep`). */
  dockIdle: boolean;
  /** Seconds left before it explodes, once its hull has given out: out of control meanwhile. 0 while it's whole. */
  critical: number;
  /** Fuel its thrusters have burned since it was last in a dock. */
  burned: number;
  /** All the fuel its thrusters have burned. */
  burnTotal: number;
  /** What's left in its tanks together. With fuel off nothing reads it but the tab menu. */
  fuel: number;
  /** How much of that each tank holds. A tank's own fuel leaks when the tank is damaged. */
  tankFuel: Partial<Record<MountId, number>>;
  /**
   * Out of fuel and calling for help (fuel step 4): when the call started, on the clock. Null while
   * it has fuel, or with fuel off. Many ships may call at once.
   */
  fuelCall: number | null;
  /** The ship its tank is filling from alongside, while a transfer runs (fuel step 4), or null. */
  fuelFrom: Ship | null;
  /**
   * What tumbles loose in its bays, each block in the bay it rides in (`docs/cargo-bays-plan.md`,
   * step 2): what the player scoops arrives here, until it's placed. Part of the ship's cargo. AI
   * ships that scoop get loose blocks too while in view, and pack them now and then (step 3); out
   * of view they place what they scoop at once, so theirs stays empty there.
   */
  loose: LooseBlock[];
  /**
   * An AI ship stopped to pack its loose blocks (`docs/cargo-bays-plan.md`, step 3): seconds until
   * the next one snaps into place. Absent while it isn't packing. It coasts meanwhile.
   */
  packing?: number;
  /**
   * Its drones are out (`docs/drone-bay-plan.md`): V turns it on and off. Out, every drone ready
   * in a working drone bay launches; off, every drone out flies home. Only the player's ever is.
   */
  dronesOut?: boolean;
  /**
   * Riding along on a lane hauler (`docs/lane-stops-ride-plan.md`, step 4): the player's ship only.
   * It goes where the hauler goes, drawn at its middle; it doesn't fly, fire, burn fuel or get hit,
   * and it isn't docked. Absent while it flies itself.
   */
  riding?: { hauler: Ship };
}

/**
 * Where an item sits, for moving it: a mount, a place in the bay, a loose block in a bay
 * (`Ship.loose`), or a place in the locker of the base the ship is at.
 */
export type ItemPlace = { at: "mount"; mount: MountId } | { at: "hold"; index: number } | { at: "loose"; index: number } | { at: "locker"; index: number };

/**
 * A spot on a grid to put an item: its top-left cell, and whether it's turned 90 degrees. In the
 * hold, `bay` names the bay mount it's on (the first bay without one).
 */
export interface Spot {
  x: number;
  y: number;
  turned: boolean;
  bay?: MountId;
}

/** The items of a hold that sit in one bay. */
function inBay(hold: Placed[], mount: MountId): Placed[] {
  return hold.filter((item) => item.bay === mount);
}

/** The spot a placed item sits at. */
function spotOf(placed: Placed): Spot {
  return placed.bay === undefined ? { x: placed.x, y: placed.y, turned: placed.turned } : { x: placed.x, y: placed.y, turned: placed.turned, bay: placed.bay };
}

/** Where a bought part is put: a mount, a spot in the bay, a spot in the locker where the ship is docked, or the mount of the smaller bay it swaps out. */
export type BuyInto = { at: "mount"; mount: MountId } | { at: "hold"; spot: Spot } | { at: "locker"; spot: Spot } | { at: "swap"; mount: MountId };

/**
 * What a buy would do: the mounts it takes, the spots it fills in the bay or locker, the smaller
 * bay it swaps out (and where that one goes: the locker, or the new bay), the drone bay a drone
 * goes into, or why not.
 */
type BuyPlan =
  | { where: "mount"; mounts: MountId[] }
  | { where: "hold" | "locker"; spots: Placed[] }
  | { where: "swap"; mount: MountId; oldTo: "locker" | "hold" }
  | { where: "bay"; mount: MountId }
  | { refused: string };

/** A bay bought over a smaller one: the mount it takes, and where the bay it replaces goes. */
type SwapPlan = Extract<BuyPlan, { where: "swap" }>;

/**
 * What buying a hull would do, worked out before it's done (`docs/hull-buying-plan.md`): the
 * price less the trade-in, the new hull's fit with your own parts moved onto it, and where the
 * rest goes. The old hull's own gear goes with it, as the bare hull the trade-in pays for.
 */
export interface HullPlan {
  model: ShipModel;
  /** What the new hull costs, its frame and its own gear: `hullPrice`. */
  price: number;
  /** What the old one fetches: `hullTradeIn`, its frame and its own gear still on it. */
  tradeIn: number;
  /** Price less trade-in: what you pay, or get back when it's below 0. */
  net: number;
  /** The new hull's mounts: its own gear, with your parts on top where they went. */
  fit: Partial<Record<MountId, Module>>;
  /** Your parts that move over, each from its old mount to its new one. */
  moved: { part: PartId; from: MountId; to: MountId }[];
  /** The old hull's own gear, which goes with it. */
  traded: PartId[];
  /** What goes into your locker here, at its spots. */
  locker: Placed[];
  /** The new bay's contents: your cargo, and any part the locker had no room for. */
  hold: Placed[];
  /** The parts that go in the new bay rather than on a mount or in the locker. */
  bay: PartId[];
  /** What each tank on the new hull holds: a moved tank its own, the new hull's own the old one's. */
  tankFuel: Partial<Record<MountId, number>>;
  /** Your programs the new computer has no slot for: still yours, just not loaded. */
  unloaded: PartId[];
  /** Parts with nowhere to go: only a free hull switch, which leaves them adrift beside the ship. */
  dropped: Module[];
  /** A wingman's parts with no mount on the new hull, and cargo its bays can't take: sold to the station. */
  sold: Module[];
}

export interface Rock extends Body {
  /** Still on its way in from outside the field. */
  arriving: boolean;
  /** Seconds since it was knocked out of its field, too fast to be pulled back. Older saves have none. */
  strayed?: number;
  tier: number;
  radius: number;
  hp: number;
  angle: number;
  prevAngle: number;
  spin: number;
  /** Radius multipliers around the outline. */
  shape: number[];
  /**
   * Set while the clamp or a station's catch holds it: it's in no field, nothing moves it but
   * whatever holds it, and it can't be picked (`docs/clamp-tow-plan.md`).
   */
  held?: "tow" | "catch";
  /** The base whose catch has it, while `held` is "catch". */
  catcher?: string;
  /** The ship that last let it go, if one did: whoever the refinery pays for a whole rock. */
  releasedBy?: Ship;
}

/**
 * A construction block: a square crate of parts a base makes for a project still being built,
 * and pays a carrier to take out to the site (`docs/clamp-tow-plan.md`, step 4). Not an item:
 * it never goes in a bay. Carried in a clamp, it's a body like a rock; broken, it's gone.
 */
export interface Block extends Body {
  /** Tells a block from a rock wherever the clamp can hold either. */
  block: true;
  radius: number;
  hp: number;
  angle: number;
  prevAngle: number;
  spin: number;
  /** The base that made it. */
  base: string;
  /** The project it's for, and whose catch will take it. */
  site: Project;
  /** The ship whose job it is, while it's at the pad or being carried: only that ship may clamp it. Claimed, it's set; let go of in the open, it's cleared. */
  carrier: Ship | null;
  /** Who paid the deposit: gets it back when the block is placed, whoever carries it. */
  payer: Ship | null;
  /** Set while the clamp or a project's catch holds it. */
  held?: "tow" | "catch";
  /** The project whose catch has it, while `held` is "catch". */
  catcher?: Project;
  /** The ship that last let it go, if one did: whoever places it is paid. */
  releasedBy?: Ship;
}

/** Whether a body the clamp can hold is a construction block rather than a rock. */
export function isBlock(body: Rock | Block): body is Block {
  return "block" in body;
}

/** A block waiting at a base's pad: one job, to be taken and carried out to its project. */
export interface BlockJob {
  /** The project it's for: the deposit being built, the turrets for one, or a bigger frame for the station. */
  site: Project;
  /** The ship that took the job, if one has: only it may clamp the block. */
  carrier: Ship | null;
  /** Who paid the deposit: gets it back when the block is placed. */
  payer: Ship | null;
}

/**
 * The black market's freighter. It calls at the pirate base now and then, buys the ore the
 * base hasn't sold, and sells the pirates parts and new hulls. Everything it pays comes from
 * outside, and everything it's paid leaves with it.
 */
export interface BlackMarket {
  stage: "arriving" | "berthed" | "leaving";
  /** Seconds into the current stage. */
  time: number;
  x: number;
  y: number;
  px: number;
  py: number;
  /** Which way it points, along its lane. */
  angle: number;
  /** Speed along its lane, away from the base. */
  speed: number;
  /** Whether it's burning this tick: 1 speeding up, -1 braking, 0 coasting. */
  burn: number;
  cargo: number;
  loadTimer: number;
}

export const BLACK_MARKET_LENGTH = 220;
export const BLACK_MARKET_WIDTH = 70;
/** It comes in from this far out and is gone again beyond it. */
const BLACK_MARKET_APPROACH = 6000;
const BLACK_MARKET_SPEED = 300;
const BLACK_MARKET_ACCELERATION = 60;
/** How long it stays to trade. */
const BLACK_MARKET_STAY = 60;
const BLACK_MARKET_LOAD_RATE = 10;
/** What pirates fit, in the order they buy it. */
const PIRATE_PARTS: Want[] = ["spinStabilizer", "reverse", "strafe", "retro"];

/** Radians per second for a period in seconds. Zero or less stands still, as it always has here. */
/** Burning this much faster than a body's burn speed glows as bright as it gets. */
const BURN_GLOW_SPEED = 300;

/** How far beyond a station or base things count as being there, when the layout moves it. */
const LAYOUT_NEIGHBOURHOOD = 500;

function orbitRate(period: number): number {
  return period !== 0 ? (Math.PI * 2) / period : 0;
}

/** A point of interest: it orbits on a fixed path, spins, and carries nearby objects. */
/** A storage platform out by a POI. Any ship can sell ore into it or buy ore out of it. */
export interface Deposit {
  name: "field deposit";
  /** The base that built it, by id. */
  base: string;
  /** Who it belongs to (`src/owners.ts`): the station that built it, whose account it uses. */
  owner: string;
  /** The POI it stands by, and the one whose side of that POI it keeps to. */
  at: Poi;
  toward: Poi;
  x: number;
  y: number;
  px: number;
  py: number;
  /** The ore it holds, by item: what's been sold into it and not yet bought out. */
  ore: Map<PartId, number>;
  /** Put there by the testing switch, so it goes when the switch does. */
  fromSwitch: boolean;
  /** What is fitted to its frame (`DEPOSIT_FRAME`): storage, a trade point, a turret battery. */
  parts: FramePart[];
  /** Its frame being built (`src/construction.ts`): a construction site until the last part is in. */
  build: Construction;
}

/** One gun of a battery. */
export interface Guard {
  x: number;
  y: number;
  px: number;
  py: number;
  angle: number;
  prevAngle: number;
  cooldown: number;
  /** Stands in as the ship its shots came from. It's never in the world itself. */
  gun: Ship;
}

/** A set of turrets standing on one thing, built as one project. */
export interface Battery {
  id: "stationGuards" | "depositGuards";
  /** The base that built it, by id. */
  base: string;
  /** Who it belongs to: the station it stands on, or the deposit. Its money is its owner's. */
  owner: string;
  host: Poi | Deposit;
  guns: Guard[];
  fromSwitch: boolean;
  /** The part being built, as a deposit's frame is: its turrets work once it's done. */
  build: Construction;
}

/** Anything a station builds from blocks towed to it: turrets have `guns`, a station's next frame has a `frame`, and a deposit neither. */
export type Project = Deposit | Battery | FrameSite;

/**
 * Where a thing that stands still in the world should be: the spot the designer gave it on its
 * orbit. It keeps to its rails and nothing ever pushes it. A field is its own place; a station and
 * the pirate base have a body anchored to theirs (`FrameBody`).
 */
export interface Place {
  x: number;
  y: number;
  px: number;
  py: number;
  /** Its chain of orbits. */
  orbits: Orbit[];
  /** Its own true orbit for the chart, when `orbits` can't show it. */
  rings?: OrbitRing[];
}

/** A place from the layout: where it is comes from its chain of orbits and the clock, never added up. */
export interface Poi {
  name: "field" | "station" | "pirate base";
  x: number;
  y: number;
  px: number;
  py: number;
  rotation: number;
  prevRotation: number;
  /** Size used when working out which POI is nearest. */
  reach: number;
  /** Rotation made on the current tick. */
  turn: number;
  /** Its chain of orbits. None: it stands still where it is. */
  orbits?: Orbit[];
  /** Its own true orbit for the chart, when `orbits` can't show it. */
  rings?: OrbitRing[];
  /** Within `full` of its edge it carries things fully, fading out by `none`. */
  carry: { full: number; none: number };
}

/**
 * A station's or the pirate base's body: the thing itself, drawn from its frame, anchored to its
 * place by an offset, turning with its own spin, and carrying what's near it from where it actually
 * is. What points at a station (docking, targeting, the maps, the autopilot) points here, never at
 * the place. Its `orbits` and `rings` are its place's: the rails it is anchored to.
 */
export interface FrameBody extends Poi {
  name: "station" | "pirate base";
  /** Its frame: a hull in `src/hulls.json` used by stations, or by the pirate base. */
  frame: ShipModel;
  place: Place;
  /** How far it stands from its place, in the world's frame. Zero: nothing can push a station yet. */
  offset: { x: number; y: number };
  /** What is fitted to its frame's mounts here: what it can do. */
  parts: FramePart[];
  /** Its frame being built, if it is: until then it is a construction site, and none of its parts work. */
  build?: Construction;
}

/** A spot on a body's frame, `local` in world units from its middle, turned with it: now, or a tick ago. */
export function onBody(body: Poi, local: { x: number; y: number }, previous = false): { x: number; y: number } {
  const rotation = previous ? body.prevRotation : body.rotation;
  const x = previous ? body.px : body.x;
  const y = previous ? body.py : body.y;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return { x: x + cos * local.x - sin * local.y, y: y + sin * local.x + cos * local.y };
}

/** Where a body's ships dock, as `dockOf` gives it: a dock zone's middle, or the approach to a mouth or a berth, which have no size. */
type DockSpot = { x: number; y: number; shape: "ring" | "mouth" | "berth"; size: number } & Omit<FramePartData["dock"], "shape" | "size">;
/**
 * What `dockOf` and `padOf` worked out, by the parts they were worked out for: docking asks every
 * tick, and a body's parts are a new list whenever its frame or place changes.
 */
/**
 * A ship asleep as a record within this of a dock's edge doesn't wake for a fuel call: woken
 * there, it would be in the dock the next tick (fuel step 4.5).
 */
const RECORD_DOCK_CLEAR = 200;
const DOCKS = new WeakMap<readonly FramePart[], DockSpot | null>();
const BERTHS = new WeakMap<readonly FramePart[], Berth[]>();
const PADS = new WeakMap<readonly FramePart[], Map<string, { x: number; y: number } | null>>();

/** A body's dock zone: the pirate base's, a landing site's. Null for anything without one. */
export function zoneOf(poi: Poi): DockSpot | null {
  if (!("parts" in poi)) return null;
  const body = poi as FrameBody;
  if (!working(body)) return null;
  const known = DOCKS.get(body.parts);
  if (known !== undefined) return known;
  const dock = partOn(body.parts, "dock");
  const spot = dock ? { ...partSpot(body.frame, dock), ...dock.data } : null;
  DOCKS.set(body.parts, spot);
  return spot;
}

/**
 * Where ships come to dock at a body, on its frame: off its interior's mouth, or its dock zone, or
 * off its first berth. Null for anything with none of them.
 */
export function dockOf(poi: Poi, cell = DEFAULTS.interiorCell): DockSpot | null {
  const interior = interiorOf(poi, cell);
  if (interior) return { ...interior.approach, shape: "mouth", size: 0 };
  const zone = zoneOf(poi);
  if (zone) return zone;
  const [berth] = berthsOf(poi);
  return berth ? { x: berth.x + berth.dx * BERTH_APPROACH, y: berth.y + berth.dy * BERTH_APPROACH, shape: "berth", size: 0 } : null;
}

/** A berth outside a station, in its axes: where the ship's middle goes, the way its nose points, and which way is out. */
export interface Berth {
  x: number;
  y: number;
  heading: number;
  dx: number;
  dy: number;
}

const NO_BERTHS: Berth[] = [];

/**
 * A body's berths (`docs/docking-plan.md`, step 4): one at each berth part. A ship lies along its
 * mount's facing, so out is straight off to the side, away from the body's middle. At one marked
 * `nose` it is held nose in, and out is straight back.
 */
export function berthsOf(poi: Poi): Berth[] {
  if (!("parts" in poi)) return NO_BERTHS;
  const body = poi as FrameBody;
  if (!working(body)) return NO_BERTHS;
  const known = BERTHS.get(body.parts);
  if (known) return known;
  const berths = body.parts
    .filter((part) => part.kind === "berth")
    .map((part) => {
      const at = partSpot(body.frame, part);
      const heading = ((hullMounts(body.frame).find((mount) => mount.id === part.mount)?.angle ?? 0) * Math.PI) / 180;
      // Held nose in, it backs straight out.
      if (part.data.nose) return { x: at.x, y: at.y, heading, dx: -Math.cos(heading), dy: -Math.sin(heading) };
      const side = -Math.sin(heading) * at.x + Math.cos(heading) * at.y < 0 ? -1 : 1;
      return { x: at.x, y: at.y, heading, dx: -Math.sin(heading) * side, dy: Math.cos(heading) * side };
    });
  BERTHS.set(body.parts, berths);
  return berths;
}

/** By the outline they were worked out from: a frame redrawn in the hull designer has a new one. */
const HALVES = new WeakMap<readonly unknown[], { x: number; y: number }>();

/**
 * Half a station's solid box each way in its own axes (x forward, y across), in world units:
 * the bounds of its frame's outline. The plain station's square is `STATION_HALF` both ways; a
 * landing site's slab is wide and low (`docs/landing-plan.md`, step 2).
 */
export function stationHalves(frame: ShipModel): { x: number; y: number } {
  const edge = hullEdge(frame);
  const known = HALVES.get(edge);
  if (known) return known;
  const halves =
    edge.length > 0
      ? {
          x: Math.max(...edge.map(([x]) => Math.abs(x))) * HULL_UNIT,
          y: Math.max(...edge.map(([, y]) => Math.abs(y))) * HULL_UNIT,
        }
      : { x: STATION_HALF, y: STATION_HALF };
  HALVES.set(edge, halves);
  return halves;
}

const INTERIORS = new WeakMap<readonly FramePart[], { cell: number; interior: StationInterior | null }>();
/** The layouts already warned of, so a bad one is named once. */
const WARNED_INTERIORS = new WeakSet<readonly Room[]>();

/**
 * A body's interior (`docs/docking-plan.md`), with rooms of `cell` world units where the part
 * says none. Null for anything without one, or with a layout `checkInterior` refuses (warned of
 * once): such a station has no pads.
 */
export function interiorOf(poi: Poi, cell: number): StationInterior | null {
  if (!("parts" in poi)) return null;
  const body = poi as FrameBody;
  if (!working(body)) return null;
  const known = INTERIORS.get(body.parts);
  if (known && known.cell === cell) return known.interior;
  const part = partOn(body.parts, "interior");
  let interior: StationInterior | null = null;
  if (part) {
    const place = interiorPlace(body.frame, part, cell);
    const { rooms } = part.data;
    const problems = checkInterior(rooms, place);
    const spots = interiorSpots(rooms, place);
    if (problems.length > 0 || !spots.mouth) {
      if (!WARNED_INTERIORS.has(rooms)) console.warn(`Interior of ${body.frame} left out: ${problems.join("; ")}`);
      WARNED_INTERIORS.add(rooms);
    } else {
      const { mouth } = spots;
      const out = place.cell * 1.5;
      interior = {
        rooms,
        place,
        walls: interiorWalls(rooms, place),
        throats: interiorThroats(rooms, place).flatMap((throat) => (throat.exits && throat.exit ? [[...throat.from, throat.exits[1], throat.exit, throat.exits[0]]] : [])),
        spots: { ...spots, mouth },
        cells: interiorCells(rooms, place),
        approach: { x: mouth.x + mouth.dx * out, y: mouth.y + mouth.dy * out },
      };
    }
  }
  INTERIORS.set(body.parts, { cell, interior });
  return interior;
}

/** Where an interior part's rooms sit on its frame: its cell size (`cell` where it says none), its mount, and the frame's outline. */
export function interiorPlace(frame: ShipModel, part: FramePart<"interior">, cell: number): InteriorPlace {
  const at = partSpot(frame, part);
  return { cell: part.data.cell ?? cell, x: at.x, y: at.y, outline: stationOutline(frame).outline };
}

/** What's wrong with an interior part's layout on a frame (`checkInterior`), or nothing. */
export function interiorProblems(frame: ShipModel, part: FramePart<"interior">, cell: number): string[] {
  return checkInterior(part.data.rooms, interiorPlace(frame, part, cell));
}

/** The places whose own layout was already warned of, so each is named once. */
const WARNED_PLACES = new Set<string>();

/**
 * A place's parts, with an interior of its own that `checkInterior` refuses swapped for the
 * frame's layout (`docs/docking-plan.md`, step 2): a hand-edited file can hold one the designer
 * wouldn't save. Warned of once, naming the place.
 */
export function placeInterior(frame: ShipModel, parts: FramePart[], overrides: PartOverrides | undefined, cell: number, name: string): FramePart[] {
  const at = parts.findIndex((part) => part.kind === "interior");
  if (at < 0 || !overrides?.[parts[at].mount]) return parts;
  const part = parts[at] as FramePart<"interior">;
  const problems = interiorProblems(frame, part, cell);
  if (problems.length === 0) return parts;
  const own = partOn(resolveParts(frame), "interior");
  const note = `${name}: ${JSON.stringify(part.data.rooms)}`;
  if (!WARNED_PLACES.has(note)) console.warn(`The interior of ${name} is left for its frame's: ${problems.join("; ")}`);
  WARNED_PLACES.add(note);
  const out = [...parts];
  if (own && own.mount === part.mount) out[at] = own;
  else out.splice(at, 1);
  return out;
}

/** A service ring as `ringOf` gives it, in the station's axes: its field's middle and radius, and the slot its beam ends in. */
export type ServiceRing = { x: number; y: number; size: number; slot: { x: number; y: number } };
const RINGS = new WeakMap<readonly FramePart[], ServiceRing | null>();

/**
 * An ore item on a service ring's beam (`docs/docking-plan.md`, step 3): where it is in its
 * station's axes, the station it's bound for, the ship whose purse it pays, and the price locked
 * when it left the bay. Nothing can tractor, shoot or snatch it.
 */
export interface IntakeChunk {
  item: PartId;
  base: string;
  seller: Ship;
  price: number;
  x: number;
  y: number;
}

/**
 * A body's service ring (`docs/docking-plan.md`, step 3): the field is a circle of the part's size,
 * centred that far out from its mount, away from the frame's middle. Null without an intake part.
 */
export function ringOf(poi: Poi): ServiceRing | null {
  if (!("parts" in poi)) return null;
  const body = poi as FrameBody;
  if (!working(body)) return null;
  const known = RINGS.get(body.parts);
  if (known !== undefined) return known;
  const part = partOn(body.parts, "intake");
  let ring: ServiceRing | null = null;
  if (part) {
    const slot = partSpot(body.frame, part);
    const out = Math.hypot(slot.x, slot.y);
    // A slot at the very middle points the field forward.
    const dx = out > 1e-9 ? slot.x / out : 1;
    const dy = out > 1e-9 ? slot.y / out : 0;
    const { size } = part.data;
    ring = { x: slot.x + dx * size, y: slot.y + dy * size, size, slot };
  }
  RINGS.set(body.parts, ring);
  return ring;
}

/** Where a pad or berth sits on a body's frame, from its middle: the first mount of that type. Null without one. */
export function padOf(poi: Poi, type: "refinery pad" | "block pad" | "berth"): { x: number; y: number } | null {
  if (!("parts" in poi)) return null;
  const body = poi as FrameBody;
  let pads = PADS.get(body.parts);
  if (!pads) PADS.set(body.parts, (pads = new Map()));
  if (!pads.has(type)) pads.set(type, frameMountSpot(body.frame, type));
  return pads.get(type)!;
}

/** What fits a frame, by kind: whether something has a part. */
/** Something with parts that may still be under construction. */
type PartHolder = { parts: readonly FramePart[]; build?: Construction };

/** Whether its parts work: it isn't a construction site. A site exists and is owned, but can't dock, store or trade. */
export function working(holder: PartHolder): boolean {
  return !holder.build || isBuilt(holder.build);
}

export function hasPart(holder: PartHolder, kind: FramePartKind): boolean {
  return working(holder) && partOn(holder.parts, kind) !== undefined;
}

/** Whether something's trade point buys, or sells, an item: by its id or its type. Nothing without a trade point. */
export function trades(holder: PartHolder, way: "buys" | "sells", item: string): boolean {
  if (!working(holder)) return false;
  const trade = partOn(holder.parts, "trade");
  return !!trade && tradeNames(trade.data[way], item);
}

/** A station's shop lists, or empty ones when it has no shop: it sells nothing, not even programs. */
export function shopData(holder: { parts: readonly FramePart[] }): FramePartData["shop"] {
  return partOn(holder.parts, "shop")?.data ?? { unlocked: [], wanted: [], programs: [], hulls: [], items: [] };
}

/** The frames a station, the pirate base and a field deposit are drawn from when their spec names none. */
export const STATION_FRAME = "station";
export const PIRATE_BASE_FRAME = "pirateBase";
/** The pirate base as an owner (`src/owners.ts`): the pirates' own entity. */
export const PIRATE_BASE_ID = "pirate base";
/** A base's deposit as an owner. */
export function depositId(base: string): string {
  return `${base}/deposit`;
}
/** A battery as an owner. */
function batteryId(battery: Pick<Battery, "id" | "base">): string {
  return `${battery.base}/${battery.id}`;
}

/** Everything in a world that has an owner, as saved or as it is: the loop check reads these. */
function ownedIn(bases: { id: string }[], deposits: Pick<Deposit, "base" | "owner">[], batteries: Pick<Battery, "id" | "base" | "owner">[]): Owned[] {
  return [
    ...bases.map((base): Owned => ({ id: base.id, owner: "stations", account: { credits: 0 } })),
    { id: PIRATE_BASE_ID, owner: "pirates", account: { credits: 0 } },
    ...deposits.map((deposit): Owned => ({ id: depositId(deposit.base), owner: deposit.owner ?? deposit.base, account: "owner" })),
    ...batteries.map((battery): Owned => ({ id: batteryId(battery), owner: battery.owner ?? battery.base, account: "owner" })),
  ];
}
export const DEPOSIT_FRAME = "deposit";

/**
 * The pirate base: where pirates dock, sell and buy, and the black market calls. Where it is
 * comes from the layout each time; what it holds (ore, money, pirates) is the world's, and saved.
 */
export interface PirateBaseSpec {
  name: string;
  /** Its frame, by hull name. Without one, `PIRATE_BASE_FRAME`. */
  frame?: ShipModel;
  rotationPeriod: number;
  /** Its spin at clock 0, in radians. */
  spinPhase?: number;
  orbits: Orbit[];
  /** Its own true orbit for the chart: the first's `center` is what it goes round. */
  rings?: OrbitRing[];
  carryFull: number;
  carryNone: number;
  /** How ships treat it (`docs/navigation-plan.md`). Without one, through. */
  nav?: NavSetting;
  /** Its chain in the world tree, to price charts of it (`src/charts.ts`). Without one, no station sells it. */
  chartTree?: ChartStep[];
  /** False when no station sells charts of it. A pirate base is sold only when this says true. */
  chartSold?: boolean;
}

/**
 * A field: rocks and nothing else. Not saved: the designer (or the plain home, home.ts) hands
 * them over each time, and the rocks in them are saved like any other.
 */
export interface FieldSpec {
  id: string;
  name: string;
  radius: number;
  rocks: number;
  rockDrift: number;
  rockInflow: number;
  /** Carries fully within `carryFull` of its edge, fading out by `carryNone`. Infinity: everywhere. */
  carryFull: number;
  carryNone: number;
  rotationPeriod: number;
  /** Its spin at clock 0, in radians. */
  spinPhase?: number;
  orbits: Orbit[];
  /** Its own true orbit for the chart. */
  rings?: OrbitRing[];
  /** Items its rocks drop as well as plain ore: each is rolled once per ore roll. Without any, nothing extra. */
  drops?: FieldDrop[];
  /** How ships treat it (`docs/navigation-plan.md`). Without one, through. */
  nav?: NavSetting;
  /** Its chain in the world tree, to price charts of it (`src/charts.ts`). Without one, no station sells it. */
  chartTree?: ChartStep[];
  /** False when no station sells charts of it. Without one, they do. */
  chartSold?: boolean;
}

/** An item a field's rocks drop, and the chance of it on each roll. */
export interface FieldDrop {
  item: string;
  chance: number;
}

/** A field anyone can mine, as a pilot sees it. */
export interface MiningField {
  id: string;
  poi: Poi;
  radius: number;
  /** How many rocks it holds when full. */
  full: number;
}

/**
 * A station: where it is comes from the layout each time; what it holds is its own and is
 * saved (see `Base`). Anything it leaves out is the tuning's default for a station.
 */
export interface StationSpec {
  id: string;
  name: string;
  /** Its frame, by hull name. Without one, `STATION_FRAME`. */
  frame?: ShipModel;
  /** The frame it grows into by itself (`docs/station-arm-plan.md`). Without one, it stays as it is. */
  growsTo?: ShipModel;
  rotationPeriod: number;
  /** Its spin at clock 0, in radians. */
  spinPhase?: number;
  orbits: Orbit[];
  /** Its own true orbit for the chart. */
  rings?: OrbitRing[];
  carryFull: number;
  carryNone: number;
  /** The field it sits by, by id: its haulers come and go on the far side from it, and its traffic works it. Without one, the nearest. */
  field?: string;
  /** How ships treat it (`docs/navigation-plan.md`). Without one, through. */
  nav?: NavSetting;
  /**
   * The body it stands on, by name (`docs/landing-plan.md`): set on its surface, its up away from
   * the body's centre, riding with it. Lane haulers fly down to it nose up against the pull.
   */
  ground?: string;
  /**
   * What this place has on its frame's mounts that differs from the frame's own, by mount id
   * (`src/frameParts.ts`): the shop's lists and starting items, its storage, its turrets, whether it
   * has a shipyard, builds projects or is on the radio. Without any, the frame's parts as they come.
   */
  parts?: PartOverrides;
  /** Its chain in the world tree (`src/charts.ts`): what it is priced from, and what it sells charts from. Without one, it sells none. */
  chartTree?: ChartStep[];
  /** How far round it it knows what is there, to sell charts of (`docs/uncharted-plan.md`, step 2). */
  chartBubble?: number;
  /** False when no station sells charts of it. Without one, they do. */
  chartSold?: boolean;
}

/**
 * A trade lane, as the layout gives it (`docs/lanes-prices-plan.md`, `docs/lane-stops-ride-plan.md`):
 * its stops, stations by base id, gone round in order and from the last back to the first, and how
 * many haulers go round them on their own account. Two stops is a back and forth.
 */
export interface LaneSpec {
  id: string;
  stops: string[];
  haulers: number;
}

/** Whether a lane can run: at least two stops, none twice, and every one a station `has` knows. */
export function laneRuns(stops: readonly string[], has: (id: string) => boolean): boolean {
  return stops.length >= 2 && new Set(stops).size === stops.length && stops.every(has);
}

/** The player's locker at a base: a grid as wide as the tuning says, with as many rows as are rented. */
export interface Locker {
  rows: number;
  items: Placed[];
}


/**
 * One piece of news: a base sells an item at a price, as seen at a moment on the clock. It
 * travels with ships from dock to dock and is dropped once it's too old to trust.
 */
export interface Report {
  base: string;
  item: PartId;
  price: number;
  seen: number;
  /** The field ore news names, when this is news of ore rather than of a price. */
  field?: string;
  /**
   * A goods price a board posted (`docs/lanes-prices-plan.md`, step 4): what the base buys one at,
   * next to `price`, what it sells one at. 0: it doesn't buy it. Absent: not a goods price.
   */
  buys?: number;
}

/** Whether a report is a goods price a board posted, rather than word of a module or of ore. */
export function isGoodsReport(report: Report): boolean {
  return report.buys !== undefined;
}

/**
 * A trade a traffic miner has chosen (`docs/lanes-prices-plan.md`, step 4): where it buys, the
 * station it sells at, what, how many it means to buy, and the prices it expects from what it knew.
 * `rate` is the credits a second it comes to, trip and all.
 */
export interface TradePlan {
  source: Deposit | "pirate base" | Base;
  to: Base;
  item: PartId;
  count: number;
  buy: number;
  sell: number;
  rate: number;
}

/** What makes two reports the same line: the base, the item, and for ore news the field. */
function newsKey(report: Report): string {
  return `${report.base} ${report.item} ${report.field ?? ""}`;
}

/**
 * A station with a dock, and everything that's its own: money, a store of ore and parts, a
 * shop that sells from that store, and a hauler that trades with it. Every base is a full
 * starter base, and every one comes from the layout.
 */
export interface Base {
  id: string;
  spec: StationSpec;
  /** The station itself: drawn from its frame, anchored to its place, docked at. */
  body: FrameBody;
  /** Who it belongs to: every station is the stations' (`src/owners.ts`). */
  owner: Agent;
  account: Account;
  /** Ore it holds, by item: what miners sold it, for its factory or a lane hauler. */
  ore: Map<PartId, number>;
  /**
   * Service it has charged out that hasn't added up to a whole part yet, by part: a hull point's
   * worth of a repair is a fraction of a carbon fibre, so the fraction waits here until it is a
   * part. The parts themselves are counted in `stock`, like every other item.
   */
  partCarry: Map<PartId, number>;
  /** Whole modules and parts in its store, ready to sell or use: what ships sold it, and the parts its services use. */
  stock: Map<PartId, number>;
  /** Its ships lost, waiting for it to rebuild them, each with its own account (`LostShip`). */
  lostTraffic: LostShip[];
  /**
   * The drone's blueprint, if it holds it. A module's, a program's and a hull's blueprint is an
   * item in its storage instead (`blueprint:<id>`, see `holdsBlueprint`).
   */
  blueprints: Set<BlueprintId>;
  /** The modules, programs and hulls (`hull:<model>`) it would buy the blueprint for. */
  wanted: Set<WantedId>;
  /** Credits paid toward blueprints it doesn't have yet. */
  blueprintPaid: Map<BlueprintId, number>;
  /** Paid in full, waiting for a lane hauler to bring them. Projects wait here while built. */
  blueprintsOrdered: Set<BlueprintId>;
  /** The news board in its dock: what ships have told it, and what it tells them. */
  board: Report[];
  /** A whole rock its refinery is working through, or null. One at a time (`docs/clamp-tow-plan.md`). */
  refining: Refining | null;
  /** Blocks waiting at its pad, each one job to carry out to a project. */
  blocks: BlockJob[];
  /** The work of each factory part it has, by the part's mount: see `src/factories.ts`. */
  factories: Factory[];
  /**
   * Traffic miners that moved here for good, and away from here, because a station ran short
   * (`Sim.moveHome`): for the dev card.
   */
  moved: { in: number; out: number };
  /** Seconds each item an expansion would cure has been short, in a row (`docs/station-growth-plan.md`). */
  shortFor: Map<PartId, number>;
  /** The expansion being built onto it, one at a time, or null. */
  expansion: Growing | null;
  /** The parts it has gained, by mount, on top of its layout's. */
  grown: PartOverrides;
  /** The frame it has grown to, over its layout's, or null (`docs/station-arm-plan.md`). */
  size: ShipModel | null;
  /** The frame being built beside it from blocks, or null. */
  growingTo: FrameSite | null;
  /** Seconds in a row it has been short of what makes it start on that frame. */
  sizeShort: number;
}

/**
 * Who changed a station's stock, for the stock watch: a ship (the player, traffic, a lane hauler's),
 * an account that paid (a ship's or a station's own), a word for the station's own work ("factory",
 * "refinery", "blocks", "construction", "start"), or null where it isn't known.
 */
export type StockWho = Ship | { credits: number } | string | null;

/**
 * A whole rock a station's refinery is working through, once the catch has brought it in. It
 * pays out one ore at a time, to whoever let the rock go.
 */
export interface Refining {
  /** Ore still to come out of it, and how much the whole rock held at the start. */
  left: number;
  total: number;
  /** How far out it's drawn now: the rock's radius, by the square root of the share left. */
  radius: number;
  /** Its tier and outline, so it looks like the rock that was let go. */
  tier: number;
  shape: number[];
  angle: number;
  /** Seconds until the next ore comes out. */
  timer: number;
  /** Paid as the ore comes out: whoever let the rock go. */
  owner: Ship | null;
}

/** What a station ran short of, that made a miner move away (`Sim.moveHome`). */
export type ShortOf = "fuel" | "ammo";

/**
 * A ship lost and waiting for its station to rebuild it (`docs/starter-system-plan.md`, step 7): its
 * hull, whether it was a defender, and its credits, which the rebuild comes off, into debt if need be.
 * Saves from before step 7 hold a bare hull name, read as a traffic ship with no credits.
 */
export interface LostShip {
  model: ShipModel;
  credits: number;
  defender?: boolean;
  /** The spawn point it keeps to, if any: a rebuilt defender patrols it again (`docs/starter-system-plan.md`, step 11). */
  post?: string;
  /** The field it worked, if it kept to one: the rebuilt miner goes back to it. */
  field?: string;
}

/** A lost ship as saved, old or new. */
function lostShip(saved: LostShip | ShipModel): LostShip {
  return typeof saved === "string" ? { model: saved, credits: 0 } : saved;
}

/** What a shop cell and a refused buy say to a ship below zero (`docs/starter-system-plan.md`, step 8). */
export const IN_DEBT = "In debt: the shop sells nothing until it's paid off";

/** What a base holds, as saved. */
type BaseState = Pick<
  Base,
  | "id"
  | "account"
  | "ore"
  | "partCarry"
  | "stock"
  | "lostTraffic"
  | "blueprints"
  | "wanted"
  | "blueprintPaid"
  | "blueprintsOrdered"
  | "board"
  | "refining"
  | "blocks"
  | "factories"
  | "moved"
  | "shortFor"
  | "expansion"
  | "grown"
  | "size"
  | "growingTo"
  | "sizeShort"
>;

/**
 * A field nobody is near: its rocks kept as they were, in the field's own turning frame,
 * and nothing about them worked out until someone comes near again.
 */
export interface SleepingField {
  id: string;
  /** When it fell asleep, on the clock. */
  since: number;
  /** Positions, velocities and angles relative to the field's centre and turn. */
  rocks: Rock[];
  /**
   * Set while nobody has ever been near it: there are no rocks yet, only this seed to lay
   * them from, full, the first time anything needs them (see `freshen`). A world of a
   * thousand fields holds a thousand numbers, not a hundred thousand rocks.
   */
  fresh?: number;
}

/**
 * A traffic ship far from the camera: not flown, just its next stop and when it gets
 * there. At each stop its pilot decides what's next, exactly as a flown one would.
 */
export interface TripRecord {
  /**
   * Working a field, selling at a dock, buying a load, (a pirate or defender) going home, towing a
   * whole rock, carrying a block, or (a lane hauler) on its lane: to an end, or docked at one.
   */
  goal: "field" | "dock" | "trade" | "home" | "tow" | "block" | "lane";
  /** The field's id, the base's id, "pirate base", or a deposit's index. */
  target: string;
  /** On the way, or (for a field) mining it, or keeping watch over it, or (a lane hauler) docked at its end, until `arrive`. */
  stage: "travel" | "mining" | "docked";
  depart: number;
  arrive: number;
  /** The route's corners in the world as it set out. Mining: just its spot, from the field's centre. */
  path: { x: number; y: number }[];
  /** Where the target was due to be on arrival, when it set out. */
  aim: { x: number; y: number };
  /** A tow or block record is carrying this; without it, it's on its way to fetch one. The body itself is in the ship's clamp (`ship.tow`). */
  hauling?: "rock" | "block";
  /** The project a block record is carrying one to, so its site is found after a load. */
  site?: Project;
  /**
   * Set once this leg has counted itself low on fuel and its rules were asked again mid-leg
   * (`Sim.weighsFuelMidLeg`): a leg they keep it on isn't weighed again.
   */
  weighed?: true;
}

/**
 * The legs a traffic record's mind sets out of view (`Sim.recordLeg`), one per action that has an
 * out-of-view form, and "hold" for when nothing its rules offer is possible.
 */
export type RecordLeg = "waitForAmmo" | "waitForHull" | "repair" | "tow" | "deliverParts" | "trade" | "haul" | "mine" | "hold";

interface ExtraField {
  spec: FieldSpec;
  poi: Poi;
  /** Counts down to the next big rock drifting in. */
  inflowTimer: number;
}

/** What touching a body's ground does: nothing, a bounce that hurts like a rock's, or the end. */
export type Surface = "none" | "damage" | "death";

/** One ellipse in a body's motion (a circle unless it has an eccentricity): its size, seconds per lap, where it is at clock 0, and which way it counts. */
export interface Orbit {
  /** The semi-major axis: the radius, for a circle. */
  radius: number;
  period: number;
  /** The mean longitude at clock 0: for a circle, the angle it's at. */
  phase: number;
  sign: 1 | -1;
  /** 0 (the default) is a circle. See kepler.ts. */
  eccentricity?: number;
  /** Direction from the parent to the closest point, in radians. Default 0. */
  periapsis?: number;
}

/**
 * A star, planet, moon or asteroid from the system designer. Its place relative to the
 * game's centre is the sum of its orbits. Not saved: the designer hands them over each time.
 */
export interface SolidBody {
  name: string;
  kind: string;
  radius: number;
  surface: Surface;
  /** Pull starts at `pullStart` from the centre, grows evenly to `pullAccel` at `pullFull`, and holds from there down. */
  pullStart: number;
  pullFull: number;
  pullAccel: number;
  /** In the air, out to `atmosphere` from the centre, faster than `burnSpeed` against the ground burns. */
  atmosphere: number;
  burnSpeed: number;
  spinPeriod: number;
  /** Its spin at clock 0, in radians. */
  spinPhase?: number;
  orbits: Orbit[];
  /** Its own true orbit for the chart, when `orbits` can't show it. */
  rings?: OrbitRing[];
  /** Its chain in the world tree, to price charts of it (`src/charts.ts`). Without one, no station sells it. */
  chartTree?: ChartStep[];
  /** False when no station sells charts of it. Without one, they do. */
  chartSold?: boolean;
  /** The sky over it and all that goes round it (`docs/skies-plan.md`). Only the drawing reads it. */
  sky?: BodySky;
}

/** Routes keep this far from a body's centre: clear of its pull and air, or just its ground. */
export function keepOutRadius(body: SolidBody): number {
  const reach = Math.max(body.radius, body.atmosphere, body.pullAccel > 0 ? body.pullStart : 0);
  // A margin, as a ship at full speed cuts each corner a little.
  return reach * 1.05 + 200;
}

/** How close the straight line from `a` to `b` comes to the origin. */
function closestApproach(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSq));
  return Math.hypot(a.x + dx * t, a.y + dy * t);
}

/** A body's pull, in units/s², at a distance from its centre. */
export function pullAt(body: SolidBody, distance: number): number {
  const { pullStart, pullFull, pullAccel } = body;
  if (pullAccel <= 0 || distance >= pullStart) return 0;
  if (distance <= pullFull || pullStart <= pullFull) return pullAccel;
  return (pullAccel * (pullStart - distance)) / (pullStart - pullFull);
}

/** Where a body is at a time on the clock, and how fast it's going. */
export function bodyAt(body: SolidBody, time: number): { x: number; y: number; vx: number; vy: number } {
  return orbitsAt(body.orbits, time);
}

/** An invisible point other things orbit, from the designer. It's found when its size comes on screen. */
export interface AnchorSpec {
  id: string;
  name: string;
  /** How far out it reaches. Zero is fine: a point is found the moment it's on screen. */
  radius: number;
  orbits: Orbit[];
  /** Its own true orbit for the chart, when `orbits` can't show it. */
  rings?: OrbitRing[];
}

/**
 * A cloud from the designer: a soft place with a shape, a look, and from step 2 an effect or two,
 * which nothing collides with. Where it is and what it does at a point come from `src/clouds.ts`.
 */
export interface CloudSpec {
  id: string;
  name: string;
  /** What it looks like, each look on its own layer and in its own order. Only seen: effects ignore them. */
  looks: CloudLookSpec[];
  /** The ellipse's full width and height. */
  width: number;
  height: number;
  /** The hole's edge and the fade, as shares of the distance to the cloud's edge. */
  ringInner: number;
  falloff: number;
  /** How much of the way round it covers, in degrees: 360 is all of it, less is a wall with a gap. */
  arc: number;
  /** How strongly its effects work where its strength is 1, 0 to 1. */
  density: number;
  /** Dampening and nanites, each with its own strength. They stack. */
  effects: CloudEffect[];
  /** Half its longer side: what culling measures. */
  radius: number;
  spinPeriod: number;
  /** Its turn at time 0, in radians. */
  spinPhase: number;
  orbits: Orbit[];
  /** How ships treat it (`docs/navigation-plan.md`). Without one, through. */
  nav?: NavSetting;
  /** Its chain in the world tree, to price charts of it (`src/charts.ts`). Without one, no station sells it. */
  chartTree?: ChartStep[];
  /** False when no station sells charts of it. Without one, they do. */
  chartSold?: boolean;
}

/** One true orbit for the chart: the chain to what it goes round, and how far out. A thing's own chain loses it when the thing is an ancestor of the frame's centre. */
export interface OrbitRing {
  center: Orbit[];
  radius: number;
  /** 0 (the default) is a circle round `center`; otherwise an ellipse with `center` at a focus. */
  eccentricity?: number;
  /** Direction from `center` to the closest point, in radians. */
  periapsis?: number;
}

/**
 * A spawn point from the world designer (`docs/ai-hulls-plan.md`): when a new game starts it makes
 * `ships` ships from a template, on a side, around where its orbits put it.
 */
export interface SpawnPointSpec {
  id: string;
  name: string;
  /** The template, by id (`src/templates.ts`). One that isn't there makes nothing. */
  template: string;
  ships: number;
  /** For fighters: none keeps the template role's own side. */
  faction: "none" | "pirate" | "defender";
  /** Its ships keep to it: a fighter patrols it, a cargo ship or drone keeps the base and field nearest it. */
  homeLocked: boolean;
  /** How far out its ships spread and patrol. */
  radius: number;
  orbits: Orbit[];
}

/** A new game's start for one ship, from the system designer. */
export interface Spawn {
  ship: ShipModel;
  orbits: Orbit[];
}

/** Where a chain of orbits puts something at a time on the clock, and how fast it's going. */
export function orbitsAt(orbits: Orbit[], time: number): { x: number; y: number; vx: number; vy: number } {
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  for (const { radius, period, phase, sign, eccentricity = 0, periapsis = 0 } of orbits) {
    const at = orbitState({ radius, eccentricity, periapsis, phase, period }, time);
    x += sign * at.x;
    y += sign * at.y;
    vx += sign * at.vx;
    vy += sign * at.vy;
  }
  return { x, y, vx, vy };
}

export interface PoiReading {
  /** Direction from the ship to the marker's target. */
  dx: number;
  dy: number;
  /** How far until the POI comes into view. Zero when it's in view. */
  distance: number;
  /** Positive when the distance is shrinking. */
  closing: number;
}

/**
 * What a target looks like when measuring how far it is outside the view: a circle round it, or
 * a station's box, which is its solid part and its dock together along the station's own x axis.
 */
interface Outline {
  x: number;
  y: number;
  /** How far it sticks out all round. Zero for a box, which `box` measures instead. */
  radius: number;
  /** Its own turn, which a box is measured in. */
  rotation: number;
  box?: { center: number; halfLength: number; halfWidth: number };
}

/** One arrow for something off screen: which slot it is, what it says, and what it points at. */
export interface Pointer {
  slot: "home" | "destination";
  /** What the arrow says: `home`, or the kind of what the destination holds. */
  label: string;
  /** What it points at, for the tooltip: the place's own name, or null for a spot in space. */
  name: string | null;
  reading: PoiReading;
}

/**
 * A laser's beam, lit this tick (`docs/laser-plan.md`): from its muzzle to where it stops, with
 * where its ship was, so the renderer can carry it along with the ship between ticks.
 */
export interface Beam {
  from: Ship;
  mount: MountId;
  x: number;
  y: number;
  ex: number;
  ey: number;
  shipX: number;
  shipY: number;
  /** It stopped on something, rather than running out at its reach. */
  hit: boolean;
}

export interface Shot extends Body {
  life: number;
  /** Fired by gun 2, so it may be a precision hit. */
  precise: boolean;
  /** Who fired it. Its own shots can't hit it. */
  from: Ship;
  /** From a turret: it only hits pirates and rocks, and clears the station. */
  guard?: boolean;
}

/**
 * A loose item: a piece of ore, a part or a module adrift in space. Ore is what the tractor pulls
 * and any ship takes by touching it; a part or a module is picked up only by flying through it.
 */
export interface Loose extends Body {
  item: PartId;
  /** A module's wear. Nothing else wears. */
  wear: number;
  /** How many items are here: 1 for nearly everything, more for a flung piece of ore. */
  count: number;
  /** Ore only: which rock look it wears. */
  kind: number;
  /** Whose shot broke it loose, if anyone's. */
  from?: Ship | null;
  /** The ship whose tractor beam has caught it, if any. Only that ship pulls it in. */
  caughtBy?: Ship | null;
  /**
   * Seconds the player's tractor has held it at the mouth of a clogged bay (`docs/cargo-bays-plan.md`,
   * step 2): it tries the entry each tick, and is let go at `tuning.entryWait`. None while it isn't held.
   */
  mouth?: number;
  /** Seconds left before the player's tractor will take it again, after letting it go at the mouth. */
  spurned?: number;
  /** When a bay drone last threw it at its ship, on the clock: no drone catches it again for `droneThrowSeconds`. */
  thrownAt?: number;
}

/** A piece of loose ore: what the tractor pulls and any ship takes by touching it. */
export type Ore = Loose;
/** A part or a module adrift: picked up only by flying through it. */
export type Loot = Loose;

/** A frame's outline as last worked out, with the drawn points it came from: the hull designer changes them in place. */
const OUTLINES = new WeakMap<readonly unknown[], { from: number[]; outline: Loop; reach: number }>();
const SQUARE_OUTLINE: Loop = [
  { x: -STATION_HALF, y: -STATION_HALF },
  { x: STATION_HALF, y: -STATION_HALF },
  { x: STATION_HALF, y: STATION_HALF },
  { x: -STATION_HALF, y: STATION_HALF },
];

/**
 * A station's solid shape in its own axes (x forward, y across), in world units: its frame's drawn
 * outline (`docs/free-shape-stations-plan.md`), or the plain `STATION_HALF` square for a frame
 * with none. `reach` is how far it reaches from the middle at most.
 */
export function stationOutline(frame: ShipModel): { outline: Loop; reach: number } {
  const edge = hullEdge(frame);
  const known = OUTLINES.get(edge);
  // Asked for every ship and shot near every station each tick: checked against the points
  // without making anything.
  if (known && known.from.length === edge.length * 2 && edge.every(([x, y], i) => known.from[i * 2] === x && known.from[i * 2 + 1] === y)) return known;
  const from = edge.flat();
  const outline = edge.length >= 3 ? edge.map(([x, y]) => ({ x: x * HULL_UNIT, y: y * HULL_UNIT })) : SQUARE_OUTLINE;
  const shape = { from, outline, reach: outlineReach(outline) };
  OUTLINES.set(edge, shape);
  return shape;
}

/** Something a ship can pick as a target: a rock, a ship, a station, or something loose in space. */
export type Targetable = Rock | Loose | Ship | Base;

/** Whether a target is a rock: not a ship, a station, or something loose. */
export function isRock(target: Targetable): target is Rock {
  return !("model" in target) && !("spec" in target) && !("item" in target);
}

/** How a targetable thing reads: where it is this tick and last, how big, and how it moves. */
export interface TargetSpot extends Body {
  radius: number;
}

/**
 * Where a target is, how big it reads and how it moves. A station's body is its POI, so its
 * velocity is the POI's own; nothing else is carried differently from the ship here.
 */
export function targetSpot(target: Targetable): TargetSpot {
  if ("spec" in target) {
    const poi = target.body;
    return { x: poi.x, y: poi.y, px: poi.px, py: poi.py, vx: (poi.x - poi.px) / TICK, vy: (poi.y - poi.py) / TICK, radius: stationOutline(poi.frame).reach };
  }
  if ("model" in target) return { x: target.x, y: target.y, px: target.px, py: target.py, vx: target.vx, vy: target.vy, radius: SHIP_RADIUS };
  if ("item" in target) return { x: target.x, y: target.y, px: target.px, py: target.py, vx: target.vx, vy: target.vy, radius: 6 };
  return { x: target.x, y: target.y, px: target.px, py: target.py, vx: target.vx, vy: target.vy, radius: target.radius };
}

/** What a box pick catches, from the Targeting program's tweak. */
export type BoxPicks = "rocks" | "ships" | "everything";

/**
 * How the next main target is chosen when the main one goes, from Targeting's "Next main
 * target" tweak: the next in the queue, the closest, the one most in front, or the one that
 * comes closest soonest.
 */
export type MainPick = "picked" | "nearest" | "front" | "collide";

/** What the Auto targeting program picks, from its "Picks" tweak. */
export type AutoTargetPicks = "rocks" | "ore" | "ships";

/** What Face target turns to, from its "Faces" tweak: the main target or the nearest picked. */
export type FacePick = "main" | "closest";

/**
 * How far Auto targeting reaches, by its "Max range" tweak. `null` is the lock range: every
 * pick is measured against the lock range anyway, so a longer one can never take.
 */
const AUTO_TARGET_RANGES: Record<string, number | null> = { lock: null, "1000": 1000, "600": 600, "300": 300 };

/** Seconds between an Auto targeting search: it looks over everything, so not every tick. */
const AUTO_TARGET_SECONDS = 1;

/** A thing's motion where it is now, in the shape the Relative lines sums want. */
function motionOf(target: Targetable): Motion {
  const spot = targetSpot(target);
  return { x: spot.x, y: spot.y, vx: spot.vx, vy: spot.vy, radius: spot.radius };
}

/** How far off a ship's nose a thing is, from 0 (dead ahead) to `Math.PI` (dead astern). */
function offNose(ship: Ship, target: Targetable): number {
  const spot = targetSpot(target);
  const off = Math.atan2(spot.y - ship.y, spot.x - ship.x) - ship.angle;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
}

/**
 * An escape pod's flight (`docs/starter-system-plan.md`, steps 9 and 10). It first drifts clear of
 * the wreck at `vx, vy`, the push dying away, until `depart`; then it flies itself to a dock, a
 * real flight at `accel` (at least a racer's), with `vx, vy` its speed.
 */
export interface PodFlight {
  launched: number;
  vx: number;
  vy: number;
  /** Where the dock was last tick, to know how fast it's moving. */
  aim: { x: number; y: number };
  depart: number;
  /** Whether it has set out for the dock: the drift is over. */
  flying: boolean;
  /** Its push and its brake, a speed change a second. */
  accel: number;
  /** Where the pod is now, and was last tick. */
  x: number;
  y: number;
  px: number;
  py: number;
}

/**
 * A lost NPC's pod, flying to its home station (`docs/starter-system-plan.md`, step 10): the rebuild
 * waits for it there. It isn't shot at and carries nothing but who was aboard.
 */
export interface NpcPod extends PodFlight {
  /** The station it's making for: the ship's home, where it's rebuilt. */
  base: string;
  /** The ship to rebuild once it's in, or null for a lane hauler, which its lane replaces. */
  lost: LostShip | null;
  /** A lane hauler's lane, waiting on this pod to be in before it counts down to a new hauler. */
  lane?: string;
  /** Out of view, a trip record: from where it left view, at `start`, in at `arrive` by the clock. */
  record?: { fromX: number; fromY: number; start: number; arrive: number };
}

/**
 * The player's ship is gone: its pod flies itself to the nearest shipyard, then the player
 * picks a bare hull or a rebuild of what they had, which takes a while.
 */
export interface Down extends PodFlight {
  stage: "pod" | "choosing" | "rebuilding";
  /** The base with the shipyard the pod is making for. */
  base: string;
  /** The ship as it was fitted when it went critical, for a rebuild. */
  lost: Partial<Record<MountId, PartId>>;
  /** Whether the ship has gone up yet. Until then it's still out there, tumbling. */
  exploded: boolean;
  /** When a rebuild will be ready. */
  readyAt: number;
  /** Whether it died marked or wanted: the new ship starts with a clean name, and the station says so. */
  cleared: boolean;
}

export type SimEvent =
  | { type: "shot"; x: number; y: number }
  | { type: "hit"; x: number; y: number }
  | { type: "break"; x: number; y: number; radius: number }
  | { type: "pickup"; x: number; y: number; kind: number }
  | { type: "sale"; x: number; y: number }
  /** A refinery paid out an ore of a whole rock: shown as the credits it was worth, where it was paid. */
  | { type: "payout"; x: number; y: number; amount: number }
  /** Space pressed with no rounds for any gun: a dry click, at most at the gun's own rate. The player's only. */
  | { type: "dry"; x: number; y: number }
  /** The player's last round went: "Out of ammo" floats up from the ship, once. */
  | { type: "outOfAmmo"; x: number; y: number }
  /** A gun of the player's took a box from the bay and is reloading (`docs/gun-box-plan.md`). */
  | { type: "reload"; x: number; y: number }
  /** A word about the player's loose cargo over the ship: the entry clogged, or no spot for a block (`docs/cargo-bays-plan.md`, step 2). */
  | { type: "bayNote"; x: number; y: number; text: string }
  | { type: "impact"; x: number; y: number; damage: number; player: boolean }
  /** A micro asteroid hit a ship at (x, y), the spot on its hull (`docs/cloud-hazards-plan.md`, step 1). */
  | { type: "grit"; x: number; y: number; damage: number; player: boolean }
  /**
   * A cold gun misfired at its muzzle (`docs/cloud-hazards-plan.md`, step 2): no shot and no round,
   * a puff of frost instead.
   */
  | { type: "misfire"; x: number; y: number }
  /** A shot started a fire in flammable cloud at (x, y) (`docs/cloud-hazards-plan.md`, step 3). */
  | { type: "ignite"; x: number; y: number; player: boolean }
  | { type: "wreck"; x: number; y: number; player: boolean }
  | {
      type: "chatter";
      x: number;
      y: number;
      /** The ship talking, or null for the station. */
      speaker: Ship | null;
      name: string;
      text: string;
      /** Who is talking and how it looks: a key the radio draws. */
      face: FaceKey;
      /** Heard at any distance. */
      mayday: boolean;
      /** Station news for everyone: heard at any distance, without the alarm. */
      broadcast: boolean;
      /** Where the speaker is going, for a button on the line that points the destination there. */
      link?: Target;
    };

export interface Stats {
  bestOre: number;
  topSpeed: number;
}

/**
 * What mining a rock of this tier gives on average, as `breakRock` rolls it: its own rolls, then
 * the pieces it breaks into, all the way down. With `oreChance` 0.45 that's about 0.45, 2.0 and
 * 6.4 for tiers 0, 1 and 2. A whole rock holds this times the whole-rock bonus instead.
 */
export function expectedOre(tier: number, oreChance: number): number {
  let ore = 0;
  for (let t = 0; t <= tier; t++) ore = (t + 1) * oreChance + 2.5 * ore;
  return ore;
}

/** Small seeded generator, so a given seed always builds the same field. */
/** The next number from 0 to 1 for a generator's state, which it moves on. */
function nextRandom(state: { a: number }): number {
  state.a = (state.a + 0x6d2b79f5) >>> 0;
  let t = state.a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Earliest fraction of the segment (0..1) that enters a circle centered on the
 * origin, or null. Sweeping keeps fast objects from passing through rocks.
 */
export function sweepCircle(
  ax: number,
  ay: number,
  dx: number,
  dy: number,
  radius: number,
): number | null {
  const c = ax * ax + ay * ay - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a === 0) return null;
  const b = ax * dx + ay * dy;
  if (b >= 0) return null;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : null;
}

/**
 * Where a moving point first enters a box centered on the origin, and the face
 * it entered through, or null. A point already inside exits by the nearest face.
 */
export function sweepBox(
  ax: number,
  ay: number,
  dx: number,
  dy: number,
  halfWidth: number,
  halfHeight: number,
): { t: number; nx: number; ny: number } | null {
  if (Math.abs(ax) < halfWidth && Math.abs(ay) < halfHeight) {
    return halfWidth - Math.abs(ax) < halfHeight - Math.abs(ay)
      ? { t: 0, nx: Math.sign(ax) || 1, ny: 0 }
      : { t: 0, nx: 0, ny: Math.sign(ay) || 1 };
  }

  let enter = 0;
  let exit = 1;
  let nx = 0;
  let ny = 0;

  if (dx === 0) {
    if (Math.abs(ax) >= halfWidth) return null;
  } else {
    const near = ((dx > 0 ? -halfWidth : halfWidth) - ax) / dx;
    const far = ((dx > 0 ? halfWidth : -halfWidth) - ax) / dx;
    if (near >= enter) {
      enter = near;
      nx = -Math.sign(dx);
    }
    exit = Math.min(exit, far);
  }

  if (dy === 0) {
    if (Math.abs(ay) >= halfHeight) return null;
  } else {
    const near = ((dy > 0 ? -halfHeight : halfHeight) - ay) / dy;
    const far = ((dy > 0 ? halfHeight : -halfHeight) - ay) / dy;
    if (near >= enter) {
      enter = near;
      nx = 0;
      ny = -Math.sign(dy);
    }
    exit = Math.min(exit, far);
  }

  if (enter > exit || (nx === 0 && ny === 0)) return null;
  return { t: enter, nx, ny };
}

/** What every POI carries this tick, laid out so carrying a body makes nothing new. */
interface Carriers {
  pois: Poi[];
  /** Whether any deposit is open, so a body may be inside one. */
  deposits: boolean;
  full: Float64Array;
  none: Float64Array;
  cos: Float64Array;
  sin: Float64Array;
  /** Scratch space for one body at a time. */
  distances: Float64Array;
  shares: Float64Array;
}

/** Where "the field" is in a world without any: a still spot at the middle, carrying nothing. */
const NOWHERE: Poi = { name: "field", x: 0, y: 0, px: 0, py: 0, rotation: 0, prevRotation: 0, reach: 0, turn: 0, carry: { full: 0, none: 0 } };

export class Sim {
  tuning: Tuning;
  controls: Controls = {
    thrust: 0,
    strafe: 0,
    turn: 0,
    fire: false,
    retro: false,
    stabilize: true,
  };
  ship!: Ship;
  /** Drones the player bought, plus any self-funded test drones. */
  drones: DronePilot[] = [];
  /** Other people's ships, going about their own business. The player has no readout of them. */
  traffic: DronePilot[] = [];
  /**
   * Bay drones out flying (`docs/drone-bay-plan.md`): ships launched from a drone bay, owned by
   * that bay's ship. Apart from `drones`, the wingmen. One that's home is an entry on its bay.
   */
  bayDrones: CollectorPilot[] = [];
  /** When each ship may launch its next drone, on the clock. Not saved. */
  private droneLaunchAt = new WeakMap<Ship, number>();
  fighters: FighterPilot[] = [];
  /** Where pirates dock: the layout's pirate base, in a game with pirates. */
  pirateBase: FrameBody | null = null;
  /** The layout's pirate base, if it has one. Not saved: the layout hands it over each time. */
  pirateSpec: PirateBaseSpec | null = null;
  /** Every station with a dock, from the layout, in its order. */
  bases: Base[] = [];
  /** The player's lockers, by base id: what was left at each base stays there. */
  lockers = new Map<string, Locker>();
  /** Saved bases the designer hasn't handed over yet: picked up when it does. */
  private savedBases = new Map<string, BaseState>();
  deposits: Deposit[] = [];
  batteries: Battery[] = [];
  /** Ore at the pirate base, by item: for sale to empty holds and to the black market. */
  pirateOre = new Map<PartId, number>();
  /** Ore riding service rings' beams into their stations, paid for as each lands. */
  intakeChunks: IntakeChunk[] = [];
  /** The pirate base's account. It pays for repairs, rebuilds, new pirates and parts. */
  pirateAccount: Account = { credits: 0 };
  /** The pirate base's money, in its account. */
  get pirateCredits(): number {
    return this.pirateAccount.credits;
  }
  set pirateCredits(credits: number) {
    this.pirateAccount.credits = credits;
  }
  /** How many pirates the base fields. It grows once every pirate is fully fitted. */
  pirateCap = 0;
  blackMarket: BlackMarket | null = null;
  /** Seconds until the black market next sets out. */
  blackMarketTimer = 0;
  /**
   * Whether the stations have had their starting fuel: once, the first time the world runs with
   * fuel on, so a switch turned on part-way through finds them stocked as a fresh world would.
   */
  fuelStocked = false;
  /** The ship most recently hit by a shot, if that was recent. */
  distress: { ship: Ship; age: number } | null = null;
  /**
   * Whether the player has aimed the destination by hand: the first set takes the tutorial
   * destination away for good, and clearing it later doesn't bring the nearest field back.
   */
  destinationManual = false;
  /**
   * Whether the player has aimed home by hand, the same way and for as long. Its own bit, so that
   * pinning a home at the dock leaves the nearest-field arrow where it is (`S-96`).
   */
  homeManual = false;
  /** Seconds since the world began, for things that fade. */
  private clock = 0;
  /** How long the world ran before the player joined (see `warmUp`). */
  warmedUp = 0;
  /** Set inside `warmUp`: a station may start an expansion then, but no parts go in. */
  private warming = false;
  /** What growth asks each station's factories to keep, and their data with it, kept until something changes. */
  private growthKept = new WeakMap<Base, { building: Growing | null; units: number; blocks: number; grown: PartOverrides; reserve: number; targets: ReadonlyMap<PartId, number> }>();
  /** A station whose dock is closed for its new frame, as it will be once that is on: what ships in line go by. By the parts it has now. */
  private nextBodies = new WeakMap<readonly FramePart[], FrameBody>();
  private growthData = new WeakMap<FactoryData, { targets: ReadonlyMap<PartId, number>; data: FactoryData }>();

  get now(): number {
    return this.clock;
  }
  /** When each ship was hit by each other ship, for the hits not yet forgotten. */
  private grudges = new WeakMap<Ship, Map<Ship, number[]>>();
  /** The hands of each ship's Face target program, made the first time it turns that ship. */
  private facePilots = new WeakMap<Ship, FacePilot>();
  /**
   * When each wanted ship was found docked with nothing to pay its fine with, for the wait that
   * ends in it being turned out (`docs/wanted-plan.md`, step 4). Not saved: a loaded ship starts
   * the wait again.
   */
  private dockedWanted = new WeakMap<Ship, number>();
  /** Flies the player's ship to a clicked spot, if it has the part. */
  clickPilot!: ClickPilot;
  rocks: Rock[] = [];
  /** Construction blocks in the open or in a clamp. Blocks waiting at a pad are jobs on the base, not bodies. */
  blocks: Block[] = [];
  /** Fields nobody is near, by id. Their rocks aren't in `rocks` and nothing moves them. */
  sleeping = new Map<string, SleepingField>();
  /** Each POI's carry this tick, set at the start of `carryBodies`. */
  private carriers: Carriers | null = null;
  /** Times each part of `step` while set. Dev only: nothing in the game turns it on. */
  profile: StepProfile | null = null;
  /** Stars, planets, moons and asteroids, from the system designer. None without it. */
  bodies: SolidBody[] = [];
  /** Anchors from the designer: invisible places for things to orbit, found by having them on screen. */
  anchors: AnchorSpec[] = [];
  /** Clouds from the designer: soft places drawn over or under everything, which nothing collides with. */
  clouds: CloudSpec[] = [];
  /** Half the world the screen shows around the ship, in world units. The game sets it from the window. */
  screen = { halfWidth: 1200, halfHeight: 675 };
  /** Where new games start, by ship. Several for one ship: one is picked at random. None: by the field. */
  spawns: Spawn[] = [];
  /** The spawn points from the designer: each seeds a new game with AI ships. Not saved: the layout has them. */
  spawnPoints: SpawnPointSpec[] = [];
  /** Each spawn point as an area a fighter can patrol, made the first time one is asked for, and moved with the places. */
  private spawnAreas = new Map<string, MiningField>();
  /** The trade lanes from the designer, between bases by id. None without it. Not saved: the layout has them. */
  lanes: LaneSpec[] = [];
  /** Each lane's length, by lane id, measured once as the lanes are set: what a station's carry is worked out from. */
  /** Each lane's length once round, stop to stop and back to the first, as the bodies stood when the lanes were set. */
  private laneRounds = new Map<string, number>();
  /** The ships running the lanes, each on its own account (`docs/lanes-prices-plan.md`). Records out of view. */
  laneHaulers: LanePilot[] = [];
  /** Lane haulers lost, waiting to be replaced: their lane, and when on the clock. */
  laneLost: { lane: string; at: number }[] = [];
  /** NPC escape pods on their way home (`docs/starter-system-plan.md`, step 10). */
  pods: NpcPod[] = [];
  /** What each lane's haulers moved at each end, by when, over the last hour (`LANE_LOG_SECONDS`): the dev chart's line widths. */
  laneLog: { lane: string; at: number; moved: number }[] = [];
  /** Times a lane's haulers have come in to an end, the first at spawn: for the warm start. Not saved. */
  laneArrivals = new Map<string, number>();
  /** Counts for the flow log, since the world began: traders' runs sold off, and lane haulers' waits. Not saved. */
  flowCounts = { tradeRuns: 0, laneWaits: 0 };
  /**
   * Who moves what to whom and for how much (`docs/flow-view-plan.md`, step 2), or null while nobody
   * asks: the Flow page and the flow report switch it on. Not saved, and nothing in the world reads it.
   */
  flowMeter: FlowMeter | null = null;
  /**
   * Hears each change to a station's stock or ore store, and who made it (`docs/bot-runs-plan.md`,
   * step 2), or null while nobody listens: the bot runs' recorder switches it on. Not saved, and
   * nothing in the world reads it, so a world with it on runs as one without.
   */
  stockWatch: ((base: Base, id: PartId, by: number, who: StockWho) => void) | null = null;
  /** Stock changes inside a change that may still be undone (`attempt`), innermost last: told once it's done. */
  private stockHeld: [Base, PartId, number, StockWho][][] = [];

  /** Every field, from the layout, in its order. Rocks only: no station, deposit or traffic of their own. */
  extraFields: ExtraField[] = [];
  private miningCache: { clock: number; extras: ExtraField[]; fields: MiningField[] } | null = null;
  /** The places ships go round, as they stand this tick (`navPlaces`), and what they were worked out from. */
  private navCache: { clock: number; from: readonly unknown[]; places: NavObstacle[] } | null = null;
  /**
   * The dev panel's Nav count (`docs/navigation-plan.md`): how many times since the game started a
   * ship came into view inside a place it goes round, after it was moved out. It should stay 0. Not saved.
   */
  navWokeInside = 0;
  private glowCache: { clock: number; extras: ExtraField[]; fields: Map<string, string> } | null = null;
  /** Where each body is this tick. */
  private bodySpots: { body: SolidBody; x: number; y: number; vx: number; vy: number }[] = [];
  shots: Shot[] = [];
  /**
   * Fires burning in flammable cloud (`docs/cloud-hazards-plan.md`, step 3): ragged fronts a shot
   * started. Cheap and few; they run everywhere, but only flown ships are hurt. Never saved.
   */
  fires: Fire[] = [];
  /** The beams lit this tick, for the renderer: worked out afresh every tick, never saved. */
  beams: Beam[] = [];
  /** Loose ore: what the tractor pulls and any ship takes by touching it. */
  ores: Loose[] = [];
  /** Parts and modules adrift: picked up only by flying through them. */
  loot: Loose[] = [];
  /**
   * Every item made or lost since the world began, by id: drops and recipe yields count up,
   * recipe inputs spent and loot forgotten count down. What a station starts with is not in
   * it (those come from nowhere), so the items there are in all equal the first count plus this.
   */
  itemFlow = new Map<PartId, number>();
  /** Seconds until each ship's next Auto targeting search, by ship. Not saved. */
  private autoTargetWaits = new WeakMap<Ship, number>();
  /** Set while the player has lost their ship and not yet got a new one. */
  down: Down | null = null;
  /**
   * The first field in the layout, for where a new game starts and the like. Worked out, not
   * kept. Without any field, a still spot at the middle of the world.
   */
  get field(): Poi {
    return this.extraFields[0]?.poi ?? NOWHERE;
  }
  /**
   * The first station in the layout, for where the UI looks first and the like. Worked out,
   * not kept: nothing in the world goes by it. Without any, a still spot at the middle.
   */
  get station(): Poi {
    const [first] = this.bases;
    return first?.body ?? NOWHERE;
  }
  events: SimEvent[] = [];
  stats: Stats = { bestOre: 0, topSpeed: 0 };
  /** Places the player has found: the dock, a deposit, a seller. What help shows grows with it. */
  discovered = new Set<string>();
  /** The world's own random numbers, from a state that can be saved. */
  private randomState = { a: 1 };
  /** Picks the decals new ships wear: apart from the world's random numbers, so looks never change play. */
  private lookState = { a: 1 };
  /** The seed the world was made from: each never-seen field lays its rocks from it. */
  private seed = 1;
  private random = (): number => nextRandom(this.randomState);
  chatter = new Chatter(1);
  /**
   * The regulars at the player's home base (`docs/chatter-faces-plan.md`): who, where, which ship,
   * and how often they met the player. Null until chatter settles them, on its first line of a game.
   */
  regulars: Regular[] | null = null;
  /** Whether a hauler's pilot has said there's room to ride along (`docs/lane-stops-ride-plan.md`, step 6): once a game. */
  rideHintSaid = false;

  constructor(seed = 1, tuning: Tuning = { ...DEFAULTS }) {
    this.tuning = tuning;
    this.reset(seed);
  }

  /**
   * Everything needed to carry on later, as plain data. Pilots keep only whom they fly, how
   * they're set up, and where an ore load aboard sells (`sellAt`, and the station a traded one was
   * bought at): like anyone coming back to a job, they plan the rest afresh.
   */
  snapshot(): object {
    const pilot = (each: DronePilot) => ({
      ship: each.ship,
      buys: each.buys,
      flees: each.flees,
      role: each.role,
      wishlist: each.wishlist,
      working: each.working,
      habit: each.habit,
      record: each.record,
      towShip: each.towShip,
      fuelLine: each.fuelLine,
      movedFrom: each.movedFrom,
      carrying: each.carrying,
      rates: each.rates,
      tradedLoad: each.tradedLoad,
      boughtAt: each.boughtAt,
      sellAt: each.sellAt,
      rescuing: each.rescuing,
      goal: each.goal,
      pendingGoal: each.pendingGoal,
    });
    return {
      // Only what differs from the defaults, so a default changed since reaches an old save.
      tweaks: changedTuning(this.tuning),
      controls: this.controls,
      destinationManual: this.destinationManual,
      homeManual: this.homeManual,
      ship: this.ship,
      drones: this.drones.map(pilot),
      traffic: this.traffic.map(pilot),
      // Drones out are saved as if home: back in their bay, with the fuel and wear they have.
      bayDrones: this.bayDrones.map((each) => ({ owner: each.ship.owner, mount: each.mount, aboard: this.droneEntry(each) })),
      fighters: this.fighters.map((each) => each.ship),
      fighterRecords: this.fighters.map((each) => each.record),
      laneHaulers: this.laneHaulers.map((each) => ({
        ship: each.ship,
        lane: each.lane,
        bound: each.bound,
        items: each.items,
        paid: each.paid,
        traded: each.traded,
        loading: each.loading,
        waitUntil: each.waitUntil,
        record: each.record,
        rescuing: each.rescuing,
        waited: each.waited,
      })),
      laneLost: this.laneLost,
      pods: this.pods,
      laneLog: this.laneLog,
      regulars: this.regulars,
      rideHintSaid: this.rideHintSaid,

      bases: this.bases.map(
        ({ id, account, ore, partCarry, stock, lostTraffic, blueprints, wanted, blueprintPaid, blueprintsOrdered, board, refining, blocks, factories, moved, shortFor, expansion, grown, size, growingTo, sizeShort }): BaseState => ({
          id, account, ore, partCarry, stock, lostTraffic, blueprints, wanted, blueprintPaid, blueprintsOrdered, board, refining, blocks, factories, moved, shortFor, expansion, grown, size, growingTo, sizeShort,
        }),
      ),
      deposits: this.deposits,
      batteries: this.batteries,
      pirateOre: this.pirateOre,
      intakeChunks: this.intakeChunks,
      pirateCredits: this.pirateCredits,
      pirateCap: this.pirateCap,
      blackMarket: this.blackMarket,
      blackMarketTimer: this.blackMarketTimer,
      distress: this.distress,
      clock: this.clock,
      rocks: this.rocks,
      blocks: this.blocks,
      shots: this.shots,
      ores: this.ores,
      loot: this.loot,
      itemFlow: this.itemFlow,
      down: this.down,
      stats: this.stats,
      discovered: this.discovered,
      sleeping: [...this.sleeping.values()],
      lockers: this.lockers,
      randomState: this.randomState,
      lookState: this.lookState,
      seed: this.seed,
      fuelStocked: this.fuelStocked,
      // Ships carry ammo boxes: a save without this is from before, and is stocked on load.
      ammoStocked: true,
      // Guns hold a box of their own: a save without this had every box in the bay (`docs/gun-box-plan.md`).
      gunBoxes: true,
      // Hulls are sold by blueprint items: a save without this is from before, and its stations are seeded from their hull lists.
      hullBlueprints: true,
      // Programs are sold by blueprint items too: a save without this is from before, and its stations are seeded from their program lists.
      programBlueprints: true,
      // Leaving home turns the picture to colour, once: a save without this is from before, and one that has been beyond home opens in colour (`docs/first-colour-plan.md`).
      look: true,
    };
  }

  /** Picks up from a snapshot. Anything a newer ship has that the saved one lacks starts as new. */
  restore(saved: unknown): void {
    this.setView(null);
    // Fires aren't saved (`docs/cloud-hazards-plan.md`, step 3): one burning at a save is gone on load.
    this.fires = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = saved as any;
    // Nothing may end up owning itself: a save where something does is turned away, unread.
    const loop = ownerLoop(ownedIn(data.bases ?? [], data.deposits ?? [], data.batteries ?? []));
    if (loop) throw new Error(`Save refused: ${loop} ends up owning itself`);
    // Goods retired since the save (ore B, part A, part B, version 29 and older) are paid out at
    // their worth to whoever held them; then, like a module definition deleted since the save,
    // they're dropped wherever the save holds them, and logged.
    const retiredPaid = cashRetired(data);
    dropGone(data);
    // A save's own tweaks go on top of these. An older save kept every value, stale defaults and
    // all, under `tuning`: that's left unread, and the tweaks in play stand.
    if (data.tweaks) applyTuning(this.tuning, data.tweaks);
    const template = this.makeShip(0, 0, this.controls);
    const fill = (ship: Ship): Ship => {
      for (const [key, value] of Object.entries(template)) {
        if (!(key in ship)) Object.assign(ship, { [key]: value instanceof Set || value instanceof Map ? new (value.constructor as typeof Set)() : value });
      }
      // A save from before loose blocks (version 25) has none: each ship its own empty list, not the template's.
      if (ship.loose === template.loose) ship.loose = [];
      // Targets aren't saved: a loaded game starts with none. Nor are its recent shots.
      ship.targets = [];
      ship.shotAgo = new Map();
      // Nor is how cold a module had gone (`docs/cloud-hazards-plan.md`, step 2): a loaded game is warm.
      for (const module of Object.values(ship.fit)) if (module) delete module.cold;
      // And a saved ship without picks gets its own, not the one shared by every ship.
      ship.tweaks = copyPicks(ship.tweaks);
      // A save from before the tanks were modules kept only the total: share it over them.
      if ((ship as Partial<Ship>).tankFuel === undefined) ship.tankFuel = shareTanks(ship, ship.fuel);
      // A save from before several bays (version 23) kept one: its hold all goes into the first bay.
      const firstBay = this.bays(ship)[0]?.mount;
      if (firstBay !== undefined) ship.hold = ship.hold.map((item) => (item.bay === undefined ? { ...item, bay: firstBay } : item));
      // A save from when every turret shared one gun mount: its gun goes on the first turret's own.
      const stale = ship.fit.turretGun;
      const first = turretMounts(ship)[0];
      if (stale && first) {
        delete ship.fit.turretGun;
        if (!ship.fit[turretGunId(first.id)]) ship.fit[turretGunId(first.id)] = stale;
      }
      // A save from before CPU and RAM (docs/computer-plan.md) loaded by slots: walked in load order, what no longer fits goes back to owned.
      // A destroyed computer keeps its list for the repair, as in play.
      const budget = computerBudget(ship);
      if (budget.cpu > 0 || budget.ram > 0) trimPrograms(ship);
      return ship;
    };
    this.controls = data.controls;
    this.ship = fill(data.ship);
    const pilot = (each: { ship: Ship; buys: DronePilot["buys"]; flees: boolean; role?: string; wishlist: PartId[]; working?: string; habit?: string | null; record?: TripRecord | null; towShip?: boolean; fuelLine?: number | null; movedFrom?: string[]; carrying?: DronePilot["carrying"]; rates?: number[]; tradedLoad?: boolean; boughtAt?: string | null; sellAt?: string | null; rescuing?: Ship | null; goal?: GoalFit | null; pendingGoal?: GoalOrder | null }) => {
      const made = new DronePilot(fill(each.ship));
      made.buys = each.buys;
      made.flees = each.flees;
      // A save from before minds (`src/minds.json`) has no role: its buying and fleeing make it one.
      if (each.role) made.role = each.role;
      made.wishlist = each.wishlist;
      made.working = each.working ?? "";
      made.habit = each.habit ?? null;
      made.record = each.record ?? null;
      made.towShip = each.towShip ?? false;
      // A save from before fuel lines rolls each one the first time it's needed.
      made.fuelLine = each.fuelLine ?? null;
      made.movedFrom = each.movedFrom ?? [];
      // A save from before traders (version 19) carries nothing bought, and has no mining to go by yet.
      made.carrying = each.carrying ?? null;
      made.rates = each.rates ?? [];
      made.tradedLoad = each.tradedLoad ?? false;
      made.boughtAt = each.boughtAt ?? null;
      made.sellAt = each.sellAt ?? null;
      // A save from before running dry (version 22) has no rescues: a call open then finds one on the first look.
      made.rescuing = each.rescuing ?? null;
      // A save from before goal fits (version 24) has every wingman on Its own list.
      made.goal = each.goal ?? null;
      made.pendingGoal = each.pendingGoal ?? null;
      return made;
    };
    this.drones = data.drones.map(pilot);
    this.traffic = data.traffic.map(pilot);
    this.fighters = data.fighters.map((ship: Ship) => new FighterPilot(fill(ship)));
    const fighterRecords: (TripRecord | null)[] = data.fighterRecords ?? [];
    this.fighters.forEach((pilot, i) => (pilot.record = fighterRecords[i] ?? null));
    // A save from before lanes had a stand-in hauler at each base: it's dropped, and the lanes spawn theirs fresh.
    type SavedHauler = Pick<LanePilot, "ship" | "lane" | "bound" | "items" | "paid" | "traded" | "loading" | "waitUntil"> & { record?: TripRecord | null; rescuing?: Ship | null; waited?: boolean };
    this.laneHaulers = ((data.laneHaulers ?? []) as SavedHauler[]).map((each) => {
      const made = new LanePilot(fill(each.ship), each.lane, each.bound);
      made.items = each.items ?? new Map();
      made.paid = each.paid ?? new Map();
      made.traded = each.traded ?? false;
      made.loading = each.loading ?? 0;
      made.waitUntil = each.waitUntil ?? null;
      // A save from before lane records (version 19) has its haulers flown, wherever they are.
      made.record = each.record ?? null;
      made.rescuing = each.rescuing ?? null;
      made.waited = each.waited ?? false;
      return made;
    });
    // Riding a hauler the save doesn't have: let go where the save last had it, at its speed, as
    // in play. A save from before rides (version 30) has no rider.
    if (this.ship.riding && !this.haulerRidden(this.ship)) this.letGo(this.ship, this.ship.riding.hauler);
    // Drones that were out go back into their bays; their ships' `dronesOut` sends them out again.
    // A save from before drone bays (version 27) has none.
    this.bayDrones = [];
    for (const each of (data.bayDrones ?? []) as { owner: Ship | null; mount: MountId; aboard: DroneAboard }[]) {
      // Its own bay kept its place; should it not, any bay of its owner with room takes it.
      const owner = each.owner;
      if (owner && !this.stowDrone(owner, each.mount, each.aboard)) this.droneBays(owner).some((bay) => this.stowDrone(owner, bay.mount.id, each.aboard));
    }
    this.laneLost = data.laneLost ?? [];
    // A save from before NPC pods has none in flight.
    this.pods = data.pods ?? [];
    this.laneLog = data.laneLog ?? [];
    // A save from before regulars kept them (version 18): chatter settles them afresh, as strangers.
    this.regulars = data.regulars ?? null;
    for (const battery of data.batteries as Battery[]) for (const guard of battery.guns) fill(guard.gun);
    const plain = [
      "destinationManual", "homeManual", "deposits", "batteries", "pirateOre",
      "pirateCredits", "pirateCap", "blackMarket", "blackMarketTimer", "distress", "clock", "rocks",
      "shots", "ores", "loot", "down", "stats", "randomState", "lookState", "seed", "fuelStocked", "rideHintSaid",
    ] as const;
    for (const key of plain) if (key in data) Object.assign(this, { [key]: data[key] });
    // A save from before each slot had its own bit (`S-96`) aimed both by hand, or neither.
    if (data.pointersManual) this.destinationManual = this.homeManual = true;
    // A save from before construction was generic keeps its projects' parts, funding and blocks.
    for (const project of [...this.deposits, ...this.batteries]) this.takeOldProject(project);
    // A deposit's parts are its frame's, as the hull file has them now, not as they were saved.
    for (const deposit of this.deposits) deposit.parts = resolveParts(DEPOSIT_FRAME);
    // A save from before owners: a deposit is its station's, and turrets are what they stand on's.
    for (const deposit of this.deposits) deposit.owner ??= deposit.base;
    for (const battery of this.batteries) battery.owner ??= battery.id === "stationGuards" ? battery.base : depositId(battery.base);
    this.blocks = data.blocks ?? [];
    // A save from before the service ring has nothing on a beam.
    this.intakeChunks = data.intakeChunks ?? [];
    const bases: BaseState[] = data.bases;
    this.savedBases = new Map(bases.map((state) => [state.id, state]));
    for (const base of this.bases) this.takeSaved(base);
    // A save from before hull blueprints (version 17): each station gets the items for the hulls its list has, so it sells what it sold.
    if (!data.hullBlueprints) for (const base of this.bases) this.seedHulls(base.stock, shopData(base.body).hulls, (id) => this.holdsBlueprint(base, id));
    // And one from before program blueprints (version 18): the programs its list has, every one without a list.
    if (!data.programBlueprints) for (const base of this.bases) if (hasPart(base.body, "shop")) this.seedPrograms(base.stock, shopData(base.body).programs);
    // A save from before the hub went (`docs/recipes-factories-plan.md`, step 5): what the hub
    // held goes into the storage of the first station with an ore factory, so nothing is lost.
    const hub: Map<PartId, number> | undefined = data.hub;
    const into = this.bases.find((base) => this.hasOreFactory(base)) ?? this.bases[0];
    if (hub && into) for (const [id, n] of hub) this.addTo(into.stock, id, n);
    this.itemFlow = data.itemFlow ?? new Map();
    this.discovered = data.discovered ?? new Set();
    // A save from before the first colour (`docs/first-colour-plan.md`, slice 3) that has been beyond home has had its moment.
    if (!data.look && this.chartedBeyondHome()) this.discovered.add("look:left").add("look:seen");
    // A save from before the star was always charted (`docs/uncharted-plan.md`) gains it.
    this.chartStars();
    this.lockers = data.lockers ?? new Map();
    // A save from before fields slept has every rock awake: far fields fall asleep next tick.
    this.sleeping = new Map(((data.sleeping ?? []) as SleepingField[]).map((field) => [field.id, field]));
    // A save from before ammo (`docs/ammo-plan.md`): every ship with Gun 1 gets its keep count of
    // full boxes, placed where they fit in its bay, so nobody starts dry.
    if (!data.ammoStocked) {
      const ships = [this.ship, ...this.pilots.map((pilot) => pilot.ship)];
      for (const ship of ships) this.stockNewShip(ship);
    }
    // A save from before guns held a box (`docs/gun-box-plan.md`, step 5): each gun that consumes
    // takes the lowest box of its ammo from its ship's bay, so nothing is made or lost. A gun with
    // none left over stays empty until its next dock.
    if (!data.gunBoxes) {
      for (const ship of [this.ship, ...this.pilots.map((pilot) => pilot.ship)]) this.boxIntoGuns(ship);
    }
    this.settleLoadedDock(this.ship);
    for (const pilot of [...this.drones, ...this.traffic, ...this.fighters, ...this.laneHaulers]) this.settleLoadedDock(pilot.ship, pilot.record !== null);
    // A save from before records kept their stay (version 28): a lane hauler out of view at an end is docked there.
    for (const { ship, record } of this.laneHaulers) if (record?.stage === "docked" && !ship.dock) this.stayAt(ship, this.recordBase(record).body);
    this.clickPilot = new ClickPilot(this.ship);
    this.chatter = new Chatter(this.randomState.a);
    this.grudges = new WeakMap();
    this.events = [];
    // Said once, over your ship: what your retired goods fetched.
    if (retiredPaid > 0) this.events.push({ type: "bayNote", x: this.ship.x, y: this.ship.y, text: `Retired goods sold: +${Math.round(retiredPaid)} credits` });
    // Another world, on another clock: a meter that's on starts over.
    if (this.flowMeter) this.meterFlow();
  }

  /**
   * A loaded ship's dock (`docs/docking-plan.md`): clamped on its place, it stays clamped there. One
   * claimed, or in line, keeps its claim, and its place in line with it. One on the way in is put at
   * rest at the approach with its claim, and one on the way out there without. A trip record keeps
   * its stay.
   */
  private settleLoadedDock(ship: Ship, record = false): void {
    ship.dockFor = null;
    ship.dockIdle = false;
    const base = this.dockBase(ship);
    const { dock } = ship;
    if (record) {
      if (!base || dock?.stage !== "stay") ship.dock = null;
      return;
    }
    if (dock?.stage === "stay") {
      this.wakeStay(ship);
      return;
    }
    if (dock && base && this.dockHolds(dock, base)) {
      if (dock.stage === "clamped") {
        this.clampOn(ship, base, dock.kind, dock.index);
        ship.px = ship.x;
        ship.py = ship.y;
        return;
      }
      const inside = this.insideStation(ship) !== null;
      const held = dock.stage !== "claimed" || !!dock.hand || inside;
      const way = this.dockWay(this.dockBody(base.body), dock.kind, dock.index)!;
      ship.dock = dock.stage === "beamOut" || dock.out ? null : { base: dock.base, kind: dock.kind, index: dock.index, stage: "claimed", since: dock.since ?? 0 };
      if (held) {
        const spot = onBody(base.body, way.approach);
        Object.assign(ship, { x: spot.x, y: spot.y, px: spot.x, py: spot.y, vx: 0, vy: 0, spin: 0 });
      }
      return;
    }
    // Its base is gone, or lost the place: nothing is left inside a station's walls.
    ship.dock = null;
    const station = this.insideStation(ship);
    const at = station && this.interiorOf(station);
    if (!station || !at) return;
    const spot = onBody(station, at.approach);
    Object.assign(ship, { x: spot.x, y: spot.y, px: spot.x, py: spot.y, vx: 0, vy: 0, spin: 0 });
  }

  reset(seed: number): void {
    // A new game's camera is on its new ship until the next frame says otherwise.
    this.setView(null);
    this.seed = seed >>> 0;
    this.randomState = { a: seed >>> 0 };
    this.lookState = { a: (seed ^ 0x5bd1e995) >>> 0 };
    this.chatter = new Chatter(seed);
    this.regulars = null;
    this.rideHintSaid = false;
    // A new game starts on the tutorial pair: the nearest field, and the nearest dock.
    this.destinationManual = false;
    this.homeManual = false;
    this.rocks = [];
    this.blocks = [];
    this.sleeping = new Map();
    this.shots = [];
    this.fires = [];
    this.ores = [];
    this.loot = [];
    this.itemFlow = new Map();
    this.down = null;
    this.events = [];
    this.note = null;
    this.stats = { bestOre: this.stats.bestOre, topSpeed: 0 };
    this.discovered = new Set();
    this.chartStars();
    this.lockers = new Map();
    // The fields first: the pirate base goes round the first.
    for (const extra of this.extraFields) {
      this.fitExtraField(extra);
      extra.inflowTimer = 1;
    }
    this.placePirateBase();
    // Every base starts out as a starter base.
    this.bases = this.bases.map((base) => this.makeBase(base.id, base.spec, base.body));
    for (const base of this.bases) this.fitBase(base);
    this.savedBases = new Map();
    this.startPlayer();
    this.warmedUp = 0;
    this.drones = [];
    this.bayDrones = [];
    this.distress = null;
    this.deposits = [];
    // The pirate base starts with plain ore, as the tuning's one number always was.
    this.pirateOre = new Map<PartId, number>();
    this.intakeChunks = [];
    if (this.tuning.pirateStartOre > 0) this.pirateOre.set(PLAIN_ORE, this.tuning.pirateStartOre);
    this.pirateCredits = this.tuning.pirateStartCredits;
    this.pirateCap = this.tuning.pirateLimit;
    this.blackMarket = null;
    this.blackMarketTimer = this.tuning.blackMarketFirst;
    this.fuelStocked = false;
    this.fighters = [];
    // Pirates start at their base, so a world without one has none.
    if (this.pirateBase) {
      for (let i = 0; i < this.tuning.pirates; i++) this.addFighter(this.pirateBase.x, this.pirateBase.y, "pirate");
    }
    // A world with spawn points gets every station's ships from them (`docs/starter-system-plan.md`,
    // step 11); one with none, as a test's small world, from the tuning's counts.
    const fromPoints = this.spawnPoints.length > 0;
    if (!fromPoints) for (const base of this.bases) this.addDefenders(base);
    this.traffic = [];
    this.laneHaulers = [];
    this.laneLost = [];
    this.pods = [];
    this.laneLog = [];
    this.laneArrivals = new Map();
    this.flowCounts = { tradeRuns: 0, laneWaits: 0 };
    const models: ShipModel[] = [
      ...Array<ShipModel>(this.tuning.trafficRacers).fill("racer"),
      ...Array<ShipModel>(this.tuning.trafficFloaters).fill("floater"),
    ];
    const { testDrones, trafficStartShare } = this.tuning;
    // Rows above and below the start line, alternating, one ship to a row.
    const row = (i: number) => (i + 1) * 70 * (i % 2 === 0 ? 1 : -1);
    for (let i = 0; i < testDrones; i++) this.addDrone(this.startX(), this.field.y + row(i));
    for (const extra of this.extraFields) this.layExtraField(extra);
    // Every base's traffic starts at work deep in the field by it, well out of the player's
    // sight, so the world shows itself bit by bit: first on the radio, then in person.
    if (this.extraFields.length > 0 && !fromPoints) {
      for (const base of this.bases) {
        if (!this.fieldsShips(base)) continue;
        const { poi, radius } = this.baseField(base);
        models.forEach((model, i) => this.addTraffic(poi.x + radius * trafficStartShare, poi.y + row(testDrones + i), model, base.id));
      }
    }
    this.spawnAreas = new Map();
    this.spawnFromPoints();
    if (this.flowMeter) this.meterFlow();
  }

  /** Switches the flow meter on, from nothing: what has moved so far isn't in it. */
  meterFlow(): FlowMeter {
    return (this.flowMeter = new FlowMeter(this.clock));
  }

  /** A ship as the flow meter names it: by its lane, its owner or its side. */
  actorOf(ship: Ship): Actor {
    if (ship === this.ship) return { kind: "player" };
    if (ship.owner) return this.actorOf(ship.owner);
    if (ship.faction === "defender") return { kind: "defender" };
    const hauler = this.laneHaulerOf(ship);
    return hauler ? { kind: "hauler", id: hauler.lane } : { kind: "miner" };
  }

  /** A station as the flow meter names it: a hole by its factory, else a station. */
  private actorAt(base: Base): Actor {
    return { kind: this.isHole(base) ? "hole" : "station", id: base.id };
  }

  /** Whose account it is, as the flow meter names them: a station's own, or a ship's (`accountOf`). */
  private actorWith(account: { credits: number }): Actor {
    const base = this.bases.find((each) => each.account === account);
    return base ? this.actorAt(base) : this.actorOf(account as Ship);
  }

  /** Meters what a base sold to an account, or, below zero credits, what it took back and paid for. */
  private meterSale(account: { credits: number }, good: string, amount: number, credits: number, base: Base): void {
    if (!this.flowMeter) return;
    const buyer = this.actorWith(account);
    const seller = this.actorAt(base);
    // A station paying itself moves nothing.
    if (buyer.kind === seller.kind && buyer.id === seller.id) return;
    const [from, to] = credits < 0 ? [buyer, seller] : [seller, buyer];
    this.flowMeter.book(this.clock, { good, amount, credits: Math.abs(credits), from, to, station: base.id });
  }

  /** Meters a ship buying from a base's storage for its own use. */
  private meterStores(ship: Ship, good: PartId, amount: number, credits: number, base: Base): void {
    if (!this.flowMeter) return;
    const to = this.actorOf(ship);
    this.flowMeter.book(this.clock, { good, amount, credits, from: this.actorAt(base), to, station: base.id, own: true });
  }

  /** Meters what a ship burned or fired: a lane hauler's fuel counts toward the round trip it's on. */
  private meterUse(ship: Ship, good: PartId, amount: number): void {
    if (!this.flowMeter || ship.faction === "pirate") return;
    const hauler = this.laneHaulerOf(ship);
    if (hauler && good === FUEL) this.flowMeter.haul(hauler, "fuel", amount);
    this.flowMeter.use(this.clock, this.actorOf(ship), good, amount);
  }

  /** Meters what a factory takes (below zero) or makes, at its station's price now. A hole makes from nothing. */
  private meterFactory(base: Base, id: PartId, n: number): void {
    if (!this.flowMeter || n === 0) return;
    const station = this.actorAt(base);
    const factory: Actor = station.kind === "hole" ? WORLD : { kind: "factory", id: base.id };
    const [from, to] = n < 0 ? [station, factory] : [factory, station];
    const each = isGood(id) ? this.quote(base, id) : this.worth(id);
    this.flowMeter.book(this.clock, { good: id, amount: Math.abs(n), credits: 0, worth: each * Math.abs(n), from, to, station: base.id });
  }

  /** Meters an item that leaves the world at a base, or (below zero) comes into it there. */
  private meterGone(base: Base, good: PartId, amount: number): void {
    if (!this.flowMeter) return;
    const at = this.actorAt(base);
    const [from, to] = amount < 0 ? [WORLD, at] : [at, WORLD];
    this.flowMeter.book(this.clock, { good, amount: Math.abs(amount), credits: 0, from, to, station: base.id });
  }

  /** Meters ore a ship sold to a deposit, or (below zero) bought from one: its station's account pays and is paid. */
  private meterDeposit(ship: Ship, deposit: Deposit, good: PartId, amount: number, credits: number): void {
    const base = this.flowMeter && this.projectBase(deposit);
    if (!base) return;
    const [from, to] = amount < 0 ? [this.actorAt(base), this.actorOf(ship)] : [this.actorOf(ship), this.actorAt(base)];
    this.flowMeter?.book(this.clock, { good, amount: Math.abs(amount), credits, from, to, station: base.id });
  }

  /** Meters credits a base puts toward a blueprint, which go out of the world, or (below zero) get back. */
  private meterBlueprint(payer: Actor, credits: number, base: Base): void {
    const [from, to] = credits < 0 ? [payer, WORLD] : [WORLD, payer];
    this.flowMeter?.book(this.clock, { good: "blueprints", amount: 0, credits: Math.abs(credits), from, to, station: base.id });
  }

  /** Every spawn point makes its ships: a hull from its template's pool by weight, fitted bare, flown by the role's pilot. */
  private spawnFromPoints(): void {
    for (const point of this.spawnPoints) {
      const template = templateOf(point.template);
      if (!template) continue;
      const pool = template.hulls.filter((hull) => shipModels().includes(hull.model));
      const at = orbitsAt(point.orbits, this.clock);
      for (let i = 0; i < point.ships; i++) {
        const model = pickHull(pool, () => this.random());
        if (model === null) break;
        const dir = this.random() * Math.PI * 2;
        const dist = point.radius * 0.6 * Math.sqrt(this.random());
        this.spawnShip(spawnJob(template.role, point.faction), model, point, at.x + Math.cos(dir) * dist, at.y + Math.sin(dir) * dist);
      }
    }
  }

  /** One ship from a spawn point, flown as its job is today (`spawnJob`: the point's side, else the template's role). */
  private spawnShip(role: TemplateRole, model: ShipModel, point: SpawnPointSpec, x: number, y: number): void {
    const at = orbitsAt(point.orbits, this.clock);
    // Home locked: it keeps the base by the point, and a fighter its patrol round it. Otherwise
    // its home is the nearest base wherever it is, as the player's is.
    const home = point.homeLocked ? this.nearestBase(at.x, at.y).id : null;
    if (role === "pirate" || role === "defender") {
      const pilot = this.addFighter(x, y, role, role === "defender" ? home : null, model);
      if (point.homeLocked) pilot.ship.post = point.id;
      return;
    }
    const pilot = role === "drone" ? this.addDrone(x, y, model) : this.addTraffic(x, y, model, home);
    pilot.ship.home = home;
    if (point.homeLocked && this.extraFields.length > 0) pilot.working = this.miningFieldAt(at.x, at.y).id;
  }

  /** A spawn point as an area to patrol, where it is now, or null for one the layout no longer has. */
  spawnArea(id: string): MiningField | null {
    const spec = this.spawnPoints.find((each) => each.id === id);
    if (!spec) return null;
    let area = this.spawnAreas.get(id);
    if (!area) {
      const poi = this.makePoi("field", spec.radius);
      const now = orbitsAt(spec.orbits, this.clock);
      poi.x = poi.px = now.x;
      poi.y = poi.py = now.y;
      area = { id, poi, radius: spec.radius, full: 0 };
      this.spawnAreas.set(id, area);
    }
    area.poi.orbits = spec.orbits;
    area.radius = area.poi.reach = spec.radius;
    return area;
  }

  /** The area a fighter's record keeps watch over: a spawn point it keeps to, or a field by id, or the first field. */
  private watchArea(id: string): MiningField {
    const fields = this.miningFields();
    return this.spawnArea(id) ?? fields.find((each) => each.id === id) ?? fields[0];
  }

  /**
   * Runs the world for a while before the player joins, with the player's ship far out of
   * view, so traffic is already on its way between places and news has reached the boards.
   * With `most` longer than `seconds`, it goes on past `seconds`, up to `most`, until every lane
   * has made a round trip (`docs/lanes-prices-plan.md`, step 6), so lanes start in motion.
   * Then the ship goes back where the game started it, which has moved with its orbits.
   */
  warmUp(seconds: number, most = seconds): void {
    if (seconds <= 0) return;
    const { ship } = this;
    const chatter = this.tuning.chatter;
    this.tuning.chatter = false;
    const startClock = this.clock;
    this.warming = true;
    const least = Math.round(seconds / TICK);
    // A lane whose leg takes longer than half the time left can't round-trip in it: not waited for.
    const longest = Math.max(0, most - seconds) / 2;
    for (let i = 0; i < Math.round(Math.max(seconds, most) / TICK) && (i < least || !this.lanesRoundTripped(longest)); i++) {
      ship.x = ship.px = WARM_UP_AWAY;
      ship.y = ship.py = WARM_UP_AWAY;
      ship.vx = ship.vy = 0;
      this.step();
      this.events.length = 0;
    }
    this.warming = false;
    this.tuning.chatter = chatter;
    this.startPlayer();
    this.warmedUp = this.clock - startClock;
  }

  /**
   * Gives a world that was loaded running (`src/start.json`) dice of its own, so two games begun in
   * the same one go different ways. The world itself is left as it is.
   */
  reseed(seed: number): void {
    this.randomState = { a: seed >>> 0 };
  }

  /**
   * A new player's ship, in the ship picked, where new games start (a designer spawn for that
   * ship, or by the field), at the clock as it is now. The world around it is left as it is,
   * so it also starts a player in a world that has already been running.
   */
  startPlayer(): void {
    this.stats = { bestOre: this.stats.bestOre, topSpeed: 0 };
    // A new game starts plain, whatever the world it starts in has seen (`docs/first-colour-plan.md`).
    this.forgetLook();
    this.resetPlayerControls();
    const model = this.tuning.startHull || (this.tuning.floaterStart ? "floater" : "racer");
    this.ship = this.makeShip(this.startX(), this.field.y, this.controls, model);
    const spawns = this.spawns.filter((spawn) => spawn.ship === model);
    if (spawns.length > 0) {
      const at = orbitsAt(spawns[Math.floor(this.random() * spawns.length)].orbits, this.clock);
      Object.assign(this.ship, { x: at.x, y: at.y, px: at.x, py: at.y });
    }
    // A pilot comes knowing the programs the hull comes with: the floater's, to fly it by clicks.
    this.clickPilot = new ClickPilot(this.ship);
  }

  /** Scatters a field's rocks, clear of the player's ship. */
  private layRocks(field: Poi, radius: number, count: number, rockDrift: number): void {
    const clear = 260;
    for (let i = 0; i < count; i++) {
      const dist = radius * Math.sqrt(this.random());
      const dir = this.random() * Math.PI * 2;
      const x = field.x + Math.cos(dir) * dist;
      const y = field.y + Math.sin(dir) * dist;
      if (Math.hypot(x - this.ship.x, y - this.ship.y) < clear) continue;
      const roll = this.random();
      const tier = roll < 0.3 ? 2 : roll < 0.7 ? 1 : 0;
      const drift = rockDrift * this.random();
      const driftDir = this.random() * Math.PI * 2;
      this.rocks.push(
        this.makeRock(tier, x, y, Math.cos(driftDir) * drift, Math.sin(driftDir) * drift),
      );
    }
  }

  /**
   * A new field's rocks: scattered now if the camera or a ship is near, or else left
   * fresh, just a seed, until someone comes.
   */
  private layExtraField(extra: ExtraField): void {
    const { poi, spec } = extra;
    const reach = spec.radius + FIELD_WAKE_DISTANCE;
    const near =
      this.inView(poi.x, poi.y, spec.radius) || [this.viewer(), ...this.fieldWakers()].some((at) => Math.hypot(at.x - poi.x, at.y - poi.y) < reach);
    if (near) {
      this.layRocks(poi, spec.radius, spec.rocks, spec.rockDrift);
      return;
    }
    this.sleeping.set(spec.id, { id: spec.id, since: this.clock, rocks: [], fresh: this.fieldSeed(spec.id) });
  }

  /** A field's own seed, from the world's and its id: the same field always lays the same rocks. */
  private fieldSeed(id: string): number {
    let hash = (this.seed ^ 0x9e3779b9) >>> 0;
    for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619) >>> 0;
    return hash;
  }

  /** How many rocks a field starts with, how far it spreads them, and how fast they drift. */
  private fieldMake(id: string): { count: number; radius: number; drift: number } {
    const extra = this.extraFields.find((each) => each.spec.id === id);
    return extra ? { count: extra.spec.rocks, radius: extra.spec.radius, drift: extra.spec.rockDrift } : { count: 0, radius: 0, drift: 0 };
  }

  /**
   * Lays a fresh field's rocks from its seed, in its own frame, as it would have started:
   * the first time anything needs them, waking or mining. Nothing else touches the world's
   * dice, so it doesn't matter when that happens.
   */
  private freshen(sleeping: SleepingField): void {
    if (sleeping.fresh === undefined) return;
    const state = { a: sleeping.fresh };
    const roll = () => nextRandom(state);
    const { count, radius, drift } = this.fieldMake(sleeping.id);
    const rocks: Rock[] = [];
    for (let i = 0; i < count; i++) {
      const dist = radius * Math.sqrt(roll());
      const dir = roll() * Math.PI * 2;
      const pick = roll();
      const tier = pick < 0.3 ? 2 : pick < 0.7 ? 1 : 0;
      const speed = drift * roll();
      const heading = roll() * Math.PI * 2;
      rocks.push(this.makeRock(tier, Math.cos(dir) * dist, Math.sin(dir) * dist, Math.cos(heading) * speed, Math.sin(heading) * speed, roll));
    }
    sleeping.rocks = rocks;
    sleeping.since = this.clock;
    delete sleeping.fresh;
  }

  /** Puts an extra field where its orbits say now, with its spec's size and carrying. */
  private fitExtraField(extra: ExtraField): void {
    extra.poi.reach = extra.spec.radius;
    this.fitPlace(extra.poi, extra.spec);
  }

  /** A base as it starts out: the starter base's money and store, and its first hauler on the way. */
  private makeBase(id: string, spec: StationSpec, body: FrameBody): Base {
    const { tuning } = this;
    // Its parts are its place's from the start: the shop's lists decide what it starts with.
    body.parts = resolveParts(spec.frame ?? body.frame, spec.parts);
    const shop = shopData(body);
    // The items a station starts with come from nowhere: a listed hole in the item ledger.
    const stock = new Map(
      shop.items.filter((each) => each.n > 0 && itemDef(each.item) !== undefined).map((each) => [each.item as PartId, Math.floor(each.n)]),
    );
    // And the parts its services and its workshop use, `stationStartParts` of each.
    if (tuning.stationStartParts > 0) for (const id of this.partsUsed(shop.unlocked)) this.addTo(stock, id, tuning.stationStartParts);
    // The modules it starts out selling: their blueprint items, in its storage.
    for (const id of shop.unlocked) if (itemDef(id)?.type === "module") this.addTo(stock, blueprintItemId(id) as PartId, 1);
    // And the programs and hulls it starts out selling: their blueprint items too. No shop, none.
    if (hasPart(body, "shop")) this.seedPrograms(stock, shop.programs);
    this.seedHulls(stock, shop.hulls, (id) => (stock.get(blueprintItemId(id) as PartId) ?? 0) > 0);
    const base: Base = {
      id,
      spec,
      body,
      owner: "stations",
      account: { credits: tuning.stationStartCredits },
      ore: new Map<PartId, number>(tuning.stationStartOre > 0 ? [[PLAIN_ORE, tuning.stationStartOre]] : []),
      partCarry: new Map(),
      stock,
      lostTraffic: [],
      blueprints: new Set<BlueprintId>(shop.unlocked.filter((id) => itemDef(id)?.type !== "module")),
      wanted: new Set(shop.wanted),
      blueprintPaid: new Map(),
      blueprintsOrdered: new Set(),
      board: [],
      refining: null,
      blocks: [],
      factories: [],
      moved: { in: 0, out: 0 },
      shortFor: new Map(),
      expansion: null,
      grown: {},
      size: null,
      growingTo: null,
      sizeShort: 0,
    };
    this.syncFactories(base);
    return base;
  }

  /**
   * Puts a program list's blueprint items into a store, one each, skipping any it holds already: a
   * station with no list (`undefined`) starts with every program's, so it sells every program.
   */
  private seedPrograms(stock: Map<PartId, number>, programs: readonly PartId[] | undefined): void {
    const ids = programs ?? PROGRAMS.map((program) => program.id as PartId);
    for (const id of ids) {
      if (!isProgram(id)) continue;
      const item = blueprintItemId(id) as PartId;
      if ((stock.get(item) ?? 0) < 1) this.addTo(stock, item, 1);
    }
  }

  /** Puts a hull list's blueprint items into a store, one each, skipping any it holds already. */
  private seedHulls(stock: Map<PartId, number>, hulls: ShipModel[], holds: (id: BlueprintId) => boolean): void {
    for (const model of hulls) {
      if (isAiOnly(model)) continue;
      const id = hullBlueprintId(model);
      if (!holds(id)) this.addTo(stock, blueprintItemId(id) as PartId, 1);
    }
  }

  /** Gives a base what a loaded save held for it, if the save has it. Returns whether it did. */
  private takeSaved(base: Base): boolean {
    const saved = this.savedBases.get(base.id);
    if (!saved) return false;
    this.savedBases.delete(base.id);
    Object.assign(base, {
      account: saved.account ?? base.account,
      ore: saved.ore ?? base.ore,
      // A save from before the parts (version 29 and older) held one number, of part A: it's dropped.
      partCarry: saved.partCarry instanceof Map ? saved.partCarry : new Map(),
      stock: saved.stock ?? new Map(),
      lostTraffic: (saved.lostTraffic ?? []).map(lostShip),
      blueprints: saved.blueprints ?? base.blueprints,
      wanted: saved.wanted ?? base.wanted,
      blueprintPaid: saved.blueprintPaid ?? base.blueprintPaid,
      blueprintsOrdered: saved.blueprintsOrdered ?? base.blueprintsOrdered,
      board: saved.board ?? [],
      refining: saved.refining ?? null,
      blocks: saved.blocks ?? [],
      // A save from before factories has none at work.
      factories: saved.factories ?? [],
      moved: saved.moved ?? { in: 0, out: 0 },
      // A save from before stations grew (version 31) has nothing short, under way or grown.
      shortFor: saved.shortFor instanceof Map ? saved.shortFor : new Map(),
      expansion: readGrowing(saved.expansion),
      grown: readOverrides(saved.grown),
      // One from before stations grew in size (version 32) is as its layout has it, with nothing under way.
      size: typeof saved.size === "string" && frameGrowth(saved.size) ? saved.size : null,
      growingTo: readFrameSite(saved.growingTo, base.id),
      sizeShort: typeof saved.sizeShort === "number" ? saved.sizeShort : 0,
    });
    // A save from before blueprints were items holds a module's or a program's as a flag: it becomes the item.
    for (const id of [...base.blueprints]) {
      if (itemDef(id)?.type !== "module" && !isProgram(id as PartId)) continue;
      base.blueprints.delete(id);
      if (!this.holdsBlueprint(base, id as PartId)) this.addTo(base.stock, blueprintItemId(id) as PartId, 1);
    }
    this.fitBaseParts(base);
    return true;
  }

  /** Whether a base already fields its share of tow ships, so no more of its traffic may turn. */
  towShareFull(ship: Ship): boolean {
    const base = this.homeBaseOf(ship);
    const fleet = this.traffic.filter((pilot) => this.homeBaseOf(pilot.ship) === base);
    const towing = fleet.filter((pilot) => pilot.towShip).length;
    // At least one, so a small fleet still gets its tow ship; never more than the share.
    const most = Math.max(1, Math.floor(this.tuning.towShipShare * Math.max(1, fleet.length)));
    return towing >= most;
  }

  /**
   * The base a ship belongs to: its own if it has one (defenders, traffic), and for anyone
   * else, or a ship whose base is gone, the nearest.
   */
  homeBaseOf(ship: Ship): Base {
    return (ship.home !== null && this.bases.find((base) => base.id === ship.home)) || this.nearestBase(ship.x, ship.y);
  }

  /**
   * The base nearest a spot, or the nearest with a shipyard. With no shipyard anywhere, the
   * nearest of any. A layout always has a base (see `applyLayout`).
   */
  nearestBase(x: number, y: number, shipyard = false): Base {
    const base = this.baseOf(this.nearestDock(x, y, shipyard));
    if (!base) throw new Error("No station in the world");
    return base;
  }

  /** The field a base sits by: the one its spec names, or the nearest. */
  baseField(base: Base): MiningField {
    const { field } = base.spec;
    return (field !== undefined && this.miningFields().find((each) => each.id === field)) || this.miningFieldAt(base.body.x, base.body.y);
  }

  /**
   * Whether a base fields ships of its own, traffic and defenders: one with a shop does. A hole
   * like the moon port is a place to trade, with nobody of its own.
   */
  fieldsShips(base: Base): boolean {
    return hasPart(base.body, "shop");
  }

  /** A base's own defenders, docked at it. */
  private addDefenders(base: Base): void {
    if (!this.fieldsShips(base)) return;
    const dock = this.dockPoint(false, base.body);
    for (let i = 0; i < this.tuning.defenders; i++) this.addFighter(dock.x, dock.y, "defender", base.id);
  }

  /** The base whose station this is. */
  baseOf(station: Poi): Base | null {
    return this.bases.find((base) => base.body === station) ?? null;
  }

  /** The base a ship is docked at, or null. */
  baseAt(ship: Ship = this.ship): Base | null {
    const dock = this.dockedAt(ship);
    return dock ? this.baseOf(dock) : null;
  }

  /**
   * The base that serves a ship where it is (`docs/docking-plan.md`, step 3): the one it's docked
   * at, or else the one whose service ring it's passing slowly through. Null anywhere else.
   */
  servingBase(ship: Ship): Base | null {
    return this.baseAt(ship) ?? this.ringBase(ship);
  }

  /** The base that serves a ship: where it's docked or in a ring, or else its own. */
  private serviceBase(ship: Ship): Base {
    return this.servingBase(ship) ?? this.homeBaseOf(ship);
  }

  /**
   * Where an AI ship makes its stop at a station: docked there, or in its service ring, where
   * traffic does most of its business (`docs/docking-plan.md`, step 4). What a pilot decides once a
   * stay, it decides at either. The ring isn't a dock to anything that needs one.
   */
  stopAt(ship: Ship): Base | null {
    return this.servingBase(ship);
  }

  /**
   * The station whose service ring a ship is in, slower than `tuning.intakeSpeed`, or null. The ring refuels, rearms, repairs and takes ore, but it isn't
   * docking: no shop, and `dockedAt` doesn't see it.
   */
  ringBase(ship: Ship): Base | null {
    // The pirates keep to their own base: no station serves them.
    if (ship.faction === "pirate" || ship.hull <= 0 || this.isDocked(ship)) return null;
    for (const base of this.bases) {
      const station = base.body;
      const ring = ringOf(station);
      if (!ring) continue;
      const at = onBody(station, ring);
      if (Math.hypot(ship.x - at.x, ship.y - at.y) > ring.size) continue;
      // A ship's speed is already against what carries it: the station, this near.
      if (Math.hypot(ship.vx, ship.vy) >= this.tuning.intakeSpeed) continue;
      return base;
    }
    return null;
  }

  /** Whether a ship is where a station refuels, rearms and repairs it: home (docked, or a pirate in its base's ring), or in a service ring. */
  private servedHere(ship: Ship): boolean {
    return this.isHome(ship) || this.ringBase(ship) !== null;
  }

  /** The shop the player sees: the base they're docked at, or else the nearest. */
  shopBase(): Base {
    return this.serviceBase(this.ship);
  }

  private fitBase(base: Base): void {
    this.fitBody(base.body, base.spec);
    this.fitBaseParts(base);
  }

  /**
   * Reads a base's parts afresh: its layout's, with what it has grown on top. It doesn't move the
   * station, so it can be done mid-game, and the parts are a new array, which is what the caches of
   * its dock, berths, ring and pads go by. Factories at work keep their jobs.
   */
  private fitBaseParts(base: Base): void {
    const { body, spec } = base;
    // The size it has grown to counts for as long as the layout says it grows to that.
    if (base.size !== null && base.size !== spec.growsTo) base.size = null;
    if (base.growingTo && (base.growingTo.frame !== spec.growsTo || base.size !== null)) this.dropFrameSite(base);
    body.frame = base.size ?? spec.frame ?? STATION_FRAME;
    // The layout wins: what the station grew on a mount the layout has since filled is gone.
    base.grown = grownKept(body.frame, spec.parts, base.grown);
    body.parts = this.partsOn(base, body.frame);
    const { expansion } = base;
    const def = expansion && expansionDef(expansion.id);
    // One under way on a mount since filled goes on at another, if the station still has a use and a place for it.
    if (expansion && (!def || expansionRefusal(def, body.frame, body.parts) !== null)) base.expansion = null;
    else if (expansion && def && (body.parts.some((part) => part.mount === expansion.mount) || !hullMounts(body.frame).some((mount) => mount.id === expansion.mount))) {
      expansion.mount = freeMount(def, body.frame, body.parts)!;
    }
    this.syncFactories(base);
  }

  /** The parts a base has on a frame: its layout's, with what it has grown on top. A new list each time. */
  private partsOn(base: Base, frame: ShipModel): FramePart[] {
    const overrides = withGrown(base.spec.parts, base.grown);
    return placeInterior(frame, resolveParts(frame, overrides), overrides, this.tuning.interiorCell, base.spec.name || base.id);
  }

  /** Puts a place where its orbits say now, with its spec's carrying. */
  private fitPlace(poi: Poi, spec: { orbits: Orbit[]; rings?: OrbitRing[]; carryFull: number; carryNone: number }): void {
    const at = orbitsAt(spec.orbits, this.clock);
    poi.orbits = spec.orbits;
    poi.rings = spec.rings;
    poi.carry = { full: spec.carryFull, none: Math.max(spec.carryFull, spec.carryNone) };
    poi.x = poi.px = at.x;
    poi.y = poi.py = at.y;
  }

  /**
   * Puts a body's place where its orbits say now, and the body at its offset from it. The carrying
   * is the body's: it carries from where it actually is, so a pushed station takes its field along.
   * Its parts are read apart from this: a station's by `fitBaseParts`, the pirate base's by `fitPirateBase`.
   */
  private fitBody(body: FrameBody, spec: { frame?: ShipModel; orbits: Orbit[]; rings?: OrbitRing[]; carryFull: number; carryNone: number }): void {
    const { place, offset } = body;
    const at = orbitsAt(spec.orbits, this.clock);
    place.orbits = spec.orbits;
    place.rings = spec.rings;
    place.x = place.px = at.x;
    place.y = place.py = at.y;
    body.frame = spec.frame ?? body.frame;
    body.orbits = spec.orbits;
    body.rings = spec.rings;
    body.carry = { full: spec.carryFull, none: Math.max(spec.carryFull, spec.carryNone) };
    body.x = body.px = place.x + offset.x;
    body.y = body.py = place.y + offset.y;
  }

  /** Moves a place along its orbits to the clock, for one tick. */
  private moveOnRails(place: { x: number; y: number; px: number; py: number }, orbits: Orbit[]): void {
    place.px = place.x;
    place.py = place.y;
    const at = orbitsAt(orbits, this.clock);
    place.x = at.x;
    place.y = at.y;
  }

  /** Turns a field or a body by its own spin, for one tick. */
  private spin(poi: Poi, rotationPeriod: number, dt: number): void {
    poi.prevRotation = poi.rotation;
    poi.turn = orbitRate(rotationPeriod) * dt;
    poi.rotation += poi.turn;
  }

  /** Moves a field along its orbits to the clock, and turns it, for one tick: a field is its own place. */
  private movePlace(poi: Poi, spec: { orbits: Orbit[]; rotationPeriod: number }, dt: number): void {
    this.moveOnRails(poi, spec.orbits);
    this.spin(poi, spec.rotationPeriod, dt);
  }

  /** Moves a body's place along its rails, the body with it at its offset, and turns the body by its own spin. */
  private moveBody(body: FrameBody, spec: { orbits: Orbit[]; rotationPeriod: number }, dt: number): void {
    this.moveOnRails(body.place, spec.orbits);
    body.px = body.x;
    body.py = body.y;
    body.x = body.place.x + body.offset.x;
    body.y = body.place.y + body.offset.y;
    this.spin(body, spec.rotationPeriod, dt);
  }

  /** Every field with its size. */
  private rockFields(): { poi: Poi; radius: number }[] {
    return this.extraFields.map(({ poi, spec }) => ({ poi, radius: spec.radius }));
  }

  /**
   * The fields whose rocks are out in the world, with where each is in `rockFields`. A
   * sleeping field's rocks are kept with it, so no loose rock is ever in one: each rock
   * only looks among these for its field, however many fields there are.
   */
  private awakeRockFields(): { poi: Poi; radius: number; index: number }[] {
    const ids = this.extraFields.map((extra) => extra.spec.id);
    return this.rockFields()
      .map((field, index) => ({ ...field, index }))
      .filter((field) => !this.sleeping.has(ids[field.index]));
  }

  /** Every field there is to mine, in the layout's order. */
  miningFields(): MiningField[] {
    // Asked for per rock and per ship, so worked out once a tick.
    const cache = this.miningCache;
    if (cache && cache.clock === this.clock && cache.extras === this.extraFields) return cache.fields;
    const fields = this.extraFields.map(({ poi, spec }) => ({ id: spec.id, poi, radius: spec.radius, full: spec.rocks }));
    this.miningCache = { clock: this.clock, extras: this.extraFields, fields };
    return fields;
  }

  /** The field by a ship's own base: where its pilot works when it has picked no other. */
  ownField(ship: Ship): MiningField {
    return this.baseField(this.homeBaseOf(ship));
  }

  /** The field whose edge is nearest a spot. */
  miningFieldAt(x: number, y: number): MiningField {
    const fields = this.miningFields();
    return fields[this.fieldAt(fields, x, y)];
  }

  /** Whether a rock belongs to a field: it's nearer that field's edge than any other's. */
  rockIn(field: MiningField, rock: Rock): boolean {
    if (this.extraFields.length <= 1) return true;
    return this.miningFieldAt(rock.x, rock.y).id === field.id;
  }

  /** Whether a field has been mined down below the share that's worth the trip. */
  fieldEmpty(field: MiningField): boolean {
    let count = 0;
    const sleeping = this.sleeping.get(field.id);
    if (sleeping?.fresh !== undefined) {
      count = this.fieldMake(field.id).count;
    } else if (sleeping) {
      for (const rock of sleeping.rocks) if (!rock.arriving) count++;
    } else {
      for (const rock of this.rocks) if (!rock.arriving && this.rockIn(field, rock)) count++;
    }
    return count < field.full * this.tuning.fieldEmptyShare;
  }

  /**
   * Where to steer for on the way from one spot to another so as to stay out of every
   * body's pull, or null if the straight line is clear. It's the next corner of a path
   * round the first body in the way, from where the bodies are now. `extra` widens the keep-out
   * by that much, for a ship flying wider than its own hull, such as one with a rock in its clamp.
   * With `charted`, only bodies the player has charted count: the player's own pilots plan that way.
   */
  cornerToward(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    extra = 0,
    avoid: readonly NavObstacle[] = [],
    bodies = true,
    charted = false,
  ): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestAhead = Infinity;
    // Places it goes round (`docs/navigation-plan.md`): the first one met, body or place, goes first.
    const clearance = Math.max(0, this.tuning.navClearance) + extra;
    for (const place of avoid) {
      const ahead = Math.hypot(place.x - fromX, place.y - fromY);
      if (ahead >= bestAhead) continue;
      const corner = cornerRound(place, { x: fromX, y: fromY }, { x: toX, y: toY }, clearance);
      if (!corner) continue;
      bestAhead = ahead;
      best = corner;
    }
    for (const body of bodies ? this.bodies : []) {
      // The player's pilots plan only round what the chart has (`docs/uncharted-plan.md`).
      if (charted && !this.chartSeenBody(body)) continue;
      const at = bodyAt(body, this.clock);
      const keepOut = keepOutRadius(body) + extra;
      const from = { x: fromX - at.x, y: fromY - at.y };
      const to = { x: toX - at.x, y: toY - at.y };
      const ahead = Math.hypot(from.x, from.y);
      // The body met first along the way is the one to get round first.
      if (ahead >= bestAhead) continue;
      let corner: { x: number; y: number } | null = null;
      if (ahead < keepOut && Math.hypot(to.x, to.y) >= keepOut) {
        // Already inside: plan from straight out at the edge, and climb out first if the
        // way to the plan's next corner would take it any deeper.
        const out = { x: (from.x / ahead) * keepOut * 1.01, y: (from.y / ahead) * keepOut * 1.01 };
        const path = pathAround(out, to, keepOut);
        const next = path.bends ? path.points[1] : to;
        corner = closestApproach(from, next) < ahead * 0.99 ? out : next;
        if (corner === to) corner = null;
      } else {
        const path = pathAround(from, to, keepOut);
        if (path.bends) corner = path.points[1];
      }
      if (!corner) continue;
      bestAhead = ahead;
      best = { x: corner.x + at.x, y: corner.y + at.y };
    }
    return best;
  }

  /**
   * Every place set to round or keep out, as it stands now (`docs/navigation-plan.md`): a field or
   * a station by its reach circle, a cloud by its true ellipse, turned as it is. A cloud's hole and
   * gap count as solid. Worked out once a tick.
   */
  navPlaces(): NavObstacle[] {
    const from = [this.clouds, this.extraFields, this.bases, this.pirateSpec, this.pirateBase];
    const cache = this.navCache;
    if (cache && cache.clock === this.clock && cache.from.every((each, i) => each === from[i])) return cache.places;
    const places: NavObstacle[] = [];
    // Each with its chart key, as `chartKey` names it, written out here so the list stays cheap with many fields.
    const add = (id: string, nav: NavSetting | undefined, x: number, y: number, a: number, b: number, turn: number, chart?: string) => {
      if (nav === "round" || nav === "keep out") places.push({ id, nav, x, y, a, b, turn, ...(chart ? { chart } : {}) });
    };
    for (const { spec, poi } of this.extraFields) add(spec.id, spec.nav, poi.x, poi.y, spec.radius, spec.radius, 0, `chart:extra:${spec.id}`);
    for (const base of this.bases) add(base.id, base.spec.nav, base.body.x, base.body.y, base.body.reach, base.body.reach, 0, `chart:outpost:${base.spec.id}`);
    const pirates = this.pirateBase;
    if (pirates && this.pirateSpec) add("pirate base", this.pirateSpec.nav, pirates.x, pirates.y, pirates.reach, pirates.reach, 0, "chart:pirate base");
    for (const cloud of this.clouds) {
      if (cloud.nav !== "round" && cloud.nav !== "keep out") continue;
      const at = cloudAt(cloud, this.clock);
      add(cloud.id, cloud.nav, at.x, at.y, cloud.width / 2, cloud.height / 2, at.turn, `chart:cloud:${cloud.id}`);
    }
    this.navCache = { clock: this.clock, from, places };
    return places;
  }

  /**
   * The places a ship bound for `destination` goes round now: every one set to round or keep out,
   * less any whose shape holds the destination, since that is where it's going. With `charted`, only
   * places the player has charted: the player's own pilots plan that way (`docs/uncharted-plan.md`).
   */
  navObstaclesFor(destination: { x: number; y: number }, charted = false): NavObstacle[] {
    const places = this.navPlaces();
    if (places.length === 0) return places;
    return places.filter((place) => (!charted || !place.chart || this.discovered.has(place.chart)) && !insideObstacle(place, destination.x, destination.y));
  }

  /** Whether a spot is inside a place set to keep out: nobody picks it while there's another choice. */
  keptOut(x: number, y: number): boolean {
    const places = this.navPlaces();
    return places.length > 0 && places.some((place) => place.nav === "keep out" && insideObstacle(place, x, y));
  }

  /**
   * Whether a miner passes a spot over: inside a place set to keep out, or in flammable cloud,
   * whatever that cloud's own setting (`docs/cloud-hazards-plan.md`, step 3). The rocks under a
   * flammable cloud are left to the player.
   */
  keptOutOfMining(x: number, y: number): boolean {
    return this.keptOut(x, y) || (this.clouds.length > 0 && this.cloudsAt(x, y).flammable > 0);
  }

  /**
   * The choices left once those inside a keep-out place are dropped, or all of them when none would
   * be left. With `mining`, flammable cloud counts as keep out too (`keptOutOfMining`).
   */
  choosable<T>(options: readonly T[], at: (option: T) => { x: number; y: number }, mining = false): T[] {
    if (options.length < 2 || (this.navPlaces().length === 0 && !(mining && this.clouds.length > 0))) return [...options];
    const open = options.filter((option) => {
      const spot = at(option);
      return !(mining ? this.keptOutOfMining(spot.x, spot.y) : this.keptOut(spot.x, spot.y));
    });
    return open.length > 0 ? open : [...options];
  }

  /**
   * A path from `from` to `to` round every place a ship bound there goes round, one after another,
   * as a trip record plans it once when it sets out (`docs/navigation-plan.md`).
   */
  navRoute(from: { x: number; y: number }, to: { x: number; y: number }, destination = to): { x: number; y: number }[] {
    const avoid = this.navObstaclesFor(destination);
    if (avoid.length === 0) return [from, to];
    return routeRound(avoid, from, to, Math.max(0, this.tuning.navClearance));
  }

  /**
   * Moves a ship that is somewhere it shouldn't be out of every place it goes round: to where its
   * path crosses the edge, whichever crossing is nearer along the way, plus the clearance. Used where
   * a record is placed, so a ship never comes into view inside one. Returns whether it moved it.
   */
  leavePlaces(ship: { x: number; y: number }, path: readonly { x: number; y: number }[], destination: { x: number; y: number }): boolean {
    if (this.navPlaces().length === 0) return false;
    const clearance = Math.max(0, this.tuning.navClearance);
    let moved = false;
    for (const place of this.navObstaclesFor(destination)) {
      if (!insideObstacle(place, ship.x, ship.y)) continue;
      const out = leaveAlong(place, path, ship, clearance);
      ship.x = out.x;
      ship.y = out.y;
      moved = true;
    }
    return moved;
  }

  /** Whether a ship bound for `destination` is inside a place it goes round: what the dev panel's Nav count watches. */
  insideAvoided(x: number, y: number, destination: { x: number; y: number }): boolean {
    return this.navObstaclesFor(destination).some((place) => insideObstacle(place, x, y));
  }

  /** How many flown AI ships are inside a place set to round or keep out right now, for the dev panel. Some may be going there. */
  devNavInsideNow(): number {
    const places = this.navPlaces();
    if (places.length === 0) return 0;
    let count = 0;
    for (const pilot of this.pilots) {
      if (pilot.ship.hull <= 0) continue;
      if (places.some((place) => insideObstacle(place, pilot.ship.x, pilot.ship.y))) count++;
    }
    return count;
  }

  /** The circle round a body that a route keeps out of, as it stands now or at a time on the clock. */
  keepOutAt(body: SolidBody, time = this.clock): { x: number; y: number; radius: number } {
    const at = bodyAt(body, time);
    return { x: at.x, y: at.y, radius: keepOutRadius(body) };
  }

  /** The field a spot belongs to: the one whose edge is nearest. */
  private fieldAt(fields: { poi: Poi; radius: number }[], x: number, y: number): number {
    if (fields.length === 1) return 0;
    let best = 0;
    let bestDistance = Infinity;
    fields.forEach(({ poi, radius }, i) => {
      const distance = Math.hypot(x - poi.x, y - poi.y) - radius;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    });
    return best;
  }

  /** The pirate base where the layout puts it, if the layout has one and the world has pirates. */
  private placePirateBase(): void {
    const spec = this.pirateSpec;
    if (!spec || this.tuning.pirates <= 0) {
      this.pirateBase = null;
      return;
    }
    const body = this.makeBody("pirate base", spec.frame ?? PIRATE_BASE_FRAME, PIRATE_BASE_RADIUS, (spec.spinPhase ?? 0) + orbitRate(spec.rotationPeriod) * this.clock);
    this.fitPirateBase(body, spec);
    this.pirateBase = body;
  }

  /** Puts the pirate base's body where its spec says, with its parts. */
  private fitPirateBase(body: FrameBody, spec: PirateBaseSpec): void {
    this.fitBody(body, spec);
    body.parts = resolveParts(body.frame);
  }

  /** A body at the middle, turned to `rotation`, on a place at the middle, until its spec puts them where they go. */
  private makeBody(name: FrameBody["name"], frame: ShipModel, reach: number, rotation: number): FrameBody {
    const place: Place = { x: 0, y: 0, px: 0, py: 0, orbits: [] };
    return { ...this.makePoi(name, reach, rotation), name, frame, place, offset: { x: 0, y: 0 }, parts: resolveParts(frame) };
  }

  /** A place at the middle, turned to `rotation`, until its spec puts it where it goes. */
  private makePoi(name: Poi["name"], reach: number, rotation = 0): Poi {
    return { name, x: 0, y: 0, px: 0, py: 0, rotation, prevRotation: rotation, reach, turn: 0, carry: { full: 0, none: 0 } };
  }

  private makePilot(x: number, y: number, model: ShipModel = "racer"): DronePilot {
    const controls = { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false };
    return new DronePilot(this.makeShip(x, y, controls, model));
  }

  private addDrone(x: number, y: number, model: ShipModel = "racer"): DronePilot {
    const drone = this.makePilot(x, y, model);
    if (this.extraFields.length > 0) drone.working = this.ownField(drone.ship).id;
    this.drones.push(drone);
    return drone;
  }

  /** Traffic flies as it starts out, and doesn't buy anything or grow in number. Its base is the first unless given. */
  private addTraffic(x: number, y: number, model: ShipModel, home: string | null = null): DronePilot {
    const pilot = this.makePilot(x, y, model);
    pilot.ship.home = home;
    pilot.buys = "upgrades";
    pilot.flees = true;
    // It starts out working the field by its own base.
    if (this.extraFields.length > 0) pilot.working = this.ownField(pilot.ship).id;
    this.traffic.push(pilot);
    return pilot;
  }

  /** The hull's own fit, with reverse and strafe thrusters on top: six thrusters and its guns. */
  private addFighter(x: number, y: number, faction: Faction, home: string | null = null, model: ShipModel = "racer"): FighterPilot {
    const ship = this.makeShip(
      x,
      y,
      { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false },
      model,
    );
    ship.faction = faction;
    ship.home = home;
    for (const subtype of ["reverse", "strafe"] as const) {
      const id = cheapestOf(subtype);
      if (id) fitPart(ship, id);
    }
    const pilot = new FighterPilot(ship);
    this.fighters.push(pilot);
    return pilot;
  }

  /** Where a ship docks: its faction's own place, now or as of the previous tick. */
  homeOf(ship: Ship | null, faction = ship?.faction, previous = false): { x: number; y: number } {
    const pirates = this.pirateBase;
    if (faction === "pirate" && pirates) {
      return previous ? { x: pirates.px, y: pirates.py } : { x: pirates.x, y: pirates.y };
    }
    const base = ship ? this.homeBaseOf(ship) : this.nearestBase(this.field.x, this.field.y);
    return this.dockPoint(previous, base.body);
  }

  /** Whether a ship is where it can sell and repair. */
  isHome(ship: Ship): boolean {
    const base = this.pirateBase;
    if (ship.faction === "pirate" && base) {
      // Home is inside its docking ring.
      const dock = zoneOf(base);
      if (!dock) return false;
      const at = onBody(base, dock);
      return Math.hypot(ship.x - at.x, ship.y - at.y) < dock.size;
    }
    return this.isDocked(ship);
  }

  /**
   * A box pick's kind test: rocks are rocks, ships are ships, and everything is everything.
   * A station and something loose count as everything, as there's no kind that names them.
   */
  private isKind(picks: BoxPicks, target: Targetable): boolean {
    if (picks === "everything") return true;
    if (picks === "ships") return "model" in target;
    return !("model" in target) && !("spec" in target) && !("item" in target);
  }

  /** The targetable things the box from one world spot to the other catches: centres inside it, nearest the ship first. */
  caughtInBox(ship: Ship, from: { x: number; y: number }, to: { x: number; y: number }): Targetable[] {
    const picks = pickOf(ship.tweaks, "targeting", "boxPicks") as BoxPicks;
    const left = Math.min(from.x, to.x);
    const right = Math.max(from.x, to.x);
    const top = Math.min(from.y, to.y);
    const bottom = Math.max(from.y, to.y);
    const near = (target: Targetable) => Math.hypot(targetSpot(target).x - ship.x, targetSpot(target).y - ship.y);
    return this.targetables()
      .filter((target) => target !== ship && this.isKind(picks, target) && this.inRange(ship, target))
      .filter((target) => {
        const spot = targetSpot(target);
        return spot.x >= left && spot.x <= right && spot.y >= top && spot.y <= bottom;
      })
      .sort((a, b) => near(a) - near(b));
  }

  /** Every pickable thing in the world: rocks, stations, loose ore and items, and ships. A rock a
   * clamp or a catch holds is nobody's to pick. */
  targetables(): Targetable[] {
    return [...this.rocks.filter((rock) => !rock.held), ...this.bases, ...this.ores, ...this.loot, ...this.ships];
  }

  /** Whether a thing is still in the world to be picked, and so still worth keeping as a target. */
  targetAlive(target: Targetable): boolean {
    if ("spec" in target) return this.bases.includes(target);
    if ("model" in target) return this.ships.includes(target);
    if ("item" in target) return this.ores.includes(target) || this.loot.includes(target);
    return this.rocks.includes(target);
  }

  /** Whether a target is within the lock range of a ship. */
  inRange(ship: Ship, target: Targetable): boolean {
    const spot = targetSpot(target);
    return Math.hypot(spot.x - ship.x, spot.y - ship.y) <= this.tuning.targetRange;
  }

  /**
   * Whether a ship may pick this: anything in the world but a rock a clamp or a station's catch
   * holds, which isn't its to shoot at (`docs/clamp-tow-plan.md`).
   */
  pickable(target: Targetable): boolean {
    return !isRock(target) || !target.held;
  }

  /** The main target: the first picked, or null when there's none. */
  mainTarget(ship: Ship): Targetable | null {
    return ship.targets[0] ?? null;
  }

  /**
   * A plain left click. A thing not picked becomes the only target; a picked one moves to the
   * front of the queue, becoming the main target, and the rest of the queue stays. A click on
   * nothing clears it all.
   */
  selectTarget(ship: Ship, target: Targetable | null): void {
    if (!target) {
      ship.targets = [];
      return;
    }
    // A thing out of the lock range, or gone, isn't picked; it doesn't clear what is.
    if (target === ship || !this.pickable(target) || !this.targetAlive(target) || !this.inRange(ship, target)) return;
    const at = ship.targets.indexOf(target);
    if (at < 0) {
      ship.targets = [target];
      return;
    }
    if (at === 0) return;
    ship.targets.splice(at, 1);
    ship.targets.unshift(target);
  }

  /** Ctrl and a left click: adds the thing to the queue, or takes it out. */
  toggleTarget(ship: Ship, target: Targetable | null): void {
    if (!target || target === ship) return;
    const at = ship.targets.indexOf(target);
    if (at >= 0) {
      ship.targets.splice(at, 1);
      return;
    }
    if (!this.pickable(target) || !this.targetAlive(target) || !this.inRange(ship, target)) return;
    ship.targets.push(target);
  }

  /** A box: its catch, nearest first. A plain box replaces the queue, Ctrl adds to it. */
  boxTargets(ship: Ship, from: { x: number; y: number }, to: { x: number; y: number }, add: boolean): void {
    const caught = this.caughtInBox(ship, from, to);
    ship.targets = add ? [...ship.targets, ...caught.filter((target) => !ship.targets.includes(target))] : caught;
  }

  /** Nothing picked any more. */
  clearTargets(ship: Ship): void {
    ship.targets = [];
  }

  /**
   * Keeps a ship's targets true: a rock that broke has handed over to its pieces already, and
   * what's gone from the world, too far off, or without Targeting loaded drops out here.
   */
  private upkeepTargets(pilots: { ship: Ship }[]): void {
    // Almost always nothing is picked; the check costs nothing until something is.
    if (this.ship.targets.length > 0) this.upkeepShipTargets(this.ship);
    for (const pilot of pilots) if (pilot.ship.targets.length > 0) this.upkeepShipTargets(pilot.ship);
  }

  /** One ship's targets, kept: what left the world, what's past the lock range, and no Targeting. */
  private upkeepShipTargets(ship: Ship): void {
    if (!ship.parts.has("targeting")) {
      ship.targets = [];
      return;
    }
    const main = ship.targets[0] ?? null;
    ship.targets = ship.targets.filter((target) => this.targetAlive(target) && this.inRange(ship, target));
    this.settleMain(ship, main);
  }

  /**
   * The main target went, by whatever path (mined out, picked up, out of range, broken): the
   * "Next main target" tweak says which of the rest takes its place. Only the head of the queue
   * moves, so the queue itself stays in the order it was picked in.
   */
  private settleMain(ship: Ship, went: Targetable | null): void {
    if (!went || ship.targets.length === 0 || ship.targets[0] === went) return;
    const rule = pickOf(ship.tweaks, "targeting", "nextMain") as MainPick;
    const next = this.pickMain(ship, ship.targets, rule);
    if (!next || next === ship.targets[0]) return;
    ship.targets.splice(ship.targets.indexOf(next), 1);
    ship.targets.unshift(next);
  }

  /**
   * Which of these the main target should be, by one rule: the next in the queue, the closest,
   * the smallest angle off the nose, or the one on a course to pass closest soonest (among those
   * that won't come near, the nearest). Ties keep the queue's order.
   */
  private pickMain(ship: Ship, queue: Targetable[], rule: MainPick): Targetable | null {
    if (queue.length === 0) return null;
    if (rule === "picked") return queue[0];
    const away = (target: Targetable) => Math.hypot(targetSpot(target).x - ship.x, targetSpot(target).y - ship.y);
    if (rule === "nearest") return queue.reduce((best, each) => (away(each) < away(best) ? each : best));
    if (rule === "front") {
      return queue.reduce((best, each) => {
        const off = offNose(ship, each);
        const bestOff = offNose(ship, best);
        if (off < bestOff - 1e-9) return each;
        return Math.abs(off - bestOff) <= 1e-9 && away(each) < away(best) ? each : best;
      });
    }
    // Collision: the same sum Relative lines uses, looked as far ahead as its own tweak does.
    const mine: Motion = { x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy, radius: SHIP_RADIUS };
    const ahead = queue
      .map((target) => ({ target, near: closestMeeting(motionOf(target), mine, this.tuning.collideSeconds) }))
      .filter((each) => each.near.distance <= targetSpot(each.target).radius + SHIP_RADIUS);
    if (ahead.length === 0) return this.pickMain(ship, queue, "nearest");
    return ahead.reduce((best, each) => (each.near.at < best.near.at ? each : best)).target;
  }

  /**
   * Whose ship this is, however many owners up: itself when nobody owns it, so two ownerless
   * ships are nobody's together. A player and their drones are one.
   */
  private ownerRoot(ship: Ship): Ship {
    let at = ship;
    while (at.owner) at = at.owner;
    return at;
  }

  /** How far Auto targeting reaches, by its "Max range" tweak: never past the lock range. */
  private autoTargetRange(ship: Ship): number {
    const wide = AUTO_TARGET_RANGES[pickOf(ship.tweaks, "autoTarget", "maxRange")];
    return Math.min(wide ?? this.tuning.targetRange, this.tuning.targetRange);
  }

  /** Whether Auto targeting's "Picks" tweak names this: rocks, anything loose, or ships. */
  private autoTargetKind(ship: Ship, target: Targetable): boolean {
    const picks = pickOf(ship.tweaks, "autoTarget", "picks") as AutoTargetPicks;
    if (picks === "ships") return "model" in target;
    if (picks === "ore") return "item" in target;
    return isRock(target);
  }

  /**
   * The one thing Auto targeting picks once nothing picked is inside its Max range, or null when
   * there's nothing new in reach: rocks, loose ore or ships by its "Picks" tweak, never itself, a
   * ship it shares an owner with (a drone, or its own owner) or a station. Ranked by Targeting's
   * "Next main target" rule; "In order picked" reads as nearest, there being no order to keep.
   */
  private autoTargetPick(ship: Ship): Targetable | null {
    const reach = this.autoTargetRange(ship);
    const mine = this.ownerRoot(ship);
    const near = this.targetables().filter(
      (target) =>
        target !== ship &&
        !ship.targets.includes(target) &&
        this.pickable(target) &&
        this.autoTargetKind(ship, target) &&
        !("model" in target && this.ownerRoot(target) === mine) &&
        Math.hypot(targetSpot(target).x - ship.x, targetSpot(target).y - ship.y) <= reach,
    );
    const rule = pickOf(ship.tweaks, "targeting", "nextMain") as MainPick;
    return this.pickMain(ship, near, rule === "picked" ? "nearest" : rule);
  }

  /**
   * Auto targeting: once a second (it looks over everything, so not every tick), a ship in flight
   * with nothing picked inside its Max range picks the nearest new thing in reach, behind whatever
   * is already picked. What the player picks stays where it is, the main target most of all: the
   * program never moves the head, so it stays blind to what reads the queue.
   */
  private autoTarget(ships: Ship[], dt: number): void {
    for (const ship of ships) {
      if (!ship.parts.has("autoTarget") || !ship.parts.has("targeting")) continue;
      const left = (this.autoTargetWaits.get(ship) ?? 0) - dt;
      if (left > 0) {
        this.autoTargetWaits.set(ship, left);
        continue;
      }
      this.autoTargetWaits.set(ship, AUTO_TARGET_SECONDS);
      if (!this.programsFly(ship) || this.pickedInReach(ship)) continue;
      const pick = this.autoTargetPick(ship);
      if (pick) ship.targets.push(pick);
    }
  }

  /**
   * Whether anything picked is inside Auto targeting's Max range. Its own reach, not the lock
   * range: a pick gone stale behind the ship is no reason to keep the search off.
   */
  private pickedInReach(ship: Ship): boolean {
    const reach = this.autoTargetRange(ship);
    return ship.targets.some(
      (target) => Math.hypot(targetSpot(target).x - ship.x, targetSpot(target).y - ship.y) <= reach,
    );
  }

  /**
   * The pilot changes how one of its programs works, loaded or only owned. This is not a dock
   * act: a pick can change in flight. A tweak that repeats per mount takes the mount it's for.
   * False when the pilot doesn't own the program, or the tweak or the option doesn't exist.
   */
  setTweak(ship: Ship, programId: PartId, tweakId: string, optionId: string, mount?: MountId): boolean {
    if (!ship.software.has(programId)) return false;
    return setTweakPick(ship.tweaks, programId, tweakId, optionId, mount);
  }

  /** The pilots whose ships are flown tick by tick: a record far off isn't one. */
  get pilots(): (DronePilot | FighterPilot | LanePilot)[] {
    return [
      ...this.drones,
      ...this.traffic.filter((pilot) => !pilot.record),
      ...this.fighters.filter((pilot) => !pilot.record),
      ...this.laneHaulers.filter((pilot) => !pilot.record),
    ];
  }

  /**
   * Every ship out in the world, the player's included, except while it rides a hauler
   * (`docs/lane-stops-ride-plan.md`, step 4): then it's cargo, not a ship anyone pulls, shoots,
   * steers round or picks.
   */
  get ships(): Ship[] {
    const ships: Ship[] = this.ship.riding ? [] : [this.ship];
    for (const pilot of this.pilots) ships.push(pilot.ship);
    for (const pilot of this.bayDrones) ships.push(pilot.ship);
    return ships;
  }

  /**
   * What the clouds are doing at a point: how much of each effect a ship there takes, each 0 to 1
   * (`docs/clouds-plan.md`, step 2; grit, `docs/cloud-hazards-plan.md`).
   */
  cloudsAt(x: number, y: number): CloudAmounts {
    return this.clouds.length === 0 ? { ...NO_CLOUD_EFFECTS } : cloudEffects(this.clouds, this.clock, x, y);
  }

  /** What the clouds are doing to a ship: nothing at all to one in a dock, which is left out of them. */
  cloudsOn(ship: Ship): CloudAmounts {
    return this.isDocked(ship) ? { ...NO_CLOUD_EFFECTS } : this.cloudsAt(ship.x, ship.y);
  }

  /** Whether a ship is still in the world: flown, or a record waiting to be woken. */
  inWorld(ship: Ship): boolean {
    return (
      ship === this.ship ||
      this.drones.some((pilot) => pilot.ship === ship) ||
      this.traffic.some((pilot) => pilot.ship === ship) ||
      this.fighters.some((pilot) => pilot.ship === ship) ||
      this.laneHaulers.some((pilot) => pilot.ship === ship)
    );
  }

  /** Whether no rock stands between two points. */
  clearSight(fromX: number, fromY: number, toX: number, toY: number): boolean {
    if (!this.tuning.sightLines) return true;
    const dx = toX - fromX;
    const dy = toY - fromY;
    return this.rocks.every(
      (rock) => sweepCircle(fromX - rock.x, fromY - rock.y, dx, dy, rock.radius) === null,
    );
  }

  /**
   * Whether a shot from `ship` along `angle` reaches `distance` without passing another live
   * ship: one within its own radius and a shot's width of the line holds the shot
   * (`docs/wanted-plan.md`, step 3).
   */
  lineOfFireClear(ship: Ship, angle: number, distance: number): boolean {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const other of this.ships) {
      if (other === ship || other.hull <= 0 || this.sameSide(ship, other)) continue;
      const dx = other.x - ship.x;
      const dy = other.y - ship.y;
      const along = dx * cos + dy * sin;
      const across = -dx * sin + dy * cos;
      if (Math.abs(across) >= SHIP_RADIUS + SHOT_WIDTH) continue;
      if (along - SHIP_RADIUS > distance || along + SHIP_RADIUS < 0) continue;
      return false;
    }
    return true;
  }

  /** Whether the player has a line of sight to a ship, by the same rules ships use on each other. */
  playerSees(other: Ship): boolean {
    const { ship } = this;
    if (Math.hypot(other.x - ship.x, other.y - ship.y) > this.tuning.visionRange) return false;
    return this.clearSight(ship.x, ship.y, other.x, other.y);
  }

  /**
   * Puts items in a base's store out of nothing: how a designer's starting items arrive, and what
   * tests use. It is a hole in the item ledger (`itemFlow`) on purpose: nothing counts it.
   */
  stockItem(base: Base, id: PartId, n: number): void {
    this.addTo(base.stock, id, n);
  }

  /** Adds to (or takes from) a count in a map of counts, dropping the entry at zero. */
  private addTo(counts: Map<PartId, number>, id: PartId, by: number, who: StockWho = null): void {
    if (this.stockWatch) this.watchStock(counts, id, by, who);
    const next = (counts.get(id) ?? 0) + by;
    if (next > 0) counts.set(id, next);
    else counts.delete(id);
  }

  /** Tells the stock watch of a change to a count, when the count is a station's stock or ore store. */
  private watchStock(counts: Map<PartId, number>, id: PartId, by: number, who: StockWho): void {
    if (by === 0) return;
    const base = this.bases.find((each) => each.stock === counts || each.ore === counts);
    if (base) this.noteStock(base, id, by, who);
  }

  /** Tells the stock watch of a change to a station's stock, or holds it while an `attempt` may still undo it. */
  private noteStock(base: Base, id: PartId, by: number, who: StockWho): void {
    const held = this.stockHeld.at(-1);
    if (held) held.push([base, id, by, who]);
    else this.stockWatch?.(base, id, by, who);
  }

  /** Counts an item made or lost in the world's ledger (`itemFlow`). */
  private flow(id: PartId, by: number): void {
    const next = (this.itemFlow.get(id) ?? 0) + by;
    if (next === 0) this.itemFlow.delete(id);
    else this.itemFlow.set(id, next);
  }

  /** What a station pays for plain ore: its worth, by the standing ore contract. */
  plainOrePrice(): number {
    return this.price(SHIP, STATION, PLAIN_ORE);
  }

  /**
   * The parts a station's services use (`docs/starter-system-plan.md`, step 16): what a block is
   * made from, the stuff of hulls, rebuilds, repairs and projects. Read from the block's recipe.
   */
  serviceItems(): PartId[] {
    return (recipeFor(BLOCK)?.inputs ?? []).map((each) => each.item as PartId);
  }

  /** The parts a station with these on its shop's list uses: its services', and what its workshop makes them from. */
  private partsUsed(unlocked: readonly string[]): PartId[] {
    const out = new Set<PartId>(this.serviceItems());
    for (const recipe of recipesFor("workshop")) {
      if (!unlocked.includes(recipe.makes)) continue;
      for (const each of recipe.inputs) if (!isOreItem(each.item)) out.add(each.item as PartId);
    }
    return [...out];
  }

  /** The parts a base's services use that it holds, counted together: what its art shows piled up. */
  partsHeld(base: Base): number {
    return this.serviceItems().reduce((sum, id) => sum + this.stockOf(base, id), 0);
  }

  /**
   * The most of a part one run of a recipe its workshop may run takes in: a station keeps at least
   * that many, so the dearest thing it sells can be made.
   */
  private workshopNeed(base: Base, id: PartId): number {
    let most = 0;
    for (const recipe of recipesFor("workshop")) {
      if (!this.unlocked(recipe.makes as PartId, base)) continue;
      for (const each of recipe.inputs) if (each.item === id) most = Math.max(most, each.n);
    }
    return most;
  }

  /**
   * Whether a base asks for a part: every part the recipe of a module it sells takes in, and the
   * parts its repairs and projects use. It asks while it holds fewer than its target.
   */
  needsItem(base: Base, id: PartId): boolean {
    // What an expansion under way still needs, on top of the usual.
    if (this.growing(base)?.left.has(id) && this.stockOf(base, id) < this.goodsTarget(base, id)) return true;
    // Fuel, with fuel on, at a station that doesn't make its own: up to its stock target.
    if (id === FUEL && this.tuning.fuel) return !this.makesFuel(base) && this.stockOf(base, FUEL) < this.tuning.fuelStationTarget;
    if (this.serviceItems().includes(id) && this.stockOf(base, id) < this.tuning.stationPartsTarget) return true;
    const need = this.workshopNeed(base, id);
    return need > 0 && this.stockOf(base, id) < Math.max(this.tuning.itemTarget, need);
  }

  /**
   * Whether a base has an ore factory: the part that turns ore into parts, asked by what its
   * recipes take, not by name. A workshop is not one, though it may take an ore into what it
   * makes (the laser's crystals, `docs/laser-plan.md`, slice 3): it works to order, and keeps no stock.
   */
  hasOreFactory(base: Base): boolean {
    return base.factories.some((factory) => {
      const data = this.factoryData(base, factory);
      return !!data && data.kind !== "workshop" && recipesFor(data.kind).some((recipe) => recipe.inputs.some((each) => isOreItem(each.item)));
    });
  }

  /** Whether a base has a factory that makes an item from nothing: a hole that makes it. */
  private holeMakes(base: Base, id: string): boolean {
    return base.factories.some((factory) => {
      const data = this.factoryData(base, factory);
      return !!data && recipesFor(data.kind).some((recipe) => recipe.makes === id && recipe.inputs.length === 0);
    });
  }

  /** Whether a base makes its own fuel, so it never asks a hauler for any: the moon port's hole. */
  makesFuel(base: Base): boolean {
    return this.holeMakes(base, FUEL);
  }

  /** The fuel a base keeps in stock: its hole's own target for it, or a station's `fuelStationTarget`. */
  fuelTarget(base: Base): number {
    for (const factory of base.factories) {
      const data = this.factoryData(base, factory);
      if (!data || !recipesFor(data.kind).some((recipe) => recipe.makes === FUEL && recipe.inputs.length === 0)) continue;
      const target = targetOf(data, FUEL);
      if (Number.isFinite(target)) return target;
    }
    return this.tuning.fuelStationTarget;
  }

  /** How full a base's fuel stock is, against its target: what its tank art shows. */
  fuelShare(base: Base): number {
    const target = this.fuelTarget(base);
    const held = this.stockOf(base, FUEL);
    return target > 0 ? Math.min(1, held / target) : held > 0 ? 1 : 0;
  }

  /**
   * The first time the world runs with fuel on, every station that doesn't make its own gets its
   * stock target of fuel, as far as its storage has room. Like the items a station starts with
   * (`makeBase`), it comes from nowhere: a listed hole in the item ledger.
   */
  private stockFuel(): void {
    if (this.fuelStocked || !this.tuning.fuel) return;
    this.fuelStocked = true;
    for (const base of this.bases) {
      if (this.makesFuel(base)) continue;
      const room = Math.floor((this.storageFree(base) + 1e-9) / Math.max(volumeOf(FUEL), 1e-9));
      const add = Math.min(Math.ceil(this.tuning.fuelStationTarget - this.stockOf(base, FUEL)), room);
      if (add > 0) this.addTo(base.stock, FUEL, add, "start");
    }
  }

  /** Whether the player picks up a radio line: anything in range, and maydays and station news from anywhere. */
  hears(line: { x: number; y: number; mayday: boolean; broadcast?: boolean }): boolean {
    if (line.mayday || line.broadcast) return true;
    return Math.hypot(line.x - this.ship.x, line.y - this.ship.y) <= this.tuning.chatterRange;
  }

  /** A number from 0 to 1, from the same seeded generator as the rest of the world. */
  roll(): number {
    return this.random();
  }

  /** Keeps the same object, since the ship and the input code both hold it. */
  private resetPlayerControls(): void {
    Object.assign(this.controls, {
      thrust: 0,
      strafe: 0,
      turn: 0,
      fire: false,
      retro: false,
      stabilize: true,
    });
  }

  /**
   * Sends the player's ship to a world position, if it has the part. With a velocity it
   * arrives moving at that much on top of its velocity now. Returns whether it did.
   */
  orderMove(x: number, y: number, vx = 0, vy = 0): boolean {
    if (!this.ship.parts.has("clickMove")) return false;
    this.clickPilot.moveTo(this, x, y, vx, vy, this.tuning.dragAbsolute);
    return true;
  }

  /** Flies the ship in a straight line to a world position and stops, ignoring anything in the way. */
  orderMoveStraight(x: number, y: number): boolean {
    if (!this.ship.parts.has("clickMove")) return false;
    this.clickPilot.moveTo(this, x, y, 0, 0, false, true);
    return true;
  }

  /** Shifts the ship to a world position and leaves it moving just as it is now. Returns whether it did. */
  orderTranslate(x: number, y: number): boolean {
    if (!this.ship.parts.has("clickMove")) return false;
    this.clickPilot.moveTo(this, x, y, this.ship.vx, this.ship.vy, true);
    return true;
  }

  /** Adds to the drift of the current move's destination. Returns whether there was one. */
  orderNudge(vx: number, vy: number): boolean {
    return this.clickPilot.nudge(vx, vy);
  }

  /**
   * Sets a course for a place, if the ship has the autopilot: for the dock, at its berth;
   * for a field, just inside its edge; for the pirate base, inside its ring. The course
   * chases the place as it moves. With a rock in the clamp and Tow control loaded, a station
   * means its refinery pad instead. Returns whether it did.
   */
  orderTravel(poi: Poi): boolean {
    if (!this.autopilotOf(this.ship)) return false;
    if (poi.name === "station") {
      const base = this.baseOf(poi);
      if (base && this.orderDeliver(base)) return true;
      // To the spot off the mouth, or off the berth its hull docks at, else to the dock zone.
      const at = this.dockPoint(false, poi, this.ship);
      const dock = this.toStationAxes(at.x - poi.x, at.y - poi.y, poi);
      this.clickPilot.travelTo(poi, dock.x, dock.y);
    } else if (poi.name === "pirate base") {
      this.clickPilot.travelTo(poi, 0, 0, poi.reach / 2);
    } else {
      // A field, of either kind: stop near its edge, where the rocks start.
      this.clickPilot.travelTo(poi, 0, 0, poi.reach * 0.85);
    }
    return true;
  }

  /** Sets a course for a deposit, if the ship has the autopilot. */
  orderTravelDeposit(deposit: Deposit): boolean {
    if (!this.autopilotOf(this.ship)) return false;
    this.clickPilot.travelTo(deposit, 0, 0, 60);
    return true;
  }

  /**
   * Hands a station the rock in the clamp: Tow control flies the pair to its refinery pad and
   * lets go there. Answers whether that's what the click meant, which with a rock held and the
   * program loaded it does.
   */
  orderDeliver(base: Base): boolean {
    const { ship } = this;
    if (!ship.tow || isBlock(ship.tow) || !ship.parts.has("towControl") || !ship.parts.has("clickMove") || !this.refines(base)) return false;
    this.clickPilot.deliverTo(base.body);
    return true;
  }

  /**
   * Sets the block in the clamp into the deposit's project: Tow control flies the pair to the
   * site and lets it go. A click on a deposit, or on a station with its next frame beside it, means
   * this only with a block held that's for it.
   */
  orderPlace(at: Deposit | Base): boolean {
    const { ship } = this;
    const held = ship.tow;
    if (!held || !isBlock(held) || !ship.parts.has("towControl") || !ship.parts.has("clickMove")) return false;
    const site = held.site;
    const host = "frame" in site ? this.projectBase(site) : "guns" in site ? site.host : site;
    if (host !== at || !this.siteOpen(site)) return false;
    this.clickPilot.placeTo(this, site);
    return true;
  }

  /** Every place, for the chart: the game's own three, plus the designer's stations and fields. */
  allPois(): Poi[] {
    return this.pois;
  }

  /** Holds a facing, during a move's coasts and after it, or turns there if there's no move. */
  orderFace(angle: number): boolean {
    if (!this.ship.parts.has("clickTurn")) return false;
    this.clickPilot.face(this, angle);
    return true;
  }

  /** Cancels the order and coasts, or with no order, stops. Returns whether it did either. */
  orderStop(): boolean {
    if (this.clickPilot.active) {
      this.clickPilot.cancel();
      return true;
    }
    if (!this.ship.parts.has("clickMove")) return false;
    this.clickPilot.stop(this);
    return true;
  }

  private startX(): number {
    return this.field.x - this.field.reach - 200;
  }

  private makeShip(x: number, y: number, controls: Controls, model: ShipModel = "racer"): Ship {
    const ship = this.bareShip(x, y, controls, model);
    // Every new ship starts with its Keep ammo boxes' worth of full boxes for its guns.
    this.stockNewShip(ship);
    return ship;
  }

  private bareShip(x: number, y: number, controls: Controls, model: ShipModel): Ship {
    const fitting = newFitting(model, () => nextRandom(this.lookState));
    const tanks = fullTanks({ model, ...fitting });
    return {
      model,
      faction: null,
      shotFrom: null,
      x,
      y,
      px: x,
      py: y,
      vx: 0,
      vy: 0,
      controls,
      ...fitting,
      owner: null,
      credits: 0,
      earned: 0,
      upkeep: 0,
      repairTimer: 0,
      mendTimer: 0,
      trips: 0,
      news: [],
      newsFrom: null,
      wrecks: 0,
      damageTaken: 0,
      frame: this.field,
      frameShare: 1,
      carriedTurn: 0,
      carriedX: 0,
      carriedY: 0,
      prevCarriedX: 0,
      prevCarriedY: 0,
      burning: 0,
      unloadTimer: 0,
      angle: 0,
      prevAngle: 0,
      spin: 0,
      hull: hullMax(model),
      cooldown: 0,
      gunCooldowns: new Map(),
      reloads: new Map(),
      shotAgo: new Map(),
      turretAngles: {},
      prevTurretAngles: {},
      aim: null,
      targets: [],
      firing: new Map(),
      marked: false,
      wanted: false,
      pirateKilledAt: null,
      pirateKilledIn: null,
      home: null,
      destination: null,
      oreField: null,
      tow: null,
      dock: null,
      dockFor: null,
      dockIdle: false,
      critical: 0,
      burned: 0,
      burnTotal: 0,
      fuel: Object.values(tanks).reduce<number>((sum, held) => sum + (held ?? 0), 0),
      tankFuel: tanks,
      fuelCall: null,
      fuelFrom: null,
      loose: [],
    };
  }

  /**
   * A rebuilt ship starts in the dock it was rebuilt in: the nearest with a shipyard to
   * where it was wrecked. A pirate starts at its base.
   */
  private respawn(ship: Ship): void {
    if (ship === this.ship) this.clickPilot.cancel();
    const yard = this.nearestDock(ship.x, ship.y, true);
    const home = ship.faction === "pirate" ? this.homeOf(ship) : this.dockPoint(false, yard);
    ship.dock = null;
    ship.x = home.x;
    ship.y = home.y;
    ship.px = ship.x;
    ship.py = ship.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.prevAngle = 0;
    ship.spin = 0;
    ship.hull = hullMax(ship.model);
    ship.cooldown = 0;
    ship.gunCooldowns.clear();
    ship.reloads.clear();
    ship.shotAgo.clear();
    ship.hold = [];
    ship.loose = [];
    // A hull from the yard is a new ship: it comes with its full boxes, so a pilot in debt isn't
    // left with a dry gun and no way to earn (`docs/ammo-plan.md`).
    this.stockNewShip(ship);
    ship.unloadTimer = 0;
    ship.firing.clear();
    // A wrecked ship isn't holding anything any more.
    this.letGoTow(ship);
    // A new ship starts with a clean name.
    ship.marked = false;
    ship.wanted = false;
    // Rebuilt at a station with an interior: on a pad there, not in its box.
    const base = ship.faction === "pirate" ? null : this.baseOf(yard);
    // The player's pod is still on its way: nothing waits on a pad until it's in.
    if (base && !(ship === this.ship && this.down)) this.dockInside(ship, base);
  }

  /** Every part adds weight, which divides all of the ship's thrust. A towed rock adds all of its own. */
  shipWeight(ship: Ship): number {
    let weight = hullInfo(ship.model).weight ?? this.tuning.weight;
    for (const module of Object.values(ship.fit)) {
      if (!module) continue;
      const part = partOf(module.part);
      weight += (part.weight / (part.set ?? 1)) * this.tuning.partWeightScale;
    }
    const tow = ship.tow;
    if (tow) weight += this.rockMass(tow) * this.tuning.towMassScale;
    return weight;
  }

  /** How heavy a rock is on a ship's thrust: its size and nothing else. */
  rockMass(rock: { radius: number }): number {
    return (rock.radius * rock.radius) / 400;
  }

  /** Acceleration per unit of thrust: the ship's engine power divided by its weight. */
  shipResponse(ship: Ship): number {
    // The main thruster sets the power of them all, working or not: it's what feeds them.
    const main = mountsOf(ship)
      .filter((mount) => mount.role === "thrusterMain")
      .map((mount) => ship.fit[mount.id])
      .find((module) => module !== undefined);
    const part = main ? partOf(main.part) : null;
    const engine = (part ? part.engine : ship.model) === "floater" ? this.tuning.floaterEngine : (part?.power ?? 1);
    return engine / this.shipWeight(ship);
  }

  /**
   * The speed an AI pilot coasts at between places: the most its own thrust can stop it from
   * within the cruise room, so a weak hull, or one with a rock in tow, cruises slower. Its hull's
   * name has no say (Q-135).
   */
  cruiseSpeed(ship: Ship): number {
    return Math.sqrt(2 * this.tuning.thrust * this.shipResponse(ship) * this.tuning.cruiseRoom);
  }

  /**
   * What `amount` of a thing goes for from `seller` to `buyer`: the one price function
   * (`src/pricing.ts`), on this world's tuning. Screens call it to show a number; the code doing
   * the trade moves the credits.
   */
  price(seller: Side, buyer: Side, item: Priced, amount = 1): number {
    return priceOf(seller, buyer, item, amount, this.tuning);
  }

  /** Takes the layout's trade lanes: only those that can run here (`laneRuns`), whole or not at all. */
  setLanes(lanes: LaneSpec[]): void {
    const ids = new Set(this.bases.map((base) => base.id));
    this.lanes = lanes.filter((lane) => laneRuns(lane.stops, (id) => ids.has(id))).map((lane) => ({ ...lane, stops: [...lane.stops] }));
    this.laneRounds = new Map(this.lanes.map((lane) => [lane.id, this.laneLegs(lane.id).reduce((sum, leg) => sum + leg, 0)]));
    // A hauler already flying (from a save, or before a site was grounded) gets the engine its lane now needs.
    for (const hauler of this.laneHaulers) {
      const lane = this.lanes.find((each) => each.id === hauler.lane);
      if (lane) this.fitLaneEngine(hauler.ship, lane);
    }
  }

  /** A thing's own number, before any trade (`src/pricing.ts`). */
  worth(item: Priced): number {
    return worthOf(item, this.tuning);
  }

  /**
   * A station's market, for its goods quotes (`docs/lanes-prices-plan.md`): what it holds, ore
   * store and storage both, and its targets. A hole's is fixed: it trades every good at worth.
   */
  market(base: Base): Market {
    return {
      fixed: this.isHole(base),
      held: (id) => this.stockOf(base, id) + (base.ore.get(id) ?? 0),
      target: (id) => this.goodsTarget(base, id),
      bounds: (id) => this.priceBounds(base, id),
    };
  }

  // Prices from the hole (`docs/starter-system-plan.md`, steps 2 and 3): a station's spread on ore
  // and fuel is the cost of the distance to its hole, the carry.

  /**
   * A station's carry: the fuel of a lane hauler's round from it to the nearest hole on its lanes
   * (once round the lane, which for two stops is there and back), at the hole's fuel price, over the
   * share of a hauler's hold (`carryLoadShare`) that should pay for it. Credits a unit, each way.
   * Worked out from the lane's length and the rate a
   * hauler burns, whether or not fuel is on, so prices don't jump with the switch. Null for a hole,
   * or a station with no hauled lane to one.
   */
  carryOf(base: Base): number | null {
    if (this.isHole(base)) return null;
    const { tuning } = this;
    const load = tuning.carryLoadShare * tuning.haulerVolume;
    let best: number | null = null;
    for (const lane of this.lanesThrough(base)) {
      if (!lane.stops.some((id) => id !== base.id && this.isHole(this.bases.find((each) => each.id === id)!))) continue;
      const fuel = this.roundTripFuel(lane.id);
      const carry = load > 0 ? (fuel * tuning.fuelPrice) / load : 0;
      if (best === null || carry < best) best = carry;
    }
    return best;
  }

  /** The fuel a lane hauler burns once round a lane (there and back, for two stops), by the lane's length and a hauler's rate (the rate every hull nobody measured burns, as `fuelPerLength` has it). */
  roundTripFuel(lane: string): number {
    return ((this.laneRounds.get(lane) ?? 0) / 1000) * this.tuning.recordFuelFloater;
  }

  /**
   * A station's price bounds for a good (`docs/starter-system-plan.md`, step 3). Ore: it buys and
   * sells at no less than the hole's price less its carry (the floor), and pays no more than the
   * best a recipe it can run makes of one, after the other inputs at worth; ore it makes nothing
   * from is worth to it only its floor, and it passes it on to haulers at that, whatever its stock,
   * so a hauler's margin on it is the carry. Fuel: it sells at no less than the hole's price plus
   * its carry. Nothing else is bounded, and a station with no carry has no floors.
   */
  priceBounds(base: Base, id: PartId): Bounds {
    const carry = this.carryOf(base);
    if (isOreItem(id)) {
      const floor = carry === null ? undefined : this.worth(id) - carry;
      const made = this.oreMakes(base, id);
      const buyCap = made ?? floor;
      return { buyFloor: floor, sellFloor: floor, ...(buyCap === undefined ? {} : { buyCap }), ...(made === undefined && floor !== undefined ? { sellCap: floor } : {}) };
    }
    if (id === FUEL && carry !== null) return { sellFloor: this.tuning.fuelPrice + carry };
    return {};
  }

  /**
   * The most one of an ore brings in at a station, by the recipes its factories run that take it
   * in: what one run makes at worth, less the other inputs at worth, per ore. A factory made to
   * stock runs only what it has a target for: a Moon station making carbon fibre doesn't value its
   * carbon at what steel would bring. Undefined when it makes nothing from it.
   */
  private oreMakes(base: Base, id: PartId): number | undefined {
    let best: number | undefined;
    for (const factory of base.factories) {
      const data = this.factoryData(base, factory);
      if (!data || data.kind === "hole") continue;
      for (const recipe of recipesFor(data.kind)) {
        if (data.mode === "stock" && targetOf(data, recipe.makes) <= 0) continue;
        const takes = recipe.inputs.find((each) => each.item === id);
        if (!takes) continue;
        const others = recipe.inputs.reduce((sum, each) => (each === takes ? sum : sum + this.worth(each.item as PartId) * each.n), 0);
        const each = (this.worth(recipe.makes as PartId) * (recipe.yields ?? 1) - others) / takes.n;
        if (best === undefined || each > best) best = each;
      }
    }
    return best;
  }

  /** A station as a side in a trade, carrying its market. */
  at(base: Base): Side {
    return { kind: "station", base, market: this.market(base) };
  }

  /** What a station asks for one of a good now, unrounded: its quote, never below its sell floor. */
  quote(base: Base, id: PartId): number {
    return asksOf(this.market(base), id, this.tuning);
  }

  /** Whether a station buys a good: a hole buys anything, any other station only what it has a target for. Anything else isn't a good, and goes by its own rules. */
  buysHere(base: Base, id: PartId): boolean {
    return !isGood(id) || buysGood(this.market(base), id);
  }

  /** The goods a station trades, for its board's prices: any it holds one of, and any it buys. */
  goodsTraded(base: Base): PartId[] {
    return ITEMS.map((item) => item.id as PartId).filter((id) => isGood(id) && (this.heldAt(base, id) >= 1 || this.buysHere(base, id)));
  }

  // Traders (`docs/lanes-prices-plan.md`, step 4): traffic miners trade when a trade they know of
  // by news pays better than their mining, between any source and any station that buys.

  /**
   * What traffic carries on a trade: ore, and parts but fuel and blocks. Fuel and ammo would mix
   * with its own tanks and boxes; blocks go by clamp. Nothing brought by hand (`handCarried`).
   */
  tradesAsTraffic(id: PartId): boolean {
    // A crystal and its like are brought by whoever mines them, never bought to sell on.
    if (isHandCarried(id)) return false;
    const type = itemDef(id)?.type;
    return type === "ore" || (type === "part" && id !== FUEL && id !== BLOCK);
  }

  /** How many of an item would go into a ship's bay beside what's there, up to `most`. */
  bayRoomFor(ship: Ship, id: PartId, most: number): number {
    if (isOreItem(id)) return Math.min(most, this.cargoSpace(ship));
    const had = ship.hold.length;
    let count = 0;
    for (; count < most; count++) {
      const spot = this.holdSpotFor(ship, { part: id, wear: 0 });
      if (!spot) break;
      ship.hold.push(spot);
    }
    ship.hold.length = had;
    return count;
  }

  /** Whether traffic would buy from the pirates: not while marked, nor for a while after they killed it. */
  private dealsWithPirates(ship: Ship): boolean {
    const grudge = ship.pirateKilledAt !== null && this.clock - ship.pirateKilledAt < this.tuning.pirateGrudgeSeconds;
    return !!this.pirateBase && !ship.marked && !grudge;
  }

  /**
   * The best trade a traffic miner knows of from where it is: bought at a deposit or the pirate
   * base (their standing prices, which everyone knows) or a station (what its news says), and sold
   * at a station its news says buys it, for more. Each is worth its margin on as many as it can
   * carry and pay for (keeping `trafficBuffer`), over the trip there and on. Null: none pays.
   */
  bestTrade(pilot: DronePilot): TradePlan | null {
    const { ship } = pilot;
    const { tuning } = this;
    const purse = this.accountOf(ship).credits - tuning.trafficBuffer;
    if (purse <= 0) return null;
    const oldest = this.clock - tuning.newsLife;
    const prices = ship.news.filter((report) => isGoodsReport(report) && report.seen >= oldest && this.tradesAsTraffic(report.item));
    const byId = new Map(this.bases.map((base) => [base.id, base]));
    const sources: { source: TradePlan["source"]; at: Poi | Deposit; item: PartId; buy: number; stock: number }[] = [];
    for (const deposit of this.deposits) {
      if (!isBuilt(deposit.build) || !trades(deposit, "sells", PLAIN_ORE)) continue;
      sources.push({ source: deposit, at: deposit, item: PLAIN_ORE, buy: this.price(DEPOSIT, SHIP, PLAIN_ORE), stock: this.oreCount(deposit.ore) });
    }
    if (this.pirateBase && this.dealsWithPirates(ship) && trades(this.pirateBase, "sells", PLAIN_ORE)) {
      sources.push({ source: "pirate base", at: this.pirateBase, item: PLAIN_ORE, buy: this.price(PIRATES, SHIP, PLAIN_ORE), stock: this.oreCount(this.pirateOre) });
    }
    for (const report of prices) {
      const base = byId.get(report.base);
      if (base && report.price > 0) sources.push({ source: base, at: base.body, item: report.item, buy: report.price, stock: Infinity });
    }
    const room = new Map<PartId, number>();
    const roomFor = (id: PartId) => {
      if (!room.has(id)) room.set(id, this.bayRoomFor(ship, id, 1000));
      return room.get(id)!;
    };
    let best: TradePlan | null = null;
    for (const from of sources) {
      for (const report of prices) {
        if (report.item !== from.item || !(report.buys! > 0) || report.base === (from.source as Base).id) continue;
        const to = byId.get(report.base);
        const margin = report.buys! - from.buy;
        if (!to || margin <= 0) continue;
        // A trade is a choice: neither end inside a place set to keep out (`docs/navigation-plan.md`).
        if (this.keptOut(to.body.x, to.body.y) || this.keptOut(from.at.x, from.at.y)) continue;
        const count = Math.min(roomFor(from.item), from.buy > 0 ? Math.floor(purse / from.buy) : Infinity, from.stock);
        if (count < 1) continue;
        // Out of fuel range, it isn't a trade: there and on, on what's in the tank, with the margin
        // a pilot keeps for its trip home (`fuelReturn`), since a route bends round bodies.
        const length = Math.hypot(from.at.x - ship.x, from.at.y - ship.y) + Math.hypot(to.body.x - from.at.x, to.body.y - from.at.y);
        if (tuning.fuel && (length / 1000) * this.fuelPerLength(ship) * Math.max(1, tuning.fuelReturn) > ship.fuel) continue;
        const seconds = pilot.roughSeconds(this, ship, from.at) + pilot.roughSeconds(this, from.at, to.body) + TRADE_STOP_SECONDS;
        const rate = (margin * count) / seconds;
        if (!best || rate > best.rate) best = { source: from.source, to, item: from.item, count, buy: from.buy, sell: report.buys!, rate };
      }
    }
    return best;
  }

  /**
   * A trader buys up to `count` of a good at the station it's docked at, one at a time, while each
   * costs less than it means to sell it for and it keeps `trafficBuffer`. Returns how many it got.
   */
  traderBuy(ship: Ship, base: Base, id: PartId, count: number, sellFor: number): number {
    const account = this.accountOf(ship);
    let bought = 0;
    while (bought < count && this.heldAt(base, id) >= 1) {
      const price = this.price(this.at(base), SHIP, id);
      if (price >= sellFor || account.credits - price < this.tuning.trafficBuffer) break;
      if (this.placeInBay(ship, id) === 0) break;
      this.takeFrom(base, id, 1, ship);
      account.credits -= price;
      base.account.credits += price;
      this.meterSale(account, id, 1, price, base);
      bought++;
    }
    if (bought > 0) {
      if (isOreItem(id)) ship.oreField = null;
      this.events.push({ type: "sale", x: ship.x, y: ship.y });
    }
    return bought;
  }

  /**
   * A trader sells what it carries of a good to the station it's docked at, as long as the station
   * takes it, at whatever it pays now: a race lost to a filled shortage is the trader's loss. With
   * `anyway`, a station that doesn't buy it takes it into storage at its plain buy share, so a
   * load nobody wants doesn't sit in a bay for good. Returns how many it sold.
   */
  traderSell(ship: Ship, base: Base, id: PartId, anyway = false): number {
    const account = this.accountOf(ship);
    let sold = 0;
    for (let progress = true; progress; ) {
      progress = false;
      for (let i = ship.hold.length - 1; i >= 0; i--) {
        if (ship.hold[i].module.part !== id || this.floatingWithout(ship, i).length > 0) continue;
        const wants = this.takesFromHauler(base, id);
        if (!wants && !(anyway && this.storageFree(base) >= volumeOf(id) - 1e-9)) return sold;
        const price = wants ? this.price(SHIP, this.at(base), id) : this.price(SHIP, STATION, id);
        if (isOreItem(id) && !this.paysFor(base, price)) return sold;
        ship.hold.splice(i, 1);
        if (wants) this.putInto(base, id, ship);
        else this.addTo(base.stock, id, 1, ship);
        account.credits += price;
        base.account.credits -= price;
        this.flowMeter?.book(this.clock, { good: id, amount: 1, credits: price, from: this.actorOf(ship), to: this.actorAt(base), station: base.id });
        ship.earned += price;
        sold++;
        progress = true;
      }
    }
    if (sold > 0) this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return sold;
  }

  /** The traffic pilot flying a ship, if it's traffic. */
  trafficPilotOf(ship: Ship): DronePilot | null {
    return this.traffic.find((pilot) => pilot.ship === ship) ?? null;
  }

  /**
   * Where a miner leaving a field sells its ore (`docs/lanes-prices-plan.md`, step 4): the station
   * whose news says it pays best for what's aboard, less the trip at what its mining earns a
   * second, within fuel range, with its own home counted `homeOreBonus` higher. Null: the nearest,
   * as before, when that's the best or it knows no prices.
   */
  oreBuyer(pilot: DronePilot): Base | null {
    const { ship } = pilot;
    const { tuning } = this;
    const oldest = this.clock - tuning.newsLife;
    const aboard = new Map<PartId, number>();
    for (const placed of ship.hold) if (isOreItem(placed.module.part)) this.addTo(aboard, placed.module.part, 1);
    if (aboard.size === 0) return null;
    const rate = pilot.miningRate() ?? 0;
    const home = this.homeBaseOf(ship);
    const nearest = this.nearestBase(ship.x, ship.y);
    let best: Base | null = null;
    let bestScore = -Infinity;
    for (const base of this.bases) {
      const reports = ship.news.filter((report) => report.base === base.id && isGoodsReport(report) && report.seen >= oldest);
      let value = 0;
      for (const [id, count] of aboard) value += (reports.find((report) => report.item === id)?.buys ?? 0) * count;
      if (value <= 0) continue;
      // One inside a place set to keep out is passed over: home and the nearest are still there (`docs/navigation-plan.md`).
      if (base !== home && this.keptOut(base.body.x, base.body.y)) continue;
      // A station that says it isn't buying is no buyer, whatever its news said (step 5).
      if (!this.oreSale(base, ship).takes) continue;
      if (tuning.fuel && pilot.burnTo(this, base.body.x, base.body.y) > ship.fuel) continue;
      const score = value * (base === home ? 1 + tuning.homeOreBonus : 1) - pilot.roughSeconds(this, ship, base.body) * rate;
      if (score > bestScore) {
        bestScore = score;
        best = base;
      }
    }
    return best && best !== nearest ? best : null;
  }

  /**
   * Where traffic whose ore was refused takes it (`docs/starter-system-plan.md`, step 6): the
   * nearest station, never a hole, that buys what it carries now (room, credits, its trade point,
   * and not the station a traded load was bought at: `oreSale`), within its fuel, and whose fuel
   * there and home again, at the fuel price it would pay there, is at most `refusedFuelShare` of
   * what the load sells for there. Null: none, and it mines its hold full or waits at home.
   */
  refusedOreBuyer(pilot: DronePilot, excluded: ReadonlySet<string> = new Set()): Base | null {
    const { ship } = pilot;
    const home = this.homeBaseOf(ship);
    const aboard = new Set<PartId>();
    for (const placed of ship.hold) if (isOreItem(placed.module.part)) aboard.add(placed.module.part);
    for (const block of ship.loose) if (isOreItem(block.module.part)) aboard.add(block.module.part);
    let best: Base | null = null;
    let nearest = Infinity;
    for (const base of this.bases) {
      if (excluded.has(base.id) || this.isHole(base) || this.sinks(base)) continue;
      if (base !== home && this.keptOut(base.body.x, base.body.y)) continue;
      if (![...aboard].some((id) => trades(base.body, "buys", id))) continue;
      const distance = Math.hypot(base.body.x - ship.x, base.body.y - ship.y);
      if (distance >= nearest) continue;
      const sale = this.oreSale(base, ship);
      if (!sale.takes) continue;
      const there = pilot.burnTo(this, base.body.x, base.body.y);
      if (this.tuning.fuel && there > ship.fuel) continue;
      const back = base === home ? 0 : pilot.burnBetween(this, base.body, home.body);
      if ((there + back) * this.fuelUnitPrice(base) > sale.credits * this.tuning.refusedFuelShare + 1e-9) continue;
      best = base;
      nearest = distance;
    }
    return best;
  }

  /** Whether a station is a hole: it has a factory of the hole kind, whose recipes take nothing in. */
  isHole(base: Base): boolean {
    return base.factories.some((factory) => this.factoryData(base, factory)?.kind === "hole");
  }

  /**
   * How many of a good a station wants to hold, for its quote: ore where its trade point buys it
   * (`oreTarget`), the parts its services use (`stationPartsTarget`), fuel where it doesn't make its
   * own, with fuel on, the inputs its workshop's unlocked recipes take (`itemTarget`, or one run of
   * the recipe that takes the most), and what its to-stock factories
   * keep. The largest that applies; none, and it doesn't buy the good. What an expansion under way
   * still needs comes on top (`docs/station-growth-plan.md`).
   */
  goodsTarget(base: Base, id: PartId): number {
    const { tuning } = this;
    let target = 0;
    if (isOreItem(id) && trades(base.body, "buys", id)) target = tuning.oreTarget;
    if (this.serviceItems().includes(id)) target = Math.max(target, tuning.stationPartsTarget);
    if (id === FUEL && tuning.fuel && !this.makesFuel(base)) target = Math.max(target, this.fuelTarget(base));
    if (this.consumedItem(id)) target = Math.max(target, tuning.ammoTarget);
    const need = this.workshopNeed(base, id);
    if (need > 0) target = Math.max(target, tuning.itemTarget, need);
    let raised = 0;
    for (const factory of base.factories) {
      const data = this.factoryPart(base, factory);
      if (!data || data.mode !== "stock" || !recipesFor(data.kind).some((recipe) => recipe.makes === id)) continue;
      const each = targetOf(data, id);
      if (Number.isFinite(each)) target = Math.max(target, each);
      const now = this.withGrowth(base, data);
      if (now !== data && Number.isFinite(targetOf(now, id))) raised = Math.max(raised, targetOf(now, id));
    }
    const left = wholeLeft(this.growing(base)?.left.get(id) ?? 0) + (this.frameNeeds(base).get(id) ?? 0);
    return Math.max(target + left, raised);
  }

  /** What a unit of fuel costs at a dock: `fuelPrice`, by the station's fuel stock against its target like any good, never below its sell floor. A hole's, or none, is the flat price. */
  fuelUnitPrice(base: Base | null): number {
    const { fuelPrice } = this.tuning;
    if (!base || this.isHole(base)) return fuelPrice;
    const quoted = fuelPrice * stockFactor(this.market(base).held(FUEL), this.goodsTarget(base, FUEL), this.tuning);
    // Never below the hole's price plus the carry (`docs/starter-system-plan.md`, step 3).
    return Math.max(quoted, this.priceBounds(base, FUEL).sellFloor ?? 0);
  }

  /** What the shop asks for a part, item or program: a whole one, or a whole set. At a station, a good goes by its quote. */
  partPrice(id: PartId, base?: Base | null): number {
    return this.price(base ? this.at(base) : STATION, SHIP, id, partOf(id).set ?? 1);
  }

  /** What a hull of this model costs from a yard: its frame and the parts it comes with. */
  hullPrice(model: ShipModel): number {
    return this.price(STATION, SHIP, { hull: model });
  }

  /**
   * What a station pays for the hull a ship flies, traded in: the frame, and each of the hull's
   * own parts still on its own mount, at its wear. A part of its own that was moved off isn't
   * counted, and neither is anything of the ship's own on top.
   */
  hullTradeIn(ship: Ship): number {
    const own = hullDefaults(ship.model);
    let value = this.price(SHIP, STATION, { frame: ship.model });
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (module && own[mount] === module.part) value += this.price(SHIP, STATION, module);
    }
    return value;
  }

  private blueprintTier(id: BlueprintId): number {
    if (hullOfBlueprintId(id) !== null) return 4;
    if (isProject(id)) return 3;
    return id === "drone" ? 2 : partOf(id as PartId).tier;
  }

  /**
   * Whether a base's shop can sell this: by default the one the player is docked at, or the
   * nearest. A module is sold only by a station whose lists it's in. A program, and the drone,
   * need a blueprint once the shop needs them paid for. A project is the base's own once built.
   */
  unlocked(id: BlueprintId, base: Base = this.shopBase()): boolean {
    if (id === "deposit") return this.deposits.some((deposit) => deposit.base === base.id && isBuilt(deposit.build));
    if (id === "stationGuards" || id === "depositGuards") {
      return this.batteries.some((battery) => battery.id === id && battery.base === base.id && isBuilt(battery.build));
    }
    if (isProject(id)) return false;
    // Modules, programs and drones are the shop's: a station without a shop part sells none.
    if (!hasPart(base.body, "shop")) return false;
    // A drone needs no blueprint (`docs/drone-bay-plan.md`): a station sells the ones its own list has.
    if (itemDef(id)?.type === "drone") return base.blueprints.has(id) || base.blueprintsOrdered.has(id);
    if (this.itemBlueprint(id)) return this.holdsBlueprint(base, id);
    if (base.blueprints.has(id)) return true;
    // The drone needs its blueprint once the shop needs them paid for.
    return !this.tuning.stationUnlocks || this.blueprintTier(id) === 0;
  }

  /** Whether what a base's trade point buys leaves the world, as a hole's does. */
  sinks(base: Base): boolean {
    return !!partOn(base.body.parts, "trade")?.data.sink;
  }

  /** Whether a base holds a module's, a program's or a hull's blueprint: its blueprint item, in its storage. Held, never used up. */
  holdsBlueprint(base: Base, id: BlueprintId): boolean {
    return this.stockOf(base, blueprintItemId(id) as PartId) > 0;
  }

  /** Whether a blueprint is an item a hauler brings and storage holds: a module's, a program's or a hull's. The drone's and a project's are not. */
  private itemBlueprint(id: BlueprintId): boolean {
    return itemDef(id)?.type === "module" || isProgram(id as PartId) || hullOfBlueprintId(id) !== null;
  }

  /** The hulls a base sells, by name, in the hull file's order: those whose blueprint items it holds. A station without a shop sells none. */
  hullsSold(base: Base = this.shopBase()): ShipModel[] {
    if (!hasPart(base.body, "shop")) return [];
    return playerHulls().filter((model) => this.holdsBlueprint(base, hullBlueprintId(model)));
  }

  /** The hulls a base's shop shows: those it sells, has on order, or wants, in the hull file's order. */
  hullsListed(base: Base = this.shopBase()): ShipModel[] {
    if (!hasPart(base.body, "shop")) return [];
    return playerHulls().filter((model) => {
      const id = hullBlueprintId(model);
      return this.holdsBlueprint(base, id) || base.blueprintsOrdered.has(id) || base.wanted.has(id);
    });
  }

  blueprintPrice(id: BlueprintId): number {
    if (id === "deposit") return this.tuning.depositPrice;
    if (id === "stationGuards") return this.tuning.stationGuardPrice;
    if (id === "depositGuards") return this.tuning.depositGuardPrice;
    if (id === "drone") return this.tuning.dronePrice;
    // A hull's is 1.5 times the hull's own price, or the hull page's figure (`hullBlueprintWorth`).
    const hull = hullOfBlueprintId(id);
    if (hull !== null) return Math.round(hullBlueprintWorth(hull, this.tuning));
    // A module's blueprint price is its item's; a program's is its blueprint item's, a share of what it sells for.
    const item = itemDef(id);
    if (item?.type === "module") return item.blueprintPrice;
    if (isProgram(id as PartId)) return itemDef(blueprintItemId(id))?.price ?? 0;
    return Math.round(this.partPrice(id as PartId) * PROGRAM_BLUEPRINT_SHARE);
  }

  /** What's still owed on a blueprint. */
  blueprintLeft(id: BlueprintId, base: Base = this.shopBase()): number {
    return Math.max(0, this.blueprintPrice(id) - (base.blueprintPaid.get(id) ?? 0));
  }

  /** A base's blueprints still to get, next first: most paid toward, then by tier, then cheapest. */
  blueprintQueue(base: Base): BlueprintId[] {
    if (!this.tuning.stationUnlocks) return [];
    const paid = (id: BlueprintId) => base.blueprintPaid.get(id) ?? 0;
    // Every module, and every program: a program's blueprint is bought the same way. And every hull.
    const ids: BlueprintId[] = [
      ...PARTS.filter(isGear).map((part) => part.id),
      ...PROGRAMS.map((program) => program.id as PartId),
      "drone",
      ...PROJECTS,
      ...playerHulls().map(hullBlueprintId),
    ];
    const open = ids.filter((id) => this.canOrder(id, base));
    // A hull comes last: only once it holds every module and program it wants, none left to fund nor on order.
    const shopFirst = (id: BlueprintId) => itemDef(id)?.type === "module" || isProgram(id as PartId);
    const waiting = open.some(shopFirst) || [...base.blueprintsOrdered].some(shopFirst);
    return open
      .filter((id) => !waiting || hullOfBlueprintId(id) === null)
      .sort(
        (a, b) =>
          paid(b) - paid(a) ||
          this.blueprintTier(a) - this.blueprintTier(b) ||
          this.blueprintPrice(a) - this.blueprintPrice(b),
      );
  }

  /**
   * Whether a base can pay toward this now. Only a base that builds projects orders them, and
   * turrets for the deposit need a deposit to stand on. A module, program or hull is ordered only
   * if the station wants it: nobody can push one on a station that doesn't.
   */
  private canOrder(id: BlueprintId, base: Base): boolean {
    if (isProject(id) && !hasPart(base.body, "projects")) return false;
    // Modules, programs and drones are for its shop: a station without one funds none.
    if (!isProject(id) && !hasPart(base.body, "shop")) return false;
    if (id === "depositGuards" && !this.unlocked("deposit", base)) return false;
    // Turrets need a battery part to stand on: the station's own, or the deposit frame's.
    if (id === "stationGuards" && !hasPart(base.body, "battery")) return false;
    if (id === "depositGuards" && !partOn(resolveParts(DEPOSIT_FRAME), "battery")) return false;
    if (this.unlocked(id, base) || base.blueprintsOrdered.has(id)) return false;
    // A drone needs no blueprint (`docs/drone-bay-plan.md`): a station sells it where its list has it.
    if (itemDef(id)?.type === "drone") return false;
    if (this.itemBlueprint(id) && !base.wanted.has(id as WantedId)) return false;
    // A hull the hull file no longer flies can't be funded, nor one for AI ships only.
    const hull = hullOfBlueprintId(id);
    if (hull !== null && !playerHulls().includes(hull)) return false;
    // A station doesn't spend its credits on tank blueprints while fuel is off: the game is the
    // game it was (see docs/fuel-plan.md), and the switch is what puts tanks on the boards.
    if (!this.tuning.fuel && itemDef(id)?.type === "module" && partOf(id as PartId).kind === "tank") return false;
    return true;
  }

  /**
   * Whether a base's shop lists a module or program at all: one it sells, has on order, or wants.
   * One it neither sells nor wants isn't shown, as nobody can fund it there. Anything else is always listed.
   */
  shopLists(id: PartId, base: Base = this.shopBase()): boolean {
    if (isProgram(id)) return this.unlocked(id, base) || base.blueprintsOrdered.has(id) || base.wanted.has(id);
    if (itemDef(id)?.type !== "module") return true;
    // Fuel tanks are the fuel experiment's: off, the shop is the shop it always was.
    if (!this.tuning.fuel && partOf(id).kind === "tank") return false;
    return this.unlocked(id, base) || base.blueprintsOrdered.has(id) || base.wanted.has(id);
  }

  /** Puts the ship owner's credits toward a blueprint at its base, as far as they go. Returns whether any went in. */
  fundBlueprint(ship: Ship, id: BlueprintId): boolean {
    const base = this.serviceBase(ship);
    if (!this.canOrder(id, base) || !this.atShop(ship)) return false;
    const account = this.accountOf(ship);
    const amount = Math.min(account.credits, this.blueprintLeft(id, base));
    if (amount <= 0) return false;
    account.credits -= amount;
    this.meterBlueprint(this.actorOf(ship), amount, base);
    base.blueprintPaid.set(id, (base.blueprintPaid.get(id) ?? 0) + amount);
    if (this.blueprintLeft(id, base) === 0) this.orderBlueprint(id, base);
    return true;
  }

  private orderBlueprint(id: BlueprintId, base: Base): void {
    base.blueprintPaid.delete(id);
    // A module's blueprint a lane hauler will fetch is paid for on delivery: what was saved up for it goes back.
    if (this.itemBlueprint(id) && this.fetchedByLane(base, blueprintItemId(id) as PartId)) {
      base.account.credits += this.blueprintPrice(id);
      this.meterBlueprint(this.actorAt(base), -this.blueprintPrice(id), base);
    }
    base.blueprintsOrdered.add(id);
    if (id === "deposit") this.addDeposit(base, false, this.tuning.depositParts, this.tuning.depositPrice);
    if (id === "stationGuards") this.addBattery(base, id, false, this.tuning.stationGuardParts, this.tuning.stationGuardPrice);
    if (id === "depositGuards") this.addBattery(base, id, false, this.tuning.depositGuardParts, this.tuning.depositGuardPrice);
  }

  /**
   * What a base has on order arrives, and its shop can sell it from then on. A module's blueprint
   * is an item, a module's or a hull's: a lane hauler takes it on at a hole, the station paying the
   * hole's price there, and brings it for its delivery fee (`docs/lanes-prices-plan.md`, `docs/blueprints-plan.md`). Where nothing could bring it (haulers
   * off, no lane to this station, no hole in the world) it arrives at once, out of nothing, as it
   * always has. A program's and the drone's are flags, and come with any lane hauler.
   */
  private deliverBlueprints(base: Base, hauler: LanePilot | null = null): void {
    const arrived: BlueprintId[] = [];
    // A project is built here, not brought in.
    for (const id of [...base.blueprintsOrdered]) {
      if (isProject(id)) continue;
      if (this.itemBlueprint(id)) {
        const item = blueprintItemId(id) as PartId;
        if (hauler) {
          if ((hauler.items.get(item) ?? 0) < 1) continue;
          // The station paid the hole when the hauler took it on: here it pays only the delivery fee.
          const cost = this.haulerSells(hauler, item);
          const fee = Math.round(cost * this.tuning.laneDeliveryFee);
          base.account.credits -= fee;
          this.accountOf(hauler.ship).credits += fee;
          this.flowMeter?.book(this.clock, { good: "delivery", amount: 1, credits: fee, from: this.actorOf(hauler.ship), to: this.actorAt(base), station: base.id });
        } else if (this.fetchedByLane(base, item)) continue;
        else this.flow(item, 1);
        this.addTo(base.stock, item, 1, hauler?.ship ?? "delivered");
      } else if (!hauler && this.servedByLane(base)) continue;
      else base.blueprints.add(id);
      base.blueprintsOrdered.delete(id);
      arrived.push(id);
    }
    if (arrived.length === 0) return;
    if (!this.tuning.chatter || !hasPart(base.body, "radio")) return;
    this.chatter.unlocked(
      this,
      base.body,
      arrived.map((id) => {
        const hull = hullOfBlueprintId(id);
        if (hull !== null) return `${hullName(hull).toLowerCase()} hulls`;
        return id === "drone" ? "drones" : partOf(id as PartId).label.toLowerCase();
      }),
    );
  }

  /**
   * Whether a lane hauler would bring a base's module blueprint: haulers run, a lane with haulers
   * stops here, and some hole makes it. Otherwise it comes from nothing, as it always has.
   */
  fetchedByLane(base: Base, item: PartId): boolean {
    return this.servedByLane(base) && this.bases.some((each) => this.holeMakes(each, item));
  }

  /** Whether lane haulers call at a base: haulers run, and a lane with haulers stops here. */
  servedByLane(base: Base): boolean {
    return this.tuning.haulers && this.lanesThrough(base).length > 0;
  }

  /** The lanes with haulers that stop at a base. */
  lanesThrough(base: Base): LaneSpec[] {
    return this.lanes.filter((lane) => lane.haulers > 0 && lane.stops.includes(base.id));
  }

  // Lanes and their haulers (`docs/lanes-prices-plan.md`, step 3; `docs/lane-stops-ride-plan.md`):
  // each lane keeps its count of haulers, each a ship on its own account that goes round the lane's
  // stops and trades at each by margin.

  /** A lane's stops, in order, or null when the lane or any stop is gone. */
  laneStops(hauler: { lane: string }): Base[] | null {
    const lane = this.lanes.find((each) => each.id === hauler.lane);
    if (!lane) return null;
    const stops = lane.stops.map((id) => this.bases.find((base) => base.id === id));
    return stops.every((base) => base !== undefined) ? (stops as Base[]) : null;
  }

  /** The stop after `here` on a hauler's lane, the first after the last, or null when `here` isn't one of its stops. */
  nextStop(hauler: { lane: string }, here: Base): Base | null {
    return this.stopsAhead(hauler, here)[0] ?? null;
  }

  /** The other stops of a hauler's lane, in the order it comes to them from `here`; none when `here` isn't one of its stops. */
  stopsAhead(hauler: { lane: string }, here: Base): Base[] {
    const stops = this.laneStops(hauler);
    const at = stops ? stops.indexOf(here) : -1;
    if (!stops || at < 0) return [];
    return [...stops.slice(at + 1), ...stops.slice(0, at)];
  }

  /** A lane's legs, stop to stop and the last back to the first, by the bodies where they are now. Two stops is there and back. */
  laneLegs(lane: string): number[] {
    const stops = this.laneStops({ lane }) ?? [];
    if (stops.length < 2) return [];
    return stops.map((from, i) => {
      const to = stops[(i + 1) % stops.length];
      return Math.hypot(from.body.x - to.body.x, from.body.y - to.body.y);
    });
  }

  /** The lane hauler flying a ship, if it's one. */
  laneHaulerOf(ship: Ship): LanePilot | null {
    return this.laneHaulers.find((pilot) => pilot.ship === ship) ?? null;
  }

  /** The room a lane hauler's items take, in volume. */
  haulerVolumeUsed(hauler: LanePilot): number {
    let used = 0;
    for (const [id, count] of hauler.items) used += volumeOf(id) * count;
    return used;
  }

  /** What a lane hauler paid for one of an item it carries, on average. */
  paidEach(hauler: LanePilot, id: PartId): number {
    const count = hauler.items.get(id) ?? 0;
    return count > 0 ? (hauler.paid.get(id) ?? 0) / count : 0;
  }

  /** Takes one of an item out of a lane hauler's hold, and its share of what was paid. Returns that share. */
  private haulerSells(hauler: LanePilot, id: PartId): number {
    const each = this.paidEach(hauler, id);
    this.addTo(hauler.items, id, -1);
    const left = (hauler.paid.get(id) ?? 0) - each;
    if ((hauler.items.get(id) ?? 0) > 0 && left > 1e-9) hauler.paid.set(id, left);
    else hauler.paid.delete(id);
    return each;
  }

  /** How many of an item a station holds: its ore store and storage both. */
  heldAt(base: Base, id: PartId): number {
    return this.stockOf(base, id) + (base.ore.get(id) ?? 0);
  }

  /** Takes `n` of an item out of a station: from its ore store first, then storage. */
  private takeFrom(base: Base, id: PartId, n = 1, who: StockWho = null): void {
    const ore = Math.min(n, base.ore.get(id) ?? 0);
    if (ore > 0) this.addTo(base.ore, id, -ore, who);
    if (n > ore) this.addTo(base.stock, id, -(n - ore), who);
  }

  /**
   * Takes one more of an item into a station: what a hole's trade point buys leaves the world, ore goes to its ore store, the rest to storage.
   */
  private putInto(base: Base, id: PartId, who: StockWho = null): void {
    if (this.sinks(base)) {
      this.flow(id, -1);
      this.meterGone(base, id, 1);
    } else this.addTo(isOreItem(id) ? base.ore : base.stock, id, 1, who);
    this.noteMaterials(base);
  }

  /**
   * A shop's ideas for a material (`docs/laser-plan.md`, slice 3): once the station holds `n` of
   * an item, what it wanted joins its wanted list, and the radio says so. Checked as goods come
   * in, so it happens once; the wanted set is saved, so it holds after the goods are used up.
   * Nothing happens for a blueprint the station sells, has on order, or wants already.
   */
  private noteMaterials(base: Base): void {
    const ideas = shopData(base.body).wants ?? [];
    if (ideas.length === 0) return;
    const joined: WantedId[] = [];
    for (const idea of ideas) {
      if (this.heldAt(base, idea.item as PartId) < idea.n) continue;
      for (const id of idea.wanted) {
        if (base.wanted.has(id) || base.blueprintsOrdered.has(id) || this.unlocked(id, base)) continue;
        base.wanted.add(id);
        joined.push(id);
      }
    }
    if (joined.length === 0 || !this.tuning.chatter || !hasPart(base.body, "radio")) return;
    const named = joined.map((id) => {
      const hull = hullOfBlueprintId(id);
      if (hull !== null) return `${hullName(hull).toLowerCase()} hulls`;
      return partOf(id as PartId).label.toLowerCase();
    });
    this.chatter.ideasFor(this, base.body, named);
  }

  /**
   * Whether a station takes one more of an item from a lane hauler: it wants it (a target for it,
   * or anything at a hole), and there's room (a hole always has). A hauler trades in bulk at the
   * dock, not over the trade point, which is what miners sell their ore through.
   */
  private takesFromHauler(base: Base, id: PartId): boolean {
    if (!this.buysHere(base, id)) return false;
    return this.sinks(base) || this.storageFree(base) >= volumeOf(id) - 1e-9;
  }

  /** A station's side in a trade, with what a hauler's trades will take out (below zero) or put in counted, by item. */
  private sideWith(base: Base, by: Map<PartId, number>): Side {
    const market = this.market(base);
    return { kind: "station", base, market: { ...market, held: (id) => Math.max(0, market.held(id) + (by.get(id) ?? 0)) } };
  }

  /** What a lane hauler keeps back from buying: a tank of fuel at this end's price, with fuel on. */
  private laneReserve(hauler: LanePilot, base: Base): number {
    return this.tuning.fuel ? this.fuelMax(hauler.ship) * this.fuelUnitPrice(base) : 0;
  }

  /**
   * The goods worth taking from one stop to others, best margin per cell first: what `from` holds,
   * less what's been `taken` this stay, and one of `to` buys, each with what it costs here and the
   * best it fetches at any of them with what's `aboard` counted in. Read live: a lane hauler knows
   * all its stops now.
   */
  laneMargins(from: Base, to: Base | Base[], taken = new Map<PartId, number>(), aboard = new Map<PartId, number>()): { id: PartId; buy: number; sell: number; margin: number }[] {
    const here = this.sideWith(from, taken);
    const theres = (Array.isArray(to) ? to : [to]).filter((each) => each !== from).map((each) => ({ base: each, side: this.sideWith(each, aboard) }));
    const out: { id: PartId; buy: number; sell: number; margin: number }[] = [];
    for (const id of new Set<PartId>([...from.stock.keys(), ...from.ore.keys()])) {
      if (!isGood(id) || isHandCarried(id) || this.heldAt(from, id) + (taken.get(id) ?? 0) < 1) continue;
      const buyers = theres.filter((there) => this.buysHere(there.base, id));
      if (buyers.length === 0) continue;
      const buy = this.price(here, HAULER, id);
      const sell = Math.max(...buyers.map((there) => this.price(HAULER, there.side, id)));
      const margin = (sell - buy) / Math.max(volumeOf(id), 1e-9);
      if (margin > 0) out.push({ id, buy, sell, margin });
    }
    return out.sort((a, b) => b.margin - a.margin);
  }

  /**
   * A lane hauler docked at a stop trades there (`docs/lanes-prices-plan.md`,
   * `docs/lane-stops-ride-plan.md` step 2): it hands over the blueprints this stop has on order,
   * sells what it carries where the price beats what it paid, and buys, from this stop, the
   * blueprints any stop ahead has on order and the goods that sell for more at a stop ahead, best
   * margin per cell first (a good's margin the best over the stops ahead), until its bay is full or
   * its credits are down to its reserve. Then it goes on to the next stop: with something aboard
   * that sells at a stop ahead, or for a load it has room and money for that waits on a later leg,
   * from a stop ahead to any other stop of the lane, this one too. With nothing worth carrying it
   * waits. It never trades at a loss. With two stops, the stop ahead is the other end.
   */
  laneTrade(hauler: LanePilot, here: Base): "go" | "wait" {
    const ahead = this.stopsAhead(hauler, here);
    if (ahead.length === 0) return "wait";
    const next = ahead[0];
    const { tuning } = this;
    const account = this.accountOf(hauler.ship);
    let moved = 0;
    // What it brought for this end's orders, and the flags that come with any hauler.
    const before = [...hauler.items.values()].reduce((sum, n) => sum + n, 0);
    this.deliverBlueprints(here, hauler);
    moved += before - [...hauler.items.values()].reduce((sum, n) => sum + n, 0);
    // Sell what pays more than it cost, one at a time, at the price each fetches as it goes in.
    for (const id of [...hauler.items.keys()]) {
      if (itemDef(id)?.type === "blueprint") continue;
      while ((hauler.items.get(id) ?? 0) > 0 && this.takesFromHauler(here, id)) {
        const price = this.price(HAULER, this.at(here), id);
        if (price <= this.paidEach(hauler, id)) break;
        if (isOreItem(id) && !this.paysFor(here, price)) break;
        this.haulerSells(hauler, id);
        this.putInto(here, id, hauler.ship);
        account.credits += price;
        here.account.credits -= price;
        this.flowMeter?.book(this.clock, { good: id, amount: 1, credits: price, from: this.actorOf(hauler.ship), to: this.actorAt(here), station: here.id });
        if (this.flowMeter && this.isHole(here)) this.flowMeter.haul(hauler, "down", 1);
        moved++;
      }
    }
    // Buy: first the blueprints the stops ahead have on order, if this stop has them. The station
    // that ordered one pays for it here, from what was funded, so no hauler needs the money for a hull's.
    const reserve = this.laneReserve(hauler, here);
    let room = tuning.haulerVolume - this.haulerVolumeUsed(hauler);
    for (const there of ahead) {
      for (const id of there.blueprintsOrdered) {
        if (!this.itemBlueprint(id)) continue;
        const item = blueprintItemId(id) as PartId;
        if ((hauler.items.get(item) ?? 0) > 0 || this.stockOf(here, item) < 1 || volumeOf(item) > room + 1e-9) continue;
        const price = this.price(this.at(here), HAULER, item);
        this.addTo(here.stock, item, -1, hauler.ship);
        here.account.credits += price;
        there.account.credits -= price;
        this.flowMeter?.book(this.clock, { good: item, amount: 1, credits: price, from: this.actorAt(here), to: this.actorAt(there), station: here.id });
        this.addTo(hauler.items, item, 1);
        hauler.paid.set(item, (hauler.paid.get(item) ?? 0) + price);
        room -= volumeOf(item);
        moved++;
      }
    }
    // Then goods, one at a time, each time the best margin per cell on the prices as they move.
    const taken = new Map<PartId, number>();
    for (let guard = 0; guard < 100000; guard++) {
      const best = this.laneMargins(here, ahead, taken, hauler.items).find((each) => volumeOf(each.id) <= room + 1e-9);
      if (!best || account.credits - best.buy < reserve) break;
      this.takeFrom(here, best.id, 1, hauler.ship);
      here.account.credits += best.buy;
      account.credits -= best.buy;
      this.meterSale(account, best.id, 1, best.buy, here);
      if (this.flowMeter && this.isHole(here)) this.flowMeter.haul(hauler, "up", 1);
      this.addTo(hauler.items, best.id, 1);
      hauler.paid.set(best.id, (hauler.paid.get(best.id) ?? 0) + best.buy);
      this.addTo(taken, best.id, -1);
      room -= volumeOf(best.id);
      moved++;
    }
    hauler.loading = moved / Math.max(tuning.haulerLoadRate, 1e-9);
    // Go with what will sell at a stop ahead for more than it cost, or for a load on a later leg.
    const sells = [...hauler.items.keys()].some((id) => {
      if (itemDef(id)?.type === "blueprint") return true;
      return ahead.some((there) => this.buysHere(there, id) && this.price(HAULER, this.at(there), id) > this.paidEach(hauler, id));
    });
    // A load later only counts if it fits beside what's aboard and it can pay for it: from a stop
    // ahead to any other stop of the lane, this one too, so a lane with work anywhere on it moves.
    const roomLeft = tuning.haulerVolume - this.haulerVolumeUsed(hauler);
    const later = (from: number) => [...ahead.filter((_, i) => i !== from), here];
    const loadLater = ahead.some(
      (there, i) =>
        this.laneMargins(there, later(i)).some((each) => volumeOf(each.id) <= roomLeft + 1e-9 && account.credits - each.buy >= this.laneReserve(hauler, there)) ||
        later(i).some((after) =>
          [...after.blueprintsOrdered].some((id) => {
            const item = blueprintItemId(id) as PartId;
            return this.itemBlueprint(id) && this.stockOf(there, item) > 0 && volumeOf(item) <= roomLeft + 1e-9;
          }),
        ),
    );
    const go = sells || loadLater;
    this.logLane(hauler, here, moved, go);
    if (tuning.chatter && (moved > 0 || !go)) this.chatter.haulerTraded(this, hauler.ship, here, go ? next : null, this.haulerVolumeUsed(hauler));
    return go ? "go" : "wait";
  }

  /** Notes a lane hauler's trade at an end: what it moved, its arrival if it's new there, and a wait. */
  private logLane(hauler: LanePilot, here: Base, moved: number, go: boolean): void {
    if (hauler.lastEnd !== here.id) {
      if (this.isHole(here)) this.flowMeter?.tripMade(this.clock, hauler);
      hauler.lastEnd = here.id;
      this.laneArrivals.set(hauler.lane, (this.laneArrivals.get(hauler.lane) ?? 0) + 1);
    }
    if (!go) this.flowCounts.laneWaits++;
    const since = this.clock - LANE_LOG_SECONDS;
    if (this.laneLog.length > 0 && this.laneLog[0].at < since) this.laneLog = this.laneLog.filter((each) => each.at >= since);
    if (moved > 0) this.laneLog.push({ lane: hauler.lane, at: this.clock, moved });
  }

  /** What a lane's haulers moved over the last hour, goods and blueprints, counted in and out at its ends. */
  laneMoved(lane: string): number {
    const since = this.clock - LANE_LOG_SECONDS;
    let moved = 0;
    for (const each of this.laneLog) if (each.lane === lane && each.at >= since) moved += each.moved;
    return moved;
  }

  /**
   * Whether every lane with haulers has made a round trip (come in to a stop once more than it has
   * stops, its spawn the first: three for two stops) or has settled with its haulers waiting idle, a
   * dead lane being one that does. A lane whose longest leg, straight at cruise, takes longer than
   * `longest` seconds is left out: no warm-up sees it.
   */
  lanesRoundTripped(longest = Infinity): boolean {
    return this.lanes.every((lane) => {
      if (lane.haulers <= 0 || (this.laneArrivals.get(lane.id) ?? 0) >= lane.stops.length + 1) return true;
      const legs = this.laneLegs(lane.id);
      if (legs.length > 0 && Math.max(...legs) / this.tuning.laneCruiseSpeed > longest) return true;
      const on = this.laneHaulers.filter((hauler) => hauler.lane === lane.id);
      return on.length > 0 && on.every((hauler) => hauler.idle);
    });
  }

  /**
   * Keeps each lane's count of haulers: a lane short of one gets a new one, on its own account with
   * fresh credits, at once at the start or `laneRespawn` after one was lost. A lane's first haulers
   * start at its stops in turn; a later one at its first stop. A lane that's gone, or has more than
   * its count, loses the extra, with what they carry. One bound for a station no longer on its lane
   * (its stops changed) is bound for the first. With haulers off, there are none.
   */
  private runLanes(): void {
    const { tuning } = this;
    const lanes = tuning.haulers ? this.lanes : [];
    const counts = new Map(lanes.map((lane) => [lane.id, lane.haulers]));
    const kept: LanePilot[] = [];
    for (const hauler of this.laneHaulers) {
      const left = counts.get(hauler.lane) ?? 0;
      const stops = this.laneStops(hauler);
      if (left > 0 && stops) {
        counts.set(hauler.lane, left - 1);
        kept.push(hauler);
        if (!stops.some((base) => base.id === hauler.bound)) this.rebound(hauler, stops[0]);
      } else this.dropCargo(hauler);
    }
    const fresh = new Set(lanes.filter((lane) => !kept.some((hauler) => hauler.lane === lane.id) && !this.laneLost.some((lost) => lost.lane === lane.id)).map((lane) => lane.id));
    this.laneHaulers = kept;
    // A lost one waits out its time, holding its place in the count; the rest come now.
    this.laneLost = this.laneLost.filter((lost) => {
      const left = counts.get(lost.lane) ?? 0;
      if (left <= 0) return false;
      if (this.clock >= lost.at) return false;
      counts.set(lost.lane, left - 1);
      return true;
    });
    for (const lane of lanes) {
      const count = counts.get(lane.id) ?? 0;
      for (let n = 0; n < count; n++) this.addLaneHauler(lane, fresh.has(lane.id) ? n % lane.stops.length : 0);
    }
  }

  /** A lane hauler whose stop is no longer on its lane is bound for `stop` instead, flown from where it is. */
  private rebound(hauler: LanePilot, stop: Base): void {
    hauler.bound = stop.id;
    hauler.traded = false;
    hauler.waitUntil = null;
    hauler.loading = 0;
    if (hauler.record) {
      hauler.record = null;
      this.endStay(hauler.ship);
    }
  }

  /** A new lane hauler, docked at one of its lane's stops (the first unless told) with fresh credits from outside the world. */
  private addLaneHauler(lane: LaneSpec, stop = 0): LanePilot | null {
    const from = this.bases.find((base) => base.id === lane.stops[stop]);
    if (!from) return null;
    const dock = this.dockPoint(false, from.body);
    const controls = { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false };
    const ship = this.makeShip(dock.x, dock.y, controls, hullsFor("hauler")[0] ?? "racer");
    this.fitLaneEngine(ship, lane);
    ship.home = from.id;
    ship.credits = this.tuning.laneStartCredits;
    const pilot = new LanePilot(ship, lane.id, from.id);
    this.laneHaulers.push(pilot);
    this.dockInside(ship, from);
    return pilot;
  }

  /**
   * A lane hauler serving a place whose dock names an engine (a landing site's, to climb off its
   * body: `docs/landing-plan.md`) flies with it on every main mount that takes it. The first stop's
   * that names one wins, wherever it is on the lane.
   */
  private fitLaneEngine(ship: Ship, lane: LaneSpec): void {
    const ends = lane.stops.map((id) => this.bases.find((base) => base.id === id));
    const engine = ends.map((base) => (base ? zoneOf(base.body)?.engine : undefined)).find((id) => id !== undefined);
    if (!engine) return;
    for (const mount of hullMounts(ship.model)) {
      if (mount.role === "thrusterMain" && mountTakes(mount, engine)) ship.fit[mount.id] = { part: engine, wear: 0 };
    }
    refresh(ship);
  }

  /** What a lane hauler carries leaves the world with it: the ledger books it. */
  private dropCargo(hauler: LanePilot): void {
    for (const [id, count] of hauler.items) this.flow(id, -count);
    hauler.items.clear();
    hauler.paid.clear();
  }

  /** A lane hauler is lost: its cargo with it, and its lane gets a new one after `laneRespawn`. */
  private loseLaneHauler(hauler: LanePilot): void {
    this.dropCargo(hauler);
    this.laneHaulers = this.laneHaulers.filter((each) => each !== hauler);
    // Its pod makes for its lane's first end; the lane counts down to a new one once it's in.
    const home = this.homeBaseOf(hauler.ship);
    this.laneLost.push({ lane: hauler.lane, at: POD_PENDING });
    this.launchNpcPod(hauler.ship, home, null, hauler.lane);
    if (this.distress?.ship === hauler.ship) this.distress = null;
  }

  /** For the dev panel and tests: wrecks a lane hauler where it is, as pirates would. */
  devWreckHauler(hauler: LanePilot): void {
    this.wreckShip(hauler.ship, true);
  }

  /**
   * For the dev panel (`docs/wanted-plan.md`, step 1): the station reports the traffic ship
   * nearest the player, so a chase can be watched without waiting for traffic to hit each other.
   * Returns what the radio calls it, or null with no traffic in the world.
   */
  devMarkWanted(): string | null {
    const nearest = this.nearestTraffic();
    if (!nearest) return null;
    nearest.wanted = true;
    return this.chatter.nameOf(this, nearest);
  }

  /**
   * For the dev panel (`docs/wanted-plan.md`, step 5): the nearest traffic ship is given what a
   * fine costs, so a wanted one runs for the dock to pay it instead of being shot where it is.
   * Returns what the radio calls it, or null with no traffic in the world.
   */
  devFundHauler(): string | null {
    const nearest = this.nearestTraffic();
    if (!nearest) return null;
    this.accountOf(nearest).credits += this.tuning.wantedFine;
    return this.chatter.nameOf(this, nearest);
  }

  /**
   * For the dev panel (`docs/starter-system-plan.md`, slice 2): fills the storage of the station the
   * player is docked at with plain ore, so it has no room for more. Returns its name, or null when
   * not docked.
   */
  devFillStation(): string | null {
    const base = this.baseAt(this.ship);
    if (!base) return null;
    const room = Math.floor(this.storageFree(base) / volumeOf(PLAIN_ORE));
    if (room > 0) this.addTo(base.ore, PLAIN_ORE, room);
    return this.baseName(base.id);
  }

  /** For the dev panel: takes every credit of the station the player is docked at. Its name, or null when not docked. */
  devEmptyAccount(): string | null {
    const base = this.baseAt(this.ship);
    if (!base) return null;
    base.account.credits = 0;
    return this.baseName(base.id);
  }

  /**
   * For the dev panel: wrecks the traffic ship or defender nearest the player where it is, as pirates
   * would, to watch its rebuild and what it costs the ship. Returns what the radio calls it, or null.
   */
  devWreckNearest(): string | null {
    const { ship } = this;
    const ships = [...this.traffic.filter((pilot) => !pilot.ship.owner), ...this.fighters.filter((pilot) => pilot.ship.faction === "defender")].map((pilot) => pilot.ship);
    const nearest = ships.sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y))[0];
    if (!nearest) return null;
    const name = this.chatter.nameOf(this, nearest);
    this.wreckShip(nearest, true);
    return name;
  }

  /**
   * For the dev panel (`docs/starter-system-plan.md`, step 9): the player's hull gives out where it
   * is, to watch the pod, as a pirate would do it. Not while docked, or with a pod already out.
   */
  devWreckMe(): boolean {
    if (this.down || this.ship.dock || this.ship.riding || this.ship.critical > 0) return false;
    this.wreckShip(this.ship);
    return true;
  }

  /** The traffic ship nearest the player, or null with no traffic in the world. */
  private nearestTraffic(): Ship | null {
    const { ship } = this;
    let nearest: Ship | null = null;
    let best = Infinity;
    for (const { ship: other } of this.traffic) {
      const distance = Math.hypot(other.x - ship.x, other.y - ship.y);
      if (distance < best) {
        best = distance;
        nearest = other;
      }
    }
    return nearest;
  }

  /**
   * Rough seconds until a lane hauler is docked at a base: 0 while one is, the nearest one bound
   * there by its distance at cruise, or null when none is coming.
   */
  haulerEta(base: Base): number | null {
    let best: number | null = null;
    for (const hauler of this.laneHaulers) {
      if (hauler.bound !== base.id || hauler.idle) continue;
      if (this.dockedAt(hauler.ship) === base.body) return 0;
      const eta = Math.hypot(hauler.ship.x - base.body.x, hauler.ship.y - base.body.y) / Math.max(this.tuning.laneCruiseSpeed, 1);
      best = best === null ? eta : Math.min(best, eta);
    }
    return best;
  }

  // Riding a hauler (`docs/lane-stops-ride-plan.md`, slice 2): the player's ship docks to a lane
  // hauler at a station and comes along, paying `rideFare` a leg, until it gets off.

  /** The lane hauler a ship rides, while that's a lane hauler still in the world, or null. */
  haulerRidden(ship: Ship = this.ship): LanePilot | null {
    const hauler = ship.riding?.hauler;
    return hauler ? (this.laneHaulers.find((pilot) => pilot.ship === hauler) ?? null) : null;
  }

  /** Whether a lane hauler carries the player's ship. */
  carriesRider(pilot: LanePilot): boolean {
    return this.ship.riding?.hauler === pilot.ship;
  }

  /**
   * The hauler the player docked at a station could ride: one docked there too that has traded,
   * has somewhere to go and isn't waiting or on a rescue. With several, the one that leaves first.
   * Null for any other ship, or with none.
   */
  rideFrom(ship: Ship = this.ship): LanePilot | null {
    if (ship !== this.ship || ship.riding || this.down) return null;
    const base = this.baseAt(ship);
    if (!base) return null;
    let best: LanePilot | null = null;
    for (const pilot of this.laneHaulers) {
      if (pilot.record || pilot.bound !== base.id || !pilot.traded || pilot.waitUntil !== null || pilot.rescuing || pilot.ship.critical > 0) continue;
      if (this.dockedAt(pilot.ship) !== base.body || !this.nextStop(pilot, base)) continue;
      if (!best || pilot.loading < best.loading) best = pilot;
    }
    return best;
  }

  /** Why the player can't board the hauler it could ride, in a few words, or null when it can. */
  rideRefusal(ship: Ship = this.ship): string | null {
    if (this.accountOf(ship).credits < this.tuning.rideFare) return "Not enough credits";
    if (ship.dronesOut || this.dronesAway(ship)) return "Your drones are out";
    if (ship.tow) return "Let go of your tow first";
    return null;
  }

  /** Boards the hauler the player could ride: off its pad and onto the hauler. The fare is paid as it leaves. Whether it did. */
  board(ship: Ship = this.ship): boolean {
    const pilot = this.rideFrom(ship);
    if (!pilot || this.rideRefusal(ship) !== null) return false;
    ship.dock = null;
    ship.riding = { hauler: pilot.ship };
    ship.fuelCall = null;
    ship.fuelFrom = null;
    this.clickPilot.cancel();
    this.resetPlayerControls();
    this.follow(ship, pilot.ship);
    return true;
  }

  /** A rider takes its hauler's place, speed, heading and carry for this tick, at its middle. */
  private follow(ship: Ship, hauler: Ship): void {
    Object.assign(ship, {
      x: hauler.x,
      y: hauler.y,
      px: hauler.px,
      py: hauler.py,
      vx: hauler.vx,
      vy: hauler.vy,
      angle: hauler.angle,
      prevAngle: hauler.prevAngle,
      spin: hauler.spin,
      frame: hauler.frame,
      frameShare: hauler.frameShare,
      carriedTurn: hauler.carriedTurn,
      burning: 0,
    });
    // The dust drifts by what carried the hauler this tick, from where the rider's own drift stands.
    ship.prevCarriedX = ship.carriedX;
    ship.prevCarriedY = ship.carriedY;
    ship.carriedX += hauler.carriedX - hauler.prevCarriedX;
    ship.carriedY += hauler.carriedY - hauler.prevCarriedY;
    ship.firing.clear();
  }

  /** Once a tick, after every ship has moved: the rider goes where its hauler went, or is let go when the hauler is going up or gone. */
  private ride(): void {
    const { ship } = this;
    const hauler = ship.riding?.hauler;
    if (!hauler) return;
    if (!this.haulerRidden(ship) || hauler.critical > 0 || hauler.hull <= 0) {
      this.letGo(ship, hauler);
      return;
    }
    this.follow(ship, hauler);
  }

  /** The strongest pull of any body at a point, units/s². */
  private pullHere(x: number, y: number): { pull: number; body: SolidBody | null } {
    let best = { pull: 0, body: null as SolidBody | null };
    for (const body of this.bodies) {
      const at = bodyAt(body, this.clock);
      const pull = pullAt(body, Math.hypot(x - at.x, y - at.y));
      if (pull > best.pull) best = { pull, body };
    }
    return best;
  }

  /** Why the player can't get off its hauler here, in a few words, or null when it can: a pull its main thrusters can't climb. */
  getOffRefusal(ship: Ship = this.ship): string | null {
    if (!ship.riding) return null;
    const { pull } = this.pullHere(ship.x, ship.y);
    return pull > new Drive(ship).pushOf(this, "thrusterMain") ? "Too heavy to lift off here" : null;
  }

  /**
   * Gets off the hauler: at a station's dock, the ship is set off the station's way in, matched to
   * it, and docks as usual; anywhere else it's let go at the hauler's speed, clear of its outline.
   * Whether it did.
   */
  getOff(ship: Ship = this.ship): boolean {
    const hauler = ship.riding?.hauler;
    if (!hauler || this.getOffRefusal(ship) !== null) return false;
    // At a station: on its pad or berth, in line or on the beam, or in a dock zone of the old kind.
    const zone = this.rawDockedAt(hauler);
    const at = hauler.dock && !hauler.dock.out && hauler.dock.stage !== "stay" ? this.dockBase(hauler) : zone ? this.baseOf(zone) : null;
    if (at && this.dockOpenTo(at.body, ship)) {
      delete ship.riding;
      const spot = this.approachPoint(false, at.body);
      const before = this.approachPoint(true, at.body);
      Object.assign(ship, { x: spot.x, y: spot.y, px: before.x, py: before.y, vx: 0, vy: 0, spin: 0, dock: null });
      return true;
    }
    this.letGo(ship, hauler);
    return true;
  }

  /** Lets a rider go where its hauler is, at its speed, moved clear of its outline: up out of a body's pull, else off its side. */
  private letGo(ship: Ship, hauler: Ship): void {
    delete ship.riding;
    Object.assign(ship, { x: hauler.x, y: hauler.y, vx: hauler.vx, vy: hauler.vy, spin: 0, dock: null });
    const { body } = this.pullHere(ship.x, ship.y);
    let dx = -Math.sin(hauler.angle);
    let dy = Math.cos(hauler.angle);
    if (body) {
      const at = bodyAt(body, this.clock);
      const length = Math.hypot(ship.x - at.x, ship.y - at.y) || 1;
      dx = (ship.x - at.x) / length;
      dy = (ship.y - at.y) / length;
    }
    const clear = (hullMaxReach(hauler.model) + hullMaxReach(ship.model)) * SHIP_RADIUS + RIDE_CLEAR_GAP;
    // The step it was on comes along, so it's drawn moving, not jumping.
    ship.px = ship.x - (hauler.x - hauler.px) + dx * clear;
    ship.py = ship.y - (hauler.y - hauler.py) + dy * clear;
    ship.x += dx * clear;
    ship.y += dy * clear;
  }

  /**
   * A lane hauler leaves `here` for its next stop: its rider pays the fare to it. One who can't is
   * let off here, unless it can't get off here; then the leg is free.
   */
  rideLeaves(pilot: LanePilot): void {
    const { ship } = this;
    if (!this.carriesRider(pilot)) return;
    const fare = this.tuning.rideFare;
    const account = this.accountOf(ship);
    if (account.credits >= fare) {
      account.credits -= fare;
      this.accountOf(pilot.ship).credits += fare;
      return;
    }
    if (this.getOffRefusal(ship) !== null) return;
    this.getOff(ship);
    this.say("Out of credits for the next leg: you're let off here");
  }

  /**
   * Whether a lane hauler loading at `here` stays on for the player docked beside it to board: until
   * `rideHold` after it traded. Not once the player rides it.
   */
  holdsForRide(pilot: LanePilot, here: Base): boolean {
    if (this.carriesRider(pilot) || this.ship.riding || this.down) return false;
    return this.dockedAt(this.ship) === here.body && this.clock - pilot.tradedAt < this.tuning.rideHold;
  }

  /**
   * The ride's radio line (`docs/lane-stops-ride-plan.md`, step 6): after the player's third load
   * sold, the next hauler the player could board says once that there's room. Said once a game.
   */
  private rideHint(): void {
    if (this.rideHintSaid || this.ship.trips < RIDE_HINT_SALES) return;
    const pilot = this.rideFrom();
    const here = this.baseAt();
    const next = pilot && here ? this.nextStop(pilot, here) : null;
    if (!pilot || !next) return;
    this.rideHintSaid = true;
    this.chatter.rideOffer(this, pilot.ship, next);
  }

  /**
   * For the dev panel (`docs/cloud-hazards-plan.md`): a cloud round the player, still, with one
   * effect at full strength and a look that fits it, in place of any it put down before. It isn't
   * in the layout, so it goes when the game restarts. Returns what happened, in words.
   */
  devCloudHere(kind: CloudEffectKind): string {
    const { ship } = this;
    const look: CloudLookSpec =
      kind === "grit"
        ? { kind: "grit", color: "#b8a98f", opacity: 0.8, layer: "back", drawOrder: 0 }
        : kind === "frozen"
          ? { kind: "ice", color: "#d8f0ff", opacity: 0.6, layer: "back", drawOrder: 0 }
          : { kind: "gas", color: kind === "nanites" ? "#8fe6b2" : "#7fb2e6", opacity: 0.35, layer: "back", drawOrder: 0 };
    const width = DEV_CLOUD_SIZE;
    const cloud: CloudSpec = {
      id: DEV_CLOUD_ID,
      name: `Dev ${kind} cloud`,
      looks: [look],
      width,
      height: width,
      ringInner: 0,
      falloff: 0.15,
      arc: 360,
      density: 1,
      effects: [{ kind, strength: 1 }],
      radius: width / 2,
      spinPeriod: 0,
      spinPhase: 0,
      // A still orbit (period 0) about the origin puts it where the player is now.
      orbits: [{ radius: Math.hypot(ship.x, ship.y), period: 0, phase: Math.atan2(ship.y, ship.x), sign: 1 }],
    };
    // Flammable has no look of its own yet: a warm gas says it (`docs/cloud-hazards-plan.md`, step 3).
    if (kind === "flammable") look.color = "#e6a35c";
    // A new list, so whatever reads the clouds by the list sees the change.
    this.clouds = [...this.clouds.filter((each) => each.id !== DEV_CLOUD_ID), cloud];
    return `A ${kind} cloud ${width} across round you`;
  }

  /**
   * For the dev panel (`docs/lane-stops-ride-plan.md`, step 6): the nearest lane hauler whose lane
   * stops at the player's station is brought there, docked, traded and ready to leave. Returns what
   * happened, in words.
   */
  devHaulerHere(): string {
    const base = this.baseAt();
    if (!base) return "Dock first";
    const { ship } = this;
    const on = this.laneHaulers.filter((pilot) => this.laneStops(pilot)?.includes(base) && !this.carriesRider(pilot) && pilot.ship.critical <= 0);
    const pilot = on.sort((a, b) => Math.hypot(a.ship.x - ship.x, a.ship.y - ship.y) - Math.hypot(b.ship.x - ship.x, b.ship.y - ship.y))[0];
    if (!pilot) return "No lane hauler stops here";
    this.rebound(pilot, base);
    pilot.rescuing = null;
    Object.assign(pilot.ship, { vx: 0, vy: 0, spin: 0 });
    if (!this.dockInside(pilot.ship, base)) return "No free berth here";
    pilot.traded = true;
    pilot.tradedAt = this.clock;
    this.laneTrade(pilot, base);
    pilot.waitUntil = null;
    pilot.loading = 0;
    return `A hauler for ${this.baseName(this.nextStop(pilot, base)!.id)} is in`;
  }

  /** Whatever each base can spare past its cash buffer finishes paying for its next blueprint. */
  private buyBlueprints(): void {
    for (const base of this.bases) {
      const next = this.blueprintQueue(base)[0];
      if (!next) continue;
      const left = this.blueprintLeft(next, base);
      if (base.account.credits - this.tuning.stationCashBuffer < left) continue;
      base.account.credits -= left;
      this.meterBlueprint(this.actorAt(base), left, base);
      this.orderBlueprint(next, base);
    }
  }

  // Blocks: a base's projects are carried out to the site as crates of parts (step 4 of the
  // clamp-tow plan).

  /** Where a station's block pad is, in the world: on its dock side, off the dock's own line. */
  blockSpot(base: Base, previous = false): { x: number; y: number } {
    return onBody(base.body, padOf(base.body, "block pad") ?? { x: 0, y: 0 }, previous);
  }

  /**
   * The parts in one construction block, counted together: what the block item's recipe takes in
   * (`docs/recipes-factories-plan.md`, step 6). A project's parts are carried in blocks of this many.
   */
  blockSize(): number {
    const recipe = recipeFor(BLOCK);
    return Math.max(1, recipe ? recipe.inputs.reduce((sum, each) => sum + each.n, 0) : DEFAULT_BLOCK_PARTS);
  }

  /** What a block is worth: the parts in it, each at its price. A job's deposit. */
  blockDeposit(): number {
    const recipe = recipeFor(BLOCK);
    if (!recipe) return this.price(STATION, SHIP, BLOCK);
    return recipe.inputs.reduce((sum, each) => sum + this.price(STATION, SHIP, each.item as PartId, each.n), 0);
  }

  /**
   * A base's workshop makes a block for a job, from the parts it holds past its reserve: the
   * block item's recipe's inputs are used up, booked in the ledger. False, taking nothing, when
   * it has no factory that runs the recipe or can't spare the inputs.
   */
  private makeBlockFor(base: Base): boolean {
    const recipe = recipeFor(BLOCK);
    if (!recipe || !this.factoryFor(base, recipe.conditions.factory)) return false;
    const reserve = (id: PartId) => (this.serviceItems().includes(id) ? this.tuning.stationReserveParts - (base.partCarry.get(id) ?? 0) : 0);
    if (!recipe.inputs.every((each) => this.stockOf(base, each.item as PartId) - reserve(each.item as PartId) >= each.n)) return false;
    for (const each of recipe.inputs) {
      this.addTo(base.stock, each.item as PartId, -each.n, "blocks");
      this.flow(each.item as PartId, -each.n);
      this.meterFactory(base, each.item as PartId, -each.n);
    }
    return true;
  }

  /** A block at a pad, ready to be carried: as big and as tough as a tier-1 rock, and as heavy. */
  makeBlock(base: Base, site: Project, x: number, y: number): Block {
    return {
      block: true,
      x,
      y,
      px: x,
      py: y,
      vx: 0,
      vy: 0,
      radius: BLOCK_RADIUS,
      hp: Math.max(1, Math.ceil((this.tuning.rockToughness * BLOCK_RADIUS) / 60)),
      angle: 0,
      prevAngle: 0,
      spin: 0,
      base: base.id,
      site,
      carrier: null,
      payer: null,
    };
  }

  /**
   * Where a project's site is now, or a tick ago: the deposit being built, the deposit a battery of
   * turrets stands on, or the slice of a station's next frame the next block goes in. A station's own
   * turrets never take blocks, but their host answers too.
   */
  siteSpot(project: Project, previous = false): { x: number; y: number } {
    if ("frame" in project) {
      const base = this.projectBase(project);
      const growth = frameGrowth(project.frame);
      return base && growth ? onBody(base.body, nextSlice(growth, project.build), previous) : { x: 0, y: 0 };
    }
    if (!("guns" in project)) return { x: project.x, y: project.y };
    const { host } = project;
    return { x: host.x, y: host.y };
  }

  /** Where a project's site is, as something to fly to: a place on a station turns with it. */
  siteTarget(project: Project): { x: number; y: number; px: number; py: number } {
    const at = this.siteSpot(project);
    const was = "frame" in project ? this.siteSpot(project, true) : at;
    return { x: at.x, y: at.y, px: was.x, py: was.y };
  }

  /** Where a project's site will be at a time on the clock, for a trip planned ahead. */
  private siteSpotAt(project: Project, time: number): { x: number; y: number } {
    if ("frame" in project) {
      const base = this.projectBase(project);
      const growth = frameGrowth(project.frame);
      if (!base || !growth) return { x: 0, y: 0 };
      const at = this.poiAt(base.body, time);
      const slice = nextSlice(growth, project.build);
      const turn = base.body.rotation + orbitRate(base.spec.rotationPeriod) * (time - this.clock);
      return { x: at.x + Math.cos(turn) * slice.x - Math.sin(turn) * slice.y, y: at.y + Math.sin(turn) * slice.x + Math.cos(turn) * slice.y };
    }
    if (!("guns" in project)) return this.depositSpotAt(project.at, project.toward, time);
    const { host } = project;
    if ("ore" in host) return this.depositSpotAt(host.at, host.toward, time);
    return this.poiAt(host, time);
  }

  /** Where a deposit sits by its field at a time on the clock. */
  private depositSpotAt(at: Poi, toward: Poi, time: number): { x: number; y: number } {
    const from = this.poiAt(at, time);
    const to = this.poiAt(toward, time);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy) || 1;
    const out = at.reach + this.tuning.depositGap;
    return { x: from.x + (dx / distance) * out, y: from.y + (dy / distance) * out };
  }

  /** What a project's funding was: its price, held to pay the blocks that build it. */
  private projectPrice(project: Project): number {
    if ("frame" in project) return this.tuning.armPrice;
    if (!("guns" in project)) return this.tuning.depositPrice;
    return project.id === "stationGuards" ? this.tuning.stationGuardPrice : this.tuning.depositGuardPrice;
  }

  /**
   * A project from a save made before construction was generic: its parts, funding and block
   * plan go into its construction. One from before projects were carried in blocks gets the
   * share of its price still to pay, as such saves always did.
   */
  private takeOldProject(project: Deposit | Battery): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = project as any;
    if (project.build || old.partsLeft === undefined) return;
    project.build = constructionFromOld(old, project.fromSwitch ? 0 : this.projectPrice(project), this.blockSize());
    for (const key of ["partsLeft", "partsUsed", "purse", "blocks", "paid"]) delete old[key];
  }

  /** The project of a base that blocks are made for: its deposit first, then the turrets for one, then a bigger frame for itself. */
  buildingProject(base: Base): Project | null {
    return (
      this.deposits.find((each) => each.base === base.id && !isBuilt(each.build)) ??
      this.batteries.find((each) => each.base === base.id && each.id === "depositGuards" && !isBuilt(each.build)) ??
      this.frameSite(base)
    );
  }

  /** The job a ship has taken and not yet collected, and the base whose pad it waits at. */
  blockJobFor(ship: Ship): { base: Base; job: BlockJob } | null {
    for (const base of this.bases) {
      const job = base.blocks.find((each) => each.carrier === ship && this.siteOpen(each.site));
      if (job) return { base, job };
    }
    return null;
  }

  /**
   * Takes a block job at the base the ship is docked at: a waiting block, its deposit paid. With
   * `buffer`, the ship keeps that many credits back. Answers the job, or null.
   */
  takeBlockJob(ship: Ship = this.ship, buffer = 0): BlockJob | null {
    // Traffic takes a job at its stop, the service ring or the dock; the player in the shop.
    const base = ship === this.ship ? this.baseAt(ship) : this.stopAt(ship);
    if (!this.hasClamp(ship)) return null;
    if (!base) return null;
    // A job it already has is the one it takes: taking two would be two deposits.
    const already = this.blockJobFor(ship);
    if (already) return already.job;
    return this.claimBlockJob(ship, base, buffer);
  }

  /**
   * Gives a ship a waiting block job at a base, its deposit paid. A record's stop takes one this
   * way, without docking. Answers the job, or null.
   */
  claimBlockJob(ship: Ship, base: Base, buffer = 0): BlockJob | null {
    const job = base.blocks.find((each) => each.carrier === null && this.siteOpen(each.site));
    if (!job) return null;
    const deposit = this.blockDeposit();
    const account = this.accountOf(ship);
    if (account.credits - deposit < buffer) return null;
    account.credits -= deposit;
    // The project holds the deposit, through its owner's account: its station's.
    const holder = this.accountFor(job.site) ?? base.account;
    holder.credits += deposit;
    job.carrier = ship;
    job.payer = ship;
    return job;
  }

  /**
   * Sets a block into its project: its parts are used, the carrier is paid the deposit back plus
   * the project's share of its funding, and the last block finishes it.
   */
  private placeBlock(block: Block): void {
    const project = block.site;
    const base = this.bases.find((each) => each.id === block.base) ?? null;
    const at = this.blocks.indexOf(block);
    if (at >= 0) this.blocks.splice(at, 1);
    if (!this.siteOpen(project)) {
      // It closed under the block, such as an older save's extra: the base gives the deposit back.
      if (block.payer) {
        const holder = this.accountFor(project) ?? base?.account;
        if (holder) holder.credits -= this.blockDeposit();
        this.accountOf(block.payer).credits += this.blockDeposit();
      }
      return;
    }
    // The pay is the project's funding shared over its blocks, never more than is left of it.
    const pay = setBlockIn(project.build, this.blockSize());
    // The deposit comes back from the account that held it; the pay was held as the project's own.
    const deposit = this.blockDeposit();
    const holder = this.accountFor(project) ?? base?.account;
    if (holder) holder.credits -= deposit;
    if (block.payer) {
      const payer = this.accountOf(block.payer);
      payer.credits += deposit;
    }
    const placer = block.carrier ?? block.releasedBy ?? null;
    if (placer && pay > 0) {
      this.accountOf(placer).credits += pay;
      placer.earned += pay;
    }
    const spot = this.siteSpot(project);
    this.events.push({ type: "payout", x: spot.x, y: spot.y, amount: deposit + (placer ? pay : 0) });
    if (!isBuilt(project.build)) return;
    if ("frame" in project) this.finishFrameSite(project);
    else if ("guns" in project) this.finishBattery(project);
    else this.finishDeposit(project);
  }

  /**
   * Projects catch a block let go of near them, gently, and set it into the frame. A block let go
   * of too fast knocks on the frame and may break, as a rock let go of hits a station.
   */
  private catchBlocks(dt: number): void {
    const { siteRange, catchPull, clampSpeed } = this.tuning;
    const projects: Project[] = [...this.deposits, ...this.batteries, ...this.bases.flatMap((base) => base.growingTo ?? [])];
    for (const block of this.blocks) {
      if (block.held || block.releasedBy === undefined) continue;
      let best: Project | null = null;
      let nearest = siteRange;
      for (const project of projects) {
        if (!this.siteOpen(project)) continue;
        const at = this.siteSpot(project);
        const distance = Math.hypot(block.x - at.x, block.y - at.y);
        if (distance > nearest) continue;
        best = project;
        nearest = distance;
      }
      if (!best) continue;
      block.held = "catch";
      block.catcher = best;
    }
    for (const block of [...this.blocks]) {
      if (block.held !== "catch") continue;
      const project = block.catcher;
      if (!project || !this.siteOpen(project)) {
        delete block.held;
        delete block.catcher;
        continue;
      }
      const at = this.siteSpot(project);
      const dx = at.x - block.x;
      const dy = at.y - block.y;
      const distance = Math.hypot(dx, dy);
      const want = Math.min(SITE_LANDING, Math.sqrt(2 * catchPull * distance));
      const changeX = (distance > 0 ? (dx / distance) * want : 0) - block.vx;
      const changeY = (distance > 0 ? (dy / distance) * want : 0) - block.vy;
      const change = Math.hypot(changeX, changeY);
      const most = catchPull * dt;
      const share = change > most ? most / change : 1;
      block.vx += changeX * share;
      block.vy += changeY * share;
      block.px = block.x;
      block.py = block.y;
      block.x += block.vx * dt;
      block.y += block.vy * dt;
      if (distance > CATCH_ARRIVE) continue;
      const speed = Math.hypot(block.vx, block.vy);
      if (speed > clampSpeed) {
        // Too fast to set down: it knocks on the frame and may break.
        const damage = Math.max(0, speed - this.tuning.safeImpactSpeed) * this.tuning.damagePerSpeed * this.tuning.towDamageScale;
        block.hp -= damage;
        block.vx *= -this.tuning.bounce;
        block.vy *= -this.tuning.bounce;
        if (block.hp <= 0) this.breakBlock(block);
        continue;
      }
      this.placeBlock(block);
    }
  }

  private depositSpot(at: Poi, toward: Poi): { x: number; y: number } {
    const dx = toward.x - at.x;
    const dy = toward.y - at.y;
    const distance = Math.hypot(dx, dy) || 1;
    const out = at.reach + this.tuning.depositGap;
    return { x: at.x + (dx / distance) * out, y: at.y + (dy / distance) * out };
  }

  /** A base's deposit: out by the field it sits by, on that base's side. */
  private addDeposit(base: Base, fromSwitch: boolean, parts: number, purse = 0): Deposit {
    const at = this.baseField(base).poi;
    const toward = base.body;
    const { x, y } = this.depositSpot(at, toward);
    const name = "field deposit";
    const build = startConstruction(parts, purse, this.blockSize());
    const deposit: Deposit = { name, base: base.id, owner: base.id, at, toward, x, y, px: x, py: y, ore: new Map(), fromSwitch, parts: resolveParts(DEPOSIT_FRAME), build };
    this.deposits.push(deposit);
    return deposit;
  }

  /** The base a project is for. Projects of a base that's gone are dropped with it (see `applyLayout`). */
  private projectBase(project: Project): Base | null {
    return this.bases.find((base) => base.id === project.base) ?? null;
  }

  /** Keeps each deposit at its spot by its POI, and in step with the testing switch. */
  private moveDeposits(): void {
    if (this.tuning.depositFree && this.extraFields.length > 0) {
      for (const base of this.bases) {
        if (hasPart(base.body, "projects") && !this.deposits.some((deposit) => deposit.base === base.id)) this.addDeposit(base, true, 0);
      }
    }
    if (this.tuning.depositFree) {
      for (const deposit of this.deposits) if (!isBuilt(deposit.build)) this.finishDeposit(deposit);
    }
    if (!this.tuning.depositFree) this.deposits = this.deposits.filter((deposit) => !deposit.fromSwitch);
    for (const deposit of this.deposits) {
      // The places come from the layout and aren't saved, so a loaded deposit finds its own again.
      const base = this.projectBase(deposit);
      if (base && this.extraFields.length > 0) {
        deposit.at = this.baseField(base).poi;
        deposit.toward = base.body;
      }
      deposit.px = deposit.x;
      deposit.py = deposit.y;
      Object.assign(deposit, this.depositSpot(deposit.at, deposit.toward));
    }
  }

  private finishDeposit(deposit: Deposit): void {
    finishConstruction(deposit.build);
    const base = this.projectBase(deposit);
    base?.blueprintsOrdered.delete("deposit");
    this.settleProject(deposit);
    if (this.tuning.chatter && base && hasPart(base.body, "radio")) this.chatter.depositBuilt(this, base.body);
  }

  /**
   * A project is finished or gone: whatever block of its is still waiting, carried or adrift can
   * never be placed, so its deposit goes back to whoever paid it rather than stay with the base.
   */
  private settleProject(project: Project): void {
    const deposit = this.blockDeposit();
    const holder = this.accountFor(project);
    const refund = (payer: Ship | null, base: Base | null) => {
      if (!payer) return;
      const from = holder ?? base?.account;
      if (from) from.credits -= deposit;
      this.accountOf(payer).credits += deposit;
    };
    for (const base of this.bases) {
      const jobs = base.blocks.filter((job) => job.site === project);
      if (jobs.length === 0) continue;
      for (const job of jobs) refund(job.payer, base);
      base.blocks = base.blocks.filter((job) => job.site !== project);
    }
    for (const block of [...this.blocks]) {
      if (block.site !== project) continue;
      const base = this.bases.find((each) => each.id === block.base) ?? null;
      refund(block.payer, base);
      this.breakBlock(block);
    }
  }

  /**
   * The turrets a battery part on this host stands, as its data or else the tuning says for that
   * host: a station's in an arc in front of it, a deposit's round its ring. Null without one.
   */
  private guardsOf(host: FrameBody | Deposit): { count: number; arc: number; distance: number } | null {
    const battery = partOn(host.parts, "battery");
    if (!battery) return null;
    const { data } = battery;
    const { tuning } = this;
    if (host.name === "field deposit") return { count: data.count ?? tuning.depositGuardCount, arc: data.arc ?? 360, distance: data.distance ?? tuning.depositReach };
    return { count: data.count ?? tuning.stationGuardCount, arc: data.arc ?? tuning.stationGuardArc, distance: data.distance ?? tuning.stationGuardDistance };
  }

  private addBattery(base: Base, id: Battery["id"], fromSwitch: boolean, parts: number, purse = 0): void {
    const host = id === "stationGuards" ? base.body : this.deposits.find((deposit) => deposit.base === base.id && isBuilt(deposit.build));
    // Only something with a battery part on its frame gets turrets.
    const guards = host && this.guardsOf(host);
    if (!host || !guards) return;
    const count = guards.count;
    const guns: Guard[] = [];
    for (let i = 0; i < count; i++) {
      const controls = { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false };
      const gun = this.makeShip(host.x, host.y, controls);
      gun.faction = "defender";
      guns.push({ x: host.x, y: host.y, px: host.x, py: host.y, angle: 0, prevAngle: 0, cooldown: 0, gun });
    }
    const build = startConstruction(parts, purse, this.blockSize());
    const owner = id === "stationGuards" ? base.id : depositId(base.id);
    const battery: Battery = { id, base: base.id, owner, host, guns, fromSwitch, build };
    this.batteries.push(battery);
    this.placeGuards(battery);
    for (const guard of guns) {
      guard.px = guard.x;
      guard.py = guard.y;
    }
  }

  /**
   * Floating, and placed by where things are. On a deposit's ring, starting square to the
   * way to the station. For a station, in an arc in front of it, facing the field it sits by.
   */
  private placeGuards(battery: Battery): void {
    const { host, guns } = battery;
    const base = this.projectBase(battery);
    if (!base) return;
    const guards = this.guardsOf(host as FrameBody | Deposit);
    if (!guards) return;
    const atDeposit = host.name === "field deposit";
    const toward = atDeposit ? host.toward : this.baseField(base).poi;
    const facing = Math.atan2(toward.y - host.y, toward.x - host.x);
    const radius = guards.distance;
    const arc = (guards.arc * Math.PI) / 180;
    guns.forEach((guard, i) => {
      const angle = atDeposit
        ? facing + Math.PI / 2 + (i * Math.PI * 2) / guns.length
        : facing + (guns.length > 1 ? (i / (guns.length - 1) - 0.5) * arc : 0);
      guard.px = guard.x;
      guard.py = guard.y;
      guard.x = host.x + Math.cos(angle) * radius;
      guard.y = host.y + Math.sin(angle) * radius;
      guard.gun.x = guard.x;
      guard.gun.y = guard.y;
    });
  }

  /** Each base that builds projects gets this battery free while its testing switch is on, and loses a free one when it's off. */
  private syncFreeBattery(id: Battery["id"], free: boolean): void {
    for (const base of this.bases) {
      if (!hasPart(base.body, "projects")) continue;
      const battery = this.batteries.find((candidate) => candidate.id === id && candidate.base === base.id);
      if (free && !battery) this.addBattery(base, id, true, 0);
      if (free && battery && !isBuilt(battery.build)) this.finishBattery(battery);
      if (!free && battery?.fromSwitch) this.batteries = this.batteries.filter((other) => other !== battery);
    }
  }

  /** Keeps the turrets on what they stand on, and in step with the testing switches. */
  private moveGuards(): void {
    this.syncFreeBattery("stationGuards", this.tuning.guardsStationFree);
    this.syncFreeBattery("depositGuards", this.tuning.guardsDepositFree);
    // Turrets go when the deposit under them does.
    this.batteries = this.batteries.filter((battery) => {
      if (battery.host.name !== "field deposit" || this.deposits.includes(battery.host)) return true;
      this.projectBase(battery)?.blueprintsOrdered.delete(battery.id);
      return false;
    });
    for (const battery of this.batteries) {
      // A station's turrets stand on its station as the layout has it now, a loaded game's too.
      const base = this.projectBase(battery);
      if (battery.id === "stationGuards" && base) battery.host = base.body;
      this.placeGuards(battery);
    }
  }

  private finishBattery(battery: Battery): void {
    finishConstruction(battery.build);
    const base = this.projectBase(battery);
    base?.blueprintsOrdered.delete(battery.id);
    this.settleProject(battery);
    if (this.tuning.chatter && base && hasPart(base.body, "radio")) this.chatter.guardsBuilt(this, base.body, battery.id === "stationGuards");
  }

  /** Whether a spot is inside the reach of any finished turrets. */
  inGuardRange(x: number, y: number): boolean {
    const { guardRange } = this.tuning;
    return this.batteries.some(
      ({ guns, build }) => isBuilt(build) && guns.some((guard) => Math.hypot(guard.x - x, guard.y - y) < guardRange),
    );
  }

  /** Each finished gun turns toward the nearest pirate in reach that it can see, and fires once lined up. */
  private fireGuards(dt: number): void {
    const { guardRange, guardShotsPerSecond, guardTurn, shotSpeed } = this.tuning;
    const pirates = this.fighters
      .filter((pilot) => !pilot.record)
      .map((pilot) => pilot.ship)
      .filter((ship) => ship.faction === "pirate" && !this.isHome(ship));
    for (const battery of this.batteries) {
      if (!isBuilt(battery.build)) continue;
      for (const guard of battery.guns) {
        guard.cooldown = Math.max(0, guard.cooldown - dt);
        guard.prevAngle = guard.angle;
        let target: Ship | null = null;
        let nearest = Infinity;
        for (const pirate of pirates) {
          const distance = Math.hypot(pirate.x - guard.x, pirate.y - guard.y);
          if (distance < guardRange && distance < nearest && this.clearSight(guard.x, guard.y, pirate.x, pirate.y)) {
            nearest = distance;
            target = pirate;
          }
        }
        if (!target) continue;
        const flight = nearest / shotSpeed;
        const aim = Math.atan2(target.y + target.vy * flight - guard.y, target.x + target.vx * flight - guard.x);
        const off = Math.atan2(Math.sin(aim - guard.angle), Math.cos(aim - guard.angle));
        const turn = guardTurn * dt;
        guard.angle += Math.max(-turn, Math.min(turn, off));
        const lined = Math.abs(off) < Math.atan2(SHIP_RADIUS * 2, nearest);
        if (lined && guard.cooldown <= 0 && guardShotsPerSecond > 0) {
          guard.cooldown = 1 / guardShotsPerSecond;
          this.fireGuard(guard, guardRange / shotSpeed);
        }
      }
    }
  }

  private fireGuard(guard: Guard, life: number): void {
    const { shotSpeed } = this.tuning;
    const cos = Math.cos(guard.angle);
    const sin = Math.sin(guard.angle);
    const x = guard.x + cos * GUARD_BARREL;
    const y = guard.y + sin * GUARD_BARREL;
    this.shots.push({
      x,
      y,
      px: x,
      py: y,
      vx: cos * shotSpeed,
      vy: sin * shotSpeed,
      life,
      precise: false,
      from: guard.gun,
      guard: true,
    });
    this.events.push({ type: "shot", x, y });
  }

  /**
   * Funded projects are built from whatever parts their base can spare past its reserve. The
   * station's own turrets go straight onto it, since they stand on the station; every other
   * project is a block at the station's pad, for someone to carry out to the site.
   */
  private buildProjects(dt: number): void {
    const { depositBuildRate, stationReserveParts, blocksWaiting } = this.tuning;
    const blockParts = this.blockSize();
    for (const base of this.bases) {
      // A job whose project finished, or whose carrier is gone, stops waiting.
      base.blocks = base.blocks.filter((job) => this.siteOpen(job.site) && (job.carrier === null || this.inWorld(job.carrier)));
      if (base.blocks.length >= blocksWaiting) continue;
      const project = this.buildingProject(base);
      if (!project) continue;
      // Only as many as the project still needs: blocks waiting, carried or adrift cover the rest.
      const wanted = Math.ceil(project.build.left / blockParts);
      if (this.blocksOut(base, project) >= wanted) continue;
      // The workshop makes the crate as the job starts, from the parts the station holds.
      if (!this.makeBlockFor(base)) continue;
      base.blocks.push({ site: project, carrier: null, payer: null });
    }
    // The station's own turrets: the one project with no trip to make.
    for (const battery of this.batteries) {
      if (battery.id !== "stationGuards" || isBuilt(battery.build)) continue;
      const base = this.projectBase(battery);
      if (!base) continue;
      // Its parts go in as they'd go into blocks, a block's recipe at a time, short of the reserve.
      const used = Math.min(depositBuildRate * dt, this.spareBlocks(base, stationReserveParts) * this.blockSize(), battery.build.left);
      if (used <= 0) continue;
      this.spendParts(base, this.blockParts(used), "construction");
      if (!addParts(battery.build, used)) continue;
      this.finishBattery(battery);
    }
    for (const base of this.bases) {
      this.growStation(base, dt);
      if (base.growingTo) this.swapFrame(base, base.growingTo, dt);
    }
  }

  /** Blocks made for a project and not set in yet: at the pad, carried or adrift. */
  private blocksOut(base: Base, project: Project): number {
    return base.blocks.filter((job) => job.site === project).length + this.blocks.filter((block) => block.site === project).length;
  }

  // Station growth (`docs/station-growth-plan.md`): a station that stays short of something builds a
  // part that makes it, from its own stock.

  /** The expansion a station is building, or null: none, or growth is switched off. */
  private growing(base: Base): Growing | null {
    return this.tuning.stationGrowth ? base.expansion : null;
  }

  /** One tick of a station's growth: its shortages, once a second, and the parts that go in. */
  private growStation(base: Base, dt: number): void {
    if (!this.tuning.stationGrowth) {
      base.shortFor.clear();
      base.sizeShort = 0;
      return;
    }
    if (Math.round(this.clock / TICK) % SHORT_CHECK_TICKS === 0) {
      this.countShortages(base, SHORT_CHECK_TICKS * TICK);
      this.countSizeShort(base, SHORT_CHECK_TICKS * TICK);
    }
    if (base.expansion && !this.warming) this.buildExpansion(base, base.expansion, dt);
  }

  /** Why a station can't start an expansion now, in words, or null when it can. */
  private growthRefusal(base: Base, def: Expansion): string | null {
    const refused = expansionRefusal(def, base.body.frame, base.body.parts);
    if (refused) return refused;
    return this.goodsTarget(base, def.cures) > 0 ? null : `it has no use for ${partOf(def.cures).label.toLowerCase()}`;
  }

  /** Counts how long a station has been short of each item an expansion it can have would cure, and starts one that's due. */
  private countShortages(base: Base, seconds: number): void {
    const { growthShortShare, growthShortSeconds } = this.tuning;
    const seen = new Set<PartId>();
    const cured = base.expansion && expansionDef(base.expansion.id)?.cures;
    for (const def of EXPANSIONS) {
      // What's being built is seen to: its item isn't counted.
      if (def.cures === cured) continue;
      // The first that cures an item and can go here is the one for it.
      if (seen.has(def.cures) || this.growthRefusal(base, def) !== null) continue;
      seen.add(def.cures);
      if (this.heldAt(base, def.cures) >= this.goodsTarget(base, def.cures) * growthShortShare) {
        base.shortFor.delete(def.cures);
        continue;
      }
      const short = (base.shortFor.get(def.cures) ?? 0) + seconds;
      base.shortFor.set(def.cures, short);
      if (short >= growthShortSeconds - 1e-6 && !base.expansion) this.startExpansion(base, def);
    }
    for (const id of base.shortFor.keys()) if (!seen.has(id)) base.shortFor.delete(id);
  }

  private startExpansion(base: Base, def: Expansion): void {
    base.expansion = startGrowing(def, freeMount(def, base.body.frame, base.body.parts)!);
    base.shortFor.delete(def.cures);
  }

  /** How many of an item a station can put into an expansion: what it holds past its reserve, less what its services already owe. */
  private spareForGrowth(base: Base, id: PartId): number {
    return Math.max(0, this.stockOf(base, id) - (base.partCarry.get(id) ?? 0) - this.tuning.stationReserveParts);
  }

  /** Puts what a station can spare into its expansion, each item on its own, so one doesn't wait for another. */
  private buildExpansion(base: Base, growing: Growing, dt: number): void {
    let budget = this.tuning.depositBuildRate * dt;
    for (const [id, left] of growing.left) {
      const n = Math.min(budget, left, this.spareForGrowth(base, id));
      if (n <= 0) continue;
      this.spendParts(base, new Map([[id, n]]), "construction");
      budget -= n;
      if (left - n <= 1e-9) growing.left.delete(id);
      else growing.left.set(id, left - n);
    }
    if (growing.left.size > 0) return;
    base.grown = { ...base.grown, [growing.mount]: grownPart(expansionDef(growing.id)!) };
    base.expansion = null;
    this.fitBaseParts(base);
  }

  // A station's size (`docs/station-arm-plan.md`): a bigger frame, put together beside it from blocks,
  // and slid onto it once its dock has emptied.

  /** What a station can grow into next, or undefined: nothing in its layout, or it is that size already. */
  private nextGrowth(base: Base): FrameGrowth | undefined {
    return base.size === null && base.spec.growsTo !== undefined && base.spec.growsTo !== base.body.frame ? frameGrowth(base.spec.growsTo) : undefined;
  }

  /** The bigger frame a station makes blocks for now, or null: none, all in, or growth is switched off. */
  private frameSite(base: Base): FrameSite | null {
    const site = base.growingTo;
    return site && this.tuning.stationGrowth && !isBuilt(site.build) ? site : null;
  }

  /**
   * Whether a base's bigger frame is under way with a block waiting at its pad for a ship to carry
   * it (`docs/station-arm-plan.md`, slice 1b): the one project that asks the base's own traffic
   * to turn tow ship without the usual roll.
   */
  frameTowWanted(base: Base): boolean {
    const site = this.frameSite(base);
    return site !== null && base.blocks.some((job) => job.site === site && job.carrier === null);
  }

  /** What the blocks still to be made for a station's bigger frame take, by item. */
  private frameNeeds(base: Base): ReadonlyMap<PartId, number> {
    const n = this.frameBlocksToMake(base);
    const recipe = n > 0 ? recipeFor(BLOCK) : null;
    return recipe ? new Map(recipe.inputs.map((each) => [each.item as PartId, each.n * n])) : NO_NEEDS;
  }

  private frameBlocksToMake(base: Base): number {
    const site = this.frameSite(base);
    return site ? Math.max(0, Math.ceil(site.build.left / this.blockSize()) - this.blocksOut(base, site)) : 0;
  }

  /**
   * Counts how long a station that can grow has been short of what its next size starts for, with
   * too little of the ore to make even one, and starts on it when that has gone on long enough. The
   * time before the game begins doesn't count, so none begins with one under way.
   */
  private countSizeShort(base: Base, seconds: number): void {
    const growth = this.nextGrowth(base);
    if (!growth || base.growingTo || this.warming) {
      base.sizeShort = 0;
      return;
    }
    const lacks = recipeFor(growth.short)?.inputs.find((each) => each.item === growth.lacks)?.n ?? 1;
    const short = this.heldAt(base, growth.short) < this.goodsTarget(base, growth.short) * this.tuning.growthShortShare && this.heldAt(base, growth.lacks) < lacks;
    base.sizeShort = short ? base.sizeShort + seconds : 0;
    if (base.sizeShort >= this.tuning.growthShortSeconds - 1e-6) this.startFrameSite(base, growth);
  }

  /** Starts a station's bigger frame, if it can pay for having the blocks brought and keep its cash buffer, as for a blueprint: with nothing left it couldn't buy the ore it waits for. */
  private startFrameSite(base: Base, growth: FrameGrowth): void {
    const { armPrice, stationCashBuffer } = this.tuning;
    if (base.account.credits < armPrice + stationCashBuffer) return;
    base.account.credits -= armPrice;
    const size = this.blockSize();
    base.growingTo = { frame: growth.frame, base: base.id, build: startConstruction(growth.blocks * size, armPrice, size), stage: "building", since: this.clock, slid: 0 };
    base.sizeShort = 0;
    if (this.tuning.chatter && hasPart(base.body, "radio")) this.chatter.sizeStarted(this, base.body, growth.label, partOf(growth.short).label.toLowerCase());
  }

  /** Every block is in: any still out is settled, and what's left of the purse goes back. Closing the dock is `swapFrame`'s. */
  private finishFrameSite(site: FrameSite): void {
    finishConstruction(site.build);
    this.settleProject(site);
    this.returnPurse(site);
  }

  /** What no block was paid for goes back to the station that put it up. */
  private returnPurse(site: FrameSite): void {
    const { build } = site;
    const account = this.accountFor(site);
    if (account) account.credits += build.purse - build.paid;
    build.paid = build.purse;
  }

  /** The layout no longer has the station grow to this: its blocks are settled, its purse goes back, and it's gone. */
  private dropFrameSite(base: Base): void {
    const site = base.growingTo;
    if (!site) return;
    this.settleProject(site);
    this.returnPurse(site);
    base.growingTo = null;
  }

  /** Whether a station gives out no pads or berths because its new frame is ready to go on. */
  private dockClosed(base: Base): boolean {
    return !!base.growingTo && base.growingTo.stage !== "building";
  }

  /**
   * The body ships coming to dock at a station go by: the station, or, while it is closed for its
   * new frame, the station as it will be. So the line forms off the new way in, clear of the slide.
   */
  private dockBody(station: Poi): Poi {
    const base = this.baseOf(station);
    if (!base?.growingTo || !this.dockClosed(base)) return station;
    const { body } = base;
    let next = this.nextBodies.get(body.parts);
    if (!next) {
      const { frame } = base.growingTo;
      // Everything but its frame and parts is the station's own, as it is each time it's asked.
      next = Object.create(body, { frame: { value: frame }, parts: { value: this.partsOn(base, frame) } }) as FrameBody;
      this.nextBodies.set(body.parts, next);
    }
    return next;
  }

  /** One tick of a finished frame going on: the dock closes, empties, the frame slides over, and it's the station's. */
  private swapFrame(base: Base, site: FrameSite, dt: number): void {
    const growth = frameGrowth(site.frame);
    if (!growth || !isBuilt(site.build)) return;
    if (site.stage === "building") {
      Object.assign(site, { stage: "closing", since: this.clock });
      // A course the player set for the old way in goes to the new one, as the line does.
      const at = this.dockPoint(false, base.body, this.ship);
      this.clickPilot.dockMoved(base.body, this.toStationAxes(at.x - base.body.x, at.y - base.body.y, base.body));
    }
    // A place given out and not flown to yet is taken back: its ship waits in line.
    for (const ship of this.dockingShips()) {
      const { dock } = ship;
      if (dock?.base !== base.id || dock.stage !== "claimed" || dock.hand || dock.out || dock.index < 0 || this.within(base, ship)) continue;
      dock.index = -1;
      delete dock.settle;
    }
    if (this.slideBlocked(base, growth)) return;
    if (site.stage === "closing") Object.assign(site, { stage: "sliding", since: this.clock });
    site.slid += dt;
    if (site.slid >= this.tuning.armSlideSeconds) this.putFrameOn(base, site, growth);
  }

  /** Whether a ship is inside a station's outline as it is now. */
  private within(base: Base, ship: Ship): boolean {
    return this.insideOutline(base.body, this.toStationAxes(ship.x - base.body.x, ship.y - base.body.y, base.body));
  }

  /** Whether a ship is docked at a station, under its roof, or anywhere its new frame would slide through or take. */
  private slideBlocked(base: Base, growth: FrameGrowth): boolean {
    const { body } = base;
    const inWay = (at: { x: number; y: number }, reach: number) => inSlideWay(growth, this.toStationAxes(at.x - body.x, at.y - body.y, body), reach);
    return this.ships.some((ship) => {
      if (ship === this.ship && this.down) return false;
      const { dock } = ship;
      if (dock?.base === base.id && (dock.stage === "clamped" || dock.stage === "beamIn" || dock.stage === "beamOut" || dock.hand)) return true;
      if (this.within(base, ship) || inWay(ship, hullMaxReach(ship.model) * SHIP_RADIUS)) return true;
      return ship.tow !== null && inWay(ship.tow, ship.tow.radius);
    });
  }

  /** The new frame is on: the station's from here on, with its parts read again. The station itself hasn't moved. */
  private putFrameOn(base: Base, site: FrameSite, growth: FrameGrowth): void {
    base.size = site.frame;
    base.growingTo = null;
    this.fitBaseParts(base);
    // Ships in line keep their place: they have waited off the new way in since the dock closed.
    // The ones staying out of view are put there.
    for (const pilot of [...this.drones, ...this.traffic, ...this.fighters, ...this.laneHaulers]) {
      const { dock } = pilot.ship;
      if (pilot.record && dock?.stage === "stay" && dock.base === base.id) this.stayAt(pilot.ship, base.body);
    }
    if (this.tuning.chatter && hasPart(base.body, "radio")) this.chatter.sizeStands(this, base.body, growth.label);
  }

  /** What a station's next frame looks like beside it: how far to the side, how many blocks are in, and its shape. Null with none. */
  frameLook(base: Base): { growth: FrameGrowth; blocks: number; offset: number; stage: FrameSite["stage"] } | null {
    const site = base.growingTo;
    const growth = site && frameGrowth(site.frame);
    if (!site || !growth) return null;
    return { growth, blocks: blocksIn(growth, site.build), offset: slideOffset(growth, site.slid, this.tuning.armSlideSeconds), stage: site.stage };
  }

  /** Whether a spot in the world is on a station: its frame, or the bigger one being put together beside it. The plain square counts for any. */
  overStation(base: Base, x: number, y: number): boolean {
    const { body } = base;
    return this.overStationAt(base, this.toStationAxes(x - body.x, y - body.y, body));
  }

  /** The same for a spot in the station's own axes. */
  overStationAt(base: Base, local: { x: number; y: number }): boolean {
    if (Math.abs(local.x) <= STATION_HALF && Math.abs(local.y) <= STATION_HALF) return true;
    if (this.insideOutline(base.body, local)) return true;
    const next = this.frameLook(base);
    return !!next && insideOutline(next.growth.shape.map(([x, y]) => ({ x, y })), local.x - next.offset, local.y);
  }

  /** What a station's tooltip says of its next frame: how many blocks are in and what it waits for, or how the swap goes. */
  private frameLines(base: Base): string[] {
    const site = base.growingTo;
    const growth = site && frameGrowth(site.frame);
    if (!site || !growth) return [];
    const name = growth.label.split(" ").pop()!;
    if (site.stage === "sliding") return [`The ${name} slides into place`];
    if (isBuilt(site.build)) return [`The ${name} is ready: waiting for ships to leave`];
    const lines = [`Building: a ${growth.label}, ${blocksIn(growth, site.build)} of ${growth.blocks} blocks`];
    if (!this.frameSite(base)) return lines;
    if (base.blocks.some((job) => job.site === site && job.carrier === null)) return [...lines, "A block waits to be towed"];
    for (const [id, n] of this.frameNeeds(base)) lines.push(...this.waitingLine(base, id, n));
    return lines;
  }

  /** What a station's expansion looks like from outside: the part on its mount, and the share of its parts that are in. Null with none. */
  growthLook(base: Base): { mount: MountId; kind: FramePartKind; share: number } | null {
    const def = base.expansion && expansionDef(base.expansion.id);
    if (!base.expansion || !def) return null;
    const count = growthCount(def, base.expansion);
    return { mount: base.expansion.mount, kind: def.part.part, share: count.total > 0 ? count.in / count.total : 1 };
  }

  /** What a station's tooltip says of its expansion: how far it is, and what it waits for. */
  private growthLines(base: Base): string[] {
    const def = base.expansion && expansionDef(base.expansion.id);
    if (!base.expansion || !def) return [];
    const count = growthCount(def, base.expansion);
    const lines = [`Building: ${def.label}, ${Math.floor(count.in + 1e-6)} of ${count.total} parts`];
    if (!this.growing(base)) return lines;
    for (const [id, left] of base.expansion.left) {
      lines.push(...this.waitingLine(base, id, left));
    }
    return lines;
  }

  /** That a station waits for more of an item than it can spare, and for which ores to make it. Empty when it has enough. */
  private waitingLine(base: Base, id: PartId, needed: number): string[] {
    const missing = wholeLeft(needed - this.spareForGrowth(base, id));
    if (missing <= 0) return [];
    const ores = this.oresLacking(base, id, missing);
    return [`Waiting for ${missing} ${partOf(id).label.toLowerCase()}${ores.length > 0 ? ` (needs ${ores.join(" and ")})` : ""}`];
  }

  /**
   * The ores a station's own factory lacks to make this many of an item, by name. Empty when it lacks
   * none, can't make it, or has the last of it under way.
   */
  private oresLacking(base: Base, id: PartId, missing: number): string[] {
    for (const factory of base.factories) {
      const data = this.factoryData(base, factory);
      const recipe = data?.mode === "stock" ? recipesFor(data.kind).find((each) => each.makes === id) : undefined;
      if (!recipe) continue;
      if (factory.job?.makes === id && factory.job.yields >= missing) return [];
      return recipe.inputs.filter((each) => isOreItem(each.item) && this.heldAt(base, each.item as PartId) < each.n).map((each) => partOf(each.item as PartId).label.toLowerCase());
    }
    return [];
  }

  /** The station the dev panel's growth buttons work on: the one the player is docked at, or else the nearest. */
  private growthStation(): Base {
    return this.baseAt() ?? this.nearestBase(this.ship.x, this.ship.y);
  }

  /** For the dev panel (`docs/station-growth-plan.md`, step 4): starts an expansion without the ten minutes of shortage. Says what it did, or why it can't. */
  devStartExpansion(): string {
    const base = this.growthStation();
    const name = this.baseName(base.id);
    if (!this.tuning.stationGrowth) return "Station growth is switched off";
    const now = base.expansion && expansionDef(base.expansion.id);
    if (now) return `${name} is already building: ${now.label}`;
    const refusals = EXPANSIONS.map((def) => this.growthRefusal(base, def));
    const at = refusals.indexOf(null);
    if (at < 0) return `${name} can't: ${refusals[0]}`;
    this.startExpansion(base, EXPANSIONS[at]);
    return `${name} started: ${EXPANSIONS[at].label}`;
  }

  /** For the dev panel: puts what a station's expansion and the blocks of its bigger frame still lack into its stock, with no credits moved, so it fills at its usual rate and the blocks are made. */
  devBringParts(): string {
    const base = this.growthStation();
    const name = this.baseName(base.id);
    if (!base.expansion && !base.growingTo) return `${name} isn't building anything`;
    const needs = new Map(base.expansion?.left);
    for (const [id, n] of this.frameNeeds(base)) needs.set(id, (needs.get(id) ?? 0) + n);
    const brought: string[] = [];
    for (const [id, left] of needs) {
      const n = wholeLeft(left + this.tuning.stationReserveParts + (base.partCarry.get(id) ?? 0) - this.stockOf(base, id));
      if (n <= 0) continue;
      this.addTo(base.stock, id, n);
      brought.push(`${n} ${partOf(id).label.toLowerCase()}`);
    }
    return brought.length > 0 ? `${name} got ${brought.join(" and ")}` : `${name} has all it needs`;
  }

  /** For the dev panel ("Start arm", `docs/station-arm-plan.md`): starts a station's bigger frame without the ten minutes of shortage, and with the money if it lacks it. Says what it did, or why it can't. */
  devStartArm(): string {
    const base = this.growthStation();
    const name = this.baseName(base.id);
    if (!this.tuning.stationGrowth) return "Station growth is switched off";
    if (base.growingTo) return `${name} is already building a ${frameGrowth(base.growingTo.frame)!.label}`;
    const growth = this.nextGrowth(base);
    if (!growth) return base.size ? `${name} has grown already` : `${name} can't: its layout has nothing for it to grow into`;
    base.account.credits = Math.max(base.account.credits, this.tuning.armPrice + this.tuning.stationCashBuffer);
    this.startFrameSite(base, growth);
    return `${name} started: a ${growth.label}, ${growth.blocks} blocks`;
  }

  /** For the dev panel ("Add a block"): sets one block into the bigger frame of a station, from nowhere, its pay kept by the station. */
  devAddArmBlock(): string {
    return this.devSetBlocks(1);
  }

  /** For the dev panel ("Finish arm"): sets every block in. The swap still runs. */
  devFinishArm(): string {
    return this.devSetBlocks(Infinity);
  }

  private devSetBlocks(most: number): string {
    const base = this.growthStation();
    const name = this.baseName(base.id);
    const site = base.growingTo;
    const growth = site && frameGrowth(site.frame);
    if (!site || !growth) return `${name} isn't building a bigger frame: start one first`;
    if (isBuilt(site.build)) return `${name} has every block in`;
    for (let i = 0; i < most && !isBuilt(site.build); i++) base.account.credits += setBlockIn(site.build, this.blockSize());
    if (!isBuilt(site.build)) return `${name} has ${blocksIn(growth, site.build)} of ${growth.blocks} blocks in`;
    this.finishFrameSite(site);
    return `${name} has every block in: it goes on once the dock is empty`;
  }

  /** The open deposit a ship is close enough to trade with, and which carries it, or null. */
  depositAt(body: Body = this.ship): Deposit | null {
    const { depositReach } = this.tuning;
    return (
      this.deposits.find(
        (deposit) => isBuilt(deposit.build) && Math.hypot(deposit.x - body.x, deposit.y - body.y) < depositReach,
      ) ?? null
    );
  }

  /** The nearest deposit with room that's closer than the nearest dock, for a ship with ore to get rid of. */
  depositFor(ship: Ship): Deposit | null {
    const dock = this.dockPoint(false, this.nearestDock(ship.x, ship.y));
    let best = Math.hypot(dock.x - ship.x, dock.y - ship.y);
    let found: Deposit | null = null;
    for (const deposit of this.deposits) {
      const distance = Math.hypot(deposit.x - ship.x, deposit.y - ship.y);
      if (isBuilt(deposit.build) && this.depositRoom(deposit) > 0 && distance < best) {
        best = distance;
        found = deposit;
      }
    }
    return found;
  }

  /**
   * The nearest open deposit with room for at least one of the ore items a ship holds, however
   * far: for traffic turned away at a full dock, where `depositFor`'s "nearer than the dock" never holds.
   */
  depositWithRoom(ship: Ship): Deposit | null {
    const sizes = ship.hold.filter((placed) => isOreItem(placed.module.part)).map((placed) => volumeOf(placed.module.part));
    if (sizes.length === 0) return null;
    const smallest = Math.min(...sizes);
    let best = Infinity;
    let found: Deposit | null = null;
    for (const deposit of this.deposits) {
      const distance = Math.hypot(deposit.x - ship.x, deposit.y - ship.y);
      if (isBuilt(deposit.build) && this.depositRoom(deposit) >= smallest && distance < best) {
        best = distance;
        found = deposit;
      }
    }
    return found;
  }

  /**
   * The base nearest this one, not counting it or those named: where traffic turned away tries
   * next. A guess, not knowledge: it can't see that store from here.
   */
  otherBase(from: Base, excluded: ReadonlySet<string> = new Set()): Base | null {
    let best = Infinity;
    let found: Base | null = null;
    for (const base of this.bases) {
      if (base === from || excluded.has(base.id)) continue;
      const distance = Math.hypot(base.body.x - from.body.x, base.body.y - from.body.y);
      if (distance < best) {
        best = distance;
        found = base;
      }
    }
    return found;
  }

  /**
   * Traffic turned away at a full store has chosen what to do: it says so on the radio, with
   * where it's going. Out of view, as a record, it says nothing.
   */
  turnedAway(pilot: DronePilot, choice: TurnAway, base: Base, target: Target | null): void {
    if (!this.tuning.chatter || pilot.record) return;
    this.chatter.turnedAway(this, pilot.ship, choice, base, target);
  }

  /** How much room a deposit has left, in volume. */
  depositRoom(deposit: Deposit): number {
    let used = 0;
    for (const [id, count] of deposit.ore) used += volumeOf(id) * count;
    return Math.max(0, this.tuning.depositCapacity - used);
  }

  /** How much ore this ship could sell into the deposit right now. */
  depositSellable(ship: Ship, deposit: Deposit): number {
    return this.depositSale(ship, deposit, false);
  }

  /**
   * Sells the ore in a ship's bay into the deposit, for as much as it has room for, or just
   * counts what would go. Ore that holds something up in the bay stays.
   */
  private depositSale(ship: Ship, deposit: Deposit, sell: boolean): number {
    if (this.depositAt(ship) !== deposit) return 0;
    let room = this.depositRoom(deposit);
    let count = 0;
    let credits = 0;
    const soldItems = new Set<PartId>();
    // Loose ore goes first (`docs/cargo-bays-plan.md`, step 2).
    for (let i = ship.loose.length - 1; i >= 0; i--) {
      const { part } = ship.loose[i].module;
      if (!isOreItem(part) || !trades(deposit, "buys", part)) continue;
      const size = volumeOf(part);
      if (size > room) continue;
      room -= size;
      count++;
      credits += this.price(SHIP, DEPOSIT, part);
      if (!sell) continue;
      ship.loose.splice(i, 1);
      this.addTo(deposit.ore, part, 1);
      this.meterDeposit(ship, deposit, part, 1, this.price(SHIP, DEPOSIT, part));
      soldItems.add(part);
    }
    for (let i = ship.hold.length - 1; i >= 0; i--) {
      const placed = ship.hold[i];
      if (!isOreItem(placed.module.part) || !trades(deposit, "buys", placed.module.part)) continue;
      const size = volumeOf(placed.module.part);
      if (size > room) continue;
      if (this.floatingWithout(ship, i).length > 0) continue;
      room -= size;
      count++;
      credits += this.price(SHIP, DEPOSIT, placed.module.part);
      if (!sell) continue;
      ship.hold.splice(i, 1);
      this.addTo(deposit.ore, placed.module.part, 1);
      this.meterDeposit(ship, deposit, placed.module.part, 1, this.price(SHIP, DEPOSIT, placed.module.part));
      soldItems.add(placed.module.part);
    }
    if (!sell || count === 0) return count;
    this.accountOf(ship).credits += credits;
    // The deposit pays through its owner's account: its station's.
    const purse = this.accountFor(deposit);
    if (purse) purse.credits -= credits;
    ship.earned += credits;
    if (this.oreIn(ship) === 0) ship.trips++;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    this.postOreNews(ship, this.projectBase(deposit), soldItems);
    return count;
  }

  /** How many ore items a ship carries: every piece of ore in its bay. */
  oreIn(ship: Ship): number {
    let count = 0;
    for (const placed of ship.hold) if (isOreItem(placed.module.part)) count++;
    for (const block of ship.loose) if (isOreItem(block.module.part)) count++;
    return count;
  }

  /**
   * How much room a ship has for ore: the free cells of its bays that ore can reach, each bay
   * from its own entry. The entry's own cells are where things come in, so nothing sits on them.
   */
  cargoSpace(ship: Ship): number {
    let room = 0;
    for (const { mount, grid } of this.bays(ship)) room += reachableCells(grid, inBay(this.packed(ship), mount));
    // The player's room is physical (`docs/cargo-bays-plan.md`, step 2): none while nothing can get
    // in through an entry, and what tumbles loose takes its cells.
    // An AI ship's loose blocks take their cells too: it packs them later (step 3).
    if (ship !== this.ship) return ship.loose.length === 0 ? room : Math.max(0, room - looseCells(ship.loose));
    if (!this.intakeOpen(ship)) return 0;
    return Math.max(1, room - looseCells(ship.loose));
  }

  /** Everything that takes cells in the bays, for their rules. */
  packed(ship: Ship, hold: Placed[] = ship.hold): Placed[] {
    return hold;
  }

  /**
   * The ship's bays that aren't destroyed, each with its mount and grid, front to back (the
   * hull's mount order where two sit level): where scooped things go first, and the order the
   * ship screen shows them. A ship without one carries nothing.
   */
  bays(ship: Pick<Ship, "fit" | "model">): { mount: MountId; grid: BayGrid }[] {
    const out: { mount: MountId; grid: BayGrid }[] = [];
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      const grid = module && module.wear < 1 ? partOf(module.part).bay : undefined;
      if (grid) out.push({ mount, grid });
    }
    if (out.length < 2) return out;
    const mounts = hullMounts(ship.model);
    const order = (mount: MountId) => {
      const at = mounts.findIndex((each) => each.id === mount);
      return at < 0 ? { x: -Infinity, at: mounts.length } : { x: mounts[at].x, at };
    };
    return out.sort((a, b) => {
      const one = order(a.mount);
      const two = order(b.mount);
      return two.x - one.x || one.at - two.at;
    });
  }

  /** The grid of one of the ship's bays, unless it's gone or destroyed. */
  bayOf(ship: Pick<Ship, "fit" | "model">, mount: MountId | undefined): BayGrid | null {
    if (mount === undefined) return null;
    const module = ship.fit[mount];
    return module && module.wear < 1 ? partOf(module.part).bay ?? null : null;
  }

  /** All the room in a ship's bays, in cells, with nothing in them. */
  bayTotal(ship: Ship): number {
    let total = 0;
    for (const { grid } of this.bays(ship)) total += grid.w * grid.h;
    return total;
  }

  /** How many cells the modules in the bays take. */
  holdSize(ship: Ship): number {
    return usedCells(ship.hold);
  }

  /**
   * Puts exactly this many plain ore items in a ship's bays, adding or taking out as needed: what
   * the designer's dev panel and the tests use. The game itself never sets a number.
   */
  setOre(ship: Ship, count: number): void {
    let now = 0;
    for (const placed of ship.hold) if (placed.module.part === PLAIN_ORE) now++;
    if (count > now) this.placeInBay(ship, PLAIN_ORE, count - now);
    for (let i = ship.hold.length - 1; i >= 0 && now > count; i--) {
      if (ship.hold[i].module.part !== PLAIN_ORE) continue;
      const floating = this.floatingWithout(ship, i).length > 0;
      if (floating) continue;
      ship.hold.splice(i, 1);
      now--;
    }
  }

  /**
   * Where an item would go in the bays beside what's there now, or null if nowhere: in the first
   * bay, front to back, with a spot that sticks and keeps its entry open.
   */
  holdSpotFor(ship: Ship, item: Module, skip?: MountId): Placed | null {
    for (const { mount, grid } of this.bays(ship)) {
      if (mount === skip) continue;
      const spot = this.spotInBay(grid, inBay(this.packed(ship), mount), item);
      if (spot) return { ...spot, bay: mount };
    }
    return null;
  }

  /** Where an item would go in one bay's grid beside what's in it, or null. */
  private spotInBay(grid: BayGrid, packed: Placed[], item: Module): Placed | null {
    // A piece of ore may sit on the way in: it's a cell that holds a cell, and it comes and goes.
    // Only where the entry reaches: a sealed pocket further in would be no spot at all.
    const spot = autoPlace(grid, packed, item, isOreItem(item.part), true);
    if (!spot) return null;
    // Wherever it goes, the entry has to be able to reach it.
    const open = reachable(grid, packed);
    return cellsOf(spot).every((cell) => open.has(cell.y * grid.w + cell.x)) ? spot : null;
  }

  /** Whether a module would fit in a bay beside what's there now. */
  hasRoomFor(ship: Ship, item: Module): boolean {
    return this.holdSpotFor(ship, item) !== null;
  }

  /** The modules in its bay that would be left floating if the one at this index came out. */
  floatingWithout(ship: Ship, index: number): Module[] {
    return this.floatingIn(ship, ship.hold, index);
  }

  /** The same for a hold that isn't the ship's own: a copy of it, taken down to what's left. */
  private floatingIn(ship: Ship, hold: Placed[], index: number): Module[] {
    const item = hold[index];
    const grid = item ? this.bayOf(ship, item.bay) : null;
    if (!grid || !item) return [];
    return floatsAfterRemoval(grid, inBay(hold, item.bay!), item).map((each) => each.module);
  }

  /** Whether every item in a hold sticks in its own bay: none left floating. */
  private allStick(ship: Ship, hold: Placed[]): boolean {
    return hold.every((item) => {
      const grid = this.bayOf(ship, item.bay);
      return !grid || sticks(grid, inBay(hold, item.bay!), item);
    });
  }

  /** Puts as many of an item into a ship's bays as fit, front bay first, and returns how many went in. Works in flight too. */
  placeInBay(ship: Ship, id: PartId, count = 1, wear = 0): number {
    let placed = 0;
    while (placed < count) {
      const spot = this.holdSpotFor(ship, { part: id, wear });
      if (!spot) break;
      ship.hold.push(spot);
      placed++;
    }
    return placed;
  }

  /**
   * Puts what fits of a loose piece into a ship's bays, and returns how many of it went in. What
   * doesn't fit stays loose.
   */
  private takeLoose(ship: Ship, ore: Loose): number {
    return this.placeInBay(ship, ore.item, ore.count, ore.wear);
  }

  /**
   * After a bay or its contents change: keeps every module where it is if all of its bay's still
   * fit and stick, or else packs that bay again, biggest first. What won't go in, and what sat in
   * a bay that's gone or destroyed, goes into the player's locker at the base (another bay first,
   * docked), is sold there by anyone else, or out in space drifts off.
   */
  private settleHold(ship: Ship, base: Base | null): void {
    this.packBays(ship, base, () => false);
  }

  /** Packs everything in the bays in again, biggest first (only this bay, given one); what won't go in goes as `settleHold` says. */
  private repackHold(ship: Ship, base: Base | null, only?: MountId): void {
    this.packBays(ship, base, (mount) => only === undefined || mount === only);
  }

  /** Each bay keeps its items where they are, unless `repack` says so or they don't all fit and stick; then it's packed again. */
  private packBays(ship: Ship, base: Base | null, repack: (mount: MountId) => boolean): void {
    const bays = this.bays(ship);
    const live = new Set(bays.map((bay) => bay.mount));
    const settled = (mount: MountId, items: Placed[], grid: BayGrid) => !repack(mount) && items.every((item) => canPlace(grid, items, item));
    const orphans = ship.hold.filter((item) => item.bay === undefined || !live.has(item.bay));
    // Loose blocks whose bay is gone go the way its placed items do.
    const strays = ship.loose.filter((block) => !live.has(block.bay));
    if (strays.length > 0) ship.loose = ship.loose.filter((block) => live.has(block.bay));
    orphans.push(...strays.map((block) => ({ module: block.module, x: 0, y: 0, turned: false })));
    if (orphans.length === 0 && bays.every(({ mount, grid }) => settled(mount, inBay(ship.hold, mount), grid))) return;
    const hold: Placed[] = [];
    const out: { module: Module; from?: MountId }[] = orphans.map((item) => ({ module: item.module }));
    for (const { mount, grid } of bays) {
      const items = inBay(ship.hold, mount);
      if (settled(mount, items, grid)) {
        hold.push(...items);
        continue;
      }
      const here: Placed[] = [];
      for (const module of items.map((item) => item.module).sort((a, b) => cellCount(b) - cellCount(a))) {
        const spot = autoPlace(grid, here, module);
        if (spot) here.push({ ...spot, bay: mount });
        else out.push({ module, from: mount });
      }
      hold.push(...here);
    }
    ship.hold = hold;
    // Nothing passes between bays in flight: what has no room in its own drifts off. Docked, another bay may take it.
    for (const { module, from } of out.sort((a, b) => cellCount(b.module) - cellCount(a.module))) {
      const spot = base && bays.length > (from === undefined ? 0 : 1) ? this.holdSpotFor(ship, module, from) : null;
      if (spot) ship.hold.push(spot);
      else if (base) this.stow(ship, [module], base);
      else this.setAdrift(ship, module, 25);
    }
  }

  /** The load an AI ship waits for before heading in to deliver. */
  deliveryLoad(ship: Ship): number {
    return Math.max(1, Math.ceil(this.cargoSpace(ship) * this.tuning.deliverShare));
  }

  /** How many ore items are in a map of ore, all told. */
  oreCount(ore: Map<PartId, number>): number {
    let count = 0;
    for (const held of ore.values()) count += held;
    return count;
  }

  /** How much ore this ship could buy from the deposit right now. */
  depositBuyable(ship: Ship, deposit: Deposit): number {
    if (this.depositAt(ship) !== deposit || !trades(deposit, "sells", PLAIN_ORE)) return 0;
    const depositSells = this.price(DEPOSIT, SHIP, PLAIN_ORE);
    const affordable = depositSells > 0 ? Math.floor(this.accountOf(ship).credits / depositSells) : Infinity;
    return Math.max(0, Math.min(this.oreCount(deposit.ore), affordable, this.cargoSpace(ship)));
  }

  /** Sells all the ore the deposit has room for. Its base pays. Returns how much went in. */
  sellToDeposit(ship: Ship, deposit: Deposit): number {
    return this.depositSale(ship, deposit, true);
  }

  /** Buys all the ore the ship can pay for, plain ore first. Its base gets the money. Returns how many items came out. */
  buyFromDeposit(ship: Ship, deposit: Deposit): number {
    const amount = this.depositBuyable(ship, deposit);
    if (amount <= 0) return 0;
    let taken = 0;
    for (const id of this.oreOrder(deposit.ore)) {
      if (!trades(deposit, "sells", id)) continue;
      const held = deposit.ore.get(id) ?? 0;
      for (let i = 0; i < held && taken < amount; i++) {
        if (this.placeInBay(ship, id) === 0) break;
        this.addTo(deposit.ore, id, -1);
        taken++;
      }
      if (taken >= amount) break;
    }
    if (taken === 0) return 0;
    const credits = this.price(DEPOSIT, SHIP, PLAIN_ORE, taken);
    this.meterDeposit(ship, deposit, PLAIN_ORE, -taken, credits);
    ship.oreField = null;
    this.accountOf(ship).credits -= credits;
    const purse = this.accountFor(deposit);
    if (purse) purse.credits += credits;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return taken;
  }

  /** The ore items in a map, plain ore first, then the rest in their own order. */
  private oreOrder(ore: Map<PartId, number>): PartId[] {
    return [...ore.keys()].sort((a, b) => (a === PLAIN_ORE ? -1 : b === PLAIN_ORE ? 1 : 0));
  }

  /**
   * The parts this ship would buy next, in order, if it could afford them and the shop had them.
   * A tow ship has the tow pair at the end of its list, where it turned.
   */
  wishlistFor(ship: Ship): PartId[] {
    const goal = this.goalOf(ship);
    if (goal) return this.goalWishlist(ship, goal);
    const tows = ship.parts.has("towControl") || hasSubtype(ship, "clamp");
    return this.wantsToBuy(ship, [...(TRAFFIC_BUY_ORDER[ship.model] ?? []), ...(tows ? TOW_BUY_ORDER : [])]);
  }

  /**
   * What a list of wants comes to for a ship, in order: each as the definition it would buy, and
   * only what it would use. A sub-type it already holds a bought definition of (not a hull's own
   * gear) is asked about that one, so a shop running out of one never turns a met want into another.
   */
  wantsToBuy(ship: Ship, wants: readonly Want[]): PartId[] {
    const out: PartId[] = [];
    for (const want of wants) {
      const held = isSubtype(want) ? definitionsOf(want).find((part) => !part.builtIn && ship.parts.has(part.id)) : undefined;
      const id = held?.id ?? this.definitionFor(ship, want);
      if (id !== null && !out.includes(id) && this.wouldUse(ship, id)) out.push(id);
    }
    return out;
  }

  /**
   * What a buyer wanting this takes (`docs/module-definitions-plan.md`): a program is itself; a
   * sub-type the cheapest definition of it the shop serving the ship sells, else the cheapest there
   * is. A hull's own gear (`builtIn`) only where the sub-type has nothing else. Null for a
   * sub-type with no definitions left.
   */
  definitionFor(ship: Ship, want: Want): PartId | null {
    if (isProgram(want) || !isSubtype(want)) return want;
    const all = definitionsOf(want);
    const pool = all.some((part) => !part.builtIn) ? all.filter((part) => !part.builtIn) : all;
    if (pool.length === 0) return null;
    const sold = pool.filter((part) => this.sellsHere(ship, part.id));
    return (sold.length > 0 ? sold : pool).reduce((best, part) => (part.price < best.price ? part : best)).id;
  }

  /** A wingman's goal fit, or null: Its own list, or not a wingman at all. */
  goalOf(ship: Ship): GoalFit | null {
    if (!ship.owner) return null;
    return this.drones.find((pilot) => pilot.ship === ship)?.goal ?? null;
  }

  /**
   * What a ship lacks of its goal fit (`docs/wingman-fits-plan.md`): each mount whose part isn't
   * the goal's (or is destroyed), in the goal hull's mount order, then each goal program it doesn't
   * own. A part is only listed where buying it lands it on mounts that want it, so it never buys
   * what the goal replaces later, or anything for a mount the goal hull lacks.
   */
  goalWishlist(ship: Ship, goal: GoalFit): PartId[] {
    const order = hullMounts(goal.model).map((mount) => mount.id);
    for (const mount of Object.keys(goal.fit)) if (!order.includes(mount)) order.push(mount);
    const list: PartId[] = [];
    for (const mount of order) {
      const want = goal.fit[mount];
      if (!want || list.includes(want)) continue;
      const held = ship.fit[mount];
      if (held?.part === want && held.wear < 1) continue;
      const lands = mountsFor(ship, want);
      if (lands.length === 0 || !lands.every((each) => goal.fit[each] === want)) continue;
      if (!this.hasInputsFor(this.serviceBase(ship), want)) continue;
      list.push(want);
    }
    for (const id of goal.programs) if (!ship.software.has(id) && !list.includes(id)) list.push(id);
    return list;
  }

  /**
   * What a wingman's swap onto its goal hull costs here, all told: the hull less the trade-in, and
   * every goal part on the new hull's mounts that doesn't carry over, so it never ends up on a bare
   * hull halfway (`docs/wingman-fits-plan.md`, step 4). Null when it can't buy the hull here now:
   * not sold, one on order, or short of even the hull's own price.
   */
  goalHullCost(ship: Ship, goal: GoalFit): number | null {
    if (goal.model === ship.model) return null;
    const plan = this.planHull(ship, goal.model);
    if ("refused" in plan) return null;
    const base = this.baseAt(ship);
    let cost = plan.net;
    const counted = new Set<PartId>();
    for (const mount of hullMounts(goal.model)) {
      const want = goal.fit[mount.id];
      if (!want || counted.has(want) || plan.fit[mount.id]?.part === want) continue;
      counted.add(want);
      cost += this.partPrice(want, base);
    }
    return cost;
  }

  /** Whether the station serving a ship would sell it this part now: it fits, is unlocked, and is made or stocked. */
  sellsHere(ship: Ship, id: PartId): boolean {
    const base = this.serviceBase(ship);
    if (!this.canBuy(ship, id) || !this.unlocked(id, base)) return false;
    return isProgram(id) || (this.hasInputsFor(base, id) && this.canSupply(base, id));
  }

  /** The credits a ship keeps when it buys: the player's wingmen leave your account a bigger cushion. */
  bufferOf(ship: Ship): number {
    return ship.owner ? this.tuning.droneBuffer : this.tuning.trafficBuffer;
  }

  /** A goal fit copied from a ship: its hull, the part on each mount and its loaded programs. */
  fitOf(ship: Ship): GoalFit {
    const fit: GoalFit["fit"] = {};
    for (const mount of mountsOf(ship)) {
      const module = ship.fit[mount.id];
      if (module && !mount.decal) fit[mount.id] = module.part;
    }
    return { model: ship.model, fit, programs: [...ship.programs] };
  }

  /**
   * Gives one of the player's wingmen a new goal, from where the player is docked: a fit, or null
   * for Its own list. It waits as the pending goal until the wingman's next dock; a second order
   * before then replaces the first. Answers whether it was set.
   */
  orderGoal(pilot: DronePilot, goal: GoalFit | null): boolean {
    if (!this.isDocked() || pilot.ship.owner !== this.ship || !this.drones.includes(pilot)) return false;
    pilot.pendingGoal = { goal };
    return true;
  }

  /** The player's own wingmen, in the order they were bought. The radio numbers them by their place in `drones`. */
  wingmen(): DronePilot[] {
    return this.drones.filter((pilot) => pilot.ship.owner === this.ship);
  }

  /**
   * Whether the shop can sell this ship the part: a program it doesn't own yet, or a part
   * with mounts for it. A hull's own gear is only sold to fill a mount that has none.
   */
  canBuy(ship: Ship, id: PartId): boolean {
    if (isProgram(id)) return !ship.software.has(id);
    // A drone isn't fitted anywhere: it needs a drone bay with room, or else room in the bay as cargo.
    if (isDrone(id)) return "where" in this.planBuy(ship, id);
    const mounts = mountsFor(ship, id);
    if (mounts.length === 0) return false;
    if (partOf(id).builtIn) return mounts.some((mount) => !ship.fit[mount] || ship.fit[mount]!.wear >= 1);
    return mounts.some((mount) => ship.fit[mount]?.part !== id);
  }

  /** Whether an AI ship would buy it: something it can use that it lacks, with room in the computer for a program. */
  wouldUse(ship: Ship, id: PartId): boolean {
    if (!this.canBuy(ship, id) || owns(ship, id)) return false;
    if (!isProgram(id) && !this.hasInputsFor(this.serviceBase(ship), id)) return false;
    return !isProgram(id) || fitPrograms([...ship.programs, id], computerBudget(ship)).dropped.length === 0;
  }

  /** What a station pays for a module sold back to it, by its wear. */
  moduleValue(module: { part: PartId; wear: number; charges?: number; loaded?: number }, base?: Base | null): number {
    const at = base ? this.at(base) : STATION;
    const { loaded, ...rest } = module;
    const value = this.price(SHIP, at, rest);
    // A gun's own box goes with it, for the rounds in it, as a box in the bay would (`docs/gun-box-plan.md`).
    const id = this.boxedItem(module as Module);
    if (!id || !loaded || loaded <= 0) return value;
    return value + this.price(SHIP, at, { part: id, wear: 0, charges: loaded });
  }

  /** How many whole modules of a part a base has in its store. */
  stockOf(base: Base, id: PartId): number {
    return base.stock.get(id) ?? 0;
  }

  /**
   * Whether a base can supply a part: a set's worth from its store, or made from its parts. A
   * module's recipe is what it costs the station; anything else is paid for out of the parts of
   * its own recipe (ammo's steel), or a block's with none, by what it sells for.
   */
  canSupply(base: Base, id: PartId): boolean {
    if (this.stockOf(base, id) >= (partOf(id).set ?? 1)) return true;
    if (this.saleRecipe(id)) return this.hasInputsFor(base, id);
    return this.hasStockFor(this.partPrice(id, base), base, id);
  }

  /** The recipe a station runs to make a module or a drone when it sells one that isn't in its store as a whole: its own. */
  private saleRecipe(id: PartId): AppliedRecipe | undefined {
    const type = itemDef(id)?.type;
    return type === "module" || type === "drone" ? recipeFor(id) : undefined;
  }

  /**
   * Whether a base holds what the recipe for a part needs: it has none, or the part itself in
   * store, or a factory part that runs the recipe and every input. The inputs are counted in the
   * ore store as well as in storage, so what it bought as ore counts (`docs/laser-plan.md`, step 11).
   */
  hasInputsFor(base: Base, id: PartId, count = partOf(id).set ?? 1): boolean {
    const recipe = this.saleRecipe(id);
    if (!recipe || this.stockOf(base, id) >= count) return true;
    if (!this.factoryFor(base, recipe.conditions.factory)) return false;
    const runs = Math.ceil(count / (recipe.yields ?? 1));
    return recipe.inputs.every((each) => this.heldAt(base, each.item as PartId) >= each.n * runs);
  }

  /** What a base lacks to make a part, in words for the shop's tooltip: nothing when it lacks nothing. */
  missingFor(base: Base, id: PartId): string[] {
    const recipe = this.saleRecipe(id);
    if (!recipe || this.hasInputsFor(base, id)) return [];
    if (!this.factoryFor(base, recipe.conditions.factory)) return [`a ${recipe.conditions.factory}`];
    // A sale is made in whole runs, so the recipe's inputs count once per run, not once per item.
    const runs = Math.ceil((partOf(id).set ?? 1) / (recipe.yields ?? 1));
    return recipe.inputs
      .filter((each) => this.heldAt(base, each.item as PartId) < each.n * runs)
      .map((each) => `${each.n * runs} ${partOf(each.item as PartId).label}`);
  }

  /** The buyer pays for a part: out of the base's store if it has a set's worth, or made from its parts. */
  private supply(buyer: { credits: number }, id: PartId, base: Base, count = partOf(id).set ?? 1): void {
    const price = this.price(this.at(base), SHIP, id, count);
    this.meterSale(buyer, id, count, price, base);
    const stocked = this.stockOf(base, id);
    if (stocked >= count) {
      base.stock.set(id, stocked - count);
      if (this.stockWatch) this.noteStock(base, id, -count, buyer);
      buyer.credits -= price;
      base.account.credits += price;
      return;
    }
    buyer.credits -= price;
    base.account.credits += price;
    const recipe = this.saleRecipe(id);
    if (recipe) {
      // Made at the moment of sale: what the recipe takes in is used up, and that is what it costs.
      // A recipe runs whole times, so the sale takes the whole run's inputs and the run's spare
      // output goes into the store, where the ledger counts it as made.
      const runs = Math.ceil(count / (recipe.yields ?? 1));
      for (const each of recipe.inputs) {
        this.takeFrom(base, each.item as PartId, each.n * runs, buyer);
        this.flow(each.item as PartId, -each.n * runs);
        this.meterFactory(base, each.item as PartId, -each.n * runs);
      }
      const made = runs * (recipe.yields ?? 1);
      this.flow(id, made);
      this.meterFactory(base, id, made);
      if (made > count) this.addTo(base.stock, id, made - count, "factory");
    } else this.spendParts(base, this.serviceParts(price, id), buyer);
  }

  /**
   * Keeps a base's factories in step with its factory parts: one each, by the part's mount. The
   * work of a part that's gone can't finish, so what the player paid for it is paid back.
   */
  private syncFactories(base: Base): void {
    const mounts = base.body.parts.filter((part) => part.kind === "factory").map((part) => part.mount);
    const kept: Factory[] = [];
    for (const factory of base.factories) {
      if (mounts.includes(factory.mount) && !kept.some((each) => each.mount === factory.mount)) kept.push(factory);
      else for (const order of [...orderJobs(factory).map((job) => job.order!), ...factory.ready]) this.refundOrder(base, order);
    }
    for (const mount of mounts) if (!kept.some((each) => each.mount === mount)) kept.push(newFactory(mount));
    base.factories = kept;
  }

  /**
   * A factory's part data on its base, or null when the base has no factory part on that mount. Its
   * targets are raised by what the station's growth asks of it (`docs/station-growth-plan.md`).
   */
  factoryData(base: Base, factory: Factory): FactoryData | null {
    const data = this.factoryPart(base, factory);
    return data && this.withGrowth(base, data);
  }

  /** A factory's data as its part has it, before growth. */
  private factoryPart(base: Base, factory: Factory): FactoryData | null {
    const part = base.body.parts.find((each) => each.kind === "factory" && each.mount === factory.mount);
    return part?.kind === "factory" ? part.data : null;
  }

  /** A factory's data with the targets growth asks for. Read often: the same object until something changes, the part's own when nothing is added. */
  private withGrowth(base: Base, data: FactoryData): FactoryData {
    const building = this.growing(base);
    const { grown } = base;
    const blocks = this.frameBlocksToMake(base);
    let any = building !== null || blocks > 0;
    for (const _ in grown) any = true;
    if (!any) return data;
    const reserve = this.tuning.stationReserveParts;
    // What's left only goes down, so its whole units added up say whether it changed.
    let units = 0;
    if (building) for (const left of building.left.values()) units += wholeLeft(left);
    let kept = this.growthKept.get(base);
    if (!kept || kept.building !== building || kept.units !== units || kept.blocks !== blocks || kept.grown !== grown || kept.reserve !== reserve) {
      kept = { building, units, blocks, grown, reserve, targets: growthTargets(building, grown, reserve, this.frameNeeds(base)) };
      this.growthKept.set(base, kept);
    }
    let raised = this.growthData.get(data);
    if (!raised || raised.targets !== kept.targets) {
      raised = { targets: kept.targets, data: withTargets(data, kept.targets) };
      this.growthData.set(data, raised);
    }
    return raised.data;
  }

  /** A base's first factory of a kind: where an order for a recipe that names the kind goes. */
  factoryFor(base: Base, kind: FactoryKind): Factory | null {
    return base.factories.find((factory) => this.factoryData(base, factory)?.kind === kind) ?? null;
  }

  /**
   * A base's storage as its factories see it: its store, and the ore it holds, taken first. What
   * they take and put is booked in the ledger.
   */
  private factoryStore(base: Base): FactoryStore {
    return {
      held: (id) => this.stockOf(base, id as PartId) + (base.ore.get(id as PartId) ?? 0),
      take: (id, n) => {
        const ore = Math.min(n, base.ore.get(id as PartId) ?? 0);
        if (ore > 0) this.addTo(base.ore, id as PartId, -ore, "factory");
        if (n > ore) this.addTo(base.stock, id as PartId, -(n - ore), "factory");
        this.flow(id as PartId, -n);
        this.meterFactory(base, id as PartId, -n);
      },
      put: (id, n) => {
        this.addTo(base.stock, id as PartId, n, "factory");
        this.flow(id as PartId, n);
        this.meterFactory(base, id as PartId, n);
      },
      fits: (id, n) => this.storageFree(base) >= volumeOf(id as PartId) * n - 1e-9,
      label: (id) => partOf(id as PartId).label,
    };
  }

  /** Runs a base's factories for dt seconds, and hands over a hull that's done once the player is there to take it. */
  private runFactories(base: Base, dt: number): void {
    for (const factory of base.factories) {
      const data = this.factoryData(base, factory);
      if (!data) continue;
      tickFactory(factory, data, dt, this.factoryStore(base), (job) => this.finishOrder(base, factory, job));
      if (factory.ready.length > 0) factory.ready = factory.ready.filter((order) => !this.handOverHull(base, order));
    }
  }

  /**
   * The player's buy of a module, made to order: paid for and its inputs taken now, made by the
   * station's workshop, and handed over when the bar fills. False, changing nothing, when it's
   * handed over at once instead: a whole one in the store, no recipe, or no factory to run it.
   */
  private orderModule(account: { credits: number }, id: PartId, base: Base, plan: OrderPlan): boolean {
    const count = partOf(id).set ?? 1;
    if (this.stockOf(base, id) >= count) return false;
    const recipe = this.saleRecipe(id);
    const factory = recipe ? this.factoryFor(base, recipe.conditions.factory) : null;
    if (!recipe || !factory) return false;
    const paid = this.partPrice(id, base);
    account.credits -= paid;
    base.account.credits += paid;
    this.meterSale(account, id, count, paid, base);
    // A recipe runs whole times, as a sale at once does: the inputs of every run go now.
    const runs = Math.ceil(count / (recipe.yields ?? 1));
    for (const each of recipe.inputs) {
      this.takeFrom(base, each.item as PartId, each.n * runs, account);
      this.flow(each.item as PartId, -each.n * runs);
      this.meterFactory(base, each.item as PartId, -each.n * runs);
    }
    const time = recipe.time * runs;
    factory.queue.push({ makes: id, yields: runs * (recipe.yields ?? 1), left: time, total: time, order: { kind: "module", part: id, count, plan, paid } });
    return true;
  }

  /** A job made to order is done: a module is made and handed over, a hull handed over or kept until the player is there. */
  private finishOrder(base: Base, factory: Factory, job: FactoryJob): void {
    const order = job.order!;
    if (order.kind === "hull") {
      if (!this.handOverHull(base, order)) factory.ready.push(order);
      return;
    }
    this.flow(order.part, job.yields);
    this.meterFactory(base, order.part, job.yields);
    // A run's spare output goes into the store, as a sale at once does.
    if (job.yields > order.count) this.addTo(base.stock, order.part, job.yields - order.count, "factory");
    this.handOverModule(base, order);
  }

  /**
   * Hands a finished module to the player: where the buy planned it if that's still free, else
   * wherever a buy would put it now, while they're still in this dock. Gone from it, or with no
   * room there, it waits in their locker here. With no room even there, the station keeps it in
   * its store and pays them back.
   */
  private handOverModule(base: Base, order: ModuleOrder): void {
    const ship = this.ship;
    const id = order.part;
    let plan: Exclude<BuyPlan, { refused: string }> | null = null;
    const here = this.baseAt(ship) === base && this.atShop(ship);
    if (here) {
      const first: BuyInto | null =
        order.plan.where === "mount"
          ? { at: "mount", mount: order.plan.mounts[0] }
          : order.plan.where === "swap"
            ? { at: "swap", mount: order.plan.mount }
            : order.plan.where === "bay"
              ? null
              : { at: order.plan.where, spot: spotOf(order.plan.spots[0]) };
      const again = first ? this.planBuy(ship, id, first) : this.planBuy(ship, id);
      const anywhere = "where" in again ? again : this.planBuy(ship, id);
      if ("where" in anywhere) plan = anywhere;
    }
    if (!plan) {
      const locker = this.lockerAt(base);
      const modules: Module[] = Array.from({ length: order.count }, () => ({ part: id, wear: 0 }));
      const spots = this.planSpots(this.lockerGrid(locker), [...locker.items, ...(this.reserved().lockers.get(base.id) ?? [])], modules, undefined, false);
      if (spots) plan = { where: "locker", spots };
    }
    if (!plan) {
      this.addTo(base.stock, id, order.count, ship);
      this.accountOf(ship).credits += order.paid;
      base.account.credits -= order.paid;
      this.meterSale(this.accountOf(ship), id, order.count, -order.paid, base);
      if (here) this.buyRefused = `No room for the ${partOf(id).label}: the station keeps it and pays you back`;
      return;
    }
    this.placeBought(ship, id, plan, base);
  }

  /** Puts gear the player bought where its plan says: on the mounts, over a smaller bay, in the bay, or in the locker at a base. */
  private placeBought(ship: Ship, id: PartId, plan: Exclude<BuyPlan, { refused: string }>, base: Base | null): void {
    if (plan.where === "mount") {
      for (const mount of plan.mounts) ship.fit[mount] = { part: id, wear: 0 };
      refresh(ship);
      if (partOf(id).kind === "computer") trimPrograms(ship);
    } else if (plan.where === "swap") {
      const old = ship.fit[plan.mount];
      ship.fit[plan.mount] = { part: id, wear: 0 };
      refresh(ship);
      // The cargo moves into the bigger bay; `settleHold` packs it again where it no longer fits.
      this.settleHold(ship, base);
      if (old) {
        const spot = plan.oldTo === "locker" ? null : this.holdSpotFor(ship, old);
        if (spot) ship.hold.push(spot);
        else if (!base || !this.putInLocker(base, old)) this.setAdrift(ship, old, 25);
      }
    } else if (plan.where === "bay") {
      // A drone bought into a bay comes full, as the dev button's do. One that finds no room by the
      // time it's handed over (an order placed while the bay had room) goes where a buy would put it now.
      if (!this.stowDrone(ship, plan.mount, { item: id, wear: 0, fuel: this.droneTankOf(id) })) {
        const again = this.planBuy(ship, id);
        if ("where" in again && again.where !== "bay") this.placeBought(ship, id, again, base);
      }
    } else if (plan.where === "hold") ship.hold.push(...plan.spots);
    else if (base) this.lockerAt(base).items.push(...plan.spots);
  }

  /**
   * Hands a finished hull to the player, if they're in its dock: their ship becomes it, as a
   * hull bought at once does. Returns whether it's settled: handed over, or paid back because
   * the ship it was to replace isn't the one they fly any more. False keeps it waiting.
   */
  private handOverHull(base: Base, order: HullOrder): boolean {
    const ship = order.for ?? this.ship;
    const player = ship === this.ship;
    if (player && this.down) return false;
    // A wingman lost since, or one that isn't the hull it was ordered for any more: the money goes back.
    if (ship.model !== order.from || (!player && !this.isWingman(ship))) {
      this.refundOrder(base, order);
      return true;
    }
    if (this.baseAt(ship) !== base || !this.atShop(ship)) return false;
    const plan = this.planHull(ship, order.model, false, true);
    if ("refused" in plan) {
      if (player) this.buyRefused = `Your ${(hullInfo(order.model).name ?? order.model).toLowerCase()} hull is ready: ${plan.refused}`;
      return false;
    }
    this.changeHull(ship, order.model, plan);
    if (player) this.buyRefused = null;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /** Whether a ship is one of the player's wingmen, still flying. */
  isWingman(ship: Ship): boolean {
    return ship.owner === this.ship && this.drones.some((pilot) => pilot.ship === ship);
  }

  /** The hull on order for a wingman: being built, in line, or done and waiting, with the base whose workshop has it. Null with none. */
  hullOrderFor(ship: Ship): { base: Base; order: HullOrder } | null {
    for (const base of this.bases) {
      for (const factory of base.factories) {
        for (const order of [...orderJobs(factory).map((job) => job.order!), ...factory.ready]) {
          if (order.kind === "hull" && order.for === ship) return { base, order };
        }
      }
    }
    return null;
  }

  /** Pays back for an order that can't be handed over: a module is kept whole in the store, a hull's parts go back. */
  private refundOrder(base: Base, order: WorkOrder): void {
    const account = this.accountOf(order.kind === "hull" ? order.for ?? this.ship : this.ship);
    if (order.kind === "hull") {
      this.chargeForService(account, -order.net, base);
      return;
    }
    // Its inputs were taken: the module is made after all, and the store keeps it.
    this.flow(order.part, order.count);
    this.meterFactory(base, order.part, order.count);
    this.addTo(base.stock, order.part, order.count, account);
    account.credits += order.paid;
    base.account.credits -= order.paid;
    this.meterSale(account, order.part, order.count, -order.paid, base);
  }

  /**
   * The drones on order at a workshop for one of a ship's drone bays: their places are taken
   * already, so a second buy plans round them, the way `reserved` holds a mount or a bay spot.
   */
  private dronesOnOrder(ship: Ship, mount: MountId): number {
    if (ship !== this.ship) return 0;
    let count = 0;
    for (const base of this.bases) {
      for (const factory of base.factories) {
        for (const job of orderJobs(factory)) {
          const order = job.order!;
          if (order.kind === "module" && order.plan.where === "bay" && order.plan.mount === mount && isDrone(order.part)) count += order.count;
        }
      }
    }
    return count;
  }

  /**
   * Where the player's modules on order will go: the mounts, bay spots and locker spots they hold
   * until they're handed over, so a second buy plans round the first.
   */
  private reserved(): { mounts: Set<MountId>; hold: Placed[]; lockers: Map<string, Placed[]> } {
    const out = { mounts: new Set<MountId>(), hold: [] as Placed[], lockers: new Map<string, Placed[]>() };
    for (const base of this.bases) {
      for (const factory of base.factories) {
        for (const job of orderJobs(factory)) {
          const order = job.order!;
          if (order.kind !== "module") continue;
          if (order.plan.where === "mount") for (const mount of order.plan.mounts) out.mounts.add(mount);
          else if (order.plan.where === "swap") out.mounts.add(order.plan.mount);
          else if (order.plan.where === "bay") continue;
          else if (order.plan.where === "hold") out.hold.push(...order.plan.spots);
          else out.lockers.set(base.id, [...(out.lockers.get(base.id) ?? []), ...order.plan.spots]);
        }
      }
    }
    return out;
  }

  /** Whether a hull is on order for the player anywhere: being built, in line, or done and waiting. */
  hullOnOrder(): boolean {
    const mine = (order: WorkOrder) => order.kind === "hull" && !order.for;
    return this.bases.some((base) => base.factories.some((factory) => factory.ready.some(mine) || orderJobs(factory).some((job) => mine(job.order!))));
  }

  /**
   * The player's orders at a base, for the shop's bars: what each makes, how far along it is (0
   * until it starts, 1 for a hull done and waiting for them) and the seconds until it's done.
   */
  ordersAt(base: Base): { makes: string; progress: number; seconds: number }[] {
    const out: { makes: string; progress: number; seconds: number }[] = [];
    for (const factory of base.factories) {
      const speed = Math.max(1e-9, this.factoryData(base, factory)?.speed ?? 1);
      let wait = 0;
      for (const job of orderJobs(factory)) {
        wait += job.left / speed;
        // A wingman's hull holds the line up, but isn't one of the player's bars.
        if (job.order!.kind === "hull" && job.order!.for) continue;
        out.push({ makes: job.makes, progress: progressOf(job), seconds: wait });
      }
      for (const order of factory.ready) if (order.kind === "hull" && !order.for) out.push({ makes: order.model, progress: 1, seconds: 0 });
    }
    return out;
  }

  /** How long a workshop works on a hull at speed 1: the block's recipe time for each block's worth its frame is. */
  hullWorkTime(model: ShipModel): number {
    const block = this.worth(BLOCK);
    const time = recipeFor(BLOCK)?.time ?? 0;
    return block > 0 ? (time * this.worth({ frame: model })) / block : 0;
  }

  /**
   * Hands over every order at once, as if its bar had filled, in the order they'd have finished:
   * for tests that buy and look at what they got, not at the wait.
   */
  finishOrders(): void {
    for (const base of this.bases) {
      for (const factory of base.factories) {
        for (;;) {
          const job = factory.job?.order ? factory.job : factory.queue.find((each) => each.order);
          if (!job) break;
          if (job === factory.job) factory.job = null;
          else factory.queue.splice(factory.queue.indexOf(job), 1);
          this.finishOrder(base, factory, job);
        }
        // A hull done while the player was away goes to them now, if they're in its dock.
        factory.ready = factory.ready.filter((order) => !this.handOverHull(base, order));
        if (!factory.job) factory.state = { is: "idle" };
      }
    }
  }

  /**
   * A base takes a module back and pays what it's worth. A working one goes into its store
   * as it is, if its storage has room; a damaged one is broken down into its parts.
   */
  private takeBack(seller: { credits: number }, module: Module, base: Base): void {
    const value = this.moduleValue(module, base);
    // A gun's loaded rounds go into the store as the share of a box they are.
    const boxed = this.boxedItem(module);
    if (boxed && this.loadedIn(module) > 0) this.addTo(base.stock, boxed, chargeShare(boxed, this.loadedIn(module), this.tuning), seller);
    // With no room in its storage, a whole one is broken down too.
    if (works(module) && this.storageFree(base) >= volumeOf(module.part)) {
      // A box with rounds left goes into the store as the share of a full one it is.
      const share = chargeShare(module.part, module.charges, this.tuning);
      base.stock.set(module.part, this.stockOf(base, module.part) + share);
      if (this.stockWatch) this.noteStock(base, module.part, share, seller);
      seller.credits += value;
      base.account.credits -= value;
      this.meterSale(seller, module.part, 1, -value, base);
    } else this.chargeForService(seller, -value, base, module.part, module.part);
  }

  /** The player's locker at a base, made empty at its free size the first time it's needed. */
  lockerAt(base: Base): Locker {
    let locker = this.lockers.get(base.id);
    if (!locker) {
      locker = { rows: this.tuning.lockerFreeRows, items: [] };
      this.lockers.set(base.id, locker);
    }
    return locker;
  }

  /** A locker's grid: plain, with no entry and no sticking. */
  lockerGrid(locker: Locker): GridSpec {
    return { w: this.tuning.lockerWidth, h: locker.rows };
  }

  /** How many cells of storage a base has. */
  storageOf(base: Base): number {
    const storage = partOn(base.body.parts, "storage");
    return storage ? (storage.data.cells ?? this.tuning.stationStorage) : 0;
  }

  /**
   * The room a base's storage has taken, in volume (a part's is the area of its shape): the
   * player's locker (its free size, even unopened), its store of whole modules, and the ore
   * waiting for the next hauler.
   */
  storageUsed(base: Base): number {
    const rows = this.lockers.get(base.id)?.rows ?? this.tuning.lockerFreeRows;
    let used = rows * this.tuning.lockerWidth;
    for (const [id, count] of base.stock) used += volumeOf(id) * count;
    for (const [id, count] of base.ore) used += volumeOf(id) * count;
    return used;
  }

  /** The cells of a base's storage still free. */
  storageFree(base: Base): number {
    return this.storageOf(base) - this.storageUsed(base);
  }

  /**
   * What a base would pay for the ore a ship holds, worked out as its dock would sell it: one at
   * a time, in bay order, as much as its free room takes and its credits pay for. `sold` of the
   * hold's `total`, and their `credits`. `takes` is false when not one of them would go now, or,
   * with an empty hold, not even one plain ore: the sale would sit and wait for room or credits.
   * A station doesn't buy back a load a trader bought there (`boughtAt`): `takes` is false for it.
   */
  oreSale(base: Base, ship: Ship = this.ship): { sold: number; total: number; credits: number; takes: boolean } {
    // A hole's trade point keeps nothing it buys, so it never runs out of room.
    let room = this.sinks(base) ? Infinity : Math.max(0, this.storageFree(base));
    const hold = [...ship.hold];
    const total = hold.filter((placed) => isOreItem(placed.module.part)).length;
    const trader = ship.faction ? null : this.trafficPilotOf(ship);
    if (trader && trader.boughtAt === base.id) return { sold: 0, total, credits: 0, takes: false };
    if (total === 0) return { sold: 0, total, credits: 0, takes: room >= volumeOf(PLAIN_ORE) && this.paysFor(base, this.price(SHIP, this.at(base), PLAIN_ORE)) };
    let sold = 0;
    let credits = 0;
    // Each ore sold goes into its store, so the next is quoted on the stock with it in.
    const market = this.market(base);
    const added = new Map<PartId, number>();
    const side: Side = { kind: "station", base, market: { ...market, held: (id) => market.held(id) + (added.get(id) ?? 0) } };
    for (;;) {
      // The one the dock takes next: the first ore aboard that isn't holding something up.
      const at = hold.findIndex((placed, index) => isOreItem(placed.module.part) && this.floatingIn(ship, hold, index).length === 0);
      if (at < 0) break;
      const id = hold[at].module.part;
      const size = volumeOf(id);
      if (size > room + 1e-9) break;
      const each = this.price(SHIP, side, id);
      if (this.accountOf(ship) !== base.account && !this.paysFor(base, credits + each)) break;
      room -= size;
      sold++;
      credits += each;
      if (!this.sinks(base)) added.set(id, (added.get(id) ?? 0) + 1);
      hold.splice(at, 1);
    }
    return { sold, total, credits, takes: sold > 0 };
  }

  /** Rents one more row of the locker where the player is docked, for good. Refused when the base's storage has no room. */
  buyLockerRow(ship: Ship = this.ship): boolean {
    const base = this.baseAt(ship);
    const price = this.tuning.lockerRowPrice;
    if (ship !== this.ship || !base || ship.credits < price) return false;
    if (this.storageFree(base) < this.tuning.lockerWidth) return false;
    this.lockerAt(base).rows++;
    ship.credits -= price;
    base.account.credits += price;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /**
   * Puts a module in the player's locker at a base: at a spot, or the first free one. When it
   * doesn't fit, nothing changes and it's marked, so the change it's part of is undone.
   */
  putInLocker(base: Base, module: Module, at?: Spot): boolean {
    const locker = this.lockerAt(base);
    const grid = this.lockerGrid(locker);
    const spot = at ? { module, ...at } : autoPlace(grid, locker.items, module);
    if (!spot || !canPlace(grid, locker.items, spot)) {
      this.lockerOverflow = true;
      return false;
    }
    locker.items.push(spot);
    return true;
  }

  /** Set when a module found no room in a locker: `attempt` undoes the change it was part of. */
  private lockerOverflow = false;

  /**
   * Makes a change to a ship that may need room in the player's locker. If the locker runs out
   * of room, or the change says it failed, everything goes back as it was. In flight there's no
   * locker (fitting with `fitAnywhere` on), so only the ship is put back.
   */
  private attempt(ship: Ship, base: Base | null, change: () => boolean): boolean {
    const locker = base && ship === this.ship ? this.lockerAt(base) : null;
    const account = this.accountOf(ship);
    const saved = {
      fit: { ...ship.fit },
      hold: [...ship.hold],
      loose: [...ship.loose],
      oreBlocks: [...ship.oreBlocks],
      programs: [...ship.programs],
      software: new Set(ship.software),
      tweaks: copyPicks(ship.tweaks),
      items: locker ? [...locker.items] : [],
      credits: account.credits,
      baseCredits: base?.account.credits ?? 0,
      partCarry: new Map(base?.partCarry ?? []),
      stock: base ? new Map(base.stock) : new Map<PartId, number>(),
      // A recipe the change spends may take from the ore store: what it took goes back too.
      ore: base ? new Map(base.ore) : new Map<PartId, number>(),
      // Fitting in flight can spill a module into space before the change is refused: it goes back.
      loot: this.loot.length,
      ores: this.ores.length,
    };
    this.lockerOverflow = false;
    this.flowMeter?.hold();
    const watching = this.stockWatch !== null;
    if (watching) this.stockHeld.push([]);
    const done = change();
    const overflowed = this.lockerOverflow;
    this.lockerOverflow = false;
    this.flowMeter?.settle(done && !overflowed);
    if (watching) {
      const notes = this.stockHeld.pop() ?? [];
      if (done && !overflowed) for (const note of notes) this.noteStock(...note);
    }
    if (done && !overflowed) return true;
    ship.fit = saved.fit;
    ship.hold = saved.hold;
    ship.loose = saved.loose;
    ship.oreBlocks = saved.oreBlocks;
    ship.programs = saved.programs;
    ship.software = saved.software;
    ship.tweaks = saved.tweaks;
    if (locker) locker.items = saved.items;
    account.credits = saved.credits;
    this.loot.length = saved.loot;
    this.ores.length = saved.ores;
    if (base) {
      base.account.credits = saved.baseCredits;
      base.partCarry = saved.partCarry;
      base.stock = saved.stock;
      base.ore = saved.ore;
    }
    refresh(ship);
    return false;
  }

  /**
   * Whether a change to a ship would go through, without making it: for the screens to light up
   * where a dragged item can go. Everything it touches is put back after.
   */
  dryRun(ship: Ship, change: () => boolean): boolean {
    const base = this.baseAt(ship);
    if (!base && !this.fitsHere(ship)) return false;
    const events = this.events.length;
    const loot = this.loot.length;
    const refused = this.buyRefused;
    let works = false;
    this.attempt(ship, base, () => {
      works = change() && !this.lockerOverflow;
      return false;
    });
    this.events.length = events;
    this.loot.length = loot;
    this.buyRefused = refused;
    return works;
  }

  /**
   * Puts a part on a ship, or a program in its pilot's hands and computer. What it replaces
   * goes into the player's locker at the base, or (for anyone else) is sold back there.
   */
  private equip(ship: Ship, id: PartId, base: Base | null = null, wear = 0): void {
    if (isProgram(id)) {
      this.giveProgram(ship, id);
      return;
    }
    const off = fitPart(ship, id, wear);
    if (base) this.stow(ship, off, base);
    if (partOf(id).kind === "computer") trimPrograms(ship);
    this.settleHold(ship, base);
    this.settleTanks(ship);
  }

  /** Modules that came off a ship in a dock: into the player's locker, or sold to the base by anyone else. */
  private stow(ship: Ship, modules: Module[], base: Base): void {
    if (ship === this.ship) for (const module of modules) this.putInLocker(base, module);
    else for (const module of modules) this.takeBack(this.accountOf(ship), module, base);
  }

  /** The pilot owns a program from now on, and loads it if the computer has room. */
  giveProgram(ship: Ship, id: PartId): void {
    ship.software.add(id);
    install(ship, id);
  }

  /** Loads or unloads one of the pilot's programs. Only where fitting happens. Returns whether it changed. */
  setProgram(ship: Ship, id: PartId, loaded: boolean): boolean {
    if (!this.fitsHere(ship)) return false;
    const changed = loaded ? install(ship, id) : uninstall(ship, id);
    if (changed && !loaded) this.dropOrderFor(ship, id);
    return changed;
  }

  /** The player's click order or course stops when the program flying it goes. */
  private dropOrderFor(ship: Ship, id: PartId): void {
    if (ship !== this.ship) return;
    // A course goes only once no autopilot of either level is left to fly it.
    if (id === "autopilot" || id === "autopilot2") {
      if (!this.autopilotOf(ship)) this.clickPilot.cancel();
    } else if (id === "clickMove" || id === "clickTurn") this.clickPilot.cancel();
  }

  /** Why the player's last buy was refused, in words for the shop; null once one goes through. */
  buyRefused: string | null = null;
  /** Why the player's last sale of an item was refused (the station's store is full); null once one goes through. */
  sellRefused: string | null = null;

  /**
   * Works out where gear the player buys would go, and changes nothing: on the mounts it
   * takes, or all in the bay, or all in the locker here. With `into`, only that spot. What the
   * player already has on order holds its spot until it's handed over.
   */
  private planBuy(ship: Ship, id: PartId, into?: BuyInto): BuyPlan {
    const modules: Module[] = Array.from({ length: partOf(id).set ?? 1 }, () => ({ part: id, wear: 0 }));
    const mounts = mountsFor(ship, id);
    const wrong = "That spot won't take it";
    const none = "No room on the ship or in your locker here";
    const held = ship === this.ship ? this.reserved() : { mounts: new Set<MountId>(), hold: [], lockers: new Map<string, Placed[]>() };
    // A drone goes into a drone bay with room for it; with none, it's cargo like any item
    // (`docs/drone-bay-plan.md`, step 4). Dropped somewhere by hand, it goes where it's dropped.
    if (!into && isDrone(id)) {
      // Room left after what's already on order for a bay: a second buy plans round the first.
      const bay = this.droneBays(ship).find((each) => this.droneRoom(ship, each.mount.id) - this.dronesOnOrder(ship, each.mount.id) > 0);
      if (bay) return { where: "bay", mount: bay.mount.id };
    }
    if (!into || into.at === "mount") {
      const free = mounts.length > 0 && mounts.every((mount) => !ship.fit[mount] && !held.mounts.has(mount));
      if (into && !(mounts.includes(into.mount) && free)) return { refused: wrong };
      if (free) return { where: "mount", mounts };
      if (into) return { refused: wrong };
    }
    // A bay with every bay mount taken swaps out the smallest one it adds room over (`S-44`, Q-15).
    if (!into || into.at === "swap") {
      const swap = this.planSwap(ship, id, into?.at === "swap" ? into.mount : undefined, held);
      if (swap) return swap;
      if (into) return { refused: wrong };
    }
    const base = this.baseAt(ship);
    if (!into || into.at === "hold") {
      // At a spot, in the bay it names (the first without one); anywhere, the first bay with room, front to back.
      const at = into?.at === "hold" ? into.spot : undefined;
      const bays = this.bays(ship);
      for (const { mount, grid } of at ? bays.filter((each) => each.mount === (at.bay ?? bays[0]?.mount)) : bays) {
        const spots = this.planSpots(grid, inBay([...this.packed(ship), ...held.hold], mount), modules, at, true);
        if (spots) return { where: "hold", spots: spots.map((spot) => ({ ...spot, bay: mount })) };
      }
    }
    if (base && (!into || into.at === "locker")) {
      const locker = this.lockerAt(base);
      const there = [...locker.items, ...(held.lockers.get(base.id) ?? [])];
      const spots = this.planSpots(this.lockerGrid(locker), there, modules, into?.at === "locker" ? into.spot : undefined, false);
      if (spots) return { where: "locker", spots };
    }
    return { refused: into ? wrong : none };
  }

  /**
   * A bay bought onto a smaller one (`S-44`, Q-15), worked out before it's bought: the smallest
   * fitted bay it adds room over, and where the bay it replaces goes (the locker here, else into
   * the new bay). Null when no swap applies, which is most buys: a bay that adds no room over the
   * smallest goes in the bay or the locker as before.
   */
  private planSwap(ship: Ship, id: PartId, only: MountId | undefined, held: { mounts: Set<MountId>; hold: Placed[]; lockers: Map<string, Placed[]> }): SwapPlan | { refused: string } | null {
    const grid = partOf(id).bay;
    if (!grid) return null;
    const size = grid.w * grid.h;
    let pick: { mount: MountId; grid: BayGrid } | null = null;
    for (const bay of this.bays(ship)) {
      // What's already on order for a bay mount has its own plan, and a named mount is the only one considered.
      if (held.mounts.has(bay.mount) || (only !== undefined && bay.mount !== only)) continue;
      const room = bay.grid.w * bay.grid.h;
      if (size <= room) continue;
      if (!pick || room < pick.grid.w * pick.grid.h) pick = bay;
    }
    if (!pick) return null;
    // The cargo comes over into the bigger bay, packed the way `packBays` packs one.
    const carried: Placed[] = [];
    const aboard = inBay(ship.hold, pick.mount).map((item) => item.module).sort((a, b) => cellCount(b) - cellCount(a));
    for (const module of aboard) {
      const spot = autoPlace(grid, carried, module);
      if (!spot) return { refused: "No room in the bigger bay for what you're carrying" };
      carried.push({ ...spot, bay: pick.mount });
    }
    // The bay it replaces goes to the locker here; with no room there, into the new bay (S-44).
    const old = ship.fit[pick.mount];
    if (!old) return { where: "swap", mount: pick.mount, oldTo: "hold" };
    const base = this.baseAt(ship);
    if (base) {
      const locker = this.lockerAt(base);
      const there = [...locker.items, ...(held.lockers.get(base.id) ?? [])];
      if (this.planSpots(this.lockerGrid(locker), there, [old], undefined, false)) return { where: "swap", mount: pick.mount, oldTo: "locker" };
    }
    if (this.planSpots(grid, carried, [old], undefined, true)) return { where: "swap", mount: pick.mount, oldTo: "hold" };
    return { refused: "No room for the bay you'd replace, in your locker here or in the new one" };
  }

  /**
   * Places modules in a grid one after another, the first at a given spot if there is one.
   * All of them or null. In the bay each must stick and the ore aboard must keep its room.
   */
  private planSpots(grid: GridSpec, there: Placed[], modules: Module[], at: Spot | undefined, bay: boolean): Placed[] | null {
    const placed: Placed[] = [];
    for (const module of modules) {
      const all = [...there, ...placed];
      const spot = at && placed.length === 0 ? { module, ...at } : autoPlace(grid, all, module);
      if (!spot || !canPlace(grid, all, spot)) return null;
      placed.push(spot);
    }
    if (bay) {
      const after = [...there, ...placed];
      if (!after.every((each) => sticks(grid, after, each))) return null;
    }
    return placed;
  }

  /** Where a part the player buys would go now, without an `into`: "mount", "swap" (a bigger bay replaces a smaller one), "bay" (a drone into a drone bay), "hold", "locker", or null for nowhere. */
  whereBuyGoes(ship: Ship, id: PartId): "mount" | "swap" | "bay" | "hold" | "locker" | null {
    if (isProgram(id)) return null;
    const plan = this.planBuy(ship, id);
    return "where" in plan ? plan.where : null;
  }

  /**
   * The bay a buy would swap out, for the shop to say so before the player pays: the part it
   * replaces and where that goes. Null when the buy doesn't swap.
   */
  baySwap(ship: Ship, id: PartId): { part: PartId; to: "locker" | "hold" } | null {
    if (isProgram(id)) return null;
    const plan = this.planBuy(ship, id);
    if (!("where" in plan) || plan.where !== "swap") return null;
    const old = ship.fit[plan.mount]?.part;
    return { part: old ?? id, to: plan.oldTo };
  }

  /**
   * What buying a hull would do for the player, changing nothing: why not, or the plan. Your
   * parts the old hull didn't come with move to the new one, each onto the mount with the same
   * id, then one with the same role, then any that takes it, empty ones first. A part of the new
   * hull's own pushed off by one of yours, and a part of yours with no mount, go into the locker
   * here, or the new bay when the locker is full. Your cargo moves to the new bay.
   *
   * With `free` (the dev panel's hull switch) it doesn't matter where you are, what the station
   * sells or what it costs, and a part with room in neither the locker nor the new bay is
   * dropped rather than refused.
   *
   * With `paid` (a hull the workshop has built, handed over) it is only the dock that matters:
   * the money changed hands when it was ordered.
   *
   * One of the player's wingmen buys a hull the same way, with their money, except that what has
   * no mount on the new hull is sold to the station rather than put in a locker (`sold`,
   * `docs/wingman-fits-plan.md` step 4).
   */
  planHull(ship: Ship, model: ShipModel, free = false, paid = false): HullPlan | { refused: string } {
    const base = this.baseAt(ship);
    const wingman = ship !== this.ship;
    if (wingman && (free || !this.isWingman(ship))) return { refused: "Only you can buy a hull" };
    if (!free && (!base || !this.atShop(ship))) return { refused: "Only in a dock" };
    if (!free && !paid && !this.hullsSold(base!).includes(model)) return { refused: "Not sold here" };
    if (model === ship.model) return { refused: "You fly one already" };
    if (!free && !paid && (wingman ? this.hullOrderFor(ship) !== null : this.hullOnOrder())) return { refused: "A hull is on order already" };
    const price = free ? 0 : this.hullPrice(model);
    const tradeIn = free ? 0 : this.hullTradeIn(ship);
    const net = price - tradeIn;
    const short = paid || free ? null : this.shopRefusal(ship, Math.max(0, net));
    if (short) return { refused: short };

    const own = hullDefaults(ship.model);
    const fit: Partial<Record<MountId, Module>> = {};
    for (const [mount, part] of Object.entries(hullDefaults(model)) as [MountId, PartId][]) fit[mount] = { part, wear: 0 };
    // A new hull whose bays come with drones (`docs/drone-bay-plan.md`, step 6) gets them, full.
    for (const [mount, aboard] of Object.entries(hullDefaultDrones(model)) as [MountId, PartId[]][]) {
      const module = fit[mount];
      if (module) module.drones = aboard.map((item) => ({ item, wear: 0, fuel: droneTankCapacity(item) }));
    }
    const oldMounts = mountsOf(ship);
    const newMounts = hullMounts(model);
    const traded: PartId[] = [];
    const moved: HullPlan["moved"] = [];
    const spare: Module[] = [];
    const mine: [MountId, Module][] = [];
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (!module) continue;
      if (own[mount] === module.part) traded.push(module.part);
      else mine.push([mount, module]);
    }
    // A turret goes first, so the gun that rode on it can ride on it again.
    const isTurret = (module: Module | undefined) => module !== undefined && partOf(module.part).kind === "turret";
    mine.sort(([, a], [, b]) => Number(isTurret(b)) - Number(isTurret(a)));
    const taken = new Set<MountId>();
    // The new hull's turrets, once they've been put on: each brings its own gun mount.
    const turrets = () => newMounts.filter((mount) => isTurret(fit[mount.id]));
    const freeGunSlot = () => turrets().map((mount) => turretGunId(mount.id)).find((slot) => !taken.has(slot) && !fit[slot]);
    const mountFor = (from: MountId, module: Module): MountId | null => {
      const part = partOf(module.part);
      if (part.kind === "program" || part.kind === "cockpit" || isDecal(module.part)) return null;
      // A gun goes on the first turret without one, as it does when bought.
      if (part.kind === "gun") {
        const slot = freeGunSlot();
        if (slot) return slot;
      }
      const takes = newMounts.filter((mount) => !taken.has(mount.id) && mountTakes(mount, module.part));
      const role = oldMounts.find((mount) => mount.id === from)?.role;
      const pick =
        takes.find((mount) => mount.id === from) ??
        (role ? takes.find((mount) => mount.role === role) : undefined) ??
        takes.find((mount) => !fit[mount.id]) ??
        takes[0];
      return pick?.id ?? null;
    };
    for (const [from, module] of mine) {
      const to = mountFor(from, module);
      if (!to) {
        spare.push(module);
        continue;
      }
      const off = fit[to];
      if (off) spare.push(off);
      fit[to] = module;
      taken.add(to);
      moved.push({ part: module.part, from, to });
    }
    // A turret left without a gun takes one of the new hull's own that was pushed off.
    for (const mount of turrets()) {
      const slot = turretGunId(mount.id);
      if (fit[slot]) continue;
      const gun = spare.find((module) => partOf(module.part).kind === "gun" && !mine.some(([, each]) => each === module));
      if (gun) {
        spare.splice(spare.indexOf(gun), 1);
        fit[slot] = gun;
      }
    }

    // The cargo: where it is, if the new bays are the same and all of it still fits, or packed in again, biggest first, front bay first.
    const bays = this.bays({ model, fit });
    const oldBays = this.bays(ship);
    let hold: Placed[] = [];
    const overflow: Module[] = [];
    const sameBays = bays.length > 0 && bays.length === oldBays.length && bays.every((bay, i) => bay.mount === oldBays[i].mount && bay.grid === oldBays[i].grid);
    // What tumbles loose is packed in with the rest (`docs/cargo-bays-plan.md`, step 2).
    if (sameBays && ship.loose.length === 0 && ship.hold.every((item) => item.bay !== undefined && canPlace(this.bayOf({ model, fit }, item.bay)!, inBay(ship.hold, item.bay), item))) hold = [...ship.hold];
    else {
      for (const module of [...ship.hold.map((item) => item.module), ...ship.loose.map((block) => block.module)].sort((a, b) => cellCount(b) - cellCount(a))) {
        let spot: Placed | null = null;
        for (const { mount, grid } of bays) {
          const found = autoPlace(grid, inBay(hold, mount), module);
          if (found) {
            spot = { ...found, bay: mount };
            break;
          }
        }
        if (spot) hold.push(spot);
        else overflow.push(module);
      }
    }

    // What has no mount: the locker first, then the new bay. With room in neither, no sale.
    const lockerNow = base ? this.lockers.get(base.id) ?? { rows: this.tuning.lockerFreeRows, items: [] } : null;
    const lockerGrid = lockerNow ? this.lockerGrid(lockerNow) : null;
    const locker: Placed[] = [];
    const bay: PartId[] = [];
    const dropped: Module[] = [];
    const sold: Module[] = [];
    spare.sort((a, b) => cellCount(b) - cellCount(a));
    for (const module of [...spare, ...overflow]) {
      // A wingman has no locker: what has no mount, and cargo the new bays can't take, is sold here.
      if (wingman) {
        sold.push(module);
        continue;
      }
      if (lockerNow && lockerGrid) {
        const there = [...lockerNow.items, ...(base ? this.reserved().lockers.get(base.id) ?? [] : []), ...locker];
        const inLocker = autoPlace(lockerGrid, there, module);
        if (inLocker && canPlace(lockerGrid, there, inLocker)) {
          locker.push(inLocker);
          continue;
        }
      }
      let placed: Placed[] | null = null;
      for (const { mount, grid } of bays) {
        const spots = this.planSpots(grid, inBay(hold, mount), [module], undefined, true);
        if (spots) {
          placed = spots.map((spot) => ({ ...spot, bay: mount }));
          break;
        }
      }
      if (placed) {
        hold.push(...placed);
        if (!overflow.includes(module)) bay.push(module.part);
        continue;
      }
      // Your cargo isn't left to drift: a hull with no room for it is refused, whatever the switch says.
      if (overflow.includes(module)) return { refused: "No room for your cargo in the new bay or your locker here: unload first" };
      if (free) {
        dropped.push(module);
        continue;
      }
      return { refused: `No room for the ${partOf(module.part).label} in your locker here or the new bay` };
    }

    // Fuel: a tank that moved keeps its own; the old hull's own tanks pour theirs into the new hull's own.
    const after: Fitting & { model: ShipModel } = { model, fit, software: ship.software, programs: [], tweaks: ship.tweaks, parts: new Set(), hold, oreBlocks: [] };
    const tankFuel: Partial<Record<MountId, number>> = {};
    for (const { part, from, to } of moved) if ((partOf(part).tank ?? 0) > 0) tankFuel[to] = ship.tankFuel[from] ?? 0;
    let poured = 0;
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (module && own[mount] === module.part) poured += ship.tankFuel[mount] ?? 0;
    }
    for (const tank of tankMounts(after)) {
      if (tankFuel[tank.mount.id] !== undefined) continue;
      const fill = Math.min(poured, tank.capacity);
      tankFuel[tank.mount.id] = fill;
      poured -= fill;
    }
    const unloaded = fitPrograms(ship.programs, computerBudget(after)).dropped;
    return { model, price, tradeIn, net, fit, moved, traded, locker, hold, bay, tankFuel, unloaded, dropped, sold };
  }

  /**
   * Buys a hull for the player at the dock they're in, trading in the one they fly, as
   * `planHull` lays out. Returns whether it went through; why not is in `buyRefused`. With a
   * workshop at the station it is built to order: paid for now, and the ship becomes it when the
   * bar fills, or when they're next in this dock.
   *
   * A wingman of theirs buys one the same way, for its goal fit: its order names it (`for`), and
   * it waits in this dock until the hull is handed over.
   */
  buyHull(ship: Ship, model: ShipModel): boolean {
    const player = ship === this.ship;
    const plan = this.planHull(ship, model);
    if ("refused" in plan) {
      if (player) this.buyRefused = plan.refused;
      return false;
    }
    const base = this.baseAt(ship)!;
    const account = this.accountOf(ship);
    // The yard builds the new hull from its parts and breaks the old one down into them.
    this.chargeForService(account, plan.price, base);
    this.chargeForService(account, -plan.tradeIn, base);
    const workshop = this.factoryFor(base, "workshop");
    if (workshop) {
      const time = this.hullWorkTime(model);
      const order: HullOrder = { kind: "hull", model, from: ship.model, net: plan.net, ...(player ? {} : { for: ship }) };
      workshop.queue.push({ makes: model, yields: 1, left: time, total: time, order });
    } else this.changeHull(ship, model, plan);
    if (player) this.buyRefused = null;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /**
   * For the dev panel: the player's hull becomes any hull, anywhere, for nothing, the way a
   * bought one does. What has no room in the new bay or a locker drifts off beside the ship.
   * Returns why it didn't happen, or null when it did.
   */
  devChangeHull(ship: Ship, model: ShipModel): string | null {
    const plan = this.planHull(ship, model, true);
    if ("refused" in plan) return plan.refused;
    this.changeHull(ship, model, plan);
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return null;
  }

  /**
   * Makes a hull plan real: the new hull and the look that comes with it, what moved over, the
   * fuel and the programs trimmed. The money, where there is any, is `buyHull`'s.
   */
  private changeHull(ship: Ship, model: ShipModel, plan: HullPlan): void {
    const base = this.baseAt(ship);
    ship.model = model;
    ship.fit = plan.fit;
    ship.hold = plan.hold;
    ship.loose = [];
    if (base) this.lockerAt(base).items.push(...plan.locker);
    // A wingman's leftovers are sold here, the money to its owner.
    if (base) for (const module of plan.sold) this.takeBack(this.accountOf(ship), module, base);
    // A new hull has its own look.
    ship.decals = newFitting(model, () => nextRandom(this.lookState)).decals;
    refresh(ship);
    // What you ran carries over, as far as the new computer holds it.
    trimPrograms(ship);
    // The hull's own programs come with it: yours from now on, the way a new game's are, and loaded
    // into the CPU and RAM your own left free. Programs you ran are never unloaded to make room for them.
    for (const id of hullInfo(model).programs) ship.software.add(id);
    for (const id of hullInfo(model).programs) install(ship, id);
    ship.hull = hullMax(model);
    ship.gunCooldowns.clear();
    ship.reloads.clear();
    ship.shotAgo.clear();
    ship.turretAngles = {};
    ship.prevTurretAngles = {};
    // What no tank holds any more leaves the world, so the ledger still adds up.
    const kept = Object.values(plan.tankFuel).reduce<number>((sum, held) => sum + (held ?? 0), 0);
    const lost = Math.max(0, ship.fuel - kept);
    ship.tankFuel = plan.tankFuel;
    ship.fuel = kept;
    if (lost > 0) this.flow(FUEL, -lost);
    // A free switch has no locker to fall back on: what fits nowhere goes adrift.
    for (const module of plan.dropped) this.setAdrift(ship, module, 25);
    if (ship.tow && !this.hasClamp(ship)) this.letGoTow(ship);
  }

  /**
   * Parts are only sold in the dock. Returns whether the sale went through. The player's gear
   * goes onto a free mount, the bay or the locker here, never swapped for what's fitted; give
   * `into` to say where. A pilot's programs and every other ship's parts swap on as before.
   */
  buyPart(ship: Ship, id: PartId, into?: BuyInto): boolean {
    const player = ship === this.ship;
    const refuse = (why: string): false => {
      if (player) this.buyRefused = why;
      return false;
    };
    const base = this.serviceBase(ship);
    const price = this.partPrice(id, base);
    const part = partOf(id);
    if (!this.atShop(ship)) return refuse("Only in a dock");
    if (!this.canBuy(ship, id) || !this.unlocked(id, base)) return refuse("Not sold here");
    const account = this.accountOf(ship);
    const short = this.shopRefusal(ship, price);
    if (short) return refuse(short);
    if (!isProgram(id) && !this.hasInputsFor(base, id)) return refuse(`The station needs ${this.missingFor(base, id).join(" and ")} to make it`);
    if (!isProgram(id) && !this.canSupply(base, id)) return refuse("The station is out of parts");
    if (player && !isProgram(id)) {
      const plan = this.planBuy(ship, id, into);
      if (!("where" in plan)) return refuse(plan.refused);
      // Made to order at the workshop, and handed over when it's done; or handed over now.
      if (!this.orderModule(account, id, base, plan)) {
        this.supply(account, id, base);
        this.placeBought(ship, id, plan, this.baseAt(ship));
      }
    } else {
      // What it replaces has to find room in the player's locker.
      const bought = this.attempt(ship, base, () => {
        if (isProgram(id)) this.chargeCredits(account, price, base);
        else this.supply(account, id, base);
        this.equip(ship, id, base);
        return true;
      });
      if (!bought) return false;
    }
    if (player) this.buyRefused = null;
    if (id === "retro" && ship === this.ship) this.tuning.retro = true;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    if (ship !== this.ship && this.tuning.chatter) this.chatter.bought(this, ship, part.label.toLowerCase());
    return true;
  }

  /**
   * What a package costs at a base (`docs/computer-plan.md`, step 2): the base's prices for the
   * programs the pilot doesn't own yet, less the package's discount. Undefined when the base
   * doesn't sell every program in it, or the pilot owns them all: then it isn't offered.
   */
  packagePrice(base: Base | null, packageId: string, ship: Ship): number | undefined {
    const pack = packageDef(packageId);
    if (!pack || !base) return undefined;
    // A package is offered only where it could be bought one program at a time: every blueprint held.
    if (!pack.programs.every((id) => this.unlocked(id as PartId, base))) return undefined;
    const missing = pack.programs.filter((id) => !ship.software.has(id as PartId));
    if (missing.length === 0) return undefined;
    const full = missing.reduce((sum, id) => sum + this.partPrice(id as PartId, base), 0);
    return Math.round(full * (1 - pack.discount));
  }

  /**
   * Buys a package: the programs the pilot doesn't own yet, at the package's price. Refused in
   * flight, where it isn't offered, or when the credits fall short. The base is paid as for a
   * program sale, and the programs load in the package's order as far as the computer fits them.
   */
  buyPackage(ship: Ship, packageId: string): boolean {
    const player = ship === this.ship;
    const refuse = (why: string): false => {
      if (player) this.buyRefused = why;
      return false;
    };
    const base = this.serviceBase(ship);
    if (!this.atShop(ship)) return refuse("Only in a dock");
    const pack = packageDef(packageId);
    const price = this.packagePrice(base, packageId, ship);
    if (!pack || price === undefined) return refuse("Not sold here");
    const account = this.accountOf(ship);
    const short = this.shopRefusal(ship, price);
    if (short) return refuse(short);
    this.chargeCredits(account, price, base);
    for (const id of pack.programs) if (!ship.software.has(id as PartId)) this.giveProgram(ship, id as PartId);
    if (player) this.buyRefused = null;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /**
   * Buys the chart of one thing the dock offers (`docs/uncharted-plan.md`, step 2), by its chart key:
   * the player's account pays the base, and the thing goes on the chart as if found. False, with the
   * reason in `buyRefused`, when it isn't offered here or the credits are short.
   */
  buyChart(key: string): boolean {
    const offer = chartOffers(this, this.baseAt(this.ship)).find((each) => each.key === key);
    return offer ? this.payForCharts([offer]) : this.refuseCharts("Not sold here");
  }

  /** Buys every chart the dock offers, at the full sum: no discount. */
  buyAllCharts(): boolean {
    const offers = chartOffers(this, this.baseAt(this.ship));
    return offers.length > 0 ? this.payForCharts(offers) : this.refuseCharts("Not sold here");
  }

  private refuseCharts(why: string): false {
    this.buyRefused = why;
    return false;
  }

  /** Takes the price of these charts from the player's account, booked as charts, and charts them. */
  private payForCharts(offers: { key: string; price: number }[]): boolean {
    const { ship } = this;
    const base = this.baseAt(ship);
    if (!base) return this.refuseCharts("Only in a dock");
    const price = offers.reduce((sum, offer) => sum + offer.price, 0);
    const short = this.shopRefusal(ship, price);
    if (short) return this.refuseCharts(short);
    const account = this.accountOf(ship);
    account.credits -= price;
    base.account.credits += price;
    this.meterSale(account, "chart", offers.length, price, base);
    for (const offer of offers) this.discovered.add(offer.key);
    this.buyRefused = null;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /**
   * Sells a part back for what it's worth, so a ship can go back to being light. A hull's
   * own gear goes back on where the part came off: from the player's locker if it's there,
   * or bought out of the sale.
   */
  sellPart(ship: Ship, id: PartId): boolean {
    if (!this.atShop(ship)) return false;
    const base = this.serviceBase(ship);
    const account = this.accountOf(ship);
    if (isProgram(id)) {
      if (!ship.software.has(id)) return false;
      ship.software.delete(id);
      uninstall(ship, id);
      this.chargeCredits(account, -this.price(SHIP, STATION, id), base);
      this.dropOrderFor(ship, id);
    } else {
      const mounts = mountsHolding(ship, id);
      if (mounts.length === 0 || partOf(id).builtIn || mounts.some((mount) => this.dronesBusy(ship, mount))) return false;
      const sold = this.attempt(ship, base, () => {
        for (const mount of mounts) this.takeBack(account, unfit(ship, mount)!, base);
        this.refitDefaults(ship, base);
        this.settleHold(ship, base);
        return true;
      });
      if (!sold) return false;
    }
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /** Puts the hull's own gear back on any mount left without it: from the player's locker or bay, or bought. */
  private refitDefaults(ship: Ship, base: Base): void {
    for (const id of new Set(Object.values(hullDefaults(ship.model)) as PartId[])) {
      const mounts = mountsFor(ship, id);
      if (mounts.length === 0 || mounts.some((mount) => ship.fit[mount])) continue;
      // The player's own: from the locker first, then the bay, where taking it out leaves nothing floating.
      if (ship === this.ship) {
        const locker = this.lockerAt(base);
        const fromLocker = locker.items.filter((item) => item.module.part === id && item.module.wear < 1);
        const fromHold = ship.hold.filter((item, index) => item.module.part === id && item.module.wear < 1 && this.floatingIn(ship, this.packed(ship), index).length === 0);
        const kept = [...fromLocker, ...fromHold];
        if (kept.length >= mounts.length) {
          for (const mount of mounts) {
            const item = kept.shift()!;
            if (locker.items.includes(item)) locker.items.splice(locker.items.indexOf(item), 1);
            else ship.hold.splice(ship.hold.indexOf(item), 1);
            ship.fit[mount] = item.module;
          }
          refresh(ship);
          continue;
        }
      }
      this.supply(this.accountOf(ship), id, base);
      fitPart(ship, id);
    }
    trimPrograms(ship);
    this.settleTanks(ship);
  }

  /** Where an item is, for moving it about: on a mount, loose in the bay, or in the locker where the ship is docked. */
  itemAt(ship: Ship, from: ItemPlace): Module | null {
    if (from.at === "mount") return ship.fit[from.mount] ?? null;
    if (from.at === "hold") return ship.hold[from.index]?.module ?? null;
    if (from.at === "loose") return ship.loose[from.index]?.module ?? null;
    const base = this.baseAt(ship);
    return base ? this.lockerAt(base).items[from.index]?.module ?? null : null;
  }

  /**
   * Whether an item can be taken out of where it is: not from the bay if that would leave
   * another module there floating.
   */
  canTake(ship: Ship, from: ItemPlace): boolean {
    if (!this.itemAt(ship, from)) return false;
    // A drone bay comes off only empty, with none of its drones out.
    if (from.at === "mount" && this.dronesBusy(ship, from.mount)) return false;
    return from.at !== "hold" || this.floatingWithout(ship, from.index).length === 0;
  }

  /** Takes an item out of where it is. */
  private takeItem(ship: Ship, from: ItemPlace): Module | null {
    const item = this.itemAt(ship, from);
    if (!item || !this.canTake(ship, from)) return null;
    if (from.at === "mount") unfit(ship, from.mount);
    else if (from.at === "hold") ship.hold.splice(from.index, 1);
    else if (from.at === "loose") ship.loose.splice(from.index, 1);
    else {
      const base = this.baseAt(ship);
      if (!base) return null;
      this.lockerAt(base).items.splice(from.index, 1);
    }
    if (from.at === "mount" && partOf(item.part).kind === "computer") trimPrograms(ship);
    return item;
  }

  /**
   * Puts a module from the bay or the locker on the ship. Only in a dock, or anywhere in flight
   * with the dev switch on. What comes off goes where it came from, or into the bay; with room
   * in neither, nothing changes.
   */
  fitItem(ship: Ship, from: ItemPlace, mount?: MountId): boolean {
    const done = this.fitItemNow(ship, from, mount);
    if (done) this.settleTanks(ship);
    return done;
  }

  /** The fitting itself: where a tank goes on or comes off, `fitItem` settles the fuel after it. */
  private fitItemNow(ship: Ship, from: ItemPlace, mount?: MountId): boolean {
    const base = this.baseAt(ship);
    const item = this.itemAt(ship, from);
    // A loose block is placed or moved to a grid first.
    if (!this.fitsHere(ship) || !item || item.wear >= 1 || from.at === "loose") return false;
    const part = partOf(item.part);
    // Onto one mount in particular: a single part, not a pair or a turret, which go as they always do.
    if (mount !== undefined && (part.set ?? 1) === 1 && part.kind !== "turret") {
      return this.attempt(ship, base, () => (from.at === "mount" ? this.moveMount(ship, from.mount, mount) : this.fitOn(ship, from, item, mount, base)));
    }
    if (from.at === "mount") return false;
    if (mount !== undefined && !mountsFor(ship, item.part).includes(mount)) return false;
    return this.attempt(ship, base, () => this.fitFrom(ship, from, item, base));
  }

  /** Whether a part can go on this mount of the ship as it is now. */
  private mountTakesHere(ship: Ship, mount: MountId, id: PartId): boolean {
    const spot = mountsOf(ship).find((each) => each.id === mount);
    const part = partOf(id);
    if (!spot || spot.decal || part.kind === "program" || part.kind === "cockpit") return false;
    // A gun can go on any mount that takes it: each turret's own, or a plain gun mount.
    return mountTakes(spot, id);
  }

  /**
   * Fits a single part from the bay or locker onto one mount. What was on it goes where the new
   * one came from, at its spot if it fits there, else anywhere in that grid; if it fits nowhere
   * there, the fit is refused.
   */
  private fitOn(ship: Ship, from: ItemPlace, item: Module, mount: MountId, base: Base | null): boolean {
    if (from.at === "mount" || !this.mountTakesHere(ship, mount, item.part)) return false;
    // Only a dock has a locker to take what comes off the ship.
    if (from.at === "locker" && !base) return false;
    const old = ship.fit[mount];
    if (old && partOf(old.part).kind === "turret") return false;
    const locker = base ? this.lockerAt(base) : null;
    const pile = from.at === "hold" ? ship.hold : locker!.items;
    const placed = pile[from.index];
    if (!this.canTake(ship, from)) return false;
    const rest = pile.filter((each) => each !== placed);
    if (from.at === "hold") ship.hold = rest;
    else locker!.items = rest;
    ship.fit[mount] = item;
    refresh(ship);
    if (partOf(item.part).kind === "computer") trimPrograms(ship);
    if (partOf(item.part).bay) this.settleHold(ship, base);
    if (!old) return true;
    // The old part goes where the new one was.
    if (from.at === "hold") {
      const grid = this.bayOf(ship, placed.bay);
      if (!grid) return false;
      const tries = [false, true].map((turned) => ({ module: old, x: placed.x, y: placed.y, turned, bay: placed.bay }));
      const spot = tries.find((each) => {
        const packed = inBay(this.packed(ship), placed.bay!);
        const after = [...packed, each];
        return canPlace(grid, packed, each) && after.every((other) => sticks(grid, after, other));
      });
      const found = spot ?? this.holdSpotFor(ship, old);
      if (!found) return false;
      ship.hold.push(found);
    } else {
      const grid = this.lockerGrid(locker!);
      const tries = [false, true].map((turned) => ({ module: old, x: placed.x, y: placed.y, turned }));
      const found = tries.find((each) => canPlace(grid, locker!.items, each)) ?? autoPlace(grid, locker!.items, old);
      if (!found) return false;
      locker!.items.push(found);
    }
    return true;
  }

  /** Moves a part from one mount to another; with something on the other, the two swap, if each takes the other's. */
  private moveMount(ship: Ship, from: MountId, to: MountId): boolean {
    const moving = ship.fit[from];
    const there = ship.fit[to];
    if (!moving || from === to || isTurretGun(from) || isTurretGun(to)) return false;
    if (partOf(moving.part).kind === "turret" || (there && partOf(there.part).kind === "turret")) return false;
    if (!this.mountTakesHere(ship, to, moving.part)) return false;
    if (there && !this.mountTakesHere(ship, from, there.part)) return false;
    ship.fit[to] = moving;
    if (there) ship.fit[from] = there;
    else delete ship.fit[from];
    refresh(ship);
    return true;
  }

  /** Fits a module from the bay or locker on the mounts it goes on, the way a click on Fit does. */
  private fitFrom(ship: Ship, from: ItemPlace, item: Module, base: Base | null): boolean {
    if (mountsFor(ship, item.part).length === 0) return false;
    // Only a dock has a locker: in flight a part may only come from the bay.
    if (from.at === "locker" && !base) return false;
    // A pair goes on as a pair: the other half has to be where this one is.
    const set = partOf(item.part).set ?? 1;
    const locker = base ? this.lockerAt(base) : null;
    const pile = (from.at === "hold" ? ship.hold : locker!.items).map((placed) => placed.module);
    const pair = [item, ...pile.filter((other) => other !== item && other.part === item.part && other.wear < 1)].slice(0, set);
    if (pair.length < set) return false;
    if (from.at === "hold") {
      // Taking them out must leave nothing else in the bays floating.
      const rest = ship.hold.filter((placed) => !pair.includes(placed.module));
      if (!this.allStick(ship, this.packed(ship, rest))) return false;
      ship.hold = rest;
    } else {
      locker!.items = locker!.items.filter((placed) => !pair.includes(placed.module));
    }
    const mounts = mountsFor(ship, item.part);
    const off: Module[] = [];
    for (const [i, mount] of mounts.entries()) {
      const old = ship.fit[mount];
      if (old) off.push(old);
      ship.fit[mount] = pair[i];
    }
    if (partOf(item.part).kind === "turret") {
      const gun = off.find((module) => partOf(module.part).kind === "gun");
      if (gun) {
        ship.fit[turretGunId(mounts[0])] = gun;
        off.splice(off.indexOf(gun), 1);
      }
    }
    refresh(ship);
    if (partOf(item.part).kind === "computer") trimPrograms(ship);
    this.settleHold(ship, base);
    // What came off goes where this came from: the bay if it has a spot, or else the locker.
    // In flight there's no locker: what has no room in the bay undoes the fit.
    for (const module of off) {
      const spot = from.at === "hold" ? this.holdSpotFor(ship, module) : null;
      if (spot) ship.hold.push(spot);
      else if (base) this.putInLocker(base, module);
      else return false;
    }
    return true;
  }

  /**
   * After the hull designer takes mounts away: whatever every ship had on a mount that's gone
   * goes loose into its bay. (A turret's gun stays while the turret does.)
   */
  tidyMounts(): void {
    for (const ship of [this.ship, ...this.pilots.map((pilot) => pilot.ship)]) {
      const ids = new Set(mountsOf(ship).filter((mount) => !mount.decal).map((mount) => mount.id));
      let moved = false;
      for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
        if (ids.has(mount) || !module) continue;
        delete ship.fit[mount];
        const spot = this.holdSpotFor(ship, module);
        if (spot) ship.hold.push(spot);
        else this.setAdrift(ship, module, 25);
        moved = true;
      }
      if (moved) {
        refresh(ship);
        trimPrograms(ship);
        this.settleHold(ship, null);
      }
    }
  }

  /** Throws a module out of the bay, to drift beside the ship. */
  dropItem(ship: Ship, index: number): boolean {
    const item = ship.hold[index];
    if (!item || this.isDocked(ship) || !this.canTake(ship, { at: "hold", index })) return false;
    ship.hold.splice(index, 1);
    this.setAdrift(ship, item.module, 25);
    return true;
  }

  /**
   * An item set loose beside a ship, drifting off at about this speed: ore with the ore, where
   * any ship's tractor reaches it, and anything else with the loot, for flying through. One thrown
   * out by hand is put past the ship's scoop reach and left be a moment (`spurned`), so it doesn't
   * come straight back in.
   */
  private setAdrift(ship: Ship, item: Module, speed: number): void {
    const dir = this.random() * Math.PI * 2;
    const kick = speed * (0.5 + this.random() * 0.5);
    const x = ship.x + Math.cos(dir) * DROP_OFFSET;
    const y = ship.y + Math.sin(dir) * DROP_OFFSET;
    const loose: Loose = {
      x,
      y,
      px: x,
      py: y,
      vx: ship.vx + Math.cos(dir) * kick,
      vy: ship.vy + Math.sin(dir) * kick,
      item: item.part,
      wear: item.wear,
      count: 1,
      kind: Math.floor(this.random() * ORE_KINDS),
      spurned: DROP_SPURNED,
    };
    if (isOreItem(item.part)) this.ores.push(loose);
    else this.loot.push(loose);
  }

  /**
   * Moves an item into the locker where the ship is docked, at a spot or the first free one.
   * From the locker itself, it moves the item. Refused when there's no room.
   */
  toLocker(ship: Ship, from: ItemPlace, at?: Spot): boolean {
    const base = this.baseAt(ship);
    if (!base || !this.canTake(ship, from)) return false;
    if (from.at === "locker") {
      if (!at) return false;
      const locker = this.lockerAt(base);
      const item = locker.items[from.index];
      const rest = locker.items.filter((each) => each !== item);
      const spot = { module: item.module, ...at };
      if (!canPlace(this.lockerGrid(locker), rest, spot)) return false;
      locker.items = [...rest, spot];
      return true;
    }
    return this.attempt(ship, base, () => {
      const module = this.takeItem(ship, from)!;
      if (!this.putInLocker(base, module, at)) return false;
      if (from.at === "mount") this.settleHold(ship, base);
      return true;
    });
  }

  /**
   * Moves an item into the bay, at a spot or wherever it goes best, if it sticks there and
   * leaves room for the ore aboard. Only where fitting happens. From the bay itself, it moves
   * the item.
   */
  toHold(ship: Ship, from: ItemPlace, at?: Spot): boolean {
    const item = this.itemAt(ship, from);
    const bays = this.bays(ship);
    if (!item || !this.fitsHere(ship) || bays.length === 0 || !this.canTake(ship, from)) return false;
    // A bay can't carry itself.
    if (from.at === "mount" && partOf(item.part).bay) return false;
    const rest = from.at === "hold" ? ship.hold.filter((_, index) => index !== from.index) : ship.hold;
    let spot: Placed | null;
    if (at) {
      // At a spot in the bay it names, the first without one: docked, items move between bays this way.
      const bay = at.bay ?? bays[0].mount;
      const grid = this.bayOf(ship, bay);
      if (!grid) return false;
      spot = { module: item, ...at, bay };
      const packed = inBay(this.packed(ship, rest), bay);
      const after = [...packed, spot];
      if (!canPlace(grid, packed, spot) || !after.every((placed) => sticks(grid, after, placed))) return false;
    } else {
      if (from.at === "hold") return false;
      spot = this.holdSpotFor(ship, item);
      if (!spot) return false;
    }
    if (from.at === "hold") ship.hold = rest;
    else this.takeItem(ship, from);
    ship.hold.push(spot);
    return true;
  }

  /** Sells an item from the bay or the locker to the base the ship is docked at. */
  sellItem(ship: Ship, from: ItemPlace): boolean {
    const base = this.baseAt(ship);
    if (!base || from.at === "mount" || !this.canTake(ship, from)) return false;
    const item = this.itemAt(ship, from);
    if (item && !this.buysHere(base, item.part)) {
      // A good the station has no target for, it doesn't buy (`docs/lanes-prices-plan.md`).
      this.sellRefused = `The station doesn't buy ${partOf(item.part).label}`;
      return false;
    }
    if (item && isItem(item.part) && this.storageFree(base) < volumeOf(item.part)) {
      // An item isn't broken down for parts when the store is full: the sale is turned down.
      this.sellRefused = `The station has no room for ${partOf(item.part).label}`;
      return false;
    }
    this.sellRefused = null;
    this.takeBack(this.accountOf(ship), this.takeItem(ship, from)!, base);
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /** For the dev panel: puts a part on or takes it off for free. */
  devSet(ship: Ship, id: PartId, on: boolean): void {
    if (isProgram(id)) {
      if (on) {
        // Free testing: a computer big enough to run it, if this one hasn't the room.
        if (fitPrograms([...ship.programs, id], computerBudget(ship)).dropped.length > 0) {
          const biggest = definitionsOf("computer").reduce<Part | null>((best, part) => (!best || (part.cpu ?? 0) + (part.ram ?? 0) > (best.cpu ?? 0) + (best.ram ?? 0) ? part : best), null);
          if (biggest) fitPart(ship, biggest.id);
        }
        this.giveProgram(ship, id);
      } else {
        ship.software.delete(id);
        uninstall(ship, id);
      }
      return;
    }
    if (on) {
      fitPart(ship, id);
      trimPrograms(ship);
    } else for (const mount of mountsHolding(ship, id)) unfit(ship, mount);
    this.settleHold(ship, this.baseAt(ship));
    this.settleTanks(ship);
  }

  /** Any ship in the dock can pay for a new drone, which starts there and earns for itself. */
  buyDrone(buyer: Ship): DronePilot | null {
    const { tuning } = this;
    if (!this.atShop(buyer) || buyer.credits < tuning.dronePrice) return null;
    if (this.drones.length >= tuning.droneLimit || !this.hasPartsFor(tuning.dronePrice, buyer)) return null;
    const base = this.serviceBase(buyer);
    if (!this.unlocked("drone", base)) return null;
    this.chargeForService(buyer, tuning.dronePrice, base);
    const dock = this.dockPoint(false, base.body);
    this.events.push({ type: "sale", x: dock.x, y: dock.y });
    const drone = this.addDrone(dock.x, dock.y);
    // The player's drones work for the player, and buy upgrades from what it can spare.
    if (buyer === this.ship) {
      drone.ship.owner = buyer;
      drone.buys = "upgrades";
    }
    return drone;
  }

  /**
   * The parts a service worth this many credits uses up (`docs/starter-system-plan.md`, step 16):
   * shares of the recipe of what it makes or mends, `about`, by that thing's worth. Anything with
   * no recipe that takes something in, a hull, a hull point or a drone, uses a block's: carbon
   * fibre and steel, the stuff of hulls and projects. Negative credits give them back.
   */
  serviceParts(credits: number, about?: string): Map<PartId, number> {
    const own = about !== undefined ? recipeFor(about) : undefined;
    const recipe = own && own.inputs.length > 0 ? own : recipeFor(BLOCK);
    const out = new Map<PartId, number>();
    if (!recipe || credits === 0) return out;
    const made = (recipe === own ? about : BLOCK) as PartId;
    const worth = this.worth(made) * (recipe.yields ?? 1);
    if (!(worth > 0)) return out;
    for (const each of recipe.inputs) out.set(each.item as PartId, (out.get(each.item as PartId) ?? 0) + (each.n * credits) / worth);
    return out;
  }

  /** A block's parts, scaled to this many counted together (`blockSize` is one block): what a project uses as it builds. */
  private blockParts(parts: number): Map<PartId, number> {
    const recipe = recipeFor(BLOCK);
    const out = new Map<PartId, number>();
    if (!recipe) return out;
    for (const each of recipe.inputs) out.set(each.item as PartId, (out.get(each.item as PartId) ?? 0) + (each.n * parts) / this.blockSize());
    return out;
  }

  /** How many blocks' worth of its services' parts a base can spare, keeping `reserve` of each. */
  private spareBlocks(base: Base, reserve: number): number {
    const recipe = recipeFor(BLOCK);
    if (!recipe || recipe.inputs.length === 0) return 0;
    const each = recipe.inputs.map((input) => (this.stockOf(base, input.item as PartId) + (base.partCarry.get(input.item as PartId) ?? 0) - reserve) / input.n);
    return Math.max(0, Math.min(...each));
  }

  /** Whether a base holds these parts, keeping `reserve` of each besides. */
  private holdsParts(base: Base, parts: Map<PartId, number>, reserve = 0): boolean {
    for (const [id, n] of parts) {
      if (n > 0 && this.stockOf(base, id) + (base.partCarry.get(id) ?? 0) - reserve < n - 1e-9) return false;
    }
    return true;
  }

  /** The parts counted together a service worth this many credits uses up: how long a workshop works on it. */
  partCount(credits: number, about?: string): number {
    let sum = 0;
    for (const n of this.serviceParts(credits, about).values()) sum += n;
    return sum;
  }

  /** Whether the base serving a ship (where it's docked, or the first) has the parts for a service worth this much, of `about`. */
  hasPartsFor(credits: number, ship: Ship = this.ship, about?: string): boolean {
    return this.hasStockFor(credits, this.serviceBase(ship), about);
  }

  private hasStockFor(credits: number, base: Base, about?: string): boolean {
    return this.holdsParts(base, this.serviceParts(credits, about));
  }

  /**
   * Takes whole parts for a service, or gives them back when a sale hands credits back. What
   * doesn't add up to a whole part waits in the base's carry, by part, so the rates stay what they were.
   */
  private spendParts(base: Base, parts: Map<PartId, number>, who: StockWho = null): void {
    for (const [id, n] of parts) {
      if (n === 0) continue;
      const carry = base.partCarry.get(id) ?? 0;
      const total = carry + n;
      const whole = total >= 0 ? Math.floor(total + 1e-9) : -Math.floor(-total + 1e-9);
      let left = total;
      if (whole > 0) {
        // The store stops at empty.
        const spend = Math.min(whole, this.stockOf(base, id));
        if (spend > 0) this.addTo(base.stock, id, -spend, who);
        this.meterGone(base, id, spend);
        left = total - spend;
      } else if (whole < 0) {
        this.addTo(base.stock, id, -whole, who);
        this.meterGone(base, id, whole);
        left = total - whole;
      }
      left = Math.max(-1, Math.min(1, left));
      if (left === 0) base.partCarry.delete(id);
      else base.partCarry.set(id, left);
    }
  }

  /** A buyer pays the base, and nothing else: what a program, a hull or a rebuild costs. */
  private chargeCredits(buyer: { credits: number }, credits: number, base: Base): void {
    buyer.credits -= credits;
    base.account.credits += credits;
    this.meterSale(buyer, "service", 1, credits, base);
  }

  /**
   * The buyer pays the base, and the service comes out of its parts, which stop at empty: those of
   * the recipe of `about`, what it mends or makes, or a block's. `what` is the service's name in the flow meter.
   */
  private chargeForService(buyer: { credits: number }, credits: number, base: Base, what: string = "service", about?: string): void {
    buyer.credits -= credits;
    base.account.credits += credits;
    this.meterSale(buyer, what, 1, credits, base);
    this.spendParts(base, this.serviceParts(credits, about), buyer);
  }

  /**
   * Ships below zero by role, and how deep (`docs/starter-system-plan.md`, step 8): a sale on credit
   * pays the station in full while its buyer goes below zero, so debt makes money, and miners in
   * debt are the sign something is too hard. Lost ships waiting for their rebuild count too.
   */
  debtByRole(): { role: "miner" | "hauler" | "defender" | "player"; ships: number; inDebt: number; debt: number }[] {
    const rows = { miner: [] as number[], hauler: [] as number[], defender: [] as number[], player: [] as number[] };
    rows.player.push(this.ship.credits);
    for (const pilot of this.traffic) if (!pilot.ship.owner) rows.miner.push(pilot.ship.credits);
    for (const pilot of this.laneHaulers) rows.hauler.push(pilot.ship.credits);
    for (const pilot of this.fighters) if (pilot.ship.faction === "defender") rows.defender.push(pilot.ship.credits);
    const waiting = [...this.bases.flatMap((base) => base.lostTraffic), ...this.pods.flatMap((pod) => (pod.lost ? [pod.lost] : []))];
    for (const lost of waiting) (lost.defender ? rows.defender : rows.miner).push(lost.credits);
    return (Object.keys(rows) as (keyof typeof rows)[]).map((role) => {
      const below = rows[role].filter((credits) => credits < 0);
      return { role, ships: rows[role].length, inDebt: below.length, debt: -below.reduce((sum, credits) => sum + credits, 0) };
    });
  }

  /**
   * Why a ship can't buy something from the shop at a price, or null when it can
   * (`docs/starter-system-plan.md`, step 8): below zero it buys nothing there, whatever the price,
   * until the debt is paid; else it needs the credits. Fuel, ammo, repairs and docking are the
   * dock's services, not the shop's: those it gets in debt too.
   */
  shopRefusal(ship: Ship, price: number): string | null {
    const { credits } = this.accountOf(ship);
    if (credits < 0) return IN_DEBT;
    return credits < price ? "Not enough credits" : null;
  }

  /**
   * Whose credits this ship earns and spends: its owner's, or its own. A defender has its own, as
   * traffic does (`docs/starter-system-plan.md`, step 7).
   */
  accountOf(ship: Ship): { credits: number } {
    return ship.owner ?? ship;
  }

  /**
   * Who a ship belongs to, read from the links it already has: the player's ship is the
   * player's, a drone is its owner's, a pirate its base's, and a defender or traffic its home
   * station's. Only money reads owners yet, and ships keep their accounts as before (`accountOf`).
   */
  ownerOf(ship: Ship): Ship | string {
    if (ship === this.ship) return "player";
    if (ship.owner) return ship.owner;
    if (ship.faction === "pirate") return this.pirateBase ? PIRATE_BASE_ID : "pirates";
    return ship.home ?? this.homeBaseOf(ship).id;
  }

  /** The things that stand still in the world, each with its owner and account (`src/owners.ts`). */
  private owned(id: string): Owned | null {
    if (id === PIRATE_BASE_ID) return { id, owner: "pirates", account: this.pirateAccount };
    const base = this.bases.find((each) => each.id === id);
    if (base) return base;
    const deposit = this.deposits.find((each) => depositId(each.base) === id);
    if (deposit) return { id, owner: deposit.owner, account: "owner" };
    const battery = this.batteries.find((each) => batteryId(each) === id);
    if (battery) return { id, owner: battery.owner, account: "owner" };
    return null;
  }

  /**
   * The account a project's or the pirate base's money goes through: up its owner chain to the
   * first account of its own. A deposit's and a battery's are their station's.
   */
  accountFor(thing: Project | typeof PIRATE_BASE_ID): Account | null {
    if (thing === PIRATE_BASE_ID) return this.pirateAccount;
    const owner = this.owned("frame" in thing ? thing.base : thing.owner);
    return owner ? ownedAccount(owner, (id) => this.owned(id)) : null;
  }

  /** Every station with a dock, in the layout's order. */
  get docks(): Poi[] {
    return this.bases.filter(({ body }) => zoneOf(body) !== null || berthsOf(body).length > 0 || this.interiorOf(body) !== null).map((base) => base.body);
  }

  /** Whether a dock rebuilds wrecks. */
  hasShipyard(dock: Poi): boolean {
    const base = this.baseOf(dock);
    // The tuning's switch stands in where the place says nothing of its own about a shipyard.
    const shipyard = base && partOn(base.body.parts, "shipyard");
    return !!shipyard && (base.spec.parts?.[shipyard.mount] !== undefined || this.tuning.stationShipyard);
  }

  /** The nearest dock to a spot, or the nearest with a shipyard. With no shipyard anywhere, the nearest of any. */
  nearestDock(x: number, y: number, shipyard = false, choosing = false): Poi {
    // A dock only lane haulers use is nobody's home: left out unless it's all there is.
    const open = this.docks.some((dock) => this.openDock(dock)) ? this.docks.filter((dock) => this.openDock(dock)) : this.docks;
    const yards = shipyard && open.some((dock) => this.hasShipyard(dock)) ? open.filter((dock) => this.hasShipyard(dock)) : open;
    // A ship choosing where to go passes over one inside a place set to keep out, while there's another.
    const docks = choosing ? this.choosable(yards, (dock) => dock) : yards;
    let best = docks[0] ?? NOWHERE;
    let bestDistance = Infinity;
    for (const dock of docks) {
      const distance = Math.hypot(dock.x - x, dock.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = dock;
      }
    }
    return best;
  }

  /**
   * Where ships come to dock at a station, now or as of the previous tick: off its mouth, or the
   * middle of a dock zone. Given a ship, where that one does: off the berth, for a hull that docks at one.
   */
  dockPoint(previous: boolean, at: Poi, ship?: Ship): { x: number; y: number } {
    const station = this.dockBody(at);
    const way = ship && this.dockKind(ship, station) === "berth" ? this.dockWay(station, "berth", 0) : null;
    return onBody(station, way?.approach ?? dockOf(station, this.tuning.interiorCell) ?? { x: 0, y: 0 }, previous);
  }

  /** For the dev panel ("Wingmen rich"): 20,000 credits into the player's account, so wingmen buy toward their goals fast. */
  devWingmenRich(): void {
    this.accountOf(this.ship).credits += 20000;
  }

  /**
   * For the dev panel ("Wingmen dock now"): every wingman of the player's jumps into its home
   * base's dock, at rest, empty-handed, so a goal set at a dock is taken without waiting for a trip.
   * Returns how many moved.
   */
  devWingmenDock(): number {
    const wingmen = this.wingmen();
    for (const pilot of wingmen) {
      const { ship } = pilot;
      if (ship.tow) this.letGoTow(ship);
      const home = this.homeBaseOf(ship);
      // With every pad taken it comes to the mouth, and waits in line.
      if (this.dockInside(ship, home)) continue;
      const dock = this.dockPoint(false, home.body, ship);
      Object.assign(ship, { x: dock.x, y: dock.y, px: dock.x, py: dock.y, vx: 0, vy: 0 });
    }
    return wingmen.length;
  }

  /**
   * For the dev panel: the player's ship jumps into the dock of a station (the nearest without an
   * id), at rest: clamped on a pad where the station has an interior. Returns the station's name.
   */
  devDock(id?: string): string | null {
    const ship = this.ship;
    const near = this.bases.find((base) => base.id === id) ?? this.nearestBaseTo(ship);
    if (!near) return null;
    this.clickPilot.cancel();
    if (this.dockInside(ship, near)) return this.baseName(near.id);
    const dock = this.dockPoint(false, near.body, ship);
    ship.x = ship.px = dock.x;
    ship.y = ship.py = dock.y;
    ship.vx = ship.vy = 0;
    return this.baseName(near.id);
  }

  /**
   * For the dev panel ("To the mouth"): the player's ship at rest at the nearest station's
   * approach point, off its mouth, with a pad claimed. Returns the station's name, or null with no
   * station with an interior.
   */
  devToMouth(): string | null {
    const ship = this.ship;
    const near = this.nearestBaseTo(ship, (base) => this.interiorOf(base.body) !== null);
    const interior = near && this.interiorOf(near.body);
    if (!near || !interior) return null;
    this.clickPilot.cancel();
    if (ship.tow) this.letGoTow(ship);
    const at = onBody(near.body, interior.approach);
    Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
    ship.dock = null;
    this.claimDock(ship);
    return this.baseName(near.id);
  }

  /**
   * For the dev panel ("To the ring, worn", `docs/docking-plan.md`, step 3): the player's ship at
   * rest just outside the nearest station's service ring, on its far side, low on fuel, out of
   * ammo, its hull at two thirds, and 5 plain ore scooped. Returns the station's name, or null
   * when no station has a ring.
   */
  devToRing(): string | null {
    const ship = this.ship;
    const near = this.nearestBaseTo(ship, (base) => ringOf(base.body) !== null);
    const ring = near && ringOf(near.body);
    if (!near || !ring) return null;
    this.clickPilot.cancel();
    if (ship.tow) this.letGoTow(ship);
    ship.dock = null;
    const out = Math.hypot(ring.x, ring.y) || 1;
    const along = ring.size + 2 * SHIP_RADIUS + 20;
    const at = onBody(near.body, { x: ring.x + (ring.x / out) * along, y: ring.y + (ring.y / out) * along });
    const facing = Math.atan2(near.body.y - at.y, near.body.x - at.x);
    Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0, angle: facing });
    // Worn: a fifth of a tank, no rounds, two thirds of a hull. What goes is booked.
    this.settleTanks(ship);
    const low = this.fuelMax(ship) * 0.2;
    if (ship.fuel > low) {
      this.flow(FUEL, low - ship.fuel);
      ship.tankFuel = shareTanks(ship, low);
      ship.fuel = low;
    }
    for (const id of this.consumedBy(ship)) this.useCharges(ship, id, this.chargesAboard(ship, id));
    ship.hull = Math.min(ship.hull, Math.floor(hullMax(ship.model) * (2 / 3)));
    this.devScoopLoose(ship, 5);
    return this.baseName(near.id);
  }

  /**
   * For the dev panel ("Next to a rock", `docs/dev-tools-plan.md` step 3): the player's ship at
   * rest `beside` off the hull of the nearest rock, facing it, so a beam or a shot can be tried
   * without flying the field to find one. It stands off on the side it already stood on, so it
   * doesn't cross the field to the far side of the rock. Rocks held by a clamp or a catch don't
   * count. Returns whether a rock was placed by.
   */
  devNearRock(beside = 150): boolean {
    const ship = this.ship;
    let near: Rock | null = null;
    for (const rock of this.rocks) {
      if (rock.held) continue;
      if (!near || Math.hypot(rock.x - ship.x, rock.y - ship.y) < Math.hypot(near.x - ship.x, near.y - ship.y)) near = rock;
    }
    if (!near) return false;
    this.clickPilot.cancel();
    if (ship.tow) this.letGoTow(ship);
    ship.dock = null;
    // Where the ship already stood, measured from the rock: a hull of clear space to the surface.
    const away = Math.atan2(ship.y - near.y, ship.x - near.x);
    const gap = near.radius + SHIP_RADIUS + beside;
    const x = near.x + Math.cos(away) * gap;
    const y = near.y + Math.sin(away) * gap;
    const facing = Math.atan2(near.y - y, near.x - x);
    Object.assign(ship, { x, y, px: x, py: y, vx: 0, vy: 0, spin: 0, angle: facing, prevAngle: facing });
    return true;
  }

  /**
   * For the dev panel ("To the crystals", `docs/laser-plan.md`, slice 2): the player's ship at rest
   * just outside the edge of the nearest field whose rocks glow, facing its middle. Returns the
   * field's name, or null with no such field.
   */
  devToGlowingField(): string | null {
    const ship = this.ship;
    const field = this.nearestGlowingField(ship);
    if (!field) return null;
    this.clickPilot.cancel();
    if (ship.tow) this.letGoTow(ship);
    ship.dock = null;
    const away = Math.atan2(ship.y - field.poi.y, ship.x - field.poi.x);
    const x = field.poi.x + Math.cos(away) * (field.radius + 400);
    const y = field.poi.y + Math.sin(away) * (field.radius + 400);
    const facing = Math.atan2(field.poi.y - y, field.poi.x - x);
    Object.assign(ship, { x, y, px: x, py: y, vx: 0, vy: 0, spin: 0, angle: facing, prevAngle: facing });
    return this.fieldName(field.id);
  }

  /**
   * For the dev panel (`docs/laser-plan.md`, slice 2): the traffic miner nearest the player goes to
   * the nearest field whose rocks glow on its next trip out of a dock, to see its sale make news.
   * Returns what it said, or null with no such field or no miner.
   */
  devSendToGlowingField(): string | null {
    const ship = this.ship;
    const field = this.nearestGlowingField(ship);
    if (!field) return null;
    const pilot = this.traffic
      .filter((each) => !each.ship.owner && each.buys === "upgrades")
      .sort((a, b) => Math.hypot(a.ship.x - ship.x, a.ship.y - ship.y) - Math.hypot(b.ship.x - ship.x, b.ship.y - ship.y))[0];
    if (!pilot) return null;
    pilot.sendTo = field.id;
    return `${this.chatter.nameOf(this, pilot.ship)} goes to ${this.fieldName(field.id)} on its next trip`;
  }

  /**
   * The good a dev grant gives: the one a station's idea waits for, that station not holding or
   * wanting what the idea names yet (`docs/laser-plan.md`, slice 3). In the shipped world that is
   * the red crystal, which Planet base has ideas for until the laser is on its list.
   */
  private ideaItem(): PartId | null {
    for (const base of this.bases) {
      for (const idea of shopData(base.body).wants ?? []) {
        const waiting = idea.wanted.some((id) => !base.wanted.has(id) && !base.blueprintsOrdered.has(id) && !this.holdsBlueprint(base, id));
        if (waiting && itemDef(idea.item) !== undefined) return idea.item as PartId;
      }
    }
    return null;
  }

  /**
   * For the dev panel ("Give 10 crystals", `docs/laser-plan.md`, slice 3): the ore some station has
   * ideas for, `n` of it, into the player's bays, as many as there is room for. Returns how many
   * went in, which is none with no such station or no room.
   */
  devGiveMaterials(n = 10): number {
    const id = this.ideaItem();
    if (!id) return 0;
    const given = this.placeInBay(this.ship, id, n);
    if (given > 0) this.events.push({ type: "sale", x: this.ship.x, y: this.ship.y });
    return given;
  }

  /** The nearest field to a spot whose rocks glow, if any. */
  private nearestGlowingField(at: { x: number; y: number }): MiningField | null {
    const glowing = this.glowingFields();
    const fields = this.miningFields().filter((field) => glowing.has(field.id));
    return fields.sort((a, b) => Math.hypot(a.poi.x - at.x, a.poi.y - at.y) - Math.hypot(b.poi.x - at.x, b.poi.y - at.y))[0] ?? null;
  }

  /**
   * For the dev panel ("Above the Moon", `docs/landing-plan.md`, step 1): the player's ship at rest
   * `height` above a body's surface, above its landing site if it has one or else on the side that
   * faces the body's parent, so the pull takes it down. Bodies go by name in the sim, not by the designer's id. Returns whether there is one.
   */
  devAbove(name: string, height: number): boolean {
    const body = this.bodies.find((one) => one.name.toLowerCase() === name.toLowerCase());
    if (!body) return false;
    const at = bodyAt(body, this.clock);
    // Above its landing site where it has one (`docs/landing-plan.md`, step 2), so its haulers come down past you.
    const site = this.bases.find((base) => this.groundOf(base) === body);
    const column = site ? this.siteColumn(site) : null;
    const toward = column ? column.up : this.towardParent(body);
    const ship = this.ship;
    this.clickPilot.cancel();
    if (ship.tow) this.letGoTow(ship);
    const distance = body.radius + height;
    const x = at.x + toward.x * distance;
    const y = at.y + toward.y * distance;
    Object.assign(ship, { x, y, px: x, py: y, vx: at.vx, vy: at.vy, spin: 0 });
    return true;
  }

  /** The way from a body to what it goes round: its last orbit, backwards. Up, for the star itself. */
  private towardParent(body: SolidBody): { x: number; y: number } {
    const orbit = body.orbits[body.orbits.length - 1];
    if (!orbit) return { x: 0, y: -1 };
    const at = orbitState(
      { radius: orbit.radius, eccentricity: orbit.eccentricity ?? 0, periapsis: orbit.periapsis ?? 0, phase: orbit.phase, period: orbit.period },
      this.clock,
    );
    const x = -orbit.sign * at.x;
    const y = -orbit.sign * at.y;
    const distance = Math.hypot(x, y);
    return distance > 0 ? { x: x / distance, y: y / distance } : { x: 0, y: -1 };
  }

  /** The base nearest a ship, of those that pass a test. */
  private nearestBaseTo(ship: Ship, test: (base: Base) => boolean = () => true): Base | null {
    let best: Base | null = null;
    for (const base of this.bases) {
      if (!test(base)) continue;
      if (!best || Math.hypot(base.body.x - ship.x, base.body.y - ship.y) < Math.hypot(best.body.x - ship.x, best.body.y - ship.y)) best = base;
    }
    return best;
  }

  /**
   * Clamps a ship on a free pad of a base, or at a free berth, as its hull docks, and says whether
   * it did: for a ship put straight in a dock (a rebuild, the dev panel, a test).
   */
  dockInside(ship: Ship, base: Base): boolean {
    const kind = this.dockKind(ship, base.body);
    if (!kind) return false;
    const own = ship.dock?.base === base.id && ship.dock.kind === kind ? ship.dock.index : -1;
    ship.dock = null;
    const index = own >= 0 ? own : this.dockClosed(base) ? -1 : this.freeSpot(base, kind);
    if (index < 0) return false;
    this.clampOn(ship, base, kind, index);
    ship.px = ship.x;
    ship.py = ship.y;
    return true;
  }

  /**
   * For the dev panel: sets the fuel stock of the station nearest the player to a share of its
   * target, to try a shortage without waiting one out. The change is booked in the ledger.
   * Returns the station's name.
   */
  devFuelStock(share: number): string | null {
    const ship = this.ship;
    const near = [...this.bases].sort((a, b) => Math.hypot(a.body.x - ship.x, a.body.y - ship.y) - Math.hypot(b.body.x - ship.x, b.body.y - ship.y))[0];
    if (!near) return null;
    const before = this.stockOf(near, FUEL);
    const after = Math.round(this.fuelTarget(near) * share);
    near.stock.delete(FUEL);
    if (after > 0) near.stock.set(FUEL, after);
    if (after !== before) this.flow(FUEL, after - before);
    return this.baseName(near.id);
  }

  /** A rock, shaped by the world's dice, or by `roll` when given (a fresh field's own). */
  makeRock(tier: number, x: number, y: number, vx: number, vy: number, roll: () => number = this.random): Rock {
    const points = 8 + Math.floor(roll() * 4);
    const shape: number[] = [];
    for (let i = 0; i < points; i++) shape.push(0.84 + roll() * 0.26);
    const radius = TIER_RADIUS[tier];
    const angle = roll() * Math.PI * 2;
    return {
      x,
      y,
      px: x,
      py: y,
      vx,
      vy,
      arriving: false,
      tier,
      radius,
      hp: Math.ceil((this.tuning.rockToughness * radius) / 60),
      angle,
      prevAngle: angle,
      spin: (roll() - 0.5) * (60 / radius),
      shape,
    };
  }

  /** Advance one fixed tick. Display rate and time speedup never change its size. */
  step(): void {
    const dt = TICK;
    const lap = this.profile ? this.profile.begin() : null;
    this.clock += dt;
    this.stockFuel();
    if (this.note) {
      this.note.left -= dt;
      if (this.note.left <= 0) this.note = null;
    }
    this.discover();
    if (this.distress) {
      this.distress.age += dt;
      if (this.distress.age > DISTRESS_SECONDS) this.distress = null;
    }
    this.clickPilot.update(this);
    // Lane haulers come before anyone thinks, so a new one trades on its first tick.
    this.runLanes();
    lap?.("other");
    this.recordFighters();
    this.recordTraffic();
    this.recordLanes();
    lap?.("records");
    // Before anyone thinks, so a fine comes off before the shop can spend it.
    this.settleWanted();
    const pilots = this.pilots;
    for (const pilot of pilots) {
      pilot.ship.dockFor = null;
      pilot.ship.dockIdle = false;
      // On a station's beam, or flying in or out of it by hand, its docking has the helm.
      if (this.dockHasHelm(pilot.ship)) pilot.flyDock(this);
      else pilot.update(this);
      lap?.(`think: ${pilotKind(pilot)}`);
    }
    this.launchDrones();
    for (const pilot of this.bayDrones) pilot.update(this);
    this.movePois(dt);
    this.moveDeposits();
    this.moveGuards();
    lap?.("places");
    this.sleepAndWake();
    lap?.("sleep and wake");
    this.carryBodies(dt);
    lap?.("carry");
    this.driftInRocks(dt);
    this.moveRocks(dt);
    lap?.("rocks");
    this.letGoOfOre();
    // Riding a hauler, the player's ship does nothing of its own: it follows the hauler below.
    const riding = this.ship.riding !== undefined;
    if (riding) this.clickPilot.cancel();
    else this.pullOre(this.ship, dt);
    for (const pilot of pilots) this.pullOre(pilot.ship, dt);
    for (const pilot of this.bayDrones) this.pullOre(pilot.ship, dt);
    this.throwOre();
    this.bodySpots = this.bodies.map((body) => ({ body, ...bodyAt(body, this.clock) }));
    this.pullTowardBodies(dt);
    lap?.("pull");
    this.moveOres(dt);
    lap?.("ore");
    if (!riding) this.dockStep(this.ship, dt);
    for (const pilot of pilots) this.dockStep(pilot.ship, dt);
    if (!riding) this.moveShip(this.ship, dt);
    for (const pilot of pilots) this.moveShip(pilot.ship, dt);
    for (const pilot of this.bayDrones) this.moveShip(pilot.ship, dt);
    this.towRocks();
    this.catchRocks(dt);
    if (!riding) this.touchBodies(this.ship, dt);
    for (const pilot of pilots) this.touchBodies(pilot.ship, dt);
    for (const pilot of this.bayDrones) this.touchBodies(pilot.ship, dt);
    // Every hauler has moved: a rider goes where its hauler went, or is let go.
    this.ride();
    this.burnDown(dt);
    this.dockDrones();
    this.refuelDrones(dt);
    this.burnOreOnBodies();
    lap?.("ships");
    this.upkeepTargets(pilots);
    this.autoTarget([this.ship, ...pilots.map((pilot) => pilot.ship)], dt);
    this.moveShots(dt);
    // Fires run on and burn whoever flown is in their band (`docs/cloud-hazards-plan.md`, step 3).
    this.burnFires(riding ? pilots.map((pilot) => pilot.ship) : [this.ship, ...pilots.map((pilot) => pilot.ship)], dt);
    this.beams = [];
    lap?.("shots");
    if (!this.ship.riding) {
      this.fireShots(this.ship);
      this.collectOre(this.ship, dt);
      this.shakeLoose(this.ship, dt);
      this.unloadOre(this.ship, dt);
      this.repairHull(this.ship, dt);
      this.mendInCloud(this.ship, dt);
      this.refuel(this.ship);
      this.restockAmmo(this.ship);
      this.swapNews(this.ship);
    }
    // Includes anything bought during the update above.
    for (const pilot of this.pilots) {
      this.fireShots(pilot.ship);
      this.collectOre(pilot.ship, dt);
      this.packLoose(pilot.ship, dt);
      this.shakeLoose(pilot.ship, dt);
      this.unloadOre(pilot.ship, dt);
      this.repairHull(pilot.ship, dt);
      this.mendInCloud(pilot.ship, dt);
      this.refuel(pilot.ship);
      this.restockAmmo(pilot.ship);
      this.shortOfAmmo(pilot);
      this.leaveIfShort(pilot);
      this.swapNews(pilot.ship);
    }
    // The sale is done by now, so a wanted ship pays its fine in the tick it becomes affordable.
    this.settleWanted();
    this.pullIntakeChunks(dt);
    this.runDry(dt);
    lap?.("fire, collect, unload");
    this.fireGuards(dt);
    this.spendStationParts();
    this.buyBlueprints();
    this.buildProjects(dt);
    this.spendPirateCredits();
    for (const base of this.bases) this.deliverBlueprints(base);
    for (const base of this.bases) this.refineBase(base, dt);
    for (const base of this.bases) this.runFactories(base, dt);
    this.moveBlackMarket(dt);
    lap?.("economy");
    if (this.tuning.chatter) {
      this.rideHint();
      this.chatter.update(this, dt);
    }
    lap?.("chatter");
    this.profile?.end();
  }

  /** Each POI follows a fixed circle or ellipse around its parent, or the system's center. */
  private movePois(dt: number): void {
    for (const { spec, poi } of this.extraFields) this.movePlace(poi, spec, dt);
    for (const area of this.spawnAreas.values()) if (area.poi.orbits) this.moveOnRails(area.poi, area.poi.orbits);
    if (this.pirateBase && this.pirateSpec) this.moveBody(this.pirateBase, this.pirateSpec, dt);
    for (const { spec, body } of this.bases) this.moveBody(body, spec, dt);
  }

  /**
   * Where a POI's centre will be at a given time on the clock (see `now`). Lets a pilot aim
   * at where a place will be on arrival.
   */
  poiAt(poi: Poi, time: number): { x: number; y: number } {
    if (!poi.orbits) return { x: poi.x, y: poi.y };
    const { x, y } = orbitsAt(poi.orbits, time);
    // A body stands at its offset from the place its rails carry.
    const offset = "offset" in poi ? (poi as FrameBody).offset : null;
    return offset ? { x: x + offset.x, y: y + offset.y } : { x, y };
  }

  /**
   * Takes a layout changed from outside the game: what's given replaces what was, and what's
   * left out stays. Everything comes along: what's at a station or the pirate base moves with
   * that, and the rest of the scene with the field it's in, so nobody is left behind in empty
   * space. `pirates` null takes the pirate base away.
   */
  applyLayout(fields?: FieldSpec[], stationSpecs?: StationSpec[], pirates?: PirateBaseSpec | null): void {
    const { pirateBase } = this;
    // What's at a station goes where that station goes, every base's included.
    const stations = [...this.docks, ...(pirateBase ? [pirateBase] : [])];
    const before = new Map(this.pois.map((poi) => [poi, { x: poi.x, y: poi.y }]));
    // Each body goes with the field it was in, by the fields as they were.
    const fieldsBefore = this.rockFields();
    const added: ExtraField[] = [];
    if (fields) {
      const kept = new Map(this.extraFields.map((extra) => [extra.spec.id, extra]));
      const next = fields.map((spec) => {
        const old = kept.get(spec.id);
        const extra = old ?? { spec, poi: this.makePoi("field", spec.radius, (spec.spinPhase ?? 0) + orbitRate(spec.rotationPeriod) * this.clock), inflowTimer: 1 };
        extra.spec = spec;
        this.fitExtraField(extra);
        if (!old) added.push(extra);
        return extra;
      });
      // A field that's gone takes its rocks with it.
      const gone = this.extraFields.filter((extra) => !next.includes(extra));
      if (gone.length > 0) {
        this.rocks = this.rocks.filter((rock) => !gone.some(({ poi, spec }) => Math.hypot(rock.x - poi.x, rock.y - poi.y) < spec.radius * 1.5));
      }
      this.extraFields = next;
      const ids = new Set(next.map((extra) => extra.spec.id));
      for (const id of this.sleeping.keys()) if (!ids.has(id)) this.sleeping.delete(id);
    }
    if (stationSpecs) {
      // A world needs somewhere to dock, sell, and be rebuilt.
      if (stationSpecs.length === 0) throw new Error("This layout has no station. A game needs at least one, to dock at, sell to and be rebuilt at.");
      const kept = new Map(this.bases.map((base) => [base.id, base]));
      this.bases = stationSpecs.map((spec) => {
        let base = kept.get(spec.id);
        if (!base) {
          base = this.makeBase(spec.id, spec, this.makeBody("station", spec.frame ?? STATION_FRAME, STATION_REACH, (spec.spinPhase ?? 0) + orbitRate(spec.rotationPeriod) * this.clock));
          this.fitBase(base);
          // A new base comes with its defenders. One from a save has them in the save already.
          if (!this.takeSaved(base)) this.addDefenders(base);
        }
        base.spec = spec;
        this.fitBase(base);
        return base;
      });
      // A base that's gone takes its projects with it.
      const ids = new Set(this.bases.map((base) => base.id));
      this.deposits = this.deposits.filter((deposit) => ids.has(deposit.base));
      this.batteries = this.batteries.filter((battery) => ids.has(battery.base));
    }
    if (pirates !== undefined) {
      this.pirateSpec = pirates;
      if (!pirates || this.tuning.pirates <= 0) this.pirateBase = null;
      else if (this.pirateBase) this.fitPirateBase(this.pirateBase, pirates);
      else this.placePirateBase();
    }

    const moved = (poi: Poi) => {
      const was = before.get(poi);
      // Gone, or new: nothing to follow.
      const removed =
        poi.orbits !== undefined &&
        !this.extraFields.some((extra) => extra.poi === poi) &&
        !this.bases.some((base) => base.body === poi) &&
        poi !== this.pirateBase;
      if (!was || removed) return { x: 0, y: 0 };
      return { x: poi.x - was.x, y: poi.y - was.y };
    };
    const shift = (thing: { x: number; y: number; px: number; py: number }, by: { x: number; y: number }) => {
      thing.x += by.x;
      thing.y += by.y;
      thing.px += by.x;
      thing.py += by.y;
    };
    const bodies = [
      this.ship,
      ...this.pilots.map((pilot) => pilot.ship),
      ...this.rocks,
      ...this.ores,
      ...this.shots,
      ...(this.clickPilot.spot ? [this.clickPilot.spot] : []),
    ];
    for (const body of bodies) {
      const at = stations.find((poi) => {
        const was = before.get(poi)!;
        return Math.hypot(body.x - was.x, body.y - was.y) < poi.reach + LAYOUT_NEIGHBOURHOOD;
      });
      if (at) shift(body, moved(at));
      else if (fieldsBefore.length > 0) shift(body, moved(fieldsBefore[this.fieldAtBefore(fieldsBefore, before, body)].poi));
    }
    if (this.blackMarket) shift(this.blackMarket, moved(pirateBase ?? this.field));
    // These follow their POIs, and a jump in one of them would carry whatever is inside it.
    this.moveDeposits();
    for (const deposit of this.deposits) {
      deposit.px = deposit.x;
      deposit.py = deposit.y;
    }
    this.moveGuards();
    for (const extra of added) this.layExtraField(extra);
  }

  /** Which field a body was in, by where the fields were before a layout moved them. */
  private fieldAtBefore(fields: { poi: Poi; radius: number }[], before: Map<Poi, { x: number; y: number }>, body: { x: number; y: number }): number {
    if (fields.length === 1) return 0;
    let best = 0;
    let bestDistance = Infinity;
    fields.forEach(({ poi, radius }, i) => {
      const was = before.get(poi) ?? poi;
      const distance = Math.hypot(body.x - was.x, body.y - was.y) - radius;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    });
    return best;
  }

  private get pois(): Poi[] {
    const { pirateBase } = this;
    return [...this.extraFields.map((extra) => extra.poi), ...this.docks, ...(pirateBase ? [pirateBase] : [])];
  }

  /** Distance from a POI's edge, as of the last tick. Negative inside it. */
  private edgeDistance(poi: Poi, x: number, y: number): number {
    return Math.hypot(x - poi.px, y - poi.py) - poi.reach;
  }

  /** Nearest by distance from each POI's edge, so a large field claims more space. */
  nearestPoi(x: number, y: number): Poi {
    let nearest = this.field;
    let best = Infinity;
    for (const poi of this.pois) {
      const distance = this.edgeDistance(poi, x, y);
      if (distance < best) {
        best = distance;
        nearest = poi;
      }
    }
    return nearest;
  }

  /**
   * How much each POI carries a body at a spot, from 0 to 1, in the same order as `pois`.
   * Within the full range of a POI's edge, the nearest POI carries it all. Further out,
   * each POI's share falls off linearly to nothing at the outer range, and the shares mix.
   * Shares that add up to more than 1 are scaled down to 1 in total.
   */
  carryShares(x: number, y: number): number[] {
    const { pois } = this;
    const ranges = pois.map((poi) => this.carryRange(poi));
    const distances = pois.map((poi) => this.edgeDistance(poi, x, y));
    const nearest = distances.indexOf(Math.min(...distances));
    if (distances[nearest] <= ranges[nearest].full) return pois.map((_, i) => (i === nearest ? 1 : 0));
    const shares = distances.map((distance, i) => {
      const { full, none } = ranges[i];
      return none === Infinity ? 1 : Math.max(0, Math.min(1, (none - distance) / (none - full)));
    });
    const total = shares.reduce((sum, share) => sum + share, 0);
    return total > 1 ? shares.map((share) => share / total) : shares;
  }

  /** How far from its edge a POI carries things fully, and where it stops carrying at all. */
  carryRange(poi: Poi): { full: number; none: number } {
    return poi.carry;
  }

  /**
   * Moves everything with the POIs near it, by their shares. Velocities stay relative to
   * what carries them, so crossing from one POI's zone to another keeps relative speed.
   */
  private carryBodies(dt: number): void {
    this.carriers = this.carriersNow();
    if (!this.ship.riding) this.carryShip(this.ship);
    for (const pilot of this.pilots) this.carryShip(pilot.ship);
    for (const pilot of this.bayDrones) this.carryShip(pilot.ship);
    for (const rock of this.rocks) {
      const { turn } = this.carry(rock);
      rock.prevAngle = rock.angle;
      rock.angle += turn;
    }
    for (const ore of this.ores) this.carry(ore);
    for (const block of this.blocks) {
      if (block.held) continue;
      const { turn } = this.carry(block);
      block.prevAngle = block.angle;
      block.angle += turn;
    }
    for (const loot of this.loot) this.carry(loot);
    for (const shot of this.shots) this.carry(shot);
    // An order's destination moves like any loose body at its spot.
    const spot = this.clickPilot.spot;
    if (spot) {
      this.carry(spot);
      spot.x += spot.vx * dt;
      spot.y += spot.vy * dt;
    }
  }

  private carryShip(ship: Ship): void {
    const { poi, share, turn } = this.carry(ship);
    // The carry is all the ship moved so far this tick: its own speed comes after.
    ship.prevCarriedX = ship.carriedX;
    ship.prevCarriedY = ship.carriedY;
    ship.carriedX += ship.x - ship.px;
    ship.carriedY += ship.y - ship.py;
    ship.frame = poi;
    ship.frameShare = share;
    ship.carriedTurn = turn;
    ship.prevAngle = ship.angle;
    ship.angle += turn;
  }

  /** Every POI's carry this tick, worked out once for all the bodies `carry` moves. */
  private carriersNow(): Carriers {
    // A sleeping field carries nothing: its rocks are kept with it, and nobody is near it.
    const asleep = new Set(this.extraFields.filter((extra) => this.sleeping.has(extra.spec.id)).map((extra) => extra.poi));
    const pois = this.pois.filter((poi) => !asleep.has(poi));
    const count = pois.length;
    const carriers: Carriers = {
      pois,
      deposits: this.deposits.some((deposit) => isBuilt(deposit.build)),
      full: new Float64Array(count),
      none: new Float64Array(count),
      cos: new Float64Array(count),
      sin: new Float64Array(count),
      distances: new Float64Array(count),
      shares: new Float64Array(count),
    };
    for (let i = 0; i < count; i++) {
      const range = this.carryRange(pois[i]);
      carriers.full[i] = range.full;
      carriers.none[i] = range.none;
      carriers.cos[i] = Math.cos(pois[i].turn);
      carriers.sin[i] = Math.sin(pois[i].turn);
    }
    return carriers;
  }

  /**
   * Carries a body and says what carried it most, by how much, and how far it turned.
   * The same sums as `carryShares` and `nearestPoi`, in one pass with nothing made per body.
   */
  private carry(body: Body): { poi: Poi | Deposit; share: number; turn: number } {
    const carriers = this.carriers ?? (this.carriers = this.carriersNow());
    // Inside an open deposit's ring, it carries everything by itself. It doesn't turn.
    const deposit = carriers.deposits ? this.depositAt(body) : null;
    if (deposit) {
      body.px = body.x;
      body.py = body.y;
      body.x += deposit.x - deposit.px;
      body.y += deposit.y - deposit.py;
      return { poi: deposit, share: 1, turn: 0 };
    }
    const { pois, full, none, cos, sin, distances, shares } = carriers;
    const count = pois.length;
    let nearest = 0;
    for (let i = 0; i < count; i++) {
      distances[i] = this.edgeDistance(pois[i], body.x, body.y);
      if (distances[i] < distances[nearest]) nearest = i;
    }
    if (distances[nearest] <= full[nearest]) {
      shares.fill(0);
      shares[nearest] = 1;
    } else {
      let total = 0;
      for (let i = 0; i < count; i++) {
        shares[i] = none[i] === Infinity ? 1 : Math.max(0, Math.min(1, (none[i] - distances[i]) / (none[i] - full[i])));
        total += shares[i];
      }
      if (total > 1) for (let i = 0; i < count; i++) shares[i] /= total;
    }
    let moveX = 0;
    let moveY = 0;
    let turn = 0;
    let poi = pois[nearest];
    let share = 0;
    for (let i = 0; i < count; i++) {
      const weight = shares[i];
      if (weight === 0) continue;
      const carrier = pois[i];
      const dx = body.x - carrier.px;
      const dy = body.y - carrier.py;
      moveX += weight * (carrier.x + dx * cos[i] - dy * sin[i] - body.x);
      moveY += weight * (carrier.y + dx * sin[i] + dy * cos[i] - body.y);
      turn += weight * carrier.turn;
      if (weight > share) {
        share = weight;
        poi = carrier;
      }
    }
    body.px = body.x;
    body.py = body.y;
    body.x += moveX;
    body.y += moveY;
    if (turn !== 0) {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const { vx, vy } = body;
      body.vx = vx * c - vy * s;
      body.vy = vx * s + vy * c;
    }
    return { poi, share, turn };
  }

  /**
   * Where a target's marker should lead, how far until it enters a view of the given half size
   * in world units, and how fast that distance is closing. Null when what it names is gone.
   * Closing speed comes from real positions, so it includes all carrying by POIs.
   */
  readTarget(target: Target, viewHalfWidth: number, viewHalfHeight: number): PoiReading | null {
    const now = this.outlineOf(target, false);
    const before = this.outlineOf(target, true);
    if (!now || !before) return null;
    const { ship } = this;
    const gap = this.gapToView(now, ship.x, ship.y, viewHalfWidth, viewHalfHeight);
    const previousGap = this.gapToView(before, ship.px, ship.py, viewHalfWidth, viewHalfHeight);
    // A station's arrow points at its way in, not at its middle.
    const lead = now.box && target.poi ? this.dockPoint(false, target.poi, ship) : now;
    return {
      dx: lead.x - ship.x,
      dy: lead.y - ship.y,
      distance: Math.max(0, gap),
      closing: (previousGap - gap) / TICK,
    };
  }

  /**
   * What a target looks like, now or on the tick before. A field is a circle its reach across, a
   * deposit its ring, a body its radius, a point nothing at all, and a station the box of its
   * solid part and its dock zone, if it has one. Null when what it names is no longer in the world.
   */
  private outlineOf(target: Target, previous: boolean): Outline | null {
    const { poi, deposit, body, point } = target;
    if (point) return { x: point.x, y: point.y, radius: 0, rotation: 0 };
    if (deposit) {
      if (!this.deposits.includes(deposit)) return null;
      return { x: previous ? deposit.px : deposit.x, y: previous ? deposit.py : deposit.y, radius: DEPOSIT_REACH, rotation: 0 };
    }
    if (body) {
      if (!this.bodies.includes(body)) return null;
      const at = bodyAt(body, previous ? this.clock - TICK : this.clock);
      return { x: at.x, y: at.y, radius: body.radius, rotation: 0 };
    }
    if (!poi || !this.allPois().includes(poi)) return null;
    // A station's box is its solid part and its dock zone together, along its own x axis.
    const dock = this.baseOf(poi) ? (zoneOf(poi)?.x ?? 0) : null;
    const half = dock !== null ? stationHalves((poi as FrameBody).frame) : null;
    const box = dock !== null && half ? { center: dock / 2, halfLength: half.x + dock / 2, halfWidth: half.y } : undefined;
    return {
      x: previous ? poi.px : poi.x,
      y: previous ? poi.py : poi.y,
      radius: box ? 0 : poi.reach,
      rotation: previous ? poi.prevRotation : poi.rotation,
      box,
    };
  }

  /** How far an outline is outside the view, from where the ship is looking now or a tick ago. */
  private gapToView(outline: Outline, shipX: number, shipY: number, viewHalfWidth: number, viewHalfHeight: number): number {
    const { ship, tuning } = this;
    const cos = Math.cos(outline.rotation);
    const sin = Math.sin(outline.rotation);
    const box = outline.box;
    const centerX = box ? outline.x + cos * box.center : outline.x;
    const centerY = box ? outline.y + sin * box.center : outline.y;
    const extentX = box ? Math.abs(cos) * box.halfLength + Math.abs(sin) * box.halfWidth : 0;
    const extentY = box ? Math.abs(sin) * box.halfLength + Math.abs(cos) * box.halfWidth : 0;
    const viewX = shipX + ship.vx * tuning.lookahead;
    const viewY = shipY + ship.vy * tuning.lookahead;
    const outX = Math.max(0, Math.abs(centerX - viewX) - viewHalfWidth - extentX);
    const outY = Math.max(0, Math.abs(centerY - viewY) - viewHalfHeight - extentY);
    return Math.hypot(outX, outY) - outline.radius;
  }

  /**
   * At most two arrows, for what the player has pointed at. Before a slot is aimed by hand it is
   * the tutorial pair: the nearest field and the nearest dock, worked out afresh so they move with
   * the ship. Aiming one slot by hand leaves the other where it was, and a slot that's been
   * cleared has no arrow at all. Nothing already on screen is pointed at, and a destination in
   * front hides a home pinned to the same place.
   */
  pointers(viewHalfWidth: number, viewHalfHeight: number): Pointer[] {
    const { ship } = this;
    const pointers: Pointer[] = [];
    // Only the big places anyone knows about, and only once they're close. Manual arrows aren't
    // held to that: a destination twenty minutes out is exactly when the arrow is wanted. The
    // reach is two screens at the default zoom, so zooming in doesn't take a tutorial arrow away.
    const reach = (viewHalfWidth * this.tuning.zoom / DEFAULTS.zoom) * 2 * POINTER_SCREENS;
    const add = (slot: Pointer["slot"], target: Target, label: string, manual: boolean): void => {
      const reading = this.readTarget(target, viewHalfWidth, viewHalfHeight);
      if (!reading || reading.distance <= 0 || (reading.distance >= reach && !manual)) return;
      pointers.push({ slot, label, name: this.nameOf(target), reading });
    };
    // The nearest field and station, so there's always somewhere to mine and to sell.
    const destination: Target | null = this.destinationManual ? ship.destination : { poi: this.miningFieldAt(ship.x, ship.y).poi };
    const home: Target | null = this.homeManual ? this.homeTarget() : { poi: this.nearestDock(ship.x, ship.y) };
    if (destination) add("destination", destination, this.kindOf(destination), this.destinationManual);
    if (home && !sameTarget(home, destination)) add("home", home, "home", this.homeManual);
    return pointers;
  }

  /** The base the player has pinned as home, or null. A base that's gone leaves no arrow. */
  private homeTarget(): Target | null {
    const base = this.bases.find((each) => each.id === this.ship.home);
    return base ? { poi: base.body } : null;
  }

  /** What a target is, in the words the game uses for it: a destination arrow's label. */
  kindOf(target: Target): string {
    if (target.point) return "space";
    if (target.deposit) return "deposit";
    if (target.body) return target.body.kind;
    return target.poi ? target.poi.name : "space";
  }

  /** What a target is called, for the tooltip of an arrow pointing at it. Null: a spot in space. */
  nameOf(target: Target): string | null {
    if (target.point) return null;
    if (target.deposit) return "Deposit";
    if (target.body) return target.body.name;
    return target.poi ? this.placeName(target.poi) : null;
  }

  /**
   * What a station's tooltip says in flight: its name, its credits, when its hauler comes, what
   * it would pay for the ore in your hold, and its room. `full` puts a red cross before the name:
   * the store has no room or credits for your ore, or, with an empty hold, for one plain ore. With
   * `dev`, its carry and the floors it sets too (`docs/starter-system-plan.md`, step 2).
   */
  stationTip(base: Base, ship: Ship = this.ship, dev = false): { text: string; full: boolean } {
    const sale = this.oreSale(base, ship);
    const eta = this.haulerEta(base);
    const credits = sale.credits.toLocaleString("en-US");
    const hauler = eta === null ? "none coming" : eta <= 0 ? "at the berth" : `in ${clockText(eta)}`;
    const hold =
      sale.total === 0
        ? "Your hold: empty"
        : sale.sold === 0
          ? this.storageFree(base) >= volumeOf(PLAIN_ORE)
            ? `Can't pay for your ${sale.total} ore`
            : `No room for your ${sale.total} ore`
          : sale.sold < sale.total
            ? `pays ${credits} for ${sale.sold} of ${sale.total} ore`
            : `pays ${credits} for ${sale.sold} ore`;
    const refusal = this.oreRefusal(base);
    const lines = [
      `${sale.takes ? "" : `${FULL_CROSS} `}${this.placeName(base.body)}`,
      ...(refusal ? [`Not buying ore: ${refusal}`] : []),
      `Credits: ${base.account.credits.toLocaleString("en-US")}`,
      `Hauler: ${hauler}`,
      hold,
      `Room: ${shown(this.storageFree(base))} free of ${shown(this.storageOf(base))}`,
    ];
    // A whole rock in its refinery: what's left of it, what each ore pays, and whether there's room.
    if (base.refining) {
      const left = `${base.refining.left} ore at ${this.price(SHIP, this.at(base), PLAIN_ORE)} each`;
      lines.push(this.storageFree(base) < volumeOf(PLAIN_ORE) ? `Refinery: ${left}, no room` : `Refinery: ${left}`);
    }
    lines.push(...this.growthLines(base), ...this.frameLines(base));
    if (dev) lines.push(this.carryText(base));
    return { text: lines.join("\n"), full: !sale.takes };
  }

  /** A station's carry and the floors it sets, in words, for the dev tooltip and the Flow page: "Carry 1.1 · ore floor 8.9 · fuel at least 6.1". */
  carryText(base: Base): string {
    if (this.isHole(base)) return "A hole: trades at worth";
    const carry = this.carryOf(base);
    if (carry === null) return "Carry: no hauled lane to a hole, so no floors";
    const one = (value: number) => (Math.round(value * 10) / 10).toString();
    const floor = this.priceBounds(base, PLAIN_ORE).buyFloor ?? 0;
    return `Carry ${one(carry)} · ore floor ${one(floor)} · fuel at least ${one(this.priceBounds(base, FUEL).sellFloor ?? 0)}`;
  }

  /** What a place is called, as the chart and the arrows' tooltips show it. */
  placeName(poi: Poi): string {
    if (poi === this.pirateBase) return "Pirate base";
    const base = this.baseOf(poi);
    if (base) return base.spec.name || "Station";
    const extra = this.extraFields.find((each) => each.poi === poi);
    if (extra) return extra.spec.name || "Field";
    return poi.name;
  }

  /** Whether the destination is this thing. */
  holdsDestination(target: Target | null): boolean {
    return sameTarget(this.ship.destination, target);
  }

  /**
   * Points the destination at something, or at nothing. Either way the tutorial destination is
   * gone: the player aims that slot now.
   */
  setDestination(target: Target | null): void {
    this.ship.destination = target;
    this.destinationManual = true;
  }

  /** Points the destination at a target, or clears it when it already holds it. */
  toggleDestination(target: Target): void {
    this.setDestination(this.holdsDestination(target) ? null : target);
  }

  /** Pins a base as home, or clears it when it's already home. Either way the home slot is the player's now. */
  toggleHome(baseId: string): void {
    this.ship.home = this.ship.home === baseId ? null : baseId;
    this.homeManual = true;
  }

  /** Direction to another ship, how far until it comes into view, and how fast that's closing. */
  readShip(other: Ship, viewHalfWidth: number, viewHalfHeight: number): PoiReading {
    const { ship, tuning } = this;
    const gapToView = (fromX: number, fromY: number, x: number, y: number) =>
      Math.hypot(
        Math.max(0, Math.abs(x - fromX - ship.vx * tuning.lookahead) - viewHalfWidth),
        Math.max(0, Math.abs(y - fromY - ship.vy * tuning.lookahead) - viewHalfHeight),
      );
    const gap = gapToView(ship.x, ship.y, other.x, other.y);
    return {
      dx: other.x - ship.x,
      dy: other.y - ship.y,
      distance: gap,
      closing: (gapToView(ship.px, ship.py, other.px, other.py) - gap) / TICK,
    };
  }

  /** Converts a world position's offset from the station into the station's own axes. */
  private toStationAxes(dx: number, dy: number, station: Poi): { x: number; y: number } {
    const cos = Math.cos(station.rotation);
    const sin = Math.sin(station.rotation);
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
  }

  private fromStationAxes(x: number, y: number, station: Poi): { x: number; y: number } {
    const cos = Math.cos(station.rotation);
    const sin = Math.sin(station.rotation);
    return { x: x * cos - y * sin, y: x * sin + y * cos };
  }

  /** The station whose dock a ship is in, or null: clamped on one of its pads or at a berth, or else in a dock zone. */
  dockedAt(ship: Ship = this.ship): Poi | null {
    const dock = this.rawDockedAt(ship);
    // Drones out hold the docking until they're home (`docs/drone-bay-plan.md`): the dock waits for them.
    if (dock && this.bayDrones.length > 0 && this.dronesAway(ship)) return null;
    return dock;
  }

  /** The dock a ship is in, drones or no drones. */
  private rawDockedAt(ship: Ship): Poi | null {
    if (ship.dock?.stage === "clamped" || ship.dock?.stage === "stay") {
      const base = this.dockBase(ship);
      if (base) return base.body;
    }
    for (const { body } of this.bases) {
      const zone = zoneOf(body);
      if (!zone) continue;
      const at = onBody(body, zone);
      if (Math.hypot(ship.x - at.x, ship.y - at.y) >= zone.size) continue;
      // Where a ship has a pad or a berth to go to, the zone isn't its dock.
      if (this.dockKind(ship, body) !== null || !this.dockOpenTo(body, ship)) continue;
      return body;
    }
    return null;
  }

  /** The body a grounded station stands on (`StationSpec.ground`), or null for one that orbits. */
  groundOf(base: Base): SolidBody | null {
    const name = base.spec.ground;
    return name === undefined ? null : (this.bodies.find((body) => body.name === name) ?? null);
  }

  /**
   * The line a lane hauler flies down to a grounded station on, and back up (`docs/landing-plan.md`):
   * straight up from the body's centre through its dock. `top` is where it starts, just outside
   * the body's keep-out circle, so the route planner can take it there and from there; `up` the
   * way out. The body doesn't spin, so `up` holds still while the body moves. Null for a station
   * that orbits.
   */
  siteColumn(base: Base, time = this.clock): { body: SolidBody; up: { x: number; y: number }; top: { x: number; y: number }; height: number } | null {
    const body = this.groundOf(base);
    if (!body) return null;
    const now = bodyAt(body, this.clock);
    const dock = this.dockPoint(false, base.body);
    const length = Math.hypot(dock.x - now.x, dock.y - now.y) || 1;
    const up = { x: (dock.x - now.x) / length, y: (dock.y - now.y) / length };
    const at = time === this.clock ? now : bodyAt(body, time);
    const height = keepOutRadius(body) * SITE_TOP_SHARE;
    return { body, up, top: { x: at.x + up.x * height, y: at.y + up.y * height }, height };
  }

  /**
   * The body whose pull a ship is in, or null. A lane hauler leaving a landing site climbs out of
   * it nose up before it sets off; the route planner takes it on from there.
   */
  climbingOut(ship: Ship): SolidBody | null {
    for (const body of this.bodies) {
      if (body.pullAccel <= 0) continue;
      const at = bodyAt(body, this.clock);
      if (Math.hypot(ship.x - at.x, ship.y - at.y) < body.pullStart) return body;
    }
    return null;
  }

  /**
   * Whether a ship may dock at a station: anyone, unless its dock is for lane haulers only
   * (`docs/landing-plan.md`), when only a lane hauler bound for it may. To anyone else a landing
   * site's dock isn't there: it's ground and a slab to bump.
   */
  dockOpenTo(station: Poi, ship: Ship): boolean {
    if (zoneOf(station)?.for !== "lane haulers") return true;
    const hauler = this.laneHaulerOf(ship);
    return hauler !== null && hauler.bound === this.baseOf(station)?.id;
  }

  /** Whether a station's dock is for everyone: somewhere a ship can call home, be sent to or be rebuilt at. */
  private openDock(station: Poi): boolean {
    return zoneOf(station)?.for === undefined;
  }

  /** A station's interior at the tuning's cell size, or null (`interiorOf`). */
  interiorOf(station: Poi): StationInterior | null {
    return interiorOf(station, this.tuning.interiorCell);
  }

  /**
   * Who flies inside a station, its walls round it: the player, and an AI ship on its way in or out
   * by hand. To everyone else a station is its outline (`docs/docking-plan.md`, step 4).
   */
  private fliesInside(ship: Ship): boolean {
    return ship === this.ship || !!ship.dock?.hand;
  }

  /**
   * How a ship docks at a station: on one of its interior's pads, at one of its berths, or neither
   * (null), when only a dock zone would do. A hull whose file says `berth` takes a berth where there
   * is one and a pad otherwise; the rest the other way round.
   */
  dockKind(ship: Ship, station: Poi): ShipDock["kind"] | null {
    const berth = berthsOf(station).length > 0;
    const pad = (this.interiorOf(station)?.spots.pads.length ?? 0) > 0;
    if (hullInfo(ship.model).docks === "berth") return berth ? "berth" : pad ? "pad" : null;
    return pad ? "pad" : berth ? "berth" : null;
  }

  /** A station's pads or berths, in its own axes. */
  private dockSpots(station: Poi, kind: ShipDock["kind"]): Point[] {
    return kind === "berth" ? berthsOf(station) : (this.interiorOf(station)?.spots.pads ?? []);
  }

  /**
   * The way in to a station's pads, or to a berth, in its own axes: where its beam's route begins
   * (a mouth, or just off a berth), which way is out, and the spot off it a ship comes to first.
   */
  private dockWay(station: Poi, kind: ShipDock["kind"], index: number): { x: number; y: number; dx: number; dy: number; approach: Point } | null {
    if (kind === "pad") {
      const interior = this.interiorOf(station);
      return interior && { ...interior.spots.mouth, approach: interior.approach };
    }
    const berths = berthsOf(station);
    const berth = berths[Math.max(0, index)] ?? berths[0];
    if (!berth) return null;
    const at = (out: number) => ({ x: berth.x + berth.dx * out, y: berth.y + berth.dy * out });
    return { ...at(BERTH_ENTRY), dx: berth.dx, dy: berth.dy, approach: at(BERTH_APPROACH) };
  }

  /**
   * A ship's place in line at its station, from 1: how many wait for the same kind of place, by when
   * they claimed. 0 when it isn't in line. Nothing keeps the line: it is the claims, so a loaded game
   * has the same one.
   */
  linePlace(ship: Ship = this.ship): number {
    const own = ship.dock;
    if (!own || !this.inLine(ship)) return 0;
    let place = 1;
    let passed = false;
    for (const other of this.dockingShips()) {
      if (other === ship) {
        passed = true;
        continue;
      }
      const dock = other.dock;
      if (!dock || dock.base !== own.base || dock.kind !== own.kind || !this.inLine(other)) continue;
      const before = dock.since ?? 0;
      const mine = own.since ?? 0;
      if (before < mine || (before === mine && !passed)) place++;
    }
    return place;
  }

  /** Every ship that can hold a pad, a berth or a place in line: the player, and the AI ships flown now. */
  private dockingShips(): Ship[] {
    return [this.ship, ...this.pilots.map((pilot) => pilot.ship)];
  }

  /** Whether a ship has claimed and waits for a pad or berth to free up. */
  private inLine(ship: Ship): boolean {
    return ship.dock?.stage === "claimed" && ship.dock.index < 0 && !ship.dock.out;
  }

  /** Whether other ships wait in line for the kind of place this ship holds. */
  private othersInLine(ship: Ship): boolean {
    const own = ship.dock;
    return !!own && this.dockingShips().some((other) => other !== ship && other.dock?.base === own.base && other.dock.kind === own.kind && this.inLine(other));
  }

  /** For the dev panel ("Can dock by hand"): the player's ship counts as having the thrusters for it. Not saved. */
  devHandDock = false;

  /** For the dev panel ("Pads full"): no pad or berth is given out, so everyone coming to dock lines up. Not saved. */
  devPadsFull = false;

  /**
   * Whether a ship can fly into a station by hand: a reverse and both strafe thrusters fitted,
   * working and undamaged. A ship without them is always beamed in.
   */
  canDockByHand(ship: Ship = this.ship): boolean {
    if (ship === this.ship && this.devHandDock) return true;
    const roles = new Set<string>();
    for (const mount of hullMounts(ship.model)) {
      const module = ship.fit[mount.id];
      if (mount.role && works(module) && !damaged(module) && partOf(module.part).kind === "thruster") roles.add(mount.role);
    }
    return roles.has("thrusterReverse") && roles.has("thrusterStrafeLeft") && roles.has("thrusterStrafeRight");
  }

  /** The ship's Docking tweak: ask at each pad, always beamed, or always by hand. */
  dockingMode(ship: Ship = this.ship): "ask" | "auto" | "hand" {
    const pick = pickOf(ship.tweaks, CARGO_TWEAKS, "docking");
    return pick === "auto" || pick === "hand" ? pick : "ask";
  }

  /**
   * Whether the beam takes this ship in: never one flying by hand (it chose to, or thrust off its
   * pad and is on its way out), else one that can't dock by hand always, else as its tweak or its
   * answer says. An AI ship's answer is its pilot's: the tweak is the player's own.
   */
  private beamsIn(ship: Ship): boolean {
    if (ship.dock?.out || ship.dock?.choice === "hand") return false;
    if (!this.canDockByHand(ship)) return true;
    const mode = ship === this.ship ? this.dockingMode(ship) : "ask";
    return mode === "auto" || (mode === "ask" && ship.dock?.choice === "auto");
  }

  /** Whether the Ask prompt is waiting on the player: a pad claimed, the thrusters for both ways, and no answer yet. */
  dockAsking(ship: Ship = this.ship): boolean {
    const { dock } = ship;
    return dock?.stage === "claimed" && dock.index >= 0 && !dock.out && !dock.choice && this.dockingMode(ship) === "ask" && this.canDockByHand(ship);
  }

  /** The Ask prompt's answer: beamed in for the fee, or flying in by hand. */
  chooseDocking(choice: "auto" | "hand", ship: Ship = this.ship): void {
    if (ship.dock?.stage === "claimed") ship.dock.choice = choice;
  }

  /** Whether a ship's purse holds a fee this many times over: what its pilot weighs before paying for the beam or the tube. */
  purseOver(ship: Ship, fee: number, times: number): boolean {
    return this.accountOf(ship).credits >= fee * times;
  }

  /** The way a ship lies at the berth it's docking at, in the world, or null at a pad. */
  berthHeading(ship: Ship): number | null {
    const { dock } = ship;
    const station = this.dockBase(ship)?.body;
    const berth = dock?.kind === "berth" && station ? (berthsOf(station)[Math.max(0, dock.index)] ?? null) : null;
    return berth && station!.rotation + berth.heading;
  }

  /** The base a ship's pad, berth or place in line is at, or null. */
  dockBase(ship: Ship): Base | null {
    const id = ship.dock?.base;
    return id === undefined ? null : (this.bases.find((base) => base.id === id) ?? null);
  }

  /** Whether a point in a station's axes is inside its outline, or nearer it than `margin`. */
  private insideOutline(station: Poi, local: { x: number; y: number }, margin = 0): boolean {
    const { outline, reach } = stationOutline((station as FrameBody).frame);
    if (Math.hypot(local.x, local.y) >= reach + margin) return false;
    return nearOutline(outline, local.x, local.y, margin);
  }

  /** The station with an interior whose outline a ship flying inside is in, or null: there it's safe and the interior's drag holds it. */
  insideStation(ship: Ship): Poi | null {
    if (!this.fliesInside(ship)) return null;
    for (const base of this.bases) {
      if (!this.interiorOf(base.body)) continue;
      if (this.insideOutline(base.body, this.toStationAxes(ship.x - base.body.x, ship.y - base.body.y, base.body))) return base.body;
    }
    return null;
  }

  /** The station whose roof a ship is under, or null: on its pad, on its beam, or flying through it. Never one at a berth, which is outside. */
  underRoof(ship: Ship): Poi | null {
    const base = this.dockBase(ship);
    if (!base || !ship.dock || ship.dock.kind === "berth" || ship.dock.stage === "stay" || (ship.dock.stage === "claimed" && !ship.dock.hand)) return null;
    return this.insideOutline(base.body, this.toStationAxes(ship.x - base.body.x, ship.y - base.body.y, base.body)) ? base.body : null;
  }

  /** The first pad or berth of a base no ship has, or -1. */
  private freeSpot(base: Base, kind: ShipDock["kind"]): number {
    const taken = new Set<number>();
    for (const ship of this.dockingShips()) if (ship.dock?.base === base.id && ship.dock.kind === kind) taken.add(ship.dock.index);
    const spots = this.dockSpots(base.body, kind);
    for (let index = 0; index < spots.length; index++) if (!taken.has(index)) return index;
    return -1;
  }

  /** Pays a docking fee to the base if the ship can; a ship that can't goes free. */
  private payDockFee(ship: Ship, base: Base, fee: number): void {
    const account = this.accountOf(ship);
    if (fee > 0 && account.credits >= fee) this.chargeCredits(account, fee, base);
  }

  /**
   * A ship's docking this tick, before it moves (`docs/docking-plan.md`): a pad or berth claimed
   * near its way in, or a place in line, and lost far from it; the beam catching a ship it takes; a
   * hand landing clamping on its own place; and what lets go of a clamp or the beam: the player's
   * thrust, or an AI pilot that no longer asks for this dock (`Ship.dockFor`).
   */
  private dockStep(ship: Ship, dt: number): void {
    const player = ship === this.ship;
    // Every other ship, most of the time: not docking, and not near it.
    if (!player && !ship.dock && ship.dockFor === null) return;
    const { tuning } = this;
    let base = this.dockBase(ship);
    if (ship.dock && (!base || !this.dockHolds(ship.dock, base))) ship.dock = null;
    if (!ship.dock) {
      // A fresh claim goes on to the beam and the landing on the same tick.
      this.claimDock(ship);
      base = this.dockBase(ship);
    }
    if (!ship.dock || !base) return;
    const dock = ship.dock;
    const station = base.body;
    if (!player) dock.unasked = ship.dockFor === dock.base ? 0 : (dock.unasked ?? 0) + dt;
    const gone = (dock.unasked ?? 0) > DOCK_UNASKED;
    const thrusting = ship.controls.thrust !== 0 || ship.controls.strafe !== 0;
    if (dock.hand) {
      this.handStep(ship, base, dt);
      return;
    }
    if (dock.stage === "clamped") {
      // Any ship of the player's lets go of its pad for free with any thrust or turn (a click to move
      // turns first) and flies out by hand, the beam leaving it be on the way out.
      if (!player) this.leaveStep(ship, gone, dt);
      else if (thrusting || ship.controls.turn !== 0) this.liftOff(ship);
      return;
    }
    if (dock.stage !== "claimed") {
      // Only a ship with the thrusters takes over from the beam, with thrust, and without a refund.
      if (player && thrusting && this.canDockByHand(ship)) {
        if (dock.stage === "beamOut") this.liftOff(ship);
        else ship.dock = { base: dock.base, kind: dock.kind, index: dock.index, stage: "claimed", choice: "hand", since: dock.since, settle: 0 };
      }
      return;
    }
    const local = this.toStationAxes(ship.x - station.x, ship.y - station.y, station);
    const way = this.dockWay(dock.index < 0 && !dock.out ? this.dockBody(station) : station, dock.kind, dock.index)!;
    const away = Math.hypot(local.x - way.x, local.y - way.y);
    if (away > tuning.dockLoseRange || (!player && gone)) {
      ship.dock = null;
      return;
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (dock.out) {
      // On its way out it holds no pad. Clear of the station it's free to claim again; until then
      // it may set down again on a pad that's free.
      if (!this.insideOutline(station, local, SHIP_RADIUS) && away > tuning.beamCatch) ship.dock = null;
      else this.settleOn(ship, base, local, speed, dt);
      return;
    }
    // The player who claimed near the mouth and then flew into the ring's circle gives the place up,
    // a pad or a place in line: it only held one there because it was nearer the mouth
    // (`docs/docking-plan.md`, step 5). Clamped, on the beam or on its way out is untouched.
    if (player && this.inRing(station, local)) {
      ship.dock = null;
      return;
    }
    if (dock.index < 0) this.takeSpot(ship, base);
    if (dock.index < 0) return;
    if (this.beamsIn(ship) && !this.insideOutline(station, local) && away < tuning.beamCatch && speed < tuning.beamCatchSpeed) {
      this.payDockFee(ship, base, tuning.autoDockFee);
      Object.assign(dock, { stage: "beamIn", route: [{ x: local.x, y: local.y }, ...this.wayIn(base, dock.kind, dock.index)], along: 0, heading: ship.angle - station.rotation });
      if (player) this.clickPilot.cancel();
      return;
    }
    if (player) {
      this.settleOn(ship, base, local, speed, dt);
      return;
    }
    // At the approach, its pilot having had its say and not paid for the beam: in by hand.
    const near = Math.hypot(local.x - way.approach.x, local.y - way.approach.y) < HAND_START;
    if (near && speed < tuning.beamCatchSpeed && this.canDockByHand(ship) && this.clock - (dock.since ?? 0) > 2 * TICK) this.flyByHand(ship, base, false);
  }

  /** Whether a spot in a station's axes lies in one of its service rings: the circle its intake's field makes. */
  private inRing(station: Poi, local: Point): boolean {
    const ring = ringOf(station);
    return !!ring && Math.hypot(local.x - ring.x, local.y - ring.y) < ring.size;
  }

  /** Whether a ship's dock still fits its base: the kind of place is there, and the very one it has too. */
  private dockHolds(dock: ShipDock, base: Base): boolean {
    const spots = this.dockSpots(base.body, dock.kind).length;
    if (spots === 0 || !Number.isInteger(dock.index) || dock.index >= spots) return false;
    return dock.index >= 0 || dock.stage === "beamOut" || (dock.stage === "claimed" && (!dock.hand || dock.out === true));
  }

  /** A ship by its own place, slow enough: half a second of it clamps. At a berth it also has to face the berth's way. */
  private settleOn(ship: Ship, base: Base, local: Point, speed: number, dt: number): void {
    const { tuning } = this;
    const dock = ship.dock!;
    const spots = this.dockSpots(base.body, dock.kind);
    const reach = dock.kind === "berth" ? tuning.berthRadius : tuning.padRadius;
    const on = (index: number) => Math.hypot(local.x - spots[index].x, local.y - spots[index].y) < reach;
    // Lifted off and setting down again: any pad nobody has will do, when nobody waits for it.
    let index = dock.index;
    if (dock.out) {
      index = spots.findIndex((_, each) => on(each));
      if (index >= 0 && (this.othersInLine(ship) || this.dockingShips().some((other) => other !== ship && other.dock?.base === base.id && other.dock.kind === dock.kind && other.dock.index === index))) index = -1;
    }
    let there = index >= 0 && on(index) && speed < tuning.landSpeed;
    if (there && dock.kind === "berth") {
      const off = ship.angle - base.body.rotation - berthsOf(base.body)[index].heading;
      there = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < BERTH_FACING;
    }
    dock.settle = there ? (dock.settle ?? 0) + dt : 0;
    if (dock.settle >= LAND_SECONDS) this.clampOn(ship, base, dock.kind, index);
  }

  /** The way from a station's way in to a place, in its own axes: through the rooms to a pad, or straight in to a berth. */
  private wayIn(base: Base, kind: ShipDock["kind"], index: number): Point[] {
    if (kind === "berth") {
      const way = this.dockWay(base.body, kind, index)!;
      const spot = berthsOf(base.body)[index];
      return [{ x: way.x, y: way.y }, { x: spot.x, y: spot.y }];
    }
    const interior = this.interiorOf(base.body)!;
    return interiorRoute(interior.rooms, interior.place, { kind: "mouth" }, { kind: "pad", index });
  }

  /**
   * Getting close claims a place: within `dockClaimRange` of a station's way in, the first free
   * pad (or berth) there, or a place in line for one. The player claims at any station it comes near,
   * unless it's already leaving (fired out of the tube), and only nearer the way in than the middle
   * of a service ring (`docs/docking-plan.md`, step 5: sitting in the ring to sell ore is no place
   * to dock); an AI ship only where its pilot is docking, wherever it likes.
   */
  private claimDock(ship: Ship): void {
    for (const base of this.bases) {
      if (ship !== this.ship && base.id !== ship.dockFor) continue;
      const kind = this.dockKind(ship, base.body);
      const way = kind && this.dockWay(this.dockBody(base.body), kind, 0);
      if (!kind || !way) continue;
      const local = this.toStationAxes(ship.x - base.body.x, ship.y - base.body.y, base.body);
      const away = Math.hypot(local.x - way.x, local.y - way.y);
      if (away > this.tuning.dockClaimRange) continue;
      const ring = ship === this.ship && ringOf(base.body);
      if (ring && Math.hypot(local.x - ring.x, local.y - ring.y) < away) continue;
      const speed = this.toStationAxes(ship.vx, ship.vy, base.body);
      if (ship === this.ship && ((local.x - way.x) * speed.x + (local.y - way.y) * speed.y) / (away || 1) > CLAIM_LEAVING_SPEED) continue;
      ship.dock = { base: base.id, kind, index: -1, stage: "claimed", since: this.clock };
      this.takeSpot(ship, base);
      return;
    }
  }

  /** A ship at the head of its line takes the first free pad or berth. */
  private takeSpot(ship: Ship, base: Base): void {
    if (this.devPadsFull || this.dockClosed(base)) return;
    const dock = ship.dock!;
    const free = this.freeSpot(base, dock.kind);
    if (free >= 0 && this.linePlace(ship) === 1) dock.index = free;
  }

  /** Clamps a ship on a pad or at a berth of a base: it stops dead, on its spot, keeping its heading on a pad and lying along a berth. */
  private clampOn(ship: Ship, base: Base, kind: ShipDock["kind"], index: number): void {
    const spot = this.dockSpots(base.body, kind)[index];
    if (!spot) return;
    const at = onBody(base.body, spot);
    ship.dock = { base: base.id, kind, index, stage: "clamped", heading: kind === "berth" ? berthsOf(base.body)[index].heading : ship.angle - base.body.rotation };
    ship.x = at.x;
    ship.y = at.y;
    ship.vx = ship.vy = ship.spin = 0;
  }

  /** The clamps (or the beam out) let go of the player's ship: its place frees at once, and it flies out by hand. */
  private liftOff(ship: Ship): void {
    const dock = ship.dock!;
    ship.dock = { base: dock.base, kind: dock.kind, index: -1, stage: "claimed", choice: "hand", since: this.clock, settle: 0, out: true };
  }

  /**
   * An AI ship on its pad or at its berth: one whose pilot is done here leaves, the way its pilot
   * chooses. So does one with nothing to do but wait, after `dockYieldSeconds` of others waiting in
   * line, or of the station's new frame waiting for the dock to empty; still wanting the dock, it
   * joins the line at the back.
   */
  private leaveStep(ship: Ship, gone: boolean, dt: number): void {
    const dock = ship.dock!;
    dock.idle = ship.dockIdle && (this.othersInLine(ship) || this.dockClosed(this.dockBase(ship)!)) ? (dock.idle ?? 0) + dt : 0;
    if (!dock.leaving) {
      // Its pilot has the next tick to choose the paid way.
      if (gone || dock.idle > this.tuning.dockYieldSeconds) dock.leaving = true;
      return;
    }
    if (dock.kind === "berth" || dock.choice === "auto" || !this.canDockByHand(ship)) this.launch(ship);
    else this.flyByHand(ship, this.dockBase(ship)!, true);
  }

  /** Starts an AI ship on its way in or out by hand: its pilot steers it along the route (`ShipPilot.flyDock`). */
  private flyByHand(ship: Ship, base: Base, out: boolean): void {
    const dock = ship.dock!;
    const way = this.dockWay(base.body, dock.kind, dock.index)!;
    const points = this.wayIn(base, dock.kind, dock.index);
    const route = out ? [...points.reverse(), way.approach] : points;
    ship.dock = { base: dock.base, kind: dock.kind, index: out ? -1 : dock.index, stage: "claimed", choice: "hand", since: dock.since ?? this.clock, hand: { route, leg: 0, seconds: 0 }, ...(out ? { out } : {}) };
  }

  /**
   * An AI ship flying in or out by hand: in, it clamps as any hand landing does; out, it's free once
   * it has flown its route. One that takes far too long is carried the rest of the way by the beam,
   * for nothing, so no ship is ever stuck in a corridor.
   */
  private handStep(ship: Ship, base: Base, dt: number): void {
    const dock = ship.dock!;
    const hand = dock.hand!;
    const local = this.toStationAxes(ship.x - base.body.x, ship.y - base.body.y, base.body);
    hand.seconds += dt;
    if (dock.out && hand.leg >= hand.route.length) {
      ship.dock = null;
      return;
    }
    if (hand.seconds > this.handSeconds(hand.route)) {
      const route = [{ x: local.x, y: local.y }, ...hand.route.slice(Math.min(hand.leg, hand.route.length - 1))];
      ship.dock = { base: dock.base, kind: dock.kind, index: dock.index, stage: dock.out ? "beamOut" : "beamIn", since: dock.since, route, along: 0, heading: ship.angle - base.body.rotation };
      return;
    }
    if (!dock.out) this.settleOn(ship, base, local, Math.hypot(ship.vx, ship.vy), dt);
  }

  /** How long a way by hand may take before the beam takes over: several times what its length needs. */
  private handSeconds(route: Point[]): number {
    let length = 0;
    for (let i = 1; i < route.length; i++) length += Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    return 60 + (4 * length) / Math.max(1, this.tuning.handDockSpeed);
  }

  /** Whether an AI ship's docking has its helm this tick: on the beam, or flying in or out by hand. Its pilot's mind waits. */
  private dockHasHelm(ship: Ship): boolean {
    const { dock } = ship;
    return !!dock && (dock.stage === "beamIn" || dock.stage === "beamOut" || !!dock.hand);
  }

  /**
   * The automatic way out. From a pad, the beam takes a clamped ship to the tube and fires it out,
   * for the fee if it can pay. A berth just pushes it off, for nothing. Its place frees at once.
   */
  launch(ship: Ship = this.ship): boolean {
    const dock = ship.dock;
    const base = this.dockBase(ship);
    if (dock?.stage !== "clamped" || !base || !this.dockHolds(dock, base)) return false;
    const { kind } = dock;
    let route: Point[];
    if (kind === "berth") {
      const spot = berthsOf(base.body)[dock.index];
      route = [{ x: spot.x, y: spot.y }, this.dockWay(base.body, kind, dock.index)!.approach];
    } else {
      const interior = this.interiorOf(base.body)!;
      this.payDockFee(ship, base, this.tuning.launchFee);
      route = interiorRoute(interior.rooms, interior.place, { kind: "pad", index: dock.index }, { kind: "tube" });
    }
    ship.dock = { base: base.id, kind, index: -1, stage: "beamOut", route, along: 0, heading: dock.heading, ...(kind === "pad" ? { tube: true } : {}) };
    return true;
  }

  /**
   * A ship held by its dock this tick, instead of flying: on its pad, or carried along the beam's
   * route keeping its heading in the station's axes, turning only in the launch tube's last leg to
   * face out (play P-36: no turning on the way), or on its way in to a berth, to lie along it. At
   * the route's end the beam clamps it on its place, lets it go off a berth, or fires it out of the
   * tube at `launchSpeed` along the tube's facing.
   */
  private holdInDock(ship: Ship, dt: number): void {
    const dock = ship.dock!;
    const base = this.dockBase(ship);
    const spot = base && dock.index >= 0 ? this.dockSpots(base.body, dock.kind)[dock.index] : undefined;
    if (!base || (dock.stage !== "beamOut" && !spot)) {
      ship.dock = null;
      return;
    }
    const station = base.body;
    ship.vx = ship.vy = ship.spin = 0;
    if (dock.stage === "clamped") {
      const at = onBody(station, spot!);
      ship.x = at.x;
      ship.y = at.y;
      ship.angle = station.rotation + (dock.heading ?? 0);
      return;
    }
    const route = dock.route ?? [];
    dock.along = (dock.along ?? 0) + this.beamSpeedAt(dock, route) * dt;
    let left = dock.along;
    let point: Point | undefined = route[route.length - 1];
    let way: Point | null = null;
    let lastLeg = false;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1];
      const b = route[i];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (left <= length) {
        const t = length > 0 ? left / length : 1;
        point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        way = { x: b.x - a.x, y: b.y - a.y };
        lastLeg = i === route.length - 1;
        break;
      }
      left -= length;
    }
    if (!point) {
      ship.dock = null;
      return;
    }
    const at = onBody(station, point);
    ship.x = at.x;
    ship.y = at.y;
    if (way) {
      dock.heading ??= ship.angle - station.rotation;
      // In the tube, turned to face out at a steady rate rather than snapping round; into a berth, to lie along it.
      let want: number | null = null;
      if (dock.tube && lastLeg) want = Math.atan2(way.y, way.x);
      else if (dock.stage === "beamIn" && dock.kind === "berth") want = berthsOf(station)[dock.index].heading;
      if (want === null) {
        // Carried without turning: the heading it was caught or clamped with, turning with the station.
        ship.angle = station.rotation + dock.heading;
        return;
      }
      const off = Math.atan2(Math.sin(station.rotation + want - ship.angle), Math.cos(station.rotation + want - ship.angle));
      const step = BEAM_TURN * dt;
      ship.angle += Math.max(-step, Math.min(step, off));
      return;
    }
    if (dock.stage === "beamIn") {
      this.clampOn(ship, base, dock.kind, dock.index);
      return;
    }
    const tube = dock.tube ? this.interiorOf(station)?.spots.tubes[0] : undefined;
    ship.dock = null;
    if (!tube) return;
    // Out of the tube: fired along its facing. An AI ship comes out clear of the hull, which is solid to it.
    const out = this.fromStationAxes(tube.dx, tube.dy, station);
    const clear = ship === this.ship ? SHIP_RADIUS : hullMaxReach(ship.model) * SHIP_RADIUS + 1;
    const from = onBody(station, { x: tube.x + tube.dx * clear, y: tube.y + tube.dy * clear });
    ship.x = from.x;
    ship.y = from.y;
    ship.vx = out.x * this.tuning.launchSpeed;
    ship.vy = out.y * this.tuning.launchSpeed;
    ship.angle = Math.atan2(out.y, out.x);
  }

  /**
   * How fast the beam carries a ship where it is on its route. Through the rooms to a pad it is
   * faster the longer the way in, never slower than `beamSpeed`, so a ride takes about as long at any
   * station (`docs/station-arm-plan.md`). Up to the mouth, out again and at a berth, it is `beamSpeed`.
   */
  private beamSpeedAt(dock: ShipDock, route: readonly Point[]): number {
    const { beamSpeed } = this.tuning;
    if (dock.stage !== "beamIn" || dock.kind !== "pad" || route.length < 2) return beamSpeed;
    const length = (i: number) => Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
    if ((dock.along ?? 0) < length(1)) return beamSpeed;
    let inside = 0;
    for (let i = 2; i < route.length; i++) inside += length(i);
    return beamSpeed * Math.max(1, inside / PLAIN_WAY_IN);
  }

  /**
   * Where an AI ship docking at a station flies now, and the tick before: off its way in, or, in
   * line, its own spot further out along the same way, which comes nearer as the line moves.
   */
  dockAim(ship: Ship, at: Poi): { x: number; y: number; px: number; py: number } {
    const station = this.dockBody(at);
    const kind = this.dockKind(ship, station);
    const way = kind && this.dockWay(station, kind, ship.dock?.kind === kind ? ship.dock.index : 0);
    let local: Point = dockOf(station, this.tuning.interiorCell) ?? { x: 0, y: 0 };
    if (way) {
      const back = ship.dock && this.dockBase(ship)?.body === at ? this.linePlace(ship) * this.tuning.lineSpacing : 0;
      local = { x: way.approach.x + way.dx * back, y: way.approach.y + way.dy * back };
    }
    const now = onBody(station, local);
    const before = onBody(station, local, true);
    return { x: now.x, y: now.y, px: before.x, py: before.y };
  }

  /**
   * A trip record's stay in a station's dock, out of view (`docs/docking-plan.md`, step 4): docked
   * there without a pad or a place in line, until its next leg. Put at the spot it would dock from.
   */
  private stayAt(ship: Ship, station: Poi): void {
    const spot = this.dockPoint(false, station, ship);
    const before = this.dockPoint(true, station, ship);
    Object.assign(ship, { x: spot.x, y: spot.y, px: before.x, py: before.y, vx: 0, vy: 0 });
    const base = this.baseOf(station);
    const kind = this.dockKind(ship, station);
    ship.dock = base && kind ? { base: base.id, kind, index: -1, stage: "stay" } : null;
  }

  /** A trip record sets off: whatever stay it was on is over. */
  private endStay(ship: Ship): void {
    if (ship.dock?.stage === "stay") ship.dock = null;
  }

  /** A ship whose trip record was staying in a dock is flown again: on a free pad or berth there, or in line off it. */
  private wakeStay(ship: Ship): void {
    const base = ship.dock?.stage === "stay" ? this.dockBase(ship) : null;
    if (!base) return;
    ship.dock = null;
    if (this.dockInside(ship, base)) return;
    ship.dock = { base: base.id, kind: this.dockKind(ship, base.body) ?? "pad", index: -1, stage: "claimed", since: this.clock };
  }

  /** Where the player comes to before going in: off the mouth, or off the berth its hull docks at, or the middle of a dock zone. */
  approachPoint(previous: boolean, station: Poi): { x: number; y: number } {
    return this.dockPoint(previous, station, this.ship);
  }

  /**
   * Moves a ship flying inside or near a station's square, pushed off the interior's walls: the
   * part of its speed going into a wall is removed, a little of the rest is lost, and nothing is
   * damaged. It moves in short steps, so it never passes through a wall.
   */
  private moveInInterior(ship: Ship, station: Poi, interior: StationInterior, dt: number): void {
    const local = this.toStationAxes(ship.x - station.x, ship.y - station.y, station);
    const velocity = this.toStationAxes(ship.vx, ship.vy, station);
    const steps = Math.max(1, Math.ceil((Math.hypot(velocity.x, velocity.y) * dt) / (SHIP_RADIUS / 2)));
    const scrape = this.tuning.wallScrape;
    for (let step = 0; step < steps; step++) {
      local.x += (velocity.x * dt) / steps;
      local.y += (velocity.y * dt) / steps;
      for (const wall of interior.walls) {
        const wx = wall.bx - wall.ax;
        const wy = wall.by - wall.ay;
        const length = wx * wx + wy * wy;
        const t = length > 0 ? Math.max(0, Math.min(1, ((local.x - wall.ax) * wx + (local.y - wall.ay) * wy) / length)) : 0;
        let nx = local.x - (wall.ax + wx * t);
        let ny = local.y - (wall.ay + wy * t);
        const distance = Math.hypot(nx, ny);
        if (distance >= SHIP_RADIUS) continue;
        if (distance > 1e-9) {
          nx /= distance;
          ny /= distance;
        } else {
          // Right on the wall: back out the way it came.
          const back = Math.hypot(velocity.x, velocity.y) || 1;
          nx = -velocity.x / back;
          ny = -velocity.y / back;
        }
        local.x += nx * (SHIP_RADIUS - distance);
        local.y += ny * (SHIP_RADIUS - distance);
        const into = velocity.x * nx + velocity.y * ny;
        if (into < 0) {
          velocity.x -= into * nx;
          velocity.y -= into * ny;
          velocity.x *= 1 - scrape;
          velocity.y *= 1 - scrape;
        }
      }
    }
    const at = this.fromStationAxes(local.x, local.y, station);
    const speed = this.fromStationAxes(velocity.x, velocity.y, station);
    ship.x = station.x + at.x;
    ship.y = station.y + at.y;
    ship.vx = speed.x;
    ship.vy = speed.y;
  }

  /**
   * The station with an interior near enough for a ship flying inside to meet its walls this tick, or
   * null. Its outline is solid out to the hull's own reach, so a bigger hull has to meet the walls
   * instead from that far out, or the outline would shut the way in: by the mouth and the tubes, and
   * anywhere for an AI ship on its way to or from a pad by hand.
   */
  private interiorNear(ship: Ship, dt: number): { station: Poi; interior: StationInterior } | null {
    if (!this.fliesInside(ship)) return null;
    const moves = Math.hypot(ship.vx, ship.vy) * dt + 1;
    const own = hullMaxReach(ship.model) * SHIP_RADIUS + moves;
    for (const base of this.bases) {
      const interior = this.interiorOf(base.body);
      if (!interior) continue;
      const local = this.toStationAxes(ship.x - base.body.x, ship.y - base.body.y, base.body);
      const { mouth, tubes } = interior.spots;
      const byHand = !!ship.dock?.hand && ship.dock.kind === "pad" && ship.dock.base === base.id;
      const open = byHand || [mouth, ...tubes].some((way) => way && Math.hypot(local.x - way.x, local.y - way.y) < own + this.tuning.interiorCell / 2);
      if (this.insideOutline(base.body, local, open ? own : SHIP_RADIUS + moves)) return { station: base.body, interior };
    }
    return null;
  }

  /**
   * Safe from shots and from anyone's aim: in a dock, inside a station's interior, or on its beam
   * (`docs/docking-plan.md`).
   */
  safeAtDock(ship: Ship): boolean {
    return this.isDocked(ship) || (!!ship.dock && ship.dock.stage !== "claimed") || this.insideStation(ship) !== null;
  }

  /** In any station's dock: it sells ore, repairs, and is safe. */
  isDocked(ship: Ship = this.ship): boolean {
    return this.dockedAt(ship) !== null;
  }

  /** In a dock: every base has a shop. */
  atShop(ship: Ship = this.ship): boolean {
    return this.isDocked(ship);
  }

  /**
   * Whether fitting and programs work here: in a dock, as always, or anywhere for the player in
   * flight with the dev switch on. Other ships fit only in a dock, so the switch never touches
   * how traffic and pilots behave.
   */
  fitsHere(ship: Ship = this.ship): boolean {
    return this.atShop(ship) || (this.tuning.fitAnywhere && ship === this.ship);
  }

  /**
   * Stands in for a distant belt that the field slowly gathers rocks from. Rocks
   * start out of sight and drift in, and stop coming once the field is full.
   */
  /** Big rocks drift into each field that's short of its rocks. */
  /**
   * Traffic far from the camera runs as trip records: each tick only checks whether the
   * next stop is due, where that puts the ship, and whether the camera has come near.
   */
  private recordTraffic(): void {
    // A ship near a flown pirate or defender stays flown too, so any fight is a real one.
    const fighters = this.fighters.filter((pilot) => !pilot.record).map((pilot) => pilot.ship);
    const sight = this.tuning.visionRange;
    const fighterWithin = (ship: Ship, range: number) => fighters.some((other) => Math.hypot(other.x - ship.x, other.y - ship.y) < range);
    for (const pilot of this.traffic) {
      const { ship } = pilot;
      if (pilot.record) {
        // A stop can lead straight to another, such as a dock with nothing to unload.
        for (let stops = 0; stops < 8 && pilot.record.arrive <= this.clock; stops++) this.recordArrived(pilot);
        this.placeRecord(pilot.record, ship);
        if (this.weighsFuelMidLeg(pilot)) this.turnForFuel(pilot, () => this.nextLeg(pilot));
        if (this.fromViewer(ship.x, ship.y) < TRAFFIC_WAKE_DISTANCE || this.inView(ship.x, ship.y) || fighterWithin(ship, sight * 2)) {
          this.wakeRecord(pilot);
        }
      } else if (
        this.tuning.trafficRecords &&
        !pilot.busy &&
        ship.critical <= 0 &&
        // A ship calling for fuel, or flying to one, stays flown, so the rescue is real physics.
        !pilot.rescuing &&
        !this.callsForFuel(ship) &&
        this.fromViewer(ship.x, ship.y) > TRAFFIC_SLEEP_DISTANCE &&
        !this.inView(ship.x, ship.y) &&
        !fighterWithin(ship, sight * 2.5)
      ) {
        this.startRecord(pilot);
      }
    }
  }

  /**
   * Lane haulers far from the camera run as trip records too (`docs/lanes-prices-plan.md`, step
   * 5): a `lane` leg to the end it's bound for, by route time, then a stay docked there, where it
   * trades against the station's real storage and prices, loads, or waits, as a flown one does.
   */
  private recordLanes(): void {
    const fighters = this.fighters.filter((pilot) => !pilot.record).map((pilot) => pilot.ship);
    const sight = this.tuning.visionRange;
    const fighterWithin = (ship: Ship, range: number) => fighters.some((other) => Math.hypot(other.x - ship.x, other.y - ship.y) < range);
    for (const pilot of this.laneHaulers) {
      const { ship } = pilot;
      if (pilot.record) {
        for (let stops = 0; stops < 8 && pilot.record && pilot.record.arrive <= this.clock; stops++) this.laneArrived(pilot);
        if (!pilot.record) continue;
        this.placeRecord(pilot.record, ship);
        if (this.fromViewer(ship.x, ship.y) < TRAFFIC_WAKE_DISTANCE || this.inView(ship.x, ship.y) || fighterWithin(ship, sight * 2)) {
          this.wakeLane(pilot);
        }
      } else if (
        this.tuning.trafficRecords &&
        ship.critical <= 0 &&
        !pilot.rescuing &&
        // One carrying the player is flown wherever the camera is: the rider goes where it really goes.
        !this.carriesRider(pilot) &&
        !this.callsForFuel(ship) &&
        this.distress?.ship !== ship &&
        this.fromViewer(ship.x, ship.y) > TRAFFIC_SLEEP_DISTANCE &&
        !this.inView(ship.x, ship.y) &&
        !fighterWithin(ship, sight * 2.5)
      ) {
        this.startLaneRecord(pilot);
      }
    }
  }

  /** Turns a flown lane hauler into a record: a stay at the end it's docked at, or a leg to the one it's bound for. */
  private startLaneRecord(pilot: LanePilot): void {
    const { ship } = pilot;
    const base = this.bases.find((each) => each.id === pilot.bound);
    if (!base) return;
    ship.vx = ship.vy = 0;
    ship.spin = 0;
    const docked = this.dockedAt(ship) ?? this.dockingIn(ship);
    ship.dock = null;
    if (docked === base.body) {
      this.stayAt(ship, base.body);
      // Its news, if it hadn't swapped here yet (a new hauler hasn't).
      this.swapNews(ship);
      // Mid-stay: it trades now if it hasn't yet, else waits or loads out what's left of it.
      if (!pilot.traded) this.laneStay(pilot, base, this.clock);
      else this.laneDocked(pilot, base, this.clock, pilot.waitUntil ?? this.clock + Math.max(0, pilot.loading));
      return;
    }
    this.laneLeg(pilot, this.clock);
  }

  /** A lane hauler's leg to the end it's bound for, setting out at `depart` (now, or a time just past). */
  private laneLeg(pilot: LanePilot, depart: number): void {
    const { ship } = pilot;
    this.endStay(ship);
    const from = { x: ship.x, y: ship.y };
    const record: TripRecord = { goal: "lane", target: pilot.bound, stage: "travel", depart: this.clock, arrive: this.clock, path: [from], aim: from };
    const { route, world } = pilot.plan(this, () => from, (t) => this.recordTargetAt(record, t));
    const shift = Math.max(0, depart - this.clock);
    record.depart += shift;
    record.arrive = route.arrive + shift;
    record.path = world.path;
    record.aim = world.aim;
    pilot.record = record;
    pilot.task = `to ${this.baseName(pilot.bound)}`;
  }

  /** A lane hauler's record stays docked at an end from `at` until `until`. */
  private laneDocked(pilot: LanePilot, base: Base, at: number, until: number): void {
    this.stayAt(pilot.ship, base.body);
    const spot = this.dockPoint(false, base.body, pilot.ship);
    pilot.record = { goal: "lane", target: base.id, stage: "docked", depart: at, arrive: until, path: [spot], aim: spot };
    pilot.task = pilot.waitUntil !== null ? "waiting" : "loading";
  }

  /**
   * A lane hauler's record trades at the end it's docked at, at `at` on the clock: then it stays to
   * load what it bought, or waits `laneWait` with nothing worth carrying, as a flown one does.
   */
  private laneStay(pilot: LanePilot, base: Base, at: number): void {
    pilot.traded = true;
    pilot.waitUntil = null;
    if (this.laneTrade(pilot, base) === "wait") pilot.waitUntil = at + this.tuning.laneWait;
    this.laneDocked(pilot, base, at, pilot.waitUntil ?? at + Math.max(0, pilot.loading));
  }

  /** A lane hauler record's stop is due: it docks at the end, its stay there is over, or it asks again after a wait. */
  private laneArrived(pilot: LanePilot): void {
    const record = pilot.record!;
    const { ship } = pilot;
    const due = record.arrive;
    const base = this.bases.find((each) => each.id === record.target);
    const next = base && this.nextStop(pilot, base);
    if (!base || !next) {
      // Its lane or its stop is gone: flown again, where runLanes deals with it.
      pilot.record = null;
      return;
    }
    if (record.stage === "travel") {
      this.stayAt(ship, base.body);
      // It and the board tell each other what they know, as a flown one does in a dock: lane
      // haulers carry the prices along their lanes.
      ship.newsFrom = null;
      this.swapNews(ship);
      // Down a landing site's column: what a flown landing burns, measured (`docs/landing-plan.md`, step 3).
      if (this.groundOf(base)) this.burnTanks(ship, this.tuning.landingFuel);
      // Fuel and mending at its end, from its own account, as a flown one gets docked.
      const most = Math.round(120 / TICK);
      let ticks = 0;
      while ((this.canRepair(ship) || this.canRefuel(ship)) && ticks < most) {
        this.repairHull(ship, TICK);
        this.refuel(ship);
        ticks++;
      }
      pilot.traded = false;
      this.laneStay(pilot, base, due + ticks * TICK);
      return;
    }
    // A wait is over: it asks again.
    if (pilot.waitUntil !== null) {
      this.laneStay(pilot, base, due);
      return;
    }
    // Loaded: off to the next stop.
    pilot.loading = 0;
    pilot.bound = next.id;
    pilot.traded = false;
    // Up off a landing site: the climb is paid for whole, and the leg sets out from the column's top.
    const column = this.siteColumn(base);
    if (column) {
      this.burnTanks(ship, this.tuning.landingFuel);
      ship.x = ship.px = column.top.x;
      ship.y = ship.py = column.top.y;
    }
    this.laneLeg(pilot, due);
  }

  /** The camera, or a fighter, has come near a lane hauler's record: it's flown again, from where the record has it. */
  private wakeLane(pilot: LanePilot): void {
    const record = pilot.record!;
    const { ship } = pilot;
    pilot.record = null;
    // Docked and loading: what's left of the stay is its loading time, flown.
    if (record.stage === "docked" && pilot.waitUntil === null) pilot.loading = Math.max(0, record.arrive - this.clock);
    ship.px = ship.x;
    ship.py = ship.y;
    ship.vx = ship.vy = 0;
    this.wakeStay(ship);
  }

  /**
   * Pirates and defenders far from the camera with nothing to fight run as trip records
   * too: a pirate's mines its field and takes the ore home, a defender's keeps watch over
   * its own. Once a second, dice say whether one has caught sight of a ship in its field it
   * would go after: then both are ships again, and the fight is a real one.
   */
  private recordFighters(): void {
    const sight = this.tuning.visionRange;
    const flown = this.pilots;
    // Whether a flown ship is near enough that the two might fight.
    const hostileWithin = (pilot: FighterPilot, range: number) =>
      flown.some((other) => {
        // One that became a record earlier this tick is out of it.
        if (other === pilot || other.record) return false;
        if (Math.hypot(other.ship.x - pilot.ship.x, other.ship.y - pilot.ship.y) >= range) return false;
        return pilot.goesAfter(this, other.ship) || (other instanceof FighterPilot && other.goesAfter(this, pilot.ship));
      });
    const second = Math.floor(this.clock) !== Math.floor(this.clock - TICK);
    for (const pilot of this.fighters) {
      const { ship } = pilot;
      if (pilot.record) {
        for (let stops = 0; stops < 8 && pilot.record.arrive <= this.clock; stops++) this.fighterArrived(pilot);
        this.placeRecord(pilot.record, ship);
        if (this.weighsFuelMidLeg(pilot)) this.turnForFuel(pilot, () => this.nextFighterLeg(pilot));
        if (
          this.fromViewer(ship.x, ship.y) < TRAFFIC_WAKE_DISTANCE ||
          this.inView(ship.x, ship.y) ||
          hostileWithin(pilot, sight * 2) ||
          this.answersDistress(pilot)
        ) {
          this.wakeFighter(pilot);
        } else if (second && pilot.record.stage === "mining") {
          this.lookAround(pilot);
        }
      } else if (
        this.tuning.fighterRecords &&
        pilot.calm &&
        ship.critical <= 0 &&
        !this.callsForFuel(ship) &&
        this.fromViewer(ship.x, ship.y) > TRAFFIC_SLEEP_DISTANCE &&
        !this.inView(ship.x, ship.y) &&
        !hostileWithin(pilot, sight * 2.5) &&
        !this.answersDistress(pilot)
      ) {
        this.startFighterRecord(pilot);
      }
    }
  }

  /** Whether a defender would answer the call for help that's out: one near its own base. */
  private answersDistress(pilot: FighterPilot): boolean {
    const { ship } = pilot;
    const { distress } = this;
    if (ship.faction !== "defender" || !distress || distress.ship === ship) return false;
    return this.nearestDock(distress.ship.x, distress.ship.y) === this.homeBaseOf(ship).body;
  }

  /**
   * A fighter keeping watch over a field: for each ship there it would go after, the dice
   * say whether it starts on it this second, as often as flown ones do.
   */
  private lookAround(pilot: FighterPilot): void {
    const field = pilot.patrolField(this);
    const reach = field.radius + this.tuning.visionRange;
    const chance = pilot.ship.faction === "pirate" ? this.tuning.recordSpotPirate : this.tuning.recordSpotDefender;
    const others: { ship: Ship; pilot: DronePilot | FighterPilot | LanePilot | null }[] = [
      { ship: this.ship, pilot: null },
      ...this.drones.map((each) => ({ ship: each.ship, pilot: each })),
      ...this.traffic.map((each) => ({ ship: each.ship, pilot: each })),
      ...this.fighters.map((each) => ({ ship: each.ship, pilot: each })),
      ...this.laneHaulers.map((each) => ({ ship: each.ship, pilot: each })),
    ];
    for (const other of others) {
      if (other.pilot === pilot) continue;
      if (Math.hypot(other.ship.x - field.poi.x, other.ship.y - field.poi.y) > reach) continue;
      if (!this.wouldGoAfter(pilot, other.ship, other.pilot instanceof LanePilot ? null : other.pilot)) continue;
      if (this.random() >= chance) continue;
      if (other.pilot?.record) {
        if (other.pilot instanceof FighterPilot) this.wakeFighter(other.pilot);
        else if (other.pilot instanceof LanePilot) this.wakeLane(other.pilot);
        else this.wakeRecord(other.pilot);
      }
      this.wakeFighter(pilot, other.ship);
      return;
    }
  }

  /**
   * Whether a fighter would go after a ship, as its pilot decides. A record mining a field
   * only takes its ore aboard when it's done: what it would have mined by now counts.
   */
  private wouldGoAfter(pilot: FighterPilot, other: Ship, otherPilot: DronePilot | FighterPilot | null): boolean {
    if (pilot.goesAfter(this, other)) return true;
    const record = otherPilot?.record;
    if (!record || record.stage !== "mining" || this.oreIn(other) > 0 || this.mined(otherPilot!) < 1) return false;
    // It has a load aboard by now, if it has room for one: ask as if it carried it.
    const spot = this.holdSpotFor(other, { part: PLAIN_ORE, wear: 0 });
    if (!spot) return false;
    const had = other.hold.length;
    other.hold.push(spot);
    const wants = pilot.goesAfter(this, other);
    other.hold.length = had;
    return wants;
  }

  /** How much a record mining a field has got by now, all told, by its mining rate. */
  private mined(pilot: DronePilot | FighterPilot): number {
    const record = pilot.record!;
    const span = record.arrive - record.depart;
    const share = span > 0 && Number.isFinite(span) ? Math.max(0, (this.clock - record.depart) / span) : 0;
    return Math.floor(share * Math.max(0, this.deliveryLoad(pilot.ship) - this.oreIn(pilot.ship)));
  }

  /** Turns a flown pirate or defender into a record of its round. */
  private startFighterRecord(pilot: FighterPilot): void {
    const { ship } = pilot;
    ship.vx = ship.vy = 0;
    ship.spin = 0;
    const atHome = this.isHome(ship) || this.dockingIn(ship);
    ship.dock = null;
    if (atHome && (this.oreIn(ship) > 0 || this.canRepair(ship) || pilot.isHeadingHome)) {
      const at = { x: ship.x, y: ship.y };
      pilot.record = { goal: "home", target: this.fighterHome(ship), stage: "travel", depart: this.clock, arrive: this.clock, path: [at], aim: at };
      return;
    }
    const field = pilot.patrolField(this);
    const inField = Math.hypot(ship.x - field.poi.x, ship.y - field.poi.y) < field.radius;
    if (inField && !this.fighterGoesHome(pilot)) this.startWatch(pilot, field);
    else this.nextFighterLeg(pilot);
  }

  /** Where a pirate or defender sells and is repaired, as a record's target. */
  private fighterHome(ship: Ship): string {
    return ship.faction === "pirate" && this.pirateBase ? "pirate base" : this.homeBaseOf(ship).id;
  }

  /** Whether its pilot would head home: a full load, a low hull it can pay to mend, or already on its way. */
  private fighterGoesHome(pilot: FighterPilot): boolean {
    const { ship } = pilot;
    const canPay = this.oreIn(ship) > 0 || this.canPayRepair(ship);
    return pilot.isHeadingHome || this.oreIn(ship) >= this.deliveryLoad(ship) || (ship.hull < LOW_HULL && canPay) || pilot.fuelLow(this);
  }

  /** Sets off home, or to its field. */
  private nextFighterLeg(pilot: FighterPilot): void {
    const { ship } = pilot;
    this.endStay(ship);
    const home = this.fighterGoesHome(pilot);
    const target = home ? this.fighterHome(ship) : pilot.patrolField(this).id;
    pilot.task = home ? "heading home" : "patrolling";
    const from = { x: ship.x, y: ship.y };
    const record: TripRecord = { goal: home ? "home" : "field", target, stage: "travel", depart: this.clock, arrive: this.clock, path: [from], aim: from };
    const { route, world } = pilot.plan(this, () => from, (t) => this.recordTargetAt(record, t));
    record.arrive = route.arrive;
    record.path = world.path;
    record.aim = world.aim;
    pilot.record = record;
  }

  /**
   * Keeps watch over its field from where it is: a pirate mines it until a load is due, a
   * defender for as long as nothing happens.
   */
  private startWatch(pilot: FighterPilot, field: MiningField): void {
    const { ship, record } = pilot;
    this.endStay(ship);
    const start = record?.stage === "travel" ? record.arrive : this.clock;
    let seconds = FOREVER;
    if (ship.faction === "pirate") {
      const want = Math.max(0, this.deliveryLoad(ship) - this.oreIn(ship));
      const perMinute = this.tuning.recordOrePirate;
      if (perMinute > 0) seconds = (want * 60) / perMinute;
    }
    const offset = { x: ship.x - field.poi.x, y: ship.y - field.poi.y };
    pilot.record = { goal: "field", target: field.id, stage: "mining", depart: start, arrive: start + seconds, path: [offset], aim: offset };
    pilot.task = ship.faction === "pirate" ? "mining" : "patrolling";
  }

  /** A fighter's next stop is due. */
  private fighterArrived(pilot: FighterPilot): void {
    const record = pilot.record!;
    const { ship } = pilot;
    const due = record.arrive;
    if (record.goal === "field" && record.stage === "travel") {
      const field = this.watchArea(record.target);
      const at = this.poiAt(field.poi, due);
      const dir = this.random() * Math.PI * 2;
      const dist = field.radius * 0.6 * Math.sqrt(this.random());
      ship.x = ship.px = at.x + Math.cos(dir) * dist;
      ship.y = ship.py = at.y + Math.sin(dir) * dist;
      this.startWatch(pilot, field);
      return;
    }
    if (record.goal === "field") {
      // A pirate's load is mined.
      const want = Math.max(0, this.deliveryLoad(ship) - this.oreIn(ship));
      this.takeOre(ship, record.target, want);
      this.nextLegAfter(pilot, due, this.oreIn(ship) > 0);
      return;
    }
    // Home: it sells and is mended as a flown one would be, all at once.
    if (ship.faction === "pirate" && this.pirateBase) {
      const spot = this.homeOf(ship);
      const before = this.homeOf(ship, ship.faction, true);
      Object.assign(ship, { x: spot.x, y: spot.y, px: before.x, py: before.y, vx: 0, vy: 0 });
    } else this.stayAt(ship, this.homeBaseOf(ship).body);
    const most = Math.round(120 / TICK);
    let ticks = 0;
    while ((this.oreIn(ship) > 0 || this.canRepair(ship) || this.canRefuel(ship)) && ticks < most) {
      this.unloadOre(ship, TICK);
      this.repairHull(ship, TICK);
      this.refuel(ship);
      ticks++;
    }
    // Its boxes topped up from the dock's real stock, once the ore is sold.
    this.restockAmmo(ship);
    pilot.cameHome();
    // Still dry, it waits at home as a flown one does (`FighterPilot.goHome`), and comes back to
    // this visit a few seconds on to try the store again (ammo step 6).
    if (this.outOfAmmo(ship)) {
      const at = { x: ship.x, y: ship.y };
      const back = due + ticks * TICK + AMMO_RECHECK;
      pilot.task = "at home";
      pilot.record = { goal: "home", target: record.target, stage: "travel", depart: this.clock, arrive: Math.max(this.clock, back), path: [at], aim: at };
      return;
    }
    this.nextLegAfter(pilot, due + ticks * TICK, false);
  }

  /** The next leg from a stop that fell due between ticks: home, or back to its field. */
  private nextLegAfter(pilot: FighterPilot, depart: number, home: boolean): void {
    if (home) pilot.headHome();
    this.nextFighterLeg(pilot);
    const record = pilot.record!;
    const shift = Math.max(0, depart - this.clock);
    record.depart += shift;
    record.arrive += shift;
  }

  /**
   * The camera, a ship to fight, or a call for help has come near: it's a flown ship again.
   * Woken by catching sight of `spotted`, it turns up within sight of it, looking its way.
   */
  private wakeFighter(pilot: FighterPilot, spotted: Ship | null = null): void {
    const record = pilot.record!;
    const { ship } = pilot;
    if (record.stage === "mining" && ship.faction === "pirate") {
      this.takeOre(ship, record.target, this.mined(pilot));
    }
    pilot.record = null;
    pilot.wake();
    if (spotted) ship.dock = null;
    else this.wakeStay(ship);
    if (spotted) {
      const dir = this.random() * Math.PI * 2;
      // Near the edge of sight, where a flown one mostly first sees its mark.
      const dist = this.tuning.visionRange * 0.9;
      ship.x = spotted.x + Math.cos(dir) * dist;
      ship.y = spotted.y + Math.sin(dir) * dist;
      ship.angle = ship.prevAngle = Math.atan2(spotted.y - ship.y, spotted.x - ship.x);
      pilot.spot(this, spotted);
    }
    ship.px = ship.x;
    ship.py = ship.y;
    ship.vx = ship.vy = 0;
  }

  /** Turns a flown traffic ship into a record of what it was doing. */
  private startRecord(pilot: DronePilot): void {
    const { ship } = pilot;
    ship.vx = ship.vy = 0;
    ship.spin = 0;
    const dock = this.dockedAt(ship) ?? this.dockingIn(ship);
    // Its pad, or its place in line, is another's now: out of view there are none.
    ship.dock = null;
    // Turned away and leaving, it's already on its next leg, not a stay.
    if (dock && !pilot.leavesStop) {
      const at = { x: ship.x, y: ship.y };
      const target = this.baseOf(dock)!.id;
      pilot.record = { goal: "dock", target, stage: "travel", depart: this.clock, arrive: this.clock, path: [at], aim: at };
      return;
    }
    // Out in space its rules choose its leg, as at any stop: mining on where it is, a haul, a tow.
    this.nextLeg(pilot);
  }

  /** The station a flown ship is on its way into, on the beam or by hand: as good as docked once it's out of view. */
  private dockingIn(ship: Ship): Poi | null {
    const { dock } = ship;
    return dock && !dock.out && (dock.stage === "beamIn" || dock.hand) ? (this.dockBase(ship)?.body ?? null) : null;
  }

  /**
   * Whether a record bound out (to a field, or to fetch a rock to tow) has just counted itself low
   * on fuel mid-leg (Q-134): a flown ship weighs its tank every tick and turns for a dock at once,
   * so a record does too, and its rules choose the next leg from where it is. Each leg is weighed
   * until it turns or its rules keep it on: then it flies that leg out, and the next stop decides.
   */
  private weighsFuelMidLeg(pilot: DronePilot | FighterPilot): boolean {
    const record = pilot.record!;
    if (!this.tuning.fuel || record.stage !== "travel" || record.weighed) return false;
    if (record.goal !== "field" && !(record.goal === "tow" && !record.hauling)) return false;
    return pilot.fuelLow(this);
  }

  /** Asks a record's rules for its next leg from where it is, and marks that leg weighed. */
  private turnForFuel(pilot: DronePilot | FighterPilot, decide: () => void): void {
    decide();
    if (pilot.record) pilot.record.weighed = true;
  }

  /** Where a record's target is at a time on the clock. */
  private recordTargetAt(record: TripRecord, time: number): { x: number; y: number } {
    if (record.goal === "tow") {
      if (!record.hauling) {
        const fields = this.miningFields();
        const field = fields.find((each) => each.id === record.target) ?? fields[0];
        return this.poiAt(field.poi, time);
      }
      return this.poiAt(this.recordBase(record).body, time);
    }
    if (record.goal === "block") {
      if (record.hauling === "block" && record.site) return this.siteSpotAt(record.site, time);
      return this.poiAt(this.recordBase(record).body, time);
    }
    if (record.goal === "field") return this.poiAt(this.watchArea(record.target).poi, time);
    if (record.goal === "dock" || record.goal === "lane") return this.poiAt(this.recordBase(record).body, time);
    if (record.target === "pirate base" && this.pirateBase) return this.poiAt(this.pirateBase, time);
    if (record.goal === "home") return this.poiAt(this.recordBase(record).body, time);
    const deposit = this.deposits[Number(record.target)];
    return deposit ? { x: deposit.x, y: deposit.y } : this.poiAt(this.recordBase(record).body, time);
  }

  /** The base a record is bound for: the one it names, or if that's gone, the nearest to where it was going. */
  private recordBase(record: TripRecord): Base {
    return this.bases.find((each) => each.id === record.target) ?? this.nearestBase(record.aim.x, record.aim.y);
  }

  /**
   * Sets off for the next stop: its role's rules decide, out of view, as they do for a flown ship
   * (`DronePilot.decideLeg`, `docs/ai-designer-plan.md` step 3). Each action's out-of-view form
   * sets the leg through `recordLeg`.
   */
  private nextLeg(pilot: DronePilot): void {
    pilot.decideLeg(this);
  }

  /**
   * A record's next leg for one of its mind's actions out of view. Answers whether it set one;
   * false leaves the decision to the next action down. Every leg it sets is a fresh record.
   */
  recordLeg(pilot: DronePilot, leg: RecordLeg): boolean {
    const { ship } = pilot;
    const at = { x: ship.x, y: ship.y };
    const fields = this.miningFields();
    switch (leg) {
      case "waitForAmmo":
      case "hold": {
        // Dry with nothing to do that needs no gun (ammo step 6), or nothing to do at all: it waits
        // at a dock and visits it again a few seconds on, or goes home from wherever it is. Dry,
        // only its home's dock will do.
        const home = this.homeBaseOf(ship);
        const here = this.baseAt(ship);
        if (here && (here === home || leg === "hold")) {
          if (leg === "waitForAmmo") pilot.task = "waiting for ammo";
          pilot.record = { goal: "dock", target: here.id, stage: "travel", depart: this.clock, arrive: this.clock + AMMO_RECHECK, path: [at], aim: at };
          return true;
        }
        pilot.task = "to station";
        this.setLeg(pilot, "dock", home.id);
        return true;
      }
      case "waitForHull": {
        const order = this.hullOrderFor(ship);
        if (!order) return false;
        if (this.baseAt(ship) === order.base) {
          pilot.task = "waiting for its new hull";
          pilot.record = { goal: "dock", target: order.base.id, stage: "travel", depart: this.clock, arrive: this.clock + AMMO_RECHECK, path: [at], aim: at };
          return true;
        }
        pilot.task = "to station";
        this.setLeg(pilot, "dock", order.base.id);
        return true;
      }
      case "repair": {
        // Still being repaired when its stay ran long: it stays on, docked.
        const here = this.baseAt(ship);
        if (!here) return false;
        pilot.task = "repairing";
        pilot.record = { goal: "dock", target: here.id, stage: "travel", depart: this.clock, arrive: this.clock, path: [at], aim: at };
        return true;
      }
      case "tow":
        return this.nextTowLeg(pilot);
      case "deliverParts": {
        // Parts bought on a trade: to the station it sells them at, where its pilot sells them.
        if (!pilot.carrying) return false;
        const to = pilot.carrying.to;
        pilot.task = "to sell";
        this.setLeg(pilot, "dock", this.bases.some((base) => base.id === to) ? to : this.homeBaseOf(ship).id);
        return true;
      }
      case "trade": {
        if (!pilot.trading) return false;
        const { source } = pilot.trading;
        pilot.task = "to buy";
        this.setLeg(pilot, "trade", source === "pirate base" ? "pirate base" : "spec" in source ? source.id : String(this.deposits.indexOf(source)));
        return true;
      }
      case "haul": {
        if (pilot.sellDeposit && this.deposits.includes(pilot.sellDeposit) && this.oreIn(ship) > 0) {
          // Turned away, it sells at a deposit: a stop its pilot runs, as for a buying run.
          pilot.task = "to deposit";
          this.setLeg(pilot, "trade", String(this.deposits.indexOf(pilot.sellDeposit)));
          return true;
        }
        // Refused with nowhere better to go: it waits at home, a stay visited again every few seconds (step 6).
        if (pilot.waitingHome) return this.waitHomeLeg(pilot);
        const lowHull = (ship.hull < LOW_HULL || this.crippled(ship)) && (this.oreIn(ship) > 0 || this.canPayRepair(ship));
        // Where it sells, by what its news says each station pays, as a flown one chooses.
        if (!lowHull && !pilot.fuelLow(this)) pilot.chooseBuyer(this);
        else if (pilot.sellAt !== null && pilot.turnAwayCount === 0) pilot.sellAt = null;
        // Turned away, it tries the station it chose; otherwise the nearest.
        const bound = pilot.sellAt !== null && this.bases.some((base) => base.id === pilot.sellAt) ? pilot.sellAt : null;
        const fuelStop = bound === null ? (this.fuelStopFor(pilot) ?? null) : null;
        const goal = this.bases.find((base) => base.id === bound) ?? fuelStop ?? this.nearestBase(ship.x, ship.y);
        // One that says it isn't buying is passed over before the trip, by the same rule as flown;
        // not a stop for fuel, where it goes for the fuel whatever it pays for ore.
        if (!fuelStop && pilot.refusedAhead(this, goal.body)) {
          if (pilot.waitingHome) return this.waitHomeLeg(pilot);
          if (pilot.sellDeposit) return this.recordLeg(pilot, "haul");
          if (pilot.sellAt === null) return false;
        }
        pilot.task = "to station";
        this.setLeg(pilot, "dock", pilot.sellAt ?? goal.id);
        return true;
      }
      case "mine": {
        // Out in the field it works, with room in the hold: it mines from where it is.
        const field = this.miningFieldAt(ship.x, ship.y);
        const inField = !this.baseAt(ship) && field.id === pilot.working && Math.hypot(ship.x - field.poi.x, ship.y - field.poi.y) < field.radius;
        if (inField && this.oreIn(ship) < this.deliveryLoad(ship)) {
          this.startMining(pilot, field);
          return true;
        }
        const own = this.ownField(ship).id;
        const target = fields.some((each) => each.id === pilot.working) ? pilot.working : own;
        pilot.task = target === own ? "to field" : "to far field";
        this.setLeg(pilot, "field", target);
        return true;
      }
    }
  }

  /**
   * A record waiting at home for its ore to be bought (step 6): docked there, a stay visited again
   * every few seconds, where its dock visit sells as soon as home buys; elsewhere, a leg home.
   */
  private waitHomeLeg(pilot: DronePilot): boolean {
    const { ship } = pilot;
    const home = this.homeBaseOf(ship);
    if (this.baseAt(ship) === home) {
      const at = { x: ship.x, y: ship.y };
      pilot.task = "waiting to sell";
      pilot.record = { goal: "dock", target: home.id, stage: "travel", depart: this.clock, arrive: this.clock + AMMO_RECHECK, path: [at], aim: at };
      return true;
    }
    pilot.task = "to station";
    this.setLeg(pilot, "dock", home.id);
    return true;
  }

  /** A fresh record travelling from where the ship is to a goal, its route planned round every body. */
  private setLeg(pilot: DronePilot, goal: TripRecord["goal"], target: string): void {
    this.endStay(pilot.ship);
    const from = { x: pilot.ship.x, y: pilot.ship.y };
    const record: TripRecord = { goal, target, stage: "travel", depart: this.clock, arrive: this.clock, path: [from], aim: from };
    const { route, world } = pilot.plan(this, () => from, (t) => this.recordTargetAt(record, t));
    record.arrive = route.arrive;
    record.path = world.path;
    record.aim = world.aim;
    pilot.record = record;
  }

  /** Mines from where it is in a field until a load is due, at the rate flown ships manage. */
  private startMining(pilot: DronePilot, field: MiningField): void {
    const { ship, record } = pilot;
    this.endStay(ship);
    const want = Math.max(0, this.deliveryLoad(ship) - this.oreIn(ship));
    const perMinute = ship.model === "racer" ? this.tuning.recordOreRacer : this.tuning.recordOreFloater;
    const seconds = perMinute > 0 ? (want * 60) / perMinute : Infinity;
    const offset = { x: ship.x - field.poi.x, y: ship.y - field.poi.y };
    const start = record?.stage === "travel" ? record.arrive : this.clock;
    pilot.record = { goal: "field", target: field.id, stage: "mining", depart: start, arrive: start + seconds, path: [offset], aim: offset };
    pilot.task = "shooting";
    pilot.habit = field.id;
  }

  /** The next stop is due: what happens there, and the leg after it. */
  private recordArrived(pilot: DronePilot): void {
    const record = pilot.record!;
    const { ship } = pilot;
    const due = record.arrive;
    const at = this.recordTargetAt(record, due);
    if (record.goal === "tow" || record.goal === "block") {
      this.towArrived(pilot, record, due, at);
      return;
    }
    if (record.goal === "field" && record.stage === "travel") {
      const fields = this.miningFields();
      const field = fields.find((each) => each.id === record.target) ?? fields[0];
      // Somewhere inside it, as a flown ship would be once it had found a rock.
      const dir = this.random() * Math.PI * 2;
      const dist = field.radius * 0.6 * Math.sqrt(this.random());
      ship.x = ship.px = at.x + Math.cos(dir) * dist;
      ship.y = ship.py = at.y + Math.sin(dir) * dist;
      this.startMining(pilot, field);
      return;
    }
    if (record.goal === "field") {
      const want = Math.max(0, this.deliveryLoad(ship) - this.oreIn(ship));
      this.takeOre(ship, record.target, want);
      // Mined out before the hold was full: home with what it has, or with nothing, back to the field by its own base.
      if (this.oreIn(ship) === 0) pilot.working = this.ownField(ship).id;
      else if (this.oreIn(ship) < this.deliveryLoad(ship)) pilot.startHauling();
      this.nextLegAt(pilot, due);
      return;
    }
    if (record.goal === "dock") {
      const base = this.recordBase(record);
      this.stayAt(ship, base.body);
      const stay = this.dockVisit(pilot);
      // A wanted one settles up out of what the visit just sold (`docs/wanted-plan.md`, step 4).
      this.payWantedFine(ship);
      this.nextLegAt(pilot, due + stay);
      return;
    }
    // A buying run: it buys there as a flown ship would, and its pilot takes it from there. At a
    // station that's in its dock.
    const source = pilot.trading?.source;
    const station = source && source !== "pirate base" && "spec" in source ? source : null;
    if (station) {
      this.stayAt(ship, station.body);
    } else {
      ship.x = ship.px = at.x;
      ship.y = ship.py = at.y;
    }
    pilot.update(this);
    this.payWantedFine(ship);
    if (pilot.trading && record.goal === "trade") pilot.trading = null;
    this.nextLegAt(pilot, due);
  }

  /** The next leg, setting out at a time already past (a stop that fell due between ticks). */
  /**
   * A tow ship's next leg out of view: a block to its site, a whole rock to a refinery, or off to
   * fetch one. Answers whether it set a leg; false leaves it to fly as ordinary traffic.
   */
  private nextTowLeg(pilot: DronePilot): boolean {
    const { ship } = pilot;
    const held = ship.tow;
    if (held) {
      if (isBlock(held)) {
        if (!this.siteOpen(held.site)) return false;
        const base = this.projectBase(held.site);
        this.startTowLeg(pilot, "block", base?.id ?? this.nearestBase(held.x, held.y).id, "block");
        return true;
      }
      pilot.towBase = pilot.refineryFor(this);
      this.startTowLeg(pilot, "tow", pilot.towBase.id, "rock");
      return true;
    }
    const job = this.blockJobFor(ship);
    if (job) {
      this.startTowLeg(pilot, "block", job.base.id);
      return true;
    }
    // Off to a field: the one it works, or one picked the way a flown ship picks it.
    if (!this.miningFields().some((field) => field.id === pilot.working)) pilot.working = pilot.pickField(this).id;
    this.startTowLeg(pilot, "tow", pilot.working);
    return true;
  }

  /** Sets a tow or block record off on a leg, the route planned round every body as any record's is. */
  private startTowLeg(pilot: DronePilot, goal: "tow" | "block", target: string, hauling?: "rock" | "block"): void {
    const { ship } = pilot;
    this.endStay(ship);
    const from = { x: ship.x, y: ship.y };
    const site = hauling === "block" && ship.tow && isBlock(ship.tow) ? ship.tow.site : undefined;
    const record: TripRecord = { goal, target, stage: "travel", depart: this.clock, arrive: this.clock, path: [from], aim: from, hauling, site };
    const { route, world } = pilot.plan(this, () => from, (t) => this.recordTargetAt(record, t));
    record.arrive = route.arrive;
    record.path = world.path;
    record.aim = world.aim;
    pilot.record = record;
    pilot.task = goal === "block" ? "carrying a block" : "towing";
  }

  /** A tow or block record's stop: take a rock or block, or put the one it carries where it belongs. */
  private towArrived(pilot: DronePilot, record: TripRecord, due: number, at: { x: number; y: number }): void {
    const { ship } = pilot;
    if (!record.hauling) {
      ship.x = ship.px = at.x;
      ship.y = ship.py = at.y;
      if (record.goal === "tow") {
        const rock = this.takeWholeRock(record.target, 1);
        if (!rock) {
          // Nothing big enough: it mines a load the old way, with guns and no tractor.
          const field = this.miningFields().find((each) => each.id === record.target) ?? this.ownField(ship);
          this.startMining(pilot, field);
          return;
        }
        rock.x = rock.px = ship.x;
        rock.y = rock.py = ship.y;
        rock.held = "tow";
        rock.releasedBy = ship;
        ship.tow = rock;
        pilot.towBase = pilot.refineryFor(this);
        this.startTowLeg(pilot, "tow", pilot.towBase.id, "rock");
        return;
      }
      // A block job at the base: the block waiting at its pad, in the clamp. One it has already
      // taken is the one it takes; otherwise it buys one.
      const base = this.recordBase(record);
      const job = this.blockJobFor(ship)?.job ?? this.claimBlockJob(ship, base, this.tuning.trafficBuffer);
      if (!job) {
        this.nextLegAt(pilot, due);
        return;
      }
      const pad = this.blockSpot(base);
      ship.x = ship.px = pad.x;
      ship.y = ship.py = pad.y;
      const block = this.makeBlock(base, job.site, pad.x, pad.y);
      block.carrier = ship;
      block.payer = job.payer;
      block.held = "tow";
      this.blocks.push(block);
      ship.tow = block;
      this.startTowLeg(pilot, "block", base.id, "block");
      return;
    }
    if (record.goal === "block") {
      const block = ship.tow;
      if (block && isBlock(block)) {
        ship.tow = null;
        this.placeBlock(block);
      }
      // Back to the dock for its stay: repair, shop, and the next job.
      this.dockStay(pilot, this.recordBase(record));
      return;
    }
    // A whole rock at the refinery: it goes in if the pad is free, else the record waits by it.
    const base = this.recordBase(record);
    if (this.catchBusy(base)) {
      pilot.task = "waiting for the refinery";
      record.depart = record.arrive = this.clock;
      record.path = [{ x: ship.x, y: ship.y }];
      record.aim = { x: ship.x, y: ship.y };
      record.arrive = this.clock + 5;
      return;
    }
    const rock = ship.tow;
    if (rock && !isBlock(rock)) {
      ship.tow = null;
      rock.releasedBy = ship;
      this.takeIn(base, rock);
    }
    this.dockStay(pilot, base);
  }

  /** A record's stay at a base's dock, decided next: repair, shop, and whether it has a job to carry. */
  private dockStay(pilot: DronePilot, base: Base): void {
    const at = { x: pilot.ship.x, y: pilot.ship.y };
    pilot.record = { goal: "dock", target: base.id, stage: "travel", depart: this.clock, arrive: this.clock, path: [at], aim: at };
  }

  /**
   * Takes the biggest rock worth towing out of a field, lapped first if it has never been woken,
   * as mining one does. It leaves the field's own list, and comes into the world held.
   */
  private takeWholeRock(fieldId: string, minTier: number): Rock | null {
    const sleeping = this.sleeping.get(fieldId);
    if (sleeping) this.freshen(sleeping);
    const rocks = sleeping
      ? sleeping.rocks
      : this.rocks.filter((rock) => this.miningFieldAt(rock.x, rock.y).id === fieldId);
    let best: Rock | null = null;
    for (const rock of rocks) {
      if (rock.held || rock.arriving || rock.tier < minTier) continue;
      if (!best || rock.tier > best.tier) best = rock;
    }
    if (!best) return null;
    if (!sleeping) return best;
    sleeping.rocks.splice(sleeping.rocks.indexOf(best), 1);
    // Out of the field's turning frame, into the world where the field is now.
    const field = this.miningFields().find((each) => each.id === fieldId);
    if (!field) return best;
    const { poi } = field;
    const cos = Math.cos(poi.rotation);
    const sin = Math.sin(poi.rotation);
    const { x, y, vx, vy } = best;
    best.x = best.px = poi.x + x * cos - y * sin;
    best.y = best.py = poi.y + x * sin + y * cos;
    best.vx = vx * cos - vy * sin;
    best.vy = vx * sin + vy * cos;
    best.angle = best.prevAngle = best.angle + poi.rotation;
    this.rocks.push(best);
    return best;
  }

  private nextLegAt(pilot: DronePilot, depart: number): void {
    this.nextLeg(pilot);
    const record = pilot.record!;
    const shift = Math.max(0, depart - this.clock);
    record.depart += shift;
    record.arrive += shift;
  }

  /**
   * A stay at the dock, run by the dock and the pilot as for a flown ship, but all at once:
   * it unloads, repairs, shops and picks where to go next. Returns how long it took.
   */
  private dockVisit(pilot: DronePilot): number {
    const { ship } = pilot;
    const most = Math.round(120 / TICK);
    let ticks = 0;
    pilot.newStay();
    // A record's stay is all at once, so it swaps news whether or not it was here last.
    ship.newsFrom = null;
    this.swapNews(ship);
    do {
      pilot.update(this);
      this.unloadOre(ship, TICK);
      this.repairHull(ship, TICK);
      this.refuel(ship);
      ticks++;
    } while ((this.oreIn(ship) > 0 || this.canRepair(ship) || this.canRefuel(ship)) && ticks < most && !pilot.leavesStop);
    // Its boxes topped up from the dock's real stock, once the ore is sold. Still dry, it looks for
    // what to do instead, as a flown one does (ammo step 6): a job here, a move, or a wait.
    this.restockAmmo(ship);
    this.shortOfAmmo(pilot);
    // The tank is as full as the dock will make it: the same line check as a flown miner's, so a
    // move picks the next field from the new home.
    this.leaveIfShort(pilot);
    // Now the hold is empty: it shops and picks its next field. Turned away, it has chosen already.
    if (!pilot.leavesStop) pilot.update(this);
    return ticks * TICK;
  }

  /**
   * Breaks rocks in a field until they've given about `want` ore on average, as mining them
   * would, and puts it in the ship's bay: plain ore, and what the field drops, rolled per broken
   * rock as breaking it in view rolls them (`docs/laser-plan.md`, step 8). Returns how much went
   * in: fewer if the field runs out or the bay fills.
   */
  private takeOre(ship: Ship, fieldId: string, want: number): number {
    // A field without drops draws nothing more from the random stream, so seeded runs stay as they were.
    const drops = this.dropsOf(fieldId);
    const dropped = new Map<PartId, number>();
    let droppedAll = 0;
    const sleeping = this.sleeping.get(fieldId);
    if (sleeping) this.freshen(sleeping);
    const rocks = sleeping ? sleeping.rocks : this.rocks;
    const mine = (rock: Rock) => !rock.arriving && (sleeping !== undefined || this.miningFieldAt(rock.x, rock.y).id === fieldId);
    let given = 0;
    for (let broken = 0; given < want && broken < 1000; broken++) {
      const start = Math.floor(this.random() * rocks.length);
      let index = -1;
      for (let i = 0; i < rocks.length; i++) {
        const each = (start + i) % rocks.length;
        if (mine(rocks[each])) {
          index = each;
          break;
        }
      }
      if (index < 0) break;
      const [rock] = rocks.splice(index, 1);
      given += (rock.tier + 1) * this.tuning.oreChance;
      if (drops) {
        for (let i = 0; i <= rock.tier; i++) {
          for (const drop of drops) {
            if (this.random() >= drop.chance) continue;
            dropped.set(drop.item as PartId, (dropped.get(drop.item as PartId) ?? 0) + 1);
            droppedAll++;
            given++;
          }
        }
      }
      if (rock.tier === 0) continue;
      const pieces = 2 + Math.floor(this.random() * 2);
      const offset = TIER_RADIUS[rock.tier - 1] / Math.sin(Math.PI / pieces);
      for (let i = 0; i < pieces; i++) {
        const dir = (i / pieces) * Math.PI * 2;
        rocks.push(this.makeRock(rock.tier - 1, rock.x + Math.cos(dir) * offset, rock.y + Math.sin(dir) * offset, rock.vx, rock.vy));
      }
    }
    // The ore aboard comes from this field, for the news a sale puts up.
    if (given > 0) ship.oreField = fieldId;
    // The drops go in first, as they're caught with the ore in view; the plain ore fills what's left of the load.
    let placed = 0;
    for (const [id, n] of dropped) {
      const put = this.placeInBay(ship, id, n);
      if (put > 0) this.flow(id, put);
      placed += put;
    }
    const plain = this.placeInBay(ship, PLAIN_ORE, Math.floor(given - droppedAll + 1e-9));
    if (plain > 0) this.flow(PLAIN_ORE, plain);
    placed += plain;
    this.chargeMining(ship, placed);
    return placed;
  }

  /**
   * Ammo step 6 (`docs/ammo-plan.md`): a record's mining stay is charged the rounds flown traffic
   * fires for that much ore (`recordShotsPerOre`), the guns' own boxes first, then the bay's. It
   * never runs dry out there, as its tank doesn't: it pays what it has, and its dock visit restocks.
   */
  private chargeMining(ship: Ship, ore: number): void {
    const rounds = Math.round(ore * this.tuning.recordShotsPerOre);
    if (rounds <= 0) return;
    for (const id of this.consumedBy(ship)) {
      const take = Math.min(rounds, Math.floor(this.chargesAboard(ship, id) + 1e-9));
      if (take > 0) this.useCharges(ship, id, take);
    }
  }

  /**
   * Where a record puts its ship now: along its route, or at its spot in the field it mines. The
   * fuel it burned getting there is metered by how far it moved, so a leg re-planned without
   * moving a step costs nothing, and a trip costs the burn its hull makes for that much path.
   */
  private placeRecord(record: TripRecord, ship: Ship): void {
    const from = { x: ship.x, y: ship.y };
    this.putRecord(record, ship);
    // What it carries hangs where the clamp would hold it.
    if (ship.tow) this.placeTow(ship, ship.tow);
    // A damaged tank leaks out there too: a record's fitting changes only when it's woken.
    this.leakFuel(ship, TICK);
    if (record.stage !== "travel") return;
    const moved = Math.hypot(ship.x - from.x, ship.y - from.y);
    this.burnTanks(ship, (moved / 1000) * this.fuelPerLength(ship));
  }

  /** Where a record's ship goes this tick: along its route, or at its spot in the field it mines. */
  private putRecord(record: TripRecord, ship: Ship): void {
    ship.px = ship.x;
    ship.py = ship.y;
    // Docked at a lane's end: in its dock, wherever the station has turned to.
    if (record.stage === "docked") {
      const at = this.dockPoint(false, this.recordBase(record).body, ship);
      ship.x = at.x;
      ship.y = at.y;
      return;
    }
    if (record.stage === "mining") {
      const field = this.recordTargetAt(record, this.clock);
      ship.x = field.x + record.path[0].x;
      ship.y = field.y + record.path[0].y;
      return;
    }
    const { path } = record;
    const span = record.arrive - record.depart;
    const share = span > 0 ? Math.min(1, Math.max(0, (this.clock - record.depart) / span)) : 1;
    let length = 0;
    for (let i = 1; i < path.length; i++) length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    let left = share * length;
    let x = path[path.length - 1].x;
    let y = path[path.length - 1].y;
    for (let i = 1; i < path.length; i++) {
      const piece = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      if (left <= piece && piece > 0) {
        x = path[i - 1].x + ((path[i].x - path[i - 1].x) * left) / piece;
        y = path[i - 1].y + ((path[i].y - path[i - 1].y) * left) / piece;
        break;
      }
      left -= piece;
    }
    // Wherever the target has really got to, it ends up there.
    const target = this.recordTargetAt(record, this.clock);
    ship.x = x + share * (target.x - record.aim.x);
    ship.y = y + share * (target.y - record.aim.y);
    // The route's straight pieces cut the corners of its curve round a body: never inside.
    for (const body of this.bodies) {
      const circle = this.keepOutAt(body);
      const dx = ship.x - circle.x;
      const dy = ship.y - circle.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= circle.radius || distance === 0) continue;
      ship.x = circle.x + (dx / distance) * circle.radius * 1.001;
      ship.y = circle.y + (dy / distance) * circle.radius * 1.001;
    }
    // Never inside a place it goes round (`docs/navigation-plan.md`): its path planned round them as
    // they stood when it set out, and a cloud may have drifted over it since.
    this.leavePlaces(ship, path, target);
  }

  /** The camera has come near: it's a flown ship again, from wherever its record has it. */
  private wakeRecord(pilot: DronePilot): void {
    const record = pilot.record!;
    const { ship } = pilot;
    if (record.stage === "mining") {
      // What it has mined so far.
      const span = record.arrive - record.depart;
      const share = span > 0 && Number.isFinite(span) ? Math.max(0, (this.clock - record.depart) / span) : 0;
      this.takeOre(ship, record.target, Math.floor(share * Math.max(0, this.deliveryLoad(ship) - this.oreIn(ship))));
    }
    if (record.stage === "travel" && this.navPlaces().length > 0 && this.insideAvoided(ship.x, ship.y, this.recordTargetAt(record, this.clock))) this.navWokeInside++;
    pilot.record = null;
    ship.px = ship.x;
    ship.py = ship.y;
    ship.vx = ship.vy = 0;
    this.wakeStay(ship);
    // A load it carried through the record is already in its clamp: put it where it hangs, flown.
    if (ship.tow) this.placeTow(ship, ship.tow);
  }

  /**
   * What the player is watching, as of the last drawn frame: the camera's centre and the
   * half-diagonal of the screen around it. The game sets it each frame; tests, no-player runs
   * and the bots never do, and for them the viewer stays the ship.
   */
  private view: { x: number; y: number; reach: number } | null = null;
  /** The camera is on another ship while the player's is still being played: see `setView`. */
  private shipToo = false;

  /**
   * The game hands over what the camera shows, so what's awake follows it, not just the ship.
   * `shipToo`: the player's ship keeps what's round it awake as well, for watching another ship while
   * the bot flies this one (`docs/watch-mode-plan.md`, step 2).
   */
  setView(view: { x: number; y: number; reach: number } | null, shipToo = false): void {
    this.view = view;
    this.shipToo = shipToo;
  }

  /** How far a point is from the camera, or from the player's ship where that keeps the world awake too. */
  private fromViewer(x: number, y: number): number {
    const viewer = this.viewer();
    const distance = Math.hypot(x - viewer.x, y - viewer.y);
    return this.shipToo ? Math.min(distance, Math.hypot(x - this.ship.x, y - this.ship.y)) : distance;
  }

  /**
   * Where the camera is: on the ship, or wherever the game says it is watching (the wreck, the
   * pod riding home, the lead at speed). What's awake follows it.
   */
  viewer(): { x: number; y: number } {
    return this.view ?? this.ship;
  }

  /**
   * Whether a point, or a disc of `radius` round it, is on the screen the game last drew, plus
   * `VIEW_MARGIN`: nothing there sleeps, becomes a record or is forgotten. With no view set
   * (tests, no-player runs, the bots) nothing is, and every rule keeps its distance alone.
   */
  inView(x: number, y: number, radius = 0): boolean {
    const { view } = this;
    return view !== null && Math.hypot(x - view.x, y - view.y) < view.reach + VIEW_MARGIN + radius;
  }

  /**
   * How far a new thing must start from the viewer to be out of sight: clear of the player by
   * the usual distance, and of the whole screen when the game has said what it shows.
   */
  private clearOfView(): number {
    return Math.max(INFLOW_CLEAR_OF_PLAYER, (this.view?.reach ?? 0) + 200);
  }

  /**
   * Puts to sleep every field the camera and every ship have left, and wakes every sleeping
   * field one of them has come near. Ships keep a field awake only until they're trip
   * records themselves: then only the camera will.
   */
  private sleepAndWake(): void {
    const fields = this.miningFields();
    const ships = this.fieldWakers();
    const near = (field: MiningField, distance: number): boolean => {
      const reach = field.radius + distance;
      const within = (at: { x: number; y: number }) => Math.hypot(at.x - field.poi.x, at.y - field.poi.y) < reach;
      return this.fromViewer(field.poi.x, field.poi.y) < reach || this.inView(field.poi.x, field.poi.y, field.radius) || ships.some(within);
    };
    const falling: MiningField[] = [];
    for (const field of fields) {
      const sleeping = this.sleeping.get(field.id);
      if (sleeping) {
        if (near(field, FIELD_WAKE_DISTANCE)) this.wakeField(field, sleeping);
      } else if (!near(field, FIELD_SLEEP_DISTANCE)) {
        falling.push(field);
      }
    }
    // Only awake fields have rocks out in the world to sort.
    if (falling.length > 0) this.sleepFields(fields.filter((field) => !this.sleeping.has(field.id)), falling);
  }

  /**
   * The flown ships that keep a field awake: all but the lane haulers, which only pass through and
   * wait at docks, mining nothing. A field they're in sleeps unless the camera or a miner is near,
   * so four haulers parked at four stations don't keep four fields of rocks moving.
   */
  private fieldWakers(): Ship[] {
    return [...this.drones, ...this.traffic.filter((pilot) => !pilot.record), ...this.fighters.filter((pilot) => !pilot.record)].map((pilot) => pilot.ship);
  }

  private sleepFields(fields: MiningField[], falling: MiningField[]): void {
    const kept: Rock[] = [];
    const asleep = new Map(falling.map((field) => [field, [] as Rock[]]));
    for (const rock of this.rocks) {
      // A held rock is nowhere near its field: it stays out of the sleeping with nothing done to it.
      if (rock.held) {
        kept.push(rock);
        continue;
      }
      const field = fields[this.fieldAt(fields, rock.x, rock.y)];
      const into = asleep.get(field);
      if (!into) {
        kept.push(rock);
        continue;
      }
      const { poi } = field;
      const cos = Math.cos(-poi.rotation);
      const sin = Math.sin(-poi.rotation);
      const dx = rock.x - poi.x;
      const dy = rock.y - poi.y;
      const { vx, vy } = rock;
      rock.x = rock.px = dx * cos - dy * sin;
      rock.y = rock.py = dx * sin + dy * cos;
      rock.vx = vx * cos - vy * sin;
      rock.vy = vx * sin + vy * cos;
      rock.angle = rock.prevAngle = rock.angle - poi.rotation;
      into.push(rock);
    }
    this.rocks = kept;
    for (const [field, rocks] of asleep) this.sleeping.set(field.id, { id: field.id, since: this.clock, rocks });
  }

  /**
   * Brings a field's rocks back where they were in its frame, so a gap shot in it is still
   * there, plus the rocks that would have drifted in while it slept. Those arrive already
   * settled in the field, out where nobody is looking.
   */
  private wakeField(field: MiningField, sleeping: SleepingField): void {
    this.freshen(sleeping);
    this.sleeping.delete(field.id);
    const { poi } = field;
    const cos = Math.cos(poi.rotation);
    const sin = Math.sin(poi.rotation);
    for (const rock of sleeping.rocks) {
      const { x, y, vx, vy } = rock;
      rock.x = rock.px = poi.x + x * cos - y * sin;
      rock.y = rock.py = poi.y + x * sin + y * cos;
      rock.vx = vx * cos - vy * sin;
      rock.vy = vx * sin + vy * cos;
      rock.angle = rock.prevAngle = rock.angle + poi.rotation;
      this.rocks.push(rock);
    }
    const extra = this.extraFields.find((each) => each.spec.id === field.id);
    const perMinute = extra?.spec.rockInflow ?? 0;
    const drift = extra?.spec.rockDrift ?? 0;
    const room = field.full - sleeping.rocks.length;
    const grown = Math.min(room, Math.floor(((this.clock - sleeping.since) * perMinute) / 60));
    const viewer = this.viewer();
    const clear = this.clearOfView();
    for (let i = 0; i < grown; i++) {
      // Clear of the camera, should it have jumped right into the field.
      for (let attempt = 0; attempt < 8; attempt++) {
        const dist = field.radius * Math.sqrt(this.random());
        const dir = this.random() * Math.PI * 2;
        const x = poi.x + Math.cos(dir) * dist;
        const y = poi.y + Math.sin(dir) * dist;
        if (Math.hypot(x - viewer.x, y - viewer.y) < clear) continue;
        const speed = drift * this.random();
        const heading = this.random() * Math.PI * 2;
        this.rocks.push(this.makeRock(INFLOW_TIER, x, y, Math.cos(heading) * speed, Math.sin(heading) * speed));
        break;
      }
    }
  }

  private driftInRocks(dt: number): void {
    const fields = this.rockFields();
    const awake = this.awakeRockFields();
    const counts = fields.map(() => 0);
    if (awake.length === 1) counts[awake[0].index] = this.rocks.length;
    else if (awake.length > 1) for (const rock of this.rocks) counts[awake[this.fieldAt(awake, rock.x, rock.y)].index]++;
    this.extraFields.forEach((extra, i) => {
      if (this.sleeping.has(extra.spec.id)) return;
      extra.inflowTimer = this.driftInto(fields[i], extra.spec.rockInflow, extra.spec.rocks, counts[i], extra.inflowTimer, dt);
    });
  }

  /** One field's inflow. Returns the timer as it stands after. */
  private driftInto(field: { poi: Poi; radius: number }, perMinute: number, most: number, count: number, timer: number, dt: number): number {
    // Clear of the camera, wherever it is: a rock doesn't appear where the player is looking.
    const ship = this.viewer();
    const clear = this.clearOfView();
    if (perMinute <= 0 || count >= most) return timer;
    timer -= (dt * perMinute) / 60;
    if (timer > 0) return timer;

    const distance = field.radius + INFLOW_START_DISTANCE;
    for (let attempt = 0; attempt < 8; attempt++) {
      const dir = this.random() * Math.PI * 2;
      const x = field.poi.x + Math.cos(dir) * distance;
      const y = field.poi.y + Math.sin(dir) * distance;
      if (Math.hypot(x - ship.x, y - ship.y) < clear) continue;
      const rock = this.makeRock(
        INFLOW_TIER,
        x,
        y,
        -Math.cos(dir) * INFLOW_SPEED,
        -Math.sin(dir) * INFLOW_SPEED,
      );
      rock.arriving = true;
      this.rocks.push(rock);
      return timer + 0.75 + this.random() * 0.5;
    }
    return timer;
  }

  /**
   * Rocks fly on as they go. One that drifts out of its field slowly is pulled gently back in. One
   * knocked out fast isn't: pulled back, it would come swinging through the lanes at speed. It
   * flies on, and after a while it's gone for good, even should it come back through the field.
   * A rock a clamp or a catch holds is in no field: nothing moves it but its holder.
   */
  private moveRocks(dt: number): void {
    // Blocks in the open drift on: no field holds them.
    for (const block of this.blocks) {
      if (block.held) continue;
      block.x += block.vx * dt;
      block.y += block.vy * dt;
      block.angle += block.spin * dt;
    }
    const { rockStraySpeed, rockStraySeconds } = this.tuning;
    const fields = this.awakeRockFields();
    let gone = false;
    for (const rock of this.rocks) {
      if (rock.held) continue;
      const { poi, radius } = fields[this.fieldAt(fields, rock.x, rock.y)];
      const outside = Math.hypot(rock.x - poi.x, rock.y - poi.y) > radius;
      if (rock.arriving) rock.arriving = outside;
      else if (rock.strayed !== undefined || (outside && Math.hypot(rock.vx, rock.vy) > rockStraySpeed)) {
        rock.strayed = (rock.strayed ?? 0) + dt;
        if (rock.strayed >= rockStraySeconds) gone = true;
      } else this.containInField(rock, poi, radius, dt);
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
    }
    if (gone) this.rocks = this.rocks.filter((rock) => (rock.strayed ?? 0) < rockStraySeconds);
  }

  /** Whether a ship's tractor beam is working: fitted, and room in the bay for a piece of ore. */
  tractorOn(ship: Ship): boolean {
    // The usual hull has neither: this runs for every ship every tick, so it says no cheaply.
    if (!hasSubtype(ship, "cone") && !hasSubtype(ship, "allRound")) return false;
    // A bay drone holds nothing itself: its beam is on while its owner has room for what it throws.
    if (ship.owner && this.isBayDrone(ship)) return this.cargoSpace(ship.owner) > 0 && tractorMounts(ship).length > 0;
    return (ship === this.ship ? this.intakeOpen(ship) : this.cargoSpace(ship) > 0) && tractorMounts(ship).length > 0;
  }

  /** How wide one tractor's beam catches, in degrees: the all-round tractor's all the way round. */
  tractorCone(tractor: PartId): number {
    return subtypeOf(tractor) === "allRound" ? 360 : this.tuning.tractorCone;
  }

  // Bay drones (`docs/drone-bay-plan.md`): gear that launches from a drone bay and works round its ship.

  /** Whether a ship is a bay drone, out of another ship's drone bay. */
  isBayDrone(ship: Ship): boolean {
    return this.bayDrones.length > 0 && this.bayDrones.some((pilot) => pilot.ship === ship);
  }

  /**
   * A bay drone and its own side: shots pass between them, and neither stands in the other's line
   * of fire. The wingmen aren't in it: only a drone and the ships it shares an owner with.
   */
  private sameSide(a: Ship, b: Ship): boolean {
    if (this.bayDrones.length === 0) return false;
    return (this.isBayDrone(a) || this.isBayDrone(b)) && this.ownerRoot(a) === this.ownerRoot(b);
  }

  /** The drone bays a ship has working: each one's mount, its module and how many drones it carries. */
  droneBays(ship: Ship): { mount: Mount; module: Module; capacity: number }[] {
    if (!hasSubtype(ship, "droneBay")) return [];
    const bays: { mount: Mount; module: Module; capacity: number }[] = [];
    for (const mount of hullMounts(ship.model)) {
      const module = ship.fit[mount.id];
      if (!works(module)) continue;
      const capacity = partOf(module.part).drones ?? 0;
      if (capacity > 0) bays.push({ mount, module, capacity });
    }
    return bays;
  }

  /** A ship's drones out flying, from every bay or from one. */
  dronesOutOf(ship: Ship, mount?: MountId): CollectorPilot[] {
    return this.bayDrones.filter((pilot) => pilot.ship.owner === ship && (mount === undefined || pilot.mount === mount));
  }

  /**
   * Room for one more drone in a bay: what it carries, less the drones aboard and those out from
   * it, whose places are kept for them. `coming` is a drone out from it that's coming home.
   */
  droneRoom(ship: Ship, mount: MountId, coming?: CollectorPilot): number {
    const module = ship.fit[mount];
    if (!module || module.wear >= 1) return 0;
    const capacity = partOf(module.part).drones ?? 0;
    const out = this.bayDrones.filter((pilot) => pilot !== coming && pilot.ship.owner === ship && pilot.mount === mount).length;
    return Math.max(0, capacity - (module.drones?.length ?? 0) - out);
  }

  /** Whether a mount's drone bay has drones aboard or out: it can't come off until it has none. */
  private dronesBusy(ship: Ship, mount: MountId): boolean {
    return (ship.fit[mount]?.drones?.length ?? 0) > 0 || (this.bayDrones.length > 0 && this.dronesOutOf(ship, mount).length > 0);
  }

  /** What a drone item's own tanks hold, full: its hull's default tanks. */
  droneTankOf(item: PartId): number {
    return droneTankCapacity(item);
  }

  /**
   * V: sends a ship's drones out, or calls every one home. Nothing happens with no drone aboard a
   * bay and none out, and they don't go out from a dock. True when it changed something.
   */
  toggleDrones(ship: Ship = this.ship): boolean {
    const aboard = this.droneBays(ship).reduce((sum, bay) => sum + (bay.module.drones?.length ?? 0), 0);
    if (aboard + this.dronesOutOf(ship).length === 0) return false;
    if (ship.riding) {
      this.say("Drones stay in while you ride");
      return false;
    }
    if (!ship.dronesOut && this.rawDockedAt(ship)) {
      if (ship === this.ship) this.say("Drones stay in at a dock");
      return false;
    }
    ship.dronesOut = !ship.dronesOut;
    if (ship === this.ship) this.say(ship.dronesOut ? "Drones out" : "Drones in");
    return true;
  }

  /** Calls a ship's drones home: a dock or a course waits for them. */
  recallDrones(ship: Ship): void {
    if (!ship.dronesOut) return;
    ship.dronesOut = false;
    if (ship === this.ship) this.say("Waiting for drones");
  }

  /**
   * Whether a ship has a drone out that can still come home: one with fuel (or fuel off) that isn't
   * going up. Docking and a course wait for these; a dry one is left to be picked up.
   */
  dronesAway(ship: Ship): boolean {
    if (this.bayDrones.length === 0) return false;
    return this.bayDrones.some((pilot) => pilot.ship.owner === ship && this.canComeHome(pilot.ship));
  }

  private canComeHome(drone: Ship): boolean {
    return drone.critical <= 0 && drone.hull > 0 && (!this.tuning.fuel || drone.fuel > 0);
  }

  /**
   * Whether a drone is on its way home: called in, its owner gone, or too little fuel left to work
   * and still get back (its trip home and a quarter of its tank). Once low, it stays bound home.
   */
  droneHeadsHome(pilot: CollectorPilot): boolean {
    const { ship } = pilot;
    const owner = ship.owner;
    if (!owner || !owner.dronesOut || pilot.low) return true;
    if (!this.tuning.fuel) return false;
    const home = this.droneHomeSpot(pilot);
    const trip = (Math.hypot(home.x - ship.x, home.y - ship.y) / 1000) * this.fuelPerLength(ship);
    if (ship.fuel < trip + tankCapacity(ship) * DRONE_FUEL_MARGIN) pilot.low = true;
    return pilot.low;
  }

  /** Where a drone docks, now and a tick ago: the spot of the bay it goes into on its owner. */
  droneHomeSpot(pilot: CollectorPilot): { x: number; y: number; px: number; py: number } {
    const owner = pilot.ship.owner;
    if (!owner) return { x: pilot.ship.x, y: pilot.ship.y, px: pilot.ship.px, py: pilot.ship.py };
    const mount = this.droneDockMount(owner, pilot) ?? hullMounts(owner.model).find((each) => each.id === pilot.mount);
    if (!mount) return { x: owner.x, y: owner.y, px: owner.px, py: owner.py };
    const now = mountSpot(owner, mount);
    const before = mountSpot({ x: owner.px, y: owner.py, angle: owner.prevAngle }, mount);
    return { x: now.x, y: now.y, px: before.x, py: before.y };
  }

  /** The bay a drone coming home goes into: its own, with room, else the first with room, else none. */
  private droneDockMount(owner: Ship, pilot: CollectorPilot): Mount | null {
    const bays = this.droneBays(owner).filter((bay) => this.droneRoom(owner, bay.mount.id, pilot) > 0);
    return (bays.find((bay) => bay.mount.id === pilot.mount) ?? bays[0])?.mount ?? null;
  }

  /** Thrown by a drone so lately that no drone catches it again yet. */
  private freshThrow(ore: Loose): boolean {
    return ore.thrownAt !== undefined && this.clock - ore.thrownAt < this.tuning.droneThrowSeconds;
  }

  /**
   * Whether a collector may go for this ore: loose ore that's still there, nobody else's beam holds,
   * no drone has just thrown and no other drone is after, inside the work circle round its owner,
   * with room aboard the owner to take it.
   */
  collectorMayTake(pilot: CollectorPilot, ore: Loose, roomy?: boolean): boolean {
    const owner = pilot.ship.owner;
    if (!owner || !isOreItem(ore.item) || (ore.caughtBy && ore.caughtBy !== pilot.ship) || this.freshThrow(ore)) return false;
    if (Math.hypot(ore.x - owner.x, ore.y - owner.y) > this.tuning.droneWorkRadius) return false;
    // The bay's Collect tweak: targeted ore only, and with none picked the drones hold station.
    if (pickOf(owner.tweaks, DRONE_TWEAKS, "collect") === "targeted" && !owner.targets.includes(ore)) return false;
    if (this.bayDrones.some((other) => other !== pilot && other.ore === ore)) return false;
    if (!(roomy ?? this.cargoSpace(owner) > 0)) return false;
    return roomy !== undefined || this.ores.includes(ore);
  }

  /** The nearest loose ore a collector may go for, or null: none in reach, or no room aboard its owner. */
  collectorPick(pilot: CollectorPilot): Loose | null {
    const owner = pilot.ship.owner;
    if (!owner || this.cargoSpace(owner) <= 0) return null;
    let best: Loose | null = null;
    let nearest = Infinity;
    for (const ore of this.ores) {
      if (!this.collectorMayTake(pilot, ore, true)) continue;
      const distance = Math.hypot(ore.x - pilot.ship.x, ore.y - pilot.ship.y);
      if (distance < nearest) {
        nearest = distance;
        best = ore;
      }
    }
    return best;
  }

  /**
   * The throw: ore a drone's beam has pulled close is sent at its owner, at the owner's own speed
   * plus `droneThrowSpeed` straight at it, so it arrives wherever the owner coasts to. It's let go
   * and marked thrown; the owner takes it in by touch, or with its own tractor.
   */
  private throwOre(): void {
    if (this.bayDrones.length === 0) return;
    const speed = this.tuning.droneThrowSpeed;
    for (const ore of this.ores) {
      const drone = ore.caughtBy;
      const owner = drone?.owner;
      if (!drone || !owner || !this.isBayDrone(drone)) continue;
      if (Math.hypot(ore.x - drone.x, ore.y - drone.y) > DRONE_THROW_REACH) continue;
      const dx = owner.x - ore.x;
      const dy = owner.y - ore.y;
      const distance = Math.hypot(dx, dy) || 1;
      ore.vx = owner.vx + (dx / distance) * speed;
      ore.vy = owner.vy + (dy / distance) * speed;
      ore.caughtBy = null;
      ore.thrownAt = this.clock;
      for (const pilot of this.bayDrones) if (pilot.ore === ore) pilot.ore = null;
    }
  }

  /** Whether a drone in a bay is ready to go out: a hull it flies as, not destroyed, and a full tank (or fuel off). */
  private droneReady(entry: DroneAboard): boolean {
    const model = droneHull(entry.item);
    if (!model || !shipModels().includes(model) || entry.wear >= 1) return false;
    return !this.tuning.fuel || entry.fuel >= this.droneTankOf(entry.item) - 1e-6;
  }

  /**
   * Launches drones for every ship whose drones are out: one at a time, `droneLaunchGap` apart, the
   * first ready one in each working bay. A ship in a dock calls its drones in instead.
   */
  private launchDrones(): void {
    for (const owner of [this.ship, ...this.drones.map((pilot) => pilot.ship)]) {
      if (!owner.dronesOut) continue;
      if (this.rawDockedAt(owner)) {
        this.recallDrones(owner);
        continue;
      }
      if (owner.critical > 0 || this.clock < (this.droneLaunchAt.get(owner) ?? 0)) continue;
      for (const bay of this.droneBays(owner)) {
        const aboard = bay.module.drones ?? [];
        const index = aboard.findIndex((entry) => this.droneReady(entry));
        if (index < 0) continue;
        const [entry] = aboard.splice(index, 1);
        if (aboard.length === 0) delete bay.module.drones;
        this.launchDrone(owner, bay.mount, entry);
        this.droneLaunchAt.set(owner, this.clock + this.tuning.droneLaunchGap);
        break;
      }
    }
  }

  /** A drone leaves its bay as a ship of its own: at the bay's spot, moving as its owner does, with its own fuel and wear. */
  private launchDrone(owner: Ship, mount: Mount, entry: DroneAboard): CollectorPilot {
    const spot = mountSpot(owner, mount);
    const model = droneHull(entry.item)!;
    const ship = this.bareShip(spot.x, spot.y, { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: true }, model);
    ship.owner = owner;
    ship.home = owner.home;
    ship.angle = owner.angle;
    ship.prevAngle = owner.angle;
    ship.vx = owner.vx;
    ship.vy = owner.vy;
    ship.frame = owner.frame;
    ship.hull = hullMax(model) * (1 - entry.wear);
    ship.fuel = Math.max(0, entry.fuel);
    ship.tankFuel = shareTanks(ship, ship.fuel);
    const pilot = new CollectorPilot(ship, mount.id, entry.item);
    pilot.side = this.dronesOutOf(owner).length % 2 === 0 ? 1 : -1;
    this.bayDrones.push(pilot);
    return pilot;
  }

  /** What a drone out would be back in its bay: its item, its frame's wear and its fuel. */
  private droneEntry(pilot: CollectorPilot): DroneAboard {
    const { ship } = pilot;
    return { item: pilot.item, wear: Math.max(0, Math.min(0.999, 1 - ship.hull / hullMax(ship.model))), fuel: Math.max(0, ship.fuel) };
  }

  /** Puts a drone into a bay, as it comes home. False when the mount holds no drone bay with room. */
  private stowDrone(owner: Ship, mount: MountId, entry: DroneAboard): boolean {
    const module = owner.fit[mount];
    if (!module || (partOf(module.part).drones ?? 0) <= (module.drones?.length ?? 0)) return false;
    (module.drones ??= []).push({ item: entry.item, wear: entry.wear, fuel: entry.fuel });
    return true;
  }

  /** A drone out of the world for good: wrecked, or left behind. Its place in its bay is free again. */
  private loseDrone(pilot: CollectorPilot): void {
    this.bayDrones = this.bayDrones.filter((each) => each !== pilot);
    for (const ore of this.ores) if (ore.caughtBy === pilot.ship) ore.caughtBy = null;
    if (this.distress?.ship === pilot.ship) this.distress = null;
  }

  /**
   * Drones come in: one bound home docks at its bay's spot, and a dry one is taken in when its owner
   * flies onto it, each into its own bay or the first with room. One left past `oreForgetDistance`
   * from its owner is lost.
   */
  private dockDrones(): void {
    if (this.bayDrones.length === 0) return;
    for (const pilot of [...this.bayDrones]) {
      const { ship } = pilot;
      const owner = ship.owner;
      if (!owner || Math.hypot(owner.x - ship.x, owner.y - ship.y) > this.tuning.oreForgetDistance) {
        this.loseDrone(pilot);
        continue;
      }
      if (ship.critical > 0 || ship.hull <= 0) continue;
      const touching = Math.hypot(owner.x - ship.x, owner.y - ship.y) <= SHIP_RADIUS + PICKUP_MARGIN;
      // A working drone stays out, however near; one bound home, or dry, comes in.
      if (this.canComeHome(ship) && !this.droneHeadsHome(pilot)) continue;
      const mount = this.droneDockMount(owner, pilot);
      if (!mount) continue;
      const spot = mountSpot(owner, mount);
      if (!touching && Math.hypot(spot.x - ship.x, spot.y - ship.y) > DRONE_DOCK_REACH) continue;
      const entry = this.droneEntry(pilot);
      this.loseDrone(pilot);
      this.stowDrone(owner, mount.id, entry);
    }
  }

  /**
   * Drones in a bay refuel from their ship's tanks at `droneRefuelRate`, only while the ship has more
   * than the bay's Fuel reserve tweak keeps back. The fuel moves from tank to drone: nothing is made.
   */
  private refuelDrones(dt: number): void {
    if (!this.tuning.fuel) return;
    for (const owner of [this.ship, ...this.drones.map((pilot) => pilot.ship)]) {
      const bays = this.droneBays(owner);
      if (bays.length === 0) continue;
      const reserve = this.droneReserve(owner) * tankCapacity(owner);
      for (const bay of bays) {
        for (const entry of bay.module.drones ?? []) {
          this.settleTanks(owner);
          const give = Math.min(this.droneTankOf(entry.item) - entry.fuel, this.tuning.droneRefuelRate * dt, owner.fuel - reserve);
          if (give <= 0) continue;
          this.drainTanks(owner, give);
          entry.fuel += give;
        }
      }
    }
  }

  /** The share of its tanks a ship keeps back from its drones: the drone bay's Fuel reserve tweak. */
  droneReserve(ship: Ship): number {
    const share = Number(pickOf(ship.tweaks, DRONE_TWEAKS, "reserve")) / 100;
    return Number.isFinite(share) ? Math.max(0, Math.min(1, share)) : 0.5;
  }

  /** Sets a drone bay tweak: one set per ship, as the cargo bay's are. */
  setDroneTweak(ship: Ship, tweakId: string, optionId: string): boolean {
    return setTweakPick(ship.tweaks, DRONE_TWEAKS, tweakId, optionId);
  }

  /**
   * Moves a drone item into a drone bay, from the bay grid, a loose block or the locker: the bay on
   * `mount`, or the first with room. Where fitting works, as moving anything does. False with no room.
   */
  droneIn(ship: Ship, from: ItemPlace, mount?: MountId): boolean {
    const item = this.itemAt(ship, from);
    if (!item || from.at === "mount" || !this.fitsHere(ship) || !droneHull(item.part) || !this.canTake(ship, from)) return false;
    const bays = this.droneBays(ship).filter((bay) => (mount === undefined || bay.mount.id === mount) && this.droneRoom(ship, bay.mount.id) > 0);
    if (bays.length === 0) return false;
    this.takeItem(ship, from);
    // It comes in empty, and fills from the ship's tanks.
    this.stowDrone(ship, bays[0].mount.id, { item: item.part, wear: item.wear, fuel: 0 });
    return true;
  }

  /**
   * Takes a drone out of a bay into the cargo grid (at `at`, or wherever it fits) or the locker.
   * An item holds no fuel: what its tank had goes back into the ship's tanks, and what they have no
   * room for is lost, booked in the ledger.
   */
  droneOut(ship: Ship, mount: MountId, index: number, to: "hold" | "locker" = "hold", at?: Spot): boolean {
    const aboard = ship.fit[mount]?.drones;
    const entry = aboard?.[index];
    if (!aboard || !entry || !this.fitsHere(ship)) return false;
    const module: Module = { part: entry.item, wear: entry.wear };
    // Placed for a moment in the bay it came out of, then moved where it goes like any item.
    aboard.splice(index, 1);
    if (aboard.length === 0) delete ship.fit[mount]!.drones;
    const spot = to === "hold" && !at ? this.holdSpotFor(ship, module) : null;
    let done = false;
    if (spot) {
      ship.hold.push(spot);
      done = true;
    } else if (at || to === "locker") {
      ship.hold.push({ module, x: -1000, y: -1000, turned: false });
      const place: ItemPlace = { at: "hold", index: ship.hold.length - 1 };
      done = to === "hold" ? this.toHold(ship, place, at) : this.toLocker(ship, place, at);
      if (!done) ship.hold.pop();
    }
    if (!done) {
      (ship.fit[mount]!.drones ??= []).splice(index, 0, entry);
      return false;
    }
    if (entry.fuel > 0) {
      const poured = this.pourIn(ship, entry.fuel);
      if (entry.fuel - poured > 0) this.flow(FUEL, -(entry.fuel - poured));
    }
    return true;
  }

  /**
   * For the dev panel (`?dev`): a drone bay on the ship's first drone bay mount, filled with full
   * drones of the first drone item. What was on the mount goes into the bay grid, or adrift.
   */
  devGiveDroneBay(ship: Ship = this.ship): string | null {
    const bays = definitionsOf("droneBay");
    let bay: PartId | undefined;
    const mount = hullMounts(ship.model).find((each) => (bay = bays.find((part) => mountTakes(each, part.id))?.id) !== undefined);
    if (!mount || !bay) return `The ${hullName(ship.model).toLowerCase()} has no drone bay mount`;
    const drone = ITEMS.find((item) => item.type === "drone" && droneHull(item.id));
    if (!drone) return "No drone in the items file";
    const old = ship.fit[mount.id];
    if (!old || subtypeOf(old.part) !== "droneBay") {
      if (old && this.dronesBusy(ship, mount.id)) return "That bay has drones out";
      if (old) {
        const spot = this.holdSpotFor(ship, old);
        if (spot) ship.hold.push(spot);
        else this.setAdrift(ship, old, 25);
      }
      ship.fit[mount.id] = { part: bay, wear: 0 };
      refresh(ship);
    }
    const id = drone.id as PartId;
    for (let room = this.droneRoom(ship, mount.id); room > 0; room--) this.stowDrone(ship, mount.id, { item: id, wear: 0, fuel: this.droneTankOf(id) });
    return null;
  }

  // The clamp: one outside thing held and flown with the ship (docs/clamp-tow-plan.md).

  /** The mount a ship's clamp sits on, if it has one that still works. */
  clampMount(ship: Ship): Mount | null {
    for (const mount of mountsOf(ship)) {
      const module = ship.fit[mount.id];
      if (module && subtypeOf(module.part) === "clamp" && works(module)) return mount;
    }
    return null;
  }

  /** Whether a ship carries a clamp that still works. */
  hasClamp(ship: Ship = this.ship): boolean {
    return this.clampMount(ship) !== null;
  }

  /**
   * The clamp's key: with a rock or block held it lets go, and without one it grabs the nearest
   * it can reach. Answers whether it's holding one afterwards.
   */
  toggleClamp(ship: Ship = this.ship): boolean {
    // Riding a hauler, its clamp holds nothing (`docs/lane-stops-ride-plan.md`, step 4).
    if (ship.riding) return false;
    if (ship.tow) {
      this.releaseTow(ship);
      return false;
    }
    return this.grabRock(ship);
  }

  /** Lets go of what the clamp holds, saying what becomes of it. Answers whether it let go. */
  releaseTow(ship: Ship = this.ship): boolean {
    const held = ship.tow;
    if (!held) return false;
    // What happens to it now, said at once: a hand-over shouldn't be a guess.
    const word = ship === this.ship ? this.releaseWord(held) : "";
    this.letGoTow(ship);
    if (word) this.say(word);
    return true;
  }

  /** A short word over the player's ship: what just happened, or what the autopilot is waiting for. */
  say(text: string): void {
    this.note = { text, left: NOTE_SECONDS };
  }

  /** What becomes of a rock or block let go of where it is: what takes it, or why nothing does. */
  private releaseWord(held: Rock | Block): string {
    if (isBlock(held)) {
      if (!this.siteOpen(held.site)) return "Nothing is being built here: the block drifts";
      const site = this.siteSpot(held.site);
      if (Math.hypot(held.x - site.x, held.y - site.y) > this.tuning.siteRange) return "Not at the site: the block drifts";
      return "The site is taking the block in";
    }
    let near: Base | null = null;
    let nearest = Infinity;
    for (const base of this.bases) {
      const distance = Math.hypot(held.x - base.body.x, held.y - base.body.y);
      if (distance > this.tuning.catchRange || distance >= nearest) continue;
      near = base;
      nearest = distance;
    }
    if (!near) return "Nothing here takes it: it drifts";
    const station = near;
    return this.catchBusy(station)
      ? `${this.placeName(station.body)} is still working one: it drifts on`
      : `${this.placeName(station.body)} is taking it in`;
  }

  /** Whether a station's catch is taken: its refinery is working a rock, or pulling one in. */
  catchBusy(base: Base): boolean {
    return base.refining !== null || this.rocks.some((rock) => rock.held === "catch" && rock.catcher === base.id);
  }

  /** Whether a project is still being built and in the world: a site its catch can still take blocks to. */
  siteOpen(project: Project): boolean {
    if (isBuilt(project.build)) return false;
    if ("frame" in project) return this.projectBase(project)?.growingTo === project;
    return "guns" in project ? this.batteries.includes(project) : this.deposits.includes(project);
  }

  /** Where a held rock or block's centre sits: this far from the ship's, the way the clamp looks. */
  holdDistance(held: { radius: number }): number {
    return SHIP_RADIUS + held.radius + TOW_GAP;
  }

  /**
   * The nearest rock or block with its edge within the clamp's reach of the ship's edge, or null.
   * A rock a station's catch has can be taken back (the clamp's is the stronger hold), and so can
   * a block at its site. A block another ship has taken a job for is nobody else's.
   */
  private nearestClampable(ship: Ship): Rock | Block | null {
    const { clampRange } = this.tuning;
    let best: Rock | Block | null = null;
    let nearest = Infinity;
    for (const held of [...this.rocks, ...this.blocks] as (Rock | Block)[]) {
      if (held.held === "tow") continue;
      if (isBlock(held) && held.carrier !== null && held.carrier !== ship) continue;
      const gap = Math.hypot(held.x - ship.x, held.y - ship.y) - held.radius - SHIP_RADIUS;
      if (gap > clampRange || gap >= nearest) continue;
      best = held;
      nearest = gap;
    }
    return best;
  }

  /** Grabs the nearest thing the clamp can reach, if it's slow enough; says why not when it can't. */
  private grabRock(ship: Ship): boolean {
    if (!this.hasClamp(ship)) return false;
    const held = this.nearestClampable(ship);
    if (!held) {
      if (this.grabPadBlock(ship)) return true;
      const job = this.blockJobFor(ship);
      if (job) return this.refuse(ship, `Your block waits at ${this.placeName(job.base.body)}'s block pad`);
      return this.refuse(ship, "Nothing in reach of the clamp");
    }
    // A rock the station has is already held still: taking it back is no faster than it's going.
    if (!held.held && Math.hypot(held.vx - ship.vx, held.vy - ship.vy) > this.tuning.clampSpeed) {
      return this.refuse(ship, isBlock(held) ? "That block is moving too fast to clamp" : "That rock is moving too fast to clamp");
    }
    this.holdRock(ship, held);
    return true;
  }

  /**
   * Takes the block a ship's job has waiting at a station's block pad, if the ship is by the pad:
   * a short hop off the dock counts, so a player never has to nose onto the cross itself. The job
   * becomes a body at the pad, in the clamp.
   */
  grabPadBlock(ship: Ship): boolean {
    const found = this.blockJobFor(ship);
    if (!found) return false;
    const { base, job } = found;
    const pad = this.blockSpot(base);
    if (Math.hypot(ship.x - pad.x, ship.y - pad.y) > BLOCK_PAD_REACH) return false;
    base.blocks.splice(base.blocks.indexOf(job), 1);
    const block = this.makeBlock(base, job.site, pad.x, pad.y);
    block.carrier = ship;
    block.payer = job.payer;
    this.blocks.push(block);
    this.holdRock(ship, block);
    return true;
  }

  /** Grabs one particular rock or block with the clamp, if it's in reach and slow enough. */
  grabTow(ship: Ship, held: Rock | Block): boolean {
    if (!this.hasClamp(ship) || !this.inClampReach(ship, held)) return false;
    if (isBlock(held) && held.carrier !== null && held.carrier !== ship) return false;
    if (!held.held && Math.hypot(held.vx - ship.vx, held.vy - ship.vy) > this.tuning.clampSpeed) return false;
    this.holdRock(ship, held);
    return true;
  }

  /** A word to the player about something they just did that didn't happen. */
  note: { text: string; left: number } | null = null;

  private refuse(ship: Ship, text: string): boolean {
    if (ship === this.ship) this.say(text);
    return false;
  }

  /** Takes a rock or block up in the clamp: from now on it flies where the clamp puts it. */
  private holdRock(ship: Ship, held: Rock | Block): void {
    ship.tow = held;
    held.held = "tow";
    delete held.catcher;
    this.placeTow(ship, held);
    // Picked up on the spot: it doesn't fly in from where it was.
    held.px = held.x;
    held.py = held.y;
  }

  /** Puts a held rock or block where its clamp holds it, from where the ship is now. */
  private placeTow(ship: Ship, held: Rock | Block): void {
    const mount = this.clampMount(ship);
    const angle = ship.angle + (mount ? facing(mount) : 0);
    const out = this.holdDistance(held);
    held.px = held.x;
    held.py = held.y;
    held.x = ship.x + Math.cos(angle) * out;
    held.y = ship.y + Math.sin(angle) * out;
    held.prevAngle = held.angle;
    held.angle = ship.angle;
    held.vx = ship.vx;
    held.vy = ship.vy;
  }

  /**
   * Lets go of what the clamp holds. It keeps the ship's motion at its spot, and remembers who
   * let go of it: that's who the refinery or a project's site pays. A block let go of is anyone's
   * to clamp again: the site's catch, or another ship.
   */
  letGoTow(ship: Ship): void {
    const held = ship.tow;
    ship.tow = null;
    if (!held) return;
    if (held.held === "tow") delete held.held;
    // The ship's velocity where it sits, so a turning ship carries it round with it.
    const rx = held.x - ship.x;
    const ry = held.y - ship.y;
    held.vx = ship.vx - ship.spin * ry;
    held.vy = ship.vy + ship.spin * rx;
    held.releasedBy = ship;
    if (isBlock(held)) held.carrier = null;
  }

  /**
   * Flies every held rock or block: the clamp puts it where it hangs, and it hits what it runs
   * into. Losing the clamp, or a body no longer in the world, lets it go.
   */
  private towRocks(): void {
    for (const ship of this.ships) {
      const held = ship.tow;
      if (!held) continue;
      const here = isBlock(held) ? this.blocks.includes(held) : this.rocks.includes(held);
      if (held.held !== "tow" || !here) {
        ship.tow = null;
        if (held.held === "tow") delete held.held;
        continue;
      }
      // A clamp shot off, or a ship that isn't flying, holds nothing.
      if (!this.hasClamp(ship) || ship.hull <= 0 || ship.critical > 0) {
        this.letGoTow(ship);
        continue;
      }
      this.placeTow(ship, held);
      this.towBumps(ship, held);
    }
  }

  /**
   * Everything a held rock or block runs into this tick: other rocks and blocks, ships, stations,
   * and solid ground. Its path this tick is swept, as a fast ship's is, so nothing is stepped
   * over at speed.
   */
  private towBumps(ship: Ship, held: Rock | Block): void {
    // Where the clamp carried it this tick: from where it hung to where it hangs now.
    const wasX = held.px;
    const wasY = held.py;
    const moveX = held.x - wasX;
    const moveY = held.y - wasY;
    /** Stops the pair at the point it touched, backing it off along this tick's move. */
    const touch = (t: number) => {
      ship.x -= moveX * (1 - t);
      ship.y -= moveY * (1 - t);
      if (ship.tow === held) this.placeTow(ship, held);
    };
    /** Pushes the pair out of whatever it's inside, so it isn't hit again next tick. */
    const clear = (nx: number, ny: number, depth: number) => {
      if (depth <= 0) return;
      ship.x += nx * depth;
      ship.y += ny * depth;
      if (ship.tow === held) this.placeTow(ship, held);
    };
    /** Bumps the pair against something round, if this tick's path meets it. Answers whether to go on. */
    const against = (from: Body & { px: number; py: number }, reach: number, mass: number | null): boolean => {
      const t = sweepCircle(
        wasX - from.px,
        wasY - from.py,
        moveX - (from.x - from.px),
        moveY - (from.y - from.py),
        reach,
      );
      if (t === null) return true;
      touch(t);
      const dx = held.x - from.x;
      const dy = held.y - from.y;
      const distance = Math.hypot(dx, dy);
      const nx = distance > 0 ? dx / distance : 1;
      const ny = distance > 0 ? dy / distance : 0;
      clear(nx, ny, reach - distance);
      const kept = this.towImpact(ship, held, nx, ny, from, mass);
      return kept && ship.tow === held;
    };

    for (const other of [...this.rocks, ...this.blocks] as (Rock | Block)[]) {
      if (other === held || other.held) continue;
      if (!against(other, held.radius + other.radius, this.rockMass(other))) return;
    }

    for (const other of this.ships) {
      if (other === ship) continue;
      const reach = held.radius + shipReach(other, held.x - other.x, held.y - other.y);
      if (!against(other, reach, this.shipWeight(other))) return;
    }

    for (const dock of this.docks) {
      const hit = this.stationHit(held, wasX, wasY, moveX, moveY, dock);
      if (!hit) continue;
      touch(hit.t);
      clear(hit.nx, hit.ny, hit.out);
      if (!this.towImpact(ship, held, hit.nx, hit.ny, STILL, null)) return;
      if (ship.tow !== held) return;
    }

    for (const { body, x, y, vx, vy } of this.bodySpots) {
      if (body.surface === "none") continue;
      // Where the body was when the tick began, and what it did since.
      const was = { x: x - vx * TICK, y: y - vy * TICK };
      const reach = body.radius + held.radius;
      const t = sweepCircle(wasX - was.x, wasY - was.y, moveX - (x - was.x), moveY - (y - was.y), reach);
      if (t === null) continue;
      // Deadly ground takes it as it takes loose ore.
      if (body.surface === "death") {
        this.letGoTow(ship);
        if (isBlock(held)) this.breakBlock(held);
        else this.rocks.splice(this.rocks.indexOf(held), 1);
        return;
      }
      touch(t);
      const dx = held.x - x;
      const dy = held.y - y;
      const distance = Math.hypot(dx, dy);
      const nx = distance > 0 ? dx / distance : 1;
      const ny = distance > 0 ? dy / distance : 0;
      clear(nx, ny, reach - distance);
      if (!this.towImpact(ship, held, nx, ny, { vx, vy }, null)) return;
      if (ship.tow !== held) return;
    }
  }

  /**
   * A held rock or block hits something: both are knocked apart by the closing speed and how
   * heavy each is, and over the safe speed it takes the damage, at `towDamageScale`. At no hp a
   * rock comes apart, and a block is lost. Answers whether it held together.
   */
  private towImpact(
    ship: Ship,
    held: Rock | Block,
    nx: number,
    ny: number,
    other: { vx: number; vy: number },
    otherMass: number | null,
  ): boolean {
    const { tuning } = this;
    const closing = (held.vx - other.vx) * nx + (held.vy - other.vy) * ny;
    if (closing >= 0) return true;
    // The ship and what it flies are one body: whatever it hits moves both.
    const pairInverse = 1 / Math.max(0.01, this.shipWeight(ship));
    const otherInverse = otherMass === null ? 0 : 1 / Math.max(0.01, otherMass);
    const impulse = (-(1 + tuning.bounce) * closing) / (pairInverse + otherInverse);
    ship.vx += impulse * pairInverse * nx;
    ship.vy += impulse * pairInverse * ny;
    other.vx -= impulse * otherInverse * nx;
    other.vy -= impulse * otherInverse * ny;
    // Nothing takes the damage but what's held: it's what touched.
    const damage = Math.max(0, -closing - tuning.safeImpactSpeed) * tuning.damagePerSpeed * tuning.towDamageScale;
    if (damage <= 0) return true;
    held.hp -= damage;
    if (held.hp > 0) return true;
    this.breakTow(ship, held);
    return false;
  }

  /**
   * A held rock or block comes apart. A rock's pieces are ordinary rocks, and the clamp keeps the
   * biggest one it can still reach, or holds nothing; a block is gone.
   */
  private breakTow(ship: Ship, held: Rock | Block): void {
    this.letGoTow(ship);
    if (isBlock(held)) {
      this.breakBlock(held);
      return;
    }
    const before = new Set(this.rocks);
    this.breakRock(held, ship);
    const pieces = this.rocks.filter((each) => !before.has(each)).sort((a, b) => b.radius - a.radius);
    const piece = pieces.find((each) => this.inClampReach(ship, each));
    if (piece) this.holdRock(ship, piece);
  }

  /** A block comes apart: debris for show, nothing to mine, and its parts are lost. */
  breakBlock(block: Block): void {
    const at = this.blocks.indexOf(block);
    if (at >= 0) this.blocks.splice(at, 1);
    this.events.push({ type: "break", x: block.x, y: block.y, radius: block.radius });
  }

  /** Whether a rock or block's edge is close enough to the ship's for the clamp to take it. */
  inClampReach(ship: Ship, held: { x: number; y: number; radius: number }): boolean {
    return Math.hypot(held.x - ship.x, held.y - ship.y) - held.radius - SHIP_RADIUS <= this.tuning.clampRange;
  }

  /**
   * Stations catch a rock let go of near them, one at a time, if their refinery is free, and pull
   * it in to the refinery spot. Too fast to be stopped in time, it hits the station's box as
   * anything does, and may crack on it.
   */
  private catchRocks(dt: number): void {
    for (const base of this.bases) {
      if (!this.refines(base) || this.catchBusy(base)) continue;
      const rock = this.catchable(base);
      if (!rock) continue;
      rock.held = "catch";
      rock.catcher = base.id;
    }
    for (const rock of [...this.rocks]) {
      if (rock.held !== "catch") continue;
      const base = this.bases.find((each) => each.id === rock.catcher);
      if (!base) {
        delete rock.held;
        delete rock.catcher;
        continue;
      }
      this.pullCaught(base, rock, dt);
    }
    this.catchBlocks(dt);
  }

  /** Whether a base works whole rocks: a refinery part, and a pad on its frame for it to work them on. */
  refines(base: Base): boolean {
    return hasPart(base.body, "refinery") && padOf(base.body, "refinery pad") !== null;
  }

  /** The nearest rock let go of near a station, within its catch's reach, or null. */
  private catchable(base: Base): Rock | null {
    const { catchRange } = this.tuning;
    let best: Rock | null = null;
    let nearest = catchRange;
    for (const rock of this.rocks) {
      if (rock.held || !rock.releasedBy) continue;
      const distance = Math.hypot(rock.x - base.body.x, rock.y - base.body.y);
      if (distance > nearest) continue;
      best = rock;
      nearest = distance;
    }
    return best;
  }

  /**
   * Where a caught rock is steered from here. Straight at the refinery pad when the way there is
   * clear, and otherwise a step round the station, keeping its distance: a rock let go of on the
   * dock side has to go round the station, not be pulled into its box over and over.
   */
  private catchAim(base: Base, rock: Rock): { x: number; y: number } {
    const spot = this.refinerySpot(base);
    const { body } = base;
    const dx = rock.x - body.x;
    const dy = rock.y - body.y;
    const distance = Math.hypot(dx, dy);
    // Where it lies round the station, and the pad too, in the station's own turning frame.
    const at = Math.atan2(dy, dx) - body.rotation;
    const gap = Math.atan2(Math.sin(Math.PI - at), Math.cos(Math.PI - at));
    if (Math.abs(gap) < CATCH_ALIGN) return spot;
    // A step round at its own distance, so the way stays clear of the station's box all the way.
    const step = Math.sign(gap) * Math.min(Math.abs(gap), CATCH_TURN);
    const angle = at + step + body.rotation;
    const round = Math.max(HAND_OVER_REACH, distance);
    return { x: body.x + Math.cos(angle) * round, y: body.y + Math.sin(angle) * round };
  }

  /**
   * Pulls a caught rock toward its station's refinery spot, at no more than `catchPull`, and
   * hands it to the refinery when it gets there slowly. A rock that hits the station's box takes
   * it as a ship would and may break there: its pieces are nobody's catch.
   */
  private pullCaught(base: Base, rock: Rock, dt: number): void {
    const { catchPull, clampSpeed } = this.tuning;
    const spot = this.refinerySpot(base);
    const aim = this.catchAim(base, rock);
    const dx = aim.x - rock.x;
    const dy = aim.y - rock.y;
    const distance = Math.hypot(dx, dy);
    // The speed it wants to carry at the spot: fast far out, slow by the time it's there.
    const want = Math.min(CATCH_LANDING, Math.sqrt(2 * catchPull * distance));
    const changeX = (distance > 0 ? (dx / distance) * want : 0) - rock.vx;
    const changeY = (distance > 0 ? (dy / distance) * want : 0) - rock.vy;
    const change = Math.hypot(changeX, changeY);
    const most = catchPull * dt;
    const share = change > most ? most / change : 1;
    rock.vx += changeX * share;
    rock.vy += changeY * share;

    const fromX = rock.x;
    const fromY = rock.y;
    rock.px = rock.x;
    rock.py = rock.y;
    const moveX = rock.vx * dt;
    const moveY = rock.vy * dt;
    rock.x += moveX;
    rock.y += moveY;

    const hit = this.stationHit(rock, fromX, fromY, moveX, moveY);
    if (hit) {
      rock.x -= moveX * (1 - hit.t);
      rock.y -= moveY * (1 - hit.t);
      // Already inside the box: it comes back out the face it's nearest, not through the station.
      rock.x += hit.nx * hit.out;
      rock.y += hit.ny * hit.out;
      if (!this.caughtImpact(rock, hit.nx, hit.ny)) return;
    }

    // Deadly ground takes it, as it takes loose ore.
    for (const { body, x, y } of this.bodySpots) {
      if (body.surface !== "death") continue;
      if (Math.hypot(rock.x - x, rock.y - y) >= body.radius + rock.radius) continue;
      delete rock.held;
      delete rock.catcher;
      this.rocks.splice(this.rocks.indexOf(rock), 1);
      return;
    }

    if (Math.hypot(spot.x - rock.x, spot.y - rock.y) > CATCH_ARRIVE) return;
    if (Math.hypot(rock.vx, rock.vy) > clampSpeed) return;
    this.takeIn(base, rock);
  }

  /**
   * Where a rock's path first touches a station's outline: how far along it, the normal there
   * (pointing out of the station), and how far it was already inside when it began. Without a
   * `dock`, the nearest of every station.
   */
  private stationHit(
    rock: { radius: number },
    fromX: number,
    fromY: number,
    dx: number,
    dy: number,
    dock?: Poi,
  ): { t: number; nx: number; ny: number; out: number } | null {
    let best: { t: number; nx: number; ny: number; out: number } | null = null;
    for (const station of dock ? [dock] : this.docks) {
      const from = this.toStationAxes(fromX - station.x, fromY - station.y, station);
      const move = this.toStationAxes(dx, dy, station);
      const { outline, reach } = stationOutline((station as FrameBody).frame);
      if (sweepCircle(from.x, from.y, move.x, move.y, reach + rock.radius) === null) continue;
      const hit = sweepOutline(outline, from.x, from.y, move.x, move.y, rock.radius);
      if (!hit || (best && hit.t >= best.t)) continue;
      const normal = this.fromStationAxes(hit.nx, hit.ny, station);
      // Already inside when the tick began: it comes back out the shortest way.
      best = { t: hit.t, nx: normal.x, ny: normal.y, out: hit.depth };
    }
    return best;
  }

  /** Whether the straight line from one spot to another keeps clear of every station's outline. */
  clearOfStations(fromX: number, fromY: number, toX: number, toY: number): boolean {
    return this.stationHit({ radius: 0 }, fromX, fromY, toX - fromX, toY - fromY) === null;
  }

  /** Whether the way from one spot straight to another keeps this far clear of one station's outline. */
  clearOfStation(station: Poi, from: { x: number; y: number }, to: { x: number; y: number }, width: number): boolean {
    return this.stationHit({ radius: width }, from.x, from.y, to.x - from.x, to.y - from.y, station) === null;
  }

  /** A caught rock against a station's box: it knocks off and takes the damage, at no hp breaking. */
  private caughtImpact(rock: Rock, nx: number, ny: number): boolean {
    const { tuning } = this;
    const closing = rock.vx * nx + rock.vy * ny;
    if (closing >= 0) return true;
    const impulse = (1 + tuning.bounce) * -closing;
    rock.vx += impulse * nx;
    rock.vy += impulse * ny;
    const damage = Math.max(0, -closing - tuning.safeImpactSpeed) * tuning.damagePerSpeed * tuning.towDamageScale;
    if (damage <= 0) return true;
    rock.hp -= damage;
    if (rock.hp > 0) return true;
    delete rock.held;
    delete rock.catcher;
    this.breakRock(rock);
    return false;
  }

  /** A caught rock has arrived: the refinery takes it over, and pays its owner as the ore comes out. */
  private takeIn(base: Base, rock: Rock): void {
    const ore = this.wholeOre(rock.tier);
    base.refining = {
      left: ore,
      total: ore,
      radius: rock.radius,
      tier: rock.tier,
      shape: rock.shape,
      angle: rock.angle,
      timer: this.tuning.refineSeconds,
      owner: rock.releasedBy ?? null,
    };
    this.rocks.splice(this.rocks.indexOf(rock), 1);
  }

  /**
   * Where a station's refinery works a caught rock: beside the station, on the side away from its
   * dock. `previous` is the tick before, for drawing between the two.
   */
  refinerySpot(base: Base, previous = false): { x: number; y: number } {
    return onBody(base.body, padOf(base.body, "refinery pad") ?? { x: 0, y: 0 }, previous);
  }

  /** Where a delivery holds off while the refinery is busy: further out along the pad's own line. */
  refineryHoldSpot(base: Base, previous = false): { x: number; y: number } {
    const { body } = base;
    const rotation = previous ? body.prevRotation : body.rotation;
    const x = previous ? body.px : body.x;
    const y = previous ? body.py : body.y;
    const out = (padOf(body, "refinery pad")?.x ?? 0) - HAND_OVER_REACH * 1.4;
    return { x: x + Math.cos(rotation) * out, y: y + Math.sin(rotation) * out };
  }

  /**
   * A hand-over of a whole rock to a station's refinery, tick by tick: where to fly, whether the
   * refinery is busy, and whether the rock has been let go of. The autopilots fly to the spot;
   * this only decides, and hands it over once it's there, slow, on a clear line.
   */
  handOverTo(ship: Ship, base: Base): { x: number; y: number; px: number; py: number; busy: boolean; done: boolean } {
    const busy = this.catchBusy(base);
    const at = busy ? this.refineryHoldSpot(base) : this.refinerySpot(base);
    const was = busy ? this.refineryHoldSpot(base, true) : this.refinerySpot(base, true);
    const held = ship.tow;
    if (!held) return { x: at.x, y: at.y, px: was.x, py: was.y, busy, done: true };
    const slow = Math.hypot(held.vx, held.vy) <= this.tuning.clampSpeed;
    const near = Math.hypot(ship.x - at.x, ship.y - at.y) <= HAND_OVER_REACH;
    const clear = this.clearOfStations(held.x, held.y, at.x, at.y);
    if (!busy && slow && near && clear) {
      this.releaseTow(ship);
      return { x: at.x, y: at.y, px: was.x, py: was.y, busy, done: true };
    }
    return { x: at.x, y: at.y, px: was.x, py: was.y, busy, done: false };
  }

  /** The ore a whole rock holds: what mining it would give, times the whole-rock bonus. */
  wholeOre(tier: number): number {
    return Math.max(1, Math.round(expectedOre(tier, this.tuning.oreChance) * this.tuning.wholeRockBonus));
  }

  /**
   * A station's refinery works an ore out of the rock it holds every so often, while there's room
   * for it: plain ore into its store, paid to whoever let the rock go, as a dock sale pays.
   */
  private refineBase(base: Base, dt: number): void {
    const refining = base.refining;
    if (!refining) return;
    refining.timer -= dt;
    if (refining.timer > 0) return;
    // A full station stops the refinery where it stands until there's room again.
    if (this.storageFree(base) < volumeOf(PLAIN_ORE)) {
      refining.timer = 0;
      return;
    }
    const price = this.price(SHIP, this.at(base), PLAIN_ORE);
    // A station without the credits to pay for the ore stops it too.
    if (!this.paysFor(base, price)) {
      refining.timer = 0;
      return;
    }
    refining.timer += this.tuning.refineSeconds;
    refining.left -= 1;
    refining.radius *= Math.sqrt(Math.max(0, refining.left) / (refining.left + 1));
    this.addTo(base.ore, PLAIN_ORE, 1, "refinery");
    this.flow(PLAIN_ORE, 1);
    base.account.credits -= price;
    const { owner } = refining;
    this.flowMeter?.book(this.clock, { good: PLAIN_ORE, amount: 1, credits: price, from: owner ? this.actorOf(owner) : WORLD, to: this.actorAt(base), station: base.id });
    if (owner) {
      this.accountOf(owner).credits += price;
      owner.earned += price;
    }
    // Where it's paid, and how much: the player sees the credits coming in, not just a rock shrinking.
    const spot = this.refinerySpot(base);
    this.events.push({ type: "payout", x: spot.x, y: spot.y, amount: owner ? price : 0 });
    if (refining.left <= 0) base.refining = null;
  }

  /** Lets go of caught ore whose ship can't hold it any more: out of range, full, or no beam. */
  private letGoOfOre(): void {
    const range = this.tuning.tractorRange;
    for (const ore of this.ores) {
      const ship = ore.caughtBy;
      if (!ship || ore.mouth !== undefined) continue;
      if (!this.tractorOn(ship) || Math.hypot(ship.x - ore.x, ship.y - ore.y) > range) ore.caughtBy = null;
    }
  }

  /**
   * Catches loose ore in range inside any working tractor's cone, then steers what it has caught
   * toward the ship, so it arrives instead of circling it. Caught ore stays caught wherever it
   * drifts within range; ore another ship has caught is left to that ship. Two tractors widen what
   * is caught: one beam catching a piece is enough, and the pull is shared, not doubled.
   */
  private pullOre(ship: Ship, dt: number): void {
    if (!this.tractorOn(ship)) return;
    const { tractorRange, tractorPull, tractorSpeed } = this.tuning;
    const most = tractorPull * dt;
    // Each dish looks the way its own mount faces, from where that mount sits.
    const beams = tractorMounts(ship).map(({ mount, module }) => {
      const spot = mountSpot(ship, mount);
      return {
        x: spot.x,
        y: spot.y,
        noseX: Math.cos(ship.angle + facing(mount)),
        noseY: Math.sin(ship.angle + facing(mount)),
        edge: Math.cos(((Math.min(this.tractorCone(module.part), 360) / 2) * Math.PI) / 180),
      };
    });
    const drone = ship.owner !== null && this.isBayDrone(ship);
    for (const ore of this.ores) {
      if (ore.caughtBy && ore.caughtBy !== ship) continue;
      // Ore a drone has just thrown is left to fly to its ship.
      if (drone && ore.caughtBy !== ship && this.freshThrow(ore)) continue;
      // Held at the mouth of a clogged bay, or just let go from it.
      if (ore.mouth !== undefined || (ship === this.ship && ore.spurned !== undefined)) continue;
      const dx = ship.x - ore.x;
      const dy = ship.y - ore.y;
      const distance = Math.hypot(dx, dy);
      if (distance > tractorRange || distance === 0) continue;
      if (ore.caughtBy !== ship) {
        const caught = beams.some((beam) => {
          const bx = beam.x - ore.x;
          const by = beam.y - ore.y;
          const span = Math.hypot(bx, by);
          return span === 0 || -(bx * beam.noseX + by * beam.noseY) / span >= beam.edge;
        });
        if (!caught) continue;
        ore.caughtBy = ship;
      }
      const changeX = ship.vx + (dx / distance) * tractorSpeed - ore.vx;
      const changeY = ship.vy + (dy / distance) * tractorSpeed - ore.vy;
      const change = Math.hypot(changeX, changeY);
      const share = change > most ? most / change : 1;
      ore.vx += changeX * share;
      ore.vy += changeY * share;
    }
  }

  /**
   * Loose ore flies on with nothing pulling it back. Once it's far from every POI and every
   * ship, so nobody could see it or know where it went, it's gone; never while it's in view.
   */
  private moveOres(dt: number): void {
    for (const thing of [...this.ores, ...this.loot]) {
      thing.x += thing.vx * dt;
      thing.y += thing.vy * dt;
    }
    const forget = this.tuning.oreForgetDistance;
    if (forget === Infinity) return;
    const ships = [this.ship, ...this.pilots.map((pilot) => pilot.ship)];
    const kept = (thing: Body) =>
      this.inView(thing.x, thing.y) ||
      this.pois.some((poi) => this.edgeDistance(poi, thing.x, thing.y) < forget) ||
      ships.some((ship) => Math.hypot(ship.x - thing.x, ship.y - thing.y) < forget);
    this.dropOres((ore) => !kept(ore));
    this.dropLoot((loot) => !kept(loot));
  }

  /** Removes the loose ore a test picks out. Whatever goes that way is counted out of the ledger. */
  private dropOres(gone: (ore: Loose) => boolean): void {
    this.ores = this.ores.filter((ore) => {
      if (!gone(ore)) return true;
      this.flow(ore.item, -ore.count);
      return false;
    });
  }

  /** Removes the loot a test picks out. Whatever items go that way are counted out of the ledger. */
  private dropLoot(gone: (loot: Loot) => boolean): void {
    this.loot = this.loot.filter((loot) => {
      if (!gone(loot)) return true;
      if (isItem(loot.item)) this.flow(loot.item, -loot.count);
      return false;
    });
  }

  /** Gentle pull so drifting rocks stay in the field during long sessions. */
  private containInField(body: Body, field: Poi, edge: number, dt: number): void {
    const dx = body.x - field.x;
    const dy = body.y - field.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= edge) return;
    const pull = 6 * dt;
    body.vx -= (dx / dist) * pull;
    body.vy -= (dy / dist) * pull;
  }

  private moveShip(ship: Ship, dt: number): void {
    const { tuning } = this;
    const { controls } = ship;

    const perTick = dt * this.shipResponse(ship);
    ship.firing.clear();
    // On its pad or on the beam, the dock holds it: it doesn't fly (`docs/docking-plan.md`).
    if (ship.dock && ship.dock.stage !== "claimed") {
      this.holdInDock(ship, dt);
      // A dock is warm and out of every cloud: what came in cold thaws there.
      this.chillShip(ship, 0, dt);
      this.tickGuns(ship, dt);
      return;
    }
    // Critical: nobody's flying it any more. Packing its bays, it coasts (`docs/cargo-bays-plan.md`, step 3).
    if (ship.critical > 0 || ship.packing !== undefined) Object.assign(ship.controls, { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false });
    // On a click order the pilot decides, or the retro switch would fight its coasting.
    const usesSwitch = ship === this.ship && !this.clickPilot.flying;
    // Face target turns the nose for this tick only: the pilot's own controls are put back after.
    const handsFree = this.faceTarget(ship);
    const retro = ship.parts.has("retro") && (usesSwitch ? tuning.retro : controls.retro);
    const spinAssist = retro || (ship.parts.has("spinStabilizer") && controls.stabilize);

    // Each thruster does what it does where it sits on the hull: see `thrustOf`. A cold one pushes less.
    const thrust = thrustOf(ship, tuning.coldThrust);
    const spinChange = ((tuning.rotationThrust * Math.PI) / 180) * perTick;
    const { thrusterRotateRight: right, thrusterRotateLeft: left } = thrust.turn;
    const turned = this.fireAxis(
      ship,
      controls.turn,
      ship.spin,
      "thrusterRotateRight",
      "thrusterRotateLeft",
      spinChange * Math.abs(right),
      spinChange * Math.abs(left),
      spinAssist,
    );
    const turnedBy = turned > 0 ? right : left;
    // One turned round turns the other way, so it's no help steadying the spin.
    if (turnedBy < 0 && controls.turn === 0) ship.firing.delete(turned > 0 ? "thrusterRotateRight" : "thrusterRotateLeft");
    else ship.spin += turned * Math.sign(turnedBy);
    ship.angle += ship.spin * dt;
    if (handsFree) Object.assign(controls, handsFree);

    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const forwardChange = this.fireAxis(
      ship,
      controls.thrust,
      ship.vx * cos + ship.vy * sin,
      "thrusterMain",
      "thrusterReverse",
      tuning.thrust * perTick,
      tuning.reverseThrust * perTick,
      retro,
    );
    const sideChange = this.fireAxis(
      ship,
      controls.strafe,
      -ship.vx * sin + ship.vy * cos,
      "thrusterStrafeRight",
      "thrusterStrafeLeft",
      tuning.sideThrust * perTick,
      tuning.sideThrust * perTick,
      retro,
    );
    const forward = this.pushOf(ship, thrust, forwardChange, "thrusterMain", "thrusterReverse", 1, 0, controls.thrust);
    const side = this.pushOf(ship, thrust, sideChange, "thrusterStrafeRight", "thrusterStrafeLeft", 0, 1, controls.strafe);
    // What the clouds are doing where the ship is: a docked one is left out of them entirely.
    const inCloud = this.cloudsOn(ship);
    // Whatever fired for real this tick, the turn thrusters included, has burned its fuel.
    this.burnFuel(ship, dt, inCloud.dampening);
    const along = forward.x + side.x;
    const across = forward.y + side.y;
    ship.vx += cos * along - sin * across;
    ship.vy += sin * along + cos * across;

    if (this.isDocked(ship)) {
      const keep = Math.exp(-tuning.dockDrag * dt);
      ship.vx *= keep;
      ship.vy *= keep;
    } else if (this.insideStation(ship)) {
      const keep = Math.exp(-tuning.interiorDrag * dt);
      ship.vx *= keep;
      ship.vy *= keep;
    }

    this.moveShipWithCollision(ship, dt);
    // Dampening: past the cloud's cap, the excess bleeds off, so a fast ship coasts down to it
    // rather than hitting a wall. Under the cap nothing changes (`docs/clouds-plan.md`, step 2).
    if (inCloud.dampening > 0) this.dampenInCloud(ship, inCloud.dampening, dt);
    // Micro asteroids: above the safe speed they hit on the leading side (`docs/cloud-hazards-plan.md`).
    if (inCloud.grit > 0) this.gritHits(ship, inCloud.grit, dt);
    // Frost: cold creeps into what isn't working, and what works warms up (`docs/cloud-hazards-plan.md`, step 2).
    this.chillShip(ship, inCloud.frozen, dt);

    if (ship === this.ship) {
      this.stats.topSpeed = Math.max(this.stats.topSpeed, Math.hypot(ship.vx, ship.vy));
    }
    this.tickGuns(ship, dt);
  }

  /** A ship's guns this tick, flying or held: cooldowns run down, reloads go on, turrets turn. */
  private tickGuns(ship: Ship, dt: number): void {
    ship.cooldown = Math.max(0, ship.cooldown - dt);
    for (const [mount, left] of ship.gunCooldowns) ship.gunCooldowns.set(mount, Math.max(0, left - dt));
    for (const [mount, ago] of ship.shotAgo) ship.shotAgo.set(mount, ago + dt);
    this.reloadGuns(ship, dt);
    this.turnTurret(ship, dt);
  }

  /**
   * Each turret turns toward its aim at a fixed speed relative to the ship, so the ship's own
   * turning adds or takes away. With nothing aimed at, each rests the way its own mount faces.
   */
  private turnTurret(ship: Ship, dt: number): void {
    // Nothing to turn on a hull without one, which is most of them, every tick.
    if (!hasSubtype(ship, "turret")) return;
    const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
    // Turret tracking turns them to the picked rock; with none, they follow the aim as ever.
    const aim = this.trackedRock(ship) ?? ship.aim;
    const step = ((this.tuning.turretTurnSpeed * Math.PI) / 180) * dt;
    for (const mount of mountsOf(ship)) {
      if (!isTurretGun(mount.id)) continue;
      const held = ship.turretAngles[mount.id] ?? facing(mount);
      ship.prevTurretAngles[mount.id] = held;
      // Each aims from where it sits, not from the middle of the ship.
      const spot = aim ? mountSpot(ship, mount) : null;
      const want = aim && spot ? wrap(Math.atan2(aim.y - spot.y, aim.x - spot.x) - ship.angle) : facing(mount);
      const change = Math.max(-step, Math.min(step, wrap(want - held)));
      ship.turretAngles[mount.id] = wrap(held + change);
    }
  }

  /**
   * How far the best-lined-up of a ship's turrets is from a way to shoot, in radians: the hull
   * with no turret at all counts as a half turn, so nothing lines up.
   */
  turretOff(ship: Ship, want: number): number {
    let off = Math.PI;
    for (const mount of mountsOf(ship)) {
      if (!isTurretGun(mount.id)) continue;
      const held = ship.turretAngles[mount.id] ?? facing(mount);
      off = Math.min(off, Math.abs(Math.atan2(Math.sin(want - held), Math.cos(want - held))));
    }
    return off;
  }

  /**
   * The velocity change one pair of opposed thrusters makes this tick. The command's size
   * is the throttle, so a part of full output gives a part of the change. With no
   * pilot input on this axis, `assist` fires whichever thruster opposes the motion.
   * It uses the real thrusters, so a missing one leaves that motion uncorrected.
   */
  private fireAxis(
    ship: Ship,
    command: number,
    velocity: number,
    positive: ThrusterId,
    negative: ThrusterId,
    positiveChange: number,
    negativeChange: number,
    assist: boolean,
  ): number {
    let direction = Math.sign(command);
    const full = direction > 0 ? positiveChange : negativeChange;
    let limit = Math.min(1, Math.abs(command)) * full;
    if (direction === 0) {
      if (!assist || Math.abs(velocity) < 1e-6) return 0;
      direction = velocity < 0 ? 1 : -1;
      limit = Math.abs(velocity);
    }
    const thruster = direction > 0 ? positive : negative;
    if (!this.canFire(ship, thruster)) return 0;
    const fullChange = direction > 0 ? positiveChange : negativeChange;
    const change = Math.min(fullChange, limit);
    ship.firing.set(thruster, fullChange > 0 ? change / fullChange : 0);
    return direction * change;
  }

  /**
   * The push, in the ship's frame, of the thruster that fired for `change` on an axis, which way
   * it really points. Steadying with no command, one that pushes against the axis doesn't fire.
   */
  private pushOf(
    ship: Ship,
    thrust: ReturnType<typeof thrustOf>,
    change: number,
    positive: ThrusterId,
    negative: ThrusterId,
    axisX: number,
    axisY: number,
    command: number,
  ): { x: number; y: number } {
    if (change === 0) return { x: 0, y: 0 };
    const role = change > 0 ? positive : negative;
    const push = thrust.push[role] ?? { x: axisX * Math.sign(change), y: axisY * Math.sign(change) };
    if (command === 0 && (push.x * axisX + push.y * axisY) * change <= 0) {
      ship.firing.delete(role);
      return { x: 0, y: 0 };
    }
    const size = Math.abs(change);
    return { x: push.x * size, y: push.y * size };
  }

  /** A control needs a working thruster on it, and fuel in the tank to burn. */
  private canFire(ship: Ship, thruster: ThrusterId): boolean {
    // An empty tank fires nothing: it drifts, and keeps what it had.
    if (this.tuning.fuel && ship.fuel <= 0) return false;
    // Any working thruster on a mount it fires.
    return mountsOf(ship).some((mount) => {
      if (mount.role !== thruster) return false;
      const module = ship.fit[mount.id];
      return works(module) && partOf(module.part).kind === "thruster";
    });
  }

  /**
   * Dampening at a point: a ship faster than `cloudSpeed` keeps the cap plus what is left of the
   * excess, which bleeds off at `cloudDrag` a second times the cloud's amount. Speed is the ship's
   * own, `vx, vy`, so what its field carries it doesn't count.
   */
  private dampenInCloud(ship: Ship, amount: number, dt: number): void {
    const cap = this.tuning.cloudSpeed;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (!(speed > cap)) return;
    const kept = (speed - cap) * Math.exp(-this.tuning.cloudDrag * amount * dt);
    const scale = (cap + kept) / speed;
    ship.vx *= scale;
    ship.vy *= scale;
  }

  /**
   * Micro asteroids: below `gritSpeed` nothing hits. Above it hits come at
   * `gritRate × amount × ((speed − gritSpeed) / gritSpeed)²` a second, from the seeded numbers,
   * and none are drawn at all below it, so a ship that keeps slow changes nothing downstream.
   * A hit lands at the hull's edge on the side the ship is moving toward, with a little spread:
   * a ship drifting backwards takes it on its engines. It takes `gritDamage` off the hull and wears
   * the module nearest that spot, as a rock knock does (`docs/cloud-hazards-plan.md`, step 1).
   */
  private gritHits(ship: Ship, amount: number, dt: number): void {
    const { gritSpeed, gritRate, gritDamage } = this.tuning;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (!(speed > gritSpeed) || gritRate <= 0) return;
    const over = gritSpeed > 0 ? (speed - gritSpeed) / gritSpeed : 1;
    if (this.random() >= gritRate * amount * over * over * dt) return;
    // Up to about 25 degrees either side of straight ahead along the motion.
    const angle = Math.atan2(ship.vy, ship.vx) + (this.random() - 0.5) * 0.9;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const reach = shipReach(ship, dx, dy);
    ship.hull -= gritDamage;
    ship.damageTaken += gritDamage;
    this.damageModule(ship, dx * reach, dy * reach, gritDamage);
    this.events.push({ type: "grit", x: ship.x + dx * reach, y: ship.y + dy * reach, damage: gritDamage, player: ship === this.ship });
    if (ship.hull <= 0) this.wreckShip(ship);
  }

  /**
   * When each gun's beam may light again, by ship and mount: a cold beam's dark spell
   * (`docs/cloud-hazards-plan.md`, step 2). Not saved.
   */
  private flickers = new WeakMap<Ship, Map<MountId, number>>();

  /**
   * Frost (`docs/cloud-hazards-plan.md`, step 2): in a frozen cloud, a gun or a thruster that isn't
   * working cools at `coldRate × amount` a second; one that is working warms at `warmRate` instead,
   * in a cloud or out; and everything out of a frozen cloud thaws at `thawRate`. A thruster is
   * working while it fires; a gun's own warming is with its shot (`fireGun`, `burnBeam`), so here it
   * is only kept from cooling on the tick it fired. `amount` 0 is no frozen cloud at all.
   */
  private chillShip(ship: Ship, amount: number, dt: number): void {
    const { coldRate, warmRate, thawRate } = this.tuning;
    for (const mount of mountsOf(ship)) {
      const module = ship.fit[mount.id];
      if (!module) continue;
      const kind = partOf(module.part).kind;
      if (kind !== "gun" && kind !== "thruster") continue;
      const cold = Math.min(1, Math.max(0, module.cold ?? 0));
      const cooling = coldRate * amount * dt;
      if (kind === "thruster") {
        // A thruster that fired this tick is working: it warms instead of freezing.
        if (mount.role !== undefined && ship.firing.has(mount.role)) module.cold = Math.max(0, cold - warmRate * dt);
        else if (amount > 0) module.cold = Math.min(1, cold + cooling);
        else if (cold > 0) module.cold = Math.max(0, cold - thawRate * dt);
        continue;
      }
      // A gun that fired this tick warms by its own shot (`fireGun`), and a beam that's held warms
      // by the tick: it bites a few times a second, so a shot's worth at each bite is far too slow.
      if (kind === "gun" && ship.controls.fire && !this.isDocked(ship) && this.gunAt(ship, mount).beam) {
        module.cold = Math.max(0, cold - warmRate * dt);
        continue;
      }
      if ((ship.shotAgo.get(mount.id) ?? 1) === 0) continue;
      if (amount > 0) module.cold = Math.min(1, cold + cooling);
      else if (cold > 0) module.cold = Math.max(0, cold - thawRate * dt);
    }
  }

  /**
   * When each beam may next roll to start a fire, by ship and mount (`docs/cloud-hazards-plan.md`,
   * step 3). Not saved.
   */
  private beamSparks = new WeakMap<Ship, Map<MountId, number>>();

  /**
   * A shot fired at (x, y) in flammable cloud (`docs/cloud-hazards-plan.md`, step 3): a chance of
   * `fireChance × amount` to start a fire there, never within `fireBand` of a burning front. Nothing
   * is drawn from the seeded numbers outside flammable cloud, so a world without one runs as before.
   */
  private ignite(ship: Ship, x: number, y: number): void {
    if (this.clouds.length === 0) return;
    const amount = this.cloudsAt(x, y).flammable;
    if (amount <= 0) return;
    const { fireChance, fireBand } = this.tuning;
    if (this.fires.some((fire) => nearFront(fire, fireBand, x, y))) return;
    if (this.random() >= fireChance * amount) return;
    this.fires.push(startFire(x, y, Math.floor(this.random() * 4294967296)));
    this.events.push({ type: "ignite", x, y, player: ship === this.ship });
  }

  /**
   * Fires (`docs/cloud-hazards-plan.md`, step 3): each front runs on through the flammable cloud and
   * one that has gone out everywhere is dropped. A flown ship in a band takes
   * `fireDamage × the band's heat` a second off its hull, and the same as wear on the module on the
   * side facing the fire's start, which is where the flames come from. Docked ships are out of it.
   */
  private burnFires(flown: readonly Ship[], dt: number): void {
    if (this.fires.length === 0) return;
    const { fireSpeed, fireBand, fireReach, fireDamage } = this.tuning;
    const rules = { speed: fireSpeed, band: fireBand, reach: fireReach };
    const amountAt = (x: number, y: number) => this.cloudsAt(x, y).flammable;
    for (const fire of this.fires) stepFire(fire, rules, amountAt, dt);
    this.fires = this.fires.filter((fire) => !fireOut(fire));
    if (this.fires.length === 0 || fireDamage <= 0) return;
    for (const ship of flown) {
      if (ship.hull <= 0 || this.isDocked(ship)) continue;
      let heat = 0;
      let from: Fire | null = null;
      for (const fire of this.fires) {
        const here = heatAt(fire, fireBand, ship.x, ship.y);
        if (here > heat) {
          heat = here;
          from = fire;
        }
      }
      if (!from) continue;
      const damage = fireDamage * heat * dt;
      const dx = from.x - ship.x;
      const dy = from.y - ship.y;
      const length = Math.hypot(dx, dy) || 1;
      const reach = shipReach(ship, dx / length, dy / length);
      ship.hull -= damage;
      ship.damageTaken += damage;
      this.damageModule(ship, (dx / length) * reach, (dy / length) * reach, damage);
      if (ship.hull <= 0) this.wreckShip(ship);
    }
  }

  /** How hot the fires are where a ship is, 0 to 1: what the HUD reads. */
  fireHeatAt(x: number, y: number): number {
    let heat = 0;
    for (const fire of this.fires) heat = Math.max(heat, heatAt(fire, this.tuning.fireBand, x, y));
    return heat;
  }

  /**
   * What the thrusters that fired this tick took out of a ship's tanks. `firing` is every
   * thruster that really pushed, at the share of its full output it pushed with, so this is
   * the one burn rule for every thruster on every ship: the AI and the player pay alike.
   * In a cloud that damps, the burn is `1 + cloudFuel` times the usual: more fuel for the fight.
   */
  private burnFuel(ship: Ship, dt: number, dampening = 0): void {
    if (!this.tuning.fuel) return;
    this.leakFuel(ship, dt);
    if (ship.firing.size === 0) return;
    let output = 0;
    for (const share of ship.firing.values()) output += share;
    const damped = 1 + this.tuning.cloudFuel * Math.max(0, Math.min(1, dampening));
    this.burnTanks(ship, this.fuelBurn(output, dt) * damped);
  }

  /**
   * A damaged tank leaks: it slowly loses what it holds, until it has nothing left. The ship keeps
   * what its other tanks hold. The ledger loses what leaked, though the meters don't: a leak isn't
   * a thruster burning fuel.
   */
  private leakFuel(ship: Ship, dt: number): void {
    const rate = this.tuning.fuelLeak;
    if (!this.tuning.fuel || rate <= 0) return;
    for (const tank of tankMounts(ship)) {
      if (works(ship.fit[tank.mount.id])) continue;
      const held = ship.tankFuel[tank.mount.id] ?? 0;
      const leak = Math.min(held, tank.capacity * rate * dt);
      if (leak <= 0) continue;
      ship.tankFuel[tank.mount.id] = held - leak;
      ship.fuel = Math.max(0, ship.fuel - leak);
      this.flow(FUEL, -leak);
    }
  }

  /** Fuel a thruster's output burns over a tick: the one rate every thruster burns at. */
  private fuelBurn(output: number, dt: number): number {
    return output * this.tuning.fuelPerThrust * dt;
  }

  /**
   * Burns fuel out of a ship's tanks: they give it up between them, its meters count it, and so
   * does the world's ledger (`itemFlow`), so a count of the fuel there still adds up. A ship with
   * less than a tick would burn is left empty, and only what it really burned is counted.
   */
  private burnTanks(ship: Ship, fuel: number): void {
    if (!this.tuning.fuel) return;
    // In case the total was set from outside the tanks (a save, a test, the tab menu).
    this.settleTanks(ship);
    const spent = Math.min(fuel, ship.fuel);
    if (spent <= 0) return;
    this.drainTanks(ship, spent);
    ship.burned += spent;
    ship.burnTotal += spent;
    this.meterUse(ship, FUEL, spent);
    this.flow(FUEL, -spent);
  }

  /** Takes fuel out of a ship's tanks, each giving up its share of what it holds. */
  private drainTanks(ship: Ship, fuel: number): void {
    const spent = Math.min(fuel, ship.fuel);
    if (spent <= 0) return;
    const before = ship.fuel;
    let given = 0;
    const mounts = Object.keys(ship.tankFuel) as MountId[];
    mounts.forEach((mount, i) => {
      const held = ship.tankFuel[mount] ?? 0;
      // The last tank takes what's left, so rounding never leaves a drop behind or takes one too many.
      const take = i === mounts.length - 1 ? spent - given : (held * spent) / before;
      ship.tankFuel[mount] = Math.max(0, held - take);
      given += take;
    });
    ship.fuel = Math.max(0, ship.fuel - spent);
  }

  /**
   * Fuel a hull burns for each 1000 units of path it flies, at the rate its hull made flown: what
   * a record's trip costs, and what a trip home is worth to a ship deciding whether to go. Only
   * traffic and pirates and defenders run as records (see `recordTraffic` and `recordFighters`).
   */
  fuelPerLength(ship: Ship): number {
    if (!this.tuning.fuel) return 0;
    const { tuning } = this;
    switch (ship.model) {
      case "racer":
        return tuning.recordFuelRacer;
      case "floater":
        return tuning.recordFuelFloater;
      case "pirate":
        return tuning.recordFuelPirate;
      case "defender":
        return tuning.recordFuelDefender;
      default:
        // A hull nobody has measured yet (a designer hull, a drone, a lane hauler) burns what the
        // thirstiest traffic hull does, not nothing (user's call, 2026-11-30, fuel step 4).
        return tuning.recordFuelFloater;
    }
  }

  private moveShipWithCollision(ship: Ship, dt: number): void {
    let hit: Rock | null = null;
    let hitT = Infinity;
    // The circle round the whole outline: a rock that misses it misses the hull, and the outline's
    // own reach (dearer, a pass over its points) is only worked out for the few that don't.
    const outer = hullMaxReach(ship.model) * SHIP_RADIUS;

    for (const rock of this.rocks) {
      // A ship flies with its own towed rock: it's held where it is, and no bump comes of that.
      if (rock === ship.tow) continue;
      const relX = ship.x - rock.x;
      const relY = ship.y - rock.y;
      const dx = (ship.vx - rock.vx) * dt;
      const dy = (ship.vy - rock.vy) * dt;
      if (sweepCircle(relX, relY, dx, dy, rock.radius + outer) === null) continue;
      let reach = rock.radius + shipReach(ship, -relX, -relY);
      let t = sweepCircle(relX, relY, dx, dy, reach);
      // The side that meets it is the one at the touch, not where the tick began: an around-the-side
      // approach can bring a longer part of the outline to bear by the time they touch.
      if (t !== null && t > 0) {
        const atContact = rock.radius + shipReach(ship, -(relX + dx * t), -(relY + dy * t));
        if (Math.abs(atContact - reach) > 0.01) {
          reach = atContact;
          t = sweepCircle(relX, relY, dx, dy, reach);
        }
      }
      // Already overlapping and moving out: let it leave. Holding it here while
      // two overlapping rocks trade it back and forth would let thrust build unseen.
      const leaving = t === 0 && relX * dx + relY * dy > dt * reach;
      if (t !== null && t < hitT && !leaving) {
        hitT = t;
        hit = rock;
      }
    }

    let station = NOWHERE;
    let from = { x: 0, y: 0 };
    let move = { x: 0, y: 0 };
    let stationHit: ReturnType<typeof sweepOutline> = null;
    // A ship flying inside meets a station with one at its walls, not its box (below).
    const near = this.interiorNear(ship, dt);
    for (const dock of this.docks) {
      if (near && dock === near.station) continue;
      const dockFrom = this.toStationAxes(ship.x - dock.x, ship.y - dock.y, dock);
      const dockMove = this.toStationAxes(ship.vx * dt, ship.vy * dt, dock);
      const { outline, reach } = stationOutline((dock as FrameBody).frame);
      // The ship is a circle of its reach toward the station (Q-69); one that misses the circle
      // round the whole outline misses the outline.
      const own = shipReach(ship, dock.x - ship.x, dock.y - ship.y);
      if (sweepCircle(dockFrom.x, dockFrom.y, dockMove.x, dockMove.y, reach + own) === null) continue;
      const dockHit = sweepOutline(outline, dockFrom.x, dockFrom.y, dockMove.x, dockMove.y, own);
      if (dockHit && (!stationHit || dockHit.t < stationHit.t)) {
        station = dock;
        from = dockFrom;
        move = dockMove;
        stationHit = dockHit;
      }
    }
    if (stationHit && stationHit.t < hitT) {
      // Rest on the surface, so a ship never stays stuck inside the station.
      const out = stationHit.depth + 0.01;
      const restX = from.x + move.x * stationHit.t + stationHit.nx * out;
      const restY = from.y + move.y * stationHit.t + stationHit.ny * out;
      const rest = this.fromStationAxes(restX, restY, station);
      ship.x = station.x + rest.x;
      ship.y = station.y + rest.y;
      const normal = this.fromStationAxes(stationHit.nx, stationHit.ny, station);
      this.bounceOff(ship, normal.x, normal.y, STILL, 0);
      return;
    }

    if (!hit) {
      if (near) {
        this.moveInInterior(ship, near.station, near.interior, dt);
        return;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      return;
    }

    ship.x += ship.vx * dt * hitT;
    ship.y += ship.vy * dt * hitT;
    this.resolveImpact(ship, hit);
    // Off a rock by a station's mouth: still kept out of its walls.
    if (near) this.moveInInterior(ship, near.station, near.interior, 0);
  }

  private resolveImpact(ship: Ship, rock: Rock): void {
    let nx = ship.x - rock.x;
    let ny = ship.y - rock.y;
    const dist = Math.hypot(nx, ny) || 1;
    nx /= dist;
    ny /= dist;

    // Push out of any overlap, so a ship never stays stuck inside a rock.
    const reach = rock.radius + shipReach(ship, -nx, -ny) + 0.01;
    ship.x = rock.x + nx * reach;
    ship.y = rock.y + ny * reach;

    const rockMass = (rock.radius * rock.radius) / 400;
    this.bounceOff(ship, nx, ny, rock, 1 / rockMass);
  }

  /** `otherInverseMass` of 0 means the other body can't be pushed. The ship's mass is 1. */
  private bounceOff(
    ship: Ship,
    nx: number,
    ny: number,
    other: { vx: number; vy: number },
    otherInverseMass: number,
  ): void {
    const { tuning } = this;
    const closing = (ship.vx - other.vx) * nx + (ship.vy - other.vy) * ny;
    if (closing >= 0) return;

    const impulse = (-(1 + tuning.bounce) * closing) / (1 + otherInverseMass);
    ship.vx += impulse * nx;
    ship.vy += impulse * ny;
    other.vx -= impulse * otherInverseMass * nx;
    other.vy -= impulse * otherInverseMass * ny;

    const damage = Math.max(0, -closing - tuning.safeImpactSpeed) * tuning.damagePerSpeed;
    if (damage > 0) {
      ship.hull -= damage;
      ship.damageTaken += damage;
      // It lands on the side that touched.
      const reach = shipReach(ship, -nx, -ny);
      this.damageModule(ship, -nx * reach, -ny * reach, damage);
      const player = ship === this.ship;
      this.events.push({ type: "impact", x: ship.x, y: ship.y, damage, player });
      if (ship.hull <= 0) this.wreckShip(ship);
    }
  }

  /** Every body's pull, on ships out in the open and on loose ore. Rocks and places keep to their paths. */
  private pullTowardBodies(dt: number): void {
    if (this.bodySpots.length === 0) return;
    const pull = (thing: { x: number; y: number; vx: number; vy: number }) => {
      for (const { body, x, y } of this.bodySpots) {
        const dx = x - thing.x;
        const dy = y - thing.y;
        const distance = Math.hypot(dx, dy);
        const accel = distance > 0 ? pullAt(body, distance) : 0;
        if (accel === 0) continue;
        thing.vx += (dx / distance) * accel * dt;
        thing.vy += (dy / distance) * accel * dt;
      }
    };
    for (const ship of this.ships) if (!this.isDocked(ship)) pull(ship);
    for (const ore of this.ores) pull(ore);
    for (const loot of this.loot) pull(loot);
  }

  /** A ship in a body's air or on its ground: burning, through it, off it with a knock, or wrecked. */
  private touchBodies(ship: Ship, dt: number): void {
    ship.burning = 0;
    if (this.bodySpots.length === 0) return;
    // A ship's speed counts against what carries it, so the ground's must too. What this
    // tick moved it, less its own speed, is how fast it was carried, turning and all.
    const carriedX = (ship.x - ship.px) / dt - ship.vx;
    const carriedY = (ship.y - ship.py) / dt - ship.vy;
    const docked = this.isDocked(ship);
    for (const { body, x, y, vx, vy } of this.bodySpots) {
      const dx = ship.x - x;
      const dy = ship.y - y;
      const distance = Math.hypot(dx, dy);
      const ground = { vx: vx - carriedX, vy: vy - carriedY };
      if (!docked && distance < body.atmosphere) {
        const over = Math.hypot(ship.vx - ground.vx, ship.vy - ground.vy) - body.burnSpeed;
        if (over > 0) {
          ship.burning = Math.max(ship.burning, Math.min(1, over / BURN_GLOW_SPEED));
          const damage = over * this.tuning.burnDamage * dt;
          ship.hull -= damage;
          ship.damageTaken += damage;
          if (ship.hull <= 0) {
            this.wreckShip(ship);
            return;
          }
        }
      }
      const reach = body.radius + shipReach(ship, -dx, -dy);
      if (body.surface === "none" || distance >= reach + GROUND_SLACK) continue;
      if (body.surface === "death") {
        // Deadly ground is deadly from the moment it's touched, not the slack above it.
        if (distance >= reach) continue;
        ship.damageTaken += Math.max(0, ship.hull);
        ship.hull = 0;
        this.wreckShip(ship, true);
        return;
      }
      const nx = distance > 0 ? dx / distance : 1;
      const ny = distance > 0 ? dy / distance : 0;
      // A touch slow enough along the normal rests on the ground, in place of the knock below.
      const closing = (ship.vx - ground.vx) * nx + (ship.vy - ground.vy) * ny;
      if (closing > -this.tuning.restSpeed && closing <= 0) {
        ship.x = x + nx * (reach + 0.01);
        ship.y = y + ny * (reach + 0.01);
        this.restOnGround(ship, nx, ny, ground, dt);
        continue;
      }
      // Back off the ground, it keeps the way out: thrust lifts it off. Nothing else does.
      if (closing > 0) continue;
      ship.x = x + nx * (reach + 0.01);
      ship.y = y + ny * (reach + 0.01);
      this.bounceOff(ship, nx, ny, ground, 0);
      if (ship.hull <= 0) return;
    }
  }

  /**
   * A ship resting on a body's ground (`docs/landing-plan.md`, step 1): the motion into the surface
   * is gone, and the ground eats its sideways speed and its spin. The pull keeps it pressed down;
   * no new force holds it there.
   */
  private restOnGround(ship: Ship, nx: number, ny: number, ground: { vx: number; vy: number }, dt: number): void {
    const { tuning } = this;
    const relX = ship.vx - ground.vx;
    const relY = ship.vy - ground.vy;
    const normal = relX * nx + relY * ny;
    let alongX = relX - normal * nx;
    let alongY = relY - normal * ny;
    const along = Math.hypot(alongX, alongY);
    const lost = Math.min(along, tuning.groundFriction * dt);
    if (along > 0) {
      alongX -= (alongX / along) * lost;
      alongY -= (alongY / along) * lost;
    }
    ship.vx = ground.vx + alongX;
    ship.vy = ground.vy + alongY;
    const spin = Math.abs(ship.spin);
    ship.spin -= Math.sign(ship.spin) * Math.min(spin, tuning.groundSpinFriction * dt);
  }

  /** Loose ore that reaches solid ground is gone. */
  private burnOreOnBodies(): void {
    const solid = this.bodySpots.filter((spot) => spot.body.surface !== "none");
    if (solid.length === 0) return;
    const clear = (thing: Body) => solid.every(({ body, x, y }) => Math.hypot(thing.x - x, thing.y - y) >= body.radius);
    this.dropOres((ore) => !clear(ore));
    this.dropLoot((loot) => !clear(loot));
  }

  /**
   * The hull has given out: the ship goes critical, out of control, and explodes once its
   * time is up, or at once (on deadly ground). A player's pod launches as it goes critical.
   */
  private wreckShip(ship: Ship, now = false): void {
    if (ship.critical <= 0) this.goCritical(ship);
    if (now || this.tuning.criticalSeconds <= 0) this.explode(ship);
  }

  private goCritical(ship: Ship): void {
    ship.critical = Math.max(TICK, this.tuning.criticalSeconds);
    // It tumbles as control goes.
    ship.spin += (this.random() - 0.5) * 6;
    if (ship !== this.ship) return;
    this.clickPilot.cancel();
    if (this.tuning.askHull) this.launchPod(ship);
  }

  /** Counts down every critical ship, blowing up those whose time is up, and flies the player's pod. */
  private burnDown(dt: number): void {
    for (const ship of this.ships) {
      if (ship.critical <= 0) continue;
      ship.critical -= dt;
      if (ship.critical <= 0) this.explode(ship);
    }
    this.movePod();
    this.moveNpcPods();
  }

  /**
   * The ship goes up. What it carried and whatever modules came through whole are left
   * drifting; destroyed modules are gone. Explosive modules go up with it first. Then it's
   * rebuilt as before, as a bare hull, except the player's, which waits for its pod.
   */
  private explode(ship: Ship): void {
    ship.critical = 0;
    const player = ship === this.ship;
    this.events.push({ type: "wreck", x: ship.x, y: ship.y, player });
    ship.wrecks++;
    this.dropOre(ship);
    this.blowUp(ship);
    // A bay drone is gone for good: what came through whole drifts as scrap, and its bay has room again.
    const drone = this.bayDrones.find((pilot) => pilot.ship === ship);
    if (drone) {
      this.loseDrone(drone);
      return;
    }
    // A lane hauler is lost with its cargo, and its lane gets a new one in time.
    const hauler = this.laneHaulerOf(ship);
    if (hauler) {
      this.loseLaneHauler(hauler);
      return;
    }
    const cost = this.hullPrice(ship.model);
    const account = this.accountOf(ship);
    if (player) {
      const cleared = ship.marked || ship.wanted;
      const yard = this.nearestBase(ship.x, ship.y, true);
      this.respawn(ship);
      if (this.down) {
        this.down.exploded = true;
        this.down.cleared = cleared;
        return;
      }
      // Nobody asked: a bare hull from the nearest yard, straight away.
      this.bareHull(ship);
      this.finishRebuild(yard, cost, cleared);
      return;
    }
    // A pirate is rebuilt from its base's money, or it's gone for good.
    if (ship.faction === "pirate") {
      if (this.pirateCredits < cost) {
        this.removeShip(ship);
        return;
      }
      this.pirateCredits -= cost;
      ship.upkeep += cost;
      this.bareHull(ship);
      this.respawn(ship);
      return;
    }
    // A defender's pod makes for its home, which rebuilds it in its own turn (`spendBaseParts`).
    if (ship.faction === "defender") {
      if (this.fighters.some((pilot) => pilot.ship === ship)) this.launchNpcPod(ship, this.homeBaseOf(ship), this.lostOf(ship, true));
      this.removeShip(ship);
      return;
    }
    // Traffic's pod makes for its home, or the nearest yard if home builds no ships; once it's in, the
    // rebuild is paid out of the ship's own account, into debt if need be, as the parts come
    // (`docs/starter-system-plan.md`, steps 7 and 10). With no shipyard anywhere, it's gone.
    const isTraffic = this.traffic.some((pilot) => pilot.ship === ship);
    if (isTraffic && !ship.owner) {
      const home = ship.home !== null ? this.bases.find((base) => base.id === ship.home) : undefined;
      const yard = home && this.hasShipyard(home.body) ? home : this.nearestBase(ship.x, ship.y, true);
      if (this.hasShipyard(yard.body)) this.launchNpcPod(ship, yard, this.lostOf(ship, false));
      this.removeShip(ship);
      return;
    }
    // Anything else (a ship the player owns, a test drone) is rebuilt at the nearest yard at once,
    // paid out of its account, into debt if need be, but never the player's on its own. Short of
    // parts, or the player's money, it waits there in line; with no shipyard anywhere, it's gone.
    const yard = this.nearestBase(ship.x, ship.y, true);
    const owned = ship.owner !== null;
    if (!this.hasShipyard(yard.body) || (cost > 0 && (!this.hasStockFor(cost, yard) || (owned && account.credits < cost)))) {
      // One the player owned comes back as the station's own traffic, with nothing of the player's account.
      if (isTraffic) yard.lostTraffic.push({ model: ship.model, credits: 0 });
      this.removeShip(ship);
      return;
    }
    this.chargeForService(account, cost, yard);
    ship.upkeep += cost;
    this.bareHull(ship);
    this.respawn(ship);
  }

  /** Explosive modules go up, wearing the rest; then whatever's still whole is set adrift, with what was in the bay. */
  private blowUp(ship: Ship): void {
    const modules = Object.values(ship.fit).filter((module): module is Module => module !== undefined);
    for (const bomb of modules) {
      const blast = partOf(bomb.part).explosive ?? 0;
      if (blast <= 0 || bomb.wear >= 1) continue;
      bomb.wear = 1;
      for (const other of modules) if (other !== bomb) other.wear = Math.min(1, other.wear + blast / this.moduleToughness(other));
    }
    for (const module of [...modules, ...ship.hold.map((item) => item.module), ...ship.loose.map((block) => block.module)]) if (module.wear < 1) this.setAdrift(ship, module, WRECK_ORE_SPEED * 2);
    ship.fit = {};
    ship.hold = [];
    ship.loose = [];
    ship.oreBlocks = [];
    refresh(ship);
  }

  /** A hull as the yard makes it, with its pilot's programs loaded again as far as they fit. */
  private bareHull(ship: Ship): void {
    const { software, programs, decals, tweaks } = ship;
    Object.assign(ship, newFitting(ship.model));
    ship.software = software;
    ship.programs = programs;
    // The picks are the pilot's, like the programs: they come back with them.
    ship.tweaks = tweaks;
    ship.targets = [];
    // It's the same hull, so it keeps its look.
    ship.decals = decals;
    trimPrograms(ship);
  }

  /**
   * The player's pod pops out sideways as the ship goes critical, drifts clear while it goes
   * up, then flies itself to the nearest shipyard, round whatever's in the way.
   */
  private launchPod(ship: Ship): void {
    const base = this.nearestBase(ship.x, ship.y, true);
    const side = ship.angle + (this.random() < 0.5 ? 1 : -1) * Math.PI * 0.6;
    const lost: Down["lost"] = {};
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) if (module) lost[mount] = module.part;
    this.down = {
      stage: "pod",
      base: base.id,
      launched: this.clock,
      vx: ship.vx * 0.5 + Math.cos(side) * POD_EJECT_SPEED,
      vy: ship.vy * 0.5 + Math.sin(side) * POD_EJECT_SPEED,
      aim: this.dockPoint(false, base.body),
      depart: this.clock + POD_DRIFT_SECONDS,
      flying: false,
      accel: this.podAccel(),
      x: ship.x,
      y: ship.y,
      px: ship.x,
      py: ship.y,
      lost,
      exploded: false,
      readyAt: 0,
      cleared: false,
    };
  }

  /** The pod's push: a bare racer's main thrust, as its pilot would fly it, or more with `podThrust`. */
  private podAccel(): number {
    const racer = { ...newFitting("racer"), model: "racer", tow: null } as unknown as Ship;
    return this.tuning.thrust * this.shipResponse(racer) * Math.max(1, this.tuning.podThrust);
  }

  /** The yard the pod is bound for: the one it set out for, or if that's gone, the nearest with a shipyard. */
  private podBase(down: Down): Base {
    return this.bases.find((each) => each.id === down.base) ?? this.nearestBase(down.x, down.y, true);
  }

  /** Where the camera rides while the player has no ship: on the pod, from the tick it pops out. */
  get podView(): { x: number; y: number; px: number; py: number; vx: number; vy: number } | null {
    const down = this.down;
    if (!down) return null;
    // In the dock the pod sits still.
    const still = down.stage !== "pod";
    return { x: down.x, y: down.y, px: down.px, py: down.py, vx: still ? 0 : down.vx, vy: still ? 0 : down.vy };
  }

  /**
   * One tick of the pod's flight: it steers for the next corner round whatever's in the way, or
   * for the dock, matching the dock's own motion and braking in time to stop there.
   */
  private flyPod(down: PodFlight, dock: { x: number; y: number }): boolean {
    const dockVx = (dock.x - down.aim.x) / TICK;
    const dockVy = (dock.y - down.aim.y) / TICK;
    down.aim = { ...dock };
    const corner = this.cornerToward(down.x, down.y, dock.x, dock.y, 0, this.navObstaclesFor(dock));
    const target = corner ?? dock;
    const dx = target.x - down.x;
    const dy = target.y - down.y;
    const dist = Math.hypot(dx, dy);
    if (!corner && dist < POD_DOCK_RADIUS) {
      down.x = dock.x;
      down.y = dock.y;
      down.vx = dockVx;
      down.vy = dockVy;
      return true;
    }
    const top = Math.max(1, this.tuning.podSpeed);
    // Toward the dock it brakes in time; round a corner it keeps going.
    const speed = corner ? top : Math.min(top, Math.sqrt(2 * down.accel * Math.max(0, dist - POD_DOCK_RADIUS * 0.5)) * POD_BRAKE_SHARE);
    const wantX = (dx / Math.max(1e-6, dist)) * speed + (corner ? 0 : dockVx);
    const wantY = (dy / Math.max(1e-6, dist)) * speed + (corner ? 0 : dockVy);
    const changeX = wantX - down.vx;
    const changeY = wantY - down.vy;
    const change = Math.hypot(changeX, changeY);
    const most = down.accel * TICK;
    const share = change > most ? most / change : 1;
    down.vx += changeX * share;
    down.vy += changeY * share;
    down.x += down.vx * TICK;
    down.y += down.vy * TICK;
    return false;
  }

  /** A pod drifting clear of its wreck, the push dying away. */
  private driftPod(pod: PodFlight): void {
    const keep = Math.exp(-TICK / POD_DRIFT_EASE);
    pod.vx *= keep;
    pod.vy *= keep;
    pod.x += pod.vx * TICK;
    pod.y += pod.vy * TICK;
  }

  /** Flies the pod, and keeps the player's lost ship parked at the yard meanwhile. */
  private movePod(): void {
    const down = this.down;
    if (!down) return;
    const base = this.podBase(down);
    const dock = this.dockPoint(false, base.body);
    down.px = down.x;
    down.py = down.y;
    if (down.stage === "pod" && !down.flying) {
      // Drifting clear of the wreck until the ship has gone up.
      this.driftPod(down);
      if (down.exploded && this.clock >= down.depart) {
        down.flying = true;
        down.aim = { ...dock };
      }
    } else if (down.stage === "pod") {
      if (this.flyPod(down, dock)) down.stage = "choosing";
    } else {
      down.x = dock.x;
      down.y = dock.y;
    }
    if (down.exploded) {
      const { ship } = this;
      ship.x = ship.px = dock.x;
      ship.y = ship.py = dock.y;
      ship.vx = ship.vy = 0;
      ship.spin = 0;
      Object.assign(this.controls, { thrust: 0, strafe: 0, turn: 0, fire: false });
    }
    if (down.stage === "rebuilding" && this.clock >= down.readyAt) {
      const { ship } = this;
      for (const [mount, part] of Object.entries(down.lost) as [MountId, PartId][]) ship.fit[mount] = { part, wear: 0 };
      refresh(ship);
      trimPrograms(ship);
      this.finishRebuild(base, this.hullPrice(ship.model), down.cleared);
    }
  }

  /** What a rebuild of the lost ship costs beyond a bare hull: every part it had that the hull doesn't come with. */
  rebuildExtras(): PartId[] {
    if (!this.down) return [];
    const defaults = hullDefaults(this.ship.model);
    const extras: PartId[] = [];
    for (const [mount, part] of Object.entries(this.down.lost) as [MountId, PartId][]) if (defaults[mount] !== part) extras.push(part);
    return extras;
  }

  /** The price of a rebuild, and whether the pod's base can supply everything for it. */
  rebuildOffer(): { cost: number; seconds: number; missing: PartId[] } {
    const down = this.down;
    const base = down ? this.podBase(down) : this.nearestBase(this.ship.x, this.ship.y, true);
    const extras = this.rebuildExtras();
    let cost = this.hullPrice(this.ship.model);
    const needed = new Map<PartId, number>();
    for (const id of extras) {
      cost += this.price(STATION, SHIP, id);
      needed.set(id, (needed.get(id) ?? 0) + 1);
    }
    const missing = [...needed.keys()].filter((id) => !this.canSupply(base, id));
    const seconds = this.tuning.rebuildSeconds + this.tuning.rebuildSecondsPerPart * extras.length;
    return { cost, seconds, missing };
  }

  /**
   * The player picks what to fly next, once the pod is in: a bare hull with its own gear at
   * once, or the ship they lost, rebuilt from the base's store, which costs more and takes a
   * while. Returns whether it went ahead.
   */
  chooseHull(rebuild: boolean): boolean {
    const down = this.down;
    if (!down || down.stage !== "choosing") return false;
    const base = this.podBase(down);
    const { ship } = this;
    if (!rebuild) {
      this.bareHull(ship);
      this.finishRebuild(base, this.hullPrice(ship.model), down.cleared);
      return true;
    }
    const offer = this.rebuildOffer();
    if (offer.missing.length > 0 || ship.credits < offer.cost - this.hullPrice(ship.model)) return false;
    // The hull itself is paid on the same terms as ever; the parts on top, from the store or made.
    this.chargeForService(ship, this.hullPrice(ship.model), base);
    ship.upkeep += this.hullPrice(ship.model);
    for (const id of this.rebuildExtras()) this.supply(ship, id, base, 1);
    down.stage = "rebuilding";
    down.readyAt = this.clock + offer.seconds;
    return true;
  }

  /** The player's new ship is ready in the yard's dock. The hull's price was paid when it was chosen, or is paid now. */
  private finishRebuild(base: Base, cost: number, cleared: boolean): void {
    const { ship } = this;
    const rebuilt = this.down?.stage === "rebuilding";
    if (!rebuilt) {
      this.chargeForService(ship, cost, base);
      ship.upkeep += cost;
    }
    this.down = null;
    this.respawn(ship);
    const dock = this.dockPoint(false, base.body);
    ship.x = ship.px = dock.x;
    ship.y = ship.py = dock.y;
    if (this.tuning.chatter) this.chatter.playerRebuilt(cost, cleared, base.body);
  }

  /**
   * Ore spills out of a wreck for anyone to collect, as plain ore items. With `keep`, only what
   * the bay has no room for goes.
   */
  private dropOre(ship: Ship, keep = 0): void {
    const ore = ship.hold.map((placed, index) => ({ placed, index })).filter(({ placed }) => isOreItem(placed.module.part));
    let left = ore.length - Math.max(0, keep);
    for (const { index } of [...ore].reverse()) {
      if (left <= 0) break;
      if (this.floatingWithout(ship, index).length > 0) continue;
      const [placed] = ship.hold.splice(index, 1);
      const here = { x: ship.x, y: ship.y };
      const loose: Loose = {
        x: here.x,
        y: here.y,
        px: here.x,
        py: here.y,
        ...this.wreckKick(ship),
        item: placed.module.part,
        wear: 0,
        count: 1,
        kind: Math.floor(this.random() * ORE_KINDS),
      };
      this.ores.push(loose);
      left--;
    }
  }

  /** A wreck's drift: where a piece of its ore goes and how fast. */
  private wreckKick(ship: Ship): { vx: number; vy: number } {
    const dir = this.random() * Math.PI * 2;
    const kick = WRECK_ORE_SPEED * (0.5 + this.random() * 0.5);
    return { vx: ship.vx + Math.cos(dir) * kick, vy: ship.vy + Math.sin(dir) * kick };
  }

  /** Who was aboard a lost ship, for its rebuild: its hull, its account, and where it kept to. */
  private lostOf(ship: Ship, defender: boolean): LostShip {
    const lost: LostShip = { model: ship.model, credits: ship.credits };
    if (defender) lost.defender = true;
    if (ship.post !== undefined) lost.post = ship.post;
    const working = this.traffic.find((pilot) => pilot.ship === ship)?.working;
    if (working) lost.field = working;
    return lost;
  }

  /**
   * A lost NPC's pod pops out of the wreck and makes for `base` (`docs/starter-system-plan.md`, step
   * 10): flown in view, a trip record by the clock out of it (`moveNpcPods`).
   */
  private launchNpcPod(ship: Ship, base: Base, lost: LostShip | null, lane?: string): void {
    const side = this.random() * Math.PI * 2;
    const pod: NpcPod = {
      base: base.id,
      lost,
      launched: this.clock,
      vx: ship.vx * 0.5 + Math.cos(side) * POD_EJECT_SPEED,
      vy: ship.vy * 0.5 + Math.sin(side) * POD_EJECT_SPEED,
      aim: this.dockPoint(false, base.body),
      depart: this.clock + POD_DRIFT_SECONDS,
      flying: false,
      accel: this.podAccel(),
      x: ship.x,
      y: ship.y,
      px: ship.x,
      py: ship.y,
    };
    if (lane !== undefined) pod.lane = lane;
    this.pods.push(pod);
  }

  /**
   * Every NPC pod one tick on: drifting clear, then flown to its station in view, or placed along a
   * straight line by the clock out of it, as a trip record is. In, its ship waits there for its rebuild.
   */
  private moveNpcPods(): void {
    if (this.pods.length === 0) return;
    const kept: NpcPod[] = [];
    for (const pod of this.pods) {
      const base = this.bases.find((each) => each.id === pod.base);
      // Its station is gone from the layout: the pod goes with it.
      if (!base) continue;
      const dock = this.dockPoint(false, base.body);
      pod.px = pod.x;
      pod.py = pod.y;
      let arrived = false;
      if (!pod.flying) {
        this.driftPod(pod);
        if (this.clock >= pod.depart) {
          pod.flying = true;
          pod.aim = { ...dock };
        }
      } else if (pod.record) {
        const { fromX, fromY, start, arrive } = pod.record;
        const share = Math.min(1, (this.clock - start) / Math.max(TICK, arrive - start));
        pod.x = fromX + (dock.x - fromX) * share;
        pod.y = fromY + (dock.y - fromY) * share;
        pod.aim = { ...dock };
        arrived = share >= 1;
        // Come into view, it's flown again, at the speed it was making.
        if (!arrived && this.inView(pod.x, pod.y)) {
          // Never inside a place it goes round: out where its line crosses the edge (`docs/navigation-plan.md`).
          this.leavePlaces(pod, [{ x: fromX, y: fromY }, dock], dock);
          if (this.insideAvoided(pod.x, pod.y, dock)) this.navWokeInside++;
          const seconds = Math.max(TICK, arrive - start);
          pod.vx = (dock.x - fromX) / seconds;
          pod.vy = (dock.y - fromY) / seconds;
          delete pod.record;
        }
      } else if (!this.inView(pod.x, pod.y)) {
        const distance = Math.hypot(dock.x - pod.x, dock.y - pod.y);
        pod.record = { fromX: pod.x, fromY: pod.y, start: this.clock, arrive: this.clock + this.podFlightSeconds(distance, pod.accel) };
        pod.vx = pod.vy = 0;
      } else arrived = this.flyPod(pod, dock);
      if (arrived) this.podIn(pod, base);
      else kept.push(pod);
    }
    this.pods = kept;
  }

  /** An NPC pod is in: its ship joins the line for a rebuild, or its lane starts counting down to a new hauler. */
  private podIn(pod: NpcPod, base: Base): void {
    const { lost } = pod;
    // Traffic whose yard has the parts is rebuilt at once, as it always was when lost; a defender,
    // or traffic short of parts, waits in line for them (`spendBaseParts`).
    const cost = lost ? this.hullPrice(lost.model) : 0;
    if (lost && !lost.defender && base.lostTraffic.length === 0 && (cost <= 0 || this.hasStockFor(cost, base))) this.rebuildLost(base, lost, cost);
    else if (lost) base.lostTraffic.push(lost);
    if (pod.lane !== undefined) {
      const waiting = this.laneLost.find((lost) => lost.lane === pod.lane && lost.at === POD_PENDING);
      if (waiting) waiting.at = this.clock + this.tuning.laneRespawn;
    }
  }

  /**
   * How long a pod takes over a distance flown at its best, as a trip record times it: speeding up
   * half way and braking the rest, or cruising between at the pod's top speed.
   */
  podFlightSeconds(distance: number, accel: number): number {
    const top = Math.max(1, this.tuning.podSpeed);
    const a = Math.max(1, accel);
    return distance <= (top * top) / a ? 2 * Math.sqrt(distance / a) : distance / top + top / a;
  }

  private removeShip(ship: Ship): void {
    const others = (pilots: DronePilot[]) => pilots.filter((pilot) => pilot.ship !== ship);
    this.drones = others(this.drones);
    this.traffic = others(this.traffic);
    this.fighters = this.fighters.filter((pilot) => pilot.ship !== ship);
    if (this.distress?.ship === ship) this.distress = null;
    // A regular who lost their ship keeps who they are and how well they know you, shipless.
    for (const regular of this.regulars ?? []) if (regular.ship === ship) regular.ship = null;
  }

  private get pirateShips(): Ship[] {
    return this.fighters.filter((pilot) => pilot.ship.faction === "pirate").map((pilot) => pilot.ship);
  }

  /** The pirate base builds more pirates from money beyond its reserve, up to its cap. */
  private spendPirateCredits(): void {
    const { tuning, pirateBase } = this;
    if (!pirateBase || tuning.defenderPrice <= 0) return;
    if (this.pirateShips.length >= this.pirateCap) return;
    if (this.pirateCredits - tuning.pirateReserve < tuning.defenderPrice) return;
    this.pirateCredits -= tuning.defenderPrice;
    this.addFighter(pirateBase.x, pirateBase.y, "pirate");
  }

  /** The parts a pirate still lacks that would fit it, in the order the base buys them. */
  pirateWishlist(ship: Ship): PartId[] {
    return this.wantsToBuy(ship, PIRATE_PARTS);
  }

  /**
   * While the black market is berthed, the base buys parts for the pirates at home, one at
   * a time. Once every pirate has everything and the base is at its cap, it buys a new hull,
   * which raises the cap, up to the most it may have.
   */
  private tradeWithBlackMarket(): void {
    const { tuning } = this;
    const spare = this.pirateCredits - tuning.pirateReserve;
    const pirates = this.pirateShips;
    for (const ship of pirates) {
      if (!this.isHome(ship)) continue;
      const next = this.pirateWishlist(ship)[0];
      if (!next) continue;
      const price = this.partPrice(next);
      if (spare < price) return;
      this.pirateCredits -= price;
      this.equip(ship, next);
      ship.upkeep += price;
      this.events.push({ type: "sale", x: ship.x, y: ship.y });
      return;
    }
    const fitted = pirates.every((ship) => this.pirateWishlist(ship).length === 0);
    if (!fitted || pirates.length < this.pirateCap || this.pirateCap >= tuning.pirateCapMax) return;
    if (spare < tuning.pirateHullPrice) return;
    this.pirateCredits -= tuning.pirateHullPrice;
    this.pirateCap++;
    if (tuning.chatter) this.chatter.blackMarketHull(this);
  }

  /** Where the black market berths at the pirate base, and the way it comes and goes: straight out from what the base goes round. */
  private blackMarketLane(): { x: number; y: number; dx: number; dy: number } | null {
    const base = this.pirateBase;
    if (!base) return null;
    const ring = this.pirateSpec?.rings?.[0];
    const from = ring ? orbitsAt(ring.center, this.clock) : { x: 0, y: 0 };
    const away = Math.hypot(base.x - from.x, base.y - from.y) || 1;
    const dx = (base.x - from.x) / away;
    const dy = (base.y - from.y) / away;
    // Its berth's distance out from the base's middle, on the far side from what the base goes round.
    const spot = padOf(base, "berth");
    const out = spot ? Math.hypot(spot.x, spot.y) : 0;
    return { x: base.x + dx * out, y: base.y + dy * out, dx, dy };
  }

  /**
   * The black market comes in along its lane, braking all the way, berths beside the pirate
   * base to trade for a while, then speeds off the way it came. It keeps pace with the base.
   */
  private moveBlackMarket(dt: number): void {
    const { tuning } = this;
    const lane = this.blackMarketLane();
    if (!lane) return;
    let market = this.blackMarket;
    if (!market) {
      // It only calls at a pirate base with a black market part.
      if (tuning.blackMarketInterval <= 0 || !this.pirateBase || !hasPart(this.pirateBase, "blackMarket")) return;
      this.blackMarketTimer -= dt;
      if (this.blackMarketTimer > 0) return;
      const x = lane.x + lane.dx * BLACK_MARKET_APPROACH;
      const y = lane.y + lane.dy * BLACK_MARKET_APPROACH;
      // It doesn't appear where the player is looking: it waits until the lane's far end is off screen.
      if (this.inView(x, y)) return;
      this.blackMarketTimer = tuning.blackMarketInterval;
      market = { stage: "arriving", time: 0, x, y, px: x, py: y, angle: 0, speed: 0, burn: 0, cargo: 0, loadTimer: 0 };
      this.blackMarket = market;
    }
    market.px = market.x;
    market.py = market.y;
    market.time += dt;
    market.burn = 0;
    // Its place along the lane: how far out from the berth.
    let out = (market.x - lane.x) * lane.dx + (market.y - lane.y) * lane.dy;
    if (market.stage === "arriving") {
      // Inward is negative speed. Brakes so it stops right at the berth.
      const most = Math.min(BLACK_MARKET_SPEED, Math.sqrt(2 * BLACK_MARKET_ACCELERATION * Math.max(0, out)));
      const want = -most;
      const change = Math.max(-BLACK_MARKET_ACCELERATION * dt, Math.min(BLACK_MARKET_ACCELERATION * dt, want - market.speed));
      if (Math.abs(change) > 1e-9) market.burn = change > 0 === market.speed < 0 ? -1 : 1;
      market.speed += change;
      out = Math.max(0, out + market.speed * dt);
      if (out <= 0.5) {
        out = 0;
        market.speed = 0;
        market.stage = "berthed";
        market.time = 0;
        if (tuning.chatter) this.chatter.blackMarketArrived(this);
      }
    } else if (market.stage === "berthed") {
      out = 0;
      this.loadBlackMarket(market, dt);
      this.tradeWithBlackMarket();
      if (market.time >= BLACK_MARKET_STAY) {
        market.stage = "leaving";
        market.time = 0;
        if (tuning.chatter) this.chatter.blackMarketLeaving(this, market.cargo);
      }
    } else {
      market.speed = Math.min(BLACK_MARKET_SPEED, market.speed + BLACK_MARKET_ACCELERATION * dt);
      market.burn = market.speed < BLACK_MARKET_SPEED ? 1 : 0;
      out += market.speed * dt;
      // Gone once it's out past where it came in, and off the screen: in view it flies on.
      if (out > BLACK_MARKET_APPROACH && !this.inView(lane.x + lane.dx * out, lane.y + lane.dy * out)) {
        this.blackMarket = null;
        return;
      }
    }
    // Along the lane from the berth, which moves with the base.
    market.x = lane.x + lane.dx * out;
    market.y = lane.y + lane.dy * out;
    market.angle = Math.atan2(lane.dy, lane.dx) + (market.stage === "leaving" ? 0 : Math.PI);
  }

  /** It buys the base's ore at its own price, paid to the pirates, up to what it holds. */
  private loadBlackMarket(market: BlackMarket, dt: number): void {
    const { tuning } = this;
    market.loadTimer += dt * BLACK_MARKET_LOAD_RATE;
    while (market.loadTimer >= 1) {
      market.loadTimer -= 1;
      const id = this.oreOrder(this.pirateOre).find((each) => (this.pirateOre.get(each) ?? 0) > 0);
      if (!id || market.cargo + volumeOf(id) > tuning.blackMarketCapacity) {
        market.loadTimer = 0;
        return;
      }
      this.addTo(this.pirateOre, id, -1);
      market.cargo += volumeOf(id);
      this.accountFor(PIRATE_BASE_ID)!.credits += this.price(PIRATES, MARKET, id);
    }
  }


  /** How much ore the pirate base would sell this ship: only to an empty hold, close by. */
  pirateBaseBuyable(ship: Ship): number {
    const base = this.pirateBase;
    if (!base || ship.faction === "pirate" || this.oreIn(ship) > 0 || !trades(base, "sells", PLAIN_ORE)) return 0;
    if (Math.hypot(ship.x - base.x, ship.y - base.y) > this.tuning.pirateBaseReach) return 0;
    const depositSells = this.price(PIRATES, SHIP, PLAIN_ORE);
    const affordable = depositSells > 0 ? Math.floor(this.accountOf(ship).credits / depositSells) : Infinity;
    return Math.max(0, Math.min(this.oreCount(this.pirateOre), affordable, this.cargoSpace(ship)));
  }

  /** Notes the places the player has reached. */
  private discover(): void {
    const { ship, discovered } = this;
    if (this.isDocked(ship)) discovered.add("dock");
    if (this.depositAt(ship)) discovered.add("deposit");
    if (this.atPirateBase(ship)) discovered.add("seller");
    // The chart draws only what the player has been to: a place from inside its reach,
    // a body from a few of its own radii out, or its air. Kept with discovered, so it saves.
    for (const poi of this.pois) {
      if (Math.hypot(ship.x - poi.x, ship.y - poi.y) < poi.reach) discovered.add(`chart:${this.chartKey(poi)}`);
    }
    // A body is found by its pull too (`docs/uncharted-plan.md`): the ship feels it before it bites, so
    // a course that plans only round what is charted swerves in time.
    for (const { body, x, y } of this.bodySpots) {
      const sight = Math.max(body.radius * this.tuning.bodySight, body.atmosphere, keepOutRadius(body) * this.tuning.bodyFeel);
      // The star is always charted, whatever world was put in since the game began.
      if (body.kind === "star" || Math.hypot(ship.x - x, ship.y - y) < sight) discovered.add(`chart:body:${body.name}`);
    }
    // An anchor is found when its size comes within the screen, so a size of zero is found too.
    const { halfWidth, halfHeight } = this.screen;
    for (const anchor of this.anchors) {
      const at = orbitsAt(anchor.orbits, this.clock);
      if (Math.abs(ship.x - at.x) < halfWidth + anchor.radius && Math.abs(ship.y - at.y) < halfHeight + anchor.radius) {
        discovered.add(`chart:anchor:${anchor.id}`);
      }
    }
    // A cloud the same way, by its centre and `radius` (`docs/clouds-plan.md`, step 4): no need to fly inside.
    for (const cloud of this.clouds) {
      const at = cloudAt(cloud, this.clock);
      if (Math.abs(ship.x - at.x) < halfWidth + cloud.radius && Math.abs(ship.y - at.y) < halfHeight + cloud.radius) {
        discovered.add(`chart:cloud:${cloud.id}`);
      }
    }
    // The first trip beyond home (`docs/first-colour-plan.md`, slice 3), however the ship travels: only its place counts.
    if (!discovered.has("look:left") && !this.down && this.extraFields.length > 0) {
      if (Math.hypot(ship.x - this.field.x, ship.y - this.field.y) > this.homeLine()) discovered.add("look:left");
    }
  }

  /** How far from the first field the player has left home. */
  homeLine(): number {
    const { field } = this;
    const station = this.homeStation();
    return LEAVE_HOME * Math.max(field.reach, station ? Math.hypot(station.body.x - field.x, station.body.y - field.y) : 0);
  }

  /** The station nearest the first field, of those with a dock (`nearestBase`), or null in a world with none. */
  private homeStation(): Base | null {
    return this.baseOf(this.nearestDock(this.field.x, this.field.y));
  }

  /** Whether another field than the first, or another station than the one nearest it, is on the chart. */
  private chartedBeyondHome(): boolean {
    const home = this.homeStation();
    const near = new Set([`chart:extra:${this.extraFields[0]?.spec.id}`, `chart:outpost:${home?.spec.id}`]);
    return [...this.discovered].some((key) => (key.startsWith("chart:extra:") || key.startsWith("chart:outpost:")) && !near.has(key));
  }

  /** Back to the plain look: home not left, and the moment not seen. */
  private forgetLook(): void {
    this.discovered.delete("look:left");
    this.discovered.delete("look:seen");
  }

  /** For the dev panel (`docs/first-colour-plan.md`): as if the player had never left home, or had just now. */
  devLook(to: "plain" | "left"): void {
    this.forgetLook();
    if (to === "left") this.discovered.add("look:left");
  }

  /** Every star is on the chart from the start (`docs/uncharted-plan.md`). */
  private chartStars(): void {
    for (const body of this.bodies) if (body.kind === "star") this.discovered.add(`chart:body:${body.name}`);
  }

  /** Whether the chart draws a cloud: found, like an anchor, once any of it has been on screen. */
  chartSeenCloud(cloud: { id: string }): boolean {
    return this.discovered.has(`chart:cloud:${cloud.id}`);
  }

  /**
   * For the dev panel (`docs/uncharted-plan.md`): forgets every chart key but the star's, to try the
   * uncharted autopilot from any save.
   */
  devForgetChart(): void {
    for (const key of [...this.discovered]) if (key.startsWith("chart:")) this.discovered.delete(key);
    this.chartStars();
  }

  /** For the dev panel: charts every body, place, anchor and cloud, to get back from `devForgetChart`. */
  devChartEverything(): void {
    for (const body of this.bodies) this.discovered.add(`chart:body:${body.name}`);
    for (const poi of this.allPois()) this.discovered.add(`chart:${this.chartKey(poi)}`);
    for (const anchor of this.anchors) this.discovered.add(`chart:anchor:${anchor.id}`);
    for (const cloud of this.clouds) this.discovered.add(`chart:cloud:${cloud.id}`);
  }

  /** Whether the chart draws an anchor: found once any of it has been on screen. */
  chartSeenAnchor(anchor: AnchorSpec): boolean {
    return this.discovered.has(`chart:anchor:${anchor.id}`);
  }

  /** The chart's own key for a place: what the discovered set holds for it. */
  chartKey(poi: Poi): string {
    if (poi === this.pirateBase) return "pirate base";
    const extra = this.extraFields.find(({ poi: at }) => at === poi);
    if (extra) return `extra:${extra.spec.id}`;
    // Saves call these "outpost:", from when the designer's stations were only that.
    const base = this.baseOf(poi);
    if (base) return `outpost:${base.spec.id}`;
    return "place";
  }

  /** Whether the chart draws a place: only what the player has visited. */
  chartSeenPoi(poi: Poi): boolean {
    return this.discovered.has(`chart:${this.chartKey(poi)}`);
  }

  /** Whether the chart draws a body: only what the player has been near. */
  chartSeenBody(body: SolidBody): boolean {
    return this.discovered.has(`chart:body:${body.name}`);
  }

  /** Whether a ship is close enough to the pirate base to trade there. */
  atPirateBase(ship: Ship = this.ship): boolean {
    const base = this.pirateBase;
    return !!base && Math.hypot(ship.x - base.x, ship.y - base.y) <= this.tuning.pirateBaseReach;
  }

  /** Buys a full hold from the pirate base, at the deposit's price. Returns how much. */
  buyFromPirateBase(ship: Ship): number {
    const amount = this.pirateBaseBuyable(ship);
    if (amount <= 0) return 0;
    let taken = 0;
    for (const id of this.oreOrder(this.pirateOre)) {
      const held = this.pirateOre.get(id) ?? 0;
      for (let i = 0; i < held && taken < amount; i++) {
        if (this.placeInBay(ship, id) === 0) break;
        this.addTo(this.pirateOre, id, -1);
        taken++;
      }
      if (taken >= amount) break;
    }
    if (taken === 0) return 0;
    const credits = this.price(PIRATES, SHIP, PLAIN_ORE, taken);
    ship.oreField = null;
    this.accountOf(ship).credits -= credits;
    this.accountFor(PIRATE_BASE_ID)!.credits += credits;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return amount;
  }

  /**
   * The station only spends parts beyond its reserve, and only on its lost ships: each in its own
   * turn, the first in line first (`docs/starter-system-plan.md`, step 7).
   */
  private spendStationParts(): void {
    for (const base of this.bases) this.spendBaseParts(base);
  }

  /**
   * One base's rebuild: the first of its lost ships, once it has the parts beyond its reserve. The
   * ship pays the price out of its own account, into debt if need be, and the station is paid and
   * spends the parts. The rebuilt ship carries that account on.
   */
  private spendBaseParts(base: Base): void {
    const { tuning } = this;
    const lost = base.lostTraffic[0];
    if (!lost) return;
    const cost = lost.defender ? tuning.defenderPrice : this.hullPrice(lost.model);
    if (!this.holdsParts(base, this.serviceParts(cost), tuning.stationReserveParts)) return;
    base.lostTraffic.shift();
    this.rebuildLost(base, lost, cost);
  }

  /** A lost ship comes back from its station's dock, on its old account, which pays the rebuild. */
  private rebuildLost(base: Base, lost: LostShip, cost: number): void {
    const dock = this.dockPoint(false, base.body);
    const account = { credits: lost.credits };
    if (lost.defender) {
      const ship = this.addFighter(dock.x, dock.y, "defender", base.id, lost.model).ship;
      if (lost.post !== undefined) ship.post = lost.post;
      this.chargeRebuild(ship, account, cost, base);
      this.dockInside(ship, base);
      if (this.tuning.chatter) this.chatter.defenderLaunched(this, base.body);
    } else {
      const pilot = this.addTraffic(dock.x, dock.y, lost.model, base.id);
      if (lost.field !== undefined) pilot.working = lost.field;
      const { ship } = pilot;
      this.chargeRebuild(ship, account, cost, base);
      this.dockInside(ship, base);
      if (this.tuning.chatter) this.chatter.trafficReplaced(this, ship, base.body);
    }
    this.events.push({ type: "sale", x: dock.x, y: dock.y });
  }

  /** A rebuilt ship takes on its old account, and pays its station for the rebuild out of it. */
  private chargeRebuild(ship: Ship, account: { credits: number }, cost: number, base: Base): void {
    ship.credits = account.credits;
    this.chargeForService(ship, cost, base);
    ship.upkeep += cost;
  }

  private moveShots(dt: number): void {
    const remaining: Shot[] = [];
    for (const shot of this.shots) {
      shot.life -= dt;
      if (shot.life <= 0) continue;

      let stationHit: ReturnType<typeof sweepOutline> = null;
      for (const dock of this.docks) {
        const from = this.toStationAxes(shot.x - dock.x, shot.y - dock.y, dock);
        const move = this.toStationAxes(shot.vx * dt, shot.vy * dt, dock);
        const { outline, reach } = stationOutline((dock as FrameBody).frame);
        if (sweepCircle(from.x, from.y, move.x, move.y, reach) === null) continue;
        const dockHit = sweepOutline(outline, from.x, from.y, move.x, move.y, 0);
        if (dockHit && (!stationHit || dockHit.t < stationHit.t)) stationHit = dockHit;
      }

      let hit: Rock | null = null;
      let hitT = Infinity;
      for (const rock of this.rocks) {
        // A rock in a clamp or a catch is nobody's to shoot at: shots pass it by.
        if (rock.held) continue;
        const t = sweepCircle(
          shot.x - rock.x,
          shot.y - rock.y,
          (shot.vx - rock.vx) * dt,
          (shot.vy - rock.vy) * dt,
          rock.radius,
        );
        if (t !== null && t < hitT) {
          hitT = t;
          hit = rock;
        }
      }

      let hitShip: Ship | null = null;
      for (const ship of this.ships) {
        if (ship === shot.from || (shot.guard && ship.faction !== "pirate") || this.sameSide(shot.from, ship)) continue;
        const t = sweepCircle(
          shot.x - ship.x,
          shot.y - ship.y,
          (shot.vx - ship.vx) * dt,
          (shot.vy - ship.vy) * dt,
          shipReach(ship, shot.x - ship.x, shot.y - ship.y),
        );
        if (t !== null && t < hitT) {
          hitT = t;
          hit = null;
          hitShip = ship;
        }
      }

      if (stationHit && stationHit.t < hitT && !shot.guard) {
        const x = shot.x + shot.vx * dt * stationHit.t;
        const y = shot.y + shot.vy * dt * stationHit.t;
        this.events.push({ type: "hit", x, y });
        continue;
      }

      if (hitShip) {
        const x = shot.x + shot.vx * dt * hitT;
        const y = shot.y + shot.vy * dt * hitT;
        this.events.push({ type: "hit", x, y });
        // Where the shot was, not where it struck, picks the module it wears: as it always has.
        this.shootShip(hitShip, shot.from, shot.x, shot.y, this.tuning.shotDamage);
        continue;
      }

      if (hit) {
        const x = shot.x + shot.vx * dt * hitT;
        const y = shot.y + shot.vy * dt * hitT;
        this.events.push({ type: "hit", x, y });
        this.hitRock(hit, x, y, shot.from, 1, shot.precise, this.tuning.preciseChance);
        continue;
      }

      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      remaining.push(shot);
    }
    this.shots = remaining;
  }

  /**
   * A hit on a rock, from a shot or a beam's bite: it takes `take` from the rock's hp, a precise
   * hit may free ore where it landed, and a rock it breaks flings ore only when it isn't precise.
   */
  private hitRock(rock: Rock, x: number, y: number, from: Ship, take: number, precise: boolean, frees: number): void {
    rock.hp -= take;
    if (precise && this.random() < frees) this.releaseOre(x, y, rock, from);
    if (rock.hp <= 0) this.breakRock(rock, from, !precise);
  }

  /**
   * A hit on a ship, from a shot or a beam's bite, `from` the ship that fired, at (x, y). A ship in
   * the dock is safe: hits pass through. Anywhere else they do damage, and the law hears of it.
   */
  private shootShip(ship: Ship, from: Ship, x: number, y: number, damage: number): void {
    if (this.safeAtDock(ship)) return;
    ship.hull -= damage;
    ship.damageTaken += damage;
    this.damageModule(ship, x - ship.x, y - ship.y, damage);
    ship.shotFrom = { x: from.x, y: from.y };
    this.distress = { ship, age: 0 };
    if (this.tuning.chatter && !this.isBayDrone(ship)) this.chatter.shot(this, ship, from);
    this.judgeHit(ship, from);
    const player = ship === this.ship;
    this.events.push({ type: "impact", x: ship.x, y: ship.y, damage, player });
    if (ship.hull <= 0 && from.faction === "pirate") {
      ship.pirateKilledAt = this.clock;
      ship.pirateKilledIn = this.miningFieldAt(ship.x, ship.y).id;
    }
    if (ship.hull <= 0) this.wreckShip(ship);
  }

  /**
   * Anyone hitting anyone gets a response. One hit on a pirate marks the shooter with every
   * pirate. A few hits on anyone else, close enough together, get the shooter reported, and
   * from then on it counts as a pirate to the station. Pirates are outlaws already, and the
   * defender is the law, so neither is judged.
   */
  private judgeHit(victim: Ship, attacker: Ship): void {
    if (attacker === victim || attacker.faction === "pirate") return;
    if (victim.faction === "pirate") {
      if (attacker.marked) return;
      attacker.marked = true;
      if (this.tuning.chatter) this.chatter.marked(this, victim, attacker);
      return;
    }
    if (attacker.faction === "defender" || attacker.wanted) return;
    // The player can't report anyone yet, and a drone doesn't report its owner.
    if (victim === this.ship || victim.owner === attacker) return;
    let grudges = this.grudges.get(victim);
    if (!grudges) {
      grudges = new Map();
      this.grudges.set(victim, grudges);
    }
    const forgotten = this.clock - this.tuning.grudgeFadeSeconds;
    const hits = (grudges.get(attacker) ?? []).filter((at) => at > forgotten);
    hits.push(this.clock);
    grudges.set(attacker, hits);
    if (hits.length < this.tuning.trafficPatience) return;
    grudges.delete(attacker);
    // The defender is the station's own, so its word is enough. Anyone else runs home to tell.
    if (victim.faction === "defender") {
      this.reportWanted(attacker, victim);
      return;
    }
    // With the law right there, there's no need to run home.
    if (this.defenderNear(victim)) {
      this.reportWanted(attacker, victim);
      return;
    }
    const pilot = [...this.traffic, ...this.drones].find((candidate) => candidate.ship === victim);
    if (!pilot) return;
    pilot.report(attacker);
    if (this.tuning.chatter) this.chatter.reporting(this, victim, attacker);
  }

  /** Whether a defender is close enough to `ship` to take a report in person. */
  defenderNear(ship: Ship): boolean {
    const { witnessRange } = this.tuning;
    return this.fighters.some(
      ({ ship: defender }) =>
        defender.faction === "defender" && defender.hull > 0 && Math.hypot(defender.x - ship.x, defender.y - ship.y) < witnessRange,
    );
  }

  /** The station hears that `attacker` went after `victim`: from now on it's wanted. */
  reportWanted(attacker: Ship, victim: Ship): void {
    if (attacker.wanted || attacker.faction === "pirate") return;
    attacker.wanted = true;
    if (this.tuning.chatter) this.chatter.reported(this, attacker, victim);
  }

  /**
   * Whether `attacker` is a danger to `target`. A pirate is to anyone with ore aboard or marked.
   * Traffic fears a wanted ship, and a wanted one no longer fears its own kind
   * (`docs/wanted-plan.md`, step 5). The law is a danger too, to a wanted ship that can pay its
   * fine: one that can't has nowhere to run, so it stays and takes its chances.
   */
  threatens(attacker: Ship, target: Ship): boolean {
    if (attacker === target || attacker.hull <= 0) return false;
    // A ship already going up is no danger, and shooting it more only wrecks what it would leave.
    if (target.critical > 0) return false;
    // A bay drone is judged as its owner: a pirate that would go for you goes for your drones too.
    if (target.owner && this.isBayDrone(target)) return attacker !== target.owner && this.threatens(attacker, target.owner);
    if (attacker.faction === "pirate") return target.faction !== "pirate" && (this.oreIn(target) > 0 || target.marked);
    if (attacker.faction === "defender") return target.wanted && this.canPayFine(target);
    return attacker.wanted && !target.wanted;
  }

  /** Whether a wanted ship has what its fine costs, which decides if the law is a danger to it. */
  canPayFine(ship: Ship): boolean {
    return this.accountOf(ship).credits >= this.tuning.wantedFine;
  }

  /**
   * Whether a dock has finished buying a ship's hold: nothing aboard it would still take here. A
   * wanted ship pays its fine out of what its load just earned, so the sale comes first
   * (`docs/wanted-plan.md`, step 4).
   */
  private soldOutHere(ship: Ship): boolean {
    const base = this.baseAt(ship);
    if (!base || !this.sellsOre(ship) || this.intakeOnly(ship)) return true;
    const trader = ship.faction ? null : this.trafficPilotOf(ship);
    if (trader && trader.sellAt !== null && trader.sellAt !== base.id) return true;
    const next = this.nextOreOut(ship);
    return !next || !trades(base.body, "buys", next.placed.module.part) || !this.takesOre(base, next.placed.module.part, ship);
  }

  /**
   * A wanted ship in a dock settles up (`docs/wanted-plan.md`, step 4): the fine goes from its
   * account to the base's, the mark comes off and the station says so. Answers whether it paid.
   */
  private payWantedFine(ship: Ship): boolean {
    // Traffic sells its load, and so pays, in the service ring too; the player settles up in a dock.
    const base = ship === this.ship ? this.baseAt(ship) : this.stopAt(ship);
    const fine = this.tuning.wantedFine;
    if (!base || !ship.wanted || !this.soldOutHere(ship)) return false;
    const account = this.accountOf(ship);
    if (account.credits < fine) return false;
    ship.wanted = false;
    this.dockedWanted.delete(ship);
    this.chargeCredits(account, fine, base);
    if (this.tuning.chatter) this.chatter.fined(this, ship, base, fine);
    return true;
  }

  /**
   * Wanted ships in docks settle up, and one that can't pay is turned out to its work again after
   * `wantedShelterSeconds`, the law still on it (`docs/wanted-plan.md`, step 4). The player is
   * never turned out: the fine just waits for the credits. Runs twice a tick, before the pilots
   * think and again once the docks have unloaded, so a sale that pays for the fine is settled the
   * moment it's done: the wait is the same tick each time, so nothing is counted twice.
   */
  private settleWanted(): void {
    for (const ship of [this.ship, ...this.pilots.map((pilot) => pilot.ship)]) {
      this.payWantedFine(ship);
      if (!ship.wanted || !this.isDocked(ship)) {
        this.dockedWanted.delete(ship);
        continue;
      }
      if (ship === this.ship) continue;
      // The wait starts the tick it docks, whether or not a load is still being sold: the fine
      // comes out of that, but the sale is what would pay it, so it isn't turned out mid-sale.
      const since = this.dockedWanted.get(ship);
      if (since === undefined) {
        this.dockedWanted.set(ship, this.clock);
        continue;
      }
      if (!this.soldOutHere(ship) || this.clock - since < this.tuning.wantedShelterSeconds) continue;
      this.dockedWanted.delete(ship);
      const pilot = this.pilotFlying(ship);
      if (pilot instanceof DronePilot) pilot.stopSheltering();
    }
  }

  /**
   * The ship's guns. On Space every working gun fires together and they wait on the slowest, as
   * they always have. Without it, an auto-mine program fires each gun on its own, when that gun
   * is lined up on a rock it may shoot.
   */
  private fireShots(ship: Ship): void {
    // Guns don't fire inside a station, nor on its beam.
    if (this.insideStation(ship) || (ship.dock && ship.dock.stage !== "claimed")) return;
    const working = this.workingGuns(ship);
    if (working.length === 0) return;
    // A gun that's out of what it consumes doesn't fire: it's undamaged, only dry.
    const guns = working.filter((mount) => this.hasRounds(ship, mount));
    if (ship.controls.fire) {
      // A beam keeps its own wait and never shares Space's: a Gun 2 beside it doesn't slow it.
      for (const mount of guns) if (this.gunAt(ship, mount).beam) this.burnBeam(ship, mount);
      if (ship.cooldown > 0) return;
      if (guns.length === 0) {
        // A dry click, no more often than the gun would fire.
        if (ship === this.ship) this.events.push({ type: "dry", x: ship.x, y: ship.y });
        ship.cooldown = 1 / this.tuning.shotsPerSecond;
        return;
      }
      // A gun reloading has rounds coming, so it gives no dry click: it only waits.
      const ready = guns.filter((mount) => !this.gunAt(ship, mount).beam && this.gunReady(ship, mount));
      if (ready.length === 0) return;
      let wait = 0;
      for (const mount of ready) if (this.gunReady(ship, mount)) wait = Math.max(wait, this.fireGun(ship, mount));
      ship.cooldown = wait;
      for (const mount of ready) ship.gunCooldowns.set(mount.id, wait);
      return;
    }
    this.autoMine(ship, guns);
  }

  /** The mounts holding a working gun, a turret's gun among them. */
  private workingGuns(ship: Ship): Mount[] {
    return mountsOf(ship).filter((mount) => {
      const module = ship.fit[mount.id];
      return works(module) && partOf(module.part).kind === "gun";
    });
  }

  /**
   * Where one gun's shot starts and which way it flies: from the line through its mount, just
   * clear of the hull, the way the gun faces (a turret's gun, the way its own turret points), and
   * how far it carries against the ship.
   */
  private gunLine(ship: Ship, mount: Mount): { x: number; y: number; angle: number; reach: number; turret: boolean } {
    const turret = isTurretGun(mount.id);
    const aim = (turret ? ship.turretAngles[mount.id] : undefined) ?? facing(mount);
    const angle = ship.angle + aim;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const aside = (-mount.x * Math.sin(aim) + mount.y * Math.cos(aim)) * SHIP_RADIUS;
    return {
      x: ship.x + cos * (SHIP_RADIUS + 4) - sin * aside,
      y: ship.y + sin * (SHIP_RADIUS + 4) + cos * aside,
      angle,
      reach: this.gunAt(ship, mount).reach,
      turret,
    };
  }

  /** The numbers of the gun on a mount (`src/guns.ts`), a turret's cut to its reach included. */
  gunAt(ship: Ship, mount: Mount): Gun {
    const module = ship.fit[mount.id];
    return gunOf(this.tuning, module ? subtypeOf(module.part) : undefined, isTurretGun(mount.id));
  }

  /**
   * A beam lit this tick: it hits where it points, the nearest of rock, ship and station on its
   * line within its reach, by the rules shots follow. It bites whenever its own wait is over, and
   * is kept in `beams` for the renderer either way. A cold one flickers instead of holding: its
   * roll for a dark spell comes every tenth of a second, at `coldMisfire × its cold`
   * (`docs/cloud-hazards-plan.md`, step 2).
   */
  private burnBeam(ship: Ship, mount: Mount): void {
    const gun = this.gunAt(ship, mount);
    const line = this.gunLine(ship, mount);
    const cold = Math.min(1, Math.max(0, ship.fit[mount.id]?.cold ?? 0));
    if (cold > 0) {
      let waits = this.flickers.get(ship);
      if (!waits) this.flickers.set(ship, (waits = new Map()));
      if ((waits.get(mount.id) ?? 0) > this.now) return;
      if (this.random() < this.tuning.coldMisfire * cold) {
        waits.set(mount.id, this.now + FLICKER_SECONDS);
        this.events.push({ type: "misfire", x: line.x, y: line.y });
        return;
      }
    }
    // A lit beam rolls to start a fire once a second while it's on (`docs/cloud-hazards-plan.md`, step 3).
    if (this.clouds.length > 0) {
      let rolls = this.beamSparks.get(ship);
      if (!rolls) this.beamSparks.set(ship, (rolls = new Map()));
      if ((rolls.get(mount.id) ?? -Infinity) <= this.now) {
        rolls.set(mount.id, this.now + BEAM_SPARK_SECONDS);
        this.ignite(ship, line.x, line.y);
      }
    }
    const mx = Math.cos(line.angle) * line.reach;
    const my = Math.sin(line.angle) * line.reach;
    let t = 1;
    let rock: Rock | null = null;
    let target: Ship | null = null;
    for (const dock of this.docks) {
      const from = this.toStationAxes(line.x - dock.x, line.y - dock.y, dock);
      const move = this.toStationAxes(mx, my, dock);
      const { outline, reach } = stationOutline((dock as FrameBody).frame);
      if (sweepCircle(from.x, from.y, move.x, move.y, reach) === null) continue;
      const hit = sweepOutline(outline, from.x, from.y, move.x, move.y, 0);
      if (hit && hit.t < t) t = hit.t;
    }
    for (const each of this.rocks) {
      // A rock in a clamp or a catch is nobody's to shoot at, as for shots.
      if (each.held) continue;
      const at = sweepCircle(line.x - each.x, line.y - each.y, mx, my, each.radius);
      if (at !== null && at < t) {
        t = at;
        rock = each;
        target = null;
      }
    }
    for (const each of this.ships) {
      if (each === ship || this.sameSide(ship, each)) continue;
      const at = sweepCircle(line.x - each.x, line.y - each.y, mx, my, shipReach(each, line.x - each.x, line.y - each.y));
      if (at !== null && at < t) {
        t = at;
        rock = null;
        target = each;
      }
    }
    const x = line.x + mx * t;
    const y = line.y + my * t;
    this.beams.push({ from: ship, mount: mount.id, x: line.x, y: line.y, ex: x, ey: y, shipX: ship.x, shipY: ship.y, hit: t < 1 });
    if ((ship.gunCooldowns.get(mount.id) ?? 0) > 0) return;
    ship.gunCooldowns.set(mount.id, 1 / gun.perSecond);
    ship.shotAgo.set(mount.id, 0);
    if (target) this.shootShip(target, ship, x, y, gun.ship);
    else if (rock) this.hitRock(rock, x, y, ship, gun.rock, gun.precise, gun.frees);
  }

  /**
   * One gun fires one shot, using up what it consumes. Returns the wait its own rate of fire sets.
   * A cold one may fumble it instead: nothing fires and no round goes, and the pull warms it by a
   * quarter of the way back (`docs/cloud-hazards-plan.md`, step 2).
   */
  private fireGun(ship: Ship, mount: Mount): number {
    const { tuning } = this;
    const gun = this.gunAt(ship, mount);
    const precise = gun.precise;
    const module = ship.fit[mount.id]!;
    const uses = partOf(module.part).consumes;
    const line = this.gunLine(ship, mount);
    const cold = Math.min(1, Math.max(0, module.cold ?? 0));
    // Drawn only by a gun that has some cold, so a warm one leaves the world's numbers alone.
    if (cold > 0 && this.random() < tuning.coldMisfire * cold) {
      module.cold = Math.max(0, cold - MISFIRE_WARM);
      this.events.push({ type: "misfire", x: line.x, y: line.y });
      return 1 / gun.perSecond;
    }
    // A shot of a gun held on its trigger warms it at `warmRate` a second between them.
    if (cold > 0) module.cold = Math.max(0, cold - tuning.warmRate / gun.perSecond);
    // The round comes from the gun's own box, never the bay (`docs/gun-box-plan.md`).
    if (uses && hasCharges(uses.item)) this.fireRound(ship, module, uses.item as PartId, uses.each);
    const cos = Math.cos(line.angle);
    const sin = Math.sin(line.angle);
    this.shots.push({
      x: line.x,
      y: line.y,
      px: line.x,
      py: line.y,
      vx: ship.vx + cos * tuning.shotSpeed,
      vy: ship.vy + sin * tuning.shotSpeed,
      life: tuning.shotLife * (line.turret ? tuning.turretRange : 1),
      precise,
      from: ship,
    });
    this.events.push({ type: "shot", x: line.x, y: line.y });
    ship.shotAgo.set(mount.id, 0);
    // In flammable cloud the shot may light it (`docs/cloud-hazards-plan.md`, step 3).
    this.ignite(ship, line.x, line.y);
    return 1 / gun.perSecond;
  }

  /**
   * The autopilot running on a ship: II rules when both are. Either flies a course from the chart;
   * II also plans it round places set to round or keep out (`docs/navigation-plan.md`, step 2).
   */
  autopilotOf(ship: Ship): "autopilot" | "autopilot2" | null {
    if (ship.parts.has("autopilot2")) return "autopilot2";
    if (ship.parts.has("autopilot")) return "autopilot";
    return null;
  }

  /** The auto-mine program running on a ship: II rules when both are, and Targeting must be loaded. */
  autoMineOf(ship: Ship): "autoMine" | "autoMine2" | null {
    if (!ship.parts.has("targeting")) return null;
    if (ship.parts.has("autoMine2")) return "autoMine2";
    if (ship.parts.has("autoMine")) return "autoMine";
    return null;
  }

  /** Whether the ship is in a state to work its programs at all: whole, flying, not in a dock. */
  private programsFly(ship: Ship): boolean {
    return ship.hull > 0 && ship.critical <= 0 && !this.isDocked(ship);
  }

  /**
   * The picked rocks an auto-mine program may shoot, in queue order: rocks only, never a ship,
   * a station or loose ore. Under "Primary only", just the main target, when it's a rock.
   */
  private minable(ship: Ship, program: "autoMine" | "autoMine2"): Rock[] {
    if (pickOf(ship.tweaks, program, "shootsAt") === "primary") {
      const main = ship.targets[0];
      return main && isRock(main) ? [main] : [];
    }
    return ship.targets.filter(isRock);
  }

  /**
   * Auto-mine: each gun whose "Fires" is on, whose own wait is over, and that is likely to hit a
   * rock it may shoot, fires on its own. It also holds Space's shared wait, so a press of Space
   * right after doesn't double the rate.
   */
  private autoMine(ship: Ship, guns: Mount[]): void {
    const program = this.autoMineOf(ship);
    if (!program || !this.programsFly(ship)) return;
    const rocks = this.minable(ship, program);
    if (rocks.length === 0) return;
    for (const mount of guns) {
      const beam = this.gunAt(ship, mount).beam;
      // A beam stays lit while it's on a rock, biting on its own wait; it never holds Space's.
      if (!beam && (ship.gunCooldowns.get(mount.id) ?? 0) > 0) continue;
      if (pickOf(ship.tweaks, program, "fires", mount.id) !== "on") continue;
      const line = this.gunLine(ship, mount);
      // A beam has no flight time to lead: it hits where it points.
      if (!rocks.some((rock) => this.likelyHit(ship, line, rock, program === "autoMine2" && !beam))) continue;
      if (beam) {
        this.burnBeam(ship, mount);
        continue;
      }
      // An earlier gun this tick may have fired the last round, or this one is reloading.
      if (!this.gunReady(ship, mount)) continue;
      const wait = this.fireGun(ship, mount);
      ship.gunCooldowns.set(mount.id, wait);
      ship.cooldown = Math.max(ship.cooldown, wait);
    }
  }

  /**
   * Whether a shot from this gun now would likely hit the rock: the rock lies ahead along the
   * gun's line, within its reach, and the line passes within its radius. With `lead` (Auto-mine
   * II), the rock must also still be on the line by the time the shot gets there, moving as it
   * moves against the ship, since the shots carry the ship's own drift. Never through another
   * ship: one on the line nearer than the rock (for II, than where the rock will be) holds the gun.
   */
  private likelyHit(ship: Ship, line: { x: number; y: number; angle: number; reach: number }, rock: Rock, lead: boolean): boolean {
    const cos = Math.cos(line.angle);
    const sin = Math.sin(line.angle);
    const onLine = (dx: number, dy: number, radius: number): number | null => {
      const along = dx * cos + dy * sin;
      const across = -dx * sin + dy * cos;
      return along + radius > 0 && along - radius <= line.reach && Math.abs(across) < radius ? along : null;
    };
    const dx = rock.x - line.x;
    const dy = rock.y - line.y;
    let along = onLine(dx, dy, rock.radius);
    if (along === null) return false;
    if (lead) {
      // Where the rock will be when the shot gets there: a ship in the way is judged against that.
      const flight = Math.max(0, along) / this.tuning.shotSpeed;
      along = onLine(dx + (rock.vx - ship.vx) * flight, dy + (rock.vy - ship.vy) * flight, rock.radius);
      if (along === null) return false;
    }
    for (const other of this.ships) {
      if (other === ship || other.hull <= 0 || this.sameSide(ship, other)) continue;
      const nearer = onLine(other.x - line.x, other.y - line.y, SHIP_RADIUS);
      if (nearer !== null && nearer < along) return false;
    }
    return true;
  }

  /**
   * The rock Turret tracking turns the turret to, or null to follow the aim as ever. The first
   * rock the loaded auto-mine program may shoot (without one, the first picked rock) within the
   * turret gun's reach; with none in reach, the first of them, so the turret is already turned
   * when it comes in.
   */
  private trackedRock(ship: Ship): Rock | null {
    if (!ship.parts.has("turretTracking") || !ship.parts.has("targeting") || !this.programsFly(ship)) return null;
    const program = this.autoMineOf(ship);
    const rocks = program ? this.minable(ship, program) : ship.targets.filter(isRock);
    if (rocks.length === 0) return null;
    // The reach of the turrets' guns: with several, the longest.
    let reach = 0;
    for (const mount of mountsOf(ship)) {
      const module = ship.fit[mount.id];
      if (isTurretGun(mount.id) && module && partOf(module.part).kind === "gun") reach = Math.max(reach, this.gunAt(ship, mount).reach);
    }
    return rocks.find((rock) => Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.radius <= reach) ?? rocks[0];
  }

  /**
   * What Face target turns to: the main target, or by its "Faces" tweak the nearest in the ship's
   * own target list (not the nearest thing in the world). Null when nothing is picked. Picked
   * again every tick, so the closest follows the ship and the targets as they move.
   */
  private faceTargetOf(ship: Ship): Targetable | null {
    const main = ship.targets[0];
    if (!main) return null;
    if ((pickOf(ship.tweaks, "faceTarget", "faces") as FacePick) !== "closest") return main;
    const away = (target: Targetable) => Math.hypot(targetSpot(target).x - ship.x, targetSpot(target).y - ship.y);
    return ship.targets.reduce((best, each) => (away(each) < away(best) ? each : best));
  }

  /**
   * Face target: while nothing else steers (no click order or course, no turn key, not in a
   * dock), turns the nose toward what it faces, any kind of target. It sets the turn for this
   * tick only, and hands back what the controls held before, to be put back once the turn is
   * applied.
   */
  private faceTarget(ship: Ship): Pick<Controls, "turn" | "stabilize"> | null {
    if (!ship.parts.has("faceTarget") || !ship.parts.has("targeting") || !this.programsFly(ship)) return null;
    if (ship.controls.turn !== 0) return null;
    if (ship === this.ship && this.clickPilot.active) return null;
    const target = this.faceTargetOf(ship);
    if (!target) return null;
    const spot = targetSpot(target);
    let pilot = this.facePilots.get(ship);
    if (!pilot) this.facePilots.set(ship, (pilot = new FacePilot(ship)));
    const held = { turn: ship.controls.turn, stabilize: ship.controls.stabilize };
    pilot.face(this, Math.atan2(spot.y - ship.y, spot.x - ship.x));
    return held;
  }

  /** A precision hit: ore comes loose where the shot landed and drifts on with the rock. */
  private releaseOre(x: number, y: number, rock: Rock, from: Ship): void {
    this.ores.push({
      x,
      y,
      px: x,
      py: y,
      vx: rock.vx,
      vy: rock.vy,
      kind: Math.floor(this.random() * ORE_KINDS),
      item: PLAIN_ORE,
      wear: 0,
      count: 1,
      from,
    });
    this.flow(PLAIN_ORE, 1);
  }

  /**
   * Breaks a rock into smaller ones and maybe some ore, marked as freed by `by` if anyone.
   * Pieces and ore drift on with the rock. A break by gun 1 may fling some ore away, worth more.
   */
  breakRock(rock: Rock, by: Ship | null = null, flings = false): void {
    const { tuning } = this;
    this.rocks.splice(this.rocks.indexOf(rock), 1);
    this.events.push({ type: "break", x: rock.x, y: rock.y, radius: rock.radius });

    // A ship that had the rock picked keeps its place in the queue: the pieces take it over,
    // the largest first. A bottom-tier rock breaks into nothing, so its place simply goes.
    const made: Rock[] = [];

    if (rock.tier > 0) {
      const pieces = 2 + Math.floor(this.random() * 2);
      const spin = this.random();
      for (let i = 0; i < pieces; i++) {
        const dir = (i / pieces) * Math.PI * 2 + spin;
        const kick = tuning.rockBreakSpeed * (0.5 + this.random() * 0.5);
        // Set apart so the pieces just touch, since they don't drift apart by themselves.
        const offset = TIER_RADIUS[rock.tier - 1] / Math.sin(Math.PI / Math.max(pieces, 2));
        this.rocks.push(
          this.makeRock(
            rock.tier - 1,
            rock.x + Math.cos(dir) * offset,
            rock.y + Math.sin(dir) * offset,
            rock.vx + Math.cos(dir) * kick,
            rock.vy + Math.sin(dir) * kick,
          ),
        );
        made.push(this.rocks[this.rocks.length - 1]);
      }
    }

    const heirs = made.slice().sort((a, b) => b.radius - a.radius);
    for (const ship of this.ships) {
      const at = ship.targets.indexOf(rock);
      if (at < 0) continue;
      ship.targets.splice(at, 1, ...heirs.filter((piece) => this.inRange(ship, piece)));
      // It was the main target: the pieces take its place, and the rule for the next one runs.
      if (at === 0) this.settleMain(ship, rock);
    }

    const rolls = rock.tier + 1;
    for (let i = 0; i < rolls; i++) {
      if (this.random() >= tuning.oreChance) continue;
      const dir = this.random() * Math.PI * 2;
      const flung = flings && this.random() < tuning.flingChance;
      const kick = flung ? 15 + this.random() * 45 : 0;
      const x = rock.x + Math.cos(dir) * rock.radius * 0.4;
      const y = rock.y + Math.sin(dir) * rock.radius * 0.4;
      this.ores.push({
        x,
        y,
        px: x,
        py: y,
        vx: rock.vx + Math.cos(dir) * kick,
        vy: rock.vy + Math.sin(dir) * kick,
        kind: Math.floor(this.random() * ORE_KINDS),
        item: PLAIN_ORE,
        wear: 0,
        count: flung ? tuning.flingOreAmount : 1,
        from: by,
      });
      this.flow(PLAIN_ORE, flung ? tuning.flingOreAmount : 1);
    }

    // A field with drops lets go of items too, one roll per drop for each ore roll, loose at the rock's spot.
    // Nothing is drawn from the random stream for a field without drops, so seeded games run as they did.
    const drops = this.dropsAt(rock.x, rock.y);
    if (drops) {
      for (let i = 0; i < rolls; i++) {
        for (const drop of drops) {
          if (this.random() >= drop.chance) continue;
          const id = drop.item as PartId;
          const loose: Loose = { x: rock.x, y: rock.y, px: rock.x, py: rock.y, vx: rock.vx, vy: rock.vy, item: id, wear: 0, count: 1, kind: 0 };
          if (isOreItem(id)) this.ores.push(loose);
          else this.loot.push(loose);
          this.flow(id, 1);
        }
      }
    }
  }

  /** The items the rocks of the field at a spot drop, if it has any that exist. */
  private dropsAt(x: number, y: number): FieldDrop[] | undefined {
    if (!this.extraFields.some((extra) => extra.spec.drops !== undefined && extra.spec.drops.length > 0)) return undefined;
    return this.dropsOf(this.miningFieldAt(x, y).id);
  }

  /**
   * The fields whose rocks glow, by id, with the glow's colour: those that drop an item that
   * `glowsInRock`, in that item's icon glow. Worked out once a tick at most, for the renderer, so an
   * item edited in the designer shows at once.
   */
  glowingFields(): ReadonlyMap<string, string> {
    if (this.glowCache?.extras === this.extraFields && this.glowCache.clock === this.clock) return this.glowCache.fields;
    const fields = new Map<string, string>();
    for (const { spec } of this.extraFields) {
      const glow = this.dropsOf(spec.id)?.find((drop) => glowsInRock(drop.item));
      const colour = glow && (itemDef(glow.item)?.icon.glow ?? itemDef(glow.item)?.icon.border);
      if (colour) fields.set(spec.id, colour);
    }
    this.glowCache = { clock: this.clock, extras: this.extraFields, fields };
    return fields;
  }

  /** The items the rocks of a field drop, by its id, if it has any that exist. */
  private dropsOf(id: string): FieldDrop[] | undefined {
    const drops = this.extraFields.find((extra) => extra.spec.id === id)?.spec.drops?.filter((drop) => itemDef(drop.item) !== undefined && drop.chance > 0);
    return drops && drops.length > 0 ? drops : undefined;
  }

  /** A base's name, as news and shops show it. */
  baseName(id: string): string {
    const base = this.bases.find((each) => each.id === id);
    return base?.spec.name ?? id;
  }

  /** A field's name, by its id, as the news board shows it. */
  fieldName(id: string): string {
    const extra = this.extraFields.find((each) => each.spec.id === id);
    return extra ? this.placeName(extra.poi) : "Field";
  }

  /**
   * Once per stay in a dock, a ship and the dock's board tell each other what they know:
   * each keeps the newest word on every base and item, and both drop what's too old. The
   * base first puts up what it sells that nobody else can. Pirates and defenders keep out of it.
   */
  private swapNews(ship: Ship): void {
    if (ship.faction) return;
    // Traffic passes the word on in the service ring as it would in a dock; the player has to dock for it.
    const base = ship === this.ship ? this.baseAt(ship) : this.stopAt(ship);
    if (!base) {
      ship.newsFrom = null;
      return;
    }
    if (ship.newsFrom === base.id) return;
    ship.newsFrom = base.id;
    // Word of what only this base sells, so a place worth the trip is known: a module every base
    // sells is nothing to travel for.
    const sellers = (id: PartId) => this.bases.filter((each) => this.unlocked(id, each)).length;
    const own: Report[] = PARTS.filter((part) => this.unlocked(part.id, base) && this.bases.length > 1 && sellers(part.id) === 1).map((part) => ({
      base: base.id,
      item: part.id,
      price: this.partPrice(part.id, base),
      seen: this.clock,
    }));
    // Its goods prices, seen now (`docs/lanes-prices-plan.md`, step 4): what it sells each at and
    // buys each at, for traders to steer by.
    for (const id of this.goodsTraded(base)) {
      own.push({ base: base.id, item: id, price: this.price(this.at(base), SHIP, id), buys: this.buysHere(base, id) ? this.price(SHIP, this.at(base), id) : 0, seen: this.clock });
    }
    const newest = new Map<string, Report>();
    const oldest = this.clock - this.tuning.newsLife;
    const known = new Set(base.board.filter((report) => report.seen >= oldest).map(newsKey));
    const heard = new Set(ship.news.filter((report) => report.seen >= oldest).map(newsKey));
    for (const report of [...base.board, ...ship.news, ...own]) {
      if (report.seen < oldest) continue;
      const key = newsKey(report);
      const before = newest.get(key);
      if (!before || report.seen > before.seen) newest.set(key, report);
    }
    // Word of a base that's gone goes with it.
    const merged = [...newest.values()].filter((report) => this.bases.some((each) => each.id === report.base));
    // Word the board had none of, from another base: whoever brought it says so on the radio.
    // Prices are only board work: word of a module somewhere is what's worth saying out loud.
    const brought = merged.filter((report) => report.base !== base.id && !isGoodsReport(report) && !known.has(newsKey(report)));
    if (brought.length > 0 && ship !== this.ship && this.tuning.chatter) this.chatter.newsBrought(this, ship, base, brought);
    // Word the player hadn't heard, from another base: the station tells them as they dock.
    const told = merged.filter((report) => report.base !== base.id && !isGoodsReport(report) && !heard.has(newsKey(report)));
    if (told.length > 0 && ship === this.ship && this.tuning.chatter) this.chatter.newsForPlayer(this, base, told);
    base.board = merged;
    // Ore news stays where it was sold: it's the board's, never a ship's to carry on.
    ship.news = merged.filter((report) => !report.field);
  }

  /** Ore turns into credits one item at a time while in the dock, each at its own price. In a service ring it goes out on the beam instead. */
  private unloadOre(ship: Ship, dt: number): void {
    // Traffic bound to sell elsewhere (a trade, or a better price) keeps its ore for there, docked
    // or in a ring, and a load bought at a station is never sold back there.
    const trader = ship.faction ? null : this.trafficPilotOf(ship);
    if (trader) {
      const here = this.servingBase(ship);
      if (trader.boughtAt === here?.id || (trader.sellAt !== null && trader.sellAt !== here?.id)) {
        ship.unloadTimer = 0;
        return;
      }
    }
    const ring = this.ringBase(ship);
    if (ring) {
      this.dropAtIntake(ship, ring, dt);
      return;
    }
    if (!this.isHome(ship)) {
      ship.unloadTimer = 0;
      if (ship === this.ship) this.refusalTold = null;
      return;
    }
    // Sell ore off (a cargo bay tweak): the ore stays aboard, for carrying elsewhere or the deposit.
    if (!this.sellsOre(ship)) {
      ship.burned = 0;
      return;
    }
    // In a dock the meter starts again: the fuel a ship counts is the trip since the last one.
    ship.burned = 0;
    // Where a station has a service ring, ore has one way in: the ring, not the pad.
    if (this.intakeOnly(ship)) {
      ship.unloadTimer = 0;
      return;
    }
    ship.unloadTimer += dt;
    const sold = new Set<PartId>();
    while (ship.unloadTimer >= UNLOAD_SECONDS) {
      const next = this.nextOreOut(ship);
      if (!next) break;
      const { placed } = next;
      ship.unloadTimer -= UNLOAD_SECONDS;
      // Only a trade point that buys it takes it; one with no room for it stops buying, and it stays aboard.
      const buyer = ship.faction === "pirate" ? this.pirateBase : this.serviceBase(ship).body;
      if (!buyer || !trades(buyer, "buys", placed.module.part)) break;
      // A station pays its ore quote for each, by its stock as the ore goes in.
      const price = this.price(SHIP, ship.faction === "pirate" ? STATION : this.at(this.serviceBase(ship)), placed.module.part);
      if (ship.faction !== "pirate") {
        const base = this.serviceBase(ship);
        if (!this.takesOre(base, placed.module.part, ship)) {
          this.tellRefused(ship, base);
          break;
        }
        this.buyOre(base, ship, placed.module.part, price, ship);
      } else {
        this.addTo(this.pirateOre, placed.module.part, 1);
        ship.earned += price;
        this.events.push({ type: "sale", x: ship.x, y: ship.y });
      }
      this.takeOreOut(ship, next);
      sold.add(placed.module.part);
      if (this.oreIn(ship) === 0) {
        ship.trips++;
        if (trader?.tradedLoad) this.flowCounts.tradeRuns++;
        trader?.loadDone(this);
      }
    }
    if (sold.size > 0) this.postOreNews(ship, this.serviceBase(ship), sold);
  }

  /**
   * The player's auto-sell refused at a station: it says so over the ship, once a docking, and the
   * ore stays aboard (`docs/starter-system-plan.md`, step 5).
   */
  private tellRefused(ship: Ship, base: Base): void {
    if (ship !== this.ship || this.refusalTold === base.id) return;
    this.refusalTold = base.id;
    const why = this.oreRefusal(base);
    this.events.push({ type: "bayNote", x: ship.x, y: ship.y, text: why ? `Not buying ore: ${why}` : "Not buying this ore" });
  }

  /** The station whose refusal the player was last told of, while docked there; cleared on leaving. */
  private refusalTold: string | null = null;

  /**
   * The ore a ship gives up next: loose ore first (`docs/cargo-bays-plan.md`, step 2), then placed
   * ore that holds nothing else up, bay by bay front to back and, in each bay, the piece nearest
   * its entry first (S-44: the top of the bay is the way in, so that's what is in the way). Null
   * when there is none to give.
   */
  private nextOreOut(ship: Ship): { loose: boolean; index: number; placed: Placed | LooseBlock } | null {
    const looseAt = ship.loose.findIndex((block) => isOreItem(block.module.part));
    if (looseAt >= 0) return { loose: true, index: looseAt, placed: ship.loose[looseAt] };
    const free = (index: number) => this.floatingWithout(ship, index).length === 0;
    for (const { mount, grid } of this.bays(ship)) {
      // Nearest the entry first, then the next: the first one that holds nothing up is the one to go.
      const near = ship.hold
        .map((placed, index) => ({ placed, index }))
        .filter(({ placed }) => placed.bay === mount && isOreItem(placed.module.part))
        .map(({ placed, index }) => ({ index, to: entryDistance(placed, grid) }))
        .sort((a, b) => a.to - b.to);
      for (const { index } of near) if (free(index)) return { loose: false, index, placed: ship.hold[index] };
    }
    // What sits in no bay at all (an old save, or a bay that's gone) still goes, in hold order.
    const stray = ship.hold.findIndex((placed, index) => placed.bay === undefined && isOreItem(placed.module.part) && free(index));
    return stray >= 0 ? { loose: false, index: stray, placed: ship.hold[stray] } : null;
  }

  /** Takes what `nextOreOut` found out of the ship. */
  private takeOreOut(ship: Ship, next: { loose: boolean; index: number }): void {
    if (next.loose) ship.loose.splice(next.index, 1);
    else ship.hold.splice(next.index, 1);
  }

  /**
   * Whether a station takes one more of an ore now: room for it, and the credits to pay its price
   * (`docs/starter-system-plan.md`, step 4), with what's already on its ring's beam counted in
   * both. What a hole's trade point buys leaves the world: it needs no room, and a hole pays anyway.
   * A `seller` on the station's own account (a defender, for now) pays itself, so needs no credits.
   */
  private takesOre(base: Base, item: PartId, seller?: Ship): boolean {
    if (this.sinks(base)) return true;
    let inbound = 0;
    let owed = 0;
    for (const chunk of this.intakeChunks) {
      if (chunk.base !== base.id) continue;
      inbound += volumeOf(chunk.item);
      owed += chunk.price;
    }
    if (this.storageFree(base) - inbound < volumeOf(item)) return false;
    if (seller && this.accountOf(seller) === base.account) return true;
    return this.paysFor(base, owed + this.price(SHIP, this.at(base), item));
  }

  /**
   * Why a station isn't buying ore now, in words, or null when it is: one plain ore at its price
   * would find no room, or no credits to pay for it (`docs/starter-system-plan.md`, step 5). A
   * hole always buys. What its tooltip, its dock screen and a refused sale say.
   */
  oreRefusal(base: Base): "no room" | "no credits" | null {
    if (this.isHole(base) || this.sinks(base)) return null;
    if (this.takesOre(base, PLAIN_ORE)) return null;
    let inbound = 0;
    for (const chunk of this.intakeChunks) if (chunk.base === base.id) inbound += volumeOf(chunk.item);
    return this.storageFree(base) - inbound < volumeOf(PLAIN_ORE) ? "no room" : "no credits";
  }

  /**
   * Whether a station has the credits to pay for ore: it pays only out of what it holds
   * (`docs/starter-system-plan.md`, step 4). A hole is the world's edge and always pays.
   */
  paysFor(base: Base, credits: number): boolean {
    return this.isHole(base) || this.sinks(base) || base.account.credits >= credits - 1e-9;
  }

  /**
   * A station buys one ore item from a ship at a price: the ship's purse (its owner's) is paid,
   * the base pays, and the ore goes into its storage, or out of the world at a hole's trade point.
   * The one sale both the dock and a service ring's beam make. `at` is where the sale shows.
   */
  private buyOre(base: Base, seller: Ship, item: PartId, price: number, at: { x: number; y: number }): void {
    this.accountOf(seller).credits += price;
    if (this.sinks(base)) {
      this.flow(item, -1);
      this.meterGone(base, item, 1);
    } else this.addTo(base.ore, item, 1, seller);
    base.account.credits -= price;
    this.flowMeter?.book(this.clock, { good: item, amount: 1, credits: price, from: this.actorOf(seller), to: this.actorAt(base), station: base.id });
    seller.earned += price;
    this.events.push({ type: "sale", x: at.x, y: at.y });
    this.noteMaterials(base);
  }

  /**
   * Whether a docked ship's ore stays aboard because its station takes ore only through its service
   * ring (`docs/docking-plan.md`, step 3). Selling by hand in the shop stays.
   */
  private intakeOnly(ship: Ship): boolean {
    const base = this.baseAt(ship);
    return !!base && ship.faction !== "pirate" && ringOf(base.body) !== null && ship.dock?.stage !== "stay";
  }

  /**
   * Whether a ship's ore goes before the dock rearms it, so the room it leaves can take boxes:
   * while it's selling at the dock, or while the ring's beam still takes it. Ore that won't be
   * taken doesn't hold it up.
   */
  private oreGoesFirst(ship: Ship): boolean {
    if (!this.sellsOre(ship) || this.oreIn(ship) === 0) return false;
    const ring = this.ringBase(ship);
    if (ring) return this.intakeTakes(ship, ring) !== null;
    if (this.intakeOnly(ship)) return false;
    return ship.unloadTimer < UNLOAD_SECONDS;
  }

  /** The ore a ship would drop next on a station's beam: one the station buys and has room for. Null when none. */
  private intakeTakes(ship: Ship, base: Base): ReturnType<Sim["nextOreOut"]> {
    const next = this.nextOreOut(ship);
    if (!next) return null;
    const item = next.placed.module.part;
    return trades(base.body, "buys", item) && this.takesOre(base, item, ship) ? next : null;
  }

  /**
   * A slow pass through a service ring (`docs/docking-plan.md`, step 3): with Sell ore on, the
   * ship drops one ore item the station buys every `tuning.intakeDrop` seconds, from its bay's
   * mount, onto the beam. Its price is locked as it goes: it is paid when it lands.
   */
  private dropAtIntake(ship: Ship, base: Base, dt: number): void {
    if (!this.sellsOre(ship)) {
      ship.unloadTimer = 0;
      return;
    }
    // A pass through the ring is a visit: the fuel a ship counts starts again.
    ship.burned = 0;
    const every = Math.max(0.01, this.tuning.intakeDrop);
    ship.unloadTimer += dt;
    while (ship.unloadTimer >= every) {
      const next = this.intakeTakes(ship, base);
      if (!next) {
        // Nothing to drop: the next drop waits its full time once there is.
        if (this.oreIn(ship) > 0) this.tellRefused(ship, base);
        ship.unloadTimer = 0;
        break;
      }
      ship.unloadTimer -= every;
      const item = next.placed.module.part;
      const mounts = hullMounts(ship.model);
      const bay = mounts.find((mount) => mount.id === next.placed.bay);
      const from = bay ? mountSpot(ship, bay) : { x: ship.x, y: ship.y };
      const local = this.toStationAxes(from.x - base.body.x, from.y - base.body.y, base.body);
      const price = this.price(SHIP, this.at(base), item);
      this.intakeChunks.push({ item, base: base.id, seller: ship, price, x: local.x, y: local.y });
      this.takeOreOut(ship, next);
      if (this.oreIn(ship) === 0) ship.trips++;
    }
  }

  /** Whether any of a ship's ore is still on a service ring's beam, unpaid. */
  onBeam(ship: Ship): boolean {
    return this.intakeChunks.some((chunk) => chunk.seller === ship);
  }

  /** The beams pull their chunks to their slots at `tuning.intakeBeamSpeed`; each is bought as it lands, at its locked price. */
  private pullIntakeChunks(dt: number): void {
    if (this.intakeChunks.length === 0) return;
    const step = this.tuning.intakeBeamSpeed * dt;
    const landed = new Set<Ship>();
    this.intakeChunks = this.intakeChunks.filter((chunk) => {
      const base = this.bases.find((each) => each.id === chunk.base);
      const ring = base && ringOf(base.body);
      if (!base || !ring) {
        // Its station is gone, or lost its ring: the ore leaves the world, booked.
        this.flow(chunk.item, -1);
        return false;
      }
      const dx = ring.slot.x - chunk.x;
      const dy = ring.slot.y - chunk.y;
      const left = Math.hypot(dx, dy);
      if (left > step) {
        chunk.x += (dx / left) * step;
        chunk.y += (dy / left) * step;
        return true;
      }
      this.buyOre(base, chunk.seller, chunk.item, chunk.price, onBody(base.body, ring.slot));
      this.postOreNews(chunk.seller, base, new Set([chunk.item]));
      landed.add(chunk.seller);
      return false;
    });
    // The last of a load has landed and is paid for: a traffic load is done, and what it earned counted.
    for (const seller of landed) {
      if (this.oreIn(seller) > 0 || this.onBeam(seller)) continue;
      const trader = this.trafficPilotOf(seller);
      if (trader?.tradedLoad) this.flowCounts.tradeRuns++;
      trader?.loadDone(this);
    }
  }

  /**
   * A sale puts up word of the field the ore was mined in, one line per ore that field drops
   * that was really in this sale (`sold`): the same line however often the ore comes in. Other
   * ships' sales only: a player's own mining isn't news.
   */
  private postOreNews(ship: Ship, base: Base | null, sold: ReadonlySet<PartId>): void {
    const { oreField } = ship;
    if (!base || !oreField || !this.traffic.some((pilot) => pilot.ship === ship)) return;
    const drops = this.extraFields.find((extra) => extra.spec.id === oreField)?.spec.drops ?? [];
    for (const { item } of drops) {
      if (!isOreItem(item) || !sold.has(item as PartId)) continue;
      const report: Report = { base: base.id, item: item as PartId, price: 0, seen: this.clock, field: oreField };
      const at = base.board.findIndex((each) => newsKey(each) === newsKey(report));
      if (at >= 0) base.board[at] = report;
      else base.board.push(report);
    }
  }

  /** Whether the ship has the money for a hull point, and its dock the ore. */
  canPayRepair(ship: Ship): boolean {
    return this.canPayFor(ship, this.tuning.repairCost);
  }

  /** Whether the dock could repair this ship right now. */
  canRepair(ship: Ship): boolean {
    if (!this.servedHere(ship)) return false;
    // A station repairs with a repair part; pirates are patched up at their base as they always were.
    if (ship.faction !== "pirate" && !hasPart(this.serviceBase(ship).body, "repair")) return false;
    const next = this.nextRepair(ship);
    return next !== null && this.canPayFor(ship, next.cost, next.stocked, next.about);
  }

  /**
   * What the dock fixes next: the hull a point at a time, then worn modules a point at a
   * time, then destroyed ones replaced whole. Each step, what it costs, and the module it mends,
   * whose recipe's parts it uses (a hull point uses a block's).
   */
  private nextRepair(ship: Ship): { mount: MountId | null; cost: number; stocked?: boolean; about?: PartId } | null {
    const { repairCost } = this.tuning;
    if (ship.hull < hullMax(ship.model)) return { mount: null, cost: repairCost };
    let replace: { mount: MountId; cost: number; stocked: boolean; about: PartId } | null = null;
    const base = this.serviceBase(ship);
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (!module || module.wear <= 0) continue;
      if (module.wear < 1) return { mount, cost: repairCost, about: module.part };
      const stocked = ship.faction !== "pirate" && this.stockOf(base, module.part) > 0;
      replace ??= { mount, cost: this.price(STATION, SHIP, module.part), stocked, about: module.part };
    }
    return replace;
  }

  /** Whether the ship can pay for a service, and its dock has the parts for it: those of `about`'s recipe, or a block's. */
  private canPayFor(ship: Ship, cost: number, stocked = false, about?: string): boolean {
    if (ship.faction === "pirate") return this.pirateCredits >= cost;
    if (!stocked && !this.hasPartsFor(cost, ship, about)) return false;
    // Repairs are a dock's service: anyone but a pirate gets them on credit, into debt (step 8).
    return true;
  }

  /** The fuel a ship's tanks hold between them: the sum of what it has fitted. */
  fuelMax(ship: Ship): number {
    return tankCapacity(ship);
  }

  /** Fills a ship's tanks to the brim, for the tab menu's button until rescue exists (step 4). */
  fillTank(ship: Ship): void {
    this.settleTanks(ship);
    const before = ship.fuel;
    ship.tankFuel = fullTanks(ship);
    ship.fuel = this.fuelMax(ship);
    if (ship.fuel > before) this.flow(FUEL, ship.fuel - before);
  }

  /**
   * Brings a ship's tanks back in step with what it has fitted, after its fitting changed: a tank
   * that came off keeps nothing, and one that came aboard starts empty. What no tank can hold any
   * more is lost, and handed back for the ledger.
   */
  /**
   * Brings a ship's tanks in step with what it has fitted and with the fuel its own total says it
   * holds: a tank that came off keeps nothing, one that came aboard starts empty, and a total
   * that was set from somewhere else (an older save, a test) is shared over the tanks. Fuel no
   * tank can hold any more is gone, and handed back for the ledger.
   */
  private settleFuel(ship: Ship): number {
    const tanks = tankMounts(ship);
    const held: Partial<Record<MountId, number>> = {};
    let kept = 0;
    let lost = 0;
    for (const tank of tanks) {
      const amount = ship.tankFuel[tank.mount.id] ?? 0;
      const keep = Math.max(0, Math.min(tank.capacity, amount));
      held[tank.mount.id] = keep;
      kept += keep;
      lost += Math.max(0, amount - keep);
    }
    // A tank that's gone takes what it held with it.
    for (const [mount, amount] of Object.entries(ship.tankFuel) as [MountId, number][]) {
      if (held[mount] === undefined) lost += Math.max(0, amount);
    }
    if (Math.abs(kept + lost - ship.fuel) <= 1e-9) {
      // The tanks add up to what the ship has: they keep their own, so a leak stays lopsided.
      ship.tankFuel = held;
      ship.fuel = kept;
      return lost;
    }
    // The total is the ship's own truth: share it out, and lose what no tank can hold.
    const capacity = tanks.reduce((sum, tank) => sum + tank.capacity, 0);
    const tooMuch = Math.max(0, ship.fuel - capacity);
    const fuel = Math.min(Math.max(0, ship.fuel), capacity);
    ship.tankFuel = shareTanks(ship, fuel);
    ship.fuel = fuel;
    return lost + tooMuch;
  }

  /**
   * After anything that changes what a ship can hold: what no tank can hold any more leaves the
   * world, so the ledger still adds up. Also run before fuel is spent, so a total set from outside
   * the tanks (a save, a test, the tab menu) lands in them first.
   */
  private settleTanks(ship: Ship): void {
    const lost = this.settleFuel(ship);
    if (lost > 0) this.flow(FUEL, -lost);
  }

  /** What a unit of fuel costs this ship at its dock: the flat price for a pirate at its base, else its station's fuel price by stock. */
  fuelPriceFor(ship: Ship): number {
    return ship.faction === "pirate" ? this.tuning.fuelPrice : this.fuelUnitPrice(this.serviceBase(ship));
  }

  /** Whether the dock this ship is at would sell it any fuel right now: it has some, and the ship can pay. */
  private canRefuel(ship: Ship): boolean {
    if (!this.tuning.fuel || ship.fuel >= this.fuelMax(ship)) return false;
    const fuelPrice = this.fuelPriceFor(ship);
    if (ship.faction !== "pirate" && this.fuelHere(ship) <= 1e-9) return false;
    // A dock's service: anyone but a pirate gets it on credit, into debt (step 8).
    if (fuelPrice <= 0 || ship.faction !== "pirate") return true;
    return this.pirateCredits >= fuelPrice;
  }

  /**
   * Where a miner low on fuel, with an empty hold, goes instead of the nearest dock when that one
   * can't fill it (dry, or its tank is as full as it gets): home if its fuel covers
   * the trip with half the usual margin, else the nearest other station that has fuel and it can reach with the margin
   * of `fuelReturn`. Null when the nearest will do, or there's nowhere better: it waits there.
   */
  fuelStopFor(pilot: DronePilot): Base | null {
    const { ship } = pilot;
    if (!this.tuning.fuel || this.oreIn(ship) > 0 || ship.hull < LOW_HULL || this.crippled(ship) || !pilot.fuelLow(this)) return null;
    // Fuel comes on credit (step 8): a station sells it to anyone while it has some.
    const sells = (base: Base) => this.stockOf(base, FUEL) > 1e-9;
    const here = this.stopAt(ship);
    const near = here ?? this.baseOf(this.nearestDock(ship.x, ship.y));
    if (!near || (sells(near) && !(here && ship.fuel >= this.fuelMax(ship) * 0.99))) return null;
    const home = this.homeBaseOf(ship);
    if (near === home) return null;
    // Half the usual margin: a short trip flown burns all of the estimate, and it mustn't run dry out there.
    const margin = this.tuning.fuelReturn;
    if (ship.fuel >= (pilot.homeNeed(this) / Math.max(margin, 1e-9)) * ((1 + Math.max(1, margin)) / 2)) return home;
    const burn = (base: Base) => (Math.hypot(base.body.x - ship.x, base.body.y - ship.y) / 1000) * this.fuelPerLength(ship) * Math.max(1, this.tuning.fuelReturn);
    const options = this.bases.filter((base) => base !== near && this.openDock(base.body) && sells(base) && burn(base) <= ship.fuel);
    return options.sort((a, b) => burn(a) - burn(b))[0] ?? null;
  }

  /**
   * Fuel step 3.2 (`docs/fuel-plan.md`): once a stay, after the dock has filled its tank as far as
   * it will, a traffic miner docked at its own station checks the station's fuel stock against
   * its own line. Below it, it moves for good to the nearest other station above its line that a
   * full tank reaches. With nowhere to go, it stays. Drones and fighters never move. A trip
   * record runs the same check at the end of its dock visit (3.3, `dockVisit`).
   */
  private leaveIfShort(pilot: DronePilot | FighterPilot | LanePilot): void {
    if (!this.tuning.fuel || !(pilot instanceof DronePilot) || pilot.fuelChecked) return;
    const { ship } = pilot;
    if (ship.home === null || ship.owner || !this.traffic.includes(pilot)) return;
    const home = this.stopAt(ship);
    if (!home || home.id !== ship.home || this.canRefuel(ship)) return;
    pilot.fuelChecked = true;
    const line = this.fuelLineOf(pilot);
    const share = this.fuelShare(home);
    if (share >= line) return;
    const to = this.fuelRefuge(pilot, home, line);
    if (to) this.moveHome(pilot, to, "fuel", share);
  }

  /** A traffic miner's own line, as a share of a station's fuel target: rolled into the band once. */
  fuelLineOf(pilot: DronePilot): number {
    pilot.fuelLine ??= this.random();
    const { fuelLeaveLow, fuelLeaveHigh } = this.tuning;
    return fuelLeaveLow + pilot.fuelLine * (fuelLeaveHigh - fuelLeaveLow);
  }

  /**
   * Where a miner short of fuel would move: the nearest other station that fields ships, holds
   * fuel above the miner's line and that its tank reaches, and that it hasn't moved away from
   * before. Null when there's none.
   */
  private fuelRefuge(pilot: DronePilot, home: Base, line: number): Base | null {
    const { ship } = pilot;
    const away = (each: Base) => Math.hypot(each.body.x - home.body.x, each.body.y - home.body.y);
    const options = this.bases
      .filter((each) => each !== home && this.fieldsShips(each) && !pilot.movedFrom.includes(each.id) && this.fuelShare(each) > line)
      .sort((a, b) => away(a) - away(b));
    for (const each of options) {
      const dock = this.dockPoint(false, each.body);
      if (pilot.burnTo(this, dock.x, dock.y) <= ship.fuel) return each;
    }
    return null;
  }

  /**
   * Ammo step 5 (`docs/ammo-plan.md`): a miner docked with no rounds aboard after the dock's
   * restock, and nothing aboard, looks for what to do instead, in this order:
   * 1. another job here that needs no gun: a block job for a tow ship, else a trade run (traffic
   *    only); it keeps its home;
   * 2. at its own station, a move for good to the nearest other station with ammo in storage that
   *    its fuel reaches (traffic only), by the same `moveHome` as fuel;
   * 3. a wait: at home it asks again every `AMMO_RECHECK` seconds; at a dock elsewhere it leaves
   *    for home (the pilot's `dryAndIdle`).
   * Drones never move, and fighters wait at their base (`FighterPilot.goHome`). A trip record runs
   * the same at the end of its dock visit (step 6, `dockVisit`).
   */
  private shortOfAmmo(pilot: DronePilot | FighterPilot | LanePilot): void {
    if (!(pilot instanceof DronePilot)) return;
    const { ship } = pilot;
    if (!this.stopAt(ship) || !pilot.dryAndIdle(this)) return;
    if (pilot.ammoCheckAt !== null && this.clock < pilot.ammoCheckAt) return;
    pilot.ammoCheckAt = this.clock + AMMO_RECHECK;
    if (pilot.towShip && this.hasClamp(ship) && ship.parts.has("towControl") && this.takeBlockJob(ship, this.bufferOf(ship))) return;
    if (!ship.owner && pilot.buys === "upgrades") {
      const plan = this.bestTrade(pilot);
      if (plan) {
        pilot.trading = plan;
        return;
      }
    }
    if (ship.owner || ship.home === null || !this.traffic.includes(pilot)) return;
    const home = this.stopAt(ship);
    if (!home || home.id !== ship.home) return;
    const to = this.ammoRefuge(pilot, home);
    if (to) this.moveHome(pilot, to, "ammo");
  }

  /**
   * Where a miner with no ammo would move: the nearest other station that fields ships, holds a
   * round of everything its guns use and that its tank reaches (with fuel on), and that it hasn't
   * moved away from before. Null when there's none.
   */
  private ammoRefuge(pilot: DronePilot, home: Base): Base | null {
    const { ship } = pilot;
    const items = this.consumedBy(ship);
    const holds = (base: Base) => items.every((id) => this.stockOf(base, id) * Math.max(1, fullCharges(id, this.tuning)) >= 1 - 1e-9);
    const away = (each: Base) => Math.hypot(each.body.x - home.body.x, each.body.y - home.body.y);
    const options = this.bases
      .filter((each) => each !== home && this.fieldsShips(each) && !pilot.movedFrom.includes(each.id) && holds(each))
      .sort((a, b) => away(a) - away(b));
    for (const each of options) {
      if (!this.tuning.fuel) return each;
      const dock = this.dockPoint(false, each.body);
      if (pilot.burnTo(this, dock.x, dock.y) <= ship.fuel) return each;
    }
    return null;
  }

  /**
   * A traffic miner moves home for good, because its station ran short: its home and the field
   * it works become the new station's, and it never moves back to the old one on its own. The
   * radio says why, with the share of the stock that was left. Shared by every shortage (fuel
   * here, ammo in `docs/ammo-plan.md`), so all of them move ships the same way.
   */
  moveHome(pilot: DronePilot, to: Base, reason: ShortOf, share = 0): void {
    const { ship } = pilot;
    const from = this.homeBaseOf(ship);
    if (from === to) return;
    ship.home = to.id;
    if (!pilot.movedFrom.includes(from.id)) pilot.movedFrom.push(from.id);
    if (this.extraFields.length > 0) pilot.working = this.ownField(ship).id;
    from.moved.out++;
    to.moved.in++;
    // Out of view, only a move the player could hear is said at all (fuel step 3.3).
    const heard = !pilot.record || this.hears({ x: ship.x, y: ship.y, mayday: false });
    if (this.tuning.chatter && heard) this.chatter.movedHome(this, ship, from, to, reason, share);
  }

  /** The fuel the dock a ship is at holds for sale: its station's stock, or none away from a station. */
  fuelHere(ship: Ship = this.ship): number {
    const base = this.servingBase(ship);
    return base ? this.stockOf(base, FUEL) : 0;
  }

  /**
   * A dock fills a ship's tank at what a unit costs, as far as it can pay: its own credits, its
   * owner's, its base's for a defender, or the pirate base's for a pirate. The fuel comes out of
   * the station's stock and stops at none; the base it's docked at keeps the money. The pirate
   * base's fuel comes from nothing for now (S-86), booked in the ledger.
   */
  private refuel(ship: Ship): void {
    if (!this.servedHere(ship) || !this.canRefuel(ship)) return;
    // A tank that's come off has taken nothing with it, and one just fitted starts empty.
    this.settleTanks(ship);
    const pirate = ship.faction === "pirate";
    const units = this.fuelOnOffer(ship);
    const cost = Math.round(units * this.fuelPriceFor(ship));
    if (ship.faction === "pirate") this.pirateCredits -= cost;
    else this.accountOf(ship).credits -= cost;
    const filled = this.pourIn(ship, units);
    const base = this.servingBase(ship);
    if (pirate) this.flow(FUEL, filled);
    else if (base) this.addTo(base.stock, FUEL, -filled, ship);
    if (base) base.account.credits += cost;
    if (base && !pirate) this.meterStores(ship, FUEL, filled, cost, base);
  }

  /** The fuel the dock a ship is at would put in its tank now: as far as there's room, stock and money. */
  fuelOnOffer(ship: Ship): number {
    if (!this.servedHere(ship) || !this.canRefuel(ship)) return 0;
    const pirate = ship.faction === "pirate";
    const room = this.fuelMax(ship) - ship.fuel;
    // Fuel is a dock's service: anyone but a pirate gets it on credit, into debt (step 8).
    const purse = pirate ? this.pirateCredits : Infinity;
    const held = pirate ? Infinity : this.fuelHere(ship);
    const each = this.fuelPriceFor(ship);
    return Math.min(held, each > 0 ? Math.min(room, Math.floor(purse / each)) : room);
  }

  /**
   * Pours fuel into a ship's tanks, each filling its own room: a big one beside a full small one
   * takes it all. Answers how much went in. The ledger is the caller's.
   */
  private pourIn(ship: Ship, units: number): number {
    let left = units;
    for (const tank of tankMounts(ship)) {
      const held = ship.tankFuel[tank.mount.id] ?? 0;
      const fill = Math.min(left, tank.capacity - held);
      if (fill <= 0) continue;
      ship.tankFuel[tank.mount.id] = held + fill;
      left -= fill;
    }
    const filled = units - Math.max(0, left);
    ship.fuel += filled;
    return filled;
  }

  // Fuel step 4 (`docs/fuel-plan.md`): running dry. A ship whose tank is empty calls for help, two
  // ships alongside trade fuel, and the nearest ship with plenty to spare comes to a caller.

  /** The share of its tanks a ship holds: 0 for one with no tanks. */
  fuelShareOf(ship: Ship): number {
    const max = this.fuelMax(ship);
    return max > 0 ? ship.fuel / max : 0;
  }

  /**
   * Whether two ships trade fuel with each other at all: pirates only among themselves, everyone
   * else (the player, wingmen, traffic, lane haulers, defenders) with each other.
   */
  tradesFuel(a: Ship, b: Ship): boolean {
    return (a.faction === "pirate") === (b.faction === "pirate");
  }

  /** The pilot flying a ship: the player's own click pilot for the player. Null for none. */
  private pilotFlying(ship: Ship): ClickPilot | DronePilot | FighterPilot | LanePilot | null {
    if (ship === this.ship) return this.clickPilot;
    return this.pilots.find((pilot) => pilot.ship === ship) ?? null;
  }

  /** The pilots that may answer a fuel call: wingmen, traffic and lane haulers, flown. */
  private rescuers(): (DronePilot | LanePilot)[] {
    return [
      ...this.drones.filter((pilot) => pilot.ship.owner),
      ...this.traffic.filter((pilot) => !pilot.record),
      // One carrying the player keeps to its lane (`docs/lane-stops-ride-plan.md`, step 4).
      ...this.laneHaulers.filter((pilot) => !pilot.record && !this.carriesRider(pilot)),
    ];
  }

  /** Every pilot that can hold a rescue, flown or not. */
  private allRescuers(): (DronePilot | LanePilot)[] {
    return [...this.drones, ...this.traffic, ...this.laneHaulers];
  }

  /** Fuel moved ship to ship since this sim began, for the census. Not saved. */
  fuelGiven = 0;

  /** Whether fuel was on last tick: turned off, every call, transfer and rescue ends at once. */
  private dryWasOn = false;
  /** When the next look for rescuers is due, on the clock. Not saved: a loaded game looks at once. */
  private rescueCheckAt = 0;

  /** Fuel step 4, once a tick after the ships have moved: calls, transfers and rescues. */
  private runDry(dt: number): void {
    if (!this.tuning.fuel) {
      if (this.dryWasOn) {
        this.dryWasOn = false;
        for (const ship of this.ships) {
          ship.fuelCall = null;
          ship.fuelFrom = null;
        }
        for (const pilot of this.allRescuers()) pilot.rescuing = null;
      }
      return;
    }
    this.dryWasOn = true;
    // A bay drone that runs dry waits to be picked up: it calls nobody, and nobody fills it.
    const ships = this.bayDrones.length > 0 ? this.ships.filter((ship) => !this.isBayDrone(ship)) : this.ships;
    this.fuelCalls(ships);
    this.transferFuel(ships, dt);
    this.keepRescues(ships);
    if (this.clock >= this.rescueCheckAt) {
      this.rescueCheckAt = this.clock + this.tuning.fuelRescueCheck;
      this.sendRescuers(ships);
    }
  }

  /**
   * Whether a ship is out of fuel out in the open, with fuel on: what starts its call. Also what
   * keeps it flown rather than put to sleep as a record, from the tick it runs dry. In a dock it
   * waits for the station's fuel, which is the hauler's job, not a rescuer's.
   */
  private callsForFuel(ship: Ship): boolean {
    return (
      this.tuning.fuel &&
      ship.fuel <= 0 &&
      ship.critical <= 0 &&
      this.fuelMax(ship) > 0 &&
      !(ship === this.ship && this.down) &&
      !this.isDocked(ship)
    );
  }

  /** Starts a call on every ship whose tank has run empty out in the open, and clears it once there's fuel. */
  private fuelCalls(ships: Ship[]): void {
    for (const ship of ships) {
      if (!this.callsForFuel(ship)) {
        ship.fuelCall = null;
        continue;
      }
      if (ship.fuelCall !== null) continue;
      ship.fuelCall = this.clock;
      // The player's own call is in the HUD; anyone else's goes out on the radio.
      if (ship !== this.ship && this.tuning.chatter) this.chatter.fuelCall(this, ship);
    }
  }

  /**
   * Two ships alongside trade fuel, free: a ship under 10% takes from the nearest one over 50%
   * within `fuelTransferRange`, drifting slower than `fuelTransferSpeed` against it. It goes on
   * until the taker has its trip home × `fuelReturn`, the giver is down to 50%, or they drift
   * apart. Nothing is made or lost.
   */
  private transferFuel(ships: Ship[], dt: number): void {
    const { fuelTransferRange, fuelTransferSpeed, fuelTransferRate } = this.tuning;
    const alongside = (a: Ship, b: Ship) =>
      Math.hypot(a.x - b.x, a.y - b.y) <= fuelTransferRange && Math.hypot(a.vx - b.vx, a.vy - b.vy) < fuelTransferSpeed;
    const gives = (giver: Ship, taker: Ship) =>
      giver !== taker &&
      ships.includes(giver) &&
      giver.critical <= 0 &&
      (giver !== this.ship || (this.tuning.fuelPlayerGives && !this.down)) &&
      this.tradesFuel(giver, taker);
    for (const taker of ships) {
      const max = this.fuelMax(taker);
      if (taker.critical > 0 || (taker === this.ship && this.down) || max <= 0) {
        taker.fuelFrom = null;
        continue;
      }
      if (taker.fuelFrom === null) {
        // Only a ship under 10% looks for a giver, so the check stays cheap and nothing flows back.
        if (taker.fuel >= max * 0.1 || this.isDocked(taker)) continue;
        let best: Ship | null = null;
        let nearest = Infinity;
        for (const giver of ships) {
          if (giver.fuelFrom !== null || this.fuelShareOf(giver) <= 0.5 || !gives(giver, taker) || !alongside(giver, taker)) continue;
          const distance = Math.hypot(giver.x - taker.x, giver.y - taker.y);
          if (distance < nearest) {
            nearest = distance;
            best = giver;
          }
        }
        if (!best) continue;
        this.settleTanks(best);
        this.settleTanks(taker);
        taker.fuelFrom = best;
      }
      const giver = taker.fuelFrom;
      if (!gives(giver, taker) || !alongside(giver, taker)) {
        taker.fuelFrom = null;
        continue;
      }
      const need = Math.min(max, this.fuelNeed(taker));
      const amount = Math.min(fuelTransferRate * dt, giver.fuel - this.fuelMax(giver) * 0.5, need - taker.fuel);
      if (amount <= 1e-9) {
        taker.fuelFrom = null;
        continue;
      }
      // What the taker's tanks took is what the giver's give up: nothing is made or lost.
      const poured = this.pourIn(taker, amount);
      this.drainTanks(giver, poured);
      this.fuelGiven += poured;
    }
  }

  /** The fuel a ship wants for its trip home: the trip × `fuelReturn`, by its pilot's own estimate. */
  private fuelNeed(ship: Ship): number {
    const pilot = this.pilotFlying(ship);
    return pilot ? pilot.homeNeed(this) : this.fuelMax(ship);
  }

  /**
   * Ends the rescues that are over: the caller has its fuel and nobody is pouring from the
   * rescuer any more (it says so), or the caller is gone, or the rescuer can't go on: wrecked,
   * docked, put to sleep as a record, fleeing, or down to the half it never gives below. A call
   * whose rescuer drops out is open again.
   */
  private keepRescues(ships: Ship[]): void {
    for (const pilot of this.allRescuers()) {
      const target = pilot.rescuing;
      if (!target) continue;
      const { ship } = pilot;
      const gone = !ships.includes(target) || target.critical > 0 || (target === this.ship && this.down !== null);
      const done = target.fuelCall === null && target.fuelFrom !== ship;
      const unfit =
        pilot.record !== null ||
        ship.critical > 0 ||
        this.isDocked(ship) ||
        (pilot instanceof DronePilot && pilot.busy) ||
        this.fuelShareOf(ship) <= 0.5;
      if (!gone && !done && !unfit) continue;
      pilot.rescuing = null;
      // It signs off only where it was alongside at the end: someone else may have filled the caller.
      const alongside = Math.hypot(target.x - ship.x, target.y - ship.y) <= this.tuning.fuelTransferRange;
      if (done && !gone && alongside && this.tuning.chatter) this.chatter.rescueDone(this, ship);
    }
  }

  /**
   * Each call without a rescuer gets the nearest eligible one: a flown wingman, traffic ship or
   * lane hauler over 80% full whose trip to where the caller will be costs under 10% of its tank,
   * and that isn't docked, towing, fleeing, on a block job or on another rescue. A traffic ship or
   * lane hauler asleep as a trip record counts too, by the same rules with the tank its record
   * carries, within `fuelRecordReach` of the caller: chosen, it wakes where its record has it and
   * flies the rescue in full (step 4.5). Nobody eligible: the caller drifts on, and the next look
   * tries again.
   */
  private sendRescuers(ships: Ship[]): void {
    const callers = ships.filter((ship) => ship.fuelCall !== null);
    if (callers.length === 0) return;
    const pilots = [...this.rescuers(), ...this.sleepingRescuers()];
    const taken = new Set(pilots.map((pilot) => pilot.rescuing).filter((ship): ship is Ship => ship !== null));
    for (const caller of callers) {
      if (taken.has(caller)) continue;
      let best: DronePilot | LanePilot | null = null;
      let nearest = Infinity;
      for (const pilot of pilots) {
        const { ship } = pilot;
        if (ship === caller || pilot.rescuing || ship.fuelCall !== null || ship.critical > 0) continue;
        if (!this.tradesFuel(ship, caller) || this.isDocked(ship) || ship.tow) continue;
        if (pilot instanceof DronePilot && (pilot.busy || pilot.towRock || this.blockJobFor(ship))) continue;
        const max = this.fuelMax(ship);
        if (max <= 0 || ship.fuel <= max * 0.8) continue;
        const distance = this.rescueDistance(caller, ship);
        if (pilot.record && distance > this.tuning.fuelRecordReach) continue;
        if ((distance / 1000) * this.fuelPerLength(ship) >= max * 0.1) continue;
        if (distance < nearest) {
          nearest = distance;
          best = pilot;
        }
      }
      if (!best) continue;
      if (best.record) {
        if (best instanceof LanePilot) this.wakeLane(best);
        else this.wakeRecord(best);
      }
      best.rescuing = caller;
      taken.add(caller);
      if (this.tuning.chatter) this.chatter.rescueComing(this, best.ship);
    }
  }

  /**
   * The traffic ships and lane haulers asleep as records that could wake for a call: out on a leg
   * or working a field, not docked at a lane's end, and not on a tow or block job. Nor one within
   * `RECORD_DOCK_CLEAR` of a dock's edge: one at the end of its leg in, or staying there, sits where the
   * dock was, and woken there the turning station takes it into the dock the next tick, which ends
   * the rescue; asleep again, it was the nearest again (census, 2026-11-30: 86 such an hour).
   */
  private sleepingRescuers(): (DronePilot | LanePilot)[] {
    const sleeping: (DronePilot | LanePilot)[] = [];
    for (const pilot of [...this.traffic, ...this.laneHaulers]) {
      const { record } = pilot;
      if (!record || record.stage === "docked" || record.goal === "tow" || record.goal === "block") continue;
      const { ship } = pilot;
      const nearDock = this.docks.some((station) => {
        const at = this.dockPoint(false, station);
        return Math.hypot(at.x - ship.x, at.y - ship.y) < (dockOf(station)?.size ?? 0) + RECORD_DOCK_CLEAR;
      });
      if (nearDock) continue;
      sleeping.push(pilot);
    }
    return sleeping;
  }

  /** How far a rescuer would fly to reach a drifting caller: to where the drift takes it by the time it gets there. */
  private rescueDistance(caller: Ship, ship: Ship): number {
    const now = Math.hypot(caller.x - ship.x, caller.y - ship.y);
    const seconds = now / Math.max(1, this.cruiseSpeed(ship));
    return Math.hypot(caller.x + caller.vx * seconds - ship.x, caller.y + caller.vy * seconds - ship.y);
  }

  /** For the dev panel: empties the player's tanks, to try running dry without flying it out. */
  devEmptyTank(): void {
    this.emptyTank(this.ship);
  }

  /**
   * For the dev panel: empties the tanks of the nearest flown traffic ship out of the dock, so a
   * rescue can be watched without waiting for one. Answers whether there was one.
   */
  devStrandMiner(): boolean {
    const { ship } = this;
    const near = this.traffic
      .filter((pilot) => !pilot.record && !this.isDocked(pilot.ship) && pilot.ship.critical <= 0)
      .sort((a, b) => Math.hypot(a.ship.x - ship.x, a.ship.y - ship.y) - Math.hypot(b.ship.x - ship.x, b.ship.y - ship.y))[0];
    if (!near) return false;
    this.emptyTank(near.ship);
    return true;
  }

  /** Empties a ship's tanks, booked in the ledger as burnt. */
  private emptyTank(ship: Ship): void {
    const before = ship.fuel;
    for (const mount of Object.keys(ship.tankFuel) as MountId[]) ship.tankFuel[mount] = 0;
    ship.fuel = 0;
    if (before > 0) this.flow(FUEL, -before);
  }

  // Ammo (`docs/ammo-plan.md`): boxes of rounds in the bay, used by the parts that consume them.

  /** The rounds left in one box: its charges, full when it says none. */
  chargesIn(module: Module): number {
    return module.charges ?? fullCharges(module.part, this.tuning);
  }

  /** The free cells of a bay (every bay, given none) that its entry can't reach. */
  private sealedCells(ship: Ship, only?: MountId): number {
    let sealed = 0;
    for (const { mount, grid } of this.bays(ship)) {
      if (only !== undefined && mount !== only) continue;
      const packed = inBay(this.packed(ship), mount);
      sealed += grid.w * grid.h - usedCells(packed) - reachableCells(grid, packed);
    }
    return sealed;
  }

  /** The boxes of an item in the bay, the lowest first: the order the gun draws from and the dock tops up. */
  private boxesOf(ship: Ship, id: PartId): Placed[] {
    return ship.hold.filter((placed) => placed.module.part === id).sort((a, b) => this.chargesIn(a.module) - this.chargesIn(b.module));
  }

  /** The rounds of an item aboard: what the guns' own boxes and the bay's hold between them (`docs/gun-box-plan.md`). */
  chargesAboard(ship: Ship, id: PartId = AMMO): number {
    let sum = this.bayCharges(ship, id);
    for (const { module } of this.gunsUsing(ship, id)) sum += this.loadedIn(module);
    return sum;
  }

  /** The rounds of an item in the bay's boxes alone. */
  bayCharges(ship: Ship, id: PartId = AMMO): number {
    let sum = 0;
    for (const placed of ship.hold) if (placed.module.part === id) sum += this.chargesIn(placed.module);
    return sum;
  }

  /** How many full boxes of an item are in the bay. */
  fullBoxes(ship: Ship, id: PartId = AMMO): number {
    const full = fullCharges(id, this.tuning);
    return ship.hold.filter((placed) => placed.module.part === id && this.chargesIn(placed.module) >= full).length;
  }

  /** The rounds in a gun's own box: none, when it holds no box. */
  loadedIn(module: Module): number {
    return module.loaded ?? 0;
  }

  /** The item a module fires from a box of its own, if it does: what it consumes, when that comes with charges. */
  private boxedItem(module: Module | undefined): PartId | null {
    const uses = module ? partOf(module.part).consumes : undefined;
    return uses && hasCharges(uses.item) ? (uses.item as PartId) : null;
  }

  /** The fitted modules that hold a box of this item, with their mounts, in mount order. A destroyed one holds none. */
  gunsUsing(ship: Ship, id: PartId): { mount: MountId; module: Module }[] {
    const out: { mount: MountId; module: Module }[] = [];
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (module && module.wear < 1 && this.boxedItem(module) === id) out.push({ mount, module });
    }
    return out;
  }

  /**
   * Whether the gun on a mount has what it consumes aboard: a round in its own box, or a box in
   * the bay it can reload from. Always, for a gun that consumes nothing.
   */
  hasRounds(ship: Ship, mount: Mount): boolean {
    const module = ship.fit[mount.id];
    const uses = module ? partOf(module.part).consumes : undefined;
    if (!uses || !module) return true;
    if (!hasCharges(uses.item)) return this.chargesAboard(ship, uses.item as PartId) >= uses.each;
    return this.loadedIn(module) >= uses.each || this.bayCharges(ship, uses.item as PartId) >= uses.each;
  }

  /** Whether the gun on a mount can fire now: a round in its own box and no reload under way. */
  gunReady(ship: Ship, mount: Mount): boolean {
    const module = ship.fit[mount.id];
    const uses = module ? partOf(module.part).consumes : undefined;
    if (!uses || !module) return true;
    if (!hasCharges(uses.item)) return this.hasRounds(ship, mount);
    return !ship.reloads.has(mount.id) && this.loadedIn(module) >= uses.each;
  }

  /** Whether the gun on a mount is reloading, and how far along: 0 just started, near 1 nearly done. Null when it isn't. */
  reloadShare(ship: Ship, mount: MountId): number | null {
    const left = ship.reloads.get(mount);
    if (left === undefined) return null;
    const total = Math.max(1e-6, this.tuning.reloadSeconds);
    return Math.max(0, Math.min(1, 1 - left / total));
  }

  /**
   * Each working gun whose box is empty takes the lowest box of its ammo from the bay, which
   * settles, and reloads: it fires again once `reloadSeconds` are up. Guns ask in mount order, so
   * with one box left the first gets it and the other stays dry.
   */
  private reloadGuns(ship: Ship, dt: number): void {
    for (const [mount, left] of ship.reloads) {
      if (left - dt <= 0) ship.reloads.delete(mount);
      else ship.reloads.set(mount, left - dt);
    }
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (!module || !works(module) || ship.reloads.has(mount)) continue;
      const id = this.boxedItem(module);
      if (!id) continue;
      const each = partOf(module.part).consumes!.each;
      if (this.loadedIn(module) >= each) continue;
      const box = this.boxesOf(ship, id).find((placed) => this.chargesIn(placed.module) > 0);
      if (!box) continue;
      // What's left in the gun goes in with the box: a gun holds one box, so it can't be over full.
      const full = fullCharges(id, this.tuning);
      const into = Math.min(full, this.loadedIn(module) + this.chargesIn(box.module));
      const back = this.loadedIn(module) + this.chargesIn(box.module) - into;
      module.loaded = into;
      if (back > 0) box.module.charges = back;
      else this.takeFromBay(ship, box);
      ship.reloads.set(mount, Math.max(0, this.tuning.reloadSeconds));
      if (ship === this.ship) this.events.push({ type: "reload", x: ship.x, y: ship.y });
    }
  }

  /** Each gun that consumes and holds no box takes the lowest box of its ammo from the bay, at once: an older save's load. */
  private boxIntoGuns(ship: Ship): void {
    for (const id of this.consumedBy(ship)) {
      for (const { module } of this.gunsUsing(ship, id)) {
        if (module.loaded !== undefined) continue;
        const box = this.boxesOf(ship, id)[0];
        module.loaded = box ? this.chargesIn(box.module) : 0;
        if (box) this.takeFromBay(ship, box);
      }
    }
  }

  /** A box leaves the bay, which settles round where it was. */
  private takeFromBay(ship: Ship, box: Placed): void {
    const sealed = this.sealedCells(ship, box.bay);
    ship.hold = ship.hold.filter((placed) => placed !== box);
    this.settleHold(ship, null);
    // A box gone from the back of the bay can leave a pocket the entry can't reach: the bay
    // settles round it, so no cell is lost to the ore.
    if (box.bay !== undefined && this.sealedCells(ship, box.bay) > sealed) this.repackHold(ship, null, box.bay);
  }

  /** One shot's rounds out of a gun's own box. The player's last round aboard raises "Out of ammo" once. */
  private fireRound(ship: Ship, module: Module, id: PartId, n: number): void {
    const take = Math.min(n, this.loadedIn(module));
    module.loaded = this.loadedIn(module) - take;
    // Fired rounds leave the world: the ledger counts them in boxes.
    this.flow(id, -take / Math.max(1, fullCharges(id, this.tuning)));
    this.meterUse(ship, id, take / Math.max(1, fullCharges(id, this.tuning)));
    if (ship === this.ship && this.chargesAboard(ship, id) === 0) this.events.push({ type: "outOfAmmo", x: ship.x, y: ship.y });
  }

  /** Out of ammo: it has working guns, and none of them has rounds. A ship with a working gun that needs none never is. */
  outOfAmmo(ship: Ship): boolean {
    const guns = this.workingGuns(ship);
    return guns.length > 0 && guns.every((mount) => !this.hasRounds(ship, mount));
  }

  /** The items the ship's fitted parts consume that come in boxes with charges: what its dock restocks. */
  consumedBy(ship: Ship): PartId[] {
    const out = new Set<PartId>();
    for (const module of Object.values(ship.fit)) {
      const uses = module ? partOf(module.part).consumes : undefined;
      if (uses && hasCharges(uses.item)) out.add(uses.item as PartId);
    }
    return [...out];
  }

  /** Whether some part, on any ship, consumes this item: such an item every station keeps a target of (`ammoTarget`). */
  private consumedItem(id: PartId): boolean {
    return hasCharges(id) && PARTS.some((part) => part.consumes?.item === id);
  }

  /**
   * Takes `n` rounds of an item, as a record's mining stay will (Q-55): from the guns' own boxes
   * first, then the bay's lowest box, then the next, with no reload pause. A bay box at 0 leaves
   * the bay, which settles. The player's last round raises "Out of ammo" once. Returns whether it
   * had them.
   */
  private useCharges(ship: Ship, id: PartId, n: number): boolean {
    if (this.chargesAboard(ship, id) < n) return false;
    let left = n;
    for (const { module } of this.gunsUsing(ship, id)) {
      if (left <= 0) break;
      const take = Math.min(left, this.loadedIn(module));
      module.loaded = this.loadedIn(module) - take;
      left -= take;
    }
    for (const placed of this.boxesOf(ship, id)) {
      if (left <= 0) break;
      const take = Math.min(left, this.chargesIn(placed.module));
      placed.module.charges = this.chargesIn(placed.module) - take;
      left -= take;
    }
    const before = ship.hold.length;
    const sealed = this.sealedCells(ship);
    ship.hold = ship.hold.filter((placed) => placed.module.part !== id || this.chargesIn(placed.module) > 0);
    if (ship.hold.length !== before) {
      this.settleHold(ship, null);
      // A box gone from the back of the bay can leave a pocket the entry can't reach: the bay
      // settles round it, so no cell is lost to the ore.
      if (this.sealedCells(ship) > sealed) this.repackHold(ship, null);
    }
    // Fired rounds leave the world: the ledger counts them in boxes.
    this.flow(id, -n / Math.max(1, fullCharges(id, this.tuning)));
    this.meterUse(ship, id, n / Math.max(1, fullCharges(id, this.tuning)));
    if (ship === this.ship && this.chargesAboard(ship, id) === 0) this.events.push({ type: "outOfAmmo", x: ship.x, y: ship.y });
    return true;
  }

  /** Sell ore, one of the ship's cargo tweaks: one set for its bay however many bay modules it has. */
  sellsOre(ship: Ship): boolean {
    return pickOf(ship.tweaks, CARGO_TWEAKS, "sellOre") !== "off";
  }

  /** How many full boxes the dock tops the ship up to: its Keep ammo boxes pick. */
  keepBoxes(ship: Ship): number {
    const pick = Number(pickOf(ship.tweaks, CARGO_TWEAKS, "keepAmmo"));
    return Number.isFinite(pick) ? pick : 0;
  }

  /** Sets one of the ship's cargo tweaks (right click a bay in the ship screen). */
  setCargoTweak(ship: Ship, tweakId: string, optionId: string): boolean {
    return setTweakPick(ship.tweaks, CARGO_TWEAKS, tweakId, optionId);
  }

  /** What a round costs here: the box's quote, shared across its rounds. A pirate pays its base, at worth. */
  roundPrice(ship: Ship, id: PartId = AMMO): number {
    const full = Math.max(1, fullCharges(id, this.tuning));
    const base = ship.faction === "pirate" ? null : this.serviceBase(ship);
    return this.price(base ? this.at(base) : STATION, SHIP, id) / full;
  }

  /**
   * Puts `rounds` of an item into the bay: topping up the lowest box first, then adding full
   * (or the rest's worth of) boxes while there's room. Returns the rounds that went in.
   */
  private loadRounds(ship: Ship, id: PartId, rounds: number): number {
    const full = fullCharges(id, this.tuning);
    let left = Math.floor(rounds);
    for (const placed of this.boxesOf(ship, id)) {
      if (left <= 0) break;
      const top = Math.min(left, full - this.chargesIn(placed.module));
      if (top <= 0) continue;
      placed.module.charges = this.chargesIn(placed.module) + top;
      left -= top;
    }
    while (left > 0) {
      const charges = Math.min(full, left);
      const spot = this.holdSpotFor(ship, { part: id, wear: 0, charges });
      if (!spot) break;
      ship.hold.push(spot);
      left -= charges;
    }
    return Math.floor(rounds) - left;
  }

  /** The rounds the guns' own boxes lack of full: what the dock and the shop put in them first. */
  gunRoundsWanted(ship: Ship, id: PartId): number {
    const full = fullCharges(id, this.tuning);
    let wanted = 0;
    for (const { module } of this.gunsUsing(ship, id)) wanted += Math.max(0, full - this.loadedIn(module));
    return wanted;
  }

  /** Puts up to `rounds` of an item into the guns' own boxes, the emptiest first. Returns the rounds that went in. */
  private loadGuns(ship: Ship, id: PartId, rounds: number): number {
    const full = fullCharges(id, this.tuning);
    let left = Math.floor(rounds);
    const guns = this.gunsUsing(ship, id).sort((a, b) => this.loadedIn(a.module) - this.loadedIn(b.module));
    for (const { module } of guns) {
      if (left <= 0) break;
      const top = Math.min(left, full - this.loadedIn(module));
      if (top <= 0) continue;
      module.loaded = this.loadedIn(module) + top;
      left -= top;
    }
    return Math.floor(rounds) - left;
  }

  /**
   * The rounds a ship takes to come up to `keep` full boxes: the lowest box topped up first, then
   * new boxes, never past what its bay has room for. Extra boxes are never sold off.
   */
  roundsWanted(ship: Ship, id: PartId, keep: number): number {
    const full = fullCharges(id, this.tuning);
    if (full <= 0) return 0;
    const boxes = this.boxesOf(ship, id);
    let fullNow = boxes.filter((placed) => this.chargesIn(placed.module) >= full).length;
    let wanted = 0;
    // The lowest box is topped up first, then the next.
    for (const placed of boxes) {
      if (fullNow >= keep) break;
      if (this.chargesIn(placed.module) >= full) continue;
      wanted += full - this.chargesIn(placed.module);
      fullNow++;
    }
    if (fullNow >= keep) return wanted;
    // New boxes, as many as the bay has room for: tried in place, then taken out again.
    const had = ship.hold.length;
    for (let i = fullNow; i < keep; i++) {
      const spot = this.holdSpotFor(ship, { part: id, wear: 0 });
      if (!spot) break;
      ship.hold.push(spot);
      wanted += full;
    }
    ship.hold.length = had;
    return wanted;
  }

  /**
   * The dock restocks ammo once the ore to sell is gone (or Sell ore is off): it buys rounds
   * from the station's storage up to the ship's Keep ammo boxes, as far as the purse pays and
   * the store holds. Who pays is who pays for fuel: the ship, its owner, a defender's station.
   * The pirate base's ammo comes from nothing for now (S-86), booked in the ledger. Like fuel,
   * it ignores the traffic buffer: it's what lets a ship work.
   */
  restockAmmo(ship: Ship): void {
    if (!this.servedHere(ship)) return;
    // Ore sells first, so the room it leaves can take boxes. Ore the dock won't take doesn't hold it up.
    if (this.oreGoesFirst(ship)) return;
    const keep = this.keepBoxes(ship);
    const pirate = ship.faction === "pirate";
    const base = pirate ? null : this.serviceBase(ship);
    for (const id of this.consumedBy(ship)) {
      // The guns' own boxes first, then the bay up to the keep count (`docs/gun-box-plan.md`).
      const want = this.gunRoundsWanted(ship, id) + this.roundsWanted(ship, id, keep);
      if (want <= 0) continue;
      const full = Math.max(1, fullCharges(id, this.tuning));
      const each = this.roundPrice(ship, id);
      const purse = pirate ? null : this.accountOf(ship);
      // Ammo is a dock's service: on credit, into debt, for anyone but a pirate (step 8).
      const credits = purse ? Infinity : this.pirateCredits;
      const held = base ? Math.floor((this.stockOf(base, id) + 1e-9) * full) : Infinity;
      const afford = each > 0 ? Math.floor((credits + 1e-9) / each) : Infinity;
      const rounds = Math.min(want, held, afford);
      if (rounds <= 0) continue;
      const intoGuns = this.loadGuns(ship, id, rounds);
      const loaded = intoGuns + this.loadRounds(ship, id, rounds - intoGuns);
      if (loaded <= 0) continue;
      const cost = Math.round(loaded * each);
      if (!purse || !base) {
        this.pirateCredits -= cost;
        this.flow(id, loaded / full);
      } else {
        purse.credits -= cost;
        base.account.credits += cost;
        this.addTo(base.stock, id, -loaded / full, ship);
        this.meterStores(ship, id, loaded / full, cost, base);
      }
      ship.upkeep += cost;
    }
  }

  /**
   * What the shop's next buy of rounds fills: the emptiest gun's own box first, then the bay's
   * lowest box, then a new full box when there's room. Null when there's nothing to fill.
   */
  nextRoundsBuy(ship: Ship, id: PartId): { into: "gun" | "box" | "new box"; rounds: number } | null {
    const full = Math.max(1, fullCharges(id, this.tuning));
    const gun = Math.min(full, ...this.gunsUsing(ship, id).map(({ module }) => this.loadedIn(module)));
    if (gun < full) return { into: "gun", rounds: full - gun };
    const lowest = this.boxesOf(ship, id).find((placed) => this.chargesIn(placed.module) < full);
    if (lowest) return { into: "box", rounds: full - this.chargesIn(lowest.module) };
    return this.holdSpotFor(ship, { part: id, wear: 0 }) ? { into: "new box", rounds: full } : null;
  }

  /**
   * Buys a box's worth of rounds in the shop: the emptiest gun's box topped up first, then the
   * lowest box in the bay, or a new full box when every one is full. You buy rounds, not boxes. Only in a dock, as far as the purse, the
   * station's store and the bay's room go.
   */
  buyRounds(ship: Ship, id: PartId = AMMO): boolean {
    const player = ship === this.ship;
    const refuse = (why: string): false => {
      if (player) this.buyRefused = why;
      return false;
    };
    if (!this.atShop(ship)) return refuse("Only in a dock");
    const base = this.serviceBase(ship);
    const full = Math.max(1, fullCharges(id, this.tuning));
    const next = this.nextRoundsBuy(ship, id);
    if (!next) return refuse("No room in your bay");
    const held = Math.floor((this.stockOf(base, id) + 1e-9) * full);
    if (held <= 0) return refuse("The station is out of it");
    const each = this.roundPrice(ship, id);
    const account = this.accountOf(ship);
    // Ammo is a dock's service, not the shop's: it comes on credit, into debt if need be (step 8).
    const want = Math.min(next.rounds, held);
    if (want <= 0) return refuse("The station is out of it");
    const loaded = next.into === "gun" ? this.loadGuns(ship, id, want) : this.loadRounds(ship, id, want);
    if (loaded <= 0) return refuse("No room in your bay");
    const cost = Math.round(loaded * each);
    account.credits -= cost;
    base.account.credits += cost;
    this.addTo(base.stock, id, -loaded / full, ship);
    this.meterStores(ship, id, loaded / full, cost, base);
    if (player) this.buyRefused = null;
    this.events.push({ type: "sale", x: ship.x, y: ship.y });
    return true;
  }

  /**
   * A new ship's boxes: a full one in each gun that consumes, then its Keep ammo boxes' worth of
   * full ones in the bay for each item its parts consume, where they fit. From nowhere, as its fuel is.
   */
  private stockNewShip(ship: Ship): void {
    const keep = this.keepBoxes(ship);
    for (const id of this.consumedBy(ship)) {
      const full = fullCharges(id, this.tuning);
      for (const { module } of this.gunsUsing(ship, id)) module.loaded = full;
      for (let i = this.fullBoxes(ship, id); i < keep; i++) {
        const spot = this.holdSpotFor(ship, { part: id, wear: 0, charges: full });
        if (!spot) break;
        ship.hold.push(spot);
      }
    }
  }

  /**
   * Dev: every regular with a ship meets the player once more, now, without flying near them or
   * waiting out the meeting window. Returns them, for the panel to show their meetings.
   */
  devMeetRegulars(): Regular[] {
    // Asking a name settles them, as the first line of a game would.
    const first = this.traffic[0];
    if (first) this.chatter.nameOf(this, first.ship);
    for (const regular of this.regulars ?? []) {
      if (!regular.ship) continue;
      regular.meetings++;
      regular.lastMet = this.clock;
    }
    return this.regulars ?? [];
  }

  /** For the dev panel: tops the ship up to its Keep ammo boxes (three when it keeps fewer) with full boxes, free. Returns the rounds added. */
  devAmmo(ship: Ship): number {
    const before = this.chargesAboard(ship);
    const keep = Math.max(3, this.keepBoxes(ship));
    const items = this.consumedBy(ship);
    for (const id of items.length > 0 ? items : [AMMO]) {
      this.loadGuns(ship, id, this.gunRoundsWanted(ship, id));
      this.loadRounds(ship, id, this.roundsWanted(ship, id, keep));
    }
    return this.chargesAboard(ship) - before;
  }

  /** For the dev panel: each gun's own box down to `left` rounds, the bay untouched, to get to a reload quickly. */
  devDrainGuns(ship: Ship, left: number): void {
    for (const id of this.consumedBy(ship)) {
      for (const { module } of this.gunsUsing(ship, id)) {
        const spend = this.loadedIn(module) - Math.max(0, left);
        if (spend <= 0) continue;
        module.loaded = this.loadedIn(module) - spend;
        this.flow(id, -spend / Math.max(1, fullCharges(id, this.tuning)));
      }
    }
  }


  /** For the dev panel: spends the ship's rounds down to `left`, as if fired, the guns' first: emptied boxes leave the bay. */
  devDrainAmmo(ship: Ship, left: number): void {
    for (const id of this.consumedBy(ship).length > 0 ? this.consumedBy(ship) : [AMMO]) {
      const spend = this.chargesAboard(ship, id) - Math.max(0, left);
      if (spend > 0) this.useCharges(ship, id, spend);
    }
  }

  /**
   * For the dev panel's Mind log: the traffic ship or drone that is the player's main target, so
   * its mind can be watched. Null when the main target is something else.
   */
  devTargetPilot(): DronePilot | null {
    const target = this.mainTarget(this.ship);
    return [...this.traffic, ...this.drones].find((pilot) => pilot.ship === target) ?? null;
  }

  /**
   * For the dev panel: takes a quarter of the main target's full hull, never the last point, so a
   * repair rule can be tried without a fight (shooting traffic makes you wanted). Answers what it hit.
   */
  devHurtTarget(): string {
    const pilot = this.devTargetPilot();
    if (!pilot) return "Target a traffic ship or drone first";
    const { ship } = pilot;
    ship.hull = Math.max(1, ship.hull - hullMax(ship.model) * 0.25);
    return `Hull ${Math.round(ship.hull)} of ${hullMax(ship.model)}`;
  }

  /** The dock repairs a point at a time, for as long as the ship can pay, and replaces what was destroyed. */
  private repairHull(ship: Ship, dt: number): void {
    const { tuning } = this;
    if (!this.canRepair(ship)) {
      ship.repairTimer = 0;
      return;
    }
    ship.repairTimer += dt * tuning.repairSpeed;
    while (ship.repairTimer >= 1 && this.canRepair(ship)) {
      ship.repairTimer -= 1;
      const next = this.nextRepair(ship)!;
      if (next.mount === null) ship.hull = Math.min(hullMax(ship.model), ship.hull + 1);
      else {
        const module = ship.fit[next.mount]!;
        module.wear = module.wear >= 1 ? 0 : Math.max(0, module.wear - 1 / this.moduleToughness(module));
        refresh(ship);
      }
      if (ship.faction === "pirate") this.pirateCredits -= next.cost;
      else if (next.stocked) this.supply(this.accountOf(ship), ship.fit[next.mount!]!.part, this.serviceBase(ship), 1);
      else this.chargeForService(this.accountOf(ship), next.cost, this.serviceBase(ship), "repair", next.about);
      ship.upkeep += next.cost;
    }
  }

  /**
   * A cloud's nanites mend the ship slowly, in the dock's own order: the hull a point at a time,
   * then its worn modules. They never replace a destroyed module, and they cost nothing: nanites
   * mend, they don't build (`docs/clouds-plan.md`, step 2). Docked ships are left out.
   */
  private mendInCloud(ship: Ship, dt: number): void {
    const amount = this.cloudsOn(ship).nanites;
    if (amount <= 0) {
      ship.mendTimer = 0;
      return;
    }
    ship.mendTimer += dt * this.tuning.cloudRepair * amount;
    while (ship.mendTimer >= 1) {
      const next = this.nextMend(ship);
      // Nothing left to mend: nothing is saved up for later.
      if (next === null) {
        ship.mendTimer = 0;
        return;
      }
      ship.mendTimer -= 1;
      if (next === "hull") ship.hull = Math.min(hullMax(ship.model), ship.hull + 1);
      else {
        const module = ship.fit[next]!;
        module.wear = Math.max(0, module.wear - 1 / this.moduleToughness(module));
        refresh(ship);
      }
    }
  }

  /** What nanites mend next, in the dock's order: the hull a point at a time, then a worn module. Never a destroyed one. */
  private nextMend(ship: Ship): MountId | "hull" | null {
    if (ship.hull < hullMax(ship.model)) return "hull";
    for (const [mount, module] of Object.entries(ship.fit) as [MountId, Module | undefined][]) {
      if (module && module.wear > 0 && module.wear < 1) return mount;
    }
    return null;
  }

  /** How many hull points of hits a module takes before it's destroyed. A ship's core is built tougher. */
  moduleToughness(module: Module): number {
    const part = partOf(module.part);
    // The computer, and the hull's own engine and turning thrusters.
    const core = part.kind === "computer" || (part.kind === "thruster" && part.builtIn === true);
    return this.tuning.moduleToughness * (core ? this.tuning.coreToughness : 1);
  }

  /**
   * A hit at this spot (relative to the ship) wears the module on the nearest mount. Half
   * worn, it stops working; fully worn, it's destroyed and stays a dead stub until replaced.
   */
  damageModule(ship: Ship, dx: number, dy: number, damage: number): void {
    if (!this.tuning.moduleDamage || damage <= 0) return;
    const mount = nearestMount(ship, dx, dy, SHIP_RADIUS);
    if (!mount) return;
    const module = ship.fit[mount]!;
    const before = module.wear;
    module.wear = Math.min(1, module.wear + damage / this.moduleToughness(module));
    // Only a change of level matters: a damaged one works worse, a broken one stops.
    if (wearLevel(module.part, before) === wearLevel(module.part, module.wear)) return;
    refresh(ship);
    // A destroyed bay lets what it held drift out; the other bays keep theirs.
    if (module.wear >= 1) {
      if (partOf(module.part).bay) this.settleHold(ship, null);
      // A destroyed tank takes the fuel in it with it. A damaged one keeps leaking (see `leakFuel`).
      this.settleTanks(ship);
    }
  }

  /** Whether a ship can't do its work out there, whatever its hull: it has no working gun. */
  crippled(ship: Ship): boolean {
    // Crippled is no working gun of any kind: `parts` holds only what works.
    for (const id of ship.parts) if (partOf(id)?.kind === "gun") return false;
    return true;
  }

  private collectOre(ship: Ship, dt: number): void {
    const reach = SHIP_RADIUS + ORE_RADIUS + PICKUP_MARGIN;
    const touch = (body: { x: number; y: number; px: number; py: number }) =>
      sweepCircle(body.px - ship.px, body.py - ship.py, body.x - body.px - (ship.x - ship.px), body.y - body.py - (ship.y - ship.py), reach) !== null;
    // The player's scoops come in loose, through an entry (`docs/cargo-bays-plan.md`, step 2). Only
    // the player picks up parts and modules for now: nobody else has a use for them yet.
    if (ship === this.ship) {
      this.scoopLoose(ship, dt, touch);
      return;
    }
    // In view, a ship that scoops gets loose blocks as the player does (`docs/cargo-bays-plan.md`,
    // step 3); packing them, it takes nothing.
    if (ship.packing !== undefined) return;
    if (this.scoopsLoose(ship)) {
      this.scoopLooseAi(ship, touch);
      return;
    }
    // Ore: any other ship takes it by touching it, as many as fit, placed at once.
    this.ores = this.ores.filter((ore) => {
      if (!touch(ore)) return true;
      const taken = this.takeLoose(ship, ore);
      if (taken === 0) return true;
      // The ore aboard comes from the field it was picked up in, for the news a sale puts up.
      ship.oreField = this.miningFieldAt(ship.x, ship.y).id;
      if (taken < ore.count) {
        // What doesn't fit stays out there.
        ore.count -= taken;
        return true;
      }
      if (this.tuning.chatter) this.chatter.pickedUp(this, ship, ore);
      this.events.push({ type: "pickup", x: ore.x, y: ore.y, kind: ore.kind });
      return false;
    });
  }

  /**
   * The player's scooping (`docs/cargo-bays-plan.md`, step 2): what touches the ship comes in
   * through the first entry, front to back, with room for its block just inside, one item a tick,
   * as a loose block. With none, the tractor holds it at the mouth for `tuning.entryWait` seconds,
   * trying each tick, then lets it go to drift: the entry is clogged.
   */
  private scoopLoose(ship: Ship, dt: number, touch: (body: Body) => boolean): void {
    const wait = this.tuning.entryWait;
    const first = this.bays(ship)[0];
    const mount = first ? hullMounts(ship.model).find((each) => each.id === first.mount) : undefined;
    const spot = mount ? mountSpot(ship, mount) : { x: ship.x, y: ship.y };
    // True when it's all aboard, and gone from space.
    const scoop = (thing: Loose, ore: boolean): boolean => {
      if (thing.spurned !== undefined) {
        thing.spurned -= dt;
        if (thing.spurned > 0) return false;
        delete thing.spurned;
      }
      if (thing.mouth === undefined && !touch(thing)) return false;
      if (this.enterBay(ship, { part: thing.item, wear: thing.wear })) {
        delete thing.mouth;
        if (ore) ship.oreField = this.miningFieldAt(ship.x, ship.y).id;
        thing.count--;
        if (thing.count > 0) return false;
        if (ore && this.tuning.chatter) this.chatter.pickedUp(this, ship, thing);
        this.events.push({ type: "pickup", x: thing.x, y: thing.y, kind: ore ? thing.kind : 0 });
        return true;
      }
      const was = thing.mouth ?? 0;
      thing.mouth = was + dt;
      // Said once it's plainly stuck, not while the last piece is still clearing the way in.
      if (was < CLOG_NOTE_SECONDS && thing.mouth >= CLOG_NOTE_SECONDS) this.events.push({ type: "bayNote", x: ship.x, y: ship.y, text: "Bay entry clogged" });
      if (thing.mouth < wait) {
        // Held at the mouth, riding with the ship.
        thing.caughtBy = ship;
        thing.x = thing.px = spot.x;
        thing.y = thing.py = spot.y;
        thing.vx = ship.vx;
        thing.vy = ship.vy;
        return false;
      }
      // Let go: it drifts off, and the tractor leaves it be a while.
      delete thing.mouth;
      thing.caughtBy = null;
      // At least a second, so a wait tuned to nothing doesn't catch it straight back.
      thing.spurned = Math.max(1, wait);
      const dir = this.random() * Math.PI * 2;
      thing.vx = ship.vx + Math.cos(dir) * 20;
      thing.vy = ship.vy + Math.sin(dir) * 20;
      return false;
    };
    if (this.loot.length > 0) this.loot = this.loot.filter((loot) => !scoop(loot, false));
    if (this.ores.length > 0) this.ores = this.ores.filter((ore) => !scoop(ore, true));
    this.stats.bestOre = Math.max(this.stats.bestOre, this.oreIn(ship));
  }

  /**
   * Whether an AI ship gets what it scoops as loose blocks (`docs/cargo-bays-plan.md`, step 3): it
   * has a bay, and it's on screen. Out of view, and in tests with no view, it places at once.
   */
  private scoopsLoose(ship: Ship): boolean {
    return ship !== this.ship && this.inView(ship.x, ship.y) && this.bays(ship).length > 0;
  }

  /**
   * An AI ship in view scooping (`docs/cargo-bays-plan.md`, step 3): each piece of ore it touches
   * comes in through an entry as a loose block, as long as it has room for one. What can't get in
   * yet stays out there, touching, for the next tick: the last block may still be clearing the way.
   */
  private scoopLooseAi(ship: Ship, touch: (body: Body) => boolean): void {
    this.ores = this.ores.filter((ore) => {
      if (ship.packing !== undefined || !touch(ore)) return true;
      while (ore.count > 0 && this.cargoSpace(ship) > 0) {
        if (!this.enterBay(ship, { part: ore.item, wear: ore.wear })) break;
        ore.count--;
        ship.oreField = this.miningFieldAt(ship.x, ship.y).id;
      }
      if (ore.count > 0) return true;
      if (this.tuning.chatter) this.chatter.pickedUp(this, ship, ore);
      this.events.push({ type: "pickup", x: ore.x, y: ore.y, kind: ore.kind });
      return false;
    });
  }

  /**
   * An AI ship's loose blocks (`docs/cargo-bays-plan.md`, step 3). Packing, one snaps into the spot
   * auto-place picks every `tuning.packEach` seconds, and it goes back to work once none is left.
   * Out of view (or with a dock holding it), they're all placed at once. What won't place goes
   * adrift, as a repack's leftovers do.
   */
  private packLoose(ship: Ship, dt: number): void {
    if (ship.loose.length === 0) {
      delete ship.packing;
      return;
    }
    if (this.scoopsLoose(ship) && !ship.dock) {
      if (ship.packing === undefined) {
        // It stops for what it holds, or for an entry plainly clogged: shut a while, not just
        // while the last block is still clearing the way in.
        const shut = this.intakeOpen(ship) ? 0 : (this.clogged.get(ship) ?? 0) + dt;
        this.clogged.set(ship, shut);
        if (ship.loose.length < this.tuning.packAfter && shut < CLOG_NOTE_SECONDS) return;
        this.clogged.delete(ship);
        ship.packing = this.tuning.packEach;
      }
      ship.packing -= dt;
      if (ship.packing > 0) return;
      this.packOne(ship);
      if (ship.loose.length > 0) ship.packing = this.tuning.packEach;
      else delete ship.packing;
      return;
    }
    while (ship.loose.length > 0) this.packOne(ship);
    delete ship.packing;
  }

  /** How long each AI ship's entry has been shut while it isn't packing. Not saved: a loaded game counts afresh. */
  private clogged = new WeakMap<Ship, number>();

  /** Snaps an AI ship's first loose block into the spot auto-place picks in its bays, or sets it adrift if there's none. */
  private packOne(ship: Ship): void {
    const block = ship.loose.shift();
    if (!block) return;
    const spot = this.holdSpotFor(ship, block.module);
    if (spot) ship.hold.push(spot);
    else this.setAdrift(ship, block.module, 25);
    // What it was resting on is gone: the rest wake.
    for (const other of ship.loose) other.still = 0;
  }

  /**
   * For the dev panel: brings up to this many plain ore in through the ship's entries as loose
   * blocks, as scooping does, without flying out to mine. Returns how many got in before a clog.
   */
  devScoopLoose(ship: Ship, count: number, item: PartId = PLAIN_ORE): number {
    let taken = 0;
    while (taken < count && this.enterBay(ship, { part: item, wear: 0 })) {
      taken++;
      // Each comes in a beat after the last, as scooped ones do, so it clears the way in first.
      this.shakeLoose(ship, 0.25);
    }
    this.flow(item, taken);
    return taken;
  }

  /** The loose blocks riding in one of a ship's bays. */
  looseIn(ship: Ship, mount: MountId): LooseBlock[] {
    return ship.loose.filter((block) => block.bay === mount);
  }

  /** Brings an item in through the first entry, front to back, with room just inside, as a loose block. False when every entry is clogged. */
  private enterBay(ship: Ship, module: Module): boolean {
    for (const { mount, grid } of this.bays(ship)) {
      const pose = entryPose(grid, inBay(ship.hold, mount), this.looseIn(ship, mount), module);
      if (!pose) continue;
      ship.loose.push(enteringBlock(grid, module, mount, pose, this.random));
      return true;
    }
    return false;
  }

  /** Whether a piece of ore could come in through any of the ship's entries now: what the player's tractor and meters go by. */
  intakeOpen(ship: Ship): boolean {
    const probe: Module = { part: PLAIN_ORE, wear: 0 };
    return this.bays(ship).some(({ mount, grid }) => entryPose(grid, inBay(ship.hold, mount), this.looseIn(ship, mount), probe) !== null);
  }

  /** How the ship moved last tick, for what its loose blocks feel. Not saved: a loaded game starts still. */
  private looseLast = new WeakMap<Ship, { vx: number; vy: number }>();

  /**
   * Moves the loose blocks in a ship's bays on: each bay feels the ship's acceleration and turning
   * in its own frame (its mount's facing), and its blocks knock about in it.
   */
  private shakeLoose(ship: Ship, dt: number): void {
    const last = this.looseLast.get(ship);
    this.looseLast.set(ship, { vx: ship.vx, vy: ship.vy });
    if (ship.loose.length === 0 || dt <= 0) return;
    const ax = last ? (ship.vx - last.vx) / dt : 0;
    const ay = last ? (ship.vy - last.vy) / dt : 0;
    // Into the ship's frame: forward along its nose.
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const forward = ax * cos + ay * sin;
    const side = -ax * sin + ay * cos;
    const mounts = hullMounts(ship.model);
    for (const { mount, grid } of this.bays(ship)) {
      const blocks = this.looseIn(ship, mount);
      if (blocks.length === 0) continue;
      const spot = mounts.find((each) => each.id === mount);
      const turn = spot ? facing(spot) : 0;
      // Into the bay's box, whose length runs along its mount's facing: the grid's y runs back
      // along it, its x across. The blocks feel the opposite of the ship's acceleration.
      const along = forward * Math.cos(turn) + side * Math.sin(turn);
      const across = -forward * Math.sin(turn) + side * Math.cos(turn);
      stepBay(grid, inBay(ship.hold, mount), blocks, { x: -across * FEEL, y: along * FEEL }, ship.spin, dt);
    }
  }

  /**
   * Places a loose block (`docs/cargo-bays-plan.md`, step 2): it snaps into the nearest spot of its
   * bay where it sticks, as any placing does. False, and nothing changes, when there's none.
   */
  placeLoose(ship: Ship, index: number): boolean {
    const block = ship.loose[index];
    const grid = block ? this.bayOf(ship, block.bay) : null;
    if (!block || !grid) return false;
    const others = ship.loose.filter((each) => each !== block && each.bay === block.bay);
    const spot = snapSpot(grid, inBay(ship.hold, block.bay), others, block);
    if (!spot) {
      this.events.push({ type: "bayNote", x: ship.x, y: ship.y, text: "No spot where it sticks" });
      return false;
    }
    ship.loose.splice(index, 1);
    ship.hold.push(spot);
    // What it lands on is shoved aside.
    for (const other of others) other.still = 0;
    return true;
  }
}

/**
 * How fast the escape pod pops out of a critical ship, how long it drifts clear once the ship
 * has gone up (about the wreck watch), and how fast that drift dies away.
 */
const POD_EJECT_SPEED = 90;
const POD_DRIFT_SECONDS = 1;
const POD_DRIFT_EASE = 2;
/** How long a piece waits at a bay's mouth before the clog is said over the ship. */
const CLOG_NOTE_SECONDS = 0.5;
/** The shortest flight to the yard, so there's always a ride to watch. */
/** Within this of the dock, the pod is in. */
const POD_DOCK_RADIUS = 40;
/** How much of the speed it could still brake from the pod flies at: a margin for the dock moving. */
const POD_BRAKE_SHARE = 0.85;
/** A lost lane hauler's wait while its pod is still on the way: never on the clock. */
const POD_PENDING = Number.MAX_SAFE_INTEGER;


/** How many cells a module takes on a grid. */
function cellCount(module: Module): number {
  const { w, h } = footprint({ module, turned: false });
  return w * h;
}
