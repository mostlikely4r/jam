/**
 * Landing on a moon (`docs/landing-plan.md`, step 1): a body's `damage` ground holds a ship that
 * touches down slowly, eats its sideways speed and its spin, and still knocks a fast touch.
 * A small world the test builds itself: one still moon with a pull, the home's places far off.
 */
import { describe, expect, it } from "vitest";
import { bodiesFor, stationsFor } from "./designer/link";
import { makeChild, parseWorld, positions, seedWorld, stringifyWorld, walk, type World, type WorldNode } from "./designer/world";
import { hullMax, hullMounts, thrustOf } from "./fitting";
import { homeSim } from "./home";
import type { PartId } from "./parts";
import { siteWorld } from "./profile/siteWorld";
import { bodyAt, dockOf, MAX_HULL, orbitsAt, SHIP_RADIUS, Sim, type SolidBody, stationHalves, TICK } from "./sim";
import { breatheNow, withSupplier } from "./testing";
import { DEFAULTS } from "./tuning";

/** A turn of the event loop now and then: this suite flies whole minutes. */
async function run(sim: Sim, seconds: number): Promise<void> {
  const ticks = Math.round(seconds / TICK);
  for (let i = 0; i < ticks; i++) {
    sim.step();
    await breatheNow(i);
  }
}

/** The pull a moon has at its surface: enough to press a ship down, under what a hull can lift. */
const PULL = 40;

/** A still moon of radius 1,000 and a home far off it, so nothing but the moon touches the ship. */
function moonWorld(extra: Partial<SolidBody> = {}): { sim: Sim; moon: SolidBody } {
  const moon: SolidBody = {
    name: "Moon",
    kind: "moon",
    radius: 1000,
    surface: "damage",
    pullStart: 6000,
    pullFull: 2000,
    pullAccel: PULL,
    atmosphere: 0,
    burnSpeed: 0,
    spinPeriod: 0,
    orbits: [],
    ...extra,
  };
  const sim = homeSim(1, {
    ...DEFAULTS,
    rockCount: 0,
    testDrones: 0,
    // The home's field and station out of the way, still, and nobody flying.
    fieldOrbitRadius: 200000,
    fieldOrbitPeriod: 0,
    fieldRotationPeriod: 0,
    orbitPeriod: 0,
    stationRotationPeriod: 0,
    trafficRacers: 0,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
  });
  sim.bodies = [moon];
  // Out of the home's dock: a ship held on a pad can't be put anywhere else.
  sim.ship.dock = null;
  return { sim, moon };
}

/** Puts the ship on the moon's surface, out from its centre along +x, moving with `vx`, `vy`. */
function placeOn(sim: Sim, moon: SolidBody, vx = 0, vy = 0, gap = 0.01): void {
  const at = bodyAt(moon, sim.now);
  const x = at.x + moon.radius + SHIP_RADIUS + gap;
  Object.assign(sim.ship, { x, y: at.y, px: x, py: at.y, vx: at.vx + vx, vy: at.vy + vy, spin: 0 });
}

/** How fast the ship goes relative to the ground under it: nothing, for a still moon. */
function speed(sim: Sim): number {
  return Math.hypot(sim.ship.vx, sim.ship.vy);
}

