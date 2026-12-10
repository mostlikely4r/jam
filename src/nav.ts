/**
 * Places ships go round (`docs/navigation-plan.md`): the setting each place carries, and the
 * maths of going round its shape. Pure, no world: the sim lists the obstacles, this works out
 * the way past them.
 *
 * Every shape is an ellipse, turned: a place's reach circle is one with both axes the same. To go
 * round one, a point is mapped into the ellipse's own frame, scaled so the ellipse (grown by the
 * clearance) is the unit circle, planned round there with `pathAround`, and mapped back. Straight
 * lines stay straight under that map, so a path that clears the circle clears the ellipse.
 */
import { pathAround, type Path, type Vec } from "./route";

/** How ships treat a place: nobody minds it, ships passing by go round it, or round and nobody picks anything inside. */
export type NavSetting = "through" | "round" | "keep out";

export const NAV_SETTINGS: readonly NavSetting[] = ["through", "round", "keep out"];

/** A setting read from a file or a spec: anything unknown or missing is through. */
export function readNav(raw: unknown): NavSetting {
  return (NAV_SETTINGS as readonly unknown[]).includes(raw) ? (raw as NavSetting) : "through";
}

/** A place a ship goes round, as it stands at one moment. */
export interface NavObstacle {
  /** The place's id, so a ship can tell its own destination's place. */
  id: string;
  nav: "round" | "keep out";
  x: number;
  y: number;
  /** Half-axes: along its own x, and across. A circle has both the same. */
  a: number;
  b: number;
  /** Radians, the way every turn in the game goes. */
  turn: number;
  /** Its key in the player's chart (`docs/uncharted-plan.md`), if it has one: the player's pilots go round it only once charted. */
  chart?: string;
}

/** A point in the obstacle's own frame, where its shape grown by `clearance` is the unit circle. */
export function toUnit(o: NavObstacle, p: Vec, clearance = 0): Vec {
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  const cos = Math.cos(o.turn);
  const sin = Math.sin(o.turn);
  return {
    x: (dx * cos + dy * sin) / Math.max(1e-6, o.a + clearance),
    y: (-dx * sin + dy * cos) / Math.max(1e-6, o.b + clearance),
  };
}

/** Back from the obstacle's own frame into the world. */
export function fromUnit(o: NavObstacle, p: Vec, clearance = 0): Vec {
  const along = p.x * (o.a + clearance);
  const across = p.y * (o.b + clearance);
  const cos = Math.cos(o.turn);
  const sin = Math.sin(o.turn);
  return { x: o.x + along * cos - across * sin, y: o.y + along * sin + across * cos };
}

/** Whether a point is inside the shape, grown by `clearance`. */
export function insideObstacle(o: NavObstacle, x: number, y: number, clearance = 0): boolean {
  const p = toUnit(o, { x, y }, clearance);
  return p.x * p.x + p.y * p.y < 1;
}

/**
 * Where the segment from `from` (inside) to `to` (outside) crosses the edge of the shape grown by
 * `clearance`. Both inside or both outside: `to`.
 */
export function edgeToward(o: NavObstacle, from: Vec, to: Vec, clearance = 0): Vec {
  const p = toUnit(o, from, clearance);
  const q = toUnit(o, to, clearance);
  const t = crossing(p, q);
  if (t === null) return { ...to };
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

/** Where along p→q (0 to 1) the unit circle is crossed, going from inside to outside or back; null if it isn't. */
function crossing(p: Vec, q: Vec): number | null {
  const inP = p.x * p.x + p.y * p.y < 1;
  const inQ = q.x * q.x + q.y * q.y < 1;
  if (inP === inQ) return null;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const A = dx * dx + dy * dy;
  const B = 2 * (p.x * dx + p.y * dy);
  const C = p.x * p.x + p.y * p.y - 1;
  const root = Math.sqrt(Math.max(0, B * B - 4 * A * C));
  // Leaving the circle is the larger root; coming in, the smaller.
  const t = inP ? (-B + root) / (2 * A) : (-B - root) / (2 * A);
  return Math.min(1, Math.max(0, t));
}

function polylineLength(points: Vec[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return length;
}

/** Closest a segment comes to the origin. */
function segmentDistance(a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSq));
  return Math.hypot(a.x + dx * t, a.y + dy * t);
}

/** Whether the straight way from `from` to `to` passes through the shape grown by `clearance`. */
export function blocks(o: NavObstacle, from: Vec, to: Vec, clearance = 0): boolean {
  return segmentDistance(toUnit(o, from, clearance), toUnit(o, to, clearance)) < 1;
}

/**
 * The shortest way round one obstacle, as `pathAround` finds it in the obstacle's own frame,
 * mapped back to the world, its length measured there. A destination inside the true shape is
 * gone straight to: the setting shapes what a ship passes, never where it's going.
 */
export function pathRound(o: NavObstacle, from: Vec, to: Vec, clearance = 0): Path {
  if (insideObstacle(o, to.x, to.y)) return { points: [from, to], length: Math.hypot(to.x - from.x, to.y - from.y), bends: false, clipped: true };
  const path = pathAround(toUnit(o, from, clearance), toUnit(o, to, clearance), 1);
  if (!path.bends) return { points: [from, to], length: Math.hypot(to.x - from.x, to.y - from.y), bends: false, clipped: path.clipped };
  const points = [from, ...path.points.slice(1, -1).map((point) => fromUnit(o, point, clearance)), to];
  return { points, length: polylineLength(points), bends: true, clipped: path.clipped };
}

