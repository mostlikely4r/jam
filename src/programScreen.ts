import { computerBudget, devNoLimit, programsUse, runningBudget, shortOf, tweakMounts, type Budget, type MountId } from "./fitting";
import { partOf, type PartId } from "./parts";
import { needsMet, pickOf, programDef, PROGRAM_PARTS, tweaksOf, type ProgramTweak } from "./programs";
import { partIcon } from "./icons";
import { setTip } from "./tooltip";
import type { Sim } from "./sim";

/** What a program takes of the computer, as "2 CPU, 1 RAM". */
export function costText(id: PartId): string {
  const use = programsUse([id]);
  return `${use.cpu} CPU, ${use.ram} RAM`;
}

/** What's short for a program to load, as "needs 2 more RAM" or "needs 1 more CPU and 2 more RAM"; "" when nothing is. */
export function shortText(short: Budget): string {
  const parts = [short.cpu > 0 ? `${short.cpu} more CPU` : "", short.ram > 0 ? `${short.ram} more RAM` : ""].filter(Boolean);
  return parts.length > 0 ? `needs ${parts.join(" and ")}` : "";
}

/**
 * The program screen (K, `docs/computer-plan.md`): the computer's CPU and RAM as bars, the
 * loaded programs in load order, the owned ones not loaded with what each would take, and each
 * program's tweaks inline. Clicking a program loads or unloads it where fitting happens; its
 * tweaks change anywhere.
 */
export class ProgramScreen {
  shown = false;
  private state = "";
  /** Why the last click was refused, shown until the next one. */
  private message = "";

  constructor(
    private readonly box: HTMLDivElement,
    readonly sim: Sim,
  ) {}

  toggle(): void {
    this.shown = !this.shown;
    this.message = "";
    this.sim.discovered.add("used:programs");
  }

  close(): void {
    this.shown = false;
  }

  /** Rebuilds the screen when what it shows has changed. */
  update(): void {
    const { sim } = this;
    const { ship } = sim;
    const state = this.shown
      ? JSON.stringify([
          this.message,
          sim.fitsHere(ship),
          ship.programs,
          [...ship.software],
          [...ship.parts].filter((id) => programDef(id)),
          ship.tweaks,
          computerBudget(ship),
          runningBudget(ship),
          // A tweak that repeats per mount has a row for each mount holding its kind of part.
          Object.values(ship.fit).map((module) => module?.part ?? ""),
        ])
      : "closed";
    if (state === this.state) return;
    this.state = state;
    this.box.hidden = !this.shown;
    if (!this.shown) return;
    this.box.replaceChildren(...this.content());
  }

  private redraw(): void {
    this.state = "";
  }

  private content(): HTMLElement[] {
    const { sim } = this;
    const { ship } = sim;
    const out: HTMLElement[] = [];
    const title = document.createElement("h2");
    title.textContent = "Programs";
    out.push(title);
    out.push(...this.bars());
    const message = document.createElement("p");
    message.className = this.message ? "refused" : "hint";
    message.textContent = this.message || (sim.fitsHere(ship) ? "Click a program to load or unload it" : "Load programs in a dock");
    out.push(message);
    const loaded = document.createElement("div");
    loaded.className = "list";
    for (const id of ship.programs) loaded.append(this.row(id, true));
    if (ship.programs.length === 0) loaded.append(this.note("Nothing loaded"));
    out.push(this.heading("Loaded"), loaded);
    const spare = PROGRAM_PARTS.filter((part) => ship.software.has(part.id) && !ship.programs.includes(part.id));
    const owned = document.createElement("div");
    owned.className = "list";
    for (const part of spare) owned.append(this.row(part.id, false));
    if (ship.software.size === 0) owned.append(this.note("No programs yet. They're sold in the dock shop, and they stay with you, whatever ship you fly."));
    else if (spare.length === 0) owned.append(this.note("Every program you own is loaded"));
    out.push(this.heading("Owned, not loaded"), owned);
    return out;
  }

