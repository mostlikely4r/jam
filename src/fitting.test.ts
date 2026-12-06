import { describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { canLoad, computerBudget, fitPrograms, install, programsUse, runningBudget, setDevNoLimit, shortOf, trimPrograms, type Fitting, broken, brokenAt, damaged, damagedAt, DAMAGED_THRUST, DEFAULT_BROKEN_AT, DEFAULT_DAMAGED_AT, destroyed, validThresholds, wearLevel, works, copyHull, decalChoices, decalOf, HULL_INFO, HULL_MOUNTS, HULL_USES, hullDefaults, hullMax, isDecal, MAX_HULL, mountOf, mountsFor, mountTakes, newFitting, PART_ART, pruneDefaultInside, refresh, removeHull, resetPartArt, SHIPPED_SHIPS, resetPartStats, shipFileNow, shipModels, thrustOf, topUpShipFile, unfit, useShipFile, type HullInfo, type Mount, type PartArt } from "./fitting";
import { SHIP_MODELS, type PartId, type ThrusterRole } from "./parts";
import { bayBox, drawBay, drawTanks, drawTurret, drawVectorShip, hullTint, tankBoxes } from "./shipArt";
import { DEFAULTS } from "./tuning";
import { partOf as partOfForTest } from "./parts";
import { SHIP_RADIUS, Sim, TICK, type Loose } from "./sim";
import { frameMountSpot } from "./frameParts";
import { buyNow, sellsHulls, withoutAmmo } from "./testing";
import { programDef, SHIPPED_PROGRAMS, useProgramsFile } from "./programs";
import { roundTrip } from "./save";
import { fullCharges, isOreItem, itemDef, itemsFileNow, recipeFor, useItemsFile } from "./items";

/** Where the station frame's dock sits from its middle, along its own axis. */
const DOCK_OFFSET = frameMountSpot("station", "dock")!.x;

/** How much ore an empty bay of this part holds, at one ore per cell. */
const bayCells = (id: "smallBay" | "bay" | "largeBay") => partOfForTest(id).bay!.w * partOfForTest(id).bay!.h;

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

/**
 * Buys a part and fits it, the way the player swaps one on now that a buy never swaps: buy,
 * then fit it from the bay or locker it went to. What comes off goes where it came from. A bay
 * that adds room over the smallest fitted one is fitted by the buy itself (`S-44`, Q-15).
 */
function buyAndFit(sim: Sim, id: PartId): boolean {
  const { ship } = sim;
  const goes = sim.whereBuyGoes(ship, id);
  if (!buyNow(sim, ship, id)) return false;
  if (goes === "mount" || goes === "swap" || goes === "bay") return true;
  const index = goes === "hold" ? ship.hold.length - 1 : sim.lockerAt(sim.baseAt()!).items.length - 1;
  return sim.fitItem(ship, { at: goes!, index });
}

function docked(model: "racer" | "floater"): Sim {
  const sim = withoutAmmo(homeSim(1, { ...WORLD, floaterStart: model === "floater" }));
  sim.ship.x = sim.ship.px = sim.station.x + DOCK_OFFSET;
  sim.ship.y = sim.ship.py = sim.station.y;
  sim.ship.credits = 10000;
  return sim;
}

describe("mounts", () => {
  it("each hull comes with three of its six thrusters, a gun, a computer, its small bay and its tanks", () => {
    const racer = newFitting("racer");
    expect(Object.keys(racer.fit).sort()).toEqual(
      ["computer", "gun", "section", "tankLeft", "tankRight", "thrusterMain", "thrusterRotateLeft", "thrusterRotateRight"].sort(),
    );
    expect(racer.fit.computer!.part).toBe("basicComputer");
    expect(racer.fit.section!.part).toBe("smallBay");
    expect(racer.fit.tankLeft!.part).toBe("smallTank");
    expect(racer.fit.tankRight!.part).toBe("smallTank");
    expect(newFitting("floater").fit.computer!.part).toBe("flightComputer");
  });

  it("the racer can fit the floater's thruster, not the other way round", () => {
    expect(mountsFor({ ...newFitting("racer"), model: "racer" }, "floaterMain")).toEqual(["thrusterMain"]);
    expect(mountsFor({ ...newFitting("floater"), model: "floater" }, "racerMain")).toEqual([]);
  });

  it("only the floater's gun mount takes a turret", () => {
    expect(mountsFor({ ...newFitting("racer"), model: "racer" }, "turret")).toEqual([]);
    expect(mountsFor({ ...newFitting("floater"), model: "floater" }, "turret")).toEqual(["gun"]);
  });

  it("lets the mounts alone decide: the racer's tractor mount takes the cone tractor and the clamp", () => {
    const racer = { ...newFitting("racer"), model: "racer" };
    expect(mountsFor(racer, "tractor")).toEqual(["tractor"]);
    expect(mountsFor(racer, "clamp")).toEqual(["tractor"]);
  });

  it("takes a hull out of play, and copying brings one in", () => {
    const shipped = shipFileNow();
    try {
      copyHull("racer", "spare");
      expect(SHIP_MODELS).toContain("spare");
      removeHull("spare");
      expect(SHIP_MODELS).not.toContain("spare");
      expect(HULL_MOUNTS.spare).toBeUndefined();
      expect(HULL_INFO.spare).toBeUndefined();
    } finally {
      useShipFile(shipped);
    }
  });
});

describe("the shop fits what it sells", () => {
  it("a new gun fitted from the bay leaves the old one there, and selling it puts the old one back on", () => {
    const sim = docked("racer");
    const { ship } = sim;
    expect(buyAndFit(sim, "gun2")).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun2");
    expect(ship.credits).toBe(10000 - sim.partPrice("gun2"));
    expect(ship.hold.map((item) => item.module.part)).toEqual(["gun1"]);
    expect(sim.sellPart(ship, "gun2")).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun1");
    expect(ship.hold).toEqual([]);
    // The station buys it back at its share.
    expect(ship.credits).toBe(10000 - sim.partPrice("gun2") + sim.moduleValue({ part: "gun2", wear: 0 }));
  });

  it("AI ships sell back what comes off instead", () => {
    const sim = homeSim(1, { ...WORLD, floaterStart: false, trafficRacers: 1 });
    const { ship } = sim.traffic[0];
    ship.x = ship.px = sim.station.x + DOCK_OFFSET;
    ship.y = ship.py = sim.station.y;
    ship.credits = 1000;
    const base = sim.baseAt(ship)!;
    // What its Gun 1 fetches, with the rounds in its box, before the store takes them.
    const sold = sim.moduleValue({ ...ship.fit.gun! }, base);
    expect(ship.fit.gun!.loaded).toBe(20);
    expect(buyNow(sim, ship, "gun2")).toBe(true);
    expect(sim.stockOf(base, "gun1")).toBe(1);
    expect(ship.credits).toBe(1000 - sim.partPrice("gun2") + sold);
    expect(sim.lockers.size).toBe(0);
  });

  it("a turret takes the gun onto itself, and gives it back when it goes", () => {
    const sim = docked("floater");
    const { ship } = sim;
    expect(buyAndFit(sim, "turret")).toBe(true);
    expect(ship.fit.gun!.part).toBe("turret");
    expect(ship.fit["turretGun:gun"]!.part).toBe("gun2");
    expect(sim.sellPart(ship, "turret")).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun2");
    expect(ship.fit["turretGun:gun"]).toBeUndefined();
  });

  it("strafe thrusters come as a pair, one on each side", () => {
    const sim = docked("racer");
    buyNow(sim, sim.ship, "strafe");
    expect(sim.ship.fit.thrusterStrafeLeft!.part).toBe("strafe");
    expect(sim.ship.fit.thrusterStrafeRight!.part).toBe("strafe");
  });
});

describe("the computer", () => {
  /**
   * Runs a test with numbers of its own: what each named program takes and what the basic
   * computer has, as [CPU, RAM]. The shipped numbers come back after, whatever happens.
   */
  function sized(programs: Partial<Record<PartId, [number, number]>>, computer: [number, number], run: () => void): void {
    try {
      for (const [id, [cpu, ram]] of Object.entries(programs) as [PartId, [number, number]][]) Object.assign(programDef(id)!, { cpu, ram });
      Object.assign(partOfForTest("basicComputer"), { cpu: computer[0], ram: computer[1] });
      run();
    } finally {
      useProgramsFile(SHIPPED_PROGRAMS);
      resetPartStats("basicComputer");
    }
  }

  /** A racer, owning the given programs, with none loaded. */
  function owning(...ids: PartId[]): Fitting {
    const ship = newFitting("racer");
    ship.programs.length = 0;
    for (const id of ids) ship.software.add(id);
    refresh(ship);
    return ship;
  }

  it("won't load a program short of CPU alone, or of RAM alone", () => {
    sized({ retro: [2, 0], meters: [0, 2], spinStabilizer: [2, 0], targeting: [0, 2] }, [3, 3], () => {
      const ship = owning("retro", "meters", "spinStabilizer", "targeting");
      expect(install(ship, "retro")).toBe(true);
      expect(install(ship, "meters")).toBe(true);
      // 2 of 3 CPU in use: another 2 is too much, though the RAM has room.
      expect(canLoad(ship, "spinStabilizer")).toBe(false);
      expect(shortOf(ship, "spinStabilizer")).toEqual({ cpu: 1, ram: 0 });
      // 2 of 3 RAM in use: another 2 is too much, though the CPU has room.
      expect(canLoad(ship, "targeting")).toBe(false);
      expect(shortOf(ship, "targeting")).toEqual({ cpu: 0, ram: 1 });
      expect(install(ship, "targeting")).toBe(false);
      expect(ship.programs).toEqual(["retro", "meters"]);
    });
  });

  it("doesn't load what isn't owned, or is loaded already", () => {
    sized({ retro: [1, 0] }, [3, 3], () => {
      const ship = owning();
      expect(canLoad(ship, "retro")).toBe(false);
      ship.software.add("retro");
      expect(install(ship, "retro")).toBe(true);
      expect(canLoad(ship, "retro")).toBe(false);
    });
  });

  it("keeps a later small program after skipping a big one, walking in load order", () => {
    sized({ retro: [1, 0], autopilot: [3, 0], spinStabilizer: [1, 0] }, [2, 0], () => {
      const { kept, dropped } = fitPrograms(["retro", "autopilot", "spinStabilizer"], { cpu: 2, ram: 0 });
      expect(kept).toEqual(["retro", "spinStabilizer"]);
      expect(dropped).toEqual(["autopilot"]);
      expect(programsUse(kept)).toEqual({ cpu: 2, ram: 0 });
    });
  });

  it("runs nothing on a broken computer but keeps its loaded list; a destroyed one loads nothing", () => {
    sized({ retro: [1, 0], meters: [0, 1] }, [3, 3], () => {
      const ship = owning("retro", "meters");
      install(ship, "retro");
      ship.fit.computer!.wear = brokenAt("basicComputer");
      refresh(ship);
      expect(runningBudget(ship)).toEqual({ cpu: 0, ram: 0 });
      expect(computerBudget(ship)).toEqual({ cpu: 3, ram: 3 });
      expect(ship.programs).toEqual(["retro"]);
      expect(ship.parts.has("retro")).toBe(false);
      // Broken still loads, as slots did: it only can't run.
      expect(install(ship, "meters")).toBe(true);
      ship.fit.computer!.wear = 1;
      trimPrograms(ship);
      expect(computerBudget(ship)).toEqual({ cpu: 0, ram: 0 });
      expect(ship.programs).toEqual([]);
      expect(install(ship, "retro")).toBe(false);
    });
  });

  it("a new racer runs the chart and the autopilot together, as its two slots did", () => {
    const ship = owning("starmap", "autopilot");
    expect(install(ship, "starmap")).toBe(true);
    expect(install(ship, "autopilot")).toBe(true);
    expect(ship.parts.has("starmap") && ship.parts.has("autopilot")).toBe(true);
  });

  it("a smaller computer sheds what no longer fits, walked in load order, and the rest stay owned", () => {
    sized({ retro: [2, 0], autopilot: [3, 0], meters: [0, 1] }, [3, 1], () => {
      const ship = owning("retro", "autopilot", "meters");
      ship.fit.computer = { part: "commandComputer", wear: 0 };
      refresh(ship);
      for (const id of ["retro", "autopilot", "meters"] as PartId[]) expect(install(ship, id)).toBe(true);
      ship.fit.computer = { part: "basicComputer", wear: 0 };
      trimPrograms(ship);
      expect(ship.programs).toEqual(["retro", "meters"]);
      expect(ship.software.size).toBe(3);
    });
  });

  it("a hull swap to a smaller computer unloads the programs the walk drops", () => {
    sized({ retro: [2, 0], autopilot: [3, 0], meters: [0, 1] }, [3, 1], () => {
      const sim = docked("floater");
      const { ship } = sim;
      ship.programs.length = 0;
      // The floater's own flight computer stays with it: the racer brings its basic one.
      for (const id of ["retro", "autopilot", "meters"] as PartId[]) sim.giveProgram(ship, id);
      expect(ship.programs).toEqual(["retro", "autopilot", "meters"]);
      sellsHulls(sim.shopBase(), ["racer"]);
      const plan = sim.planHull(ship, "racer");
      expect("unloaded" in plan && plan.unloaded).toEqual(["autopilot"]);
    });
  });

  it("buying a program loads it if it fits, and the dev switch lets any program run", () => {
    sized({ retro: [3, 0], spinStabilizer: [1, 0] }, [3, 3], () => {
      const sim = docked("racer");
      const { ship } = sim;
      expect(buyNow(sim, ship, "retro")).toBe(true);
      expect(buyNow(sim, ship, "spinStabilizer")).toBe(true);
      expect(ship.programs).toEqual(["retro"]);
      expect(ship.software.has("spinStabilizer")).toBe(true);
      setDevNoLimit(ship, true);
      expect(sim.setProgram(ship, "spinStabilizer", true)).toBe(true);
      expect(ship.parts.has("spinStabilizer")).toBe(true);
      // Off again, what no longer fits goes back to owned.
      setDevNoLimit(ship, false);
      expect(ship.programs).toEqual(["retro"]);
    });
  });
});

describe("damage levels", () => {
  function withFile(change: () => void, body: () => void): void {
    const was = shipFileNow();
    const items = itemsFileNow();
    try {
      change();
      body();
    } finally {
      useItemsFile(items);
      useShipFile(was);
    }
  }
  const at = (wear: number) => ({ part: "racerMain" as PartId, wear });

  it("falls back on the defaults: damaged at a quarter, broken at half, as today", () => {
    expect(damagedAt("racerMain")).toBe(DEFAULT_DAMAGED_AT);
    expect(brokenAt("racerMain")).toBe(DEFAULT_BROKEN_AT);
    expect(DEFAULT_BROKEN_AT).toBe(0.5);
  });

  it("reads each level at its edges", () => {
    const below = (edge: number) => edge - 1e-9;
    expect(wearLevel("racerMain", 0)).toBe("fine");
    expect(wearLevel("racerMain", below(DEFAULT_DAMAGED_AT))).toBe("fine");
    expect(wearLevel("racerMain", DEFAULT_DAMAGED_AT)).toBe("damaged");
    expect(wearLevel("racerMain", below(DEFAULT_BROKEN_AT))).toBe("damaged");
    expect(wearLevel("racerMain", DEFAULT_BROKEN_AT)).toBe("broken");
    expect(wearLevel("racerMain", below(1))).toBe("broken");
    expect(wearLevel("racerMain", 1)).toBe("destroyed");
    // Works below broken at, damaged or not; broken and destroyed don't.
    expect([works(at(0)), works(at(DEFAULT_DAMAGED_AT)), works(at(below(DEFAULT_BROKEN_AT))), works(at(DEFAULT_BROKEN_AT)), works(at(1))]).toEqual([true, true, true, false, false]);
    expect([damaged(at(below(DEFAULT_DAMAGED_AT))), damaged(at(DEFAULT_DAMAGED_AT)), damaged(at(DEFAULT_BROKEN_AT))]).toEqual([false, true, false]);
    expect([broken(at(below(DEFAULT_BROKEN_AT))), broken(at(DEFAULT_BROKEN_AT)), broken(at(1))]).toEqual([false, true, false]);
    expect(destroyed(at(1))).toBe(true);
  });

  it("keeps a definition's own thresholds in its item, and reads works and damaged by them", () => {
    withFile(
      () => {
        partOfForTest("racerMain").damagedAt = 0.1;
        partOfForTest("racerMain").brokenAt = 0.8;
      },
      () => {
        const file = itemsFileNow();
        expect(file.items.find((item) => item.id === "racerMain")).toMatchObject({ damagedAt: 0.1, brokenAt: 0.8 });
        resetPartStats("racerMain");
        expect(brokenAt("racerMain")).toBe(DEFAULT_BROKEN_AT);
        useItemsFile(file);
        expect([damagedAt("racerMain"), brokenAt("racerMain")]).toEqual([0.1, 0.8]);
        expect(works(at(0.7))).toBe(true);
        expect(damaged(at(0.7))).toBe(true);
        expect(works(at(0.8))).toBe(false);
        // Other parts keep the defaults.
        expect(brokenAt("gun1")).toBe(DEFAULT_BROKEN_AT);
      },
    );
    expect(itemsFileNow().items.find((item) => item.id === "racerMain")?.brokenAt).toBeUndefined();
  });

  it("refuses damaged at above broken at, from the file and in the designer's check", () => {
    expect(validThresholds(0.25, 0.5)).toBe(true);
    expect(validThresholds(0.5, 0.5)).toBe(true);
    expect(validThresholds(0.6, 0.5)).toBe(false);
    expect(validThresholds(-0.1, 0.5)).toBe(false);
    expect(validThresholds(0.2, 1.2)).toBe(false);
    const was = shipFileNow();
    const items = itemsFileNow();
    try {
      // A file from before definitions kept them in the ship file: still read, and still refused.
      useShipFile({ ...was, partStats: { ...was.partStats, racerMain: { damagedAt: 0.7, brokenAt: 0.4 } } });
      expect([damagedAt("racerMain"), brokenAt("racerMain")]).toEqual([DEFAULT_DAMAGED_AT, DEFAULT_BROKEN_AT]);
      // Broken at alone, under the default damaged at: refused too.
      useShipFile({ ...was, partStats: { ...was.partStats, racerMain: { brokenAt: 0.1 } } });
      expect(brokenAt("racerMain")).toBe(DEFAULT_BROKEN_AT);
      // And an item that says so is refused the same way.
      useItemsFile({ items: items.items.map((item) => (item.id === "racerMain" ? { ...item, damagedAt: 0.7, brokenAt: 0.4 } : item)) });
      expect([damagedAt("racerMain"), brokenAt("racerMain")]).toEqual([DEFAULT_DAMAGED_AT, DEFAULT_BROKEN_AT]);
    } finally {
      useItemsFile(items);
      useShipFile(was);
    }
  });

  it("a damaged thruster gives a share of its push, a broken one nothing", () => {
    const sim = docked("racer");
    const ship = sim.ship;
    const full = thrustOf(ship).push.thrusterMain!;
    ship.fit.thrusterMain!.wear = DEFAULT_DAMAGED_AT;
    refresh(ship);
    const weak = thrustOf(ship).push.thrusterMain!;
    expect(weak.x).toBeCloseTo(full.x * DAMAGED_THRUST, 9);
    expect(weak.y).toBeCloseTo(full.y * DAMAGED_THRUST, 9);
    expect(thrustOf(ship).has.has("thrusterMain")).toBe(true);
    ship.fit.thrusterMain!.wear = DEFAULT_BROKEN_AT;
    refresh(ship);
    expect(thrustOf(ship).push.thrusterMain).toBeUndefined();
  });

  it("a damaged main thruster still pushes the ship, more weakly", () => {
    const speedAfter = (wear: number) => {
      const sim = docked("racer");
      sim.ship.x += 2000;
      sim.ship.vx = 0;
      sim.ship.vy = 0;
      sim.ship.fit.thrusterMain!.wear = wear;
      refresh(sim.ship);
      sim.controls.thrust = 1;
      for (let i = 0; i < 10; i++) sim.step();
      return Math.hypot(sim.ship.vx, sim.ship.vy);
    };
    const fresh = speedAfter(0);
    const hurt = speedAfter(DEFAULT_DAMAGED_AT);
    expect(hurt).toBeGreaterThan(0);
    expect(hurt).toBeLessThan(fresh * 0.8);
  });
});

describe("module damage", () => {
  it("a hit wears the module nearest where it lands; half worn it stops, worn out it's destroyed", () => {
    const sim = docked("racer");
    const { ship } = sim;
    ship.angle = 0;
    // A hit on the nose lands on the gun.
    sim.damageModule(ship, 14, 0, sim.tuning.moduleToughness / 2);
    expect(ship.fit.gun!.wear).toBeCloseTo(0.5, 9);
    expect(ship.parts.has("gun1")).toBe(false);
    expect(sim.crippled(ship)).toBe(true);
    sim.damageModule(ship, 14, 0, sim.tuning.moduleToughness);
    expect(ship.fit.gun!.wear).toBe(1);
    // Once it's gone, the next hit there finds the next nearest.
    sim.damageModule(ship, 14, 0, 1);
    expect(ship.fit.tractor ?? ship.fit.thrusterRotateLeft).toBeDefined();
  });

  it("a ship without a working gun can't fire", () => {
    const sim = docked("racer");
    sim.ship.x += 2000;
    sim.ship.fit.gun!.wear = 1;
    refresh(sim.ship);
    sim.controls.fire = true;
    sim.step();
    expect(sim.shots.length).toBe(0);
  });

  it("a broken thruster doesn't fire", () => {
    const sim = docked("racer");
    sim.ship.x += 2000;
    sim.ship.fit.thrusterMain!.wear = 0.6;
    refresh(sim.ship);
    sim.controls.thrust = 1;
    sim.step();
    expect(sim.ship.firing.has("thrusterMain")).toBe(false);
  });

  it("the dock repairs worn modules, then replaces destroyed ones, for a price", () => {
    const sim = docked("racer");
    const { ship } = sim;
    ship.fit.gun!.wear = 1;
    ship.fit.thrusterRotateLeft!.wear = 0.6;
    const before = ship.credits;
    for (let i = 0; i < 120 * 60 && sim.canRepair(ship); i++) sim.step();
    expect(ship.fit.gun!.wear).toBe(0);
    expect(ship.fit.thrusterRotateLeft!.wear).toBe(0);
    expect(ship.parts.has("gun1")).toBe(true);
    expect(ship.credits).toBeLessThan(before - sim.partPrice("gun1") + 1);
  });

  it("a destroyed bay spills what no longer fits", () => {
    const sim = docked("racer");
    const { ship } = sim;
    ship.x += 2000;
    sim.devSet(ship, "bay", true);
    sim.setOre(ship, sim.cargoSpace(ship));
    const full = sim.oreIn(ship);
    ship.angle = 0;
    // Right on the bay, inside the hull.
    const bay = HULL_MOUNTS.racer.find((mount) => mount.id === "section")!;
    sim.damageModule(ship, bay.x * SHIP_RADIUS, bay.y * SHIP_RADIUS, 1000);
    expect(ship.fit.section!.wear).toBe(1);
    expect(sim.oreIn(ship)).toBe(sim.cargoSpace(ship));
    expect(sim.ores.length).toBe(full - sim.oreIn(ship));
  });
});

describe("items as counted things", () => {
  it("a module sold to a base goes into its store, and the next buyer gets that one", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const base = sim.baseAt()!;
    buyNow(sim, ship, "reverse");
    expect(sim.sellPart(ship, "reverse")).toBe(true);
    expect(sim.stockOf(base, "reverse")).toBe(1);
    const inputs = recipeFor("reverse")!.inputs.map((each) => each.item as PartId);
    const parts = inputs.map((id) => sim.stockOf(base, id));
    expect(buyNow(sim, ship, "reverse")).toBe(true);
    expect(sim.stockOf(base, "reverse")).toBe(0);
    // Sold from the store at once: none of the parts a made one costs are taken.
    expect(inputs.map((id) => sim.stockOf(base, id))).toEqual(parts);
  });

  it("modules ride in the bay and take room from the ore", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const room = sim.cargoSpace(ship);
    expect(buyNow(sim, ship, "gun2")).toBe(true);
    expect(ship.hold.map((item) => item.module.part)).toEqual(["gun2"]);
    expect(sim.cargoSpace(ship)).toBe(room - 2);
    expect(sim.toLocker(ship, { at: "hold", index: 0 })).toBe(true);
    expect(sim.cargoSpace(ship)).toBe(room);
  });

  it("what's left at a base stays there; other bases have their own lockers", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const base = sim.baseAt()!;
    buyNow(sim, ship, "strafe");
    expect(sim.toLocker(ship, { at: "mount", mount: "thrusterStrafeLeft" })).toBe(true);
    expect(sim.lockerAt(base).items.length).toBe(1);
    ship.x += 3000;
    expect(sim.toLocker(ship, { at: "mount", mount: "thrusterStrafeRight" })).toBe(false);
    expect(sim.itemAt(ship, { at: "locker", index: 0 })).toBeNull();
  });

  it("a pair is fitted from the locker as a pair", () => {
    const sim = docked("racer");
    const { ship } = sim;
    buyNow(sim, ship, "strafe");
    sim.toLocker(ship, { at: "mount", mount: "thrusterStrafeLeft" });
    expect(sim.fitItem(ship, { at: "locker", index: 0 })).toBe(false);
    sim.toLocker(ship, { at: "mount", mount: "thrusterStrafeRight" });
    expect(sim.fitItem(ship, { at: "locker", index: 0 })).toBe(true);
    expect(ship.parts.has("strafe")).toBe(true);
    expect(sim.lockerAt(sim.baseAt()!).items).toEqual([]);
  });

  it("a dropped module drifts, and flying through it picks it up once it's been let go", () => {
    const sim = docked("racer");
    const { ship } = sim;
    buyNow(sim, ship, "gun2");
    ship.x += 3000;
    ship.px = ship.x;
    expect(sim.dropItem(ship, 0)).toBe(true);
    expect(sim.loot.length).toBe(1);
    const loot = sim.loot[0];
    // It lands past the ship's own reach, and the tractor leaves it be for a moment (`S-96`).
    expect(Math.hypot(loot.x - ship.x, loot.y - ship.y)).toBeGreaterThan(SHIP_RADIUS + 10);
    expect(loot.spurned).toBeGreaterThan(0);
    loot.x = loot.px = ship.x + 5;
    loot.y = loot.py = ship.y;
    loot.vx = ship.vx;
    loot.vy = ship.vy;
    sim.step();
    expect(sim.loot.length).toBe(1);
    // Once the wait is out, touching the ship takes it as it takes anything.
    loot.spurned = 0.01;
    for (let i = 0; i < Math.round(0.1 / TICK); i++) sim.step();
    expect(sim.loot.length).toBe(0);
    // It comes in loose, as everything the player scoops does (`docs/cargo-bays-plan.md`, step 2).
    expect(ship.loose.map((block) => block.module.part)).toEqual(["gun2"]);
  });
});

