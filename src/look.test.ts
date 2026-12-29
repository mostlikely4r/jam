/**
 * The new look part way (`docs/first-colour-plan.md`, slice 2): at strength 0 everything draws as with
 * no light at all, and at 1 as fully lit; and the sky without a graphics card.
 */
import { describe, expect, it } from "vitest";
import { HULL_EDGE, HULL_SHAPES, shipFileNow, useShipFile, type ArtShape } from "./fitting";
import { faceTone, lightTone, litTone, rockFaceLight, rockFaces } from "./litLook";
import { RockMesh } from "./rockLayer";
import { drawHull, setArtLight } from "./shipArt";
import { BLACKCURRANT, Sky, skySize, type SkyView } from "./sky";

type Color = [number, number, number];
const GREY: Color = [90, 96, 109];
const SHAPE = [1, 0.9, 1.05, 0.88, 1, 0.95, 1.1, 0.9];

/** A canvas context that remembers every call and every value set. */
function recorder(): { ctx: CanvasRenderingContext2D; calls: string[] } {
  const calls: string[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const kept: Record<string, unknown>[] = [];
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name: string) => {
      if (name in state) return state[name];
      if (name === "getTransform") return undefined;
      return (...args: unknown[]) => {
        calls.push(`${name}(${args.map(String).join(",")})`);
        if (name === "save") kept.push({ ...state });
        if (name === "restore") Object.assign(state, kept.pop());
        if (name === "createLinearGradient") return { addColorStop: (at: number, colour: string) => calls.push(`stop ${at} ${colour}`), toString: () => "gradient" };
        return undefined;
      };
    },
    set: (_target, name: string, value) => {
      state[name] = value;
      calls.push(`${name}=${String(value)}`);
      return true;
    },
  });
  return { ctx, calls };
}

describe("light part way", () => {
  it("takes a colour from its own to its lit one", () => {
    expect(litTone(GREY, 0.9, 0)).toEqual(GREY);
    expect(litTone(GREY, 0.9, 1)).toEqual(lightTone(GREY, 0.9));
    const half = litTone(GREY, 0.9, 0.5);
    half.forEach((part, i) => {
      expect(part).toBeGreaterThan(GREY[i]);
      expect(part).toBeLessThan(lightTone(GREY, 0.9)[i]);
    });
  });

  it("leaves a rock its plain grey at 0, and lights it fully at 1", () => {
    const rock = { x: 0, y: 0, angle: 0.3, radius: 20, shape: SHAPE, grey: GREY };
    const mesh = new RockMesh();
    const colours = () => Array.from({ length: mesh.corners }, (_, i) => [...mesh.colours.subarray(i * 12 + 8, i * 12 + 11)].join());
    mesh.fill([rock], 1, 0);
    expect(new Set(colours())).toEqual(new Set([GREY.join()]));
    mesh.fill([rock], 1);
    const full = new Set(colours());
    expect(full).toEqual(new Set(rockFaces(SHAPE).map((face) => lightTone(GREY, rockFaceLight(face, 1 - 0.3)).join())));
    expect(faceTone(GREY, rockFaces(SHAPE)[0], 1, 0)).toEqual(GREY);
  });

  /** Draws a square hull with a painted shadow and a window, with the light at `strength`. */
  const hull = (strength: number | null): string[] => {
    const was = shipFileNow();
    const shapes: ArtShape[] = [
      { kind: "rect", role: "shade", x: 0, y: 0.3, w: 0.6, h: 0.3 },
      { kind: "circle", role: "glass", x: 0.2, y: 0, r: 0.2 },
    ];
    try {
      HULL_EDGE.racer.splice(0, HULL_EDGE.racer.length, [1, -1], [1, 1], [-1, 1], [-1, -1]);
      HULL_SHAPES.racer.splice(0, HULL_SHAPES.racer.length, ...shapes);
      if (strength !== null) setArtLight(0.5, strength);
      const { ctx, calls } = recorder();
      drawHull(ctx, "racer", [120, 130, 150]);
      return calls;
    } finally {
      useShipFile(was);
      setArtLight(null);
    }
  };

  it("draws a hull flat at 0, as before at 1, and with its painted shadow fading between", () => {
    expect(hull(0)).toEqual(hull(null));
    const lit = hull(1);
    expect(lit.some((call) => call.startsWith("rect("))).toBe(false);
    const part = hull(0.25);
    expect(part.some((call) => call.startsWith("rect("))).toBe(true);
    expect(part).toContain("globalAlpha=0.75");
    // The next hull starts clean.
    expect(hull(null)).toEqual(hull(0));
  });
});

describe("the sky without a graphics card", () => {
  const view: SkyView = { x: 0, y: 0, light: 0, brightness: 0.5 };

  it("draws nothing at strength 0", () => {
    const { ctx, calls } = recorder();
    new Sky().draw(ctx, 800, 600, view, 0, 1);
    expect(calls).toEqual([]);
  });

  it("lays down a gradient of its colours, dimmed, darkest away from the light", () => {
    const { ctx, calls } = recorder();
    new Sky().draw(ctx, 800, 600, view, 0.4, 1);
    expect(calls).toContain("globalAlpha=0.4");
    // The light is at +x: the gradient runs from the left edge to the right.
    expect(calls).toContain("createLinearGradient(0,300,800,300)");
    expect(calls).toContain(`stop 0 rgb(${BLACKCURRANT[0].map((part) => Math.round(part / 2)).join(",")})`);
    expect(calls).toContain("fillRect(0,0,800,600)");
    expect(ctx.globalAlpha).toBe(1);
  });

  it("keeps the small picture the screen's shape", () => {
    expect(skySize(1920, 1080)).toEqual({ width: 480, height: 270 });
    expect(skySize(4000, 300)).toEqual({ width: 480, height: 120 });
  });
});
