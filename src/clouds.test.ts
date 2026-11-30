import { describe, expect, it } from "vitest";
import {
  cloudAt,
  cloudEffects,
  cloudPuffs,
  cloudStops,
  cloudStrength,
  cloudTurn,
  strengthAt,
  type CloudField,
  type CloudShape,
} from "./clouds";

const cloud = (shape: Partial<CloudShape> = {}): CloudShape => ({
  id: "cloud",
  look: "gas",
  width: 6000,
  height: 6000,
  ringInner: 0,
  falloff: 0,
  arc: 360,
  ...shape,
});

const still = { x: 0, y: 0, turn: 0 };

describe("the strength of a cloud", () => {
  it("is full in the middle and nothing at the edge or past it", () => {
    const shape = cloud();
    expect(cloudStrength(shape, still, 0, 0)).toBe(1);
    // Halfway to the edge, still full: there is no fade.
    expect(cloudStrength(shape, still, 1499, 0)).toBe(1);
    expect(cloudStrength(shape, still, 3000, 0)).toBe(0);
    expect(cloudStrength(shape, still, 9000, 4000)).toBe(0);
  });

  it("is nothing in the hole", () => {
    const shape = cloud({ ringInner: 0.3, falloff: 0.2 });
    expect(cloudStrength(shape, still, 0, 0)).toBe(0);
    expect(cloudStrength(shape, still, 600, 0)).toBe(0);
    // Past the hole it comes up to full, holds, then fades at the edge like any cloud.
    expect(cloudStrength(shape, still, 1800, 0)).toBe(1);
    expect(cloudStrength(shape, still, 2400, 0)).toBeCloseTo(1, 9);
    expect(cloudStrength(shape, still, 2700, 0)).toBeCloseTo(0.5, 9);
    expect(cloudStrength(shape, still, 3000, 0)).toBe(0);
  });

  it("is halfway down at halfway through the falloff", () => {
    const shape = cloud({ falloff: 0.4 });
    expect(cloudStrength(shape, still, 0, 0)).toBe(1);
    // 0.8 of the way out is halfway through the fade that runs from 0.6 to 1.
    expect(cloudStrength(shape, still, 2400, 0)).toBeCloseTo(0.5, 9);
    expect(cloudStrength(shape, still, 1800, 0)).toBe(1);
    expect(cloudStrength(shape, still, 2700, 0)).toBeCloseTo(0.25, 9);
  });

  it("takes the smaller of two fades that overlap", () => {
    // Ring to 0.4 and a fade half the cloud wide: the two ramps cross at 0.6.
    const shape = cloud({ ringInner: 0.4, falloff: 0.5 });
    expect(strengthAt(shape, 0.6)).toBeCloseTo(0.4, 9);
    expect(strengthAt(shape, 0.45)).toBeCloseTo(0.1, 9);
    expect(strengthAt(shape, 0.85)).toBeCloseTo(0.3, 9);
  });

  it("has hard edges when the falloff is 0", () => {
    const shape = cloud({ falloff: 0 });
    expect(strengthAt(shape, 0.999)).toBe(1);
    expect(strengthAt(shape, 1)).toBe(0);
    expect(strengthAt(cloud({ ringInner: 0.5, falloff: 0 }), 0.49)).toBe(0);
    expect(strengthAt(cloud({ ringInner: 0.5, falloff: 0 }), 0.51)).toBe(1);
  });

  it("swaps its width and height when it is turned a quarter turn", () => {
    const shape = cloud({ width: 9000, height: 3000 });
    const turned = { x: 0, y: 0, turn: Math.PI / 2 };
    // Lying along its width, the long way is sideways; turned, it is the way up.
    expect(cloudStrength(shape, still, 3000, 0)).toBe(1);
    expect(cloudStrength(shape, still, 0, 3000)).toBe(0);
    expect(cloudStrength(shape, turned, 3000, 0)).toBe(0);
    expect(cloudStrength(shape, turned, 0, 3000)).toBe(1);
  });

  it("reaches along its width but not across it when it is long and thin", () => {
    const shape = cloud({ width: 12000, height: 2000 });
    expect(cloudStrength(shape, still, 5000, 0)).toBe(1);
    expect(cloudStrength(shape, still, 0, 1500)).toBe(0);
  });
});

describe("the arc", () => {
  it("is nothing outside it, and follows where the cloud has turned", () => {
    // A wall with half of the way round open behind it: its +x axis is the middle of the wall.
    const shape = cloud({ arc: 180 });
    expect(cloudStrength(shape, still, 1000, 0)).toBe(1);
    // Behind the wall, well past the ends of it.
    expect(cloudStrength(shape, still, -500, 800)).toBe(0);
    expect(cloudStrength(shape, still, -1000, -100)).toBe(0);
    // Turned a quarter turn, the wall lies the other way.
    const turned = { x: 0, y: 0, turn: Math.PI / 2 };
    expect(cloudStrength(shape, turned, 0, 1000)).toBe(1);
    expect(cloudStrength(shape, turned, 500, -500)).toBe(0);
    // All the way round, nothing is cut away.
    expect(cloudStrength(cloud(), still, -1000, 0)).toBe(1);
  });

  it("measures the way round in the cloud's own frame, so a stretched wedge stays a wedge", () => {
    // A quarter turn's wedge: 45° each side of the cloud's +x axis, in the cloud's own frame.
    const shape = cloud({ width: 8000, height: 2000, arc: 90 });
    // The same 0.3 of the way out on each axis is 45° in that frame, inside the wedge.
    expect(cloudStrength(shape, still, 1200, 300)).toBe(1);
    // A touch wider than tall in the cloud's frame is past the wedge's end, though in the world
    // those two points are only a few degrees apart.
    expect(cloudStrength(shape, still, 1200, 320)).toBe(0);
    // And a wall is a wall: straight down its own short side, nothing.
    expect(cloudStrength(cloud({ width: 8000, height: 2000, arc: 90 }), still, 0, 900)).toBe(0);
  });
});

