import { describe, expect, it } from "vitest";
import { Exhaust, GAP_SECONDS, glowColor, JET_LINGER, nozzles, PUFFS_IN_ALL, PUFFS_PER_SHIP, TRAIL_POINTS, type Carried, type Carrier, type Nozzle } from "./exhaust";

const R = 12;

/** A small hull of the test's own: one main engine at the back, one turn thruster each way, one reverse. */
const MOUNTS = [
  { id: "main", role: "thrusterMain" as const, x: -1, y: 0, angle: 180 },
  { id: "left", role: "thrusterRotateLeft" as const, x: -0.8, y: 0.5, angle: 90 },
  { id: "right", role: "thrusterRotateRight" as const, x: -0.8, y: -0.5, angle: -90 },
  { id: "back", role: "thrusterReverse" as const, x: 1, y: 0, angle: 0 },
];

const still = (): Carrier => ({ x: 0, y: 0, px: 0, py: 0, rotation: 0, prevRotation: 0 });

interface TestShip extends Carried {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const shipIn = (frame: Carrier, share = 1): TestShip => ({ frame, frameShare: share, carriedX: 0, carriedY: 0, prevCarriedX: 0, prevCarriedY: 0, x: 0, y: 0, vx: 0, vy: 0 });

const options = { trailSeconds: 4, trail: true, puffs: true, color: [255, 120, 60] as [number, number, number], random: () => 0.5 };

function see(memory: Exhaust, ship: TestShip, firing: Record<string, number>, now: number, extra: Partial<typeof options> = {}, broken: string[] = []): Nozzle[] {
  const list = nozzles(MOUNTS, (id) => !broken.includes(id), new Map(Object.entries(firing)), R);
  memory.observe(ship, { x: ship.x, y: ship.y, angle: 0, vx: ship.vx, vy: ship.vy, carried: ship, alpha: 1 }, list, now, { ...options, ...extra });
  return list;
}

/** Flies a ship along x for a while at 60 frames a second, burning or not. */
function fly(memory: Exhaust, ship: TestShip, from: number, to: number, burn: boolean): number {
  let t = from;
  for (; t < to - 1e-9; t += 1 / 60) {
    ship.x += 100 / 60;
    see(memory, ship, burn ? { thrusterMain: 1 } : {}, t);
  }
  return t;
}

const pieces = (memory: Exhaust, now: number) => [...memory.ribbons(now, 1, options.trailSeconds)];

describe("trails", () => {
  it("a coasting ship adds no points, a burn adds them", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    fly(memory, ship, 0, 1, false);
    expect(memory.pointCount()).toBe(0);
    fly(memory, ship, 1, 2, true);
    // One every tenth of a second, give or take the start.
    expect(memory.pointCount()).toBeGreaterThanOrEqual(9);
    expect(memory.pointCount()).toBeLessThanOrEqual(12);
  });

  it("a burn, a coast and a burn give two pieces with a gap between", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    let t = fly(memory, ship, 0, 1, true);
    t = fly(memory, ship, t, 2, false);
    t = fly(memory, ship, t, 3, true);
    const drawn = pieces(memory, t);
    expect(drawn.length).toBe(2);
    // The gap is where it coasted: the first piece ends before the second starts, a whole second of flight apart.
    const firstEnd = drawn[0].points[drawn[0].points.length - 1].x;
    const secondStart = drawn[1].points[0].x;
    expect(secondStart - firstEnd).toBeGreaterThan(80);
  });

