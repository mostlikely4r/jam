/**
 * What a station's parts show outside (`docs/working-look-plan.md`, steps 5 and 6): a piece for each
 * part it has and none for one it hasn't, the one state each shows, the light on them, and the dev
 * slider that only changes the drawing. On a small station frame the test makes itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Factory } from "./factories";
import { copyHull, hullMounts, shipFileNow, useShipFile, type Mount, type ShipFile } from "./fitting";
import { resolveParts, type FramePartKind, type PartOverrides } from "./frameParts";
import { homeSim } from "./home";
import { saveGame } from "./save";
import { setArtLight, setArtTime } from "./shipArt";
import { drawFrame, drawStationArt, standingPalette } from "./stationArt";
import { arrivingPiece, drawPiece, PIECE_KINDS, shownPieces, stationPieces, type PieceKind, type PieceLook, type PieceState } from "./stationPieces";
import { DEFAULTS } from "./tuning";

type Point = [number, number];
const FRAME = "testStation";

const mount = (id: string, kind: FramePartKind, outside?: Mount["outside"], framePart = true): Mount => ({
  id,
  name: id,
  types: [kind],
  x: 0,
  y: 0,
  angle: 0,
  scale: 1,
  ...(framePart ? { framePart: kind } : {}),
  ...(outside ? { outside } : {}),
});

const SQUARE: Point[] = [[-10, -10], [10, -10], [10, 10], [-10, 10]];

function testFile(): ShipFile {
  return {
    mountTypes: ["shop", "storage", "factory", "refinery"],
    hulls: {
      [FRAME]: {
        edge: SQUARE,
        shapes: [
          { kind: "rect", role: "body", x: 0, y: 0, w: 20, h: 20 },
          { kind: "rect", role: "rim", x: 0, y: 0, w: 20, h: 20, width: 3 },
        ],
        mounts: [
          mount("shop", "shop", { x: -10, y: -5, angle: 180, scale: 1 }),
          mount("storage", "storage", { x: -5, y: 10, angle: 90, scale: 1 }),
          mount("one", "factory", { x: 5, y: 10, angle: 90, scale: 2 }),
          mount("two", "factory", undefined, false),
          mount("refinery", "refinery", { x: -10, y: 0, angle: 180, scale: 1 }),
        ],
      },
    },
    hullInfo: { [FRAME]: { programs: [], loadouts: [], usedBy: ["station"] } },
  } as ShipFile;
}

const factory = (id: string, working: boolean): Pick<Factory, "mount" | "state"> => ({ mount: id, state: working ? { is: "working", makes: "steel" } : { is: "idle" } });
const REST: PieceState = { fuel: 0.5, refining: false, factories: [] };
const pieces = (state: Partial<PieceState> = {}, overrides: PartOverrides = {}): PieceLook[] => stationPieces(FRAME, resolveParts(FRAME, overrides), { ...REST, ...state });
const kinds = (list: PieceLook[]): PieceKind[] => list.map((each) => each.kind);

/** A canvas that keeps its fills: the colour, the path's points as given, and whether it was clipped. */
function recorder() {
  const fills: { style: string; points: Point[]; clipped: boolean }[] = [];
  const calls: string[] = [];
  let points: Point[] = [];
  let state: Record<string, unknown> = { globalAlpha: 1, clipped: false };
  const stack: Record<string, unknown>[] = [];
  const fill = (path: Point[]) => fills.push({ style: String(state.fillStyle), points: path, clipped: state.clipped === true });
  const methods: Record<string, (...args: number[]) => void> = {
    save: () => void stack.push({ ...state }),
    restore: () => void (state = stack.pop() ?? state),
    beginPath: () => void (points = []),
    moveTo: (x, y) => void points.push([x, y]),
    lineTo: (x, y) => void points.push([x, y]),
    clip: () => void (state.clipped = true),
    fill: () => void fill([...points]),
    fillRect: (x, y, w, h) => void fill([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]),
  };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name: string) => {
      if (name === "getTransform") return undefined;
      if (name in state) return state[name];
      return (...args: number[]) => {
        calls.push(`${name}(${args.join()})`);
        methods[name]?.(...args);
      };
    },
    set: (_target, name: string, value) => {
      state[name] = value;
      calls.push(`${name}=${String(value)}`);
      return true;
    },
  });
  return { ctx, fills, calls };
}

/** One piece as drawn: every call it makes. */
function drawn(look: PieceLook, seconds: number | null = 0): string[] {
  const { ctx, calls } = recorder();
  setArtTime(seconds);
  drawPiece(ctx, look, standingPalette());
  setArtTime(null);
  return calls;
}

const brightness = (style: string): number => (/rgb\((\d+),(\d+),(\d+)\)/.exec(style) ?? []).slice(1).reduce((sum, each) => sum + Number(each), 0);
const middle = (points: Point[]): Point => [points.reduce((s, [x]) => s + x, 0) / points.length, points.reduce((s, [, y]) => s + y, 0) / points.length];

