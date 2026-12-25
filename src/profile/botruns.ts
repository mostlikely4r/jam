/**
 * Bot runs (`docs/bot-runs-plan.md`): long player-bot runs, started by hand, safe to stop, with a
 * report. Several seeds side by side at low priority, on a frozen copy of the commit, each writing
 * a data file a game minute; the report is built from those files alone.
 *
 *   npm run botruns -- [quick|long|night] [--log=docs/parity-log.md]   (long by default)
 *   npm run botruns -- report [folder]                                 (the newest folder by default)
 *
 * What the seeds ran into goes to `runs/findings.json`, and to the inbox once two seeds have it
 * (`docs/watch-mode-plan.md`, step 7), when a run ends or is stopped.
 *
 * Ctrl+C, or closing the window, stops it: the data files are whole up to their last game minute,
 * and the report says how far each seed got. A run whose window was closed outright gets its report
 * and log entry when the next one starts. A stopped run can't be continued.
 *
 * Inside the copy, each seed is a child: `botruns.ts child <size> <seed> <hours> <file> <commit>`.
 */
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** The sizes there are (proposal, from 35 real minutes a game hour with four side by side). */
const SIZES = {
  quick: { seeds: [1, 2, 3, 4], hours: 1 },
  long: { seeds: [1, 2, 3, 4], hours: 4 },
  night: { seeds: [1, 2, 3, 4, 5, 6, 7, 8], hours: 6 },
} as const;
type Size = keyof typeof SIZES;
/** Seeds run at once. */
const AT_ONCE = 4;
/** How often the report is rewritten while a run goes, in real milliseconds. */
const REPORT_EVERY = 5 * 60 * 1000;
const RUNS = path.join("runs", "bot");
/** The frozen copy: a detached worktree beside the main checkout. Never a link to its node_modules. */
const COPY = path.resolve("..", "space-game-botruns");
const LOCK = path.join(COPY, "botruns.lock");
/** What `npm ci` last installed in the copy, by the lock file's hash. */
const INSTALLED = path.join(COPY, "node_modules", ".botruns-lock");
/** Marks a run folder whose summary is in the log. */
const LOGGED = ".logged";
/** What came of a run's findings, kept so a report made again still says it. */
const FOUND = "findings.md";

const args = process.argv.slice(2);
const words = args.filter((arg) => !arg.startsWith("--"));
const logFile = args.find((arg) => arg.startsWith("--log="))?.slice(6) ?? path.join("docs", "parity-log.md");

if (words[0] === "child") await child();
else if (words[0] === "report") await reportOnly(words[1]);
else await main();

// The runner.