describe("critical, the pod and the yard", () => {
  /** A racer out in the open, away from the dock, with a bay and a strafe pair fitted. */
  function outThere(): Sim {
    const sim = docked("racer");
    const { ship } = sim;
    buyNow(sim, ship, "strafe");
    buyAndFit(sim, "bay");
    // The bay swapped the hull's own small bay out, which waits in the dock's locker (`S-44`).
    while (ship.hold.length > 0) sim.toLocker(ship, { at: "hold", index: 0 });
    buyNow(sim, ship, "spinStabilizer");
    ship.x = ship.px = ship.x + 2500;
    sim.step();
    return sim;
  }

  function wreck(sim: Sim): void {
    sim.ship.hull = 1;
    sim.damageModule(sim.ship, 0, 0, 0);
    // The hull gives out to a knock against nothing in particular.
    (sim as unknown as { wreckShip(ship: unknown): void }).wreckShip(sim.ship);
  }

  it("a ship whose hull gives out loses control, launches its pod, and explodes after a while", () => {
    const sim = outThere();
    wreck(sim);
    expect(sim.ship.critical).toBeGreaterThan(0);
    expect(sim.down?.stage).toBe("pod");
    expect(sim.down?.exploded).toBe(false);
    sim.controls.thrust = 1;
    sim.step();
    expect(sim.ship.firing.size).toBe(0);
    for (let i = 0; i < 120 * 3; i++) sim.step();
    expect(sim.down?.exploded).toBe(true);
    expect(sim.ship.critical).toBe(0);
  });

  it("the view rides the pod from the tick it pops out, and nothing waits on a pad until it's in", () => {
    const sim = outThere();
    wreck(sim);
    const view = sim.podView!;
    expect(view).not.toBeNull();
    expect(Math.hypot(view.x - sim.down!.x, view.y - sim.down!.y)).toBe(0);
    for (let i = 0; i < 120 * 60 && sim.down?.stage === "pod"; i++) {
      sim.step();
      expect(sim.ship.dock).toBeNull();
    }
    expect(sim.down?.stage).toBe("choosing");
    expect(sim.ship.dock).toBeNull();
  });

  it("the pod drifts clear while the ship goes up, then flies itself in about the time a racer would take", () => {
    const sim = outThere();
    const { x, y } = sim.ship;
    wreck(sim);
    for (let i = 0; i < 120 * 60 && !sim.down?.flying; i++) sim.step();
    const down = sim.down!;
    expect(down.exploded).toBe(true);
    const off = Math.hypot(down.x - x, down.y - y);
    expect(off).toBeGreaterThan(20);
    expect(off).toBeLessThan(1500);
    // A real flight: it speeds up, and the speed shows.
    const dock = sim.dockPoint(false, sim.bases[0].body);
    const distance = Math.hypot(dock.x - down.x, dock.y - down.y);
    const start = sim.now;
    let fastest = 0;
    for (let i = 0; i < 120 * 60 && sim.down?.stage === "pod"; i++) {
      sim.step();
      fastest = Math.max(fastest, Math.hypot(sim.podView!.vx, sim.podView!.vy));
    }
    expect(sim.down?.stage).toBe("choosing");
    expect(fastest).toBeGreaterThan(100);
    // A racer's best: speeding up half way, braking the rest, with no top speed.
    const racer = 2 * Math.sqrt(distance / down.accel);
    expect(sim.now - start).toBeLessThan(racer * 1.6 + 1);
    expect(down.accel).toBeGreaterThan(0);
  });

  it("what came through whole is left drifting; destroyed parts are gone; programs stay with the pilot", () => {
    const sim = outThere();
    const { ship } = sim;
    ship.fit.thrusterStrafeLeft!.wear = 1;
    wreck(sim);
    for (let i = 0; i < 120 * 3; i++) sim.step();
    const drifting = sim.loot.map((loot) => loot.item).sort();
    expect(drifting).toContain("bay");
    expect(drifting.filter((id) => id === "strafe").length).toBe(1);
    expect(ship.software.has("spinStabilizer")).toBe(true);
  });

  it("the pod flies itself to the yard, and there it's a bare hull now or a rebuild that takes a while", () => {
    const sim = outThere();
    const before = sim.ship.credits;
    wreck(sim);
    for (let i = 0; i < 120 * 60 && sim.down?.stage === "pod"; i++) sim.step();
    expect(sim.down?.stage).toBe("choosing");
    const offer = sim.rebuildOffer();
    expect(offer.missing).toEqual([]);
    // The hull's worth, its frame and its own parts, and the extras it had on top.
    expect(offer.cost).toBe(sim.hullPrice("racer") + sim.partPrice("strafe") + sim.partPrice("bay"));
    expect(sim.chooseHull(true)).toBe(true);
    expect(sim.down?.stage).toBe("rebuilding");
    for (let i = 0; i < 120 * (offer.seconds + 1) && sim.down; i++) sim.step();
    expect(sim.down).toBeNull();
    expect(sim.ship.fit.section!.part).toBe("bay");
    expect(sim.ship.parts.has("strafe")).toBe(true);
    expect(sim.ship.parts.has("spinStabilizer")).toBe(true);
    expect(sim.isDocked()).toBe(true);
    expect(sim.ship.credits).toBe(before - offer.cost);
  });

  it("a bare hull is the hull's own gear and nothing more", () => {
    const sim = outThere();
    wreck(sim);
    for (let i = 0; i < 120 * 60 && sim.down?.stage !== "choosing"; i++) sim.step();
    expect(sim.chooseHull(false)).toBe(true);
    expect(sim.down).toBeNull();
    expect(Object.keys(sim.ship.fit).sort()).toEqual(Object.keys(newFitting("racer").fit).sort());
    expect(sim.ship.parts.has("spinStabilizer")).toBe(true);
  });

  it("a rebuild needs the store to be able to supply every part", () => {
    const sim = outThere();
    wreck(sim);
    for (let i = 0; i < 120 * 60 && sim.down?.stage !== "choosing"; i++) sim.step();
    // No parts at all: nothing can be made.
    const { stock } = sim.bases[0];
    for (const id of [...stock.keys()]) if (itemDef(id)?.type === "part") stock.delete(id);
    expect(sim.rebuildOffer().missing.length).toBeGreaterThan(0);
    expect(sim.chooseHull(true)).toBe(false);
  });

  it("a pirate stops counting a ship that's going up as a threat", () => {
    const sim = outThere();
    sim.setOre(sim.ship, 5);
    wreck(sim);
    expect(sim.threatens({ ...sim.ship, faction: "pirate", hull: 100 } as never, sim.ship)).toBe(false);
  });

  it("explosive modules go up with the ship and take the rest with them", () => {
    const sim = outThere();
    partOfForTest("bay").explosive = 1000;
    try {
      wreck(sim);
      for (let i = 0; i < 120 * 3; i++) sim.step();
      expect(sim.loot.length).toBe(0);
    } finally {
      delete partOfForTest("bay").explosive;
    }
  });
});

