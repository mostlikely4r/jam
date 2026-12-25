/**
 * Watch mode's camera (`docs/watch-mode-plan.md`, step 2): off your own ship and onto two others going
 * about their business, one breaking a rock and heading home, one gathering what it broke. The mode
 * itself is a page of its own, over minutes: this shows what the camera does.
 */
import { homeSim, type Home } from "../../home";
import type { Ship, Sim } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 22;
/** When the camera goes to the first miner, to the second, and back to your ship. */
const FIRST_AT = 6;
const SECOND_AT = 18;
const BACK_AT = 30;
/** How far round the camera the world is awake: the widest a pane shows at the scene's zoom, and more. */
const REACH = 2500;

/** The miners it looks at: a Racer, soon off home with its ore, and a Floater. */
const RACER = 1;
const FLOATER = 3;

const state = sceneState(() => ({ homeward: false, gathered: false }));

function watched(sim: Sim, seconds: number): Ship | null {
  if (seconds < FIRST_AT || seconds >= BACK_AT) return null;
  return sim.traffic[seconds < SECOND_AT ? RACER : FLOATER]?.ship ?? null;
}

const on = (index: number) => (sim: Sim) => sim.traffic[index]?.ship ?? null;

export const watchMode: Scene = {
  id: "watch-mode",
  title: "A camera that looks around",
  seconds: 34,
  captions: [
    { from: 0, text: "Watch mode plays by itself on a second screen. It starts on the bot's ship, this one." },
    { from: FIRST_AT, text: "Then the camera moves on: here is a miner, breaking a rock and taking the ore home." },
    { from: SECOND_AT, text: "And on again, to another one still gathering. The bot flies on meanwhile." },
    { from: BACK_AT, text: "Would you look up at this now and then?" },
  ],
  pointers: [
    { from: FIRST_AT + 1, until: SECOND_AT - 1, label: "a miner", at: on(RACER) },
    { from: SECOND_AT + 1, until: BACK_AT - 1, label: "another miner", at: on(FLOATER) },
  ],
  variants: [{ label: "Watch mode's camera", tuning: {} }],
  make(tuning) {
    const settings = { ...DEFAULTS, ...QUIET, floaterStart: true, zoom: 0.8, trafficRacers: 2, trafficFloaters: 2, ...tuning };
    return homeSim(SEED, settings as Tuning & Partial<Home>);
  },
  act(sim, seconds) {
    const { x, y } = watched(sim, seconds) ?? sim.ship;
    sim.setView({ x, y, reach: REACH }, true);
    const kept = state(sim);
    if (seconds >= FIRST_AT && seconds < SECOND_AT && sim.traffic[RACER]?.task === "to station") kept.homeward = true;
    if (seconds >= SECOND_AT && seconds < BACK_AT && sim.traffic[FLOATER]?.task === "gathering") kept.gathered = true;
  },
  follow: watched,
  reached(sim) {
    const kept = state(sim);
    return kept.homeward && kept.gathered;
  },
};
