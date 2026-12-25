/**
 * What the bot's runs found, as notes in the user's inbox (`docs/watch-mode-plan.md`, step 7). A stall, a snag
 * or a `broke` end counts once two seeds have had it for the same reason. Watch runs and the bot runs
 * (`npm run botruns`) both come here. Notes, not tasks: what comes of one is the user's say.
 *
 * `runs/findings.json` remembers every finding, so each makes one note ever. The notes go through
 * vibeview, which keeps `INBOX.md`; without it they wait in the file for the next run's end.
 *
 * Runs in node only: the dev server and the bot runs' runner.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { RunLine } from "./runlog";
import type { WatchReport } from "./watch";

/** How many seeds must have it before it's worth a note. */
const SEEDS = 2;
/** How many notes a run may send, those that waited included. */
export const NOTES_A_RUN = 3;
/** vibeview shortens a longer title, and repeats the whole of it below. */
const TITLE_MAX = 80;

export type FindingKind = "stall" | "snag" | "broke";

/** One thing a run ran into. */
export interface Sighting {
  kind: FindingKind;
  /** In the bot's own words. A snag's begin with what it wanted. */
  why: string;
  /** What the bot was doing. */
  doing: string;
  seed: number;
  /** Game seconds into the run. */
  at: number;
}

/** The run they come from. */
export interface FindingRun {
  /** Its name, no two alike: the same run handed in twice counts once. */
  name: string;
  commit: string | null;
  /** What repeats it, for a seed. */
  repeat: (seed: number) => string;
  /** Said beside the seed where it matters: tweaks that aren't the defaults. */
  aside?: string;
}

interface Seen {
  run: string;
  seed: number;
  commit: string | null;
  at: number;
  doing: string;
  repeat: string;
  aside?: string;
}

interface Finding {
  id: string;
  kind: FindingKind;
  /** The reason as first said, numbers and all. */
  why: string;
  seen: Seen[];
  /** `waiting`: its note is due, and vibeview hasn't taken it yet. null: too few seeds, or left out so far. */
  note: "waiting" | "sent" | null;
  /** When it was sent, ISO. */
  sent?: string;
}

interface FindingsFile {
  findings: Record<string, Finding>;
}

/** What came of a run's findings, for its report. */
export interface FindingsOutcome {
  /** Notes that went to the inbox, and ones that wait for vibeview: their titles. */
  sent: string[];
  waiting: string[];
  /** Worth a note, but over the run's number. The next run that has one may send it. */
  named: string[];
  /** Why any wait, or null. */
  why: string | null;
}

/** Puts a note in the inbox. `has` first says whether it's there already: an answer may have been lost. */
export interface Inbox {
  has(id: string): Promise<boolean>;
  add(text: string): Promise<void>;
}

/** A reason with its numbers and ship names taken out: what makes two the same. */
export function sameReason(why: string, ships: readonly string[]): string {
  let same = why.toLowerCase().replace(/\s+/g, " ").trim();
  for (const name of [...ships].filter(Boolean).sort((a, b) => b.length - a.length)) {
    const word = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    same = same.replace(new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "gu"), "ship");
  }
  return same.replace(/-?\d+(?:[.,]\d+)*/g, "#");
}

const seedsOf = (finding: Finding) => new Set(finding.seen.map(({ seed }) => seed)).size;

