/**
 * The AI-designed systems (`docs/ai-system-plan.md`, step 2): each saved layout is what its recipe
 * makes, names only things there are, and plays. What is in them is the design's, so these check
 * they are whole, never what they hold.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { itemDef } from "../items";
import { linkTo } from "../profile/world";
import { shipModels } from "../fitting";
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { templateOf } from "../templates";
import { useLayout } from "./link";
import { RECIPES } from "./recipes";
import { shippedWorld } from "./shipped";
import { allPrograms, parseWorld, seedWorld, stationSettings, stringifyWorld, walk } from "./world";

const folder = fileURLToPath(new URL("./layouts/", import.meta.url));
const saved = (() => {
  try {
    return readdirSync(folder).filter((file) => /^ai-[\w-]+\.json$/.test(file));
  } catch {
    return [];
  }
})();

describe("the AI-designed layouts", () => {
  it("each has a recipe of the same name", () => {
    for (const file of saved) expect(RECIPES[file.replace(/\.json$/, "")], file).toBeDefined();
  });

  for (const file of saved) {
    const name = file.replace(/\.json$/, "");
    it(`${name} is what its recipe makes, names only things there are, and plays`, () => {
      const text = readFileSync(`${folder}${file}`, "utf8");
      const world = parseWorld(text);
      expect(world).not.toBeNull();
      const recipe = RECIPES[name];
      const made = recipe.start === "shipped" ? shippedWorld() : seedWorld();
      recipe.apply(made);
      // Saved after the recipe last changed: run `npm run layout -- <name> --save <name>` if not.
      expect(stringifyWorld(world!)).toBe(stringifyWorld(made));

      const programs = allPrograms();
      for (const { node } of walk(world!)) {
        if (node.kind === "spawn point") expect(templateOf(node.template), `${node.name}'s template`).toBeDefined();
        if (node.kind !== "station") continue;
        const settings = stationSettings(node);
        for (const id of [...settings.unlocked, ...settings.programs]) expect(itemDef(id) ?? programs.includes(id), `${node.name} sells ${id}`).toBeTruthy();
        for (const model of settings.hulls) expect(shipModels(), `${node.name} sells ${model}`).toContain(model);
        for (const { item } of settings.items) expect(itemDef(item), `${node.name} holds ${item}`).toBeDefined();
      }

      const sim = new Sim(1, { ...DEFAULTS, chatter: false });
      useLayout(world!, linkTo(sim));
      sim.reset(1);
      expect(sim.bases.length).toBeGreaterThan(0);
      for (let t = 0; t < 10 / TICK; t++) sim.step();
      expect(Number.isFinite(sim.ship.x) && Number.isFinite(sim.ship.y)).toBe(true);
      // A whole system's worth of traffic: slow under the full suite's load.
    }, 30000);
  }
});
