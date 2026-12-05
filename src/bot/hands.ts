/**
 * How the bot flies (`docs/player-bot-plan.md`, step 9). Its actions say where to go, a click (come to
 * rest there) or a drag (end up moving with a drawn velocity), and never which way it's flown.
 *
 * - With Click to move working, the click pilot flies it: the orders a player gives with the mouse.
 * - Without it, `KeyHands` flies by the keys, as a player of a bare racer does: turn the nose, burn,
 *   coast, and with no reverse thruster turn right round to brake. It uses only the thrusters the
 *   ship has, and never the click pilot, which a player without the program couldn't.
 *
 * Its numbers are *guess*, kept together here.
 */
import { TICK, type Ship, type Sim } from "../sim";
import { hasSubtype } from "../fitting";

/** The fastest the hull turns by hand, in radians a second. */
export const TURN_RATE = 1;
/** Close enough to a click's spot, and slow enough against it, to be there. */
export const KEY_ARRIVE = 30;
const KEY_ARRIVE_SPEED = 12;
/** The least it closes on a spot at: under the arrival speed, so it gets there without a brake. */
const KEY_CREEP = 10;
/** A stop is done under this speed against the surroundings. */
const KEY_STOPPED = 8;
/** How far off the burn's way the nose may be for the burn to start. */
const BURN_ANGLE = 0.3;
/** The share of the room to stop in that a click's approach plans on, for the turn and the misjudged. */
const BRAKE_SHARE = 0.75;
/** A click move's top speed, as a share of the peak of a burn to halfway and a brake from there: as the click pilot's. */
const TRIP_CEILING = 0.75;
/** An order that has come no closer for this long is given up, as a player gives up on a click that isn't working. */
const KEY_STUCK_SECONDS = 20;
const KEY_PROGRESS = 10;

/** Where the hands are going, as the actions read it: the shape the click pilot answers in. */
export interface Hands {
  /** Flying by the keys, without Click to move. */
  readonly byKeys: boolean;
  /** An order is standing. */
  readonly active: boolean;
  /** An order is being flown, not waiting on the player's own keys. */
  readonly flying: boolean;
  /** The order is the autopilot's course. */
  readonly isCourse: boolean;
  /** The order's spot drifts on at a drawn velocity. */
  readonly drifting: boolean;
  /** What the order is doing: "flying" on its way, else stopping or settling. */
  readonly task: string;
  /** The order's spot, carried as the world carries it. */
  readonly spot: { x: number; y: number } | null;
  /** Where a flight leads, or null for a stop. */
  target(): { x: number; y: number } | null;
  /** Fly to a spot and come to rest there: a player's double click. */
  click(sim: Sim, x: number, y: number): void;
  /** Fly to a spot and end up moving at a velocity against the surroundings: a player's drag. */
  drag(sim: Sim, x: number, y: number, vx: number, vy: number): void;
  /** Cancels the order and coasts, or with none, stops: a click on the ship. */
  stop(sim: Sim): void;
}

/**
 * The hand on the turn keys that points the nose: a spin rate that keeps room to brake, held by
 * pressing one key or the other. Answers which: -1, 0 or 1.
 */
export function turnPush(sim: Sim, ship: Ship, angle: number): number {
  const accel = spinAccel(sim, ship);
  const error = Math.atan2(Math.sin(angle - ship.angle), Math.cos(angle - ship.angle));
  const wanted = Math.max(-TURN_RATE, Math.min(TURN_RATE, error * 3));
  const change = wanted - ship.spin;
  // A deadband wide enough that a nose hunting a hair's width doesn't flicker the keys.
  return Math.abs(change) < Math.max(accel * TICK * 2, 0.08) ? 0 : Math.sign(change);
}

/** How fast the turn keys change the spin, in radians a second a second. */
function spinAccel(sim: Sim, ship: Ship): number {
  return ((sim.tuning.rotationThrust * Math.PI) / 180) * sim.shipResponse(ship);
}

