/**
 * Charts for sale at stations (`docs/uncharted-plan.md`, step 2). A station with the System chart
 * fitted on the buyer's ship sells what it knows: its own family (the chain above it, up to the
 * star) and whatever lies inside its bubble now. A chart's price grows with the square of the
 * distance along the world tree, the sum of orbits, so it never changes as things go round.
 *
 * Pure: the sim's `buyChart` and the dock shop both read `chartOffers`.
 */
import { cloudAt } from "./clouds";
import type { Base, Sim } from "./sim";
import { orbitsAt } from "./sim";

/**
 * One step of a thing's chain in the world tree, root first and itself last: which node (a copy
 * by its own id, `<node>:<copy>`), and how far it is from its parent. A copy's step has its
 * original's distance: copies count as their original.
 */
export interface ChartStep {
  node: string;
  orbit: number;
}

/**
 * The distance between two things along the tree: the sum of orbits from each up to their nearest
 * common ancestor, that ancestor's own orbit not included.
 */
export function treeSum(a: readonly ChartStep[], b: readonly ChartStep[]): number {
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared].node === b[shared].node) shared++;
  const sum = (chain: readonly ChartStep[]) => chain.slice(shared).reduce((total, step) => total + step.orbit, 0);
  return sum(a) + sum(b);
}

/**
 * What a chart costs at a sum of orbits: `chartPrice` at `chartPriceAt`, growing with the square of
 * the distance, never below 1.
 */
export function chartPrice(orbitSum: number, tuning: { chartPrice: number; chartPriceAt: number }): number {
  if (!(tuning.chartPriceAt > 0)) return Math.max(1, Math.round(tuning.chartPrice));
  return Math.max(1, Math.round(tuning.chartPrice * (orbitSum / tuning.chartPriceAt) ** 2));
}

/** Whether `above` is an ancestor of `below` in the tree: its chain is the start of the other's. */
export function isAncestor(above: readonly ChartStep[], below: readonly ChartStep[]): boolean {
  return above.length > 0 && above.length < below.length && above.every((step, i) => below[i].node === step.node);
}

/** What a chart is of, for its glyph in the shop. */
export type ChartOfferKind = "body" | "field" | "station" | "pirate base" | "cloud";

/** A chart a station offers: the key it adds to `discovered`, what it is, and its price. */
export interface ChartOffer {
  key: string;
  kind: ChartOfferKind;
  /** A body's own kind (planet, moon...); the kind again for anything else. */
  what: string;
  name: string;
  price: number;
}

/** Something on the map a chart can be sold of, as `chartOffers` gathers them. */
interface Chartable {
  key: string;
  kind: ChartOfferKind;
  what: string;
  name: string;
  tree?: ChartStep[];
  sold?: boolean;
  x: number;
  y: number;
}

/**
 * The charts on offer to the player docked at `base`, cheapest first: every body, field, station,
 * pirate base and cloud that is sold on charts, isn't charted yet, and is in the base's family or
 * inside its bubble now. None without the System chart (`starmap`) fitted, away from that dock,
 * or at a station the layout gave no place in the tree.
 */
export function chartOffers(sim: Sim, base: Base | null): ChartOffer[] {
  if (!base || !sim.ship.parts.has("starmap") || sim.baseAt(sim.ship) !== base) return [];
  const home = base.spec.chartTree;
  if (!home || home.length === 0) return [];
  const bubble = base.spec.chartBubble ?? 0;
  const now = sim.now;
  const things: Chartable[] = [];
  for (const body of sim.bodies) {
    const at = orbitsAt(body.orbits, now);
    things.push({ key: `chart:body:${body.name}`, kind: "body", what: body.kind, name: body.name, tree: body.chartTree, sold: body.chartSold, x: at.x, y: at.y });
  }
  for (const { spec, poi } of sim.extraFields) {
    things.push({ key: `chart:extra:${spec.id}`, kind: "field", what: "field", name: spec.name, tree: spec.chartTree, sold: spec.chartSold, x: poi.x, y: poi.y });
  }
  for (const other of sim.bases) {
    if (other === base) continue;
    const { spec } = other;
    things.push({ key: `chart:outpost:${spec.id}`, kind: "station", what: "station", name: spec.name, tree: spec.chartTree, sold: spec.chartSold, x: other.body.x, y: other.body.y });
  }
  const pirates = sim.pirateBase;
  const pirateSpec = sim.pirateSpec;
  if (pirates && pirateSpec) {
    // A pirate base is sold only when the layout says so: by default nobody admits to knowing it.
    things.push({ key: "chart:pirate base", kind: "pirate base", what: "pirate base", name: pirateSpec.name, tree: pirateSpec.chartTree, sold: pirateSpec.chartSold ?? false, x: pirates.x, y: pirates.y });
  }
  for (const cloud of sim.clouds) {
    const at = cloudAt(cloud, now);
    things.push({ key: `chart:cloud:${cloud.id}`, kind: "cloud", what: "cloud", name: cloud.name, tree: cloud.chartTree, sold: cloud.chartSold, x: at.x, y: at.y });
  }
  const offers: ChartOffer[] = [];
  const seen = new Set<string>();
  for (const thing of things) {
    if (thing.sold === false || !thing.tree || sim.discovered.has(thing.key) || seen.has(thing.key)) continue;
    const family = isAncestor(thing.tree, home);
    if (!family && Math.hypot(thing.x - base.body.x, thing.y - base.body.y) > bubble) continue;
    seen.add(thing.key);
    offers.push({ key: thing.key, kind: thing.kind, what: thing.what, name: thing.name, price: chartPrice(treeSum(home, thing.tree), sim.tuning) });
  }
  return offers.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
}
