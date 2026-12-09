import { describe, expect, it, afterEach } from "vitest";
import { Sim, bodyAt, orbitsAt } from "../sim";
import { DEFAULTS } from "../tuning";
import { mountOf, pruneDefaultInside, SHIPPED_SHIPS, shipFileNow, useShipFile } from "../fitting";
import { SHIP_MODELS } from "../parts";
import file from "./world.json";
import { applyTo, fieldsFor, lanesFor, shipMarks, spawnPointsFor, stationsFor, useLayout, type GameLink } from "./link";
import { hullOfBlueprintId, isOreItem, itemDef, recipesFor, type FactoryKind } from "../items";
import { isProgram, partOf, type PartId } from "../parts";
import { resolveParts } from "../frameParts";
import { templateOf } from "../templates";
import { shippedWorld } from "./shipped";
import { parseWorld } from "./world";

/** Whether a wanted id names something there is: a module, a drone, a program, or a hull's blueprint. */
function knownWanted(id: string): boolean {
  if (hullOfBlueprintId(id) !== null) return true;
  if (isProgram(id as PartId)) return true;
  return ["module", "drone"].includes(itemDef(id)?.type ?? "") && partOf(id as PartId) !== undefined;
}

/** The game's side of the link, as main sets it up, without the page. */
function linkTo(sim: Sim): GameLink {
  return {
    clock: () => sim.now,
    where: () => ({ ship: sim.ship, field: sim.field }),
    ships: () => [],
    apply: (layout) => applyTo(sim, layout),
  };
}

/** The nearest any body's ground comes to the edge of the field, now. */
function clearance(sim: Sim): number {
  return Math.min(
    ...sim.bodies.map((body) => {
      const at = bodyAt(body, sim.now);
      return Math.hypot(sim.field.x - at.x, sim.field.y - at.y) - body.radius - sim.field.reach;
    }),
  );
}

describe("the shipped world", () => {
  it("is the world file, read as the designer reads it", () => {
    expect(parseWorld(JSON.stringify(file))).not.toBeNull();
    expect(shippedWorld()).toEqual(parseWorld(JSON.stringify(file)));
  });

  it("gives a new game its bodies, with the field clear of them", () => {
    const sim = new Sim(1, { ...DEFAULTS });
    useLayout(shippedWorld(), linkTo(sim));
    sim.reset(2);
    expect(sim.bodies.length).toBeGreaterThan(0);
    expect(clearance(sim)).toBeGreaterThan(0);
  });

  it("names a template there at every spawn point, and sets each by a station", () => {
    const sim = new Sim(1, { ...DEFAULTS });
    useLayout(shippedWorld(), linkTo(sim));
    sim.reset(2);
    for (const point of spawnPointsFor(shippedWorld())) {
      expect(templateOf(point.template), `${point.name}'s template`).toBeDefined();
      const at = orbitsAt(point.orbits, sim.now);
      const base = sim.nearestBase(at.x, at.y);
      const dock = sim.dockPoint(false, base.body);
      // By a station: its home, the base its ships keep to, is near enough to see it from there.
      expect(Math.hypot(dock.x - at.x, dock.y - at.y), `${point.name} from ${sim.baseName(base.id)}`).toBeLessThan(20000);
    }
  });

  it("drops only ores the items file has, in every field", () => {
    for (const field of fieldsFor(shippedWorld())) {
      for (const drop of field.drops ?? []) {
        expect(itemDef(drop.item), `${field.name} drops ${drop.item}`).toBeDefined();
        expect(isOreItem(drop.item), `${field.name} drops ${drop.item}`).toBe(true);
      }
    }
  });

  it("gives every station's factory targets it has a recipe for, and starts its shop with items there are", () => {
    let factories = 0;
    for (const station of stationsFor(shippedWorld())) {
      const parts = resolveParts(station.frame ?? "station", station.parts);
      for (const part of parts) {
        if (part.kind === "factory") {
          factories++;
          const made = recipesFor(part.data.kind as FactoryKind).map((recipe) => recipe.makes);
          for (const id of Object.keys(part.data.targets ?? {})) {
            // A hole's targets may name a type (`blueprint`); any other names an item its kind makes.
            if (part.data.kind === "hole" && itemDef(id) === undefined) continue;
            expect(made, `${station.name}'s ${part.mount} makes ${id}`).toContain(id);
          }
        }
        if (part.kind === "shop") {
          for (const each of part.data.items ?? []) expect(itemDef(each.item), `${station.name} starts with ${each.item}`).toBeDefined();
          // What a station has ideas for names a good there is, and blueprints its shop may want.
          for (const idea of part.data.wants ?? []) {
            expect(itemDef(idea.item), `${station.name} has ideas for ${idea.item}`).toBeDefined();
            expect(idea.n).toBeGreaterThan(0);
            for (const id of idea.wanted) expect(knownWanted(id), `${station.name} wants ${id} for ${idea.item}`).toBe(true);
          }
        }
      }
    }
    // Read at all: the frames' own workshops count.
    expect(factories).toBeGreaterThan(0);
  });
});

describe("the shipped hulls", () => {
  it("gives each hull's info back in the order the file has it, so saving changes nothing", () => {
    for (const model of SHIP_MODELS) {
      const written = shipFileNow().hullInfo?.[model];
      const shipped = SHIPPED_SHIPS.hullInfo?.[model];
      expect(written).toEqual(shipped);
      expect(Object.keys(written!)).toEqual(Object.keys(shipped!));
    }
  });
});

describe("a mount's default part", () => {
  const shipped = shipFileNow();
  afterEach(() => useShipFile(shipped));

  it("keeps what it comes with through a save, and lets it go when it stops holding it", () => {
    const gun = mountOf("floater", "gun")!;
    const saved = () => JSON.parse(JSON.stringify(shipFileNow())) as ReturnType<typeof shipFileNow>;
    // Picked in the designer: a turret for the mount, Gun 2 for the turret.
    gun.default = "turret";
    gun.defaultInside = ["gun2"];
    // Save writes the file as the designer holds it, and the reader keeps the field for next load.
    expect(saved().hulls.floater.mounts.find((mount) => mount.id === "gun")!.defaultInside).toEqual(["gun2"]);
    useShipFile(saved());
    expect(mountOf("floater", "gun")!.defaultInside).toEqual(["gun2"]);
    // Back to a gun, which holds nothing: the pick goes with the default.
    const again = mountOf("floater", "gun")!;
    again.default = "gun1";
    pruneDefaultInside(again);
    expect(saved().hulls.floater.mounts.find((mount) => mount.id === "gun")!.defaultInside).toBeUndefined();
  });
});

describe("the designer's ship marks", () => {
  it("lists every other ship with its speed, cargo ships included", () => {
    const sim = new Sim(1, { ...DEFAULTS });
    useLayout(shippedWorld(), linkTo(sim));
    sim.reset(1);
    for (let i = 0; i < 240; i++) sim.step();
    const marks = shipMarks(sim);
    expect(marks.length).toBe(sim.traffic.length + sim.fighters.length + sim.drones.length + sim.laneHaulers.length + (sim.blackMarket ? 1 : 0));
    expect(marks.filter((mark) => mark.kind === "hauler").length).toBe(sim.laneHaulers.length);
    expect(sim.laneHaulers.length).toBe(lanesFor(shippedWorld()).reduce((sum, lane) => sum + lane.haulers, 0));
    expect(marks.some((mark) => mark.kind === "traffic")).toBe(true);
    for (const mark of marks) expect(Number.isFinite(Math.hypot(mark.vx, mark.vy))).toBe(true);
  });
});
