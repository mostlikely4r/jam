/**
 * Frost in play (`docs/cloud-hazards-plan.md`, step 2): guns and thrusters that idle in a frozen
 * cloud go cold, what works warms up, a cold thruster pushes less, a cold gun fumbles its shots, and
 * everything thaws outside. Each on a small world the test builds.
 */
import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { mountsOf, refresh, thrustOf } from "./fitting";
import type { PartId } from "./parts";
import { DEFAULTS } from "./tuning";
import { type CloudSpec, type Ship, type Sim, TICK } from "./sim";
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
  // No rocks to shoot at and nothing in the air, so a shot goes nowhere and hits nothing.
  shotDamage: 0,
};

/** A full frozen cloud standing still at a spot. */
function frozen(x: number, y: number, width = 60000): CloudSpec {
  return {
    id: "cloud:frozen",
    name: "Frozen",
    looks: [],
    width,
    height: width,
    ringInner: 0,
    falloff: 0,
    arc: 360,
    density: 1,
    effects: [{ kind: "frozen", strength: 1 }],
    radius: width / 2,
    spinPeriod: 0,
    spinPhase: 0,
    orbits: [{ radius: Math.hypot(x, y), period: 0, phase: Math.atan2(y, x), sign: 1 }],
  };
}

/** Where the tests park the player: well off the station, out in open space. */
const SPOT = { x: 0, y: 0 };

function pin(ship: Ship, x: number, y: number): void {
  ship.x = ship.px = x;
  ship.y = ship.py = y;
  ship.vx = ship.vy = 0;
}

/** Runs the sim, calling `each` every tick before the tick, with that tick's events after it. */
async function run(sim: Sim, seconds: number, each?: (events: Sim["events"]) => void): Promise<void> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    each?.(sim.events);
    sim.events.length = 0;
    sim.step();
    await breatheNow(i);
  }
}

/**
 * The player's ship out in open space, at `spot`, with its guns loaded, and `tuning` on top of a
 * world where nothing else moves. With `cloud`, a full frozen cloud sits over the spot.
 */
function outThere(tuning: Partial<typeof WORLD> = {}, cloud = true): Sim {
  const sim = homeSim(1, { ...WORLD, ...tuning });
  const spot = { x: sim.station.x + 30000, y: sim.station.y + 30000 };
  SPOT.x = spot.x;
  SPOT.y = spot.y;
  if (cloud) sim.clouds = [frozen(spot.x, spot.y)];
  pin(sim.ship, spot.x, spot.y);
  sim.ship.angle = 0;
  sim.ship.fit.gun!.loaded = 20;
  sim.step();
  return sim;
}

/** The mounts holding a working gun or thruster, as the tests pick one to watch. */
function mountFor(sim: Sim, role: "thrusterMain" | "gun") {
  const mount = mountsOf(sim.ship).find((each) => (role === "gun" ? !each.role && sim.ship.fit[each.id]?.part.startsWith("gun") : each.role === role));
  expect(mount).toBeDefined();
  return mount!;
}

function count(events: Sim["events"], type: Sim["events"][number]["type"]): number {
  return events.filter((event) => event.type === type).length;
}

describe("a frozen cloud", () => {
  it("cools a thruster that sits idle in it, and warms it once it burns", async () => {
    const sim = outThere();
    const main = sim.ship.fit[mountFor(sim, "thrusterMain").id]!;
    // One tick in the cloud has only just begun to chill it.
    expect(main.cold ?? 0).toBeLessThan(DEFAULTS.coldRate * TICK * 2);
    await run(sim, 5, () => pin(sim.ship, SPOT.x, SPOT.y));
    const cooled = main.cold ?? 0;
    // `coldRate × amount` a second at a full cloud.
    expect(cooled).toBeGreaterThan(DEFAULTS.coldRate * 5 * 0.8);
    expect(cooled).toBeLessThan(DEFAULTS.coldRate * 5 * 1.2);
    // Burning it warms it back up.
    sim.controls.thrust = 1;
    await run(sim, 1, () => pin(sim.ship, SPOT.x, SPOT.y));
    expect(main.cold ?? 0).toBeLessThan(cooled);
    // Nothing else went cold: the other thrusters fired with it.
    const other = mountsOf(sim.ship).filter((mount) => mount.role === "thrusterRotateLeft").map((mount) => sim.ship.fit[mount.id]!);
    for (const module of other) expect(module.cold ?? 0).toBeGreaterThan(0);
  }, 60000);

  it("leaves a docked ship warm: the dock is out of every cloud", async () => {
    const sim = homeSim(1, { ...WORLD });
    sim.clouds = [frozen(sim.station.x, sim.station.y, 200000)];
    sim.ship.fit.gun!.cold = 0.5;
    sim.devDock();
    await run(sim, 3);
    expect(sim.isDocked(sim.ship)).toBe(true);
    // Thawing, never freezing: a dock is warm.
    expect(sim.ship.fit.gun!.cold ?? 0).toBeLessThan(0.5);
  }, 60000);
});

