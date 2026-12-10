/**
 * Q-107 (S-116): why ships run dry with fuel on. Loads the warmed start (src/start.json) as a new
 * game does, switches fuel on, leaves the player parked where it starts, and follows every ship
 * but the player's. For each one that runs out of fuel away from a dock it logs what it had at its
 * last stop (fuel, credits, the station's stock), what it burned since by what it was doing, when it
 * first counted itself low and what it thought the trip home would cost then, and how far from
 * home it ran dry. At the end it sorts them by cause.
 *
 *   npx vite-node src/profile/dryships.ts [minutes=15] [seed=1] [--settle=N] [--cold] [--quiet]
 *
 * `--settle=N` runs N game minutes with fuel on before counting, so trips under way at the switch
 * have landed first. Slow (a minute or more of wall time per 5 game minutes): run it in the background.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { shippedWorld } from "../designer/shipped";
import { stringifyWorld } from "../designer/world";
import { DronePilot } from "../pilot";
import { layoutKey, loadStart, type StartFile } from "../save";
import { Sim, TICK, type Ship } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const args = process.argv.slice(2);
const flag = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1];
const plain = args.filter((arg) => !arg.startsWith("--"));
const minutes = Number(plain[0]) || 15;
const seed = Number(plain[1]) || 1;
const settle = Number(flag("settle")) || 0;
const quiet = args.includes("--quiet");
/** A fresh world with fuel on from its first second, instead of the warmed start. */
const cold = args.includes("--cold");

const sim = new Sim(seed, { ...DEFAULTS, chatter: false, fuel: cold });
useShippedWorld(sim, 1, seed);
if (!cold) {
  const start = JSON.parse(readFileSync(fileURLToPath(new URL("../start.json", import.meta.url)), "utf8")) as StartFile;
  if (!loadStart(sim, start, layoutKey(stringifyWorld(shippedWorld())))) throw new Error("src/start.json doesn't match the shipped world: run npm run world");
  sim.startPlayer();
  sim.tuning.fuel = true;
}
const fuel = "fuel" as Parameters<Sim["stockOf"]>[1];

type Watch = {
  pilot: DronePilot;
  /** Fuel when counting began. */
  fuelAtStart: number;
  docked: boolean;
  stop: { at: number; base: string; fuel: number; credits: number; stock: number; full: number } | null;
  burnByTask: Map<string, number>;
  burnTotal: number;
  flown: number;
  last: { x: number; y: number };
  low: { at: number; fuel: number; need: number; home: number; task: string } | null;
  dryAt: number | null;
};
const watches = new Map<Ship, Watch>();
const watch = (pilot: DronePilot): Watch => {
  let each = watches.get(pilot.ship);
  if (!each) {
    each = { pilot, fuelAtStart: pilot.ship.fuel, docked: false, stop: null, burnByTask: new Map(), burnTotal: pilot.ship.burnTotal, flown: 0, last: { x: pilot.ship.x, y: pilot.ship.y }, low: null, dryAt: null };
    watches.set(pilot.ship, each);
  }
  return each;
};
const ticks = (min: number) => Math.round((min * 60) / TICK);
for (let i = 0; i < ticks(settle); i++) {
  sim.step();
  sim.events.length = 0;
}
const began = sim.now;
const pilots = () => [...sim.traffic, ...sim.drones].filter((pilot): pilot is DronePilot => pilot instanceof DronePilot);
for (const pilot of pilots()) watch(pilot);

// Each ship's trip from its station to its own field, as its route planner has it now: a trip far
// longer than the straight line is a route that chases its target round an orbit (found by Q-107).
console.log("Own-field trips, as planned now:");
for (const pilot of pilots()) {
  const { ship } = pilot;
  const home = sim.homeBaseOf(ship);
  const field = sim.ownField(ship);
  const { route, world } = pilot.plan(sim, (t) => sim.poiAt(home.body, t), (t) => sim.poiAt(field.poi, t));
  const path = world.path.reduce((sum, point, i, all) => sum + (i > 0 ? Math.hypot(point.x - all[i - 1].x, point.y - all[i - 1].y) : 0), 0);
  const straight = Math.hypot(home.body.x - field.poi.x, home.body.y - field.poi.y);
  console.log(`  ${ship.model} from ${sim.baseName(home.id)} to ${field.id}: ${Math.round(straight)} straight, ${Math.round(route.arrive - route.depart)} s, path ${Math.round(path)}, burns ${((path / 1000) * sim.fuelPerLength(ship)).toFixed(1)} of ${sim.fuelMax(ship)}`);
}

