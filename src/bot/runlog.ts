/**
 * What a bot run records (`docs/bot-runs-plan.md`, step 2): one JSON line a game minute, appended to
 * the seed's data file as it goes, so a run killed at any moment keeps every minute up to the last.
 *
 * - The first line: what the run is.
 * - Each game minute: every station's credits and stock, who added and took what there that minute
 *   (from the sim's stock watch), the bot's own state, and what it sold and spent (from the flow meter).
 * - Stalls as they open and close, snags as the game turns the bot down, and on a normal end a last line with the end and the totals.
 *
 * The recorder only listens: it draws nothing from the random stream and changes nothing.
 */
import { actorName, stationName, type Move } from "../flowMeter";
import { ITEMS } from "../items";
import { partOf, type PartId } from "../parts";
import { trades, type Base, type Ship, type Sim, type StockWho } from "../sim";
import type { Bot } from "./bot";

/** What the run is: the first line of a seed's file. */
export interface HeadLine {
  kind: "head";
  size: string;
  seed: number;
  track: string;
  hours: number;
  commit: string;
  /** Files changed in the checkout and not in the run, by name. */
  uncommitted: string[];
  /** Whether the world's fuel switch was on (`DEFAULTS.fuel` is off): the runs fly the user's world. */
  fuel: boolean;
  /** Real time it started, ISO. */
  started: string;
}

/** Added and taken of one item at one station in a minute, by who. */
export interface Moved {
  in: number;
  out: number;
}

export interface StationMinute {
  credits: number;
  /** What it holds of each item it trades or holds, its store and ore store together. */
  stock: Record<string, number>;
  /** Item → who → added and taken this minute. Changes no one is named for are under "other". */
  moves: Record<string, Record<string, Moved>>;
}

export interface BotMinute {
  credits: number;
  /** Rounds loaded in each gun, and in the bay's boxes besides. */
  guns: number[];
  bay: number;
  fuel: number;
  hull: number;
  ore: number;
  /** Its task and where it's heading. */
  doing: string;
}

export interface MinuteLine {
  kind: "minute";
  /** Game seconds since the run began. */
  at: number;
  stations: Record<string, StationMinute>;
  bot: BotMinute;
}

/** The kinds of thing the bot pays for. */
export const SPENDS = ["fuel", "ammo", "repairs", "upgrades", "wrecks"] as const;
export type Spend = (typeof SPENDS)[number];

/** The bot's sales or spends of one kind, one good, at one station, added up over a game minute. */
export interface BookLine {
  kind: "book";
  /** The game minute's end, in game seconds since the run began. */
  at: number;
  /** A sale, or what kind of spend. */
  what: "sale" | Spend;
  /** The good, in the flow meter's words: an item's id or a service. */
  good: string;
  amount: number;
  credits: number;
  station: string;
}

export interface StallLine {
  kind: "stall";
  at: number;
  doing: string;
  why: string;
}

export interface StallEndLine {
  kind: "stallEnd";
  at: number;
  /** When the stall it ends began. */
  from: number;
}

/** A time the game turned the bot down (`Snag` in `./log.ts`). */
export interface SnagLine {
  kind: "snag";
  at: number;
  what: string;
  why: string;
  doing: string;
}

export interface EndLine {
  kind: "end";
  at: number;
  why: string;
  reason?: string;
  credits: number;
  earned: number;
}

export type RunLine = HeadLine | MinuteLine | BookLine | StallLine | StallEndLine | SnagLine | EndLine;

/** What guns fire, by id: a spend on one of these is on ammo. */
const CONSUMED = new Set(ITEMS.map((item) => item.consumes?.item).filter((id): id is string => id !== undefined && id !== "fuel"));

/** Rounded to two places: boxes of rounds come in shares of one. */
const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Whether a stock watch's `who` is a ship. */
function isShip(who: StockWho): who is Ship {
  return typeof who === "object" && who !== null && "model" in who && "fit" in who;
}

