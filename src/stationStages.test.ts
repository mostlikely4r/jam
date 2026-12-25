/**
 * The home station's stages (Q-150, `src/stationStages.ts`): each keeps the one before and is bigger,
 * the ways in and out stay open, and what they show follows the station's state and the light.
 */
import { afterEach, describe, expect, it } from "vitest";
import { setArtLight, setArtTime } from "./shipArt";
import { standingPalette } from "./stationArt";
import { SLIT_HOT, type Point } from "./stationPieces";
import { armBerth, drawStage, LAST_STAGE, stageOutlines, STATION_STAGES, type StageLook } from "./stationStages";

/** Every call and setting a drawing makes, and how deep its saves are at the end. */
function drawn(look: Partial<StageLook>): { calls: string[]; depth: number } {
  const calls: string[] = [];
  let depth = 0;
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name: string) => {
      if (name === "getTransform") return undefined;
      if (name in state) return state[name];
      return (...args: number[]) => {
        if (name === "save") depth++;
        if (name === "restore") depth--;
        calls.push(`${name}(${args.join()})`);
      };
    },
    set: (_target, name: string, value) => {
      state[name] = value;
      calls.push(`${name}=${String(value)}`);
      return true;
    },
  });
  drawStage(ctx, { stage: LAST_STAGE, fuel: 0.5, hot: false, ...look }, standingPalette());
  return { calls, depth };
}

const corners = (stage: number): Point[] => stageOutlines(stage).flatMap(({ points }) => points);
const reach = (stage: number): number => Math.max(0, ...corners(stage).map(([x, y]) => Math.hypot(x, y)));
const span = (stage: number): number => {
  const xs = corners(stage).map(([x]) => x);
  return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
};

afterEach(() => {
  setArtLight(null);
  setArtTime(null);
});

describe("the home station's stages", () => {
  it("add nothing to today's station, then keep every stage before and grow", () => {
    expect(drawn({ stage: 0 }).calls).toEqual([]);
    for (let stage = 1; stage < STATION_STAGES.length; stage++) {
      expect(stageOutlines(stage).slice(0, stageOutlines(stage - 1).length)).toEqual(stageOutlines(stage - 1));
      expect(span(stage)).toBeGreaterThan(span(stage - 1));
    }
  });

  it("leave a gate a hauler fits through on every side, and the corner for blocks open", () => {
    for (const [x, y] of corners(LAST_STAGE)) {
      // Past where the parts start, nothing comes near the middle of a side.
      if (Math.hypot(x, y) > 250) expect(Math.min(Math.abs(x), Math.abs(y))).toBeGreaterThan(130);
      expect(x > 150 && y > 150).toBe(false);
    }
  });

  it("hold the ship at the arm's end clear of the arm, side on to it", () => {
    const berth = armBerth(40);
    expect(Math.hypot(berth.x, berth.y) - 40).toBeCloseTo(reach(1), -1);
    expect(Math.cos(berth.angle) * berth.x + Math.sin(berth.angle) * berth.y).toBeCloseTo(0, 6);
  });

  it("show the furnace hot only while it works, and the fuel by its level", () => {
    expect(drawn({ hot: false }).calls).not.toContain(`fillStyle=${SLIT_HOT}`);
    expect(drawn({ hot: true }).calls).toContain(`fillStyle=${SLIT_HOT}`);
    expect(drawn({ fuel: 0.2 }).calls).not.toEqual(drawn({ fuel: 0.8 }).calls);
  });

  it("take the light when there is one, move the cargo with time, and leave the canvas as it was", () => {
    const flat = drawn({});
    expect(flat.depth).toBe(0);
    setArtLight(0);
    const lit = drawn({});
    expect(lit.depth).toBe(0);
    expect(lit.calls).not.toEqual(flat.calls);
    setArtLight(Math.PI);
    expect(drawn({}).calls).not.toEqual(lit.calls);
    setArtLight(null);
    setArtTime(1);
    expect(drawn({ stage: 1 }).calls).not.toEqual((setArtTime(1.5), drawn({ stage: 1 }).calls));
  });
});
