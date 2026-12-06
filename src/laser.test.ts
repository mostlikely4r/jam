import { describe, expect, it, vi } from "vitest";
import { refresh, type MountId } from "./fitting";
import { gunOf, pilotGun } from "./guns";
import { homeSim } from "./home";
import { partOf, type PartId } from "./parts";
import { type Rock, type Ship, Sim, STATION_HALF, TICK } from "./sim";
import { DEFAULTS, type Tuning } from "./tuning";
import { gunsFireFreely } from "./testing";

/** A quiet world: no traffic, no rocks of its own, nothing drifting in. */
const QUIET = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  rockInflow: 0,
  rockDrift: 0,
  fieldOrbitRadius: 0,
  fieldOrbitPeriod: 0,
  fieldRotationPeriod: 0,
  stationRotationPeriod: 0,
  chatter: false,
};

/** The player's ship far out from the station, still, nose along +x. */
function quietSim(extra: Partial<Tuning> = {}): Sim {
  const sim = homeSim(1, { ...QUIET, ...extra });
  sim.rocks.length = 0;
  const x = sim.station.x + 20000;
  const y = sim.station.y;
  Object.assign(sim.ship, { x, y, px: x, py: y, vx: 0, vy: 0, angle: 0, prevAngle: 0, spin: 0 });
  return sim;
}

/** Puts a ship on the pirate hull, whose guns all face the nose: `gun` in the middle, `gunLeft` off to the left. */
function armed(ship: Ship, guns: Partial<Record<MountId, PartId>>): void {
  ship.model = "pirate";
  ship.fit = {};
  for (const [mount, part] of Object.entries(guns)) ship.fit[mount] = { part: part!, wear: 0 };
  refresh(ship);
}

/** A still rock at a spot relative to the ship, too tough to break in a test unless told. */
function rockAt(sim: Sim, dx: number, dy = 0, hp = 100000): Rock {
  const rock = sim.makeRock(1, sim.ship.x + dx, sim.ship.y + dy, 0, 0);
  rock.hp = hp;
  rock.spin = 0;
  sim.rocks.push(rock);
  return rock;
}

/** Steps the sim, holding the ship still where it is, and counts the bites the mount took. */
function fire(sim: Sim, seconds: number, mount: MountId = "gun", hold = true): number {
  const { ship } = sim;
  const { x, y } = ship;
  let bites = 0;
  sim.controls.fire = hold;
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    Object.assign(ship, { x, y, px: x, py: y, vx: 0, vy: 0, angle: 0, prevAngle: 0, spin: 0 });
    sim.step();
    if (ship.shotAgo.get(mount) === 0) bites++;
    sim.events.length = 0;
  }
  return bites;
}

/** The player's lit beam, this tick. */
const beamOf = (sim: Sim) => sim.beams.find((beam) => beam.from === sim.ship);

describe("a gun's numbers in one place", () => {
  const range = DEFAULTS.shotSpeed * DEFAULTS.shotLife;

  it("answers for Gun 1 and Gun 2 what the sim always worked out", () => {
    for (const turret of [false, true]) {
      const cut = turret ? DEFAULTS.turretRange : 1;
      const one = gunOf(DEFAULTS, "gun1", turret);
      const two = gunOf(DEFAULTS, "gun2", turret);
      expect(one).toMatchObject({ beam: false, reach: range * cut, perSecond: DEFAULTS.shotsPerSecond, rock: 1, ship: DEFAULTS.shotDamage, precise: false });
      expect(two).toMatchObject({ beam: false, reach: range * cut, perSecond: DEFAULTS.gun2ShotsPerSecond, rock: 1, ship: DEFAULTS.shotDamage, precise: true });
      expect(two.frees).toBe(DEFAULTS.preciseChance);
    }
  });

  it("makes the laser half Gun 2's damage a second at half its reach, and a quarter of its chance a bite", () => {
    const laser = gunOf(DEFAULTS, "laser", false);
    const two = gunOf(DEFAULTS, "gun2", false);
    expect(laser.beam).toBe(true);
    expect(laser.perSecond * laser.rock).toBeCloseTo((two.perSecond * two.rock) / 2, 9);
    expect(laser.perSecond * laser.ship).toBeCloseTo((two.perSecond * two.ship) / 2, 9);
    expect(laser.reach).toBeCloseTo(two.reach / 2, 9);
    expect(gunOf(DEFAULTS, "laser", true).reach).toBeCloseTo((range / 2) * DEFAULTS.turretRange, 9);
    // As much ore per rock: four bites to a hit, each a quarter of the chance.
    expect(laser.frees / laser.rock).toBeCloseTo(two.frees / two.rock, 9);
    expect(partOf("laser").consumes).toBeUndefined();
  });

  it("flies a pilot by its longest reaching gun", () => {
    const sim = quietSim();
    armed(sim.ship, { gun: "laser" });
    expect(pilotGun(DEFAULTS, sim.ship).beam).toBe(true);
    armed(sim.ship, { gun: "laser", gunLeft: "gun2" });
    expect(pilotGun(DEFAULTS, sim.ship).beam).toBe(false);
    armed(sim.ship, {});
    expect(pilotGun(DEFAULTS, sim.ship)).toEqual(gunOf(DEFAULTS, "gun1", false));
  });
});

