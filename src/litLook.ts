/**
 * The lit look (`docs/working-look-plan.md`, steps 1 and 2): the maths for light from the star on
 * hulls and rocks, behind the `litLook` switch. Pure: no canvas here, so it can be tested and the
 * drawing code stays short. Hulls keep their own outlines; this only says how bright each edge is.
 */

type Point = [number, number];
/** A colour, red, green and blue, 0 to 255 each. */
type Color = [number, number, number];

const mixed = (a: Color, b: Color, t: number): Color => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Color;

/** Where the light comes from with no star to take it from: the upper left, canvas y down. */
export const DEFAULT_LIGHT = Math.atan2(-1, -1);

/**
 * A colour as lit: 0 its own shadow, 0.5 itself, 1 its highlight. The shadow and the highlight are
 * worked from the colour itself, so a pirate stays red and a worn hull keeps its tint.
 */
export function lightTone(base: Color, k: number): Color {
  const t = Math.max(0, Math.min(1, k));
  const shadow = mixed(base, [8, 10, 18], 0.6);
  const highlight = mixed(base, [255, 250, 240], 0.5);
  return t < 0.5 ? mixed(shadow, base, t * 2) : mixed(base, highlight, (t - 0.5) * 2);
}

/** `lightTone` part way: at `strength` 0 the colour itself, unlit, at 1 as fully lit. */
export function litTone(base: Color, k: number, strength: number): Color {
  const tone = lightTone(base, k);
  return strength >= 1 ? tone : mixed(base, tone, Math.max(0, strength));
}

/** An outline's facets: each edge's outward normal, and the inner corner its band reaches in to. */
export interface Bevel {
  normals: Point[];
  inner: Point[];
}

/**
 * The bands along an outline, `depth` deep: each edge's outward normal and, at each corner, the
 * point the two bands meet inside, as in `bevel` in `docs/vision-guide.html`. A sharp corner's
 * meeting point is held in, so it can't shoot far off; the caller clips the bands to the outline.
 */
export function bevel(edge: Point[], depth: number): Bevel {
  const n = edge.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [px, py] = edge[i];
    const [qx, qy] = edge[(i + 1) % n];
    area += px * qy - qx * py;
  }
  const side = area > 0 ? 1 : -1;
  const normals = edge.map(([px, py], i): Point => {
    const [qx, qy] = edge[(i + 1) % n];
    const length = Math.hypot(qx - px, qy - py) || 1;
    return [((qy - py) / length) * side, (-(qx - px) / length) * side];
  });
  const inner = edge.map(([px, py], i): Point => {
    const a = normals[(i + n - 1) % n];
    const b = normals[i];
    const mx = a[0] + b[0];
    const my = a[1] + b[1];
    const k = 2 / Math.max(0.55, mx * mx + my * my);
    return [px - mx * k * depth, py - my * k * depth];
  });
  return { normals, inner };
}

/** How much a facet faces the light, -1 away to 1 straight at it: its normal against the light's angle. */
export function facing(normal: Point, light: number): number {
  return normal[0] * Math.cos(light) + normal[1] * Math.sin(light);
}

/** A rock's face: its corners in the rock's own frame (unit radius), which way it faces, and its own small difference. */
export interface RockFace {
  points: Point[];
  /** Its outward direction, in the rock's frame; null for the top face, which faces up at the viewer. */
  normal: Point | null;
  /** A small fixed brightness difference of its own, so neighbouring faces don't blend. */
  jitter: number;
}

const faces = new WeakMap<number[], RockFace[]>();

/** A seed made from a rock's own shape numbers, so the same rock is cut the same way every time. */
function seeded(shape: number[]): () => number {
  let state = 2166136261;
  for (const value of shape) state = Math.imul(state ^ Math.round(value * 1e6), 16777619);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 8) / 0x1000000;
  };
}

/** The outline's point at `i`, as `drawRockShape` places it, at unit radius. */
const outlineAt = (shape: number[], i: number): Point => {
  const a = (i / shape.length) * Math.PI * 2;
  return [Math.cos(a) * shape[i], Math.sin(a) * shape[i]];
};

