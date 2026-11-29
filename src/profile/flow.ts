/**
 * The no-player flow log (`docs/lanes-prices-plan.md`, step 6): the shipped world with the player
 * parked far out in empty space, so everything runs as it does out of view, for hours of game time.
 * Every game hour, per station: its goods stocks against their targets and its quotes, the miners
 * moved in and out, the traffic it's home to; per lane, what its haulers moved and how many wait
 * idle; and the traders' runs and the lane haulers' waits that hour. Written to docs/parity-log.md
 * (newest first, under the header) and printed. A station starving is measured, never a failure.
 *
 * Background only, never gates done:
 *   npm run flow -- [hours=4] [seed=2] [--fuel] [--log=docs/parity-log.md]
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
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
    moved.set(base.id, { ...base.moved });
  }
  for (const lane of sim.lanes) {
    const on = sim.laneHaulers.filter((hauler) => hauler.lane === lane.id);
    const idle = on.filter((hauler) => hauler.idle).length;
    say(`       lane ${sim.baseName(lane.from)}–${sim.baseName(lane.to)}: ${on.length}/${lane.haulers} haulers, ${idle} idle, moved ${sim.laneMoved(lane.id)} this hour`);
  }
}

const started = performance.now();
hour();
const ticks = Math.round(3600 / TICK);
for (let done = 0; done < hours; done++) {
  for (let i = 0; i < ticks; i++) {
    sim.step();
    sim.events.length = 0;
  }
  hour();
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
