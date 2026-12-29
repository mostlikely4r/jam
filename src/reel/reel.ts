/**
 * The demo reel (`docs/demo-reel-plan.md`): the open play items that name a scene, played
 * as live scenes over the game, which holds still behind it. Made to be glanced at on a second
 * screen: big captions, the item's id and title, and Pass, Comment and Later for the user's word.
 * Record makes a video of a scene, for vibeview's play cards on the phone.
 *
 * A dev tool: `main.ts` loads it on demand behind `?dev`. It never saves and never touches the
 * game's own world; every scene runs in worlds of its own.
 */
import { LookFade } from "../look";
import { Renderer } from "../render";
import { TICK } from "../sim";
import { drawPane, type Pane } from "./draw";
import { playlist, type PlayEntry } from "./playlist";
import { recordScene, saveRecording } from "./record";
import { SceneRun, type Scene } from "./scene";
import { sceneById } from "./scenes";

/** Each scene plays this many times before the next. */
const SHOWINGS = 2;
/** Seconds Undo stays after a Pass. */
const UNDO_SECONDS = 10;
/** The most frame time stepped at once, so a tab that slept doesn't race through a scene. */
const MAX_FRAME = 0.1;

interface PlayState {
  text: string | null;
  version: string;
  vibeview: boolean;
  why: string | null;
}

const STYLE = `
#reel { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; background: #05070d;
  color: #e6ecf5; font: 16px/1.35 system-ui, sans-serif; }
#reel header { display: flex; align-items: baseline; gap: 18px; padding: 14px 22px 8px; }
#reel header .id { font-size: 30px; font-weight: 700; color: #8fc7ff; }
#reel header .title { font-size: 30px; font-weight: 600; flex: 1; }
#reel header .count { font-size: 22px; color: #9aa6b8; }
#reel header button { font-size: 18px; }
#reel .stage { flex: 1; position: relative; display: flex; gap: 6px; min-height: 0; padding: 0 6px; }
#reel .pane { flex: 1; position: relative; min-width: 0; border: 1px solid #1c2433; }
#reel .pane canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
#reel .pane .label { position: absolute; left: 12px; top: 8px; font-size: 24px; font-weight: 700; color: #ffd27a;
  text-shadow: 0 0 6px #000; pointer-events: none; }
#reel canvas.recording { position: absolute; inset: 0; margin: auto; max-width: 100%; max-height: 100%; background: #05070d; z-index: 1; }
#reel .caption { min-height: 2.6em; padding: 10px 22px 4px; font-size: 30px; font-weight: 600; }
#reel .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 8px 22px 14px; }
#reel .bar button { font-size: 18px; padding: 6px 16px; }
#reel .bar .status { color: #9aa6b8; flex: 1; min-width: 20ch; }
#reel .bar .status.bad { color: #f0a070; }
#reel .notes { padding: 0 22px 12px; color: #9aa6b8; font-size: 14px; }
#reel .tryit, #reel .comment { position: absolute; right: 22px; bottom: 90px; width: min(640px, 60vw); max-height: 60vh; overflow: auto;
  padding: 14px 16px; background: #0b0f18f5; border: 1px solid #33405a; white-space: pre-wrap; font-size: 16px; z-index: 2; }
#reel .comment { white-space: normal; }
#reel .comment textarea { width: 100%; min-height: 7em; font: 16px/1.4 system-ui, sans-serif; box-sizing: border-box; }
#reel .comment .row { display: flex; gap: 8px; margin-top: 8px; justify-content: flex-end; }
#reel .empty { flex: 1; display: flex; align-items: center; justify-content: center; font-size: 30px; color: #9aa6b8; text-align: center; padding: 20px; }
`;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
}

export class Reel {
  private readonly root = element("div");
  private readonly header = element("header");
  private readonly idLine = element("span", "id");
  private readonly titleLine = element("span", "title");
  private readonly countLine = element("span", "count");
  private readonly stage = element("div", "stage");
  private readonly captionLine = element("div", "caption");
  private readonly status = element("span", "status");
  private readonly notes = element("div", "notes");
  private readonly passButton = element("button", "", "Pass");
  private readonly commentButton = element("button", "", "Comment");
  private readonly laterButton = element("button", "", "Later");
  private readonly tryButton = element("button", "", "What to try");
  private readonly recordButton = element("button", "", "Record");
  private readonly undoButton = element("button", "", "Undo");
  private readonly tryPanel = element("div", "tryit");
  private readonly commentPanel = element("div", "comment");
  private readonly commentText = element("textarea");