describe("cold thrusters", () => {
  it("push less by coldThrust of their push, and turn less with it", () => {
    const sim = outThere({}, false);
    const warm = thrustOf(sim.ship, sim.tuning.coldThrust);
    const mount = mountFor(sim, "thrusterMain");
    sim.ship.fit[mount.id]!.cold = 1;
    const cold = thrustOf(sim.ship, sim.tuning.coldThrust);
    const push = (thrust: typeof warm) => {
      const each = thrust.push.thrusterMain!;
      return Math.hypot(each.x, each.y);
    };
    expect(push(cold) / push(warm)).toBeCloseTo(1 - DEFAULTS.coldThrust, 6);
    // With no coldThrust on the tuning it is as it always was, so the fitting tests still read it.
    expect(push(thrustOf(sim.ship))).toBeCloseTo(push(warm), 6);
    // The turn thrusters pay the same share.
    const turning = mountsOf(sim.ship).find((each) => each.role === "thrusterRotateRight");
    if (turning) {
      sim.ship.fit[turning.id]!.cold = 1;
      const turned = thrustOf(sim.ship, DEFAULTS.coldThrust).turn.thrusterRotateRight;
      const full = thrustOf(sim.ship, 0).turn.thrusterRotateRight;
      expect(turned / full).toBeCloseTo(1 - DEFAULTS.coldThrust, 6);
    }
  });

  it("leave a ship slower to answer than a warm one", async () => {
    const warm = outThere({}, false);
    const coldSim = outThere({}, false);
    coldSim.ship.fit[mountFor(coldSim, "thrusterMain").id]!.cold = 1;
    warm.controls.thrust = 1;
    coldSim.controls.thrust = 1;
    const speed = async (sim: Sim) => {
      await run(sim, 0.5, () => pin(sim.ship, SPOT.x, SPOT.y));
      return Math.hypot(sim.ship.vx, sim.ship.vy);
    };
    const fast = await speed(warm);
    const slow = await speed(coldSim);
    expect(fast).toBeGreaterThan(0);
    expect(slow).toBeLessThan(fast * 0.6);
  }, 60000);
});

describe("a cold gun", () => {
  it("fumbles a shot: nothing fires, no round goes, and the pull warms it by a quarter", async () => {
    // Always cold enough to fumble, so one pull settles it.
    const sim = outThere({ coldMisfire: 1 });
    const gun = sim.ship.fit.gun!;
    gun.cold = 1;
    sim.controls.fire = true;
    const events: Sim["events"] = [];
    await run(sim, 2 * TICK, (each) => events.push(...each));
    expect(count(events, "misfire")).toBe(1);
    expect(count(events, "shot")).toBe(0);
    expect(gun.loaded).toBe(20);
    // A quarter of the way back, less the tick of cloud it sat in since.
    expect(gun.cold ?? 0).toBeCloseTo(0.75, 3);
  }, 60000);

  it("fumbles about coldMisfire × its cold of the time, over many pulls", async () => {
    const sim = outThere();
    const gun = sim.ship.fit.gun!;
    sim.controls.fire = true;
    let shots = 0;
    let misfires = 0;
    await run(sim, 20, (events) => {
      // Held at half cold, so the rate is the one under test, not the warming's.
      gun.cold = 0.5;
      shots += count(events, "shot");
      misfires += count(events, "misfire");
    });
    const pulls = shots + misfires;
    expect(pulls).toBeGreaterThan(20);
    const share = misfires / pulls;
    expect(share).toBeGreaterThan(0.5 * DEFAULTS.coldMisfire - 0.15);
    expect(share).toBeLessThan(0.5 * DEFAULTS.coldMisfire + 0.15);
    // The box is a box, not a counter: the gun restocked from its bay between pulls, and only real
    // shots took rounds. A misfire taking none is settled by the test above.
  }, 60000);

  it("never fumbles while it is warm, however likely a cold one is", async () => {
    const sim = outThere({ coldMisfire: 1 });
    const gun = sim.ship.fit.gun!;
    sim.controls.fire = true;
    let shots = 0;
    let misfires = 0;
    await run(sim, 3, (events) => {
      gun.cold = 0;
      shots += count(events, "shot");
      misfires += count(events, "misfire");
    });
    expect(shots).toBeGreaterThan(2);
    expect(misfires).toBe(0);
  }, 60000);
});

