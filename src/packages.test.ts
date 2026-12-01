import { describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { blueprintItemId } from "./items";
import { useProgramsFile, programsFileNow, type ProgramDef } from "./programs";
import { DEFAULTS } from "./tuning";
import type { PartId } from "./parts";
import type { Base, Sim } from "./sim";

// Program packages (`docs/computer-plan.md`, step 2): sets of programs bought together at a
// discount on the ones the pilot doesn't own yet, offered where the station sells them all.
//
// The programs here are the test's own, added to the shipped file so the rest of the game still
// reads it; the shipped file goes back after each.

const WORLD = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  stationStartParts: 100000,
  stationStorage: 1000000,
  stationUnlocks: false,
};

/** Three test programs and a package over them, at 20% off. A, B and C take 2 CPU, 2 CPU and 4 RAM. */
const TEST_PROGRAMS: Partial<ProgramDef>[] = [
  { id: "testA", name: "Test A", price: 100, tier: 1, cpu: 2, ram: 0 },
  { id: "testB", name: "Test B", price: 200, tier: 1, cpu: 2, ram: 0 },
  { id: "testC", name: "Test C", price: 300, tier: 1, cpu: 0, ram: 4 },
];

/** Runs `body` with the test programs and package in the game's programs file, then puts it back. */
function withTestPackages(body: (sim: Sim) => void): void {
  const was = programsFileNow();
  try {
    useProgramsFile({
      programs: [...was.programs, ...TEST_PROGRAMS] as ProgramDef[],
      packages: [...(was.packages ?? []), { id: "testSuite", name: "Test suite", description: "", programs: ["testA", "testB", "testC"], discount: 0.2 }],
    });
    // The sim is made after the swap, so the station seeds these programs' blueprint items.
    body(docked());
  } finally {
    useProgramsFile(was);
  }
}

/** A racer with no programs loaded, docked at home, with credits to spend. */
function docked(): Sim {
  const sim = homeSim(1, { ...WORLD, floaterStart: false });
  const dock = sim.dockPoint(false, sim.station);
  sim.ship.x = sim.ship.px = dock.x;
  sim.ship.y = sim.ship.py = dock.y;
  sim.ship.vx = sim.ship.vy = 0;
  sim.ship.credits = 100000;
  return sim;
}

/** What one program costs at this station. */
function single(sim: Sim, base: Base, id: string): number {
  return sim.partPrice(id as PartId, base);
}

describe("a package's price", () => {
  it("is the station's prices for what the pilot doesn't own yet, less the discount", () => {
    withTestPackages((sim) => {
      const base = sim.shopBase();
      const all = single(sim, base, "testA") + single(sim, base, "testB") + single(sim, base, "testC");
      expect(sim.packagePrice(base, "testSuite", sim.ship)).toBe(Math.round(all * 0.8));
      // Owning one takes its price out first, then the discount comes off the rest.
      sim.giveProgram(sim.ship, "testA" as PartId);
      const rest = single(sim, base, "testB") + single(sim, base, "testC");
      expect(sim.packagePrice(base, "testSuite", sim.ship)).toBe(Math.round(rest * 0.8));
      // A package owned entirely isn't offered.
      sim.giveProgram(sim.ship, "testB" as PartId);
      sim.giveProgram(sim.ship, "testC" as PartId);
      expect(sim.packagePrice(base, "testSuite", sim.ship)).toBeUndefined();
    });
  });

  it("isn't offered where the station sells only some of its programs", () => {
    withTestPackages((sim) => {
      const base = sim.shopBase();
      base.stock.delete(blueprintItemId("testB") as PartId);
      expect(sim.packagePrice(base, "testSuite", sim.ship)).toBeUndefined();
    });
  });

  it("isn't offered for a package the file doesn't have", () => {
    withTestPackages((sim) => {
      expect(sim.packagePrice(sim.shopBase(), "noSuchPackage", sim.ship)).toBeUndefined();
    });
  });
});

describe("buying a package", () => {
  it("pays the station, gives the missing programs and loads them in order as far as they fit", () => {
    withTestPackages((sim) => {
      const { ship } = sim;
      const base = sim.shopBase();
      const price = sim.packagePrice(base, "testSuite", ship)!;
      const credits = ship.credits;
      const station = base.account.credits;
      expect(sim.buyPackage(ship, "testSuite")).toBe(true);
      // Paid as for the programs one at a time, and the station got it.
      expect(ship.credits).toBe(credits - price);
      expect(base.account.credits).toBe(station + price);
      expect([...ship.software]).toEqual(expect.arrayContaining(["testA", "testB", "testC"]));
      // The basic computer is 3 CPU and 4 RAM: A fits, B is over the CPU, C still fits the RAM.
      expect(ship.programs).toEqual(["testA", "testC"]);
      expect(ship.parts.has("testA" as PartId)).toBe(true);
      expect(ship.parts.has("testB" as PartId)).toBe(false);
    });
  });

  it("refuses in flight, with the words the shop gives", () => {
    withTestPackages((sim) => {
      const { ship } = sim;
      const credits = ship.credits;
      // Out of the dock: no shop, no fitting.
      ship.x = ship.px = 0;
      ship.y = ship.py = 0;
      expect(sim.buyPackage(ship, "testSuite")).toBe(false);
      expect(sim.buyRefused).toBe("Only in a dock");
      expect(ship.credits).toBe(credits);
      expect(ship.software.has("testA" as PartId)).toBe(false);
    });
  });

  it("refuses when the credits fall short, and when it isn't offered", () => {
    withTestPackages((sim) => {
      const { ship } = sim;
      const base = sim.shopBase();
      ship.credits = 10;
      expect(sim.buyPackage(ship, "testSuite")).toBe(false);
      expect(sim.buyRefused).toBe("Not enough credits");
      ship.credits = 100000;
      base.stock.delete(blueprintItemId("testC") as PartId);
      expect(sim.buyPackage(ship, "testSuite")).toBe(false);
      expect(sim.buyRefused).toBe("Not sold here");
      expect(ship.software.has("testA" as PartId)).toBe(false);
    });
  });

  it("charges only for the programs the pilot doesn't own yet", () => {
    withTestPackages((sim) => {
      const { ship } = sim;
      const base = sim.shopBase();
      sim.giveProgram(ship, "testA" as PartId);
      ship.programs.length = 0;
      const price = sim.packagePrice(base, "testSuite", ship)!;
      const credits = ship.credits;
      expect(sim.buyPackage(ship, "testSuite")).toBe(true);
      expect(ship.credits).toBe(credits - price);
      expect(price).toBe(Math.round((single(sim, base, "testB") + single(sim, base, "testC")) * 0.8));
    });
  });
});
