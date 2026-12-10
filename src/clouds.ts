/**
 * Clouds: soft, see-through places you fly into. The look and whatever a cloud does to a ship
 * read one strength from 0 to 1 at every point, worked out here from the shape alone, so the
 * drawing and the effect agree. Pure: nothing here reads the sim (docs/clouds-plan.md).
 */
import { orbitsAt, type Orbit } from "./sim";

/** A cloud's shape: its ellipse, its hole and its fade, as the world file and the game both hold it. */
export interface CloudShape {
  /** The seed its puffs, specks and banks come from: the same cloud is drawn the same every frame. */
  id: string;
  /** The ellipse's full width and height. */
  width: number;
  height: number;
  /** The hole's edge, as a share of the distance to the cloud's edge. 0 is no hole. */
  ringInner: number;
  /** How far the fade runs, as the same share. 0 is a hard edge. */
  falloff: number;
  /**
   * How much of the way round the cloud its body covers, in degrees, 1 to 360: a wall with a gap
   * is an arc of 330 round a body. 360 is all the way round. The ends are hard.
   */
  arc: number;
}

/**
 * A look's kind: a smooth glow, a dimmer grainy one, banks of cover with gaps between them,
 * grit: fewer, sharper specks that glint now and then, or ice: pale crystals that turn and
 * twinkle (`docs/cloud-hazards-plan.md`).
 */
export type CloudLookKind = "gas" | "dust" | "patchy" | "grit" | "ice";

/**
 * One look a cloud carries. A cloud can carry several, each filling the cloud's one outline with
 * its own colour, cover and layer: a glow behind the rocks and patchy cover over the ships.
 * Looks are only what you see: effects read the cloud's smooth strength and ignore them.
 */
export interface CloudLookSpec {
  kind: CloudLookKind;
  /** `#rrggbb`. */
  color: string;
  /** How much it covers where the cloud's strength is 1. */
  opacity: number;
  /** Back draws over the planets and under the stations, rocks and ships; front over the ships. */
  layer: "back" | "front";
  /** Lower draws first. Ties go by the cloud's place in the list, then the look's in its cloud. */
  drawOrder: number;
  /** Patchy only: a bank's radius, as a share of the cloud's own unit circle, 0.05 to 0.6. */
  bankSize?: number;
  /** Patchy only: how much of the cloud the banks cover, 0.1 to 1. It sets how many banks there are. */
  cover?: number;
  /** Patchy only: how fast the banks move, in the cloud's own radii a minute, 0 to 1. 0 is still banks. */
  drift?: number;
}

/** A patchy look's own settings as it comes: banks about a fifth of the cloud across, covering about 60%, drifting slowly. */
export const PATCHY_DEFAULTS = { bankSize: 0.22, cover: 0.6, drift: 0.15 } as const;
/** The ranges a patchy look's settings are kept in. */
export const PATCHY_RANGES = { bankSize: [0.05, 0.6], cover: [0.1, 1], drift: [0, 1] } as const;
/** Never more banks than this in one look, so a full-screen patchy cloud stays cheap to draw. */
export const MAX_BANKS = 80;
/**
 * Banks overlap, so more are scattered than `cover` alone would need; this is how many more.
 * The plan's guess, kept after a look: at 1.6 a cover of 0.6 still leaves gaps between banks.
 */
const BANK_OVERLAP = 1.6;
/** How far a bank wanders from its home, as a share of the cloud's own unit circle. */
const BANK_WANDER = 0.22;
/** How much a bank swells and shrinks round its own size, as a share of it. */
const BANK_SWELL = 0.25;

/**
 * What a cloud does to whatever is inside it: dampening as the penalty, nanites as the gift, grit
 * (micro asteroids) that hits a ship going faster than the safe speed, frozen, which cools the
 * guns and thrusters that sit idle in it, and flammable, which a shot can set burning
 * (`docs/cloud-hazards-plan.md`).
 */
