/**
 * Flammable cloud in play (`docs/cloud-hazards-plan.md`, step 3): a shot can start a fire, a ship in
 * its band burns while one behind it doesn't, miners pass flammable cloud over, and a cloud burns
 * again once a fire is out. Each on a small world the test builds.
 */
import { afterEach, describe, expect, it } from "vitest";
import { homeFields, homeSim } from "./home";
import type { DronePilot } from "./pilot";
import { DEFAULTS } from "./tuning";
import { type CloudSpec, type FieldSpec, type Ship, type Sim, TICK } from "./sim";
import { rayAngle, startFire } from "./fire";
import { roundTrip } from "./save";
import { breatheNow } from "./testing";

afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/** Nothing going on but what the test sets up: everything standing still. */
const WORLD = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  repairCost: 0,
  rebuildCost: 0,
  detectSeconds: 0,
  haulers: false,
  stationUnlocks: false,
  tradeEdge: 1e9,
  rockCount: 0,
  rockInflow: 0,
  fieldOrbitRadius: 0,
  fieldOrbitPeriod: 0,
  fieldRotationPeriod: 0,
  stationRotationPeriod: 0,
  orbitPeriod: 0,
  pirateOrbitPeriod: 0,
  fieldWanderChance: 0,
  fieldLuckSeconds: 0,
  fieldHabitSeconds: 0,
  trafficRecords: false,
  fighterRecords: false,
  fuel: false,
  shotDamage: 0,
};

/** A full flammable cloud standing still at a spot. */
function flammable(x: number, y: number, width = 20000, id = "cloud:flammable"): CloudSpec {
  return {
    id,
    name: "Flammable",
    looks: [],
    width,
    height: width,
    ringInner: 0,
    falloff: 0,
    arc: 360,
    density: 1,
    effects: [{ kind: "flammable", strength: 1 }],
    radius: width / 2,
    spinPeriod: 0,
    spinPhase: 0,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
  };
}

function pin(ship: Ship, x: number, y: number): void {
  ship.x = ship.px = x;
  ship.y = ship.py = y;
  ship.vx = ship.vy = 0;
}

/** The player's ship well out from the station, guns loaded, with a flammable cloud there or not. */
function outThere(tuning: Partial<typeof WORLD> = {}, cloud = true): { sim: Sim; spot: { x: number; y: number } } {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const spot = { x: sim.station.x + 30000, y: sim.station.y + 30000 };
  if (cloud) sim.clouds = [flammable(spot.x, spot.y)];
  pin(sim.ship, spot.x, spot.y);
  sim.ship.angle = 0;
  sim.ship.fit.gun!.loaded = 20;
  sim.step();
  return { sim, spot };
}

async function run(sim: Sim, seconds: number, each?: () => void): Promise<Sim["events"]> {
  const events: Sim["events"] = [];
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    each?.();
    sim.step();
    events.push(...sim.events);
    sim.events.length = 0;
    await breatheNow(i);
  }
  return events;
}

describe("starting a fire", () => {
  it("a shot in flammable cloud can start one, at the muzzle", async () => {
    const { sim, spot } = outThere({ fireChance: 1 });
    sim.controls.fire = true;
    const events = await run(sim, 0.5, () => pin(sim.ship, spot.x, spot.y));
    expect(events.some((event) => event.type === "shot")).toBe(true);
    expect(events.filter((event) => event.type === "ignite").length).toBe(1);
    expect(sim.fires.length).toBe(1);
    expect(Math.hypot(sim.fires[0].x - spot.x, sim.fires[0].y - spot.y)).toBeLessThan(100);
  }, 60000);

  it("a shot outside never does", async () => {
    const { sim, spot } = outThere({ fireChance: 1 }, false);
    sim.controls.fire = true;
    const events = await run(sim, 3, () => pin(sim.ship, spot.x, spot.y));
    expect(events.filter((event) => event.type === "shot").length).toBeGreaterThan(2);
    expect(sim.fires.length).toBe(0);
  }, 60000);

  it("no second fire starts within the band of a burning front", async () => {
    const { sim, spot } = outThere({ fireChance: 1 });
    sim.controls.fire = true;
    // Firing on for a while from the same spot: the front is near the muzzle only at first,
    // and every shot while it is gives no new fire.
    await run(sim, 1, () => pin(sim.ship, spot.x, spot.y));
    expect(sim.fires.length).toBe(1);
  }, 60000);

  it("a second can start once the first is out: the cloud isn't used up", async () => {
    const { sim, spot } = outThere({ fireChance: 1, fireReach: 600, fireDamage: 0 });
    sim.controls.fire = true;
    await run(sim, 0.2, () => pin(sim.ship, spot.x, spot.y));
    expect(sim.fires.length).toBe(1);
    sim.controls.fire = false;
    // 600 out at no less than 0.6 × 120 a second is under 9 s.
    await run(sim, 12, () => pin(sim.ship, spot.x, spot.y));
    expect(sim.fires.length).toBe(0);
    sim.controls.fire = true;
    const events = await run(sim, 0.5, () => pin(sim.ship, spot.x, spot.y));
    expect(events.some((event) => event.type === "ignite")).toBe(true);
  }, 60000);
});

