/**
 * Watch mode's page (`docs/watch-mode-plan.md`): a run (`./watch.ts`) drawn over the whole window, made
 * to be glanced at on a second screen, with who is on and the last few moments in large letters. Stopping
 * shows what happened, and the dev server keeps it.
 *
 * A dev tool: `main.ts` loads it on demand behind `?dev`. It plays a game of its own, in a world of its
 * own, and never saves: the user's game isn't touched.
 */
import { parseWorld } from "../designer/world";
import { Renderer } from "../render";
import { layoutKey, type StartFile } from "../save";
import { TICK } from "../sim";
import type { Tuning } from "../tuning";
import { MOMENTS_SHOWN, watchGame, WatchRun, type Moment, type RoutineKind, type WatchReport } from "./watch";
import type { KeptRun } from "./watchRuns";

/** The most a frame steps, in seconds, so a tab that slept doesn't race to catch up. */
const MAX_FRAME = 0.1;
/** A page being closed may only send so much (64 KB): the last moments are the ones worth it. */
const LAST_WORDS = 300;

/** What the page needs of the game: read when a run starts, so it plays the world as it is then. */
export interface WatchSource {
  /** The layout new games are played in, as text. */
  layout(): string;
  start: StartFile | null;
  tuning: Tuning;
  onClose(): void;
}

const VIEWS: Record<RoutineKind, string> = {
  mine: "the bot, rock by rock",
  journey: "the bot, on its journey",
  grab: "the bot, ore first",
  miner: "a miner, home from its rock",
  hauler: "a hauler, to its next stop",
  fight: "a fight",
};

const STYLE = `
#watch { position: fixed; inset: 0; z-index: 100; background: #05070d; color: #e6ecf5; font: 18px/1.35 system-ui, sans-serif; }
#watch canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
#watch .cut { position: absolute; inset: 0; background: #05070d; opacity: 0; pointer-events: none; }
#watch .now { position: absolute; left: 26px; top: 20px; max-width: 70vw; text-shadow: 0 0 8px #000, 0 0 3px #000; pointer-events: none; }
#watch .who { font-size: 36px; font-weight: 700; color: #8fc7ff; }
#watch .doing { font-size: 28px; font-weight: 600; min-height: 1.35em; }
#watch .moments { margin: 14px 0 0; padding: 0; list-style: none; font-size: 20px; color: #c3cddb; }
#watch .at { display: inline-block; min-width: 3.2em; color: #9aa6b8; font-variant-numeric: tabular-nums; }
#watch .bar { position: absolute; left: 26px; bottom: 18px; right: 26px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
#watch .bar span { color: #9aa6b8; text-shadow: 0 0 6px #000; }
#watch button { font: inherit; font-size: 17px; padding: 6px 14px; color: #e6ecf5; background: #141c29; border: 1px solid #3a4658; border-radius: 4px; cursor: pointer; text-align: left; }
#watch button.on { color: #ffd27a; border-color: #ffd27a; }
#watch .end { position: absolute; inset: 0; overflow: auto; padding: 5vh 6vw; background: #05070df2; box-sizing: border-box; }
#watch .end h1 { font-size: 36px; margin: 0 0 6px; }
#watch .end h2 { font-size: 22px; margin: 26px 0 6px; color: #8fc7ff; }
#watch .end .sums { display: flex; flex-wrap: wrap; gap: 10px 34px; margin: 18px 0; }
#watch .end .sums b { display: block; font-size: 32px; }
#watch .end ul { margin: 0; padding: 0; list-style: none; }
#watch .end .long { max-height: 40vh; overflow: auto; }
#watch .end .note { color: #9aa6b8; }
#watch .end .row { display: flex; gap: 10px; margin-top: 18px; }
#watch [hidden] { display: none; }
`;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const made = element("button", "", text);
  made.addEventListener("click", () => {
    onClick();
    // Or the next H or N typed would also press it again.
    made.blur();
  });
  return made;
}

/** Time into a run, to the second: 4:05, or 1:04:05 from an hour on. */
function clock(seconds: number): string {
  const two = (value: number) => String(Math.floor(value)).padStart(2, "0");
  return seconds < 3600 ? `${Math.floor(seconds / 60)}:${two(seconds % 60)}` : `${Math.floor(seconds / 3600)}:${two((seconds % 3600) / 60)}:${two(seconds % 60)}`;
}

function count(amount: number, one: string, many = `${one}s`): string {
  return `${amount.toLocaleString("en")} ${amount === 1 ? one : many}`;
}