/**
 * The next spot to steer for on the way from `from` to `to` past one obstacle, or null if the
 * straight way is clear of it. From inside (a cloud drifted over the ship), it climbs out the
 * nearest way first, unless the plan's next corner takes it no deeper.
 */
export function cornerRound(o: NavObstacle, from: Vec, to: Vec, clearance = 0): Vec | null {
  if (insideObstacle(o, to.x, to.y)) return null;
  const p = toUnit(o, from, clearance);
  const q = toUnit(o, to, clearance);
  const ahead = Math.hypot(p.x, p.y);
  if (ahead < 1 && Math.hypot(q.x, q.y) >= 1) {
    const out = ahead > 1e-9 ? { x: (p.x / ahead) * 1.01, y: (p.y / ahead) * 1.01 } : { x: 1.01, y: 0 };
    const path = pathAround(out, q, 1);
    const next = path.bends ? path.points[1] : q;
    // Toward the next corner only if that way takes it no deeper; else straight out.
    const deeper = segmentDistance(p, next) < ahead * 0.99;
    const corner = deeper ? out : next;
    if (corner === q) return null;
    return fromUnit(o, corner, clearance);
  }
  const path = pathAround(p, q, 1);
  return path.bends ? fromUnit(o, path.points[1], clearance) : null;
}

/**
 * A path from `from` to `to` round every obstacle in the way, one after another as the way meets
 * them, as a ship flying it would. Obstacles holding either end are passed through: a ship can't
 * keep out of where it is or where it's going. Several in a row are handled in turn, up to a few.
 */
export function routeRound(obstacles: readonly NavObstacle[], from: Vec, to: Vec, clearance = 0): Vec[] {
  const points: Vec[] = [from];
  const live = obstacles.filter((o) => !insideObstacle(o, from.x, from.y, clearance) && !insideObstacle(o, to.x, to.y));
  let at = from;
  const used = new Set<NavObstacle>();
  for (let step = 0; step < 8; step++) {
    let first: NavObstacle | null = null;
    let nearest = Infinity;
    for (const o of live) {
      if (used.has(o) || insideObstacle(o, at.x, at.y, clearance) || !blocks(o, at, to, clearance)) continue;
      const distance = Math.hypot(o.x - at.x, o.y - at.y);
      if (distance < nearest) {
        nearest = distance;
        first = o;
      }
    }
    if (!first) break;
    used.add(first);
    const path = pathRound(first, at, to, clearance);
    if (!path.bends) continue;
    for (const point of path.points.slice(1, -1)) points.push(point);
    at = points[points.length - 1];
  }
  points.push(to);
  return points;
}

/**
 * Where a ship inside an obstacle it avoids goes, on its way along `path`: where the path crosses
 * out of the shape grown by `clearance`, whichever crossing is nearer along the path, behind it or
 * ahead. With no crossing on the path, straight out the nearest way.
 */
export function leaveAlong(o: NavObstacle, path: readonly Vec[], at: Vec, clearance = 0): Vec {
  // Where on the path the ship is: the nearest point on any leg.
  let bestLeg = 0;
  let bestT = 0;
  let bestDistance = Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / lengthSq));
    const distance = Math.hypot(a.x + dx * t - at.x, a.y + dy * t - at.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestLeg = i;
      bestT = t;
    }
  }
  const outside = (p: Vec) => !insideObstacle(o, p.x, p.y, clearance);
  let ahead: { point: Vec; distance: number } | null = null;
  let behind: { point: Vec; distance: number } | null = null;
  if (path.length >= 2) {
    const lerp = (a: Vec, b: Vec, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const here = lerp(path[bestLeg - 1], path[bestLeg], bestT);
    // Ahead: from here to the end of the leg, then each leg after.
    let walked = 0;
    let from = here;
    for (let i = bestLeg; i < path.length && !ahead; i++) {
      const to = path[i];
      if (outside(to)) {
        const point = edgeToward(o, from, to, clearance);
        ahead = { point, distance: walked + Math.hypot(point.x - from.x, point.y - from.y) };
      }
      walked += Math.hypot(to.x - from.x, to.y - from.y);
      from = to;
    }
    // Behind: from here back to the start of the leg, then each leg before.
    walked = 0;
    from = here;
    for (let i = bestLeg - 1; i >= 0 && !behind; i--) {
      const to = path[i];
      if (outside(to)) {
        const point = edgeToward(o, from, to, clearance);
        behind = { point, distance: walked + Math.hypot(point.x - from.x, point.y - from.y) };
      }
      walked += Math.hypot(to.x - from.x, to.y - from.y);
      from = to;
    }
  }
  const pick = ahead && behind ? (ahead.distance <= behind.distance ? ahead : behind) : (ahead ?? behind);
  if (pick) return nudgeOut(o, pick.point, clearance);
  const p = toUnit(o, at, clearance);
  const r = Math.hypot(p.x, p.y);
  return fromUnit(o, r > 1e-9 ? { x: (p.x / r) * 1.001, y: (p.y / r) * 1.001 } : { x: 1.001, y: 0 }, clearance);
}

/** A point on the edge, moved a hair outward so it reads as outside. */
function nudgeOut(o: NavObstacle, point: Vec, clearance: number): Vec {
  const p = toUnit(o, point, clearance);
  const r = Math.hypot(p.x, p.y);
  if (r >= 1.0005 || r < 1e-9) return point;
  return fromUnit(o, { x: (p.x / r) * 1.001, y: (p.y / r) * 1.001 }, clearance);
}
