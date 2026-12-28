import { computerBudget, fitPrograms, hasSubtype, hullMaxReach, type MountId } from "./fitting";
import { pilotGun } from "./guns";
import { Drive, SETTLED_SHARE } from "./drive";
import { DRONE_BUY_ORDER, isProgram, type PartId, type ShipModel, type Want } from "./parts";
import { pickOf } from "./programs";
import { planRoute, travelTime, type Route, type Vec } from "./route";
import { routeRound, type NavObstacle } from "./nav";
import { crossesUncharted, uncharted } from "./uncharted";
import {
  type Base,
  bodyAt,
  type Block,
  type Body,
  type Deposit,
  type FrameBody,
  type Project,
  ringOf,
  zoneOf,
  HAND_OVER_REACH,
  isBlock,
  type MiningField,
  type Ore,
  type Poi,
  type Rock,
  padOf,
  pullAt,
  SHIP_RADIUS,
  type SolidBody,
  type Ship,
  type Sim,
  STATION_HALF,
  stationHalves,
  stationOutline,
  TICK,
  type TradePlan,
  type TripRecord,
} from "./sim";
import { isOreItem } from "./items";
import { ACTIONS, compileRole, newMind, think, TRIGGERS, type Mind, type Vocabulary } from "./minds";

/** How many of its last mined loads a miner averages for what its mining earns. */
const MINING_LOADS = 4;

const ORE_SIGHT = 800;
const PASS_THROUGH_ORE_SPEED = 45;

/** Added to a field's cost when it's empty or feared, so it's only picked when every field is. */
const LAST_RESORT = 1e6;
/** A lane hauler bound for a landing site comes to its column's top within this (`docs/landing-plan.md`). */
const COLUMN_ARRIVAL_SLACK = 200;
/** How far either side of a landing site's column a hauler still counts as on it, and flies down it. */
const COLUMN_WIDTH = 1000;
/** The share of what it can brake with against the pull that a descent counts on: the rest is margin. */
const LANDING_MARGIN = 0.5;
/** How fast a descending hauler closes on its column's line, per unit off it, and at most. */
const LANDING_SIDE_GAIN = 0.3;
const LANDING_SIDE_SPEED = 60;
/** Upright flight: how hard a speed error is corrected (per second), and how far off the nose may be before it fires. */
const UPRIGHT_GAIN = 1.5;
const UPRIGHT_ANGLE = 0.3;
/** Flying to a field, it stops this share of the field's radius in from the middle: well inside. */
const FIELD_ARRIVAL_SHARE = 0.7;
/** A brake's drift correction runs until the drift is under this, units/s. */
const DRIFT_SETTLED = 0.5;

function minus(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: a.x - b.x, y: a.y - b.y };
}

/** How close the straight line from `a` to `b` comes to a point. */
function passesWithin(a: { x: number; y: number }, b: { x: number; y: number }, point: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq));
  return Math.hypot(a.x + dx * t - point.x, a.y + dy * t - point.y);
}
const FIRING_DISTANCE = 300;
const TOO_CLOSE_DISTANCE = 70;
const BACK_OFF_SPEED = 50;
const SETTLE_SPEED = 30;
/** While shooting, it brakes only if this many seconds of coasting would reach the rock. */
const COLLISION_WARNING_SECONDS = 5;
/** How much speed error to accept before turning to correct it, while traveling. */
const TRAVEL_TOLERANCE = 25;
/** The same, close to the target, where the aim has to be better. */
const NEAR_TOLERANCE = 10;
const NEAR_DISTANCE = 250;
/** Coasts instead of burning for speed as long as it keeps this share of the planned speed. */
const COAST_SHARE = 0.6;
const RETARGET_SECONDS = 0.5;
const GIVE_UP_SECONDS = 30;
const AVOID_LOOK_AHEAD = 500;
const AVOID_MARGIN = 30;
const DOCK_ARRIVAL_SLACK = 100;
/** How short of its way in's approach, or its spot in line, a docking ship stops: inside the beam's catch, near enough to start by hand. */
const APPROACH_SLACK = 15;
/** A hand flight in or out reaches each corner this near, and turns for the next. */
const HAND_CORNER = 8;
/** How hard a hand flight corrects its speed and how it slows for a corner, each a second. */
const HAND_GAIN = 4;
const HAND_SLOWING = 0.7;
/** Seconds before a ship that went in to shop and found nothing to buy goes in for it again. */
const SHOP_AGAIN = 180;
/** Seconds a ship that went in to shop gives it on its pad. */
const SHOP_SECONDS = 4;
/** How many times over its purse must hold a docking fee before a fighter or a lane hauler pays it: the rules' default too (`src/minds.json`). */
const FEE_TIMES = 20;
/** The half width of the clear way in a trip to a station's own side looks for, at most: the approach off a mouth is nearer the hull than a big ship's reach. */
const WAY_IN_WIDTH = 80;
/** A trip to within this of a station's outer ring is one to that station: it goes straight in once the way is clear. */
const STATION_NEAR = 200;
/** Below this it heads home early, as long as it can pay for the repair when it gets there. */
export const LOW_HULL = 30;

/**
 * The role a `DronePilot` plays by how it's set up (`src/minds.json`): traffic buys upgrades and
 * flees, the player's drones (wingmen) buy upgrades and don't, test drones buy parts then more
 * drones, and the title screen's demo ship buys nothing.
 */
export function roleFor(buys: "drones" | "upgrades" | "nothing", flees: boolean): string {
  if (buys === "nothing") return "demo";
  if (buys === "drones") return "testDrone";
  return flees ? "traffic" : "wingman";
}
/** How close to a deposit it aims for. Trading starts as soon as it's in reach. */
const DEPOSIT_ARRIVAL = 60;
/** Within this distance and under this speed, a click order stops flying and starts stopping. */
const ARRIVE_DISTANCE = 40;
const ARRIVE_SPEED = 20;
/** Under this speed it counts as stopped. */
const STOPPED_SPEED = 6;
/** The last gentle stretch of a move that ends at rest: how fast, how quickly it changes, and how close counts. */
const EASE_SPEED = 12;
const EASE_ACCELERATION = 40;
const EASE_RATE = 2;
/** Without side thrusters braking means turning the nose around first: it eases this many flips' time out. */
const EASE_FLIPS = 1;
/** How close counts as on the spot for a ship that has to turn to brake. */
const LANDING_TURNING = 2;
/** How far off its spot a hull that had to brake onto it may call itself landed: it can't hover. */
const BRAKE_MISS = 8;
/** A trim burns along the nose once it points this close to the need, and leaves the rest for the next. */
const TRIM_ANGLE = 0.2;
/** It never eases slower than this, so the last stretch doesn't drag on. */
const EASE_FLOOR = 0.6;
const SETTLED_DISTANCE = 0.5;
/** Settling ends once the speed left to fix is below this: a fraction of a unit a minute. */
const REST_SPEED = 0.002;
/** Slow enough over the spot to count as there. */
const LANDING_SPEED = 1;
const FACING_ANGLE = 0.05;
const FACING_SPIN = 0.1;
/** Gives up on a click order that gets no closer for this long, such as a spot inside a rock. */
const CLICK_STUCK_SECONDS = 30;
/** Closer than this counts as progress on a click order. */
const CLICK_PROGRESS = 10;
/** How long after the last flight key an order takes back over. */
const HANDS_OFF_SECONDS = 1;
/** Under this speed there's no braking burn to get ready for. */
const COAST_TURN_SPEED = 10;
/** How long after its last sight of a pirate a sheltering ship goes back out. */
const FLEE_CALM_SECONDS = 15;

