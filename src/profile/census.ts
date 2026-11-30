/**
 * Counts what happens between pirates, defenders and traffic over a stretch of game time
 * with the camera far away: the numbers out-of-view dice have to match. With `--fuel` it also
 * meters what they burn, flown or as records: the numbers docs/fuel-plan.md was set from, and
 * counts running dry (fuel step 4.6): strandings, rescues (by a flown ship or a woken record),
 * calls that ended with fuel, seconds spent calling and fuel moved ship to ship.
 * Run with: npm run census -- [game minutes] [seed] [flown|records] [spot chances ×] [--drones=N] [--fuel] [--json]
 * With --json it prints one line of totals instead, for `npm run parity`.
 */
import { Sim, TICK, type Ship } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const minutes = Number(process.argv[2]) || 30;
const seed = Number(process.argv[3]) || 1;
const records = process.argv[4] === "records";
const spotScale = Number(process.argv[5]) || 1;
const drones = Number(process.argv.find((arg) => arg.startsWith("--drones="))?.slice("--drones=".length)) || 0;
/** Fuel changes how ships behave now, so a parity run has to leave it off. */
const fuel = process.argv.includes("--fuel");
const json = process.argv.includes("--json");
const sim = new Sim(seed, { ...DEFAULTS, trafficRecords: records, fighterRecords: records, recordSpotPirate: DEFAULTS.recordSpotPirate * spotScale, recordSpotDefender: DEFAULTS.recordSpotDefender * spotScale, chatter: false, fuel, testDrones: drones });
useShippedWorld(sim, 1, seed);
const park = () => {
  const out = Math.hypot(sim.field.x, sim.field.y) || 1;
  sim.ship.x = sim.ship.px = sim.field.x + (sim.field.x / out) * 40000;
  sim.ship.y = sim.ship.py = sim.field.y + (sim.field.y / out) * 40000;
  sim.ship.vx = sim.ship.vy = 0;
};
const count = new Map<string, number>();
const add = (key: string, n = 1) => count.set(key, (count.get(key) ?? 0) + n);
/**
 * What each kind of ship burned: how much, how far it went and how many trips it made by it.
 * The player is left out (the census parks the camera), and a drone is named by what flies it,
 * a test drone being a racer hull.
 */
