/**
 * P-91, the working look (`docs/working-look-plan.md`, steps 3 and 4): a lane hauler at its berth
 * shows its load as pods that slide in and out as it trades, while the Racer's gun kicks back and
 * its nozzle warms while it burns.
 */
import { hullMounts } from "../../fitting";
import { homeSim, type Home } from "../../home";
import { partOf, type PartId } from "../../parts";
import type { LanePilot } from "../../pilot";
import { SHIP_RADIUS, berthsOf, onBody, type Sim } from "../../sim";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 13;
const HAULER_VOLUME = 20;
/** Each load shown as the hauler trades: item, count. Volumes of one give three to seven pods. */
const LOADS: [PartId, number][][] = [
  [
    ["ore", 8],
    ["iron", 4],
    ["steel", 2],
  ],
  [
    ["ore", 3],
    ["iron", 7],
    ["silicon", 2],
  ],
  [
    ["ore", 4],
    ["redCrystal", 4],
    ["steel", 3],
    ["iron", 3],
  ],
];

interface Kept {
  x: number;
  y: number;
  angle: number;
  seeded: boolean;
  stage: number;
  changes: number;
  burned: boolean;
  fired: boolean;
}

const state = sceneState<Kept>(() => ({ x: 0, y: 0, angle: 0, seeded: false, stage: 0, changes: 0, burned: false, fired: false }));

/** Where a fitted part sits in the world: the main thruster or the first gun. */
function partSpot(sim: Sim, which: "thrusterMain" | "gun"): { x: number; y: number } | null {
  const { ship } = sim;
  const cos = Math.cos(ship.angle);
  const sin = Math.sin(ship.angle);
  for (const mount of hullMounts(ship.model)) {
    const module = ship.fit[mount.id];
    if (!module) continue;
    const kind = partOf(module.part).kind;
    if (which === "thrusterMain" ? mount.role !== "thrusterMain" : kind !== "gun") continue;
    const x = mount.x * SHIP_RADIUS;
    const y = mount.y * SHIP_RADIUS;
    return { x: ship.x + x * cos - y * sin, y: ship.y + x * sin + y * cos };
  }
  return null;
}

function setLoad(hauler: LanePilot, stage: number): void {
  hauler.items.clear();
  for (const [item, n] of LOADS[stage] ?? []) hauler.items.set(item as PartId, n);
}

export const workingLook: Scene = {
  id: "working-look",
  title: "Pods on the hauler, a gun that kicks and a warm nozzle",
  seconds: 24,
  captions: [
    { from: 0, text: "The lane hauler at its berth: its load as pods, in each item's colour." },
    { from: 6, text: "A trade takes pods off a colour's end; the new ones slide in one after another." },
    { from: 9, text: "The Racer's gun kicks back when it fires, and its nozzle warms while it burns." },
    { from: 15, text: "Can you tell what the hauler carries, and see the parts working?" },
  ],
  pointers: [
    {
      from: 0,
      until: 10,
      label: "its load as pods",
      at: (sim) => {
        const hauler = sim.laneHaulers[0];
        return hauler ? { x: hauler.ship.x - 20, y: hauler.ship.y } : null;
      },
    },
    { from: 9, until: 15, label: "the gun kicks back", at: (sim) => partSpot(sim, "gun") },
    { from: 9, until: 20, label: "the nozzle warms", at: (sim) => partSpot(sim, "thrusterMain") },
  ],
  variants: [{ label: "Working look", tuning: {} }],
  make(tuning) {
    const settings = {
      ...DEFAULTS,
      ...QUIET,
      floaterStart: false,
      zoom: 1.6,
      haulers: true,
      stationInterior: true,
      stationIntake: false,
      orbitPeriod: 0,
      fieldOrbitPeriod: 0,
      stationRotationPeriod: 0,
      rockCount: 0,
      rockInflow: 0,
      rockDrift: 0,
      haulerVolume: HAULER_VOLUME,
      ...tuning,
    };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    // A second station across the field gives the hauler a lane to run.
    const spec = sim.bases[0].spec;
    const far = {
      ...spec,
      id: "workingLookFar",
      name: "Far station",
      orbits: [...spec.orbits, { radius: 40000, period: 0, phase: 0, sign: 1 as const }],
    } as typeof spec;
    sim.applyLayout(undefined, [spec, far]);
    sim.setLanes([{ id: "workingLookLane", stops: [spec.id, far.id], haulers: 1 }]);
    // The Racer sits beside the berth and stays put, so its gun and nozzle stay in view.
    const home = sim.bases[0];
    const berth = berthsOf(home.body)[0];
    const at = berth ? onBody(home.body, berth) : { x: home.body.x, y: home.body.y };
    const kept = state(sim);
    kept.x = at.x + 260;
    kept.y = at.y;
    kept.angle = 0;
    Object.assign(sim.ship, { x: kept.x, y: kept.y, px: kept.x, py: kept.y, angle: kept.angle, prevAngle: kept.angle, vx: 0, vy: 0, spin: 0 });
    return sim;
  },
  act(sim, seconds) {
    const kept = state(sim);
    const { ship } = sim;
    // Hold the Racer in its place: it burns and fires for the scene, while the view stays on it.
    Object.assign(ship, { x: kept.x, y: kept.y, px: kept.x, py: kept.y, angle: kept.angle, prevAngle: kept.angle, vx: 0, vy: 0, spin: 0 });
    const hauler = sim.laneHaulers[0];
    if (hauler) {
      hauler.waitUntil = sim.now + 3600;
      hauler.traded = true;
      hauler.loading = 0;
      if (!kept.seeded) {
        setLoad(hauler, 0);
        kept.seeded = true;
        kept.stage = 0;
      } else {
        const stage = seconds >= 13 ? 2 : seconds >= 6.5 ? 1 : 0;
        if (stage !== kept.stage) {
          setLoad(hauler, stage);
          kept.stage = stage;
          kept.changes++;
        }
      }
    }
    const cycle = seconds % 4;
    const burn = seconds >= 1 && cycle >= 1 && cycle < 2.2;
    const shooting = seconds >= 2.8 && cycle >= 2.8 && cycle < 3.3;
    sim.controls.thrust = burn ? 1 : 0;
    sim.controls.fire = shooting;
    sim.controls.strafe = 0;
    sim.controls.turn = 0;
    sim.controls.retro = false;
    if (ship.firing.size > 0) kept.burned = true;
    if (ship.shotAgo.size > 0) kept.fired = true;
  },
  reached(sim) {
    const kept = state(sim);
    return kept.seeded && kept.changes > 0 && kept.burned && kept.fired;
  },
};
