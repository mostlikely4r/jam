import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homeSim } from "../home";
import { HULL_MOUNTS, MOUNT_ACCEPTS, mountTakes, partMounts, readAccepts, refresh, setAccepts, SHIPPED_SHIPS, shipFileNow, tankCapacity, tankMounts, useShipFile, type Mount } from "../fitting";
import { LEGACY_MODULES } from "../legacyParts";
import { ITEMS, itemsFileNow, SHIPPED_ITEMS, useItemsFile } from "../items";
import { definitionsOf, isDefinition, isKnown, partOf, PARTS, SUBTYPES, subtypeOf, type PartId } from "../parts";
import { PROGRAMS } from "../programs";
import { roundTrip } from "../save";
import { Sim } from "../sim";
import { DEFAULTS } from "../tuning";
import { withoutAmmo } from "../testing";
import { copyDefinition, definitionId, deleteDefinition, renameDefinition, whereNamed } from "./definitions";
import { changeStation, seedWorld, walk, type World } from "./world";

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

/** Every test starts from the shipped files and leaves them as it found them. */
let ships = shipFileNow();
let items = itemsFileNow();
beforeEach(() => {
  ships = shipFileNow();
  items = itemsFileNow();
});
afterEach(() => {
  useItemsFile(items);
  useShipFile(ships);
});

/** A world of its own: the seed layout, nobody's shop naming anything. */
function bareWorld(): World {
  const world = seedWorld();
  for (const { node } of walk(world)) if (node.kind === "station") changeStation(node, { unlocked: [], wanted: [], items: [] });
  return world;
}

/** The first definition of a sub-type: what a test copies. Which one it is doesn't matter. */
function someOf(subtype: Parameters<typeof definitionsOf>[0]): PartId {
  return definitionsOf(subtype)[0].id;
}

/** A sim at the home station, the ship by it, with no ammo to count. */
function docked(): Sim {
  return withoutAmmo(homeSim(1, WORLD));
}

