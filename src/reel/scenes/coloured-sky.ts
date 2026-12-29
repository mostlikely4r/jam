/**
 * The Blackcurrant sky (`docs/first-colour-plan.md`, slice 2): the Racer drifts through its field, lit
 * and with real flames, on black and on the sky.
 */
import { homeSim, type Home } from "../../home";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 7;
/** When it burns: from and until, in seconds into the scene. */
const BURNS: [number, number][] = [
  [1.5, 2],
  [9, 9.5],
  [16, 16.4],
];
/** Where the ship set out from. */
const start = sceneState(() => ({ x: 0, y: 0 }));

export const colouredSky: Scene = {
  id: "coloured-sky",
  title: "The Blackcurrant sky",
  seconds: 24,
  captions: [
    { from: 0, text: "Left: black. Right: the Blackcurrant sky. The same lit rocks and real flames on both." },
    { from: 6, text: "Do the rocks still stand out? The sky should stay behind them." },
    { from: 12, text: "It drifts very slowly, and slides a little as the ship moves." },
    { from: 18, text: "Too purple, or too dark to notice? Do you miss the black?" },
  ],
  pointers: [],
  variants: [
    { label: "Black", tuning: { colouredSky: false } },
    { label: "Blackcurrant", tuning: { colouredSky: true } },
  ],
  make(tuning) {
    const settings = { ...DEFAULTS, ...QUIET, floaterStart: false, zoom: 0.8, litLook: true, realFlames: true, ...tuning, rockInflow: 0 };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    sim.devNearRock(160);
    // Nose away from the rock it was put beside.
    sim.ship.angle = sim.ship.prevAngle = sim.ship.angle + Math.PI;
    Object.assign(start(sim), { x: sim.ship.x, y: sim.ship.y });
    return sim;
  },
  act(sim, seconds) {
    sim.controls.thrust = BURNS.some(([from, until]) => seconds >= from && seconds < until) ? 1 : 0;
  },
  reached(sim) {
    const from = start(sim);
    return Math.hypot(sim.ship.x - from.x, sim.ship.y - from.y) > 300;
  },
};