async function main(): Promise<void> {
  const size = (words[0] ?? "long") as Size;
  if (!(size in SIZES)) {
    console.error(`No size called "${size}": quick, long or night.`);
    process.exit(1);
  }
  // One run at a time: checked first, so a run still going isn't taken for one whose window was closed.
  lock();
  const { report } = await import("../bot/report");
  // An earlier run whose window was closed outright: its report and log entry first.
  for (const folder of runFolders()) if (!existsSync(path.join(folder, LOGGED))) await finishRun(folder, report);

  const commit = git("rev-parse --short HEAD");
  const full = git("rev-parse HEAD");
  const uncommitted = git("status --porcelain").split("\n").filter(Boolean).map((line) => line.slice(3));
  const { seeds, hours } = SIZES[size];
  console.log(`Bot runs, ${size}: seeds ${seeds.join(", ")}, ${hours} game h each, ${AT_ONCE} at once, fuel on, on HEAD ${commit}`);
  if (uncommitted.length > 0) console.log(`  ${uncommitted.length} file${uncommitted.length === 1 ? "" : "s"} uncommitted, not in this run`);

  prepareCopy(full);
  const stamp = new Date();
  const folder = path.join(RUNS, `${stamp.toISOString().slice(0, 10)} ${String(stamp.getHours()).padStart(2, "0")}${String(stamp.getMinutes()).padStart(2, "0")} ${size}`);
  mkdirSync(folder, { recursive: true });
  console.log(`  data and report in ${folder}`);

  const children = new Set<ChildProcess>();
  let stopping = false;
  const writeReport = async (final: boolean) => {
    if (final) await finishRun(folder, report);
    else writeFileSync(path.join(folder, "report.md"), report(readRunFolder(folder), previousRun(folder, size)));
  };
  const timer = setInterval(() => void writeReport(false), REPORT_EVERY);
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    console.log("\nStopping: the data is whole up to each seed's last game minute.");
    for (const each of children) each.kill();
    clearInterval(timer);
    await writeReport(true);
    unlock();
    console.log(`Report: ${path.join(folder, "report.md")}`);
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  process.on("SIGHUP", () => void stop());

  const queue = [...seeds];
  const runOne = (): Promise<void> | null => {
    const seed = queue.shift();
    if (seed === undefined || stopping) return null;
    const file = path.resolve(folder, `seed-${seed}.jsonl`);
    const vite = path.join(COPY, "node_modules", "vite-node", "vite-node.mjs");
    const proc = spawn(process.execPath, [vite, "src/profile/botruns.ts", "child", size, String(seed), String(hours), file, commit, JSON.stringify(uncommitted)], { cwd: COPY, stdio: ["ignore", "pipe", "pipe"] });
    children.add(proc);
    const relay = (data: Buffer) => {
      for (const line of data.toString().split("\n")) if (line.trim()) console.log(`seed ${seed}  ${line.trim()}`);
    };
    proc.stdout.on("data", relay);
    proc.stderr.on("data", relay);
    return new Promise((resolve) =>
      proc.on("exit", (code) => {
        children.delete(proc);
        if (code !== 0 && !stopping) console.log(`seed ${seed}  ended with exit code ${code}`);
        // Ctrl+C reaches the children too: a moment for the runner's own stop to come first.
        setTimeout(() => resolve(runOne() ?? undefined), 1000);
      }),
    );
  };
  const lanes: Promise<void>[] = [];
  for (let i = 0; i < AT_ONCE; i++) {
    const lane = runOne();
    if (lane) lanes.push(lane);
  }
  await Promise.all(lanes);
  if (stopping) return;
  clearInterval(timer);
  await writeReport(true);
  unlock();
  console.log(`Done. Report: ${path.join(folder, "report.md")}; summary at the top of ${logFile}`);
}

/** `npm run botruns -- report [folder]`: the report of a run, from its data files alone. */
async function reportOnly(name: string | undefined): Promise<void> {
  const { report } = await import("../bot/report");
  const folders = runFolders();
  const folder = name ? (existsSync(name) ? name : path.join(RUNS, name)) : folders[folders.length - 1];
  if (!folder || !existsSync(folder)) {
    console.error(name ? `No run folder ${name}` : `No runs in ${RUNS} yet`);
    process.exit(1);
  }
  await finishRun(folder, report);
  console.log(readFileSync(path.join(folder, "report.md"), "utf8"));
}