export class RunRecorder {
  private moves = new Map<Base, Map<string, Map<string, Moved>>>();
  /** This minute's books, by what, good and station. */
  private books = new Map<string, BookLine>();
  /** Traffic ships by a number of their own, in the order first seen: "Miner 3". */
  private numbers = new WeakMap<Ship, number>();
  private counts = new Map<string, number>();
  /** The items each station trades, settled once: a stock at 0 still shows. */
  private traded = new Map<Base, string[]>();
  /** Stalls already written: their count, and whether the last was open then. */
  private stallsSaid = 0;
  private lastOpen = false;
  private snagsSaid = 0;
  private ended = false;
  private readonly start: number;

  constructor(
    private readonly sim: Sim,
    private readonly bot: Bot,
    private readonly write: (line: string) => void,
    head: Omit<HeadLine, "kind">,
  ) {
    this.start = sim.now;
    this.write(JSON.stringify({ kind: "head", ...head } satisfies HeadLine));
    for (const base of sim.bases) {
      const ids = ITEMS.map((item) => item.id).filter((id) => trades(base.body, "buys", id) || trades(base.body, "sells", id));
      this.traded.set(base, ids);
    }
    sim.stockWatch = (base, id, by, who) => this.moved(base, id, by, who);
    this.listen();
  }

  /** Listens to the flow meter for the bot's books, switching one on if none is: a new world gets a new meter. */
  private listen(): void {
    const meter = this.sim.flowMeter ?? this.sim.meterFlow();
    meter.listen = (_at, move) => this.book(move);
  }

  /** Stops listening: the sim is as it was. */
  detach(): void {
    if (this.sim.stockWatch) this.sim.stockWatch = null;
    if (this.sim.flowMeter) this.sim.flowMeter.listen = null;
  }

  private since(at: number): number {
    return Math.round(at - this.start);
  }

  /** A change to a station's stock, added to its minute under who made it. */
  private moved(base: Base, id: PartId, by: number, who: StockWho): void {
    let items = this.moves.get(base);
    if (!items) this.moves.set(base, (items = new Map()));
    let actors = items.get(id);
    if (!actors) items.set(id, (actors = new Map()));
    const name = this.nameOf(who, base);
    const moved = actors.get(name) ?? { in: 0, out: 0 };
    if (by > 0) moved.in += by;
    else moved.out -= by;
    actors.set(name, moved);
  }

  /** Who, in words: the bot, a traffic ship by its number, a lane's haulers, a station's own work, or "other". */
  nameOf(who: StockWho, base: Base): string {
    const { sim } = this;
    const here = stationName(sim, base.id);
    if (who === null) return "other";
    if (typeof who === "string") {
      if (who === "factory") return sim.isHole(base) ? `${here} (hole)` : `Factories at ${here}`;
      if (who === "refinery") return `Refinery at ${here}`;
      return `${who} at ${here}`;
    }
    if (!isShip(who)) {
      const owner = sim.bases.find((each) => each.account === who);
      return owner ? stationName(sim, owner.id) : "other";
    }
    const actor = sim.actorOf(who);
    if (actor.kind === "player") return "the bot";
    if (actor.kind === "hauler") return actorName(sim, actor);
    const kind = actor.kind === "defender" ? "Defender" : "Miner";
    let number = this.numbers.get(who);
    if (number === undefined) {
      number = (this.counts.get(kind) ?? 0) + 1;
      this.counts.set(kind, number);
      this.numbers.set(who, number);
    }
    return `${kind} ${number}`;
  }

  /** A booked move the bot is part of: a sale when it's paid, a spend by kind when it pays. */
  private book(move: Move): void {
    const fromBot = move.from.kind === "player";
    const toBot = move.to.kind === "player";
    if (!fromBot && !toBot) return;
    if (move.credits <= 0) return;
    const what = fromBot ? "sale" : this.spendOf(move.good);
    const station = stationName(this.sim, move.station);
    const key = `${what}|${move.good}|${station}`;
    const book = this.books.get(key) ?? { kind: "book", at: 0, what, good: move.good, amount: 0, credits: 0, station };
    book.amount += move.amount;
    book.credits += move.credits;
    this.books.set(key, book);
  }

