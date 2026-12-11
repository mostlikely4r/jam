import { describe, expect, it } from "vitest";
import { changeStation, chartSoldOf, CLOUD_LOOK_COLORS, newCloudLook, closestApproach, cloudRadius, makeChild, ORE_FACTORY, parseWorld, positions, seedWorld, spinAngle, stationSettings, stringifyWorld, walk, type World, type WorldNode } from "./world";
import { MOON_PORT_PARTS } from "./recipes";
import shipped from "./world.json";

const find = (world: World, id: string) => walk(world).find((entry) => entry.node.id === id)!.node;

describe("world layout", () => {
  it("places children on their orbit around a moving parent", () => {
    const world = seedWorld();
    const planet = find(world, "planet");
    const field = find(world, "field");
    for (const t of [0, 1234, 50000]) {
      const at = positions(world, t);
      const p = at.get(planet)!;
      const f = at.get(field)!;
      expect(Math.hypot(f.x - p.x, f.y - p.y)).toBeCloseTo(field.orbitRadius, 3);
    }
  });

  it("goes once round in one orbit period", () => {
    const world = seedWorld();
    const field = find(world, "field");
    const planet = find(world, "planet");
    planet.orbitPeriod = 0;
    const start = positions(world, 0).get(field)!;
    const later = positions(world, field.orbitPeriod).get(field)!;
    expect(later.x).toBeCloseTo(start.x, 3);
    expect(later.y).toBeCloseTo(start.y, 3);
  });

  it("survives a save and load", () => {
    const world = seedWorld();
    makeChild(world, world.root, "planet");
    expect(parseWorld(stringifyWorld(world))).toEqual(world);
  });

  it("writes every node's keys in one order, however the node was made", () => {
    const world = seedWorld();
    const text = stringifyWorld(world);
    const shuffle = (node: World["root"]): World["root"] => {
      const keys = Object.keys(node).reverse() as (keyof World["root"])[];
      const out = Object.fromEntries(keys.map((key) => [key, key === "children" ? node.children.map(shuffle) : node[key]]));
      return out as unknown as World["root"];
    };
    expect(stringifyWorld({ ...world, root: shuffle(world.root) })).toBe(text);
    // The shipped file is already in that order: saving it unchanged changes nothing.
    expect(stringifyWorld(parseWorld(text)!)).toBe(text);
  });

  it("keeps a station's empty starting stock empty, whatever its frame starts with", () => {
    const world = seedWorld();
    const station = find(world, "station");
    changeStation(station, { items: [] });
    const again = find(parseWorld(stringifyWorld(world))!, "station");
    expect(stationSettings(again).items).toEqual([]);
    // Stock the same as the frame's own is written as no override at all.
    const fresh = find(seedWorld(), "station");
    const own = stationSettings({ frame: fresh.frame, parts: {} }).items;
    changeStation(fresh, { items: own });
    expect(stationSettings(fresh).items).toEqual(own);
    expect(JSON.stringify(fresh.parts)).not.toContain('"items"');
  });

  it("refuses something that isn't a world", () => {
    expect(parseWorld("{}")).toBeNull();
    expect(parseWorld("not json")).toBeNull();
    expect(parseWorld(JSON.stringify({ version: 1, root: { id: "a", kind: "teapot" } }))).toBeNull();
  });

  it("finds how close the station comes to the seeded planet's pull", () => {
    const world = seedWorld();
    const pass = closestApproach(world, find(world, "planet"), find(world, "station"));
    // Field at 60,000, station 10,200 out from it, both going round: nearest is 49,800 from the centre.
    expect(pass.gap).toBeCloseTo(49800 - 30000 - 300, -1);
  });

  it("finds a clear pass when the field is moved out", () => {
    const world = seedWorld();
    find(world, "field").orbitRadius = 60000;
    const pass = closestApproach(world, find(world, "planet"), find(world, "station"));
    expect(pass.gap).toBeGreaterThan(0);
  });

  it("starts a spin at its start angle and turns on from there", () => {
    const planet = find(seedWorld(), "planet");
    planet.spinPeriod = 100;
    planet.spinPhase = 90;
    expect(spinAngle(planet, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(spinAngle(planet, 25)).toBeCloseTo(Math.PI, 9);
    planet.spinPeriod = 0;
    expect(spinAngle(planet, 500)).toBeCloseTo(Math.PI / 2, 9);
  });

  it("loads a world with no spin start angle as 0, and keeps one that has it", () => {
    const world = seedWorld();
    const text = stringifyWorld(world);
    expect(text).not.toContain("spinPhase");
    expect(find(parseWorld(text)!, "planet").spinPhase).toBe(0);
    find(world, "planet").spinPhase = 33;
    expect(find(parseWorld(stringifyWorld(world))!, "planet").spinPhase).toBe(33);
  });

  it("survives a save and load as a cloud, with its own settings", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    Object.assign(cloud, { name: "Nebula", looks: [{ kind: "dust", color: "#b9a089", opacity: 0.75, layer: "front", drawOrder: 4 }], width: 8000, height: 4000, ringInner: 0.3, falloff: 0.2 });
    cloud.radius = cloudRadius(cloud.width, cloud.height);
    find(world, "field").children.push(cloud);
    const read = parseWorld(stringifyWorld(world))!;
    expect(find(read, cloud.id)).toEqual(cloud);
  });

  it("keeps a cloud's looks, one of each kind, in order, and patchy's own settings only on patchy", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    cloud.looks = [
      { kind: "gas", color: "#7fb2e6", opacity: 0.4, layer: "back", drawOrder: 0 },
      { kind: "dust", color: "#b9a089", opacity: 0.6, layer: "front", drawOrder: 2 },
      { kind: "patchy", color: "#9aa3b5", opacity: 1, layer: "front", drawOrder: 3, bankSize: 0.3, cover: 0.5, drift: 0.2 },
    ];
    find(world, "field").children.push(cloud);
    const text = stringifyWorld(world);
    expect(find(parseWorld(text)!, cloud.id).looks).toEqual(cloud.looks);
    // A gas or dust look saves without the banks' settings, even when it was given them.
    cloud.looks[0] = { ...cloud.looks[0], bankSize: 0.3, cover: 0.5, drift: 0.2 };
    const saved = JSON.parse(stringifyWorld(world));
    const raw = (function findRaw(node: Record<string, unknown>): Record<string, unknown> | undefined {
      return node.id === cloud.id ? node : (node.children as Record<string, unknown>[]).map(findRaw).find(Boolean);
    })(saved.root)!;
    const looks = raw.looks as Record<string, unknown>[];
    expect(Object.keys(looks[0])).toEqual(["kind", "color", "opacity", "layer", "drawOrder"]);
    expect(Object.keys(looks[1])).toEqual(["kind", "color", "opacity", "layer", "drawOrder"]);
    expect(Object.keys(looks[2])).toEqual(["kind", "color", "opacity", "layer", "drawOrder", "bankSize", "cover", "drift"]);
  });

  it("keeps a cloud with no looks as an unseen one", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    cloud.looks = [];
    find(world, "field").children.push(cloud);
    expect(find(parseWorld(stringifyWorld(world))!, cloud.id).looks).toEqual([]);
  });

  it("reads a cloud saved with one look on the node as a list of that look, and saves it as a list", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    find(world, "field").children.push(cloud);
    const raw = JSON.parse(stringifyWorld(world));
    const there = (function findRaw(node: Record<string, unknown>): Record<string, unknown> | undefined {
      return node.id === cloud.id ? node : (node.children as Record<string, unknown>[]).map(findRaw).find(Boolean);
    })(raw.root)!;
    delete there.looks;
    Object.assign(there, { look: "dust", color: "#123456", opacity: 0.8, layer: "front", drawOrder: 5 });
    const read = parseWorld(JSON.stringify(raw))!;
    expect(find(read, cloud.id).looks).toEqual([{ kind: "dust", color: "#123456", opacity: 0.8, layer: "front", drawOrder: 5 }]);
    const again = JSON.parse(stringifyWorld(read));
    const node = (function findRaw(node: Record<string, unknown>): Record<string, unknown> | undefined {
      return node.id === cloud.id ? node : (node.children as Record<string, unknown>[]).map(findRaw).find(Boolean);
    })(again.root)!;
    expect(node.looks).toHaveLength(1);
    // The old five keys now live only inside a look, never on the node itself.
    for (const key of ["look", "color", "opacity", "layer", "drawOrder"]) expect(node).not.toHaveProperty(key);
  });

  it("clamps a look's bad values, falls back on a bad kind or layer, and drops a look that isn't one", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    find(world, "field").children.push(cloud);
    const raw = JSON.parse(stringifyWorld(world));
    const there = (function findRaw(node: Record<string, unknown>): Record<string, unknown> | undefined {
      return node.id === cloud.id ? node : (node.children as Record<string, unknown>[]).map(findRaw).find(Boolean);
    })(raw.root)!;
    there.looks = [
      { kind: "smoke", color: "blue", opacity: 2, layer: "sideways", drawOrder: 3.7 },
      { kind: "patchy", opacity: -1, bankSize: 9, cover: 0, drift: -3 },
      "patchy",
      7,
      null,
      [{ kind: "gas" }],
    ];
    const looks = find(parseWorld(JSON.stringify(raw))!, cloud.id).looks;
    expect(looks).toEqual([
      { kind: "gas", color: "#7fb2e6", opacity: 1, layer: "back", drawOrder: 4 },
      { kind: "patchy", color: "#9aa3b5", opacity: 0, layer: "back", drawOrder: 0, bankSize: 0.6, cover: 0.1, drift: 0 },
    ]);
  });

  it("keeps a cloud's arc, its density and the effects on it, and writes no effects when it has none", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    Object.assign(cloud, { arc: 300, density: 0.5, effects: [{ kind: "dampening", strength: 1 }, { kind: "nanites", strength: 0.25 }] });
    find(world, "field").children.push(cloud);
    const read = find(parseWorld(stringifyWorld(world))!, cloud.id);
    expect(read).toMatchObject({ arc: 300, density: 0.5, effects: [{ kind: "dampening", strength: 1 }, { kind: "nanites", strength: 0.25 }] });
    // A cloud with no effects says nothing of them, as a field with no drops does.
    cloud.effects = [];
    expect(stringifyWorld(world)).not.toContain('"effects"');
    expect(find(parseWorld(stringifyWorld(world))!, cloud.id).effects).toEqual([]);
  });

  it("keeps a grit effect and a grit look through a save, in grit's own colour when new", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    Object.assign(cloud, { effects: [{ kind: "grit", strength: 0.75 }], looks: [newCloudLook("grit")] });
    find(world, "field").children.push(cloud);
    const read = find(parseWorld(stringifyWorld(world))!, cloud.id);
    expect(read.effects).toEqual([{ kind: "grit", strength: 0.75 }]);
    expect(read.looks).toEqual([{ kind: "grit", color: CLOUD_LOOK_COLORS.grit, opacity: 0.5, layer: "back", drawOrder: 0 }]);
  });

  it("keeps a frozen effect and an ice look through a save, in ice's own colour when new", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    Object.assign(cloud, { effects: [{ kind: "frozen", strength: 0.6 }], looks: [newCloudLook("ice")] });
    find(world, "field").children.push(cloud);
    const read = find(parseWorld(stringifyWorld(world))!, cloud.id);
    expect(read.effects).toEqual([{ kind: "frozen", strength: 0.6 }]);
    expect(read.looks).toEqual([{ kind: "ice", color: CLOUD_LOOK_COLORS.ice, opacity: 0.5, layer: "back", drawOrder: 0 }]);
  });

  it("keeps a flammable effect through a save", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    Object.assign(cloud, { effects: [{ kind: "flammable", strength: 0.4 }] });
    find(world, "field").children.push(cloud);
    const read = find(parseWorld(stringifyWorld(world))!, cloud.id);
    expect(read.effects).toEqual([{ kind: "flammable", strength: 0.4 }]);
  });

  it("takes a cloud's reach from its own sides, whichever way it is stretched", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    Object.assign(cloud, { width: 9000, height: 3000 });
    cloud.radius = 1;
    find(world, "field").children.push(cloud);
    expect(find(parseWorld(stringifyWorld(world))!, cloud.id).radius).toBe(4500);
  });

  it("clamps a cloud's bad numbers rather than taking them", () => {
    const world = seedWorld();
    const cloud = makeChild(world, find(world, "field"), "cloud");
    find(world, "field").children.push(cloud);
    const raw = JSON.parse(stringifyWorld(world));
    const findRaw = (node: Record<string, unknown>): Record<string, unknown> =>
      node.id === cloud.id ? node : (node.children as Record<string, unknown>[]).map(findRaw).find(Boolean) as Record<string, unknown>;
    const there = findRaw(raw.root);
    Object.assign(there, { width: -20, height: 0, ringInner: 5, falloff: -2, arc: 0, density: 5, effects: [{ kind: "dampening", strength: 9 }, { kind: "smoke", strength: 1 }, "nanites", 3] });
    const read = find(parseWorld(JSON.stringify(raw))!, cloud.id);
    expect(read).toMatchObject({ width: 1, height: 1, radius: 0.5, ringInner: 1, falloff: 0, arc: 1, density: 1 });
    // A kind it doesn't know, or a row that isn't one, is dropped; a strength past 1 is taken as 1.
    expect(read.effects).toEqual([{ kind: "dampening", strength: 1 }]);
    // The arc's other end: past all the way round is all the way round.
    there.arc = 900;
    expect(find(parseWorld(JSON.stringify(raw))!, cloud.id).arc).toBe(360);
  });

  it("loads the shipped world with every cloud holding at least the looks it had, and no other node gaining a key", () => {
    const raw = shipped as unknown as { root: Record<string, unknown> };
    const nodes = (node: Record<string, unknown>): Record<string, unknown>[] => [node, ...(node.children as Record<string, unknown>[]).flatMap(nodes)];
    const read = parseWorld(JSON.stringify(shipped))!;
    const saved = nodes(JSON.parse(stringifyWorld(read)).root);
    for (const before of nodes(raw.root)) {
      const after = saved.find((node) => node.id === before.id)!;
      expect(after).toBeDefined();
      if (before.kind === "cloud") {
        // A cloud from before the list had one look on the node; one with a list keeps every entry.
        const had = Array.isArray(before.looks) ? before.looks.length : 1;
        expect((after.looks as unknown[]).length).toBeGreaterThanOrEqual(had);
      } else {
        for (const key of Object.keys(after)) expect(Object.keys(before)).toContain(key);
      }
    }
  });

    it("saves no cloud's settings on a node that isn't a cloud", () => {
    const world = parseWorld(JSON.stringify(shipped))!;
    const dropClouds = (node: World["root"]): void => {
      node.children = node.children.filter((child) => child.kind !== "cloud");
      node.children.forEach(dropClouds);
    };
    dropClouds(world.root);
    const text = stringifyWorld(world);
    for (const key of ["looks", "look", "color", "width", "height", "ringInner", "falloff", "arc", "opacity", "layer", "drawOrder", "density", "effects", "bankSize", "cover", "drift"]) {
      expect(text).not.toContain(`"${key}"`);
    }
    expect(stringifyWorld(parseWorld(text)!)).toBe(text);
  });
});