/** Writes a run's report, and its summary into the log once. */
async function finishRun(folder: string, report: typeof import("../bot/report").report): Promise<void> {
  const run = readRunFolder(folder);
  const size = sizeOf(folder);
  const before = size ? previousRun(folder, size) : null;
  const first = !existsSync(path.join(folder, LOGGED)) && run.seeds.length > 0;
  if (first) await find(folder, run);
  const found = existsSync(path.join(folder, FOUND)) ? `\n${readFileSync(path.join(folder, FOUND), "utf8")}` : "";
  writeFileSync(path.join(folder, "report.md"), report(run, before) + found);
  if (!first) return;
  const summary = (report(run, before, false) + found).replace(/^# .*\n/, "").replace(/^## /gm, "### ").trim();
  const commit = run.seeds.map((seed) => seed.lines.find((line) => line.kind === "head")).find(Boolean);
  const entry = [
    `## ${run.name.slice(0, 10)} — ${commit && "commit" in commit ? commit.commit : "unknown"} — bot runs, ${size ?? "unknown size"}`,
    "",
    `Not a parity run: \`npm run botruns -- ${size}\`. The full report, with each seed's books, is in \`${folder.replace(/\\/g, "/")}/report.md\` (not in git).`,
    "",
    summary,
    "",
    "Looked at: not yet.",
    "",
    "",
  ].join("\n");
  const text = readFileSync(logFile, "utf8");
  const at = text.indexOf("\n## ");
  writeFileSync(logFile, at < 0 ? `${text}\n${entry}` : `${text.slice(0, at + 1)}${entry}${text.slice(at + 1)}`);
  writeFileSync(path.join(folder, LOGGED), "");
}

/** Takes in what the seeds ran into, and writes down what came of it. A failure here never costs the report. */
async function find(folder: string, run: ReturnType<typeof readRunFolder>): Promise<void> {
  let lines: string[];
  try {
    const { fromBotRun, outcomeLines, recordFindings, shipNames, vibeviewInbox } = await import("../bot/findings");
    const head = run.seeds.flatMap(({ lines }) => lines).find((line) => line.kind === "head");
    // Shared with watch mode, also from a worktree.
    const file = path.join(path.dirname(git("rev-parse --path-format=absolute --git-common-dir")), "runs", "findings.json");
    const outcome = await recordFindings(
      { file, ships: shipNames(readFileSync(path.join("src", "hulls.json"), "utf8")), inbox: vibeviewInbox(process.env.REEL_VIBEVIEW || "http://127.0.0.1:4870", "space-game") },
      {
        name: `bot runs ${run.name}`,
        commit: head?.commit ?? null,
        repeat: (seed) => `\`npm run bot -- ${head?.track ?? "floater"} ${head?.hours ?? 4} ${seed} --dice --fuel --stalls\``,
      },
      run.seeds.flatMap(({ seed, lines }) => fromBotRun(seed, lines)),
    );
    lines = outcomeLines(outcome);
  } catch (error) {
    lines = [`They couldn't be written down: ${String(error)}`];
  }
  writeFileSync(path.join(folder, FOUND), ["## Findings", "", ...(lines.length > 0 ? lines : ["Nothing new on two seeds."]).map((line) => `- ${line}`), ""].join("\n"));
}

/** The run folders, oldest first: their names start with the date and time. */
function runFolders(): string[] {
  if (!existsSync(RUNS)) return [];
  return readdirSync(RUNS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => path.join(RUNS, name));
}

function sizeOf(folder: string): Size | null {
  const word = path.basename(folder).split(" ").at(-1) ?? "";
  return word in SIZES ? (word as Size) : null;
}

/** The newest earlier run of the same size that isn't from the same commit, or null. */
function previousRun(folder: string, size: Size) {
  const commitOf = (each: string) => {
    for (const seed of readRunFolder(each).seeds) for (const line of seed.lines) if (line.kind === "head") return line.commit;
    return null;
  };
  const mine = commitOf(folder);
  const earlier = runFolders().filter((each) => path.basename(each) < path.basename(folder) && sizeOf(each) === size);
  for (const each of earlier.reverse()) {
    const commit = commitOf(each);
    if (commit && commit !== mine) return readRunFolder(each);
  }
  return null;
}

/** A run folder's data files, read back as far as each is whole. */
function readRunFolder(folder: string) {
  // Loaded lazily so the runner's own start doesn't pull in the sim.
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => /^seed-\d+\.jsonl$/.test(name)) : [];
  let last = 0;
  const seeds = files.map((name) => {
    const file = path.join(folder, name);
    last = Math.max(last, statSync(file).mtimeMs);
    return { seed: Number(name.match(/\d+/)![0]), lines: readLines(readFileSync(file, "utf8")) };
  });
  return { name: path.basename(folder), seeds, lastWritten: new Date(last || Date.now()).toISOString() };
}

