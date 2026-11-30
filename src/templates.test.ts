import { afterEach, describe, expect, it } from "vitest";
import { copyHull, HULL_INFO, newGameHulls, playerHulls, shipFileNow, SHIPPED_SHIPS, shipModels, topUpShipFile, useShipFile } from "./fitting";
import { pickHull, readTemplates, TEMPLATES, newTemplateId, type Template } from "./templates";
import { makeChild, parseWorld, seedWorld, stringifyWorld } from "./designer/world";
import { layoutFor, linkedNodes, linkSummary, spawnPointsFor } from "./designer/link";

// AI hulls step 1 (`docs/ai-hulls-plan.md`): templates in the ship file, the AI-only flag, and
// spawn points in the world file and the layout. The sim side is in spawnpoints.test.ts.

afterEach(() => useShipFile(SHIPPED_SHIPS));

/** A roll that walks evenly through [0, 1), so a pick's shares come out exact. */
function evenRolls(n: number): () => number {
  let i = 0;
  return () => (i++ % n) / n + 0.5 / n;
}

describe("picking a hull from a template's pool", () => {
  it("goes by weight", () => {
    const pool = [
      { model: "racer", weight: 3 },
      { model: "floater", weight: 1 },
      { model: "pirate", weight: 0 },
    ];
    const roll = evenRolls(400);
    const counts = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const model = pickHull(pool, roll)!;
      counts.set(model, (counts.get(model) ?? 0) + 1);
    }
    expect(counts.get("racer")).toBe(300);
    expect(counts.get("floater")).toBe(100);
    expect(counts.has("pirate")).toBe(false);
  });

  it("picks evenly when every weight is 0, and nothing from an empty pool", () => {
    const pool = [
      { model: "racer", weight: 0 },
      { model: "floater", weight: 0 },
    ];
    expect(pickHull(pool, () => 0.1)).toBe("racer");
    expect(pickHull(pool, () => 0.9)).toBe("floater");
    expect(pickHull([], () => 0.5)).toBeNull();
    // A roll at the very top still lands on a hull that can be picked.
    expect(pickHull([{ model: "racer", weight: 1 }, { model: "floater", weight: 0 }], () => 0.999999999)).toBe("racer");
  });
});

describe("templates in the ship file", () => {
  it("read with known hulls and roles only, a weight never below 0, and no repeated ids", () => {
    const read = readTemplates(
      [
        { id: "raiders", name: " Raiders ", role: "pirate", hulls: [{ model: "pirate", weight: 2 }, { model: "nowhere", weight: 1 }, { model: "pirate", weight: 5 }, { model: "racer", weight: -3 }] },
        { id: "raiders", role: "cargo", hulls: [] },
        { id: "odd", role: "wizard", hulls: [{ model: "racer" }] },
        { name: "no id" },
        "nonsense",
      ],
      shipModels(),
    );
    expect(read).toEqual([
      { id: "raiders", name: "Raiders", role: "pirate", hulls: [{ model: "pirate", weight: 2 }, { model: "racer", weight: 0 }] },
      { id: "odd", name: "odd", role: "cargo", hulls: [{ model: "racer", weight: 1 }] },
    ]);
    expect(readTemplates(undefined, shipModels())).toEqual([]);
  });

  it("go round through the file, and a file without any says nothing of them", () => {
    // From a file without templates, whatever the shipped one holds.
    const bare = { ...SHIPPED_SHIPS };
    delete bare.templates;
    useShipFile(bare);
    expect(TEMPLATES).toEqual([]);
    expect("templates" in shipFileNow()).toBe(false);
    const raiders: Template = { id: "raiders", name: "Raiders", role: "pirate", hulls: [{ model: "pirate", weight: 2 }, { model: "racer", weight: 1 }] };
    useShipFile({ ...SHIPPED_SHIPS, templates: [raiders] });
    expect(TEMPLATES).toEqual([raiders]);
    const file = shipFileNow();
    expect(file.templates).toEqual([raiders]);
    useShipFile(bare);
    expect(TEMPLATES).toEqual([]);
    useShipFile(file);
    expect(TEMPLATES).toEqual([raiders]);
  });

  it("are topped up into an older draft, keeping the draft's own", () => {
    const shipped = { ...SHIPPED_SHIPS, templates: [{ id: "a", name: "A", role: "cargo" as const, hulls: [] }, { id: "b", name: "B", role: "drone" as const, hulls: [] }] };
    const draft = { ...SHIPPED_SHIPS, templates: [{ id: "a", name: "Mine", role: "pirate" as const, hulls: [] }] };
    expect(topUpShipFile(draft, shipped).file.templates!.map((each) => `${each.id}:${each.name}`)).toEqual(["a:Mine", "b:B"]);
  });

  it("get a fresh id from a name", () => {
    useShipFile({ ...SHIPPED_SHIPS, templates: [{ id: "BigPirates", name: "x", role: "pirate", hulls: [] }] });
    expect(newTemplateId("big pirates")).toBe("bigpirates");
    expect(newTemplateId("Big Pirates")).toBe("BigPirates2");
    expect(newTemplateId("  ")).toBe("template");
  });
});

