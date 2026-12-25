/**
 * The dev server's `/__clips` (`docs/watch-mode-plan.md`, step 6): keeps the pieces of a watch run as
 * `runs/reel/<run id>-<number>.mp4` (or `.webm`) with a `<run id>.json` note, beside the recorded scenes, in
 * the main checkout, where vibeview serves them from. The last five runs keep theirs. Runs in the dev server
 * only (`vite.config.ts`); never in the game.
 */
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { fromOwnPage } from "../reel/playProxy";
import type { Commit } from "../reel/recordings";
import { fitReel, REEL_ID, REELS_KEPT, type Clip, type ReelNote } from "./clipRules";
import type { Moment, MomentKind } from "./watch";

/** Several times what 20 seconds come to. */
const MAX_BYTES = 40_000_000;
/** Far more moments than two pieces beside each other share. */
const COUNTED_KEPT = 100;
const CLIP_FILE = /^run-\d{8}-\d{6}-\d+-\d+\.(mp4|webm)$/;
const KINDS: readonly MomentKind[] = ["sale", "purchase", "break", "wreck", "stall", "fight", "broke"];

/** A piece as sent: its clip but for the file, and the run it's of. */
export interface SentClip extends Omit<Clip, "file"> {
  run: string;
  seed: number;
  hull: string;
  ext: "mp4" | "webm";
}

/** Reads a piece's query, or says what's wrong with it. */
export function checkClip(query: URLSearchParams, contentType: string | undefined): SentClip | { status: number; error: string } {
  const type = /^video\/(mp4|webm)\s*(;|$)/.exec(contentType ?? "");
  if (!type) return { status: 415, error: "expected video/mp4 or video/webm" };
  const run = query.get("run") ?? "";
  if (!REEL_ID.test(run)) return { status: 400, error: "needs a run id" };
  const number = (name: string) => (query.get(name) ? Number(query.get(name)) : NaN);
  const [seed, from, until, seconds] = ["seed", "from", "until", "seconds"].map(number);
  if (![seed, from, until, seconds].every(Number.isFinite) || until < from || !(seconds > 0 && seconds <= 60)) return { status: 400, error: "needs its seed and times" };
  let moments: unknown;
  try {
    moments = JSON.parse(query.get("moments") ?? "");
  } catch {
    return { status: 400, error: "needs its moments" };
  }
  const isMoment = (each: Partial<Moment> | null) => !!each && typeof each.at === "number" && typeof each.text === "string" && KINDS.includes(each.kind as MomentKind);
  if (!Array.isArray(moments) || moments.length === 0 || !moments.every(isMoment)) return { status: 400, error: "needs its moments" };
  const kept = (moments as Moment[]).map(({ at, kind, text }) => ({ at, kind, text }));
  return { run, seed, hull: query.get("hull") ?? "", from, until, seconds, moments: kept, ext: type[1] as "mp4" | "webm" };
}

/** A run's note, or null with none. */
export async function readReel(dir: string, run: string): Promise<ReelNote | null> {
  if (!REEL_ID.test(run)) return null;
  try {
    return JSON.parse(await readFile(join(dir, `${run}.json`), "utf8")) as ReelNote;
  } catch {
    return null;
  }
}

/** Keeps a piece, and lets go of what no longer fits: this run's commonest clips, and the oldest runs. */
export async function keepClip(dir: string, sent: SentClip, video: Uint8Array, commit: Commit | null, now: Date): Promise<ReelNote> {
  await mkdir(dir, { recursive: true });
  const { run, seed, hull, ext, ...clip } = sent;
  const note: ReelNote = (await readReel(dir, run)) ?? { run, seed, hull, date: now.toISOString(), commit: commit?.hash ?? null, clips: [], counts: {}, counted: [] };
  // By its start, so a later clip's name is never one that was dropped.
  const file = `${run}-${String(Math.round(clip.from)).padStart(5, "0")}.${ext}`;
  await writeFile(join(dir, `${file}.part`), video);
  await rename(join(dir, `${file}.part`), join(dir, file));
  // By time and kind: a sale's sum may still have grown between the two pieces it's in.
  for (const { at, kind } of clip.moments) {
    const mark = `${at} ${kind}`;
    if (note.counted.includes(mark)) continue;
    note.counted.push(mark);
    note.counts[kind] = (note.counts[kind] ?? 0) + 1;
  }
  note.counted = note.counted.slice(-COUNTED_KEPT);
  const all = [...note.clips.filter((each) => each.file !== file), { file, ...clip }];
  note.clips = fitReel(all, note.counts);
  // The note first: it must never name a clip that's gone.
  await writeFile(join(dir, `${run}.json.part`), `${JSON.stringify(note, null, 2)}\n`);
  await rename(join(dir, `${run}.json.part`), join(dir, `${run}.json`));
  for (const each of all) if (!note.clips.includes(each)) await rm(join(dir, each.file), { force: true });
  await dropOldReels(dir);
  return note;
}

/** Leaves only the newest runs' clips. The recorded scenes in the same folder aren't touched. */
async function dropOldReels(dir: string): Promise<void> {
  const names = await readdir(dir);
  const runs = names.filter((name) => name.endsWith(".json") && REEL_ID.test(name.slice(0, -5))).map((name) => name.slice(0, -5)).sort();
  for (const run of runs.slice(0, -REELS_KEPT)) {
    await rm(join(dir, `${run}.json`), { force: true });
    for (const name of names) if (CLIP_FILE.test(name) && name.startsWith(`${run}-`)) await rm(join(dir, name), { force: true });
  }
}

/** The middleware `vite.config.ts` mounts at `/__clips`: POST a piece, GET `?run=<id>` for a note, GET `/<file>` for a video. */
export function clipsMiddleware(options: { dir: string; commit: () => Commit | null }) {
  // One at a time: each reads the note and writes it again.
  let last: Promise<unknown> = Promise.resolve();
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
      const url = new URL(req.url ?? "", "http://x");
      if (req.method === "GET") {
        const name = url.pathname.slice(1);
        if (!name) {
          const note = await readReel(options.dir, url.searchParams.get("run") ?? "");
          return note ? answer(200, note) : answer(404, { error: "no clips of that run" });
        }
        const file = join(options.dir, name);
        const size = CLIP_FILE.test(name) ? await stat(file).then((found) => found.size, () => null) : null;
        if (size === null) return answer(404, { error: "no such clip" });
        res.setHeader("Content-Type", name.endsWith(".mp4") ? "video/mp4" : "video/webm");
        res.setHeader("Content-Length", size);
        createReadStream(file).on("error", () => res.destroy()).pipe(res);
        return;
      }
      if (req.method !== "POST") return answer(405, { error: "GET or POST only" });
      if (!fromOwnPage({ origin: header("origin"), host: header("host"), fetchSite: header("sec-fetch-site") })) return answer(403, { error: "only from the game's own page" });
      const sent = checkClip(url.searchParams, header("content-type"));
      if ("error" in sent) return answer(sent.status, { error: sent.error });
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BYTES) return answer(413, { error: "the clip is too big" });
        chunks.push(chunk);
      }
      if (size === 0) return answer(400, { error: "the clip is empty" });
      const kept = last.then(() => keepClip(options.dir, sent, Buffer.concat(chunks), options.commit(), new Date()));
      last = kept.catch(() => undefined);
      answer(200, await kept);
    } catch (error) {
      answer(500, { error: String(error) });
    }
  };
}