interface Mover {
  x: number;
  y: number;
  px: number;
  py: number;
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Where a spot held in a POI's own axes is now, and was a tick ago. */
function poiSpot(poi: Poi, x: number, y: number): Mover {
  const at = (cx: number, cy: number, rotation: number) => ({
    x: cx + x * Math.cos(rotation) - y * Math.sin(rotation),
    y: cy + x * Math.sin(rotation) + y * Math.cos(rotation),
  });
  const now = at(poi.x, poi.y, poi.rotation);
  const before = at(poi.px, poi.py, poi.prevRotation);
  return { x: now.x, y: now.y, px: before.x, py: before.y };
}

/** A world position in a POI's own axes, so it turns with the POI. */
function toPoiAxes(poi: Poi, x: number, y: number): { x: number; y: number } {
  const dx = x - poi.x;
  const dy = y - poi.y;
  const cos = Math.cos(poi.rotation);
  const sin = Math.sin(poi.rotation);
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

/** Whether a spot is where a station is come to from outside: in its dock zone, or off its mouth, its berths or in its service ring. */
function aimsAtDock(sim: Sim, station: Poi, target: { x: number; y: number }): boolean {
  const zone = zoneOf(station);
  const local = toPoiAxes(station, target.x, target.y);
  if (zone && Math.hypot(local.x - zone.x, local.y - zone.y) <= zone.size) return true;
  const ring = ringOf(station);
  if (ring && Math.hypot(local.x - ring.x, local.y - ring.y) <= ring.size) return true;
  const at = sim.approachPoint(false, station);
  return !zone && Math.hypot(target.x - at.x, target.y - at.y) <= ARRIVE_DISTANCE;
}

/** Whether a trip is to this station's refinery pad: the spot beside it, away from the dock. */
function aimsAtPad(station: Poi, target: { x: number; y: number }): boolean {
  const local = toPoiAxes(station, target.x, target.y);
  const pad = padOf(station, "refinery pad");
  if (!pad) return false;
  return Math.abs(local.x - pad.x) <= STATION_HALF && Math.abs(local.y - pad.y) <= STATION_HALF;
}

/** The circle a ship keeps out of round a station: the plain square's corners, or as far as a bigger frame reaches. */
function stationCircle(station: Poi): number {
  return Math.max(Math.hypot(STATION_HALF, STATION_HALF), stationOutline((station as FrameBody).frame).reach);
}

/**
 * Whether a spot is out past a station's pad face, in the station's own axes. From there the
 * straight line to the pad can't touch the solid box, so the ring has nothing left to guard.
 */
function pastPadFace(station: Poi, x: number, y: number, radius = SHIP_RADIUS): boolean {
  return toPoiAxes(station, x, y).x <= -stationHalves((station as FrameBody).frame).x - radius;
}

/** How far a route's corners run, all told. */
function pathLength(path: Vec[]): number {
  let length = 0;
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return length;
}

/**
 * Whether a rock is between a ship and a spot it means to fly to: its centre is ahead of the ship
 * and short of the spot, and its face is on the line. Loose ore often sits inside the rock it was
 * broken from, which this counts too (`S-96`).
 */
function rockInTheWay(ship: { x: number; y: number }, rock: Rock, to: { x: number; y: number }): boolean {
  const dx = to.x - ship.x;
  const dy = to.y - ship.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return false;
  const along = ((rock.x - ship.x) * dx + (rock.y - ship.y) * dy) / length;
  if (along <= 0 || along >= length) return false;
  const across = Math.abs((rock.x - ship.x) * dy - (rock.y - ship.y) * dx) / length;
  return across < rock.radius + SHIP_RADIUS;
}

/** Seconds between checks of what a trip home would cost: a route is dear to plan, and the answer moves slowly. */
const FUEL_CHECK_SECONDS = 2;
/** How far short of a ship out of fuel a rescuer stops: well inside the transfer's reach. */
const RESCUE_SLACK = 40;

/**
 * Flying skills any automated pilot can use. It only reads what a pilot can see and
 * only sets the ship's controls, so it obeys the same physics and fit as any other ship.
 */
/** In micro asteroids an AI ship aims at this share of the safe speed (`docs/cloud-hazards-plan.md`). */
const GRIT_HOLD = 0.9;
/** And lets no more drift across its heading than this share of it build up: with the hold, about 0.93 of the safe speed at most. */
const GRIT_DRIFT = 0.25;

class ShipPilot {
  /**
   * How it turns a needed change of velocity into the controls, by the thrusters fitted
   * (`src/drive.ts`, `docs/drive-plan.md`).
   */
  readonly drive: Drive;
  /** A correction is under way: see `Drive.burning`. */
  protected get burning(): boolean {
    return this.drive.burning;
  }
  protected set burning(on: boolean) {
    this.drive.burning = on;
  }
  protected get thrusting(): boolean {
    return this.drive.thrusting;
  }
  protected set thrusting(on: boolean) {
    this.drive.thrusting = on;
  }
  /** A flight's brake is on: it follows the speed it can still stop from down to its target. */
  private onBrake = false;
  /** Braking, drift across the heading has grown enough to take out, and is being taken out. */
  private brakeDrift = false;
  /** The current correction doesn't need the nose, so the gun stays usable. */
  protected get correctingDirectly(): boolean {
    return this.drive.direct;
  }
  protected set correctingDirectly(on: boolean) {
    this.drive.direct = on;
  }
  /** What the last check of a trip home came to, and when the next one is due. */
  private fuelHome = 0;
  private fuelCheckAt = 0;

  /**
   * Set while it's far from the camera: it isn't flown, just a trip from one stop to the
   * next on the clock (see `Sim.recordTraffic` and `Sim.recordFighters`). Its decisions at
   * each stop are still its own.
   */
  record: TripRecord | null = null;
  /**
   * The ship out of fuel it's flying to, to hold alongside while the transfer fills it (fuel step
   * 4). Set and cleared by `Sim.runDry`; only wingmen, traffic and lane haulers ever get one.
   */
  rescuing: Ship | null = null;

  constructor(readonly ship: Ship) {
    this.drive = new Drive(ship);
  }

  /** Flies to the ship it's rescuing and matches its drift, alongside, for the transfer to do the rest. */
  protected flyRescue(sim: Sim): void {
    const target = this.rescuing;
    if (!target) return;
    this.flyTo(sim, target, RESCUE_SLACK, 0, target);
  }

  /** Whether another ship is in range with no rock in the way, whichever way the nose points. */
  protected inView(sim: Sim, other: Ship): boolean {
    const { ship } = this;
    if (Math.hypot(other.x - ship.x, other.y - ship.y) > sim.tuning.visionRange) return false;
    return sim.clearSight(ship.x, ship.y, other.x, other.y);
  }

  /** Gets within range, settles, then aims ahead of the rock and fires. Says which it's doing. */
  protected attack(sim: Sim, rock: Rock): "to rock" | "shooting" {
    const { ship } = this;
    const { tuning } = sim;
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const distance = Math.hypot(dx, dy);
    const clearance = distance - rock.radius;
    // A ship whose longest reach is a beam's stands in closer, within that reach (`docs/laser-plan.md`, step 3).
    const gun = pilotGun(tuning, ship);
    const standOff = gun.beam ? Math.min(FIRING_DISTANCE, gun.reach * 0.6) : FIRING_DISTANCE;
    const startsAt = gun.beam ? Math.min(150, gun.reach * 0.3) : 150;

    if (clearance > standOff + startsAt) {
      this.flyTo(sim, rock, rock.radius + standOff, 0, rock);
      return "to rock";
    }

    const { vx, vy } = this.relativeVelocity(rock);
    // A beam hits where it points: no flight time to lead.
    const flightTime = distance / gun.speed;
    const aim = Math.atan2(dy - vy * flightTime, dx - vx * flightTime);
    const closing = (vx * dx + vy * dy) / distance;
    // A turret does the aiming, so the nose is free.
    const turret = hasSubtype(ship, "turret");
    const nose = turret ? null : aim;
    if (turret) {
      ship.aim = { x: ship.x + Math.cos(aim) * distance, y: ship.y + Math.sin(aim) * distance };
    }
    if (clearance < TOO_CLOSE_DISTANCE) {
      this.steer(
        sim,
        (-dx / distance) * BACK_OFF_SPEED - vx,
        (-dy / distance) * BACK_OFF_SPEED - vy,
        SETTLE_SPEED,
        nose,
      );
    } else if (closing * COLLISION_WARNING_SECONDS > clearance - TOO_CLOSE_DISTANCE) {
      this.brake(sim, -vx, -vy, SETTLE_SPEED, nose);
    } else {
      // Coasting past is fine. The gun leads the rock.
      this.steer(sim, 0, 0, SETTLE_SPEED, nose);
    }

    // A turret does the aiming, so the nose is free; the gun reads the turret's own line.
    const off = turret ? sim.turretOff(ship, aim - ship.angle) : Math.abs(wrapAngle(aim - ship.angle));
    const spread = Math.atan2(rock.radius * 0.7, distance);
    const aimed = off < spread;
    const range = gun.reach;
    // A beam's reach is measured to the rock's surface: it bites the moment it touches.
    const inRange = (gun.beam ? clearance : distance) < range * 0.9;
    const steady = turret || !this.burning || this.correctingDirectly;
    // Never through another ship: one on the line out to the rock's far side holds the gun
    // (`docs/wanted-plan.md`, step 3). A turret reads its own line.
    const clear =
      !tuning.holdFireForShips ||
      sim.lineOfFireClear(ship, turret ? aim : ship.angle, Math.min(distance + rock.radius, range));
    ship.controls.fire = aimed && inRange && steady && clear;
    return "shooting";
  }

  /** Stays put relative to a moving point. */
  protected hold(sim: Sim, now: { x: number; y: number }, before: { x: number; y: number }): void {
    const { vx, vy } = this.relativeVelocity({ x: now.x, y: now.y, px: before.x, py: before.y });
    this.brake(sim, -vx, -vy, NEAR_TOLERANCE, null);
  }

  /**
   * Docks at a station, as its hull does there (`docs/docking-plan.md`, step 4): to its way in, or its
   * spot in line, then it's the station's and `flyDock`'s; or into the dock zone of a place that has
   * only that. Asked every tick for as long as it wants the dock, docked or not. Answers whether it is.
   */
  protected dockAt(sim: Sim, station: Poi): boolean {
    const { ship } = this;
    ship.dockFor = sim.baseOf(station)?.id ?? null;
    if (sim.dockedAt(ship) === station) {
      this.hold(sim, sim.dockPoint(false, station, ship), sim.dockPoint(true, station, ship));
      return true;
    }
    this.travel(sim, sim.dockAim(ship, station), sim.dockKind(ship, station) === null ? DOCK_ARRIVAL_SLACK : APPROACH_SLACK, 0, null);
    return false;
  }

  /**
   * Whether it's where a station serves it: in its service ring, or docked. Ore goes in only through
   * the ring where there is one; everything else the ring does, a pad does too.
   */
  protected servedAt(sim: Sim, station: Poi, ore: boolean): boolean {
    const { ship } = this;
    if (sim.ringBase(ship)?.body === station) return true;
    return sim.dockedAt(ship) === station && (!ore || ringOf(station) === null || ship.dock?.stage === "stay");
  }

  /**
   * Goes for a station's service: to its service ring where it has one, without docking, else to its
   * dock. Docked there already, it stays, unless it has ore for the ring. Answers whether it's served.
   */
  protected serveAt(sim: Sim, station: Poi, ore: boolean): boolean {
    const { ship } = this;
    const ring = ringOf(station);
    const served = this.servedAt(sim, station, ore);
    if (!ring || (served && sim.dockedAt(ship) === station)) return this.dockAt(sim, station);
    const at = poiSpot(station, ring.x, ring.y);
    if (served) this.hold(sim, at, { x: at.px, y: at.py });
    else this.travel(sim, at, ring.size / 2, 0, null);
    return served;
  }

  /** What its docking leaves to its pilot now, for a ship that could also fly it by hand: the beam in, the launch out, or nothing. */
  dockChoice(sim: Sim): "beam" | "launch" | null {
    const { dock } = this.ship;
    if (!dock || dock.choice || dock.out || dock.index < 0 || !sim.canDockByHand(this.ship)) return null;
    if (dock.stage === "claimed") return "beam";
    return dock.stage === "clamped" && dock.leaving && dock.kind === "pad" ? "launch" : null;
  }

  /** Pays for the beam in or the launch out when its purse holds the fee well over, as the rules' default does for traffic. */
  protected payWhenRich(sim: Sim): void {
    const choice = this.dockChoice(sim);
    const fee = choice === "beam" ? sim.tuning.autoDockFee : sim.tuning.launchFee;
    if (choice && sim.purseOver(this.ship, fee, FEE_TIMES)) this.ship.dock!.choice = "auto";
  }

  /**
   * On the station's beam it has nothing to do. By hand (`Sim.flyByHand`) it steers along its route
   * through the rooms, or onto its berth, slowly and from corner to corner, with its reverse and
   * strafe thrusters, its nose along the way it goes or along the berth.
   */
  flyDock(sim: Sim): void {
    const { ship } = this;
    const { controls } = ship;
    Object.assign(controls, { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false });
    ship.aim = null;
    const dock = ship.dock;
    const hand = dock?.hand;
    const station = hand && sim.dockBase(ship)?.body;
    if (!dock || !hand || !station) return;
    const last = hand.route.length - 1;
    let spot = hand.route[Math.min(hand.leg, last)];
    let at = poiSpot(station, spot.x, spot.y);
    if (hand.leg <= last && Math.hypot(at.x - ship.x, at.y - ship.y) < HAND_CORNER && (hand.leg < last || dock.out)) {
      hand.leg++;
      if (hand.leg > last) return;
      spot = hand.route[hand.leg];
      at = poiSpot(station, spot.x, spot.y);
    }
    const dx = at.x - ship.x;
    const dy = at.y - ship.y;
    const distance = Math.hypot(dx, dy);
    const { vx, vy } = this.relativeVelocity(at);
    const speed = Math.min(sim.tuning.handDockSpeed, distance * HAND_SLOWING);
    const needX = (distance > 0 ? (dx / distance) * speed : 0) - vx;
    const needY = (distance > 0 ? (dy / distance) * speed : 0) - vy;
    // Beside its berth it lies along it; in the rooms it looks where it's going, until it's there.
    const berth = dock.kind === "berth" ? sim.berthHeading(ship) : null;
    this.turnTo(sim, berth ?? (distance > 2 * HAND_CORNER ? Math.atan2(dy, dx) : ship.angle));
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const forward = (needX * cos + needY * sin) * HAND_GAIN;
    const side = (-needX * sin + needY * cos) * HAND_GAIN;
    const push = (role: Parameters<Drive["pushOf"]>[1]) => Math.max(1e-6, this.drive.pushOf(sim, role));
    const share = (want: number, full: number) => Math.max(-1, Math.min(1, want / full));
    controls.thrust = share(forward, push(forward >= 0 ? "thrusterMain" : "thrusterReverse"));
    controls.strafe = share(side, push(side >= 0 ? "thrusterStrafeRight" : "thrusterStrafeLeft"));
  }

  /** Comes to a stop: with retro when the thrusters cover every direction, or by hand. */
  protected brake(
    sim: Sim,
    needX: number,
    needY: number,
    tolerance: number,
    hold: number | null,
  ): void {
    const { parts } = this.ship;
    if (parts.has("retro") && hasSubtype(this.ship, "reverse") && hasSubtype(this.ship, "strafe")) {
      this.ship.controls.retro = true;
      this.burning = false;
      this.thrusting = false;
      this.correctingDirectly = true;
      if (hold !== null) this.turnTo(sim, hold);
      return;
    }
    this.steer(sim, needX, needY, tolerance, hold);
  }

  /**
   * Heads for a target, arriving `slack` short of it, at `arrivalSpeed` or nearly
   * stopped. Burns to turn, coasts between burns, and allows time to flip for braking.
   */
  protected flyTo(
    sim: Sim,
    target: Mover,
    slack: number,
    arrivalSpeed: number,
    exclude: object | null,
  ): void {
    const { ship } = this;
    // A load in the clamp is the front of the pair: it's the load that arrives, and is stopped.
    const distance = Math.max(0, Math.hypot(target.x - ship.x, target.y - ship.y) - slack - this.loadReach());
    const { vx, vy } = this.relativeVelocity(target);
    const heading = this.routeAround(sim, target, exclude);
    // Tow control: the speed the pair can still be stopped at, short of what's ahead of it.
    const tow = this.towLimit(sim, heading, target);
    // The speed it can still stop from, the way that's quicker as it flies: nose first, or tail
    // first with its nose already round to brake (`Drive.stoppingSpeed`).
    const stopping = this.stoppingSpeed(sim, distance, heading);
    // In micro asteroids it knows the place and holds to the safe speed, unless it's chasing
    // (`docs/cloud-hazards-plan.md`, step 1).
    // It aims a little under, and lets less drift across build up, so along and across together
    // stay under it too.
    const inGrit = sim.clouds.length > 0 && this.knowsGrit() && sim.cloudsOn(ship).grit > 0;
    const grit = inGrit ? sim.tuning.gritSpeed * GRIT_HOLD : Infinity;
    const limit = Math.min(this.speedLimitHere(sim), stopping, tow ?? Infinity, grit);
    const speed = Math.min(grit, Math.max(limit, tow === null ? arrivalSpeed : Math.min(arrivalSpeed, tow)));

    // Split the motion into along the heading and across it. Being a bit slow is fine.
    const along = vx * heading.x + vy * heading.y;
    const acrossX = vx - along * heading.x;
    const acrossY = vy - along * heading.y;
    // Never more than half the speed it means to fly at: a slow last stretch, where the speed it
    // can still stop from is a few units a second, would otherwise never count as worth a burn.
    const tolerance = Math.min(distance < NEAR_DISTANCE ? NEAR_TOLERANCE : TRAVEL_TOLERANCE, Math.max(1, speed / 2), inGrit ? Math.max(1, sim.tuning.gritSpeed * GRIT_DRIFT) : Infinity);
    // The trip's brake: what it can still stop from is what holds it back, and it's up against
    // that. It brakes the way that sum was worked out for, and follows the speed down as it falls:
    // `fall` is what it'll come to by next tick, so the burn is one steady push, not bursts.
    // Once on, the brake holds until the trip's cap stops binding or the ship is well under it:
    // the cap rises once the nose is round (the push it brakes with then faces the motion), and the
    // brake mustn't let go for that.
    const tripBrake = along > 0 && speed === stopping;
    const fall = tripBrake ? Math.max(0, stopping - this.stoppingSpeed(sim, Math.max(0, distance - along * TICK), heading)) : 0;
    if (!tripBrake || along < speed * this.coastShare(sim)) this.onBrake = false;
    else if (along > speed - 2 * fall) this.onBrake = true;
    const braking = this.onBrake;
    const coasting = !braking && along <= speed && along >= speed * this.coastShare(sim);
    const change = braking ? Math.min(0, speed - fall - along) : coasting ? 0 : speed - along;
    // A drawn facing holds the nose between burns, so the brake can't keep it on its own line then.
    const facing = this.drawnFacing();
    const brake = braking && facing === null ? this.drive.brakeWay(sim, along, heading) : null;
    // While braking, drift across the heading is left until it's worth a correction of its own,
    // then taken out in one go: the brake's own need is a sliver a tick, and a hair of drift beside
    // it would swing it about.
    const drift = Math.hypot(acrossX, acrossY);
    if (drift > tolerance * SETTLED_SHARE) this.brakeDrift = true;
    else if (drift < DRIFT_SETTLED) this.brakeDrift = false;
    const across = !braking || this.brakeDrift ? 1 : 0;
    this.drive.steer(
      sim,
      heading.x * change - acrossX * across,
      heading.y * change - acrossY * across,
      tolerance,
      this.flightNose(sim, heading),
      // Braking, the nose keeps coming round to the brake between burns.
      facing ?? (brake ? this.drive.noseFor(sim, brake, -heading.x, -heading.y) : this.coastNose(sim, vx, vy)),
      brake,
    );
  }

  /**
   * Like `flyTo`, but the long way round any body whose pull lies across the straight line:
   * it steers for the next corner of a path round it without slowing, then goes on as usual.
   */
  protected travel(sim: Sim, target: Mover, slack: number, arrivalSpeed: number, exclude: object | null): void {
    const { ship } = this;
    // Round a body with room for the load, when there's a load and Tow control to keep it safe, and
    // round any place it goes round on the way (`docs/navigation-plan.md`).
    const corner = sim.cornerToward(ship.x, ship.y, target.x, target.y, this.loadReach(), this.avoiding(sim, target), true, this.plansCharted());
    if (!corner) {
      this.flyTo(sim, target, slack, arrivalSpeed, exclude);
      return;
    }
    const still = { x: corner.x, y: corner.y, px: corner.x, py: corner.y };
    this.flyTo(sim, still, 0, this.speedLimitHere(sim), null);
  }

  /**
   * The places this pilot goes round on the way to `destination` (`docs/navigation-plan.md`): every
   * one set to round or keep out, less the one holding where it's going. Every AI ship goes round;
   * the player's own pilot doesn't, until Autopilot II.
   */
  protected avoiding(sim: Sim, destination: { x: number; y: number }): readonly NavObstacle[] {
    return sim.navObstaclesFor(destination);
  }

  /**
   * Whether this pilot plans only round what the player has charted (`docs/uncharted-plan.md`). AI
   * ships live here and know the system; the player's own pilot knows only the chart.
   */
  protected plansCharted(): boolean {
    return false;
  }

  /**
   * As `flyTo`, but round any place it goes round on the way, for a pilot whose trips don't go round
   * bodies (a fighter's round): bodies stay as they were for it, and only places bend its way.
   */
  protected flyRound(sim: Sim, target: Mover, slack: number, arrivalSpeed: number, exclude: object | null): void {
    const { ship } = this;
    const avoid = this.avoiding(sim, target);
    const corner = avoid.length > 0 ? sim.cornerToward(ship.x, ship.y, target.x, target.y, 0, avoid, false, this.plansCharted()) : null;
    if (!corner) {
      this.flyTo(sim, target, slack, arrivalSpeed, exclude);
      return;
    }
    this.flyTo(sim, { x: corner.x, y: corner.y, px: corner.x, py: corner.y }, 0, Math.max(arrivalSpeed, this.speedLimitHere(sim)), null);
  }

  /**
   * A trip by the route planner from one moving spot to another, round the body in the way
   * nearest the start; with none in the way, in the frame of the body its target moves slowest
   * against. The route is in that body's own frame, where it stands still, however
   * it moves along its orbit: `centre` is where the body is now, and `world` is the route's
   * corners and aim back in the world, each where the body is when the ship gets there.
   */
  plan(sim: Sim, start: (t: number) => Vec, end: (t: number) => Vec): { route: Route; centre: Vec; world: { path: Vec[]; aim: Vec } } {
    const { ship } = this;
    const flight = { accel: sim.tuning.thrust * sim.shipResponse(ship), cruise: this.cruiseSpeed(sim) };
    const from = start(sim.now);
    const to = end(sim.now);
    // Round the body nearest the station of those across the way, in that body's frame.
    let centre = { x: 0, y: 0 };
    let at = (_t: number): Vec => centre;
    let radius = 0;
    let nearest = Infinity;
    for (const body of sim.bodies) {
      const circle = sim.keepOutAt(body);
      const distance = Math.hypot(circle.x - from.x, circle.y - from.y);
      if (distance < nearest && passesWithin(from, to, circle) < circle.radius) {
        nearest = distance;
        centre = circle;
        radius = circle.radius;
        at = (t) => sim.keepOutAt(body, t);
      }
    }
    // With none in the way, the frame its target moves slowest in: a place on a planet's orbit is
    // chased in the planet's frame, not the star's, where the planet can outrun a slow ship (Q-107).
    if (radius === 0) {
      const h = 0.5;
      const before = end(sim.now - h);
      const after = end(sim.now + h);
      const moving = { x: (after.x - before.x) / (2 * h), y: (after.y - before.y) / (2 * h) };
      let slowest = Math.hypot(moving.x, moving.y);
      for (const body of sim.bodies) {
        const now = sim.keepOutAt(body);
        const later = sim.keepOutAt(body, sim.now + h);
        const earlier = sim.keepOutAt(body, sim.now - h);
        const speed = Math.hypot(moving.x - (later.x - earlier.x) / (2 * h), moving.y - (later.y - earlier.y) / (2 * h));
        if (speed < slowest) {
          slowest = speed;
          centre = now;
          at = (t) => sim.keepOutAt(body, t);
        }
      }
    }
    const route = planRoute(
      (t) => minus(start(t), at(t)),
      (t) => minus(end(t), at(t)),
      sim.now,
      radius,
      flight,
    );
    // The way points are reached part-way through the trip, by how far along the path they are.
    const total = route.path.length;
    let done = 0;
    const path = route.path.points.map((point, i, points) => {
      if (i > 0) done += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y);
      const where = at(route.depart + (total > 0 ? done / total : 0) * (route.arrive - route.depart));
      return { x: point.x + where.x, y: point.y + where.y };
    });
    const arriving = at(route.arrive);
    const aim = { x: route.aim.x + arriving.x, y: route.aim.y + arriving.y };
    // Round the places it goes round, planned once as they stand now: a longer path takes longer
    // (`docs/navigation-plan.md`). Each leg round the body is bent in turn.
    const avoid = this.avoiding(sim, aim);
    if (avoid.length > 0) {
      const clearance = Math.max(0, sim.tuning.navClearance);
      const round: Vec[] = [path[0]];
      for (let i = 1; i < path.length; i++) round.push(...routeRound(avoid, path[i - 1], path[i], clearance).slice(1));
      const before = pathLength(path);
      const after = pathLength(round);
      if (after > before + 1e-6) {
        const longer = { ...route, arrive: route.arrive + travelTime(route.path.length + after - before, flight) - travelTime(route.path.length, flight) };
        return { route: longer, centre, world: { path: round, aim } };
      }
    }
    return { route, centre, world: { path, aim } };
  }

  /**
   * Whether it holds to the safe speed in micro asteroids: an AI ship knows the place. One that's
   * chasing doesn't, and pays for it (`docs/cloud-hazards-plan.md`, step 1).
   */
  protected knowsGrit(): boolean {
    return true;
  }

  /** The speed it flies at between places: what its own thrust reaches in its cruise burn. */
  protected cruiseSpeed(sim: Sim): number {
    return sim.cruiseSpeed(this.ship);
  }

  /**
   * Where the nose holds for the work in hand, or null if the drive owns it. Work is a gun aiming
   * or a tractor cone on its catch: it keeps the nose only while its target is in its reach, and
   * the drive flies the approach and the run away (`docs/drive-plan.md`, step 2).
   */
  protected flightNose(_sim: Sim, _heading: { x: number; y: number }): number | null {
    return null;
  }

  /**
   * Fuel it would burn getting home from where it is: the route planner's path there, at its
   * hull's burn for each 1000 units.
   */
  burnHome(sim: Sim): number {
    const home = sim.homeOf(this.ship);
    return this.burnTo(sim, home.x, home.y);
  }

  /** Fuel it would burn getting from where it is to a spot: the route planner's path, at its hull's burn per 1000. */
  burnTo(sim: Sim, x: number, y: number): number {
    const { ship } = this;
    return this.burnBetween(sim, { x: ship.x, y: ship.y }, { x, y });
  }

  /** The fuel its route from one place to another would burn, by the same estimate as `burnTo`. */
  burnBetween(sim: Sim, from: Vec, to: Vec): number {
    const { world } = this.plan(sim, () => from, () => to);
    return (pathLength(world.path) / 1000) * sim.fuelPerLength(this.ship);
  }

  /**
   * Low on fuel: less left than `fuelReturn` trips home would take. The estimate is made every
   * couple of seconds, since it means a route and it hardly changes that fast.
   */
  fuelLow(sim: Sim): boolean {
    if (!sim.tuning.fuel) return false;
    return this.ship.fuel < this.homeNeed(sim);
  }

  /** The fuel it wants aboard: its trip home × `fuelReturn`, by an estimate made every couple of seconds. */
  homeNeed(sim: Sim): number {
    if (sim.now >= this.fuelCheckAt) {
      this.fuelCheckAt = sim.now + FUEL_CHECK_SECONDS;
      this.fuelHome = this.burnHome(sim);
    }
    return this.fuelHome * sim.tuning.fuelReturn;
  }

  /** A facing the player drew, which the nose holds between burns, or null. */
  protected drawnFacing(): number | null {
    return null;
  }

  /** Where the nose goes while coasting, or null to leave it. */
  protected coastNose(_sim: Sim, _vx: number, _vy: number): number | null {
    return null;
  }

  /**
   * Tow control: how far past the ship's centre the load in its clamp reaches, or 0 when it holds
   * nothing or the program isn't loaded. What the routing gives room for, and the front of the
   * pair for the speed cap.
   */
  protected loadReach(): number {
    const { ship } = this;
    const { tow } = ship;
    if (!tow || !ship.parts.has("towControl")) return 0;
    return Math.hypot(tow.x - ship.x, tow.y - ship.y) + tow.radius;
  }

  /**
   * Tow control's cap: the fastest the pair may fly along `heading` and still be stopped short of
   * whatever lies ahead. Worked out from both circles of the pair, the ship and the load, since
   * the load is what touches first. Null with nothing held, or without the program loaded.
   */
  protected towLimit(sim: Sim, heading: { x: number; y: number }, toward: { x: number; y: number }): number | null {
    const { ship } = this;
    const { tow } = ship;
    if (!tow || !ship.parts.has("towControl")) return null;
    let room = Infinity;
    /** The room left before something round, seen from one circle of the pair. */
    const roomTo = (x: number, y: number, radius: number, cx: number, cy: number, cr: number) => {
      const dx = x - cx;
      const dy = y - cy;
      const along = dx * heading.x + dy * heading.y;
      if (along <= 0) return;
      // Already touching it: there's nothing left to stop before, and capping there would pin
      // the pair against it. Clearing that is the routing's job.
      if (Math.hypot(dx, dy) <= radius + cr) return;
      if (Math.abs(dx * heading.y - dy * heading.x) >= radius + cr) return;
      room = Math.min(room, along - radius - cr);
    };
    const consider = (x: number, y: number, radius: number) => {
      roomTo(x, y, radius, ship.x, ship.y, SHIP_RADIUS);
      roomTo(x, y, radius, tow.x, tow.y, tow.radius);
    };
    for (const rock of sim.rocks) {
      if (rock === tow || rock.held) continue;
      consider(rock.x, rock.y, rock.radius);
    }
    for (const other of sim.ships) {
      if (other === ship || other.hull <= 0) continue;
      consider(other.x, other.y, SHIP_RADIUS);
    }
    for (const station of sim.docks) {
      // A trip to a station's own pad is the routing's to keep clear of that station: the pad is
      // inside its ring, so a cap for the station itself would stop the pair short of it for good.
      if (aimsAtPad(station, toward)) continue;
      consider(station.x, station.y, stationCircle(station));
    }
    for (const body of sim.bodies) {
      const circle = sim.keepOutAt(body);
      consider(circle.x, circle.y, circle.radius);
    }
    // Nothing in the way for as far as it can see: only the way to its own target sets the pace.
    return room === Infinity ? null : this.stoppingSpeed(sim, room);
  }

  /** Slower inside the field and when coming up on it, so an impact is only a dent. */
  protected speedLimitHere(sim: Sim): number {
    const { ship } = this;
    const { tuning } = sim;
    const field = sim.extraFields.length > 0 ? sim.miningFieldAt(ship.x, ship.y) : sim.miningFields()[0];
    const outside = Math.hypot(ship.x - field.poi.x, ship.y - field.poi.y) - field.radius;
    const nearField = tuning.droneFieldSpeed + this.stoppingSpeed(sim, Math.max(0, outside));
    return Math.min(this.cruiseSpeed(sim), nearField);
  }

  /**
   * How much of its speed limit a flight holds to: it stops burning once it's this close, and
   * coasts on to its target. Below 1, so it doesn't hunt for the last of the speed.
   */
  protected coastShare(_sim: Sim): number {
    return COAST_SHARE;
  }

  /** How long it takes to turn the nose right round, at the turn thrusters' real push. */
  protected flipSeconds(sim: Sim): number {
    return this.drive.flipSeconds(sim);
  }

  /** How long a turn through one angle takes, on the same reckoning. */
  protected turnTime(sim: Sim, angle: number): number {
    return this.drive.turnTime(sim, angle);
  }

  /** The fastest speed from which the ship can still stop within a distance: see `Drive.stoppingSpeed`. */
  protected stoppingSpeed(sim: Sim, distance: number, toward?: { x: number; y: number }): number {
    return this.drive.stoppingSpeed(sim, distance, toward);
  }

  /** How far it takes to stop from a speed: the inverse of `stoppingSpeed`. */
  protected stoppingDistance(sim: Sim, speed: number): number {
    return this.drive.stoppingDistance(sim, speed);
  }

  /**
   * Direction to fly: straight at the target, or past the first thing in the way. With
   * `rocks` off it only keeps clear of stations, which is all a plain click on a pad needs.
   */
  protected routeAround(sim: Sim, target: Mover, exclude: object | null, rocks = true): { x: number; y: number } {
    const { ship } = this;
    const toX = target.x - ship.x;
    const toY = target.y - ship.y;
    const distance = Math.hypot(toX, toY) || 1;
    const dirX = toX / distance;
    const dirY = toY / distance;

    // It looks ahead as far as it would take to stop from the speed it is at, and never less
    // than the old fixed reach: a slow flight sees exactly what it saw before, and a fast
    // course meets a rock with time to turn its nose round and brake.
    const { vx, vy } = this.relativeVelocity(target);
    const lookAhead = Math.max(AVOID_LOOK_AHEAD, this.stoppingDistance(sim, Math.hypot(vx, vy)));

    let along = Math.min(distance, lookAhead);
    let blockX = 0;
    let blockY = 0;
    let blockRadius = 0;
    const consider = (x: number, y: number, radius: number, range: number) => {
      const offX = x - ship.x;
      const offY = y - ship.y;
      const ahead = offX * dirX + offY * dirY;
      if (ahead <= 0 || ahead >= range) return;
      if (Math.abs(offX * dirY - offY * dirX) >= radius) return;
      along = ahead;
      range = ahead;
      blockX = x;
      blockY = y;
      blockRadius = radius;
    };

    // The station is big enough to plan around from further away.
    // Clears its corners, while the dock's center stays outside this radius. With a load out in
    // front, the ring has to clear that too.
    // Its own hull's reach, not a racer's: a big hull clears the corners by its own size.
    const size = hullMaxReach(ship.model) * SHIP_RADIUS;
    const front = Math.max(this.loadReach(), size);
    for (const station of sim.docks) {
      const stationRadius = stationCircle(station) + front + 30;
      // Coming in to a spot by the station itself, its ring stops guarding once the way there is
      // clear of its hull: holding the ship out on the ring then only keeps it off its dock. Other
      // stations keep their rings.
      const near = Math.hypot(target.x - station.x, target.y - station.y) < stationRadius + STATION_NEAR;
      if (near && sim.clearOfStation(station, ship, target, Math.min(size, WAY_IN_WIDTH))) continue;
      // A trip to the refinery pad has the same deal: past that face, the way in is clear.
      if (aimsAtPad(station, target) && pastPadFace(station, ship.x, ship.y, size)) continue;
      consider(station.x, station.y, stationRadius, Math.min(distance, Math.max(AVOID_LOOK_AHEAD * 3, lookAhead)));
    }
    for (const rock of sim.rocks) {
      if (!rocks || rock === exclude || rock === ship.tow) continue;
      consider(rock.x, rock.y, rock.radius + front + AVOID_MARGIN, along);
    }
    if (blockRadius === 0) return { x: dirX, y: dirY };

    const offX = blockX - ship.x;
    const offY = blockY - ship.y;
    const gap = Math.hypot(offX, offY) || 1;

    // The tangent past the obstacle, on the side the ship is already on. Inside the circle
    // there is no tangent point, so it takes the tangent where it stands, and that fades to
    // straight out nearer the middle, where out is the only way out. Either side of the edge
    // the heading is the tangent, so crossing it doesn't flip the nose: that flip is what
    // stalled a ship coming round a station to its dock from the far side.
    const side = offX * dirY - offY * dirX >= 0 ? 1 : -1;
    const center = Math.atan2(offY, offX);
    // How much of the tangent to take: none in the middle, all of it at the circle's edge.
    const out = Math.min(1, gap / blockRadius);
    const angle = center + side * Math.asin(Math.min(1, blockRadius / gap)) * out;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }

  /** Measured from real positions, so it includes all carrying by POIs. */
  protected relativeVelocity(target: Mover): { vx: number; vy: number } {
    const { ship } = this;
    return {
      vx: (ship.x - ship.px - (target.x - target.px)) / TICK,
      vy: (ship.y - ship.py - (target.y - target.py)) / TICK,
    };
  }

  /** Applies a needed velocity change by the fitted thrusters: see `Drive.steer`. */
  protected steer(
    sim: Sim,
    needX: number,
    needY: number,
    tolerance: number,
    hold: number | null,
    coast: number | null = null,
  ): void {
    this.drive.steer(sim, needX, needY, tolerance, hold, coast);
  }

  protected turnTo(sim: Sim, angle: number): void {
    this.drive.turnTo(sim, angle);
  }
}

/**
 * The Face target program's hands: turns the nose toward a spot with the turning thrusters the
 * ship owns, the way a click order's facing hold does, and never thrusts. Once the nose is there
 * and the spin is quiet it lets go, as the click pilot's own facing does.
 */
export class FacePilot extends ShipPilot {
  face(sim: Sim, angle: number): void {
    const { ship } = this;
    if (Math.abs(wrapAngle(angle - ship.angle)) < FACING_ANGLE && Math.abs(ship.spin) < FACING_SPIN) return;
    this.turnTo(sim, angle);
  }
}

/**
 * What traffic whose ore a station refused does instead (`docs/starter-system-plan.md`, step 6):
 * the next station that buys, a deposit, more mining, or a wait at home.
 */
export type TurnAway = "wait" | "deposit" | "mine" | "station";

/** A trip to the next station over this long, in seconds, puts traffic off it. */
const LONG_TRIP = 180;
/** Seconds between a waiting miner's looks at whether its home buys again. */
const REFUSED_RECHECK = 10;

/**
 * A wingman's goal fit: the hull, the part on each mount and the programs loaded, which it buys
 * toward by itself (`docs/wingman-fits-plan.md`). Wear, ammo, fuel and the hold aren't part of it.
 */
export interface GoalFit {
  model: ShipModel;
  fit: Partial<Record<MountId, PartId>>;
  programs: PartId[];
}

/** A goal set at a dock, waiting for the wingman's next dock: a fit, or null for Its own list. */
export interface GoalOrder {
  goal: GoalFit | null;
}

/** Flies a ship through the mining loop: shoot rocks, gather ore, haul it to the dock, and go back. */
export class DronePilot extends ShipPilot {
  /** What the drone is doing, in words for the display. */
  task = "starting";
  /** What it will buy with its earnings, in order. */
  /** What it buys, in order: programs by id and modules by sub-type (`Sim.definitionFor`). */
  wishlist: Want[] = DRONE_BUY_ORDER;
  /**
   * It turned tow ship: it buys Tow control and a clamp, then tows whole rocks home or carries
   * blocks out to a base's projects (`docs/clamp-tow-plan.md`, steps 3 and 4).
   */
  towShip = false;
  /** The rock it's after in a field, so two tow ships never pick the same one. */
  towRock: Rock | null = null;
  /** The base it's taking a whole rock to, while it has one in the clamp. */
  towBase: Base | null = null;
  /**
   * What it spends on: a test drone buys its list and then more drones, traffic and the
   * player's drones buy the upgrades they can use and keep a buffer, or nothing at all.
   */
  buys: "drones" | "upgrades" | "nothing" = "drones";
  /** Whether it runs for the station when it sees a pirate. */
  flees = false;
  /** Its role in `src/minds.json`, if set; otherwise the one its buying and fleeing make it (`roleFor`). */
  private roleId: string | null = null;
  /** What it's doing and why: the rules engine's state (`src/minds.ts`). */
  readonly mind: Mind = newMind();
  /** A wingman's goal fit, which it buys toward; null is Its own list, today's buying. */
  goal: GoalFit | null = null;
  /** A goal set at a dock and not yet taken: it becomes `goal` the next time the wingman docks. */
  pendingGoal: GoalOrder | null = null;
  /** A ship that attacked it, which it's running home to report. */
  private reporting: Ship | null = null;
  private fleeing = false;
  private sinceSighting = 0;
  private hauling = false;
  /** Low on fuel with an empty hold at or near a dry station: the base it goes on to (`Sim.fuelStopFor`), until it's there. Not saved: picked again. */
  private fuelStop: string | null = null;
  /** Whether this load goes to a deposit to save the trip. */
  private dropsThisLoad = false;
  /** The trade it's off to make, if it chose trading over mining at its last dock (`docs/lanes-prices-plan.md`, step 4). */
  trading: TradePlan | null = null;
  /**
   * Parts it bought on a trade and is taking to sell, by the base's id: bought ore goes the miner's
   * way instead, hauled to `sellAt`. `home` once what the buyer wouldn't take is going home.
   */
  carrying: { to: string; item: PartId; home: boolean } | null = null;
  /** What its last few mined loads earned it, credits a second each, trip and all: what a trade has to beat. */
  rates: number[] = [];
  /** When its current load began, and what it had earned then, or null before its first. */
  private loadSince: number | null = null;
  private loadEarned = 0;
  /** This load was bought, not mined: its sale isn't mining's earnings. */
  tradedLoad = false;
  /**
   * The station this traded load was bought at (by id), while it's aboard. A refused load is never
   * taken back there to sell, so a trader doesn't buy and sell the same load at one station.
   */
  boughtAt: string | null = null;
  /** Whether it has chosen where this load sells. */
  private buyerChosen = false;
  /** Whether it has decided on this stay at the dock whether to make a buying run. */
  private decidedTrade = false;
  /** The field it mines this trip, by id. Traffic picks one each time it leaves the dock. None yet: the field by its own base. */
  working = "";
  /** The field it last mined, which it's a little drawn back to. */
  habit: string | null = null;
  /** The field it wandered to at its last pick, if that pick was a wander; for measuring. Not saved. */
  wanderedTo: string | null = null;
  /** A field the dev panel sends it to at its next pick, once. Not saved. */
  sendTo: string | null = null;
  /** Whether it has picked a field on this stay at the dock. */
  private decidedField = false;
  /** Whether it has rolled for a block job or a tow on this stay at the dock. */
  private towDecided = false;
  /** Whether it has rolled the tow-ship dice on this stay: once, and no more. */
  private towRolled = false;
  /** No rock worth towing here this trip: it mines the old way until it docks again. */
  private towMining = false;
  private rock: Rock | null = null;
  private ore: Ore | null = null;
  private retarget = 0;
  private targetAge = 0;
  private ignored = new WeakSet<object>();
  /** Seconds it has sat at this stop with ore the station has no room for. */
  private turnedFor = 0;
  /** Its ore refused with nowhere better to take it, it waits at home until home buys again (step 6). */
  private waitsHome = false;
  /** When it next looks at whether its home buys, while it waits. */
  private waitCheckAt = 0;
  /** This load has gone back to the rocks once for a refusal: next time it's full, it doesn't again. */
  private minedForRefusal = false;
  /** Turned away at this stop, it chose to go elsewhere: a record's stay ends there. */
  private leftStop = false;
  /** Times this load has been turned away, and by which bases (by id). */
  private turnAways = 0;
  private turnedAwayBy = new Set<string>();
  /** The base this load goes to instead of the nearest (by id), or the deposit it sells at. */
  sellAt: string | null = null;
  sellDeposit: Deposit | null = null;
  /** Back to the field with ore aboard, to mine a fuller load: it flies there even laden. */
  private backToRocks = false;
  /** What it chose the last time it was turned away, for the tests. */
  lastTurnAway: TurnAway | null = null;
  /**
   * Traffic's own line for a fuel shortage: its place, 0 to 1, in the band `fuelLeaveLow` to
   * `fuelLeaveHigh` of its station's fuel target. Rolled once, the first time it's needed, and
   * saved. Null: not rolled yet.
   */
  fuelLine: number | null = null;
  /** The stations it has moved away from for good, by id: it never moves back to one on its own. */
  movedFrom: string[] = [];
  /** Whether this stay at the dock has had its fuel-line check (`Sim.leaveIfShort`). */
  fuelChecked = false;
  /** The base it's going inside of to shop, by id, until it's done there, and when it last was: it doesn't go back in for nothing. */
  private shopAt: string | null = null;
  private shopped = -Infinity;
  private shopFor = 0;
  /**
   * Dry at a dock, when it next asks what to do instead (`Sim.shortOfAmmo`): null until it has
   * asked this stay. Asked and with nothing found, it waits at home and asks again then, or
   * leaves a dock away from home for home.
   */
  ammoCheckAt: number | null = null;
  /** Running from danger or home to report: it stays a ship until that's over. */
  get busy(): boolean {
    return this.fleeing || this.reporting !== null;
  }

