/**
 * The drive (`docs/drive-plan.md`): how any automated pilot turns a needed change of velocity into
 * the controls (thrust, strafe, turn), by the thrusters actually fitted to its hull. It reads only
 * what is fitted, through `thrustOf` and `Sim.shipResponse`, multiplied exactly as `moveShip`
 * multiplies them, so a hull the designer makes flies without code written for it.
 *
 * Every pilot owns one (`ShipPilot.drive`): drones, traffic, fighters, lane haulers, collectors
 * and the player's autopilot.
 */
import { thrustOf } from "./fitting";
import type { Ship, Sim } from "./sim";
import { TICK } from "./sim";

/** The four controls that push: main and reverse on thrust, the two strafes on strafe. */
export type PushRole = "thrusterMain" | "thrusterReverse" | "thrusterStrafeRight" | "thrusterStrafeLeft";
const PUSH_ROLES: PushRole[] = ["thrusterMain", "thrusterReverse", "thrusterStrafeRight", "thrusterStrafeLeft"];

/** Well under what the rotation thrusters can reach, so turns look unhurried. */
const SPIN_LIMIT = 3;
/** Plans to brake at this share of full thrust, as a margin for imperfect flips. */
const BRAKE_MARGIN = 0.5;
/** How far past side-on the nose has to swing before it counts as flying the other way round, as a cosine. */
const FACING_SWAP = 0.3;
/** Seconds of coasting a brake allows on top of its turn: the margin for bringing the push to bear. */
const BRAKE_LEAD = 0.3;
/** A push lined up fires once it is this close to the change, in radians; a turn counts as done there, for the sums. */
const BURN_START_ANGLE = 0.12;
/** An ongoing burn keeps going within this angle, so it's one burn and not a flicker. */
const BURN_KEEP_ANGLE = 0.6;
/**
 * While the nose turns, other pushes help only if they lie this straight along the change (about
 * 45 degrees): less, and they spend more of themselves on motion across it than they help.
 */
const STRAIGHT_SHARE = 0.7;
/** One push alone makes a change without turning only if it lies this close along it (about 8 degrees). */
const STAY_COS = Math.cos(0.15);
/** Stops correcting once the error falls to this share of the tolerance. */
export const SETTLED_SHARE = 0.3;
/** A trip's brake burns while it's more than this over what it may fly at, units/s. */
const BRAKE_SETTLED = 0.01;

/** A kept orientation gives way only to one this much quicker over the whole correction. */
const PICK_MARGIN = 0.25;
/** A control that wasn't firing starts only for this share of its push or more, and one that was stops below the second. */
const START_SHARE = 0.08;
const KEEP_SHARE = 0.01;
/** Spin eases off in proportion to the angle left, so the nose settles without wobbling. */
const SETTLE_RATE = 4;
/** The share of the turn thrusters' push a turn counts on to stop its spin. */
const SPIN_BRAKE_SHARE = 0.7;
/** Small spin errors aren't worth firing the rotation thrusters for. */
const QUIET_SPIN = 0.15;
/** A push on the rotation thrusters carries on until the error is this share of the above. */
const SPIN_PUSH_FINISH = 0.2;

/** What the fitted thrusters give, as accelerations: units/s² for pushes, rad/s² for the turn. */
export interface DriveNumbers {
  /** Each pushing control's push at full, in the ship's frame (x to the nose, y to the right). Only fitted ones. */
  push: Partial<Record<PushRole, { x: number; y: number }>>;
  /** How fast the turn thrusters change the spin, the weaker way round; 0 if it can't turn. */
  spin: number;
}

/** One way of braking a trip: the acceleration it plans on, and the seconds it coasts first. */
interface BrakeWay {
  role: PushRole;
  accel: number;
  lead: number;
}

const size = (p: { x: number; y: number } | undefined) => (p ? Math.hypot(p.x, p.y) : 0);

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * How long the nose takes to turn through `angle` to within `within`, under `turnTo`'s own law:
 * full push until the spin meets the slowest of the top spin, what it can stop from at
 * `SPIN_BRAKE_SHARE` of its push, and `SETTLE_RATE` times the angle left; then it rides that.
 */