/** The click pilot's hands: the orders a player gives with Click to move. */
export class ProgramHands implements Hands {
  readonly byKeys = false;
  private sim!: Sim;

  /** The hands for this tick's sim. */
  on(sim: Sim): this {
    this.sim = sim;
    return this;
  }

  get active(): boolean {
    return this.sim.clickPilot.active;
  }
  get flying(): boolean {
    return this.sim.clickPilot.flying;
  }
  get isCourse(): boolean {
    return this.sim.clickPilot.isCourse;
  }
  get drifting(): boolean {
    return this.sim.clickPilot.drifting;
  }
  get task(): string {
    return this.sim.clickPilot.task;
  }
  get spot(): { x: number; y: number } | null {
    return this.sim.clickPilot.spot;
  }
  target(): { x: number; y: number } | null {
    return this.sim.clickPilot.target();
  }
  click(sim: Sim, x: number, y: number): void {
    sim.orderMove(x, y);
  }
  /** The drawn velocity is against the surroundings, whatever the game's `dragAbsolute` setting draws. */
  drag(sim: Sim, x: number, y: number, vx: number, vy: number): void {
    const { ship, tuning } = sim;
    if (tuning.dragAbsolute) sim.orderMove(x, y, vx, vy);
    else sim.orderMove(x, y, vx - ship.vx, vy - ship.vy);
  }
  stop(sim: Sim): void {
    sim.orderStop();
  }
}

/** An order the keys fly: a spot carried as the world carries the ship, and what to do there. */
interface KeyOrder {
  spot: { x: number; y: number; vx: number; vy: number };
  /** Flies to the spot; without, it only stops where it is. */
  move: boolean;
  drifts: boolean;
  /** When it was given, so the tick it was given in doesn't carry it. */
  at: number;
  /** The way it had to go when given, for its top speed. */
  trip: number;
  closest: number;
  since: number;
}

/**
 * Flies the player's ship by the keys: `sim.controls` thrust, strafe and turn, as held keys, all or
 * nothing. Called once a tick by the bot, after its actions and before the world moves.
 */
export class KeyHands implements Hands {
  readonly byKeys = true;
  private order: KeyOrder | null = null;
  /** Whether the burn is on, so it doesn't flicker at the edge of the need. */
  private burning = false;
  /** The pushes it has measured, in units a second a second: guesses until a burn has been felt. */
  private felt: { main: number | null; reverse: number | null; side: number | null } = { main: null, reverse: null, side: null };
  /** The ship's velocity and the keys held at the last tick, to feel the push by. */
  private last: { vx: number; vy: number; angle: number; thrust: number; strafe: number } | null = null;

  get active(): boolean {
    return this.order !== null;
  }
  get flying(): boolean {
    return this.order !== null;
  }
  get isCourse(): boolean {
    return false;
  }
  get drifting(): boolean {
    return !!this.order?.move && this.order.drifts;
  }
  get task(): string {
    const { order } = this;
    if (!order) return "";
    return order.move ? "flying" : "stopping";
  }
  get spot(): { x: number; y: number } | null {
    return this.order?.spot ?? null;
  }
  target(): { x: number; y: number } | null {
    return this.order?.move ? this.order.spot : null;
  }

  click(sim: Sim, x: number, y: number): void {
    this.give(sim, x, y, 0, 0, true);
  }

  drag(sim: Sim, x: number, y: number, vx: number, vy: number): void {
    this.give(sim, x, y, vx, vy, true);
  }

  stop(sim: Sim): void {
    if (this.order) {
      this.cancel(sim);
      return;
    }
    const { ship } = sim;
    this.give(sim, ship.x, ship.y, 0, 0, false);
  }

  /** Lets go of every key and forgets the order. */
  cancel(sim: Sim): void {
    this.order = null;
    this.burning = false;
    Object.assign(sim.ship.controls, { thrust: 0, strafe: 0, turn: 0 });
  }

