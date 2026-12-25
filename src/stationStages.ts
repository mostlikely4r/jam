/**
 * What the home station could grow into, at true size (Q-150, backlog S-126): a sketch behind the dev
 * panel's slider, for the user to judge by eye before any of it is built for real. Each stage keeps
 * the one before, and today's frame sits unchanged in the middle of all of them.
 *
 * A station's four sides are taken: ships come and go through its mouth and its tube, haulers lie at
 * its berth, rocks wait on its refinery pad, ore is sold in its service ring. So everything here
 * grows from the corners, and the ring has a gate at each side. The fourth corner stays open: blocks
 * are brought to the pad there.
 *
 * Drawing only: no collision, and the sim, the shop and the save don't know. Every shape is drawn in
 * a frame of its own: the origin in the station's middle, +x out through a corner, in world units.
 */
import { artLightNow, artTimeNow, type ShapePalette } from "./shipArt";
import { box, drawSolid, FUEL, round, SLIT_COLD, SLIT_HOT, WELL, WINDOW, type Point } from "./stationPieces";

/** The stages, smallest first, as the dev panel names them. The first is the station as it is. */
export const STATION_STAGES = ["today", "a long arm", "tanks and a refinery tower", "an open ring"] as const;
export const LAST_STAGE = STATION_STAGES.length - 1;

/** What the stages show of the station's state. */
export interface StageLook {
  /** 0 as it is today, to `LAST_STAGE`. */
  stage: number;
  /** How full its tanks are, 0 to 1. */
  fuel: number;
  /** Its refinery is working a rock. */
  hot: boolean;
}

const corner = (quarter: number) => ((quarter * 2 + 1) * Math.PI) / 4;
/** Which way each part grows, in the station's frame (y down): the arm down and left, the tower up and left, the tanks up and right. */
const ARM_WAY = corner(1);
const TOWER_WAY = corner(2);
const TANKS_WAY = corner(3);

/** Where everything starts: just inside the frame's corner, so it reads as bolted on. */
const ROOT = 196;
/** The ring's inner and outer edge, and half of what each of its arcs spans. The gates between leave room for a hauler. */
const RING = { inner: 440, outer: 484, half: (25.5 * Math.PI) / 180 };
/** The arm: half its width, where its head starts and ends, and how far out and how far apart the prongs that hold a ship are. */
const ARM = { half: 15, head: 526, deck: 548, end: 558, prong: 44 };

/** Where the ship at the long arm's berth lies, in the station's frame: its middle, by half its own width, and its heading. */
export function armBerth(halfWidth: number): { x: number; y: number; angle: number } {
  const out = ARM.end + halfWidth;
  return { x: Math.cos(ARM_WAY) * out, y: Math.sin(ARM_WAY) * out, angle: ARM_WAY + Math.PI / 2 };
}

/** The middle of what a stage adds, in the station's frame, for a pointer. */
export function stageSpot(what: "arm" | "tanks" | "tower" | "ring"): { x: number; y: number } {
  const [way, out] = { arm: [ARM_WAY, 370], tanks: [TANKS_WAY, 357], tower: [TOWER_WAY, 363], ring: [TOWER_WAY + RING.half * 0.6, 462] }[what];
  return { x: Math.cos(way) * out, y: Math.sin(way) * out };
}

