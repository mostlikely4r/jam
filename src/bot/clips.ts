/**
 * Records a watch run in pieces (`docs/watch-mode-plan.md`, step 6) and sends the ones around a moment to
 * the dev server (`./clipStore.ts`) as they are done, so a tab closed on a run still leaves its reel.
 *
 * It copies the picture the page has just drawn, scaled down for a phone, with a strip under it that says
 * who is on and what happened. Nothing is drawn twice.
 */
import { videoType } from "../reel/record";
import { momentsOf, PIECE_SECONDS, LEAD, type ReelNote } from "./clipRules";
import type { Moment } from "./watch";

const WIDTH = 1280;
const HEIGHT = 720;
const STRIP = 124;
const FRAMES_A_SECOND = 30;
const BITRATE = 3_000_000;
/** No frame for this long, in milliseconds: the page is out of sight and the game stands still, so the video does too. */
const STILL = 1000;
/** How long a moment stays in the strip, in seconds. */
const SAID_FOR = 12;

interface Piece {
  from: number;
  until: number;
  /** How long it recorded, in real seconds. */
  seconds: number;
  recorder: MediaRecorder;
  video: Promise<Blob>;
}

export class ClipRecorder {
  private readonly picture = document.createElement("canvas");
  private readonly ctx = this.picture.getContext("2d")!;
  private readonly stream: MediaStream;
  private readonly type: string;
  private readonly watchdog: number;
  private piece: Piece | null = null;
  /** Done, and waiting to hear whether a moment follows close behind. */
  private waiting: Piece[] = [];
  private moments: Moment[] = [];
  private lastFrame = 0;
  private sinceDrawn = Infinity;
  private uploads: Promise<void> = Promise.resolve();
  /** What went wrong last, or null. */
  problem: string | null = null;

  /** Throws where the browser can't record. */
  constructor(
    readonly run: string,
    private readonly about: { seed: number; hull: string },
  ) {
    this.type = videoType();
    this.picture.width = WIDTH;
    this.picture.height = HEIGHT;
    this.stream = this.picture.captureStream(FRAMES_A_SECOND);
    this.watchdog = window.setInterval(() => {
      if (this.piece?.recorder.state === "recording" && performance.now() - this.lastFrame > STILL) this.piece.recorder.pause();
    }, STILL / 2);
  }

  /** After each drawn frame: `now` in the run's seconds, `frame` in real ones, and the moments seen since the last. */
  frame(source: HTMLCanvasElement, now: number, frame: number, saying: string, seen: readonly Moment[]): void {
    this.lastFrame = performance.now();
    this.moments.push(...seen);
    this.sinceDrawn += frame;
    if (this.sinceDrawn >= 0.9 / FRAMES_A_SECOND) {
      this.sinceDrawn = 0;
      this.compose(source, now, saying);
    }
    if (this.piece?.recorder.state === "paused") this.piece.recorder.resume();
    this.piece ??= this.begin(now);
    this.piece.until = now;
    this.piece.seconds += frame;
    if (this.piece.seconds >= PIECE_SECONDS) this.endPiece();
    this.settle(now);
  }

  /** Ends the recording and sends what's left of it. Resolves once the server has it all. */
  async stop(): Promise<void> {
    window.clearInterval(this.watchdog);
    this.endPiece();
    this.settle(Infinity);
    await this.uploads;
    this.drop();
  }

  /** Ends it without keeping the piece that's on. */
  drop(): void {
    window.clearInterval(this.watchdog);
    if (this.piece && this.piece.recorder.state !== "inactive") this.piece.recorder.stop();
    this.piece = null;
    for (const track of this.stream.getTracks()) track.stop();
  }

  private begin(now: number): Piece {
    const recorder = new MediaRecorder(this.stream, { mimeType: this.type, videoBitsPerSecond: BITRATE });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    const video = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: this.type }));
    });
    recorder.start();
    return { from: now, until: now, seconds: 0, recorder, video };
  }

  private endPiece(): void {
    const { piece } = this;
    if (!piece) return;
    this.piece = null;
    if (piece.recorder.state !== "inactive") piece.recorder.stop();
    this.waiting.push(piece);
  }

  /** Sends the pieces with a moment at once, and forgets those that none to come can still make worth keeping. */
  private settle(now: number): void {
    while (this.waiting.length > 0) {
      const piece = this.waiting[0];
      const moments = momentsOf(piece.from, piece.until, this.moments);
      if (moments.length === 0 && now <= piece.until + LEAD) return;
      this.waiting.shift();
      if (moments.length > 0) this.uploads = this.uploads.then(() => this.send(piece, moments));
      // Those the next pieces have no use for either.
      this.moments = this.moments.filter(({ at }) => at + PIECE_SECONDS >= piece.until);
    }
  }

  private async send(piece: Piece, moments: Moment[]): Promise<void> {
    try {
      const video = await piece.video;
      const query = new URLSearchParams({
        run: this.run,
        seed: String(this.about.seed),
        hull: this.about.hull,
        from: piece.from.toFixed(1),
        until: piece.until.toFixed(1),
        seconds: piece.seconds.toFixed(1),
        moments: JSON.stringify(moments),
      });
      const answer = await fetch(`/__clips?${query}`, { method: "POST", headers: { "content-type": video.type }, body: video });
      if (!answer.ok) this.problem = ((await answer.json().catch(() => ({}))) as { error?: string }).error ?? `the dev server answered ${answer.status}`;
    } catch (error) {
      this.problem = error instanceof Error ? error.message : String(error);
    }
  }

  private compose(source: HTMLCanvasElement, now: number, saying: string): void {
    const { ctx } = this;
    const high = HEIGHT - STRIP;
    // The middle of the picture, as large as fills it: the ship that's on is there.
    const scale = Math.max(WIDTH / source.width, high / source.height);
    const [wide, tall] = [WIDTH / scale, high / scale];
    ctx.drawImage(source, (source.width - wide) / 2, (source.height - tall) / 2, wide, tall, 0, 0, WIDTH, high);
    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, high, WIDTH, STRIP);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e6ecf5";
    this.line(saying, 38, high + STRIP * 0.29);
    const last = this.moments[this.moments.length - 1];
    if (!last || now - last.at > SAID_FOR) return;
    ctx.fillStyle = "#ffd27a";
    this.line(last.text, 42, high + STRIP * 0.73);
  }

  /** A line of text, made smaller where it's too long. */
  private line(text: string, size: number, y: number): void {
    const { ctx } = this;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    const over = ctx.measureText(text).width / (WIDTH - 40);
    if (over > 1) ctx.font = `600 ${Math.floor(size / over)}px system-ui, sans-serif`;
    ctx.fillText(text, WIDTH / 2, y);
  }
}

/** What a run's reel is called, by the clock on the wall. */
export function reelId(seed: number, now = new Date()): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
  return `run-${day}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}-${seed}`;
}

/** A run's kept clips, or null when they're gone or there never were any. */
export async function loadReel(run: string): Promise<ReelNote | null> {
  const answer = await fetch(`/__clips?run=${encodeURIComponent(run)}`);
  return answer.ok ? ((await answer.json()) as ReelNote) : null;
}