describe("turned mounts", () => {
  /** Runs `body` with the racer's mounts changed, and puts them back after. */
  function withPlaces(change: () => void, body: () => void): void {
    const was = shipFileNow();
    try {
      change();
      body();
    } finally {
      useShipFile(was);
    }
  }

  function flying(): Sim {
    const sim = docked("racer");
    // Gun 1 fires from the boxes in the bay: it gets its full ones back.
    sim.devAmmo(sim.ship);
    sim.ship.x += 2000;
    sim.ship.angle = sim.ship.prevAngle = 0;
    sim.ship.vx = sim.ship.vy = sim.ship.spin = 0;
    return sim;
  }

  it("as shipped, every thruster pushes and turns the way its control says", () => {
    // A mount may be turned off its axis for the look: it is less efficient, not broken. So this
    // asks for the job and not for the tuned number — a push mostly along the control's own axis,
    // in the right direction, and a turn that turns. Only a mount that can't do its job at all
    // fails; how well it does it is the designer's and the plan's to say, not a test's.
    const axes: Partial<Record<ThrusterRole, { x: number; y: number }>> = {
      thrusterMain: { x: 1, y: 0 },
      thrusterReverse: { x: -1, y: 0 },
      thrusterStrafeLeft: { x: 0, y: -1 },
      thrusterStrafeRight: { x: 0, y: 1 },
    };
    for (const model of ["racer", "floater"] as const) {
      const thrust = thrustOf({ ...newFitting(model), model });
      for (const role of ["thrusterReverse", "thrusterStrafeLeft", "thrusterStrafeRight"] as const) expect(thrust.has.has(role)).toBe(false);
      // Every thruster on, to see what each mount would do.
      const full = { ...newFitting(model), model };
      for (const mount of HULL_MOUNTS[model]) if (mount.role && !full.fit[mount.id]) full.fit[mount.id] = { part: "reverse", wear: 0 };
      Object.assign(thrust, thrustOf(full));
      for (const [role, axis] of Object.entries(axes) as [ThrusterRole, { x: number; y: number }][]) {
        const push = thrust.push[role]!;
        // Some force at all, and more of it where the control says than across it.
        expect(Math.hypot(push.x, push.y)).toBeGreaterThan(0.5);
        expect(push.x * axis.x + push.y * axis.y).toBeGreaterThan(0.7);
      }
      for (const role of ["thrusterRotateLeft", "thrusterRotateRight"] as const) expect(thrust.turn[role]).toBeGreaterThan(0.5);
    }
  });

  it("a main thruster turned to flame out to the left pushes the ship right", () => {
    withPlaces(
      () => (mountOf("racer", "thrusterMain")!.angle = -90),
      () => {
        // Against one coasting, so whatever else pulls on it cancels out.
        const coasting = flying();
        coasting.step();
        const sim = flying();
        sim.controls.thrust = 1;
        sim.step();
        expect(sim.ship.vy - coasting.ship.vy).toBeGreaterThan(0.1);
        expect(Math.abs(sim.ship.vx - coasting.ship.vx)).toBeLessThan((sim.ship.vy - coasting.ship.vy) * 0.01);
      },
    );
  });

  it("a turn thruster turned right round turns the ship the other way", () => {
    withPlaces(
      () => (mountOf("racer", "thrusterRotateRight")!.angle = -90),
      () => {
        const sim = flying();
        sim.controls.turn = 1;
        sim.step();
        expect(sim.ship.spin).toBeLessThan(0);
      },
    );
  });

  it("a turn thruster moved in closer to the middle turns the ship slower", () => {
    const sim = flying();
    sim.controls.turn = 1;
    sim.step();
    const full = sim.ship.spin;
    withPlaces(
      () => (mountOf("racer", "thrusterRotateRight")!.x = -0.35),
      () => {
        const closer = flying();
        closer.controls.turn = 1;
        closer.step();
        expect(closer.ship.spin).toBeCloseTo(full / 2, 9);
      },
    );
  });

  it("a gun turned to the right fires to the right", () => {
    withPlaces(
      () => (mountOf("racer", "gun")!.angle = 90),
      () => {
        const sim = flying();
        sim.controls.fire = true;
        sim.step();
        const shot = sim.shots[0];
        expect(shot.vy).toBeGreaterThan(Math.abs(shot.vx) * 10);
        expect(shot.y).toBeGreaterThan(sim.ship.y + SHIP_RADIUS);
      },
    );
  });

  it("a second main thruster mount, fitted, pushes as hard again", () => {
    const sim = flying();
    sim.controls.thrust = 1;
    sim.step();
    const one = sim.ship.vx;
    withPlaces(
      () => HULL_MOUNTS.racer.push({ ...mountOf("racer", "thrusterMain")!, id: "mainTwo", name: "Second main", y: 0.3 }),
      () => {
        const twin = flying();
        twin.ship.fit.mainTwo = { part: "racerMain", wear: 0 };
        refresh(twin.ship);
        twin.controls.thrust = 1;
        twin.step();
        expect(twin.ship.vx).toBeCloseTo(one * 2, 6);
      },
    );
  });

  it("a part goes on any mount that supports one of the mount types it fits", () => {
    const racer = { ...newFitting("racer"), model: "racer" as const };
    expect(mountsFor(racer, "bay")).toEqual(["section"]);
    withPlaces(
      () => {
        mountOf("racer", "section")!.types = [];
        mountOf("racer", "tractor")!.types.push("cargo bay");
      },
      () => expect(mountsFor(racer, "bay")).toEqual(["tractor"]),
    );
  });

  it("two gun mounts with guns on both fire two shots", () => {
    withPlaces(
      () => HULL_MOUNTS.racer.push({ ...mountOf("racer", "gun")!, id: "gunTwo", name: "Second gun", y: 0.4 }),
      () => {
        const sim = flying();
        sim.ship.fit.gunTwo = { part: "gun1", wear: 0, loaded: 20 };
        refresh(sim.ship);
        sim.controls.fire = true;
        sim.step();
        expect(sim.shots.length).toBe(2);
      },
    );
  });

  it("taking a mount away puts what was on it into the ship's bay", () => {
    const sim = docked("racer");
    withPlaces(
      () => HULL_MOUNTS.racer.splice(HULL_MOUNTS.racer.indexOf(mountOf("racer", "gun")!), 1),
      () => {
        sim.tidyMounts();
        expect(sim.ship.fit.gun).toBeUndefined();
        expect(sim.ship.hold.map((item) => item.module.part)).toContain("gun1");
      },
    );
  });

  it("a fitted cargo bay replaces the small one a hull comes with", () => {
    const sim = docked("racer");
    expect(sim.bayTotal(sim.ship)).toBe(bayCells("smallBay"));
    sim.ship.fit.section = { part: "bay", wear: 0 };
    refresh(sim.ship);
    expect(sim.bayTotal(sim.ship)).toBe(bayCells("bay"));
  });

  it("a hull without a bay carries nothing at all", () => {
    const sim = docked("racer");
    delete sim.ship.fit.section;
    refresh(sim.ship);
    expect(sim.bayTotal(sim.ship)).toBe(0);
    expect(sim.cargoSpace(sim.ship)).toBe(0);
  });
});