export function turnSeconds(spin: number, angle: number, within = BURN_START_ANGLE): number {
  let left = Math.abs(angle);
  if (left <= within) return 0;
  if (spin <= 0) return Infinity;
  const brake = 2 * spin * SPIN_BRAKE_SHARE;
  // Where the stopping curve sqrt(brake × e) falls under the settling line 4e.
  const settle = brake / (SETTLE_RATE * SETTLE_RATE);
  let seconds: number;
  if (left <= settle) {
    // Speeds up until it meets the settling line: spin × t = rate × (left - spin t²/2).
    seconds = (-spin + Math.sqrt(spin * spin + 2 * SETTLE_RATE * SETTLE_RATE * spin * left)) / (SETTLE_RATE * spin);
    left -= (spin * seconds * seconds) / 2;
  } else {
    // Speeds up until it meets the stopping curve: (spin t)² = brake (left - spin t²/2).
    const meet = Math.sqrt(left * brake / (spin * spin + (brake * spin) / 2));
    if (spin * meet <= SPIN_LIMIT) {
      seconds = meet;
      left -= (spin * meet * meet) / 2;
    } else {
      // Tops out, cruises, and starts down the curve where it falls under the top spin.
      const top = SPIN_LIMIT / spin;
      const down = (SPIN_LIMIT * SPIN_LIMIT) / brake;
      seconds = top + Math.max(0, left - (spin * top * top) / 2 - down) / SPIN_LIMIT;
      left = down;
    }
    // Down the stopping curve: the square root of the angle left falls at sqrt(brake) / 2.
    const end = Math.max(settle, within);
    if (left > end) {
      seconds += (2 * (Math.sqrt(left) - Math.sqrt(end))) / Math.sqrt(brake);
      left = end;
    }
  }
  // The settling line: the angle left falls by e^(-4t).
  if (left > within) seconds += Math.log(left / within) / SETTLE_RATE;
  return seconds;
}

type Vec = { x: number; y: number };

/** The control a push is on. */
function controlOf(role: PushRole): "thrust" | "strafe" {
  return role === "thrusterMain" || role === "thrusterReverse" ? "thrust" : "strafe";
}

/**
 * The seconds at full each of two pushes needs to make a change between them exactly, `a` for `t`
 * and `b` for `s` (either may be missing), or null if they can't without pushing across it.
 */
function exactly(t: Vec | null, s: Vec | null, n: Vec): { a: number; b: number } | null {
  const need = Math.hypot(n.x, n.y);
  if (t && s) {
    const det = t.x * s.y - t.y * s.x;
    if (Math.abs(det) < 1e-12) return null;
    const a = (n.x * s.y - n.y * s.x) / det;
    const b = (t.x * n.y - t.y * n.x) / det;
    return a >= 0 && b >= 0 ? { a, b } : null;
  }
  const p = t ?? s!;
  const length = Math.hypot(p.x, p.y);
  // One push alone makes it only if it lies along the change, near enough.
  if ((p.x * n.x + p.y * n.y) / (length * need) < STAY_COS) return null;
  const seconds = need / length;
  return t ? { a: seconds, b: 0 } : { a: 0, b: seconds };
}

