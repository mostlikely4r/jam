/** What a run ran into as notes in the inbox (`docs/watch-mode-plan.md`, step 7), with an inbox of the test's own. */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fromBotRun, fromWatch, NOTES_A_RUN, recordFindings, sameReason, shipNames, vibeviewInbox, type FindingRun, type Inbox, type Sighting } from "./findings";
import type { WatchReport } from "./watch";

let dir: string;
let file: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "findings-test-"));
  file = join(dir, "runs", "findings.json");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

function inbox(): Inbox & { notes: string[]; down: boolean } {
  const notes: string[] = [];
  return {
    notes,
    down: false,
    async has(mark) {
      if (this.down) throw new Error("vibeview isn't running");
      return notes.some((note) => note.includes(mark));
    },
    async add(text) {
      notes.push(text);
    },
  };
}

const run = (name: string): FindingRun => ({ name, commit: "abc1234", repeat: (seed) => `again ${seed}` });
const stall = (seed: number, why = "out of ammo"): Sighting => ({ kind: "stall", why, doing: "mine, in First", seed, at: 125 });

describe("when a finding becomes a note", () => {
  it("is on its second seed, once: neither a third seed nor the first again makes another", async () => {
    const box = inbox();
    const record = (name: string, seed: number) => recordFindings({ file, ships: [], inbox: box }, run(name), [stall(seed)]);
    expect((await record("a", 1)).sent).toEqual([]);
    expect((await record("b", 1)).sent).toEqual([]);
    expect(box.notes).toHaveLength(0);
    expect((await record("c", 2)).sent).toHaveLength(1);
    expect(box.notes).toHaveLength(1);
    const after = await record("d", 3);
    expect(after).toEqual({ sent: [], waiting: [], named: [], why: null });
    expect(box.notes).toHaveLength(1);
    const kept = Object.values(JSON.parse(await readFile(file, "utf8")).findings) as { seen: unknown[] }[];
    expect(kept[0].seen).toHaveLength(4);
  });

  it("says what it was doing, why, each seed with its commit and time, and how to see it again", async () => {
    const box = inbox();
    await recordFindings({ file, ships: [], inbox: box }, { ...run("a"), aside: "In a Racer, tweaks: fuel true" }, [stall(1), stall(2)]);
    const [note] = box.notes;
    expect(note.split("\n")[0]).toBe("The bot gets stuck: out of ammo");
    for (const part of ["mine, in First", "seed 1", "seed 2", "abc1234", "0:02:05", "again 2", "In a Racer, tweaks: fuel true"]) expect(note).toContain(part);
  });

  it("stops at three a run, and names the rest", async () => {
    const box = inbox();
    const reasons = ["one", "two", "three", "four"];
    const outcome = await recordFindings({ file, ships: [], inbox: box }, run("a"), reasons.flatMap((why) => [stall(1, why), stall(2, why)]));
    expect(outcome.sent).toHaveLength(NOTES_A_RUN);
    expect(outcome.named).toEqual(["The bot gets stuck: four"]);
    expect(box.notes).toHaveLength(NOTES_A_RUN);
  });

  it("takes a run handed in twice for one", async () => {
    const box = inbox();
    for (let i = 0; i < 2; i++) await recordFindings({ file, ships: [], inbox: box }, run("a"), [stall(1)]);
    const kept = Object.values(JSON.parse(await readFile(file, "utf8")).findings) as { seen: unknown[] }[];
    expect(kept[0].seen).toHaveLength(1);
  });

  it("waits while vibeview is down, and goes at the next run's end", async () => {
    const box = inbox();
    box.down = true;
    const outcome = await recordFindings({ file, ships: [], inbox: box }, run("a"), [stall(1), stall(2)]);
    expect(outcome).toMatchObject({ sent: [], waiting: ["The bot gets stuck: out of ammo"], why: "vibeview isn't running" });
    box.down = false;
    expect((await recordFindings({ file, ships: [], inbox: box }, run("b"), [])).sent).toHaveLength(1);
    expect(box.notes).toHaveLength(1);
  });

  it("isn't sent twice when the answer to the first was lost", async () => {
    const box = inbox();
    const lost: Inbox = {
      has: (mark) => box.has(mark),
      add: async (text) => {
        await box.add(text);
        throw new Error("no answer");
      },
    };
    await recordFindings({ file, ships: [], inbox: lost }, run("a"), [stall(1), stall(2)]);
    await recordFindings({ file, ships: [], inbox: box }, run("b"), []);
    expect(box.notes).toHaveLength(1);
  });

  it("counts them all when runs end at the same time", async () => {
    const box = inbox();
    await Promise.all([1, 2, 3, 4, 5].map((seed) => recordFindings({ file, ships: [], inbox: box }, run(`r${seed}`), [stall(seed)])));
    expect(box.notes).toHaveLength(1);
    const kept = Object.values(JSON.parse(await readFile(file, "utf8")).findings) as { seen: unknown[] }[];
    expect(kept[0].seen).toHaveLength(5);
  });

  it("leaves a file it can't read as it is", async () => {
    await recordFindings({ file, ships: [], inbox: null }, run("a"), []);
    await writeFile(file, "{ half");
    await expect(recordFindings({ file, ships: [], inbox: null }, run("b"), [stall(1)])).rejects.toThrow();
    expect(await readFile(file, "utf8")).toBe("{ half");
  });
});

