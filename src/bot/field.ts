/**
 * The player bot's eye for a field (`docs/player-bot-plan.md`, step 2): which rock to set out for,
 * which ore to pass through, where a click may land, and the way out to fly home. Geometry over what
 * a player sees, with no orders given and nothing remembered, so each rule can be tested by itself.
 *
 * Every number here is a guess from the user's description of their own play, kept in one place.
 */
import { SHIP_RADIUS, type Loose, type Rock } from "../sim";

/** How far out it looks for a rock to set out for: a trip it can see the start of. */
export const TARGET_REACH = 1500;
/** Rocks this close to a target are worked from the same spot, and count towards it. */
const CLUSTER_REACH = 300;
/** What each tier of rock at a target is worth, in units of flying, and the most that counts. */
const SIZE_WORTH = 150;
const SIZE_MOST = 8;
/** What a unit a second of drift costs a target, in units of flying. */
const DRIFT_COST = 15;
/** Room for this many ore or fewer is nearly full: a large rock's ore wouldn't fit. */
export const NEARLY_FULL = 3;
/** A small rock is only worth a shot this near and this far off the nose (radians). */
const SMALL_REACH = 300;
const SMALL_ANGLE = 0.35;
/** The pieces it keeps shooting are within this of their edge, and fly away slower than this. */
export const SWEEP_REACH = 400;
export const FLYING_AWAY = 40;
/** How far out loose ore is worth a trip, and how far off a piece another still belongs to its pile. */
export const PILE_REACH = 800;
const PILE_WIDTH = 90;
/** Ore drifting faster than this, against the ship's surroundings, is left. */
export const ORE_FAST = 45;
/**
 * How far past a piece of ore a click lands. Measured (2026-12-03, a bare floater, 40 clicks each): up
 * to 20 past, all 40 took the ore, in about 28 s. From 90 past on, the ship passes at speed and some 40
 * wide of the line, and 16 of 40 did, in about 16 s.
 */
const PAST_PILE = 20;
/** The room a click keeps from any rock's edge, past the hull's own. */
const ROCK_ROOM = 15;
/** Ore this near a rock's edge lies against it: a slow move straight in. */
export const ORE_AGAINST = 40;
/** The ways out of a field it compares. */
const WAYS_OUT = 16;

interface Point {
  x: number;
  y: number;
}

interface Moving extends Point {
  vx: number;
  vy: number;
}

/** The smallest turn from one angle to another, signed. */
export function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function standing(rock: Rock): boolean {
  return rock.hp > 0 && !rock.arriving && !rock.held;
}

/** Whether a small rock happens to be right in front and near. */
export function rightInFront(ship: Point & { angle: number }, rock: Rock): boolean {
  const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y);
  return distance < SMALL_REACH && Math.abs(turnBetween(ship.angle, Math.atan2(rock.y - ship.y, rock.x - ship.x))) < SMALL_ANGLE;
}

/**
 * The rock to set out for: the nearest large one or cluster that doesn't move much, a medium one
 * once the bay is nearly full. A cluster is medium rocks close by each other. Small rocks don't
 * count, except one right in front. Null when none is worth it.
 */
export function pickTarget(ship: Point & { angle: number }, rocks: readonly Rock[], room: number): Rock | null {
  const near = rocks.filter((rock) => standing(rock) && Math.hypot(rock.x - ship.x, rock.y - ship.y) < TARGET_REACH + CLUSTER_REACH);
  const nearlyFull = room <= NEARLY_FULL;
  let best: Rock | null = null;
  let bestScore = Infinity;
  let small: Rock | null = null;
  for (const rock of near) {
    const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (distance > TARGET_REACH) continue;
    if (rock.tier === 0) {
      if (rightInFront(ship, rock)) small ??= rock;
      continue;
    }
    if (nearlyFull && rock.tier > 1) continue;
    let size = rock.tier * 2;
    // With little room left, more rocks than one is more ore than fits.
    if (!nearlyFull) {
      for (const other of near) {
        if (other !== rock && other.tier > 0 && Math.hypot(other.x - rock.x, other.y - rock.y) < CLUSTER_REACH) size += other.tier;
      }
    }
    const score = distance + Math.hypot(rock.vx, rock.vy) * DRIFT_COST - Math.min(SIZE_MOST, size) * SIZE_WORTH;
    if (score < bestScore) {
      bestScore = score;
      best = rock;
    }
  }
  return best ?? small;
}

