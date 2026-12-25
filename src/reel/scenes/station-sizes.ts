/**
 * The home station's sizes (Q-150, `src/stationStages.ts`): a station as it is today, then with a long
 * arm and a hauler at its berth, then tanks and a refinery tower, then an open ring, all at true size,
 * with `litLook` off and on side by side. Its refinery takes a rock once the tower stands.
 */
import { homeSim, type Home } from "../../home";
import { onBody, type Sim } from "../../sim";
import { armBerth, LAST_STAGE, stageSpot } from "../../stationStages";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 150;
/** When each stage after today's shows. */
const ARM_AT = 5;
const TOWER_AT = 12;
const RING_AT = 19;
/** Where the Floater waits, in the station's frame: below the tube, so the whole ring is in the picture. */
const PARKED = { x: 0, y: 215 };

const state = sceneState<{ seconds: number }>(() => ({ seconds: 0 }));
const stageAt = (seconds: number): number => (seconds >= RING_AT ? 3 : seconds >= TOWER_AT ? 2 : seconds >= ARM_AT ? 1 : 0);
const spot = (local: { x: number; y: number }) => (sim: Sim) => onBody(sim.bases[0].body, local);

export const stationSizes: Scene = {
  id: "station-sizes",
  title: "The home station's sizes",
  seconds: 30,
  captions: [
    { from: 0, text: "The home station as it is today. The small ship below it is yours." },
    { from: ARM_AT, text: "A long arm, with a hauler at its berth. Everything is at true size." },
    { from: TOWER_AT, text: "Tanks on a spine, and a refinery tower whose fins glow while it works." },
    { from: RING_AT, text: "An open ring: a gate on each side, and a corner left open for blocks." },
    { from: 25, text: "Does the size pull you? Which stage is wrong?" },
  ],
  pointers: [
    { from: 1, until: ARM_AT, label: "you", at: spot(PARKED) },
    { from: ARM_AT + 0.5, until: TOWER_AT, label: "a hauler", at: spot(armBerth(47)) },
    { from: TOWER_AT + 0.5, until: 15.5, label: "tanks", at: spot(stageSpot("tanks")) },
    { from: 15.5, until: RING_AT, label: "refinery tower", at: spot(stageSpot("tower")) },
    { from: RING_AT + 0.5, until: 24, label: "the ring", at: spot(stageSpot("ring")) },
  ],
  variants: [
    { label: "Flat", tuning: { litLook: false } },
    { label: "Lit", tuning: { litLook: true } },
  ],
  make(tuning) {
    const settings = {
      ...DEFAULTS,
      ...QUIET,
      floaterStart: true,
      zoom: 0.5,
      fuel: true,
      stationInterior: true,
      stationIntake: true,
      orbitPeriod: 0,
      fieldOrbitPeriod: 0,
      stationRotationPeriod: 0,
      rockCount: 0,
      rockInflow: 0,
      rockDrift: 0,
      ...tuning,
    };
    return homeSim(SEED, settings as Tuning & Partial<Home>);
  },
  stationStage: stageAt,
  act(sim, seconds) {
    state(sim).seconds = seconds;
    const base = sim.bases[0];
    const at = onBody(base.body, PARKED);
    Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
    if (seconds >= TOWER_AT + 2) {
      base.refining ??= { left: 400, total: 400, radius: 46, tier: 1, shape: [1, 0.86, 1.05, 0.9, 1.02, 0.88, 1.06, 0.92, 0.98], angle: 0.4, timer: 1, owner: null };
    }
  },
  reached(sim) {
    return stageAt(state(sim).seconds) === LAST_STAGE && sim.bases[0].refining !== null;
  },
};
