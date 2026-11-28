/**
 * Fuel step 3, P-12 replayed: the shipped world with fuel on, the home Station dropped to 5% by
 * the dev tool, and its miners watched for 15 game minutes: their fuel, task, line and any move,
 * with the distance and burn from home to every other station.
 *
 *   npx vite-node src/profile/fuelshort.ts
 */
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const sim = new Sim(2, { ...DEFAULTS, fuel: true });
useShippedWorld(sim);
sim.step();
const home = sim.bases[0];
const fuel = "fuel" as Parameters<Sim["stockOf"]>[1];
console.log("bases", sim.bases.map((b) => `${sim.baseName(b.id)} d=${Math.round(Math.hypot(b.body.x - home.body.x, b.body.y - home.body.y))}`).join(" | "));
const mine = sim.traffic.filter((p) => p.ship.home === home.id);
for (const p of mine) {
  const per = sim.fuelPerLength(p.ship);
  console.log(p.ship.model, "tank", sim.fuelMax(p.ship), "per1000", per.toFixed(3), "record", !!p.record,
    sim.bases.slice(1).map((b) => { const d = sim.dockPoint(false, b.body); return `${sim.baseName(b.id)} burn ${p.burnTo(sim, d.x, d.y).toFixed(1)}`; }).join(", "));
}
sim.devFuelStock(0.05);
for (let t = 0; t < 900; t++) {
  for (let i = 0; i < Math.round(1 / TICK); i++) { sim.step(); }
  for (const e of sim.events) if (e.type === "chatter" && /moving|hold out|safe flight/.test(e.text)) console.log(Math.round(sim.now), e.name, e.text);
  sim.events.length = 0;
  if (t % 60 === 0) console.log(Math.round(sim.now), "stock", sim.stockOf(home, fuel).toFixed(1), mine.map((p) => `${p.ship.model} home=${sim.baseName(p.ship.home!)} fuel=${p.ship.fuel.toFixed(1)} ${p.task} docked=${sim.isDocked(p.ship)} rec=${!!p.record} line=${p.fuelLine?.toFixed(2)} chk=${p.fuelChecked} cr=${Math.floor(p.ship.credits)}`).join(" || "));
}