/** The throttles, 0 to 1, of two pushes (either may be missing) whose sum comes closest to `n`. */
function closest(t: Vec | null, s: Vec | null, n: Vec): { a: number; b: number } {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const along = (p: Vec, r: Vec) => clamp((p.x * r.x + p.y * r.y) / (p.x * p.x + p.y * p.y));
  if (!t) return { a: 0, b: along(s!, n) };
  if (!s) return { a: along(t, n), b: 0 };
  const det = t.x * s.y - t.y * s.x;
  const options: { a: number; b: number }[] = [];
  if (Math.abs(det) > 1e-12) {
    const a = (n.x * s.y - n.y * s.x) / det;
    const b = (t.x * n.y - t.y * n.x) / det;
    if (a >= 0 && a <= 1 && b >= 0 && b <= 1) return { a, b };
  }
  // On an edge of what the two can do: one at a bound, the other its best given that.
  for (const a of [0, 1]) options.push({ a, b: along(s, { x: n.x - a * t.x, y: n.y - a * t.y }) });
  for (const b of [0, 1]) options.push({ a: along(t, { x: n.x - b * s.x, y: n.y - b * s.y }), b });
  let best = options[0];
  let miss = Infinity;
  for (const o of options) {
    const m = Math.hypot(o.a * t.x + o.b * s.x - n.x, o.a * t.y + o.b * s.y - n.y);
    if (m < miss) {
      miss = m;
      best = o;
    }
  }
  return best;
}

export class Drive {
  /** A correction is under way: started past the tolerance, it runs until well inside it. */
  burning = false;
  /** The push lined up with the need is firing in earnest, so it keeps going within the wider angle. */
  thrusting = false;
  /** This tick's correction is made without turning, so the nose (and a fixed gun) stays put. */
  direct = false;
  /** How this correction is made: without turning, or by lining up one push. Decided when it starts. */
  private mode: "stay" | PushRole | null = null;
  /** The push kept lined up with the need, across corrections, until another is clearly better. */
  private pick: PushRole | null = null;
  /** The direction the rotation thrusters are pushing, or 0. */
  private spinPush = 0;
  /** It flies tail first, for the trip profile: see `brakeWays`. */
  private tailFirst = false;
  /** This tick's `numbers`. */
  private cache: { sim: Sim; now: number; numbers: DriveNumbers } | null = null;
  /** What each pushing control was last set to, for `fire`'s start and stop shares. */
  private fired = { thrust: 0, strafe: 0 };

  constructor(readonly ship: Ship) {}

  /**
   * What the fitted thrusters give, as `moveShip` applies them. Worked out once a tick: every sum
   * in a tick reads them, and the fit and the weight don't change in between.
   */
  numbers(sim: Sim): DriveNumbers {
    const cached = this.cache;
    if (cached && cached.sim === sim && cached.now === sim.now) return cached.numbers;
    const numbers = this.workOut(sim);
    this.cache = { sim, now: sim.now, numbers };
    return numbers;
  }

  private workOut(sim: Sim): DriveNumbers {
    const { ship } = this;
    const { tuning } = sim;
    const response = sim.shipResponse(ship);
    const thrust = thrustOf(ship);
    const force: Record<PushRole, number> = {
      thrusterMain: tuning.thrust,
      thrusterReverse: tuning.reverseThrust,
      thrusterStrafeRight: tuning.sideThrust,
      thrusterStrafeLeft: tuning.sideThrust,
    };
    const push: DriveNumbers["push"] = {};
    for (const role of PUSH_ROLES) {
      const p = thrust.push[role];
      if (!p || size(p) === 0 || force[role] <= 0) continue;
      push[role] = { x: p.x * force[role] * response, y: p.y * force[role] * response };
    }
    // A turn thruster turned round turns the other way: only the ones turning the right way count.
    const right = Math.max(0, thrust.turn.thrusterRotateRight);
    const left = Math.max(0, thrust.turn.thrusterRotateLeft);
    const turn = Math.min(right || left, left || right);
    return { push, spin: ((tuning.rotationThrust * Math.PI) / 180) * response * turn };
  }

  /** Where the nose goes to line a push up with a direction, or the nose as it is if that push isn't fitted. */
  noseFor(sim: Sim, role: PushRole, x: number, y: number): number {
    const p = this.numbers(sim).push[role];
    return p ? Math.atan2(y, x) - Math.atan2(p.y, p.x) : this.ship.angle;
  }

  /** One pushing control's push at full, units/s², or 0 if nothing is fitted to it. */
  pushOf(sim: Sim, role: PushRole): number {
    return size(this.numbers(sim).push[role]);
  }