const shipped = shipFileNow();
beforeEach(() => useShipFile(testFile()));
afterEach(() => {
  useShipFile(shipped);
  setArtLight(null);
  setArtTime(null);
  vi.unstubAllGlobals();
});

describe("a station's pieces outside", () => {
  it("shows one for each part it has, and none for a part it hasn't", () => {
    expect(kinds(pieces())).toEqual([...PIECE_KINDS]);
    expect(kinds(pieces({}, { refinery: null }))).toEqual(["shop", "storage", "factory"]);
    expect(kinds(pieces({}, { shop: null, storage: null, one: null, refinery: null }))).toEqual([]);
  });

  it("sits where its mount says, and not at all on a mount that says nowhere", () => {
    const block = pieces().find((each) => each.kind === "factory")!;
    expect(block).toMatchObject({ x: 60, y: 120, scale: 2, shown: 1 });
    expect(block.angle).toBeCloseTo(Math.PI / 2, 9);
    delete hullMounts(FRAME).find((each) => each.id === "shop")!.outside;
    expect(kinds(pieces())).not.toContain("shop");
  });

  it("glows at the refinery only while it's refining", () => {
    const at = (refining: boolean) => pieces({ refining }).find((each) => each.kind === "refinery")!;
    expect(at(false).hot).toBe(false);
    expect(at(true).hot).toBe(true);
    const glows = (look: PieceLook) => drawn(look).some((call) => call.startsWith("shadowBlur="));
    expect(glows(at(false))).toBe(false);
    expect(glows(at(true))).toBe(true);
  });

  it("shows the fuel's level in its tanks, and no tanks with fuel off", () => {
    expect(kinds(pieces({ fuel: null }))).not.toContain("storage");
    const level = (fuel: number) => {
      const { ctx, fills } = recorder();
      drawPiece(ctx, pieces({ fuel }).find((each) => each.kind === "storage")!, standingPalette());
      return fills.filter((each) => each.style === "#ffb03a").map(({ points }) => points[1][0] - points[0][0]);
    };
    expect(level(0)).toEqual([]);
    const [half, other] = level(0.5);
    expect(other).toBe(half);
    expect(level(1)[0]).toBeCloseTo(half * 2, 9);
  });

  it("has a row of lamps for each factory part, and runs one only along a row at work", () => {
    const two: PartOverrides = { two: { part: "factory" } };
    const look = (one: boolean, second: boolean) => pieces({ factories: [factory("one", one), factory("two", second)] }, two).find((each) => each.kind === "factory")!;
    expect(look(true, false).rows).toEqual([true, false]);
    const idle = drawn(look(false, false), 0);
    expect(drawn(look(false, false), 0.5)).toEqual(idle);
    // Still art lights none either.
    expect(drawn(look(true, true), null)).toEqual(idle);
    const early = drawn(look(true, false), 0);
    expect(early).not.toEqual(idle);
    expect(drawn(look(true, false), 0.5)).not.toEqual(early);
  });

  it("gives factories a block each at places of their own, and one to share at the same place", () => {
    const both: PartOverrides = { two: { part: "factory" } };
    const state = { factories: [factory("one", false), factory("two", true)] };
    const second = hullMounts(FRAME).find((each) => each.id === "two")!;
    second.outside = { x: 5, y: 10, angle: 90, scale: 2 };
    expect(pieces(state, both).filter((each) => each.kind === "factory").map((each) => each.rows)).toEqual([[false, true]]);
    second.outside = { x: -10, y: 5, angle: 180, scale: 1 };
    const blocks = pieces(state, both).filter((each) => each.kind === "factory");
    expect(blocks.map((each) => [each.x, each.y, each.rows])).toEqual([[60, 120, [false]], [-120, 60, [true]]]);
  });

  it("shows one being built as an outline with its share, unless a block already stands there or it has no place", () => {
    const second = hullMounts(FRAME).find((each) => each.id === "two")!;
    const arriving = (share: number) => arrivingPiece(FRAME, resolveParts(FRAME), { mount: "two", kind: "factory", share });
    expect(arriving(0.5)).toBeNull();
    second.outside = { x: -10, y: 5, angle: 180, scale: 1 };
    expect(arriving(0.5)).toMatchObject({ kind: "factory", x: -120, y: 60, shown: 0.5 });
    // Its outline shows from the start, and it isn't whole before it is.
    expect(arriving(0)!.shown).toBe(0.02);
    expect(arriving(1)!.shown).toBeLessThan(1);
    expect(drawn(arriving(0.5)!)).toContain("setLineDash(7,6)");
    expect(arrivingPiece(FRAME, resolveParts(FRAME), null)).toBeNull();
    second.outside = { x: 5, y: 10, angle: 90, scale: 2 };
    expect(arriving(0.5)).toBeNull();
  });

  it("takes the place of the tank gauge, which stays for a frame with no place for tanks", () => {
    const bare = { frame: FRAME, zone: null, ore: 0, parts: 0, half: 120 };
    const draw = (look: Parameters<typeof drawStationArt>[1]) => {
      const { ctx, fills } = recorder();
      drawStationArt(ctx, look);
      return fills.length;
    };
    expect(draw({ ...bare, tank: 1 })).toBe(draw({ ...bare, tank: null }) + 1);
    expect(draw({ ...bare, tank: null, pieces: pieces() })).toBeGreaterThan(draw({ ...bare, tank: 1 }));
  });
});