  /**
   * Taking its load to sell, or a rule has just said it should go home (a low hull, low fuel, dry
   * guns) while something more urgent runs first: a trip record starts it on the way home.
   */
  get isHauling(): boolean {
    return this.hauling || this.mind.fired.has("goHome");
  }

  /** Its role, which chooses its rules in `src/minds.json`. */
  get role(): string {
    return this.roleId ?? roleFor(this.buys, this.flees);
  }

  set role(id: string) {
    this.roleId = id;
  }

  /** Times this load has been turned away: a station it chose then isn't one to drop. */
  get turnAwayCount(): number {
    return this.turnAways;
  }

  /** A record has come in to dock: a new stay, so it decides afresh where to go next. */
  newStay(): void {
    this.decidedField = false;
    this.decidedTrade = false;
    this.leftStop = false;
    // A record's stay checks its station's fuel afresh, as a flown one does at each new dock.
    this.fuelChecked = false;
    this.ammoCheckAt = null;
    // A record's stay decides its tow work afresh, as a flown one does on undocking.
    this.towDecided = false;
    this.towRolled = false;
  }

  /** Turned away at this stop and leaving for elsewhere with its ore: a record's stay is over. */
  get leavesStop(): boolean {
    return this.leftStop;
  }

  /** Done mining this load, full or not: it takes what it has home. */
  startHauling(): void {
    this.hauling = true;
    this.dropsThisLoad = false;
  }

  update(sim: Sim): void {
    const { ship } = this;
    const { controls } = ship;
    controls.thrust = 0;
    controls.strafe = 0;
    controls.turn = 0;
    controls.fire = false;
    controls.retro = false;
    controls.stabilize = false;
    this.correctingDirectly = false;
    ship.aim = null;

    // A goal set at a dock waits for this one's next dock: the station network carries it.
    if (this.pendingGoal && sim.isDocked(ship)) {
      this.goal = this.pendingGoal.goal;
      this.pendingGoal = null;
    }
    // A wingman's job follows its parts: a working clamp and Tow control make it a tow ship.
    if (ship.owner && this.buys === "upgrades") this.towShip = sim.hasClamp(ship) && ship.software.has("towControl");

    this.watchForPirates(sim);
    if (this.loadSince === null) {
      this.loadSince = sim.now;
      this.loadEarned = ship.earned;
    }
    // Empty means delivered or wrecked. Either way, this load is over.
    if (this.fuelStop !== null && (sim.oreIn(ship) > 0 || sim.stopAt(ship)?.id === this.fuelStop || !sim.bases.some((base) => base.id === this.fuelStop))) this.fuelStop = null;
    if (sim.oreIn(ship) === 0) {
      // On its way to fuel it's still hauling itself there, however the trip left looks on the way.
      this.hauling = this.fuelStop !== null;
      this.dropsThisLoad = false;
      this.endLoad();
    }
    // Out of the dock or the service ring, the next one is a new stop. Not while it runs, rescues or carries parts:
    // the stop it was at is still the one it left.
    if (!sim.stopAt(ship) && !this.fleeing && !this.rescuing && !this.carrying && this.shopAt === null) {
      this.fuelChecked = false;
      this.ammoCheckAt = null;
      this.turnedFor = 0;
      this.leftStop = false;
      this.towDecided = false;
      this.towRolled = false;
    }
    // What to do now is its role's rules' call (`src/minds.json`, `docs/ai-designer-plan.md`).
    this.mindSim = sim;
    think(this.mind, compileRole(this.role, DronePilot.MIND.words), DronePilot.MIND, this);
  }

  /**
   * A trip record's stop out of view: its role's rules choose the next leg, by each action's
   * out-of-view form (`docs/ai-designer-plan.md`, step 3). Every form sets `record` afresh.
   */
  decideLeg(sim: Sim): void {
    this.mindSim = sim;
    think(this.mind, compileRole(this.role, DronePilot.MIND.words), DronePilot.MIND, this, "far");
  }

  /** The sim of the tick being decided, for the vocabulary's tests and actions. */
  private mindSim: Sim | null = null;

  /** Starts taking what it has to sell: a full load may go to a deposit, to save the trip. */
  private startHaul(sim: Sim): void {
    if (this.hauling) return;
    if (sim.oreIn(this.ship) >= sim.deliveryLoad(this.ship)) {
      this.backToRocks = false;
      this.dropsThisLoad = sim.deposits.length > 0 && sim.roll() < sim.tuning.depositDropChance;
    }
    this.hauling = true;
  }

  /** Whether it could pay for repairs at a dock: with ore aboard to sell, or the credits. */
  private canAffordRepair(sim: Sim): boolean {
    return sim.oreIn(this.ship) > 0 || sim.canPayRepair(this.ship);
  }

  /** Holds at the stop it's at, or flies to its home station. */
  private holdOrHome(sim: Sim): void {
    this.waitAt(sim, sim.stopAt(this.ship)?.body ?? sim.homeBaseOf(this.ship).body);
  }

  /** Waits where a station serves it with nothing to do there: on a pad it gives its place up to a line. */
  private waitAt(sim: Sim, station: Poi): void {
    this.ship.dockIdle = true;
    this.serveAt(sim, station, false);
  }

  /** Whether it has a reason to go inside the station whose ring it's in: something to buy there that it can pay for, or a new goal to take. */
  private wantsShop(sim: Sim): boolean {
    const { ship } = this;
    const base = sim.stopAt(ship) ?? null;
    if (this.shopAt !== null && sim.bases.some((each) => each.id === this.shopAt)) return true;
    // Already docked, its shopping is done as it goes; and not again at once after finding nothing.
    if (!base || sim.isDocked(ship) || sim.now - this.shopped < SHOP_AGAIN || sim.dockKind(ship, base.body) === null) return false;
    if (this.pendingGoal) return true;
    return this.wouldBuyAt(sim, base);
  }

  /** Whether its shopping (`shopUpgrades`, `shopDrones`) would buy something at a base, by the same lists, prices and buffers. */
  private wouldBuyAt(sim: Sim, base: Base): boolean {
    const { ship, goal } = this;
    const credits = sim.accountOf(ship).credits;
    const affords = (id: PartId, keep: number) => sim.sellsHere(ship, id) && credits - sim.partPrice(id) >= keep;
    if (this.buys === "nothing") return false;
    if (this.buys === "drones") {
      if (ship.owner) return false;
      const next = sim.wantsToBuy(ship, this.wishlist.slice(0, sim.tuning.droneParts))[0];
      return next ? affords(next, 0) : ship.credits >= sim.tuning.dronePrice;
    }
    const keep = sim.bufferOf(ship);
    if (ship.owner && goal && goal.model !== ship.model) {
      if (sim.hullOrderFor(ship) || !sim.hullsSold(base).includes(goal.model)) return false;
      const cost = sim.goalHullCost(ship, goal);
      return cost !== null && credits - cost >= keep;
    }
    if (!ship.owner) {
      // Rolled for here too: whether it turns tow ship is a thing it decides at its stop.
      this.considerTow(sim);
      if (this.towShip) {
        if (!ship.software.has("towControl")) return affords("towControl", keep);
        const clamp = sim.definitionFor(ship, "clamp");
        return !sim.hasClamp(ship) && clamp !== null && affords(clamp, keep);
      }
    }
    const wishes = sim.wishlistFor(ship);
    const next = ship.owner && goal ? wishes.find((id) => sim.sellsHere(ship, id)) : wishes[0];
    return next !== undefined && affords(next, keep);
  }

  /** Goes inside to shop: lines up for a pad at the station it's at, shops there (`shopUpgrades`, `shopDrones`), and is done once there's nothing more to buy. */
  private dockToShop(sim: Sim): boolean {
    const { ship } = this;
    this.shopAt ??= sim.stopAt(ship)?.id ?? null;
    const base = sim.bases.find((each) => each.id === this.shopAt);
    if (!base) {
      this.shopAt = null;
      return false;
    }
    this.task = "to shop";
    if (!this.dockAt(sim, base.body)) {
      this.shopFor = 0;
      return true;
    }
    this.task = "shopping";
    this.shopFor += TICK;
    if (this.shopFor >= SHOP_SECONDS) {
      this.shopAt = null;
      this.shopped = sim.now;
    }
    return true;
  }

