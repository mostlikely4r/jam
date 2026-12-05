import { ACTOR_KINDS, actorName, loopInput, priceLadder, stationName, type ActorKind, type Flow, type FlowMeter } from "../flowMeter";
import { itemDef } from "../items";
import { LOOP_ACTORS, runLoop, type LoopAnswer, type LoopInput, type Said } from "../loop";
import { partOf, type PartId } from "../parts";
import { isGood } from "../pricing";
import type { Sim } from "../sim";
import { copyLoopInput, number, sliderRange, used, whatIfText } from "../whatIf";

/**
 * Dev only: the Flow page (`docs/flow-view-plan.md`, steps 3 and 6). Who sends which goods to whom and
 * for how much, what each actor has left over, whether the ore and fuel loop feeds itself, and what each
 * good goes for. It reads and never writes: the what-if sliders try numbers on `src/loop.ts` alone, and
 * go nowhere near the game or a file. Opening it switches the flow meter on, and the meter stays on
 * until the game is reloaded. The world runs on behind it.
 */

/** Seconds between redraws, real time. */
const REDRAW_SECONDS = 1;
/** The most arrows drawn between two actors: the widest. The rest are counted. */
const MOST_ARROWS = 5;
/** Pixels between two arrows that join the same two actors. */
const ARROW_GAP = 24;

const STYLE = `
  #flow { position: fixed; inset: 0; z-index: 50; display: flex; flex-direction: column;
          background: #05070d; color: #cfd8e6; font: 12px/1.45 ui-monospace, Consolas, monospace; }
  #flow[hidden] { display: none; }
  #flow header { flex: none; display: flex; gap: 14px; align-items: baseline; padding: 12px 16px;
                 border-bottom: 1px solid #1e2a3d; background: #0b0f18; flex-wrap: wrap; }
  #flow h1 { margin: 0; font-size: 13px; letter-spacing: 3px; color: #8fb4ff; text-transform: uppercase; font-weight: normal; }
  #flow header p { margin: 0; color: #e3c78f; flex: 1; min-width: 20ch; }
  #flow button, #flow select { background: #1a2233; color: #cfd8e6; border: 1px solid #33405a; padding: 3px 8px; font: inherit; cursor: pointer; }
  #flow button:hover { background: #26324a; }
  #flow .body { flex: 1; overflow: auto; padding: 12px 16px 32px; }
  #flow svg { display: block; width: 100%; max-width: 1200px; margin: 0 auto; }
  #flow .tables { display: flex; flex-wrap: wrap; gap: 12px 40px; align-items: flex-start; }
  #flow h2 { margin: 14px 0 6px; font-size: 12px; letter-spacing: 2px; color: #8fe3a1; text-transform: uppercase; font-weight: normal; }
  #flow table { border-collapse: collapse; }
  #flow th { color: #7f8ba0; font-weight: normal; text-align: right; }
  #flow th, #flow td { padding: 2px 10px 2px 0; text-align: right; }
  #flow th:first-child, #flow td:first-child { text-align: left; }
  #flow .says { color: #7f8ba0; margin: 2px 0 6px; max-width: 80ch; }
  #flow .bad { color: #ff7a7a; }
  #flow .whatif { max-width: 1200px; margin: 20px auto 0; border-top: 1px solid #33405a; padding-top: 10px; }
  #flow .whatif[hidden] { display: none; }
  #flow .whatif .row { display: flex; gap: 8px; align-items: center; }
  #flow .group { margin: 12px 0 0; }
  #flow .group h3 { margin: 0 0 4px; font-size: 11px; letter-spacing: 2px; color: #7f8ba0; text-transform: uppercase; font-weight: normal; }
  #flow .spin { display: flex; align-items: center; gap: 8px; }
  #flow .spin span { width: 28ch; }
  #flow .spin input[type=range] { flex: 0 1 260px; }
  #flow .spin input[type=number] { width: 9ch; background: #1a2233; color: #cfd8e6; border: 1px solid #33405a; padding: 1px 4px; font: inherit; }
  #flow .spin input[hidden] { display: none; }
`;

