/**
 * A station growing its long arm (`docs/station-arm-plan.md`): when it starts, its blocks, the swap,
 * docking at the new ends, and saves. On the plain home's station, given an ore factory that makes
 * steel, told to grow into `stationArm`.
 */
import { afterEach, describe, expect, it } from "vitest";
import { blocksToGo } from "./construction";
import { stationsFor } from "./designer/link";
import { parseWorld, seedWorld, stringifyWorld, walk } from "./designer/world";
import { hullEdge, hullMounts, hullsFor } from "./fitting";
import { HULL_UNIT, partOn, resolveParts } from "./frameParts";
import { homeFields, homeOf, homeSim, homeStation, type Home } from "./home";
import { insideOutline } from "./outline";
import type { PartId } from "./parts";
import { blueprintItemId, recipeFor } from "./items";
import type { DronePilot } from "./pilot";
import { roundTrip } from "./save";
import { berthsOf, isBlock, onBody, SHIP_RADIUS, stationOutline, TICK, type Base, type Block, type Ship, type Sim } from "./sim";
import { FRAME_GROWTHS, frameGrowth, nextSlice, slideOffset } from "./stationSize";
import { armBerth, onStage, realStage } from "./stationStages";
import { breathe, breatheNow, withOreFactory } from "./testing";
import { DEFAULTS, type Tuning } from "./tuning";

afterEach(breathe);

const ARM = "stationArm";
const GROWTH = frameGrowth(ARM)!;
const STEEL = "steel" as PartId;
const FIBRE = "carbonFibre" as PartId;
const IRON = "iron" as PartId;
/** How long the tests' station has to be short: the ten minutes, quicker. */
const SHORT = 20;

const QUIET: Partial<Tuning & Home> = {
  stationInterior: true,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  rockCount: 0,
  rockInflow: 0,
  haulers: false,
  chatter: false,
  growthShortSeconds: SHORT,
  armSlideSeconds: 3,
};

interface World {
  sim: Sim;
  base: Base;
}

function world(settings: Partial<Tuning & Home> = {}, growsTo: string | null = ARM): World {
  const sim = homeSim(1, { ...DEFAULTS, ...QUIET, ...settings } as Tuning & Partial<Home>);
  const spec = withOreFactory(homeStation(homeOf(sim)), { [STEEL]: 40 });
  sim.applyLayout(homeFields(sim), [{ ...spec, ...(growsTo ? { growsTo } : {}) }]);
  const base = sim.bases[0];
  base.ore.clear();
  base.account.credits = 5000;
  hold(base, { [STEEL]: 0, [FIBRE]: 0 });
  away(sim);
  return { sim, base };
}

function hold(base: Base, stock: Record<string, number>): void {
  for (const [id, n] of Object.entries(stock)) {
    if (n > 0) base.stock.set(id as PartId, n);
    else base.stock.delete(id as PartId);
  }
}

const put = (sim: Sim, ship: Ship, local: { x: number; y: number }) => {
  const at = onBody(sim.bases[0].body, local);
  Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
  // Flown from here on, if it was on its way as a record.
  const pilot = sim.traffic.find((each) => each.ship === ship);
  if (pilot) pilot.record = null;
};
/** The player off to the side, out of the way but in view. */
const away = (sim: Sim) => {
  sim.ship.dock = null;
  put(sim, sim.ship, { x: -1500, y: 0 });
};

async function run(sim: Sim, seconds: number, until: () => boolean = () => false, each?: () => void): Promise<boolean> {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    sim.events.length = 0;
    each?.();
    if (until()) return true;
    await breatheNow(i);
  }
  return until();
}

/** One that has started, with stock for this many blocks past the reserve. */
function building(blocks = 0, settings: Partial<Tuning & Home> = {}): World {
  const made = world(settings);
  expect(made.sim.devStartArm()).toContain("started");
  const keep = made.sim.tuning.stationReserveParts;
  hold(made.base, { [STEEL]: keep + blocks, [FIBRE]: keep + blocks * 5 });
  return made;
}

/** One whose arm is on. */
async function grown(settings: Partial<Tuning & Home> = {}): Promise<World> {
  const made = building(0, settings);
  made.sim.devFinishArm();
  expect(await run(made.sim, 10, () => made.base.size === ARM)).toBe(true);
  return made;
}