  /**
   * Traffic's vocabulary: what each trigger in `src/minds.ts` tests and what each action does,
   * read off this pilot. The branches of the old decision ladder, one each; the choices inside a
   * branch (which field, which buyer, whether a trade pays) stay in the actions.
   */
  static readonly MIND: Vocabulary<DronePilot> = {
    words: { triggers: TRIGGERS, actions: ACTIONS },
    triggers: {
      // Out of view nothing is seen, attacked or called to: no answer there.
      threatSeen: (p, _, level) => (level === "far" ? null : p.fleeing && p.reporting === null),
      reporting: (p, _, level) => (level === "far" ? null : p.reporting !== null),
      rescuing: (p, _, level) => (level === "far" ? null : p.rescuing !== null),
      carryingParts: (p) => p.carrying !== null,
      canRepairHere: (p) => p.empty() && p.sim().canRepair(p.ship),
      hullBelow: (p, value) => p.ship.hull < value && p.canAffordRepair(p.sim()),
      crippled: (p) => p.sim().crippled(p.ship) && p.canAffordRepair(p.sim()),
      atShopEmpty: (p) => p.empty() && p.sim().atShop(p.ship),
      hullOnOrder: (p) => p.empty() && p.sim().hullOrderFor(p.ship) !== null,
      dryAndIdle: (p) => p.dryAndIdle(p.sim()),
      fuelLow: (p) => p.fuelLow(p.sim()),
      gunsDry: (p) => p.sim().outOfAmmo(p.ship) && !p.sim().stopAt(p.ship) && !p.trading,
      towReady: (p) => p.empty() && p.towReady(p.sim()),
      hauling: (p) => p.hauling,
      holdFull: (p) => p.sim().oreIn(p.ship) >= p.sim().deliveryLoad(p.ship),
      emptyAndFree: (p) => p.empty() && !p.hauling,
      // Out of view there are no pads, beams or rings: a record's stay is all of it at once.
      purseOverFee: (p, value, level) => {
        const choice = level === "far" ? null : p.dockChoice(p.sim());
        if (!choice) return null;
        return p.sim().purseOver(p.ship, choice === "beam" ? p.sim().tuning.autoDockFee : p.sim().tuning.launchFee, value);
      },
      oreOnBeam: (p, _, level) => (level === "far" ? null : p.empty() && p.sim().ringBase(p.ship) !== null && p.sim().onBeam(p.ship)),
      wantsShop: (p, _, level) => (level === "far" ? null : p.empty() && p.wantsShop(p.sim())),
    },
    actions: {
      payBeam: {
        isUseful: (p) => p.dockChoice(p.sim()) === "beam",
        run: (p) => {
          p.ship.dock!.choice = "auto";
          return true;
        },
      },
      payLaunch: {
        isUseful: (p) => p.dockChoice(p.sim()) === "launch",
        run: (p) => {
          p.ship.dock!.choice = "auto";
          return true;
        },
      },
      waitForBeam: {
        // Its ore is paid for as it lands: it stays in the ring for the money, and what it buys with it.
        isUseful: (p) => p.empty() && p.sim().ringBase(p.ship) !== null && p.sim().onBeam(p.ship),
        run: (p) => {
          p.task = "unloading";
          p.serveAt(p.sim(), p.sim().ringBase(p.ship)!.body, true);
          return true;
        },
      },
      dockToShop: {
        isUseful: (p) => p.empty() && p.wantsShop(p.sim()),
        run: (p) => p.dockToShop(p.sim()),
      },
      flee: {
        isUseful: (p) => p.fleeing,
        run: (p) => {
          const sim = p.sim();
          // A load in the clamp is worth more than the chase: it's let go of, and runs.
          if (p.ship.tow) sim.letGoTow(p.ship);
          p.towRock = null;
          p.towBase = null;
          p.flee(sim);
          return true;
        },
      },
      rescue: {
        // Answering a fuel call: everything else waits, cargo and all, until the caller is filled.
        isUseful: (p) => p.rescuing !== null,
        run: (p) => {
          p.task = "rescuing";
          p.flyRescue(p.sim());
          return true;
        },
      },
      deliverParts: {
        // Parts bought on a trade: to the station it's selling them at, before anything else.
        isUseful: (p) => p.carrying !== null,
        run: (p) => {
          p.deliver(p.sim());
          return true;
        },
        far: (p) => p.sim().recordLeg(p, "deliverParts"),
      },
      repair: {
        // Repairs come before shopping, so it never spends its repair money on parts.
        isUseful: (p) => p.empty() && p.sim().canRepair(p.ship),
        run: (p) => {
          const sim = p.sim();
          p.task = "repairing";
          p.serveAt(sim, (sim.stopAt(p.ship) ?? sim.homeBaseOf(p.ship)).body, false);
          return true;
        },
        // Docked at a stop, it stays on in the dock while the repair goes on.
        far: (p) => p.sim().recordLeg(p, "repair"),
      },
      goHome: {
        // The same job as haul: started for a low hull, it isn't dropped when the hull is fixed mid-trip.
        done: (p) => !p.hauling,
        run: (p) => {
          p.startHaul(p.sim());
          p.haul(p.sim());
          return true;
        },
        far: (p) => p.sim().recordLeg(p, "haul"),
      },
      haul: {
        done: (p) => !p.hauling,
        run: (p) => {
          p.startHaul(p.sim());
          p.haul(p.sim());
          return true;
        },
        far: (p) => p.sim().recordLeg(p, "haul"),
      },
      shopUpgrades: {
        isUseful: (p) => p.empty() && p.sim().atShop(p.ship),
        run: (p) => {
          p.shopUpgrades(p.sim());
          return true;
        },
        // A record's dock stay shops as a flown ship's does (`Sim.dockVisit`); at the stop, once more.
        far: (p) => {
          p.shopUpgrades(p.sim());
          return true;
        },
      },
      shopDrones: {
        isUseful: (p) => p.empty() && p.sim().atShop(p.ship),
        run: (p) => {
          p.shopDrones(p.sim());
          return true;
        },
        far: (p) => {
          p.shopDrones(p.sim());
          return true;
        },
      },
      waitForHull: {
        // A wingman with a hull on order waits in that dock until the workshop hands it over.
        isUseful: (p) => p.empty() && p.sim().hullOrderFor(p.ship) !== null,
        run: (p) => {
          const sim = p.sim();
          const dock = sim.hullOrderFor(p.ship)!.base.body;
          // Nothing to do but wait once it's in: the pad goes to others in line meanwhile.
          p.ship.dockIdle = true;
          p.task = p.dockAt(sim, dock) ? "waiting for its new hull" : "to station";
          return true;
        },
        far: (p) => p.sim().recordLeg(p, "waitForHull"),
      },
      waitForAmmo: {
        // Dry with nothing aboard and no job that needs no gun: the dock has asked what it does
        // instead (`Sim.shortOfAmmo`, ammo step 5). It waits at home, asking again now and then, and
        // leaves a dock elsewhere for home once it has asked there.
        isUseful: (p) => p.dryAndIdle(p.sim()),
        run: (p) => {
          const sim = p.sim();
          const home = sim.homeBaseOf(p.ship).body;
          const stop = sim.stopAt(p.ship)?.body;
          const here = stop !== undefined && (stop === home || p.ammoCheckAt === null);
          p.task = here ? "waiting for ammo" : "to station";
          p.waitAt(sim, here ? stop : home);
          return true;
        },
        far: (p) => p.sim().recordLeg(p, "waitForAmmo"),
      },
      tow: {
        // A tow ship's own work comes before mining: a block job, or a whole rock home.
        isUseful: (p) => p.empty() && p.towReady(p.sim()),
        run: (p) => p.tow(p.sim()),
        far: (p) => p.sim().recordLeg(p, "tow"),
      },
      trade: {
        isUseful: (p) => p.empty() && !p.hauling,
        run: (p) => {
          const sim = p.sim();
          p.chooseField(sim);
          p.chooseTrade(sim);
          if (!p.trading) return false;
          p.trade(sim);
          return true;
        },
        // The trade was chosen in the dock stay (`Sim.dockVisit` runs the in-view rules); out here it
        // sets off for the source. Fails with none chosen.
        far: (p) => p.sim().recordLeg(p, "trade"),
      },
      mine: {
        run: (p) => {
          const sim = p.sim();
          if (!p.hauling && p.empty()) p.chooseField(sim);
          p.mine(sim);
          return true;
        },
        far: (p) => p.sim().recordLeg(p, "mine"),
      },
    },
    // Nothing its rules offer is possible: it holds at its dock, or heads home.
    noAction: (p) => {
      p.task = "no action";
      p.holdOrHome(p.sim());
    },
    noActionFar: (p) => {
      p.task = "no action";
      p.sim().recordLeg(p, "hold");
    },
  };

  /** The sim of the tick being decided. */
  private sim(): Sim {
    return this.mindSim!;
  }

  /** Nothing aboard to sell. */
  private empty(): boolean {
    return this.sim().oreIn(this.ship) === 0;
  }

  /** Its guns all dry, nothing aboard, and no job that needs no gun: a trade, parts to sell, a block. */
  dryAndIdle(sim: Sim): boolean {
    const { ship } = this;
    return sim.oreIn(ship) === 0 && sim.outOfAmmo(ship) && !this.trading && !this.carrying && !ship.tow && !sim.blockJobFor(ship);
  }

  /**
   * Leaving the dock with an empty hold, traffic trades instead of mining when the best trade its
   * news knows of pays better than its own mining by `tradeEdge` (`docs/lanes-prices-plan.md`,
   * step 4). Its mining is what its last few loads earned a second; with none yet, it mines. It
   * decides once per stay, and again at its next dock.
   */
  private chooseTrade(sim: Sim): void {
    const { ship } = this;
    const stop = sim.stopAt(ship);
    if (!stop) this.decidedTrade = false;
    if (!stop || this.decidedTrade || this.trading || ship.owner || this.buys !== "upgrades") return;
    // It decides on this dock's news: once the board and it have swapped what they know.
    if (ship.newsFrom !== stop.id) return;
    this.decidedTrade = true;
    const plan = sim.bestTrade(this);
    if (plan && this.tradePays(sim, plan)) this.trading = plan;
  }

  /** Whether a trade beats its mining by the margin: never with no mining to go by. */
  tradePays(sim: Sim, plan: TradePlan): boolean {
    const mining = this.miningRate();
    return mining !== null && plan.rate > mining * (1 + sim.tuning.tradeEdge);
  }

  /** What its mining earns, credits a second, over its last few loads; null before its first. */
  miningRate(): number | null {
    if (this.rates.length === 0) return null;
    return this.rates.reduce((sum, each) => sum + each, 0) / this.rates.length;
  }

  /**
   * A load sold off, all of it (`Sim.unloadOre`, `Sim.traderSell`): a mined one's earnings over the
   * time since the last go into its mining rate, a bought one's don't. Either way the next starts now.
   */
  loadDone(sim: Sim): void {
    const { ship } = this;
    if (this.loadSince !== null && !this.tradedLoad) {
      const seconds = sim.now - this.loadSince;
      if (seconds > 1) {
        this.rates.push((ship.earned - this.loadEarned) / seconds);
        if (this.rates.length > MINING_LOADS) this.rates.shift();
      }
    }
    this.tradedLoad = false;
    this.loadSince = sim.now;
    this.loadEarned = ship.earned;
  }

  /** Rough seconds from one place to another at its cruise: enough to weigh a trade, with no route planned. */
  roughSeconds(sim: Sim, from: { x: number; y: number }, to: { x: number; y: number }): number {
    return Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, this.cruiseSpeed(sim));
  }

  /** Chooses, once per load, where its ore sells: the station `Sim.oreBuyer` picks, or the nearest. */
  chooseBuyer(sim: Sim): void {
    if (this.buyerChosen || this.sellAt !== null || this.sellDeposit || this.ship.owner || this.buys !== "upgrades") return;
    this.buyerChosen = true;
    // Already in a dock, damaged or short of fuel, it sells at the nearest, as it always did.
    const { ship } = this;
    if (sim.stopAt(ship) || ship.hull < LOW_HULL || sim.crippled(ship) || this.fuelLow(sim)) return;
    const buyer = sim.oreBuyer(this);
    if (buyer) this.sellAt = buyer.id;
  }

  /**
   * Leaving the dock with an empty hold, traffic picks a field to mine. Each field costs
   * the round trip from the route planner. An empty field, or one where pirates killed it
   * lately (some trips), costs so much it's the last resort. Going back to its last field
   * is a little cheaper, and luck takes a little off each. The cheapest wins. Now and then
   * it heads for any other field just to see. Docked at a base not its own, it goes back to
   * the field by its own base.
   */
  private chooseField(sim: Sim): void {
    const { ship } = this;
    const stop = sim.stopAt(ship);
    if (!stop) this.decidedField = false;
    if (!stop || this.decidedField || ship.owner || this.buys !== "upgrades") return;
    this.decidedField = true;
    const fields = sim.miningFields();
    if (fields.length === 1) {
      this.working = fields[0].id;
      return;
    }
    this.working = this.pickField(sim).id;
  }

  /** The field a ship would pick from the dock it is at: the cheapest round trip, by its own rules. */
  pickField(sim: Sim): MiningField {
    const { ship } = this;
    // None inside a place set to keep out while there's another (`docs/navigation-plan.md`), nor in
    // flammable cloud (`docs/cloud-hazards-plan.md`, step 3).
    const fields = sim.choosable(this.fieldsInReach(sim, sim.miningFields()), (field) => field.poi, true);
    if (fields.length === 1) return fields[0];
    const { tuning } = sim;
    const open = fields.filter((field) => !sim.fieldEmpty(field));
    const current = this.workingField(sim).id;
    const stop = sim.stopAt(ship);
    const here = (stop ?? sim.homeBaseOf(ship)).body;
    // Sent somewhere by the dev panel: it goes there this once.
    const sent = this.sendTo !== null ? sim.miningFields().find((field) => field.id === this.sendTo) : undefined;
    this.sendTo = null;
    this.wanderedTo = null;
    if (sent) return sent;
    const elsewhere = open.filter((field) => field.id !== current);
    if (elsewhere.length > 0 && sim.roll() < tuning.fieldWanderChance) {
      const wander = this.wanderPick(sim, here, elsewhere);
      if (wander) {
        this.wanderedTo = wander.id;
        return wander;
      }
    }
    // Selling away from its own base, it goes back to the field by its own.
    const own = sim.homeBaseOf(ship);
    if (stop !== own) {
      const home = sim.miningFieldAt(own.body.x, own.body.y);
      if (open.includes(home)) return home;
    }
    const lately = ship.pirateKilledAt !== null && sim.now - ship.pirateKilledAt < tuning.fieldFearSeconds;
    const feared = lately && sim.roll() < tuning.fieldFearChance ? ship.pirateKilledIn : null;
    let best = fields[0];
    let bestCost = Infinity;
    for (const field of fields) {
      const back = sim.nearestDock(field.poi.x, field.poi.y);
      let cost = this.tripSeconds(sim, here, field.poi) + this.tripSeconds(sim, field.poi, back) - sim.roll() * tuning.fieldLuckSeconds;
      if (!open.includes(field)) cost += LAST_RESORT;
      if (field.id === feared) cost += LAST_RESORT;
      if (field.id === this.habit) cost -= tuning.fieldHabitSeconds;
      if (cost < bestCost) {
        bestCost = cost;
        best = field;
      }
    }
    return best;
  }

  /**
   * A field to wander to (`docs/laser-plan.md`, step 6): any of `fields`, each weighted by
   * 1 / (trip seconds from here, at least 60)^`fieldWanderPower`, so a near one wins more often
   * than a far one. With fuel on, none whose trip there and back, × `fuelReturn`, is more than a
   * full tank. Null when none is left: it doesn't wander.
   */
  private wanderPick(sim: Sim, here: Poi, fields: MiningField[]): MiningField | null {
    const { ship } = this;
    const { tuning } = sim;
    const reach = tuning.fuel
      ? fields.filter((field) => ((2 * Math.hypot(field.poi.x - here.x, field.poi.y - here.y)) / 1000) * sim.fuelPerLength(ship) * Math.max(1, tuning.fuelReturn) <= sim.fuelMax(ship))
      : fields;
    if (reach.length === 0) return null;
    const weights = reach.map((field) => Math.max(60, this.tripSeconds(sim, here, field.poi)) ** -Math.max(0, tuning.fieldWanderPower));
    let pick = sim.roll() * weights.reduce((sum, each) => sum + each, 0);
    for (let i = 0; i < reach.length; i++) {
      pick -= weights[i];
      if (pick < 0) return reach[i];
    }
    return reach[reach.length - 1];
  }

  /**
   * The fields its tank covers, with what its dock is about to put in: out there and on to the
   * nearest dock, with the margin a pilot keeps for its trip home (`fuelReturn`), as a trade run is
   * judged (`Sim.bestTrade`). The way out is the route it would fly, not the straight line: a field
   * whose route chases it round an orbit, or never settles, is out of reach (Q-107). With none in
   * reach, the one that costs least. Every field with fuel off.
   */
  private fieldsInReach(sim: Sim, fields: MiningField[]): MiningField[] {
    if (!sim.tuning.fuel || fields.length < 2) return fields;
    const { ship } = this;
    const tank = ship.fuel + sim.fuelOnOffer(ship);
    const rate = sim.fuelPerLength(ship) * Math.max(1, sim.tuning.fuelReturn);
    const away = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
    const back = (field: MiningField) => away(field.poi, sim.nearestDock(field.poi.x, field.poi.y));
    const length = (field: MiningField) => away(ship, field.poi) + back(field);
    const here = { x: ship.x, y: ship.y };
    const routed = (field: MiningField) => {
      const { route, world } = this.plan(sim, () => here, (t) => sim.poiAt(field.poi, t));
      return route.settled ? pathLength(world.path) + back(field) : Infinity;
    };
    // The straight line first, as it's cheap: only a field that passes it is planned.
    const reach = fields.filter((field) => (length(field) / 1000) * rate <= tank && (routed(field) / 1000) * rate <= tank);
    return reach.length > 0 ? reach : [fields.reduce((a, b) => (length(b) < length(a) ? b : a))];
  }

  /** Seconds from one place to another, by the route planner, round any body in the way. */
  tripSeconds(sim: Sim, start: Poi, end: Poi): number {
    const { route } = this.plan(
      sim,
      (t) => sim.poiAt(start, t),
      (t) => sim.poiAt(end, t),
    );
    return route.arrive - route.depart;
  }

  /** The field it's working this trip, or the one by its own base if that one's gone. */
  private workingField(sim: Sim): MiningField {
    return sim.miningFields().find((field) => field.id === this.working) ?? sim.ownField(this.ship);
  }

  /**
   * Flies to where it's buying and buys what the trade said, as much as is there and still pays.
   * Bought ore is an ordinary haul from there, to the station it's selling at; bought parts are
   * carried there (`deliver`). Nothing to buy when it gets there, and it's back to mining.
   */
  private trade(sim: Sim): void {
    const { ship } = this;
    const plan = this.trading!;
    const { source } = plan;
    this.task = "to buy";
    if (!sim.bases.includes(plan.to)) {
      this.trading = null;
      return;
    }
    if (source === "pirate base") {
      const base = sim.pirateBase;
      if (!base || sim.oreCount(sim.pirateOre) < 1) {
        this.trading = null;
        return;
      }
      if (sim.atPirateBase(ship)) this.bought(sim.buyFromPirateBase(ship));
      else this.travel(sim, base, sim.tuning.pirateBaseReach / 2, 0, null);
      return;
    }
    if ("spec" in source) {
      if (!sim.bases.includes(source)) {
        this.trading = null;
        return;
      }
      if (this.dockAt(sim, source.body)) this.bought(sim.traderBuy(ship, source, plan.item, plan.count, plan.sell));
      return;
    }
    if (!sim.deposits.includes(source) || sim.oreCount(source.ore) < 1) {
      this.trading = null;
      return;
    }
    if (sim.depositAt(ship) === source) this.bought(sim.buyFromDeposit(ship, source));
    else this.travel(sim, source, DEPOSIT_ARRIVAL, 0, null);
  }

  /** Bought what it could: off to sell it where the trade said, or, with nothing bought, back to mining. */
  private bought(amount: number): void {
    const plan = this.trading!;
    this.trading = null;
    if (amount <= 0) return;
    // Its sale is the trade's, not mining's.
    this.tradedLoad = true;
    if (!isOreItem(plan.item)) {
      this.carrying = { to: plan.to.id, item: plan.item, home: false };
      return;
    }
    // Bought ore goes to sell where the trade said, not into the next deposit.
    this.hauling = true;
    this.dropsThisLoad = false;
    this.sellAt = plan.to.id;
    this.buyerChosen = true;
    // Bought at a station: it's never sold back there, refused or not (`Sim.oreSale`, `Sim.unloadOre`).
    this.boughtAt = typeof plan.source !== "string" && "spec" in plan.source ? plan.source.id : null;
  }

  /**
   * Takes parts bought on a trade to the station it's selling them at and sells what that station
   * takes. What it won't take goes home, where it's left in storage whatever the price, so a bay
   * never fills with a load nobody wants.
   */
  private deliver(sim: Sim): void {
    const { ship } = this;
    const carrying = this.carrying!;
    const base = sim.bases.find((each) => each.id === carrying.to) ?? sim.homeBaseOf(ship);
    const left = () => ship.hold.filter((placed) => placed.module.part === carrying.item).length;
    if (sim.dockedAt(ship) === base.body) {
      this.task = "selling";
      sim.traderSell(ship, base, carrying.item, carrying.home);
      if (left() > 0 && !carrying.home) {
        this.carrying = { ...carrying, to: sim.homeBaseOf(ship).id, home: true };
        if (sim.homeBaseOf(ship) !== base) return;
        sim.traderSell(ship, base, carrying.item, true);
      }
      this.carrying = null;
      sim.flowCounts.tradeRuns++;
      this.loadDone(sim);
      this.dockAt(sim, base.body);
      return;
    }
    this.task = "to sell";
    this.dockAt(sim, base.body);
  }

  /** Runs home to tell the station who attacked it. */
  report(attacker: Ship): void {
    this.reporting = attacker;
    this.fleeing = true;
    this.sinceSighting = 0;
  }

  /**
   * Flees anything in view that's a danger to it (`Sim.threatens`): a pirate, if it carries ore or
   * is marked; a wanted ship, if it isn't one itself; and the law, if it's wanted and has the money
   * for its fine — one that hasn't runs nowhere (`docs/wanted-plan.md`, step 5).
   */
  private watchForPirates(sim: Sim): void {
    if (this.reporting) {
      // Meets a defender on the way, such as one coming to its call: it tells that one.
      if (sim.defenderNear(this.ship)) {
        sim.reportWanted(this.reporting, this.ship);
        this.reporting = null;
      } else {
        this.fleeing = true;
        return;
      }
    }
    if (!this.flees || !sim.tuning.trafficFlees) {
      this.fleeing = false;
      return;
    }
    this.sinceSighting += TICK;
    const sighted = sim.ships.some((other) => sim.threatens(other, this.ship) && this.inView(sim, other));
    if (sighted) {
      this.fleeing = true;
      this.sinceSighting = 0;
    }
  }

  /**
   * Turned out of the dock it was sheltering in, with its mark still on it: it gives up the shelter
   * and its mind picks its work up again (`docs/wanted-plan.md`, step 4).
   */
  stopSheltering(): void {
    this.fleeing = false;
  }

  /** Runs for the dock, whether or not the pirate is still in view, and waits there until it's clear. */
  private flee(sim: Sim): void {
    // A load banked on the way can't be lost.
    if (this.dropLoad(sim)) return;
    const station = sim.dockedAt(this.ship) ?? sim.nearestDock(this.ship.x, this.ship.y);
    if (!this.dockAt(sim, station)) {
      this.task = "fleeing";
      return;
    }
    this.task = "sheltering";
    if (this.reporting) {
      sim.reportWanted(this.reporting, this.ship);
      this.reporting = null;
      this.sinceSighting = 0;
    }
    if (this.sinceSighting > FLEE_CALM_SECONDS) {
      // What it was doing before has gone stale, and isn't its own fault.
      this.fleeing = false;
      this.rock = null;
      this.ore = null;
      this.targetAge = 0;
      this.retarget = 0;
    }
  }

  /** Buys the next upgrade on its list if it has the money and keeps its buffer. */
  private shopUpgrades(sim: Sim): void {
    const { ship } = this;
    if (ship.owner) {
      this.shopForOwner(sim);
      return;
    }
    if (this.considerTow(sim)) return;
    // A tow ship stays one: it buys the tow pair and nothing that would swap the clamp out.
    if (this.towShip) {
      this.buyTow(sim);
      return;
    }
    const next = sim.wishlistFor(ship)[0];
    if (!next) return;
    if (sim.accountOf(ship).credits - sim.partPrice(next) >= sim.bufferOf(ship)) sim.buyPart(ship, next);
  }

