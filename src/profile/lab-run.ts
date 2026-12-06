/**
 * The mining lab's table (`docs/mining-lab-plan.md`, step 2): every fit of the short readable list
 * below, every seed, flown from empty by the standard traffic AI, and one row a fit: minutes to a
 * full hold, ore a minute, rounds and fuel per ore, and how the runs that never filled ended. It
 * appends its table to `docs/lab-log.md` with the date and commit, and never gates done.
 *
 * It compares fits under the AI, not how they feel or what a player gets out of them: the user plays
 * and decides. Adding a weapon is adding a line to `FITS`.
 *
 *   npx vite-node src/profile/lab-run.ts [minutes=30] [seeds=4] [--only=<text>]
 */
import { appendFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { shipModels } from "../fitting";
import type { PartId, ShipModel } from "../parts";
import { labRun, LIMIT_MINUTES, type End, type Fit, type LabRun } from "./lab";

const args = process.argv.slice(2);
const plain = args.filter((arg) => !arg.startsWith("--"));
const minutes = Number(plain[0] ?? LIMIT_MINUTES);
const seeds = Number(plain[1] ?? 4);
const only = args.find((arg) => arg.startsWith("--only="))?.slice(7) ?? "";
const LOG = "docs/lab-log.md";

/** Gun, turret and tractor as the shop names them, so a row reads like a fit you could buy. */
const GUNS: PartId[] = ["gun1", "gun2", "laser"];
const TRACTORS: (PartId | null)[] = [null, "tractor", "tractorAll"];

/** One fit's name, the way it reads in the table and in `--only`. */
function nameOf(model: ShipModel, gun: PartId, turret: boolean, tractor: PartId | null): string {
  return [model, gun, turret ? "turret" : "", tractor ?? ""].filter((word) => word.length > 0).join(" ");
}

/** The two hulls of the race, every gun, with and without a turret, and each tractor. */
const FITS: Fit[] = (["racer", "floater"] as ShipModel[]).flatMap((model) =>
  GUNS.flatMap((gun) =>
    [false, true].flatMap((turret) =>
      TRACTORS.map((tractor) => ({
        name: nameOf(model, gun, turret, tractor),
        model,
        // A turret comes before the gun: the gun goes into the mount the turret brings.
        parts: [...(turret ? ["turret" as PartId] : []), gun, ...(tractor ? [tractor] : [])],
      })),
    ),
  ),
);
// The user's own big floater: as it comes, and with a gun in every turret it carries.
FITS.push({ name: "floaterCopy as it comes", model: "floaterCopy", parts: [] });
FITS.push({ name: "floaterCopy gun1 in every turret", model: "floaterCopy", parts: [], everyGun: "gun1" });

/** The median of a list of numbers, or null for none. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** One fit's runs, summed up into the table's row. */
interface Row {
  fit: Fit;
  hold: number;
  filled: number;
  runs: number;
  minutes: number | null;
  orePerMinute: number | null;
  roundsPerOre: number | null;
  fuelPerOre: number | null;
  other: string;
}

function rowOf(fit: Fit, runs: LabRun[]): Row {
  const full = runs.filter((run) => run.end === "full");
  const seconds = runs.reduce((sum, run) => sum + run.seconds, 0);
  const ore = runs.reduce((sum, run) => sum + run.ore, 0);
  const rounds = runs.reduce((sum, run) => sum + run.rounds, 0);
  const fuel = runs.reduce((sum, run) => sum + run.fuel, 0);
  const ends = new Map<End, number>();
  for (const run of runs) if (run.end !== "full") ends.set(run.end, (ends.get(run.end) ?? 0) + 1);
  return {
    fit,
    hold: runs[0]?.hold ?? 0,
    filled: full.length,
    runs: runs.length,
    minutes: median(full.map((run) => run.seconds / 60)),
    orePerMinute: seconds > 0 ? (ore / seconds) * 60 : null,
    roundsPerOre: ore > 0 ? rounds / ore : null,
    fuelPerOre: ore > 0 ? fuel / ore : null,
    other: [...ends].map(([end, n]) => `${n} ${end}`).join(", "),
  };
}

const num = (value: number | null, places = 1): string => (value === null ? "-" : value.toFixed(places));

const COLUMNS = ["Fit", "Hold", "Filled", "Minutes", "Ore a minute", "Rounds / ore", "Fuel / ore", "Other ends"];

function tableOf(rows: Row[]): string {
  const cells = rows.map((row) => [
    row.fit.name,
    String(row.hold),
    `${row.filled}/${row.runs}`,
    num(row.minutes),
    num(row.orePerMinute),
    num(row.roundsPerOre),
    num(row.fuelPerOre, 2),
    row.other || "-",
  ]);
  const widths = COLUMNS.map((name, i) => Math.max(name.length, ...cells.map((line) => line[i].length)));
  const line = (each: string[]) => `| ${each.map((cell, i) => cell.padEnd(widths[i])).join(" | ")} |`;
  return [line(COLUMNS), `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`, ...cells.map(line)].join("\n");
}

// Every fit of a hull that is still in the user's file runs; the rest is named under the table.
const known = new Set(shipModels());
const gone = [...new Set(FITS.map((fit) => fit.model))].filter((model) => !known.has(model));
const chosen = FITS.filter((fit) => only === "" || fit.name.includes(only));
const started = Date.now();
console.log(`Mining lab: ${chosen.length} fits, seeds 1..${seeds}, ${minutes} game minutes a run at most`);
const rows: Row[] = [];
const notFitted: string[] = [];
let done = 0;
for (const fit of chosen) {
  if (!known.has(fit.model)) continue;
  const runs: LabRun[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const outcome = labRun(fit, seed, minutes);
    if (!outcome.fitted) {
      notFitted.push(`${fit.name}: no mount for ${outcome.missing.join(", ")}`);
      break;
    }
    runs.push(outcome.run);
  }
  if (runs.length === 0) continue;
  rows.push(rowOf(fit, runs));
  done++;
  const ends = runs.map((run) => run.end).join(", ");
  console.log(`  ${done}/${chosen.length} ${fit.name}: ${ends}`);
}

// Best ore a minute first: the number to compare across hulls, since holds differ in size.
rows.sort((a, b) => (b.orePerMinute ?? -1) - (a.orePerMinute ?? -1));
const table = tableOf(rows);
console.log(`\n${table}`);
const notes: string[] = [];
if (gone.length > 0) notes.push(`Hulls not in the file, their fits left out: ${gone.join(", ")}.`);
const cantFit = [...new Set(notFitted)];
if (cantFit.length > 0) notes.push(`Can't be fitted:\n${cantFit.map((line) => `- ${line}`).join("\n")}`);
if (notes.length > 0) console.log(`\n${notes.join("\n")}`);

const took = Math.round((Date.now() - started) / 1000);
console.log(`\n${took} s for ${rows.reduce((sum, row) => sum + row.runs, 0)} runs. Written to ${LOG}.`);

const commit = (() => {
  try {
    const dirty = execSync("git status --porcelain src").toString().trim() !== "";
    return execSync("git rev-parse --short HEAD").toString().trim() + (dirty ? " (with uncommitted changes)" : "");
  } catch {
    return "?";
  }
})();
const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
const runs = rows.reduce((sum, row) => sum + row.runs, 0);
const head = `${stamp} — ${commit} — mining lab, ${minutes} min a run at most, seeds 1..${seeds}${only ? `, only "${only}"` : ""}, ${took} s, ${runs} runs`;
const START = `# Lab log\n\nThe mining lab's tables (\`docs/mining-lab-plan.md\`), newest last: \`npm run lab\` appends one each run.\n`;
const entry = `\n## ${head}\n\n\`npx vite-node src/profile/lab-run.ts\` (\`docs/mining-lab-plan.md\`). The standard traffic AI on\none hull and fit among the same rocks, from empty to a full hold. Not a parity run.\n\n\`\`\`\n${table}\n\`\`\`\n${notes.length > 0 ? `\n${notes.join("\n")}\n` : ""}`;
appendFileSync(LOG, `${existsSync(LOG) ? "" : START}${entry}`);
