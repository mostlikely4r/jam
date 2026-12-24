/**
 * A lane hauler's cargo pods (`docs/working-look-plan.md`, step 3): what a load looks like as ten
 * pods, the places on its hull, and a pod sliding in or out at a berth. The maths is plain, so it
 * tests without a canvas.
 */
import { hullPods } from "./fitting";
import { volumeOf, type PartId, type ShipModel } from "./parts";

/** The pods a full hauler shows: two rows of five. */
export const POD_COUNT = 10;
/** How long one pod takes to slide between its place and the near side, in seconds. */
export const POD_SLIDE_SECONDS = 0.6;

/** How many pods each item shows: by its share of the hold's volume, biggest remainder first. */
export interface PodCount {
  item: PartId;
  pods: number;
}

/** Smoothly eased 0 to 1, for a pod's slide. */
const ease = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

/**
 * How many pods each item gets: the load's share of `tuning.haulerVolume` of ten, rounded up so
 * any load shows one, shared over the items by volume with the biggest remainder first. Items are
 * kept in id order, so a load looks the same however it was built. A kind allotted no pod is left
 * out.
 */
export function podCounts(items: ReadonlyMap<PartId, number>, capacity: number, slots = POD_COUNT): PodCount[] {
  if (!(capacity > 0)) return [];
  const held = [...items.entries()]
    .filter(([id, count]) => count > 0 && volumeOf(id) > 0)
    .map(([id, count]) => ({ item: id, volume: volumeOf(id) * count }))
    .sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
  const total = held.reduce((sum, each) => sum + each.volume, 0);
  if (total <= 0) return [];
  const filled = Math.max(1, Math.min(slots, Math.ceil((total / capacity) * slots - 1e-9)));
  const shares = held.map((each) => {
    const exact = (each.volume / total) * filled;
    const floor = Math.floor(exact);
    return { item: each.item, pods: floor, remainder: exact - floor };
  });
  let left = filled - shares.reduce((sum, each) => sum + each.pods, 0);
  const order = [...shares].sort((a, b) => b.remainder - a.remainder || (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
  for (const each of order) {
    if (left <= 0) break;
    // Leave out a kind with no pod at all, and never take from one that's already empty.
    if (each.remainder <= 0) continue;
    each.pods++;
    left--;
  }
  return shares.filter((each) => each.pods > 0).map((each) => ({ item: each.item, pods: each.pods }));
}

/**
 * The pods from front to back: item kinds in id order, each filling its run from the front, and
 * an empty place after the load.
 */
export function podLayout(items: ReadonlyMap<PartId, number>, capacity: number, slots = POD_COUNT): (PartId | null)[] {
  const layout: (PartId | null)[] = Array.from({ length: slots }, () => null);
  let at = 0;
  for (const { item, pods } of podCounts(items, capacity, slots)) {
    for (let i = 0; i < pods && at < slots; i++) layout[at++] = item;
  }
  return layout;
}

/** Whether a ship's bays are covered by pods: its hull has pod places and a lane hauler flies it. */
export function haulerPods(model: ShipModel, laneHauler: boolean): boolean {
  return laneHauler && hullPods(model).length > 0;
}

/** One pod's slide in or out at a berth. */
export interface PodEvent {
  slot: number;
  item: PartId;
  mode: "in" | "out";
  start: number;
  end: number;
}

/** What a pod place shows now: its item (null for a bare cradle), and how far it is toward the near side. */
export interface PodSeen {
  item: PartId | null;
  away: number;
}

const sameLayout = (a: ReadonlyArray<PartId | null>, b: ReadonlyArray<PartId | null>): boolean =>
  a.length === b.length && a.every((each, i) => each === b[i]);

/**
 * One ship's pod places over time. A load change while clamped at a berth slides each changed pod
 * between its place and the near side, one after another; away from a berth, or first seen, the
 * load is simply there.
 */
export class PodBoard {
  private target: (PartId | null)[];
  private events: PodEvent[] = [];

  constructor(layout: ReadonlyArray<PartId | null>) {
    this.target = [...layout];
  }

  /** Takes the load now; `clamped` is whether the ship is clamped at a berth, `now` in seconds. */
  update(layout: ReadonlyArray<PartId | null>, clamped: boolean, now: number): void {
    this.events = this.events.filter((each) => each.end > now);
    if (layout.length !== this.target.length || !clamped) {
      this.target = [...layout];
      this.events = [];
      return;
    }
    if (sameLayout(this.target, layout)) return;
    let at = now;
    for (const each of this.events) at = Math.max(at, each.end);
    const old = this.target;
    for (let slot = 0; slot < layout.length; slot++) {
      const was = old[slot] ?? null;
      const is = layout[slot] ?? null;
      if (was === is) continue;
      if (was !== null) {
        this.events.push({ slot, item: was, mode: "out", start: at, end: at + POD_SLIDE_SECONDS });
        at += POD_SLIDE_SECONDS;
      }
      if (is !== null) {
        this.events.push({ slot, item: is, mode: "in", start: at, end: at + POD_SLIDE_SECONDS });
        at += POD_SLIDE_SECONDS;
      }
    }
    this.target = [...layout];
  }

  /** What the pod place shows at `now`: an item or a bare cradle, and how far toward the near side. */
  seen(slot: number, now: number): PodSeen {
    const mine = this.events.filter((each) => each.slot === slot);
    const active = mine.find((each) => each.start <= now && now < each.end);
    if (active) {
      const p = ease((now - active.start) / (active.end - active.start));
      return active.mode === "out" ? { item: active.item, away: p } : { item: active.item, away: 1 - p };
    }
    const next = mine.find((each) => each.start > now);
    if (next) return next.mode === "out" ? { item: next.item, away: 0 } : { item: null, away: 0 };
    return { item: this.target[slot] ?? null, away: 0 };
  }
}
