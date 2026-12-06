/**
 * Helpers for tests that buy: since the workshop builds what the player buys behind a bar
 * (`docs/recipes-factories-plan.md`, step 2), a test that looks at what it bought hands the
 * order over at once. A test of the wait itself calls `buyPart` and steps the sim.
 */
import { ORE_FACTORY } from "./designer/world";
import { blueprintItemId, hullBlueprintFor, hullBlueprintId, itemsFileNow, useItemsFile, type ItemsFile } from "./items";
import { PARTS, type PartId, type ShipModel } from "./parts";
import type { Base, Sim, StationSpec } from "./sim";

/**
 * Has a station sell just these hulls: their blueprint items in its storage, and no other hull's
 * (`docs/blueprints-plan.md`). What a test that sets up a hull sale says instead of a hull list.
 */
export function sellsHulls(base: Base, hulls: ShipModel[]): void {
  for (const id of [...base.stock.keys()]) if (hullBlueprintFor(id) !== null) base.stock.delete(id);
  for (const model of hulls) base.stock.set(blueprintItemId(hullBlueprintId(model)) as PartId, 1);
}

/**
 * Takes the player's ammo boxes out of the bay: for a test of the bay's grid that wants it empty,
 * since every new ship starts with its boxes (`docs/ammo-plan.md`). Returns the sim.
 */
export function withoutAmmo(sim: Sim): Sim {
  sim.ship.hold = sim.ship.hold.filter((placed) => (placed.module.part as string) !== "ammo");
  return sim;
}

/**
 * For a suite written before ammo that reads a bay's room or an AI ship's load: Gun 1 and Gun 2
 * consume nothing while it runs, so new ships carry no boxes and every gun fires freely. Call
 * before the sim is made; the returned function puts it back.
 */
export function gunsFireFreely(): () => void {
  const guns = PARTS.filter((part) => part.subtype === "gun1" || part.subtype === "gun2");
  const was = guns.map((gun) => gun.consumes);
  for (const gun of guns) delete gun.consumes;
  return () => {
    guns.forEach((gun, i) => {
      if (was[i]) gun.consumes = was[i];
    });
  };
}

/** Buys a part, then hands over what the workshop would make of it at once. Returns whether the buy went through. */
export function buyNow(sim: Sim, ...args: Parameters<Sim["buyPart"]>): boolean {
  const bought = sim.buyPart(...args);
  sim.finishOrders();
  return bought;
}

/** Buys a hull, then hands it over at once. Returns whether the buy went through. */
export function buyHullNow(sim: Sim, ...args: Parameters<Sim["buyHull"]>): boolean {
  const bought = sim.buyHull(...args);
  sim.finishOrders();
  return bought;
}

/**
 * A station spec with an ore factory on its frame's empty factory mount, as the designer's toggle
 * fits one: a supplier for other stations' haulers (`docs/recipes-factories-plan.md`, step 5). With
 * `targets`, it keeps those instead of the designer's default.
 */
export function withOreFactory<T extends StationSpec>(spec: T, targets?: Record<string, number>): T {
  const data = JSON.parse(JSON.stringify(ORE_FACTORY));
  if (targets) data.targets = targets;
  return { ...spec, parts: { ...spec.parts, factory: { part: "factory", ...data } } };
}

/**
 * Adds a supplier to a world whose only station is home: a station 20,000 out from it with an ore
 * factory and no shop or shipyard, so home's hauler has somewhere to take its ore and get its parts. Returns the sim.
 */
export function withSupplier(sim: Sim): Sim {
  const home = sim.bases[0].spec;
  const out = { radius: 20000, period: 0, phase: 0, sign: 1 as const };
  const supplier = withOreFactory({ ...home, id: "supplier:0", name: "Supplier", orbits: [...home.orbits, out], parts: { ...home.parts, shop: null, shipyard: null } });
  sim.applyLayout(undefined, [...sim.bases.map((base) => base.spec), supplier]);
  return sim;
}

/**
 * A turn of the event loop, for a test that runs minutes of simulation.
 *
 * Such a run never looks at its messages: a reply from vitest's main process sits unread past its
 * 60 s deadline and the whole run ends on "Timeout calling onTaskUpdate", however well the tests
 * pass. Awaiting between tests only drains promises, so a long run has to give way inside itself
 * too: `await breatheNow(i)` at the foot of its loop. `setImmediate` rather than `setTimeout`, so
 * a run pays nothing for the turn.
 */
export function breathe(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** Sim ticks between turns of the event loop: a few hundred milliseconds of work at worst. */
const YIELD_EVERY = 300;

/** A turn of the event loop every `YIELD_EVERY` ticks of a run: pass the loop's tick count. */
export async function breatheNow(tick: number): Promise<void> {
  if (tick % YIELD_EVERY === YIELD_EVERY - 1) await breathe();
}

/**
 * Whether the long runs are on: the two-game-hour conservation seeds and the flown-versus-records
 * comparison. `npm test` skips them (S-90); `npm run long` turns them on and logs the result to
 * `docs/parity-log.md`, in the background, as `npm run parity` does.
 */
export const LONG = Boolean(process.env.JAM_LONG);

/** The one part of `withPlainBlock`'s block. */
export const PLAIN_PART = "carbonFibre" as PartId;

/**
 * For a test that counts a service's parts: the block, whose recipe every repair, rebuild, hull
 * and project spends (`docs/starter-system-plan.md`, step 16), made of eight carbon fibre alone,
 * so a service of 20 credits is one part, as part A once was. Answers the undo.
 */
export function withPlainBlock(): () => void {
  const keep = itemsFileNow();
  const file = JSON.parse(JSON.stringify(keep)) as ItemsFile;
  file.items.find((item) => item.id === "block")!.recipe!.inputs = [{ item: PLAIN_PART, n: 8 }];
  useItemsFile(file);
  return () => useItemsFile(keep);
}
