import { afterEach, describe, expect, it } from "vitest";
import { homeFields, homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import type { FieldSpec, Ship, Sim } from "./sim";
import type { PartId } from "./parts";
import { breathe } from "./testing";
import { itemDef } from "./items";

afterEach(breathe);

/** One traffic ship, a home field, and a second field far out with rocks, its drops as given. */
function dropSim(drops: FieldSpec["drops"]): { sim: Sim; ship: Ship } {
  const sim = homeSim(1, {
    ...DEFAULTS,
    floaterStart: false,
    trafficRacers: 1,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
    testDrones: 0,
    haulers: false,
    chatter: false,
    stationUnlocks: false,
  });
  const far: FieldSpec = {
    id: "far:0",
    name: "Far",
    radius: 2500,
    rocks: 150,
    rockDrift: 0,
    rockInflow: 0,
    carryFull: Infinity,
    carryNone: Infinity,
    rotationPeriod: 0,
    orbits: [{ radius: 300000, period: 0, phase: 0, sign: 1 }],
    ...(drops ? { drops } : {}),
  };
  sim.applyLayout(homeFields(sim, far));
  sim.step();
  const ship = sim.traffic[0].ship;
  sim.setOre(ship, 0);
  return { sim, ship };
}

/** A trip record's mining stay: rocks broken by the clock until about `want` ore came of them. */
const takeOre = (sim: Sim, ship: Ship, want: number): number => (sim as unknown as { takeOre(ship: Ship, field: string, want: number): number }).takeOre(ship, "far:0", want);

const count = (ship: Ship, id: string) => ship.hold.filter((each) => each.module.part === id).length;

describe("drops out of view (laser plan, step 8)", () => {
  it("a trip record mining a field with drops brings some home, in the same load", () => {
    const { sim, ship } = dropSim([{ item: "nickel", chance: 0.3 }]);
    const got = takeOre(sim, ship, 30);
    expect(count(ship, "nickel")).toBeGreaterThan(0);
    expect(sim.oreIn(ship)).toBe(got);
    // The drops count toward the load: about what was wanted, not that and the drops on top.
    expect(got).toBeLessThanOrEqual(31);
    expect(ship.oreField).toBe("far:0");
  });

  it("a field without drops draws no more random numbers than one whose drops don't exist", () => {
    const plain = dropSim(undefined);
    const ghost = dropSim([{ item: "no such ore" as PartId, chance: 0.5 }]);
    takeOre(plain.sim, plain.ship, 30);
    takeOre(ghost.sim, ghost.ship, 30);
    const next = (sim: Sim) => (sim as unknown as { random(): number }).random();
    expect(next(plain.sim)).toBe(next(ghost.sim));
    expect(plain.ship.hold.map((each) => each.module.part)).toEqual(ghost.ship.hold.map((each) => each.module.part));
    expect(count(plain.ship, "nickel")).toBe(0);
  });
});

describe("a glowing field (laser plan, step 7)", () => {
  it("is a field that drops an item that glows in its rock, in that item's glow, and only that one", () => {
    const def = itemDef("nickel")!;
    def.glowsInRock = true;
    try {
      const { sim } = dropSim([{ item: "nickel", chance: 0.3 }]);
      const glowing = sim.glowingFields();
      expect([...glowing.keys()]).toEqual(["far:0"]);
      expect(glowing.get("far:0")).toBe(def.icon.glow ?? def.icon.border);
      // Worked out once a tick, so an edit to the item shows on the next.
      expect(sim.glowingFields()).toBe(glowing);
      delete def.glowsInRock;
      sim.step();
      expect(sim.glowingFields().size).toBe(0);
    } finally {
      delete def.glowsInRock;
    }
    expect(dropSim([{ item: "nickel", chance: 0.3 }]).sim.glowingFields().size).toBe(0);
  });
});
