/**
 * A lane hauler's cargo pods (`docs/working-look-plan.md`, step 3): what a load looks like as
 * pods, the pod places surviving the ship file and copy hull, and a pod sliding in or out at a
 * berth. Tested on small items and hulls this file builds itself.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyHull, hullPods, shipFileNow, useShipFile, type HullPod, type ShipFile } from "./fitting";
import { itemsFileNow, useItemsFile, type ItemsFile } from "./items";
import { POD_COUNT, POD_SLIDE_SECONDS, PodBoard, haulerPods, podCounts, podLayout } from "./pods";
import type { PartId, ShipModel } from "./parts";

const A = "podTestA" as PartId;
const B = "podTestB" as PartId;
const C = "podTestC" as PartId;

const shippedItems = itemsFileNow();
const shippedFile = shipFileNow();

/** Small items with the given volumes, so the shares read plainly. */
function testItems(volumes: Record<string, number>): ItemsFile {
  return {
    items: [A, B, C].map((id) => ({
      id,
      name: id,
      type: "ore" as const,
      description: "",
      shape: { w: 1, h: 1 },
      volume: volumes[id] ?? 1,
      price: 1,
      blueprintPrice: 1,
      icon: { glyph: "crate", primary: "#112233", secondary: "#445566", border: "#778899" },
    })),
  };
}

const BASE_ITEMS = testItems({ [A]: 2, [B]: 1, [C]: 1 });

describe("pods from a load", () => {
  beforeEach(() => useItemsFile(BASE_ITEMS));
  afterEach(() => useItemsFile(shippedItems));

  it("shows none for an empty hold, at least one for any load, and ten for a full one", () => {
    expect(podCounts(new Map(), 100)).toEqual([]);
    expect(podLayout(new Map(), 100)).toEqual(Array.from({ length: POD_COUNT }, () => null));
    expect(podCounts(new Map([[A, 1]]), 100)).toEqual([{ item: A, pods: 1 }]);
    useItemsFile(testItems({ [A]: 10 }));
    const full = podCounts(new Map([[A, 10]]), 100);
    expect(full).toEqual([{ item: A, pods: POD_COUNT }]);
    expect(podLayout(new Map([[A, 10]]), 100)).toEqual(Array.from({ length: POD_COUNT }, () => A));
  });

  it("shares the pods by volume, with the biggest remainder taking the odd one", () => {
    useItemsFile(testItems({ [A]: 2, [B]: 1 }));
    // 3 volume in a 4 hold: eight pods, split 16/3 and 8/3 -> five and three.
    const items = new Map<PartId, number>([
      [A, 1],
      [B, 1],
    ]);
    expect(podCounts(items, 4)).toEqual([
      { item: A, pods: 5 },
      { item: B, pods: 3 },
    ]);
    expect(podLayout(items, 4).slice(0, 8)).toEqual([A, A, A, A, A, B, B, B]);
    expect(podLayout(items, 4).slice(8)).toEqual([null, null]);
  });

  it("leaves out the smallest kinds when there are more kinds than pods", () => {
    useItemsFile(testItems({ [A]: 6, [B]: 3, [C]: 1 }));
    const counts = podCounts(
      new Map<PartId, number>([
        [A, 1],
        [B, 1],
        [C, 1],
      ]),
      50,
    );
    expect(counts).toEqual([
      { item: A, pods: 1 },
      { item: B, pods: 1 },
    ]);
  });

  it("keeps item kinds in id order and takes a sale off the end of its colour", () => {
    useItemsFile(testItems({ [A]: 1, [B]: 1, [C]: 1 }));
    const before = new Map<PartId, number>([
      [A, 1],
      [B, 1],
      [C, 2],
    ]);
    expect(podLayout(before, 10).slice(0, 4)).toEqual([A, B, C, C]);
    // One C sold: the last C's place empties, and A and B stay put.
    before.set(C, 1);
    expect(podLayout(before, 10).slice(0, 4)).toEqual([A, B, C, null]);
  });
});

