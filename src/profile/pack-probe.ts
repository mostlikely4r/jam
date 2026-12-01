/**
 * Cargo bays step 3's parity probe (`docs/cargo-bays-plan.md`): the same small home world twice,
 * one test drone mining its field, once with the camera on it the whole time (it scoops loose
 * blocks and stops to pack) and once with no view (it places what it scoops at once). What each
 * carries home should agree within 10%: a ship in view packs as well as auto-place, just later.
 * Each seed's two runs share the seed, so they start alike and part only where packing does.
 * Logs ore delivered, loads, ore per load and, in view, time spent packing. Write the result
 * into `docs/parity-log.md`.
 *
 *   npx vite-node src/profile/pack-probe.ts [minutes=30] [seeds=4]
 */
import { homeSim } from "../home";
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";

const [minutes = 30, seeds = 4] = process.argv.slice(2).map(Number);

const WORLD = { ...DEFAULTS, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, testDrones: 1, chatter: false };

interface Run {
  delivered: number;
  loads: number;
  packing: number;
  lost: number;
}

/** One run: an hour's worth of the drone's work, watched or not. */
function run(seed: number, watched: boolean): Run {
  const sim: Sim = homeSim(seed, { ...WORLD });
  const pilot = sim.drones[0];
  const out: Run = { delivered: 0, loads: 0, packing: 0, lost: 0 };
  let carried = 0;
  const ticks = Math.round((minutes * 60) / TICK);
  for (let i = 0; i < ticks; i++) {
    const ship = pilot.ship;
    if (watched) sim.setView({ x: ship.x, y: ship.y, reach: 1500 });
    sim.step();
    sim.events.length = 0;
    if (ship.packing !== undefined) out.packing += TICK;
    const now = sim.oreIn(ship);
    // Ore leaving the bay at a dock is delivered; a load is a dock where some went.
    if (now < carried && (sim.isDocked(ship) || sim.isHome(ship))) {
      if (now === 0) out.loads++;
      out.delivered += carried - now;
    } else if (now < carried) out.lost += carried - now;
    carried = now;
  }
  return out;
}

console.log(`Pack probe: ${minutes} game minutes, seeds 1..${seeds}, one test drone on the home field`);
let flown = 0;
let blind = 0;
for (let seed = 1; seed <= seeds; seed++) {
  const inView = run(seed, true);
  const outOfView = run(seed, false);
  flown += inView.delivered;
  blind += outOfView.delivered;
  const per = (each: Run) => (each.loads > 0 ? (each.delivered / each.loads).toFixed(1) : "-");
  console.log(
    `seed ${seed}: in view ${inView.delivered} ore in ${inView.loads} loads (${per(inView)} a load, ${Math.round(inView.packing)} s packing, ${inView.lost} lost); ` +
      `out of view ${outOfView.delivered} ore in ${outOfView.loads} loads (${per(outOfView)} a load, ${outOfView.lost} lost)`,
  );
}
const gap = blind > 0 ? (flown - blind) / blind : 0;
console.log(`all seeds: in view ${flown}, out of view ${blind}, in view carries ${Math.abs(gap * 100).toFixed(1)}% ${gap >= 0 ? "more" : "less"}: ${Math.abs(gap) <= 0.1 ? "within 10%" : "CHECK: over 10%"}`);
