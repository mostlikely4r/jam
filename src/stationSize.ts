/**
 * What a station's frame can grow into (`docs/station-arm-plan.md`): a bigger frame, built from
 * blocks beside the station and slid onto it once the last one is in. An expansion
 * (`src/expansions.ts`) is a part on a free mount; this is the frame itself.
 *
 * This file is the data and the sums on it, so both are tested without a world. The sim starts one,
 * sets its blocks in and swaps the frame (`Sim.growFrame`).
 */
import type { Construction } from "./construction";
import type { PartId, ShipModel } from "./parts";

type Point = { x: number; y: number };

/** How a frame is grown into. Shapes are in the station's frame, in world units, y down. */
export interface FrameGrowth {
  /** The frame it becomes. */
  frame: ShipModel;
  /** What it adds, as the tooltip and the shop say it. */
  label: string;
  /** The item it is short of when it starts, and the ore that item waits on. */
  short: PartId;
  lacks: PartId;
  /** How many blocks it takes: as many slices, set in from the foot out. */
  blocks: number;
  /** What it adds to the frame before it: the solid that is put together, foot first. */
  shape: readonly (readonly [number, number])[];
  /** Where the foot and the head of that shape are, along y. */
  foot: number;
  head: number;
  /** How far to the side it is put together. */
  shift: number;
  /** How far out, along y, ships docked at it lie: no ship may be in the way of that either. */
  reach: number;
}

export const FRAME_GROWTHS: readonly FrameGrowth[] = [
  {
    frame: "stationArm",
    label: "long arm",
    short: "steel" as PartId,
    lacks: "iron" as PartId,
    blocks: 12,
    shape: [
      [-150, -150], [-150, -214], [-130, -234], [-48, -234], [-48, -392], [-88, -432], [-170, -432], [-170, -528],
      [170, -528], [170, -432], [88, -432], [48, -392], [48, -234], [130, -234], [150, -214], [150, -150],
    ],
    foot: -150,
    head: -528,
    shift: 420,
    reach: -612,
  },
];

export function frameGrowth(frame: ShipModel | null | undefined): FrameGrowth | undefined {
  return FRAME_GROWTHS.find((each) => each.frame === frame);
}

/**
 * A frame a station is growing into: a project like a deposit, its blocks brought to a place beside
 * the station. Built, it closes the station's dock, waits for it to empty, and slides over.
 */
export interface FrameSite {
  /** The frame it will be. What tells this project from the others. */
  frame: ShipModel;
  /** The base it is for, by id: its owner too. */
  base: string;
  build: Construction;
  stage: "building" | "closing" | "sliding";
  /** When the stage began, on the clock. */
  since: number;
  /** Seconds it has slid: it stops while a ship is in the way. */
  slid: number;
}

/** How many of its blocks are in. */
export function blocksIn(growth: FrameGrowth, build: Construction): number {
  const total = build.left + build.used;
  return total > 0 ? Math.min(growth.blocks, Math.floor((growth.blocks * build.used) / total + 1e-6)) : growth.blocks;
}

/** How far along y it is built up to, with this many blocks in. */
export function sliceEdge(growth: FrameGrowth, blocks: number): number {
  return growth.foot + ((growth.head - growth.foot) * blocks) / growth.blocks;
}

/** The middle of the slice the next block goes in, where it is put together. */
export function nextSlice(growth: FrameGrowth, build: Construction): Point {
  const next = Math.min(growth.blocks - 1, blocksIn(growth, build));
  return { x: growth.shift, y: (sliceEdge(growth, next) + sliceEdge(growth, next + 1)) / 2 };
}

/** How far to the side it is, having slid for this long: eased at both ends. */
export function slideOffset(growth: FrameGrowth, slid: number, seconds: number): number {
  const t = seconds > 0 ? Math.max(0, Math.min(1, slid / seconds)) : 1;
  return growth.shift * (1 - t * t * (3 - 2 * t));
}

/** Whether a spot is within `margin` of the space it slides through and then takes. */
export function inSlideWay(growth: FrameGrowth, at: Point, margin: number): boolean {
  const xs = growth.shape.map(([x]) => x);
  const left = Math.min(...xs, ...xs.map((x) => x + growth.shift));
  const right = Math.max(...xs, ...xs.map((x) => x + growth.shift));
  const [top, bottom] = [Math.min(growth.reach, growth.head), growth.foot];
  return at.x > left - margin && at.x < right + margin && at.y > top - margin && at.y < bottom + margin;
}

/** One from a save, checked in place, so the blocks and jobs that name it go on naming it. Null when it isn't one that still exists. */
export function readFrameSite(saved: unknown, base: string): FrameSite | null {
  if (!saved || typeof saved !== "object") return null;
  const site = saved as FrameSite;
  if (!frameGrowth(site.frame) || !site.build || typeof site.build.left !== "number") return null;
  site.base = base;
  if (site.stage !== "closing" && site.stage !== "sliding") site.stage = "building";
  if (typeof site.since !== "number") site.since = 0;
  if (typeof site.slid !== "number") site.slid = 0;
  return site;
}