  /** A test drone's shopping: the next part on its list, then a new drone. */
  private shopDrones(sim: Sim): void {
    const { ship } = this;
    if (ship.owner) return;
    const next = sim.wantsToBuy(ship, this.wishlist.slice(0, sim.tuning.droneParts))[0];
    if (next) sim.buyPart(ship, next);
    else sim.buyDrone(ship);
  }

  /**
   * A wingman's shopping, with your money and above `droneBuffer`. Tow control is loaded if it's a
   * tow ship, and its goal's programs if it owns them. Then the next thing on its list: with a
   * goal, the first entry this station sells (one it can't buy here waits for another dock); with
   * Its own list, the first, as traffic does.
   */
  private shopForOwner(sim: Sim): void {
    const { ship, goal } = this;
    const load = (id: PartId) => {
      if (!ship.software.has(id) || ship.programs.includes(id)) return;
      if (this.makeRoom(sim, id, goal?.programs ?? [])) sim.setProgram(ship, id, true);
    };
    if (this.towShip) load("towControl");
    for (const id of goal?.programs ?? []) load(id);
    // The goal's hull comes first: where it's sold, it saves for the whole swap and buys nothing else.
    if (goal && goal.model !== ship.model) {
      if (sim.hullOrderFor(ship)) return;
      const base = sim.baseAt(ship);
      if (base && sim.hullsSold(base).includes(goal.model)) {
        const cost = sim.goalHullCost(ship, goal);
        if (cost !== null && sim.accountOf(ship).credits - cost >= sim.bufferOf(ship)) sim.buyHull(ship, goal.model);
        return;
      }
    }
    const wishes = sim.wishlistFor(ship);
    const next = goal ? wishes.find((id) => sim.sellsHere(ship, id)) : wishes[0];
    if (!next || sim.accountOf(ship).credits - sim.partPrice(next) < sim.bufferOf(ship)) return;
    if (goal && isProgram(next) && !this.makeRoom(sim, next, goal.programs)) return;
    sim.buyPart(ship, next);
  }

  /**
   * At a dock or in a service ring, once a stay, a floater that has bought everything ahead of it in its list may
   * turn tow ship: Tow control then a clamp join the list. Most of a base's traffic stays
   * mining, so the belt never empties.
   *
   * While a base builds a bigger frame with a block waiting at its pad, one of that base's own
   * traffic ships turns at its next stop there: whatever hull has a mount for a clamp, with its
   * other upgrades still to buy and without the roll. Only if a miner stays behind (`towShareFull`
   * keeps it to one). Deposits and turrets keep the rule above.
   */
  considerTow(sim: Sim): boolean {
    const { ship } = this;
    if (this.towShip || ship.owner || this.buys !== "upgrades") return false;
    const base = sim.stopAt(ship);
    if (!base || this.towRolled) return false;
    const frame = sim.homeBaseOf(ship) === base && sim.frameTowWanted(base);
    if (!frame) {
      if (ship.model !== "floater" || sim.wishlistFor(ship).length > 0) return false;
    }
    this.towRolled = true;
    // Only from a shop that sells the pair, and on a hull whose mount takes the clamp.
    const clamp = sim.definitionFor(ship, "clamp");
    if (!sim.unlocked("towControl") || !sim.canBuy(ship, "towControl") || clamp === null || !sim.canBuy(ship, clamp)) return false;
    if (frame) {
      // It buys Tow control then the clamp: no use turning while the clamp isn't for sale.
      if (!sim.unlocked(clamp)) return false;
      const fleet = sim.traffic.filter((each) => sim.homeBaseOf(each.ship) === base).length;
      if (fleet < 2 || sim.towShareFull(ship)) return false;
      this.towShip = true;
      return true;
    }
    if (sim.towShareFull(ship) || sim.roll() >= sim.tuning.towShipChance) return false;
    this.towShip = true;
    return true;
  }

  /** A tow ship's shopping: Tow control loaded first, then the clamp. Answers whether it did anything. */
  private buyTow(sim: Sim): boolean {
    const { ship } = this;
    const credits = sim.accountOf(ship).credits;
    const affords = (id: PartId) => credits - sim.partPrice(id) >= sim.bufferOf(ship);
    if (!ship.software.has("towControl")) {
      if (!sim.canBuy(ship, "towControl") || !sim.unlocked("towControl")) return false;
      if (!affords("towControl")) return true;
      this.makeRoom(sim, "towControl");
      sim.buyPart(ship, "towControl");
      return true;
    }
    if (!ship.programs.includes("towControl")) {
      this.makeRoom(sim, "towControl");
      sim.setProgram(ship, "towControl", true);
      return true;
    }
    if (!sim.hasClamp(ship)) {
      const clamp = sim.definitionFor(ship, "clamp");
      if (clamp === null || !sim.canBuy(ship, clamp) || !sim.unlocked(clamp)) return false;
      if (!affords(clamp)) return true;
      sim.buyPart(ship, clamp);
      return true;
    }
    return false;
  }

  /**
   * Unloads the least useful programs until `want` fits the computer's CPU and RAM: the turn
   * program goes first, then the last loaded. Never one in `keep`, or Tow control on a tow ship.
   * Answers whether there's room now.
   */
  private makeRoom(sim: Sim, want: PartId, keep: PartId[] = []): boolean {
    const { ship } = this;
    const fits = () => fitPrograms([...ship.programs.filter((id) => id !== want), want], computerBudget(ship)).dropped.length === 0;
    const kept = (id: PartId) => id === want || keep.includes(id) || (this.towShip && id === "towControl");
    while (!fits()) {
      const spare = ship.programs.filter((id) => !kept(id));
      const drop = spare.includes("clickTurn") ? "clickTurn" : spare[spare.length - 1];
      if (drop === undefined || !sim.setProgram(ship, drop, false)) return false;
    }
    return true;
  }

  /** Whether it has what a tow run needs: a clamp that works, and Tow control loaded. */
  private towReady(sim: Sim): boolean {
    return this.towShip && sim.hasClamp(this.ship) && this.ship.parts.has("towControl");
  }

  /**
   * A tow ship's work: a block to its site, a whole rock home, or off to find one. Answers
   * whether it took the tick over; without a rock worth towing it mines as traffic always did.
   */
  private tow(sim: Sim): boolean {
    const { ship } = this;
    if (ship.tow) {
      this.towDeliver(sim, ship.tow);
      return true;
    }
    if (sim.stopAt(ship)) {
      if (!this.towDecided) {
        this.towDecided = true;
        this.towMining = false;
        this.working = this.pickField(sim).id;
        // A block job first, if its base has one it can pay for and still keep its buffer.
        if (!sim.blockJobFor(ship)) sim.takeBlockJob(ship, sim.bufferOf(ship));
      }
      const job = sim.blockJobFor(ship);
      if (job) {
        this.towPad(sim, job.base);
        return true;
      }
      this.towField(sim);
      return true;
    }
    const job = sim.blockJobFor(ship);
    if (job) {
      this.towPad(sim, job.base);
      return true;
    }
    if (this.towMining) return false;
    this.towField(sim);
    return true;
  }

  /** Flies to its field, finds the biggest rock worth towing, and comes alongside to clamp it. */
  private towField(sim: Sim): void {
    const { ship } = this;
    const field = this.workingField(sim);
    const away =
      sim.extraFields.length > 0 &&
      (sim.miningFieldAt(ship.x, ship.y).id !== field.id ||
        sim.sleeping.has(field.id) ||
        sim.cornerToward(ship.x, ship.y, field.poi.x, field.poi.y) !== null);
    if (away) {
      this.task = field.id === sim.ownField(ship).id ? "to field" : "to far field";
      this.travel(sim, field.poi, field.radius * FIELD_ARRIVAL_SHARE, 0, null);
      return;
    }
    const rock = this.towPick(sim, field);
    if (!rock) {
      // Nothing worth the trip here: it mines a load the old way, with guns and no tractor.
      this.towMining = true;
      this.mine(sim);
      return;
    }
    this.towRock = rock;
    this.task = "to rock";
    if (sim.inClampReach(ship, rock) && Math.hypot(rock.vx - ship.vx, rock.vy - ship.vy) <= sim.tuning.clampSpeed) {
      if (sim.grabTow(ship, rock)) {
        this.towRock = null;
        this.towBase = this.refineryFor(sim);
      }
      return;
    }
    this.flyTo(sim, rock, rock.radius, 0, rock);
  }

  /** The biggest rock worth towing in a field that no other tow ship has picked. */
  private towPick(sim: Sim, field: MiningField): Rock | null {
    let best: Rock | null = null;
    for (const rock of sim.rocks) {
      if (rock.held || rock.tier < 1 || !sim.rockIn(field, rock)) continue;
      if (this.towClaimed(sim, rock)) continue;
      if (!best || rock.tier > best.tier || (rock.tier === best.tier && rock.radius > best.radius)) best = rock;
    }
    return best;
  }

  /** Whether another tow ship is already after this rock. */
  private towClaimed(sim: Sim, rock: Rock): boolean {
    return [...sim.traffic, ...sim.drones].some((pilot) => pilot !== this && pilot.towRock === rock);
  }

  /** Flies to its base's block pad and takes the block its job has waiting there. */
  private towPad(sim: Sim, base: Base): void {
    const { ship } = this;
    this.task = "carrying a block";
    if (sim.grabPadBlock(ship)) return;
    const pad = sim.blockSpot(base);
    this.travel(sim, { x: pad.x, y: pad.y, px: pad.x, py: pad.y }, 0, 0, null);
  }

  /** Takes what it carries where it belongs: a block to its site, a whole rock to a refinery. */
  private towDeliver(sim: Sim, held: Rock | Block): void {
    const { ship } = this;
    if (isBlock(held)) {
      const project = held.site;
      if (!sim.siteOpen(project)) {
        sim.letGoTow(ship);
        return;
      }
      this.task = "carrying a block";
      const at = sim.siteTarget(project);
      const slow = Math.hypot(held.vx, held.vy) <= sim.tuning.clampSpeed;
      if (slow && Math.hypot(ship.x - at.x, ship.y - at.y) <= HAND_OVER_REACH) {
        sim.releaseTow(ship);
        this.towDecided = false;
        return;
      }
      this.travel(sim, at, 0, 0, null);
      return;
    }
    if (!this.towBase) this.towBase = this.refineryFor(sim);
    const spot = sim.handOverTo(ship, this.towBase);
    if (spot.done) {
      this.towBase = null;
      this.towDecided = false;
      return;
    }
    this.task = spot.busy ? "waiting for the refinery" : "towing";
    this.travel(sim, { x: spot.x, y: spot.y, px: spot.px, py: spot.py }, 0, 0, null);
  }

  /**
   * The base a towed rock goes to: its own if the refinery is free, else the nearest free one
   * within the same cutoff that puts traffic off the next station over, else its own to wait.
   */
  refineryFor(sim: Sim): Base {
    const own = sim.homeBaseOf(this.ship);
    if (!sim.catchBusy(own)) return own;
    const { ship } = this;
    let best: Base | null = null;
    let nearest = Infinity;
    for (const base of sim.bases) {
      if (base === own || sim.catchBusy(base)) continue;
      const seconds = Math.hypot(base.body.x - ship.x, base.body.y - ship.y) / Math.max(1, this.cruiseSpeed(sim));
      if (seconds > LONG_TRIP || seconds >= nearest) continue;
      best = base;
      nearest = seconds;
    }
    return best ?? own;
  }

  /** The load is sold or lost: what it chose for that load is over too. */
  private endLoad(): void {
    this.turnAways = 0;
    this.waitsHome = false;
    this.minedForRefusal = false;
    this.turnedAwayBy.clear();
    this.sellAt = null;
    this.sellDeposit = null;
    this.backToRocks = false;
    this.buyerChosen = false;
    this.boughtAt = null;
  }

  /**
   * Takes its ore to a deposit: the one it chose when turned away, or one nearer than the dock.
   * Returns whether it's doing that. What the chosen one won't take goes to a dock as usual.
   */
  private dropLoad(sim: Sim): boolean {
    const { ship } = this;
    if (sim.oreIn(ship) === 0) return false;
    if (this.sellDeposit && (!sim.deposits.includes(this.sellDeposit) || sim.depositRoom(this.sellDeposit) <= 0)) this.sellDeposit = null;
    const deposit = this.sellDeposit ?? sim.depositFor(ship);
    if (!deposit) return false;
    this.task = "to deposit";
    if (sim.depositAt(ship) === deposit) {
      sim.sellToDeposit(ship, deposit);
      if (deposit === this.sellDeposit) {
        this.sellDeposit = null;
        this.dropsThisLoad = false;
      }
    } else this.travel(sim, deposit, DEPOSIT_ARRIVAL, 0, null);
    return true;
  }

  /** The station this load is bound for instead of the nearest, while that base still stands. */
  private boundFor(sim: Sim): Poi | null {
    if (this.sellAt === null) return null;
    const base = sim.bases.find((each) => each.id === this.sellAt);
    if (!base) this.sellAt = null;
    return base?.body ?? null;
  }

  private haul(sim: Sim): void {
    const { ship } = this;
    if (this.sellDeposit && this.dropLoad(sim)) return;
    // Refused with nowhere better to go, it waits at home, looking now and then whether home buys.
    if (this.waitsHome && this.waitHome(sim)) return;
    // Where this load sells: the best price its news knows, less the trip, or the nearest.
    if (!this.dropsThisLoad) this.chooseBuyer(sim);
    // Running low on fuel or hull, a far buyer is off: the nearest dock, unless it was turned away.
    if (this.sellAt !== null && this.turnAways === 0 && (ship.hull < LOW_HULL || this.fuelLow(sim))) this.sellAt = null;
    // A damaged ship is going to the station for repairs anyway, so it sells its load there too.
    if (this.dropsThisLoad && ship.hull >= LOW_HULL && this.dropLoad(sim)) return;
    this.fuelStop ??= sim.fuelStopFor(this)?.id ?? null;
    const bound = this.boundFor(sim) ?? sim.bases.find((base) => base.id === this.fuelStop)?.body ?? null;
    const stop = sim.stopAt(ship)?.body ?? null;
    if (stop && (!bound || stop === bound) && this.servedAt(sim, stop, true)) {
      this.task = "unloading";
      if (this.turnsAway(sim, stop)) return;
      this.serveAt(sim, stop, true);
      return;
    }
    // A station that says it isn't buying is passed over before the trip, not after (step 5).
    const goal = bound ?? sim.nearestDock(ship.x, ship.y, false, true);
    if (this.refusedAhead(sim, goal)) return;
    // Sells at whichever station is nearest, or the one it chose when turned away.
    this.task = "to station";
    this.serveAt(sim, goal, true);
  }

  /**
   * While it waits at home: still refused, it holds at home's dock (yielding its place to any in
   * line) and returns true; once home buys, the wait is over and it sells there. A load bought at
   * home is never sold back there: it waits for another station to buy it instead.
   */
  private waitHome(sim: Sim): boolean {
    const home = sim.homeBaseOf(this.ship);
    if (sim.now >= this.waitCheckAt) {
      this.waitCheckAt = sim.now + REFUSED_RECHECK;
      if (this.boughtAt === home.id) {
        const buyer = sim.refusedOreBuyer(this, this.turnedAwayBy);
        if (buyer) {
          this.waitsHome = false;
          this.sellAt = buyer.id;
          return false;
        }
      } else if (sim.oreSale(home, this.ship).takes) {
        this.waitsHome = false;
        this.sellAt = home.id;
        return false;
      }
    }
    this.task = "waiting to sell";
    this.waitAt(sim, home.body);
    return true;
  }

  /** Whether it's waiting at home for its ore to be bought (step 6). */
  get waitingHome(): boolean {
    return this.waitsHome;
  }

  /**
   * Bound for a station whose ore it would refuse (and not for fuel there): it chooses now, by the
   * same rule as at the dock, and returns true. Its own drones and buying runs are left alone.
   */
  refusedAhead(sim: Sim, goal: Poi): boolean {
    const { ship } = this;
    if (ship.owner || this.buys !== "upgrades") return false;
    const base = sim.baseOf(goal);
    if (!base || (this.sellAt !== base.id && this.fuelStop === base.id)) return false;
    if (sim.oreSale(base, ship).takes) return false;
    this.refused(sim, base);
    return true;
  }

  /**
   * Traffic at a stop with ore the station won't take (no room, no credits) holds a few seconds,
   * in case it is emptying anyway, then chooses once for this stop by `refused`. Returns whether
   * it's leaving, in which case it's already on its way.
   */
  private turnsAway(sim: Sim, stop: Poi): boolean {
    const { ship } = this;
    if (ship.owner || this.buys !== "upgrades" || this.waitsHome) return false;
    const base = sim.baseOf(stop);
    if (!base || sim.oreSale(base, ship).takes) {
      this.turnedFor = 0;
      return false;
    }
    this.turnedFor += TICK;
    if (this.turnedFor < sim.tuning.turnAwaySeconds) return false;
    this.turnedFor = 0;
    const choice = this.refused(sim, base);
    if (choice === "wait" && base === sim.homeBaseOf(ship)) return false;
    if (choice === "mine") this.mine(sim);
    return true;
  }

  /**
   * Its ore refused at a station (`docs/starter-system-plan.md`, step 6): the nearest station that
   * buys it and is worth the fuel (`Sim.refusedOreBuyer`), never a hole; else a deposit with room;
   * else, once a load, back to the rocks to fill the hold; else it waits at home until home buys.
   * The same rule flown and as a record, with no dice.
   */
  refused(sim: Sim, base: Base): TurnAway {
    const { ship } = this;
    this.turnAways++;
    this.turnedAwayBy.add(base.id);
    const home = sim.homeBaseOf(ship);
    let choice: TurnAway;
    const station = sim.refusedOreBuyer(this, this.turnedAwayBy);
    const deposit = station ? null : sim.depositWithRoom(ship);
    const canMine = !this.minedForRefusal && sim.oreIn(ship) < sim.deliveryLoad(ship) && ship.hull >= LOW_HULL && !sim.crippled(ship);
    if (station) {
      choice = "station";
      this.sellAt = station.id;
      sim.turnedAway(this, choice, base, { poi: station.body });
    } else if (deposit) {
      choice = "deposit";
      this.sellDeposit = deposit;
      sim.turnedAway(this, choice, base, { deposit });
    } else if (canMine) {
      choice = "mine";
      this.minedForRefusal = true;
      this.sellAt = null;
      this.hauling = false;
      this.dropsThisLoad = false;
      this.backToRocks = true;
      this.retarget = 0;
      this.decidedField = false;
      this.chooseField(sim);
      sim.turnedAway(this, choice, base, { poi: this.workingField(sim).poi });
    } else {
      choice = "wait";
      this.waitsHome = true;
      this.waitCheckAt = sim.now + REFUSED_RECHECK;
      this.sellAt = null;
      sim.turnedAway(this, choice, base, base === home ? null : { poi: home.body });
    }
    this.lastTurnAway = choice;
    // A record's stay ends where it was refused, unless it waits on where it is.
    this.leftStop = !(choice === "wait" && base === home);
    if (choice === "deposit") this.dropLoad(sim);
    return choice;
  }

  private mine(sim: Sim): void {
    const { ship } = this;
    const field = this.workingField(sim);
    // Nearer another field than its own, or with a body still in the way, it's a trip there
    // first. So is a field still asleep: it wakes as the ship comes near, before it arrives.
    const away =
      sim.extraFields.length > 0 &&
      (sim.miningFieldAt(ship.x, ship.y).id !== field.id ||
        sim.sleeping.has(field.id) ||
        sim.cornerToward(ship.x, ship.y, field.poi.x, field.poi.y) !== null);
    if (away && (sim.oreIn(ship) === 0 || this.backToRocks)) {
      this.task = field.id === sim.ownField(ship).id ? "to field" : "to far field";
      this.travel(sim, field.poi, field.radius * FIELD_ARRIVAL_SHARE, 0, null);
      return;
    }
    this.habit = field.id;
    this.backToRocks = false;
    this.chooseTargets(sim, field);

    if (this.ore && !(this.rock && rockInTheWay(ship, this.rock, this.ore))) {
      this.task = "gathering";
      this.flyTo(sim, this.ore, 0, PASS_THROUGH_ORE_SPEED, this.ore);
      return;
    }
    if (this.rock) {
      // Its own rock, with the ore it wants behind it or inside it: it shoots that rock up
      // completely first, rather than fly at the ore through it.
      this.task = this.attack(sim, this.rock);
      return;
    }
    if (sim.oreIn(ship) > 0) {
      this.hauling = true;
      return;
    }
    // Mined out: back to the field by its own base.
    const own = sim.ownField(ship);
    if (field.id !== own.id) {
      this.working = own.id;
      return;
    }
    this.task = "idle";
    this.brake(sim, -ship.vx, -ship.vy, NEAR_TOLERANCE, null);
  }

  /**
   * Traffic leaves ore near the player alone unless its own shot broke it loose. The
   * player's drones work for the player, so they take it.
   */
  private leavesForPlayer(sim: Sim, ore: Ore): boolean {
    const { ship } = this;
    if (ship.owner || ore.from === ship) return false;
    return Math.hypot(ore.x - sim.ship.x, ore.y - sim.ship.y) < sim.tuning.trafficOreGap;
  }

