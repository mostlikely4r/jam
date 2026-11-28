/**
 * Fuel step 3's no-player run (`docs/fuel-plan.md`): the shipped world with fuel on, the player
 * parked at the home Station, and per station every few game minutes its fuel stock, the
 * miners moved in and out, and the traffic it's home to. A station emptied of traffic is
 * measured, never a failure.
 *
 *   npx vite-node src/profile/fuelstock.ts [minutes=60] [every=5]
 */
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const [minutes = 60, every = 5] = process.argv.slice(2).map(Number);
const sim = new Sim(2, { ...DEFAULTS, fuel: true });
useShippedWorld(sim);
const fuel = "fuel" as Parameters<Sim["stockOf"]>[1];
const line = () => {
  const cells = sim.bases.map((base) => {
    const home = sim.traffic.filter((pilot) => pilot.ship.home === base.id).length;
    return `${sim.baseName(base.id)} ${Math.floor(sim.stockOf(base, fuel))}/${sim.fuelTarget(base)} traffic ${home} moved +${base.moved.in}/-${base.moved.out}`;
  });
  console.log(`${String(Math.round(sim.now / 60)).padStart(4)} min  ${cells.join("  |  ")}`);
};
line();
const ticks = Math.round((every * 60) / TICK);
for (let done = 0; done < minutes; done += every) {
  for (let i = 0; i < ticks; i++) {
    sim.step();
    sim.events.length = 0;
  }
  line();
}