describe("the same reason", () => {
  it("is told with the numbers and ship names out", () => {
    const ships = ["racer", "Big Hauler", "dart"];
    expect(sameReason("broke: the cheapest repair 2 cr, -1,770 cr in hand", ships)).toBe(sameReason("broke: the cheapest repair 250 cr, 0 cr in hand", ships));
    expect(sameReason("Your racer hull is ready", ships)).toBe(sameReason("Your big hauler hull is ready", ships));
    expect(sameReason("the darts are out", ships)).not.toBe(sameReason("the racers are out", ships));
    expect(sameReason("out of ammo", ships)).not.toBe(sameReason("no station takes my ore", ships));
  });

  it("knows hulls by id and by name", () => {
    expect(shipNames(JSON.stringify({ hulls: { a: {}, b: {} }, hullInfo: { a: { name: "Long Name" }, b: {} } }))).toEqual(["a", "b", "Long Name"]);
  });
});

describe("what counts", () => {
  it("in a watch run: stalls, snags and a broke end, but not a reached goal", () => {
    const report = {
      seed: 7,
      stalls: [{ at: 5, seconds: 60, doing: "d1", why: "s" }],
      snags: [{ at: 6, what: "gun", why: "no room", doing: "d2" }],
      end: { why: "broke", reason: "broke: out", at: 9, doing: "d3" },
    } as unknown as WatchReport;
    expect(fromWatch(report)).toEqual([
      { kind: "stall", why: "s", doing: "d1", seed: 7, at: 5 },
      { kind: "snag", why: "gun: no room", doing: "d2", seed: 7, at: 6 },
      { kind: "broke", why: "broke: out", doing: "d3", seed: 7, at: 9 },
    ]);
    expect(fromWatch({ ...report, stalls: [], snags: undefined, end: { why: "goal", reason: "goal", at: 9, doing: "" } })).toEqual([]);
  });

  it("in a bot run's file, the same three", () => {
    const found = fromBotRun(3, [
      { kind: "minute", at: 60, stations: {}, bot: { credits: 0, guns: [], bay: 0, fuel: 0, hull: 1, ore: 0, doing: "mine, in Field" } },
      { kind: "stall", at: 61, doing: "sell", why: "s" },
      { kind: "snag", at: 62, what: "gun", why: "no room", doing: "useDock" },
      { kind: "end", at: 63, why: "broke", reason: "broke: out", credits: 0, earned: 0 },
    ]);
    expect(found.map(({ kind, why, doing, at }) => [kind, why, doing, at])).toEqual([
      ["stall", "s", "sell", 61],
      ["snag", "gun: no room", "useDock", 62],
      ["broke", "broke: out", "mine, in Field", 63],
    ]);
    expect(fromBotRun(3, [{ kind: "end", at: 63, why: "time", credits: 0, earned: 0 }])).toEqual([]);
  });
});

describe("the inbox behind vibeview", () => {
  it("adds through its own op, and says when it isn't there", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const answer = { inbox: { items: [{ body: "x finding abc" }] } };
    const box = vibeviewInbox("http://v", "space-game", (async (url: string, init: RequestInit) => (calls.push({ url, init }), Response.json(answer))) as unknown as typeof fetch);
    expect(await box.has("finding abc")).toBe(true);
    expect(await box.has("finding def")).toBe(false);
    await box.add("note");
    expect(calls[2].url).toBe("http://v/api/projects/space-game/inbox");
    expect(calls[2].init.headers).toMatchObject({ "x-vibeview": "1" });
    expect(JSON.parse(String(calls[2].init.body))).toEqual({ op: "add", text: "note" });
    const down = vibeviewInbox("http://v", "p", (() => Promise.reject(new TypeError("refused"))) as unknown as typeof fetch);
    await expect(down.has("x")).rejects.toThrow("vibeview isn't running");
  });
});