/** The same as `readRun` in `src/bot/runlog.ts`, without loading the sim: every whole line. */
function readLines(text: string) {
  const lines: import("../bot/runlog").RunLine[] = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    try {
      lines.push(JSON.parse(raw));
    } catch {
      break;
    }
  }
  return lines;
}

function git(command: string, cwd = "."): string {
  return execSync(`git ${command}`, { cwd, encoding: "utf8" }).trim();
}

/**
 * The frozen copy at `../space-game-botruns`: made or reused, at the main checkout's HEAD, with its
 * own `npm ci` when the lock file changed. One run at a time, by a lock file in it.
 */
function prepareCopy(commit: string): void {
  git(`checkout --detach --force ${commit}`, COPY);
  const hash = createHash("sha1").update(readFileSync(path.join(COPY, "package-lock.json"))).digest("hex");
  const had = existsSync(INSTALLED) ? readFileSync(INSTALLED, "utf8") : "";
  if (had !== hash) {
    console.log("  npm ci in the copy (the lock file changed, or first use)");
    execSync("npm ci", { cwd: COPY, stdio: "inherit" });
    writeFileSync(INSTALLED, hash);
  }
}

/** Takes the lock, making the copy if there is none yet; a second start while a run goes says so and exits. */
function lock(): void {
  if (!existsSync(COPY)) {
    console.log(`  making the copy at ${COPY}`);
    git(`worktree add --detach "${COPY}" HEAD`);
  }
  if (existsSync(LOCK)) {
    const pid = Number(readFileSync(LOCK, "utf8"));
    if (pid && alive(pid)) {
      console.error(`A run is going already (process ${pid}). One at a time: stop it first, or wait.`);
      process.exit(1);
    }
  }
  writeFileSync(LOCK, String(process.pid));
}

function unlock(): void {
  if (existsSync(LOCK) && readFileSync(LOCK, "utf8") === String(process.pid)) rmSync(LOCK);
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// One seed, as a child in the copy.

async function child(): Promise<void> {
  const [, size, seedWord, hoursWord, file, commit, uncommittedJson] = words;
  const seed = Number(seedWord);
  const hours = Number(hoursWord);
  try {
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // Not allowed here: it runs at the usual priority.
  }
  const { TICK } = await import("../sim");
  const { Bot } = await import("../bot/bot");
  const { botGame, botPlan } = await import("../bot/game");
  const { BotLog, clock } = await import("../bot/log");
  const { RunRecorder } = await import("../bot/runlog");

  const sim = botGame("floater", seed, { fuel: true });
  // The floater on the dice: the journey ends at its goal, the dice play on.
  const bot = new Bot({ plan: botPlan("floater", true), log: new BotLog(null, false), dice: seed, stalls: true });
  const write = (line: string) => appendFileSync(file, `${line}\n`);
  const recorder = new RunRecorder(sim, bot, write, {
    size,
    seed,
    track: "floater",
    hours,
    commit,
    uncommitted: JSON.parse(uncommittedJson ?? "[]"),
    fuel: true,
    started: new Date().toISOString(),
  });
  const ticks = Math.round((hours * 3600) / TICK);
  const minute = Math.round(60 / TICK);
  const hour = Math.round(3600 / TICK);
  const began = performance.now();
  let i = 0;
  for (; i < ticks; i++) {
    bot.step(sim);
    if (bot.end) break;
    sim.step();
    if ((i + 1) % minute === 0) recorder.minute();
    if ((i + 1) % hour === 0) {
      const stall = bot.log.openStall();
      const real = Math.round((performance.now() - began) / 60000);
      console.log(`${clock(bot.log.since(sim.now))} game, ${real} min real, ${Math.round(sim.ship.credits)} cr${stall ? `, stalled: ${stall.why}` : ""}`);
    }
  }
  const why = bot.end ?? "time";
  recorder.end(why, bot.log.end?.reason);
  console.log(`ended: ${bot.log.end?.reason ?? why} at ${clock(bot.log.since(sim.now))}`);
}