describe("hulls, defaults and decals", () => {
  /** Runs `body` with the ship file changed, and puts it back after. */
  function withFile(change: () => void, body: () => void): void {
    const was = shipFileNow();
    const items = itemsFileNow();
    try {
      change();
      body();
    } finally {
      useItemsFile(items);
      useShipFile(was);
    }
  }

  it("lists every hull the file ships, and each one can fly", () => {
    // The ships' hulls: the station, pirate base and deposit frames don't fly (stationArt.test.ts).
    expect([...shipModels()].sort()).toEqual(["collector", "defender", "drone", "floater", "floaterCopy", "hauler", "pirate", "racer"]);
    for (const model of shipModels()) {
      expect(newFitting(model).fit.thrusterMain).toBeDefined();
      // A bay drone is a small frame of a few parts with no computer: its pilot is in the bay (docs/drone-bay-plan.md).
      if (HULL_INFO[model].usedBy.includes("bayDrone")) continue;
      expect(HULL_MOUNTS[model].length).toBeGreaterThan(6);
      expect(newFitting(model).fit.computer).toBeDefined();
    }
  });

  it("each mount's own default part is what a bare hull comes with", () => {
    expect(hullDefaults("racer")).toEqual({
      thrusterMain: "racerMain",
      thrusterRotateLeft: "turnThrusters",
      thrusterRotateRight: "turnThrusters",
      gun: "gun1",
      computer: "basicComputer",
      section: "smallBay",
      tankLeft: "smallTank",
      tankRight: "smallTank",
    });
    withFile(
      () => (mountOf("racer", "gun")!.default = "gun2"),
      () => expect(newFitting("racer").fit.gun!.part).toBe("gun2"),
    );
    // A default that no longer fits its mount is left off.
    withFile(
      () => (mountOf("racer", "gun")!.default = "bay"),
      () => expect(newFitting("racer").fit.gun).toBeUndefined(),
    );
  });

  it("a bare hull's turret comes with the gun the mount names", () => {
    withFile(
      () => {
        const gun = mountOf("floater", "gun")!;
        gun.default = "turret";
        gun.defaultInside = ["gun2"];
      },
      () => {
        // The gun is a default of the turret's own gun mount, so every reader gets it for free.
        expect(hullDefaults("floater")["turretGun:gun"]).toBe("gun2");
        const fitting = newFitting("floater");
        expect(fitting.fit.gun!.part).toBe("turret");
        expect(fitting.fit["turretGun:gun"]!.part).toBe("gun2");
        // A new ship gets a full box in it, the turret's gun as any other gun.
        const { ship } = docked("floater");
        expect(ship.fit["turretGun:gun"]!.loaded).toBe(fullCharges("ammo", DEFAULTS));
      },
    );
  });

  it("ignores a mount's contents that don't fit, and any on a default that holds nothing", () => {
    // A bay is no gun for a turret's own mount.
    withFile(
      () => {
        const gun = mountOf("floater", "gun")!;
        gun.default = "turret";
        gun.defaultInside = ["smallBay"];
      },
      () => expect(hullDefaults("floater")["turretGun:gun"]).toBeUndefined(),
    );
    // A gun holds nothing, so what's set beside it is left alone.
    withFile(
      () => {
        const gun = mountOf("floater", "gun")!;
        gun.default = "gun2";
        gun.defaultInside = ["gun1"];
      },
      () => {
        expect(hullDefaults("floater").gun).toBe("gun2");
        expect(Object.keys(hullDefaults("floater")).some((mount) => mount.startsWith("turretGun:"))).toBe(false);
      },
    );
    // And no gun comes with a mount whose default isn't a turret at all.
    withFile(
      () => {
        const gun = mountOf("floater", "gun")!;
        gun.default = "gun1";
        gun.defaultInside = ["gun2"];
      },
      () => expect(newFitting("floater").fit["turretGun:gun"]).toBeUndefined(),
    );
  });

  it("drops what a mount's default can't hold, when the default changes", () => {
    const gun = mountOf("floater", "gun")!;
    const keep = shipFileNow();
    try {
      gun.default = "turret";
      gun.defaultInside = ["gun2"];
      pruneDefaultInside(gun);
      expect(gun.defaultInside).toEqual(["gun2"]);
      // Another default that holds nothing takes the gun with it.
      gun.default = "gun1";
      pruneDefaultInside(gun);
      expect(gun.defaultInside).toBeUndefined();
      // And so does no default at all.
      gun.default = "turret";
      gun.defaultInside = ["gun2"];
      delete gun.default;
      pruneDefaultInside(gun);
      expect(gun.defaultInside).toBeUndefined();
    } finally {
      useShipFile(keep);
    }
  });

  it("a hull's computer comes with its default programs, as far as its CPU and RAM go", () => {
    expect([...newFitting("floater").software].sort()).toEqual(["clickMove", "clickTurn"]);
    expect([...newFitting("floater").programs].sort()).toEqual(["clickMove", "clickTurn"]);
    expect(newFitting("racer").software.size).toBe(0);
    withFile(
      () => (HULL_INFO.racer.programs = ["spinStabilizer", "meters", "retro"]),
      () => {
        const racer = newFitting("racer");
        expect(racer.software.size).toBe(3);
        // Loaded in order, each that fits what's left of the basic computer.
        expect(racer.programs).toEqual(fitPrograms(["spinStabilizer", "meters", "retro"], computerBudget(racer)).kept);
      },
    );
  });

  it("the new game's ship is given the floater's programs by its hull", () => {
    const sim = docked("floater");
    expect(sim.ship.software.has("clickMove")).toBe(true);
    expect(sim.ship.programs).toContain("clickTurn");
  });

  it("keeps what each hull is used for", () => {
    expect(HULL_INFO.racer.usedBy).toContain("newGame");
    expect(HULL_INFO.pirate.usedBy).toEqual(["pirate"]);
    expect(HULL_USES).toEqual(["newGame", "sold", "traffic", "defender", "pirate", "drone", "hauler", "station", "pirateBase", "deposit", "bayDrone"]);
    expect(HULL_INFO.hauler.usedBy).toEqual(["hauler"]);
    withFile(
      () => (HULL_INFO.drone.usedBy = ["drone", "traffic"]),
      () => {
        const file = shipFileNow();
        expect(file.hullInfo!.drone.usedBy).toEqual(["drone", "traffic"]);
        useShipFile(file);
        expect(HULL_INFO.drone.usedBy).toEqual(["drone", "traffic"]);
      },
    );
  });

  it("a decal mount shows a decal part that fits it, and takes nothing real", () => {
    expect(isDecal("cockpitKite")).toBe(true);
    expect(isDecal("gun1")).toBe(false);
    const cockpit = mountOf("floater", "cockpit")!;
    expect(cockpit.decal).toBe(true);
    // It can show a decal, and every decal it offers fits it. Which shapes a hull carries is the
    // hull's look, so how many of them there are is not this test's business.
    const shown = decalChoices(cockpit);
    expect(shown.length).toBeGreaterThan(0);
    for (const id of shown) expect(mountTakes(cockpit, id)).toBe(true);
    // A wide hull takes the wide glass.
    expect(shown).toContain("cockpitBar");
    // The racer's cockpit takes the small ones only.
    expect(decalChoices(mountOf("racer", "cockpit")!).sort()).toEqual(["cockpitDome", "cockpitKite", "cockpitVisor"]);
    // Nothing real is fitted to it, and no decal goes on a real mount.
    expect(mountTakes(cockpit, "gun1")).toBe(false);
    expect(mountTakes(mountOf("floater", "gun")!, "cockpitKite")).toBe(false);
    expect(mountsFor({ ...newFitting("racer"), model: "racer" }, "cockpitKite")).toEqual([]);
    // Ships are given different ones, on a hull with more than one to give.
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) seen.add(newFitting("racer").decals!.cockpit!);
    expect(seen.size).toBeGreaterThan(1);
    // The same random numbers, the same look.
    const draws = () => {
      let n = 0;
      return () => [0.1, 0.4, 0.7, 0.95][n++ % 4];
    };
    expect(newFitting("racer", draws()).decals).toEqual(newFitting("racer", draws()).decals);
    expect(newFitting("racer", () => 0).decals!.cockpit).not.toBe(newFitting("racer", () => 0.99).decals!.cockpit);
  });

  it("a ship without a decal of its own, such as one from an old save, shows the first that fits", () => {
    const racer = { model: "racer" as const, fit: {} };
    const first = decalChoices(mountOf("racer", "cockpit")!)[0];
    expect(decalOf(racer, mountOf("racer", "cockpit")!)).toBe(first);
    // And one that no longer fits is replaced.
    expect(decalOf({ ...racer, decals: { cockpit: "cockpitBar" } }, mountOf("racer", "cockpit")!)).toBe(first);
  });

  it("a mount flagged as a decal stops taking real parts", () => {
    withFile(
      () => (mountOf("floater", "gun")!.decal = true),
      () => {
        expect(mountTakes(mountOf("floater", "gun")!, "gun1")).toBe(false);
        expect(decalChoices(mountOf("floater", "gun")!)).toEqual([]);
      },
    );
  });

  it("a bare hull keeps its look, and decal mounts aren't loose ends when mounts are tidied", () => {
    const sim = docked("racer");
    const look = sim.ship.decals!.cockpit;
    sim.tidyMounts();
    expect(sim.ship.hold).toEqual([]);
    expect(sim.ship.decals!.cockpit).toBe(look);
    // The shop's blueprints are only real gear.
    expect(sim.blueprintQueue(sim.bases[0]).some((id) => String(id).startsWith("cockpit"))).toBe(false);
  });

  it("draws every hull, with its decals, without trouble", () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, name: string) => {
        if (name === "createRadialGradient") return () => ({ addColorStop() {} });
        return () => void calls.push(name);
      },
      set: () => true,
    });
    for (const model of SHIP_MODELS) {
      const ship = { ...newFitting(model), model };
      expect(() => drawVectorShip(ctx, ship, [120, 150, 190])).not.toThrow();
    }
    expect(calls).toContain("ellipse");
  });

  it("draws the engine bell on a main thruster mount by its role, whatever the mount is called", () => {
    const shipped = shipFileNow();
    const record = () => {
      const calls: string[] = [];
      const ctx = new Proxy({} as CanvasRenderingContext2D, {
        get: (_target, name: string) => {
          if (name === "createRadialGradient" || name === "createLinearGradient") return () => ({ addColorStop() {} });
          return (...args: unknown[]) => void calls.push(`${name}(${args.map((arg) => (typeof arg === "number" ? arg.toFixed(3) : "")).join()})`);
        },
        set: () => true,
      });
      return { calls, ctx };
    };
    try {
      const plain = record();
      drawVectorShip(plain.ctx, { ...newFitting("racer", () => 0), model: "racer" }, [120, 150, 190]);
      // The same hull with its main mount renamed, as a mirrored copy of it is.
      copyHull("racer", "renamed");
      HULL_MOUNTS.renamed.find((mount) => mount.id === "thrusterMain")!.id = "mount1";
      // The same decals both times: a new fitting picks them at random otherwise.
      const ship = { ...newFitting("racer", () => 0), model: "renamed" };
      ship.fit.mount1 = ship.fit.thrusterMain;
      delete ship.fit.thrusterMain;
      const renamed = record();
      drawVectorShip(renamed.ctx, ship, [120, 150, 190]);
      expect(renamed.calls).toEqual(plain.calls);
    } finally {
      useShipFile(shipped);
    }
  });
});

