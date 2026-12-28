/**
 * Station arm (`docs/station-arm-plan.md`, slice 1): a station short of steel and iron puts a long arm
 * together beside it. The Racer brings the first block, the rest go in, the arm slides over, a hauler
 * takes the berth at its head, and the Racer rides in by the new mouth. Everything quicker than in a game.
 */
import { homeSim, type Home } from "../../home";
import type { PartId } from "../../parts";
import { berthsOf, onBody, type Sim } from "../../sim";
import { frameGrowth } from "../../stationSize";
import { DEFAULTS, type Tuning } from "../../tuning";
import { QUIET, sceneState, type Scene } from "../scene";

const SEED = 154;
const ARM = "stationArm";
const FAR = "far";
const id = (name: string) => name as PartId;
/** When the Racer has its block, how long it carries it, and when and how fast the rest go in. */
const GRAB_AT = 2;
const CARRY = 4;
const REST_AT = 7.5;
const REST_EVERY = 0.8;
/** Where the Racer waits beside the new mouth, and how long after the swap it goes in. */
const WAITS = { x: -330, y: -440 };
const IN_AFTER = 4;
/** Where the hauler comes from as the arm stands. */
const HAULER_FROM = { x: 40, y: -860 };

interface Kept {
  started: boolean;
  grabbed: boolean;
  added: number;
  /** When the arm was on. */
  stood: number | null;
  berthed: boolean;
}

const state = sceneState<Kept>(() => ({ started: false, grabbed: false, added: 0, stood: null, berthed: false }));
const smooth = (share: number): number => {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
};
const spot = (local: { x: number; y: number }) => (sim: Sim) => onBody(sim.bases[0].body, local);

export const stationArm: Scene = {
  id: "station-arm",
  title: "A station grows a long arm from blocks",
  seconds: 36,
  captions: [
    { from: 0, text: "This station has been short of steel, with no iron. So it starts on a long arm." },
    { from: GRAB_AT, text: "It is put together beside the station, a block at a time. You can tow one in." },
    { from: REST_AT, text: "Tow ships bring the others: twelve in all." },
    { from: 15.8, text: "The last one is in. With everyone out of the dock, the arm slides over." },
    { from: 21, text: "The way in and the hauler's berth are out at its end now." },
    { from: 25.5, text: "Auto takes you in just as fast as before." },
    { from: 32, text: "Does it still feel like your station?" },
  ],
  pointers: [
    { from: 3, until: GRAB_AT + CARRY, label: "your block", at: (sim) => sim.ship.tow },
    { from: REST_AT, until: 16, label: "put together here", at: spot({ x: frameGrowth(ARM)!.shift, y: -340 }) },
    { from: 21.5, until: 25, label: "the new berth", at: (sim) => berthsOf(sim.bases[0].body).map((berth) => onBody(sim.bases[0].body, berth))[0] ?? null },
    { from: 25, until: 28, label: "the new mouth", at: spot({ x: -120, y: -480 }) },
  ],
  variants: [{ label: "", tuning: { litLook: true } }],
  make(tuning) {
    const settings = {
      ...DEFAULTS,
      ...QUIET,
      floaterStart: false,
      zoom: 0.45,
      haulers: true,
      orbitPeriod: 0,
      fieldOrbitPeriod: 0,
      stationRotationPeriod: 0,
      stationInterior: true,
      stationIntake: true,
      rockCount: 0,
      rockInflow: 0,
      rockDrift: 0,
      armSlideSeconds: 5,
      ...tuning,
    };
    const sim = homeSim(SEED, settings as Tuning & Partial<Home>);
    const spec = { ...sim.bases[0].spec, growsTo: ARM };
    // A second station across the field gives the hauler a lane to run.
    const orbit = spec.orbits[0];
    const far = { ...spec, id: FAR, name: "Far station", growsTo: undefined, orbits: [{ ...orbit, phase: orbit.phase + Math.PI }] };
    sim.applyLayout(undefined, [spec, far]);
    sim.setLanes([{ id: "stationArmLane", stops: [spec.id, FAR], haulers: 1 }]);
    const base = sim.bases[0];
    base.account.credits = 5000;
    base.ore.clear();
    base.stock.set(id("steel"), 40);
    base.stock.set(id("carbonFibre"), 200);
    return sim;
  },
  act(sim, seconds) {
    const kept = state(sim);
    const { ship } = sim;
    const base = sim.bases[0];
    const hauler = sim.laneHaulers[0];
    const pad = sim.blockSpot(base);
    const hold = (at: { x: number; y: number }, angle = -Math.PI / 2) => Object.assign(ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0, angle });
    if (!kept.started) {
      kept.started = true;
      sim.devStartArm();
      sim.devSet(ship, "clamp", true);
      ship.credits = 5000;
    }
    // The hauler is away until the arm stands.
    if (hauler && kept.stood === null) {
      const from = onBody(base.body, HAULER_FROM);
      hauler.record = null;
      Object.assign(hauler.ship, { x: from.x, y: from.y, px: from.x, py: from.y, vx: 0, vy: 0, spin: 0, dock: null, angle: Math.PI / 2 });
    }
    if (kept.stood === null && base.body.frame === ARM) kept.stood = seconds;
    if (hauler?.ship.dock?.kind === "berth" && hauler.ship.dock.stage === "clamped" && kept.stood !== null) kept.berthed = true;
    const site = base.growingTo;
    if (seconds < GRAB_AT) hold(pad);
    else if (site && seconds < GRAB_AT + CARRY + 0.2) {
      if (!kept.grabbed) {
        kept.grabbed = true;
        sim.claimBlockJob(ship, base);
        sim.grabPadBlock(ship);
      }
      const to = sim.siteSpot(site);
      const share = smooth((seconds - GRAB_AT) / CARRY);
      hold({ x: pad.x + (to.x - pad.x) * share, y: pad.y + (to.y - pad.y) * share });
    } else {
      if (ship.tow) sim.releaseTow(ship);
      if (site && kept.added < 11 && seconds >= REST_AT + kept.added * REST_EVERY) {
        kept.added++;
        sim.devAddArmBlock();
      }
      const wait = onBody(base.body, WAITS);
      if (kept.stood === null || seconds < kept.stood + IN_AFTER) hold(wait, 0);
      else if (ship.dock === null || ship.dock.stage === "claimed") {
        const mouth = sim.interiorOf(base.body)?.approach;
        if (mouth) hold(onBody(base.body, mouth), 0);
      }
      if (sim.dockAsking(ship)) sim.chooseDocking("auto");
    }
  },
  reached(sim) {
    const { dock } = sim.ship;
    return state(sim).berthed && sim.bases[0].body.frame === ARM && dock?.stage === "clamped";
  },
};