describe("a cold beam", () => {
  /** The player's ship on the pirate hull, with a laser in its middle gun mount and nothing else. */
  function armed(tuning: Partial<typeof WORLD> = {}): Sim {
    const sim = outThere(tuning, false);
    sim.ship.model = "pirate";
    sim.ship.fit = { gun: { part: "laser" as PartId, wear: 0 } };
    refresh(sim.ship);
    return sim;
  }

  /** How many ticks its beam was lit over `seconds`, holding the trigger and the cold it was given. */
  function lit(sim: Sim, seconds: number, cold: number): number {
    const { ship } = sim;
    const { x, y } = ship;
    let ticks = 0;
    sim.controls.fire = true;
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      Object.assign(ship, { x, y, px: x, py: y, vx: 0, vy: 0, angle: 0, prevAngle: 0, spin: 0 });
      ship.fit.gun!.cold = cold;
      sim.step();
      if (sim.beams.some((beam) => beam.from === ship)) ticks++;
      sim.events.length = 0;
    }
    return ticks;
  }

  it("flickers instead of holding: dark spells, and lit again between them", () => {
    const warm = lit(armed(), 2, 0);
    expect(warm).toBe(Math.round(2 / TICK));
    // Half cold and always fumbling at half: it holds for some of the time and is dark for the rest.
    const cold = lit(armed({ coldMisfire: 1 }), 4, 0.5);
    expect(cold).toBeGreaterThan(0);
    expect(cold).toBeLessThan(Math.round(4 / TICK) * 0.9);
  }, 60000);

  it("is dark through the whole of a dark spell, so the flicker shows", () => {
    const sim = armed({ coldMisfire: 1 });
    const { ship } = sim;
    const { x, y } = ship;
    sim.controls.fire = true;
    ship.fit.gun!.cold = 1;
    let dark = 0;
    let longest = 0;
    let run = 0;
    for (let i = 0; i < Math.round(4 / TICK); i++) {
      Object.assign(ship, { x, y, px: x, py: y, vx: 0, vy: 0, angle: 0, prevAngle: 0, spin: 0 });
      ship.fit.gun!.cold = 1;
      sim.step();
      const on = sim.beams.some((beam) => beam.from === ship);
      sim.events.length = 0;
      if (!on) {
        dark++;
        run++;
        longest = Math.max(longest, run);
      } else run = 0;
    }
    // At 0.1 seconds a spell, it is dark about a tenth of the time, and never merely for a tick.
    expect(dark).toBeGreaterThan(0);
    expect(longest).toBeGreaterThanOrEqual(Math.round(0.1 / TICK) - 1);
  }, 60000);
});

describe("out of the cloud", () => {
  it("thaws at thawRate a second", async () => {
    const sim = outThere({}, false);
    const main = sim.ship.fit[mountFor(sim, "thrusterMain").id]!;
    main.cold = 1;
    const gun = sim.ship.fit.gun!;
    gun.cold = 0.5;
    await run(sim, 5, () => pin(sim.ship, SPOT.x, SPOT.y));
    expect(main.cold ?? 0).toBeCloseTo(1 - DEFAULTS.thawRate * 5, 3);
    expect(gun.cold ?? 0).toBeCloseTo(0.5 - DEFAULTS.thawRate * 5, 3);
  }, 60000);
});
