/**
 * The six skies (`docs/skies-plan.md`): the Racer among its home rocks, with each sky over it in turn. The
 * world is given one far, still body whose sky covers the field, so the rocks stay the same to compare by.
 */
import { homeSim, type Home } from "../../home";
import type { SolidBody } from "../../sim";
import { SKIES, type Flavour } from "../../skies";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 7;
/** Seconds under each sky. */
const EACH = 5;
/** In order, and where each is in the shipped world. */
const ORDER: [Flavour, string][] = [
  ["blackcurrant", "home, and open space."],
  ["gooseberry", "the first planet, its yards and lanes."],
  ["raspberry", "Mire."],
  ["fig", "Kettle, the dead belt."],
  ["apricot", "Bulwark, the giant."],
  ["elderflower", "Gloam, the cold edge."],
];
const seen = sceneState(() => new Set<Flavour>());

/** A body of nothing but its sky, too far off to be seen. */
function skyBody(flavour: Flavour): SolidBody {
  const orbit = { radius: 1e6, period: 0, phase: 0, sign: 1 as const, eccentricity: 0, periapsis: 0 };
  return { name: "Far", kind: "moon", radius: 1, surface: "none", pullStart: 0, pullFull: 0, pullAccel: 0, atmosphere: 0, burnSpeed: 0, spinPeriod: 0, orbits: [orbit], sky: { flavour, reach: 2e6 } };
}

export const sixSkies: Scene = {
  id: "six-skies",
  title: "Six skies",
  seconds: EACH * ORDER.length,
  captions: ORDER.map(([flavour, where], i) => ({ from: i * EACH, text: `${SKIES[flavour].name}: ${where}` })),
  pointers: [],
  variants: [{ label: "", tuning: {} }],
  make(tuning) {
    const settings = { ...DEFAULTS, ...QUIET, floaterStart: false, zoom: 0.6, litLook: true, realFlames: true, colouredSky: true, ...tuning, rockInflow: 0 };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    sim.devNearRock(160);
    sim.ship.angle = sim.ship.prevAngle = sim.ship.angle + Math.PI;
    sim.bodies = [skyBody(ORDER[0][0])];
    return sim;
  },
  act(sim, seconds) {
    const [flavour] = ORDER[Math.min(ORDER.length - 1, Math.floor(seconds / EACH))];
    if (sim.bodies[0].sky?.flavour !== flavour) sim.bodies = [skyBody(flavour)];
    seen(sim).add(flavour);
    // A short burn under each, to see the flame against it.
    const into = seconds % EACH;
    sim.controls.thrust = into >= 1.5 && into < 1.8 ? 1 : 0;
  },
  reached: (sim) => seen(sim).size === ORDER.length,
};
