/**
 * What the home station could grow into, at true size (Q-150, backlog S-126): a sketch behind the dev
 * panel's slider, for the user to judge by eye before any of it is built for real. Each stage keeps
 * the one before, and today's square sits unchanged in the middle of all of them.
 *
 * A station grows inside as well as out (*decided* 2026-12-25): what it adds is wide enough to fly
 * through, on the same grid of rooms as today's interior, and its ways in and out move outward with it.
 * Today's mouth becomes the inner door to a hall, and the new mouth and berth are at the arm's end;
 * today's tube runs on down the spine, and out through the ring. The service ring, the refinery pad
 * and the block pad keep their places, so nothing is built over them.
 *
 * Drawing only: no collision, and the sim, the shop and the save don't know, so ships still use the
 * old ways in and out. But the first of them, the long arm, is real for a station that has grown it
 * (`docs/station-arm-plan.md`): its frame is `stationArm`, and this is how that frame looks. Shapes
 * are in the station's frame, in world units, y down.
 */
import { insideOutline, type Outline } from "./outline";
import type { ShipModel } from "./parts";
import { artLightNow, artTimeNow, type Color, type ShapePalette } from "./shipArt";
import { sliceEdge, type FrameGrowth } from "./stationSize";
import { drawSolid, FUEL, round, SLIT_COLD, SLIT_HOT, WELL, WINDOW, type Point } from "./stationPieces";

/** The stages, smallest first, as the dev panel names them. The first is the station as it is. */
export const STATION_STAGES = ["today", "a long arm", "tanks, a refinery tower, homes", "an open ring"] as const;
export const LAST_STAGE = STATION_STAGES.length - 1;
/** The stage from which the mouth and the berth have moved out, and the one from which the tube has. */
export const MOUTH_MOVES = 1;
export const TUBE_MOVES = 2;

/** The frames that are a stage for real: which, and the frame that sits unchanged in their middle. */
const REAL: Record<ShipModel, { stage: number; core: ShipModel }> = { stationArm: { stage: 1, core: "station" } };

/** The stage a frame is for real, and what its middle is drawn from: 0 and itself for any but those. */
export function realStage(frame: ShipModel): { stage: number; core: ShipModel } {
  return REAL[frame] ?? { stage: 0, core: frame };
}

/** What the stages show of the station's state. */
export interface StageLook {
  /** 0 as it is today, to `LAST_STAGE`. */
  stage: number;
  /** The stage it is for real, whose rooms are the station's own to draw. 0 without one. */
  real?: number;
  /** How full its tanks are, 0 to 1. */
  fuel: number;
  /** Its refinery is working a rock. */
  hot: boolean;
  /** Its roof is faded, so its rooms show. */
  open: boolean;
}

// ---------- the shapes ----------

const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
/** The same shape on the other side, its corners still in the same turn. */
const mirror = (points: Point[]): Point[] => points.map(([x, y]): Point => [-x, y]).reverse();

/** Half the width of anything with a corridor in it: a room's 60 and its walls. */
const HALF = 48;
/** The arm's head: where the hall across it runs, and its box. */
const HEAD = { row: -480, top: -528, bottom: -432, half: 170 };
/** Where the nose of a ship at the arm's berth comes to, and how far its prongs reach along it. */
const BERTH = { nose: HEAD.top - 12, prongs: HEAD.top - 84, side: 58 };
const RING = { inner: 510, outer: 600, half: (75 * Math.PI) / 180, blocks: 5, gap: 0.008 };
const TANK = { ys: [256, 353, 450], x: 106, r: 44 };
const FIN_YS = [-346, -314, -282, -250];

/** Where the ship at the arm's berth lies, nose in: its middle, by how far its nose is from it, and its heading. */
export function armBerth(nose: number): { x: number; y: number; angle: number } {
  return { x: 0, y: BERTH.nose - nose, angle: Math.PI / 2 };
}

