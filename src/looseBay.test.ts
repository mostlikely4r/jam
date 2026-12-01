/**
 * Loose blocks for the player (`docs/cargo-bays-plan.md`, step 2): what the player scoops tumbles
 * loose in the bay, the entry clogs, and a click places a block. On a small world the test makes
 * itself: no traffic, no rocks, the racer and its small bay.
 */
import { describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { mountOf } from "./fitting";
import { canPlace } from "./grid";
import { shapeOf, type PartId } from "./parts";
import { blockCorners, blockSize, LOOSE_SCALE, looseCells, type LooseBlock } from "./looseBay";
import { roundTrip } from "./save";
import { SHIP_RADIUS, Sim, TICK, type Loose } from "./sim";
import { withoutAmmo } from "./testing";
import { DEFAULTS } from "./tuning";

const ORE = "ore" as PartId;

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

/** The player in its racer, still, far out from the station, with an empty bay. */
function outThere(world: Partial<typeof WORLD> = {}): Sim {
  const sim = withoutAmmo(homeSim(1, { ...WORLD, ...world }));
  const { ship } = sim;
  ship.x = ship.px = sim.station.x + 3000;
  ship.y = ship.py = sim.station.y;
  ship.vx = ship.vy = 0;
  ship.angle = ship.prevAngle = 0;
  ship.spin = 0;
  return sim;
}

/** The player's (only) bay. */
function bayOf(sim: Sim): string {
  return sim.bays(sim.ship)[0].mount;
}

/** A piece of ore right on the ship, moving with it. */
function oreOnShip(sim: Sim, item: PartId = ORE): Loose {
  const { ship } = sim;
  const ore: Loose = { x: ship.x, y: ship.y, px: ship.x, py: ship.y, vx: ship.vx, vy: ship.vy, kind: 0, item, wear: 0, count: 1 };
  sim.ores.push(ore);
  return ore;
}

/** A still, sleeping block of ore in the bay with its middle at x, y on the grid. */
function sleeper(sim: Sim, x: number, y: number): LooseBlock {
  const block: LooseBlock = { module: { part: ORE, wear: 0 }, bay: bayOf(sim), x, y, angle: 0, vx: 0, vy: 0, spin: 0, still: 10 };
  sim.ship.loose.push(block);
  return block;
}

/** A block over the middle of the racer's two-cell entry, so nothing else gets in. */
function clog(sim: Sim): LooseBlock {
  const grid = sim.bayOf(sim.ship, bayOf(sim))!;
  expect(grid.entry, "the racer's bay has its entry on its front edge").toMatchObject({ y: 0 });
  const { x, size = 1 } = grid.entry!;
  return sleeper(sim, x + size / 2, 0.5);
}

describe("loose blocks for the player", () => {
  it("a scooped item arrives loose, in the bay it came in through", () => {
    const sim = outThere();
    const ore = oreOnShip(sim);
    sim.step();
    expect(sim.ores).not.toContain(ore);
    expect(sim.ship.loose.map((block) => block.module.part)).toEqual([ORE]);
    expect(sim.ship.loose[0].bay).toBe(bayOf(sim));
    expect(sim.ship.hold).toEqual([]);
    // Loose items are the ship's cargo.
    expect(sim.oreIn(sim.ship)).toBe(1);
  });

  it("comes in moving inward, and settles to sleep in the bay", () => {
    const sim = outThere();
    oreOnShip(sim);
    sim.step();
    const block = sim.ship.loose[0];
    const grid = sim.bayOf(sim.ship, bayOf(sim))!;
    for (let i = 0; i < 10 / TICK; i++) sim.step();
    expect(block.y, "it went in from the front edge").toBeGreaterThan(1);
    expect(block.vx).toBe(0);
    expect(block.vy).toBe(0);
    // Inside the bay's walls.
    for (const corner of blockCorners(block)) {
      expect(corner.x).toBeGreaterThan(-0.05);
      expect(corner.y).toBeGreaterThan(-0.05);
      expect(corner.x).toBeLessThan(grid.w + 0.05);
      expect(corner.y).toBeLessThan(grid.h + 0.05);
    }
  });

  it("a block over the entry stops the next item, which waits entryWait at the mouth and then drifts", () => {
    const sim = outThere();
    const { ship } = sim;
    clog(sim);
    expect(sim.intakeOpen(ship)).toBe(false);
    expect(sim.cargoSpace(ship)).toBe(0);
    const ore = oreOnShip(sim);
    sim.step();
    expect(sim.ores).toContain(ore);
    expect(ore.mouth).toBeGreaterThan(0);
    expect(ore.caughtBy).toBe(ship);
    // Held at the mouth while the ship moves on.
    ship.vx = 30;
    const ticks = Math.round(sim.tuning.entryWait / TICK);
    for (let i = 0; i < ticks - 3; i++) sim.step();
    expect(ore.mouth).toBeDefined();
    expect(Math.hypot(ore.x - ship.x, ore.y - ship.y)).toBeLessThan(SHIP_RADIUS * 2);
    for (let i = 0; i < 6; i++) sim.step();
    expect(ore.mouth).toBeUndefined();
    expect(ore.caughtBy).toBeNull();
    expect(ore.spurned).toBeGreaterThan(0);
    expect(sim.ores).toContain(ore);
    expect(ship.loose).toHaveLength(1);
    // Let go, it drifts away from the ship.
    for (let i = 0; i < 1 / TICK; i++) sim.step();
    expect(Math.hypot(ore.x - ship.x, ore.y - ship.y)).toBeGreaterThan(SHIP_RADIUS);
  });

  it("placing a loose block snaps it to a cell where it sticks and clears the entry", () => {
    const sim = outThere();
    const { ship } = sim;
    clog(sim);
    expect(sim.placeLoose(ship, 0)).toBe(true);
    expect(ship.loose).toEqual([]);
    expect(ship.hold).toHaveLength(1);
    const grid = sim.bayOf(ship, bayOf(sim))!;
    const placed = ship.hold[0];
    expect(placed.bay).toBe(bayOf(sim));
    expect(canPlace(grid, ship.hold, placed)).toBe(true);
    expect(sim.intakeOpen(ship)).toBe(true);
    // And the next piece comes in.
    const ore = oreOnShip(sim);
    sim.step();
    expect(sim.ores).not.toContain(ore);
    expect(ship.loose).toHaveLength(1);
  });

  it("placing a block with no spot where it sticks changes nothing", () => {
    const sim = outThere();
    const { ship } = sim;
    sim.setOre(ship, 100);
    const block = sleeper(sim, 0.5, 0.5);
    const before = ship.hold.length;
    expect(sim.placeLoose(ship, 0)).toBe(false);
    expect(ship.loose).toEqual([block]);
    expect(ship.hold).toHaveLength(before);
  });

  it("thrust moves loose blocks: a burn throws them to the back of the bay", () => {
    const sim = outThere();
    const { ship } = sim;
    const grid = sim.bayOf(ship, bayOf(sim))!;
    const block = sleeper(sim, grid.w / 2, grid.h / 2);
    sim.step();
    expect(block.y).toBe(grid.h / 2);
    ship.controls.thrust = 1;
    for (let i = 0; i < 1 / TICK; i++) sim.step();
    ship.controls.thrust = 0;
    expect(block.y).toBeGreaterThan(grid.h / 2 + 0.5);
  });

  it("selling takes loose ore before placed ore", () => {
    const sim = outThere();
    const { ship } = sim;
    sim.setOre(ship, 2);
    sleeper(sim, 1, 4);
    expect(sim.oreIn(ship)).toBe(3);
    // Docked, the station buys one a beat.
    ship.x = ship.px = sim.dockPoint(false, sim.station).x;
    ship.y = ship.py = sim.dockPoint(false, sim.station).y;
    for (let i = 0; i < 200 && sim.oreIn(ship) === 3; i++) sim.step();
    expect(sim.oreIn(ship)).toBe(2);
    expect(ship.loose).toEqual([]);
    expect(ship.hold.filter((item) => item.module.part === ORE)).toHaveLength(2);
  });

  it("a wreck sets its loose blocks adrift", () => {
    const sim = outThere();
    const { ship } = sim;
    sleeper(sim, 1, 4);
    sleeper(sim, 1, 2);
    const before = sim.ores.length;
    ship.critical = TICK / 2;
    sim.step();
    expect(ship.wrecks).toBe(1);
    expect(ship.loose).toEqual([]);
    expect(sim.ores.length).toBe(before + 2);
  });

  it("a destroyed bay sets its loose blocks adrift", () => {
    const sim = outThere();
    const { ship } = sim;
    const mount = mountOf(ship.model, bayOf(sim))!;
    sleeper(sim, 1, 4);
    const before = sim.ores.length;
    sim.damageModule(ship, mount.x * SHIP_RADIUS, mount.y * SHIP_RADIUS, sim.tuning.moduleToughness * 10);
    expect(ship.fit[mount.id]!.wear).toBe(1);
    expect(ship.loose).toEqual([]);
    expect(sim.ores.length).toBe(before + 1);
  });

  it("a save round-trips them, where they are and turned as they are", () => {
    const sim = outThere();
    const block = sleeper(sim, 1.25, 3.5);
    block.angle = 0.6;
    block.vx = 0.5;
    const loaded = homeSim(1, WORLD);
    roundTrip(sim, loaded);
    expect(loaded.ship.loose).toEqual([{ ...block }]);
    expect(loaded.ship.loose[0]).not.toBe(block);
  });

  it("docked, a loose block moves like any item: to a spot in the bay, to the locker, or sold", () => {
    const sim = outThere();
    const { ship } = sim;
    ship.x = ship.px = sim.dockPoint(false, sim.station).x;
    ship.y = ship.py = sim.dockPoint(false, sim.station).y;
    const gun: LooseBlock = { module: { part: "gun2" as PartId, wear: 0 }, bay: bayOf(sim), x: 1, y: 3, angle: 0.3, vx: 0, vy: 0, spin: 0, still: 10 };
    ship.loose.push(gun);
    sleeper(sim, 1, 1);
    // Onto the floor of the bay: the back row touches the wall.
    const grid = sim.bayOf(ship, bayOf(sim))!;
    expect(sim.toHold(ship, { at: "loose", index: 0 }, { x: 0, y: grid.h - 2, turned: false, bay: bayOf(sim) })).toBe(true);
    expect(ship.hold.map((item) => item.module.part)).toEqual(["gun2"]);
    expect(ship.loose).toHaveLength(1);
    expect(sim.toLocker(ship, { at: "hold", index: 0 })).toBe(true);
    const credits = sim.accountOf(ship).credits;
    expect(sim.sellItem(ship, { at: "loose", index: 0 })).toBe(true);
    expect(ship.loose).toEqual([]);
    expect(sim.accountOf(ship).credits).toBeGreaterThan(credits);
  });

  it("the dev scoop brings ore in loose until the entry clogs", () => {
    const sim = outThere();
    const { ship } = sim;
    const grid = sim.bayOf(ship, bayOf(sim))!;
    expect(sim.devScoopLoose(ship, 3)).toBe(3);
    expect(ship.loose).toHaveLength(3);
    const taken = sim.devScoopLoose(ship, grid.w * grid.h * 2);
    expect(taken).toBeLessThanOrEqual(grid.w * grid.h);
    expect(sim.intakeOpen(ship)).toBe(false);
    expect(sim.cargoSpace(ship)).toBe(0);
  });

  it("an AI miner still places what it scoops at once", () => {
    const sim = outThere({ testDrones: 1 });
    const drone = sim.drones[0].ship;
    sim.setOre(drone, 0);
    const ore: Loose = { x: drone.x, y: drone.y, px: drone.x, py: drone.y, vx: drone.vx, vy: drone.vy, kind: 0, item: ORE, wear: 0, count: 1 };
    sim.ores.push(ore);
    sim.step();
    expect(sim.ores).not.toContain(ore);
    expect(drone.loose).toEqual([]);
    expect(drone.hold.filter((item) => item.module.part === ORE)).toHaveLength(1);
  });
});

describe("loose blocks against placed items", () => {
  it("are smaller than placed, but take their placed room", () => {
    const module = { part: ORE } as LooseBlock["module"];
    const placed = shapeOf(ORE);
    expect(LOOSE_SCALE).toBeLessThan(1);
    expect(blockSize(module)).toEqual({ w: placed.w * LOOSE_SCALE, h: placed.h * LOOSE_SCALE });
    const block = { module, bay: "bay", x: 1, y: 1, angle: 0, vx: 0, vy: 0, spin: 0, still: 0 } as LooseBlock;
    expect(looseCells([block, block])).toBe(2 * placed.w * placed.h);
  });
});
