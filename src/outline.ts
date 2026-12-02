/**
 * A closed outline: one loop of points, no holes (`docs/free-shape-stations-plan.md`). Pure
 * geometry for a station's drawn shape: what is inside it, how far a point is from its edge,
 * where a ray leaves it, and where a moving circle first meets it. Either winding works.
 */

/** A point, in whatever axes the outline is in. */
export interface OutlinePoint {
  x: number;
  y: number;
}

export type Outline = readonly OutlinePoint[];

const EPSILON = 1e-6;

/** Whether a point is inside the outline (even-odd: a point on the edge may go either way). */
export function insideOutline(outline: Outline, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The nearest point of the outline's edge to a point: how far, and the unit way from it to the point. */
export function nearestEdge(outline: Outline, x: number, y: number): { distance: number; nx: number; ny: number } {
  let best = { distance: Infinity, nx: 1, ny: 0 };
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const length = ex * ex + ey * ey;
    const t = length > 0 ? Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / length)) : 0;
    const dx = x - (a.x + ex * t);
    const dy = y - (a.y + ey * t);
    const distance = Math.hypot(dx, dy);
    if (distance < best.distance) {
      // Right on the edge: the edge's own normal, out of the outline.
      const out = distance > 1e-9 ? { nx: dx / distance, ny: dy / distance } : edgeNormal(outline, i);
      best = { distance, ...out };
    }
  }
  return best;
}

/** Whether a point is inside the outline or nearer its edge than `margin`. */
export function nearOutline(outline: Outline, x: number, y: number, margin: number): boolean {
  if (insideOutline(outline, x, y)) return true;
  return margin > 0 && nearestEdge(outline, x, y).distance < margin;
}

/** Twice the outline's signed area: positive when it winds from +x toward +y. */
function winding(outline: Outline): number {
  let sum = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

/** Edge `i`'s unit normal, pointing out of the outline. */
function edgeNormal(outline: Outline, i: number): { nx: number; ny: number } {
  const a = outline[i];
  const b = outline[(i + 1) % outline.length];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const sign = winding(outline) >= 0 ? 1 : -1;
  // Plus zero, so a normal along an axis has no minus zero in it.
  return { nx: (sign * (b.y - a.y)) / length + 0, ny: (sign * -(b.x - a.x)) / length + 0 };
}

/** How far the outline reaches from the origin at most. */
export function outlineReach(outline: Outline): number {
  let reach = 0;
  for (const point of outline) reach = Math.max(reach, Math.hypot(point.x, point.y));
  return reach;
}

/** The box round the outline. */
export function outlineBounds(outline: Outline): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { x, y } of outline) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

/** The outline's length all the way round, and where each point sits along it. */
export function perimeter(outline: Outline): { total: number; at: number[] } {
  const at: number[] = [];
  let total = 0;
  for (let i = 0; i < outline.length; i++) {
    at.push(total);
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { total, at };
}

/** The point `along` units round the outline from its first point. */
export function pointAlong(outline: Outline, along: number): OutlinePoint {
  const { total, at } = perimeter(outline);
  const s = ((along % total) + total) % total;
  for (let i = outline.length - 1; i >= 0; i--) {
    if (at[i] > s) continue;
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const t = length > 0 ? (s - at[i]) / length : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  return outline[0];
}

/**
 * Where a ray from a point meets the outline's edge, nearest first: how far along its (unit) way,
 * and where round the outline. A meeting at a corner counts once.
 */
export function rayCrossings(outline: Outline, ox: number, oy: number, dx: number, dy: number): { t: number; along: number }[] {
  const { at } = perimeter(outline);
  const out: { t: number; along: number }[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const cross = dx * ey - dy * ex;
    // Running along the edge: it meets the edges at its ends instead.
    if (Math.abs(cross) < 1e-12) continue;
    const wx = a.x - ox;
    const wy = a.y - oy;
    const t = (wx * ey - wy * ex) / cross;
    const u = (wx * dy - wy * dx) / cross;
    if (t < -EPSILON || u < -EPSILON || u > 1 + EPSILON) continue;
    out.push({ t: Math.max(0, t), along: at[i] + Math.max(0, Math.min(1, u)) * Math.hypot(ex, ey) });
  }
  out.sort((a, b) => a.t - b.t);
  return out.filter((each, i) => i === 0 || each.t - out[i - 1].t > EPSILON);
}

/** Whether a segment passes through a box's inside (touching its sides doesn't count). */
export function segmentInBox(ax: number, ay: number, bx: number, by: number, minX: number, minY: number, maxX: number, maxY: number): boolean {
  let enter = 0;
  let exit = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q > 0;
    const r = q / p;
    if (p < 0) enter = Math.max(enter, r);
    else exit = Math.min(exit, r);
    return enter < exit;
  };
  return clip(-dx, ax - minX) && clip(dx, maxX - ax) && clip(-dy, ay - minY) && clip(dy, maxY - ay) && exit - enter > 1e-9;
}

/** Whether a box lies wholly inside the outline: sides on the edge count as inside. */
export function boxInside(outline: Outline, minX: number, minY: number, maxX: number, maxY: number): boolean {
  const x0 = minX + EPSILON;
  const y0 = minY + EPSILON;
  const x1 = maxX - EPSILON;
  const y1 = maxY - EPSILON;
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) if (!insideOutline(outline, x, y)) return false;
  return !crossesBox(outline, x0, y0, x1, y1);
}