describe("a fire's band", () => {
  it("burns a ship in it, and not one behind it, where it's burned out", async () => {
    const { sim, spot } = outThere({ moduleDamage: false });
    // A fire set off away from the ship, run until its front has gone a good way out.
    sim.fires = [startFire(spot.x - 2000, spot.y, 5)];
    await run(sim, 10, () => pin(sim.ship, spot.x + 50000, spot.y));
    const fire = sim.fires[0];
    expect(fire).toBeDefined();
    const angle = rayAngle(0);
    const reach = fire.reach[0];
    const inBand = { x: fire.x + Math.cos(angle) * (reach - 50), y: fire.y + Math.sin(angle) * (reach - 50) };
    const behind = { x: fire.x + Math.cos(angle) * (reach - sim.tuning.fireBand - 400), y: fire.y + Math.sin(angle) * (reach - sim.tuning.fireBand - 400) };
    expect(sim.fireHeatAt(inBand.x, inBand.y)).toBeGreaterThan(0);
    expect(sim.fireHeatAt(behind.x, behind.y)).toBe(0);

    // Behind the band: the hull holds.
    const hull = sim.ship.hull;
    await run(sim, 0.5, () => pin(sim.ship, behind.x, behind.y));
    expect(sim.ship.hull).toBe(hull);

    // In it, a fresh fire whose front is upon the ship: it loses about fireDamage × heat a second.
    sim.fires = [startFire(spot.x - 2000, spot.y, 5)];
    const fresh = sim.fires[0];
    fresh.reach = fresh.reach.map(() => 2000 + 100);
    await run(sim, 0.5, () => pin(sim.ship, spot.x, spot.y));
    const lost = hull - sim.ship.hull;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(sim.tuning.fireDamage * 0.5 + 1e-6);
  }, 60000);

  it("wears the module on the side facing the fire", async () => {
    const { sim, spot } = outThere();
    // The fire started dead ahead of the nose (angle 0 is +x): its front has come back past the ship.
    sim.fires = [startFire(spot.x + 2000, spot.y, 5)];
    sim.fires[0].reach = sim.fires[0].reach.map(() => 2000 + 100);
    const worn = () => Object.entries(sim.ship.fit).filter(([, module]) => module && module.wear > 0).map(([mount]) => mount);
    expect(worn()).toEqual([]);
    await run(sim, 1, () => pin(sim.ship, spot.x, spot.y));
    expect(worn().length).toBeGreaterThan(0);
    // The gun sits on the nose: the side the flames came from.
    expect(sim.ship.fit.gun!.wear).toBeGreaterThan(0);
  }, 60000);

  it("burns a flown AI ship in it too, and leaves a trip record alone", () => {
    const sim = homeSim(1, { ...WORLD, trafficRacers: 2, moduleDamage: false });
    const [flown, record] = sim.traffic;
    const spot = { x: sim.station.x + 30000, y: sim.station.y + 30000 };
    pin(sim.ship, spot.x + 50000, spot.y);
    // A record is a ship out of view: marked as one, it isn't flown, whatever it overlaps.
    record.record = { kind: "dummy" } as unknown as typeof record.record;
    for (const pilot of [flown, record]) {
      pilot.ship.dock = null;
      pin(pilot.ship, spot.x, spot.y);
    }
    const before = { flown: flown.ship.hull, record: record.ship.hull };
    sim.clouds = [flammable(spot.x, spot.y)];
    sim.fires = [startFire(spot.x - 2000, spot.y, 5)];
    sim.fires[0].reach = sim.fires[0].reach.map(() => 2000 + 100);
    // Only the fire step, so the pilots' own flying doesn't carry them out of the band.
    (sim as unknown as { burnFires(ships: Ship[], dt: number): void }).burnFires(sim.pilots.map((pilot) => pilot.ship), 0.5);
    expect(flown.ship.hull).toBeLessThan(before.flown);
    expect(record.ship.hull).toBe(before.record);
  });

  it("leaves a docked ship alone", async () => {
    const sim = homeSim(1, { ...WORLD });
    sim.devDock();
    await run(sim, 3);
    expect(sim.isDocked(sim.ship)).toBe(true);
    sim.fires = [startFire(sim.ship.x - 50, sim.ship.y, 5)];
    sim.fires[0].reach = sim.fires[0].reach.map(() => 100);
    sim.clouds = [flammable(sim.ship.x, sim.ship.y)];
    const hull = sim.ship.hull;
    await run(sim, 1);
    expect(sim.ship.hull).toBe(hull);
  }, 60000);

  it("is gone on load: fires aren't saved", () => {
    const { sim, spot } = outThere();
    sim.fires = [startFire(spot.x, spot.y, 5)];
    const into = homeSim(1, { ...WORLD });
    into.fires = [startFire(0, 0, 1)];
    roundTrip(sim, into);
    expect(into.fires).toEqual([]);
  });
});

