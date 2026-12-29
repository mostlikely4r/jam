/**
 * The new look part way (`docs/first-colour-plan.md`, slice 2): at strength 0 everything draws as with
 * no light at all, and at 1 as fully lit; and the sky without a graphics card. And the moment it comes in
 * (slice 3): leaving home, and the fade.
 */
import { describe, expect, it } from "vitest";
import { HULL_EDGE, HULL_SHAPES, shipFileNow, useShipFile, type ArtShape } from "./fitting";
import { homeSim } from "./home";
import { faceTone, lightTone, litTone, rockFaceLight, rockFaces } from "./litLook";
import { FULL, LookFade, PLAIN } from "./look";
import { RockMesh } from "./rockLayer";
import { roundTrip } from "./save";
import { drawHull, setArtLight } from "./shipArt";
import type { Sim } from "./sim";
import { SKIES } from "./skies";
import { Sky, skySize, type SkyView } from "./sky";
import { DEFAULTS } from "./tuning";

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
  const view: SkyView = { x: 0, y: 0, light: 0, brightness: 0.5, colors: SKIES.fig.colors };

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
    expect(calls).toContain(`stop 0 rgb(${SKIES.fig.colors[0].map((part) => Math.round(part / 2)).join(",")})`);
    expect(calls).toContain("fillRect(0,0,800,600)");
    expect(ctx.globalAlpha).toBe(1);
  });

  it("keeps the small picture the screen's shape", () => {
    expect(skySize(1920, 1080)).toEqual({ width: 480, height: 270 });
    expect(skySize(4000, 300)).toEqual({ width: 480, height: 120 });
  });
});

describe("leaving home", () => {
  /** The ship at rest `distance` from the first field's middle, away from the station, for one tick. */
  const standAt = (sim: Sim, distance: number) => {
    const { field, station } = sim;
    const away = Math.atan2(field.y - station.y, field.x - station.x);
    const x = field.x + Math.cos(away) * distance;
    const y = field.y + Math.sin(away) * distance;
    Object.assign(sim.ship, { x, y, px: x, py: y, vx: 0, vy: 0 });
    sim.step();
  };
  /** One and a half times as far out as the station, the further of the two in this home. */
  const line = (sim: Sim) => 1.5 * Math.hypot(sim.station.x - sim.field.x, sim.station.y - sim.field.y);
  const quiet = () => homeSim(3, { ...DEFAULTS, pirates: 0, chatter: false });
  /** Only the part of a tick that notes where the ship is, for a world the rest of it can't run. */
  const notice = (sim: Sim) => (sim as unknown as { discover(): void }).discover();

  it("is noticed just past the line, not just inside it or at the station", () => {
    const sim = quiet();
    expect(line(sim)).toBeGreaterThan(1.5 * sim.field.reach);
    sim.step();
    expect(sim.discovered.has("look:left")).toBe(false);
    Object.assign(sim.ship, { x: sim.station.x, y: sim.station.y });
    sim.step();
    expect(sim.discovered.has("look:left")).toBe(false);
    standAt(sim, line(sim) - 20);
    expect(sim.discovered.has("look:left")).toBe(false);
    standAt(sim, line(sim) + 20);
    expect(sim.discovered.has("look:left")).toBe(true);
    expect(sim.discovered.has("look:seen")).toBe(false);
  });

  it("goes by the field alone in a world with no stations, and is nothing with no field", () => {
    const sim = quiet();
    const { reach } = sim.field;
    sim.bases = [];
    expect(sim.homeLine()).toBe(1.5 * reach);
    // Nor does a station with nowhere to dock count.
    const shut = quiet();
    shut.bases[0].body.parts = [];
    expect(shut.docks).toEqual([]);
    expect(shut.homeLine()).toBe(1.5 * shut.field.reach);
    const empty = quiet();
    empty.extraFields = [];
    empty.ship.x += 1e6;
    notice(empty);
    expect(empty.discovered.has("look:left")).toBe(false);
  });

  it("doesn't count while the ship is lost", () => {
    const sim = quiet();
    sim.down = { stage: "choosing" } as Sim["down"];
    const { ship, field } = sim;
    ship.x = field.x + 2 * line(sim);
    notice(sim);
    expect(sim.discovered.has("look:left")).toBe(false);
    sim.down = null;
    notice(sim);
    expect(sim.discovered.has("look:left")).toBe(true);
  });

  it("can be put back, or played again, by the dev buttons", () => {
    const sim = quiet();
    sim.discovered.add("look:left").add("look:seen");
    sim.devLook("left");
    expect([...sim.discovered].filter((key) => key.startsWith("look:"))).toEqual(["look:left"]);
    sim.devLook("plain");
    expect([...sim.discovered].filter((key) => key.startsWith("look:"))).toEqual([]);
  });
});

describe("the fade", () => {
  const game = (...keys: string[]) => ({ discovered: new Set(keys) });

  it("stays plain until home is left, however long it is watched", () => {
    const fade = new LookFade();
    const sim = game();
    fade.reset(sim);
    fade.update(sim, 60, true);
    expect(fade.look).toEqual(PLAIN);
    expect(sim.discovered.size).toBe(0);
  });

  it("brings the ship, then the world, then the sky, and stays", () => {
    const fade = new LookFade();
    const sim = game("look:left");
    fade.reset(sim);
    expect(fade.look).toEqual(PLAIN);
    fade.update(sim, 2, true);
    expect(fade.look).toEqual({ own: 0.5, world: 0, sky: 0 });
    fade.update(sim, 2, true);
    expect(fade.look.own).toBe(1);
    expect(fade.look.world).toBeCloseTo(0.0554, 3);
    expect(fade.look.sky).toBe(0);
    fade.update(sim, 6, true);
    expect(fade.look.world).toBe(1);
    expect(fade.look.sky).toBeCloseTo(0.1983, 3);
    expect(sim.discovered.has("look:seen")).toBe(false);
    fade.update(sim, 10, true);
    expect(fade.look).toEqual(FULL);
    expect(sim.discovered.has("look:seen")).toBe(true);
    fade.update(sim, 10, true);
    expect(fade.look).toEqual(FULL);
  });

  it("holds while nobody watches, and goes on from there", () => {
    const fade = new LookFade();
    const sim = game("look:left");
    fade.reset(sim);
    fade.update(sim, 30, false);
    expect(fade.look).toEqual(PLAIN);
    fade.update(sim, 2, true);
    fade.update(sim, 30, false);
    expect(fade.look.own).toBe(0.5);
    fade.update(sim, 2, true);
    expect(fade.look.own).toBe(1);
  });

  it("starts again from a save taken half way, and is over in one taken after", () => {
    const sim = homeSim(3, { ...DEFAULTS, chatter: false });
    sim.discovered.add("look:left");
    const fade = new LookFade();
    fade.reset(sim);
    fade.update(sim, 10, true);
    const into = homeSim(4, { ...DEFAULTS, chatter: false });
    roundTrip(sim, into);
    const loaded = new LookFade();
    loaded.reset(into);
    expect(loaded.look).toEqual(PLAIN);
    loaded.update(into, 2, true);
    expect(loaded.look.own).toBe(0.5);

    fade.update(sim, 10, true);
    roundTrip(sim, into);
    loaded.reset(into);
    expect(loaded.look).toEqual(FULL);
  });
});
