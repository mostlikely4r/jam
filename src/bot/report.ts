/**
 * A bot run's report (`docs/bot-runs-plan.md`, step 5), built from its data files alone, so a run
 * stopped or killed at any moment still gets one. Top to bottom (decided order): one line per seed,
 * what ran out and when, the bot's books, and what changed since the last run of the same size.
 */
import { clock } from "./log";
import { SPENDS, type BookLine, type EndLine, type HeadLine, type MinuteLine, type RunLine, type Spend } from "./runlog";

/** One seed's file, read back. */
export interface SeedData {
  seed: number;
  lines: RunLine[];
}

/** A run folder, read back: its name, its seeds, and when its data last changed (real time). */
export interface RunData {
  name: string;
  seeds: SeedData[];
  /** When the newest data file was last written, ISO: the run's end, or how far a stopped one got. */
  lastWritten: string;
}

/** Stock this low is out: boxes of rounds come in shares. */
const EMPTY = 0.01;
/** What counts as moved (guess, to tune once read): credits an hour this far apart, a first-empty minute this many game seconds. */
const CREDITS_MOVED = 0.1;
const EMPTY_MOVED = 600;

interface Empty {
  /** The first game second it was out, and the minutes it stayed out in all. */
  first: number;
  minutes: number;
  /** Who took the most of it in the hour before it first ran out, and how much. */
  taker: { name: string; out: number } | null;
}

/** A seed boiled down, up to a game time. */
export interface SeedSummary {
  seed: number;
  /** Game seconds asked for, and how far it got. */
  limit: number;
  lasted: number;
  why: string;
  reason?: string;
  earned: number;
  spent: Record<Spend, number>;
  creditsAnHour: number;
  stalls: { count: number; seconds: number; longest: { seconds: number; why: string; doing: string } | null };
  /** "Station|item" → when it ran out. */
  empties: Map<string, Empty>;
  /** Station → items it never had a one of, though it trades them. */
  neverStocked: Map<string, string[]>;
}

