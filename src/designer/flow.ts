import { ACTOR_KINDS, actorName, loopInput, priceLadder, stationName, type ActorKind, type Flow, type FlowMeter } from "../flowMeter";
import { itemDef } from "../items";
import { LOOP_ACTORS, runLoop, type LoopAnswer, type LoopInput, type Said } from "../loop";
import { partOf, type PartId } from "../parts";
import { isGood } from "../pricing";
import type { Sim } from "../sim";

/**
 * Dev only: the Flow page (`docs/flow-view-plan.md`, step 3). Who sends which goods to whom and for
 * how much, what each actor has left over, whether the ore and fuel loop feeds itself, and what each
 * good goes for. It reads and never writes. Opening it switches the flow meter on, and the meter stays on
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
    const header = document.createElement("header");
    header.append(title, this.note, this.pick, this.time, button("Close (Esc)", () => this.close()));
    this.root.append(header, this.body);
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
    const minutes = Math.floor(meter.measured(sim.now) / 60);
    const notes = [meter.settled(sim.now) ? `The last ${minutes} game minutes, as an hour's worth` : `Measured ${minutes} game minutes so far: rough until 10 are in`];
    if (!sim.tuning.fuel) notes.push("fuel is OFF in the dev panel, so nothing burns any");
    this.note.textContent = notes.join("; ");
    this.time.textContent = this.game.time();
    this.fillPick(flows);
    const scroll = this.body.scrollTop;
    const tables = el("div", "tables");
    tables.append(this.lines(meter), this.loop(input, runLoop(input)), this.ladder(input), this.hole(meter, flows));
    this.body.replaceChildren(this.diagram(flows), tables);
    this.body.scrollTop = scroll;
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
}

type Cell = string | { text: string; bad?: boolean; why?: string };

/** A number to read: whole from a hundred up, one digit after the point below, two below one. */
function number(value: number): string {
  const size = Math.abs(value);
  const digits = size >= 100 ? 0 : size >= 1 ? 1 : 2;
  return value.toLocaleString("en-US", { maximumFractionDigits: digits }).replace(/^-0$/, "0");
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
