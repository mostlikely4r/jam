/**
 * The working look's stations (`docs/working-look-plan.md`, step 5): a station with its shop, tanks,
 * refinery and factories showing outside. Its tanks drain and fill, its refinery takes a rock, and
 * its factories start, with `litLook` off and on side by side.
 */
import { homeSim, type Home } from "../../home";
import { onBody, type Base, type Sim } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import type { PartId } from "../../parts";
import { QUIET, sceneState, type Scene } from "../scene";

const FUEL = "fuel" as PartId;
const SEED = 21;
/** When the tanks have drained, the refinery gets its rock, and the factories start. */
const DRAINED = 8;
const ROCK_AT = 10;
const FACTORY_AT = 16;
/** Where the Racer waits, in the station's frame: below it, between its tanks and its factories. */
const PARKED = { x: 0, y: 235 };

interface Kept {
  drained: boolean;
  refined: boolean;
  made: boolean;
}

const state = sceneState<Kept>(() => ({ drained: false, refined: false, made: false }));

/** A place outside the station's edge, for a pointer: where one of its mounts shows its piece. */
const piece = (x: number, y: number) => (sim: Sim) => onBody(sim.bases[0].body, { x, y });

function setFuel(sim: Sim, base: Base, share: number): void {
  base.stock.set(FUEL, Math.max(0, Math.round(sim.tuning.fuelStationTarget * share)));
}

export const stationWorks: Scene = {
  id: "station-works",
  title: "A station shows what it does",
  seconds: 26,
  captions: [
    { from: 0, text: "Everything outside this station is a part it has. Its tanks drain as ships fill up." },
    { from: ROCK_AT, text: "The refinery takes a rock, and its furnace glows while it works." },
    { from: FACTORY_AT, text: "Its factories start: a lamp runs along the row of each one at work." },
    { from: 21, text: "Can you tell what each piece does?" },
  ],
  pointers: [
    { from: 1, until: ROCK_AT, label: "its fuel tanks", at: piece(-91, 182) },
    { from: ROCK_AT, until: FACTORY_AT, label: "its refinery", at: piece(-172, 0) },
    { from: FACTORY_AT, until: 21, label: "its factories", at: piece(91, 176) },
  ],
  variants: [
    { label: "Flat", tuning: { litLook: false } },
    { label: "Lit", tuning: { litLook: true } },
  ],
  make(tuning) {
    const settings = {
      ...DEFAULTS,
      ...QUIET,
      floaterStart: false,
      zoom: 0.8,
      fuel: true,
      orbitPeriod: 0,
      fieldOrbitPeriod: 0,
      stationRotationPeriod: 0,
      rockCount: 0,
      rockInflow: 0,
      rockDrift: 0,
      ...tuning,
    };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    const spec = sim.bases[0].spec;
    const parts = { ...spec.parts, factory: { part: "factory" as const, kind: "ore", speed: 1, mode: "order" } };
    sim.applyLayout(undefined, [{ ...spec, parts }]);
    return sim;
  },
  act(sim, seconds) {
    const kept = state(sim);
    const base = sim.bases[0];
    const at = onBody(base.body, PARKED);
    Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
    setFuel(sim, base, seconds < DRAINED ? 1 - seconds / DRAINED : Math.min(1, (seconds - DRAINED) / DRAINED));
    if (seconds >= DRAINED) kept.drained = true;
    if (seconds >= ROCK_AT && !kept.refined) {
      base.refining = { left: 400, total: 400, radius: 46, tier: 1, shape: [1, 0.86, 1.05, 0.9, 1.02, 0.88, 1.06, 0.92, 0.98], angle: 0.4, timer: 1, owner: null };
      kept.refined = true;
    }
    if (seconds >= FACTORY_AT) {
      for (const factory of base.factories) {
        // Work enough to outlast the scene.
        factory.job ??= { makes: "steel" as PartId, yields: 1, left: 1e6, total: 1e6 };
        if (factory.state.is === "working") kept.made = true;
      }
    }
  },
  reached(sim) {
    const kept = state(sim);
    return kept.drained && sim.bases[0].refining !== null && kept.made;
  },
};