/** A traffic pilot whose only wish is to dock here. It pays for the beam unless told to fly by hand. */
function dockOnly(sim: Sim, pilot: DronePilot, idle = false): { dock: boolean } {
  const wants = { dock: true };
  const bare = pilot as unknown as { update: (sim: Sim) => void; dockAt: (sim: Sim, station: unknown) => boolean };
  bare.update = () => {
    const { ship } = pilot;
    Object.assign(ship.controls, { thrust: 0, strafe: 0, turn: 0, fire: false, retro: false, stabilize: false });
    ship.dockIdle = false;
    if (!wants.dock) return;
    const docked = bare.dockAt(sim, sim.bases[0].body);
    if (docked && idle) ship.dockIdle = true;
  };
  return wants;
}

const local = (sim: Sim, at: { x: number; y: number }) => {
  const { body } = sim.bases[0];
  const [dx, dy] = [at.x - body.x, at.y - body.y];
  const [cos, sin] = [Math.cos(body.rotation), Math.sin(body.rotation)];
  return { x: dx * cos + dy * sin, y: dy * cos - dx * sin };
};
const inHull = (sim: Sim, ship: Ship) => {
  const at = local(sim, ship);
  return insideOutline(stationOutline(sim.bases[0].body.frame).outline, at.x, at.y);
};

describe("the arm's frame", () => {
  const { outline } = stationOutline(ARM);
  const parts = resolveParts(ARM);

  it("has the station's mounts, where they were but for the ways in, and one more for a ship of its own", () => {
    const now = new Map(hullMounts(ARM).map((mount) => [mount.id, mount]));
    for (const mount of hullMounts("station")) {
      const same = now.get(mount.id);
      expect(same, mount.id).toBeDefined();
      expect(same!.types).toEqual(mount.types);
      if (mount.id !== "haulerBerth") expect([same!.x, same!.y]).toEqual([mount.x, mount.y]);
    }
    expect(now.get("shipBerth")).toMatchObject({ types: ["berth"] });
    expect(parts.some((part) => part.mount === "shipBerth")).toBe(false);
  });

  it("has an interior with nothing wrong, its rooms and berths on the right side of the outline", () => {
    const { rooms } = partOn(parts, "interior")!.data;
    expect(rooms.length).toBeGreaterThan(0);
    const { sim } = world({}, null);
    const spec = { ...sim.bases[0].spec, frame: ARM };
    sim.applyLayout(undefined, [spec]);
    const interior = sim.interiorOf(sim.bases[0].body)!;
    // The sim leaves out an interior with anything wrong.
    expect(interior).not.toBeNull();
    for (const cell of interior.cells) for (const [dx, dy] of [[-29, -29], [29, -29], [29, 29], [-29, 29]]) expect(insideOutline(outline, cell.x + dx, cell.y + dy)).toBe(true);
    expect(insideOutline(outline, interior.approach.x, interior.approach.y)).toBe(false);
    const [berth] = berthsOf(sim.bases[0].body);
    expect(insideOutline(outline, berth.x, berth.y)).toBe(false);
    // Nose in: backing out leads straight away from the head.
    expect(berth.dx).toBeCloseTo(-Math.cos(berth.heading));
    expect(berth.dy).toBeCloseTo(-Math.sin(berth.heading));
  });

  it("is what the first stage draws, and what is put together beside the station", () => {
    const { stage, core } = realStage(ARM);
    expect([stage, core]).toEqual([1, "station"]);
    const square = stationOutline(core).outline;
    const drawn = (x: number, y: number) => insideOutline(square, x, y) || onStage(stage, x, y);
    const added = GROWTH.shape.map(([x, y]) => ({ x, y }));
    for (let x = -205; x <= 205; x += 10) {
      for (let y = -505; y <= 185; y += 10) {
        const solid = insideOutline(outline, x, y);
        expect(solid, `${x}, ${y}`).toBe(drawn(x, y));
        expect(insideOutline(square, x, y) || insideOutline(added, x, y)).toBe(solid);
      }
    }
    const nose = Math.max(...hullEdge(hullsFor("hauler")[0]).map(([x]) => x)) * SHIP_RADIUS;
    const mount = hullMounts(ARM).find((each) => each.id === "haulerBerth")!;
    const berth = armBerth(nose);
    expect(mount.x * HULL_UNIT).toBeCloseTo(berth.x);
    expect(mount.y * HULL_UNIT).toBeCloseTo(berth.y, 0);
  });

  it("is a frame that exists, as every one a station can grow into", () => {
    for (const growth of FRAME_GROWTHS) expect(hullsFor("station")).toContain(growth.frame);
  });
});

