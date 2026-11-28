import { describe, expect, it } from "vitest";
import { applyTo, lanesFor, layoutFor, stationsFor } from "./designer/link";
import { shippedWorld } from "./designer/shipped";
import { newLaneId, parseWorld, seedWorld, stringifyWorld } from "./designer/world";
import { homeSim } from "./home";
import { DEFAULTS } from "./tuning";

// Lanes, `docs/lanes-prices-plan.md` steps 2 and 3: drawn in the system designer, each two
// stations and a number of haulers, passed to the game through the layout.

describe("lanes in the world file", () => {
  it("read and write in a fixed order, and a world from before lanes reads with none", () => {
    const world = seedWorld();
    expect(world.lanes).toEqual([]);
    world.lanes.push({ id: "l1", from: "station:0", to: "outpost:0", haulers: 2 });
    const text = stringifyWorld(world);
    expect(parseWorld(text)!.lanes).toEqual(world.lanes);
    expect(stringifyWorld(parseWorld(text)!)).toBe(text);
    const old = JSON.parse(text) as Record<string, unknown>;
    delete old.lanes;
    expect(parseWorld(JSON.stringify(old))!.lanes).toEqual([]);
  });

  it("drop a lane that isn't one, and keep a hauler count whole and not below none", () => {
    const text = stringifyWorld(seedWorld());
    const raw = JSON.parse(text) as Record<string, unknown>;
    raw.lanes = [{ id: "a", from: "x", to: "y", haulers: 2.7 }, { id: "b", from: "x", to: "y", haulers: -3 }, { id: "c", from: 4, to: "y" }, "nonsense"];
    expect(parseWorld(JSON.stringify(raw))!.lanes).toEqual([
      { id: "a", from: "x", to: "y", haulers: 2 },
      { id: "b", from: "x", to: "y", haulers: 0 },
    ]);
  });

  it("get a fresh id each", () => {
    const world = seedWorld();
    expect(newLaneId(world)).toBe("l1");
    world.lanes.push({ id: "l1", from: "a", to: "b", haulers: 1 }, { id: "l3", from: "a", to: "b", haulers: 1 });
    expect(newLaneId(world)).toBe("l2");
  });
});

describe("lanes in the layout", () => {
  it("the shipped world has the four default lanes, one hauler each, between stations it has", () => {
    const world = shippedWorld();
    const names = new Map(stationsFor(world).map((station) => [station.id, station.name]));
    const lanes = lanesFor(world).map((lane) => [names.get(lane.from), names.get(lane.to), lane.haulers]);
    expect(lanes).toEqual([
      ["Station", "Planet base", 1],
      ["Station", "Moon port", 1],
      ["Planet base", "Moon port", 1],
      ["Ringside", "Planet base", 1],
    ]);
  });

  it("only lanes between two different stations that are there reach the game", () => {
    const world = shippedWorld();
    const [a, b] = stationsFor(world).map((station) => station.id);
    world.lanes = [
      { id: "l1", from: a, to: b, haulers: 1 },
      { id: "l2", from: a, to: a, haulers: 1 },
      { id: "l3", from: a, to: "gone:0", haulers: 1 },
    ];
    expect(lanesFor(world).map((lane) => lane.id)).toEqual(["l1"]);
    const sim = homeSim(1, { ...DEFAULTS, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, testDrones: 0 });
    applyTo(sim, layoutFor(world));
    expect(sim.lanes.map((lane) => lane.id)).toEqual(["l1"]);
    // A lane whose end the world doesn't have never runs.
    sim.setLanes([{ id: "x", from: a, to: "nowhere", haulers: 1 }]);
    expect(sim.lanes).toEqual([]);
  });
});