const TANK = { out: [306, 357, 408], side: 34, r: 24 };
const FINS = [322, 350, 378, 406];
const FIN = { half: 78, wide: 5 };
const TOWER: Point[] = [
  [288, -28],
  [304, -44],
  [422, -44],
  [438, -28],
  [438, 28],
  [422, 44],
  [304, 44],
  [288, 28],
];
/** One arc of the ring, on its corner: a block with its gate ends square. */
const ARC_STEPS = 6;
const ARC: Point[] = [RING.outer, RING.inner].flatMap((r, side) =>
  Array.from({ length: ARC_STEPS + 1 }, (_, i): Point => {
    const a = RING.half * ((2 * i) / ARC_STEPS - 1) * (side === 0 ? 1 : -1);
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
);

/** A prong of the arm's head, on one side of its middle. */
const prong = (side: 1 | -1): Point[] => box(ARM.deck - 4, ARM.end, 5).map(([x, y]): Point => [x, y + side * ARM.prong]);

/** What each part is made of, back to front. */
const SOLIDS = {
  arm: [box(ROOT, ARM.head, ARM.half), box(ROOT, 236, 27), prong(-1), prong(1), box(ARM.head, ARM.deck, ARM.prong + 6)],
  tanks: [box(ROOT, 446, 9), ...TANK.out.map((x) => box(x - 4, x + 4, TANK.side)), ...TANK.out.flatMap((x) => [round(x, -TANK.side, TANK.r), round(x, TANK.side, TANK.r)])],
  tower: [box(ROOT, 446, 16), ...FINS.map((x) => box(x - FIN.wide, x + FIN.wide, FIN.half)), TOWER],
  ring: [ARC, box(RING.inner - 10, RING.outer + 8, 30)],
} satisfies Record<string, Point[][]>;
type StagePart = keyof typeof SOLIDS;

/** The stage each part comes with, and the ways it grows, in the order they draw. */
const PARTS: { part: StagePart; from: number; ways: number[] }[] = [
  { part: "arm", from: 1, ways: [ARM_WAY] },
  { part: "tanks", from: 2, ways: [TANKS_WAY] },
  { part: "tower", from: 2, ways: [TOWER_WAY] },
  { part: "ring", from: 3, ways: [ARM_WAY, TOWER_WAY, TANKS_WAY] },
];

const GATE = "#8fe3a1";
const CARGO = "#d8c08a";
/** Between the blocks riding the arm, and how fast they ride, in world units and seconds. */
const CARGO_GAP = 42;
const CARGO_SPEED = 22;

const square = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number) => ctx.fillRect(x - size / 2, y - size / 2, size, size);

/** What each part shows on top of its solids: lights, a level, and one thing that moves or glows for its work. */
const DETAILS: Record<StagePart, (ctx: CanvasRenderingContext2D, look: StageLook, seconds: number | null) => void> = {
  // The ship at its end is unloading and loading: blocks ride in along one side of the belt, and out along the other.
  arm(ctx, _look, seconds) {
    const [from, to] = [244, ARM.head - 4];
    ctx.fillStyle = WELL;
    ctx.fillRect(from, -11, to - from, 22);
    ctx.fillStyle = CARGO;
    const ridden = ((seconds ?? 0) * CARGO_SPEED) % CARGO_GAP;
    for (let along = ridden; along < to - from; along += CARGO_GAP) {
      if (along < 5 || along > to - from - 5) continue;
      square(ctx, to - along, -5.5, 9);
      square(ctx, from + along, 5.5, 9);
    }
    ctx.fillStyle = WINDOW;
    for (const y of [-32, -21, -10, 10, 21, 32]) ctx.fillRect(534, y - 3, 5, 6);
    ctx.fillStyle = GATE;
    for (const side of [-1, 1]) square(ctx, ARM.end - 3, side * ARM.prong, 8);
  },
  tanks(ctx, look) {
    const share = Math.max(0, Math.min(1, look.fuel));
    const r = TANK.r - 6;
    for (const x of TANK.out) {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.beginPath();
        round(x, side * TANK.side, r).forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
        ctx.fillStyle = WELL;
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = FUEL;
        // Each fills from the station out, as the tanks on today's frame do.
        ctx.fillRect(x - r, side * TANK.side - r, 2 * r * share, 2 * r);
        ctx.restore();
      }
    }
  },
  // Its fins are there to lose the furnace's heat, so they glow with it.
  tower(ctx, look, seconds) {
    ctx.fillStyle = WINDOW;
    for (const side of [-1, 1]) for (let x = 312; x <= 416; x += 13) ctx.fillRect(x - 3, side * 31 - 2.5, 6, 5);
    ctx.save();
    if (look.hot) {
      ctx.globalAlpha *= seconds === null ? 1 : 0.85 + 0.15 * Math.sin(seconds * 5);
      ctx.shadowBlur = 18;
      ctx.shadowColor = SLIT_HOT;
    }
    ctx.fillStyle = look.hot ? SLIT_HOT : SLIT_COLD;
    ctx.fillRect(312, -7, 104, 14);
    for (const x of FINS) for (const side of [-1, 1]) ctx.fillRect(x - 1.5, side > 0 ? 50 : -72, 3, 22);
    ctx.restore();
  },
  // Homes, and a pair of lights at each gate.
  ring(ctx) {
    ctx.fillStyle = WINDOW;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate(side * (0.115 + i * 0.052));
        for (const r of [453, 469]) ctx.fillRect(r - 3, -5, 6, 10);
        ctx.restore();
      }
    }
    ctx.fillStyle = GATE;
    for (const side of [-1, 1]) {
      for (const r of [RING.inner + 8, RING.outer - 8]) {
        ctx.save();
        ctx.rotate(side * (RING.half - 0.014));
        square(ctx, r, 0, 7);
        ctx.restore();
      }
    }
  },
};

/** What a stage adds round a station, in the station's frame. Drawn under its frame. */
export function drawStage(ctx: CanvasRenderingContext2D, look: StageLook, palette: ShapePalette): void {
  const light = artLightNow();
  const seconds = artTimeNow();
  for (const { part, from, ways } of PARTS) {
    if (look.stage < from) continue;
    for (const way of ways) {
      ctx.save();
      ctx.rotate(way);
      for (const points of SOLIDS[part]) drawSolid(ctx, points, palette, light === null ? null : light - way);
      DETAILS[part](ctx, look, seconds);
      ctx.restore();
    }
  }
}

/** A stage's outlines in the station's frame, for the tests: what it fills and what it leaves open. */
export function stageOutlines(stage: number): { part: StagePart; points: Point[] }[] {
  return PARTS.filter(({ from }) => stage >= from).flatMap(({ part, ways }) =>
    ways.flatMap((way) => SOLIDS[part].map((points) => ({ part, points: points.map(([x, y]): Point => [x * Math.cos(way) - y * Math.sin(way), x * Math.sin(way) + y * Math.cos(way)]) }))),
  );
}