describe("module definitions", () => {
  it("a copy of a tank with a bigger tank gives a ship that much more fuel", () => {
    const sim = docked();
    const tank = tankMounts(sim.ship)[0];
    const source = sim.ship.fit[tank.mount.id]!.part;
    const big = copyDefinition({ definition: source }, "Big tank");
    partOf(big).tank = partOf(source).tank! * 2;
    const before = tankCapacity(sim.ship);
    sim.ship.fit[tank.mount.id] = { part: big, wear: 0 };
    refresh(sim.ship);
    expect(subtypeOf(big)).toBe("tank");
    expect(tankCapacity(sim.ship)).toBe(before + partOf(source).tank!);
  });

  it("a copy of gun 1 with another weight and price fires like gun 1, and a ship with only it isn't crippled", () => {
    const sim = docked();
    sim.ship.x += 2000;
    const source = someOf("gun1");
    const blaster = copyDefinition({ definition: source }, "Advanced blaster");
    const file = itemsFileNow();
    const item = file.items.find((each) => each.id === blaster)!;
    item.price = partOf(source).price + 500;
    item.weight = 0.3;
    useItemsFile(file);
    expect(partOf(blaster)).toMatchObject({ price: partOf(source).price + 500, weight: 0.3, kind: "gun", subtype: "gun1" });
    // Only the copy: every gun off the ship, the copy on the first mount that takes it.
    for (const [mount, module] of Object.entries(sim.ship.fit)) if (module && partOf(module.part).kind === "gun") delete sim.ship.fit[mount];
    const mount = HULL_MOUNTS[sim.ship.model].find((each) => mountTakes(each, blaster))!;
    sim.ship.fit[mount.id] = { part: blaster, wear: 0, loaded: 20 };
    refresh(sim.ship);
    expect(sim.crippled(sim.ship)).toBe(false);
    sim.controls.fire = true;
    sim.step();
    expect(sim.shots.length).toBe(1);
  });

  it("an item fits a mount only when its definition is on one of the mount's types' lists, and a copy is on every list its source was", () => {
    const source = someOf("cone");
    const lists = Object.keys(MOUNT_ACCEPTS).filter((type) => MOUNT_ACCEPTS[type].includes(source));
    expect(lists.length).toBeGreaterThan(0);
    const copy = copyDefinition({ definition: source }, "Wide tractor");
    expect(partMounts(copy).sort()).toEqual(lists.sort());
    const mount: Mount = { id: "test", name: "Test", types: [lists[0]], x: 0, y: 0, angle: 0, scale: 1 };
    expect(mountTakes(mount, copy)).toBe(true);
    // Off the list, it no longer fits there; its source still does.
    setAccepts(lists[0], copy, false);
    expect(mountTakes(mount, copy)).toBe(false);
    expect(mountTakes(mount, source)).toBe(true);
    // And the list goes through the file and back.
    useShipFile(shipFileNow());
    expect(mountTakes(mount, copy)).toBe(false);
  });

  it("a copy from a sub-type's defaults has them, and goes on every list its sub-type's definitions are on", () => {
    const copy = copyDefinition({ subtype: "tank" }, "Spare tank");
    expect(partOf(copy)).toMatchObject({ subtype: "tank", kind: "tank", tank: SUBTYPES.tank.defaults.tank, label: "Spare tank" });
    const kin = definitionsOf("tank").filter((part) => part.id !== copy);
    for (const type of new Set(kin.flatMap((part) => partMounts(part.id)))) expect(MOUNT_ACCEPTS[type]).toContain(copy);
  });

  it("a copy's id is made from its name, unique, and stays when it's renamed", () => {
    const source = someOf("tank");
    const first = copyDefinition({ definition: source }, "Big tank");
    const second = copyDefinition({ definition: source }, "Big tank");
    expect(first).toBe("bigTank");
    expect(second).not.toBe(first);
    const taken = new Set([...ITEMS.map((item) => item.id), ...PROGRAMS.map((program) => program.id), ...Object.keys(SHIPPED_SHIPS.hulls)]);
    expect(taken.has(definitionId("Big tank"))).toBe(false);
    // Nothing can take a hull's or a program's id.
    expect(definitionId(Object.keys(SHIPPED_SHIPS.hulls)[0])).not.toBe(Object.keys(SHIPPED_SHIPS.hulls)[0]);
    expect(renameDefinition(first, "Huge tank")).toBe(true);
    expect(partOf(first).label).toBe("Huge tank");
    expect(isDefinition(first)).toBe(true);
    expect(definitionId("Huge tank")).toBe("hugeTank");
  });

  it("delete is refused while a mount default, a stock row or a recipe names the definition", () => {
    const world = bareWorld();
    const copy = copyDefinition({ definition: someOf("gun1") }, "Spare gun");
    const station = walk(world).find(({ node }) => node.kind === "station")!.node;
    // A station's stock.
    changeStation(station, { items: [{ item: copy, n: 2 }] });
    const refused = deleteDefinition(copy, world);
    expect("refused" in refused && refused.refused.join(" ")).toContain("stocks it");
    changeStation(station, { items: [] });
    // A hull's mount default.
    const mount = HULL_MOUNTS.racer[0];
    const was = mount.default;
    mount.default = copy;
    expect("refused" in deleteDefinition(copy, world)).toBe(true);
    if (was === undefined) delete mount.default;
    else mount.default = was;
    // A recipe that takes it in.
    const file = itemsFileNow();
    const other = file.items.find((item) => item.recipe && item.id !== copy)!;
    other.recipe = { ...other.recipe!, inputs: [...other.recipe!.inputs, { item: copy, n: 1 }] };
    useItemsFile(file);
    expect(whereNamed(copy, world).join(" ")).toContain("recipe");
    useItemsFile({ items: itemsFileNow().items.map((item) => (item.id === other.id ? { ...item, recipe: SHIPPED_ITEMS.items.find((each) => each.id === other.id)!.recipe } : item)) });
    // Nothing names it now: it goes, off every list and out of the parts.
    expect(deleteDefinition(copy, world)).toEqual({ deleted: true });
    expect(isKnown(copy)).toBe(false);
    expect(Object.values(MOUNT_ACCEPTS).some((list) => list.includes(copy))).toBe(false);
    expect(PARTS.some((part) => part.id === copy)).toBe(false);
  });

  it("a save holding a definition since deleted loads, with it gone everywhere and one log line per id", () => {
    const sim = docked();
    const base = sim.bases[0];
    const tank = tankMounts(sim.ship)[0];
    const copy = copyDefinition({ definition: sim.ship.fit[tank.mount.id]!.part }, "Doomed tank");
    // Fitted, in the bay, in the locker, in stock, as a blueprint and as a loose drop.
    sim.ship.fit[tank.mount.id] = { part: copy, wear: 0 };
    refresh(sim.ship);
    sim.ship.hold.push({ module: { part: copy, wear: 0 }, x: 0, y: 0, turned: false, bay: Object.keys(sim.ship.fit).find((id) => partOf(sim.ship.fit[id]!.part).bay) });
    sim.lockerAt(base).items.push({ module: { part: copy, wear: 0 }, x: 0, y: 0, turned: false });
    base.stock.set(copy, 3);
    base.stock.set(`blueprint:${copy}`, 1);
    base.wanted.add(copy);
    sim.loot.push({ ...sim.ship, item: copy, wear: 0, count: 1, kind: 0 } as unknown as (typeof sim.loot)[number]);
    const saved = docked();
    // Gone from the files before the load.
    const file = itemsFileNow();
    useItemsFile({ items: file.items.filter((item) => item.id !== copy) });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      roundTrip(sim, saved);
      const lines = warn.mock.calls.map((call) => String(call[0])).filter((line) => line.startsWith("save: dropped"));
      expect(lines.filter((line) => line.includes(` × ${copy} `))).toEqual([`save: dropped 8 × ${copy} (no such module)`]);
      expect(lines.filter((line) => line.includes(`blueprint:${copy}`))).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
    const ship = saved.ship;
    expect(ship.fit[tank.mount.id]).toBeUndefined();
    expect(ship.hold.some((item) => item.module.part === copy)).toBe(false);
    const there = saved.bases.find((each) => each.id === base.id)!;
    expect(saved.lockerAt(there).items.some((item) => item.module.part === copy)).toBe(false);
    expect(there.stock.has(copy)).toBe(false);
    expect(there.stock.has(`blueprint:${copy}`)).toBe(false);
    expect(there.wanted.has(copy)).toBe(false);
    expect(saved.loot.some((drop) => drop.item === copy)).toBe(false);
  });

  it("reads the old file shapes the same as the new: parts' mount types turned round, and module items with no sub-type", () => {
    const accepts = readAccepts(SHIPPED_SHIPS);
    const old: Record<string, string[]> = {};
    for (const [type, list] of Object.entries(accepts)) for (const id of list) (old[id] ??= []).push(type);
    const back = readAccepts({ partMounts: old });
    for (const type of Object.keys(accepts)) expect(new Set(back[type])).toEqual(new Set(accepts[type]));
    // A ship file from before definitions keeps stats in `partStats`: they land on the definition.
    const id = someOf("tank");
    useShipFile({ ...shipFileNow(), mountAccepts: undefined, partMounts: old, partStats: { [id]: { weight: 0.42 } } });
    expect(partOf(id).weight).toBe(0.42);
    expect(itemsFileNow().items.find((item) => item.id === id)!.weight).toBe(0.42);
    expect(partMounts(id).sort()).toEqual(Object.keys(accepts).filter((type) => accepts[type].includes(id)).sort());
    // An items file from before definitions: a shipped module's item with no sub-type or stats reads as it did.
    useItemsFile(items);
    const now = itemsFileNow();
    const bare = now.items.map((item) => {
      if (item.type !== "module") return item;
      const { subtype: _s, short: _sh, weight: _w, tier: _t, held: _h, builtIn: _b, set: _set, power: _p, engine: _e, cpu: _c, ram: _r, bay: _bay, tank: _tank, drones: _d, ...rest } = item;
      return rest;
    });
    const before = PARTS.filter((part) => part.subtype).map((part) => JSON.stringify(part));
    useItemsFile({ items: bare });
    const legacyIds = new Set(Object.keys(LEGACY_MODULES));
    for (const json of before) {
      const part = JSON.parse(json);
      if (!legacyIds.has(part.id)) continue;
      expect(JSON.parse(JSON.stringify(partOf(part.id)))).toEqual(part);
    }
  });
});


