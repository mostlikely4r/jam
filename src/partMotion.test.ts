/**
 * Two parts that show they work (`docs/working-look-plan.md`, step 4): a gun kicks back when it
 * fires and a thruster's nozzle warms with its own throttle. Tested on a small hull built here.
 */
import { afterEach, describe, expect, it } from "vitest";
import { WARM_COOL, WarmMemory, quietState } from "./artState";
import { brokenAt, shipFileNow, useShipFile, type ShipFile } from "./fitting";
import { PARTS, type PartId, type ShipModel } from "./parts";
import { GUN_KICK_SECONDS, drawTurret, drawVectorShip, gunKick, setArtState, setArtTime } from "./shipArt";

const thruster = PARTS.find((part) => part.kind === "thruster")!.id;
const gun = PARTS.find((part) => part.kind === "gun")!.id;
const TEST_HULL = "testParts" as ShipModel;
const shipped = shipFileNow();

/** A small ship file with one hull carrying a main thruster and a gun. */
function testHull(): ShipFile {
  return {
    mountTypes: ["test"],
    hulls: {
      [TEST_HULL]: {
        edge: [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ],
        shapes: [],
        mounts: [
          { id: "main", name: "Main", types: ["test"], x: 0, y: 0, angle: 0, scale: 1, role: "thrusterMain" },
          { id: "gun", name: "Gun", types: ["test"], x: 1, y: 0, angle: 0, scale: 1 },
        ],
      },
    },
  };
}

interface Recorded {
  ctx: CanvasRenderingContext2D;
  fills: string[];
  translates: [number, number][];
}

function recorder(): Recorded {
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const fills: string[] = [];
  const translates: [number, number][] = [];
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name: string) => {
      if (name in state) return state[name];
      if (name === "createLinearGradient" || name === "createRadialGradient") return () => ({ addColorStop() {} });
      return (...args: unknown[]) => {
        if (name === "translate") translates.push([args[0] as number, args[1] as number]);
        if (name === "fill") fills.push(String(state.fillStyle));
      };
    },
    set: (_target, name: string, value: unknown) => {
      state[name] = value;
      return true;
    },
  });
  return { ctx, fills, translates };
}

const fitWith = (overrides: Partial<Record<"main" | "gun", { part: PartId; wear: number }>> = {}) => ({
  model: TEST_HULL,
  fit: {
    main: { part: thruster, wear: 0, ...overrides.main },
    gun: { part: gun, wear: 0, ...overrides.gun },
  },
});

const thrusting = (warm?: WarmMemory) => ({ ...quietState(), thrust: { thrusterMain: 1 }, ...(warm ? { warm } : {}) });

describe("a gun that kicks back", () => {
  afterEach(() => {
    setArtTime(null);
    setArtState(null);
    useShipFile(shipped);
  });

  it("kicks at the shot and is back in place 0.15 s after, with still art resting", () => {
    useShipFile(testHull());
    setArtTime(1.7);
    expect(gunKick(0)).toBeGreaterThan(0);
    expect(gunKick(GUN_KICK_SECONDS / 2)).toBeCloseTo(gunKick(0) / 2, 6);
    expect(gunKick(GUN_KICK_SECONDS)).toBe(0);

    const translates = (ago: number | undefined, time: number | null) => {
      setArtTime(time);
      setArtState(ago === undefined ? null : { ...quietState(), shotAgo: { gun: ago } });
      const canvas = recorder();
      drawVectorShip(canvas.ctx, fitWith(), [120, 150, 190]);
      return canvas.translates;
    };
    const quiet = translates(undefined, 1.7);
    const fired = translates(0, 1.7);
    expect(fired.length).toBeGreaterThan(quiet.length);
    expect(fired.some(([x, y]) => x < 0 && Math.abs(y) < 1e-9)).toBe(true);
    expect(translates(GUN_KICK_SECONDS, 1.7)).toEqual(quiet);
    expect(translates(0, null)).toEqual(quiet);
  });

  it("kicks a turret's gun along its own aim", () => {
    setArtTime(1.7);
    const translate = (ago: number | undefined) => {
      setArtState(ago === undefined ? null : { ...quietState(), shotAgo: { turretGun: ago } });
      const canvas = recorder();
      drawTurret(canvas.ctx, { x: 0, y: 0, angle: Math.PI / 2, scale: 1, gun: { part: gun, wear: 0 }, gunMount: "turretGun" });
      return canvas.translates;
    };
    const quiet = translate(undefined);
    const fired = translate(0);
    expect(fired.length).toBeGreaterThan(quiet.length);
    expect(fired.some(([x]) => x < 0)).toBe(true);
    expect(translate(GUN_KICK_SECONDS)).toEqual(quiet);
  });
});

describe("a thruster nozzle that warms", () => {
  afterEach(() => {
    setArtTime(null);
    setArtState(null);
    useShipFile(shipped);
  });

  it("warms with its own throttle and cools over about a second after", () => {
    const memory = new WarmMemory();
    expect(memory.level("a", 1, 0)).toBe(1);
    expect(memory.level("a", 0, WARM_COOL / 2)).toBeCloseTo(0.5, 6);
    expect(memory.level("a", 0, WARM_COOL)).toBe(0);
    // Each mount keeps its own, and a rising throttle warms at once.
    expect(memory.level("b", 0.4, 0)).toBe(0.4);
    expect(memory.level("b", 0.9, 0.1)).toBe(0.9);
  });

  it("shows the glow inside the nozzle only while working, and not in still art", () => {
    useShipFile(testHull());
    const fills = (wear: number, time: number | null, warm?: WarmMemory) => {
      setArtTime(time);
      setArtState(thrusting(warm));
      const canvas = recorder();
      drawVectorShip(canvas.ctx, fitWith({ main: { part: thruster, wear } }), [120, 150, 190]);
      return canvas.fills;
    };
    const warmGlow = fills(0, 1.7, new WarmMemory());
    expect(warmGlow.some((style) => style.includes("255,88,36"))).toBe(true);
    // Still art draws neither.
    expect(fills(0, null, new WarmMemory()).some((style) => style.includes("255,88,36"))).toBe(false);
    // A broken thruster shows no warmth.
    expect(fills(brokenAt(thruster), 1.7, new WarmMemory()).some((style) => style.includes("255,88,36"))).toBe(false);
  });
});

