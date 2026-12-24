/**
 * Station growth (`docs/station-growth-plan.md`): a station low on ammo starts an ammo factory. The
 * carbon fibre goes in, it waits for steel, the Racer sells it iron over its service ring, its own
 * ore factory makes the steel, the block fills, and its lamps run. Everything quicker than in a game.
 */
import { homeSim, type Home } from "../../home";
import type { PartId } from "../../parts";
import { onBody, ringOf, type Sim } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 33;
const id = (name: string) => name as PartId;
/** What the station holds as the scene starts: enough carbon fibre, steel for half of it, and hardly any ammo. */
const STOCK: [PartId, number][] = [
  [id("ammo"), 2],
  [id("carbonFibre"), 60],
  [id("steel"), 9],
];
/** When the Racer flies into the service ring with its iron, how long that takes, and how much it brings. */
const SELL_AT = 17;
const GLIDE = 2;
const IRON = 4;
/** Where the Racer waits, in the station's frame: clear of the ring, off to one side. */
const WAITS = { x: 270, y: 210 };

interface Kept {
  loaded: boolean;
  waited: boolean;
}

const state = sceneState<Kept>(() => ({ loaded: false, waited: false }));

/** The middle of the new block, in the station's frame. */
const block = (sim: Sim) => onBody(sim.bases[0].body, { x: -174, y: 101 });
const oreFactory = (sim: Sim) => onBody(sim.bases[0].body, { x: 91, y: 174 });
const ring = (sim: Sim) => onBody(sim.bases[0].body, ringOf(sim.bases[0].body) ?? WAITS);

export const stationGrows: Scene = {
  id: "station-grows",
  title: "A station short of ammo builds its own factory",
  seconds: 38,
  captions: [
    { from: 0, text: "This station is low on ammo, and stays low." },
    { from: 3, text: "So it starts an ammo factory. The block fills as its own carbon fibre goes in." },
    { from: 14, text: "Now it waits for 4 steel. It could make that itself, but it has no iron." },
    { from: SELL_AT + 1, text: "Sell it iron, and its ore factory makes the steel." },
    { from: 28, text: "Done: the lamps run, and it makes its own ammo." },
    { from: 34, text: "Would you help a station along?" },
  ],
  pointers: [
    { from: 3.5, until: 14, label: "being built", at: block },
    { from: 14, until: SELL_AT + 1, label: "waiting for steel", at: block },
    { from: SELL_AT + 1, until: 21, label: "iron, sold here", at: ring },
    { from: 21, until: 27, label: "making steel", at: oreFactory },
    { from: 28, until: 34, label: "its ammo factory", at: block },
  ],
  variants: [{ label: "", tuning: {} }],
  make(tuning) {
    const settings = {
      ...DEFAULTS,
      ...QUIET,
      floaterStart: false,
      zoom: 0.8,
      orbitPeriod: 0,
      fieldOrbitPeriod: 0,
      stationRotationPeriod: 0,
      stationInterior: true,
      stationIntake: true,
      rockCount: 0,
      rockInflow: 0,
      rockDrift: 0,
      growthShortSeconds: 2,
      depositBuildRate: 4,
      ...tuning,
    };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    const spec = sim.bases[0].spec;
    const factory = { part: "factory" as const, kind: "ore", speed: 1, mode: "stock", targets: { siliconWafer: 100 } };
    sim.applyLayout(undefined, [{ ...spec, parts: { ...spec.parts, factory } }]);
    const base = sim.bases[0];
    for (const [item, n] of STOCK) base.stock.set(item, n);
    base.stock.delete(id("siliconWafer"));
    return sim;
  },
  act(sim, seconds) {
    const kept = state(sim);
    const { ship } = sim;
    const base = sim.bases[0];
    if (!kept.loaded) {
      sim.devScoopLoose(ship, IRON, id("iron"));
      kept.loaded = true;
    }
    if (base.expansion && !base.expansion.left.has(id("carbonFibre")) && base.expansion.left.has(id("steel"))) kept.waited = true;
    const middle = ringOf(base.body) ?? WAITS;
    const share = Math.min(1, Math.max(0, (seconds - SELL_AT) / GLIDE));
    const at = onBody(base.body, { x: WAITS.x + (middle.x - WAITS.x) * share, y: WAITS.y + (middle.y - WAITS.y) * share });
    Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0, angle: -Math.PI / 2 });
  },
  reached(sim) {
    const base = sim.bases[0];
    const factory = sim.factoryFor(base, "ammo");
    return state(sim).waited && base.expansion === null && factory?.state.is === "working";
  },
};