describe("mounts as they draw in game", () => {
  /** Runs `body` with the ship file changed, and puts it back after. */
  function withFile(change: () => void, body: () => void): void {
    const was = shipFileNow();
    const items = itemsFileNow();
    try {
      change();
      body();
    } finally {
      useItemsFile(items);
      useShipFile(was);
    }
  }

  /** Runs `body` with a part's own art set, and puts it back after. */
  function withArt(id: PartId, art: PartArt, body: () => void): void {
    const was = PART_ART[id];
    PART_ART[id] = art;
    try {
      body();
    } finally {
      if (was) PART_ART[id] = was;
      else delete PART_ART[id];
    }
  }

  it("a mount's transparency and draw order carry through a ship file round trip", () => {
    withFile(
      () => {
        const gun = mountOf("racer", "gun")!;
        gun.alpha = 0.5;
        gun.order = -1;
        // A mount at rest keeps neither: they're only kept when they say something.
        delete mountOf("racer", "computer")!.alpha;
        delete mountOf("racer", "computer")!.order;
      },
      () => {
        const file = shipFileNow();
        expect(file.hulls.racer.mounts.find((mount) => mount.id === "gun")).toMatchObject({ alpha: 0.5, order: -1 });
        useShipFile(file);
        expect(mountOf("racer", "gun")).toMatchObject({ alpha: 0.5, order: -1 });
        expect(file.hulls.racer.mounts.find((mount) => mount.id === "computer")).not.toHaveProperty("alpha");
        expect(file.hulls.racer.mounts.find((mount) => mount.id === "computer")).not.toHaveProperty("order");
      },
    );
  });

  it("draws a mount under the hull when its order is below zero, and see-through when it's faded", () => {
    const calls: string[] = [];
    // Every fade the draw sets, in order. Which mount draws last is the hull's business, so the
    // test looks for the fade rather than assuming where in the stack it lands.
    const fades: number[] = [];
    let alpha = 1;
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, name: string) => {
        if (name === "createRadialGradient") return () => ({ addColorStop() {} });
        if (name === "globalAlpha") return alpha;
        return () => void calls.push(name);
      },
      set: (_target, name: string, value) => {
        if (name === "globalAlpha") fades.push((alpha = value as number));
        return true;
      },
    });
    withFile(
      () => {
        mountOf("racer", "gun")!.order = -1;
        mountOf("racer", "thrusterMain")!.alpha = 0.5;
      },
      () => {
        const ship = { ...newFitting("racer"), model: "racer" as const };
        drawVectorShip(ctx, ship, [120, 150, 190]);
        // The gun went under the hull: it drew before the hull's own path.
        expect(calls.indexOf("translate")).toBeLessThan(calls.indexOf("clip"));
        // A faded part draws see-through, and every fade stays inside 0 to 1.
        expect(fades).toContain(0.5);
        expect(Math.min(...fades)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...fades)).toBeLessThanOrEqual(1);
      },
    );
  });

  it("a cargo bay takes its mount's transparency", () => {
    const spot = HULL_MOUNTS.racer.find((mount) => mount.types.includes("cargo bay"))!;
    withFile(
      () => (spot.alpha = 0.4),
      () => expect(bayBox({ ...newFitting("racer"), model: "racer" as const }).alpha).toBeCloseTo(0.4, 5),
    );
  });

  it("a tank and a bay take their own part's colours", () => {
    const ship = { ...newFitting("racer"), model: "racer" as const };
    const bay = bayBox(ship);
    expect(bay.part).not.toBeNull();
    // A context that records the colours drawn in, and nothing else.
    const styles: string[] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: () => () => {},
      set: (_target, name: string, value) => {
        if (name === "fillStyle" || name === "strokeStyle") styles.push(String(value));
        return true;
      },
    });
    withArt("smallTank", { metal: "#204060", rim: "#ff0000" }, () => {
      drawTanks(ctx, tankBoxes(ship, 1));
      // The frame in the tank's own edge colour, the well in its metal, kept dark so the level reads.
      expect(styles).toContain("rgba(255,0,0,0.75)");
      expect(styles).toContain("rgba(19,32,48,0.8)");
    });
    withArt(bay.part!, { rim: "#00ff00" }, () => {
      styles.length = 0;
      drawBay(ctx, bayBox(ship));
      expect(styles).toContain("rgba(0,255,0,0.9)");
    });
  });

  it("a tank's fuel sits at its back and goes dark from the front", () => {
    const calls: [string, number[]][] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, name: string) => (...args: number[]) => void calls.push([name, args]),
      set: () => true,
    });
    // Half full: the well first, then the fuel in it.
    drawTanks(ctx, [{ x: 0, y: 0, angle: 0, w: 3.7, h: 2.7, capacity: 10, fill: 0.5, alpha: 1 }]);
    const [x, y, w, h] = calls.filter(([name]) => name === "fillRect")[1][1];
    // Against the back of the box, half its inner length, so the front half is what's dark.
    expect(x).toBeCloseTo(-1.5, 5);
    expect(x + w).toBeCloseTo(0, 5);
    // The whole of its height, rather than a level across it.
    expect(h).toBeCloseTo(2, 5);
    expect(y).toBeCloseTo(-1, 5);
  });

  it("a tank and a bay take their own part's art: its stretch and its fade", () => {
    const ship = { ...newFitting("racer"), model: "racer" as const };
    const bay = bayBox(ship);
    expect(bay.part).not.toBeNull();
    const plain: PartArt = { scaleX: 1, scaleY: 1, alpha: 1 };
    const tall: PartArt = { scaleX: 2, scaleY: 3, alpha: 0.5 };
    // Measured from art that draws plainly, so whatever art the file gives these parts sets no ratio.
    withArt("smallTank", plain, () =>
      withArt(bay.part!, plain, () => {
        const tank = tankBoxes(ship, 1)[0];
        const bayPlain = bayBox(ship);
        withArt("smallTank", tall, () =>
          withArt(bay.part!, tall, () => {
            const wider = tankBoxes(ship, 1)[0];
            expect(wider.w / tank.w).toBeCloseTo(2, 5);
            expect(wider.h / tank.h).toBeCloseTo(3, 5);
            expect(wider.alpha).toBeCloseTo(tank.alpha * 0.5, 5);
            const bigger = bayBox(ship);
            expect(bigger.w / bayPlain.w).toBeCloseTo(2, 5);
            expect(bigger.h / bayPlain.h).toBeCloseTo(3, 5);
            expect(bigger.alpha).toBeCloseTo(bayPlain.alpha * 0.5, 5);
          }),
        );
      }),
    );
  });
});

describe("the stats of hulls and parts", () => {
  /** Runs `body` with the ship file changed, and puts it back after. */
  function withFile(change: () => void, body: () => void): void {
    const was = shipFileNow();
    const items = itemsFileNow();
    try {
      change();
      body();
    } finally {
      useItemsFile(items);
      useShipFile(was);
    }
  }

  it("a hull falls back on the game's own stats until it has its own", () => {
    expect(hullMax("racer")).toBe(MAX_HULL);
    expect(hullMax("floater")).toBe(MAX_HULL);
    withFile(
      () => (HULL_INFO.racer.hull = 250),
      () => {
        expect(hullMax("racer")).toBe(250);
        const file = shipFileNow();
        expect(file.hullInfo!.racer.hull).toBe(250);
        useShipFile(file);
        expect(hullMax("racer")).toBe(250);
        // A file without the stat clears it again.
        useShipFile({ ...file, hullInfo: { ...file.hullInfo!, racer: { programs: [], loadouts: [], usedBy: [] } } });
        expect(hullMax("racer")).toBe(MAX_HULL);
      },
    );
  });

  it("a hull's loadouts read defensively: a name, known programs only, and no repeats", () => {
    const file = shipFileNow();
    const info = { programs: [], usedBy: [], loadouts: [
      { name: "mining", core: ["clickMove", "noSuchProgram", "clickMove"], comfort: ["meters", "targeting"] },
      { name: "", core: ["meters"] },
      { core: ["meters"] },
    ] };
    try {
      useShipFile({ ...file, hullInfo: { ...file.hullInfo!, racer: info as unknown as HullInfo } });
      expect(HULL_INFO.racer.loadouts).toEqual([{ name: "mining", core: ["clickMove"], comfort: ["meters", "targeting"] }]);
    } finally {
      useShipFile(file);
    }
  });

  it("a hull's price and weight are its own, over the game's tuning", () => {
    const sim = docked("racer");
    const weight = sim.shipWeight(sim.ship);
    // The price set in the designer is the bare frame's; with none, the tuning's stands in.
    expect(sim.worth({ frame: "racer" })).toBe(DEFAULTS.rebuildCost);
    withFile(
      () => {
        HULL_INFO.racer.price = 999;
        HULL_INFO.racer.weight = 3;
      },
      () => {
        expect(sim.worth({ frame: "racer" })).toBe(999);
        expect(sim.shipWeight(sim.ship)).toBeCloseTo(weight + 2, 5);
      },
    );
  });

  it("a definition's edited stats carry in its item, and reset to the shipped ones when it's thrown away", () => {
    const shipped = partOfForTest("bay").weight;
    withFile(
      () => (partOfForTest("bay").weight = shipped + 0.5),
      () => {
        expect(partOfForTest("bay").weight).toBe(shipped + 0.5);
        const file = itemsFileNow();
        expect(file.items.find((item) => item.id === "bay")?.weight).toBe(shipped + 0.5);
        // Putting the file in play keeps the change; resetting the definition puts the shipped one back.
        useItemsFile(file);
        expect(partOfForTest("bay").weight).toBe(shipped + 0.5);
        resetPartStats("bay");
        expect(partOfForTest("bay").weight).toBe(shipped);
        // The ship file keeps no stats of a definition's.
        expect(shipFileNow().partStats?.bay).toBeUndefined();
      },
    );
  });

  it("a part's art carries in the ship file, and the code's drawing stands until it differs", () => {
    // Whatever art the file ships with is the baseline: only the parts this test touches change.
    const shipped = JSON.parse(JSON.stringify(shipFileNow().partArt ?? {})) as Record<string, PartArt>;
    withFile(
      () => {
        PART_ART.bay = { scaleX: 1.5, scaleY: 0.8, alpha: 0.6, metal: "#ff0000", rim: "#00ff00" };
        // Nothing but what differs is kept: a value the code already draws is dropped.
        PART_ART.gun1 = { scaleX: 1 } as PartArt;
      },
      () => {
        const file = shipFileNow();
        expect(file.partArt!.bay).toEqual({ scaleX: 1.5, scaleY: 0.8, alpha: 0.6, metal: "#ff0000", rim: "#00ff00" });
        expect(file.partArt!.gun1).toBeUndefined();
        // The file puts it back, the same way round.
        useShipFile(file);
        expect(PART_ART.bay).toEqual({ scaleX: 1.5, scaleY: 0.8, alpha: 0.6, metal: "#ff0000", rim: "#00ff00" });
        // A part the code draws plainly keeps nothing, and resetting one puts it back.
        expect(PART_ART.smallBay).toBeUndefined();
        resetPartArt("bay");
        expect(PART_ART.bay).toBeUndefined();
        expect(shipFileNow().partArt ?? {}).toEqual(shipped);
      },
    );
  });

  it("a part's art reads defensively: a size out of range and a colour that isn't one are left out", () => {
    const keep = shipFileNow();
    try {
      useShipFile({
        ...keep,
        partArt: { bay: { scaleX: 99, scaleY: 0, alpha: 2, metal: "red", rim: "#12345" }, gun1: { scaleY: 2 } },
      });
      expect(PART_ART.bay).toBeUndefined();
      expect(PART_ART.gun1).toEqual({ scaleY: 2 });
    } finally {
      useShipFile(keep);
    }
  });

  it("a module's shape, price and icon are its item's: the ship file leaves them alone", () => {
    const keep = shipFileNow();
    try {
      const price = partOfForTest("bay").price;
      const edited = { ...keep, partStats: { ...keep.partStats, bay: { price: price + 50, shape: { w: 1, h: 1 } } } };
      useShipFile(edited);
      expect(partOfForTest("bay").price).toBe(price);
      expect(partOfForTest("bay").shape).toEqual({ w: 2, h: 3 });
      expect(shipFileNow().partStats?.bay).toBeUndefined();
    } finally {
      useShipFile(keep);
    }
  });
});

