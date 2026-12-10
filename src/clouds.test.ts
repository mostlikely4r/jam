import { describe, expect, it } from "vitest";
import {
  bankCount,
  cloudAt,
  cloudBanks,
  cloudEffects,
  cloudPuffs,
  cloudStops,
  cloudStrength,
  cloudTurn,
  MAX_BANKS,
  strengthAt,
  type CloudField,
  type CloudShape,
} from "./clouds";

const cloud = (shape: Partial<CloudShape> = {}): CloudShape => ({
  id: "cloud",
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
    expect(cloudEffects([field()], 0, 0, 0)).toEqual({ dampening: 0, nanites: 0, grit: 0, frozen: 0, flammable: 0 });
    const damp = field({ effects: [{ kind: "dampening", strength: 1 }] });
    // Past the circle round it, before the shape is even worked out.
    expect(cloudEffects([damp], 0, 5000, 0)).toEqual({ dampening: 0, nanites: 0, grit: 0, frozen: 0, flammable: 0 });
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

  it("adds grit up across overlapping clouds, caps it at 1, and is nothing where its cloud doesn't reach", () => {
    const one = field({ effects: [{ kind: "grit", strength: 0.7 }] });
    const two = field({ density: 0.5, effects: [{ kind: "grit", strength: 1 }] });
    expect(cloudEffects([one], 0, 0, 0).grit).toBeCloseTo(0.7, 9);
    expect(cloudEffects([one, two], 0, 0, 0).grit).toBe(1);
    // Grit stays its own: the other kinds don't feel it.
    expect(cloudEffects([one], 0, 0, 0).dampening).toBe(0);
    expect(cloudEffects([one, two], 0, 5000, 0).grit).toBe(0);
  });

  it("adds frozen up across overlapping clouds, caps it at 1, and is nothing where its cloud doesn't reach", () => {
    const one = field({ effects: [{ kind: "frozen", strength: 0.7 }] });
    const two = field({ density: 0.5, effects: [{ kind: "frozen", strength: 1 }] });
    expect(cloudEffects([one], 0, 0, 0).frozen).toBeCloseTo(0.7, 9);
    expect(cloudEffects([one, two], 0, 0, 0).frozen).toBe(1);
    // Frozen stays its own: the other kinds don't feel it.
    expect(cloudEffects([one], 0, 0, 0).grit).toBe(0);
    expect(cloudEffects([one, two], 0, 5000, 0).frozen).toBe(0);
  });

  it("adds flammable up across overlapping clouds, caps it at 1, and is nothing where its cloud doesn't reach", () => {
    const one = field({ effects: [{ kind: "flammable", strength: 0.7 }] });
    const two = field({ density: 0.5, effects: [{ kind: "flammable", strength: 1 }] });
    expect(cloudEffects([one], 0, 0, 0).flammable).toBeCloseTo(0.7, 9);
    expect(cloudEffects([one, two], 0, 0, 0).flammable).toBe(1);
    expect(cloudEffects([one], 0, 0, 0).frozen).toBe(0);
    expect(cloudEffects([one, two], 0, 5000, 0).flammable).toBe(0);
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
    const one = cloudPuffs("n1:0:0", "dust");
    expect(cloudPuffs("n1:0:0", "dust")).toEqual(one);
    expect(cloudPuffs("n2:0:0", "dust")).not.toEqual(one);
    // A second look of the same kind in the same cloud sits elsewhere.
    expect(cloudPuffs("n1:0:1", "dust")).not.toEqual(one);
  });

  it("stays inside the edge, with a few puffs for gas and a few hundred specks for dust", () => {
    const gas = cloudPuffs("gas", "gas");
    const dust = cloudPuffs("dust", "dust");
    expect(gas.length).toBeLessThan(20);
    expect(dust.length).toBeGreaterThan(100);
    expect(dust.length).toBeLessThanOrEqual(400);
    for (const puff of [...gas, ...dust]) expect(Math.hypot(puff.x, puff.y)).toBeLessThan(1);
  });
});