export type CloudEffectKind = "dampening" | "nanites" | "grit" | "frozen" | "flammable";

/** One effect a cloud holds, and how much of its own strength it takes, 0 to 1. Effects stack. */
export interface CloudEffect {
  kind: CloudEffectKind;
  strength: number;
}

/** What the clouds do to a ship at a point: each kind's amount, 0 to 1. */
export interface CloudAmounts {
  dampening: number;
  nanites: number;
  grit: number;
  frozen: number;
  flammable: number;
}

/** A cloud as the game holds it, with the effects on it: what `cloudEffects` reads. */
export interface CloudField extends CloudShape {
  /** 0 to 1: how strongly its effects work where its strength is 1. */
  density: number;
  effects: CloudEffect[];
  /** Half its longer side, so a point outside that circle is skipped without working the shape. */
  radius: number;
  orbits: Orbit[];
  spinPeriod: number;
  spinPhase: number;
}

/** No cloud doing anything: what a ship outside every cloud feels. */
export const NO_CLOUD_EFFECTS: CloudAmounts = { dampening: 0, nanites: 0, grit: 0, frozen: 0, flammable: 0 };

/** Where a cloud is at a moment: its centre, and how far it has turned. */
export interface CloudAt {
  x: number;
  y: number;
  /** Radians, turning the same way as every other turn in the game. */
  turn: number;
}

/** A puff of gas, a speck of dust, grit or ice, or a bank of patchy cover, in the cloud's own unit circle, 0 to 1. */
export interface CloudPuff {
  x: number;
  y: number;
  /** Gas and patchy: the puff's or bank's radius, as a share of the cloud's. Dust, grit and ice: the speck's size, in screen pixels. */
  size: number;
  /** How bright it is against the cloud at that spot, 0 to 1. */
  brightness: number;
  /** Grit and ice: where in its own glint or twinkle cycle the speck starts, 0 to 1, so specks catch the light at different moments. */
  phase?: number;
}

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** How close to a hard edge two gradient stops sit, in edge units: near enough to read as a step. */
const HAIR = 1e-3;

/**
 * The strength at a distance `d` from the centre in edge units, where `d` 1 is the edge. It starts
 * at 0 in a hole, rises from `ringInner` to 1 over `falloff`, holds, then falls from `1 − falloff`
 * to 0 at the edge. Both are shares of the same distance, so a stretched cloud keeps its shape.
 */
export function strengthAt(shape: Pick<CloudShape, "ringInner" | "falloff">, d: number): number {
  if (!(d < 1)) return 0;
  const ring = clamp01(shape.ringInner);
  const fade = clamp01(shape.falloff);
  // With no hole nothing rises, and the cloud is full from the middle out.
  const rising = ring <= 0 ? 1 : fade <= 0 ? (d > ring ? 1 : 0) : clamp01((d - ring) / fade);
  const falling = fade <= 0 ? 1 : clamp01((1 - d) / fade);
  return Math.min(rising, falling);
}

/**
 * The strength of a cloud at a point of the world. The shape is built once, so a turn of the
 * cloud, a stretch of it and a later effect all read the same number.
 */
export function cloudStrength(shape: CloudShape, at: CloudAt, x: number, y: number): number {
  const halfWidth = Math.max(1e-6, shape.width / 2);
  const halfHeight = Math.max(1e-6, shape.height / 2);
  const dx = x - at.x;
  const dy = y - at.y;
  const cos = Math.cos(at.turn);
  const sin = Math.sin(at.turn);
  // Into the cloud's own frame, where the ellipse lies along its own axes.
  const along = (dx * cos + dy * sin) / halfWidth;
  const across = (-dx * sin + dy * cos) / halfHeight;
  // The arc: the cloud covers only that much of the way round itself, centred on its own +x axis,
  // and is empty outside it. It turns with the cloud, so the gap comes round with the spin.
  const arc = Math.max(1, Math.min(360, shape.arc));
  if (arc < 360 && Math.abs(Math.atan2(across, along)) > (arc * Math.PI) / 360) return 0;
  return strengthAt(shape, Math.hypot(along, across));
}

