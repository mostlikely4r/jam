import { afterEach, describe, expect, it } from "vitest";
import { SHIPPED_SHIPS, useShipFile } from "./fitting";
import { homeSim } from "./home";
import { blueprintItemId, hullBlueprintId } from "./items";
import type { PartId, WantedId } from "./parts";
import { DEFAULTS } from "./tuning";
import { applyTo, layoutFor, linkedNodes } from "./designer/link";
import { shippedWorld } from "./designer/shipped";
import { makeChild } from "./designer/world";
import { TICK, type Sim, type SpawnPointSpec } from "./sim";
import { spawnJob, type Template } from "./templates";

// AI hulls step 1 (`docs/ai-hulls-plan.md`): spawn points make their ships at a new game, from a
// template's pool, on the point's side, keeping to the point when its home is locked.

afterEach(() => useShipFile(SHIPPED_SHIPS));

const QUIET = { ...DEFAULTS, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, testDrones: 0 };

function withTemplates(...templates: Template[]): void {
  useShipFile({ ...SHIPPED_SHIPS, templates });
}

/** A spawn point standing still at a spot in the game's frame. */
function pointAt(x: number, y: number, settings: Partial<SpawnPointSpec> = {}): SpawnPointSpec {
  return {
    id: "den:0",
    name: "Den",
    template: "raiders",
    ships: 5,
    faction: "pirate",
    homeLocked: true,
    radius: 1500,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
    ...settings,
  };
}

/** A new game with these spawn points, far enough from the player's ship that nobody chases it. */
function newGame(points: (sim: Sim) => SpawnPointSpec[], seed = 3): Sim {
  const sim = homeSim(seed, QUIET);
  sim.spawnPoints = points(sim);
  sim.reset(seed);
  return sim;
}

const raiders: Template = { id: "raiders", name: "Raiders", role: "pirate", hulls: [{ model: "pirate", weight: 1 }] };

