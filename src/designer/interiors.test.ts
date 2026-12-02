import { afterEach, describe, expect, it, vi } from "vitest";
import { homeSim, homeStation, HOME } from "../home";
import { checkInterior, fitDoors, interiorSpots, type Room } from "../interior";
import { DEFAULTS, type Tuning } from "../tuning";
import type { Home } from "../home";
import { frameLayoutProblems, interiorPart, ownsInterior, placeOf, setOwnInterior, worldLayoutProblems } from "./interiors";
import { stationsFor } from "./link";
import { parseWorld, seedWorld, stringifyWorld, walk, type World } from "./world";

/**
 * A small layout of its own, on the station frame's 5 × 5 cells: a mouth on −y, a junction, two
 * hangars of two pads each (one off the junction, one round a bend) and a tube out on +x.
 */
const TWO_HANGARS: Room[] = fitDoors([
  { kind: "mouth", x: -2, y: -2, turn: 1 },
  { kind: "junction", x: -2, y: -1, turn: 3 },
  { kind: "hangar", x: -1, y: -2, turn: 0, w: 2, h: 2, pads: 2, doors: [] },
  { kind: "straight", x: -2, y: 0, turn: 1 },
  { kind: "bend", x: -2, y: 1, turn: 2 },
  { kind: "hangar", x: -1, y: 0, turn: 0, w: 2, h: 2, pads: 2, doors: [] },
  { kind: "tube", x: 1, y: 1, turn: 0 },
]);

/** The station frame's own layout, as the hull file has it. */
function frameRooms(): Room[] {
  return interiorPart("station")!.data.rooms;
}

/** The plain home with its interior on, given a layout of its own (or the frame's, with none). */
function simWith(rooms: Room[] | null) {
  const sim = homeSim(1, { ...DEFAULTS, stationInterior: true } as Tuning & Partial<Home>);
  const spec = homeStation({ ...HOME, stationInterior: true });
  const mount = interiorPart("station")!.mount;
  if (rooms) spec.parts = { ...spec.parts, [mount]: { part: "interior", rooms } };
  sim.applyLayout(undefined, [spec]);
  return sim;
}

function stationNode(world: World) {
  return walk(world).find(({ node }) => node.kind === "station")!.node;
}

afterEach(() => vi.restoreAllMocks());

describe("a station's interior of its own", () => {
  it("the test layout is one the editor would save", () => {
    const part = interiorPart("station")!;
    expect(checkInterior(TWO_HANGARS, placeOf("station", part))).toEqual([]);
  });

  it("reaches the sim, its pads numbered after the first hangar's", () => {
    const plain = simWith(null);
    const frame = plain.interiorOf(plain.station)!;
    const sim = simWith(TWO_HANGARS);
    const own = sim.interiorOf(sim.station)!;
    expect(own.rooms).toEqual(TWO_HANGARS);
    expect(own.spots.pads.length).toBe(4);
    expect(own.spots.pads.length).not.toBe(frame.spots.pads.length);
    // The first hangar's pads come first, in room order.
    const place = placeOf("station", interiorPart("station")!);
    expect(own.spots.pads.slice(0, 2)).toEqual(interiorSpots(TWO_HANGARS.slice(0, 3), place).pads);
  });

  it("loads as the frame's when the file holds one that won't do, with a warning naming the place", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const broken = TWO_HANGARS.filter((room) => room.kind !== "tube");
    const sim = simWith(broken);
    const inside = sim.interiorOf(sim.station);
    expect(inside?.rooms).toEqual(frameRooms());
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Station"));
    expect(warn.mock.calls.some(([text]) => String(text).includes("no launch tube"))).toBe(true);
  });
});

describe("saving interiors", () => {
  it("every frame's own layout is one that can be saved", () => {
    expect(frameLayoutProblems()).toEqual([]);
  });

  it("refuses a world with a place whose own layout won't do, and names the place", () => {
    const world = seedWorld();
    const node = stationNode(world);
    expect(worldLayoutProblems(world)).toEqual([]);
    setOwnInterior(node, TWO_HANGARS.filter((room) => room.kind !== "mouth"));
    const refused = worldLayoutProblems(world);
    expect(refused).toHaveLength(1);
    expect(refused[0]).toContain(node.name);
    expect(refused[0]).toContain("no mouth");
    setOwnInterior(node, TWO_HANGARS);
    expect(worldLayoutProblems(world)).toEqual([]);
  });

  it("Use the frame's drops the place's own", () => {
    const world = seedWorld();
    const node = stationNode(world);
    expect(ownsInterior(node)).toBe(false);
    setOwnInterior(node, TWO_HANGARS);
    expect(ownsInterior(node)).toBe(true);
    setOwnInterior(node, null);
    expect(ownsInterior(node)).toBe(false);
    expect(interiorPart(node.frame, node.parts)!.data.rooms).toEqual(interiorPart(node.frame)!.data.rooms);
  });

  it("a place's own layout survives the world file in one key order, and reaches its station spec", () => {
    const world = seedWorld();
    const node = stationNode(world);
    setOwnInterior(node, TWO_HANGARS);
    const text = stringifyWorld(world);
    const again = parseWorld(text)!;
    expect(stringifyWorld(again)).toBe(text);
    expect(interiorPart(stationNode(again).frame, stationNode(again).parts)!.data.rooms).toEqual(TWO_HANGARS);
    const spec = stationsFor(again).find((each) => each.id === `${node.id}:0`)!;
    expect(interiorPart(spec.frame ?? "station", spec.parts)!.data.rooms).toEqual(TWO_HANGARS);
  });
});

describe("a hangar's doors follow its neighbours", () => {
  it("opens where a room opens into it, and keeps its entry", () => {
    const first = TWO_HANGARS[2];
    expect(first.doors).toHaveLength(1);
    // A tube placed under the second hangar opens a door there too; the entry stays first.
    const second = TWO_HANGARS[5];
    const entry = second.doors![0];
    expect(second.doors!.length).toBeGreaterThanOrEqual(2);
    const turned = fitDoors(TWO_HANGARS.map((room, index) => (index === 5 ? { ...room, doors: [...room.doors!.slice(1), room.doors![0]] } : room)));
    expect(turned[5].doors![0]).not.toEqual(entry);
    expect(fitDoors(turned)[5].doors).toEqual(turned[5].doors);
  });

  it("closes when the room beside it goes", () => {
    const without = fitDoors(TWO_HANGARS.filter((room) => room.kind !== "tube"));
    expect(without.find((room) => room.kind === "hangar" && room.x === -1 && room.y === 0)!.doors).toHaveLength(1);
  });
});
