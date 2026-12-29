/**
 * How the things that stand still look: a station, the pirate base and a field deposit, each drawn
 * from its frame (a hull in `src/hulls.json`) with what its parts show on top: its dock
 * zone, a berth's arms, the ore and crates in its storage, its tank. Drawn in the thing's own frame, its middle at
 * the origin, already turned: the caller translates and rotates, the way ships are drawn.
 *
 * What a frame's shapes can't carry (a dashed line, a pile that grows with what's stored, the dock
 * lighting up while someone is in it) is drawn here in code, as each part's art, until the part
 * gets art of its own.
 */
import { hullEdge, hullShapes } from "./fitting";
import type { Opening, Point, Wall } from "./interior";
import type { ShipModel } from "./parts";
import { artLightNow, artLightStrengthNow, BAND_SHARE, drawLitBands, drawLitEdges, drawShapes, tooSmallToLight, toneNow, withFadedShade, type Color, type ShapePalette } from "./shipArt";
import { drawPiece, type PieceLook } from "./stationPieces";
import { drawGrowingFrame, drawStage, type GrowingLook, MOUTH_MOVES, TUBE_MOVES, type StageLook } from "./stationStages";

/** The grey a station's deck is drawn in, and the paler grey of its edge. */
export const STATION_BODY: Color = [0x6b, 0x72, 0x80];
export const STATION_RIM: Color = [0xaa, 0xb1, 0xbd];

/** The colours a station, a deposit and the pirate base draw their frames in. */
export function standingPalette(): ShapePalette {
  return { body: STATION_BODY, shade: STATION_BODY, rim: STATION_RIM, glass: STATION_RIM };
}

const ORE_COLORS = ["#ff9d5c", "#6fe0c8", "#e9d36a"];
/** A storage pile is a grid this many lumps across. */
const PILE_ROWS = 12;
const PILE_ORE_PER_LUMP = 5;
/** Crates fill at most this many rows of the pile's grid. */
const CRATE_ROWS = 4;
const CRATE_COLOR = "#7f93b5";
const CRATE_EDGE = "#c4d2ea";
const DOCK_COLOR = "#8fe3a1";

const rgb = (c: Color) => `rgb(${c[0]},${c[1]},${c[2]})`;

/**
 * A frame's shapes, in its own palette, with no outline filled under them: a ship's hull fills its
 * outline first (`drawHull`), but a frame is only its shapes, so it looks exactly as they say.
 */
export function drawFrame(ctx: CanvasRenderingContext2D, model: ShipModel, palette: ShapePalette = standingPalette()): void {
  const edge = hullEdge(model);
  const light = artLightNow();
  // The pirate base has no body to light: bare as shipped.
  if (light !== null && edge.length >= 3 && hullShapes(model).some((each) => each.role === "body") && !tooSmallToLight(ctx, edge)) {
    drawLitFrame(ctx, model, palette, light);
    return;
  }
  drawShapes(ctx, hullShapes(model), palette, edge);
}

/** How strongly a lit frame's own rim shapes show, as a lit rock's outline: dimmer, so the light says which side is which. */
const LIT_RIM_ALPHA = 0.55;

/**
 * A frame lit from one side, as hulls are (`docs/working-look-plan.md`, step 5): its deck a little
 * darker, bands along its outline, then the rest of its shapes, and a pale line where it faces the
 * light. Painted shadows are left out, as on hulls.
 */
function drawLitFrame(ctx: CanvasRenderingContext2D, model: ShipModel, palette: ShapePalette, light: number): void {
  const edge = hullEdge(model);
  const outline = edge.map(([x, y]): [number, number] => [x * 12, y * 12]);
  const { w, h } = frameBox(model);
  const strength = artLightStrengthNow();
  const shapes = hullShapes(model).filter((each) => strength < 1 || each.role !== "shade");
  drawShapes(ctx, shapes.filter((each) => each.role === "body"), { ...palette, body: toneNow(palette.body, 0.4) }, edge);
  drawLitBands(ctx, outline, palette.body, (BAND_SHARE * Math.min(w, h)) / 2, light);
  withFadedShade(() => drawShapes(ctx, shapes.filter((each) => each.role !== "body" && each.role !== "rim"), palette, edge));
  ctx.save();
  ctx.globalAlpha *= 1 - (1 - LIT_RIM_ALPHA) * strength;
  drawShapes(ctx, shapes.filter((each) => each.role === "rim"), palette, edge);
  ctx.restore();
  drawLitEdges(ctx, outline, palette.rim, light, 3);
}

