/**
 * The no-player flow log (`docs/lanes-prices-plan.md`, step 6): the shipped world with the player
 * parked far out in empty space, so everything runs as it does out of view, for hours of game time.
 * Every game hour, per station: its goods stocks against their targets and its quotes, the miners
 * moved in and out, the traffic it's home to; per lane, what its haulers moved and how many wait
 * idle; and the traders' runs and the lane haulers' waits that hour. From the flow meter
 * (`docs/flow-view-plan.md`, step 5): the ore and fuel loop, each actor's credits, and the hole's
 * balance. When a station starts or finishes an expansion, and how far each is (`docs/station-growth-plan.md`). Written to docs/parity-log.md
 * (newest first, under the header) and printed. A station starving is measured, never a failure.
 *
 * Background only, never gates done:
 *   npm run flow -- [hours=4] [seed=2] [--fuel] [--log=docs/parity-log.md]
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { expansionDef, growthCount } from "../expansions";
import { actorName, loopInput } from "../flowMeter";
import { LOOP_ACTORS, runLoop, type Said } from "../loop";
import { isGood } from "../pricing";
import { ITEMS } from "../items";
import type { PartId } from "../parts";
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const args = process.argv.slice(2);
const numbers = args.filter((arg) => !arg.startsWith("--")).map(Number);
const hours = numbers[0] || 4;
const seed = numbers[1] || 2;
const fuel = args.includes("--fuel");
const log = args.find((arg) => arg.startsWith("--log="))?.slice(6) ?? "docs/parity-log.md";

const sim = new Sim(seed, { ...DEFAULTS, chatter: false, fuel });
useShippedWorld(sim, 1, seed, true);
const goods = ITEMS.map((item) => item.id as PartId).filter((id) => isGood(id));

const lines: string[] = [];
const say = (line: string) => {
  lines.push(line);
  console.log(line);
};

let before = { ...sim.flowCounts };
const moved = new Map(sim.bases.map((base) => [base.id, { ...base.moved }]));

const meter = sim.meterFlow();
let accounts = new Map(sim.bases.map((base) => [base.id, base.account.credits]));
const two = (value: number | null) => (value === null ? "none yet" : value.toFixed(2));
const said = (value: Said) => (value.value === null ? `can't say (${value.why})` : value.value.toFixed(2));

/** The last hour by the flow meter: the loop, each actor, the hole. */
function flowed(): void {
  const input = loopInput(sim, meter);
  const loop = runLoop(input);
  say(`       loop, per ore mined: surplus ${said(loop.surplus)}; ${LOOP_ACTORS.map((actor) => `${actor} ${said(loop.shares[actor])}`).join(", ")}`);
  say(`       burned per ore: fuel ${two(input.perOre.fuel)} (a miner affords ${said(loop.minerFuelLimit)}), ammo boxes ${two(input.perOre.ammo)}, taking ${said(loop.oreToAmmo)} ore`);
  say(`       round trip to the hole: fuel ${two(input.trip.fuel)}, goods down ${two(input.trip.down)}, back ${two(input.trip.up)}; breaks even at ${said(loop.breakEvenLoad)} down`);
  for (const line of meter.lines(sim.now)) {
    // What an account moved by that no move explains: block jobs and locker rent aren't booked.
    const base = line.actor.kind === "station" || line.actor.kind === "hole" ? sim.bases.find((each) => each.id === line.actor.id) : undefined;
    const missed = base ? base.account.credits - (accounts.get(base.id) ?? 0) - line.left : 0;
    say(
      `       ${actorName(sim, line.actor)}${line.atQuotes ? " (at quotes)" : ""}: in ${Math.round(line.in)}, out ${Math.round(line.out)}, left ${Math.round(line.left)}${Math.abs(missed) >= 1 ? `, not booked ${Math.round(missed)}` : ""}`,
    );
  }
  const hole = meter.holeBalance(sim.now);
  say(`       hole: out for goods ${Math.round(hole.forGoods)}, in for fuel ${Math.round(hole.forFuel)}, in for other ${Math.round(hole.forOther)}, left ${Math.round(hole.left)}`);
  say(`       debt: ${sim.debtByRole().map((row) => `${row.role} ${row.inDebt}/${row.ships} owe ${Math.round(row.debt)}`).join(", ")}`);
  accounts = new Map(sim.bases.map((base) => [base.id, base.account.credits]));
}