describe("a spawn point at a new game", () => {
  it("makes its ships from the template, on its side, around it", () => {
    withTemplates(raiders);
    const sim = newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y)]);
    expect(sim.fighters).toHaveLength(5);
    for (const { ship } of sim.fighters) {
      expect(ship.model).toBe("pirate");
      expect(ship.faction).toBe("pirate");
      expect(ship.post).toBe("den:0");
      expect(Math.hypot(ship.x - (sim.field.x + 20000), ship.y - sim.field.y)).toBeLessThan(1500);
      // The role's fighter fit on top of the hull's bare one.
      expect(Object.values(ship.fit).some((module) => module?.part === "strafe")).toBe(true);
    }
  });

  it("makes nothing for a template the ship file hasn't got, and only at a new game", () => {
    withTemplates(raiders);
    const none = newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y, { template: "gone" })]);
    expect(none.fighters).toHaveLength(0);
    const sim = newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y)]);
    sim.applyLayout();
    for (let i = 0; i < Math.round(5 / TICK); i++) sim.step();
    expect(sim.fighters).toHaveLength(5);
  });

  it("picks hulls by weight from the pool, the same for the same seed", () => {
    withTemplates({ id: "raiders", name: "Raiders", role: "pirate", hulls: [{ model: "pirate", weight: 1 }, { model: "defender", weight: 1 }] });
    const models = (seed: number) => newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y, { ships: 40 })], seed).fighters.map((pilot) => pilot.ship.model);
    const first = models(5);
    expect(models(5)).toEqual(first);
    expect(new Set(first)).toEqual(new Set(["pirate", "defender"]));
  });

  it("puts a fighter on the point's side, or its role's own for none", () => {
    withTemplates(raiders, { id: "guards", name: "Guards", role: "defender", hulls: [{ model: "defender", weight: 1 }] });
    const sim = newGame((sim) => [
      pointAt(sim.field.x + 20000, sim.field.y, { id: "a:0", faction: "defender", ships: 2 }),
      pointAt(sim.field.x - 20000, sim.field.y, { id: "b:0", template: "guards", faction: "none", ships: 2 }),
    ]);
    expect(sim.fighters.map((pilot) => pilot.ship.faction)).toEqual(["defender", "defender", "defender", "defender"]);
    // A defender's home is the base by its point, kept there.
    const home = sim.nearestBase(sim.field.x + 20000, sim.field.y).id;
    expect(sim.fighters[0].ship.home).toBe(home);
  });

  it("home locked: a fighter patrols the point; unlocked: its field as today, and no post", () => {
    withTemplates(raiders);
    const locked = newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y)]);
    const area = locked.fighters[0].patrolField(locked);
    expect(area.id).toBe("den:0");
    expect(area.radius).toBe(1500);
    const free = newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y, { homeLocked: false })]);
    expect(free.fighters[0].ship.post).toBeUndefined();
    expect(free.fighters[0].patrolField(free).id).toBe(free.miningFields()[0].id);
  });

  it("home locked pirates stay round the point as the world runs, flown or as records; unlocked ones leave", () => {
    withTemplates(raiders);
    // How far each fighter is, or is bound, from the point after a minute.
    const distances = (homeLocked: boolean) => {
      const sim = newGame((sim) => [pointAt(sim.field.x + 20000, sim.field.y, { homeLocked })]);
      for (let i = 0; i < Math.round(60 / TICK); i++) sim.step();
      const point = { x: sim.field.x + 20000, y: sim.field.y };
      return sim.fighters.map((pilot) => {
        const record = pilot.record;
        // A record keeping watch holds its offset from the area; one travelling, where it's bound.
        if (record?.stage === "mining") return Math.hypot(record.path[0].x, record.path[0].y);
        const at = record ? record.path[record.path.length - 1] : pilot.ship;
        return Math.hypot(at.x - point.x, at.y - point.y);
      });
    };
    const locked = distances(true);
    expect(locked).toHaveLength(5);
    for (const each of locked) expect(each).toBeLessThan(3000);
    expect(Math.max(...distances(false))).toBeGreaterThan(3000);
  }, 30_000);

  it("makes cargo ships as traffic: locked keeps the base and field by the point, unlocked the nearest wherever it is", () => {
    withTemplates({ id: "haulers", name: "Haulers", role: "cargo", hulls: [{ model: "floater", weight: 1 }] }, { id: "drones", name: "Drones", role: "drone", hulls: [{ model: "drone", weight: 1 }] });
    const sim = newGame((sim) => [
      pointAt(sim.field.x + 3000, sim.field.y, { id: "a:0", template: "haulers", faction: "none", ships: 3 }),
      pointAt(sim.field.x + 3000, sim.field.y, { id: "b:0", template: "haulers", faction: "none", homeLocked: false, ships: 2 }),
      pointAt(sim.field.x + 3000, sim.field.y, { id: "c:0", template: "drones", faction: "none", ships: 1 }),
    ]);
    expect(sim.traffic).toHaveLength(5);
    expect(sim.drones).toHaveLength(1);
    expect(sim.fighters).toHaveLength(0);
    const base = sim.nearestBase(sim.field.x + 3000, sim.field.y).id;
    expect(sim.traffic.map((pilot) => pilot.ship.home)).toEqual([base, base, base, null, null]);
    // Cargo flies on no side.
    expect(sim.traffic.every((pilot) => pilot.ship.faction === null && pilot.ship.model === "floater")).toBe(true);
    expect(sim.drones[0].ship.model).toBe("drone");
    expect(sim.drones[0].ship.home).toBe(base);
  });
});