describe("the designer", () => {
  it("keeps what a station grows into, hands it to the sim, and drops what isn't a station's frame", () => {
    const world = seedWorld();
    const station = walk(world).find(({ node }) => node.kind === "station")!.node;
    const told = (from: typeof world) => stationsFor(from).filter((spec) => spec.growsTo !== undefined);
    expect(told(world)).toHaveLength(0);
    station.growsTo = ARM;
    const text = stringifyWorld(world);
    const read = parseWorld(text)!;
    expect(stringifyWorld(read)).toBe(text);
    expect(told(read).length).toBeGreaterThan(0);
    expect(told(read).every((spec) => spec.growsTo === ARM)).toBe(true);
    expect(told(parseWorld(text.replace(`"growsTo": "${ARM}"`, '"growsTo": "nonsense"'))!)).toHaveLength(0);
  });
});

describe("starting", () => {
  it("takes being short of steel, with no iron, for the whole time", async () => {
    const { sim, base } = world();
    await run(sim, SHORT - 2);
    expect(base.growingTo).toBeNull();
    // Iron to make some of: the count starts again.
    base.ore.set(IRON, 1);
    await run(sim, 2);
    expect(base.sizeShort).toBe(0);
    base.ore.delete(IRON);
    hold(base, { [STEEL]: 0 });
    await run(sim, SHORT - 2);
    expect(base.growingTo).toBeNull();
    const credits = base.account.credits;
    await run(sim, 4);
    expect(base.growingTo).toMatchObject({ frame: ARM, stage: "building" });
    expect(base.account.credits).toBe(credits - DEFAULTS.armPrice);
    expect(blocksToGo(base.growingTo!.build, sim.blockSize())).toBe(12);
  });

  it("doesn't happen with steel enough, with growth off, without the money, or with nothing to grow into", async () => {
    const enough = world();
    hold(enough.base, { [STEEL]: 30 });
    const off = world({ stationGrowth: false });
    const poor = world();
    poor.base.account.credits = DEFAULTS.armPrice + DEFAULTS.stationCashBuffer - 1;
    const plain = world({}, null);
    for (const { sim, base } of [enough, off, poor, plain]) {
      await run(sim, SHORT + 5);
      expect(base.growingTo).toBeNull();
    }
    expect(plain.sim.devStartArm()).toContain("can't");
    // The dev button gives it the money it lacks, and the other one what its blocks are made of.
    expect(poor.sim.devStartArm()).toContain("started");
    expect(poor.base.account.credits).toBe(DEFAULTS.stationCashBuffer);
    expect(poor.sim.devBringParts()).toContain("steel");
    await run(poor.sim, 1);
    expect(poor.base.blocks.length).toBeGreaterThan(0);
  });

  it("isn't counted before the game begins", () => {
    const { sim, base } = world();
    sim.warmUp(SHORT * 3);
    expect(base.sizeShort).toBe(0);
    expect(base.growingTo).toBeNull();
  });
});