  /** How long a turn through `angle` takes, to within a burn's starting angle. */
  turnTime(sim: Sim, angle: number): number {
    return turnSeconds(this.numbers(sim).spin, angle);
  }

  /** How long it takes to turn the nose right round. */
  flipSeconds(sim: Sim): number {
    return this.turnTime(sim, Math.PI);
  }

  /**
   * The trip profile's two ways to stop: brake on the mains, or on the reverse. Each at its real
   * push, with the braking margin. One of them faces the motion as the ship flies and brakes as
   * it is; the other needs the nose turned right round first. Which is which goes by whether it
   * flies nose first or tail first along `toward` (a unit vector; without one, nose first), never
   * by just where the nose points: a speed that moved with every turn of the nose would turn the
   * need, and with it the nose, round and round.
   */
  private brakeWays(sim: Sim, toward?: { x: number; y: number }): BrakeWay[] {
    const { push, spin } = this.numbers(sim);
    if (toward) {
      const along = Math.cos(this.ship.angle) * toward.x + Math.sin(this.ship.angle) * toward.y;
      if (along > FACING_SWAP) this.tailFirst = false;
      else if (along < -FACING_SWAP) this.tailFirst = true;
    }
    const tailFirst = toward ? this.tailFirst : false;
    const flip = turnSeconds(spin, Math.PI);
    const ways: BrakeWay[] = [];
    for (const role of ["thrusterMain", "thrusterReverse"] as const) {
      const p = push[role];
      if (!p) continue;
      // Flying nose first the reverse already faces the motion, and tail first the mains do.
      const facing = (role === "thrusterReverse") !== tailFirst;
      if (!facing && flip === Infinity) continue;
      ways.push({ role, accel: size(p) * BRAKE_MARGIN, lead: (facing ? 0 : flip) + BRAKE_LEAD });
    }
    // Nothing to brake with: a token push, so the sums stay finite and the speeds tiny.
    if (ways.length === 0) ways.push({ role: "thrusterMain", accel: 1e-3, lead: BRAKE_LEAD });
    return ways;
  }

  /** The fastest speed from which it can still stop within a distance, the better way. See `brakeWays` for `toward`. */
  stoppingSpeed(sim: Sim, distance: number, toward?: { x: number; y: number }): number {
    let best = 0;
    for (const { accel, lead } of this.brakeWays(sim, toward)) {
      const coast = accel * lead;
      best = Math.max(best, -coast + Math.sqrt(coast * coast + 2 * accel * Math.max(0, distance)));
    }
    return best;
  }

  /** How far it takes to stop from a speed, the better way: the inverse of `stoppingSpeed`. */
  stoppingDistance(sim: Sim, speed: number, toward?: { x: number; y: number }): number {
    let best = Infinity;
    for (const { accel, lead } of this.brakeWays(sim, toward)) {
      best = Math.min(best, (speed * speed + 2 * speed * accel * lead) / (2 * accel));
    }
    return best;
  }

  /** Which way it brakes from a speed: on the mains after a flip, or on the reverse as it is. */
  brakeWay(sim: Sim, speed: number, toward?: { x: number; y: number }): PushRole {
    let best: BrakeWay | null = null;
    let distance = Infinity;
    for (const way of this.brakeWays(sim, toward)) {
      const d = (speed * speed + 2 * speed * way.accel * way.lead) / (2 * way.accel);
      if (d < distance) {
        distance = d;
        best = way;
      }
    }
    return best!.role;
  }