/** How far a cloud has turned at a time on the clock, in radians. 0 period stands still. */
export function cloudTurn(spinPeriod: number, spinPhase: number, time: number): number {
  return spinPhase + (spinPeriod === 0 ? 0 : (Math.PI * 2 * time) / spinPeriod);
}

/** Where a cloud is at a time on the clock: its centre from its orbits, and its turn. */
export function cloudAt(cloud: { orbits: Orbit[]; spinPeriod: number; spinPhase: number }, time: number): CloudAt {
  const { x, y } = orbitsAt(cloud.orbits, time);
  return { x, y, turn: cloudTurn(cloud.spinPeriod, cloud.spinPhase, time) };
}

/**
 * What the clouds do at a point: each effect's amount is its strength times the cloud's density
 * times the cloud's own strength there. Overlapping clouds add up, and each kind is capped at 1.
 * Pure, and tested: this is the one rule the sim's dampening and nanites both read.
 */
export function cloudEffects(clouds: readonly CloudField[], time: number, x: number, y: number): CloudAmounts {
  const out: CloudAmounts = { ...NO_CLOUD_EFFECTS };
  for (const cloud of clouds) {
    const at = cloudAt(cloud, time);
    // A cloud reaches no further than the circle round it, so a point outside is nothing.
    if (Math.hypot(x - at.x, y - at.y) > cloud.radius) continue;
    const strength = cloudStrength(cloud, at, x, y) * clamp01(cloud.density);
    if (strength <= 0) continue;
    for (const effect of cloud.effects) out[effect.kind] += clamp01(effect.strength) * strength;
  }
  for (const kind of Object.keys(out) as CloudEffectKind[]) out[kind] = clamp01(out[kind]);
  return out;
}

/**
 * The gradient's stops, in edge units, in order: the shape's own corners, plus the crossing where
 * the two fades meet, so a filled gradient is the same rule `strengthAt` gives.
 */
export function cloudStops(shape: Pick<CloudShape, "ringInner" | "falloff">): number[] {
  const ring = clamp01(shape.ringInner);
  const fade = clamp01(shape.falloff);
  const points = [0, 1];
  if (fade > 0) {
    if (ring > 0) points.push(ring, ring + fade);
    points.push(1 - fade);
    // Past the middle of the cloud, the inner fade and the outer one are both running: the
    // smaller of them turns over where they meet, so that is a stop of its own.
    if (ring + fade > 1 - fade) points.push((1 + ring) / 2);
  } else {
    // A hard edge: two stops a hair apart, so it reads as a step rather than a long fade.
    if (ring > 0) points.push(Math.max(0, ring - HAIR), Math.min(1, ring + HAIR));
    points.push(1 - HAIR);
  }
  const inside = points.map((point) => Math.min(1, Math.max(0, point)));
  return [...new Set(inside)].sort((a, b) => a - b);
}

/** The same numbers from the same text every time, so a cloud's inside never changes. */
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

/**
 * A look's inside: a few soft puffs for gas, a few hundred specks for dust, fewer and sharper ones
 * for grit, each with its own glint phase, and paler crystals for ice that turn and twinkle.
 * Seeded from the cloud's id and the look's place in it (`id:index`), so the same look is drawn
 * the same every frame and two looks of one kind in one cloud don't sit on top of each other.
 * Kept inside the edge.
 */