describe("a convoy of pods at a berth", () => {
  it("is simply there on first sight and away from a berth", () => {
    const board = new PodBoard([A, null]);
    expect(board.seen(0, 10)).toEqual({ item: A, away: 0 });
    expect(board.seen(1, 10)).toEqual({ item: null, away: 0 });
    board.update([null, B], false, 10);
    expect(board.seen(0, 10.1)).toEqual({ item: null, away: 0 });
    expect(board.seen(1, 10.1)).toEqual({ item: B, away: 0 });
  });

  it("slides one changed pod at a time while clamped, over 0.6 s each", () => {
    const board = new PodBoard([A, A]);
    board.update([null, null], true, 10);
    // The first pod starts leaving at once; the second waits its turn.
    const first = board.seen(0, 10 + POD_SLIDE_SECONDS / 2);
    expect(first.item).toBe(A);
    expect(first.away).toBeCloseTo(0.5, 6);
    expect(board.seen(1, 10 + POD_SLIDE_SECONDS / 2)).toEqual({ item: A, away: 0 });
    expect(board.seen(0, 10 + POD_SLIDE_SECONDS + 0.01)).toEqual({ item: null, away: 0 });
    const second = board.seen(1, 10 + POD_SLIDE_SECONDS + 0.01);
    expect(second.item).toBe(A);
    expect(second.away).toBeGreaterThan(0);
    expect(second.away).toBeLessThan(0.1);
    expect(board.seen(1, 10 + 2 * POD_SLIDE_SECONDS + 0.01)).toEqual({ item: null, away: 0 });
  });

  it("arrives from the near side into its place", () => {
    const board = new PodBoard([null]);
    board.update([B], true, 20);
    const coming = board.seen(0, 20 + POD_SLIDE_SECONDS / 2);
    expect(coming.item).toBe(B);
    expect(coming.away).toBeCloseTo(0.5, 6);
    expect(board.seen(0, 20 + POD_SLIDE_SECONDS + 0.01)).toEqual({ item: B, away: 0 });
  });

  it("replaces a pod by the old one leaving, then the new one arriving", () => {
    const board = new PodBoard([A]);
    board.update([B], true, 30);
    const leaving = board.seen(0, 30 + POD_SLIDE_SECONDS / 2);
    expect(leaving.item).toBe(A);
    expect(leaving.away).toBeCloseTo(0.5, 6);
    const arriving = board.seen(0, 30 + POD_SLIDE_SECONDS + 0.1);
    expect(arriving.item).toBe(B);
    expect(arriving.away).toBeGreaterThan(0.8);
    expect(board.seen(0, 30 + 2 * POD_SLIDE_SECONDS + 0.01)).toEqual({ item: B, away: 0 });
  });
});

describe("pod places on a hull", () => {
  const pods: HullPod[] = [
    { x: 1, y: 0.5, w: 1.5, h: 2 },
    { x: -1, y: -0.5, w: 1.5, h: 2 },
  ];
  const SQUARE: [[number, number], [number, number], [number, number], [number, number]] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];

  beforeEach(() => {
    const file: ShipFile = {
      mountTypes: [],
      hulls: {
        testPods: { edge: [...SQUARE], shapes: [], mounts: [], pods },
        plain: { edge: [...SQUARE], shapes: [], mounts: [] },
      },
    };
    useShipFile(file);
  });
  afterEach(() => {
    useShipFile(shippedFile);
    useItemsFile(shippedItems);
  });

  it("reads, saves and copies pod places, and leaves a hull without them bare", () => {
    expect(hullPods("testPods" as ShipModel)).toEqual(pods);
    expect(hullPods("plain" as ShipModel)).toEqual([]);
    const saved = shipFileNow();
    expect(saved.hulls.testPods.pods).toEqual(pods);
    expect("pods" in saved.hulls.plain).toBe(false);
    copyHull("testPods" as ShipModel, "testCopy" as ShipModel);
    expect(hullPods("testCopy" as ShipModel)).toEqual(pods);
    expect(shipFileNow().hulls.testCopy.pods).toEqual(pods);
  });

  it("only covers a lane hauler's bays when the hull has pod places", () => {
    expect(haulerPods("testPods" as ShipModel, true)).toBe(true);
    expect(haulerPods("plain" as ShipModel, true)).toBe(false);
    // Any other pilot of the same hull still sees its bays as before.
    expect(haulerPods("testPods" as ShipModel, false)).toBe(false);
  });
});