/** h:mm:ss into a run. */
function clock(seconds: number): string {
  const two = (value: number) => String(Math.floor(value)).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}:${two((seconds % 3600) / 60)}:${two(seconds % 60)}`;
}

const HEADS: Record<FindingKind, string> = { stall: "The bot gets stuck", snag: "The bot is turned down", broke: "The bot can't go on" };

function titleOf({ kind, why }: Finding): string {
  const title = `${HEADS[kind]}: ${why.replace(/^broke: /, "")}`.replace(/\s+/g, " ");
  return title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title;
}

/** What marks a finding's note as its own. */
const markOf = (id: string) => `finding ${id} in runs/findings.json`;

/** The note: what it was doing, the reason in its own words, and each seed with how to see it again. */
function noteText(finding: Finding): string {
  // The first time on each seed.
  const seeds = [...new Map([...finding.seen].reverse().map((seen) => [seen.seed, seen])).values()].sort((a, b) => a.seed - b.seed);
  const lines = [titleOf(finding), "", `It said: ${finding.why}`, "", `Seen on ${seeds.length} seeds:`];
  for (const { seed, commit, at, doing, repeat, aside } of seeds) {
    lines.push(`- seed ${seed}, commit ${commit ?? "unknown"}, ${clock(at)} in, doing: ${doing || "unknown"}${aside ? `. ${aside}` : ""}`, `  Again: ${repeat}`);
  }
  lines.push("", `Left by the bot, ${markOf(finding.id)}`);
  return lines.join("\n");
}

async function readFindings(file: string): Promise<FindingsFile> {
  const text = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (text === null) return { findings: {} };
  // One that can't be read is left as it is: starting over would send every note again.
  const read = JSON.parse(text) as FindingsFile;
  if (!read || typeof read.findings !== "object" || read.findings === null) throw new Error(`${file} isn't a findings file`);
  return read;
}

async function writeFindings(file: string, data: FindingsFile): Promise<void> {
  await writeFile(`${file}.part`, `${JSON.stringify(data, null, 2)}\n`);
  await rename(`${file}.part`, file);
}

/** How long another process may hold the file before it's taken for dead, in milliseconds. */
const LOCK_STALE = 120_000;

