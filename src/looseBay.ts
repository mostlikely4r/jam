/**
 * Loose blocks in a bay (`docs/cargo-bays-plan.md`, step 2): everything the player scoops arrives
 * loose, a block the size of its cells that tumbles in its bay's box until it's placed. Blocks
 * knock into the box's walls, the placed items and each other, and feel the ship's thrust and
 * turning as forces in the box. Damped, and asleep once still, so a quiet bay costs nothing.
 *
 * Everything here is in the bay's grid frame, in cells: x across the bay, y from its front end
 * (the nose) back, as the ship screen draws the grid.
 */
import type { Module, MountId } from "./fitting";
import { canPlace, entryCells, footprint, type GridSpec, type Placed } from "./grid";
import { shapeOf } from "./parts";

/** One loose item in a bay: where its middle is on the grid, its turn, and how it moves. */
export interface LooseBlock {
  module: Module;
  /** The bay mount it rides in. */
  bay: MountId;
  /** Its middle, in cells (not whole). */
  x: number;
  y: number;
  /** Its turn in radians: 0 lies as the item does unturned. */
  angle: number;
  vx: number;
  vy: number;
  spin: number;
  /** Seconds it has been still: from `SLEEP_AFTER` on it sleeps and nothing moves it but a push or a knock. */
  still: number;
}

/** How fast the motion dies away, a second: along and turning. */
const DAMP = 1.2;
const SPIN_DAMP = 1.8;
/** How much a knock bounces back, and how much the surfaces grip. */
const BOUNCE = 0.3;
const GRIP = 0.4;
/** Slower than this, for `SLEEP_AFTER` seconds, a block sleeps. */
const SLEEP_SPEED = 0.08;
const SLEEP_SPIN = 0.1;
const SLEEP_AFTER = 0.5;
/** A push stronger than this (cells a second, a second) wakes the whole bay. */
const WAKE_PUSH = 1.5;
/** The strongest push a bay feels: a jolt such as a collision or a jump is cut down to this. */
const MOST_PUSH = 80;
/** The ship's acceleration, world units a second a second, felt as cells a second a second. */
export const FEEL = 0.04;
/** How hard the ship's turning flings blocks out from the bay's middle. */
const SPIN_FEEL = 0.3;
/** How fast a block comes in through the entry, cells a second. */
const ENTRY_SPEED = 6;
/** How deep two shapes may overlap and still count as touching, not in each other. */
const SLOP = 0.02;
const STEP = 1 / 120;

interface Point {
  x: number;
  y: number;
}

/**
 * How big a loose block is against the item placed: smaller, so it slides in and past the others
 * better (play P-35, a test of the feel). Its room in the bay is still counted at full size.
 */
export const LOOSE_SCALE = 0.75;

/** The width and height of a loose block, unturned, in cells. */
export function blockSize(module: Module): { w: number; h: number } {
  const { w, h } = shapeOf(module.part);
  return { w: w * LOOSE_SCALE, h: h * LOOSE_SCALE };
}

/** A block's four corners on the grid. */
export function blockCorners(block: Pick<LooseBlock, "module" | "x" | "y" | "angle">): Point[] {
  const { w, h } = blockSize(block.module);
  const c = Math.cos(block.angle);
  const s = Math.sin(block.angle);
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([x, y]) => ({ x: block.x + x * c - y * s, y: block.y + x * s + y * c }));
}

