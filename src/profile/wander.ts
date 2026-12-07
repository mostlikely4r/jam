/**
 * Where traffic wanders (`docs/laser-plan.md`, step 5): the shipped world run for a few game hours
 * with the player parked far out, so everything runs as trip records. Logs, by the station each
 * pick was made at, field picks an hour (a pick each time a ship comes into a stop, so a ship that
 * bounces in and out of one picks over and over), how many ships picked there, how many picks
 * wandered, where to, and how many wanderers got there before their next pick. Appends to the log (default `docs/parity-log.md`).
 * Run with: npm run wander -- [game hours] [seed] [wander power, blank for the slider's] [log]
 */
import { appendFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { Sim, TICK } from "../sim";
import { DronePilot } from "../pilot";
import { DEFAULTS } from "../tuning";
import { useLayout } from "../designer/link";
import { shippedWorld } from "../designer/shipped";
import { linkTo } from "./world";

const hours = Number(process.argv[2]) || 3;
const seed = Number(process.argv[3]) || 1;
const power = process.argv[4] && process.argv[4] !== "-" ? Number(process.argv[4]) : DEFAULTS.fieldWanderPower;
const log = process.argv[5] || "docs/parity-log.md";
const started = Date.now();
const sim = new Sim(seed, { ...DEFAULTS, fieldWanderPower: power, chatter: false });
useLayout(shippedWorld(), linkTo(sim));
sim.reset(seed);

const picks = new Map<string, number>();
const pickers = new Map<string, Set<DronePilot>>();
const perShip = new Map<DronePilot, number>();
const wanders = new Map<string, number>();
const wanderTo = new Map<string, number>();
// A wanderer on its way: the field it's going to, until it gets there or picks again.
const going = new Map<DronePilot, string>();
let arrived = 0;
let wandered = 0;
const pick = DronePilot.prototype.pickField;
DronePilot.prototype.pickField = function (this: DronePilot, s: Sim) {
  const field = pick.call(this, s);
  const stop = s.stopAt(this.ship);
  const at = stop ? s.baseName(stop.id) : "(no dock)";
  picks.set(at, (picks.get(at) ?? 0) + 1);
  if (!pickers.has(at)) pickers.set(at, new Set());
  pickers.get(at)!.add(this);
  perShip.set(this, (perShip.get(this) ?? 0) + 1);
  going.delete(this);
  if (this.wanderedTo) {
    wandered++;
    wanders.set(at, (wanders.get(at) ?? 0) + 1);
    const to = s.fieldName(this.wanderedTo);
    wanderTo.set(to, (wanderTo.get(to) ?? 0) + 1);
    going.set(this, this.wanderedTo);
  }
  return field;
};

for (let i = 0; i < Math.round((hours * 3600) / TICK); i++) {
  sim.ship.x = sim.ship.px = 4e6;
  sim.ship.y = sim.ship.py = 4e6;
  sim.ship.vx = sim.ship.vy = 0;
  sim.step();
  if (i % 20 !== 0 || going.size === 0) continue;
  for (const [pilot, id] of going) {
    const field = sim.miningFields().find((each) => each.id === id);
    if (field && Math.hypot(pilot.ship.x - field.poi.x, pilot.ship.y - field.poi.y) < field.radius) {
      arrived++;
      going.delete(pilot);
    }
  }
}

let commit = "?";
try {
  commit = execSync("git rev-parse --short HEAD").toString().trim();
} catch {
  // Not in a checkout: the log says so.
}
const rows = [...picks].sort((a, b) => b[1] - a[1]).map(([at, n]) => `| ${at} | ${(n / hours).toFixed(1)} | ${pickers.get(at)?.size ?? 0} | ${wanders.get(at) ?? 0} |`);
const counts = [...perShip.values()].sort((a, b) => b - a);
const total = counts.reduce((sum, n) => sum + n, 0);
const busiest = counts.slice(0, 5).reduce((sum, n) => sum + n, 0);
const to = [...wanderTo].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${n}`).join(", ") || "none";
const text = [
  `## ${new Date().toISOString().slice(0, 16).replace("T", " ")} — ${commit} (with uncommitted changes) — wandering`,
  "",
  `\`npm run wander\` (\`docs/laser-plan.md\`, step 5): shipped world, ${hours} game hours, seed ${seed}, player parked far out, wander power ${power}, wander chance ${DEFAULTS.fieldWanderChance}. Took ${Math.round((Date.now() - started) / 60000)} min.`,
  "",
  "| Field picked at | Picks an hour | Ships | Wandered |",
  "|---|---:|---:|---:|",
  ...rows,
  "",
  `${perShip.size} ships picked; the busiest five made ${busiest} of ${total} picks.`,
  "",
  `Wandered ${wandered} times, to: ${to}. Got there before picking again: ${arrived} of ${wandered}.`,
  "",
].join("\n");
appendFileSync(log, text + "\n");
console.log(text);