/** A cloud as the game holds one, for the effect tests below. */
const field = (shape: Partial<CloudField> = {}): CloudField => ({
  ...cloud(),
  density: 1,
  effects: [],
  radius: 3000,
  orbits: [],
  spinPeriod: 0,
  spinPhase: 0,
  ...shape,
});

describe("what the clouds do at a point", () => {
  it("is nothing from a cloud with no effects, and outside every cloud", () => {
    expect(cloudEffects([field()], 0, 0, 0)).toEqual({ dampening: 0, nanites: 0 });
    const damp = field({ effects: [{ kind: "dampening", strength: 1 }] });
    // Past the circle round it, before the shape is even worked out.
    expect(cloudEffects([damp], 0, 5000, 0)).toEqual({ dampening: 0, nanites: 0 });
  });

  it("is the effect's strength times the density, and a cloud can hold both", () => {
    const both = field({
      density: 0.5,
      effects: [
        { kind: "dampening", strength: 1 },
        { kind: "nanites", strength: 0.4 },
      ],
    });
    const at = cloudEffects([both], 0, 0, 0);
    expect(at.dampening).toBeCloseTo(0.5, 9);
    expect(at.nanites).toBeCloseTo(0.2, 9);
    // Halfway through the fade it is half of that again.
    const faded = field({ falloff: 0.5, effects: [{ kind: "nanites", strength: 1 }] });
    // At the edge, nothing; a quarter of the way in from it, the fade is halfway down.
    expect(cloudEffects([faded], 0, 2250, 0).nanites).toBeCloseTo(0.5, 9);
  });

  it("adds overlapping clouds up, and stops at all of it", () => {
    const one = field({ effects: [{ kind: "dampening", strength: 0.6 }] });
    const two = field({ effects: [{ kind: "dampening", strength: 0.6 }] });
    expect(cloudEffects([one, two], 0, 0, 0).dampening).toBeCloseTo(1, 9);
    expect(cloudEffects([one], 0, 0, 0).dampening).toBeCloseTo(0.6, 9);
  });

  it("works out where each cloud is at a time, not where it started", () => {
    // Its centre goes round a 5000 circle every 4000 seconds, starting on the +x axis.
    const moving = field({ orbits: [{ radius: 5000, period: 4000, phase: 0, sign: 1 }], effects: [{ kind: "nanites", strength: 1 }] });
    // At 0 the cloud is over the point; a quarter of the way round it is not, and half a way it's
    // on the far side of its circle.
    expect(cloudEffects([moving], 0, 5000, 0).nanites).toBe(1);
    expect(cloudEffects([moving], 1000, 5000, 0).nanites).toBe(0);
    expect(cloudEffects([moving], 2000, 5000, 0).nanites).toBe(0);
  });
});

describe("where a cloud is", () => {
  it("turns from its start angle, and stands still at no spin", () => {
    // The start angle comes in radians, as every turn the game holds does.
    expect(cloudTurn(100, Math.PI / 2, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(cloudTurn(100, Math.PI / 2, 25)).toBeCloseTo(Math.PI, 9);
    expect(cloudTurn(0, Math.PI / 2, 5000)).toBeCloseTo(Math.PI / 2, 9);
  });

  it("puts its centre where its orbits do, and its turn with it", () => {
    const orbit = { radius: 1000, period: 4000, phase: 0, sign: 1 as const };
    const at = cloudAt({ orbits: [orbit], spinPeriod: 4000, spinPhase: Math.PI / 4 }, 1000);
    // A quarter of the way round in a quarter of the period.
    expect(at.x).toBeCloseTo(0, 6);
    expect(at.y).toBeCloseTo(1000, 6);
    expect(at.turn).toBeCloseTo(Math.PI / 4 + Math.PI / 2, 9);
  });
});

describe("the stops the drawing uses", () => {
  it("runs in order inside the edge, whatever the shape", () => {
    const shapes = [
      cloud(),
      cloud({ falloff: 0.4 }),
      cloud({ ringInner: 0.4, falloff: 0.5 }),
      cloud({ ringInner: 0.8, falloff: 0.5 }),
      cloud({ ringInner: 0.5 }),
      cloud({ falloff: 1 }),
    ];
    for (const shape of shapes) {
      const stops = cloudStops(shape);
      expect(stops[0]).toBe(0);
      expect(stops[stops.length - 1]).toBe(1);
      for (let i = 1; i < stops.length; i++) expect(stops[i]).toBeGreaterThanOrEqual(stops[i - 1]);
      // What sits at each stop is the cloud's own rule, so the drawn fade can't drift from it.
      for (const d of stops) expect(strengthAt(shape, d)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("a cloud's inside", () => {
  it("is the same every time for the same cloud, and different for another", () => {
    const one = cloudPuffs({ id: "n1:0", look: "dust" });
    expect(cloudPuffs({ id: "n1:0", look: "dust" })).toEqual(one);
    expect(cloudPuffs({ id: "n2:0", look: "dust" })).not.toEqual(one);
  });

  it("stays inside the edge, with a few puffs for gas and a few hundred specks for dust", () => {
    const gas = cloudPuffs({ id: "gas", look: "gas" });
    const dust = cloudPuffs({ id: "dust", look: "dust" });
    expect(gas.length).toBeLessThan(20);
    expect(dust.length).toBeGreaterThan(100);
    expect(dust.length).toBeLessThanOrEqual(400);
    for (const puff of [...gas, ...dust]) expect(Math.hypot(puff.x, puff.y)).toBeLessThan(1);
  });
});
