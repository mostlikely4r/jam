import { describe, expect, it } from "vitest";
import { homeSim } from "../home";
import type { PartId } from "../parts";
import { TICK, type Sim } from "../sim";
import { stationName } from "../flowMeter";
import { DEFAULTS } from "../tuning";
import { Bot } from "./bot";
import { BotLog } from "./log";
import { readRun, RunRecorder, type MinuteLine, type RunLine } from "./runlog";

const HEAD = { size: "test", seed: 1, track: "floater", hours: 1, commit: "abc", uncommitted: [], fuel: true, started: "2026-12-04T10:00:00.000Z" };

/** The home world with its traffic, so stocks change hands: the bot mining on the dice, recorded. */
function recorded(minutes: number): { sim: Sim; lines: string[]; snapshots: Map<string, number>[] } {
  const sim = homeSim(1, { ...DEFAULTS, floaterStart: true, chatter: false });
  const bot = new Bot({ plan: null, log: new BotLog(), dice: 1, stalls: true });
  const lines: string[] = [];
  const snapshot = () => {
    const held = new Map<string, number>();
    for (const base of sim.bases) for (const id of new Set([...base.stock.keys(), ...base.ore.keys()])) held.set(`${stationName(sim, base.id)}|${id}`, sim.heldAt(base, id as PartId));
    return held;
  };
  const recorder = new RunRecorder(sim, bot, (line) => lines.push(line), HEAD);
  const snapshots = [snapshot()];
  const perMinute = Math.round(60 / TICK);
  for (let i = 0; i < minutes * perMinute; i++) {
    bot.step(sim);
    sim.step();
    if ((i + 1) % perMinute === 0) {
      recorder.minute();
      snapshots.push(snapshot());
    }
  }
  recorder.end("time");
  return { sim, lines, snapshots };
}

describe("the run recorder", () => {
  // One run serves the tests below: it is the slow part.
  const run = recorded(6);
  const read = readRun(run.lines.join("\n"));
  const minutes = read.filter((line): line is MinuteLine => line.kind === "minute");

  it("writes the head first, one line a game minute, and the end last", () => {
    expect(read[0]).toMatchObject({ kind: "head", commit: "abc" });
    // Six minutes, and the end's own last minute.
    expect(minutes).toHaveLength(7);
    expect(minutes.slice(0, 6).map((line) => line.at)).toEqual([60, 120, 180, 240, 300, 360]);
    expect(read.at(-1)).toMatchObject({ kind: "end", why: "time" });
    expect(minutes[0].bot.doing).toBeTruthy();
    // Stopped listening: the sim is as it was.
    expect(run.sim.stockWatch).toBeNull();
    expect(run.sim.flowMeter?.listen).toBeNull();
  });

  it("names every change to a station's stock, and the adds and takes add up to the change", () => {
    let changes = 0;
    for (let i = 0; i < 6; i++) {
      const before = run.snapshots[i];
      const after = run.snapshots[i + 1];
      const keys = new Set([...before.keys(), ...after.keys()]);
      for (const key of keys) {
        const [station, item] = key.split("|");
        const moved = minutes[i].stations[station].moves[item] ?? {};
        const net = Object.values(moved).reduce((sum, each) => sum + each.in - each.out, 0);
        const change = (after.get(key) ?? 0) - (before.get(key) ?? 0);
        expect(net, `${key} in minute ${i + 1}`).toBeCloseTo(change, 1);
        if (change !== 0) changes++;
        // Every name is someone's, or "other" where the sim can't say.
        for (const name of Object.keys(moved)) expect(name.length).toBeGreaterThan(0);
      }
    }
    // Something did change hands, or the test proves nothing.
    expect(changes).toBeGreaterThan(0);
  });

  it("reads a file cut off mid-line up to its last whole line", () => {
    const text = run.lines.join("\n");
    const cut = text.slice(0, text.length - Math.floor(run.lines.at(-1)!.length / 2));
    const lines: RunLine[] = readRun(cut);
    expect(lines).toHaveLength(read.length - 1);
    expect(lines.at(-1)).toEqual(read.at(-2));
  });
}, 120000);
