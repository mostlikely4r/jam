/**
 * A fire in flammable cloud (`docs/cloud-hazards-plan.md`, step 3): a ragged ring of flame that runs
 * outward from where a shot lit it. Behind the front it's burned out and safe; only the band of
 * flame, `band` deep, hurts. Pure: the sim keeps the fires and says how much flammable cloud there
 * is at a point, and this works out where the front is and how hot it is anywhere.
 */

/** How many directions a front is kept in. */
export const FIRE_RAYS = 32;
/** The slowest and fastest a direction runs, against `speed`. */
const FACTOR_LOW = 0.6;
const FACTOR_HIGH = 1.4;
/** The share of its reach over which a front fades out, at the end. */
const FADE_SHARE = 0.2;
/** Below this heat a direction has gone out, and stays out. */
const OUT_HEAT = 0.03;

export interface Fire {
  /** Where it started. Fixed in the world: the cloud may drift, the fire's start doesn't. */
  x: number;
  y: number;
  /** Seconds it has burned. */
  age: number;
  /** Each direction's own speed against `speed`, 0.6 to 1.4, varied smoothly round the ring. */
  factors: number[];
  /** How far the front is from the start in each direction. */
  reach: number[];
  /** How hot the front is in each direction, 0 to 1: the flammable amount there, faded near the end. 0 is out. */
  heat: number[];
}

/** What a fire's step needs: how fast a front runs at a full cloud, and where it dies out. */
export interface FireRules {
  speed: number;
  band: number;
  reach: number;
}

/** A small seeded random number source (mulberry32), so a fire's ragged shape is the same for a seed. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A new fire at a spot, from a seed. Its directions' speeds are a few slow waves round the ring,
 * so neighbours are alike and the whole is ragged, never a circle.
 */
export function startFire(x: number, y: number, seed: number): Fire {
  const random = seeded(seed);
  const waves = [1, 2, 3, 5].map((count) => ({ count, phase: random() * Math.PI * 2, weight: 0.5 + random() * 0.5 }));
  const total = waves.reduce((sum, wave) => sum + wave.weight, 0);
  const factors: number[] = [];
  for (let i = 0; i < FIRE_RAYS; i++) {
    const angle = (i / FIRE_RAYS) * Math.PI * 2;
    let wave = 0;
    for (const each of waves) wave += Math.sin(angle * each.count + each.phase) * each.weight;
    // -1 to 1, then onto the low to high range.
    const share = (wave / total + 1) / 2;
    factors.push(FACTOR_LOW + (FACTOR_HIGH - FACTOR_LOW) * Math.min(1, Math.max(0, share)));
  }
  return { x, y, age: 0, factors, reach: new Array(FIRE_RAYS).fill(0), heat: new Array(FIRE_RAYS).fill(1) };
}

/** The direction of ray `i`, in radians. */
export function rayAngle(i: number): number {
  return (i / FIRE_RAYS) * Math.PI * 2;
}

/** How much a front has left at a distance from its start: 1, then fading to 0 over the last fifth of its reach. */
export function fade(distance: number, reach: number): number {
  if (reach <= 0) return 0;
  const start = reach * (1 - FADE_SHARE);
  if (distance <= start) return 1;
  return Math.max(0, 1 - (distance - start) / (reach * FADE_SHARE));
}

/**
 * Moves a fire's front on by `dt`. Each direction still burning advances at
 * `speed × its factor × the flammable amount at its front`, and is as hot as that amount, faded near
 * the reach. Where the amount is 0 that part of the front stops and goes out for good.
 */
export function stepFire(fire: Fire, rules: FireRules, amountAt: (x: number, y: number) => number, dt: number): void {
  fire.age += dt;
  for (let i = 0; i < FIRE_RAYS; i++) {
    if (fire.heat[i] <= 0) continue;
    const angle = rayAngle(i);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const amount = Math.min(1, Math.max(0, amountAt(fire.x + cos * fire.reach[i], fire.y + sin * fire.reach[i])));
    fire.reach[i] = Math.min(rules.reach, fire.reach[i] + rules.speed * fire.factors[i] * amount * dt);
    const heat = amount * fade(fire.reach[i], rules.reach);
    fire.heat[i] = heat < OUT_HEAT ? 0 : heat;
  }
}

/** Whether a fire has gone out everywhere round its ring. */
export function fireOut(fire: Fire): boolean {
  return fire.heat.every((heat) => heat <= 0);
}

/** The front's distance and heat toward a direction, between the two rays either side of it. */
export function frontToward(fire: Fire, angle: number): { reach: number; heat: number } {
  const turn = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  const at = turn * FIRE_RAYS;
  const i = Math.floor(at) % FIRE_RAYS;
  const j = (i + 1) % FIRE_RAYS;
  const t = at - Math.floor(at);
  return {
    reach: fire.reach[i] * (1 - t) + fire.reach[j] * t,
    heat: fire.heat[i] * (1 - t) + fire.heat[j] * t,
  };
}

/**
 * How hot a fire is at a point, 0 to 1: the front's heat there when the point is inside the band,
 * `band` deep behind the front, and 0 ahead of the front or behind the band, where it's burned out.
 */
export function heatAt(fire: Fire, band: number, x: number, y: number): number {
  const dx = x - fire.x;
  const dy = y - fire.y;
  const distance = Math.hypot(dx, dy);
  const front = frontToward(fire, Math.atan2(dy, dx));
  if (front.heat <= 0 || distance > front.reach || distance < front.reach - band) return 0;
  return front.heat;
}

/** Whether a point is within `band` of a burning part of a fire's front, on either side of it: no new fire starts there. */
export function nearFront(fire: Fire, band: number, x: number, y: number): boolean {
  const dx = x - fire.x;
  const dy = y - fire.y;
  const front = frontToward(fire, Math.atan2(dy, dx));
  return front.heat > 0 && Math.abs(Math.hypot(dx, dy) - front.reach) < band;
}