  /**
   * Traffic leaves ore another traffic ship's shot broke loose to that ship, while it's near enough
   * to see it and still mining. Once it heads home, goes off or gives up on the piece, anyone may
   * take it. The player's drones take it as they take any.
   */
  private leavesForTraffic(sim: Sim, ore: Ore): boolean {
    const { from } = ore;
    if (this.ship.owner || !from || from === this.ship || from.hull <= 0) return false;
    if (Math.hypot(ore.x - from.x, ore.y - from.y) >= ORE_SIGHT) return false;
    const miner = sim.trafficPilotOf(from);
    return miner !== null && !miner.isHauling && !miner.ignored.has(ore);
  }

  private chooseTargets(sim: Sim, field: MiningField): void {
    const { ship } = this;
    this.targetAge += TICK;
    this.retarget -= TICK;

    if (this.targetAge > GIVE_UP_SECONDS) {
      if (this.ore) this.ignored.add(this.ore);
      if (this.rock) this.ignored.add(this.rock);
      this.ore = null;
      this.rock = null;
      this.retarget = 0;
    }
    if (this.ore && (!sim.ores.includes(this.ore) || this.leavesForPlayer(sim, this.ore) || this.leavesForTraffic(sim, this.ore))) {
      this.ore = null;
      this.retarget = 0;
    }
    const elsewhere = (rock: Rock) => sim.extraFields.length > 0 && !sim.rockIn(field, rock);
    if (this.rock && (!sim.rocks.includes(this.rock) || elsewhere(this.rock))) {
      this.rock = null;
      this.retarget = 0;
    }
    if (this.retarget > 0) return;
    this.retarget = RETARGET_SECONDS;

    const previousOre = this.ore;
    const previousRock = this.rock;
    this.ore = null;
    let best = ORE_SIGHT;
    for (const ore of sim.ores) {
      // Loose ore inside a place set to keep out, or in flammable cloud, is left: it's never its only choice.
      if (this.ignored.has(ore) || this.leavesForPlayer(sim, ore) || sim.keptOutOfMining(ore.x, ore.y)) continue;
      const distance = Math.hypot(ore.x - ship.x, ore.y - ship.y);
      if (distance < best && !this.leavesForTraffic(sim, ore)) {
        best = distance;
        this.ore = ore;
      }
    }

    // Stays with its rock until the rock breaks, instead of wandering between them. Only
    // its own field's: another field's rocks are a trip, not a target.
    if (!this.rock) {
      // A rock inside a place set to keep out, or in flammable cloud, only when its field has no other
      // (`docs/navigation-plan.md`; `docs/cloud-hazards-plan.md`, step 3).
      best = Infinity;
      let kept: Rock | null = null;
      let keptBest = Infinity;
      for (const rock of sim.rocks) {
        if (this.ignored.has(rock) || elsewhere(rock)) continue;
        const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.radius;
        // Nearer than neither pick so far: no need to ask where it lies.
        if (distance >= best && distance >= keptBest) continue;
        // One kept out is only ever the fallback, however near.
        if (sim.keptOutOfMining(rock.x, rock.y)) {
          if (distance < keptBest) {
            keptBest = distance;
            kept = rock;
          }
          continue;
        }
        if (distance < best) {
          best = distance;
          this.rock = rock;
        }
      }
      if (!this.rock) this.rock = kept;
    }
    // With nothing else left, what it gave up on is worth another try.
    if (!this.rock && sim.rocks.length > 0) this.ignored = new WeakSet();
    if (this.ore !== previousOre || this.rock !== previousRock) this.targetAge = 0;
  }

}

/**
 * A place a course follows. The order holds it by reference and reads where it is now, so
 * the destination stays at a fixed spot in the place's own axes while it moves and turns.
 * A Poi or a Deposit, by shape: where it is now and last tick, and how it's turned, if it turns.
 */
export interface CourseTarget {
  x: number;
  y: number;
  px: number;
  py: number;
  rotation?: number;
  prevRotation?: number;
}

/** Where in the place's own axes the course ends, and how short of the centre it stops. */
interface CourseFollow {
  poi: CourseTarget;
  ox: number;
  oy: number;
  slack: number;
}

interface ClickOrder {
  /**
   * The destination. The sim moves and carries it like any loose body, so a spot at rest
   * stays put against whatever carries things there, and a drawn velocity drifts it on.
   * A course instead reads its place live, through `follow`.
   */
  spot: Body;
  /** The place this course flies to and keeps, in place of a carried spot. */
  follow?: CourseFollow;
  /** The spot was given a velocity of its own. */
  drifts: boolean;
  /** Flies to the destination. Without it the order only stops or turns, where the ship is. */
  move: boolean;
  /** The facing held whenever no burn needs the nose, or null to leave the nose be. */
  face: number | null;
  stage: "flying" | "stopping" | "settling" | "facing";
  /** Reached its spot while settling, so from then on it only stops. */
  landed?: boolean;
  /** A hull without side thrusters has begun the one brake that ends it on its spot. */
  braking?: boolean;
  closest: number;
  stuck: number;
  /** How far the move had to go when it was ordered, for scaling its top speed. */
  trip?: number;
  /** Flies the straight line whatever is in the way, even with the route planner. */
  straight?: boolean;
  /** Tow control's hand-over: the station the rock in the clamp is to be given to. */
  deliver?: Poi;
  /** Tow control's block: the project the block in the clamp is to be set into. */
  place?: Project;
}

/** The ship's status word while its course heads into a question mark (`docs/uncharted-plan.md`). */
export const UNCHARTED_AHEAD = "Uncharted ahead";

/** Seconds between looks for a question mark ahead: well inside how long the status word shows. */
const UNCHARTED_LOOK_EVERY = 0.5;

/** The most corners the chart draws on a planned course: enough for an arc round a body and a few places. */
const COURSE_CORNERS = 40;

/** A click move's speed ceiling, as a share of the peak it would reach burning full to the halfway point. */
const TRIP_CEILING = 0.75;

/**
 * A click move's top speed when the pilot has picked one, in units a second. `trip` isn't in
 * here: it's the trip's own rule, which is the default.
 */
const CLICK_SPEED_CAPS: Record<string, number> = { "400": 400, "200": 200, "100": 100, "50": 50 };

/**
 * How much of its top speed a click move holds to, when the pilot has picked one: a share, 0 to
 * 1, of the speed limit. `limit` isn't in here: it's the whole limit.
 */
const CLICK_SPEED_SHARES: Record<string, number> = { limit: 1, "75": 0.75, "60": 0.6, "40": 0.4 };

/**
 * Carries out the player's orders: fly to a spot (rotate, thrust, coast, rotate to stop,
 * thrust), leave it drifting at a drawn speed, stop, or hold a facing. Flight keys take over
 * while held, and the order picks up again from wherever the ship is once they're let go.
 */
export class ClickPilot extends ShipPilot {
  /**
   * The places the player's own pilot goes round (`docs/navigation-plan.md`, step 2): a course only
   * with Autopilot II, a click move only with the Route planner and not a straight one. Plain
   * Autopilot and a plain click fly straight through every place. The destination's place is left
   * out, so a course or click into a place goes in.
   */
  protected override avoiding(sim: Sim, destination: { x: number; y: number }): readonly NavObstacle[] {
    const { order, ship } = this;
    if (!order?.move) return [];
    const plans = order.follow
      ? sim.autopilotOf(ship) === "autopilot2"
      : ship.parts.has("clickRoute") && !order.straight && !order.deliver && !order.place;
    return plans ? sim.navObstaclesFor(destination, true) : [];
  }

  /** The player's pilots plan only round what the chart has (`docs/uncharted-plan.md`). */
  protected override plansCharted(): boolean {
    return true;
  }

  /**
   * The course's planned way for the chart: the ship, each corner round what's in the way, then
   * where it's headed. Only an Autopilot II course has one; null otherwise, and the chart draws
   * the straight line. It follows the corners the pilot will steer for, one after another.
   */
  plannedCourse(sim: Sim): { x: number; y: number }[] | null {
    const { order, ship } = this;
    if (!order?.follow || sim.autopilotOf(ship) !== "autopilot2") return null;
    const target = this.courseSpot(order.follow);
    const avoid = this.avoiding(sim, target);
    const points = [{ x: ship.x, y: ship.y }];
    let at = points[0];
    for (let step = 0; step < COURSE_CORNERS; step++) {
      const corner = sim.cornerToward(at.x, at.y, target.x, target.y, this.loadReach(), avoid, true, true);
      if (!corner || Math.hypot(corner.x - at.x, corner.y - at.y) < 1) break;
      points.push(corner);
      at = corner;
    }
    points.push({ x: target.x, y: target.y });
    return points;
  }

  /** Sim time of the last look for question marks ahead, so it isn't worked out every tick. */
  private unchartedLook = -Infinity;

  /**
   * On a course, the ship's status word says "Uncharted ahead" while the next stretch of its way
   * enters a question-mark circle (`docs/uncharted-plan.md`): as far ahead as `routeAround` looks,
   * toward the next corner it steers for. The course still flies.
   */
  private warnUncharted(sim: Sim, target: Mover, speed: number): void {
    if (Math.abs(sim.now - this.unchartedLook) < UNCHARTED_LOOK_EVERY) return;
    this.unchartedLook = sim.now;
    const circles = uncharted(sim);
    // Once the way ahead is clear again, the word goes at once rather than fading out.
    const clear = (): void => {
      if (sim.note?.text === UNCHARTED_AHEAD) sim.note = null;
    };
    if (circles.length === 0) return clear();
    const { ship } = this;
    const toward = sim.cornerToward(ship.x, ship.y, target.x, target.y, this.loadReach(), this.avoiding(sim, target), true, true) ?? target;
    const length = Math.hypot(toward.x - ship.x, toward.y - ship.y);
    if (length < 1) return clear();
    const reach = Math.min(length, Math.max(AVOID_LOOK_AHEAD, this.stoppingDistance(sim, speed)));
    const end = { x: ship.x + ((toward.x - ship.x) / length) * reach, y: ship.y + ((toward.y - ship.y) / length) * reach };
    if (crossesUncharted([ship, end], circles)) sim.say(UNCHARTED_AHEAD);
    else clear();
  }

  /** The player's own pilot isn't told about micro asteroids: it flies at the speed it was given. */
  protected override knowsGrit(): boolean {
    return false;
  }

  private order: ClickOrder | null = null;
  /** Seconds until the order takes back over from the keys. */
  private handsOff = 0;
  /** A delivery is holding off by the pad while the refinery works another rock. */
  private towWait = false;
  /** How near the refinery pad a delivery lets go of its rock: close enough to be a hand-over. */
  private get handOverReach(): number {
    return HAND_OVER_REACH;
  }

  get active(): boolean {
    return this.order !== null;
  }

  /** Whether the order is a course for a place, rather than a click order in the world. */
  get isCourse(): boolean {
    return !!this.order?.follow;
  }

  /** Has an order and is flying it, not waiting out the player's hands on the keys. */
  get flying(): boolean {
    return this.order !== null && this.handsOff <= 0;
  }

  /** What the order is doing, in words for the display. */
  get task(): string {
    const { order } = this;
    if (!order) return "";
    if (this.handsOff > 0) return "waiting for the keys";
    if (order.deliver) return this.towWait ? "waiting for the refinery" : "delivering";
    if (order.place) return "placing";
    if (order.follow) return order.stage === "flying" ? "on course" : "coming in";
    return order.stage;
  }

  /** Where a flight leads right now, or null without one. */
  target(): Mover | null {
    const { order } = this;
    if (!order?.move) return null;
    return order.follow ? this.courseSpot(order.follow) : order.spot;
  }

  /** The destination for the sim to move and carry, or null without an order. */
  get spot(): Body | null {
    return this.order?.spot ?? null;
  }

  /** Whether the destination drifts along rather than staying put. */
  get drifting(): boolean {
    return !!this.order?.move && this.order.drifts;
  }

  /** The facing the order holds, or null. */
  facing(): number | null {
    return this.order?.face ?? null;
  }

  /**
   * Flies to a world spot. With a drawn velocity the spot moves on after the order and
   * the ship ends up moving along with it. The drawn velocity is on top of the ship's own,
   * or with `absolute`, against whatever carries things at the spot. A drawn facing
   * carries over from the order before.
   */
  moveTo(_sim: Sim, x: number, y: number, vx = 0, vy = 0, absolute = false, straight = false): void {
    const { ship } = this;
    const drifts = vx !== 0 || vy !== 0;
    const base = drifts && !absolute ? ship : { vx: 0, vy: 0 };
    this.order = {
      spot: { x, y, px: x, py: y, vx: base.vx + vx, vy: base.vy + vy },
      drifts,
      move: true,
      face: this.order?.face ?? null,
      stage: "flying",
      closest: Infinity,
      stuck: 0,
      trip: Math.hypot(x - ship.x, y - ship.y),
      straight,
    };
    this.handsOff = 0;
  }

  /**
   * Sets a course for a place, ending `slack` short of its centre (or at the spot `ox, oy`
   * in its own axes, for a dock). The course chases the place as it moves and turns.
   */
  travelTo(poi: CourseTarget, ox = 0, oy = 0, slack = 0): void {
    this.order = {
      spot: { x: poi.x, y: poi.y, px: poi.px, py: poi.py, vx: 0, vy: 0 },
      follow: { poi, ox, oy, slack },
      drifts: false,
      move: true,
      face: this.order?.face ?? null,
      stage: "flying",
      closest: Infinity,
      stuck: 0,
    };
    this.handsOff = 0;
  }

  /** A station's way in has moved: a course set for the spot off it goes to where it is now, in the station's axes. */
  dockMoved(poi: Poi, at: { x: number; y: number }): void {
    const follow = this.order?.follow;
    if (follow?.poi === poi) Object.assign(follow, { ox: at.x, oy: at.y });
  }

  /** Where the course's place is now, and was a tick ago, at the order's spot in its axes. */
  private courseSpot(follow: CourseFollow): Mover {
    const { poi } = follow;
    if (follow.ox === 0 && follow.oy === 0) return poi;
    return poiSpot(poi as Poi, follow.ox, follow.oy);
  }

  /**
   * Tow control's hand-over: flies the pair to a station's refinery pad and lets the rock in the
   * clamp go there. The order ends when the rock is handed over, or the player orders something
   * else; either way the rock stays in the clamp until it's really let go of.
   */
  deliverTo(poi: Poi): void {
    const { ship } = this;
    const local = padOf(poi, "refinery pad") ?? { x: 0, y: 0 };
    const pad = poiSpot(poi, local.x, local.y);
    this.order = {
      spot: { x: pad.x, y: pad.y, px: pad.x, py: pad.y, vx: 0, vy: 0 },
      deliver: poi,
      drifts: false,
      move: true,
      face: this.order?.face ?? null,
      stage: "flying",
      closest: Infinity,
      stuck: 0,
      trip: Math.hypot(pad.x - ship.x, pad.y - ship.y),
    };
    this.handsOff = 0;
    this.towWait = false;
  }

  /**
   * Tow control's block: flies the pair to a project's site and lets the block in the clamp go
   * there. The order ends when the block is let go of, or the player orders something else.
   */
  placeTo(sim: Sim, project: Project): void {
    const { ship } = this;
    const at = sim.siteSpot(project);
    this.order = {
      spot: { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0 },
      place: project,
      drifts: false,
      move: true,
      face: this.order?.face ?? null,
      stage: "flying",
      closest: Infinity,
      stuck: 0,
      trip: Math.hypot(at.x - ship.x, at.y - ship.y),
    };
    this.handsOff = 0;
  }

  /**
   * The delivery, tick by tick: closes on the pad and lets the rock go once it's there, slow and
   * on a clear line. While the refinery works another rock it holds off clear of the pad and
   * says so, and hands over as soon as the pad is free.
   */
  private handOver(sim: Sim, order: ClickOrder): void {
    const { ship } = this;
    const base = sim.baseOf(order.deliver!);
    // Nothing to hand over, or nowhere to hand it: the order is done. The rock stays held.
    if (!base || !ship.tow || isBlock(ship.tow) || !ship.parts.has("towControl")) {
      this.cancel();
      return;
    }
    const spot = sim.handOverTo(ship, base);
    this.towWait = spot.busy;
    if (spot.done) {
      this.cancel();
      return;
    }
    if (spot.busy) sim.say("Waiting for the refinery");
    // The pad, or clear of it while another rock is being pulled in there.
    order.spot = { x: spot.x, y: spot.y, px: spot.px, py: spot.py, vx: 0, vy: 0 };
    this.travel(sim, order.spot, 0, 0, null);
  }

  /**
   * A block placed at its project's site, tick by tick: closes on the site and lets the block go
   * there once it's close and slow. The order is done when the block is let go of, or the project
   * finishes before it arrives.
   */
  private placeBlock(sim: Sim, order: ClickOrder): void {
    const { ship } = this;
    const project = order.place!;
    const held = ship.tow;
    if (!held || !isBlock(held) || !ship.parts.has("towControl") || !sim.siteOpen(project)) {
      this.cancel();
      return;
    }
    const at = sim.siteTarget(project);
    const slow = Math.hypot(held.vx, held.vy) <= sim.tuning.clampSpeed;
    const near = Math.hypot(ship.x - at.x, ship.y - at.y) <= this.handOverReach;
    if (slow && near) {
      sim.releaseTow(ship);
      this.cancel();
      return;
    }
    order.spot = { ...at, vx: 0, vy: 0 };
    this.travel(sim, at, 0, 0, null);
  }

  /**
   * Corrects the destination's drift by a small velocity, without starting over. Says the
   * same thing whatever the ship is doing, since it's measured against the destination.
   */
  nudge(vx: number, vy: number): boolean {
    const { order } = this;
    // A course's destination is its place, not a spot a drift can be drawn onto.
    if (!order?.move || order.follow) return false;
    order.spot.vx += vx;
    order.spot.vy += vy;
    order.drifts = true;
    // Flies again from wherever it is, so it ends up matching the new drift.
    order.stage = "flying";
    order.closest = Infinity;
    order.stuck = 0;
    return true;
  }

  /** Comes to rest against whatever carries things where the ship is. */
  stop(_sim: Sim): void {
    this.order = {
      spot: this.restingSpot(),
      drifts: false,
      move: false,
      face: this.order?.face ?? null,
      stage: "stopping",
      closest: Infinity,
      stuck: 0,
    };
    this.handsOff = 0;
  }

  /**
   * Holds a facing: for the rest of a move, during coasts and after arriving. Without a
   * move it just turns there.
   */
  face(_sim: Sim, angle: number): void {
    if (this.order) {
      this.order.face = angle;
      return;
    }
    this.order = {
      spot: this.restingSpot(),
      drifts: false,
      move: false,
      face: angle,
      stage: "facing",
      closest: Infinity,
      stuck: 0,
    };
    this.handsOff = 0;
  }

  /** The player is on the keys: they fly, and the order waits until they've let go a while. */
  handsOn(): void {
    if (!this.order) return;
    if (this.handsOff <= 0) {
      this.clearControls();
      this.ship.controls.stabilize = true;
    }
    this.handsOff = HANDS_OFF_SECONDS;
  }

  cancel(): void {
    this.order = null;
    this.handsOff = 0;
    this.towWait = false;
    this.burning = false;
    this.thrusting = false;
    this.clearControls();
    this.ship.controls.stabilize = true;
  }

  /** A spot at rest where the ship is now. */
  private restingSpot(): Body {
    const { x, y } = this.ship;
    return { x, y, px: x, py: y, vx: 0, vy: 0 };
  }

  private clearControls(): void {
    const { controls } = this.ship;
    controls.thrust = 0;
    controls.strafe = 0;
    controls.turn = 0;
    controls.retro = false;
    controls.stabilize = false;
  }