/** Station growth as it was at the last look, by base: the expansion under way, and the parts grown. */
const growth = new Map<string, { id: string | null; grown: number }>();

/** Says when a station has started or finished an expansion since the last look, a game minute ago. */
function grew(): void {
  for (const base of sim.bases) {
    const was = growth.get(base.id) ?? { id: null, grown: 0 };
    const now = { id: base.expansion?.id ?? null, grown: Object.keys(base.grown).length };
    growth.set(base.id, now);
    const at = `${(sim.now / 3600).toFixed(2)} h  ${sim.baseName(base.id)}`;
    if (now.grown > was.grown) say(`  growth: ${at} finished its ${was.id ?? "expansion"}`);
    if (now.id && now.id !== was.id) say(`  growth: ${at} started its ${now.id}`);
  }
}

/** One hour's lines: the counts since the last, each station, each lane. */
function hour(): void {
  const counts = sim.flowCounts;
  const traders = sim.traffic.filter((pilot) => pilot.trading || pilot.carrying).length;
  say(
    `${String(Math.round(sim.now / 3600)).padStart(3)} h  trader runs ${counts.tradeRuns - before.tradeRuns}, lane waits ${counts.laneWaits - before.laneWaits}, traffic trading now ${traders} of ${sim.traffic.length}`,
  );
  before = { ...counts };
  for (const base of sim.bases) {
    const stocks = goods
      .filter((id) => sim.heldAt(base, id) >= 1 || sim.goodsTarget(base, id) > 0)
      .map((id) => {
        const target = sim.goodsTarget(base, id);
        return `${id} ${Math.floor(sim.heldAt(base, id))}${target > 0 ? `/${target}` : ""} @${Math.round(sim.quote(base, id))}`;
      });
    const was = moved.get(base.id) ?? { in: 0, out: 0 };
    const home = sim.traffic.filter((pilot) => pilot.ship.home === base.id).length;
    say(`       ${sim.baseName(base.id)}: traffic ${home}, moved +${base.moved.in - was.in}/-${base.moved.out - was.out}; ${stocks.join(", ") || "no goods"}`);
    const def = base.expansion && expansionDef(base.expansion.id);
    if (base.expansion && def) {
      const { total, in: put } = growthCount(def, base.expansion);
      say(`         building ${def.id}: ${Math.floor(put + 1e-6)} of ${total} parts, still to go ${[...base.expansion.left].map(([id, n]) => `${id} ${n.toFixed(1)}`).join(", ")}`);
    }
    moved.set(base.id, { ...base.moved });
  }
  for (const lane of sim.lanes) {
    const on = sim.laneHaulers.filter((hauler) => hauler.lane === lane.id);
    const idle = on.filter((hauler) => hauler.idle).length;
    say(`       lane ${lane.stops.map((id) => sim.baseName(id)).join("–")}: ${on.length}/${lane.haulers} haulers, ${idle} idle, moved ${sim.laneMoved(lane.id)} this hour`);
  }
}

const started = performance.now();
hour();
const ticks = Math.round(3600 / TICK);
for (let done = 0; done < hours; done++) {
  for (let i = 0; i < ticks; i++) {
    sim.step();
    sim.events.length = 0;
    if (i % Math.round(60 / TICK) === 0) grew();
  }
  grew();
  hour();
  flowed();
}
const took = ((performance.now() - started) / 1000).toFixed(0);

let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  if (execSync("git status --porcelain", { encoding: "utf8" }).trim()) commit += " (with uncommitted changes)";
} catch {
  // Not in a checkout: the log says so.
}
const date = new Date().toISOString().slice(0, 16).replace("T", " ");
const entry = [
  `## ${date} — ${commit} — no-player flow log`,
  "",
  `Not a parity run: \`npm run flow -- ${hours} ${seed}${fuel ? " --fuel" : ""}\`, the shipped world, seed ${seed}, fuel ${fuel ? "on" : "off"},`,
  `the player parked far off, ${hours} game hours in ${took} s. Per station: goods held/target @quote. A station starving is measured, never a failure.`,
  "",
  "```",
  ...lines,
  "```",
  "",
  "",
].join("\n");
const text = readFileSync(log, "utf8");
const at = text.indexOf("\n## ");
writeFileSync(log, at < 0 ? `${text}\n${entry}` : `${text.slice(0, at + 1)}${entry}${text.slice(at + 1)}`);
console.log(`Wrote the entry to ${log}`);