  private state: PlayState = { text: null, version: "none", vibeview: false, why: "not read yet" };
  /** What plays, in order, and where the reel is in it. */
  private queue: { entry: PlayEntry; scene: Scene }[] = [];
  private index = 0;
  private showing = 0;
  private panes: Pane[] = [];
  private accumulator = 0;
  /** Items put off until the page is reloaded. */
  private readonly later = new Set<string>();
  /** The last item passed, while Undo can still reopen it. */
  private undo: { id: string; left: number } | null = null;
  private hovered = false;
  private busy = false;
  private open_ = false;
  /** The scene being recorded, which holds the live ones, or null. */
  private recording: string | null = null;

  constructor(private readonly onClose: () => void) {
    const style = element("style");
    style.textContent = STYLE;
    this.root.id = "reel";
    this.root.hidden = true;
    const close = element("button", "", "Close (Esc)");
    close.addEventListener("click", () => this.close());
    this.header.append(this.idLine, this.titleLine, this.countLine, close);
    const bar = element("div", "bar");
    bar.append(this.passButton, this.undoButton, this.commentButton, this.laterButton, this.tryButton, this.recordButton, this.status);
    this.undoButton.hidden = true;
    this.tryPanel.hidden = true;
    this.commentPanel.hidden = true;
    const send = element("button", "", "Send");
    const cancel = element("button", "", "Cancel");
    const row = element("div", "row");
    row.append(cancel, send);
    this.commentPanel.append(element("div", "", "What felt wrong, or what you'd change? It goes to the inbox, and the item is marked off."), this.commentText, row);
    this.root.append(style, this.header, this.stage, this.captionLine, bar, this.notes, this.tryPanel, this.commentPanel);
    document.body.append(this.root);

    this.passButton.addEventListener("click", () => void this.pass());
    this.undoButton.addEventListener("click", () => void this.reopen());
    this.laterButton.addEventListener("click", () => {
      const current = this.queue[this.index];
      if (!current) return;
      this.later.add(current.entry.id);
      this.rebuild(null);
    });
    this.tryButton.addEventListener("click", () => {
      this.tryPanel.hidden = !this.tryPanel.hidden;
    });
    this.commentButton.addEventListener("click", () => {
      this.commentPanel.hidden = false;
      this.tryPanel.hidden = true;
      this.commentText.focus();
    });
    this.recordButton.title = "Records this scene as a video for the play card in vibeview. Also ?dev&reel&record=<scene id>";
    this.recordButton.addEventListener("click", () => {
      const current = this.queue[this.index];
      if (current) void this.record(current.scene.id);
    });
    cancel.addEventListener("click", () => {
      this.commentPanel.hidden = true;
    });
    send.addEventListener("click", () => void this.comment());
    this.root.addEventListener("mouseenter", () => (this.hovered = true));
    this.root.addEventListener("mouseleave", () => (this.hovered = false));
    window.addEventListener("keydown", (event) => {
      if (!this.open_ || event.code !== "Escape") return;
      if (!this.commentPanel.hidden) this.commentPanel.hidden = true;
      else this.close();
    });
  }

  get isOpen(): boolean {
    return this.open_;
  }

  open(): void {
    this.open_ = true;
    this.root.hidden = false;
    void this.refresh();
  }

  close(): void {
    this.open_ = false;
    this.root.hidden = true;
    this.commentPanel.hidden = true;
    this.tryPanel.hidden = true;
    this.panes = [];
    this.stage.replaceChildren();
    this.onClose();
  }

  /** Reads the play file again and rebuilds the order, staying on the scene it was on if it's still there. */
  private async refresh(): Promise<void> {
    try {
      const answer = await fetch("/__play");
      this.state = answer.ok ? ((await answer.json()) as PlayState) : { text: null, version: "none", vibeview: false, why: `the dev server answered ${answer.status}` };
    } catch {
      this.state = { text: null, version: "none", vibeview: false, why: "the dev server didn't answer" };
    }
    this.rebuild(this.queue[this.index]?.entry.id ?? null);
  }

