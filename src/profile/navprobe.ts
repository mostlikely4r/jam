/**
 * Navigation probe (`docs/navigation-plan.md`, step 1): the shipped world, every cloud set to
 * round, an hour of game time with the camera sweeping back and forth across the field, counting
 * the ships that came into view inside a place they go round. It must stay 0. Logged to
 * docs/parity-log.md; slow, so run it in the background. It never gates done.
 *
 *   npm run navprobe -- [minutes=60] [seed=1] [--log=docs/parity-log.md]
 */
import { appendFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const args = process.argv.slice(2);
const words = args.filter((arg) => !arg.startsWith("--"));
const minutes = Number(words[0]) || 60;
const seed = Number(words[1]) || 1;
const log = args.find((arg) => arg.startsWith("--log="))?.slice(6) ?? "docs/parity-log.md";

const started = performance.now();
const sim = new Sim(seed, { ...DEFAULTS, chatter: false });
useShippedWorld(sim, 1, seed, true);
// A warmed start: ten minutes in, so traffic is out and about.
sim.warmUp(600);
sim.clouds = sim.clouds.map((cloud) => ({ ...cloud, nav: "round" as const }));
const clouds = sim.navPlaces().length;

// The camera sweeps across the field and some way past, a lap every ten minutes, at a screen's reach.
const sweep = 1.5 * sim.miningFields()[0].radius + 6000;
const lap = 600;
let wakes = 0;
let insideTicks = 0;
let seenWoken = 0;
const ticks = Math.round((minutes * 60) / TICK);
for (let i = 0; i < ticks; i++) {
  const { field } = sim;
  const phase = (2 * Math.PI * sim.now) / lap;
  sim.setView({ x: field.x + Math.cos(phase) * sweep, y: field.y + Math.sin(phase * 0.5) * sweep, reach: 3000 });
  const before = sim.navWokeInside;
  const asleep = new Set(sim.traffic.filter((pilot) => pilot.record).map((pilot) => pilot.ship));
  sim.step();
  sim.events.length = 0;
  if (sim.navWokeInside > before) wakes += sim.navWokeInside - before;
  // Each ship just woken from a record: inside a round cloud it isn't bound for?
  for (const pilot of sim.traffic) {
    if (!asleep.has(pilot.ship) || pilot.record) continue;
    seenWoken++;
  }
  insideTicks += sim.devNavInsideNow() > 0 ? 1 : 0;
}
const took = (performance.now() - started) / 1000;

let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD").toString().trim();
  if (execSync("git status --porcelain --untracked-files=no").toString().trim()) commit += " (with uncommitted changes)";
} catch {
  // Not a checkout: the commit stays unknown.
}
const now = new Date();
const stamp = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;
const lines = [
  "",
  `## ${stamp} — ${commit} — navigation probe`,
  "",
  `\`npm run navprobe\` (\`docs/navigation-plan.md\`, step 1): shipped world, every cloud set to round (${clouds} in all), ${minutes} game minutes after a 10-minute warm-up, seed ${seed}, the camera sweeping across the first field. Took ${(took / 60).toFixed(1)} min.`,
  "",
  `- Came into view inside a place they go round: **${wakes}** (must be 0)`,
  `- Traffic records woken while it ran: ${seenWoken}`,
  `- Ticks with a flown AI ship inside a round cloud (some going there, or a cloud drifted over them): ${insideTicks} of ${ticks}`,
  `- Clouds checked: ${sim.clouds.filter((cloud) => cloud.nav === "round").map((cloud) => cloud.name).join(", ") || "none"}`,
];
appendFileSync(log, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