/** Whether any of the outline's edge passes through a box's inside. */
export function crossesBox(outline: Outline, minX: number, minY: number, maxX: number, maxY: number): boolean {
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    if (segmentInBox(a.x, a.y, b.x, b.y, minX, minY, maxX, maxY)) return true;
  }
  return false;
}

/**
 * Where a circle moving from `(ax, ay)` by `(dx, dy)` first touches the outline as a solid: how
 * far along the move (0 to 1), the outline's outward normal there, and `depth`: how far along that
 * normal it must still go to rest just touching. A circle already overlapping (or a point inside)
 * gets `t` 0 and the shortest way out. Null when the move misses. A radius of 0 sweeps a point.
 */
export function sweepOutline(
  outline: Outline,
  ax: number,
  ay: number,
  dx: number,
  dy: number,
  radius: number,
): { t: number; nx: number; ny: number; depth: number } | null {
  if (outline.length < 3) return null;
  const inside = insideOutline(outline, ax, ay);
  const near = nearestEdge(outline, ax, ay);
  if (inside) return { t: 0, nx: -near.nx + 0, ny: -near.ny + 0, depth: near.distance + radius };
  if (near.distance < radius) return { t: 0, nx: near.nx + 0, ny: near.ny + 0, depth: radius - near.distance };
  let best: { t: number; nx: number; ny: number; depth: number } | null = null;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const { nx, ny } = edgeNormal(outline, i);
    const from = (ax - a.x) * nx + (ay - a.y) * ny;
    const closing = dx * nx + dy * ny;
    if (closing < 0 && from >= radius) {
      const t = (from - radius) / -closing;
      if (t <= 1 && (!best || t < best.t)) {
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const length = ex * ex + ey * ey;
        const u = length > 0 ? ((ax + dx * t - a.x) * ex + (ay + dy * t - a.y) * ey) / length : 0;
        if (u >= 0 && u <= 1) best = { t, nx, ny, depth: 0 };
      }
    }
    if (radius <= 0) continue;
    // Its corner, as a circle the size of the moving one.
    const px = ax - a.x;
    const py = ay - a.y;
    const qa = dx * dx + dy * dy;
    const qb = px * dx + py * dy;
    const qc = px * px + py * py - radius * radius;
    if (qa === 0 || qb >= 0) continue;
    const disc = qb * qb - qa * qc;
    if (disc < 0) continue;
    const t = (-qb - Math.sqrt(disc)) / qa;
    if (t < 0 || t > 1 || (best && t >= best.t)) continue;
    best = { t, nx: (px + dx * t) / radius, ny: (py + dy * t) / radius, depth: 0 };
  }
  return best;
}
