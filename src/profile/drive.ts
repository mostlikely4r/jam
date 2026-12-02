/**
 * The drive's measurement (`docs/drive-plan.md`, step 1): one lane hauler in the shipped world,
 * flown for 420 s with records off, and how it used its thrusters. Run it at the commit before the
 * drive and after, for the before and after columns. Written to docs/parity-log.md; it never
 * gates done.
 *
 *   npx vite-node src/profile/drive.ts [seconds=420] [seed=2] [--label=after] [--log=docs/parity-log.md]
 */
import { appendFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { thrustOf } from "../fitting";
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { useShippedWorld } from "./world";

const args = process.argv.slice(2);
const plain = args.filter((arg) => !arg.startsWith("--"));
const seconds = Number(plain[0] ?? 420);
const seed = Number(plain[1] ?? 2);
const label = args.find((arg) => arg.startsWith("--label="))?.slice(8) ?? "";
const log = args.find((arg) => arg.startsWith("--log="))?.slice(6) ?? "docs/parity-log.md";

const sim = new Sim(seed, { ...DEFAULTS, trafficRecords: false, fighterRecords: false, chatter: false });
useShippedWorld(sim, 1, seed);
sim.step();
const hauler = sim.laneHaulers[0];
if (!hauler) throw new Error("the shipped world has no lane hauler");
const { ship } = hauler;

let moving = 0;
let mainLit = 0;
let tailFirst = 0;
let reverseSpeedingUp = 0;
let flips = 0;
let turning = 0;
let spinGained = 0;
let spinFormula = 0;
let before = new Set<string>();
let speedBefore = Math.hypot(ship.vx, ship.vy);
for (let i = 0; i < seconds / TICK; i++) {
  const spin = ship.spin;
  sim.step();
  sim.events.length = 0;
  const docked = sim.dockedAt(ship) !== null;
  const firing = new Set<string>(ship.firing.keys());
  for (const id of firing) if (!before.has(id)) flips++;
  for (const id of before) if (!firing.has(id)) flips++;
  before = firing;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (!docked && speed > 1) {
    moving++;
    if (firing.has("thrusterMain")) mainLit++;
    if (ship.vx * Math.cos(ship.angle) + ship.vy * Math.sin(ship.angle) < 0) tailFirst++;
    if (firing.has("thrusterReverse") && speed > speedBefore) reverseSpeedingUp++;
  }
  speedBefore = speed;
  // A tick with one turn thruster lit and nothing steadying it: what the spin gained against the sum.
  const right = firing.has("thrusterRotateRight");
  const left = firing.has("thrusterRotateLeft");
  if (!docked && right !== left && !ship.controls.stabilize && ship.controls.turn !== 0) {
    const turn = thrustOf(ship).turn[right ? "thrusterRotateRight" : "thrusterRotateLeft"];
    const share = ship.firing.get(right ? "thrusterRotateRight" : "thrusterRotateLeft") ?? 1;
    turning++;
    spinGained += Math.abs(ship.spin - spin);
    spinFormula += ((sim.tuning.rotationThrust * Math.PI) / 180) * TICK * sim.shipResponse(ship) * Math.abs(turn) * share;
  }
}

const pct = (n: number) => `${((100 * n) / Math.max(1, moving)).toFixed(1)}%`;
const lines = [
  `hauler ${ship.model}, ${seconds} s, seed ${seed}: ${moving} moving ticks`,
  `main lit ${pct(mainLit)}, tail first ${pct(tailFirst)}, reverse lit while speeding up ${reverseSpeedingUp} ticks`,
  `thruster on/off flips ${flips} (${(flips / seconds).toFixed(2)} a second)`,
  `spin gained per turning tick ${(spinGained / Math.max(1, turning)).toFixed(5)} rad/s against ${(spinFormula / Math.max(1, turning)).toFixed(5)} from rotationThrust × response × turn push (${turning} ticks)`,
];
for (const line of lines) console.log(line);
const commit = (() => {
  try {
    const dirty = execSync("git status --porcelain src").toString().trim() !== "";
    return execSync("git rev-parse --short HEAD").toString().trim() + (dirty ? " (with uncommitted changes)" : "");
  } catch {
    return "?";
  }
})();
const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
appendFileSync(
  log,
  `\n## ${stamp} — ${commit} — drive probe${label ? `, ${label}` : ""}\n\nNot a parity run: \`npx vite-node src/profile/drive.ts\` (\`docs/drive-plan.md\`, step 1). The shipped world's first lane hauler, flown with records off.\n\n\`\`\`\n${lines.join("\n")}\n\`\`\`\n`,
);