/** Where each kind of actor stands in the diagram. */
const PLACES: Partial<Record<ActorKind, { x: number; y: number; label: string }>> = {
  hole: { x: 90, y: 250, label: "Hole" },
  hauler: { x: 370, y: 250, label: "Haulers" },
  station: { x: 680, y: 250, label: "Stations" },
  factory: { x: 1010, y: 90, label: "Factories" },
  miner: { x: 1010, y: 410, label: "Miners" },
  defender: { x: 560, y: 480, label: "Defenders" },
  player: { x: 800, y: 480, label: "You" },
};
/** The ones drawn even with nothing moving. */
const ALWAYS: ActorKind[] = ["hole", "hauler", "station", "factory", "miner"];
const NODE = { width: 92, height: 40 };

const COLORS = ["#8fb4ff", "#8fe3a1", "#e3c78f", "#d79bff", "#7fd9e0", "#ff9f7a", "#f2a0c4"];

export class FlowPage {
  private readonly root: HTMLDivElement;
  private readonly note = el("p", "");
  private readonly time: HTMLButtonElement;
  private readonly pick = document.createElement("select");
  private readonly body = el("div", "body");
  /** The diagram and the tables: replaced each redraw, so the what-if panel below keeps its sliders. */
  private readonly content = el("div", "");
  private readonly whatButton: HTMLButtonElement;
  private readonly whatSays = el("p", "says");
  private whatPanel: HTMLDivElement | null = null;
  private whatRows: HTMLDivElement | null = null;
  private whatAnswer: HTMLDivElement | null = null;
  /** The numbers the sliders edit: a copy of the measured input, taken when the panel opens or resets. */
  private what: LoopInput | null = null;
  /** The measured input that copy started from, for the sliders' reach. */
  private whatMeasured: LoopInput | null = null;
  /** The measured answer the copy started from, for the what-if to stand beside. */
  private beside: LoopAnswer | null = null;  /** The clock when the copy was taken. */
  private whatAt = 0;
  /** What the copy's numbers were measured over: how many game minutes, and whether fuel was on. */
  private whatNote = "";
  /** What **Copy numbers** said it did. */
  private copied = "";
  private wait = 0;
  private good = "";

