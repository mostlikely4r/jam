/**
 * Landing step 3's measurement (`docs/landing-plan.md`): the step-2 landing flown five times, each
 * with the moon further round from home (so the hauler comes in on a different line), and the fuel a lane hauler burns from its site's column top down to docked, and from
 * leaving the dock back up out of the moon's pull. Their average is `landingFuel`'s
 * default. Written to docs/parity-log.md; it never gates done.
 *
 *   npx vite-node src/profile/landing.ts [runs=5] [--log=docs/parity-log.md]
 */
import { appendFileSync } from "node:fs";
import { execSync } from "node:child_process";
import type { PartId } from "../parts";
import { TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { siteWorld } from "./siteWorld";

const args = process.argv.slice(2);
const runs = Number(args.find((arg) => !arg.startsWith("--")) ?? 5);
const log = args.find((arg) => arg.startsWith("--log="))?.slice(6) ?? "docs/parity-log.md";
const FUEL = "fuel" as PartId;

type Run = { seed: number; down: number; up: number; descent: number; climb: number };
const results: Run[] = [];
for (let seed = 1; seed <= runs; seed++) {
  const { sim, site, home } = siteWorld({ haulers: true, fuel: true, quoteEmpty: DEFAULTS.quoteEmpty, quoteFull: DEFAULTS.quoteFull, trafficRecords: false }, seed, 0.3 + 0.1 * seed);
  sim.step();
  home.stock.set(FUEL, 20);
  site.stock.set(FUEL, 300);
  sim.setLanes([{ id: "l1", from: home.id, to: site.id, haulers: 1 }]);
  sim.step();
  const hauler = sim.laneHaulers[0];
  const { ship } = hauler;
  let topAt: { burn: number; time: number } | null = null;
  let dockAt: { burn: number; time: number } | null = null;
  let leaveAt: { burn: number; time: number } | null = null;
  let run: Run | null = null;
  for (let i = 0; i < 900 / TICK && !run; i++) {
    sim.step();
    sim.events.length = 0;
    const now = { burn: ship.burnTotal, time: sim.now };
    if (!topAt && hauler.task.startsWith("landing")) topAt = now;
    if (topAt && !dockAt && sim.dockedAt(ship) === site.body) dockAt = now;
    if (dockAt && !leaveAt && hauler.bound === home.id) leaveAt = now;
    if (leaveAt && hauler.task !== "climbing" && sim.climbingOut(ship) === null) {
      run = { seed, down: dockAt!.burn - topAt!.burn, up: now.burn - leaveAt.burn, descent: dockAt!.time - topAt!.time, climb: now.time - leaveAt.time };
    }
  }
  if (run) results.push(run);
  console.log(run ? `seed ${seed}: down ${run.down.toFixed(2)} fuel in ${run.descent.toFixed(0)} s, up ${run.up.toFixed(2)} fuel in ${run.climb.toFixed(0)} s` : `seed ${seed}: never finished a landing and climb`);
}
const all = results.flatMap((run) => [run.down, run.up]);
const average = all.length > 0 ? all.reduce((sum, n) => sum + n, 0) / all.length : NaN;
console.log(`landingFuel: ${average.toFixed(2)} (average of ${all.length} legs)`);
const commit = (() => {
  try {
    return execSync("git rev-parse --short HEAD").toString().trim();
  } catch {
    return "?";
  }
})();
const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
const rows = results.map((run) => `| ${run.seed} | ${run.down.toFixed(2)} | ${run.descent.toFixed(0)} | ${run.up.toFixed(2)} | ${run.climb.toFixed(0)} |`).join("\n");
appendFileSync(
  log,
  `\n## ${stamp} — ${commit} — landing fuel\n\nThe landing site's lane hauler flown down and back up, ${runs} seeds (\`src/profile/landing.ts\`, \`docs/landing-plan.md\` step 3). Fuel is burned fuel; down is column top to docked, up is leaving the dock to out of the moon's pull.\n\n| Seed | Down, fuel | Down, s | Up, fuel | Up, s |\n|---:|---:|---:|---:|---:|\n${rows}\n\nAverage per leg: **${average.toFixed(2)}**, the default for \`landingFuel\`.\n`,
);