  /**
   * Applies a needed velocity change, as the fitted thrusters allow. A correction starts once the
   * need passes `tolerance` and runs until it is well inside it. When it starts, it decides how:
   * without turning, with what already pushes along the change, or by lining one push up with the
   * change, the kept one unless another is clearly quicker. Either way each tick fires the mix of
   * thrust and strafe that pushes along the change best. With nothing to correct it coasts, the
   * nose on `hold` or `coast`.
   *
   * `hold` is the work's nose (`docs/drive-plan.md`, step 2): a fixed gun aiming, or a tractor cone
   * on its catch. While there is one the nose is its own and every change is made with whatever
   * pushes in a useful direction from where it points, strafe and reverse included, turning only
   * onto the work's own aim.
   *
   * `brake` is the trip profile's way of stopping, when the change is a trip's brake (see
   * `brakeWay`): that push is lined up whatever the correction's first size, since a brake that
   * starts small grows as the trip comes in, and the speed it flew at was set by that way. A
   * brake has no say over the nose while the work holds it.
   */
  steer(
    sim: Sim,
    needX: number,
    needY: number,
    tolerance: number,
    hold: number | null,
    coast: number | null = null,
    brake: PushRole | null = null,
  ): void {
    const { ship } = this;
    const need = Math.hypot(needX, needY);
    // A trip's brake follows the speed it may still fly at as that falls, at part throttle, rather
    // than letting the speed run over and catching it up in bursts: the caller asks for what the
    // speed will fall by next tick, so the need never quite runs out while the brake is on.
    if (brake !== null) this.burning = need > BRAKE_SETTLED;
    else if (need > tolerance) this.burning = true;
    else if (need < tolerance * SETTLED_SHARE) this.burning = false;
    if (!this.burning) {
      this.mode = null;
      this.thrusting = false;
      this.fired = { thrust: 0, strafe: 0 };
      this.turnTo(sim, hold ?? coast ?? ship.angle);
      return;
    }
    const numbers = this.numbers(sim);
    // The work owns the nose: the change is made with the pushes that help where it points, and
    // the nose turns only onto the work's own aim. Whatever would have turned it away, a trip's
    // brake included, waits until the work lets go.
    if (hold !== null) {
      this.mode = "stay";
      this.thrusting = false;
      this.direct = true;
      this.fire(numbers, needX, needY);
      this.turnTo(sim, hold);
      return;
    }
    if (brake !== null && numbers.push[brake]) this.mode = brake;
    else if (this.mode === null) this.mode = this.choose(numbers, needX, needY, true);
    if (this.mode === "stay") {
      if (this.reach(numbers, needX, needY) < Infinity) {
        this.fire(numbers, needX, needY);
        this.thrusting = false;
        this.direct = true;
        this.turnTo(sim, hold ?? ship.angle);
        return;
      }
      // The change swung out of what pushes without turning: line a push up after all.
      this.mode = this.choose(numbers, needX, needY, false);
    }
    if (this.mode === "stay") return;
    const role = this.mode;
    const p = numbers.push[role];
    if (!p) {
      // Lost the thruster it was lining up: decide again next tick.
      this.mode = null;
      return;
    }
    this.pick = role;
    // A trip's brake lines its push up against the motion (`coast` is that nose, from the caller)
    // and leaves any drift beside it to the other control, so the nose doesn't swing for it.
    const braking = brake !== null && coast !== null;
    const nose = braking ? coast : Math.atan2(needY, needX) - Math.atan2(p.y, p.x);
    this.turnTo(sim, nose);
    const off = Math.abs(wrapAngle(nose - ship.angle));
    if (off < (this.thrusting || braking ? BURN_KEEP_ANGLE : BURN_START_ANGLE)) {
      // Lined up: the push it turned for burns, alone (or, braking, with the other control taking
      // the drift), and the last of the turn takes out what's across.
      this.thrusting = this.fire(numbers, needX, needY, braking ? {} : { only: controlOf(role) }).has(role);
      return;
    }
    this.thrusting = false;
    // A trip's brake counted on coasting through its turn: the nose comes round, then it burns.
    if (brake !== null) return;
    // Otherwise, while the nose comes round, whatever else already pushes straight along the
    // change helps. The push being lined up waits: fired that far off, it spends itself turning the
    // ship's own motion, and the aim it is chasing never settles.
    this.fire(numbers, needX, needY, { without: role, straight: true });
  }