const burns = new Map<string, { fuel: number; distance: number; trips: number }>();
/** Where each ship or hauler was last tick, and what its meters said, so each tick adds its share. */
const seen = new WeakMap<object, { x: number; y: number; fuel: number; trips: number }>();
function meter(thing: { x: number; y: number; burnTotal: number }, kind: string, trips: number): void {
  const each = burns.get(kind) ?? { fuel: 0, distance: 0, trips: 0 };
  burns.set(kind, each);
  const was = seen.get(thing);
  each.fuel += thing.burnTotal - (was?.fuel ?? 0);
  each.distance += was ? Math.hypot(thing.x - was.x, thing.y - was.y) : 0;
  each.trips += trips - (was?.trips ?? 0);
  seen.set(thing, { x: thing.x, y: thing.y, fuel: thing.burnTotal, trips });
}
/** Every ship there is but the player's, records included (`sim.ships` leaves those out), with its kind. */
const everyone = (): [Ship, string][] => [
  ...sim.drones.map((pilot): [Ship, string] => [pilot.ship, "drone"]),
  ...sim.traffic.map((pilot): [Ship, string] => [pilot.ship, pilot.ship.model]),
  ...sim.fighters.map((pilot): [Ship, string] => [pilot.ship, pilot.ship.faction ?? pilot.ship.model]),
];
// Why records wake: dice, a call for help, or a flown ship near enough to fight.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inner = sim as any;
const wakeFighter = inner.wakeFighter.bind(sim);
inner.wakeFighter = (pilot: { ship: { faction: string } }, spotted: unknown = null) => {
  const why = spotted ? "dice" : inner.answersDistress(pilot) ? "distress" : "a ship near";
  add(`${pilot.ship.faction} woken by ${why}`);
  wakeFighter(pilot, spotted);
};
// Running dry: who was calling and who was rescuing last tick, and which rescuers were records then.
const calling = new Set<Ship>();
const rescuing = new Set<object>();
const dry = { strandings: 0, "rescues by flown ships": 0, "rescues by woken records": 0, "calls ended with fuel": 0, "seconds calling": 0 };
const rescuers = () => [...sim.drones, ...sim.traffic, ...sim.laneHaulers];
const hulls = new Map<object, number>();
const started = performance.now();
for (let i = 0; i < Math.round((minutes * 60) / TICK); i++) {
  park();
  const before = new Map(sim.ships.map((ship) => [ship, { hull: ship.hull, wrecks: ship.wrecks, ore: sim.oreIn(ship) }]));
  const all = [...sim.traffic.map((p) => p.ship), ...sim.fighters.map((p) => p.ship)];
  for (const ship of all) hulls.set(ship, ship.wrecks);
  const tasks = new Map(sim.fighters.map((pilot) => [pilot, pilot.task]));
  // Each second: every fighter on its round in its field, with each ship there it would go after.
  if (Math.floor(sim.now) !== Math.floor(sim.now + TICK)) {
    for (const pilot of sim.fighters) {
      // Picking up loose ore counts: it looks round while it does, as a record does all along.
      if (pilot.record || pilot.fighting) continue;
      const field = pilot.patrolField(sim);
      const reach = field.radius + sim.tuning.visionRange;
      if (Math.hypot(pilot.ship.x - field.poi.x, pilot.ship.y - field.poi.y) > field.radius) continue;
      for (const other of sim.ships) {
        if (other === pilot.ship || Math.hypot(other.x - field.poi.x, other.y - field.poi.y) > reach) continue;
        if (pilot.goesAfter(sim, other)) add(`pair seconds ${pilot.ship.faction} on ${other.faction ?? "traffic"}`);
      }
    }
  }
  const asleep = new Set(rescuers().filter((pilot) => pilot.record));
  sim.step();
  if (fuel) {
    const ships = [...everyone().map(([ship]) => ship), ...sim.laneHaulers.map((pilot) => pilot.ship)];
    for (const ship of ships) {
      if (ship.fuelCall !== null) {
        if (!calling.has(ship)) dry.strandings++;
        calling.add(ship);
        dry["seconds calling"] += TICK;
      } else if (calling.delete(ship) && ship.fuel > 0) {
        dry["calls ended with fuel"]++;
      }
    }
    for (const pilot of rescuers()) {
      if (!pilot.rescuing) {
        rescuing.delete(pilot);
        continue;
      }
      if (rescuing.has(pilot)) continue;
      rescuing.add(pilot);
      dry[asleep.has(pilot) ? "rescues by woken records" : "rescues by flown ships"]++;
    }
  }
  // Fuel: every ship's own meter, lane haulers' included.
  for (const [ship, kind] of everyone()) meter(ship, kind, ship.trips);
  for (const pilot of sim.laneHaulers) meter(pilot.ship, "hauler", pilot.ship.trips);
  for (const pilot of sim.fighters) {
    if (pilot.task === "attacking" && tasks.get(pilot) !== "attacking" && tasks.get(pilot) !== "searching") add(`attacks begun by ${pilot.ship.faction}`);
  }
  add("fighter record ticks", sim.fighters.filter((pilot) => pilot.record).length);
  add("traffic record ticks", sim.traffic.filter((pilot) => pilot.record).length);
  add("fighter ticks", sim.fighters.length);
  add("traffic ticks", sim.traffic.length);
  for (const event of sim.events) if (event.type === "wreck") add("wrecks");
  sim.events.length = 0;
  for (const ship of all) {
    const kind = ship.faction === "pirate" ? "pirate" : ship.faction === "defender" ? "defender" : "traffic";
    const was = before.get(ship);
    if (ship.wrecks !== hulls.get(ship)) add(`${kind} wrecked`);
    if (was && ship.hull < was.hull && ship.wrecks === was.wrecks) add(`${kind} hits taken`);
  }
}
const lost = (sim as unknown as { bases: { lostTraffic: unknown[] }[] }).bases.reduce((sum, base) => sum + base.lostTraffic.length, 0);
const sold = sim.traffic.reduce((sum, p) => sum + p.ship.earned, 0) / sim.plainOrePrice();
const left = (faction: string | null) => sim.fighters.filter((p) => p.ship.faction === faction).length;
if (json) {
  const totals: Record<string, number> = Object.fromEntries(count);
  for (const [kind, each] of burns) Object.assign(totals, { [`burn ${kind}`]: Math.round(each.fuel), [`trips ${kind}`]: each.trips });
  if (fuel) Object.assign(totals, { ...dry, "seconds calling": Math.round(dry["seconds calling"]), "fuel given": Math.round(sim.fuelGiven) });
  Object.assign(totals, {
    "traffic left": sim.traffic.length,
    "pirates left": left("pirate"),
    "defenders left": left("defender"),
    "traffic sold": Math.round(sold),
    "pirate credits": Math.round(sim.pirateCredits),
    "pirate ore": sim.oreCount(sim.pirateOre),
    "base ore": sim.bases.reduce((sum, base) => sum + sim.oreCount(base.ore), 0),
    "seconds": Math.round((performance.now() - started) / 1000),
  });
  console.log(JSON.stringify(totals));
  process.exit(0);
}
console.log(`${minutes} min, seed ${seed}, ${records ? `records, spot ×${spotScale}` : "flown"}, ${((performance.now() - started) / 1000).toFixed(0)} s`);
console.log(`  traffic ${sim.traffic.length} (lost waiting ${lost}), pirates ${left("pirate")}, defenders ${left("defender")}`);
console.log(`  traffic sold ${sold.toFixed(0)} ore, pirate credits ${sim.pirateCredits.toFixed(0)}`);
console.log(`  fields ${sim.miningFields().map((f) => f.id).join(", ")}; bases ${sim.bases.map((b) => b.id).join(", ")}`);
if (fuel) console.log(`  fuel, ${records ? "records" : "flown"}${drones > 0 ? `, ${drones} drones` : ""}:`);
for (const [kind, each] of fuel ? [...burns].sort() : []) {
  const fuel = Math.round(each.fuel);
  const trip = each.trips > 0 ? (each.fuel / each.trips).toFixed(1) : "-";
  const hour = (each.fuel / (minutes / 60)).toFixed(1);
  const per = each.distance > 0 ? `${((each.fuel / each.distance) * 1000).toFixed(2)} per 1000 flown` : "not flown";
  console.log(`  ${kind}: ${fuel} all, ${trip} a trip, ${hour} an hour, ${per}, trips ${each.trips}`);
}
if (fuel) {
  const hours = minutes / 60;
  const each = (n: number) => `${n.toFixed(0)} (${(n / hours).toFixed(1)} an hour)`;
  console.log(`  running dry: ${Object.entries(dry).map(([key, n]) => `${key} ${each(n)}`).join(", ")}, fuel given ${each(sim.fuelGiven)}`);
}
for (const [key, value] of [...count].sort()) console.log(`  ${key}: ${value}`);
const where = (ship: { x: number; y: number }) => sim.miningFieldAt(ship.x, ship.y).id;
console.log(`  fighters: ${sim.fighters.map((p) => `${p.ship.faction}@${where(p.ship)} ${p.task}`).join("; ")}`);
