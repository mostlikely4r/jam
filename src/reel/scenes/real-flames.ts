/**
 * P-89, real flames (`docs/real-flames-plan.md`): the Racer burns, coasts, burns again, then turns a
 * quarter and back, stopping each turn, with `realFlames` off and on. The line behind it should break
 * where it coasted, and each turn should start with a puff on one side and stop with one on the other.
 */
import { homeSim, type Home } from "../../home";
import type { Sim } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import { markInFrame, markNow, QUIET, sceneState, type FrameMark, type Scene } from "../scene";

const SEED = 11;
/** When each burn starts and how long it lasts, in seconds into the scene. */
const BURNS: [number, number][] = [
  [2, 0.25],
  [3.9, 0.25],
  [13, 0.25],
];
/** The quarter turns: when each starts, and which way. */
const TURNS: { at: number; way: 1 | -1 }[] = [
  { at: 7.5, way: 1 },
  { at: 10.5, way: -1 },
];
/** How long a pointer stays on a puff after its thruster stops, as the puff rides along with the ship. */
const PUFF_SHOWN = 1.2;
/** How hard it turns: half, so each puffing lasts long enough to catch. */
const TURN_LEVEL = 0.5;
/** Where the turning thrusters sit, from the ship's middle toward its tail. */
const TAIL = 9;

interface Kept {
  coastFrom: FrameMark | null;
  coastTo: FrameMark | null;
  /** Which turn is next or under way, and where it stands: waiting, swinging, braking. */
  turn: number;
  phase: "wait" | "swing" | "brake";
  startAngle: number;
  /** Sim time the last turn stopped. */
  stoppedAt: number;
}

const state = sceneState<Kept>(() => ({ coastFrom: null, coastTo: null, turn: 0, phase: "wait", startAngle: 0, stoppedAt: -Infinity }));

const burning = (seconds: number) => BURNS.some(([from, length]) => seconds >= from && seconds < from + length);

/** A little behind the ship's middle: where the main engine and the turning thrusters are. */
function tail(sim: Sim): { x: number; y: number } {
  const { ship } = sim;
  return { x: ship.x - Math.cos(ship.angle) * TAIL, y: ship.y - Math.sin(ship.angle) * TAIL };
}

function turned(sim: Sim, from: number): number {
  const step = sim.ship.angle - from;
  return Math.abs(Math.atan2(Math.sin(step), Math.cos(step)));
}

/** The ship's tail while the turn starts (swinging), or just after it stopped (braking done). */
function puffAt(sim: Sim, which: "start" | "stop"): { x: number; y: number } | null {
  const kept = state(sim);
  if (which === "start") return kept.phase === "swing" ? tail(sim) : null;
  return kept.phase === "brake" || sim.now - kept.stoppedAt < PUFF_SHOWN ? tail(sim) : null;
}

export const realFlames: Scene = {
  id: "real-flames",
  title: "Real flames, puffs and trails",
  seconds: 20,
  captions: [
    { from: 0, text: "Left: today's flame. Right: real flames, puffs and trails." },
    { from: 2, text: "The Racer burns, lets go, burns again. The line should break where it coasted." },
    { from: 7, text: "A quarter turn and back: a puff on one side starts each turn, one on the other side stops it." },
    { from: 12.5, text: "One more burn. Does the plume feel like it pushes the ship?" },
  ],
  pointers: [
    {
      from: 4.3,
      until: 7.4,
      label: "the gap: it coasted here",
      at: (sim) => {
        const { coastFrom, coastTo } = state(sim);
        if (!coastFrom || !coastTo) return null;
        const a = markNow(coastFrom);
        const b = markNow(coastTo);
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      },
    },
    { from: TURNS[0].at, until: 12.5, label: "puff: starts the turn", at: (sim) => puffAt(sim, "start") },
    { from: TURNS[0].at, until: 12.5, label: "puff: stops it", at: (sim) => puffAt(sim, "stop") },
  ],
  variants: [
    { label: "Today", tuning: { realFlames: false } },
    { label: "Real flames", tuning: { realFlames: true } },
  ],
  make(tuning) {
    // Few rocks, far apart, so nothing gets in the way of the line. Close in, with the view lagging
    // behind the ship instead of looking ahead, so the line it leaves stays on screen.
    const settings = { ...DEFAULTS, ...QUIET, floaterStart: false, zoom: 1.5, lookahead: -0.3, ...tuning, rockCount: 40, rockInflow: 0 };
    return homeSim(SEED, settings as Tuning & Partial<Home>);
  },
  act(sim, seconds) {
    const kept = state(sim);
    const { controls } = sim;
    const burn = burning(seconds);
    // The first coast, between the first two burns: its two ends, at the engine.
    if (!burn && seconds >= BURNS[0][0] && !kept.coastFrom) kept.coastFrom = markInFrame(sim, tail(sim).x, tail(sim).y);
    if (burn && kept.coastFrom && !kept.coastTo) kept.coastTo = markInFrame(sim, tail(sim).x, tail(sim).y);
    controls.thrust = burn ? 1 : 0;
    controls.turn = 0;
    const next = TURNS[kept.turn];
    if (!next) return;
    if (kept.phase === "wait" && seconds >= next.at) {
      kept.phase = "swing";
      kept.startAngle = sim.ship.angle;
    }
    if (kept.phase === "swing") {
      controls.turn = next.way * TURN_LEVEL;
      // Half way round, brake: the other thruster takes the spin back off.
      if (turned(sim, kept.startAngle) >= Math.PI / 4) kept.phase = "brake";
    }
    if (kept.phase === "brake") {
      controls.turn = -next.way * TURN_LEVEL;
      if (sim.ship.spin * next.way <= 0) {
        controls.turn = 0;
        kept.stoppedAt = sim.now;
        kept.phase = "wait";
        kept.turn++;
      }
    }
  },
  reached(sim) {
    const kept = state(sim);
    return kept.coastTo !== null && kept.turn === TURNS.length && Math.abs(sim.ship.spin) < 0.3;
  },
};