  private give(sim: Sim, x: number, y: number, vx: number, vy: number, move: boolean): void {
    const { ship, now } = sim;
    const trip = Math.hypot(x - ship.x, y - ship.y);
    this.order = { spot: { x, y, vx, vy }, move, drifts: vx !== 0 || vy !== 0, at: now, trip, closest: Infinity, since: now };
    this.burning = false;
  }

  /** One tick on the keys. */
  step(sim: Sim): void {
    const { ship } = sim;
    this.feel(sim, ship);
    const before = { vx: ship.vx, vy: ship.vy, angle: ship.angle };
    this.fly(sim, ship);
    const { controls } = ship;
    this.last = { ...before, thrust: controls.thrust, strafe: controls.strafe };
  }

  private fly(sim: Sim, ship: Ship): void {
    const { order } = this;
    if (!order) return;
    const { spot } = order;
    // The spot is carried as the ship is: the world's carry is what moved the ship besides its own speed.
    if (sim.now > order.at) {
      spot.x += ship.x - ship.px - ship.vx * TICK + spot.vx * TICK;
      spot.y += ship.y - ship.py - ship.vy * TICK + spot.vy * TICK;
    }
    const dx = spot.x - ship.x;
    const dy = spot.y - ship.y;
    const distance = Math.hypot(dx, dy);
    // Its own velocity against the spot's.
    const wx = ship.vx - spot.vx;
    const wy = ship.vy - spot.vy;
    const speed = Math.hypot(wx, wy);
    if (order.move ? distance < KEY_ARRIVE && speed < KEY_ARRIVE_SPEED : speed < KEY_STOPPED) {
      this.cancel(sim);
      return;
    }
    if (distance < order.closest - KEY_PROGRESS || !order.move) {
      if (order.move) order.closest = distance;
      if (order.move) order.since = sim.now;
    }
    if (sim.now - order.since > KEY_STUCK_SECONDS || (!order.move && sim.now - order.at > KEY_STUCK_SECONDS)) {
      this.cancel(sim);
      return;
    }
    const main = this.push(sim, ship, "main");
    const reverse = hasSubtype(ship, "reverse") ? this.push(sim, ship, "reverse") : 0;
    const side = hasSubtype(ship, "strafe") ? this.push(sim, ship, "side") : 0;
    // The time a brake needs before it pushes: none with a reverse thruster, the nose right round without.
    const turnFirst = reverse > 0 ? 0.3 : this.turnSeconds(sim, ship, Math.PI) + 0.5;
    const brake = reverse > 0 ? reverse : main;
    // The speed it wants towards the spot: as fast as it can still stop from in the room left.
    let want = 0;
    if (order.move && distance > KEY_ARRIVE) {
      const room = Math.max(0, distance - KEY_ARRIVE / 2) * BRAKE_SHARE;
      want = brake * (-turnFirst + Math.sqrt(turnFirst * turnFirst + (2 * room) / brake));
      if (!order.drifts) want = Math.min(want, Math.sqrt(main * order.trip) * TRIP_CEILING, sim.tuning.autopilotSpeed);
      want = Math.max(want, KEY_CREEP);
    }
    const ux = distance > 0 ? dx / distance : 0;
    const uy = distance > 0 ? dy / distance : 0;
    const needX = ux * want - wx;
    const needY = uy * want - wy;
    const need = Math.hypot(needX, needY);
    // All or nothing on a key: a tick of the burn is the finest it can make, so the need has to be past that.
    const fine = Math.max(main, reverse) * TICK * 1.5;
    const on = this.burning ? need > fine : need > Math.max(fine, KEY_CREEP * 0.6);
    const { controls } = ship;
    controls.thrust = 0;
    controls.strafe = 0;
    if (!on) {
      this.burning = false;
      // Coasting: the nose goes where the next burn will be. Closing in fast enough to need the brake
      // soon, against the motion (along it, with a reverse thruster); else at the spot.
      const closing = wx * ux + wy * uy;
      const braking = order.move && closing > 0 && closing >= want * 0.9 && speed > KEY_ARRIVE_SPEED;
      const away = Math.atan2(-wy, -wx);
      const face = braking || !order.move ? (reverse > 0 ? away + Math.PI : away) : Math.atan2(dy, dx);
      controls.turn = turnPush(sim, ship, face);
      return;
    }
    this.burning = true;
    const needAngle = Math.atan2(needY, needX);
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const along = needX * cos + needY * sin;
    const across = -needX * sin + needY * cos;
    // Side thrusters on both sides and a way to push either way along: it pushes where it points.
    if (side > 0 && (along >= 0 || reverse > 0)) {
      if (Math.abs(along) > fine) controls.thrust = Math.sign(along);
      if (Math.abs(across) > fine) controls.strafe = Math.sign(across);
      // The nose still swings round to the big part of the need, so the main does the most of it.
      controls.turn = turnPush(sim, ship, Math.abs(along) >= Math.abs(across) ? ship.angle : needAngle);
      return;
    }
    // Nose or tail to it, whichever is the smaller turn.
    const backward = needAngle + Math.PI;
    const useReverse = reverse > 0 && Math.abs(wrap(backward - ship.angle)) < Math.abs(wrap(needAngle - ship.angle));
    const burnAngle = useReverse ? backward : needAngle;
    controls.turn = turnPush(sim, ship, burnAngle);
    if (Math.abs(wrap(burnAngle - ship.angle)) < BURN_ANGLE) controls.thrust = useReverse ? -1 : 1;
  }