function rectCorners(x: number, y: number, w: number, h: number): Point[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function placedCorners(item: Placed): Point[] {
  const { w, h } = footprint(item);
  return rectCorners(item.x, item.y, w, h);
}

/**
 * Whether two convex shapes overlap, by separating axes: how deep, and the way (a unit vector
 * from `a` toward `b`) to push them apart. Null when they don't.
 */
function overlap(a: Point[], b: Point[]): { depth: number; nx: number; ny: number } | null {
  let depth = Infinity;
  let nx = 0;
  let ny = 0;
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i];
      const q = shape[(i + 1) % shape.length];
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      if (length === 0) continue;
      const ax = -(q.y - p.y) / length;
      const ay = (q.x - p.x) / length;
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const point of a) {
        const d = point.x * ax + point.y * ay;
        minA = Math.min(minA, d);
        maxA = Math.max(maxA, d);
      }
      for (const point of b) {
        const d = point.x * ax + point.y * ay;
        minB = Math.min(minB, d);
        maxB = Math.max(maxB, d);
      }
      const amount = Math.min(maxA - minB, maxB - minA);
      if (amount <= 0) return null;
      if (amount < depth) {
        depth = amount;
        nx = ax;
        ny = ay;
      }
    }
  }
  const middle = (shape: Point[]) => shape.reduce((sum, p) => ({ x: sum.x + p.x / shape.length, y: sum.y + p.y / shape.length }), { x: 0, y: 0 });
  const from = middle(a);
  const to = middle(b);
  if ((to.x - from.x) * nx + (to.y - from.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { depth, nx, ny };
}

/** How deep two shapes overlap: 0 when they don't. */
function depthOf(a: Point[], b: Point[]): number {
  return overlap(a, b)?.depth ?? 0;
}

/** Whether a point is inside a convex shape, its corners in order either way round. */
function inside(p: Point, shape: Point[]): boolean {
  let sign = 0;
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i];
    const b = shape[(i + 1) % shape.length];
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (cross === 0) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

/** A body the solver moves: a loose block, with its mass and turning mass (none: it can't move). */
interface Body {
  block: LooseBlock | null;
  invMass: number;
  invTurn: number;
}

function bodyOf(block: LooseBlock): Body {
  const { w, h } = blockSize(block.module);
  const mass = w * h;
  return { block, invMass: 1 / mass, invTurn: 12 / (mass * (w * w + h * h)) };
}

const FIXED: Body = { block: null, invMass: 0, invTurn: 0 };

/**
 * Pushes two shapes apart where they overlap, and takes out the speed with which they close,
 * with a little bounce and grip, turning each about where they touch. True if they touched.
 */
function knock(one: Body, a: Point[], two: Body, b: Point[]): boolean {
  const hit = overlap(a, b);
  if (!hit) return false;
  const { depth, nx, ny } = hit;
  // Where they touch: the middle of the corners each has inside the other, or else the corner of
  // `b` furthest into `a`.
  const corners = [...b.filter((p) => inside(p, a)), ...a.filter((p) => inside(p, b))];
  let deepB = b[0];
  for (const p of b) if (p.x * nx + p.y * ny < deepB.x * nx + deepB.y * ny) deepB = p;
  const touch = corners.length > 0 ? corners : [deepB];
  const cx = touch.reduce((sum, p) => sum + p.x, 0) / touch.length;
  const cy = touch.reduce((sum, p) => sum + p.y, 0) / touch.length;
  const total = one.invMass + two.invMass;
  if (total === 0) return true;
  const A = one.block;
  const B = two.block;
  const push = (Math.max(0, depth - SLOP) * 0.8) / total;
  if (A) {
    A.x -= nx * push * one.invMass;
    A.y -= ny * push * one.invMass;
  }
  if (B) {
    B.x += nx * push * two.invMass;
    B.y += ny * push * two.invMass;
  }
  const rax = A ? cx - A.x : 0;
  const ray = A ? cy - A.y : 0;
  const rbx = B ? cx - B.x : 0;
  const rby = B ? cy - B.y : 0;
  const velocity = (block: LooseBlock | null, rx: number, ry: number) => (block ? { x: block.vx - block.spin * ry, y: block.vy + block.spin * rx } : { x: 0, y: 0 });
  const va = velocity(A, rax, ray);
  const vb = velocity(B, rbx, rby);
  const rx = vb.x - va.x;
  const ry = vb.y - va.y;
  const closing = rx * nx + ry * ny;
  if (closing >= 0) return true;
  const apply = (jx: number, jy: number) => {
    if (A) {
      A.vx -= jx * one.invMass;
      A.vy -= jy * one.invMass;
      A.spin -= (rax * jy - ray * jx) * one.invTurn;
    }
    if (B) {
      B.vx += jx * two.invMass;
      B.vy += jy * two.invMass;
      B.spin += (rbx * jy - rby * jx) * two.invTurn;
    }
  };
  const ran = rax * ny - ray * nx;
  const rbn = rbx * ny - rby * nx;
  const j = (-(1 + BOUNCE) * closing) / (total + ran * ran * one.invTurn + rbn * rbn * two.invTurn);
  apply(j * nx, j * ny);
  // Grip: the sliding along the surface is slowed, by no more than the knock allows.
  const tx = rx - closing * nx;
  const ty = ry - closing * ny;
  const slide = Math.hypot(tx, ty);
  if (slide > 1e-6) {
    const ux = tx / slide;
    const uy = ty / slide;
    const rat = rax * uy - ray * ux;
    const rbt = rbx * uy - rby * ux;
    const jt = Math.min(GRIP * j, slide / (total + rat * rat * one.invTurn + rbt * rbt * two.invTurn));
    apply(-jt * ux, -jt * uy);
  }
  return true;
}

/** The bay's four walls, thick, just outside its grid. */
function wallsOf(grid: GridSpec): Point[][] {
  const t = 10;
  return [rectCorners(-t, -t, t, grid.h + 2 * t), rectCorners(grid.w, -t, t, grid.h + 2 * t), rectCorners(-t, -t, grid.w + 2 * t, t), rectCorners(-t, grid.h, grid.w + 2 * t, t)];
}

/** Whether a block is asleep: still long enough that nothing moves it until it's woken. */
export function asleep(block: LooseBlock): boolean {
  return block.still >= SLEEP_AFTER;
}

/**
 * Moves the loose blocks of one bay on by `dt` seconds. `push` is what they feel from the ship's
 * acceleration (already in cells, in the grid's frame); `spin` is the ship's turning rate, which
 * flings them out from the bay's middle. Blocks knock into the walls, the placed items and each
 * other.
 */
export function stepBay(grid: GridSpec, placed: Placed[], blocks: LooseBlock[], push: Point, spin: number, dt: number): void {
  if (blocks.length === 0 || dt <= 0) return;
  let px = push.x;
  let py = push.y;
  const strength = Math.hypot(px, py);
  if (strength > MOST_PUSH) {
    px *= MOST_PUSH / strength;
    py *= MOST_PUSH / strength;
  }
  const fling = spin * spin * SPIN_FEEL;
  // A real push, or a turn that flings, wakes them all.
  if (Math.min(strength, MOST_PUSH) > WAKE_PUSH || fling * Math.max(grid.w, grid.h) > WAKE_PUSH) for (const block of blocks) block.still = 0;
  if (blocks.every(asleep)) return;
  const walls = wallsOf(grid);
  const items = placed.map(placedCorners);
  const bodies = new Map(blocks.map((block) => [block, bodyOf(block)]));
  const steps = Math.min(24, Math.ceil(dt / STEP));
  const h = dt / steps;
  for (let step = 0; step < steps; step++) {
    for (const block of blocks) {
      if (asleep(block)) continue;
      block.vx += (px + fling * (block.x - grid.w / 2)) * h;
      block.vy += (py + fling * (block.y - grid.h / 2)) * h;
      block.vx *= 1 - DAMP * h;
      block.vy *= 1 - DAMP * h;
      block.spin *= 1 - SPIN_DAMP * h;
      block.x += block.vx * h;
      block.y += block.vy * h;
      block.angle += block.spin * h;
    }
    for (let round = 0; round < 2; round++) {
      for (const block of blocks) {
        if (asleep(block)) continue;
        const body = bodies.get(block)!;
        for (const shape of [...walls, ...items]) knock(FIXED, shape, body, blockCorners(block));
      }
      for (let i = 0; i < blocks.length; i++) {
        for (let j = i + 1; j < blocks.length; j++) {
          const a = blocks[i];
          const b = blocks[j];
          if (asleep(a) && asleep(b)) continue;
          if (!knock(bodies.get(a)!, blockCorners(a), bodies.get(b)!, blockCorners(b))) continue;
          // A knock from a moving block wakes a sleeping one.
          a.still = Math.min(a.still, SLEEP_AFTER - h);
          b.still = Math.min(b.still, SLEEP_AFTER - h);
        }
      }
    }
    for (const block of blocks) {
      if (asleep(block)) continue;
      if (Math.hypot(block.vx, block.vy) < SLEEP_SPEED && Math.abs(block.spin) < SLEEP_SPIN) block.still += h;
      else block.still = 0;
      if (asleep(block)) {
        block.vx = 0;
        block.vy = 0;
        block.spin = 0;
      }
    }
  }
  // Keep the angle small, so a save stays tidy.
  for (const block of blocks) block.angle = Math.atan2(Math.sin(block.angle), Math.cos(block.angle));
}

/** Which edge the bay's entry is on, and the way in from it. */
function entrySide(grid: GridSpec): { across: boolean; start: number; end: number; edge: number; inward: number } | null {
  const cells = entryCells(grid);
  if (cells.length === 0 || !grid.entry) return null;
  const across = grid.entry.y === 0 || grid.entry.y === grid.h - 1;
  if (across) {
    const top = grid.entry.y === 0;
    return { across, start: Math.min(...cells.map((c) => c.x)), end: Math.max(...cells.map((c) => c.x)) + 1, edge: top ? 0 : grid.h, inward: top ? 1 : -1 };
  }
  const left = grid.entry.x === 0;
  return { across, start: Math.min(...cells.map((c) => c.y)), end: Math.max(...cells.map((c) => c.y)) + 1, edge: left ? 0 : grid.w, inward: left ? 1 : -1 };
}

/**
 * Where an item would come in through the bay's entry: its block set just inside it, the first
 * place along the entry, from its middle out, where it overlaps no placed item and no loose
 * block. Null when there's none: the entry is clogged.
 */
export function entryPose(grid: GridSpec, placed: Placed[], blocks: LooseBlock[], module: Module): Pick<LooseBlock, "x" | "y" | "angle"> | null {
  const side = entrySide(grid);
  if (!side) return null;
  const { w, h } = blockSize(module);
  const span = side.end - side.start;
  // Long side along the entry, unless only the short side fits through.
  const turned = w > span && h <= span;
  const wide = turned ? h : w;
  const deep = turned ? w : h;
  const angle = side.across === turned ? Math.PI / 2 : 0;
  const along = side.across ? grid.w : grid.h;
  const low = Math.max(side.start + wide / 2, wide / 2);
  const high = Math.min(side.end - wide / 2, along - wide / 2);
  const middle = (side.start + side.end) / 2;
  const tries = [Math.min(high, Math.max(low, middle))];
  for (let off = 0.25; middle - off >= low || middle + off <= high; off += 0.25) {
    if (middle - off >= low) tries.push(middle - off);
    if (middle + off <= high) tries.push(middle + off);
  }
  // Just inside: touching the entry's edge, so it overlaps nothing that only lies beside it.
  const depth = side.edge + side.inward * (deep / 2);
  const items = placed.map(placedCorners);
  const others = blocks.map(blockCorners);
  for (const at of tries) {
    const pose = side.across ? { x: at, y: depth, angle } : { x: depth, y: at, angle };
    const shape = blockCorners({ module, ...pose });
    if (items.some((item) => depthOf(item, shape) > SLOP) || others.some((other) => depthOf(other, shape) > SLOP)) continue;
    return pose;
  }
  return null;
}

/** A new loose block coming in through the entry at `pose`, moving inward. `random` gives 0 up to 1. */
export function enteringBlock(grid: GridSpec, module: Module, bay: MountId, pose: Pick<LooseBlock, "x" | "y" | "angle">, random: () => number): LooseBlock {
  const side = entrySide(grid)!;
  const sideways = (random() - 0.5) * 1;
  const inward = ENTRY_SPEED * side.inward;
  return {
    module,
    bay,
    ...pose,
    vx: side.across ? sideways : inward,
    vy: side.across ? inward : sideways,
    spin: (random() - 0.5) * 4,
    still: 0,
  };
}

/**
 * Where a loose block snaps to when it's placed: the nearest spot on the grid where it fits beside
 * the placed items and sticks, as any placing does (it may sit on the entry: the player's call).
 * A spot clear of the other loose blocks is taken first; they're pushed out of one that isn't.
 */
export function snapSpot(grid: GridSpec, placed: Placed[], others: LooseBlock[], block: LooseBlock): Placed | null {
  const { w, h } = blockSize(block.module);
  // Lying nearer a quarter turn than none, it would rather go in turned.
  const sideways = Math.abs(Math.sin(block.angle)) > Math.SQRT1_2;
  const shapes = others.map(blockCorners);
  let best: Placed | null = null;
  let bestScore = Infinity;
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      for (const turned of w === h ? [false] : [false, true]) {
        const spot: Placed = { module: block.module, x, y, turned, bay: block.bay };
        if (!canPlace(grid, placed, spot)) continue;
        const size = footprint(spot);
        const distance = Math.hypot(x + size.w / 2 - block.x, y + size.h / 2 - block.y);
        const crowded = shapes.some((shape) => depthOf(rectCorners(x, y, size.w, size.h), shape) > 0.05);
        const score = distance + (crowded ? 1000 : 0) + (turned === sideways ? 0 : 0.01);
        if (score < bestScore) {
          best = spot;
          bestScore = score;
        }
      }
    }
  }
  return best;
}

/** How many cells the loose blocks take, all told: at their placed size, so loose cargo holds no more than packed. */
export function looseCells(blocks: LooseBlock[]): number {
  return blocks.reduce((sum, block) => {
    const { w, h } = shapeOf(block.module.part);
    return sum + w * h;
  }, 0);
}