  update(sim: Sim): void {
    const { order, ship } = this;
    if (!order) return;
    const stopping = order.stage === "stopping" || order.stage === "settling";
    const flown = order.follow ? sim.autopilotOf(ship) !== null : ship.parts.has(order.move || stopping ? "clickMove" : "clickTurn");
    if (!flown) {
      this.cancel();
      return;
    }
    // Whatever turns the ship turns the nose's goal too.
    if (order.face !== null) order.face += ship.carriedTurn;

    if (this.handsOff > 0) {
      // The keys fly. Once they're let go, the order plans again from wherever that left it.
      this.handsOff -= TICK;
      if (order.move) order.stage = "flying";
      order.closest = Infinity;
      order.stuck = 0;
      this.burning = false;
      this.thrusting = false;
      return;
    }

    this.clearControls();
    this.correctingDirectly = false;
    // A course waits for drones that are out (`docs/drone-bay-plan.md`): they're called in, and it
    // goes once they're home or can't come. Waiting isn't being stuck.
    if (order.follow && sim.dronesAway(ship)) {
      sim.recallDrones(ship);
      order.closest = Infinity;
      order.stuck = 0;
      return;
    }
    // Tow control's hand-over runs the pair in to the pad itself, and ends the order when done.
    if (order.deliver) {
      this.handOver(sim, order);
      return;
    }
    if (order.place) {
      this.placeBlock(sim, order);
      return;
    }
    const target = order.follow ? this.courseSpot(order.follow) : order.spot;
    const distance = Math.hypot(target.x - ship.x, target.y - ship.y);
    const { vx, vy } = this.relativeVelocity(target);
    const speed = Math.hypot(vx, vy);

    // Settling makes no headway on purpose once it's on the spot, so that isn't being stuck.
    if (order.move && order.stage !== "settling") {
      if (distance < order.closest - CLICK_PROGRESS) {
        order.closest = distance;
        order.stuck = 0;
      }
      order.stuck += TICK;
      if (order.stuck > CLICK_STUCK_SECONDS) {
        this.cancel();
        return;
      }
    }

    if (order.stage === "flying") {
      if (order.follow) {
        const at = distance - order.follow.slack;
        if (at < ARRIVE_DISTANCE && speed < ARRIVE_SPEED) order.stage = "stopping";
        else {
          this.travel(sim, target, order.follow.slack, 0, null);
          this.warnUncharted(sim, target, speed);
        }
      } else if (distance < ARRIVE_DISTANCE && speed < ARRIVE_SPEED) {
        order.stage = "stopping";
      } else {
        // With the Route planner, round any place it goes round; without, `flyRound` is `flyTo`.
        this.flyRound(sim, target, 0, 0, null);
      }
    }
    // A hull that has to turn round to brake doesn't stop the moment it is in range: it
    // coasts in and makes that one turn and one burn, so the last of the way is flown rather
    // than eased. See `coastIn`.
    if (this.coastsIn(order) && order.stage === "stopping") {
      if (this.coastIn(sim, order, distance, vx, vy, target)) return;
    }
    if (order.stage === "stopping") {
      // Either way it trims what speed is left: to rest, or to exactly the drawn drift.
      if (speed < STOPPED_SPEED) order.stage = "settling";
      // The retro switch stops dead against the POI, not against a drifting spot.
      else if (order.drifts) this.steer(sim, -vx, -vy, STOPPED_SPEED, order.face);
      else this.brake(sim, -vx, -vy, STOPPED_SPEED, order.face);
    }
    if (order.stage === "settling") this.settle(sim, order, target, distance, vx, vy);
    if (order.stage === "facing") {
      const { face } = order;
      if (face === null) {
        this.cancel();
        return;
      }
      const off = Math.abs(wrapAngle(face - ship.angle));
      if (off < FACING_ANGLE && Math.abs(ship.spin) < FACING_SPIN) this.cancel();
      else this.turnTo(sim, face);
    }
  }

  /** A plain click move on a hull with no side thrusters: the one that has to turn to brake. */
  private coastsIn(order: ClickOrder): boolean {
    const { ship } = this;
    if (order.follow || !order.move || order.drifts || hasSubtype(ship, "strafe")) return false;
    // Coasting in means the line to the spot stays a line, with the same motion carrying the
    // ship and everything around it. A deposit's ring swings it by itself, and a POI's carry
    // fades with distance, and either way that line turns as the ship comes in. The ease flies
    // those, the way it always has.
    if (ship.frameShare > 0 && ship.frameShare < 1) return false;
    return ship.frame === null || ship.frame.name !== "field deposit";
  }

  /**
   * How a hull without side thrusters is stopped. It can only push along its nose, so stopping
   * means putting the nose against its motion and burning, and that turn takes seconds the
   * hull spends coasting. So the move coasts in at the speed it came in at, until the turn and
   * the burn together end it on its spot, and takes the one brake from there.
   *
   * The older way, stopping as soon as it was in range and easing the rest of the way, turned
   * the nose for every flicker of the correction. A hull with nothing to damp a spin tumbled
   * there instead: twenty to forty seconds of it, and the order never finished
   * (docs/dock-click-plan.md, finding 2).
   */
  private coastIn(sim: Sim, order: ClickOrder, off: number, vx: number, vy: number, target: Mover): boolean {
    const { ship } = this;
    const speed = Math.hypot(vx, vy);
    if (!order.braking) {
      // On the spot already, or nothing to brake: the settle eases it the way it always has.
      if (off < LANDING_TURNING || speed < REST_SPEED) return false;
      // The nose has to come round against the motion first, and the hull coasts while it
      // does, so the brake starts where the turn and the burn end it on its spot.
      const turn = (Math.abs(wrapAngle(Math.atan2(-vy, -vx) - ship.angle)) / Math.PI) * this.flipSeconds(sim);
      const accel = this.drive.pushOf(sim, "thrusterMain");
      const closing = (vx * (target.x - ship.x) + vy * (target.y - ship.y)) / (off || 1);
      // Passing it without touching it: brake anyway, so the ship ends near its spot. Coasting
      // in, the nose keeps coming round against the motion, ready for the one brake.
      if (closing > 0 && off > speed * turn + (speed * speed) / (2 * accel)) {
        this.turnTo(sim, Math.atan2(-vy, -vx));
        return true;
      }
      order.braking = true;
    }
    this.brake(sim, -vx, -vy, LANDING_SPEED, order.face);
    if (speed >= LANDING_SPEED) return true;
    // Stopped. Within reach of its spot is landed; a hull that can't hover needs a wider
    // reach than one that can, and a few units of a click isn't worth more turning for.
    if (off <= BRAKE_MISS) {
      order.stage = "facing";
      return true;
    }
    return false;
  }

  /**
   * The last few units of speed, trimmed away at part throttle: a move eases onto its spot,
   * and either way the ship ends at rest against what carries it. Once on the spot it only
   * stops, wherever that leaves it.
   */
  private settle(sim: Sim, order: ClickOrder, target: Mover, distance: number, vx: number, vy: number): void {
    // A course stops `slack` short of its place, so the distance left is less the slack.
    const slack = order.follow?.slack ?? 0;
    const off = Math.max(0, distance - slack);
    // Without side thrusters it eases in more gently and lands less exactly: slow enough
    // that the drift while it turns around to brake stays inside the landing circle.
    const direct = hasSubtype(this.ship, "strafe");
    const flip = this.flipSeconds(sim);
    const landing = direct ? SETTLED_DISTANCE : LANDING_TURNING;
    if (off < landing && Math.hypot(vx, vy) < LANDING_SPEED) order.landed = true;
    // A drifting destination isn't eased onto, just matched: it carries on moving.
    const easing = order.move && !order.drifts && !order.landed;
    let wantX = 0;
    let wantY = 0;
    if (easing) {
      const rate = direct ? EASE_RATE : 1 / (EASE_FLIPS * flip);
      const floor = direct ? EASE_FLOOR : landing / flip;
      const speed = Math.min(EASE_SPEED, Math.max(floor, off * rate));
      wantX = ((target.x - this.ship.x) / distance) * speed;
      wantY = ((target.y - this.ship.y) / distance) * speed;
    }
    const needX = wantX - vx;
    const needY = wantY - vy;
    if (!easing && Math.hypot(needX, needY) < REST_SPEED) {
      order.stage = "facing";
      return;
    }
    const most = EASE_ACCELERATION * TICK;
    const need = Math.hypot(needX, needY);
    const share = need > most ? most / need : 1;
    this.trim(sim, needX * share, needY * share, order.face);
  }

  /**
   * Makes a small velocity change this tick at part throttle, so it gets just what it asks
   * for. Thrusters pointing the right way do it without turning; otherwise the nose turns to
   * it, and gives what it can along the way.
   */
  private trim(sim: Sim, needX: number, needY: number, hold: number | null): void {
    const { ship } = this;
    const throttle = (change: number, full: number) => Math.max(-1, Math.min(1, change / full));
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const forward = needX * cos + needY * sin;
    const side = -needX * sin + needY * cos;
    // What each thruster really gives in a tick, as fitted: four mains push four times one.
    const full = (role: Parameters<Drive["pushOf"]>[1]) => this.drive.pushOf(sim, role) * TICK;
    const strafes = full("thrusterStrafeRight") > 0 || full("thrusterStrafeLeft") > 0;
    const reverses = full("thrusterReverse") > 0;
    if (strafes && (forward >= 0 || reverses)) {
      ship.controls.thrust = throttle(forward, full(forward >= 0 ? "thrusterMain" : "thrusterReverse"));
      ship.controls.strafe = throttle(side, full(side >= 0 ? "thrusterStrafeRight" : "thrusterStrafeLeft"));
      this.turnTo(sim, hold ?? ship.angle);
      return;
    }
    const needAngle = Math.atan2(needY, needX);
    const backward = needAngle + Math.PI;
    const useReverse =
      reverses && Math.abs(wrapAngle(backward - ship.angle)) < Math.abs(wrapAngle(needAngle - ship.angle));
    const burnAngle = useReverse ? backward : needAngle;
    this.turnTo(sim, burnAngle);
    const off = Math.abs(wrapAngle(burnAngle - ship.angle));
    if (off >= TRIM_ANGLE) return;
    // Only the part along the nose; what's left over waits for the next turn.
    const along = Math.hypot(needX, needY) * Math.cos(off);
    ship.controls.thrust = (useReverse ? -1 : 1) * throttle(along, full(useReverse ? "thrusterReverse" : "thrusterMain"));
  }

  protected override speedLimitHere(sim: Sim): number {
    // A course is in it for the distance: the burn out and brake in set the pace, and the
    // cap only keeps a crossing between stars sane.
    if (this.order?.follow) return sim.tuning.autopilotSpeed;
    // A click move's ceiling comes from the trip: full thrust to the halfway point and brake
    // for the rest peaks at sqrt(accel * distance), and it stays at 75% of that. A top speed
    // the pilot has picked holds it lower still.
    const accel = this.drive.pushOf(sim, "thrusterMain");
    const peak = Math.sqrt(accel * (this.order?.trip ?? 0));
    const scaled = peak * TRIP_CEILING;
    return Math.min(sim.tuning.autopilotSpeed, scaled, this.speedCap());
  }

  /** The top speed a click move holds to, from the pilot's pick: the trip's own rule unless they set one. */
  private speedCap(): number {
    return CLICK_SPEED_CAPS[pickOf(this.ship.tweaks, "clickMove", "topSpeed")] ?? Infinity;
  }

  /**
   * How much of that top speed a click move holds to, from the pilot's pick. A flight stops
   * burning once it's this close to its speed, so the pick is the speed it settles at: 60%
   * unless the pilot asked for more or less.
   */
  protected override coastShare(_sim: Sim): number {
    return CLICK_SPEED_SHARES[pickOf(this.ship.tweaks, "clickMove", "relativeSpeed")] ?? COAST_SHARE;
  }

  /**
   * Straight at the spot, whatever is in the way, unless it has the route planner or a course.
   * A click on a station's pad is the one straight line that isn't: from the far side of the
   * station it runs through the solid box, so it takes the ring round the station it is going
   * to. Rocks stay out of it, so an order without the planner decides a line and keeps it.
   */
  protected override routeAround(
    sim: Sim,
    target: { x: number; y: number; px: number; py: number },
    exclude: object | null,
  ): { x: number; y: number } {
    const { ship } = this;
    if ((ship.parts.has("clickRoute") && !this.order?.straight) || this.order?.follow) return super.routeAround(sim, target, exclude);
    if (!this.order?.straight && sim.insideStation(ship) === null && sim.docks.some((station) => aimsAtDock(sim, station, target))) {
      return super.routeAround(sim, target, exclude, false);
    }
    // A hand-over goes to a pad on the far side of the station, so it goes round it as a dock's
    // berth does. The load comes with it, so rocks are given room too.
    if (this.order?.deliver && sim.docks.some((station) => aimsAtPad(station, target))) {
      return super.routeAround(sim, target, exclude);
    }
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const distance = Math.hypot(dx, dy) || 1;
    return { x: dx / distance, y: dy / distance };
  }

  /**
   * A drawn facing, or else gets ready for the braking burn: nose against the motion, or along
   * it with the reverse to burn, whichever way the drive's trip profile brakes from this speed.
   */
  protected override drawnFacing(): number | null {
    return this.order?.face ?? null;
  }

  protected override coastNose(sim: Sim, vx: number, vy: number): number | null {
    if (this.order && this.order.face !== null) return this.order.face;
    if (Math.hypot(vx, vy) < COAST_TURN_SPEED) return null;
    const braking = Math.atan2(-vy, -vx);
    const speed = Math.hypot(vx, vy);
    return this.drive.brakeWay(sim, speed, { x: vx / speed, y: vy / speed }) === "thrusterReverse" ? braking + Math.PI : braking;
  }
}

/** How close it gets to a target before it stops closing in. */
const FIGHT_DISTANCE = 300;
const PATROL_TRIES = 8;
/** Close enough to a spot it was checking. */
const SPOT_REACHED = 120;
/** Keeps moving through patrol points rather than stopping at each. */
const PATROL_PASS_SPEED = 60;
const PATROL_GIVE_UP_SECONDS = 60;
const HOME_SLACK = 50;
/** How long it chases one piece of ore before trying another. */
const ORE_GIVE_UP_SECONDS = 30;

/**
 * A pirate or a defender. It looks where its nose points and chases what it sees.
 * When that leaves its view it goes to where it last saw it, then back to patrolling
 * the field. A pirate hunts any ship. A defender hunts pirates, and goes to ships under fire.
 */
export class FighterPilot extends ShipPilot {
  /** What it's doing, in words for the display. */
  task = "patrolling";
  private target: Ship | null = null;
  /** How long each ship has been in view, rising in view and falling out of it. */
  private spotting = new WeakMap<Ship, number>();
  /** How long its target has been out of the cone in a row, in view all the while. */
  private outOfCone = 0;
  private lastSeen: { poi: Poi; x: number; y: number } | null = null;
  private patrol: { poi: Poi; x: number; y: number } | null = null;
  private patrolAge = 0;
  private wrecks = 0;
  private headingHome = false;
  private ore: Ore | null = null;
  private oreAge = 0;
  private ignoredOre = new WeakSet<object>();
  private rock: Rock | null = null;
  private rockAge = 0;
  private ignoredRocks = new WeakSet<object>();
  /** Where the gun's lead on the target is, while the gun owns the nose; null when the drive has it. */
  private look: number | null = null;

  /**
   * Nothing on its mind but its round: no target, nobody to look for, no call to answer and
   * no loose ore to pick up. Only then can it be a record.
   */
  get calm(): boolean {
    return this.target === null && this.lastSeen === null && this.ore === null && this.task !== "responding";
  }

  /** After a ship or looking for one, or answering a call: anything but its round. */
  get fighting(): boolean {
    return this.target !== null || this.lastSeen !== null || this.task === "responding";
  }

  /** The ship it's attacking, or null. */
  get quarry(): Ship | null {
    return this.target;
  }

  /** Going home to sell or be repaired. */
  get isHeadingHome(): boolean {
    return this.headingHome;
  }

  /** Chasing a ship, it forgets the micro asteroids and pays for it. */
  protected override knowsGrit(): boolean {
    return this.target === null;
  }

  /** The field it keeps watch over: a defender's is the one by its base; one keeping to a spawn point watches that. */
  patrolField(sim: Sim): MiningField {
    // One that keeps to a spawn point patrols round it, as long as the layout has it.
    const post = this.ship.post !== undefined ? sim.spawnArea(this.ship.post) : null;
    if (post) return post;
    if (this.ship.faction === "defender") {
      const home = sim.homeBaseOf(this.ship).body;
      return sim.miningFieldAt(home.x, home.y);
    }
    return sim.miningFields()[0];
  }

  /** Done with its load: it takes it home. */
  headHome(): void {
    this.headingHome = true;
  }

  /** Home with its load sold and its hull seen to, as far as it could pay. */
  cameHome(): void {
    this.headingHome = false;
  }

  /**
   * A record turned back into a ship: what it was doing as a record isn't anything it
   * remembers as a ship, so it picks its next rock and patrol spot afresh.
   */
  wake(): void {
    this.patrol = null;
    this.rock = null;
    this.ore = null;
    this.look = null;
  }

  /** Woken out of view by catching sight of a ship: it goes after it as if just spotted. */
  spot(sim: Sim, other: Ship): void {
    this.spotting.set(other, sim.tuning.detectSeconds);
    this.remember(sim, other.x, other.y);
  }

  /** Whether it goes after a ship when it sees one. */
  goesAfter(sim: Sim, other: Ship): boolean {
    return this.wants(sim, other);
  }

  /** Whether another ship is inside this one's cone of vision, in range, with no rock in the way. */
  sees(sim: Sim, other: Ship): boolean {
    const { ship } = this;
    const direction = Math.atan2(other.y - ship.y, other.x - ship.x);
    const off = Math.abs(wrapAngle(direction - ship.angle));
    if (off > ((sim.tuning.visionAngle / 2) * Math.PI) / 180) return false;
    return this.inView(sim, other);
  }

  /** How close it is to spotting a ship, from 0 to 1. */
  spotted(sim: Sim, other: Ship): number {
    if (this.target === other) return 1;
    const { detectSeconds } = sim.tuning;
    if (detectSeconds <= 0) return 0;
    return Math.min(1, (this.spotting.get(other) ?? 0) / detectSeconds);
  }

  update(sim: Sim): void {
    const { ship } = this;
    const { controls } = ship;
    controls.thrust = 0;
    controls.strafe = 0;
    controls.turn = 0;
    controls.fire = false;
    controls.retro = false;
    controls.stabilize = false;
    this.correctingDirectly = false;
    this.look = null;
    this.payWhenRich(sim);

    // A rebuilt ship starts over, with nothing to remember.
    if (ship.wrecks !== this.wrecks) {
      this.wrecks = ship.wrecks;
      this.target = null;
      this.outOfCone = 0;
      this.lastSeen = null;
      this.patrol = null;
      this.headingHome = false;
      this.ore = null;
      this.rock = null;
      ship.shotFrom = null;
    }

    // A shot from out of view is worth checking, whoever is under fire elsewhere.
    if (ship.shotFrom) {
      if (!this.target) this.remember(sim, ship.shotFrom.x, ship.shotFrom.y);
      ship.shotFrom = null;
    }

    // Its guns all dry, it's no use in a fight or to a call: it breaks off and goes home for more.
    if (this.shouldRetreat(sim) || sim.outOfAmmo(ship)) {
      this.target = null;
      this.outOfCone = 0;
      this.lastSeen = null;
      this.headingHome = true;
      if (this.goHome(sim)) return;
    }

    this.chooseTarget(sim);
    if (this.target) {
      this.fight(sim, this.target);
      return;
    }
    if (this.lastSeen) {
      this.search(sim);
      return;
    }
    const distress = sim.distress;
    // A defender answers a call near its own base: the nearest base answers each call.
    const ours = (other: Ship) => sim.nearestDock(other.x, other.y) === sim.homeBaseOf(ship).body;
    if (ship.faction === "defender" && distress && distress.ship !== ship && ours(distress.ship)) {
      this.task = "responding";
      this.flyTo(sim, distress.ship, FIGHT_DISTANCE, PATROL_PASS_SPEED, null);
      return;
    }
    if (this.goHome(sim)) return;
    if (this.gather(sim)) return;
    if (ship.faction === "pirate" && this.mine(sim)) return;
    if (sim.oreIn(ship) > 0) {
      this.headingHome = true;
      this.goHome(sim);
      return;
    }
    this.fly(sim);
  }

  private get isPirate(): boolean {
    return this.ship.faction === "pirate";
  }

  /** A hurt pirate breaks off even mid-fight, as long as going home would get it fixed. */
  private shouldRetreat(sim: Sim): boolean {
    const { ship } = this;
    if (!this.isPirate || !sim.tuning.pirateRetreats || (ship.hull >= LOW_HULL && !sim.crippled(ship))) return false;
    return sim.oreIn(ship) > 0 || sim.canPayRepair(ship);
  }

  /** Whether a pirate should stay clear of a spot: it only goes under the guns on a chase. */
  private keepsClear(sim: Sim, x: number, y: number): boolean {
    return this.isPirate && sim.inGuardRange(x, y);
  }

  /** Goes home to sell a full load, repair a low hull or fill a low tank. Returns whether it's doing that. */
  private goHome(sim: Sim): boolean {
    const { ship } = this;
    const canPay = sim.oreIn(ship) > 0 || sim.canPayRepair(ship);
    if (sim.oreIn(ship) >= sim.deliveryLoad(ship) || ((ship.hull < LOW_HULL || sim.crippled(ship)) && canPay) || this.fuelLow(sim)) {
      this.headingHome = true;
    }
    // Its guns all dry: it breaks off and goes home for more, and waits there while there's none.
    if (sim.outOfAmmo(ship)) this.headingHome = true;
    // Dry at home with none to be had, it waits there rather than going back out.
    const busy = sim.oreIn(ship) > 0 || sim.canRepair(ship) || sim.outOfAmmo(ship);
    // A defender's home is its base: its service ring does for all it comes for.
    const station = this.isPirate && sim.pirateBase ? null : sim.homeBaseOf(ship).body;
    const ore = sim.oreIn(ship) > 0;
    const there = station ? this.servedAt(sim, station, ore) : sim.isHome(ship);
    if (there && busy) {
      this.task = "at home";
      ship.dockIdle = true;
      if (station) this.serveAt(sim, station, ore);
      else this.hold(sim, sim.homeOf(ship), sim.homeOf(ship, ship.faction, true));
      this.headingHome = true;
      return true;
    }
    if (there) this.headingHome = false;
    if (!this.headingHome) return false;
    this.task = "heading home";
    if (station) {
      this.serveAt(sim, station, ore);
      return true;
    }
    const home = sim.homeOf(ship);
    const before = sim.homeOf(ship, ship.faction, true);
    this.flyRound(sim, { x: home.x, y: home.y, px: before.x, py: before.y }, HOME_SLACK, 0, null);
    return true;
  }