describe("a place's navigation setting", () => {
  /** A world with one of each kind that has the setting: a field, a station on it, a pirate base and a cloud. */
  const placesWorld = (): World => {
    const world = seedWorld();
    const parent = walk(world).find((entry) => entry.node.kind === "field")!.node;
    for (const kind of ["pirate base", "cloud"] as const) {
      if (!walk(world).some((entry) => entry.node.kind === kind)) parent.children.push(makeChild(world, parent, kind));
    }
    return world;
  };
  const kinds = ["field", "station", "pirate base", "cloud"] as const;
  const ofKind = (world: World, kind: string) => walk(world).find((entry) => entry.node.kind === kind)!.node;

  it("survives a round trip for every kind that has it", () => {
    for (const nav of ["round", "keep out"] as const) {
      const world = placesWorld();
      for (const kind of kinds) ofKind(world, kind).nav = nav;
      const again = parseWorld(stringifyWorld(world))!;
      for (const kind of kinds) expect(ofKind(again, kind).nav).toBe(nav);
    }
  });

  it("reads an unknown value as through, and never writes through", () => {
    const world = placesWorld();
    const raw = JSON.parse(stringifyWorld(world)) as { root: Record<string, unknown> };
    const nodes = (node: Record<string, unknown>): Record<string, unknown>[] => [node, ...(node.children as Record<string, unknown>[]).flatMap(nodes)];
    for (const node of nodes(raw.root)) node.nav = "sideways";
    const read = parseWorld(JSON.stringify(raw))!;
    for (const kind of kinds) expect(ofKind(read, kind).nav).toBe("through");
    expect(stringifyWorld(read)).not.toContain(`"nav"`);
  });

  it("saves the shipped world byte for byte when no place has the setting", () => {
    const text = JSON.stringify(shipped);
    const world = parseWorld(text)!;
    if (walk(world).some((entry) => entry.node.nav !== "through")) return;
    // The file as it is on disk, in its fixed order: saving it changes nothing.
    expect(stringifyWorld(world)).toBe(`${JSON.stringify(shipped, null, 2)}\n`);
  });

  it("leaves it off a kind without a reach", () => {
    const world = placesWorld();
    for (const { node } of walk(world)) node.nav = "round";
    const text = stringifyWorld(world);
    const read = parseWorld(text)!;
    for (const { node } of walk(read)) expect(node.nav).toBe((kinds as readonly string[]).includes(node.kind) ? "round" : "through");
  });
});

