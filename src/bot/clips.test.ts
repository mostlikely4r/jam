/** Which pieces of a watch run are kept, and where (`docs/watch-mode-plan.md`, step 6). No recording here. */
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fitReel, LEAD, momentsOf, REELS_KEPT, TAIL, type Clip } from "./clipRules";
import { checkClip, keepClip, readReel, type SentClip } from "./clipStore";
import type { Moment, MomentKind } from "./watch";

const moment = (at: number, kind: MomentKind = "sale"): Moment => ({ at, kind, text: `${kind} at ${at}` });
const clip = (from: number, kind: MomentKind): Clip => ({ file: `${from}`, from, until: from + 20, seconds: 20, moments: [moment(from + 10, kind)] });

describe("the pieces kept", () => {
  it("are the ones a moment is in, and the one beside it when it's near the edge", () => {
    const moments = [moment(30)];
    expect(momentsOf(20, 40, moments)).toEqual(moments);
    expect(momentsOf(0, 20, moments)).toEqual([]);
    expect(momentsOf(0, 30 - LEAD, moments)).toEqual(moments);
    expect(momentsOf(30 + TAIL, 60, moments)).toEqual(moments);
    expect(momentsOf(30 + TAIL + 1, 60, moments)).toEqual([]);
  });

  it("are the rarest kinds when they don't all fit, then the latest, in order of time", () => {
    const clips = [clip(0, "wreck"), clip(20, "sale"), clip(40, "sale"), clip(60, "fight"), clip(80, "sale")];
    const kept = fitReel(clips, { wreck: 1, fight: 2, sale: 9 }, 60);
    expect(kept.map(({ from }) => from)).toEqual([0, 60, 80]);
    expect(fitReel(clips, {}, 600)).toHaveLength(5);
  });
});

describe("the clips on disk", () => {
  let dir: string;
  beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), "clips-test-"))));
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const sent = (run: string, from: number, kind: MomentKind = "sale"): SentClip => ({ run, seed: 1, hull: "Racer", from, until: from + 20, seconds: 20, moments: [moment(from + 10, kind)], ext: "mp4" });
  const keep = (clip: SentClip) => keepClip(dir, clip, new Uint8Array([1]), { hash: "abc1234", date: "" }, new Date());

  it("are at most ten minutes of a run, and the note names just the files there are", async () => {
    const run = "run-20261225-120000-1";
    await keep(sent(run, 0, "wreck"));
    for (let i = 1; i <= 35; i++) await keep(sent(run, i * 20));
    const note = (await readReel(dir, run))!;
    expect(note.clips).toHaveLength(30);
    expect(note.clips[0].moments[0].kind).toBe("wreck");
    expect(note.counts).toEqual({ wreck: 1, sale: 35 });
    expect(note.commit).toBe("abc1234");
    const videos = (await readdir(dir)).filter((name) => name.endsWith(".mp4")).sort();
    expect(videos).toEqual(note.clips.map(({ file }) => file).sort());
  });

  it("count a moment between two pieces once, also when the first was dropped", async () => {
    const run = "run-20261225-120000-1";
    const shared = [moment(20)];
    const first = await keep({ ...sent(run, 0), moments: shared });
    // As it is once rarer ones took its place.
    await writeFile(join(dir, `${run}.json`), JSON.stringify({ ...first, clips: [] }));
    const note = await keep({ ...sent(run, 20), moments: shared });
    expect(note.clips).toHaveLength(1);
    expect(note.counts).toEqual({ sale: 1 });
  });

  it("go with their run once five newer have some, and the recorded scenes stay", async () => {
    await writeFile(join(dir, "watch-mode.json"), "{}");
    await writeFile(join(dir, "watch-mode.mp4"), "x");
    // A seed that begins like another's: its files aren't the other's.
    const runs = ["run-20261225-120000-1", "run-20261225-120000-12", ...[1, 2, 3, 4].map((i) => `run-20261225-12000${i}-1`)];
    for (const run of runs) await keep(sent(run, 0));
    expect(await readReel(dir, runs[0])).toBeNull();
    const names = await readdir(dir);
    for (const run of runs.slice(-REELS_KEPT)) expect(names.filter((name) => name.startsWith(`${run}-`) || name === `${run}.json`)).toHaveLength(2);
    expect(names).toHaveLength(2 * REELS_KEPT + 2);
    expect(names).toContain("watch-mode.mp4");
  });

  it("are refused when they aren't a run's", () => {
    const good = { run: "run-20261225-120000-1", seed: "1", hull: "Racer", from: "0", until: "20", seconds: "20", moments: JSON.stringify([moment(3)]) };
    const check = (change: Record<string, string>, type = "video/mp4;codecs=avc1") => checkClip(new URLSearchParams({ ...good, ...change }), type);
    expect(check({})).toMatchObject({ run: good.run, ext: "mp4", moments: [moment(3)] });
    for (const bad of <Record<string, string>[]>[{ run: "../x" }, { run: "watch-mode" }, { seconds: "0" }, { until: "" }, { moments: "[]" }, { moments: "x" }, { moments: '[{"at":1,"kind":"odd","text":""}]' }]) expect(check(bad)).toHaveProperty("status", 400);
    expect(check({}, "text/html")).toHaveProperty("status", 415);
  });
});