function momentLines(moments: readonly Moment[]): HTMLElement[] {
  return moments.map(({ at, text }) => {
    const line = element("li");
    line.append(element("span", "at", clock(at)), text);
    return line;
  });
}

/** Hands a run to the dev server to keep. */
function keep(report: WatchReport, leaving = false): Promise<Response> {
  return fetch("/__watch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(report), keepalive: leaving });
}

export class WatchPage {
  private readonly root = element("div");
  private readonly canvas = element("canvas");
  private readonly cut = element("div", "cut");
  private readonly whoLine = element("div", "who");
  private readonly doingLine = element("div", "doing");
  private readonly momentList = element("ul", "moments");
  private readonly holdButton: HTMLButtonElement;
  private readonly viewLine = element("span");
  private readonly end = element("div", "end");
  private readonly renderer = new Renderer(this.canvas);
  /** The run being watched, or null once it has stopped. */
  private run: WatchRun | null = null;
  private accumulator = 0;
  private textTimer = 0;
  private open_ = false;

  constructor(private readonly source: WatchSource) {
    this.root.id = "watch";
    this.root.hidden = true;
    const now = element("div", "now");
    now.append(this.whoLine, this.doingLine, this.momentList);
    const bar = element("div", "bar");
    this.holdButton = button("Hold (H)", () => this.hold());
    bar.append(
      button("Next (N)", () => this.next()),
      this.holdButton,
      button("The bot (B)", () => this.toBot()),
      button("Stop (Esc)", () => this.stop()),
      this.viewLine,
    );
    const style = element("style");
    style.textContent = STYLE;
    this.root.append(style, this.canvas, this.cut, now, bar, this.end);
    document.body.append(this.root);
    window.addEventListener("keydown", (event) => this.key(event));
    // Closing the tab on it is how most evenings will end: what happened is kept all the same.
    window.addEventListener("pagehide", () => {
      if (!this.run) return;
      const report = this.run.report();
      this.run = null;
      void keep({ ...report, moments: report.moments.slice(-LAST_WORDS) }, true);
    });
    this.canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        // The run's own tweaks, a copy of the game's: the user's zoom stays as it was.
        const tuning = this.run?.sim.tuning;
        if (tuning) tuning.zoom = Math.max(0.35, Math.min(2, tuning.zoom * (event.deltaY > 0 ? 0.92 : 1.08)));
      },
      { passive: false },
    );
  }

  get isOpen(): boolean {
    return this.open_;
  }

  /** Opens the page on a new run. */
  open(): void {
    if (this.open_) return;
    this.open_ = true;
    this.root.hidden = false;
    this.begin();
  }

  private begin(): void {
    const text = this.source.layout();
    const world = parseWorld(text);
    this.end.hidden = true;
    if (!world) {
      this.showEnd(null, "The layout couldn't be read, so there is no world to watch.");
      return;
    }
    const seed = Math.floor(Math.random() * 1_000_000);
    const sim = watchGame(seed, { world, layout: layoutKey(text), start: this.source.start, tuning: this.source.tuning });
    this.run = new WatchRun(sim, seed);
    this.accumulator = 0;
    this.renderer.follow = null;
    this.showText();
  }

  private key(event: KeyboardEvent): void {
    if (!this.open_ || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Escape") {
      if (this.run) this.stop();
      else this.close();
    } else if (event.code === "KeyN") this.next();
    else if (event.code === "KeyH") this.hold();
    else if (event.code === "KeyB") this.toBot();
  }

  private next(): void {
    if (!this.run) return;
    // Asking for the next one is letting go of this one.
    this.run.held = false;
    this.run.next();
    this.showText();
  }

  private hold(): void {
    if (!this.run) return;
    this.run.held = !this.run.held;
    this.showText();
  }

  private toBot(): void {
    this.run?.toBot();
    this.showText();
  }

  /** Called every frame while open. */
  update(frameSeconds: number): void {
    const { run, renderer } = this;
    if (!this.open_ || !run) return;
    const seconds = Math.min(MAX_FRAME, frameSeconds);
    const { sim } = run;
    sim.screen = { halfWidth: this.canvas.clientWidth / 2 / sim.tuning.zoom, halfHeight: this.canvas.clientHeight / 2 / sim.tuning.zoom };
    this.accumulator += seconds;
    while (this.accumulator >= TICK) {
      run.step();
      this.accumulator -= TICK;
    }
    if (renderer.follow !== run.follow) {
      renderer.follow = run.follow;
      // A short fade over the jump, which also hides the field there waking up.
      this.cut.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: "ease-in" });
    }
    renderer.addEvents(run.takeEvents());
    renderer.draw(sim, this.accumulator / TICK, seconds);
    // The ship it was on is gone, and has been watched for long enough.
    if (run.follow && !renderer.follow) run.lost();
    // What's round the camera is awake, and what's round the bot too, wherever the camera is.
    sim.setView(renderer.viewArea(), true);
    this.textTimer -= seconds;
    if (this.textTimer <= 0) this.showText();
  }

  private showText(): void {
    const { run } = this;
    if (!run) return;
    this.textTimer = 0.25;
    this.whoLine.textContent = run.who();
    this.doingLine.textContent = capitalised(run.doing());
    this.momentList.replaceChildren(...momentLines(run.moments.slice(-MOMENTS_SHOWN).reverse()));
    this.holdButton.classList.toggle("on", run.held);
    this.holdButton.textContent = run.held ? "Held (H)" : "Hold (H)";
    this.viewLine.textContent = `${clock(run.seconds)}  Watching ${VIEWS[run.routine]}`;
  }

  /** Ends the run: what happened, and the runs before it. */
  private stop(): void {
    const { run } = this;
    if (!run) return;
    this.run = null;
    const report = run.report();
    this.showEnd(report, "Keeping this run...");
    void this.keepAndList(report);
  }

  private async keepAndList(report: WatchReport): Promise<void> {
    let said: string;
    try {
      const answer = await keep(report);
      said = answer.ok ? "Kept in runs/watch." : `Not kept: the dev server answered ${answer.status}.`;
    } catch {
      said = "Not kept: the dev server didn't answer.";
    }
    let runs: KeptRun[] = [];
    try {
      const answer = await fetch("/__watch");
      if (answer.ok) runs = (await answer.json()) as KeptRun[];
    } catch {
      // Said above already.
    }
    // Closed, or watching again, by the time it answered.
    if (this.open_ && !this.run) this.showEnd(report, said, runs);
  }

  private showEnd(report: WatchReport | null, note: string, runs: KeptRun[] = []): void {
    const parts: HTMLElement[] = [element("h1", "", report ? "This is what happened" : "Watch mode")];
    if (report) parts.push(...summary(report));
    parts.push(element("p", "note", note));
    const row = element("div", "row");
    row.append(
      button("Watch again", () => this.begin()),
      button("Close (Esc)", () => this.close()),
    );
    parts.push(row);
    if (runs.length > 0) {
      const list = element("ul");
      for (const run of runs) {
        const line = element("li");
        const when = new Date(run.date).toLocaleString();
        const shown = button(`${when}: ${clock(run.seconds)} in a ${run.hull}, ${count(run.credits, "credit")}, ${count(run.wrecks, "wreck")}, ${count(run.stalls.length, "stall")}`, () =>
          this.showEnd(run, `Run of ${when}, on commit ${run.commit ?? "unknown"}.`, runs),
        );
        line.append(shown);
        list.append(line);
      }
      parts.push(element("h2", "", "The last runs"), list);
    }
    this.end.replaceChildren(...parts);
    this.end.scrollTop = 0;
    this.end.hidden = false;
  }

  private close(): void {
    this.open_ = false;
    this.run = null;
    this.root.hidden = true;
    this.source.onClose();
  }
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A run's numbers, and its moments with their times. */
function summary(report: WatchReport): HTMLElement[] {
  const sums = element("div", "sums");
  const sum = (value: string, what: string) => {
    const box = element("div");
    box.append(element("b", "", value), what);
    sums.append(box);
  };
  sum(clock(report.seconds), "watched");
  sum(report.credits.toLocaleString("en"), "credits earned");
  sum(String(report.purchases.length), report.purchases.length === 1 ? "purchase" : "purchases");
  sum(String(report.wrecks), report.wrecks === 1 ? "wreck" : "wrecks");
  sum(String(report.stalls.length), report.stalls.length === 1 ? "stall" : "stalls");
  const parts: HTMLElement[] = [sums, element("p", "note", `The bot in a ${report.hull}, seed ${report.seed}.`)];
  if (report.broke) parts.push(element("p", "", `It could not go on: ${report.broke}`));
  const list = element("ul", "long");
  if (report.moments.length > 0) list.append(...momentLines(report.moments));
  else list.append(element("li", "note", "Nothing much."));
  parts.push(element("h2", "", "Moments"), list);
  return parts;
}