  /** The order from the play file as last read, less what was put off; on `stay` if it's in it. */
  private rebuild(stay: string | null): void {
    const list = playlist(this.state.text ?? "", (id) => sceneById(id) !== null);
    const was = this.queue[this.index]?.entry.id ?? null;
    this.queue = list.play.filter((item) => !this.later.has(item.entry.id)).map((item) => ({ entry: item.entry, scene: sceneById(item.scene)! }));
    const at = stay ? this.queue.findIndex((item) => item.entry.id === stay) : -1;
    if (at >= 0) this.index = at;
    else this.index = Math.min(this.index, Math.max(0, this.queue.length - 1));
    const notes: string[] = [];
    if (list.missing.length) notes.push(`No scene yet for ${list.missing.map((entry) => `${entry.id} (demo: ${entry.demo})`).join(", ")}.`);
    if (list.commented.length) notes.push(`Commented, waiting for a fix: ${list.commented.map((entry) => `${entry.id} (${entry.off})`).join(", ")}.`);
    if (this.later.size) notes.push(`Later: ${[...this.later].join(", ")}, back on reload.`);
    this.notes.textContent = notes.join("  ");
    this.showStatus();
    // The same scene keeps playing where it was; anything else starts from the top.
    if (this.queue[this.index]?.entry.id !== was || this.panes.length === 0) this.start(0);
  }

  /** Starts the current scene's showing `showing` (0 or 1), all its variants from the same seed. */
  private start(showing: number): void {
    this.showing = showing;
    this.accumulator = 0;
    this.tryPanel.hidden = true;
    const current = this.queue[this.index];
    if (!current) {
      this.panes = [];
      const empty = element("div", "empty", this.state.text === null ? `No PLAY.md to read (${this.state.why ?? "unknown"}).` : "Nothing open to show: no open play item names a scene.");
      for (const child of [...this.stage.children]) if (!child.classList.contains("recorder")) child.remove();
      this.stage.prepend(empty);
      this.idLine.textContent = "";
      this.titleLine.textContent = "Demo reel";
      this.countLine.textContent = "";
      this.captionLine.textContent = "";
      this.setButtons();
      return;
    }
    const { entry, scene } = current;
    this.idLine.textContent = entry.id;
    this.titleLine.textContent = entry.title;
    this.countLine.textContent = `${this.index + 1} of ${this.queue.length}`;
    this.tryPanel.textContent = entry.body || "(no text)";
    this.panes = scene.variants.map((variant) => {
      const canvas = element("canvas");
      return { run: new SceneRun(scene, variant), canvas, renderer: new Renderer(canvas), fade: new LookFade() };
    });
    const halves = this.panes.map((pane) => {
      const half = element("div", "pane");
      half.append(pane.canvas);
      if (scene.variants.length > 1) half.append(element("div", "label", pane.run.variant.label));
      return half;
    });
    // A recording under way keeps its own canvas over whatever plays below it.
    for (const child of [...this.stage.children]) if (!child.classList.contains("recorder")) child.remove();
    this.stage.prepend(...halves);
    this.setButtons();
  }

  /** Called every frame while open: steps every variant in step, draws them, and moves on when a scene is done. */
  update(frameSeconds: number): void {
    if (!this.open_) return;
    const seconds = Math.min(MAX_FRAME, frameSeconds);
    if (this.undo) {
      this.undo.left -= seconds;
      if (this.undo.left <= 0) {
        this.undo = null;
        this.showStatus();
      }
    }
    const first = this.panes[0];
    if (!first) return;
    // Writing a comment holds the scene still, and so does recording one.
    const holding = !this.commentPanel.hidden || this.recording !== null;
    if (!holding) {
      this.accumulator += seconds;
      while (this.accumulator >= TICK) {
        for (const pane of this.panes) pane.run.step();
        this.accumulator -= TICK;
      }
    }
    if (this.recording === null) for (const pane of this.panes) drawPane(pane, holding ? 1 : this.accumulator / TICK, holding ? 0 : seconds);
    this.captionLine.textContent = first.run.caption() ?? "";
    if (!first.run.over || holding) return;
    // Twice, then the next; the mouse over the page keeps the one it is on.
    const next = this.showing + 1;
    if (next < SHOWINGS || this.hovered || this.queue.length <= 1) this.start(next < SHOWINGS ? next : 0);
    else {
      this.index = (this.index + 1) % this.queue.length;
      this.start(0);
    }
  }