describe("the laser", () => {
  it("takes 1 a second from a rock, and a Gun 2 beside it doesn't slow it", () => {
    const alone = quietSim();
    armed(alone.ship, { gun: "laser" });
    const rock = rockAt(alone, 300);
    const start = rock.hp;
    const bites = fire(alone, 4);
    expect(bites).toBeGreaterThanOrEqual(15);
    expect(start - rock.hp).toBeGreaterThanOrEqual(3.75);
    expect(start - rock.hp).toBeLessThanOrEqual(4.25);
    expect(beamOf(alone)?.hit).toBe(true);

    const paired = quietSim();
    armed(paired.ship, { gun: "laser", gunLeft: "gun2" });
    rockAt(paired, 300, 0);
    expect(fire(paired, 4)).toBe(bites);
  });

  it("reaches its own reach and no further", () => {
    const sim = quietSim();
    armed(sim.ship, { gun: "laser" });
    fire(sim, 0.1);
    const beam = beamOf(sim)!;
    expect(beam.hit).toBe(false);
    expect(Math.hypot(beam.ex - beam.x, beam.ey - beam.y)).toBeCloseTo(gunOf(DEFAULTS, "laser", false).reach, 6);

    // A rock just past the end is untouched; one just inside is bitten.
    const reach = gunOf(DEFAULTS, "laser", false).reach;
    const past = quietSim();
    armed(past.ship, { gun: "laser" });
    const muzzle = beam.x - sim.ship.x;
    const far = rockAt(past, 0, 0);
    far.x = past.ship.x + muzzle + reach + far.radius + 5;
    const near = quietSim();
    armed(near.ship, { gun: "laser" });
    const close = rockAt(near, 0, 0);
    close.x = near.ship.x + muzzle + reach + close.radius - 5;
    const [farHp, closeHp] = [far.hp, close.hp];
    fire(past, 1);
    fire(near, 1);
    expect(far.hp).toBe(farHp);
    expect(close.hp).toBeLessThan(closeHp);
  });

  it("reaches a third as far in a turret", () => {
    const sim = quietSim({ floaterStart: true });
    sim.devSet(sim.ship, "turret", true);
    sim.devSet(sim.ship, "laser", true);
    const mount = Object.keys(sim.ship.fit).find((id) => sim.ship.fit[id]?.part === "laser")!;
    expect(mount.startsWith("turretGun")).toBe(true);
    sim.ship.aim = { x: sim.ship.x + 1000, y: sim.ship.y };
    fire(sim, 0.5, mount);
    const beam = beamOf(sim)!;
    expect(Math.hypot(beam.ex - beam.x, beam.ey - beam.y)).toBeCloseTo(gunOf(DEFAULTS, "laser", true).reach, 6);
  });

  it("stops at a ship in front of a rock, and hurts it as a shot does", () => {
    const sim = quietSim({ trafficRacers: 1, trafficPatience: 1e9, trafficRecords: false });
    armed(sim.ship, { gun: "laser" });
    const rock = rockAt(sim, 450);
    const other = sim.traffic[0].ship;
    // Unarmed, so the rock's hp is the laser's alone to take.
    for (const [mount, module] of Object.entries(other.fit)) if (module && partOf(module.part).kind === "gun") delete other.fit[mount];
    refresh(other);
    const hull = other.hull;
    const hp = rock.hp;
    let bites = 0;
    sim.controls.fire = true;
    for (let i = 0; i < Math.round(1 / TICK); i++) {
      Object.assign(other, { x: sim.ship.x + 200, y: sim.ship.y, px: sim.ship.x + 200, py: sim.ship.y, vx: 0, vy: 0 });
      sim.step();
      if (sim.ship.shotAgo.get("gun") === 0) bites++;
    }
    expect(bites).toBeGreaterThan(2);
    expect(rock.hp).toBe(hp);
    expect(hull - other.hull).toBeCloseTo(bites * gunOf(DEFAULTS, "laser", false).ship, 6);
    expect(other.shotFrom).not.toBeNull();
  });

  it("marks you with every pirate when it bites one, as a shot does", () => {
    const sim = quietSim({ pirates: 1 });
    armed(sim.ship, { gun: "laser" });
    const pirate = sim.fighters.find((each) => each.ship.faction === "pirate")!.ship;
    expect(sim.ship.marked).toBe(false);
    sim.controls.fire = true;
    for (let i = 0; i < Math.round(0.5 / TICK); i++) {
      Object.assign(pirate, { x: sim.ship.x + 250, y: sim.ship.y, px: sim.ship.x + 250, py: sim.ship.y, vx: 0, vy: 0 });
      sim.step();
    }
    expect(sim.ship.marked).toBe(true);
  });

  it("stops at a station", () => {
    const sim = quietSim();
    armed(sim.ship, { gun: "laser" });
    const x = sim.station.x - STATION_HALF - 250;
    const y = sim.station.y;
    Object.assign(sim.ship, { x, y, px: x, py: y });
    fire(sim, 0.2);
    const beam = beamOf(sim)!;
    expect(beam.hit).toBe(true);
    expect(beam.ex).toBeLessThan(sim.station.x);
  });

  it("frees about as much ore over a rock's hp as Gun 2", () => {
    // Fast rates, so a few hundred hp go by in seconds; the shares are what's measured.
    const freed = (part: PartId): number => {
      const sim = quietSim({ laserBites: 40, gun2ShotsPerSecond: 10 });
      armed(sim.ship, { gun: part });
      const rock = rockAt(sim, 300);
      const release = vi.spyOn(sim as unknown as { releaseOre: () => void }, "releaseOre").mockImplementation(() => {});
      const start = rock.hp;
      // Pinned in place: over a minute the rock would drift off the line.
      const { x, y } = rock;
      for (let i = 0; i < 90 && start - rock.hp < 300; i++) {
        Object.assign(rock, { x, y, px: x, py: y, vx: 0, vy: 0 });
        fire(sim, 1);
      }
      expect(start - rock.hp).toBeGreaterThanOrEqual(300);
      return release.mock.calls.length / (start - rock.hp);
    };
    // About ore, not ammo: Gun 2 never runs dry here.
    const restore = gunsFireFreely();
    let laser = 0;
    let two = 0;
    try {
      laser = freed("laser");
      two = freed("gun2");
    } finally {
      restore();
    }
    expect(two).toBeGreaterThan(0);
    expect(Math.abs(laser - two) / two).toBeLessThan(0.15);
  });

  it("uses no ammo, and fires with none aboard", () => {
    const sim = quietSim();
    armed(sim.ship, { gun: "laser" });
    sim.ship.hold = sim.ship.hold.filter((placed) => placed.module.part !== "ammo");
    const rock = rockAt(sim, 300);
    const hp = rock.hp;
    fire(sim, 1);
    expect(rock.hp).toBeLessThan(hp);
    expect(sim.chargesAboard(sim.ship)).toBe(0);
  });

  it("keeps a ship with only a laser from being crippled", () => {
    const sim = quietSim();
    armed(sim.ship, { gun: "laser" });
    expect(sim.crippled(sim.ship)).toBe(false);
    armed(sim.ship, {});
    expect(sim.crippled(sim.ship)).toBe(true);
    armed(sim.ship, { gun: "laser" });
    sim.ship.fit.gun!.wear = 1;
    refresh(sim.ship);
    expect(sim.crippled(sim.ship)).toBe(true);
  });

  it("bites on auto-mine without holding Space's wait", () => {
    const sim = quietSim();
    armed(sim.ship, { gun: "laser" });
    sim.devSet(sim.ship, "targeting", true);
    sim.devSet(sim.ship, "autoMine", true);
    const rock = rockAt(sim, 300);
    sim.selectTarget(sim.ship, rock);
    const hp = rock.hp;
    const bites = fire(sim, 2, "gun", false);
    expect(bites).toBeGreaterThan(4);
    expect(rock.hp).toBeLessThan(hp);
    expect(sim.ship.cooldown).toBe(0);
    expect(sim.controls.fire).toBe(false);
  });
});