/** A frame's box, from its outline, in world units. */
function frameBox(model: ShipModel): { x: number; y: number; w: number; h: number } {
  const edge = hullEdge(model);
  if (edge.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = edge.map(([x]) => x * 12);
  const ys = edge.map(([, y]) => y * 12);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * A frame under construction: its outline dashed, its body filling in from the bottom as `built`
 * goes from 0 to 1, clipped to the outline.
 */
export function drawConstruction(ctx: CanvasRenderingContext2D, model: ShipModel, built: number, palette: ShapePalette = standingPalette()): void {
  const edge = hullEdge(model);
  if (edge.length < 3) return;
  const box = frameBox(model);
  const outline = () => {
    ctx.beginPath();
    edge.forEach(([x, y], i) => (i ? ctx.lineTo(x * 12, y * 12) : ctx.moveTo(x * 12, y * 12)));
    ctx.closePath();
  };
  ctx.save();
  outline();
  ctx.clip();
  ctx.fillStyle = rgb(palette.body);
  ctx.fillRect(box.x, box.y + box.h - box.h * built, box.w, box.h * built);
  ctx.restore();
  ctx.strokeStyle = rgb(palette.rim);
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  outline();
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Parts as crates along the far edge of a deck `half` across, in front of any ore that reaches them. */
export function drawCrates(ctx: CanvasRenderingContext2D, parts: number, half: number): void {
  const crates = Math.min(PILE_ROWS * CRATE_ROWS, Math.ceil(parts / PILE_ORE_PER_LUMP));
  const pitch = (half * 2) / (PILE_ROWS + 1);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = CRATE_EDGE;
  for (let i = 0; i < crates; i++) {
    ctx.fillStyle = CRATE_COLOR;
    const x = -half + pitch * ((i % PILE_ROWS) + 1);
    const y = -half + pitch * (Math.floor(i / PILE_ROWS) + 1);
    ctx.fillRect(x - pitch * 0.36, y - pitch * 0.36, pitch * 0.72, pitch * 0.72);
    ctx.strokeRect(x - pitch * 0.36, y - pitch * 0.36, pitch * 0.72, pitch * 0.72);
  }
}

/** Ore as lumps on a deck `half` across round the origin, filling up row by row, with no number to read. */
export function drawOrePile(ctx: CanvasRenderingContext2D, ore: number, half: number): void {
  const lumps = Math.min(PILE_ROWS * PILE_ROWS, Math.ceil(ore / PILE_ORE_PER_LUMP));
  const pitch = (half * 2) / (PILE_ROWS + 1);
  for (let i = 0; i < lumps; i++) {
    ctx.fillStyle = ORE_COLORS[(i * 7) % ORE_COLORS.length];
    const x = -half + pitch * ((i % PILE_ROWS) + 1);
    const y = half - pitch * (Math.floor(i / PILE_ROWS) + 1);
    ctx.fillRect(x - pitch * 0.3, y - pitch * 0.3, pitch * 0.6, pitch * 0.6);
  }
}

/** A tank gauge: its outline, and its fuel from the bottom up by `share`. */
export function drawTankGauge(ctx: CanvasRenderingContext2D, x: number, y: number, share: number, w: number, h: number): void {
  ctx.strokeStyle = "rgba(200, 212, 232, 0.7)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y - h / 2, w, h);
  const fill = Math.max(0, Math.min(1, share));
  if (fill <= 0) return;
  ctx.fillStyle = "#ffb03a";
  ctx.fillRect(x + 1.5, y + h / 2 - 1.5 - (h - 3) * fill, w - 3, (h - 3) * fill);
}

/** A round zone, dashed: a deposit's trading ring, a dock zone. */
export function drawZone(ctx: CanvasRenderingContext2D, radius: number, fill: string, edge: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
}

/** What a station shows: its frame, how ships dock at it, what it stores, and its tank. */
export interface StationLook {
  frame: ShipModel;
  /** Its dock zone, a circle in the station's frame, lit while the player is in it. None: ships dock on its pads or berths. */
  zone: { x: number; y: number; size: number; inUse: boolean } | null;
  /** Its berths outside (`docs/docking-plan.md`, step 4). */
  berths?: BerthLook[];
  /** Its storage: how much ore and how many parts, on a deck `half` across. */
  ore: number;
  parts: number;
  half: number;
  /** Its own tank, where fuel is on, out on the side away from the dock: how full its stock is, or null for none. */
  tank: number | null;
  /** What its parts show outside, where its frame has places for them (`docs/working-look-plan.md`, step 5). */
  pieces?: PieceLook[];
  /** What it has grown, or could grow with the dev slider, drawn round it (`src/stationStages.ts`). */
  stage?: StageLook | null;
  /** The bigger frame being put together beside it, or sliding onto it (`docs/station-arm-plan.md`). */
  growing?: GrowingLook | null;
  /** Its interior, where it has one (`docs/docking-plan.md`). */
  interior?: InteriorLook | null;
  /** Its service ring, where it has one (`docs/docking-plan.md`, step 3). */
  ring?: RingLook | null;
}

/** A berth as drawn: its spot and which way is out, whether a ship lies at it, and whether that ship's cargo is moving. */
export interface BerthLook extends Point {
  dx: number;
  dy: number;
  ship: boolean;
  cargo: boolean;
}

const ARM = "#8a93a3";
const ARM_CARGO = "#d8c08a";
/** How far apart a berth's two arms are, how far from the ship's middle they end, and how far in they start, under the hull. */
const ARM_APART = 26;
const ARM_END = 12;
const ARM_START = 120;
/** Between the blocks riding an arm, and how fast they ride, in world units and seconds. */
const ARM_BLOCKS = 18;
const ARM_SPEED = 22;

/**
 * A berth's two arms, drawn under the hull so only what sticks out shows: pulled in while the berth
 * is free, out to the ship's side while one lies at it. While its cargo moves, blocks ride out along
 * one arm and in along the other.
 */
function drawBerthArms(ctx: CanvasRenderingContext2D, berth: BerthLook): void {
  const { dx, dy } = berth;
  const end = berth.ship ? ARM_END : 34;
  const at = (side: number, inward: number) => ({ x: berth.x - dx * inward - (dy * side * ARM_APART) / 2, y: berth.y - dy * inward + (dx * side * ARM_APART) / 2 });
  for (const side of [-1, 1]) {
    const from = at(side, ARM_START);
    const to = at(side, end);
    ctx.strokeStyle = ARM;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.fillStyle = berth.ship ? DOCK_COLOR : ARM;
    ctx.fillRect(to.x - 4, to.y - 4, 8, 8);
    if (!berth.cargo) continue;
    ctx.fillStyle = ARM_CARGO;
    const ridden = ((performance.now() / 1000) * ARM_SPEED) % ARM_BLOCKS;
    for (let along = ridden; along < ARM_START - end; along += ARM_BLOCKS) {
      const block = at(side, side < 0 ? end + along : ARM_START - along);
      ctx.fillRect(block.x - 4.5, block.y - 4.5, 9, 9);
    }
  }
}

/** What a service ring shows: its field, lit while the player is served in it, and the ore on its beam. */
export interface RingLook {
  x: number;
  y: number;
  size: number;
  /** Where the beam ends, on the station's edge. */
  slot: Point;
  /** The player is in it, slow enough to be served. */
  serving: boolean;
  /** The chunks on the beam, each in its item's colour. */
  chunks: (Point & { color: string })[];
}

const RING_COLOR = "#7fc8ff";

/** The ring's field: a dashed circle, brighter while it serves the player, and the slot's light. */
function drawRingField(ctx: CanvasRenderingContext2D, ring: RingLook): void {
  ctx.save();
  ctx.translate(ring.x, ring.y);
  drawZone(ctx, ring.size, ring.serving ? "rgba(127, 200, 255, 0.14)" : "rgba(127, 200, 255, 0.04)", RING_COLOR);
  ctx.restore();
  ctx.fillStyle = RING_COLOR;
  ctx.fillRect(ring.slot.x - 4, ring.slot.y - 4, 8, 8);
}

/** The beam: a line from each chunk to the slot, and the chunk riding it. */
function drawRingBeam(ctx: CanvasRenderingContext2D, ring: RingLook): void {
  if (ring.chunks.length === 0) return;
  ctx.strokeStyle = "rgba(127, 200, 255, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const chunk of ring.chunks) {
    ctx.moveTo(chunk.x, chunk.y);
    ctx.lineTo(ring.slot.x, ring.slot.y);
  }
  ctx.stroke();
  for (const chunk of ring.chunks) {
    ctx.fillStyle = chunk.color;
    ctx.fillRect(chunk.x - 4, chunk.y - 4, 8, 8);
  }
}

/** What a station's interior shows: its rooms and walls, its pads, and its ways in and out. */
export interface InteriorLook {
  cell: number;
  cells: Point[];
  /** Each way out's floor through the hull, as the corners of its strip. */
  throats: Point[][];
  walls: Wall[];
  pads: Point[];
  mouth: Opening;
  tubes: Opening[];
  /** The roof faded away: the player is inside, so the rooms show. */
  open: boolean;
  /** The player's own pad, lit, or null. */
  mine: number | null;
  /** What's left of the beam's route while the player rides it, or null. */
  beam: Point[] | null;
}

const FLOOR = "#1b2230";
const WALL = "#c4ccd8";
const PAD = "#5fae66";
const PAD_MINE = "#e9d36a";

/** Those of its own ways in and out that a stage of growth hasn't moved, as dark gaps in the hull's edge, so they show from outside, and the mouth's lights. */
function drawOpenings(ctx: CanvasRenderingContext2D, look: InteriorLook, stage = 0): void {
  ctx.fillStyle = FLOOR;
  const depth = look.cell * 0.4;
  const wide = look.cell * 0.8;
  for (const way of [...(stage >= MOUTH_MOVES ? [] : [look.mouth]), ...(stage >= TUBE_MOVES ? [] : look.tubes)]) {
    // Across the opening, and in from the edge.
    const ax = (-way.dy * wide) / 2;
    const ay = (way.dx * wide) / 2;
    ctx.beginPath();
    ctx.moveTo(way.x + ax, way.y + ay);
    ctx.lineTo(way.x - ax, way.y - ay);
    ctx.lineTo(way.x - ax - way.dx * depth, way.y - ay - way.dy * depth);
    ctx.lineTo(way.x + ax - way.dx * depth, way.y + ay - way.dy * depth);
    ctx.closePath();
    ctx.fill();
  }
  if (stage >= MOUTH_MOVES) return;
  ctx.fillStyle = DOCK_COLOR;
  const { mouth } = look;
  for (const side of [-1, 1]) {
    const x = mouth.x - mouth.dy * side * look.cell * 0.5 + mouth.dx * 4;
    const y = mouth.y + mouth.dx * side * look.cell * 0.5 + mouth.dy * 4;
    ctx.fillRect(x - 3, y - 3, 6, 6);
  }
}

/** The cutaway: the rooms' floors, the walls, the pads with their numbers (yours lit), and the beam's route. */
function drawInterior(ctx: CanvasRenderingContext2D, look: InteriorLook): void {
  const half = look.cell / 2;
  ctx.fillStyle = FLOOR;
  for (const cell of look.cells) ctx.fillRect(cell.x - half, cell.y - half, look.cell, look.cell);
  for (const throat of look.throats) {
    ctx.beginPath();
    throat.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = WALL;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const wall of look.walls) {
    ctx.moveTo(wall.ax, wall.ay);
    ctx.lineTo(wall.bx, wall.by);
  }
  ctx.stroke();
  ctx.lineCap = "butt";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  look.pads.forEach((pad, index) => {
    const color = index === look.mine ? PAD_MINE : PAD;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, half * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(String(index + 1), pad.x, pad.y);
  });
  if (look.beam && look.beam.length > 1) {
    ctx.strokeStyle = "rgba(143, 227, 161, 0.7)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    look.beam.forEach((point, i) => (i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** A station: its dock, its frame, the ore and crates it stores, and its tank. */
export function drawStationArt(ctx: CanvasRenderingContext2D, look: StationLook): void {
  if (look.zone) {
    ctx.save();
    ctx.translate(look.zone.x, look.zone.y);
    drawZone(ctx, look.zone.size, look.zone.inUse ? "rgba(143, 227, 161, 0.2)" : "rgba(143, 227, 161, 0.07)", DOCK_COLOR);
    ctx.restore();
  }
  for (const berth of look.berths ?? []) drawBerthArms(ctx, berth);
  if (look.stage) drawStage(ctx, look.stage, standingPalette());
  if (look.growing) drawGrowingFrame(ctx, look.growing, standingPalette());
  if (look.ring) drawRingField(ctx, look.ring);
  // Under the frame, so they read as bolted on.
  for (const piece of look.pieces ?? []) drawPiece(ctx, piece, standingPalette());
  const interior = look.interior;
  if (interior?.open) {
    // Inside: the roof is a faint outline over the rooms.
    ctx.save();
    ctx.globalAlpha = 0.2;
    drawFrame(ctx, look.frame);
    ctx.restore();
    drawInterior(ctx, interior);
  } else {
    drawFrame(ctx, look.frame);
    if (interior) drawOpenings(ctx, interior, look.stage?.stage);
    drawOrePile(ctx, look.ore, look.half);
    drawCrates(ctx, look.parts, look.half);
  }
  if (look.tank !== null) drawTankGauge(ctx, -look.half - 12, 0, look.tank, 10, look.half * 1.2);
  if (look.ring) drawRingBeam(ctx, look.ring);
}

/** What a deposit shows: its frame, how built it is, its trading ring, and the ore it holds. */
export interface DepositLook {
  frame: ShipModel;
  /** 0 to 1: under 1 it is a construction site. */
  built: number;
  /** Its trading ring's radius, and whether the player is inside it. */
  reach: number;
  here: boolean;
  ore: number;
  half: number;
}

/** A deposit: a construction site while it's built, then its trading ring, its deck and the ore on it. */
export function drawDepositArt(ctx: CanvasRenderingContext2D, look: DepositLook): void {
  if (look.built < 1) {
    drawConstruction(ctx, look.frame, look.built);
    return;
  }
  drawZone(ctx, look.reach, look.here ? "rgba(143, 227, 161, 0.14)" : "rgba(143, 227, 161, 0.05)", DOCK_COLOR);
  drawFrame(ctx, look.frame);
  drawOrePile(ctx, look.ore, look.half);
}

/** What the pirate base shows: its frame, its docking ring and the ore it holds. */
export interface PirateBaseLook {
  frame: ShipModel;
  radius: number;
  ore: number;
}

/** The pirate base: its docking ring, its frame (bare as shipped), and its ore. */
export function drawPirateBaseArt(ctx: CanvasRenderingContext2D, look: PirateBaseLook): void {
  drawZone(ctx, look.radius, "rgba(235, 90, 80, 0.08)", "#eb5a50");
  drawFrame(ctx, look.frame);
  drawOrePile(ctx, look.ore, look.radius * 0.65);
}
