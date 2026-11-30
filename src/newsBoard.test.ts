import { describe, expect, it } from "vitest";
import { homeFields, homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import { type Base, type FieldSpec, type Target } from "./sim";
import { newsLines } from "./newsBoard";
import { withSupplier } from "./testing";
import type { PartId } from "./parts";

/** A world where the board is the only thing that changes: no traffic, no rocks, nothing to buy. */
const ALONE = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  chatter: false,
  repairCost: 0,
  rebuildCost: 0,
  stationStartParts: 100000,
  stationReserveParts: Infinity,
  stationUnlocks: false,
};

/** A field whose rocks drop ore, for the news to name. */
const ORE_FIELD: FieldSpec = {
  id: "ore:0",
  name: "Ore field",
  radius: 800,
  rocks: 0,
  rockDrift: 0,
  rockInflow: 0,
  carryFull: Infinity,
  carryNone: Infinity,
  rotationPeriod: 0,
  orbits: [{ radius: 4000, period: 0, phase: 0, sign: 1 }],
  drops: [{ item: "oreB", chance: 0.5 }],
};

/** The home station, its board, and a second station's word on it. */
function newsSim(): { sim: ReturnType<typeof homeSim>; home: Base; other: Base } {
  const sim = homeSim(1, ALONE);
  sim.applyLayout(homeFields(sim, ORE_FIELD));
  withSupplier(sim);
  const [home, other] = sim.bases;
  return { sim, home, other };
}

describe("the dock's news board", () => {
  it("links an ore line to the field its ore came from", () => {
    const { sim, home } = newsSim();
    home.board.push({ base: home.id, item: ORE_FIELD.drops![0].item as PartId, price: 0, seen: sim.now, field: ORE_FIELD.id });
    const [line] = newsLines(sim, home);
    expect(line.text).toContain("mined in Ore field");
    const field = sim.miningFields().find((each) => each.id === ORE_FIELD.id)!;
    expect(line.target).toEqual({ poi: field.poi } satisfies Target);
  });

  it("links a price line to the base it names, and not the dock's own board", () => {
    const { sim, home, other } = newsSim();
    home.board.push({ base: other.id, item: "tractorAll", price: 900, seen: sim.now });
    home.board.push({ base: home.id, item: "bay", price: 300, seen: sim.now });
    const lines = newsLines(sim, home);
    // The all-round tractor's line (I-1): a base that has one, worth the trip.
    const away = lines.find((line) => line.text.includes("All-round tractor"))!;
    expect(away.text).toBe("All-round tractor at Supplier, 900 credits, seen just now");
    expect(away.target).toEqual({ poi: other.body } satisfies Target);
    // The board you're docked at names no place to go: you're there.
    const here = lines.find((line) => line.text.includes("here"))!;
    expect(here.text).toBe("Cargo bay here, 300 credits, seen just now");
    expect(here.target).toBeUndefined();
  });

  it("links a goods price the same way, and leaves a place that's gone as words", () => {
    const { sim, home, other } = newsSim();
    home.board.push({ base: other.id, item: "partA", price: 60, buys: 30, seen: sim.now });
    const [goods] = newsLines(sim, home);
    expect(goods.text).toBe("partA at Supplier: sells at 60, buys at 30, seen just now");
    expect(goods.target).toEqual({ poi: other.body } satisfies Target);
    // A base that isn't in the world any more has nowhere to point: the line stays as words.
    home.board.push({ base: "gone", item: "tractorAll", price: 10, seen: sim.now - 60 });
    const gone = newsLines(sim, home).find((line) => line.text.includes("gone"))!;
    expect(gone.text).toBe("All-round tractor at gone, 10 credits, seen 1 min ago");
    expect(gone.target).toBeUndefined();
  });

  it("is newest first, and has nothing for a ship in space", () => {
    const { sim, home } = newsSim();
    home.board.push({ base: home.id, item: "bay", price: 300, seen: sim.now - 120 });
    home.board.push({ base: home.id, item: "gun2", price: 400, seen: sim.now });
    expect(newsLines(sim, home).map((line) => line.text)).toEqual([
      "Gun 2 here, 400 credits, seen just now",
      "Cargo bay here, 300 credits, seen 2 min ago",
    ]);
    expect(newsLines(sim, null)).toEqual([]);
  });
});
