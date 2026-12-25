/**
 * The home station's sizes (Q-150, `src/stationStages.ts`): a station as it is today, then with a long
 * arm and a hauler at its berth, then tanks, a refinery tower and homes, then an open ring, all at true
 * size, and at the end its roof opens on the rooms inside. Its refinery takes a rock once the tower stands.
 */
import { homeSim, type Home } from "../../home";
import { onBody, type Sim } from "../../sim";
import { armBerth, LAST_STAGE, STAGE_SPOTS } from "../../stationStages";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 150;
/** When each stage after today's shows. */
const ARM_AT = 5;
const TOWER_AT = 11;
const RING_AT = 18;
/** When the Floater goes in under the roof, and how long that takes. */
const INSIDE_AT = 24;
const GLIDE = 1.5;
/** Where the Floater waits, in the station's frame, clear of all that's added, and where it ends up inside. */
const PARKED = { x: 200, y: 112 };
const INSIDE = { x: 30, y: -30 };

const state = sceneState<{ seconds: number }>(() => ({ seconds: 0 }));
const stageAt = (seconds: number): number => (seconds >= RING_AT ? 3 : seconds >= TOWER_AT ? 2 : seconds >= ARM_AT ? 1 : 0);
const spot = (local: { x: number; y: number }) => (sim: Sim) => onBody(sim.bases[0].body, local);

export const stationSizes: Scene = {
  id: "station-sizes",
  title: "The home station's sizes",
  seconds: 32,
  captions: [
    { from: 0, text: "The home station as it is today. The small ship beside it is yours." },
    { from: ARM_AT, text: "A long arm, wide enough to fly through. The mouth and the berth move out to its end." },
    { from: TOWER_AT, text: "A refinery tower, homes, and tanks along a spine that the launch tube now runs through." },
    { from: RING_AT, text: "One ring round the bottom, open at the top, where the arm reaches out." },
    { from: INSIDE_AT, text: "Inside, it grew too: a hall in every arm, and today's rooms unchanged in the middle." },
    { from: 28.5, text: "Does the size pull you? Which stage is wrong?" },
  ],
  pointers: [
    { from: 1, until: ARM_AT, label: "you", at: spot(PARKED) },
    { from: ARM_AT + 0.5, until: 8, label: "a hauler", at: spot(armBerth(96)) },
    { from: 8, until: TOWER_AT, label: "the new mouth", at: spot(STAGE_SPOTS.mouth) },
    { from: TOWER_AT + 0.5, until: 13.5, label: "refinery tower", at: spot(STAGE_SPOTS.tower) },
    { from: 13.5, until: 15.5, label: "homes", at: spot(STAGE_SPOTS.homes) },
    { from: 15.5, until: RING_AT, label: "tanks", at: spot(STAGE_SPOTS.tanks) },
    { from: RING_AT + 0.5, until: 23, label: "the ring", at: spot(STAGE_SPOTS.ring) },
  ],
  // One picture, lit: side by side, a station this tall would be too small to judge.
  variants: [{ label: "", tuning: { litLook: true } }],
  make(tuning) {
    const settings = {
      ...DEFAULTS,
      ...QUIET,
      floaterStart: true,
      zoom: 0.4,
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
    const share = Math.min(1, Math.max(0, (seconds - INSIDE_AT) / GLIDE));
    const at = onBody(base.body, { x: PARKED.x + (INSIDE.x - PARKED.x) * share, y: PARKED.y + (INSIDE.y - PARKED.y) * share });
    Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
    if (seconds >= TOWER_AT + 2) {
      base.refining ??= { left: 400, total: 400, radius: 46, tier: 1, shape: [1, 0.86, 1.05, 0.9, 1.02, 0.88, 1.06, 0.92, 0.98], angle: 0.4, timer: 1, owner: null };
    }
  },
  reached(sim) {
    return stageAt(state(sim).seconds) === LAST_STAGE && sim.bases[0].refining !== null;
  },
};
