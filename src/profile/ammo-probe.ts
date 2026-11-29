/**
 * Ammo step 1's measurement (`docs/ammo-plan.md`): what a trip fires. The shipped world with fuel
 * on runs for an hour of game time. Per flown traffic trip (from leaving a dock to docking with
 * ore again) it logs the Gun 1 shots fired, the ore delivered, the fuel burned, and why the trip
 * ended: a full bay, low fuel, low hull, or something else. From the medians, `ammoRounds` in
 * `src/tuning.ts`. The plan asked for the bot as a stand-in for rough play too, but the bot may
 * only be imported from src/main.ts, and it flies the floater, whose Gun 2 consumes nothing: the
 * player's side is worked out from the racer's bay instead (`docs/parity-log.md`).
 *
 * Records out of view fire no shots, so only flown trips count. Since the gun box
 * (`docs/gun-box-plan.md`, step 6) it runs the world with ammo on: both guns fire from their own
 * box and reload from the bay, every gun's shots count, and a trip can end out of ammo. With
 * --free it measures the world before ammo, as step 1 did: no gun consumes anything.
 *
 *   npx vite-node src/profile/ammo-probe.ts [minutes=60] [seed=2] [--free]
 */
import { Sim, TICK, type Ship } from "../sim";
import { partOf } from "../parts";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const free = process.argv.includes("--free");
const [minutes = 60, seed = 2] = process.argv.slice(2).filter((arg) => !arg.startsWith("--")).map(Number);

// With --free, the world before ammo: no gun consumes, so no ship carries boxes and every gun fires freely.
if (free) for (const id of ["gun1", "gun2"]) delete partOf(id as Parameters<typeof partOf>[0]).consumes;

interface Trip {
  who: string;
  shots: number;
  ore: number;
  fuel: number;
  why: string;
}

/** Counts the shots each ship fires, by wrapping the sim's one gun shot. */
function countShots(sim: Sim): Map<Ship, number> {
  const shots = new Map<Ship, number>();
  const inner = sim as unknown as { fireGun: (ship: Ship, mount: { id: string }) => number };
  const fire = inner.fireGun.bind(sim);
  inner.fireGun = (ship, mount) => {
    const module = ship.fit[mount.id as keyof Ship["fit"]];
    if (module && partOf(module.part).kind === "gun") shots.set(ship, (shots.get(ship) ?? 0) + 1);
    return fire(ship, mount);
  };
  return shots;
}

/** Watches one ship trip by trip: what it fired, sold and burned since it last left a dock. */
class Watch {
  private out = false;
  private shotsAt = 0;
  private fuelAt = 0;
  private trips0 = 0;
  private why = "";
  constructor(
    readonly who: string,
    readonly ship: Ship,
  ) {}

  step(sim: Sim, shots: Map<Ship, number>, trips: Trip[], why: () => string): void {
    const { ship } = this;
    const docked = sim.isDocked(ship) || sim.isHome(ship);
    if (!docked && !this.out) {
      this.out = true;
      this.shotsAt = shots.get(ship) ?? 0;
      this.fuelAt = ship.burnTotal;
      this.why = "";
      this.trips0 = sim.oreIn(ship);
    }
    if (this.out && !docked && !this.why) this.why = why();
    if (this.out && docked) {
      this.out = false;
      const fired = (shots.get(ship) ?? 0) - this.shotsAt;
      const ore = sim.oreIn(ship) - this.trips0;
      if (fired > 0 || ore > 0) trips.push({ who: this.who, shots: fired, ore, fuel: Math.max(0, ship.burnTotal - this.fuelAt), why: this.why || "other" });
    }
  }
}

const median = (values: number[]) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function report(title: string, trips: Trip[], sim: Sim, fullTank: number): void {
  console.log(`\n## ${title}: ${trips.length} trips`);
  const byWhy = new Map<string, number>();
  for (const trip of trips) byWhy.set(trip.why, (byWhy.get(trip.why) ?? 0) + 1);
  console.log("ended by", [...byWhy].map(([why, n]) => `${why} ${n}`).join(", "));
  const full = trips.filter((trip) => trip.why === "full");
  const shots = median(trips.map((trip) => trip.shots));
  const fullShots = median(full.map((trip) => trip.shots));
  const ore = median(trips.map((trip) => trip.ore));
  const fuel = median(trips.map((trip) => trip.fuel));
  const perOre = median(trips.filter((trip) => trip.ore > 0).map((trip) => trip.shots / trip.ore));
  const perFuel = median(trips.filter((trip) => trip.fuel > 0).map((trip) => trip.shots / trip.fuel));
  console.log(`median shots ${shots}, on a full-bay trip ${fullShots}; ore ${ore}; fuel ${fuel.toFixed(1)}; shots per ore ${perOre.toFixed(1)}; shots per fuel ${perFuel.toFixed(1)}`);
  console.log(`a full tank (${fullTank}) of mining fires about ${Math.round(perFuel * fullTank)} shots`);
  // The plan's two bounds for rounds per box, with 3 boxes aboard.
  const loads = (fullShots || shots) * 1.5;
  console.log(`3 boxes for 1.5 full loads: ${Math.round(loads / 3)} rounds a box; below a full tank's worth: under ${Math.round((perFuel * fullTank) / 3)} a box`);
  void sim;
}

// Traffic: the shipped world, the player parked at the home Station, its miners flown.
{
  const sim = new Sim(seed, { ...DEFAULTS, fuel: true, chatter: false });
  useShippedWorld(sim, 1, seed);
  const shots = countShots(sim);
  const trips: Trip[] = [];
  const watches = new Map<Ship, Watch>();
  const ticks = Math.round((minutes * 60) / TICK);
  let fullTank = 0;
  for (let i = 0; i < ticks; i++) {
    sim.step();
    sim.events.length = 0;
    for (const pilot of sim.traffic) {
      if (pilot.record) continue;
      let watch = watches.get(pilot.ship);
      if (!watch) watches.set(pilot.ship, (watch = new Watch(pilot.ship.model, pilot.ship)));
      fullTank = Math.max(fullTank, sim.fuelMax(pilot.ship));
      const ship = pilot.ship;
      watch.step(sim, shots, trips, () => {
        if (!pilot.isHauling) return "";
        if (sim.outOfAmmo(ship)) return "ammo";
        if (pilot.fuelLow(sim)) return "fuel";
        if (sim.oreIn(ship) >= sim.deliveryLoad(ship)) return "full";
        if (ship.hull < 0.5 * 10 || sim.crippled(ship)) return "hull";
        return "other";
      });
    }
  }
  report(`Traffic, flown, ${minutes} game minutes, seed ${seed}${free ? ", no ammo" : ", gun boxes"}`, trips, sim, fullTank);
}
