/**
 * Records one showing of a scene as a video (`docs/demo-reel-plan.md`, step 7), captions, labels and
 * pointers included, for vibeview's play cards on the phone. The dev server keeps the file
 * (`recordings.ts`).
 *
 * Paced by a timer in a worker, not by `requestAnimationFrame`: frames nearly stop when the page
 * isn't on screen, and a page's own timers slow to one a second. A recording runs in real time, so
 * a 30 second scene takes 30 seconds.
 */
import { LookFade } from "../look";
import { Renderer } from "../render";
import { TICK } from "../sim";
import { drawPane, type Pane } from "./draw";
import { SceneRun, wrap, type Scene } from "./scene";

const WIDTH = 1280;
const HEIGHT = 720;
const FRAME_MS = 33;
/** The strip under the picture for the caption: two lines, large enough for a phone held upright. */
const CAPTION_HEIGHT = 124;
const CAPTION_SIZE = 44;
const CAPTION_LINE = 52;
/** Between two variants. */
const GAP = 6;
/** The panes are laid out this much larger and scaled down, so they show about what the live page does. */
const SHRINK = 1.15;
/** Pointers and their labels against the live page's, before the shrinking. */
const POINTER_SIZE = 1.5;
/** Bits a second: about 11 MB for 30 seconds. */
const BITRATE = 3_000_000;

/** What to record as, best first. H.264 by name: a bare "video/mp4" may pick a codec a phone can't play. */
const TYPES = ["video/mp4;codecs=avc1.4D401F", "video/mp4;codecs=avc1.42E01F", "video/webm;codecs=vp9", "video/webm"];

export interface Recorded {
  blob: Blob;
  /** The scene's length, and how many frames were drawn over it. */
  seconds: number;
  frames: number;
}

/** What `/__reel` answers: the note kept beside the video. */
export interface Saved {
  file: string;
  commit: string | null;
  seconds: number;
  fps: number;
}

/** Calls `tick` about every `ms`, also while the page is hidden. Returns what stops it. */
function steadyTimer(tick: () => void, ms: number): () => void {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: "text/javascript" }));
  const worker = new Worker(url);
  worker.onmessage = tick;
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}

/** What this browser records video as. Throws where it can't. */
export function videoType(): string {
  if (typeof MediaRecorder === "undefined") throw new Error("this browser can't record video");
  const type = TYPES.find((candidate) => MediaRecorder.isTypeSupported(candidate));
  if (!type) throw new Error("this browser records neither mp4 nor webm");
  return type;
}

/** Plays `scene` once onto a canvas put in `host`, recording it. `progress` gets 0 to 1. */
export async function recordScene(scene: Scene, host: HTMLElement, progress: (done: number) => void): Promise<Recorded> {
  const type = videoType();

  const picture = document.createElement("canvas");
  picture.width = WIDTH;
  picture.height = HEIGHT;
  picture.className = "recording";
  // The renderer reads its size from the page's layout, so the panes are laid out, only not shown.
  const hidden = document.createElement("div");
  hidden.style.cssText = "position: fixed; left: 0; top: 0; visibility: hidden; pointer-events: none;";
  const count = scene.variants.length;
  const paneWidth = (WIDTH - GAP * (count - 1)) / count;
  const paneHeight = HEIGHT - CAPTION_HEIGHT;
  const panes: Pane[] = scene.variants.map((variant) => {
    const canvas = document.createElement("canvas");
    canvas.style.cssText = `display: block; width: ${Math.round(paneWidth * SHRINK)}px; height: ${Math.round(paneHeight * SHRINK)}px;`;
    hidden.append(canvas);
    return { run: new SceneRun(scene, variant), canvas, renderer: new Renderer(canvas), fade: new LookFade() };
  });
  host.append(picture, hidden);

  const ctx = picture.getContext("2d")!;
  const compose = () => {
    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    panes.forEach((pane, index) => {
      const left = index * (paneWidth + GAP);
      ctx.drawImage(pane.canvas, left, 0, paneWidth, paneHeight);
      if (count < 2) return;
      ctx.font = "700 40px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#05070d";
      ctx.strokeText(pane.run.variant.label, left + 16, 12);
      ctx.fillStyle = "#ffd27a";
      ctx.fillText(pane.run.variant.label, left + 16, 12);
    });
    if (count > 1) {
      ctx.fillStyle = "#1c2433";
      ctx.fillRect(paneWidth, 0, GAP, paneHeight);
    }
    ctx.font = `600 ${CAPTION_SIZE}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e6ecf5";
    const lines = wrap(panes[0].run.caption() ?? "", WIDTH - 48, (text) => ctx.measureText(text).width);
    const middle = paneHeight + CAPTION_HEIGHT / 2;
    lines.forEach((line, index) => ctx.fillText(line, WIDTH / 2, middle + (index - (lines.length - 1) / 2) * CAPTION_LINE));
  };

  const chunks: Blob[] = [];
  let stopTimer = () => {};
  const stream = picture.captureStream(1000 / FRAME_MS);
  try {
    for (const pane of panes) drawPane(pane, 1, 0, POINTER_SIZE);
    compose();
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITRATE });
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    let frames = 0;
    await new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error("the recorder stopped with an error"));
      recorder.start();
      let last = performance.now();
      let accumulator = 0;
      stopTimer = steadyTimer(() => {
        if (recorder.state !== "recording") return;
        try {
          const now = performance.now();
          const seconds = (now - last) / 1000;
          last = now;
          // The video's clock is the real one, so a late frame is caught up in full, not slowed down.
          accumulator += seconds;
          while (accumulator >= TICK && !panes[0].run.over) {
            for (const pane of panes) pane.run.step();
            accumulator -= TICK;
          }
          const over = panes[0].run.over;
          for (const pane of panes) drawPane(pane, over ? 1 : accumulator / TICK, seconds, POINTER_SIZE);
          compose();
          frames++;
          progress(Math.min(1, panes[0].run.seconds / scene.seconds));
          if (over) recorder.stop();
        } catch (error) {
          reject(error);
        }
      }, FRAME_MS);
    });
    return { blob: new Blob(chunks, { type }), seconds: scene.seconds, frames };
  } finally {
    stopTimer();
    for (const track of stream.getTracks()) track.stop();
    picture.remove();
    hidden.remove();
  }
}

/** Hands a recording to the dev server, which writes it where vibeview looks. */
export async function saveRecording(id: string, recorded: Recorded): Promise<Saved> {
  const query = new URLSearchParams({ scene: id, seconds: String(recorded.seconds), frames: String(recorded.frames) });
  const answer = await fetch(`/__reel?${query}`, { method: "POST", headers: { "content-type": recorded.blob.type }, body: recorded.blob });
  const body = (await answer.json().catch(() => ({}))) as Partial<Saved> & { error?: string };
  if (!answer.ok) throw new Error(body.error ?? `the dev server answered ${answer.status}`);
  return body as Saved;
}