describe("a station's factories in the designer", () => {
  it("toggles an ore factory on the frame's empty factory mount, and keeps the overrides the settings don't cover", () => {
    const node = { frame: "station", parts: { ...JSON.parse(JSON.stringify(MOON_PORT_PARTS)) } } as Pick<WorldNode, "frame" | "parts">;
    // The moon port: its shop stays off, its trade point and hole stay, whatever else changes.
    changeStation(node, { storage: 500 });
    expect(node.parts!.shop).toBeNull();
    expect(node.parts!.trade).toEqual(MOON_PORT_PARTS.trade);
    expect(stationSettings(node)).toMatchObject({ storage: 500, oreFactory: false, holeRate: 1 });
    changeStation(node, { holeRate: 0.25 });
    expect(node.parts!.workshop).toEqual({ ...MOON_PORT_PARTS.workshop, speed: 0.25 });
    const plain = { frame: "station", parts: {} } as Pick<WorldNode, "frame" | "parts">;
    expect(stationSettings(plain)).toMatchObject({ oreFactory: false, holeRate: null });
    changeStation(plain, { oreFactory: true });
    expect(plain.parts!.factory).toEqual({ part: "factory", ...ORE_FACTORY });
    expect(stationSettings(plain).oreFactory).toBe(true);
    changeStation(plain, { oreFactory: false });
    expect(plain.parts!.factory).toBeUndefined();
    expect(stationSettings(plain).oreFactory).toBe(false);
  });
});