  private setButtons(): void {
    const has = this.queue[this.index] !== undefined;
    const off = !this.state.vibeview || this.busy;
    this.passButton.disabled = !has || off;
    this.commentButton.disabled = !has || off;
    this.laterButton.disabled = !has;
    this.tryButton.disabled = !has;
    this.recordButton.disabled = !has || this.recording !== null;
    this.undoButton.hidden = this.undo === null;
    this.undoButton.disabled = off;
    const why = this.state.vibeview ? "" : `Pass and Comment are off: ${this.state.why ?? "vibeview isn't running"}`;
    this.passButton.title = why;
    this.commentButton.title = why;
  }

  private showStatus(message?: string, bad = false): void {
    this.status.classList.toggle("bad", bad || (!message && !this.state.vibeview));
    this.status.textContent = message ?? (this.state.vibeview ? "" : `Pass and Comment are off: ${this.state.why ?? "vibeview isn't running"}.`);
    this.setButtons();
  }

  /** Sends an op through the dev server to vibeview; on a version conflict, reads again and tries once more. */
  private async send(op: { op: "pass" | "reopen" | "off"; id: string; text?: string }): Promise<boolean> {
    this.busy = true;
    this.setButtons();
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const answer = await fetch("/__play", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...op, baseVersion: this.state.version }),
        });
        if (answer.status === 409 && attempt === 0) {
          await this.refresh();
          continue;
        }
        const body = (await answer.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!answer.ok || !body.ok) {
          this.showStatus(`${op.op} ${op.id} failed: ${body.error ?? answer.status}`, true);
          return false;
        }
        return true;
      }
      return false;
    } catch (error) {
      this.showStatus(`${op.op} ${op.id} failed: ${String(error)}`, true);
      return false;
    } finally {
      this.busy = false;
      this.setButtons();
    }
  }

  /**
   * Records one showing of a scene, open play item or not, and hands it to the dev server. How it went
   * is on the status line and in the console, where an agent reads it.
   */
  async record(id: string): Promise<void> {
    if (this.recording !== null) return;
    const host = element("div", "recorder");
    try {
      const scene = sceneById(id);
      if (!scene) throw new Error("there is no scene by that id");
      this.recording = id;
      this.stage.append(host);
      const recorded = await recordScene(scene, host, (done) => this.showStatus(`Recording ${id}: ${Math.round(done * 100)} %`));
      const saved = await saveRecording(id, recorded);
      const message = `Recorded ${saved.file}, ${saved.seconds} s at ${saved.fps} frames a second.`;
      console.log(`reel: ${message}`);
      this.recording = null;
      this.showStatus(message);
    } catch (error) {
      const message = `Recording ${id} failed: ${error instanceof Error ? error.message : String(error)}`;
      console.error(`reel: ${message}`);
      this.recording = null;
      this.showStatus(message, true);
    } finally {
      host.remove();
    }
  }

  private async pass(): Promise<void> {
    const current = this.queue[this.index];
    if (!current || !(await this.send({ op: "pass", id: current.entry.id }))) return;
    this.undo = { id: current.entry.id, left: UNDO_SECONDS };
    await this.refresh();
    this.showStatus(`Passed ${current.entry.id}.`);
  }

  private async reopen(): Promise<void> {
    const undo = this.undo;
    if (!undo || !(await this.send({ op: "reopen", id: undo.id }))) return;
    this.undo = null;
    await this.refresh();
    this.rebuild(undo.id);
    this.showStatus(`Reopened ${undo.id}.`);
  }

  private async comment(): Promise<void> {
    const current = this.queue[this.index];
    const text = this.commentText.value.trim();
    if (!current || !text) return;
    if (!(await this.send({ op: "off", id: current.entry.id, text }))) return;
    this.commentText.value = "";
    this.commentPanel.hidden = true;
    await this.refresh();
    this.showStatus(`${current.entry.id} marked off, with your note in the inbox.`);
  }
}