  it("drops points older than the trail's life, and never keeps more than the most allowed", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    const t = fly(memory, ship, 0, 30, true);
    expect(memory.pointCount()).toBeLessThanOrEqual(TRAIL_POINTS);
    memory.prune(t, 4);
    for (const point of memory.points(ship, "main")) expect(t - point.t).toBeLessThanOrEqual(4);
    expect(memory.pointCount()).toBeGreaterThan(30);
  });

  it("keeps a point still in a frame that moves and turns", () => {
    const memory = new Exhaust();
    const frame: Carrier = { x: 500, y: 300, px: 500, py: 300, rotation: 0.3, prevRotation: 0.3 };
    const ship = shipIn(frame, 1);
    ship.x = 600;
    ship.y = 300;
    see(memory, ship, { thrusterMain: 1 }, 0);
    see(memory, ship, {}, 0.01);
    const [before] = pieces(memory, 0.01)[0].points;
    // Relative to the frame, then the frame moves and turns.
    const relative = (x: number, y: number) => {
      const dx = x - frame.x;
      const dy = y - frame.y;
      const c = Math.cos(-frame.rotation!);
      const s = Math.sin(-frame.rotation!);
      return [dx * c - dy * s, dx * s + dy * c];
    };
    const [ax, ay] = relative(before.x, before.y);
    Object.assign(frame, { px: 800, py: -200, x: 800, y: -200, prevRotation: 1.9, rotation: 1.9 });
    const [after] = pieces(memory, 0.02)[0].points;
    const [bx, by] = relative(after.x, after.y);
    expect(bx).toBeCloseTo(ax, 6);
    expect(by).toBeCloseTo(ay, 6);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(100);
  });

  it("partly carried, a coasting ship with no speed of its own stays beside its last point", () => {
    const memory = new Exhaust();
    const ship = shipIn(still(), 0.4);
    see(memory, ship, { thrusterMain: 1 }, 0);
    see(memory, ship, {}, 0.02);
    const nozzle = () => {
      const [point] = pieces(memory, 0.03)[0].points;
      return Math.hypot(point.x - (ship.x - R), point.y - ship.y);
    };
    expect(nozzle()).toBeCloseTo(0, 6);
    // The carrying moves it 300 along; the point goes with it.
    for (let i = 0; i < 30; i++) {
      ship.prevCarriedX = ship.carriedX;
      ship.carriedX += 10;
      ship.x += 10;
    }
    expect(nozzle()).toBeCloseTo(0, 6);
  });

  it("a destroyed ship's points fade out, and then its entry is gone", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    const t = fly(memory, ship, 0, 1, true);
    // No more sightings: it was destroyed.
    memory.prune(t + 2, 4);
    expect(memory.pointCount(ship)).toBeGreaterThan(0);
    memory.prune(t + 5, 4);
    expect(memory.pointCount(ship)).toBe(0);
    expect(memory.has(ship)).toBe(false);
  });

  it("a gap of over a quarter second between draws starts a new piece", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    let t = fly(memory, ship, 0, 1, true);
    t += GAP_SECONDS + 0.1;
    fly(memory, ship, t, t + 1, true);
    expect(pieces(memory, t + 1).length).toBe(2);
  });

  it("a jump starts a new piece", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    const t = fly(memory, ship, 0, 1, true);
    ship.x += 50000;
    fly(memory, ship, t, t + 1, true);
    expect(pieces(memory, t + 1).length).toBe(2);
  });

  it("remembers nothing with trails at 0 seconds, or for a ship that leaves none", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    for (let t = 0; t < 1; t += 1 / 60) see(memory, ship, { thrusterMain: 1 }, t, { trailSeconds: 0 });
    expect(memory.pointCount()).toBe(0);
    const drone = shipIn(still());
    for (let t = 0; t < 1; t += 1 / 60) see(memory, drone, { thrusterMain: 1 }, t, { trail: false });
    expect(memory.pointCount()).toBe(0);
  });

  it("a hauler with four main engines draws four lines", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    const four = [0, 1, 2, 3].map((i) => ({ id: `main${i}`, role: "thrusterMain" as const, x: -1, y: -0.6 + i * 0.4, angle: 180 }));
    for (let t = 0; t < 1; t += 1 / 60) {
      ship.x += 2;
      memory.observe(ship, { x: ship.x, y: 0, angle: 0, vx: 120, vy: 0, carried: ship, alpha: 1 }, nozzles(four, () => true, new Map([["thrusterMain", 1]]), R), t, options);
    }
    expect(pieces(memory, 1).length).toBe(4);
  });
});