describe("charts sold at stations (`docs/uncharted-plan.md`, step 2)", () => {
  it("keeps a station's chart bubble and a node's sold setting through a save, and writes neither at its default", () => {
    const world = seedWorld();
    const text = stringifyWorld(world);
    expect(text).not.toContain("chartBubble");
    expect(text).not.toContain("chartSold");
    // Sold is every kind's default but a pirate base's.
    expect(chartSoldOf(find(world, "field"))).toBe(true);
    expect(chartSoldOf(find(world, "pirates"))).toBe(false);
    find(world, "station").chartBubble = 25000;
    find(world, "field").chartSold = false;
    find(world, "pirates").chartSold = true;
    const read = parseWorld(stringifyWorld(world))!;
    expect(find(read, "station").chartBubble).toBe(25000);
    expect(chartSoldOf(find(read, "field"))).toBe(false);
    expect(chartSoldOf(find(read, "pirates"))).toBe(true);
    expect(parseWorld(stringifyWorld(read))).toEqual(read);
    // Set back to the default, they go from the file again.
    find(world, "station").chartBubble = 0;
    find(world, "field").chartSold = true;
    find(world, "pirates").chartSold = false;
    expect(stringifyWorld(world)).toBe(text);
  });

  it("reads a bubble only on a station, and only above 0", () => {
    const world = seedWorld();
    const raw = JSON.parse(stringifyWorld(world));
    const node = (id: string) => {
      const all: Record<string, unknown>[] = [];
      const visit = (each: Record<string, unknown>) => {
        all.push(each);
        for (const child of each.children as Record<string, unknown>[]) visit(child);
      };
      visit(raw.root);
      return all.find((each) => each.id === id)!;
    };
    node("field").chartBubble = 5000;
    node("station").chartBubble = -3;
    const read = parseWorld(JSON.stringify(raw))!;
    expect(find(read, "field").chartBubble).toBeUndefined();
    expect(find(read, "station").chartBubble).toBeUndefined();
  });
});