  /** Flies through the nearest loose ore in range. Returns whether there is any. */
  private gather(sim: Sim): boolean {
    const { ship } = this;
    if (this.ore && !sim.ores.includes(this.ore)) this.ore = null;
    this.oreAge += TICK;
    if (this.ore && this.oreAge > ORE_GIVE_UP_SECONDS) {
      this.ignoredOre.add(this.ore);
      this.ore = null;
    }
    if (!this.ore) {
      let best = sim.tuning.visionRange;
      for (const ore of sim.ores) {
        if (this.ignoredOre.has(ore) || this.keepsClear(sim, ore.x, ore.y)) continue;
        const distance = Math.hypot(ore.x - ship.x, ore.y - ship.y);
        if (distance < best) {
          best = distance;
          this.ore = ore;
        }
      }
      this.oreAge = 0;
    }
    if (!this.ore) return false;
    this.task = "gathering";
    this.flyTo(sim, this.ore, 0, PASS_THROUGH_ORE_SPEED, this.ore);
    return true;
  }

  /** Works the nearest rock until it breaks. Returns whether there is one to work. */
  private mine(sim: Sim): boolean {
    const { ship } = this;
    if (this.rock && !sim.rocks.includes(this.rock)) this.rock = null;
    this.rockAge += TICK;
    if (this.rock && this.rockAge > GIVE_UP_SECONDS) {
      this.ignoredRocks.add(this.rock);
      this.rock = null;
    }
    if (!this.rock) {
      let best = Infinity;
      for (const rock of sim.rocks) {
        if (this.ignoredRocks.has(rock) || this.keepsClear(sim, rock.x, rock.y)) continue;
        const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.radius;
        if (distance < best) {
          best = distance;
          this.rock = rock;
        }
      }
      this.rockAge = 0;
    }
    if (!this.rock) return false;
    const stage = this.attack(sim, this.rock);
    this.task = stage === "shooting" ? "mining" : "to rock";
    return true;
  }

  private wants(sim: Sim, other: Ship): boolean {
    if (other === this.ship || other.hull <= 0 || sim.safeAtDock(other)) return false;
    // A pirate goes for cargo, or for whoever marked themselves by shooting one.
    if (this.ship.faction === "pirate") return sim.threatens(this.ship, other);
    return other.faction === "pirate" || other.wanted;
  }

  /** Stays on its target while it can see it. Otherwise the nearest thing in view long enough. */
  private chooseTarget(sim: Sim): void {
    const { ship } = this;
    if (this.target) {
      // The cone is for spotting: once it has a target it holds it while the target is in view,
      // even out of the cone, for as long as `keepTargetSeconds` (`docs/wanted-plan.md`, step 2).
      const inCone = this.sees(sim, this.target);
      const held = inCone || (this.inView(sim, this.target) && this.outOfCone < sim.tuning.keepTargetSeconds);
      if (this.wants(sim, this.target) && held) {
        this.outOfCone = inCone ? 0 : this.outOfCone + TICK;
        this.remember(sim, this.target.x, this.target.y);
        return;
      }
      // Gone from view. The last sight of it is what `lastSeen` already holds.
      this.target = null;
      this.outOfCone = 0;
    }
    let best = Infinity;
    for (const other of sim.ships) {
      if (!this.wants(sim, other)) {
        this.spotting.delete(other);
        continue;
      }
      const seen = this.sees(sim, other);
      const time = Math.max(0, (this.spotting.get(other) ?? 0) + (seen ? TICK : -TICK));
      this.spotting.set(other, time);
      // Nor on one inside a place set to keep out: the chase wins once it's on, but none starts there.
      if (!seen || time < sim.tuning.detectSeconds || this.keepsClear(sim, other.x, other.y) || sim.keptOut(other.x, other.y)) continue;
      const distance = Math.hypot(other.x - ship.x, other.y - ship.y);
      if (distance < best) {
        best = distance;
        this.target = other;
      }
    }
    if (this.target) {
      this.outOfCone = 0;
      this.remember(sim, this.target.x, this.target.y);
    }
  }

  private remember(sim: Sim, x: number, y: number): void {
    const poi = sim.nearestPoi(x, y);
    this.lastSeen = { poi, ...toPoiAxes(poi, x, y) };
  }

  /** Closes to fighting distance, and lets the gun own the nose once the target is in its reach. */
  private fight(sim: Sim, target: Ship): void {
    const { ship } = this;
    const { tuning } = sim;
    this.task = "attacking";
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const distance = Math.hypot(dx, dy) || 1;
    const { vx, vy } = this.relativeVelocity(target);
    // Its longest reaching gun, as the gun sits on the hull: a fighter's guns face the nose.
    const gun = pilotGun(tuning, ship, false);
    const flightTime = distance / gun.speed;
    const lead = Math.atan2(dy - vy * flightTime, dx - vx * flightTime);
    // The gun owns the nose once the turn onto its lead is done by the time it can fire: inside its
    // reach, less the ground it closes while coming round. Farther out the nose is the drive's, for
    // the approach or the run away.
    const reach = gun.reach * 0.9;
    const closing = Math.max(0, -(dx * vx + dy * vy) / distance);
    const turn = this.drive.turnTime(sim, Math.abs(wrapAngle(lead - ship.angle)));
    this.look = distance < reach - (Number.isFinite(turn) ? closing * turn : 0) ? lead : null;
    this.flyTo(sim, target, FIGHT_DISTANCE, 0, target);
    const aimedWithin = Math.atan2(SHIP_RADIUS * 2, distance);
    const lined = this.look !== null && Math.abs(wrapAngle(this.look - ship.angle)) < aimedWithin;
    ship.controls.fire = lined && distance < reach;
  }

  /** Goes to where it last saw something, looking that way. */
  private search(sim: Sim): void {
    const { ship } = this;
    const { poi, x, y } = this.lastSeen!;
    const spot = poiSpot(poi, x, y);
    if (Math.hypot(spot.x - ship.x, spot.y - ship.y) < SPOT_REACHED || this.keepsClear(sim, spot.x, spot.y)) {
      this.lastSeen = null;
      this.fly(sim);
      return;
    }
    this.task = "searching";
    this.flyTo(sim, spot, 0, PATROL_PASS_SPEED, null);
  }

  /** Flies from one random spot in the field to the next: a defender's is the one by its base. */
  private fly(sim: Sim): void {
    const { ship } = this;
    const { poi: field, radius } = this.patrolField(sim);
    this.task = "patrolling";
    this.patrolAge += TICK;
    const reached =
      this.patrol &&
      Math.hypot(
        poiSpot(this.patrol.poi, this.patrol.x, this.patrol.y).x - ship.x,
        poiSpot(this.patrol.poi, this.patrol.x, this.patrol.y).y - ship.y,
      ) < SPOT_REACHED;
    if (!this.patrol || reached || this.patrolAge > PATROL_GIVE_UP_SECONDS) {
      // A few tries at a spot clear of any turrets. A field that's all covered gets patrolled anyway.
      for (let tries = 0; tries < PATROL_TRIES; tries++) {
        const distance = radius * Math.sqrt(sim.roll());
        const dir = sim.roll() * Math.PI * 2;
        const x = Math.cos(dir) * distance;
        const y = Math.sin(dir) * distance;
        this.patrol = { poi: field, x, y };
        const spot = poiSpot(field, x, y);
        if (!this.keepsClear(sim, spot.x, spot.y) && !sim.keptOut(spot.x, spot.y)) break;
      }
      this.patrolAge = 0;
    }
    this.flyRound(sim, poiSpot(field, this.patrol!.x, this.patrol!.y), 0, PATROL_PASS_SPEED, null);
  }

  /** The gun's lead while it has the target in its reach; outside it, the nose is the drive's. */
  protected override flightNose(_sim: Sim, _heading: { x: number; y: number }): number | null {
    return this.look;
  }
}

/**
 * A lane hauler's pilot (`docs/lanes-prices-plan.md`, step 3): a ship on its own account that
 * shuttles between its lane's two stations and never leaves the lane. Docked at an end it trades
 * there (`Sim.laneTrade`): it sells what pays, buys what sells for more at the other end, and
 * flies; with nothing worth carrying either way it waits at the dock and asks again later. The
 * cargo is counted here, by item, not laid out in its bay.
 */
export class LanePilot extends ShipPilot {
  /** What it's doing, in words for the display. */
  task = "starting";
  /** What it carries, by item, and what it paid for each lot, all told, so it never sells at a loss. */
  items = new Map<PartId, number>();
  paid = new Map<PartId, number>();
  /** Whether it has traded on this stay at the end it's bound for. */
  traded = false;
  /** Seconds of loading left before it leaves the dock. */
  loading = 0;
  /** Waiting at its end with nothing worth carrying: when it asks again, on the clock, or null. */
  waitUntil: number | null = null;
  /** The end it last traded at, by base id, so a new arrival is counted once. Not saved. */
  lastEnd: string | null = null;
  /** It has waited once at this stop with nothing worth carrying: with the player aboard, it won't again. */
  waited = false;
  /** When it last traded, on the clock, for how long it holds for the player to board (`Sim.holdsForRide`). Not saved. */
  tradedAt = -Infinity;

  /**
   * @param lane The lane's id.
   * @param bound The station it's at or flying to, by base id.
   */
  constructor(
    ship: Ship,
    public lane: string,
    public bound: string,
  ) {
    super(ship);
  }

  /** Waiting at a dead lane's end. */
  get idle(): boolean {
    return this.waitUntil !== null;
  }

  /** Its cruise between the ends: a hauler's own, faster than traffic's. */
  protected cruiseSpeed(sim: Sim): number {
    return sim.tuning.laneCruiseSpeed;
  }

  update(sim: Sim): void {
    const { ship } = this;
    const { controls } = ship;
    controls.thrust = 0;
    controls.strafe = 0;
    controls.turn = 0;
    controls.fire = false;
    controls.retro = false;
    controls.stabilize = false;
    this.correctingDirectly = false;
    ship.aim = null;
    // Answering a fuel call: its cargo stays aboard and its lane job waits.
    if (this.rescuing) {
      this.task = "rescuing";
      this.flyRescue(sim);
      return;
    }
    const target = sim.bases.find((base) => base.id === this.bound);
    if (!target) return;
    this.payWhenRich(sim);
    const docked = sim.dockedAt(ship);
    if (docked === target.body) {
      // On a landing site it stands nose up, ready to climb: the dock holds it, and its drag stops it.
      const column = sim.siteColumn(target);
      if (column) this.turnTo(sim, Math.atan2(column.up.y, column.up.x));
      else this.dockAt(sim, target.body);
      // Waiting for something worth carrying, it gives its berth up to a line.
      ship.dockIdle = this.waitUntil !== null;
      if (this.waitUntil !== null && sim.now >= this.waitUntil) {
        this.waitUntil = null;
        this.traded = false;
        this.waited = true;
      }
      if (!this.traded) {
        this.traded = true;
        this.tradedAt = sim.now;
        const next = sim.laneTrade(this, target);
        // With the player aboard it waits once at most, then goes on anyway, so a rider is never
        // stuck (`docs/lane-stops-ride-plan.md`). It still sells nothing at a loss.
        if (next === "wait" && !(this.waited && sim.carriesRider(this))) {
          this.waitUntil = sim.now + sim.tuning.laneWait;
          this.task = "waiting";
          return;
        }
      }
      if (this.waitUntil !== null) return;
      if (this.loading > 0) {
        this.loading -= TICK;
        this.task = "loading";
        return;
      }
      // The player docked beside it gets the time to board.
      if (sim.holdsForRide(this, target)) {
        this.task = "loading";
        return;
      }
      // Loaded, or going on empty for a load on a later leg: off to the next stop, its rider paying.
      const next = sim.nextStop(this, target);
      if (!next) return;
      sim.rideLeaves(this);
      this.bound = next.id;
      this.traded = false;
      this.waited = false;
      return;
    }
    // It gave up its berth while it waited: it asks again once it's back in one.
    if (this.waitUntil !== null) this.traded = false;
    this.waitUntil = null;
    this.task = `to ${sim.baseName(target.id)}`;
    // A landing site (`docs/landing-plan.md`, step 2): down its column nose up against the pull.
    const column = sim.siteColumn(target);
    if (column && this.inColumn(sim, column)) {
      this.task = `landing at ${sim.baseName(target.id)}`;
      this.descend(sim, target, column);
      return;
    }
    // Inside a body's pull, after leaving a site or knocked off its column: straight up out of it first.
    const pull = sim.climbingOut(ship);
    if (pull) {
      this.task = "climbing";
      this.climb(sim, pull);
      return;
    }
    if (column) {
      const before = sim.siteColumn(target, sim.now - TICK)!.top;
      this.travel(sim, { x: column.top.x, y: column.top.y, px: before.x, py: before.y }, COLUMN_ARRIVAL_SLACK, 0, null);
      return;
    }
    this.dockAt(sim, target.body);
  }

  /** Whether it's on a landing site's column: above the body on the site's side, no higher than the top, near the line. */
  private inColumn(sim: Sim, column: NonNullable<ReturnType<Sim["siteColumn"]>>): boolean {
    const { ship } = this;
    const body = bodyAt(column.body, sim.now);
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const along = dx * column.up.x + dy * column.up.y;
    const across = Math.abs(dx * column.up.y - dy * column.up.x);
    return along > 0 && along < column.height + COLUMN_ARRIVAL_SLACK * 2 && across < COLUMN_WIDTH;
  }

  /**
   * Down a landing site's column (`docs/landing-plan.md`, step 2): nose up, the main thruster
   * holding it against the pull, its speed down the column following a target that falls from
   * cruise high up to `touchdownSpeed` at the top of the dock, and its strafe thrusters keeping it
   * on the line. Nothing is scripted: the pull, the thrust and the fuel are the flown ship's own.
   */
  private descend(sim: Sim, target: Base, column: NonNullable<ReturnType<Sim["siteColumn"]>>): void {
    const { ship } = this;
    const { tuning } = sim;
    const body = bodyAt(column.body, sim.now);
    const dock = sim.dockPoint(false, target.body);
    const { up } = column;
    const side = { x: -up.y, y: up.x };
    const height = (ship.x - dock.x) * up.x + (ship.y - dock.y) * up.y;
    const lateral = (ship.x - dock.x) * side.x + (ship.y - dock.y) * side.y;
    const pull = pullAt(column.body, Math.hypot(ship.x - body.x, ship.y - body.y));
    const push = this.pushes(sim);
    // What it can brake with against the pull, with a margin: the falling target's slope.
    const brake = Math.max(1, push.forward - pull) * LANDING_MARGIN;
    const above = Math.max(0, height - (zoneOf(target.body)?.size ?? 0));
    const want = -Math.min(tuning.laneCruiseSpeed, tuning.touchdownSpeed + Math.sqrt(2 * brake * above));
    const across = -Math.max(-LANDING_SIDE_SPEED, Math.min(LANDING_SIDE_SPEED, lateral * LANDING_SIDE_GAIN));
    this.flyUpright(sim, column.body, up, want, across);
  }

  /** Straight up out of a body's pull, nose up, at cruise speed, with no drift sideways. */
  private climb(sim: Sim, from: SolidBody): void {
    const { ship } = this;
    const body = bodyAt(from, sim.now);
    const distance = Math.hypot(ship.x - body.x, ship.y - body.y) || 1;
    const up = { x: (ship.x - body.x) / distance, y: (ship.y - body.y) / distance };
    this.flyUpright(sim, from, up, sim.tuning.laneCruiseSpeed, 0);
  }

  /**
   * Holds the nose along `up` and flies speeds relative to the body: `along` up the line
   * (negative is down) and `across` to its left. The pull is added to what the main thruster
   * gives, so it holds itself up; more than the pull and it climbs, less and it sinks, and what it
   * can't push down with the reverse.
   */
  private flyUpright(sim: Sim, from: SolidBody, up: { x: number; y: number }, along: number, across: number): void {
    const { ship } = this;
    const { controls } = ship;
    const body = bodyAt(from, sim.now);
    const side = { x: -up.y, y: up.x };
    // Its speed is kept relative to what carries it (by a landing site, the site and so the body),
    // so what it was carried last tick goes back in before the body's own speed comes off.
    const vx = ship.vx + (ship.carriedX - ship.prevCarriedX) / TICK - body.vx;
    const vy = ship.vy + (ship.carriedY - ship.prevCarriedY) / TICK - body.vy;
    const pull = pullAt(from, Math.hypot(ship.x - body.x, ship.y - body.y));
    const push = this.pushes(sim);
    const nose = Math.atan2(up.y, up.x);
    this.turnTo(sim, nose);
    // Not lined up yet: firing now would push it off the line.
    if (Math.abs(wrapAngle(nose - ship.angle)) > UPRIGHT_ANGLE) return;
    const needUp = (along - (vx * up.x + vy * up.y)) * UPRIGHT_GAIN + pull;
    const needSide = (across - (vx * side.x + vy * side.y)) * UPRIGHT_GAIN;
    controls.thrust = needUp >= 0 ? Math.min(1, needUp / push.forward) : -Math.min(1, -needUp / push.reverse);
    controls.strafe = Math.max(-1, Math.min(1, needSide / push.side));
  }

  /** What its thrusters give at full, units/s², from the drive: forward, reverse and each strafe. Never 0, so the shares stay finite. */
  private pushes(sim: Sim): { forward: number; reverse: number; side: number } {
    const { drive } = this;
    return {
      forward: Math.max(1e-6, drive.pushOf(sim, "thrusterMain")),
      reverse: Math.max(1e-6, drive.pushOf(sim, "thrusterReverse")),
      side: Math.max(1e-6, Math.min(drive.pushOf(sim, "thrusterStrafeLeft"), drive.pushOf(sim, "thrusterStrafeRight"))),
    };
  }
}

/** How near caught ore has to be to its collector before the collector throws it. */
export const DRONE_THROW_REACH = 40;
/** How far beside its ship a drone with nothing to do holds station, in world units. */
const DRONE_STATION = 45;

/**
 * A bay drone's pilot (`docs/drone-bay-plan.md`): the collector. Its ship is owned by the ship
 * whose drone bay it came from, and it works round that ship: it flies out to loose ore nobody
 * holds, catches it with its tractor, and the sim throws it at its owner once it's close
 * (`Sim.throwOre`). With nothing to do it holds station beside its owner; called in, low on fuel,
 * or with its owner leaving, it flies home to the bay's spot, where the sim docks it.
 */
export class CollectorPilot extends ShipPilot {
  /** The ore it's going for or holding, until it's thrown or gone. */
  ore: Ore | null = null;
  /** What it's doing, in words, for the readouts. */
  task: "out" | "to ore" | "throwing" | "holding" | "home" = "out";
  /** Which side of its owner it holds station on: 1 to the right, -1 to the left. Drones take turns. */
  side: 1 | -1 = 1;
  /** Too low on fuel to keep working: it's bound home until it docks. */
  low = false;

  /** `mount`: the bay it came out of, and goes back to first. `item`: the drone item it is in the bay. */
  constructor(ship: Ship, readonly mount: MountId, readonly item: PartId) {
    super(ship);
  }

  update(sim: Sim): void {
    const { ship } = this;
    const { controls } = ship;
    controls.thrust = 0;
    controls.strafe = 0;
    controls.turn = 0;
    controls.fire = false;
    controls.retro = false;
    controls.stabilize = true;
    this.correctingDirectly = false;
    const owner = ship.owner;
    if (!owner || ship.critical > 0) return;
    if (sim.droneHeadsHome(this)) {
      this.task = "home";
      this.ore = null;
      this.flyTo(sim, sim.droneHomeSpot(this), 0, 0, null);
      return;
    }
    // Ore its beam holds: it stays with it while the beam pulls it close, then it's thrown.
    const held = this.ore?.caughtBy === ship ? this.ore : (sim.ores.find((ore) => ore.caughtBy === ship) ?? null);
    if (held) {
      this.ore = held;
      this.task = "throwing";
      this.flyTo(sim, held, DRONE_THROW_REACH / 2, 0, null);
      return;
    }
    if (!this.ore || !sim.collectorMayTake(this, this.ore)) this.ore = sim.collectorPick(this);
    if (this.ore) {
      this.task = "to ore";
      // Short of it, so the beam's cone has it before the drone runs into it.
      this.flyTo(sim, this.ore, sim.tuning.tractorRange * 0.4, 0, null);
      return;
    }
    this.task = "holding";
    this.flyTo(sim, this.stationSpot(owner), 0, 0, null);
  }

  /**
   * The tractor's work owns the nose while the ore is inside the cone's reach, so the ore comes in
   * taken; farther out the nose is the drive's, for the approach.
   */
  protected override flightNose(sim: Sim, _heading: { x: number; y: number }): number | null {
    const { ore, ship } = this;
    if (!ore) return null;
    const dx = ore.x - ship.x;
    const dy = ore.y - ship.y;
    return Math.hypot(dx, dy) <= sim.tuning.tractorRange ? Math.atan2(dy, dx) : null;
  }

  /** Where it holds station: beside its owner, to the side of the bay it came from, moving with it. */
  private stationSpot(owner: Ship): { x: number; y: number; px: number; py: number } {
    const { side } = this;
    const at = (x: number, y: number, angle: number) => ({ x: x + Math.cos(angle + (side * Math.PI) / 2) * DRONE_STATION, y: y + Math.sin(angle + (side * Math.PI) / 2) * DRONE_STATION });
    const now = at(owner.x, owner.y, owner.angle);
    const before = at(owner.px, owner.py, owner.prevAngle);
    return { x: now.x, y: now.y, px: before.x, py: before.y };
  }
}