describe("the grit look", () => {
  it("is fewer specks than dust, inside the edge, each on its own glint beat", () => {
    const grit = cloudPuffs("grit", "grit");
    const dust = cloudPuffs("grit", "dust");
    expect(grit.length).toBeGreaterThan(20);
    expect(grit.length).toBeLessThan(dust.length);
    for (const speck of grit) {
      expect(Math.hypot(speck.x, speck.y)).toBeLessThan(1);
      expect(speck.phase).toBeGreaterThanOrEqual(0);
      expect(speck.phase).toBeLessThan(1);
    }
    expect(new Set(grit.map((speck) => speck.phase)).size).toBeGreaterThan(grit.length / 2);
    expect(cloudPuffs("grit", "grit")).toEqual(grit);
  });
});

describe("the ice look", () => {
  it("is pale crystals inside the edge, each on its own twinkle beat", () => {
    const ice = cloudPuffs("ice", "ice");
    const dust = cloudPuffs("ice", "dust");
    expect(ice.length).toBeGreaterThan(20);
    expect(ice.length).toBeLessThan(dust.length);
    for (const crystal of ice) {
      expect(Math.hypot(crystal.x, crystal.y)).toBeLessThan(1);
      expect(crystal.phase).toBeGreaterThanOrEqual(0);
      expect(crystal.phase).toBeLessThan(1);
      expect(crystal.size).toBeGreaterThan(0);
    }
    expect(new Set(ice.map((crystal) => crystal.phase)).size).toBeGreaterThan(ice.length / 2);
    expect(cloudPuffs("ice", "ice")).toEqual(ice);
  });
});

describe("patchy cover", () => {
  const look = { bankSize: 0.22, cover: 0.6, drift: 0.15 };

  it("is the same banks for the same cloud, look and moment, and other banks for another look", () => {
    const one = cloudBanks("n1:0", 0, look, 120);
    expect(cloudBanks("n1:0", 0, look, 120)).toEqual(one);
    expect(cloudBanks("n1:0", 1, look, 120)).not.toEqual(one);
  });

  it("keeps every bank's centre within 0.85 of the edge, however long it drifts", () => {
    const fast = { bankSize: 0.1, cover: 1, drift: 1 };
    for (let time = 0; time < 3600; time += 37) {
      for (const bank of cloudBanks("edge", 0, fast, time)) expect(Math.hypot(bank.x, bank.y)).toBeLessThanOrEqual(0.85 + 1e-9);
    }
  });

  it("holds still with no drift, and moves with some", () => {
    expect(cloudBanks("still", 0, { ...look, drift: 0 }, 600)).toEqual(cloudBanks("still", 0, { ...look, drift: 0 }, 0));
    const before = cloudBanks("moving", 0, look, 0);
    const after = cloudBanks("moving", 0, look, 60);
    expect(after.some((bank, i) => Math.hypot(bank.x - before[i].x, bank.y - before[i].y) > 0.01)).toBe(true);
  });

  it("has more banks for more cover or smaller banks, and never more than the cap", () => {
    expect(bankCount({ bankSize: 0.22, cover: 0.9 })).toBeGreaterThan(bankCount({ bankSize: 0.22, cover: 0.3 }));
    expect(bankCount({ bankSize: 0.15, cover: 0.6 })).toBeGreaterThan(bankCount({ bankSize: 0.3, cover: 0.6 }));
    expect(bankCount({ bankSize: 0.05, cover: 1 })).toBe(MAX_BANKS);
    expect(cloudBanks("cap", 0, { bankSize: 0.05, cover: 1, drift: 0.2 }, 0)).toHaveLength(MAX_BANKS);
    expect(cloudBanks("some", 0, look, 0)).toHaveLength(bankCount(look));
  });

  it("is only a look: a cloud does the same with patchy cover as with a glow", () => {
    const effects = [{ kind: "dampening" as const, strength: 1 }, { kind: "nanites" as const, strength: 0.5 }];
    const glowing = { ...field({ effects, falloff: 0.4 }), looks: [{ kind: "gas" as const, color: "#7fb2e6", opacity: 0.5, layer: "back" as const, drawOrder: 0 }] };
    const patchy = { ...glowing, looks: [{ kind: "patchy" as const, color: "#9aa3b5", opacity: 1, layer: "front" as const, drawOrder: 0, ...look }] };
    for (const [x, y] of [[0, 0], [1200, 300], [2600, -400], [-1800, 900]]) {
      expect(cloudEffects([patchy], 300, x, y)).toEqual(cloudEffects([glowing], 300, x, y));
    }
  });
});