describe("ground you can rest on", () => {
  it("settles a ship let go above the ground, and keeps it there for half a minute", async () => {
    const { sim, moon } = moonWorld();
    const at = bodyAt(moon, sim.now);
    const x = at.x + moon.radius + SHIP_RADIUS + 20;
    Object.assign(sim.ship, { x, y: at.y, px: x, py: at.y, vx: 0, vy: 0 });
    await run(sim, 30);
    expect(sim.ship.hull).toBe(MAX_HULL);
    expect(speed(sim)).toBeLessThan(1);
    // On the surface, not through it and not floating above it.
    const off = Math.hypot(sim.ship.x - at.x, sim.ship.y - at.y) - (moon.radius + SHIP_RADIUS);
    expect(off).toBeGreaterThanOrEqual(0);
    expect(off).toBeLessThan(0.5);
  });

  it("eats the sideways speed it lands with, and stops sliding", async () => {
    const { sim, moon } = moonWorld();
    placeOn(sim, moon, -5, 100);
    const from = sim.ship.y;
    await run(sim, 3);
    // 100 units/s off, at 150 units/s²: it slides 100² / (2 × 150) units, a little more in steps.
    const slid = Math.abs(sim.ship.y - from);
    expect(slid).toBeGreaterThan(30);
    expect(slid).toBeLessThan(37);
    expect(sim.ship.hull).toBe(MAX_HULL);
  });

  it("stops a ship landing while it turns, rather than letting it spin on the spot", async () => {
    const { sim, moon } = moonWorld();
    placeOn(sim, moon, 0, 0);
    sim.ship.spin = 6;
    await run(sim, 3);
    expect(Math.abs(sim.ship.spin)).toBeLessThan(0.1);
  });

  it("still knocks a touch that's too fast, and hurts by the speed", async () => {
    const { sim, moon } = moonWorld();
    placeOn(sim, moon, -200, 0, -1);
    sim.step();
    expect(sim.ship.vx).toBeGreaterThan(0);
    const damage = (200 - sim.tuning.safeImpactSpeed) * sim.tuning.damagePerSpeed;
    expect(sim.ship.hull).toBeCloseTo(MAX_HULL - damage, 0);
  });

  it("still wrecks a ship on deadly ground", async () => {
    const { sim, moon } = moonWorld({ surface: "death" });
    placeOn(sim, moon);
    const wrecks = sim.ship.wrecks;
    // The pull takes it down the last hair onto the ground.
    await run(sim, 0.5);
    expect(sim.ship.wrecks).toBe(wrecks + 1);
  });

  it("rides a body that's moving, keeping its spot on the surface", async () => {
    // A moon on a big circle, going about 600 units/s.
    const radius = 100000;
    const period = (2 * Math.PI * radius) / 600;
    const { sim, moon } = moonWorld({ orbits: [{ radius, period, phase: 0, sign: 1 }] });
    placeOn(sim, moon);
    const angleAround = () => {
      const at = bodyAt(moon, sim.now);
      return Math.atan2(sim.ship.y - at.y, sim.ship.x - at.x);
    };
    const from = angleAround();
    await run(sim, 60);
    expect(Math.abs(angleAround() - from)).toBeLessThan(0.02);
    expect(sim.ship.hull).toBe(MAX_HULL);
  });

  it("lets thrust away from the ground lift it off", async () => {
    const { sim, moon } = moonWorld();
    placeOn(sim, moon);
    // The nose points away from the moon's centre: the ship is put out along +x, angle 0.
    sim.ship.angle = 0;
    sim.controls.thrust = 1;
    await run(sim, 3);
    const off = Math.hypot(sim.ship.x, sim.ship.y) - (moon.radius + SHIP_RADIUS);
    expect(off).toBeGreaterThan(20);
  });

  it("puts you above the Moon at rest, for the dev panel's button", () => {
    const { sim, moon } = moonWorld();
    expect(sim.devAbove("Moon", 1500)).toBe(true);
    const at = bodyAt(moon, sim.now);
    expect(Math.hypot(sim.ship.x - at.x, sim.ship.y - at.y) - moon.radius).toBeCloseTo(1500, 6);
    expect(sim.ship.vx).toBeCloseTo(at.vx, 6);
    expect(sim.ship.vy).toBeCloseTo(at.vy, 6);
    expect(sim.devAbove("Nowhere", 1500)).toBe(false);
  });
});

// Step 2: the landing site, and haulers flying down (`docs/landing-plan.md`).

const FUEL = "fuel" as PartId;

