/**
 * Real flames (`docs/real-flames-plan.md`): the maths and the memory for plumes, puffs and trails,
 * behind the `realFlames` switch. No canvas here, so it can be tested; the drawing stays in
 * `src/render.ts`. Drawing only: nothing here is read by the sim, a pilot or a save.
 */

import type { ThrusterRole } from "./parts";

/** A colour, red, green and blue, 0 to 255 each. */
export type Color = [number, number, number];

/** How long a small thruster's jet stays after its last firing, fading, in seconds of sim time. */
export const JET_LINGER = 0.12;
/** A trail point every this many seconds of sim time while a main engine burns. */
export const TRAIL_STEP = 0.1;
/** The most points a main mount's trail keeps. */
export const TRAIL_POINTS = 220;
/** Not drawn for longer than this, a ship's next point starts a new piece of trail. */
export const GAP_SECONDS = 0.25;
/** Faster than any ship flies on its own: a move quicker than this between two points is a jump. */
const JUMP_SPEED = 4000;
/** Drifting puffs: the most per ship and in all, the oldest going first. */
export const PUFFS_PER_SHIP = 40;
export const PUFFS_IN_ALL = 300;
/** Puffs leaving a small thruster each second at full level. */
const PUFF_RATE = 14;
/** The cold white of the small thrusters. */
export const PUFF_COLOR: Color = [190, 220, 255];

/**
 * A ship's drawn colour as a glow: brightened until its strongest channel is 255, so grey traffic
 * still glows and a pirate still burns red. Black has no hue to keep and glows white.
 */
export function glowColor([red, green, blue]: number[]): Color {
  const top = Math.max(red, green, blue);
  if (top <= 0) return [255, 255, 255];
  const k = 255 / top;
  return [Math.round(red * k), Math.round(green * k), Math.round(blue * k)];
}

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * A plume's picture, `width` by `height` pixels of red, green, blue and alpha: the nozzle at the left,
 * white-hot down the middle there, the colour round it, fading to nothing at the right. Made once per
 * colour by the caller and drawn stretched (`plume` in `docs/vision-guide.html`).
 */
export function plumePixels(color: Color, width = 256, height = 96): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const v = (y - height / 2) / (height / 2);
      const w = 0.2 + 0.5 * Math.sqrt(u) * (1 - u * 0.55);
      const fall = (1 - u) ** 1.7 * smooth(0, 0.03, u + 0.02);
      const body = Math.exp(-((v / w) ** 2) * 2.6) * fall;
      const core = clamp(Math.exp(-((v / (w * 0.42)) ** 2) * 3) * (1 - u) ** 3);
      const i = (y * width + x) * 4;
      for (let j = 0; j < 3; j++) data[i + j] = color[j] + (255 - color[j]) * core;
      data[i + 3] = 255 * clamp(body * 0.85 + core * 0.8) * smooth(1, 0.82, Math.abs(v));
    }
  }
  return data;
}

/** Plume length and width at a level, in ship radii, before the mount's scale: two thirds of the guide's. */
export function plumeSize(level: number): { length: number; width: number } {
  return { length: (2 / 3) * (1.6 + 4.2 * level), width: (2 / 3) * (0.75 + 0.45 * level) };
}

/** How much a plume breathes: 7% of its length, on the sim's clock and the ship's own phase. Still while paused. */
export function breath(now: number, phase: number): number {
  return 1 + 0.07 * Math.sin(now * 13 + phase * 7.3) * (0.7 + 0.3 * Math.sin(now * 5.1 + phase));
}

/** What carries a ship: a POI that may turn, or a deposit that doesn't. */
export interface Carrier {
  x: number;
  y: number;
  px: number;
  py: number;
  rotation?: number;
  prevRotation?: number;
}

/** The part of a ship the memory reads to keep a mark where it was made. */
export interface Carried {
  frame: Carrier;
  frameShare: number;
  carriedX: number;
  carriedY: number;
  prevCarriedX: number;
  prevCarriedY: number;
}

/** A thruster that works, with where it sits (ship frame, world units), the way its flame goes, and its level now. */
export interface Nozzle {
  id: string;
  role: ThrusterRole;
  x: number;
  y: number;
  /** Where the flame points, radians in the ship's frame. */
  direction: number;
  scale: number;
  /** How hard it fires now, 0 to 1, or null when it isn't. */
  level: number | null;
}

interface MountLike {
  id: string;
  role?: ThrusterRole;
  x: number;
  y: number;
  angle: number;
  scale?: number;
}