describe("its blocks", () => {
  it("are made from what the station can spare, and ask its ore factory for the steel they lack", async () => {
    const { sim, base } = building(3);
    const plain = world().sim;
    expect(sim.goodsTarget(base, STEEL)).toBe(plain.goodsTarget(plain.bases[0], STEEL) + 12);
    await run(sim, 1);
    expect(base.blocks).toHaveLength(sim.tuning.blocksWaiting);
    expect(base.blocks[0].site).toBe(base.growingTo);
    expect(sim.stationTip(base).text).toContain("Building: a long arm, 0 of 12 blocks\nA block waits to be towed");
    base.blocks = [];
    hold(base, { [STEEL]: 0, [FIBRE]: 100 });
    expect(sim.stationTip(base).text).toMatch(/Waiting for 12 steel \(needs iron/);
    // What steel is made of comes in, and with it the blocks.
    for (const each of recipeFor(STEEL)!.inputs) base.ore.set(each.item as PartId, each.n * 10);
    expect(await run(sim, 1500, () => base.blocks.length > 0)).toBe(true);
  }, 60000);

  it("finish it, with every part and every credit accounted for", async () => {
    const { sim, base } = building(12, { blocksWaiting: 12 });
    const { ship } = sim;
    const start = { station: base.account.credits, player: ship.credits, steel: base.stock.get(STEEL)!, fibre: base.stock.get(FIBRE)! };
    ship.credits = start.player = 5000;
    const site = base.growingTo!;
    sim.devSet(ship, "clamp", true);
    for (let i = 0; i < 12; i++) {
      await run(sim, 0.1, () => base.blocks.length > 0);
      expect(sim.claimBlockJob(ship, base)).not.toBeNull();
      put(sim, ship, local(sim, sim.blockSpot(base)));
      expect(sim.grabPadBlock(ship)).toBe(true);
      const slice = sim.siteSpot(site);
      Object.assign(ship, { x: slice.x, y: slice.y, px: slice.x, py: slice.y, vx: 0, vy: 0 });
      sim.step();
      sim.releaseTow(ship);
      expect(await run(sim, 5, () => blocksToGo(site.build, sim.blockSize()) === 11 - i)).toBe(true);
    }
    expect(site.build).toMatchObject({ left: 0, used: 12 * sim.blockSize(), paid: DEFAULTS.armPrice });
    expect(start.steel - base.stock.get(STEEL)!).toBe(12);
    expect(start.fibre - base.stock.get(FIBRE)!).toBe(60);
    expect(ship.credits).toBe(start.player + DEFAULTS.armPrice);
    expect(base.account.credits).toBe(start.station);
    expect(site.stage).not.toBe("building");
  }, 60000);

  it("go in a slice at a time, from the foot to the head", () => {
    const { base, sim } = building();
    const ys = Array.from({ length: 12 }, () => {
      const { y } = nextSlice(GROWTH, base.growingTo!.build);
      sim.devAddArmBlock();
      return y;
    });
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeLessThan(ys[i - 1]);
    expect(ys[0]).toBeLessThan(GROWTH.foot);
    expect(ys[11]).toBeGreaterThan(GROWTH.head);
  });

  it("give the deposit back when the layout no longer has it grow", async () => {
    const { sim, base } = building(2);
    const { ship } = sim;
    ship.credits = 1000;
    const credits = base.account.credits;
    await run(sim, 0.1);
    sim.claimBlockJob(ship, base);
    const { growsTo: _, ...spec } = base.spec;
    sim.applyLayout(undefined, [spec]);
    expect(base.growingTo).toBeNull();
    expect(base.blocks).toHaveLength(0);
    expect(ship.credits).toBe(1000);
    expect(base.account.credits).toBe(credits + DEFAULTS.armPrice);
  });
});

describe("a block for the arm", () => {
  function towShip(settings: Partial<Tuning & Home> = {}): World & { pilot: DronePilot } {
    const made = building(1, { trafficFloaters: 1, ...settings });
    const [pilot] = made.sim.traffic;
    pilot.towShip = true;
    made.sim.devSet(pilot.ship, "towControl", true);
    made.sim.devSet(pilot.ship, "clamp", true);
    made.sim.accountOf(pilot.ship).credits = 10000;
    pilot.record = null;
    pilot.ship.dock = null;
    return { ...made, pilot };
  }

  it("is taken from the pad and set in by a flown tow ship", async () => {
    const { sim, base, pilot } = towShip();
    const site = base.growingTo!;
    await run(sim, 0.1, () => base.blocks.length > 0);
    put(sim, pilot.ship, { x: 300, y: 420 });
    expect(sim.claimBlockJob(pilot.ship, base)).not.toBeNull();
    let hit = false;
    expect(await run(sim, 240, () => site.build.used > 0, () => (hit ||= pilot.ship.hull < 1 || inHull(sim, pilot.ship)))).toBe(true);
    expect(hit).toBe(false);
    expect(site.build.used).toBe(sim.blockSize());
  }, 60000);

  it("is set in by a trip record", async () => {
    const { sim, base, pilot } = towShip();
    const site = base.growingTo!;
    await run(sim, 0.1, () => base.blocks.length > 0);
    // Nobody near: the ship goes on as a record.
    put(sim, sim.ship, { x: -60000, y: 60000 });
    put(sim, pilot.ship, { x: 300, y: 420 });
    expect(sim.claimBlockJob(pilot.ship, base)).not.toBeNull();
    let recorded = false;
    expect(await run(sim, 600, () => site.build.used > 0, () => (recorded ||= pilot.record?.site === site))).toBe(true);
    expect(recorded).toBe(true);
  }, 60000);

  it("is set in by the player's order on the station or the place beside it", async () => {
    const { sim, base } = building(1);
    const { ship } = sim;
    const site = base.growingTo!;
    for (const id of ["clamp", "towControl", "clickMove"]) sim.devSet(ship, id as PartId, true);
    ship.credits = 5000;
    expect(sim.orderPlace(base)).toBe(false);
    await run(sim, 0.1, () => base.blocks.length > 0);
    sim.claimBlockJob(ship, base);
    put(sim, ship, local(sim, sim.blockSpot(base)));
    expect(sim.grabPadBlock(ship)).toBe(true);
    const slice = sim.siteSpot(site);
    expect(sim.overStation(base, slice.x, slice.y)).toBe(true);
    expect(sim.orderPlace(base)).toBe(true);
    expect(await run(sim, 240, () => site.build.used > 0)).toBe(true);
  }, 60000);
});

describe("home's ships tow the arm's blocks", () => {
  /** Ships of its own at home, with rocks near enough to mine and sell, and one block to make. */
  function armShips(settings: Partial<Tuning & Home> = {}, credits = 5000): World {
    const made = building(1, {
      trafficRacers: 2,
      trafficFloaters: 0,
      trafficBuffer: 0,
      towShipChance: 0,
      rockCount: 60,
      rockDrift: 0,
      rockInflow: 0,
      fieldRadius: 500,
      stationDistance: 1000,
      quoteEmpty: 1,
      quoteFull: 1,
      ...settings,
    });
    made.base.account.credits = 100000;
    for (const pilot of made.sim.traffic) made.sim.accountOf(pilot.ship).credits = credits;
    return made;
  }

  /** A traffic ship at its stop, where it decides once a stay. */
  function atStop(sim: Sim, pilot: DronePilot): void {
    pilot.ship.dock = { base: sim.bases[0].id, kind: "pad", index: -1, stage: "stay" };
    Object.assign(pilot.ship, { vx: 0, vy: 0, spin: 0 });
  }

  it("turns one of home's ships for a waiting block, whatever hull it is and with its list still to buy", async () => {
    const { sim, base } = armShips({}, 10000);
    await run(sim, 0.2, () => base.blocks.length > 0);
    const [first, second] = sim.traffic;
    for (const pilot of [first, second]) atStop(sim, pilot);
    // A racer, not a floater: the arm's rule goes by a mount that takes the clamp, with its other
    // upgrades still to buy and no roll (towShipChance is 0).
    expect(first.ship.model).toBe("racer");
    expect(sim.wishlistFor(first.ship).length).toBeGreaterThan(0);
    expect(first.considerTow(sim)).toBe(true);
    expect(first.towShip).toBe(true);
    expect(second.considerTow(sim)).toBe(false);
    expect(second.towShip).toBe(false);
  });

  it("turns none without a block with no carrier waiting at the pad", async () => {
    const none = building(0, { trafficRacers: 2, trafficFloaters: 0, trafficBuffer: 0, towShipChance: 0 });
    const [first] = none.sim.traffic;
    atStop(none.sim, first);
    none.sim.accountOf(first.ship).credits = 10000;
    expect(none.sim.frameTowWanted(none.base)).toBe(false);
    expect(first.considerTow(none.sim)).toBe(false);
    expect(first.towShip).toBe(false);

    const taken = armShips();
    await run(taken.sim, 0.2, () => taken.base.blocks.length > 0);
    taken.base.blocks[0].carrier = taken.sim.traffic[0].ship;
    const second = taken.sim.traffic[1];
    atStop(taken.sim, second);
    expect(taken.sim.frameTowWanted(taken.base)).toBe(false);
    expect(second.considerTow(taken.sim)).toBe(false);
    expect(second.towShip).toBe(false);
  });

  it("turns none while the clamp is not unlocked at the station", async () => {
    const { sim, base } = armShips({}, 10000);
    base.stock.delete(blueprintItemId("clamp") as PartId);
    await run(sim, 0.2, () => base.blocks.length > 0);
    const [pilot] = sim.traffic;
    atStop(sim, pilot);
    expect(sim.unlocked("towControl", base)).toBe(true);
    expect(sim.unlocked("clamp", base)).toBe(false);
    expect(pilot.considerTow(sim)).toBe(false);
    expect(pilot.towShip).toBe(false);
  });

  it("leaves a miner behind: with a single traffic ship it does not turn", async () => {
    const { sim, base } = building(1, { trafficRacers: 1, trafficFloaters: 0, trafficBuffer: 0, towShipChance: 0 });
    await run(sim, 0.2, () => base.blocks.length > 0);
    const [only] = sim.traffic;
    atStop(sim, only);
    sim.accountOf(only.ship).credits = 10000;
    expect(sim.frameTowWanted(base)).toBe(true);
    expect(only.considerTow(sim)).toBe(false);
    expect(only.towShip).toBe(false);
  });

  it("never turns a ship with an owner", async () => {
    const { sim, base } = armShips({}, 10000);
    await run(sim, 0.2, () => base.blocks.length > 0);
    const [owned, other] = sim.traffic;
    owned.ship.owner = sim.ship;
    atStop(sim, owned);
    atStop(sim, other);
    expect(owned.considerTow(sim)).toBe(false);
    expect(owned.towShip).toBe(false);
    expect(other.considerTow(sim)).toBe(true);
    expect(other.towShip).toBe(true);
  });

  it("goes on mining and selling while it cannot afford the pair, in view", async () => {
    // Enough for the clamp, not for Tow control first (400) nor the pair (750): it must earn the rest.
    const { sim, base } = armShips({ quoteEmpty: 5, quoteFull: 5 }, 380);
    await run(sim, 0.2, () => base.blocks.length > 0);
    let mined = false;
    let sold = false;
    const watch = () => {
      for (const pilot of sim.traffic) {
        if (!pilot.towShip || sim.hasClamp(pilot.ship)) continue;
        if (sim.oreIn(pilot.ship) > 0) mined = true;
        if (pilot.ship.earned > 0) sold = true;
      }
    };
    const ready = await run(sim, 400, () => sim.traffic.some((pilot) => pilot.towShip && sim.hasClamp(pilot.ship) && pilot.ship.parts.has("towControl")), watch);
    expect(ready).toBe(true);
    expect(mined).toBe(true);
    expect(sold).toBe(true);
    const tow = sim.traffic.find((pilot) => pilot.towShip)!;
    expect(tow.ship.earned).toBeGreaterThanOrEqual(750 - 380);
  }, 60000);

  it("goes on mining and selling while it cannot afford the pair, as a record", async () => {
    const { sim, base } = armShips({ quoteEmpty: 5, quoteFull: 5 }, 380);
    await run(sim, 0.2, () => base.blocks.length > 0);
    put(sim, sim.ship, { x: -60000, y: 60000 });
    let mined = false;
    let sold = false;
    let recorded = false;
    const watch = () => {
      for (const pilot of sim.traffic) {
        if (pilot.record) recorded = true;
        if (!pilot.towShip || sim.hasClamp(pilot.ship)) continue;
        if (sim.oreIn(pilot.ship) > 0) mined = true;
        if (pilot.ship.earned > 0) sold = true;
      }
    };
    const ready = await run(sim, 400, () => sim.traffic.some((pilot) => pilot.towShip && sim.hasClamp(pilot.ship) && pilot.ship.parts.has("towControl")), watch);
    expect(ready).toBe(true);
    expect(recorded).toBe(true);
    expect(mined).toBe(true);
    expect(sold).toBe(true);
    const tow = sim.traffic.find((pilot) => pilot.towShip)!;
    expect(tow.ship.earned).toBeGreaterThanOrEqual(750 - 380);
  }, 60000);

  it("sets a block in by a flown ship that turned for it", async () => {
    const { sim, base } = armShips();
    await run(sim, 0.2, () => base.blocks.length > 0);
    const site = base.growingTo!;
    let recorded = false;
    const done = await run(
      sim,
      240,
      () => site.build.used > 0,
      () => {
        if (sim.traffic.some((pilot) => pilot.record)) recorded = true;
      },
    );
    expect(done).toBe(true);
    expect(recorded).toBe(false);
    expect(sim.traffic.some((pilot) => pilot.towShip)).toBe(true);
  }, 60000);

  it("sets a block in by a trip record that turned for it", async () => {
    const { sim, base } = armShips();
    await run(sim, 0.2, () => base.blocks.length > 0);
    put(sim, sim.ship, { x: -60000, y: 60000 });
    const site = base.growingTo!;
    let towedAsRecord = false;
    const done = await run(
      sim,
      600,
      () => site.build.used > 0,
      () => {
        if (sim.traffic.some((pilot) => pilot.towShip && pilot.record)) towedAsRecord = true;
      },
    );
    expect(done).toBe(true);
    expect(towedAsRecord).toBe(true);
  }, 60000);
});

describe("the swap", () => {
  it("waits for the docked player, however long, and lets nobody else in", async () => {
    const { sim, base } = building(0, { trafficRacers: 1 });
    expect(sim.dockInside(sim.ship, base)).toBe(true);
    const [pilot] = sim.traffic;
    const wants = dockOnly(sim, pilot);
    put(sim, pilot.ship, { x: -400, y: -500 });
    sim.devFinishArm();
    await run(sim, 40);
    expect(base.growingTo).toMatchObject({ stage: "closing" });
    expect(sim.ship.dock).toMatchObject({ stage: "clamped" });
    expect(sim.stationTip(base).text).toContain("The arm is ready: waiting for ships to leave");
    expect(pilot.ship.dock).toMatchObject({ stage: "claimed", index: -1 });
    expect(sim.dockInside(pilot.ship, base)).toBe(false);
    const was = { ...base.body.place };
    away(sim);
    expect(await run(sim, 40, () => base.size === ARM)).toBe(true);
    expect(base.body.frame).toBe(ARM);
    expect(base.body.offset).toEqual({ x: 0, y: 0 });
    expect(base.body.place.orbits).toEqual((was as unknown as typeof base.body.place).orbits);
    expect(base.growingTo).toBeNull();
    // The one in line goes in at the new end.
    void wants;
    expect(await run(sim, 90, () => pilot.ship.dock?.stage === "clamped")).toBe(true);
  }, 60000);

  it("sends off an idle ship, and not one with something to do", async () => {
    const { sim, base } = building(0, { trafficRacers: 2, dockYieldSeconds: 3 });
    const [idle, busy] = sim.traffic;
    dockOnly(sim, idle, true);
    const wants = dockOnly(sim, busy);
    expect(sim.dockInside(idle.ship, base) && sim.dockInside(busy.ship, base)).toBe(true);
    sim.devFinishArm();
    await run(sim, 15);
    expect(idle.ship.dock?.stage).not.toBe("clamped");
    expect(busy.ship.dock?.stage).toBe("clamped");
    expect(base.growingTo?.stage).toBe("closing");
    wants.dock = false;
    expect(await run(sim, 90, () => base.size === ARM)).toBe(true);
    for (const { ship } of sim.traffic) expect(ship.dock?.hand || ship.dock?.stage !== "claimed" || !inHull(sim, ship)).toBeTruthy();
    expect(inHull(sim, idle.ship)).toBe(false);
    expect(inHull(sim, busy.ship)).toBe(false);
  }, 60000);

  it("doesn't move or turn the station", async () => {
    const [still, grows] = [world(), building()];
    grows.sim.devFinishArm();
    await run(still.sim, 8);
    await run(grows.sim, 8);
    expect(grows.base.size).toBe(ARM);
    for (const key of ["x", "y", "rotation", "px", "py"] as const) expect(grows.base.body[key]).toBe(still.base.body[key]);
  });

  it("stops while a ship is in the way, and goes on when it's clear", async () => {
    const { sim, base } = building();
    sim.devFinishArm();
    await run(sim, 1);
    const site = base.growingTo!;
    expect(site.stage).toBe("sliding");
    const { slid } = site;
    expect(slid).toBeGreaterThan(0.5);
    await run(sim, 3, undefined, () => put(sim, sim.ship, { x: 200, y: -300 }));
    expect(site.slid).toBeLessThan(slid + 2 * TICK);
    away(sim);
    expect(await run(sim, 5, () => base.size === ARM)).toBe(true);
  });

  it("eases over from the side to its place", () => {
    expect(slideOffset(GROWTH, 0, 12)).toBe(GROWTH.shift);
    expect(slideOffset(GROWTH, 6, 12)).toBeCloseTo(GROWTH.shift / 2);
    expect(slideOffset(GROWTH, 12, 12)).toBe(0);
  });

  it("holds on to the arm with growth switched off after", async () => {
    const { sim, base } = await grown();
    sim.tuning.stationGrowth = false;
    await run(sim, 3);
    sim.applyLayout(undefined, [base.spec]);
    expect(base.body.frame).toBe(ARM);
  });
});

describe("a station with its arm", () => {
  it("takes the player in on the beam in the time it took before", async () => {
    const ride = async ({ sim, base }: World) => {
      const { ship } = sim;
      ship.credits = 1000;
      ship.tweaks = structuredClone(ship.tweaks);
      put(sim, ship, sim.interiorOf(base.body)!.approach);
      expect(await run(sim, 2, () => sim.dockAsking(ship) || ship.dock?.stage === "beamIn")).toBe(true);
      if (ship.dock?.stage !== "beamIn") sim.chooseDocking("auto");
      const from = sim.now;
      expect(await run(sim, 60, () => ship.dock?.stage === "clamped")).toBe(true);
      const took = sim.now - from;
      // And out through the tube.
      expect(sim.launch(ship)).toBe(true);
      expect(await run(sim, 30, () => ship.dock === null)).toBe(true);
      expect(inHull(sim, ship)).toBe(false);
      return took;
    };
    const before = await ride(world());
    const after = await ride(await grown());
    expect(Math.abs(after - before)).toBeLessThan(1);
  }, 60000);

  it("is docked at by a ship flying itself in, and left, without a scratch", async () => {
    const { sim, base } = await grown({ trafficRacers: 1 });
    const [pilot] = sim.traffic;
    const { ship } = pilot;
    for (const id of ["reverse", "strafe"]) sim.devSet(ship, id as PartId, true);
    const wants = dockOnly(sim, pilot);
    // From the far side: it has to go round the arm.
    put(sim, ship, { x: 900, y: 300 });
    ship.dock = null;
    const hull = ship.hull;
    expect(await run(sim, 300, () => ship.dock?.stage === "clamped")).toBe(true);
    wants.dock = false;
    expect(await run(sim, 200, () => ship.dock === null)).toBe(true);
    await run(sim, 2);
    expect(inHull(sim, ship)).toBe(false);
    expect(ship.hull).toBe(hull);
    expect(base.size).toBe(ARM);
  }, 60000);

  it("holds a hauler nose in at the head, and pushes it straight back off", async () => {
    const { sim, base } = await grown({ trafficRacers: 1 });
    const [pilot] = sim.traffic;
    const { ship } = pilot;
    ship.model = hullsFor("hauler")[0];
    const wants = dockOnly(sim, pilot);
    put(sim, ship, { x: 300, y: -1000 });
    ship.dock = null;
    expect(await run(sim, 200, () => ship.dock?.stage === "clamped")).toBe(true);
    expect(ship.dock).toMatchObject({ kind: "berth" });
    const [berth] = berthsOf(base.body);
    await run(sim, 1);
    expect(Math.cos(ship.angle - base.body.rotation - berth.heading)).toBeCloseTo(1);
    wants.dock = false;
    expect(await run(sim, 60, () => ship.dock === null)).toBe(true);
    const at = local(sim, ship);
    expect(Math.abs(at.x)).toBeLessThan(20);
    expect(at.y).toBeLessThan(berth.y - 60);
  }, 60000);
});

describe("saved", () => {
  it("in each stage it loads and finishes, its blocks still for it", async () => {
    const { sim, base } = building(2);
    const { ship } = sim;
    ship.credits = 5000;
    sim.devSet(ship, "clamp", true);
    await run(sim, 0.2);
    sim.claimBlockJob(ship, base);
    put(sim, ship, local(sim, sim.blockSpot(base)));
    expect(sim.grabPadBlock(ship)).toBe(true);
    const spec = base.spec;
    const load = (from: Sim) => {
      const into = world().sim;
      into.applyLayout(undefined, [spec]);
      roundTrip(from, into);
      return { sim: into, base: into.bases[0] };
    };
    const built = load(sim);
    const site = built.base.growingTo!;
    expect(site.stage).toBe("building");
    expect((built.sim.ship.tow as Block).site).toBe(site);
    expect(isBlock(built.sim.ship.tow!) && built.sim.siteOpen(site)).toBe(true);
    expect(built.base.blocks.length).toBeGreaterThan(0);
    for (const job of built.base.blocks) expect(job.site).toBe(site);
    built.sim.letGoTow(built.sim.ship);
    built.sim.devFinishArm();
    built.sim.dockInside(built.sim.ship, built.base);
    away(built.sim);
    put(built.sim, built.sim.ship, { x: 420, y: -300 });
    await run(built.sim, 0.1, undefined, () => put(built.sim, built.sim.ship, { x: 420, y: -300 }));
    const closing = load(built.sim);
    expect(closing.base.growingTo).toMatchObject({ stage: "closing" });
    away(closing.sim);
    await run(closing.sim, 1);
    const sliding = load(closing.sim);
    expect(sliding.base.growingTo).toMatchObject({ stage: "sliding" });
    expect(sliding.base.growingTo!.slid).toBeGreaterThan(0.5);
    expect(await run(sliding.sim, 10, () => sliding.base.size === ARM)).toBe(true);
    const done = load(sliding.sim);
    expect(done.base.size).toBe(ARM);
    expect(done.base.body.frame).toBe(ARM);
    // The layout no longer says it grows: it is as the layout has it.
    const plain = world({}, null).sim;
    roundTrip(sliding.sim, plain);
    expect(plain.bases[0].body.frame).toBe("station");
    expect(plain.bases[0].size).toBeNull();
  }, 60000);

  it("before stations grew in size, it loads square and can start", async () => {
    const { sim, base } = world();
    for (const key of ["size", "growingTo", "sizeShort"]) delete (base as unknown as Record<string, unknown>)[key];
    const into = world();
    roundTrip(sim, into.sim);
    const loaded = into.sim.bases[0];
    expect(loaded).toMatchObject({ size: null, growingTo: null, sizeShort: 0 });
    expect(loaded.body.frame).toBe("station");
    expect(await run(into.sim, SHORT + 4, () => loaded.growingTo !== null)).toBe(true);
  });
});
