/** The dev server's `/__reel` (`docs/demo-reel-plan.md`, step 7): only videos, only from the page's own origin. */
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkUpload, saveUpload, type UploadRequest } from "./recordings";
import { wrap } from "./scene";

const HOST = "localhost:5173";
function upload(changes: Partial<UploadRequest> = {}, query = "scene=a-scene&seconds=20&frames=600"): UploadRequest {
  return { method: "POST", origin: `http://${HOST}`, host: HOST, fetchSite: "same-origin", contentType: "video/mp4;codecs=avc1.4D401F", query: new URLSearchParams(query), ...changes };
}

describe("/__reel", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "reel-test-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("takes a video with its scene, length and frames", () => {
    expect(checkUpload(upload())).toEqual({ scene: "a-scene", ext: "mp4", seconds: 20, frames: 600 });
    expect(checkUpload(upload({ contentType: "video/webm" }))).toMatchObject({ ext: "webm" });
  });

  it("refuses a scene id that could leave the folder, or none", () => {
    for (const scene of ["", "..", "../world", "a/b", "a\\b", "a.mp4", "C:x"]) {
      expect(checkUpload(upload({}, new URLSearchParams({ scene, seconds: "20", frames: "600" }).toString()))).toMatchObject({ status: 400 });
    }
  });

  it("refuses another origin, a cross-site fetch, another method and what isn't a video", () => {
    expect(checkUpload(upload({ origin: "http://evil.example" }))).toMatchObject({ status: 403 });
    expect(checkUpload(upload({ origin: undefined }))).toMatchObject({ status: 403 });
    expect(checkUpload(upload({ fetchSite: "cross-site" }))).toMatchObject({ status: 403 });
    expect(checkUpload(upload({ method: "GET" }))).toMatchObject({ status: 405 });
    expect(checkUpload(upload({ contentType: "text/html" }))).toMatchObject({ status: 415 });
    expect(checkUpload(upload({ contentType: "video/mp4x" }))).toMatchObject({ status: 415 });
    expect(checkUpload(upload({}, "scene=a-scene&seconds=0&frames=600"))).toMatchObject({ status: 400 });
  });

  it("writes the video and its note, over an earlier recording in the other format", async () => {
    const commit = { hash: "abc1234", date: "2026-12-24T10:00:00+01:00" };
    const now = new Date("2026-12-24T12:00:00Z");
    await saveUpload(dir, { scene: "a-scene", ext: "webm", seconds: 20, frames: 600 }, Buffer.from("old"), null, now);
    await saveUpload(dir, { scene: "a-scene", ext: "mp4", seconds: 20, frames: 590 }, Buffer.from("new"), commit, now);
    expect((await readdir(dir)).sort()).toEqual(["a-scene.json", "a-scene.mp4"]);
    expect(await readFile(join(dir, "a-scene.mp4"), "utf8")).toBe("new");
    expect(JSON.parse(await readFile(join(dir, "a-scene.json"), "utf8"))).toEqual({
      scene: "a-scene",
      file: "a-scene.mp4",
      date: "2026-12-24T12:00:00.000Z",
      commit: "abc1234",
      commitDate: "2026-12-24T10:00:00+01:00",
      seconds: 20,
      fps: 29.5,
    });
  });
});

describe("a recording's caption", () => {
  it("breaks between words so each line fits", () => {
    expect(wrap("one two three four", 9, (text) => text.length)).toEqual(["one two", "three", "four"]);
    expect(wrap("overlongword a", 5, (text) => text.length)).toEqual(["overlongword", "a"]);
  });
});