  /** How long the nose takes to turn through an angle, from still, by the rate the turn keys hold to. */
  private turnSeconds(sim: Sim, ship: Ship, angle: number): number {
    const accel = spinAccel(sim, ship);
    if (accel <= 0) return Infinity;
    // Up to the rate, across, and down: or a peak short of the rate where the turn is small.
    if (angle < (TURN_RATE * TURN_RATE) / accel) return 2 * Math.sqrt(angle / accel);
    return angle / TURN_RATE + TURN_RATE / accel;
  }

  /** A thruster's push, as felt on earlier burns, or else what its numbers say. */
  private push(sim: Sim, ship: Ship, which: "main" | "reverse" | "side"): number {
    const felt = this.felt[which];
    if (felt !== null) return felt;
    const { tuning } = sim;
    const base = which === "main" ? tuning.thrust : which === "reverse" ? tuning.reverseThrust : tuning.sideThrust;
    return base * sim.shipResponse(ship);
  }

  /** What the last tick's keys did to the ship's velocity: a player learns their ship's push the same way. */
  private feel(sim: Sim, ship: Ship): void {
    const last = this.last;
    if (last && (last.thrust !== 0) !== (last.strafe !== 0)) {
      const cos = Math.cos(last.angle);
      const sin = Math.sin(last.angle);
      const dvx = (ship.vx - last.vx) / TICK;
      const dvy = (ship.vy - last.vy) / TICK;
      const which = last.thrust > 0 ? "main" : last.thrust < 0 ? "reverse" : "side";
      const got = last.thrust !== 0 ? Math.abs(dvx * cos + dvy * sin) : Math.abs(-dvx * sin + dvy * cos);
      const guess = this.push(sim, ship, which);
      // A bump, a dock's drag or a rock's hit isn't the thruster: only what's near the guess counts.
      if (got > guess * 0.3 && got < guess * 3) this.felt[which] = this.felt[which] === null ? got : this.felt[which]! * 0.9 + got * 0.1;
    }
    this.last = null;
  }
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Whether the ship flies by the keys: Click to move isn't working. */
export function flownByKeys(ship: Ship): boolean {
  return !ship.parts.has("clickMove");
}