/** A ship's working thrusters, firing or not. A broken one, or one with no role, isn't there. */
export function nozzles(mounts: readonly MountLike[], working: (id: string) => boolean, firing: ReadonlyMap<string, number>, radius: number): Nozzle[] {
  const result: Nozzle[] = [];
  for (const mount of mounts) {
    if (!mount.role || !working(mount.id)) continue;
    const level = firing.get(mount.role);
    result.push({
      id: mount.id,
      role: mount.role,
      x: mount.x * radius,
      y: mount.y * radius,
      direction: (mount.angle * Math.PI) / 180,
      scale: mount.scale ?? 1,
      level: level === undefined ? null : level,
    });
  }
  return result;
}

/** Where a ship is drawn this frame, and what carries it. */
export interface Sighting {
  x: number;
  y: number;
  angle: number;
  /** Its own speed, without the carrying. */
  vx: number;
  vy: number;
  carried: Carried;
  /** How far the display sits between the last two ticks. */
  alpha: number;
}

export interface ObserveOptions {
  /** How long a trail lasts; at 0 there are none. */
  trailSeconds: number;
  /** Whether this ship leaves a trail at all (drones don't). */
  trail: boolean;
  /** Whether its small thrusters puff (not when it is drawn too small to see them). */
  puffs: boolean;
  /** The ship's colour, as it glows. */
  color: Color;
  random?: () => number;
}

/** A place kept where it was made: in its frame if the ship was fully carried, else less the ship's carrying. */
interface Mark {
  /** The frame it is kept in, or null for one kept less the carrying. */
  frame: Carrier | null;
  x: number;
  y: number;
}

export interface TrailPoint extends Mark {
  level: number;
  t: number;
  piece: number;
}

interface Puff extends Mark {
  vx: number;
  vy: number;
  t: number;
  life: number;
  size: number;
}

interface MainTrail {
  points: TrailPoint[];
  on: boolean;
  piece: number;
  /** The mount's scale: a bigger nozzle leaves a wider line. */
  scale: number;
  /** Where the nozzle is now, while it burns: the line runs up to it. */
  head: TrailPoint | null;
}

interface Entry {
  carried: Carried;
  color: Color;
  seen: number;
  mains: Map<string, MainTrail>;
  jets: Map<string, { level: number; t: number }>;
  puffs: Puff[];
  owed: Map<string, number>;
}

const framePlace = (frame: Carrier, alpha: number) => ({
  x: frame.px + (frame.x - frame.px) * alpha,
  y: frame.py + (frame.y - frame.py) * alpha,
  rotation: (frame.prevRotation ?? 0) + ((frame.rotation ?? 0) - (frame.prevRotation ?? 0)) * alpha,
});

const carriedPlace = (carried: Carried, alpha: number) => ({
  x: carried.prevCarriedX + (carried.carriedX - carried.prevCarriedX) * alpha,
  y: carried.prevCarriedY + (carried.carriedY - carried.prevCarriedY) * alpha,
});