  /**
   * How to make a correction: without turning ("stay"), or which push to line up with it. Each
   * way is the turn it takes plus the burn after; the kept push gives way only to one that beats it
   * by `PICK_MARGIN`, so small corrections on a long trip don't turn the ship round each time.
   */
  private choose(numbers: DriveNumbers, needX: number, needY: number, stay: boolean): "stay" | PushRole {
    const { ship } = this;
    const need = Math.hypot(needX, needY);
    const needAngle = Math.atan2(needY, needX);
    const cost = new Map<PushRole, number>();
    let best: PushRole | null = null;
    for (const role of PUSH_ROLES) {
      const p = numbers.push[role];
      if (!p) continue;
      const nose = needAngle - Math.atan2(p.y, p.x);
      const seconds = turnSeconds(numbers.spin, wrapAngle(nose - ship.angle)) + need / size(p);
      cost.set(role, seconds);
      if (best === null || seconds < cost.get(best)!) best = role;
    }
    const kept = this.pick !== null && cost.has(this.pick) ? this.pick : null;
    let line = best;
    if (kept !== null && best !== null && cost.get(best)! * (1 + PICK_MARGIN) >= cost.get(kept)!) line = kept;
    if (stay && (line === null || this.reach(numbers, needX, needY) <= cost.get(line)!)) return "stay";
    // Nothing fitted pushes: "stay" fires nothing and leaves the nose be.
    return line ?? "stay";
  }

  /**
   * The controls that can fire with the nose where it is, as pairs of a control's side and its push
   * in the ship's frame. The `0` side is the control left off.
   */
  private sides(numbers: DriveNumbers): { thrust: [number, Vec][]; strafe: [number, Vec][] } {
    const { push } = numbers;
    const none: [number, Vec] = [0, { x: 0, y: 0 }];
    const thrust: [number, Vec][] = [none];
    const strafe: [number, Vec][] = [none];
    if (push.thrusterMain) thrust.push([1, push.thrusterMain]);
    if (push.thrusterReverse) thrust.push([-1, push.thrusterReverse]);
    if (push.thrusterStrafeRight) strafe.push([1, push.thrusterStrafeRight]);
    if (push.thrusterStrafeLeft) strafe.push([-1, push.thrusterStrafeLeft]);
    return { thrust, strafe };
  }

  /** A change in the world, in the ship's frame: x to the nose, y to the right. */
  private local(needX: number, needY: number): Vec {
    const cos = Math.cos(this.ship.angle);
    const sin = Math.sin(this.ship.angle);
    return { x: needX * cos + needY * sin, y: -needX * sin + needY * cos };
  }

  /**
   * How long the change takes without turning: each control at full for its share of it, so the
   * longer of the two. Infinity if the pushes it has can't make it at all from where the nose is,
   * or only by pushing well across it.
   */
  private reach(numbers: DriveNumbers, needX: number, needY: number): number {
    const n = this.local(needX, needY);
    const need = Math.hypot(n.x, n.y);
    if (need === 0) return 0;
    const { thrust, strafe } = this.sides(numbers);
    let best = Infinity;
    for (const [ts, t] of thrust) {
      for (const [ss, s] of strafe) {
        if (ts === 0 && ss === 0) continue;
        const seconds = exactly(ts === 0 ? null : t, ss === 0 ? null : s, n);
        if (seconds) best = Math.min(best, Math.max(seconds.a, seconds.b));
      }
    }
    return best;
  }