/** The outline's distance out at an angle, between its two nearest points. */
function reachAt(shape: number[], angle: number): number {
  const n = shape.length;
  const at = ((((angle / (Math.PI * 2)) * n) % n) + n) % n;
  const i = Math.floor(at);
  const t = at - i;
  return shape[i] * (1 - t) + shape[(i + 1) % n] * t;
}

/**
 * A rock cut into faces (`docs/working-look-plan.md`, step 2): an uneven, off-centre inner ring of 4
 * to 6 corners, the top face; and triangles between it and the outline, the sides. No fan: the sides
 * meet the ring at its several corners, not in one middle point. Worked out once per `shape` array.
 */
export function rockFaces(shape: number[]): RockFace[] {
  const known = faces.get(shape);
  if (known) return known;
  const roll = seeded(shape);
  const n = shape.length;
  const corners = 4 + Math.floor(roll() * 3);
  // Off-centre, a little.
  const offAngle = roll() * Math.PI * 2;
  const off = 0.04 + roll() * 0.08;
  const centre: Point = [Math.cos(offAngle) * off, Math.sin(offAngle) * off];
  const start = roll() * Math.PI * 2;
  const angles: number[] = [];
  for (let j = 0; j < corners; j++) angles.push(start + ((j + 0.15 + roll() * 0.7) / corners) * Math.PI * 2);
  // Each corner part of the way from the off-centre middle to the outline, 35 to 65% out.
  const ring = angles.map((angle): Point => {
    const out = 0.35 + roll() * 0.3;
    const reach = reachAt(shape, angle);
    const edge: Point = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    return [centre[0] + (edge[0] - centre[0]) * out, centre[1] + (edge[1] - centre[1]) * out];
  });
  const ringAngle = ring.map(([x, y]) => Math.atan2(y - centre[1], x - centre[0]));
  /** The ring corner nearest in angle to a direction. */
  const nearest = (angle: number): number => {
    let best = 0;
    let gap = Infinity;
    ringAngle.forEach((each, j) => {
      const d = Math.abs(Math.atan2(Math.sin(angle - each), Math.cos(angle - each)));
      if (d < gap) [gap, best] = [d, j];
    });
    return best;
  };
  const result: RockFace[] = [];
  const side = (points: Point[]): RockFace => {
    const cx = points.reduce((sum, [x]) => sum + x, 0) / points.length - centre[0];
    const cy = points.reduce((sum, [, y]) => sum + y, 0) / points.length - centre[1];
    const length = Math.hypot(cx, cy) || 1;
    return { points, normal: [cx / length, cy / length], jitter: (roll() - 0.5) * 0.16 };
  };
  // Zip the outline to the ring: each outline edge to the ring corner it faces, and where that
  // corner changes, a triangle from the outline point across to each ring corner it steps over.
  const owner = (i: number): number => {
    const [ax, ay] = outlineAt(shape, i);
    const [bx, by] = outlineAt(shape, (i + 1) % n);
    return nearest(Math.atan2((ay + by) / 2 - centre[1], (ax + bx) / 2 - centre[0]));
  };
  for (let i = 0; i < n; i++) {
    const before = owner((i + n - 1) % n);
    const now = owner(i);
    // Step forward round the ring from the last edge's corner to this one's.
    for (let j = before; j !== now; j = (j + 1) % corners) result.push(side([outlineAt(shape, i), ring[j], ring[(j + 1) % corners]]));
    result.push(side([outlineAt(shape, i), outlineAt(shape, (i + 1) % n), ring[now]]));
  }
  result.push({ points: ring, normal: null, jitter: 0 });
  faces.set(shape, result);
  return result;
}

/** How bright a rock's face is, 0 to 1, with the light at `light` in the rock's own frame: the top face stays its own grey. */
export function rockFaceLight(face: RockFace, light: number): number {
  if (!face.normal) return 0.5;
  return Math.max(0.08, Math.min(0.92, 0.5 + 0.38 * facing(face.normal, light) + face.jitter));
}

/** The colour of a rock's face, from the rock's own grey, with the light at `light` in the rock's own frame. */
export function faceTone(grey: Color, face: RockFace, light: number, strength = 1): Color {
  return litTone(grey, rockFaceLight(face, light), strength);
}