describe("a turret draws as a circle with its gun on it", () => {
  /** A canvas context that records the calls made on it, and the numbers passed. */
  function recorder(): { ctx: CanvasRenderingContext2D; calls: [string, number[]][] } {
    const calls: [string, number[]][] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, name: string) => (...args: number[]) => void calls.push([name, args]),
      set: () => true,
    });
    return { ctx, calls };
  }

  it("turns the gun to the aim angle, on the turret's own spot and after the circle", () => {
    const { ctx, calls } = recorder();
    drawTurret(ctx, { x: 6, y: -12, angle: Math.PI / 2, scale: 1, gun: { part: "gun1", wear: 0 } });
    expect(calls.find(([name]) => name === "translate")![1]).toEqual([6, -12]);
    const turns = calls.filter(([name]) => name === "rotate");
    expect(turns).toHaveLength(1);
    expect(turns[0][1][0]).toBeCloseTo(Math.PI / 2, 5);
    // The disk is drawn where it stands, before the gun turns on it.
    const disk = calls.findIndex(([name, args]) => name === "arc" && args[2] > 1);
    expect(disk).toBeGreaterThan(-1);
    expect(disk).toBeLessThan(calls.indexOf(turns[0]));
  });

  it("draws the circle alone when no gun is fitted, and keeps the mount's scale", () => {
    const { ctx, calls } = recorder();
    drawTurret(ctx, { x: 0, y: 0, angle: 0, scale: 2, gun: null });
    expect(calls.some(([name]) => name === "rotate")).toBe(false);
    const disk = calls.find(([name]) => name === "arc")!;
    // Twice the mount's size, twice the circle.
    expect(disk[1][2]).toBeCloseTo(8.4, 5);
  });

  it("stretches its base as its own part's art says, and the gun is left to its own", () => {
    const { ctx, calls } = recorder();
    const was = PART_ART.turret;
    PART_ART.turret = { scaleX: 2, scaleY: 0.5 };
    try {
      drawTurret(ctx, { x: 0, y: 0, angle: 0, scale: 1, part: "turret", gun: { part: "gun1", wear: 0 } });
    } finally {
      if (was) PART_ART.turret = was;
      else delete PART_ART.turret;
    }
    // The base is drawn stretched, and put back before the gun turns on it.
    const stretch = calls.findIndex(([name, args]) => name === "scale" && args[0] === 2 && args[1] === 0.5);
    const disk = calls.findIndex(([name, args]) => name === "arc" && args[2] > 1);
    const turn = calls.findIndex(([name]) => name === "rotate");
    expect(stretch).toBeGreaterThan(-1);
    expect(stretch).toBeLessThan(disk);
    expect(disk).toBeLessThan(turn);
  });

  it("fades its base as its own part's art says, and leaves the gun to its own", () => {
    // The fade comes and goes inside its own save, before the gun turns on the base.
    const calls: [string, number[]][] = [];
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, name: string) => (name === "globalAlpha" ? 1 : (...args: number[]) => void calls.push([name, args])),
      set: (_target, name: string, value) => {
        if (name === "globalAlpha") calls.push([name, [value as number]]);
        return true;
      },
    });
    const was = PART_ART.turret;
    PART_ART.turret = { alpha: 0.4 };
    try {
      drawTurret(ctx, { x: 0, y: 0, angle: 0, scale: 1, part: "turret", gun: { part: "gun1", wear: 0 } });
    } finally {
      if (was) PART_ART.turret = was;
      else delete PART_ART.turret;
    }
    const faded = calls.findIndex(([name, args]) => name === "globalAlpha" && args[0] === 0.4);
    const turn = calls.findIndex(([name]) => name === "rotate");
    const closed = calls.findIndex(([name], i) => i > faded && name === "restore");
    expect(faded).toBeGreaterThan(-1);
    expect(closed).toBeGreaterThan(faded);
    expect(closed).toBeLessThan(turn);
  });
});

describe("a hull reddens by its share of its own hull", () => {
  const grey: [number, number, number] = [200, 215, 235];

  it("a whole hull is its own colour, whatever its maximum", () => {
    expect(hullTint(grey, 100, 100)).toEqual(grey);
    expect(hullTint(grey, 300, 300)).toEqual(grey);
  });

  it("the same share of a bigger hull reads the same", () => {
    expect(hullTint(grey, 150, 300)).toEqual(hullTint(grey, 50, 100));
    expect(hullTint(grey, 150, 300)).toEqual([228, 155, 160]);
  });

  it("a wreck is as red as it goes, and never past", () => {
    expect(hullTint(grey, 0, 300)).toEqual([255, 95, 85]);
    // Nothing going spare, and nothing over the top of a colour.
    expect(hullTint(grey, 320, 300)).toEqual(grey);
    expect(hullTint(grey, -50, 300)).toEqual([255, 95, 85]);
  });
});

describe("the bay's grid", () => {
  /** A docked racer with its small bay (2 across, 5 down, front up, the whole top row its entry) and spare guns in its locker. */
  function withSpareGun(): Sim {
    const sim = docked("racer");
    sim.setOre(sim.ship, 0);
    for (let i = 0; i < 2; i++) sim.putInLocker(sim.baseAt()!, { part: "gun2", wear: 0 });
    return sim;
  }

  it("an item takes exactly its cells from the ore's room, and a sealed pocket takes its own too", () => {
    const sim = withSpareGun();
    const { ship } = sim;
    expect(sim.cargoSpace(ship)).toBe(10);
    expect(sim.toHold(ship, { at: "locker", index: 0 }, { x: 0, y: 3, turned: false })).toBe(true);
    expect(sim.cargoSpace(ship)).toBe(8);
    // Turned across the bay above the first, the second gun seals off the two cells beside it.
    expect(sim.toHold(ship, { at: "locker", index: 0 }, { x: 0, y: 2, turned: true })).toBe(true);
    expect(sim.cargoSpace(ship)).toBe(4);
  });

  it("a blocked entry leaves no room for ore, and the tractor lets go", () => {
    const sim = docked("floater");
    const { ship } = sim;
    sim.setOre(ship, 0);
    sim.devSet(ship, "tractor", true);
    expect(sim.tractorOn(ship)).toBe(true);
    sim.putInLocker(sim.baseAt()!, { part: "gun2", wear: 0 });
    // Turned across the top row, it covers both cells of the entry.
    expect(sim.toHold(ship, { at: "locker", index: 0 }, { x: 0, y: 0, turned: true })).toBe(true);
    expect(sim.cargoSpace(ship)).toBe(0);
    expect(sim.tractorOn(ship)).toBe(false);
  });

  it("refuses an item that touches no wall and no chain of items that does", () => {
    const sim = docked("racer");
    const { ship } = sim;
    sim.setOre(ship, 0);
    sim.devSet(ship, "bay", true);
    // The bay is 4 across, 5 down: a single cell at 1,2 touches no wall.
    sim.putInLocker(sim.baseAt()!, { part: "flightComputer", wear: 0 });
    sim.putInLocker(sim.baseAt()!, { part: "gun2", wear: 0 });
    expect(sim.toHold(ship, { at: "locker", index: 0 }, { x: 1, y: 2, turned: false })).toBe(false);
    expect(sim.toHold(ship, { at: "locker", index: 1 }, { x: 1, y: 3, turned: false })).toBe(true);
    expect(sim.toHold(ship, { at: "locker", index: 0 }, { x: 1, y: 2, turned: false })).toBe(true);
  });

  it("refuses to take out an item that holds another up, and says which", () => {
    const sim = docked("racer");
    const { ship } = sim;
    sim.setOre(ship, 0);
    sim.devSet(ship, "bay", true);
    sim.putInLocker(sim.baseAt()!, { part: "gun2", wear: 0 });
    sim.putInLocker(sim.baseAt()!, { part: "flightComputer", wear: 0 });
    sim.toHold(ship, { at: "locker", index: 0 }, { x: 1, y: 3, turned: false });
    sim.toHold(ship, { at: "locker", index: 0 }, { x: 1, y: 2, turned: false });
    expect(sim.floatingWithout(ship, 0).map((item) => item.part)).toEqual(["flightComputer"]);
    expect(sim.toLocker(ship, { at: "hold", index: 0 })).toBe(false);
    expect(sim.sellItem(ship, { at: "hold", index: 0 })).toBe(false);
    expect(sim.toLocker(ship, { at: "hold", index: 1 })).toBe(true);
    expect(sim.toLocker(ship, { at: "hold", index: 0 })).toBe(true);
  });

  it("needs cells of its own, with the ore already aboard staying where it is", () => {
    const sim = withSpareGun();
    const { ship } = sim;
    sim.setOre(ship, 9);
    expect(sim.cargoSpace(ship)).toBe(1);
    // What's left is on the way in, where only a piece of ore sits.
    expect(sim.toHold(ship, { at: "locker", index: 0 })).toBe(false);
    sim.setOre(ship, 0);
    expect(sim.toHold(ship, { at: "locker", index: 0 })).toBe(true);
    expect(sim.oreIn(ship)).toBe(0);
  });

  it("a bigger bay carries what the old one held", () => {
    const sim = withSpareGun();
    const { ship } = sim;
    sim.toHold(ship, { at: "locker", index: 0 });
    sim.devSet(ship, "largeBay", true);
    expect(ship.hold.map((item) => item.module.part)).toEqual(["gun2"]);
    expect(sim.cargoSpace(ship)).toBe(48);
  });
});

describe("buying a bay (S-44)", () => {
  /** A docked racer whose bay mount holds a bay you bought, not the hull's own. */
  function withBay(id: "bay" | "largeBay"): Sim {
    const sim = docked("racer");
    sim.setOre(sim.ship, 0);
    sim.devSet(sim.ship, id, true);
    return sim;
  }

  it("a bigger bay bought swaps the smallest one out, and the cargo comes with it", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const base = sim.baseAt()!;
    sim.setOre(ship, 6);
    expect(sim.whereBuyGoes(ship, "bay")).toBe("swap");
    expect(sim.baySwap(ship, "bay")!.part).toBe("smallBay");
    expect(buyNow(sim, ship, "bay")).toBe(true);
    expect(ship.fit.section!.part).toBe("bay");
    // The cargo moved over, all of it in the bay the new one makes.
    expect(sim.oreIn(ship)).toBe(6);
    expect(ship.hold.every((item) => item.bay === "section")).toBe(true);
    expect(sim.bayTotal(ship)).toBe(bayCells("bay"));
    // The bay it swapped out goes into the locker here (S-44), the hull's own small bay included.
    expect(sim.lockerAt(base).items.map((item) => item.module.part)).toEqual(["smallBay"]);
    expect(sim.buyRefused).toBeNull();
  });

  it("a bay that adds no room goes in the bay as before, never over a bigger one", () => {
    const sim = withBay("largeBay");
    const { ship } = sim;
    expect(sim.whereBuyGoes(ship, "bay")).toBe("hold");
    expect(sim.baySwap(ship, "bay")).toBeNull();
    expect(buyNow(sim, ship, "bay")).toBe(true);
    expect(ship.fit.section!.part).toBe("largeBay");
    expect(ship.hold.map((item) => item.module.part)).toEqual(["bay"]);
  });

  it("the bay you bought goes to the locker here, and into the new bay when the locker is full", () => {
    const sim = withBay("bay");
    const { ship } = sim;
    const base = sim.baseAt()!;
    expect(sim.baySwap(ship, "largeBay")!.to).toBe("locker");
    expect(buyNow(sim, ship, "largeBay")).toBe(true);
    expect(ship.fit.section!.part).toBe("largeBay");
    expect(sim.lockerAt(base).items.map((item) => item.module.part)).toContain("bay");

    const crowded = withBay("bay");
    const store = crowded.baseAt()!;
    // Fill the locker right up, so the old bay has nowhere to go but the bigger new one.
    while (crowded.putInLocker(store, { part: "gun2", wear: 0 })) {
      // One more box.
    }
    const filled = crowded.lockerAt(store).items.length;
    expect(crowded.baySwap(crowded.ship, "largeBay")!.to).toBe("hold");
    expect(buyNow(crowded, crowded.ship, "largeBay")).toBe(true);
    expect(crowded.ship.fit.section!.part).toBe("largeBay");
    expect(crowded.ship.hold.map((item) => item.module.part)).toContain("bay");
    expect(crowded.lockerAt(store).items.length).toBe(filled);
  });

  it("ore leaves nearest the entry first, not in the hold's own order", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const ore = (x: number, y: number) => ({ module: { part: "ore" as PartId, wear: 0 }, x, y, turned: false, bay: "section" });
    // Two pieces that hold nothing up: one against the bottom, one just inside the entry.
    ship.hold.push(ore(0, 4), ore(1, 1));
    // Docked, the station takes them one at a time: the one by the way in goes first.
    for (let i = 0; i < 13; i++) sim.step();
    expect(ship.hold.filter((item) => isOreItem(item.module.part)).map((item) => `${item.x},${item.y}`)).toEqual(["0,4"]);
    for (let i = 0; i < 13; i++) sim.step();
    expect(sim.oreIn(ship)).toBe(0);
  });
});