/** Whether a piece is close enough to keep shooting at, and not flying away too fast. */
export function worthShooting(ship: Moving, rock: Rock): boolean {
  if (!standing(rock)) return false;
  const dx = rock.x - ship.x;
  const dy = rock.y - ship.y;
  const distance = Math.hypot(dx, dy) || 1;
  if (distance - rock.radius > SWEEP_REACH) return false;
  return ((rock.vx - ship.vx) * dx + (rock.vy - ship.vy) * dy) / distance < FLYING_AWAY;
}

/** Ore lying loose together: the piece to fly through, and how many there are at it. */
export interface Pile {
  ore: Loose;
  count: number;
}

/** The ore lying loose in reach and slow enough to fetch. */
export function looseInReach(ship: Point, ores: readonly Loose[], skip: ReadonlySet<Loose>): Loose[] {
  return ores.filter((ore) => !skip.has(ore) && Math.hypot(ore.vx, ore.vy) < ORE_FAST && Math.hypot(ore.x - ship.x, ore.y - ship.y) < PILE_REACH);
}

/** The pile worth a pass first: the most ore on the line through a piece, for the way there. */
export function bestPile(ship: Point, loose: readonly Loose[]): Pile | null {
  let best: Pile | null = null;
  let bestScore = 0;
  for (const ore of loose) {
    const distance = Math.hypot(ore.x - ship.x, ore.y - ship.y) || 1;
    const ux = (ore.x - ship.x) / distance;
    const uy = (ore.y - ship.y) / distance;
    let count = 0;
    for (const other of loose) {
      const along = (other.x - ship.x) * ux + (other.y - ship.y) * uy;
      const across = Math.abs((other.x - ship.x) * uy - (other.y - ship.y) * ux);
      if (along > 0 && along < distance + PILE_WIDTH && across < PILE_WIDTH) count += other.count;
    }
    const score = count / (distance + 200);
    if (score > bestScore) {
      bestScore = score;
      best = { ore, count };
    }
  }
  return best;
}

/**
 * Where to head, from here, to come to a station at `dx, dy` that moves at `vx, vy` against what
 * carries the ship. Within `held` of it the station carries the ship too, so that last stretch needs
 * no lead.
 */
export function leadOn(dx: number, dy: number, vx: number, vy: number, speed: number, held: number): Point {
  let lead = 0;
  // It settles where the station is slower; where it isn't, a few rounds is as good a guess as any.
  for (let i = 0; i < 12; i++) lead = Math.max(0, Math.hypot(dx + vx * lead, dy + vy * lead) - held) / speed;
  return { x: dx + vx * lead, y: dy + vy * lead };
}

/**
 * How wide a ship at speed `ship` passes that station on its present course: how far it is now, when
 * it's behind.
 */
export function passes(dx: number, dy: number, vx: number, vy: number, ship: { vx: number; vy: number }, held: number): number {
  const wide = (x: number, y: number, wx: number, wy: number) => {
    const seconds = Math.max(0, (x * wx + y * wy) / (wx * wx + wy * wy || 1));
    return Math.hypot(x - wx * seconds, y - wy * seconds);
  };
  const wx = ship.vx - vx;
  const wy = ship.vy - vy;
  const speed = Math.hypot(wx, wy);
  const along = (dx * wx + dy * wy) / (speed || 1);
  const past = wide(dx, dy, wx, wy);
  if (along <= 0 || past >= held || Math.hypot(dx, dy) <= held) return past;
  // Where the station takes over carrying it, and from there on its own speed alone.
  const until = (along - Math.sqrt(held * held - past * past)) / speed;
  return wide(dx - wx * until, dy - wy * until, ship.vx, ship.vy);
}