/** Runs `work` with the findings to itself: the dev server and a bot run may end at the same time. */
async function locked<T>(file: string, work: () => Promise<T>): Promise<T> {
  const lock = `${file}.lock`;
  await mkdir(dirname(file), { recursive: true });
  for (;;) {
    try {
      await writeFile(lock, String(process.pid), { flag: "wx" });
      break;
    } catch (error) {
      // Windows says EPERM for a file that's just being removed.
      if (!["EEXIST", "EPERM"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
      const made = await stat(lock).then((found) => found.mtimeMs, () => Date.now());
      if (Date.now() - made > LOCK_STALE) await rm(lock, { force: true });
      else await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  try {
    return await work();
  } finally {
    await rm(lock, { force: true });
  }
}

export interface FindingsOptions {
  /** `runs/findings.json`. */
  file: string;
  /** The hulls' names, which don't make two reasons different. */
  ships: readonly string[];
  /** Null: nowhere to send, so all of them wait. */
  inbox: Inbox | null;
  now?: () => Date;
}

/** Takes in what a run ran into, and sends what has become worth a note. */
export async function recordFindings(options: FindingsOptions, run: FindingRun, sightings: readonly Sighting[]): Promise<FindingsOutcome> {
  const { file, ships, inbox, now = () => new Date() } = options;
  return locked(file, async () => {
    const data = await readFindings(file);
    const touched = new Set<Finding>();
    for (const { kind, why, doing, seed, at } of sightings) {
      const key = `${kind}: ${sameReason(why, ships)}`;
      const id = createHash("sha256").update(key).digest("hex").slice(0, 8);
      const finding = (data.findings[id] ??= { id, kind, why, seen: [], note: null });
      touched.add(finding);
      // Once a run and seed: a stall that comes back all evening is one.
      if (finding.seen.some((seen) => seen.run === run.name && seen.seed === seed)) continue;
      finding.seen.push({ run: run.name, seed, commit: run.commit, at: Math.round(at), doing, repeat: run.repeat(seed), ...(run.aside ? { aside: run.aside } : {}) });
    }

    // Those that waited go first, then this run's new ones: never more than three notes at its end.
    const waiting = Object.values(data.findings).filter((finding) => finding.note === "waiting");
    const fresh = [...touched].filter((finding) => finding.note === null && seedsOf(finding) >= SEEDS);
    const outcome: FindingsOutcome = { sent: [], waiting: [], named: [], why: null };
    for (const finding of fresh) {
      if (waiting.length < NOTES_A_RUN) {
        finding.note = "waiting";
        waiting.push(finding);
      } else outcome.named.push(titleOf(finding));
    }
    await writeFindings(file, data);

    for (const finding of waiting.slice(0, NOTES_A_RUN)) {
      try {
        if (!inbox) throw new Error("sending is off");
        if (!(await inbox.has(markOf(finding.id)))) await inbox.add(noteText(finding));
      } catch (error) {
        outcome.why = error instanceof Error ? error.message : String(error);
        break;
      }
      finding.note = "sent";
      finding.sent = now().toISOString();
      outcome.sent.push(titleOf(finding));
      // At once, so one cut off here doesn't send it again.
      await writeFindings(file, data);
    }
    outcome.waiting = waiting.filter((finding) => finding.note === "waiting").map(titleOf);
    return outcome;
  });
}

/** What a watch run ran into. */
export function fromWatch(report: WatchReport): Sighting[] {
  const { seed } = report;
  const found: Sighting[] = report.stalls.map(({ at, doing, why }) => ({ kind: "stall", why, doing, seed, at }));
  for (const { at, what, why, doing } of report.snags ?? []) found.push({ kind: "snag", why: `${what}: ${why}`, doing, seed, at });
  if (report.end?.why === "broke") found.push({ kind: "broke", why: report.end.reason, doing: report.end.doing, seed, at: report.end.at });
  return found;
}

/** What one seed of a bot run ran into, from its data file. */
export function fromBotRun(seed: number, lines: readonly RunLine[]): Sighting[] {
  const found: Sighting[] = [];
  let doing = "";
  for (const line of lines) {
    if (line.kind === "minute") doing = line.bot.doing;
    else if (line.kind === "stall") found.push({ kind: "stall", why: line.why, doing: line.doing, seed, at: line.at });
    else if (line.kind === "snag") found.push({ kind: "snag", why: `${line.what}: ${line.why}`, doing: line.doing, seed, at: line.at });
    else if (line.kind === "end" && line.why === "broke") found.push({ kind: "broke", why: line.reason ?? "broke", doing, seed, at: line.at });
  }
  return found;
}

/** What came of them as lines for a report, or none when there was nothing. */
export function outcomeLines({ sent, waiting, named, why }: FindingsOutcome): string[] {
  const lines = sent.map((title) => `Sent to the inbox: ${title}`);
  lines.push(...waiting.map((title) => `Waits for the inbox (${why ?? "over this run's three"}): ${title}`));
  lines.push(...named.map((title) => `Found too, not sent: ${title}`));
  return lines;
}

/** The inbox behind vibeview at `address`, for a project there. */
export function vibeviewInbox(address: string, project: string, send: typeof fetch = fetch): Inbox {
  const url = `${address}/api/projects/${encodeURIComponent(project)}`;
  const asked = async (path: string, init: RequestInit) => {
    const answer = await send(`${url}${path}`, init).catch(() => {
      throw new Error("vibeview isn't running");
    });
    if (!answer.ok) throw new Error(`vibeview answered ${answer.status}`);
    return answer;
  };
  return {
    async has(mark) {
      const view = (await (await asked("", { signal: AbortSignal.timeout(3000) })).json()) as { inbox?: { items?: { body?: string }[] } };
      return (view.inbox?.items ?? []).some(({ body }) => body?.includes(mark));
    },
    async add(text) {
      const headers = { "content-type": "application/json", "x-vibeview": "1" };
      await asked("/inbox", { method: "POST", headers, body: JSON.stringify({ op: "add", text }), signal: AbortSignal.timeout(15000) });
    },
  };
}

/** The hulls' names out of `src/hulls.json`'s text: their ids, and the names of their own some have. */
export function shipNames(file: string): string[] {
  const { hulls, hullInfo } = JSON.parse(file) as { hulls: Record<string, unknown>; hullInfo?: Record<string, { name?: string }> };
  return [...Object.keys(hulls), ...Object.values(hullInfo ?? {}).flatMap(({ name }) => (name ? [name] : []))];
}