describe("several bays", () => {
  /**
   * A docked racer given a second cargo bay mount far behind its own, with a small bay on it.
   * Built here, not read from the shipped hulls, which are the user's and change.
   */
  function twoBays(body: (sim: Sim, front: string, back: string) => void): void {
    const was = shipFileNow();
    try {
      const front = mountOf("racer", "section")!;
      HULL_MOUNTS.racer.push({ ...front, id: "backBay", name: "Back bay", x: front.x - 20, y: 0, default: undefined });
      const sim = docked("racer");
      sim.setOre(sim.ship, 0);
      sim.ship.fit.backBay = { part: "smallBay", wear: 0 };
      refresh(sim.ship);
      body(sim, front.id, "backBay");
    } finally {
      useShipFile(was);
    }
  }
  const cellsOf = (sim: Sim, mount: string) => {
    const grid = sim.bayOf(sim.ship, mount)!;
    return grid.w * grid.h;
  };
  const inBay = (sim: Sim, mount: string) => sim.ship.hold.filter((item) => item.bay === mount);

  it("lists its bays front to back, and its room is the sum of both", () => {
    twoBays((sim, front, back) => {
      expect(sim.bays(sim.ship).map((bay) => bay.mount)).toEqual([front, back]);
      expect(sim.bayTotal(sim.ship)).toBe(cellsOf(sim, front) + cellsOf(sim, back));
      expect(sim.cargoSpace(sim.ship)).toBe(cellsOf(sim, front) + cellsOf(sim, back));
    });
  });

  it("ore fills the front bay, then overflows into the back one", () => {
    twoBays((sim, front, back) => {
      const frontRoom = cellsOf(sim, front);
      expect(sim.placeInBay(sim.ship, "ore" as PartId, frontRoom)).toBe(frontRoom);
      expect(inBay(sim, front)).toHaveLength(frontRoom);
      expect(inBay(sim, back)).toHaveLength(0);
      expect(sim.placeInBay(sim.ship, "ore" as PartId, 2)).toBe(2);
      expect(inBay(sim, back)).toHaveLength(2);
      expect(sim.oreIn(sim.ship)).toBe(frontRoom + 2);
    });
  });

  it("ore scooped in flight with the front bay full comes in loose through the back one", () => {
    twoBays((sim, front, back) => {
      const { ship } = sim;
      sim.placeInBay(ship, "ore" as PartId, cellsOf(sim, front));
      ship.x = ship.px = ship.x + 2000;
      ship.vx = ship.vy = 0;
      const ore: Loose = { x: ship.x, y: ship.y, px: ship.x, py: ship.y, vx: 0, vy: 0, kind: 0, item: "ore" as PartId, wear: 0, count: 1 };
      sim.ores.push(ore);
      for (let i = 0; i < 10 && sim.ores.includes(ore); i++) sim.step();
      expect(sim.ores).not.toContain(ore);
      expect(inBay(sim, front)).toHaveLength(cellsOf(sim, front));
      expect(sim.looseIn(ship, back).map((block) => block.module.part)).toEqual(["ore"]);
    });
  });

  it("each bay fills from its own entry: a blocked front entry sends ore to the back", () => {
    twoBays((sim, front, back) => {
      const grid = sim.bayOf(sim.ship, front)!;
      sim.putInLocker(sim.baseAt()!, { part: "gun2", wear: 0 });
      // Turned across the top row of the front bay, over its entry.
      expect(sim.toHold(sim.ship, { at: "locker", index: 0 }, { x: grid.entry.x, y: 0, turned: true, bay: front })).toBe(true);
      expect(sim.cargoSpace(sim.ship)).toBe(cellsOf(sim, back));
      expect(sim.placeInBay(sim.ship, "ore" as PartId, 1)).toBe(1);
      expect(inBay(sim, back).map((item) => item.module.part)).toEqual(["ore"]);
    });
  });

  it("a destroyed back bay lets only its own items drift out", () => {
    twoBays((sim, front, back) => {
      sim.placeInBay(sim.ship, "ore" as PartId, cellsOf(sim, front) + 3);
      const frontHeld = inBay(sim, front).length;
      const { ship } = sim;
      ship.angle = 0;
      ship.x += 2000;
      const ores = sim.ores.length;
      const backMount = mountOf("racer", back)!;
      sim.damageModule(ship, backMount.x * SHIP_RADIUS, backMount.y * SHIP_RADIUS, sim.tuning.moduleToughness * 10);
      expect(ship.fit[back]!.wear).toBe(1);
      expect(inBay(sim, back)).toHaveLength(0);
      expect(inBay(sim, front)).toHaveLength(frontHeld);
      expect(sim.ores.length - ores).toBe(3);
      expect(sim.cargoSpace(ship)).toBe(0);
    });
  });

  it("docked, an item drags from one bay to the other", () => {
    twoBays((sim, front, back) => {
      sim.putInLocker(sim.baseAt()!, { part: "gun2", wear: 0 });
      expect(sim.toHold(sim.ship, { at: "locker", index: 0 })).toBe(true);
      expect(sim.ship.hold[0].bay).toBe(front);
      const grid = sim.bayOf(sim.ship, back)!;
      // Against the back wall of the back bay.
      expect(sim.toHold(sim.ship, { at: "hold", index: 0 }, { x: 0, y: grid.h - 1, turned: true, bay: back })).toBe(true);
      expect(sim.ship.hold).toHaveLength(1);
      expect(sim.ship.hold[0].bay).toBe(back);
      expect(sim.cargoSpace(sim.ship)).toBe(cellsOf(sim, front) + cellsOf(sim, back) - 2);
    });
  });

  it("a save from before several bays loads its hold into the first bay", () => {
    twoBays((sim, front) => {
      sim.placeInBay(sim.ship, "ore" as PartId, 3);
      // As an older save kept it: no bay on any item.
      sim.ship.hold = sim.ship.hold.map(({ bay: _bay, ...item }) => item);
      const into = docked("racer");
      roundTrip(sim, into);
      expect(into.ship.hold).toHaveLength(3);
      expect(into.ship.hold.every((item) => item.bay === front)).toBe(true);
    });
  });
});

describe("lockers and station storage", () => {
  it("every base gives a free locker of the tuned size", () => {
    const sim = docked("racer");
    const locker = sim.lockerAt(sim.baseAt()!);
    expect(locker.rows).toBe(sim.tuning.lockerFreeRows);
    expect(sim.lockerGrid(locker)).toEqual({ w: sim.tuning.lockerWidth, h: sim.tuning.lockerFreeRows });
  });

  it("a row costs credits and the station's storage", () => {
    const sim = docked("racer");
    const base = sim.baseAt()!;
    const credits = sim.ship.credits;
    const free = sim.storageFree(base);
    expect(sim.buyLockerRow()).toBe(true);
    expect(sim.lockerAt(base).rows).toBe(sim.tuning.lockerFreeRows + 1);
    expect(sim.ship.credits).toBe(credits - sim.tuning.lockerRowPrice);
    expect(sim.storageFree(base)).toBe(free - sim.tuning.lockerWidth);
  });

  it("a full station refuses a row", () => {
    const sim = docked("racer");
    const base = sim.baseAt()!;
    sim.tuning.stationStorage = sim.storageUsed(base) + sim.tuning.lockerWidth - 1;
    const credits = sim.ship.credits;
    expect(sim.buyLockerRow()).toBe(false);
    expect(sim.ship.credits).toBe(credits);
    expect(sim.lockerAt(base).rows).toBe(sim.tuning.lockerFreeRows);
  });

  it("a whole module sold to a full station is broken down", () => {
    const sim = docked("racer");
    const base = sim.baseAt()!;
    sim.putInLocker(base, { part: "gun2", wear: 0 });
    sim.putInLocker(base, { part: "gun2", wear: 0 });
    expect(sim.sellItem(sim.ship, { at: "locker", index: 0 })).toBe(true);
    expect(sim.stockOf(base, "gun2")).toBe(1);
    sim.tuning.stationStorage = sim.storageUsed(base);
    const credits = sim.ship.credits;
    expect(sim.sellItem(sim.ship, { at: "locker", index: 0 })).toBe(true);
    expect(sim.stockOf(base, "gun2")).toBe(1);
    expect(sim.ship.credits).toBeGreaterThan(credits);
  });

  it("a locker takes only what fits on its grid", () => {
    const sim = docked("racer");
    const base = sim.baseAt()!;
    // 6 by 2: three large bays don't fit, three tractors do.
    expect(sim.putInLocker(base, { part: "largeBay", wear: 0 })).toBe(false);
    for (let i = 0; i < 3; i++) expect(sim.putInLocker(base, { part: "tractor", wear: 0 })).toBe(true);
    expect(sim.putInLocker(base, { part: "turnThrusters", wear: 0 })).toBe(false);
  });

  it("a move that would overfill the locker is refused, and nothing changes", () => {
    const sim = docked("racer");
    const base = sim.baseAt()!;
    for (let i = 0; i < 3; i++) sim.putInLocker(base, { part: "tractor", wear: 0 });
    expect(sim.toLocker(sim.ship, { at: "mount", mount: "gun" })).toBe(false);
    expect(sim.ship.fit.gun!.part).toBe("gun1");
    expect(sim.lockerAt(base).items.length).toBe(3);
  });
});