describe("the side and the role (`docs/starter-system-plan.md`, step 11)", () => {
  const traffic: Template = { id: "traffic", name: "Traffic", role: "cargo", hulls: [{ model: "floater", weight: 1 }] };

  it("a point on a side makes fighters of that side from a cargo template; on none, the template's role decides", () => {
    withTemplates(traffic);
    const sim = newGame((sim) => [
      pointAt(sim.field.x + 20000, sim.field.y, { id: "a:0", template: "traffic", faction: "defender", ships: 2 }),
      pointAt(sim.field.x - 20000, sim.field.y, { id: "b:0", template: "traffic", faction: "pirate", ships: 1 }),
      pointAt(sim.field.x + 3000, sim.field.y, { id: "c:0", template: "traffic", faction: "none", ships: 3 }),
    ]);
    expect(sim.fighters.map((pilot) => pilot.ship.faction).sort()).toEqual(["defender", "defender", "pirate"]);
    expect(sim.fighters.every((pilot) => pilot.ship.model === "floater")).toBe(true);
    expect(sim.traffic).toHaveLength(3);
    expect(spawnJob("cargo", "defender")).toBe("defender");
    expect(spawnJob("defender", "none")).toBe("defender");
    expect(spawnJob("cargo", "none")).toBe("cargo");
  });

  it("a world with spawn points gets no ships from the tuning's counts; one without, as before", () => {
    withTemplates(traffic);
    const counts = { ...QUIET, trafficRacers: 1, trafficFloaters: 1, defenders: 1 };
    const without = homeSim(3, counts);
    without.reset(3);
    expect(without.traffic.length + without.fighters.length).toBeGreaterThan(0);
    const sim = homeSim(3, counts);
    sim.spawnPoints = [pointAt(sim.field.x + 3000, sim.field.y, { template: "traffic", faction: "none", ships: 1 })];
    sim.reset(3);
    expect(sim.traffic).toHaveLength(1);
    expect(sim.fighters).toHaveLength(0);
  });

  it("a lost ship from a point comes back keeping to it", () => {
    withTemplates(raiders, { id: "guards", name: "Guards", role: "defender", hulls: [{ model: "racer", weight: 1 }] });
    const sim = newGame((sim) => [pointAt(sim.field.x + 3000, sim.field.y, { id: "g:0", template: "guards", faction: "none", ships: 1 })]);
    const [guard] = sim.fighters;
    // Parts to rebuild it with.
    for (const base of sim.bases) for (const id of sim.serviceItems()) base.stock.set(id, 5000);
    (sim as unknown as { wreckShip(ship: unknown, now: boolean): void }).wreckShip(guard.ship, true);
    for (let i = 0; i < Math.round(600 / TICK) && !sim.fighters.some((pilot) => pilot.ship.faction === "defender"); i++) sim.step();
    const back = sim.fighters.find((pilot) => pilot.ship.faction === "defender")!;
    expect(back.ship.post).toBe("g:0");
    expect(back.ship.home).toBe(guard.ship.home);
  });
});

describe("a spawn point drawn in the world designer", () => {
  it("reaches a new game through the layout, and its locked fighters patrol it, copies each their own", () => {
    withTemplates(raiders);
    const world = shippedWorld();
    const { field } = linkedNodes(world);
    const point = makeChild(world, field!, "spawn point");
    Object.assign(point, { template: "raiders", ships: 2, faction: "pirate", count: 2 });
    field!.children.push(point);
    const sim = homeSim(4, QUIET);
    applyTo(sim, layoutFor(world));
    sim.reset(4);
    const ours = sim.fighters.filter((pilot) => pilot.ship.model === "pirate");
    expect(ours).toHaveLength(4);
    expect(new Set(ours.map((pilot) => pilot.ship.post))).toEqual(new Set([`${point.id}:0`, `${point.id}:1`]));
    for (const pilot of ours) expect(pilot.patrolField(sim).id).toBe(pilot.ship.post);
  });
});

describe("an AI-only hull", () => {
  it("is never sold, listed or funded by a station", () => {
    const sim = homeSim(1, { ...QUIET, stationUnlocks: true });
    const base = sim.bases.find((each) => sim.hullsSold(each).length > 0 || each.body.parts.some((part) => part.kind === "shop"))!;
    const id = hullBlueprintId("pirate");
    // Its blueprint item in the store, as a station that holds it would have.
    base.stock.set(blueprintItemId(id) as PartId, 1);
    expect(sim.hullsSold(base)).toContain("pirate");
    // A station would fund it, given its turn (canOrder is the sim's own check).
    const canOrder = (sim as unknown as { canOrder(id: string, base: unknown): boolean }).canOrder.bind(sim);
    base.stock.delete(blueprintItemId(id) as PartId);
    base.wanted.add(id as WantedId);
    expect(canOrder(id, base)).toBe(true);
    base.stock.set(blueprintItemId(id) as PartId, 1);
    useShipFile({ ...SHIPPED_SHIPS, hullInfo: { ...SHIPPED_SHIPS.hullInfo, pirate: { ...SHIPPED_SHIPS.hullInfo!.pirate, aiOnly: true } } });
    expect(sim.blueprintQueue(base)).not.toContain(id);
    expect(canOrder(id, base)).toBe(false);
    expect(sim.hullsSold(base)).not.toContain("pirate");
    expect(sim.hullsListed(base)).not.toContain("pirate");
  });
});
