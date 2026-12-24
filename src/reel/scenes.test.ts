/**
 * Every demo reel scene, run without drawing (`docs/demo-reel-plan.md`, step 5): the thing it is
 * there to show happens within its length, in every variant. Passed scenes stay in the repo, so this
 * also says when a later build breaks an old demo.
 */
import { describe, expect, it } from "vitest";
import { SceneRun } from "./scene";
import { SCENES, sceneById } from "./scenes";

describe("demo reel scenes", () => {
  it("have ids a play item can name, once each, and a sane shape", () => {
    const ids = SCENES.map((scene) => scene.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const scene of SCENES) {
      expect(scene.id).toMatch(/^[\w-]+$/);
      expect(sceneById(scene.id)).toBe(scene);
      expect(scene.seconds).toBeGreaterThanOrEqual(20);
      expect(scene.seconds).toBeLessThanOrEqual(40);
      expect(scene.variants.length).toBeGreaterThanOrEqual(1);
      expect(scene.variants.length).toBeLessThanOrEqual(2);
      expect(scene.captions[0]?.from).toBe(0);
    }
  });

  for (const scene of SCENES) {
    it(`${scene.id}: shows its moment within ${scene.seconds} s, in every variant`, () => {
      for (const variant of scene.variants) {
        const run = new SceneRun(scene, variant);
        let reached = false;
        while (!run.over && !reached) {
          run.step();
          reached = scene.reached(run.sim);
        }
        expect(reached, `${scene.id}, ${variant.label}`).toBe(true);
      }
    });
  }

  it("two variants from the same seed move in step", () => {
    for (const scene of SCENES.filter((scene) => scene.variants.length === 2)) {
      const [a, b] = scene.variants.map((variant) => new SceneRun(scene, variant));
      for (let i = 0; i < 600; i++) {
        a.step();
        b.step();
      }
      expect(b.sim.ship.x).toBeCloseTo(a.sim.ship.x, 6);
      expect(b.sim.ship.angle).toBeCloseTo(a.sim.ship.angle, 6);
    }
  });
});