describe("buying, WoW style", () => {
  it("goes on an empty mount it fits first", () => {
    const sim = docked("racer");
    expect(buyNow(sim, sim.ship, "strafe")).toBe(true);
    expect(sim.ship.fit.thrusterStrafeLeft!.part).toBe("strafe");
    expect(sim.ship.fit.thrusterStrafeRight!.part).toBe("strafe");
    expect(sim.buyRefused).toBeNull();
  });

  it("never takes a fitted part off: with the mount filled, it goes in the bay", () => {
    const sim = docked("racer");
    const { ship } = sim;
    expect(sim.whereBuyGoes(ship, "gun2")).toBe("hold");
    expect(buyNow(sim, ship, "gun2")).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun1");
    expect(ship.hold.map((item) => item.module.part)).toEqual(["gun2"]);
    expect(ship.credits).toBe(10000 - sim.partPrice("gun2"));
    // Then a swap on the ship screen puts it on, and the old one goes where the new one was.
    expect(sim.fitItem(ship, { at: "hold", index: 0 })).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun2");
    expect(ship.hold.map((item) => item.module.part)).toEqual(["gun1"]);
  });

  it("with the bay full too, it goes in the locker here", () => {
    const sim = docked("racer");
    const { ship } = sim;
    sim.setOre(ship, 10);
    expect(sim.cargoSpace(ship)).toBe(0);
    expect(sim.whereBuyGoes(ship, "gun2")).toBe("locker");
    expect(buyNow(sim, ship, "gun2")).toBe(true);
    expect(sim.oreIn(ship)).toBe(10);
    expect(sim.lockerAt(sim.baseAt()!).items.map((item) => item.module.part)).toEqual(["gun2"]);
  });

  it("with no room anywhere, it's refused and says why", () => {
    const sim = docked("racer");
    const { ship } = sim;
    sim.setOre(ship, 10);
    for (let i = 0; i < 3; i++) sim.putInLocker(sim.baseAt()!, { part: "tractor", wear: 0 });
    const credits = ship.credits;
    expect(sim.whereBuyGoes(ship, "gun2")).toBeNull();
    expect(buyNow(sim, ship, "gun2")).toBe(false);
    expect(sim.buyRefused).toBe("No room on the ship or in your locker here");
    expect(ship.credits).toBe(credits);
    expect(ship.fit.gun!.part).toBe("gun1");
    // A later buy that goes through clears it.
    expect(buyNow(sim, ship, "strafe")).toBe(true);
    expect(sim.buyRefused).toBeNull();
  });

  it("sells a program at a station with none of its services' parts, where a drone is out of reach", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const base = sim.baseAt()!;
    // Nothing for a service to spend: a program costs the station none of this.
    for (const id of sim.serviceItems()) base.stock.set(id, 0);
    base.partCarry = new Map();
    expect(sim.hasPartsFor(sim.tuning.dronePrice)).toBe(false);
    expect(buyNow(sim, ship, "spinStabilizer")).toBe(true);
    expect(ship.software.has("spinStabilizer")).toBe(true);
    expect(sim.serviceItems().map((id) => sim.stockOf(base, id))).toEqual(sim.serviceItems().map(() => 0));
    expect(ship.credits).toBe(10000 - sim.partPrice("spinStabilizer"));
    expect(sim.buyDrone(ship)).toBeNull();
  });

  it("a pair goes in the bay or the locker together", () => {
    const sim = docked("racer");
    const { ship } = sim;
    buyNow(sim, ship, "strafe");
    expect(buyNow(sim, ship, "strafe")).toBe(false);
    // Owned already: the shop sells it back instead. A spare pair comes from the store by
    // taking one off, then buying again.
    expect(sim.toLocker(ship, { at: "mount", mount: "thrusterStrafeLeft" })).toBe(true);
    // One mount of the pair is free, but a pair goes on as a pair: both go in the bay.
    expect(buyNow(sim, ship, "strafe")).toBe(true);
    expect(ship.fit.thrusterStrafeLeft).toBeUndefined();
    expect(ship.hold.map((item) => item.module.part)).toEqual(["strafe", "strafe"]);
  });

  it("a drag from the shop buys straight into the spot it's dropped on, if the spot takes it", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const base = sim.baseAt()!;
    // A filled mount: never a swap.
    expect(buyNow(sim, ship, "gun2", { at: "mount", mount: "gun" })).toBe(false);
    expect(sim.buyRefused).toBe("That spot won't take it");
    // A spot in the bay that floats: refused.
    sim.devSet(ship, "bay", true);
    expect(buyNow(sim, ship, "flightComputer", { at: "hold", spot: { x: 2, y: 1, turned: false } })).toBe(false);
    expect(buyNow(sim, ship, "gun2", { at: "hold", spot: { x: 0, y: 2, turned: true } })).toBe(true);
    expect(ship.hold[0]).toMatchObject({ x: 0, y: 2, turned: true });
    expect(buyNow(sim, ship, "gun2", { at: "locker", spot: { x: 3, y: 1, turned: false } })).toBe(false);
    expect(buyNow(sim, ship, "gun2", { at: "locker", spot: { x: 3, y: 0, turned: false } })).toBe(true);
    expect(sim.lockerAt(base).items[0]).toMatchObject({ x: 3, y: 0, turned: false });
    sim.toLocker(ship, { at: "mount", mount: "thrusterRotateLeft" });
    sim.toLocker(ship, { at: "mount", mount: "thrusterRotateRight" });
    expect(buyNow(sim, ship, "turnThrusters", { at: "mount", mount: "thrusterRotateRight" })).toBe(true);
    expect(ship.fit.thrusterRotateRight!.part).toBe("turnThrusters");
  });

  it("AI ships still swap, and sell the old part to the base", () => {
    const sim = homeSim(1, { ...WORLD, floaterStart: false, trafficRacers: 1 });
    const { ship } = sim.traffic[0];
    ship.x = ship.px = sim.station.x + DOCK_OFFSET;
    ship.y = ship.py = sim.station.y;
    ship.credits = 1000;
    expect(buyNow(sim, ship, "gun2")).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun2");
    // The old gun went to the base, not the bay: only its ammo boxes ride there.
    expect(ship.hold.filter((placed) => (placed.module.part as string) !== "ammo")).toEqual([]);
  });
});

describe("moving things on the blueprint", () => {
  it("a dry run says whether a change would go through, and changes nothing", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const credits = ship.credits;
    expect(sim.dryRun(ship, () => buyNow(sim, ship, "gun2"))).toBe(true);
    expect(sim.dryRun(ship, () => buyNow(sim, ship, "gun2", { at: "mount", mount: "gun" }))).toBe(false);
    expect(ship.credits).toBe(credits);
    expect(ship.hold).toEqual([]);
    expect(sim.buyRefused).toBeNull();
    expect(sim.events.filter((event) => event.type === "sale")).toEqual([]);
  });

  it("dropped on a filled mount, a part swaps: the old one goes to the new one's spot", () => {
    const sim = docked("racer");
    const { ship } = sim;
    buyNow(sim, ship, "gun2", { at: "hold", spot: { x: 1, y: 3, turned: false } });
    expect(sim.fitItem(ship, { at: "hold", index: 0 }, "gun")).toBe(true);
    expect(ship.fit.gun!.part).toBe("gun2");
    expect(ship.hold).toMatchObject([{ module: { part: "gun1" }, x: 1, y: 3 }]);
    // A mount that doesn't take it refuses.
    expect(sim.fitItem(ship, { at: "hold", index: 0 }, "computer")).toBe(false);
  });

  it("a swap is refused when the old part has no room where the new one came from", () => {
    const sim = docked("racer");
    const { ship } = sim;
    const base = sim.baseAt()!;
    sim.devSet(ship, "largeBay", true);
    const locker = sim.lockerAt(base);
    locker.rows = 4;
    // A full 6 by 4 locker: the small bay and five tractors.
    sim.putInLocker(base, { part: "smallBay", wear: 0 }, { x: 0, y: 0, turned: false });
    for (const [x, y] of [[2, 0], [4, 0], [0, 2], [2, 2], [4, 2]]) sim.putInLocker(base, { part: "tractor", wear: 0 }, { x, y, turned: false });
    // The large bay can't go back in the small bay's 2 by 2 gap.
    expect(sim.fitItem(ship, { at: "locker", index: 0 }, "section")).toBe(false);
    expect(ship.fit.section!.part).toBe("largeBay");
    expect(locker.items.length).toBe(6);
  });

  it("parts move between mounts that take them, swapping with what's there", () => {
    const sim = docked("racer");
    const { ship } = sim;
    buyNow(sim, ship, "strafe");
    // The turn thrusters' mounts take only turn thrusters.
    expect(sim.fitItem(ship, { at: "mount", mount: "thrusterStrafeLeft" }, "thrusterRotateLeft")).toBe(false);
    expect(sim.fitItem(ship, { at: "mount", mount: "gun" }, "tractor")).toBe(false);
    expect(ship.fit.gun!.part).toBe("gun1");
  });
});


describe("each mount counts on its own", () => {
  /** A floater with one more mount than it ships with, taken away afterwards. */
  function withFloater(extra: Partial<Mount>, body: (sim: Sim) => void): void {
    const was = shipFileNow();
    try {
      HULL_MOUNTS.floater.push({ ...mountOf("floater", "gun")!, default: undefined, ...extra });
      body(docked("floater"));
    } finally {
      useShipFile(was);
    }
  }

  /** A piece of ore at rest, where it's put. */
  const looseAt = (x: number, y: number): Loose => ({ x, y, px: x, py: y, vx: 0, vy: 0, item: "ore", wear: 0, count: 1, kind: 0 });

  it("takes a turret on each turret mount, with a gun of its own for each", () => {
    withFloater({ id: "gunTwo", name: "Second turret", types: ["gun", "turret"], angle: 90 }, (sim) => {
      const { ship } = sim;
      expect(buyAndFit(sim, "turret")).toBe(true);
      expect(buyAndFit(sim, "turret")).toBe(true);
      expect(ship.fit.gun!.part).toBe("turret");
      expect(ship.fit.gunTwo!.part).toBe("turret");
      // The hull's own gun went up onto the first turret, and the second is not armed yet.
      expect(ship.fit["turretGun:gun"]!.part).toBe("gun2");
      expect(ship.fit["turretGun:gunTwo"]).toBeUndefined();
      // A gun takes a turret without one before a mount of its own.
      expect(buyAndFit(sim, "gun1")).toBe(true);
      expect(ship.fit["turretGun:gunTwo"]!.part).toBe("gun1");
      expect(ship.fit.gunTwo!.part).toBe("turret");
      // Each turret's own gun comes back down onto its mount when the turret goes.
      expect(unfit(ship, "gunTwo")!.part).toBe("turret");
      expect(ship.fit.gunTwo!.part).toBe("gun1");
      expect(ship.fit["turretGun:gunTwo"]).toBeUndefined();
      expect(ship.fit["turretGun:gun"]!.part).toBe("gun2");
    });
  });

  it("puts a gun on a plain mount while a turret holds the other", () => {
    withFloater({ id: "gunTwo", name: "Second gun", types: ["gun"] }, (sim) => {
      const { ship } = sim;
      expect(buyAndFit(sim, "gun1")).toBe(true);
      expect(ship.fit.gunTwo!.part).toBe("gun1");
      // The turret takes the hull's own mount, and the gun that was on it.
      expect(buyAndFit(sim, "turret")).toBe(true);
      expect(ship.fit["turretGun:gun"]!.part).toBe("gun2");
      expect(ship.fit.gunTwo!.part).toBe("gun1");
      // Every mount armed, a gun swaps onto the first turret, as it always did.
      expect(mountsFor(ship, "gun2")).toEqual(["turretGun:gun"]);
    });
  });

  it("two tractors catch ore each from its own mount, behind as well as ahead", () => {
    withFloater({ id: "tractorTwo", name: "Rear tractor", types: ["tractor"], x: -0.5, y: 0, angle: 180 }, (sim) => {
      const { ship } = sim;
      // Out of the dock, still, the nose along +x.
      ship.x = ship.px = ship.x + 2000;
      ship.angle = ship.prevAngle = 0;
      ship.vx = ship.vy = ship.spin = 0;
      ship.fit.tractor = { part: "tractor", wear: 0 };
      ship.fit.tractorTwo = { part: "tractor", wear: 0 };
      refresh(ship);
      expect(sim.tractorOn(ship)).toBe(true);
      const ahead = looseAt(ship.x + 100, ship.y);
      const behind = looseAt(ship.x - 100, ship.y);
      const aside = looseAt(ship.x, ship.y + 100);
      sim.ores.push(ahead, behind, aside);
      sim.step();
      expect(ahead.caughtBy).toBe(ship);
      expect(behind.caughtBy).toBe(ship);
      // Neither dish looks sideways: what is beside the ship waits.
      expect(aside.caughtBy).toBeUndefined();
      // Caught once each: the second beam widens what is caught, it doesn't pull harder.
      expect(Math.hypot(ahead.vx - ship.vx, ahead.vy - ship.vy)).toBeLessThanOrEqual(sim.tuning.tractorPull * TICK);
      // The all-round dish takes what a cone couldn't reach.
      ship.fit.tractor = { part: "tractorAll", wear: 0 };
      refresh(ship);
      sim.step();
      expect(aside.caughtBy).toBe(ship);
    });
  });

  it("a clamp is no beam", () => {
    const sim = docked("racer");
    sim.devSet(sim.ship, "clamp", true);
    expect(sim.ship.parts.has("clamp")).toBe(true);
    expect(sim.tractorOn(sim.ship)).toBe(false);
  });
});

describe("a hull draft from before the shipped file grew", () => {
  it("gets the hulls, mount types and fits it's missing, and keeps its own", () => {
    const draft = JSON.parse(JSON.stringify(SHIPPED_SHIPS));
    delete draft.hulls.station;
    delete draft.hulls.pirateBase;
    delete draft.hullInfo?.station;
    draft.mountTypes = draft.mountTypes.filter((type: string) => type !== "dock" && type !== "berth");
    delete draft.mountAccepts.gun;
    draft.hulls.racer.edge = [[1, 0], [-1, 1], [-1, -1]];
    const { file, added } = topUpShipFile(draft, SHIPPED_SHIPS);
    expect(added.sort()).toEqual(["pirateBase", "station"]);
    expect(file.hulls.station).toEqual(SHIPPED_SHIPS.hulls.station);
    expect(file.hullInfo?.station).toEqual(SHIPPED_SHIPS.hullInfo?.station);
    expect(file.mountTypes).toEqual(expect.arrayContaining(["dock", "berth"]));
    expect(file.mountAccepts!.gun).toEqual(SHIPPED_SHIPS.mountAccepts!.gun);
    // The draft's own edits stand, and the draft itself isn't changed.
    expect(file.hulls.racer.edge).toEqual([[1, 0], [-1, 1], [-1, -1]]);
    expect(draft.hulls.station).toBeUndefined();
  });

  it("is left as it is when it has everything", () => {
    const { file, added } = topUpShipFile(SHIPPED_SHIPS, SHIPPED_SHIPS);
    expect(added).toEqual([]);
    expect(file).toEqual(JSON.parse(JSON.stringify(SHIPPED_SHIPS)));
  });
});