describe("miners and flammable cloud", () => {
  /** A field standing still at a spot. */
  function field(id: string, x: number, y: number): FieldSpec {
    return {
      id,
      name: id,
      radius: 3000,
      rocks: 40,
      rockDrift: 0,
      rockInflow: 0,
      carryFull: Infinity,
      carryNone: Infinity,
      rotationPeriod: 0,
      orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
    };
  }

  function world(): { sim: Sim; pilot: DronePilot; second: { x: number; y: number } } {
    const sim = homeSim(1, { ...WORLD, trafficRacers: 1, rockCount: 40 });
    const away = Math.atan2(sim.station.y - sim.field.y, sim.station.x - sim.field.x);
    const second = { x: sim.station.x + Math.cos(away) * 40000, y: sim.station.y + Math.sin(away) * 40000 };
    sim.applyLayout(homeFields(sim, field("second:0", second.x, second.y)));
    return { sim, pilot: sim.traffic[0], second };
  }

  it("pass over a field in flammable cloud, though the cloud itself isn't set to keep out", () => {
    const { sim, pilot } = world();
    expect(pilot.pickField(sim).id).not.toBe("second:0");
    sim.clouds = [flammable(sim.field.x, sim.field.y, 14000)];
    expect(pilot.pickField(sim).id).toBe("second:0");
  });

  it("skip a rock in flammable cloud for one outside, and take one inside when it's all there is", () => {
    const sim = homeSim(1, { ...WORLD, trafficRacers: 1, rockCount: 40 });
    const pilot = sim.traffic[0];
    const field = sim.miningFields()[0];
    // The miner's target choice is its own business; the test asks it straight.
    const choose = (): { x: number; y: number } | null => {
      const open = pilot as unknown as { chooseTargets(sim: Sim, field: unknown): void; rock: { x: number; y: number } | null; retarget: number };
      open.rock = null;
      open.retarget = 0;
      open.chooseTargets(sim, field);
      return open.rock as { x: number; y: number } | null;
    };
    const near = choose();
    expect(near).not.toBeNull();
    // A cloud over the rock it would take, and only a little round it.
    sim.clouds = [flammable(near!.x, near!.y, 600)];
    const other = choose();
    expect(other).not.toBeNull();
    expect(other).not.toBe(near);
    expect(sim.cloudsAt(other!.x, other!.y).flammable).toBe(0);
    // Over the whole field: it still mines, as it does in a keep-out place with nothing else.
    sim.clouds = [flammable(field.poi.x, field.poi.y, 200000)];
    expect(choose()).not.toBeNull();
  });

  it("skip rocks in flammable cloud for one outside, and take one inside only when it's all there is", () => {
    const { sim } = world();
    const field = sim.field;
    expect(sim.keptOutOfMining(field.x, field.y)).toBe(false);
    // A small cloud over one side of the field.
    sim.clouds = [flammable(field.x + 2000, field.y, 2400)];
    expect(sim.keptOutOfMining(field.x + 2000, field.y)).toBe(true);
    expect(sim.keptOutOfMining(field.x - 2000, field.y)).toBe(false);
    // Not keep out for anyone else: only the miners' picks read it.
    expect(sim.keptOut(field.x + 2000, field.y)).toBe(false);
    const spots = [
      { x: field.x + 2000, y: field.y },
      { x: field.x - 2000, y: field.y },
    ];
    expect(sim.choosable(spots, (spot) => spot, true)).toEqual([spots[1]]);
    expect(sim.choosable(spots, (spot) => spot)).toEqual(spots);
    expect(sim.choosable([spots[0], { ...spots[0] }], (spot) => spot, true)).toHaveLength(2);
  });
});