describe("the landing site", () => {
  it("lets only a lane hauler bound for it dock: the player inside its dock is not docked, and nothing opens", async () => {
    const { sim, site } = siteWorld();
    sim.step();
    const dock = sim.dockPoint(false, site.body);
    Object.assign(sim.ship, { x: dock.x, y: dock.y, px: dock.x, py: dock.y, vx: 0, vy: 0, dock: null });
    sim.step();
    expect(sim.isDocked()).toBe(false);
    expect(sim.baseAt()).toBeNull();
    // Nobody's home, whoever is nearest it.
    expect(sim.nearestBase(dock.x, dock.y)).not.toBe(site);
  });

  it("fits its lane's haulers with the engine its dock names, which beats the moon's pull by half as much again", () => {
    const { sim, moon, site, home } = siteWorld({ haulers: true });
    sim.setLanes([{ id: "l1", stops: [home.id, site.id], haulers: 1 }]);
    sim.step();
    const { ship } = sim.laneHaulers[0];
    const engine = dockOf(site.body)!.engine!;
    const mains = hullMounts(ship.model).filter((mount) => mount.role === "thrusterMain");
    expect(mains.length).toBeGreaterThan(0);
    for (const mount of mains) expect(ship.fit[mount.id]?.part).toBe(engine);
    const main = thrustOf(ship).push.thrusterMain!;
    const forward = sim.tuning.thrust * sim.shipResponse(ship) * Math.hypot(main.x, main.y);
    expect(forward).toBeGreaterThan(1.5 * moon.pullAccel);
  });

  it("fits the engine on a lane whose landing site is any of its stops, not only an end (lane stops plan, step 1)", () => {
    const { sim, site, home } = siteWorld({ haulers: true });
    withSupplier(sim);
    const supplier = sim.bases.find((base) => base.id === "supplier:0")!;
    sim.setLanes([{ id: "l1", stops: [home.id, supplier.id, site.id], haulers: 1 }]);
    sim.step();
    const { ship } = sim.laneHaulers[0];
    const engine = dockOf(site.body)!.engine!;
    for (const mount of hullMounts(ship.model).filter((each) => each.role === "thrusterMain")) expect(ship.fit[mount.id]?.part).toBe(engine);
  });

  it("keeps a grounded station on the same spot of its moon's surface as the moon moves", async () => {
    const { sim, moon, site } = siteWorld();
    moon.orbits[0].period = 600;
    // The site rides the moon's orbit, as its spec's first orbit is the moon's.
    (site.spec.orbits[0] as { period: number }).period = 600;
    const spot = () => {
      const at = bodyAt(moon, sim.now);
      return { angle: Math.atan2(site.body.y - at.y, site.body.x - at.x), distance: Math.hypot(site.body.x - at.x, site.body.y - at.y), turn: site.body.rotation };
    };
    sim.step();
    const was = spot();
    expect(was.distance).toBeCloseTo(moon.radius + stationHalves("landingSite").x, 6);
    // Its forward points away from the moon's centre.
    expect(Math.cos(was.turn - was.angle)).toBeCloseTo(1, 9);
    await run(sim, 180);
    const now = spot();
    expect(now.angle).toBeCloseTo(was.angle, 6);
    expect(now.distance).toBeCloseTo(was.distance, 6);
    expect(now.turn).toBeCloseTo(was.turn, 9);
  });

  it("brings a lane hauler down to it nose up, trades there, and flies it back up and home without a scratch", async () => {
    const { sim, site, home } = siteWorld({ haulers: true, fuel: true, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull, trafficRecords: false });
    sim.step();
    home.stock.set(FUEL, 20);
    site.stock.set(FUEL, 300);
    sim.setLanes([{ id: "l1", stops: [home.id, site.id], haulers: 1 }]);
    sim.step();
    const hauler = sim.laneHaulers[0];
    const { ship } = hauler;
    let landed = false;
    let docked = false;
    let tilt = 0;
    // From one run: there in about 160 s, home again by about 410.
    const limit = 500;
    for (let i = 0; i < limit / TICK; i++) {
      sim.step();
      sim.events.length = 0;
      await breatheNow(i);
      if (!docked && sim.dockedAt(ship) === site.body) {
        docked = true;
        // Upright as it sets down: its nose along the site's up.
        tilt = Math.abs(Math.atan2(Math.sin(ship.angle - site.body.rotation), Math.cos(ship.angle - site.body.rotation)));
      }
      if (docked && !landed && (hauler.items.get(FUEL) ?? 0) > 0) landed = true;
      if (landed && hauler.bound === home.id && sim.dockedAt(ship) === home.body) break;
    }
    expect(docked).toBe(true);
    expect(tilt).toBeLessThan(0.35);
    expect(landed).toBe(true);
    expect(sim.dockedAt(ship)).toBe(home.body);
    expect(ship.hull).toBe(hullMax(ship.model));
    expect(ship.burnTotal).toBeGreaterThan(0);
  }, 240000);

  it("brings a lane hauler down onto a site whose moon is moving, as the shipped one does", async () => {
    // Near the site the hauler is carried with it, and its speed is kept relative to that:
    // flown as if it were relative to space, it fought a drift it didn't have and stuck to the slab.
    const { sim, moon, site, home } = siteWorld({ haulers: true, fuel: true, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull, trafficRecords: false }, 1, 0.3);
    moon.orbits[0].period = 3500;
    (site.spec.orbits[0] as { period: number }).period = 3500;
    sim.step();
    home.stock.set(FUEL, 20);
    site.stock.set(FUEL, 300);
    sim.setLanes([{ id: "l1", stops: [home.id, site.id], haulers: 1 }]);
    sim.step();
    const hauler = sim.laneHaulers[0];
    const { ship } = hauler;
    let landing = 0;
    let docked = false;
    // From one run: on the column about 25 s before it docks, there by about 170.
    for (let i = 0; i < 300 / TICK && !docked; i++) {
      sim.step();
      sim.events.length = 0;
      await breatheNow(i);
      if (hauler.task.startsWith("landing")) landing += TICK;
      docked = sim.dockedAt(ship) === site.body;
    }
    expect(docked).toBe(true);
    expect(landing).toBeLessThan(90);
  }, 240000);
});

