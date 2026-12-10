/**
 * The long runs `npm test` leaves out (S-90): the two-game-hour conservation seeds in
 * `src/items.test.ts`, the flown-versus-records comparison in `src/records.test.ts`, and the
 * uncharted autopilot's flight past an unknown planet in `src/uncharted.test.ts`. They stay
 * tests, written where their helpers are, behind `LONG` (`src/testing.ts`); this turns them on,
 * runs just them, and adds an entry to the log, as `npm run parity` does. It takes several
 * minutes and never gates done: run it in the background from time to time, ideally on a copy
 * of a commit, and look over the log.
 *
 * Run with: npm run long -- [log file]
 * Default: docs/parity-log.md.
 */
import { spawn, execSync } from "node:child_process";
import { appendFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const log = process.argv[2] || "docs/parity-log.md";
const FILES = ["src/items.test.ts", "src/records.test.ts", "src/uncharted.test.ts"];
const NAMES = "conservation|sells about as much ore as flown traffic does|never touches an unknown planet";
const report = join(tmpdir(), `jam-long-${process.pid}.json`);

const started = Date.now();
console.log(`Long runs: ${FILES.join(", ")}, tests matching /${NAMES}/.`);
const code = await new Promise<number>((resolve) => {
  const child = spawn("npx", ["vitest", "run", ...FILES, "-t", `"${NAMES}"`, "--reporter=default", "--reporter=json", `--outputFile.json="${report}"`], {
    shell: true,
    stdio: "inherit",
    env: { ...process.env, JAM_LONG: "1" },
  });
  child.on("close", (status) => resolve(status ?? 1));
});

type Result = { title: string; ancestorTitles: string[]; status: string; duration?: number; failureMessages: string[] };
let results: Result[] = [];
try {
  const json = JSON.parse(readFileSync(report, "utf8")) as { testResults: { assertionResults: Result[] }[] };
  results = json.testResults.flatMap((file) => file.assertionResults).filter((each) => each.status !== "skipped" && each.status !== "pending");
  rmSync(report, { force: true });
} catch {
  /* vitest didn't get as far as a report: the entry says so */
}

const git = (command: string) => {
  try {
    return execSync(`git ${command}`, { encoding: "utf8" }).trim();
  } catch {
    return "?";
  }
};
const commit = `${git("rev-parse --short HEAD")}${git("status --porcelain") ? " (with uncommitted changes)" : ""}`;
const failed = results.filter((each) => each.status !== "passed");
const date = new Date().toISOString().slice(0, 16).replace("T", " ");
const verdict = results.length === 0 ? `no results (vitest exited ${code})` : failed.length === 0 ? "all passed" : `${failed.length} failed`;
const firstLine = (text: string) => text.split("\n")[0].slice(0, 200);
const entry = [
  `## ${date} — ${commit} — long runs: ${verdict}`,
  "",
  `\`npm run long\`: the tests \`npm test\` leaves out. Took ${Math.round((Date.now() - started) / 60000)} min.`,
  "",
  "| Test | Took | |",
  "|---|---:|---|",
  ...results.map((each) => `| ${[...each.ancestorTitles, each.title].join(" > ")} | ${Math.round((each.duration ?? 0) / 1000)} s | ${each.status === "passed" ? "ok" : `**${each.status}**: ${firstLine(each.failureMessages[0] ?? "")}`} |`),
  "",
  "Looked at: not yet.",
  "",
  "",
].join("\n");
appendFileSync(log, entry);
console.log(entry);
process.exit(failed.length > 0 || results.length === 0 ? 1 : 0);
