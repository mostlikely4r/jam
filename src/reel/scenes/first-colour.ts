/**
 * The moment you leave home (`docs/first-colour-plan.md`, slice 3): the Racer starts just inside the line round
 * its home field and burns outward over it, and the picture goes from plain to the new look in 20 seconds.
 */
import { homeSim, type Home } from "../../home";
import { TICK } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, type Scene } from "../scene";

const SEED = 7;
/** How far inside the line it starts: far enough to cross it as the second caption comes up. */
const INSIDE = 1300;
/** When it burns: from and until, in seconds into the scene. */
const BURN = [1, 2.5];

export const firstColour: Scene = {
  id: "first-colour",
  title: "The moment you leave home",
  seconds: 30,
  captions: [
    { from: 0, text: "A new game looks like plain Asteroids." },
    { from: 4, text: "Then you leave home for the first time." },
    { from: 9, text: "Your ship warms up first." },
    { from: 15, text: "The black was never quite black." },
    { from: 25, text: "It stays." },
  ],
  pointers: [],
  variants: [{ label: "", tuning: {} }],
  make(tuning) {
    const settings = { ...DEFAULTS, ...QUIET, floaterStart: false, zoom: 0.8, ...tuning };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    // A tick, so the field has a way it is going: at rest against it is going along.
    sim.step();
    const { field, ship } = sim;
    const x = field.x + sim.homeLine() - INSIDE;
    Object.assign(ship, { x, y: field.y, px: x, py: field.y, angle: 0, prevAngle: 0, spin: 0 });
    Object.assign(ship, { vx: (field.x - field.px) / TICK, vy: (field.y - field.py) / TICK });
    return sim;
  },
  act(sim, seconds) {
    sim.controls.thrust = seconds >= BURN[0] && seconds < BURN[1] ? 1 : 0;
  },
  reached: (sim) => sim.discovered.has("look:left"),
};