// Step 3: out of view (`docs/landing-plan.md`).

describe("a landing out of view", () => {
  /** A lane hauler run as a record, the player far off, until it has been to the site and back home. */
  async function recordTrip(landingFuel: number): Promise<{ burned: number; bought: number; siteLeft: number; asRecord: boolean }> {
    const { sim, site, home } = siteWorld({ haulers: true, fuel: true, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull, trafficRecords: true, landingFuel });
    Object.assign(sim.ship, { x: 2e6, y: 2e6, px: 2e6, py: 2e6, vx: 0, vy: 0, dock: null });
    sim.step();
    home.stock.set(FUEL, 20);
    site.stock.set(FUEL, 300);
    sim.setLanes([{ id: "l1", stops: [home.id, site.id], haulers: 1 }]);
    sim.step();
    const hauler = sim.laneHaulers[0];
    let asRecord = false;
    let bought = 0;
    let siteLeft = 0;
    let left = false;
    for (let i = 0; i < 900 / TICK; i++) {
      sim.step();
      sim.events.length = 0;
      await breatheNow(i);
      if (hauler.record) asRecord = true;
      if ((hauler.items.get(FUEL) ?? 0) > bought) siteLeft = site.stock.get(FUEL) ?? 0;
      bought = Math.max(bought, hauler.items.get(FUEL) ?? 0);
      if (bought > 0 && hauler.bound === home.id) left = true;
      if (left && hauler.record?.stage === "docked" && hauler.record.target === home.id) break;
    }
    return { burned: hauler.ship.burnTotal, bought, siteLeft, asRecord };
  }

  it("pays landingFuel once down onto the site and once back up, and still trades there", async () => {
    const free = await recordTrip(0);
    const paid = await recordTrip(10);
    expect(free.asRecord).toBe(true);
    expect(paid.bought).toBeGreaterThan(0);
    // What it paid landing it filled up again from the site's own stock, so the site has that much less left
    // once it has bought its load (what it buys is held back by its margin, not by the site's stock).
    expect(free.siteLeft - paid.siteLeft).toBeCloseTo(10, 0);
    expect(paid.burned - free.burned).toBeCloseTo(20, 6);
  }, 120000);
});

describe("a station on its parent's surface, in the designer's world", () => {
  /** The seed world with a moon round its planet, and on the moon a grounded station at 90°. */
  function groundedWorld(): { world: World; moon: WorldNode; station: WorldNode } {
    const world = seedWorld();
    const planet = world.root.children[0];
    const moon = makeChild(world, planet, "moon");
    planet.children.push(moon);
    const station = makeChild(world, moon, "station");
    Object.assign(station, { ground: true, frame: "landingSite", orbitPhase: 90, orbitRadius: 99999, orbitPeriod: 77, spinPeriod: 300 });
    moon.children.push(station);
    return { world, moon, station };
  }

  it("saves and reads `ground`, and a station that orbits saves without it", () => {
    const { world, station } = groundedWorld();
    const text = stringifyWorld(world);
    const read = parseWorld(text)!;
    expect(walk(read).find((entry) => entry.node.id === station.id)!.node.ground).toBe(true);
    expect(stringifyWorld(read)).toContain('"ground": true');
    station.ground = false;
    expect(stringifyWorld(world)).not.toContain('"ground"');
  });

  it("stands on its moon at its start angle, bottom on the ground, up away from the centre, ignoring its own orbit and spin", () => {
    const { world, moon, station } = groundedWorld();
    const spec = stationsFor(world).find((each) => each.id === `${station.id}:0`)!;
    expect(spec.ground).toBe(moon.name);
    expect(spec.rotationPeriod).toBe(0);
    const body = bodiesFor(world).find((each) => each.name === moon.name)!;
    for (const time of [0, 1234, 98765]) {
      const at = orbitsAt(spec.orbits, time);
      const centre = bodyAt(body, time);
      expect(Math.hypot(at.x - centre.x, at.y - centre.y)).toBeCloseTo(moon.radius + stationHalves("landingSite").x, 6);
      expect(Math.atan2(at.y - centre.y, at.x - centre.x)).toBeCloseTo(Math.PI / 2, 6);
    }
    expect(spec.spinPhase).toBeCloseTo(Math.PI / 2, 9);
    // The designer's map has it on the moon's surface too.
    const map = positions(world, 500);
    const there = map.get(station)!;
    const centre = map.get(moon)!;
    expect(Math.hypot(there.x - centre.x, there.y - centre.y)).toBeCloseTo(moon.radius, 6);
  });
});