export function cloudPuffs(seed: string, kind: CloudLookKind): CloudPuff[] {
  const random = seeded(seed);
  const gas = kind === "gas";
  const grit = kind === "grit";
  const ice = kind === "ice";
  const puffs: CloudPuff[] = [];
  const count = gas ? 14 : grit ? 140 : ice ? 120 : 320;
  for (let i = 0; i < count; i++) {
    const reach = Math.sqrt(random()) * 0.85;
    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach;
    if (grit) puffs.push({ x, y, size: 0.9 + random() * 0.9, brightness: 0.6 + random() * 0.4, phase: random() });
    else if (ice) puffs.push({ x, y, size: 0.9 + random() * 0.8, brightness: 0.55 + random() * 0.45, phase: random() });
    else puffs.push({ x, y, size: gas ? 0.2 + random() * 0.3 : 0.8 + random() * 1.4, brightness: gas ? 0.3 + random() * 0.5 : 0.35 + random() * 0.65 });
  }
  return puffs;
}

/** A patchy setting kept in its range; a missing or bad one is the default. */
function patchy(look: Pick<CloudLookSpec, "bankSize" | "cover" | "drift">, key: keyof typeof PATCHY_DEFAULTS): number {
  const value = look[key];
  const [low, high] = PATCHY_RANGES[key];
  return typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : PATCHY_DEFAULTS[key];
}

/** How many banks a patchy look has: enough, with overlap, to cover about `cover` of the cloud, and never past the cap. */
export function bankCount(look: Pick<CloudLookSpec, "bankSize" | "cover">): number {
  const size = patchy(look, "bankSize");
  return Math.min(MAX_BANKS, Math.max(1, Math.round((patchy(look, "cover") * BANK_OVERLAP) / (size * size))));
}

/**
 * A patchy look's banks at a moment on the sim clock, in the cloud's own unit circle. Each bank
 * has a seeded home and wanders on its own slow closed loop round it (a seeded sine on x and one
 * on y), and swells and shrinks on a period of its own, so gaps open and close even where two
 * banks never cross. How fast is `drift`: 0 holds every bank still. The id, the index and the
 * clock alone decide it, so the same moment always looks the same and nothing is saved. Pure.
 */
export function cloudBanks(cloudId: string, index: number, look: Pick<CloudLookSpec, "bankSize" | "cover" | "drift">, time: number): CloudPuff[] {
  const random = seeded(`${cloudId}:${index}:banks`);
  const size = patchy(look, "bankSize");
  // Radians a second for a loop the wander's size to move at about `drift` radii a minute.
  const pace = patchy(look, "drift") / 60 / BANK_WANDER;
  const count = bankCount(look);
  const banks: CloudPuff[] = [];
  for (let i = 0; i < count; i++) {
    // The same draws for each bank whatever the count, so turning cover up adds banks and keeps the rest.
    const reach = Math.sqrt(random()) * 0.85;
    const angle = random() * Math.PI * 2;
    const wanderX = BANK_WANDER * (0.5 + random() * 0.5);
    const wanderY = BANK_WANDER * (0.5 + random() * 0.5);
    const speedX = pace * (0.6 + random() * 0.6);
    const speedY = pace * (0.6 + random() * 0.6);
    const speedSwell = pace * (0.8 + random() * 0.8);
    const phaseX = random() * Math.PI * 2;
    const phaseY = random() * Math.PI * 2;
    const phaseSwell = random() * Math.PI * 2;
    // Near full, so at opacity 1 a bank hides what is under it.
    const brightness = 0.9 + random() * 0.1;
    let x = Math.cos(angle) * reach + wanderX * Math.sin(phaseX + speedX * time);
    let y = Math.sin(angle) * reach + wanderY * Math.sin(phaseY + speedY * time);
    // Kept inside 0.85 of the edge, as puffs are, so a bank never hangs off the cloud.
    const out = Math.hypot(x, y);
    if (out > 0.85) {
      x *= 0.85 / out;
      y *= 0.85 / out;
    }
    banks.push({ x, y, size: size * (1 + BANK_SWELL * Math.sin(phaseSwell + speedSwell * time)), brightness });
  }
  return banks;
}