/** A world place as a mark, in the way the ship is carried now. */
function markOf(carried: Carried, alpha: number, x: number, y: number): Mark {
  if (carried.frameShare >= 1) {
    const f = framePlace(carried.frame, alpha);
    const cos = Math.cos(f.rotation);
    const sin = Math.sin(f.rotation);
    const dx = x - f.x;
    const dy = y - f.y;
    return { frame: carried.frame, x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
  }
  const c = carriedPlace(carried, alpha);
  return { frame: null, x: x - c.x, y: y - c.y };
}

/** A speed in the same way as `markOf` keeps a place. */
function velocityOf(carried: Carried, alpha: number, vx: number, vy: number): [number, number] {
  if (carried.frameShare < 1) return [vx, vy];
  const { rotation } = framePlace(carried.frame, alpha);
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return [vx * cos + vy * sin, -vx * sin + vy * cos];
}

/** Where a mark is in the world now. */
function placeOf(mark: Mark, carried: Carried, alpha: number, dx = 0, dy = 0): [number, number] {
  const x = mark.x + dx;
  const y = mark.y + dy;
  if (mark.frame) {
    const f = framePlace(mark.frame, alpha);
    const cos = Math.cos(f.rotation);
    const sin = Math.sin(f.rotation);
    return [f.x + x * cos - y * sin, f.y + x * sin + y * cos];
  }
  const c = carriedPlace(carried, alpha);
  return [x + c.x, y + c.y];
}

/** A drawn point of a trail: where, how bright it was burned, and how old as a share of the trail's life. */
export interface RibbonPoint {
  x: number;
  y: number;
  level: number;
  age: number;
}

export interface DrawnPuff {
  /** The ship that blew it. */
  ship: object;
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

/** Every ship's exhaust memory: trail points, lingering jets and drifting puffs. Never saved. */
export class Exhaust {
  private ships = new Map<object, Entry>();
  private puffCount = 0;

  clear(): void {
    this.ships.clear();
    this.puffCount = 0;
  }

  /** Whether it remembers anything at all. */
  get empty(): boolean {
    return this.ships.size === 0;
  }

  /** How many trail points it holds, for every ship or one. */
  pointCount(key?: object): number {
    let count = 0;
    for (const [each, entry] of this.ships) if (key === undefined || each === key) for (const main of entry.mains.values()) count += main.points.length;
    return count;
  }

  /** The trail points of one ship's main mount, oldest first. */
  points(key: object, id: string): readonly TrailPoint[] {
    return this.ships.get(key)?.mains.get(id)?.points ?? [];
  }

  /** How many puffs drift, for every ship or one. */
  puffTotal(key?: object): number {
    if (key === undefined) return this.puffCount;
    return this.ships.get(key)?.puffs.length ?? 0;
  }

  has(key: object): boolean {
    return this.ships.has(key);
  }

  /**
   * A ship drawn at sim time `now`: its main engines leave points, its small thrusters jets and puffs.
   * Only ships that are drawn are seen, so a pirate the player can't see leaves nothing.
   */
  observe(key: object, at: Sighting, list: readonly Nozzle[], now: number, options: ObserveOptions): void {
    const random = options.random ?? Math.random;
    let entry = this.ships.get(key);
    if (entry && now < entry.seen) {
      // Time went back (a load): what it remembers is from another moment.
      this.forget(key);
      entry = undefined;
    }
    if (!entry) {
      entry = { carried: at.carried, color: options.color, seen: -Infinity, mains: new Map(), jets: new Map(), puffs: [], owed: new Map() };
      this.ships.set(key, entry);
    }
    entry.carried = at.carried;
    entry.color = options.color;
    const since = now - entry.seen;
    const gap = since > GAP_SECONDS;
    const elapsed = gap ? 0 : since;
    entry.seen = now;
    const cos = Math.cos(at.angle);
    const sin = Math.sin(at.angle);
    const world = (nozzle: Nozzle): [number, number] => [at.x + nozzle.x * cos - nozzle.y * sin, at.y + nozzle.x * sin + nozzle.y * cos];
    const leaves = options.trail && options.trailSeconds > 0;
    const seenMains = new Set<string>();
    for (const nozzle of list) {
      const firing = nozzle.level !== null;
      if (nozzle.role === "thrusterMain") {
        if (!leaves) continue;
        seenMains.add(nozzle.id);
        let main = entry.mains.get(nozzle.id);
        if (!main) {
          main = { points: [], on: false, piece: 0, scale: nozzle.scale, head: null };
          entry.mains.set(nozzle.id, main);
        }
        main.scale = nozzle.scale;
        const [x, y] = world(nozzle);
        const last = main.points[main.points.length - 1];
        let broke = gap;
        if (last && !broke) {
          const [lx, ly] = placeOf(last, entry.carried, at.alpha);
          broke = Math.hypot(x - lx, y - ly) > JUMP_SPEED * Math.max(0, now - last.t) + 40;
        }
        const push = (level: number) => {
          main!.points.push({ ...markOf(at.carried, at.alpha, x, y), level, t: now, piece: main!.piece });
          if (main!.points.length > TRAIL_POINTS) main!.points.shift();
        };
        if (firing) {
          const level = nozzle.level!;
          if (!main.on || broke) {
            main.piece++;
            push(level);
          } else if (now - last.t >= TRAIL_STEP - 1e-9) push(level);
          main.on = true;
          main.head = { ...markOf(at.carried, at.alpha, x, y), level, t: now, piece: main.piece };
        } else {
          if (main.on && !broke && last) push(main.head?.level ?? last.level);
          main.on = false;
          main.head = null;
        }
      } else if (firing) {
        const level = nozzle.level!;
        entry.jets.set(nozzle.id, { level, t: now });
        if (!options.puffs) continue;
        let owed = (entry.owed.get(nozzle.id) ?? 0) + PUFF_RATE * Math.max(0.15, level) * elapsed;
        const [x, y] = world(nozzle);
        while (owed >= 1) {
          owed -= 1;
          const bearing = at.angle + nozzle.direction + (random() - 0.5) * 0.35;
          const push = nozzle.scale * 12 * (3.5 + random() * 4);
          const [vx, vy] = velocityOf(at.carried, at.alpha, at.vx + Math.cos(bearing) * push, at.vy + Math.sin(bearing) * push);
          entry.puffs.push({ ...markOf(at.carried, at.alpha, x, y), vx, vy, t: now, life: (0.3 + 0.3 * random()) * Math.sqrt(nozzle.scale), size: 0.16 * 12 * nozzle.scale });
          this.puffCount++;
          if (entry.puffs.length > PUFFS_PER_SHIP) {
            entry.puffs.shift();
            this.puffCount--;
          }
          if (this.puffCount > PUFFS_IN_ALL) this.dropOldestPuff();
        }
        entry.owed.set(nozzle.id, owed);
      }
    }
    // A main engine gone from the list (broken, or the switch to no trails) ends its piece.
    for (const [id, main] of entry.mains) {
      if (seenMains.has(id)) continue;
      main.on = false;
      main.head = null;
    }
  }

  /** How strong a small thruster's jet is now, its level fading over `JET_LINGER` after its last firing; 0 when gone. */
  jet(key: object, id: string, now: number): number {
    const jet = this.ships.get(key)?.jets.get(id);
    if (!jet) return 0;
    const age = now - jet.t;
    if (age < 0 || age >= JET_LINGER) return 0;
    return jet.level * (1 - age / JET_LINGER);
  }

  /** Drops what is older than its life, and a ship once nothing of it is left. */
  prune(now: number, trailSeconds: number): void {
    for (const [key, entry] of this.ships) {
      if (now < entry.seen) {
        this.forget(key);
        continue;
      }
      // Out of sight for a while (or gone): its engines' pieces have ended.
      const lost = now - entry.seen > GAP_SECONDS;
      for (const [id, main] of entry.mains) {
        if (lost) {
          main.on = false;
          main.head = null;
        }
        while (main.points.length && (now - main.points[0].t > trailSeconds || trailSeconds <= 0)) main.points.shift();
        if (main.points.length === 0 && !main.on) entry.mains.delete(id);
      }
      const before = entry.puffs.length;
      entry.puffs = entry.puffs.filter((puff) => now - puff.t <= puff.life);
      this.puffCount -= before - entry.puffs.length;
      for (const [id, jet] of entry.jets) if (now - jet.t >= JET_LINGER) entry.jets.delete(id);
      if (entry.mains.size === 0 && entry.puffs.length === 0 && entry.jets.size === 0 && now - entry.seen > GAP_SECONDS) this.ships.delete(key);
    }
  }

  /**
   * Every trail as pieces to draw, each a run of points with its colour, a piece starting where the
   * engine was lit, the ship came back into sight or jumped. A burning engine's piece runs up to its nozzle.
   */
  *ribbons(now: number, alpha: number, trailSeconds: number): Generator<{ ship: object; color: Color; scale: number; points: RibbonPoint[] }> {
    if (trailSeconds <= 0) return;
    for (const [ship, entry] of this.ships) {
      for (const main of entry.mains.values()) {
        let run: RibbonPoint[] = [];
        let piece = -1;
        const all = main.on && main.head && now - entry.seen <= GAP_SECONDS ? [...main.points, main.head] : main.points;
        for (const point of all) {
          if (point.piece !== piece) {
            if (run.length > 1) yield { ship, color: entry.color, scale: main.scale, points: run };
            run = [];
            piece = point.piece;
          }
          const [x, y] = placeOf(point, entry.carried, alpha);
          run.push({ x, y, level: point.level, age: clamp((now - point.t) / trailSeconds) });
        }
        if (run.length > 1) yield { ship, color: entry.color, scale: main.scale, points: run };
      }
    }
  }

  /** Every drifting puff where it is now, growing and fading. */
  *drifting(now: number, alpha: number): Generator<DrawnPuff> {
    for (const [ship, entry] of this.ships) {
      for (const puff of entry.puffs) {
        const age = now - puff.t;
        if (age < 0 || age > puff.life) continue;
        const q = age / puff.life;
        const [x, y] = placeOf(puff, entry.carried, alpha, puff.vx * age, puff.vy * age);
        yield { ship, x, y, radius: puff.size * (1 + q * 5), alpha: 0.42 * (1 - q) ** 1.6 };
      }
    }
  }

  private forget(key: object): void {
    const entry = this.ships.get(key);
    if (!entry) return;
    this.puffCount -= entry.puffs.length;
    this.ships.delete(key);
  }

  private dropOldestPuff(): void {
    let oldest: Entry | null = null;
    for (const entry of this.ships.values()) if (entry.puffs.length && (!oldest || entry.puffs[0].t < oldest.puffs[0].t)) oldest = entry;
    if (!oldest) return;
    oldest.puffs.shift();
    this.puffCount--;
  }
}