describe("the shipped files are whole", () => {
  it("every module item names a sub-type that exists, and is a definition", () => {
    for (const item of SHIPPED_ITEMS.items.filter((each) => each.type === "module")) {
      expect(item.subtype && item.subtype in SUBTYPES, `${item.id} names ${item.subtype}`).toBe(true);
      expect(isDefinition(item.id), item.id).toBe(true);
    }
  });

  it("every id on a mount type's list and every mount default is a part there is", () => {
    for (const [type, list] of Object.entries(readAccepts(SHIPPED_SHIPS))) {
      expect(SHIPPED_SHIPS.mountTypes, type).toContain(type);
      for (const id of list) expect(isKnown(id), `${type} lists ${id}`).toBe(true);
    }
    for (const [model, hull] of Object.entries(SHIPPED_SHIPS.hulls)) {
      for (const mount of hull.mounts) {
        if (mount.default) expect(isKnown(mount.default), `${model} ${mount.id} defaults to ${mount.default}`).toBe(true);
        for (const id of mount.defaultInside ?? []) expect(isKnown(id), `${model} ${mount.id} holds ${id}`).toBe(true);
      }
    }
  });

  it("every module the code kept stats for before is still a definition, with nothing of it lost", () => {
    for (const [id, stats] of Object.entries(LEGACY_MODULES)) {
      const item = SHIPPED_ITEMS.items.find((each) => each.id === id);
      if (!item) continue;
      for (const [key, value] of Object.entries(stats)) expect((item as unknown as Record<string, unknown>)[key], `${id}.${key}`).toEqual(value);
    }
    expect(SHIPPED_SHIPS.partStats ?? {}).toEqual({});
  });
});
