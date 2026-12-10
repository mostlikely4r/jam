import { bodyAt, orbitsAt, type OrbitRing, type Sim } from "./sim";

/**
 * Question marks on the chart (`docs/uncharted-plan.md`, step 1). A found thing whose orbit's centre
 * isn't charted shows only a short arc of that orbit, so the player knows something is in there. Each
 * such hidden centre gets a circle at 3/4 of the tightest known orbit round it. The chart draws them,
 * and the player's autopilot warns when its course crosses one. Pure: it reads the sim, changes nothing.
 */

/** A question-mark circle: round a hidden centre, as it stands at the time asked for. */
export interface UnchartedCircle {
  x: number;
  y: number;
  radius: number;
}

/** The share of the tightest known orbit a question-mark circle takes (*decided*). */
export const UNCHARTED_SHARE = 3 / 4;

/** How near a ring's centre has to be to a thing for the thing to be what it goes round. */
const SAME_SPOT = 1;

/**
 * What sits at a ring's centre, and whether the chart has it: a body, a place or an anchor there.
 * Empty space (a frame's middle with nothing in it) is `null`: there is nothing there to find.
 * Places are where they are now, whatever `time` says.
 */
export function centreAt(sim: Sim, center: { x: number; y: number }, time = sim.now): { thing: object; found: boolean } | null {
  const near = (x: number, y: number): boolean => Math.hypot(x - center.x, y - center.y) < SAME_SPOT;
  for (const body of sim.bodies) {
    const at = bodyAt(body, time);
    if (near(at.x, at.y)) return { thing: body, found: sim.chartSeenBody(body) };
  }
  for (const poi of sim.allPois()) {
    if (near(poi.x, poi.y)) return { thing: poi, found: sim.chartSeenPoi(poi) };
  }
  for (const anchor of sim.anchors) {
    const at = orbitsAt(anchor.orbits, time);
    if (near(at.x, at.y)) return { thing: anchor, found: sim.chartSeenAnchor(anchor) };
  }
  return null;
}

/**
 * Every question-mark circle at `time`: one per hidden centre that a found thing's orbit goes round,
 * at 3/4 of the smallest such orbit (the tightest known orbit says the most). None once the centre is
 * charted.
 */
export function uncharted(sim: Sim, time = sim.now): UnchartedCircle[] {
  const hidden = new Map<object, UnchartedCircle>();
  const note = (center: { x: number; y: number }, radius: number): void => {
    if (radius <= 0) return;
    const at = centreAt(sim, center, time);
    if (!at || at.found) return;
    const was = hidden.get(at.thing);
    if (!was || radius < was.radius) hidden.set(at.thing, { x: center.x, y: center.y, radius });
  };
  const rings = (list: OrbitRing[] | undefined): void => {
    for (const { center, radius } of list ?? []) note(orbitsAt(center, time), radius);
  };
  // The same orbits the chart draws for what has been found.
  for (const body of sim.bodies) {
    if (!sim.chartSeenBody(body)) continue;
    if (body.rings) {
      rings(body.rings);
      continue;
    }
    for (let i = 0; i < body.orbits.length; i++) note(bodyAt({ ...body, orbits: body.orbits.slice(0, i) }, time), body.orbits[i].radius);
  }
  for (const anchor of sim.anchors) if (sim.chartSeenAnchor(anchor)) rings(anchor.rings);
  for (const poi of sim.allPois()) if (sim.chartSeenPoi(poi) && poi.orbits) rings(poi.rings);
  return [...hidden.values()].map(({ x, y, radius }) => ({ x, y, radius: radius * UNCHARTED_SHARE }));
}

/** Whether a path, corner to corner, enters any of the circles: any stretch of it comes closer to a centre than its radius. */
export function crossesUncharted(path: readonly { x: number; y: number }[], circles: readonly UnchartedCircle[]): boolean {
  for (const circle of circles) {
    for (let i = 0; i + 1 < path.length; i++) {
      if (passesWithin(path[i], path[i + 1], circle) < circle.radius) return true;
    }
    if (path.length === 1 && Math.hypot(path[0].x - circle.x, path[0].y - circle.y) < circle.radius) return true;
  }
  return false;
}

/** How close the stretch from `a` to `b` comes to a point. */
function passesWithin(a: { x: number; y: number }, b: { x: number; y: number }, point: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq));
  return Math.hypot(a.x + dx * t - point.x, a.y + dy * t - point.y);
}
