/**
 * The mining lab's run (`docs/mining-lab-plan.md`, step 1): one ship with one fit, started empty
 * among the same rocks, flown by the standard traffic AI until its hold is full or something stops
 * it. A measurement beside the play, not a test of what a fit is worth: it says how the AI gets on
 * with a ship and its guns, minutes to a full hold, ore a minute, rounds and fuel per ore.
 *
 * The world is `homeSim`'s one field and its station, with no other traffic, no pirates and no
 * defenders, so the one ship is alone with the rocks. The station stays because the pilot reckons
 * its fuel by a home; the run ends long before it gets there. Functions only: `lab-run.ts` flies the
 * table and `lab.test.ts` checks the rules.
 */
import { homeSim, FIRST_BASE } from "../home";
import { mountsHolding } from "../fitting";
import type { DronePilot } from "../pilot";
import type { PartId, ShipModel } from "../parts";
import { Sim, TICK, type Ship } from "../sim";
import { DEFAULTS, type Tuning } from "../tuning";

/** 30 game minutes: past a full hold for any fit that can fill one, short of an hour's wait. */
export const LIMIT_MINUTES = 30;

/** How close the ship's home field is watched: in view it scoops loose blocks and stops to pack. */
const REACH = 1500;

/** Near enough a rock that the ship starts beside one rather than inside it. */
const CLEAR_OF_ROCK = 200;

/** Far enough from the player's parked ship that traffic ore rules (`trafficOreGap`) never bite. */
const CLEAR_OF_PLAYER = 2000;

/** The lab's world: the home field and its station, no ships but the one the lab adds, fuel on. */
export const LAB_WORLD: Tuning = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  testDrones: 0,
  pirates: 0,
  defenders: 0,
  chatter: false,
  // Flown, never a record out of view: the camera is on it the whole run.
  trafficRecords: false,
  // Off in DEFAULTS: a run without fuel could never end out of it.
  fuel: true,
};

/** What a fit is: a hull, the parts to put on it, in order. */
export interface Fit {
  /** Its row in the table. */
  name: string;
  model: ShipModel;
  /** Fitted in this order; a turret comes before the gun that sits in it. */
  parts: PartId[];
  /**
   * A gun to fill every gun mount with, not just the best one: a turret brings its own gun mount, so
   * a hull with four turrets needs four calls to have a gun in each.
   */
  everyGun?: PartId;
}

/** How a run ended. */
export type End = "full" | "wrecked" | "out of ammo" | "low fuel" | "went home" | "time";

/** One run's numbers. */
export interface LabRun {
  fit: string;
  model: ShipModel;
  seed: number;
  end: End;
  seconds: number;
  /** Ore aboard when it ended. */
  ore: number;
  /** Ore to a full hold, as the pilot judges it at the start. */
  hold: number;
  rounds: number;
  /** Fuel burned by the thrusters, in the tuning's own units. */
  fuel: number;
}

/** A run, or the parts the hull had no mount for. */
export type Outcome = { fitted: true; run: LabRun } | { fitted: false; missing: PartId[] };

/** A ship ready to be flown: its sim, its pilot and how to read its shots. */
export interface Prepared {
  sim: Sim;
  pilot: DronePilot;
  ship: Ship;
  hold: number;
  /** Rounds it has fired so far. */
  rounds: () => number;
}

/**
 * A spot in the field for the ship to start at: the same one for every fit of a seed, at rest, clear
 * of the rocks and far enough from the player's parked ship. A fixed search out from the field's
 * middle, so two runs of one seed find it in the same place.
 */
export function startSpot(sim: Sim): { x: number; y: number } {
  const { field } = sim;
  const clear = (x: number, y: number) =>
    Math.hypot(x - sim.ship.x, y - sim.ship.y) >= CLEAR_OF_PLAYER &&
    sim.rocks.every((rock) => Math.hypot(rock.x - x, rock.y - y) > rock.radius + CLEAR_OF_ROCK);
  for (let ring = 0; ring < 60; ring++) {
    const count = ring === 0 ? 1 : ring * 8;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = field.x + Math.cos(angle) * ring * 100;
      const y = field.y + Math.sin(angle) * ring * 100;
      if (clear(x, y)) return { x, y };
    }
  }
  // Nothing clear: the middle will do, and the run says so by its numbers.
  return { x: field.x, y: field.y };
}

