/**
 * Landing on a moon (`docs/landing-plan.md`, step 1): a body's `damage` ground holds a ship that
 * touches down slowly, eats its sideways speed and its spin, and still knocks a fast touch.
 * A small world the test builds itself: one still moon with a pull, the home's places far off.
 */
import { describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { bodyAt, MAX_HULL, SHIP_RADIUS, Sim, type SolidBody, TICK } from "./sim";
import { breatheNow } from "./testing";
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
