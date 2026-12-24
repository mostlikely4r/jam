/**
 * P-88, lit hulls and rocks (`docs/working-look-plan.md`, step 1): the Floater beside a rock, turning
 * on the spot a quarter at a time, with `litLook` off and on.
 */
import { homeSim, type Home } from "../../home";
import { DEFAULT_LIGHT } from "../../litLook";
import { SHIP_RADIUS, type Rock, type Sim } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 7;
/** Seconds between quarter turns. */
const TURN_EVERY = 5;

const state = sceneState(() => ({ start: 0, turned: 0, last: 0, rock: null as Rock | null }));

function nearestRock(sim: Sim): Rock | null {
  let best: Rock | null = null;
  for (const rock of sim.rocks) {
    if (!best || Math.hypot(rock.x - sim.ship.x, rock.y - sim.ship.y) < Math.hypot(best.x - sim.ship.x, best.y - sim.ship.y)) best = rock;
  }
  return best;
}

export const litHulls: Scene = {
  id: "lit-hulls",
  title: "Lit hulls and rocks",
  seconds: 30,
  captions: [
    { from: 0, text: "The Floater turns on the spot beside a rock, a quarter at a time." },
    { from: 7, text: "Left as it is today; right lit from one side. No star here, so the light comes from the upper left." },
    { from: 15, text: "The bright edge should stay upper left while the ship turns under it." },
    { from: 23, text: "The rocks: cut stone with a lit side, or still an umbrella?" },
  ],
  pointers: [
    {
      from: 12,
      until: 23,
      label: "bright edge",
      at: (sim) => ({
        x: sim.ship.x + Math.cos(DEFAULT_LIGHT) * SHIP_RADIUS * 1.6,
        y: sim.ship.y + Math.sin(DEFAULT_LIGHT) * SHIP_RADIUS * 1.6,
      }),
    },
    {
      from: 23,
      until: 30,
      label: "a rock's lit side",
      at: (sim) => {
        const rock = state(sim).rock;
        if (!rock || !sim.rocks.includes(rock)) return null;
        return { x: rock.x + Math.cos(DEFAULT_LIGHT) * rock.radius * 0.6, y: rock.y + Math.sin(DEFAULT_LIGHT) * rock.radius * 0.6 };
      },
    },
  ],
  variants: [
    { label: "Today", tuning: { litLook: false } },
    { label: "Lit", tuning: { litLook: true } },
  ],
  make(tuning) {
    // Rocks that hold still in their field, so the ship can sit by one without flying.
    const settings = { ...DEFAULTS, ...QUIET, floaterStart: true, zoom: 1.25, ...tuning, rockDrift: 0, rockInflow: 0 };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    sim.devNearRock(40);
    const kept = state(sim);
    kept.start = kept.last = sim.ship.angle;
    kept.rock = nearestRock(sim);
    return sim;
  },
  act(sim, seconds) {
    const kept = state(sim);
    let step = sim.ship.angle - kept.last;
    step = Math.atan2(Math.sin(step), Math.cos(step));
    kept.turned += Math.abs(step);
    kept.last = sim.ship.angle;
    const quarter = Math.floor((seconds + 1) / TURN_EVERY);
    const want = kept.start + quarter * (Math.PI / 2);
    const off = Math.atan2(Math.sin(want - sim.ship.angle), Math.cos(want - sim.ship.angle));
    if (quarter > 0 && Math.abs(off) > 0.02 && !sim.clickPilot.active) sim.orderFace(want);
  },
  reached(sim) {
    const kept = state(sim);
    const rock = kept.rock;
    const beside = rock !== null && sim.rocks.includes(rock) && Math.hypot(rock.x - sim.ship.x, rock.y - sim.ship.y) < rock.radius + 300;
    return beside && kept.turned >= Math.PI;
  },
};
