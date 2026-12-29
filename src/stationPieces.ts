/**
 * What a station's parts look like from outside (`docs/working-look-plan.md`, steps 5 and 6): tanks
 * for its storage, a jaw for its refinery, a block with lamps for its factories, a block with
 * windows for its shop. A piece shows only for a part the station has, on a mount that says where
 * (`Mount.outside`), and each has at most one thing that moves or lights for the work it does.
 *
 * A piece is drawn in a frame of its own: the origin where it touches the station's edge, +x straight
 * out, in world units. It draws under the station's frame and starts a little inside its edge, so it
 * reads as bolted on. Looks only: it has no collision.
 */
import type { Factory } from "./factories";
import { hullMounts, type Mount, type MountId } from "./fitting";
import { HULL_UNIT, type FramePart, type FramePartKind } from "./frameParts";
import type { ShipModel } from "./parts";
import { artLightNow, artLightStrengthNow, artTimeNow, BAND_SHARE, drawLitBands, drawLitEdges, mix, toneNow, type Color, type ShapePalette } from "./shipArt";

export type Point = [number, number];

/** The parts with a piece, in the order a station grows them (`docs/working-look-plan.md`, step 6). */
export const PIECE_KINDS = ["shop", "storage", "factory", "refinery"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

/** One piece as drawn: where it sits on the station, in world units, and the state it shows. */
export interface PieceLook {
  kind: PieceKind;
  x: number;
  y: number;
  /** Which way is out, in radians in the station's frame. */
  angle: number;
  scale: number;
  /** How much of it is there: 1 all of it, under 1 a dashed outline filling up. */
  shown: number;
  /** Storage: how full its tanks are, 0 to 1. */
  fuel?: number;
  /** Refinery: it's working a rock. */
  hot?: boolean;
  /** Factory: a row of lamps for each factory part, true while that part works. */
  rows?: boolean[];
}

/** What a station's pieces show of it: its fuel's share (null with fuel off), whether its refinery works, and its factories. */
export interface PieceState {
  fuel: number | null;
  refining: boolean;
  factories: readonly Pick<Factory, "mount" | "state">[];
}

/**
 * The pieces a station shows, from the parts fitted to its frame: one for each kind it has, at the
 * first of that kind's mounts with a place outside. Its factories get a block for each different
 * place, shared by those that have the same one; a factory with no place shows on the first block.
 */
export function stationPieces(frame: ShipModel, parts: readonly FramePart[], state: PieceState): PieceLook[] {
  const mounts = hullMounts(frame);
  const pieces: PieceLook[] = [];
  for (const kind of PIECE_KINDS) {
    // Its tanks are fuel tanks: with fuel off there's nothing in them to show.
    if (kind === "storage" && state.fuel === null) continue;
    const fitted = parts.filter((part) => part.kind === kind);
    const placeOf = (part: FramePart) => mounts.find((mount) => mount.id === part.mount)?.outside;
    const at = fitted.map(placeOf).find((place) => place !== undefined);
    if (!at) continue;
    if (kind === "factory") {
      const blocks = new Map<string, PieceLook>();
      for (const part of fitted) {
        const place = placeOf(part) ?? at;
        const key = placeKey(place);
        const block = blocks.get(key) ?? { ...lookAt(kind, place), rows: [] };
        block.rows!.push(state.factories.some((each) => each.mount === part.mount && each.state.is === "working"));
        blocks.set(key, block);
      }
      pieces.push(...blocks.values());
      continue;
    }
    const look = lookAt(kind, at);
    if (kind === "storage") look.fuel = state.fuel ?? 0;
    if (kind === "refinery") look.hot = state.refining;
    pieces.push(look);
  }
  return pieces;
}

/**
 * The piece of a part a station is still building (`docs/station-growth-plan.md`): at its mount's
 * place, a dashed outline filled by the share of its parts that are in. Null when that kind has no
 * piece, when its mount has no place outside, or when a block already stands there, which it will share.
 */
export function arrivingPiece(frame: ShipModel, parts: readonly FramePart[], building: { mount: MountId; kind: FramePartKind; share: number } | null): PieceLook | null {
  const kind = PIECE_KINDS.find((each) => each === building?.kind);
  if (!building || !kind) return null;
  const mounts = hullMounts(frame);
  const place = mounts.find((mount) => mount.id === building.mount)?.outside;
  if (!place) return null;
  const stands = parts.some((part) => {
    const other = part.kind === kind ? mounts.find((mount) => mount.id === part.mount)?.outside : undefined;
    return other !== undefined && placeKey(other) === placeKey(place);
  });
  // Never quite nothing, so its outline shows at once, and never whole before it is.
  return stands ? null : { ...lookAt(kind, place), shown: Math.max(0.02, Math.min(0.999, building.share)) };
}

type Outside = NonNullable<Mount["outside"]>;
const placeKey = (at: Outside): string => `${at.x} ${at.y} ${at.angle} ${at.scale}`;
const lookAt = (kind: PieceKind, at: Outside): PieceLook => ({ kind, x: at.x * HULL_UNIT, y: at.y * HULL_UNIT, angle: (at.angle * Math.PI) / 180, scale: at.scale, shown: 1 });

/** The pieces with only `share` of them there, 0 none to 1 all: one after another, each over an equal part of the way. */
export function shownPieces(pieces: readonly PieceLook[], share: number): PieceLook[] {
  return pieces
    .map((piece, i) => ({ ...piece, shown: Math.max(0, Math.min(1, share * pieces.length - i)) }))
    .filter((piece) => piece.shown > 0);
}

// ---------- the shapes ----------

/** How far inside the station's edge a piece starts, under its frame. */
const ROOT = -6;
export const box = (x0: number, x1: number, half: number): Point[] => [
  [x0, -half],
  [x1, -half],
  [x1, half],
  [x0, half],
];
/** A block with its two outer corners cut. */
const block = (out: number, half: number, cut: number): Point[] => [
  [ROOT, -half],
  [out - cut, -half],
  [out, -half + cut],
  [out, half - cut],
  [out - cut, half],
  [ROOT, half],
];
const TANK_SIDES = 20;
export const round = (x: number, y: number, r: number): Point[] =>
  Array.from({ length: TANK_SIDES }, (_, i): Point => {
    const a = (i / TANK_SIDES) * Math.PI * 2;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

const TANK = { x: 32, y: 23, r: 20 };
const SHOP = { out: 40, half: 32 };
const FACTORY = { out: 48, half: 44 };
/** Lamps in a factory's row, how fast the lit one runs, in lamps a second, and the room the rows share. */
const LAMPS = 7;
const LAMP_SPEED = 6;
/** The furnace slit between the refinery's jaws: how far out, and half its length. */
const SLIT = { x: 27, half: 15 };

/** A jaw of the refinery, on one side of its middle: a claw bent in toward the rock it's fed. */
const jaw = (side: 1 | -1): Point[] => {
  const points: Point[] = [
    [24, 19],
    [48, 25],
    [68, 15],
    [70, 21],
    [52, 38],
    [24, 36],
  ];
  return points.map(([x, y]): Point => [x, y * side]);
};

/** What each piece is made of, back to front. */
const SOLIDS: Record<PieceKind, Point[][]> = {
  shop: [block(SHOP.out, SHOP.half, 9)],
  storage: [box(ROOT, 50, 5), box(TANK.x - 4, TANK.x + 4, TANK.y), round(TANK.x, -TANK.y, TANK.r), round(TANK.x, TANK.y, TANK.r)],
  factory: [block(FACTORY.out, FACTORY.half, 6)],
  refinery: [jaw(-1), jaw(1), box(ROOT, 30, 36)],
};

/** How far a kind of piece reaches out from the station's edge and to each side, in world units at scale 1. */
export function pieceReach(kind: PieceKind): { out: number; side: number } {
  const points = SOLIDS[kind].flat();
  return { out: Math.max(...points.map(([x]) => x)), side: Math.max(...points.map(([, y]) => Math.abs(y))) };
}

export const FUEL = "#ffb03a";
export const WINDOW = "#ffdf9a";
export const WELL = "#1b2230";
const LAMP_OFF = "#3a4454";
const LAMP_ON = "#8ff0dc";
export const SLIT_COLD = "#2a2320";
export const SLIT_HOT = "#ff8a3a";
const SPACE = "#05070d";

const rgb = (c: Color) => `rgb(${c[0]},${c[1]},${c[2]})`;

function path(ctx: CanvasRenderingContext2D, points: Point[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** One solid of a piece: flat in the station's greys, a step darker than its deck, or lit as the frame is. */
export function drawSolid(ctx: CanvasRenderingContext2D, points: Point[], palette: ShapePalette, light: number | null): void {
  const body = mix(palette.body, [20, 24, 34], 0.22);
  ctx.fillStyle = rgb(light === null ? body : toneNow(body, 0.4));
  path(ctx, points);
  ctx.fill();
  const edge = () => {
    ctx.strokeStyle = rgb(mix(palette.rim, body, 0.25));
    ctx.lineWidth = 2;
    path(ctx, points);
    ctx.stroke();
  };
  if (light === null) return edge();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const across = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  drawLitBands(ctx, points, body, BAND_SHARE * across, light);
  const strength = artLightStrengthNow();
  if (strength < 1) {
    // The light is still coming on: the flat edge is as faint as it is strong.
    ctx.save();
    ctx.globalAlpha *= 1 - strength;
    edge();
    ctx.restore();
  }
  drawLitEdges(ctx, points, palette.rim, light, 1.5);
}

/** What each piece shows on top of its solids: its windows, its level, its lamps, its slit. */
const DETAILS: Record<PieceKind, (ctx: CanvasRenderingContext2D, look: PieceLook, seconds: number | null) => void> = {
  shop(ctx) {
    ctx.fillStyle = WINDOW;
    for (const x of [9, 23]) for (const y of [-22, -9, 4, 17]) ctx.fillRect(x, y, 7, 5);
  },
  storage(ctx, look) {
    const share = Math.max(0, Math.min(1, look.fuel ?? 0));
    const r = TANK.r - 5;
    for (const side of [-1, 1]) {
      const middle = round(TANK.x, TANK.y * side, r);
      ctx.fillStyle = WELL;
      path(ctx, middle);
      ctx.fill();
      if (share <= 0) continue;
      // It fills from the station out.
      ctx.save();
      path(ctx, middle);
      ctx.clip();
      ctx.fillStyle = FUEL;
      ctx.fillRect(TANK.x - r, TANK.y * side - r, 2 * r * share, 2 * r);
      ctx.restore();
    }
  },
  factory(ctx, look, seconds) {
    const rows = look.rows ?? [];
    const pitch = (FACTORY.half * 2 - 16) / LAMPS;
    const gap = Math.min(13, (FACTORY.out - 12) / Math.max(1, rows.length));
    rows.forEach((working, row) => {
      const x = FACTORY.out / 2 + (row - (rows.length - 1) / 2) * gap;
      // Each row a little on from the last, so two at work don't run in step.
      const lit = working && seconds !== null ? Math.floor(seconds * LAMP_SPEED + row * 3) % LAMPS : -1;
      for (let i = 0; i < LAMPS; i++) {
        ctx.fillStyle = i === lit ? LAMP_ON : LAMP_OFF;
        ctx.fillRect(x - 3, (i - (LAMPS - 1) / 2) * pitch - 3.5, 6, 7);
      }
    });
  },
  refinery(ctx, look, seconds) {
    ctx.save();
    if (look.hot) {
      const beat = seconds === null ? 1 : 0.85 + 0.15 * Math.sin(seconds * 5);
      ctx.globalAlpha *= beat;
      ctx.shadowBlur = 18;
      ctx.shadowColor = SLIT_HOT;
    }
    ctx.fillStyle = look.hot ? SLIT_HOT : SLIT_COLD;
    ctx.fillRect(SLIT.x - 7, -SLIT.half, 7, SLIT.half * 2);
    ctx.restore();
  },
};

/** One solid still arriving, as `drawConstruction` draws a frame: its outline dashed, filled from the station out. */
function drawArriving(ctx: CanvasRenderingContext2D, points: Point[], palette: ShapePalette, to: number): void {
  ctx.save();
  path(ctx, points);
  // Dark behind its fill, so what stands behind it doesn't show its dashes through.
  ctx.fillStyle = SPACE;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = rgb(palette.body);
  ctx.fillRect(ROOT, -200, to - ROOT, 400);
  ctx.restore();
  ctx.strokeStyle = rgb(palette.rim);
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  path(ctx, points);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** A piece on its station, in the station's frame: whole, or arriving. */
export function drawPiece(ctx: CanvasRenderingContext2D, look: PieceLook, palette: ShapePalette): void {
  if (look.shown <= 0) return;
  const light = artLightNow();
  const solids = SOLIDS[look.kind];
  ctx.save();
  ctx.translate(look.x, look.y);
  ctx.rotate(look.angle);
  ctx.scale(look.scale, look.scale);
  if (look.shown < 1) {
    const to = ROOT + (pieceReach(look.kind).out - ROOT) * look.shown;
    for (const points of solids) drawArriving(ctx, points, palette, to);
  } else {
    for (const points of solids) drawSolid(ctx, points, palette, light === null ? null : light - look.angle);
    DETAILS[look.kind](ctx, look, artTimeNow());
  }
  ctx.restore();
}
