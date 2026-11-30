/**
 * A game played in a saved layout (`?dev&layout=<name>`, `docs/ai-system-plan.md` step 1): its saves
 * live in slots of their own, and restarting it keeps its layout.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { linkedNodes, useLayout } from "./designer/link";
import { makeChild, seedWorld, stringifyWorld } from "./designer/world";
import { linkTo } from "./profile/world";
import { layoutKey, loadStart, makeStart, SAVE_SLOTS, SAVE_VERSION, saveInfo, slotKey, useSaveLayout } from "./save";
import { Sim } from "./sim";
import { DEFAULTS } from "./tuning";

/** A plain in-memory storage, as the tests run with no browser. */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

describe("a layout game's saves", () => {
  const before = (globalThis as { localStorage?: Storage }).localStorage;
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", { value: memoryStorage(), configurable: true, writable: true });
  });
  afterEach(() => {
    useSaveLayout(null);
    Object.defineProperty(globalThis, "localStorage", { value: before, configurable: true, writable: true });
  });

  it("keeps the shipped game's keys exactly as they were", () => {
    expect(SAVE_SLOTS).toEqual({ auto: "jam-save-auto", manual: "jam-save-manual" });
    expect(slotKey("auto", null)).toBe("jam-save-auto");
    expect(slotKey("manual", null)).toBe("jam-save-manual");
  });

  it("adds the layout's name to the keys of a layout game", () => {
    expect(slotKey("auto", "ai-test")).toBe("jam-save-auto:ai-test");
    expect(slotKey("manual", "ai-test")).toBe("jam-save-manual:ai-test");
  });

  it("never sees the normal game's saves, nor the normal game its", () => {
    const file = (savedAt: number) => JSON.stringify({ version: SAVE_VERSION, savedAt, data: { root: null, table: [] } });
    localStorage.setItem("jam-save-auto", file(1));
    localStorage.setItem("jam-save-manual:ai-test", file(2));
    expect(saveInfo("auto")?.savedAt).toBe(1);
    expect(saveInfo("manual")).toBeNull();
    useSaveLayout("ai-test");
    expect(saveInfo("auto")).toBeNull();
    expect(saveInfo("manual")?.savedAt).toBe(2);
    useSaveLayout(null);
    expect(saveInfo("auto")?.savedAt).toBe(1);
  });
});

describe("a layout game restarted", () => {
  it("keeps its layout, and starts cold rather than from the shipped world's start", () => {
    // The seed with one more field, far out, so the layout can be told apart.
    const world = seedWorld();
    const { planet } = linkedNodes(world);
    const far = makeChild(world, planet!, "field");
    Object.assign(far, { name: "Far", orbitRadius: 150000, rocks: 30 });
    planet!.children.push(far);
    const sim = new Sim(1, { ...DEFAULTS, chatter: false });
    useLayout(world, linkTo(sim));
    sim.reset(1);
    const fields = sim.extraFields.map((extra) => extra.spec.name);
    expect(fields).toContain("Far");
    // What `restart` in main.ts does: a new seed over the layout already in the sim.
    sim.reset(2);
    expect(sim.extraFields.map((extra) => extra.spec.name)).toEqual(fields);
    // A start made for another layout doesn't fit this one, so the game starts from scratch.
    const other = makeStart(sim, layoutKey(stringifyWorld(seedWorld())));
    expect(loadStart(new Sim(3, { ...DEFAULTS }), other, layoutKey(stringifyWorld(world)))).toBe(false);
  });
});