/** The middle of what a stage adds, in the station's frame, for a pointer. */
export const STAGE_SPOTS = {
  mouth: { x: -HEAD.half, y: HEAD.row },
  tower: { x: -245, y: -290 },
  homes: { x: 245, y: -290 },
  tanks: { x: TANK.x, y: 353 },
  ring: { x: -430, y: 351 },
} as const;

/** The refinery tower, wide at the top; the homes are its mirror. */
const TOWER: Point[] = [
  [-130, -144],
  [-214, -144],
  [-332, -232],
  [-332, -388],
  [-304, -416],
  [-158, -416],
  [-130, -388],
];

/** A part of the ring between two angles, both clockwise from +x. */
function arc(from: number, to: number, inner: number, outer: number, steps: number): Point[] {
  const along = (r: number, i: number): Point => {
    const a = from + ((to - from) * i) / steps;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const steady = Array.from({ length: steps + 1 }, (_, i) => i);
  return [...steady.map((i) => along(outer, i)), ...steady.map((i) => along(inner, steps - i))];
}
const BLOCK_SPAN = (RING.half * 2) / RING.blocks;
/** The middle of each of the ring's blocks, from its right end round the bottom to its left. */
const BLOCKS = Array.from({ length: RING.blocks }, (_, i) => Math.PI / 2 - RING.half + (i + 0.5) * BLOCK_SPAN);

/** The tones the parts are told apart by: the ways through dark, what they lead to mid, the ends pale, the tanks warm. */
const TONES = { dark: [94, 100, 116], mid: [122, 128, 144], pale: [176, 182, 194], warm: [198, 128, 78] } satisfies Record<string, Color>;

interface Solid {
  tone: keyof typeof TONES;
  points: Point[];
}
const solid = (tone: Solid["tone"], points: Point[]): Solid => ({ tone, points });

/** What each stage adds, back to front. */
const ADDS: Solid[][] = [
  [],
  [
    solid("dark", rect(-HALF, HEAD.bottom - 20, HALF, -210)),
    // The hall over today's mouth.
    solid("mid", [[-150, -140], [-150, -214], [-130, -234], [130, -234], [150, -214], [150, -140]]),
    solid("pale", rect(-BERTH.side - 18, BERTH.prongs, -BERTH.side, HEAD.top + 20)),
    solid("pale", rect(BERTH.side, BERTH.prongs, BERTH.side + 18, HEAD.top + 20)),
    solid("pale", [
      [-HEAD.half, HEAD.bottom],
      [-HEAD.half, HEAD.top],
      [HEAD.half, HEAD.top],
      [HEAD.half, HEAD.bottom],
      [HALF + 40, HEAD.bottom],
      [HALF, HEAD.bottom + 40],
      [-HALF, HEAD.bottom + 40],
      [-HALF - 40, HEAD.bottom],
    ]),
  ],
  [
    ...FIN_YS.map((y) => solid("dark", rect(-376, y - 7, -320, y + 7))),
    solid("mid", TOWER),
    solid("mid", mirror(TOWER)),
    ...TANK.ys.map((y) => solid("dark", rect(-TANK.x, y - 8, TANK.x, y + 8))),
    solid("dark", rect(-HALF, 140, HALF, 512)),
    ...TANK.ys.flatMap((y) => [-1, 1].map((side) => solid("warm", round(side * TANK.x, y, TANK.r)))),
  ],
  BLOCKS.map((a) => solid("pale", arc(a - BLOCK_SPAN / 2 + RING.gap, a + BLOCK_SPAN / 2 - RING.gap, RING.inner, RING.outer, 4))),
];

// ---------- the rooms ----------

const CELL = 60;
type Cell = [number, number];
/** The rooms each stage adds, as cells of today's grid: 0, 0 is the one in the station's middle. */
const ROOMS: Cell[][] = [
  [],
  // The hall over today's mouth, up the arm, and along its head to the new mouth.
  [[-2, -3], [-1, -3], [0, -3], [0, -4], [0, -5], [0, -6], [0, -7], [0, -8], [-1, -8], [-2, -8]],
  // On through the hall into the tower and the homes, and from today's tube down the spine.
  [[-3, -3], [-3, -4], [-3, -5], [-4, -5], [-3, -6], [-4, -6], [1, -3], [2, -3], [3, -3], [3, -4], [3, -5], [4, -5], [3, -6], [4, -6], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8]],
  [[0, 9]],
];
/** Where today's rooms open into the new ones: the mouth, from the first stage, and the tube, from when it moves. */
const DOORS: { cell: Cell; side: Cell; from: number }[] = [
  { cell: [-2, -3], side: [0, 1], from: MOUTH_MOVES },
  { cell: [0, 3], side: [0, -1], from: TUBE_MOVES },
];
const SIDES: Cell[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const FLOOR = "#1b2230";
const WALL = "#c4ccd8";
const PAD = "#5fae66";

/** The rooms standing at a stage, by cell. */
export function stageRooms(stage: number): Cell[] {
  return ROOMS.slice(0, stage + 1).flat();
}

/** The openings to space at a stage: the middle of each on the edge, and which way is out. */
export function stageOpenings(stage: number): { x: number; y: number; dx: number; dy: number }[] {
  const openings: { x: number; y: number; dx: number; dy: number }[] = [];
  if (stage >= MOUTH_MOVES) openings.push({ x: -HEAD.half, y: HEAD.row, dx: -1, dy: 0 });
  if (stage >= TUBE_MOVES) openings.push({ x: 0, y: stage >= LAST_STAGE ? RING.outer : 512, dx: 0, dy: 1 });
  return openings;
}

function drawRooms(ctx: CanvasRenderingContext2D, stage: number): void {
  const rooms = stageRooms(stage);
  const has = new Set(rooms.map(([x, y]) => `${x} ${y}`));
  const openings = stageOpenings(stage);
  ctx.fillStyle = FLOOR;
  for (const [x, y] of rooms) ctx.fillRect((x - 0.5) * CELL, (y - 0.5) * CELL, CELL, CELL);
  const ringed = stage >= LAST_STAGE;
  const [from, to] = [Math.PI / 2 - RING.half + 0.06, Math.PI / 2 + RING.half - 0.06];
  const middle = (RING.inner + RING.outer) / 2;
  if (ringed) {
    trace(ctx, arc(from, to, middle - CELL / 2, middle + CELL / 2, 40));
    ctx.fill();
  }
  ctx.strokeStyle = WALL;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [x, y] of rooms) {
    // Where the spine crosses the ring, the ring's own hall goes through.
    if (y === 9) continue;
    for (const [dx, dy] of SIDES) {
      if (has.has(`${x + dx} ${y + dy}`)) continue;
      if (DOORS.some((door) => stage >= door.from && door.cell[0] === x && door.cell[1] === y && door.side[0] === dx && door.side[1] === dy)) continue;
      // An opening on this side: the hall runs on out through the hull.
      if (openings.some((way) => way.dx === dx && way.dy === dy && Math.abs(way.x - x * CELL) * (1 - Math.abs(dx)) + Math.abs(way.y - y * CELL) * (1 - Math.abs(dy)) < 1)) continue;
      const [mx, my] = [(x + dx / 2) * CELL, (y + dy / 2) * CELL];
      ctx.moveTo(mx - (dy * CELL) / 2, my - (dx * CELL) / 2);
      ctx.lineTo(mx + (dy * CELL) / 2, my + (dx * CELL) / 2);
    }
  }
  if (ringed) {
    const door = Math.asin(CELL / 2 / (middle - CELL / 2));
    const out = Math.asin(CELL / 2 / (middle + CELL / 2));
    for (const [r, half] of [[middle - CELL / 2, door], [middle + CELL / 2, out]]) {
      ctx.moveTo(Math.cos(from) * r, Math.sin(from) * r);
      ctx.arc(0, 0, r, from, Math.PI / 2 - half);
      ctx.moveTo(Math.cos(Math.PI / 2 + half) * r, Math.sin(Math.PI / 2 + half) * r);
      ctx.arc(0, 0, r, Math.PI / 2 + half, to);
    }
    // The spine's walls, on from its last room to the ring's hall.
    for (const side of [-1, 1]) {
      ctx.moveTo((side * CELL) / 2, 8.5 * CELL);
      ctx.lineTo((side * CELL) / 2, Math.cos(door) * (middle - CELL / 2));
    }
    for (const a of [from, to]) {
      ctx.moveTo(Math.cos(a) * (middle - CELL / 2), Math.sin(a) * (middle - CELL / 2));
      ctx.lineTo(Math.cos(a) * (middle + CELL / 2), Math.sin(a) * (middle + CELL / 2));
    }
  }
  ctx.stroke();
  ctx.lineCap = "butt";
  // A pad at the end of each way: in the tower, the homes, and each block of the ring but the one the tube runs through.
  const pads: Point[] = [
    ...(stage >= 2 ? [[-210, -330] as Point, [210, -330] as Point] : []),
    ...(ringed ? BLOCKS.filter((_, i) => i !== 2).map((a): Point => [Math.cos(a) * middle, Math.sin(a) * middle]) : []),
  ];
  ctx.strokeStyle = PAD;
  ctx.lineWidth = 2;
  for (const [x, y] of pads) {
    ctx.beginPath();
    ctx.arc(x, y, CELL * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ---------- what shows on the roofs ----------

const GATE = "#8fe3a1";

function trace(ctx: CanvasRenderingContext2D, points: Point[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

const windows = (ctx: CanvasRenderingContext2D, places: Point[]) => {
  ctx.fillStyle = WINDOW;
  for (const [x, y] of places) ctx.fillRect(x - 5, y - 5, 10, 10);
};

/** What each stage shows on top of its shapes: lights, a level, and one thing that glows for its work. */
const DETAILS: ((ctx: CanvasRenderingContext2D, look: StageLook, seconds: number | null) => void)[] = [
  () => {},
  (ctx) => {
    windows(ctx, [-368, -334, -300, -266].map((y): Point => [0, y]));
    windows(ctx, [-100, -60, -20, 20, 60, 100].map((x): Point => [x, -192]));
    // Lit where the ship is held.
    ctx.fillStyle = GATE;
    for (const side of [-1, 1]) ctx.fillRect(side * (BERTH.side + 9) - 5, BERTH.prongs + 8, 10, 10);
  },
  (ctx, look, seconds) => {
    // The homes: rows of lit windows.
    windows(ctx, [-370, -330, -290, -250].flatMap((y) => [170, 200, 230, 260, 290].map((x): Point => [x, y])));
    const share = Math.max(0, Math.min(1, look.fuel));
    const r = TANK.r - 14;
    for (const y of TANK.ys) {
      for (const side of [-1, 1]) {
        ctx.save();
        trace(ctx, round(side * TANK.x, y, r));
        ctx.fillStyle = WELL;
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = FUEL;
        // Each fills from the station out.
        ctx.fillRect(side * TANK.x - r, y - r, 2 * r, 2 * r * share);
        ctx.restore();
      }
    }
    // The tower's furnace, and the fins that lose its heat: they glow with it.
    ctx.save();
    if (look.hot) {
      ctx.globalAlpha *= seconds === null ? 1 : 0.85 + 0.15 * Math.sin(seconds * 5);
      ctx.shadowBlur = 18;
      ctx.shadowColor = SLIT_HOT;
    }
    ctx.fillStyle = look.hot ? SLIT_HOT : SLIT_COLD;
    ctx.fillRect(-292, -376, 124, 26);
    for (const y of FIN_YS) ctx.fillRect(-370, y - 2, 34, 4);
    ctx.restore();
  },
  (ctx) => {
    const middle = (RING.inner + RING.outer) / 2;
    windows(ctx, BLOCKS.flatMap((a, i) => (i === 2 ? [-0.16, -0.1, 0.1, 0.16] : [-0.15, -0.05, 0.05, 0.15]).map((d): Point => [Math.cos(a + d) * middle, Math.sin(a + d) * middle])));
  },
];

/** The ways in and out as dark gaps in the edge with a light either side, as today's mouth is drawn. */
function drawWays(ctx: CanvasRenderingContext2D, stage: number): void {
  for (const { x, y, dx, dy } of stageOpenings(stage)) {
    const at = (inward: number, across: number): Point => [x - dx * inward - dy * across, y - dy * inward + dx * across];
    ctx.fillStyle = FLOOR;
    trace(ctx, [at(0, 24), at(0, -24), at(26, -24), at(26, 24)]);
    ctx.fill();
    ctx.fillStyle = GATE;
    for (const side of [-1, 1]) {
      const [lx, ly] = at(-4, side * 32);
      ctx.fillRect(lx - 4, ly - 4, 8, 8);
    }
  }
}

/** What a stage adds round a station, in the station's frame. Drawn under its own frame. */
export function drawStage(ctx: CanvasRenderingContext2D, look: StageLook, palette: ShapePalette): void {
  if (look.stage <= 0) return;
  const light = artLightNow();
  const seconds = artTimeNow();
  ctx.save();
  if (look.open) ctx.globalAlpha *= 0.2;
  // The ring first, so the spine's end reads as going into it.
  for (let stage = Math.min(look.stage, LAST_STAGE); stage > 0; stage--) {
    for (const { tone, points } of ADDS[stage]) drawSolid(ctx, points, { ...palette, body: TONES[tone] }, light);
  }
  if (!look.open) for (let stage = 1; stage <= look.stage; stage++) DETAILS[stage](ctx, look, seconds);
  ctx.restore();
  if (look.open && look.stage > (look.real ?? 0)) drawRooms(ctx, look.stage);
  drawWays(ctx, look.stage);
}

/** A bigger frame being put together beside its station, or sliding onto it. */
export interface GrowingLook {
  growth: FrameGrowth;
  /** How many of its blocks are in, and how far to the side it is. */
  blocks: number;
  offset: number;
}

/** What it adds, in the station's frame: solid as far as its blocks reach, and the rest a dashed outline with a line for each block to come. */
export function drawGrowingFrame(ctx: CanvasRenderingContext2D, look: GrowingLook, palette: ShapePalette): void {
  const { growth, blocks } = look;
  const { stage } = realStage(growth.frame);
  if (stage === 0) return;
  const whole = blocks >= growth.blocks;
  const edge = sliceEdge(growth, blocks);
  const outline = growth.shape.map(([x, y]): Point => [x, y]);
  ctx.save();
  ctx.translate(look.offset, 0);
  if (blocks > 0) {
    ctx.save();
    if (!whole) {
      trace(ctx, rect(-RING.outer, edge, RING.outer, growth.foot));
      ctx.clip();
    }
    drawStage(ctx, { stage, fuel: 1, hot: false, open: false }, palette);
    ctx.restore();
  }
  if (!whole) {
    ctx.save();
    ctx.globalAlpha *= 0.7;
    ctx.strokeStyle = `rgb(${palette.rim.join()})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    trace(ctx, outline);
    ctx.stroke();
    // Within its outline only: a line where each block to come begins.
    ctx.clip();
    ctx.globalAlpha *= 0.4;
    ctx.beginPath();
    for (let i = Math.max(1, blocks); i < growth.blocks; i++) {
      ctx.moveTo(-RING.outer, sliceEdge(growth, i));
      ctx.lineTo(RING.outer, sliceEdge(growth, i));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  ctx.restore();
}

/** The outlines of all that stands at a stage besides today's square. */
export function stageOutlines(stage: number): Point[][] {
  return ADDS.slice(0, stage + 1).flatMap((solids) => solids.map(({ points }) => points));
}

/** Each stage's own shapes, as `insideOutline` takes them. */
const OUTLINES: Outline[][] = ADDS.map((solids) => solids.map(({ points }) => points.map(([x, y]) => ({ x, y }))));

/** Whether a spot in the station's frame is on what a stage adds. */
export function onStage(stage: number, x: number, y: number): boolean {
  return OUTLINES.slice(0, stage + 1).some((outlines) => outlines.some((outline) => insideOutline(outline, x, y)));
}