  /** The CPU and RAM bars, used of total, or why there's nothing to run programs on. */
  private bars(): HTMLElement[] {
    const { ship } = this.sim;
    if (devNoLimit(ship)) return [this.note("CPU and RAM ignored (dev switch)")];
    const budget = computerBudget(ship);
    const running = runningBudget(ship);
    const use = programsUse(ship.programs);
    const out: HTMLElement[] = [];
    for (const key of ["cpu", "ram"] as const) {
      const bar = document.createElement("div");
      bar.className = "bar";
      const label = document.createElement("span");
      label.textContent = `${key.toUpperCase()} ${use[key]} of ${budget[key]}`;
      const track = document.createElement("div");
      track.className = "track";
      const fill = document.createElement("div");
      fill.style.width = `${budget[key] > 0 ? Math.min(100, (use[key] / budget[key]) * 100) : 0}%`;
      track.append(fill);
      bar.append(label, track);
      out.push(bar);
    }
    if (budget.cpu === 0 && budget.ram === 0) out.push(this.warn("No computer: nothing can be loaded"));
    else if (running.cpu === 0 && running.ram === 0) out.push(this.warn("Computer down: nothing runs until it's repaired"));
    return out;
  }

  /** One program: its icon, name and cost, a warning when it can't do its job, and its tweaks. */
  private row(id: PartId, loaded: boolean): HTMLElement {
    const { sim } = this;
    const { ship } = sim;
    const part = partOf(id);
    const row = document.createElement("div");
    row.className = `program${loaded ? " loaded" : ""}${loaded && !ship.parts.has(id) ? " down" : ""}`;
    const head = document.createElement("div");
    head.className = "head";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = part.label;
    const cost = document.createElement("span");
    cost.className = "cost";
    cost.textContent = costText(id);
    head.append(partIcon(part, 18), name, cost);
    row.append(head);
    const short = loaded ? "" : shortText(shortOf(ship, id));
    if (short) row.append(this.warn(short));
    const missing = (programDef(id)?.needs ?? []).filter((need) => !ship.programs.includes(need as PartId));
    if (loaded && !needsMet(id, ship.programs)) row.append(this.warn(`Needs ${missing.map((need) => partOf(need as PartId).label).join(" and ")} loaded`));
    setTip(head, () => `${part.description}${sim.fitsHere(ship) ? `\nClick to ${loaded ? "unload" : "load"} it` : ""}`);
    head.addEventListener("click", () => {
      if (!sim.fitsHere(ship)) this.message = "Load programs in a dock";
      else if (sim.setProgram(ship, id, !loaded)) this.message = "";
      else this.message = loaded ? "It can't come out here" : `${part.label} ${short || "can't load here"}`;
      this.redraw();
    });
    for (const tweak of tweaksOf(id)) row.append(...this.tweakRows(id, tweak));
    return row;
  }

  /** A tweak's option pickers: one row, or one per mount it covers ("Fires: Turret gun"). */
  private tweakRows(id: PartId, tweak: ProgramTweak): HTMLElement[] {
    const { ship } = this.sim;
    if (!tweak.each) return [this.tweakRow(id, tweak, tweak.name)];
    const mounts = tweakMounts(ship, tweak);
    if (mounts.length === 0) return [this.note(`${tweak.name}: ${tweak.each === "gun" ? "no guns fitted" : "nothing it applies to is fitted"}`)];
    return mounts.map((mount) => this.tweakRow(id, tweak, `${tweak.name}: ${mount.name}`, mount.id));
  }

  private tweakRow(id: PartId, tweak: ProgramTweak, label: string, mount?: MountId): HTMLElement {
    const { sim } = this;
    const { ship } = sim;
    const row = document.createElement("div");
    row.className = "tweak";
    const name = document.createElement("span");
    name.textContent = label;
    row.append(name);
    const picked = pickOf(ship.tweaks, id, tweak.id, mount);
    for (const option of tweak.options) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = option.name;
      if (option.id === picked) button.className = "on";
      button.addEventListener("click", () => {
        sim.setTweak(ship, id, tweak.id, option.id, mount);
        button.blur();
        this.redraw();
      });
      row.append(button);
    }
    return row;
  }

  private heading(text: string): HTMLHeadingElement {
    const h = document.createElement("h3");
    h.textContent = text;
    return h;
  }

  private note(text: string): HTMLParagraphElement {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }

  private warn(text: string): HTMLParagraphElement {
    const p = this.note(text);
    p.className = "warn";
    return p;
  }
}
