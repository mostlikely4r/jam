/**
 * The dev server's `/__reel` (`docs/demo-reel-plan.md`, step 7): keeps a recorded scene as
 * `runs/reel/<scene id>.mp4` (or `.webm`) with a `.json` note beside it, in the main checkout, which
 * is the folder vibeview serves from. Runs in the dev server only (`vite.config.ts`); never in the game.
 */
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { fromOwnPage } from "./playProxy";

/** Larger than any scene comes to: 40 seconds is about 15 MB. */
export const MAX_BYTES = 80_000_000;
const SCENE_ID = /^[\w-]+$/;

/** An upload's head, as the checks see it. */
export interface UploadRequest {
  method: string;
  origin: string | undefined;
  host: string | undefined;
  fetchSite: string | undefined;
  contentType: string | undefined;
  /** The query: `scene`, `seconds` and `frames`. */
  query: URLSearchParams;
}

export interface Upload {
  scene: string;
  ext: "mp4" | "webm";
  seconds: number;
  frames: number;
}

/** The code a recording was made with. */
export interface Commit {
  hash: string;
  /** When it was committed, ISO. */
  date: string;
}

/** The `.json` beside a video. vibeview reads it (`src/server/reel.ts` there). */
export interface RecordingNote {
  scene: string;
  file: string;
  /** When it was recorded, ISO. */
  date: string;
  commit: string | null;
  commitDate: string | null;
  seconds: number;
  /** Frames drawn a second: well under 30 means a choppy recording. */
  fps: number;
}

/** Whether an upload may be written, and as what. Only a video, only from the game's own page. */
export function checkUpload(request: UploadRequest): Upload | { status: number; error: string } {
  if (request.method !== "POST") return { status: 405, error: "POST only" };
  if (!fromOwnPage(request)) return { status: 403, error: "only from the game's own page" };
  const type = /^video\/(mp4|webm)\s*(;|$)/.exec(request.contentType ?? "");
  if (!type) return { status: 415, error: "expected video/mp4 or video/webm" };
  const scene = request.query.get("scene") ?? "";
  if (!SCENE_ID.test(scene)) return { status: 400, error: "needs a scene id" };
  const seconds = Number(request.query.get("seconds"));
  const frames = Number(request.query.get("frames"));
  if (!(seconds > 0 && seconds <= 600) || !(frames > 0 && frames <= 100_000)) return { status: 400, error: "needs its seconds and frames" };
  return { scene, ext: type[1] as "mp4" | "webm", seconds, frames };
}

/** Writes the video and its note into `dir`, over an earlier recording of the same scene in either format. */
export async function saveUpload(dir: string, upload: Upload, video: Uint8Array, commit: Commit | null, now: Date): Promise<RecordingNote> {
  await mkdir(dir, { recursive: true });
  const file = `${upload.scene}.${upload.ext}`;
  const note: RecordingNote = {
    scene: upload.scene,
    file,
    date: now.toISOString(),
    commit: commit?.hash ?? null,
    commitDate: commit?.date ?? null,
    seconds: upload.seconds,
    fps: Math.round((upload.frames / upload.seconds) * 10) / 10,
  };
  // Both written beside and then moved into place, so vibeview never serves half a video, and a write
  // that fails leaves the earlier recording as it was.
  const noteFile = `${upload.scene}.json`;
  await writeFile(join(dir, `${file}.part`), video);
  await writeFile(join(dir, `${noteFile}.part`), `${JSON.stringify(note, null, 2)}\n`);
  await rename(join(dir, `${file}.part`), join(dir, file));
  await rename(join(dir, `${noteFile}.part`), join(dir, noteFile));
  await rm(join(dir, `${upload.scene}.${upload.ext === "mp4" ? "webm" : "mp4"}`), { force: true });
  return note;
}

/** The middleware `vite.config.ts` mounts at `/__reel`. */
export function reelMiddleware(options: { dir: string; commit: () => Commit | null }) {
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
      const upload = checkUpload({
        method: req.method ?? "",
        origin: header("origin"),
        host: header("host"),
        fetchSite: header("sec-fetch-site"),
        contentType: header("content-type"),
        query: new URL(req.url ?? "", "http://x").searchParams,
      });
      if ("error" in upload) return answer(upload.status, { error: upload.error });
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BYTES) return answer(413, { error: "the recording is too big" });
        chunks.push(chunk);
      }
      if (size === 0) return answer(400, { error: "the recording is empty" });
      answer(200, await saveUpload(options.dir, upload, Buffer.concat(chunks), options.commit(), new Date()));
    } catch (error) {
      answer(500, { error: String(error) });
    }
  };
}