type Dry = Watch & { ship: Ship; home: number; kind: string; credits: number; record: boolean };
const dries: Dry[] = [];
for (let i = 0; i < ticks(minutes); i++) {
  sim.step();
  sim.events.length = 0;
  for (const pilot of pilots()) {
    const { ship } = pilot;
    const each = watch(pilot);
    const spent = ship.burnTotal - each.burnTotal;
    each.burnTotal = ship.burnTotal;
    each.flown += Math.hypot(ship.x - each.last.x, ship.y - each.last.y);
    each.last = { x: ship.x, y: ship.y };
    const fleeing = (pilot as unknown as { fleeing: boolean }).fleeing;
    const task = `${pilot.record ? "rec " : ""}${pilot.task}${fleeing ? " fleeing" : ""}`;
    if (spent > 0) each.burnByTask.set(task, (each.burnByTask.get(task) ?? 0) + spent);
    const base = sim.stopAt(ship);
    if (base) {
      each.docked = true;
      each.stop = { at: sim.now, base: sim.baseName(base.id), fuel: ship.fuel, credits: Math.floor(ship.credits), stock: sim.stockOf(base, fuel), full: sim.fuelMax(ship) };
      each.burnByTask.clear();
      each.flown = 0;
      each.low = null;
      each.dryAt = null;
      continue;
    }
    if (each.low === null && pilot.fuelLow(sim)) {
      each.low = { at: sim.now, fuel: ship.fuel, need: pilot.homeNeed(sim), home: Math.hypot(sim.homeOf(ship).x - ship.x, sim.homeOf(ship).y - ship.y), task };
    }
    if (ship.fuel <= 0 && each.dryAt === null && sim.fuelMax(ship) > 0) {
      each.dryAt = sim.now;
      const home = sim.homeOf(ship);
      dries.push({ ...each, burnByTask: new Map(each.burnByTask), ship, home: Math.hypot(home.x - ship.x, home.y - ship.y), kind: ship.model, credits: Math.floor(ship.credits), record: !!pilot.record });
    }
  }
}

/** The main cause, checked in this order. */
function cause(dry: Dry): string {
  if (!dry.docked) return "under way at the switch (never docked)";
  const fleeBurn = [...dry.burnByTask].filter(([task]) => task.includes("fleeing")).reduce((sum, [, n]) => sum + n, 0);
  const total = [...dry.burnByTask.values()].reduce((a, b) => a + b, 0);
  if (dry.stop && dry.stop.fuel < dry.stop.full * 0.5) return dry.stop.stock < 1 ? "left a dry station short" : "left short (couldn't pay?)";
  if (total > 0 && fleeBurn / total > 0.4) return "fleeing";
  if (!dry.low) return "never counted itself low";
  return "counted low, still ran dry";
}

const r = (n: number) => Math.round(n * 10) / 10;
console.log(`${cold ? "Cold start" : "Warmed start"}, seed ${seed}, fuel on${settle ? `, ${settle} min settled first` : ""}, ${minutes} game min counted from ${Math.round(began / 60)} min: ${dries.length} ran dry of ${watches.size} watched`);
const byCause = new Map<string, Dry[]>();
for (const dry of dries) byCause.set(cause(dry), [...(byCause.get(cause(dry)) ?? []), dry]);
for (const [why, list] of [...byCause].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`\n${why}: ${list.length}`);
  if (quiet) continue;
  for (const dry of list) {
    const burns = [...dry.burnByTask].sort((a, b) => b[1] - a[1]).map(([task, n]) => `${task} ${r(n)}`).join(", ");
    const stop = dry.stop ? `last stop ${dry.stop.base} ${Math.round(dry.dryAt! - dry.stop.at)}s before: fuel ${r(dry.stop.fuel)}/${dry.stop.full}, cr ${dry.stop.credits}, stock ${r(dry.stop.stock)}` : `no stop; fuel at start ${r(dry.fuelAtStart)}`;
    const low = dry.low ? `low at +${Math.round(dry.low.at - (dry.stop?.at ?? began))}s (${dry.low.task}): fuel ${r(dry.low.fuel)}, wanted ${r(dry.low.need)}, home ${Math.round(dry.low.home)} away` : "never low";
    console.log(`  ${dry.kind}${dry.record ? " (record)" : ""} at ${Math.round(dry.dryAt! - began)}s, ${Math.round(dry.home)} from home, flew ${Math.round(dry.flown)} since stop, cr ${dry.credits} | ${stop} | ${low} | burned: ${burns}`);
  }
}