  /** What kind of spend a good is: a rebuild while wrecked is the wreck's. */
  private spendOf(good: string): Spend {
    if (this.sim.down) return "wrecks";
    if (good === "fuel") return "fuel";
    if (good === "repair") return "repairs";
    if (CONSUMED.has(good)) return "ammo";
    return "upgrades";
  }

  /** The minute's line, and the books and stalls since the last. */
  minute(): void {
    const { sim, bot } = this;
    if (!sim.flowMeter?.listen) this.listen();
    this.flushEvents();
    const stations: Record<string, StationMinute> = {};
    for (const base of sim.bases) {
      const stock: Record<string, number> = {};
      const ids = new Set([...(this.traded.get(base) ?? []), ...base.stock.keys(), ...base.ore.keys()]);
      for (const id of [...ids].sort()) stock[id] = round2(sim.heldAt(base, id as PartId));
      const moves: Record<string, Record<string, Moved>> = {};
      for (const [id, actors] of this.moves.get(base) ?? []) {
        moves[id] = {};
        for (const [name, moved] of actors) moves[id][name] = { in: round2(moved.in), out: round2(moved.out) };
      }
      stations[stationName(sim, base.id)] = { credits: Math.round(base.account.credits), stock, moves };
    }
    this.moves.clear();
    const { ship } = sim;
    const guns: number[] = [];
    for (const module of Object.values(ship.fit)) if (module && partOf(module.part).consumes) guns.push(module.loaded ?? 0);
    const line: MinuteLine = {
      kind: "minute",
      at: this.since(sim.now),
      stations,
      bot: {
        credits: Math.round(ship.credits),
        guns,
        bay: Math.max(0, sim.chargesAboard(ship) - guns.reduce((sum, each) => sum + each, 0)),
        fuel: round2(ship.fuel),
        hull: Math.round(ship.hull),
        ore: sim.oreIn(ship),
        doing: bot.doing(sim),
      },
    };
    this.write(JSON.stringify(line));
  }

  /** The books and the stalls that happened since the last line. */
  private flushEvents(): void {
    const at = this.since(this.sim.now);
    for (const book of this.books.values()) this.write(JSON.stringify({ ...book, at, amount: round2(book.amount), credits: Math.round(book.credits) }));
    this.books.clear();
    const { stalls, snags } = this.bot.log;
    for (; this.snagsSaid < snags.length; this.snagsSaid++) {
      const { at: when, what, why, doing } = snags[this.snagsSaid];
      this.write(JSON.stringify({ kind: "snag", at: this.since(when), what, why, doing } satisfies SnagLine));
    }
    // The last one written may have closed since.
    if (this.lastOpen && this.stallsSaid > 0) {
      const last = stalls[this.stallsSaid - 1];
      if (last.until !== null) {
        this.write(JSON.stringify({ kind: "stallEnd", at: this.since(last.until), from: this.since(last.at) } satisfies StallEndLine));
        this.lastOpen = false;
      }
    }
    for (; this.stallsSaid < stalls.length; this.stallsSaid++) {
      const stall = stalls[this.stallsSaid];
      this.write(JSON.stringify({ kind: "stall", at: this.since(stall.at), doing: stall.doing, why: stall.why } satisfies StallLine));
      if (stall.until !== null) this.write(JSON.stringify({ kind: "stallEnd", at: this.since(stall.until), from: this.since(stall.at) } satisfies StallEndLine));
      this.lastOpen = stall.until === null;
    }
  }

  /** The last line: why it ended and the totals. Once. */
  end(why: string, reason?: string): void {
    if (this.ended) return;
    this.ended = true;
    this.minute();
    const { ship } = this.sim;
    this.write(JSON.stringify({ kind: "end", at: this.since(this.sim.now), why, reason, credits: Math.round(ship.credits), earned: Math.round(ship.earned) } satisfies EndLine));
    this.detach();
  }
}

/** A seed's file read back: every whole line, a last one cut off by a killed run left out. */
export function readRun(text: string): RunLine[] {
  const lines: RunLine[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    try {
      lines.push(JSON.parse(line) as RunLine);
    } catch {
      // A line cut off mid-write: only the last can be, and nothing after it is whole.
      break;
    }
  }
  return lines;
}