  /**
   * Fires the thrust and strafe settings whose push this tick comes closest to the change: each
   * control throttled for its own share, so nothing pushes past what's needed, and never both
   * halves of a pair. A control that wasn't firing needs a real share to start, and one that was
   * stops only near nothing, so a hair of change doesn't flicker it. Says which pushes fired.
   */
  private fire(
    numbers: DriveNumbers,
    needX: number,
    needY: number,
    { only = null, without = null, straight = false }: { only?: "thrust" | "strafe" | null; without?: PushRole | null; straight?: boolean } = {},
  ): Set<PushRole> {
    const { controls } = this.ship;
    const n = this.local(needX / TICK, needY / TICK);
    const sides = this.sides(numbers);
    const left = without ? { ...numbers, push: { ...numbers.push, [without]: undefined } } : numbers;
    const usable = without ? this.sides(left) : sides;
    const thrust = only === "strafe" ? usable.thrust.slice(0, 1) : usable.thrust;
    const strafe = only === "thrust" ? usable.strafe.slice(0, 1) : usable.strafe;
    let best = { thrust: 0, strafe: 0, miss: Math.hypot(n.x, n.y) };
    for (const [ts, t] of thrust) {
      for (const [ss, s] of strafe) {
        if (ts === 0 && ss === 0) continue;
        const { a, b } = closest(ts === 0 ? null : t, ss === 0 ? null : s, n);
        const miss = Math.hypot(a * t.x + b * s.x - n.x, a * t.y + b * s.y - n.y);
        if (miss < best.miss - 1e-9) best = { thrust: ts * a, strafe: ss * b, miss };
      }
    }
    // Only a push that lies straight along the change helps while the nose turns.
    if (straight && best.miss < Math.hypot(n.x, n.y)) {
      const tp = best.thrust > 0 ? sides.thrust.find(([sign]) => sign === 1) : best.thrust < 0 ? sides.thrust.find(([sign]) => sign === -1) : null;
      const sp = best.strafe > 0 ? sides.strafe.find(([sign]) => sign === 1) : best.strafe < 0 ? sides.strafe.find(([sign]) => sign === -1) : null;
      const x = (tp ? tp[1].x * Math.abs(best.thrust) : 0) + (sp ? sp[1].x * Math.abs(best.strafe) : 0);
      const y = (tp ? tp[1].y * Math.abs(best.thrust) : 0) + (sp ? sp[1].y * Math.abs(best.strafe) : 0);
      if ((x * n.x + y * n.y) / (Math.hypot(x, y) * Math.hypot(n.x, n.y)) < STRAIGHT_SHARE) best = { thrust: 0, strafe: 0, miss: 0 };
    }
    const keep = (value: number, before: number) =>
      Math.abs(value) >= (Math.sign(value) === Math.sign(before) && before !== 0 ? KEEP_SHARE : START_SHARE) ? value : 0;
    controls.thrust = keep(best.thrust, this.fired.thrust);
    controls.strafe = keep(best.strafe, this.fired.strafe);
    this.fired = { thrust: controls.thrust, strafe: controls.strafe };
    const fired = new Set<PushRole>();
    if (controls.thrust > 0) fired.add("thrusterMain");
    if (controls.thrust < 0) fired.add("thrusterReverse");
    if (controls.strafe > 0) fired.add("thrusterStrafeRight");
    if (controls.strafe < 0) fired.add("thrusterStrafeLeft");
    return fired;
  }

  /** Turns the nose toward an angle at the real turn rate, easing off so it settles without wobbling. */
  turnTo(sim: Sim, angle: number): void {
    const { ship } = this;
    const accel = this.numbers(sim).spin;
    const error = wrapAngle(angle - ship.angle);
    const left = Math.abs(error);
    const braking = Math.sqrt(2 * accel * SPIN_BRAKE_SHARE * left);
    const wanted = Math.sign(error) * Math.min(SPIN_LIMIT, braking, left * SETTLE_RATE);
    const change = wanted - ship.spin;
    // Once firing it finishes the correction, so it's one push and not a flicker.
    const direction = Math.sign(change);
    const finishing = direction === this.spinPush && Math.abs(change) > QUIET_SPIN * SPIN_PUSH_FINISH;
    if (Math.abs(change) > QUIET_SPIN || finishing) {
      ship.controls.turn = direction;
      this.spinPush = direction;
    } else {
      this.spinPush = 0;
      if (Math.abs(wanted) < QUIET_SPIN) ship.controls.stabilize = true;
    }
  }
}