/** The first rock a straight line runs into, a hull and `room` wide, or null. */
export function firstOnLine(from: Point, to: Point, rocks: readonly Rock[], exclude: Rock | null = null, room = ROCK_ROOM): { rock: Rock; along: number } | null {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (distance < 1) return null;
  const ux = (to.x - from.x) / distance;
  const uy = (to.y - from.y) / distance;
  let best: { rock: Rock; along: number } | null = null;
  for (const rock of rocks) {
    if (rock.hp <= 0 || rock === exclude) continue;
    const rx = rock.x - from.x;
    const ry = rock.y - from.y;
    const middle = rx * ux + ry * uy;
    const across = Math.abs(rx * uy - ry * ux);
    const width = rock.radius + SHIP_RADIUS + room;
    if (middle <= 0 || across >= width) continue;
    // Where the hull would first be that near the rock.
    const along = middle - Math.sqrt(width * width - across * across);
    if (along > distance) continue;
    if (!best || along < best.along) best = { rock, along: Math.max(0, along) };
  }
  return best;
}

/** The rock a piece of ore lies against, or null. */
export function againstRock(ore: Point, rocks: readonly Rock[]): Rock | null {
  let best: Rock | null = null;
  let bestGap = ORE_AGAINST;
  for (const rock of rocks) {
    if (rock.hp <= 0) continue;
    const gap = Math.hypot(rock.x - ore.x, rock.y - ore.y) - rock.radius;
    if (gap < bestGap) {
      bestGap = gap;
      best = rock;
    }
  }
  return best;
}

/**
 * Where to click to pass through a piece of ore: past it on the line from the ship, but always short
 * of the first rock there, so no click lands on or behind one. Null when a rock is in front of the
 * ore itself. `slow`: the ore lies against a rock, so the last of the way is a slow move straight in.
 */
export function scoopSpot(ship: Point, ore: Point, rocks: readonly Rock[]): { x: number; y: number; slow: boolean } | null {
  const distance = Math.hypot(ore.x - ship.x, ore.y - ship.y) || 1;
  const ux = (ore.x - ship.x) / distance;
  const uy = (ore.y - ship.y) / distance;
  const against = againstRock(ore, rocks);
  const far = distance + PAST_PILE;
  const hit = firstOnLine(ship, { x: ship.x + ux * far, y: ship.y + uy * far }, rocks);
  let reach = far;
  if (hit) {
    if (hit.along < distance && hit.rock !== against) return null;
    reach = hit.along;
  }
  return { x: ship.x + ux * reach, y: ship.y + uy * reach, slow: against !== null };
}

/**
 * The heading out of a field, from deep inside it: the side with the fewest rocks on the way, less
 * for a longer way and for turning away from home. Null when the straight way home is clear.
 */
export function wayOut(ship: Point, field: { poi: Point; radius: number }, rocks: readonly Rock[], home: Point): number | null {
  const ox = ship.x - field.poi.x;
  const oy = ship.y - field.poi.y;
  if (Math.hypot(ox, oy) >= field.radius) return null;
  const homeward = Math.atan2(home.y - ship.y, home.x - ship.x);
  /** How far it is to the field's edge on a heading. */
  const toEdge = (angle: number) => {
    const along = ox * Math.cos(angle) + oy * Math.sin(angle);
    return -along + Math.sqrt(Math.max(0, along * along + field.radius * field.radius - ox * ox - oy * oy));
  };
  const inWay = (angle: number) => {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const edge = toEdge(angle);
    let count = 0;
    for (const rock of rocks) {
      if (rock.hp <= 0) continue;
      const rx = rock.x - ship.x;
      const ry = rock.y - ship.y;
      const along = rx * ux + ry * uy;
      if (along > 0 && along < edge && Math.abs(rx * uy - ry * ux) < rock.radius + SHIP_RADIUS + ROCK_ROOM) count++;
    }
    return count;
  };
  if (inWay(homeward) === 0) return null;
  let best = homeward;
  let bestCost = Infinity;
  for (let i = 0; i < WAYS_OUT; i++) {
    const angle = homeward + (i / WAYS_OUT) * Math.PI * 2;
    const cost = toEdge(angle) + inWay(angle) * 400 + Math.abs(turnBetween(homeward, angle)) * 300;
    if (cost < bestCost) {
      bestCost = cost;
      best = angle;
    }
  }
  return best;
}