const thousands = (value: number): string => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A length of game time in words. */
function minutes(seconds: number): string {
  return seconds < 120 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`;
}

export function headOf(lines: RunLine[]): HeadLine | null {
  return (lines.find((line) => line.kind === "head") as HeadLine | undefined) ?? null;
}

/** A seed's data as numbers, up to `until` game seconds (all of it by default): a run stopped early is compared only that far. */
export function summarise(data: SeedData, until = Infinity): SeedSummary {
  const head = headOf(data.lines);
  const minutesIn = data.lines.filter((line): line is MinuteLine => line.kind === "minute" && line.at <= until);
  const books = data.lines.filter((line): line is BookLine => line.kind === "book" && line.at <= until);
  const end = data.lines.find((line): line is EndLine => line.kind === "end");
  const lasted = minutesIn.length > 0 ? minutesIn[minutesIn.length - 1].at : 0;
  const earned = books.filter((book) => book.what === "sale").reduce((sum, book) => sum + book.credits, 0);
  const spent = Object.fromEntries(SPENDS.map((kind) => [kind, 0])) as Record<Spend, number>;
  for (const book of books) if (book.what !== "sale") spent[book.what] += book.credits;

  // Stalls: the time each lasted, an open one up to where the data stops.
  const open = new Map<number, { why: string; doing: string }>();
  const lengths: { seconds: number; why: string; doing: string }[] = [];
  for (const line of data.lines) {
    if (line.kind === "head" || line.at > until) continue;
    if (line.kind === "stall") open.set(line.at, { why: line.why, doing: line.doing });
    if (line.kind === "stallEnd") {
      const stall = open.get(line.from);
      if (stall) lengths.push({ seconds: line.at - line.from, ...stall });
      open.delete(line.from);
    }
  }
  for (const [at, stall] of open) lengths.push({ seconds: Math.max(0, lasted - at), ...stall });
  let longest: SeedSummary["stalls"]["longest"] = null;
  for (const each of lengths) if (!longest || each.seconds > longest.seconds) longest = each;

  // What ran out: an item a station had, then didn't.
  const had = new Set<string>();
  const empties = new Map<string, Empty>();
  const seen = new Map<string, string[]>();
  for (const minute of minutesIn) {
    for (const [station, state] of Object.entries(minute.stations)) {
      for (const [item, count] of Object.entries(state.stock)) {
        const key = `${station}|${item}`;
        if (!seen.has(station)) seen.set(station, []);
        if (!seen.get(station)!.includes(item)) seen.get(station)!.push(item);
        if (count > EMPTY) {
          had.add(key);
          continue;
        }
        if (!had.has(key)) continue;
        const empty = empties.get(key);
        if (empty) empty.minutes++;
        else empties.set(key, { first: minute.at, minutes: 1, taker: takerBefore(minutesIn, station, item, minute.at) });
      }
    }
  }
  const neverStocked = new Map<string, string[]>();
  for (const [station, items] of seen) {
    const never = items.filter((item) => !had.has(`${station}|${item}`));
    if (never.length > 0) neverStocked.set(station, never.sort());
  }
  const finished = end && end.at <= until;
  return {
    seed: data.seed,
    limit: (head?.hours ?? 0) * 3600,
    lasted,
    why: finished ? end.why : until < Infinity ? "cut" : "stopped",
    reason: finished ? end.reason : undefined,
    earned,
    spent,
    creditsAnHour: lasted > 0 ? (earned * 3600) / lasted : 0,
    stalls: { count: lengths.length, seconds: lengths.reduce((sum, each) => sum + each.seconds, 0), longest },
    empties,
    neverStocked,
  };
}

/** Who took the most of an item from a station in the game hour up to `at`. */
function takerBefore(minutesIn: MinuteLine[], station: string, item: string, at: number): Empty["taker"] {
  const out = new Map<string, number>();
  for (const minute of minutesIn) {
    if (minute.at <= at - 3600 || minute.at > at) continue;
    for (const [name, moved] of Object.entries(minute.stations[station]?.moves[item] ?? {})) out.set(name, (out.get(name) ?? 0) + moved.out);
  }
  let best: Empty["taker"] = null;
  for (const [name, amount] of out) if (amount > 0 && (!best || amount > best.out)) best = { name, out: amount };
  return best;
}

/** Why it ended, in words. */
function ended(summary: SeedSummary): string {
  if (summary.why === "time") return "ran its time";
  if (summary.why === "stopped") return `stopped at ${clock(summary.lasted)} of ${clock(summary.limit)}`;
  if (summary.why === "broke") return `broke${summary.reason ? ` (${summary.reason.replace(/^broke: /, "")})` : ""}`;
  return summary.reason ?? summary.why;
}

function seedLine(summary: SeedSummary): string {
  const { stalls } = summary;
  const stallText = stalls.count === 0
    ? "no stalls"
    : `${stalls.count} stall${stalls.count === 1 ? "" : "s"}, ${minutes(stalls.seconds)} in all, the longest ${minutes(stalls.longest!.seconds)}: ${stalls.longest!.why} (${stalls.longest!.doing})`;
  return `- **Seed ${summary.seed}:** ${clock(summary.lasted)} of ${clock(summary.limit)}, ${ended(summary)}; ${thousands(summary.creditsAnHour)} cr an hour; ${stallText}`;
}

/** What ran out, a line per station and item, with every seed's time of it. */
function ranOutLines(summaries: SeedSummary[]): string[] {
  const keys = [...new Set(summaries.flatMap((summary) => [...summary.empties.keys()]))].sort();
  const lines: string[] = [];
  for (const key of keys) {
    const [station, item] = key.split("|");
    const each = summaries.map((summary) => {
      const empty = summary.empties.get(key);
      if (!empty) return `seed ${summary.seed} never`;
      const taker = empty.taker ? `, most taken the hour before by ${empty.taker.name} (${thousands(empty.taker.out)})` : "";
      return `seed ${summary.seed} from ${clock(empty.first)}, out ${minutes(empty.minutes * 60)}${taker}`;
    });
    lines.push(`- **${station}, ${item}:** ${each.join("; ")}`);
  }
  if (lines.length === 0) lines.push("- Nothing that a station had ran out.");
  const never = new Map<string, Set<string>>();
  for (const summary of summaries) for (const [station, items] of summary.neverStocked) for (const item of items) (never.get(station) ?? never.set(station, new Set()).get(station)!).add(item);
  // Only what no seed ever had: the rest is in the lines above.
  const always = [...never].map(([station, items]) => [station, [...items].filter((item) => summaries.every((summary) => summary.neverStocked.get(station)?.includes(item) ?? true))] as const).filter(([, items]) => items.length > 0);
  if (always.length > 0) lines.push(`- Traded and never in stock: ${always.map(([station, items]) => `${station}: ${items.join(", ")}`).join("; ")}`);
  return lines;
}

function bookLine(summary: SeedSummary): string {
  const spent = SPENDS.reduce((sum, kind) => sum + summary.spent[kind], 0);
  const net = summary.earned - spent;
  return `- **Seed ${summary.seed}:** earned ${thousands(summary.earned)}; spent ${SPENDS.map((kind) => `${kind} ${thousands(summary.spent[kind])}`).join(", ")}; net ${net >= 0 ? "+" : ""}${thousands(net)}`;
}

function booksTotal(summaries: SeedSummary[]): string {
  const earned = summaries.reduce((sum, summary) => sum + summary.earned, 0);
  const spent = SPENDS.map((kind) => [kind, summaries.reduce((sum, summary) => sum + summary.spent[kind], 0)] as const);
  return `- All seeds: earned ${thousands(earned)}; spent ${spent.map(([kind, value]) => `${kind} ${thousands(value)}`).join(", ")}`;
}

/** Only the lines that moved since the earlier run, seed by seed, each compared as far as both got. */
export function changes(now: RunData, before: RunData): string[] {
  const lines: string[] = [];
  for (const seed of now.seeds) {
    const old = before.seeds.find((each) => each.seed === seed.seed);
    if (!old) continue;
    const full = { now: summarise(seed), then: summarise(old) };
    const until = Math.min(full.now.lasted, full.then.lasted);
    const cut = full.now.lasted !== full.then.lasted;
    const a = cut ? summarise(old, until) : full.then;
    const b = cut ? summarise(seed, until) : full.now;
    const moved: string[] = [];
    if (full.now.why !== full.then.why && full.now.why !== "stopped" && full.then.why !== "stopped") moved.push(`ended ${ended(full.then)} → ${ended(full.now)}`);
    const base = Math.max(1, a.creditsAnHour);
    if (Math.abs(b.creditsAnHour - a.creditsAnHour) / base >= CREDITS_MOVED) {
      const change = Math.round(((b.creditsAnHour - a.creditsAnHour) / base) * 100);
      moved.push(`${thousands(a.creditsAnHour)} → ${thousands(b.creditsAnHour)} cr an hour (${change > 0 ? "+" : ""}${change} %)`);
    }
    for (const key of [...new Set([...a.empties.keys(), ...b.empties.keys()])].sort()) {
      const [station, item] = key.split("|");
      const then = a.empties.get(key);
      const now = b.empties.get(key);
      if (now && !then) moved.push(`${station} runs out of ${item} now, from ${clock(now.first)}, and didn't then`);
      else if (then && !now) moved.push(`${station} doesn't run out of ${item} now, and did then from ${clock(then.first)}`);
      else if (then && now && Math.abs(now.first - then.first) >= EMPTY_MOVED) moved.push(`${station} out of ${item} from ${clock(now.first)}, then ${clock(then.first)}`);
    }
    if (moved.length === 0) continue;
    lines.push(`- **Seed ${seed.seed}${cut ? `, compared to ${clock(until)}, where the shorter got` : ""}:** ${moved.join("; ")}`);
  }
  if (lines.length === 0) lines.push("- Nothing moved.");
  return lines;
}