describe("where a piece sits, kept with the hull", () => {
  it("survives reading, the designer's save and Copy hull", () => {
    const place = { x: -10, y: -5, angle: 180, scale: 1 };
    const saved = (model: string) => shipFileNow().hulls[model].mounts.find((each) => each.id === "shop")!.outside;
    expect(saved(FRAME)).toEqual(place);
    useShipFile(shipFileNow());
    expect(saved(FRAME)).toEqual(place);
    copyHull(FRAME, "testCopy");
    expect(saved("testCopy")).toEqual(place);
    expect("outside" in shipFileNow().hulls[FRAME].mounts.find((each) => each.id === "two")!).toBe(false);
  });

  it("fills in a turn and a size, and drops a place that isn't one", () => {
    const read = (outside: unknown) => {
      const file = testFile();
      (file.hulls[FRAME].mounts[0] as unknown as Record<string, unknown>).outside = outside;
      useShipFile(file);
      return hullMounts(FRAME)[0].outside;
    };
    expect(read({ x: 1, y: 2 })).toEqual({ x: 1, y: 2, angle: 0, scale: 1 });
    for (const bad of [null, 5, {}, { x: 1 }, { x: "1", y: 2 }, { x: 1, y: 2, scale: 0 }]) expect(read(bad)).toBeUndefined();
  });
});

describe("a station in the light", () => {
  /** The bright side of what's drawn: the clipped bands furthest to +x and -x. */
  const sides = (light: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const { ctx, fills } = recorder();
    setArtLight(light);
    draw(ctx);
    setArtLight(null);
    const bands = fills.filter((each) => each.clipped).sort((a, b) => middle(a.points)[0] - middle(b.points)[0]);
    return { left: brightness(bands[0].style), right: brightness(bands[bands.length - 1].style) };
  };

  it("lights the frame's edge that faces the star, and draws flat again without one", () => {
    const frame = (ctx: CanvasRenderingContext2D) => drawFrame(ctx, FRAME);
    const before = recorder();
    frame(before.ctx);
    const east = sides(0, frame);
    expect(east.right).toBeGreaterThan(east.left);
    const west = sides(Math.PI, frame);
    expect(west.left).toBeGreaterThan(west.right);
    const after = recorder();
    frame(after.ctx);
    expect(after.calls).toEqual(before.calls);
    expect(before.calls).not.toContain("clip()");
  });

  it("lights a piece from the same side, whichever way the piece points", () => {
    const shop = pieces().find((each) => each.kind === "shop")!;
    // It points out along -x, so its own +x side is the one away from a light at +x.
    const piece = sides(0, (ctx) => drawPiece(ctx, shop, standingPalette()));
    expect(piece.left).toBeGreaterThan(piece.right);
  });
});

describe("the dev slider that shows a station grow", () => {
  it("goes from the bare frame to everything, a piece at a time, in the order it grows", () => {
    const all = pieces();
    expect(shownPieces(all, 0)).toEqual([]);
    expect(shownPieces(all, 1)).toEqual(all);
    const some = shownPieces(all, 0.375);
    expect(kinds(some)).toEqual(["shop", "storage"]);
    expect(some.map((each) => each.shown)).toEqual([1, 0.5]);
    // The one arriving is a dashed outline, the one that's there isn't.
    expect(some.map((each) => drawn(each).includes("setLineDash(7,6)"))).toEqual([false, true]);
    // A station without a part goes over what it has.
    expect(shownPieces(pieces({}, { shop: null, refinery: null }), 0.5).map((each) => [each.kind, each.shown])).toEqual([["storage", 1]]);
  });

  it("changes nothing in a saved game", async () => {
    useShipFile(shipped);
    const { ctx } = recorder();
    const canvas = { getContext: () => ctx, clientWidth: 800, clientHeight: 600, width: 0, height: 0 } as unknown as HTMLCanvasElement;
    vi.stubGlobal("window", { devicePixelRatio: 1, addEventListener: () => undefined });
    vi.stubGlobal("document", { body: { classList: { contains: () => false } } });
    // Loaded once there is a window: the tooltip listens on it.
    const { Renderer } = await import("./render");
    let file = "";
    vi.stubGlobal("localStorage", { setItem: (_key: string, value: string) => void (file = value) });
    const sim = homeSim(5, { ...DEFAULTS, trafficRacers: 0, trafficFloaters: 0, pirates: 0, haulers: false, realFlames: false });
    const renderer = new Renderer(canvas);
    renderer.draw(sim, 1, 0);
    const saved = (): unknown => {
      expect(saveGame(sim, "manual")).toBe(true);
      return (JSON.parse(file) as { data: unknown }).data;
    };
    const before = saved();
    renderer.stationShown = 0.4;
    renderer.draw(sim, 1, 0);
    expect(saved()).toEqual(before);
  });
});