describe("jets and puffs", () => {
  it("a jet is still there 0.1 s after its last firing and gone after 0.12 s", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    see(memory, ship, { thrusterRotateLeft: 1 }, 0);
    see(memory, ship, {}, 0.05);
    expect(memory.jet(ship, "left", 0.1)).toBeGreaterThan(0);
    expect(memory.jet(ship, "left", JET_LINGER)).toBe(0);
    expect(memory.jet(ship, "left", 0.13)).toBe(0);
  });

  it("a broken thruster gives no plume, puff or point", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    let list: Nozzle[] = [];
    for (let t = 0; t < 1; t += 1 / 60) list = see(memory, ship, { thrusterMain: 1, thrusterRotateLeft: 1 }, t, {}, ["main", "left"]);
    expect(list.find((nozzle) => nozzle.id === "main")).toBeUndefined();
    expect(list.find((nozzle) => nozzle.id === "left")).toBeUndefined();
    expect(memory.pointCount()).toBe(0);
    expect(memory.puffTotal()).toBe(0);
    expect(memory.jet(ship, "left", 1)).toBe(0);
  });

  it("two turn thrusters on one direction both puff, one alone puffs alone", () => {
    const two = [...MOUNTS, { id: "left2", role: "thrusterRotateLeft" as const, x: 0.8, y: -0.5, angle: -90 }];
    const memory = new Exhaust();
    const ship = shipIn(still());
    const list = nozzles(two, () => true, new Map([["thrusterRotateLeft", 1]]), R);
    for (let t = 0; t < 0.05; t += 1 / 60) memory.observe(ship, { x: 0, y: 0, angle: 0, vx: 0, vy: 0, carried: ship, alpha: 1 }, list, t, options);
    expect(memory.jet(ship, "left", 0.05)).toBeGreaterThan(0);
    expect(memory.jet(ship, "left2", 0.05)).toBeGreaterThan(0);
    expect(memory.jet(ship, "right", 0.05)).toBe(0);
    const lone = new Exhaust();
    const other = shipIn(still());
    for (let t = 0; t < 0.05; t += 1 / 60) see(lone, other, { thrusterRotateLeft: 1 }, t);
    expect(lone.jet(other, "left", 0.05)).toBeGreaterThan(0);
    expect(lone.jet(other, "right", 0.05)).toBe(0);
  });

  it("puffs drift off while a thruster fires, at most so many a ship and in all, and fade", () => {
    const memory = new Exhaust();
    const ships = Array.from({ length: 12 }, () => shipIn(still()));
    for (let t = 0; t < 3; t += 1 / 60) for (const ship of ships) see(memory, ship, { thrusterRotateLeft: 1, thrusterReverse: 1 }, t);
    for (const ship of ships) expect(memory.puffTotal(ship)).toBeLessThanOrEqual(PUFFS_PER_SHIP);
    expect(memory.puffTotal()).toBeGreaterThan(0);
    expect(memory.puffTotal()).toBeLessThanOrEqual(PUFFS_IN_ALL);
    memory.prune(4, 4);
    expect(memory.puffTotal()).toBe(0);
  });

  it("no puffs while paused or drawn too small", () => {
    const memory = new Exhaust();
    const ship = shipIn(still());
    for (let i = 0; i < 100; i++) see(memory, ship, { thrusterRotateLeft: 1 }, 1);
    expect(memory.puffTotal()).toBe(0);
    for (let t = 1; t < 2; t += 1 / 60) see(memory, ship, { thrusterRotateLeft: 1 }, t, { puffs: false });
    expect(memory.puffTotal()).toBe(0);
  });
});

describe("colour", () => {
  it("brightens a colour to a channel at 255, keeping its hue", () => {
    for (const color of [[200, 215, 235], [140, 40, 30], [90, 90, 90], [10, 200, 50]]) {
      const glow = glowColor(color);
      expect(Math.max(...glow)).toBe(255);
      const k = 255 / Math.max(...color);
      for (let i = 0; i < 3; i++) expect(glow[i]).toBeCloseTo(color[i] * k, -0.5);
    }
    expect(glowColor([0, 0, 0])).toEqual([255, 255, 255]);
  });
});