/** The head of the report: what ran, on which commit, and when. */
function headText(run: RunData): string[] {
  const head = run.seeds.map((seed) => headOf(seed.lines)).find((each) => each !== null) ?? null;
  if (!head) return [`# Bot runs: ${run.name}`, "", "No data yet."];
  const started = new Date(head.started);
  const last = new Date(run.lastWritten);
  const real = Math.max(0, Math.round((last.getTime() - started.getTime()) / 60000));
  const stamp = (date: Date) => `${date.toISOString().slice(0, 10)} ${date.toTimeString().slice(0, 5)}`;
  const uncommitted = head.uncommitted.length > 0 ? `; ${head.uncommitted.length} file${head.uncommitted.length === 1 ? "" : "s"} uncommitted, not in this run` : "";
  return [
    `# Bot runs: ${run.name}`,
    "",
    `${head.size}, seeds ${run.seeds.map((seed) => seed.seed).join(", ")}, ${head.hours} game h each. Commit ${head.commit}${uncommitted}.`,
    `Started ${stamp(started)}, data to ${stamp(last)}: ${Math.floor(real / 60)} h ${real % 60} min real time.`,
    `The ${head.track} on the dice in a new game of the shipped world, fuel ${head.fuel ? "on" : "off"}, stalls on.`,
  ];
}

/**
 * The report, top to bottom in the decided order. `before` is the newest earlier run of the same
 * size from another commit, or null. `full`: with section 3's per-seed detail (the run folder's
 * copy); without it, the summary for `docs/parity-log.md`.
 */
export function report(run: RunData, before: RunData | null, full = true): string {
  const summaries = [...run.seeds].sort((a, b) => a.seed - b.seed).map((seed) => summarise(seed));
  const lines = [...headText(run), "", "## Per seed", "", ...summaries.map(seedLine), "", "## What ran out", "", ...ranOutLines(summaries), "", "## The bot's books", ""];
  if (full) lines.push(...summaries.map(bookLine));
  lines.push(booksTotal(summaries), "", "## Changes since the last run of this size", "");
  if (before) lines.push(`Against ${before.name} (commit ${before.seeds.map((seed) => headOf(seed.lines)?.commit).find(Boolean) ?? "unknown"}).`, "", ...changes(run, before));
  else lines.push("- No earlier run of this size from another commit.");
  return `${lines.join("\n")}\n`;
}