describe("the AI-only flag on a hull", () => {
  it("keeps it out of the new-game pick and the player's hulls, and goes round through the file", () => {
    expect(newGameHulls()).toContain("floater");
    expect(playerHulls()).toContain("pirate");
    useShipFile({
      ...SHIPPED_SHIPS,
      hullInfo: { ...SHIPPED_SHIPS.hullInfo, floater: { ...SHIPPED_SHIPS.hullInfo!.floater, aiOnly: true }, pirate: { ...SHIPPED_SHIPS.hullInfo!.pirate, aiOnly: true } },
    });
    expect(newGameHulls()).not.toContain("floater");
    expect(newGameHulls()).toContain("racer");
    expect(playerHulls()).not.toContain("pirate");
    // Still a hull ships fly: templates can pick it.
    expect(shipModels()).toContain("pirate");
    expect(shipFileNow().hullInfo!.pirate.aiOnly).toBe(true);
    // A copy of an AI-only hull is an AI version too, until its box is unticked.
    copyHull("pirate", "pirateCopy");
    expect(playerHulls()).not.toContain("pirateCopy");
    // A file that leaves it out clears it, as it does a stat.
    useShipFile(SHIPPED_SHIPS);
    expect(HULL_INFO.pirate.aiOnly).toBeUndefined();
    expect(JSON.stringify(shipFileNow().hullInfo!.pirate)).not.toContain("aiOnly");
  });
});

describe("spawn points in the world file and the layout", () => {
  it("read and write their own settings, and no other node grows them", () => {
    const world = seedWorld();
    const plain = stringifyWorld(world);
    expect(plain).not.toContain('"homeLocked"');
    const { field } = linkedNodes(world);
    const point = makeChild(world, field!, "spawn point");
    expect(point).toMatchObject({ template: "", ships: 5, faction: "none", homeLocked: true, radius: 1500 });
    Object.assign(point, { template: "raiders", ships: 3, faction: "pirate", homeLocked: false });
    field!.children.push(point);
    const text = stringifyWorld(world);
    const back = parseWorld(text)!;
    const read = linkedNodes(back).field!.children.find((each) => each.id === point.id)!;
    expect(read).toMatchObject({ kind: "spawn point", template: "raiders", ships: 3, faction: "pirate", homeLocked: false });
    expect(stringifyWorld(back)).toBe(text);
    // Only the spawn point carries them.
    expect(text.match(/"homeLocked"/g)).toHaveLength(1);
    // A bad value falls back to the default.
    const raw = text.replace('"faction": "pirate"', '"faction": "pirates"').replace('"ships": 3', '"ships": -2.5');
    const odd = linkedNodes(parseWorld(raw)!).field!.children.find((each) => each.id === point.id)!;
    expect(odd.faction).toBe("none");
    expect(odd.ships).toBe(0);
  });

  it("each copy is handed to the game as its own spawn point, and none is map only", () => {
    const world = seedWorld();
    const { field } = linkedNodes(world);
    const point = makeChild(world, field!, "spawn point");
    Object.assign(point, { name: "Den", template: "raiders", ships: 2, faction: "defender", count: 2 });
    field!.children.push(point);
    const points = spawnPointsFor(world);
    expect(points.map((each) => each.name)).toEqual(["Den", "Den 2"]);
    expect(points[0]).toMatchObject({ id: `${point.id}:0`, template: "raiders", ships: 2, faction: "defender", homeLocked: true, radius: 1500 });
    expect(layoutFor(world).spawnPoints).toEqual(points);
    expect(linkSummary(world)).not.toContain("Map only");
  });
});
