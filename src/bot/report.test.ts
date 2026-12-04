import { describe, expect, it } from "vitest";
import { report, summarise, type RunData, type SeedData } from "./report";
import type { RunLine } from "./runlog";

/** A seed's file by hand: `ammo` at Station each minute, who took it, the end if it got there. */
function seed(seed: number, commit: string, ammo: number[], options: { end?: boolean; sold?: number; fuel?: boolean } = {}): SeedData {
  const lines: RunLine[] = [{ kind: "head", size: "quick", seed, track: "floater", hours: 1, commit, uncommitted: [], fuel: options.fuel ?? true, started: "2026-12-04T10:00:00.000Z" }];
  ammo.forEach((count, index) => {
    const at = (index + 1) * 60;
    lines.push({ kind: "book", at, what: "sale", good: "ore", amount: 10, credits: options.sold ?? 100, station: "Station" });
    lines.push({ kind: "book", at, what: "ammo", good: "ammo", amount: 1, credits: 10, station: "Station" });
    if (index === 1) lines.push({ kind: "stall", at, doing: "goToService, flying to Station", why: "out of ammo, and no station has rounds" });
    if (index === 3) lines.push({ kind: "stallEnd", at, from: 120 });
    lines.push({
      kind: "minute",
      at,
      stations: { Station: { credits: 1000, stock: { ammo: count, fuel: 5, gun1: 0 }, moves: { ammo: { "Miner 1": { in: 0, out: 2 }, "the bot": { in: 0, out: 1 } } } } },
      bot: { credits: 50, guns: [0], bay: 0, fuel: 10, hull: 100, ore: 0, doing: "mine, in Field" },
    });
  });
  if (options.end) lines.push({ kind: "end", at: ammo.length * 60, why: "time", credits: 50, earned: 500 });
  return { seed, lines };
}

function run(name: string, seeds: SeedData[]): RunData {
  return { name, seeds, lastWritten: "2026-12-04T10:40:00.000Z" };
}

describe("the bot runs' report", () => {
  it("puts its sections in the decided order", () => {
    const text = report(run("2026-12-04 1000 quick", [seed(1, "abc", [3, 1, 0, 0, 2], { end: true })]), null);
    const order = ["## Per seed", "## What ran out", "## The bot's books", "## Changes since the last run of this size"].map((heading) => text.indexOf(heading));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain("Commit abc");
  });

  it("lists when a stock first ran out, for how long, and who took most of it before", () => {
    const text = report(run("2026-12-04 1000 quick", [seed(1, "abc", [3, 1, 0, 0, 2], { end: true })]), null);
    expect(text).toContain("**Station, ammo:** seed 1 from 0:03, out 2 min, most taken the hour before by Miner 1 (6)");
    // Never had: its own line, not a run-out.
    expect(text).toContain("Traded and never in stock: Station: gun1");
    expect(text).not.toContain("Station, fuel");
    expect(text).toContain("1 stall, 2 min in all, the longest 2 min: out of ammo, and no station has rounds (goToService, flying to Station)");
    expect(text).toContain("earned 500; spent fuel 0, ammo 50");
  });

  it("marks a seed that was stopped, and how far it got", () => {
    const text = report(run("2026-12-04 1000 quick", [seed(1, "abc", [3, 3, 3])]), null);
    expect(text).toContain("**Seed 1:** 0:03 of 1:00, stopped at 0:03 of 1:00");
    expect(summarise(seed(1, "abc", [3, 3, 3])).why).toBe("stopped");
  });

  it("lists only what moved since the last run, each compared as far as both got", () => {
    const before = run("2026-12-04 0900 quick", [seed(1, "old", [3, 1, 0, 0, 2], { end: true }), seed(2, "old", [3, 3, 3, 3, 3], { end: true })]);
    // Seed 1 the same; seed 2 runs out now, earns less, and stopped early.
    const now = run("2026-12-04 1000 quick", [seed(1, "abc", [3, 1, 0, 0, 2], { end: true }), seed(2, "abc", [3, 0, 0], { sold: 50 })]);
    const text = report(now, before);
    const changes = text.slice(text.indexOf("## Changes"));
    expect(changes).toContain("Against 2026-12-04 0900 quick (commit old)");
    expect(changes).not.toContain("Seed 1");
    expect(changes).toContain("**Seed 2, compared to 0:03, where the shorter got:**");
    expect(changes).toContain("6,000 → 3,000 cr an hour (-50 %)");
    expect(changes).toContain("Station runs out of ammo now, from 0:02, and didn't then");
    // A stopped run's end isn't a change of end.
    expect(changes).not.toContain("ended");
  });

  it("says whether the world ran with fuel on", () => {
    const head = (fuel: boolean) => report(run("2026-12-04 1000 quick", [seed(1, "abc", [3, 3], { end: true, fuel })]), null);
    expect(head(true)).toContain("a new game of the shipped world, fuel on, stalls on.");
    expect(head(false)).toContain("a new game of the shipped world, fuel off, stalls on.");
  });

  it("says nothing moved when nothing did", () => {
    const before = run("2026-12-04 0900 quick", [seed(1, "old", [3, 3], { end: true })]);
    const text = report(run("2026-12-04 1000 quick", [seed(1, "abc", [3, 3], { end: true })]), before);
    expect(text).toContain("- Nothing moved.");
  });
});
