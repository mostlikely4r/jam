/**
 * The home station's stages (Q-150, `src/stationStages.ts`): each keeps the one before and is bigger,
 * its rooms join up, lie under its roofs and lead out, and what it shows follows its state and the light.
 */
import { afterEach, describe, expect, it } from "vitest";
import { setArtLight, setArtTime } from "./shipArt";
import { standingPalette } from "./stationArt";
import { SLIT_HOT } from "./stationPieces";
import { armBerth, drawStage, LAST_STAGE, MOUTH_MOVES, onStage, stageOpenings, stageOutlines, stageRooms, STATION_STAGES, TUBE_MOVES, type StageLook } from "./stationStages";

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
  drawStage(ctx, { stage: LAST_STAGE, fuel: 0.5, hot: false, open: false, ...look }, standingPalette());
  return { calls, depth };
}

const span = (stage: number): number => {
  const ys = stageOutlines(stage).flatMap((points) => points.map(([, y]) => y));
  return ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
};
const key = ([x, y]: [number, number]) => `${x} ${y}`;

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

  it("have rooms under their roofs, all joined to today's mouth or tube", () => {
    for (let stage = 1; stage <= LAST_STAGE; stage++) {
      const rooms = stageRooms(stage);
      for (const [x, y] of rooms) for (const [dx, dy] of [[-29, -29], [29, -29], [29, 29], [-29, 29]]) expect(onStage(stage, x * 60 + dx, y * 60 + dy), `room ${x}, ${y} at stage ${stage}`).toBe(true);
      const reached = new Set<string>();
      const next: [number, number][] = [[-2, -3], ...(stage >= TUBE_MOVES ? [[0, 3] as [number, number]] : [])];
      const all = new Set(rooms.map(key));
      while (next.length) {
        const cell = next.pop()!;
        if (reached.has(key(cell)) || !all.has(key(cell))) continue;
        reached.add(key(cell));
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) next.push([cell[0] + dx, cell[1] + dy]);
      }
      expect(reached.size).toBe(all.size);
    }
  });

  it("move the ways out to the new edge, with open space in front of them", () => {
    expect(stageOpenings(0)).toEqual([]);
    expect(stageOpenings(MOUTH_MOVES)).toHaveLength(1);
    for (let stage = 1; stage <= LAST_STAGE; stage++) {
      for (const { x, y, dx, dy } of stageOpenings(stage)) {
        expect(onStage(stage, x - dx * 20, y - dy * 20)).toBe(true);
        for (let out = 5; out < 400; out += 20) expect(onStage(stage, x + dx * out, y + dy * out)).toBe(false);
      }
    }
  });

  it("hold the ship at the arm's end by its nose, off the station", () => {
    const berth = armBerth(100);
    const nose = { x: berth.x + Math.cos(berth.angle) * 100, y: berth.y + Math.sin(berth.angle) * 100 };
    expect(onStage(LAST_STAGE, nose.x, nose.y)).toBe(false);
    expect(onStage(LAST_STAGE, nose.x, nose.y + 20)).toBe(true);
    expect(onStage(LAST_STAGE, berth.x, berth.y)).toBe(false);
  });

  it("show the furnace hot only while it works, and the fuel by its level", () => {
    expect(drawn({ hot: false }).calls).not.toContain(`fillStyle=${SLIT_HOT}`);
    expect(drawn({ hot: true }).calls).toContain(`fillStyle=${SLIT_HOT}`);
    expect(drawn({ fuel: 0.2 }).calls).not.toEqual(drawn({ fuel: 0.8 }).calls);
  });

  it("take the light when there is one, show rooms only with the roof open, and leave the canvas as it was", () => {
    const flat = drawn({});
    expect(flat.depth).toBe(0);
    setArtLight(0);
    const lit = drawn({});
    expect(lit.depth).toBe(0);
    expect(lit.calls).not.toEqual(flat.calls);
    setArtLight(Math.PI);
    expect(drawn({}).calls).not.toEqual(lit.calls);
    setArtLight(null);
    const open = drawn({ open: true });
    expect(open.depth).toBe(0);
    expect(open.calls).not.toEqual(flat.calls);
  });
});
