/**
 * The dev server's `/__watch` (`docs/watch-mode-plan.md`, step 5): keeps what a watch run came to as
 * `runs/watch/<date time>.json`, with the commit it ran on, and gives the last ten back. Runs in the
 * dev server only (`vite.config.ts`); never in the game.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { fromOwnPage } from "../reel/playProxy";
import type { Commit } from "../reel/recordings";
import { fromWatch, outcomeLines, type FindingRun, type FindingsOutcome, type Sighting } from "./findings";
import type { WatchReport } from "./watch";

/** How many runs the page lists. */
export const RUNS_LISTED = 10;
/** Far more than a full run's moments come to. */
const MAX_BYTES = 2_000_000;
const RUN_FILE = /^\d{4}-\d\d-\d\d \d\d-\d\d-\d\d(?: \d+)?\.json$/;

/** A run as kept. */
export interface KeptRun extends WatchReport {
  /** When it ended, ISO. */
  date: string;
  commit: string | null;
  /** What came of what it ran into (`./findings.ts`), a line each. */
  findings?: string[];
}

/** Whether a body is a run's report: enough of one for the page to list and show. */
export function isReport(sent: unknown): sent is WatchReport {
  if (!sent || typeof sent !== "object") return false;
  const { seed, hull, seconds, credits, wrecks, purchases, stalls, moments } = sent as Record<string, unknown>;
  return [seed, seconds, credits, wrecks].every((value) => typeof value === "number") && typeof hull === "string" && [purchases, stalls, moments].every(Array.isArray);
}

/** The file a run ending now is kept in, by the clock on the wall: `2026-12-25 14-30-05`. */
function stamp(now: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}-${two(now.getMinutes())}-${two(now.getSeconds())}`;
}

/** Keeps a run, never over another, and says under what name. */
export async function keepRun(dir: string, report: WatchReport, commit: Commit | null, now: Date): Promise<{ name: string; run: KeptRun }> {
  await mkdir(dir, { recursive: true });
  const run: KeptRun = { ...report, date: now.toISOString(), commit: commit?.hash ?? null };
  for (let copy = 1; ; copy++) {
    const name = `${stamp(now)}${copy > 1 ? ` ${copy}` : ""}`;
    try {
      await writeFile(join(dir, `${name}.json`), `${JSON.stringify(run, null, 2)}\n`, { flag: "wx" });
      return { name, run };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || copy >= 100) throw error;
    }
  }
}

/** What a watch run is to the findings: its name, and how to watch its seed again. */
export function findingRun(name: string, run: KeptRun): FindingRun {
  // What every watch run sets for itself says nothing.
  const tweaks = Object.entries(run.tweaks ?? {}).filter(([key]) => !["chatter", "startHull", "floaterStart", "zoom"].includes(key)).map(([key, value]) => `${key} ${JSON.stringify(value)}`);
  return {
    name: `watch ${name}`,
    commit: run.commit,
    repeat: (seed) => `\`npm run dev\`, then open /?dev&watch=${seed} (the same start; the camera makes it drift from there)`,
    aside: [`In a ${run.hull}`, ...(tweaks.length > 0 ? [`tweaks: ${tweaks.join(", ")}`] : [])].join(", "),
  };
}

/** Keeps a run, then takes in what it ran into and writes down what came of that. */
async function keepAndFind(options: WatchOptions, report: WatchReport): Promise<KeptRun> {
  const { name, run } = await keepRun(options.dir, report, options.commit(), new Date());
  try {
    run.findings = outcomeLines(await options.record(findingRun(name, run), fromWatch(run)));
  } catch (error) {
    run.findings = [`The findings couldn't be written down: ${String(error)}`];
  }
  if (run.findings.length > 0) await writeFile(join(options.dir, `${name}.json`), `${JSON.stringify(run, null, 2)}\n`);
  return run;
}

/** The last runs kept, newest first, `most` of them, or only those on one seed. One that can't be read is left out. */
export async function lastRuns(dir: string, most = RUNS_LISTED, seed: number | null = null): Promise<KeptRun[]> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter((name) => RUN_FILE.test(name));
  // By the name without its ending, so a second one in the same second sorts after the first.
  const newest = names.map((name) => name.slice(0, -5)).sort().reverse();
  const runs: KeptRun[] = [];
  for (const name of newest) {
    if (runs.length >= most) break;
    try {
      const run: unknown = JSON.parse(await readFile(join(dir, `${name}.json`), "utf8"));
      if (isReport(run) && (seed === null || run.seed === seed)) runs.push(run as KeptRun);
    } catch {
      // Half written, or edited by hand: not worth losing the rest over.
    }
  }
  return runs;
}

export interface WatchOptions {
  dir: string;
  commit: () => Commit | null;
  /** Takes in what a run ran into (`recordFindings`). */
  record: (run: FindingRun, sightings: Sighting[]) => Promise<FindingsOutcome>;
}

/** The middleware `vite.config.ts` mounts at `/__watch`. GET with `?seed=` gives the last run on that seed. */
export function watchMiddleware(options: WatchOptions) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const answer = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };
    const header = (name: string) => {
      const value = req.headers[name];
      return Array.isArray(value) ? value[0] : value;
    };
    try {
      if (req.method === "GET") {
        const seed = new URL(req.url ?? "", "http://x").searchParams.get("seed");
        return answer(200, await (seed ? lastRuns(options.dir, 1, Number(seed)) : lastRuns(options.dir)));
      }
      if (req.method !== "POST") return answer(405, { error: "GET or POST only" });
      if (!fromOwnPage({ origin: header("origin"), host: header("host"), fetchSite: header("sec-fetch-site") })) return answer(403, { error: "only from the game's own page" });
      if (!(header("content-type") ?? "").startsWith("application/json")) return answer(415, { error: "expected application/json" });
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BYTES) return answer(413, { error: "the run is too big" });
        chunks.push(chunk);
      }
      let sent: unknown;
      try {
        sent = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return answer(400, { error: "bad JSON" });
      }
      if (!isReport(sent)) return answer(400, { error: "that isn't a run" });
      return answer(200, await keepAndFind(options, sent));
    } catch (error) {
      answer(500, { error: String(error) });
    }
  };
}