/**
 * The ship with its fit on, in a fresh world, ready to fly. Null-ish when the hull has no mount for
 * a part the fit asks for: a racer has no turret mount, for one.
 */
export function prepare(fit: Fit, seed: number): { prepared: Prepared } | { missing: PartId[] } {
  const sim = homeSim(seed, { ...LAB_WORLD });
  const at = startSpot(sim);
  // The sim's own way of making a traffic ship: its hull's default parts, full tanks and boxes, and
  // the traffic role. `devChangeHull` would carry a hull's parts over instead.
  // SAFETY: `addTraffic` is private, and the lab is a profile script beside the other probes: this
  // is the sim instance itself, only narrowed to the one method to call it.
  const inner = sim as unknown as {
    addTraffic: (x: number, y: number, model: ShipModel, home: string | null) => DronePilot;
  };
  const pilot = inner.addTraffic.call(sim, at.x, at.y, fit.model, FIRST_BASE);
  const { ship } = pilot;
  for (const id of fit.parts) sim.devSet(ship, id, true);
  if (fit.everyGun) {
    // One call puts a gun where the hull's best gun mount is, the next swaps onto the next turret.
    for (let i = 0; i < 16; i++) {
      const before = mountsHolding(ship, fit.everyGun).length;
      sim.devSet(ship, fit.everyGun, true);
      if (mountsHolding(ship, fit.everyGun).length === before) break;
    }
  }
  const asked = [...fit.parts, ...(fit.everyGun ? [fit.everyGun] : [])];
  const missing = asked.filter((id) => mountsHolding(ship, id).length === 0);
  if (missing.length > 0) return { missing };
  sim.devAmmo(ship);
  // Every shot the ship fires, its own mounts only: nothing else in this world has a gun.
  let rounds = 0;
  // SAFETY: `fireGun` is private and called on the instance by the sim's own firing rules (`this.fireGun`),
  // so replacing it here catches every shot; the signature is the one it has.
  const guns = sim as unknown as { fireGun: (each: Ship, mount: { id: string }) => number };
  const fire = guns.fireGun.bind(sim);
  guns.fireGun = (each, mount) => {
    const module = each.fit[mount.id as keyof Ship["fit"]];
    if (each === ship && module) rounds++;
    return fire(each, mount);
  };
  return { prepared: { sim, pilot, ship, hold: sim.deliveryLoad(ship), rounds: () => rounds } };
}

/** Why a run stopped, in the plan's order: a full ship goes home too, so full comes first. */
function endOf(sim: Sim, pilot: DronePilot, ticks: number, most: number): End | null {
  const { ship } = pilot;
  if (sim.oreIn(ship) >= sim.deliveryLoad(ship)) return "full";
  if (ship.wrecks > 0) return "wrecked";
  if (sim.outOfAmmo(ship) && pilot.isHauling) return "out of ammo";
  if (pilot.fuelLow(sim) && pilot.isHauling) return "low fuel";
  if (pilot.isHauling) return "went home";
  if (ticks >= most) return "time";
  return null;
}

/** One fit, one seed: flown from empty until its hold is full or it stops, `minutes` at most. */
export function labRun(fit: Fit, seed: number, minutes = LIMIT_MINUTES): Outcome {
  const made = prepare(fit, seed);
  if ("missing" in made) return { fitted: false, missing: made.missing };
  const { sim, pilot, ship, hold, rounds } = made.prepared;
  const most = Math.round((minutes * 60) / TICK);
  let ticks = 0;
  let end: End = "time";
  for (;;) {
    sim.setView({ x: ship.x, y: ship.y, reach: REACH });
    sim.step();
    sim.events.length = 0;
    ticks++;
    const stopped = endOf(sim, pilot, ticks, most);
    if (stopped) {
      end = stopped;
      break;
    }
  }
  return {
    fitted: true,
    run: { fit: fit.name, model: fit.model, seed, end, seconds: ticks * TICK, ore: sim.oreIn(ship), hold, rounds: rounds(), fuel: ship.burnTotal },
  };
}