  constructor(
    private readonly sim: Sim,
    private readonly game: { closed(): void; time(): string; faster(): void },
  ) {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);
    this.root = el("div", "");
    this.root.id = "flow";
    this.root.hidden = true;
    const title = document.createElement("h1");
    title.textContent = "Flow";
    this.pick.addEventListener("change", () => {
      this.good = this.pick.value;
      this.render();
    });
    this.time = button("", () => {
      this.game.faster();
      this.render();
    });
    this.whatButton = button("What if", () => this.toggleWhatIf());
    const header = document.createElement("header");
    header.append(title, this.note, this.pick, this.time, this.whatButton, button("Close (Esc)", () => this.close()));
    this.root.append(header, this.body);
    this.body.append(this.content);
    document.body.append(this.root);
    // The game runs on behind the page: what is clicked or scrolled here is not for it.
    for (const type of ["mousedown", "mouseup", "click", "dblclick", "wheel", "contextmenu", "pointerdown", "pointerup"]) {
      this.root.addEventListener(type, (event) => event.stopPropagation());
    }
    window.addEventListener("keydown", (event) => {
      if (!this.isOpen || event.code !== "Escape") return;
      // This Esc closes the page and does nothing else: it would open the pause menu too.
      event.stopImmediatePropagation();
      this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    if (!this.sim.flowMeter) this.sim.meterFlow();
    this.root.hidden = false;
    this.render();
  }

  close(): void {
    this.root.hidden = true;
    this.game.closed();
  }

  /** Called each frame: redraws now and then while it's open. */
  update(seconds: number): void {
    if (!this.isOpen) return;
    this.wait -= seconds;
    if (this.wait <= 0) this.render();
  }

  private render(): void {
    this.wait = REDRAW_SECONDS;
    const { sim } = this;
    const meter = sim.flowMeter;
    if (!meter) return;
    const flows = meter.flows(sim.now);
    const input = loopInput(sim, meter);
    const answer = runLoop(input);
    this.note.textContent = this.measureNote(sim.now);
    this.time.textContent = this.game.time();
    this.fillPick(flows);
    const scroll = this.body.scrollTop;
    const tables = el("div", "tables");
    tables.append(this.lines(meter), this.loop(input, answer), this.ladder(input), this.hole(meter, flows), this.carry(), this.debt());
    this.content.replaceChildren(this.diagram(flows), tables);
    this.body.scrollTop = scroll;
  }

  /**
   * The what-if panel (`docs/flow-view-plan.md`, step 6): the measured numbers as sliders, the loop run
   * again on tried ones beside it. Nothing here writes to the game or a file.
   */
  private toggleWhatIf(): void {
    if (this.whatPanel && !this.whatPanel.hidden) {
      this.whatPanel.hidden = true;
      this.whatButton.textContent = "What if";
      return;
    }
    const meter = this.sim.flowMeter;
    if (!meter) return;
    if (!this.whatPanel) this.buildWhatIf();
    this.takeWhatIf(loopInput(this.sim, meter));
    this.whatPanel!.hidden = false;
    this.whatButton.textContent = "Hide what if";
    this.whatPanel!.scrollIntoView({ block: "start" });
  }

  /** The panel's frame, made once: only the answer and the sliders under it are replaced. */
  private buildWhatIf(): void {
    const panel = el("div", "whatif");
    const title = document.createElement("h2");
    title.textContent = "What if";
    const row = el("div", "row");
    row.append(
      button("Back to measured", () => {
        const meter = this.sim.flowMeter;
        if (meter) this.takeWhatIf(loopInput(this.sim, meter));
      }),
      button("Copy numbers", () => void this.copyWhatIf()),
    );
    this.whatAnswer = el("div", "answer");
    this.whatRows = el("div", "rows");
    panel.append(title, row, this.whatSays, this.whatAnswer, this.whatRows);
    this.whatPanel = panel;
    this.body.append(panel);
  }

  /** What the page's header says the numbers were measured over: how long, and whether fuel was on. */
  private measureNote(at: number): string {
    const { sim } = this;
    const meter = sim.flowMeter;
    const minutes = meter ? Math.floor(meter.measured(at) / 60) : 0;
    const notes = [
      meter?.settled(at) ? `The last ${minutes} game minutes, as an hour's worth` : `Measured ${minutes} game minutes so far: rough until 10 are in`,
      ...(sim.tuning.fuel ? [] : ["fuel is OFF in the dev panel, so nothing burns any"]),
    ];
    return notes.join("; ");
  }

  /** The sliders start again from these numbers, which they never write back to. */
  private takeWhatIf(measured: LoopInput): void {
    this.what = copyLoopInput(measured);
    this.whatMeasured = measured;
    this.whatAt = this.sim.now;
    this.whatNote = `${this.measureNote(this.sim.now)}${this.sim.tuning.fuel ? ", fuel on" : ""}`;
    this.copied = "";
    // The measured side is the one the copy started from, so the two columns differ only by the
    // sliders, however long the world runs on behind the page.
    this.beside = runLoop(measured);
    this.fillWhatIfRows();
    this.fillWhatIfAnswer();
  }

  /** A slider for each number `runLoop` reads: prices, recipes, what a miner burns, a round trip. */
  private fillWhatIfRows(): void {
    const { what, whatMeasured: measured, whatRows: rows } = this;
    if (!what || !measured || !rows) return;
    const groups: HTMLElement[] = [];
    const group = (title: string): HTMLElement => {
      const made = el("div", "group");
      const head = document.createElement("h3");
      head.textContent = title;
      made.append(head);
      groups.push(made);
      return made;
    };
    const changed = () => this.fillWhatIfAnswer();

    // Prices: what the hole and a station pay and ask for one of each good. A good nobody trades has
    // no number, and the box is where a tried one goes.
    const hole = group("What the hole pays and asks, for one");
    const station = group("What a station pays and asks, for one");
    what.goods.forEach((good, i) => {
      for (const side of ["pays", "asks"] as const) {
        hole.append(
          spin(`${good.id} · hole ${side}`, measured.goods[i].hole[side], good.hole[side], (value) => void (good.hole[side] = value), changed),
        );
        station.append(
          spin(`${good.id} · station ${side}`, measured.goods[i].station[side], good.station[side], (value) => void (good.station[side] = value), changed),
        );
      }
    });

    const recipes = group("What makes what, and how much at a time");
    what.recipes.forEach((recipe, i) => {
      const from = measured.recipes[i];
      recipe.inputs.forEach((input, j) => {
        recipes.append(spin(`${recipe.makes} · ${input.item} in`, from.inputs[j]?.n ?? null, input.n, (value) => void (input.n = value ?? 0), changed));
      });
      recipes.append(spin(`${recipe.makes} · made at a time`, from.yields ?? null, recipe.yields ?? 1, (value) => void (recipe.yields = value ?? 1), changed));
    });

    const burned = group("What a miner burns, for each ore mined");
    burned.append(spin("fuel an ore", measured.perOre.fuel, what.perOre.fuel, (value) => void (what.perOre.fuel = value), changed));
    burned.append(spin("ammo boxes an ore", measured.perOre.ammo, what.perOre.ammo, (value) => void (what.perOre.ammo = value), changed));

    const trip = group("A hauler's round trip to the hole");
    trip.append(spin("fuel burned", measured.trip.fuel, what.trip.fuel, (value) => void (what.trip.fuel = value), changed));
    trip.append(spin("goods taken down", measured.trip.down, what.trip.down, (value) => void (what.trip.down = value), changed));
    trip.append(spin("goods brought back", measured.trip.up, what.trip.up, (value) => void (what.trip.up = value), changed));

    rows.replaceChildren(...groups);
  }

  /** The loop's answer on the tried numbers, beside the measured one. */
  private fillWhatIfAnswer(): void {
    const { what, whatAnswer: answer, beside: now } = this;
    if (!what || !answer || !now) return;
    const iffy = runLoop(what);
    const cell = (said: Said, badBelow = true): Cell =>
      said.value === null ? { text: "can't say", why: said.why } : { text: number(said.value), bad: badBelow && said.value < 0 };
    const loop: Cell[][] = [
      ["Surplus", cell(now.surplus), cell(iffy.surplus)],
      ...LOOP_ACTORS.map((actor): Cell[] => [`  of it: ${actor}`, cell(now.shares[actor]), cell(iffy.shares[actor])]),
      ["Load down that breaks even", cell(now.breakEvenLoad), cell(iffy.breakEvenLoad)],
      ["Ore that goes into ammo", cell(now.oreToAmmo, false), cell(iffy.oreToAmmo, false)],
      ["Fuel a miner can afford an ore", cell(now.minerFuelLimit), cell(iffy.minerFuelLimit)],
    ];
    const goods = what.goods.map((good, i): Cell[] => {
      const was = now.goods[i];
      const tried = iffy.goods[i];
      return [
        good.id,
        beside(was.cost, tried.cost),
        beside(was.atHole, tried.atHole),
        beside(was.holeAdds, tried.holeAdds),
        beside(was.stationMargin, tried.stationMargin),
        { text: `${used(was.bestUse)} → ${used(tried.bestUse)}` },
      ];
    });
    answer.replaceChildren(
      section(
        "The loop, for each ore mined",
        [table(["", "Measured", "What if"], loop)],
        "The numbers the sliders started from, and `src/loop.ts` run again on the tried ones. The shares add up to the surplus.",
      ),
      section(
        "Each good, for one",
        [table(["", "Costs to make", "Hole pays", "Adds at the hole", "A station's margin", "Best use"], goods)],
        "Measured → what if. Costs are the ingredients at what stations ask.",
      ),
    );
    const minutes = Math.floor((this.sim.now - this.whatAt) / 60);
    const when = minutes <= 0 ? "just now" : `${minutes} game minutes ago`;
    this.whatSays.textContent = [
      `The sliders started from the measured numbers ${when}, and never write to the game or a file.`,
      "A box with no number is one nobody trades: type one to try it, empty it to try none.",
      this.copied,
    ]
      .filter(Boolean)
      .join(" ");
  }

  /** **Copy numbers**: the tried numbers and their answer as text, to bring to the price talk. */
  private async copyWhatIf(): Promise<void> {
    const { what } = this;
    if (!what) return;
    const text = whatIfText(what, runLoop(what), this.whatNote);
    try {
      await navigator.clipboard.writeText(text);
      this.copied = "Copied to the clipboard.";
    } catch {
      this.copied = "Could not copy: the clipboard isn't open to the page.";
    }
    this.fillWhatIfAnswer();
  }

  /** All goods, or one that moves. Left alone while it's being used, so it doesn't close under the mouse. */
  private fillPick(flows: Flow[]): void {
    if (document.activeElement === this.pick && this.pick.options.length > 0) return;
    const ids = [...new Set(flows.filter((flow) => itemDef(flow.good)).map((flow) => flow.good))];
    if (this.good && !ids.includes(this.good)) ids.push(this.good);
    this.pick.replaceChildren(new Option("All goods", ""), ...ids.sort().map((id) => new Option(labelOf(id), id)));
    this.pick.value = this.good;
  }

  /** The diagram: an arrow for each good between two kinds of actor, as wide as the amount an hour. */
  private diagram(flows: Flow[]): SVGElement {
    const picture = svg("svg", { viewBox: "0 0 1100 530" });
    const arrows = new Map<string, { good: string; from: ActorKind; to: ActorKind; amount: number; credits: number }>();
    for (const flow of flows) {
      // Goods only, and only between actors: services are in the lines, and what a hole makes or sinks in its balance.
      const shown = this.good ? flow.good === this.good : isGood(flow.good as PartId);
      if (!shown || flow.amount <= 0 || !PLACES[flow.from.kind] || !PLACES[flow.to.kind] || flow.from.kind === flow.to.kind) continue;
      const key = `${flow.good}|${flow.from.kind}|${flow.to.kind}`;
      const arrow = arrows.get(key) ?? { good: flow.good, from: flow.from.kind, to: flow.to.kind, amount: 0, credits: 0 };
      arrow.amount += flow.amount;
      arrow.credits += flow.credits;
      arrows.set(key, arrow);
    }
    const all = [...arrows.values()].sort((a, b) => b.amount - a.amount);
    const most = all[0]?.amount ?? 1;
    const goods = [...new Set(all.map((arrow) => arrow.good))].sort();
    const pairs = new Map<string, typeof all>();
    for (const arrow of all) {
      const key = [arrow.from, arrow.to].sort().join("|");
      pairs.set(key, [...(pairs.get(key) ?? []), arrow]);
    }
    const labels: SVGElement[] = [];
    for (const pair of pairs.values()) {
      const drawn = pair.slice(0, MOST_ARROWS);
      const [first, second] = [drawn[0].from, drawn[0].to].sort() as ActorKind[];
      const a = PLACES[first]!;
      const b = PLACES[second]!;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const gap = { x: -along.y * ARROW_GAP, y: along.x * ARROW_GAP };
      // Where the line leaves a node's box, with room for the arrow's head.
      const edge = Math.min(NODE.width / 2 / Math.max(Math.abs(along.x), 1e-9), NODE.height / 2 / Math.max(Math.abs(along.y), 1e-9)) + 12;
      drawn.forEach((arrow, i) => {
        const side = i - (drawn.length - 1) / 2;
        const ends = [
          { x: a.x + along.x * edge + gap.x * side, y: a.y + along.y * edge + gap.y * side },
          { x: b.x - along.x * edge + gap.x * side, y: b.y - along.y * edge + gap.y * side },
        ];
        if (arrow.from !== first) ends.reverse();
        const [from, to] = ends;
        const way = arrow.from === first ? 1 : -1;
        const color = COLORS[goods.indexOf(arrow.good) % COLORS.length];
        const width = 1 + 9 * (arrow.amount / most);
        const head = 6 + width / 2;
        const tip = { x: to.x + along.x * way * 8, y: to.y + along.y * way * 8 };
        picture.append(
          svg("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y, stroke: color, "stroke-width": width, opacity: 0.75 }),
          svg("polygon", {
            points: [tip, { x: to.x - along.y * head, y: to.y + along.x * head }, { x: to.x + along.y * head, y: to.y - along.x * head }].map((p) => `${p.x},${p.y}`).join(" "),
            fill: color,
          }),
        );
        const each = arrow.credits > 0 ? ` @${number(arrow.credits / arrow.amount)}` : "";
        const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        const text = svg("text", { x: middle.x, y: middle.y + 4, fill: color, "font-size": 12, "text-anchor": "middle" });
        text.textContent = `${labelOf(arrow.good)} ${number(arrow.amount)}${each}`;
        // On a patch of the page's own colour, so the line doesn't run through the words.
        const wide = text.textContent.length * 7.2 + 8;
        labels.push(svg("rect", { x: middle.x - wide / 2, y: middle.y - 8, width: wide, height: 16, fill: "#05070d" }), text);
      });
      if (pair.length > drawn.length) {
        const side = drawn.length / 2 + 0.3;
        const text = svg("text", { x: (a.x + b.x) / 2 + gap.x * side, y: (a.y + b.y) / 2 + gap.y * side + 4, fill: "#7f8ba0", "font-size": 11, "text-anchor": "middle" });
        text.textContent = `and ${pair.length - drawn.length} smaller`;
        labels.push(text);
      }
    }
    for (const kind of ACTOR_KINDS) {
      const place = PLACES[kind];
      if (!place || !(ALWAYS.includes(kind) || all.some((arrow) => arrow.from === kind || arrow.to === kind))) continue;
      const text = svg("text", { x: place.x, y: place.y + 4, fill: "#cfd8e6", "font-size": 13, "text-anchor": "middle" });
      text.textContent = place.label;
      picture.append(
        svg("rect", { x: place.x - NODE.width / 2, y: place.y - NODE.height / 2, width: NODE.width, height: NODE.height, rx: 6, fill: "#0b0f18", stroke: "#33405a" }),
        text,
      );
    }
    picture.append(...labels);
    if (all.length === 0) {
      const text = svg("text", { x: 525, y: 120, fill: "#7f8ba0", "font-size": 13, "text-anchor": "middle" });
      text.textContent = "Nothing has moved yet";
      picture.append(text);
    }
    return picture;
  }

  /** Each actor's credits: earned, spent, left over. */
  private lines(meter: FlowMeter): HTMLElement {
    const rows = meter.lines(this.sim.now).map((line) => [
      actorName(this.sim, line.actor) + (line.atQuotes ? " *" : ""),
      number(line.in),
      number(line.out),
      { text: number(line.left), bad: line.left < 0 },
    ]);
    return section("Each actor, credits an hour", [table(["", "Earned", "Spent", "Left over"], rows)], "* A factory is paid nothing: what it made less what it took, at its station's prices then.");
  }

  /** The loop test: the surplus for each ore mined, who gets it, and the load that breaks even. */
  private loop(input: LoopInput, answer: LoopAnswer): HTMLElement {
    const said = (value: Said, badBelow = true): Cell => (value.value === null ? { text: "can't say", why: value.why } : { text: number(value.value), bad: badBelow && value.value < 0 });
    const limit = answer.minerFuelLimit.value;
    const load = answer.breakEvenLoad.value;
    const burns = input.perOre.fuel;
    const { down } = input.trip;
    const rows: Cell[][] = [
      ["Surplus", said(answer.surplus)],
      ...LOOP_ACTORS.map((actor): Cell[] => [`  of it: ${actor}`, said(answer.shares[actor])]),
      ["Load down that breaks even", said(answer.breakEvenLoad)],
      ["  real load down", { text: measured(down), bad: load !== null && down !== null && down < load }],
      ["  real load back", measured(input.trip.up)],
      ["  fuel burned a round trip", measured(input.trip.fuel)],
      ["Fuel a miner can afford an ore", said(answer.minerFuelLimit)],
      ["  fuel it burns an ore", { text: measured(burns), bad: limit !== null && burns !== null && burns > limit }],
      ["Ammo boxes an ore", measured(input.perOre.ammo)],
      ["  ore that goes into them", said(answer.oreToAmmo, false)],
    ];
    const reasons = [...new Set([answer.surplus, answer.breakEvenLoad, answer.minerFuelLimit, ...Object.values(answer.shares)].flatMap((each) => (each.value === null ? [each.why] : [])))];
    const why = reasons.length > 0 ? ` Can't say: ${reasons.join("; ")}.` : "";
    return section("The loop, for each ore mined", [table(["", ""], rows)], `If all the ore ammo leaves went to the hole, at today's loads: what the hole pays for it, less what it's paid for the fuel burned. The shares add up to it.${why}`);
  }

  /** What each good costs to make, what stations pay now, and what the hole pays. */
  private ladder(input: LoopInput): HTMLElement {
    const answer = runLoop(input);
    const rows = priceLadder(this.sim).map((rung): Cell[] => {
      const good = answer.goods.find((each) => each.id === rung.id)!;
      const cost = good.cost.value;
      const offers = [rung.station.pays.high, rung.hole.pays].filter((each): each is number => each !== null);
      const loss = cost !== null && offers.length > 0 && cost > Math.max(...offers);
      const outbid = rung.outbid.length > 0;
      const adds = good.holeAdds.value;
      const margin = good.stationMargin.value;
      const use = good.bestUse;
      const pays = rung.station.pays.low === null ? "not bought" : `${number(rung.station.pays.low)} to ${number(rung.station.pays.high!)}`;
      const notes = [
        loss ? "made at a loss" : "",
        outbid ? `the hole outbids ${rung.outbid.map((id) => stationName(this.sim, id)).join(", ")}, short of it` : "",
        adds !== null && adds < 0 ? "worth less at the hole than what's in it" : "",
        margin !== null && margin < 0 ? "stations pay more than the next buyer" : "",
      ].filter(Boolean);
      return [
        { text: labelOf(rung.id), bad: loss || outbid },
        cost === null ? { text: "-", why: good.cost.value === null ? good.cost.why : undefined } : { text: number(cost), bad: loss },
        pays,
        rung.hole.pays === null ? "-" : { text: number(rung.hole.pays), bad: outbid },
        use.use === null ? "-" : use.use === "make" ? `make ${labelOf(use.makes)}` : use.use,
        { text: notes.join("; "), bad: notes.length > 0 },
      ];
    });
    return section("Prices, for one", [table(["", "Costs to make", "Stations pay", "Hole pays", "Best use", ""], rows)], "Costs: the ingredients at what stations ask.");
  }

  /** The hole's credits, and what it makes and sinks. */
  private hole(meter: FlowMeter, flows: Flow[]): HTMLElement {
    const balance = meter.holeBalance(this.sim.now);
    const between = (from: ActorKind, to: ActorKind) =>
      flows
        .filter((flow) => flow.from.kind === from && flow.to.kind === to && flow.amount > 0)
        .map((flow) => `${number(flow.amount)} ${labelOf(flow.good)}`)
        .join(", ") || "nothing";
    const rows: Cell[][] = [
      ["Out, for goods", number(balance.forGoods)],
      ["In, for fuel", number(balance.forFuel)],
      ["In, for anything else", number(balance.forOther)],
      ["Left over", number(balance.left)],
    ];
    return section("The hole, credits an hour", [table(["", ""], rows)], `Made from nothing: ${between("world", "hole")}. Taken out of the world: ${between("hole", "world")}. What the hole gains, the system loses.`);
  }

  /** Each station's carry and the floors it sets (`docs/starter-system-plan.md`, step 2). */
  private carry(): HTMLElement {
    const { sim } = this;
    const one = (value: number | undefined) => (value === undefined ? "none" : (Math.round(value * 10) / 10).toString());
    const rows: Cell[][] = sim.bases
      .filter((base) => !sim.isHole(base))
      .map((base) => {
        const carry = sim.carryOf(base);
        const lanes = sim.lanes.filter((each) => each.haulers > 0 && (each.from === base.id || each.to === base.id));
        const toHole = lanes.filter((each) => sim.isHole(sim.bases.find((other) => other.id === (each.from === base.id ? each.to : each.from))!));
        return [
          stationName(sim, base.id),
          toHole.length === 0 ? { text: "none", bad: true, why: "No hauled lane to a hole: its ore and fuel have no floor" } : one(Math.min(...toHole.map((each) => sim.roundTripFuel(each.id)))),
          one(carry ?? undefined),
          one(sim.priceBounds(base, "ore" as PartId).buyFloor),
          one(sim.priceBounds(base, "ore" as PartId).buyCap),
          one(sim.priceBounds(base, "fuel" as PartId).sellFloor),
        ];
      });
    return section(
      "Carry from the hole",
      [table(["", "Fuel, round trip to the hole", "Carry", "Ore floor", "Pays ore at most", "Fuel at least"], rows)],
      `The carry: a hauler's round trip to the hole, at ${sim.tuning.fuelPrice} a fuel, over ${Math.round(sim.tuning.carryLoadShare * 100)}% of its hold. A station buys and sells ore at no less than the hole's price less it, and sells fuel at no less than the hole's price plus it.`,
    );
  }

  /** Ships below zero, by role, now (`docs/starter-system-plan.md`, step 8). */
  private debt(): HTMLElement {
    const names = { miner: "Miners", hauler: "Lane haulers", defender: "Defenders", player: "You" };
    const rows = this.sim.debtByRole().map((row): Cell[] => [
      names[row.role],
      `${row.inDebt} of ${row.ships}`,
      row.debt > 0 && row.role === "miner" ? { text: number(row.debt), bad: true, why: "Miners in debt: something is too hard for them" } : number(row.debt),
    ]);
    const total = this.sim.debtByRole().reduce((sum, row) => sum + row.debt, 0);
    return section(
      "Debt",
      [table(["", "In debt", "Owed"], rows)],
      `${number(total)} owed in all. A ship below zero still gets fuel, ammo, repairs and docking, on credit, but buys nothing from the shop. Its station was paid in full, so debt is money made; lost ships waiting for their rebuild count with their role.`,
    );
  }
}

type Cell = string | { text: string; bad?: boolean; why?: string };

/** Two answers side by side: what was measured, then what the tried numbers give. */
function beside(now: Said, iffy: Said): Cell {
  const text = (said: Said) => (said.value === null ? "can't say" : number(said.value));
  return {
    text: `${text(now)} → ${text(iffy)}`,
    bad: iffy.value !== null && iffy.value < 0,
    why: iffy.value === null ? iffy.why : now.value === null ? now.why : undefined,
  };
}

/**
 * One number to try: a slider and a box to type it in, or the box alone where there's no number to start
 * from. The slider's reach comes from the measured number, so the tried one can go past it.
 */
function spin(label: string, start: number | null, value: number | null, set: (value: number | null) => void, changed: () => void): HTMLElement {
  const row = el("div", "spin");
  const name = document.createElement("span");
  name.textContent = label;
  const range = document.createElement("input");
  range.type = "range";
  range.min = "0";
  const box = document.createElement("input");
  box.type = "number";
  box.step = "any";
  box.min = "0";
  box.placeholder = "none";
  const round = (value: number) => String(Math.round(value * 100) / 100);
  const reach = (top: number | null) => {
    const { max, step } = sliderRange(Math.max(start ?? 0, top ?? 0));
    range.max = String(max);
    range.step = String(step);
    range.hidden = top === null;
    range.value = String(top ?? 0);
  };
  reach(value);
  box.value = value === null ? "" : round(value);
  range.addEventListener("input", () => {
    const next = Number(range.value);
    set(next);
    box.value = round(next);
    changed();
  });
  box.addEventListener("input", () => {
    const typed = box.value.trim();
    const next = typed === "" || !Number.isFinite(Number(typed)) ? null : Math.max(0, Number(typed));
    set(next);
    reach(next);
    changed();
  });
  row.append(name, range, box);
  return row;
}

const measured = (value: number | null): string => (value === null ? "not yet" : number(value));

const labelOf = (id: string): string => (itemDef(id) ? partOf(id as PartId).label : id);

function el<K extends "div" | "p">(tag: K, className: string): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  return made;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const made = document.createElement("button");
  made.textContent = text;
  made.addEventListener("click", () => {
    onClick();
    made.blur();
  });
  return made;
}

function svg(tag: string, props: Record<string, string | number>): SVGElement {
  const made = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(props)) made.setAttribute(key, String(value));
  return made;
}

function table(heads: string[], rows: Cell[][]): HTMLTableElement {
  const made = document.createElement("table");
  const line = (cells: Cell[], tag: "th" | "td") => {
    const row = made.insertRow();
    for (const cell of cells) {
      const { text, bad, why } = typeof cell === "string" ? { text: cell, bad: false, why: undefined } : cell;
      const box = document.createElement(tag);
      box.textContent = text.replace(/^ {2}/, "\u2003");
      if (bad) box.className = "bad";
      if (why) box.title = why;
      row.append(box);
    }
  };
  if (heads.some(Boolean)) line(heads, "th");
  for (const row of rows) line(row, "td");
  return made;
}

function section(title: string, children: HTMLElement[], says: string): HTMLElement {
  const made = el("div", "");
  const head = document.createElement("h2");
  head.textContent = title;
  const note = el("p", "says");
  note.textContent = says;
  made.append(head, ...children, note);
  return made;
}
