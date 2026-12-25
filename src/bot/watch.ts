/**
 * Watch mode (`docs/watch-mode-plan.md`): one game of its own with the bot at the controls, a camera
 * that goes round between the bot and the ships about their business, and what happened, kept for the
 * end. No drawing and no page in here (`./watchPage.ts`), so tests run it as it is.
 *
 * The bot flies the player's ship the whole time, also while the camera is on somebody else.
 */
import { applyTo, layoutFor } from "../designer/link";
import type { World } from "../designer/world";
import { hullName, newGameHulls } from "../fitting";
import { partOf, type PartId } from "../parts";
import type { DronePilot, FighterPilot, LanePilot } from "../pilot";
import { loadStart, type StartFile } from "../save";
import { Sim, type Ship, type SimEvent } from "../sim";
import { changedTuning, type Tuning } from "../tuning";
import { Bot, type Style } from "./bot";
import { BotLog } from "./log";
import { currentStep, planFor, type Plan } from "./plan";
import { botDice } from "./shopping";

/** What there is to look at: the bot at work three ways, or another ship on an errand of its own. */
export const ROUTINES = ["mine", "journey", "grab", "miner", "hauler", "fight"] as const;
export type RoutineKind = (typeof ROUTINES)[number];

/** How likely each is against the others. A fight is rare and soon over, so one that's on is likelier taken. */
const WEIGHTS: Record<RoutineKind, number> = { mine: 1, journey: 1, grab: 1, miner: 1, hauler: 1, fight: 3 };
/** How long each lasts at most, in seconds: the bot's by the clock, the others until their errand is done. */
const LONGEST: Record<RoutineKind, number> = { mine: 240, journey: 240, grab: 240, miner: 480, hauler: 360, fight: 240 };
/** How long the camera stays once an errand is done, so its end is seen. */
const LINGER = 8;
/** A trip with more than this left isn't worth joining: it would be cut off on the way. */
const JOIN_WITHIN = 300;
/** A fight that goes quiet this long is over; the same ship starting another sooner is the same fight. */
const FIGHT_OVER = 6;
const FIGHT_AGAIN = 60;
/** Two sales this close together are one: a dock pays for a hold in parts. */
const SAME_SALE = 20;
/** How many moments show while watching, and how many a run keeps. */
export const MOMENTS_SHOWN = 5;
export const MOMENTS_KEPT = 1000;

/** What a miner is doing while it's at its rocks. */
const AT_ROCKS = new Set(["to rock", "shooting", "gathering"]);

/** The next routine by the dice: never the one just shown, unless there is nothing else. */
export function nextRoutine(possible: readonly RoutineKind[], last: RoutineKind | null, roll: () => number): RoutineKind {
  const others = possible.filter((kind) => kind !== last);
  const from = others.length > 0 ? others : possible;
  let left = roll() * from.reduce((sum, kind) => sum + WEIGHTS[kind], 0);
  for (const kind of from) {
    left -= WEIGHTS[kind];
    if (left < 0) return kind;
  }
  return from[from.length - 1];
}

export type MomentKind = "sale" | "purchase" | "break" | "wreck" | "stall" | "fight" | "broke";

/** One thing that happened, in words, at so many seconds into the run. */
export interface Moment {
  at: number;
  kind: MomentKind;
  text: string;
}

/** What the camera shows: its middle, and half the picture's diagonal (`Renderer.viewArea`). */
type View = { x: number; y: number; reach: number };
/** How much of that diagonal is in the picture whichever way it lies, on a wide screen: about its half height. */
const IN_PICTURE = 0.45;

/** What a run came to: shown when it stops, and kept by the dev server (`./watchRuns.ts`). */
export interface WatchReport {
  seed: number;
  hull: string;
  seconds: number;
  credits: number;
  purchases: { at: number; part: string; price: number }[];
  wrecks: number;
  /** `seconds`: how long it lasted, or null while it was still on. */
  stalls: { at: number; seconds: number | null; doing: string; why: string }[];
  /** What the game turned the bot down for. Runs kept before 2026-12-25 have none written. */
  snags?: { at: number; what: string; why: string; doing: string }[];
  /** Why the bot could go on no longer, or null. */
  broke: string | null;
  /** The same with its kind, when, and what it was doing. */
  end?: { why: string; reason: string; at: number; doing: string } | null;
  moments: Moment[];
  /** The tweaks it ran with that aren't the defaults: the seed alone doesn't say what world it was. */
  tweaks: Partial<Tuning>;
}

/** The new game a run plays in: the layout as text, its warmed-up start, and the player's own tweaks. */
export interface WatchWorld {
  world: World;
  /** The layout's fingerprint (`layoutKey`), for whether the start fits it. */
  layout: string;
  start: StartFile | null;
  tuning: Tuning;
}

/** A new game of its own for a run: as a player's begins, on the seed's dice, in a hull they pick. */
export function watchGame(seed: number, { world, layout, start, tuning }: WatchWorld): Sim {
  const hulls = newGameHulls();
  const model = hulls[Math.floor(botDice(seed)() * hulls.length)];
  const sim = new Sim(seed, { ...tuning, chatter: false, startHull: model, floaterStart: model === "floater" });
  const lay = () => applyTo(sim, layoutFor(world));
  lay();
  sim.reset(seed);
  if (loadStart(sim, start, layout)) {
    // The places at the start's clock, then dice of its own, or every run would play the same game.
    lay();
    sim.reseed(seed);
    sim.startPlayer();
  }
  return sim;
}

/** An errand being watched, and how far along it is. */
interface Errand {
  kind: RoutineKind;
  /** The ship the camera is on, or null for the bot's. */
  ship: Ship | null;
  since: number;
  /** A miner has had ore aboard, or a hauler has left its berth: from there, the end is the end. */
  under: boolean;
  /** When its errand was done, or its fight went quiet. */
  doneAt: number | null;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What the bot's job is, as someone looking on would say it. */
const BOT_WORDS: Record<string, string> = {
  rebuild: "waiting for a new ship",
  useDock: "busy in the dock",
  leaveDock: "leaving the dock",
  goToService: "off to be patched up",
  sell: "taking its ore to sell",
  clearEntry: "shaking its cargo down",
  goToDock: "off to the shop",
  mine: "mining, rock by rock",
  mineGrab: "mining, ore first",
};

/** Traffic's own words for what it's doing, where they need more to be read cold. */
const TASK_WORDS: Record<string, string> = {
  "to field": "flying to its field",
  "to far field": "flying to a field far off",
  "to rock": "closing in on a rock",
  shooting: "breaking a rock",
  gathering: "gathering ore",
  "to station": "flying to the station",
  "to sell": "off to sell",
  "to buy": "off to buy",
  "to deposit": "taking its ore to the deposit",
  "to shop": "off to the shop",
};

export class WatchRun {
  readonly bot: Bot;
  readonly log: BotLog;
  readonly moments: Moment[] = [];
  /** Held: the camera stays where it is until it's let go. */
  held = false;
  private errand: Errand;
  private readonly plan: Plan | null;
  /** The view's own dice, apart from the bot's and the world's. */
  private readonly roll: () => number;
  private readonly startedAt: number;
  private readonly startEarned: number;
  /** The hull it began in: the bot may buy another. */
  readonly hull: string;
  /** How much of the bot's log has been turned into moments. */
  private seen = { trips: 0, purchases: 0, breaks: 0, stalls: 0, end: false };
  /** What each ship is, and its wrecks so far, as of the last look round: one that's gone can't be asked. */
  private roster = new Map<Ship, { name: string; wrecks: number }>();
  private wrecks = 0;
  /** The last sale, for adding the rest of it to. */
  private sale: { moment: Moment; at: number; credits: number } | null = null;
  private events: SimEvent[] = [];
  /** What the camera shows, as the page last drew it, and the moments that happened in front of it. */
  view: View | null = null;
  private seenMoments: Moment[] = [];
  /** When each fighter was last seen attacking. */
  private readonly fights = new WeakMap<Ship, number>();
  private lookAt = -Infinity;
  /** When the bot could go on no longer, and what it was doing. */
  private ended: { at: number; doing: string } | null = null;

  constructor(
    readonly sim: Sim,
    readonly seed: number,
  ) {
    this.plan = planFor(sim.ship.model);
    this.log = new BotLog();
    // `stalls`: an evening's watching goes on through a dead end, and says there was one.
    this.bot = new Bot({ plan: null, log: this.log, live: true, dice: seed, stalls: true });
    this.roll = botDice((seed ^ 0x2f6e2b1) >>> 0);
    this.startedAt = sim.now;
    this.startEarned = sim.ship.earned;
    this.hull = hullName(sim.ship.model);
    // It begins on the bot, so the first thing seen says what this is.
    this.errand = { kind: "mine", ship: null, since: sim.now, under: false, doneAt: null };
    this.workAs("mine");
  }

  /** Game seconds since the run began. */
  get seconds(): number {
    return this.sim.now - this.startedAt;
  }

  get routine(): RoutineKind {
    return this.errand.kind;
  }

  /** The ship to look at, or null for the bot's. */
  get follow(): Ship | null {
    return this.errand.ship;
  }

  /** One tick: the bot's hands, the world, and whether it's time to look elsewhere. */
  step(): void {
    const { sim } = this;
    this.bot.step(sim);
    sim.step();
    this.noteLog();
    // Taken off the sim as they come, so each is counted once however many ticks a frame has.
    for (const event of sim.events.splice(0)) {
      if (event.type === "wreck") this.noteWreck(event.player, event);
      this.events.push(event);
    }
    // Who is about and who is fighting changes slowly: once a second is enough.
    if (sim.now - this.lookAt >= 1) {
      this.lookAt = sim.now;
      this.lookRound();
    }
    if (this.over() && !this.held) this.next();
  }

  /** What happened in the world since this was last asked, for drawing. */
  takeEvents(): SimEvent[] {
    return this.events.splice(0);
  }

  /** The moments since this was last asked that the camera was there for: a clip of one that wasn't shows something else. */
  takeSeen(): Moment[] {
    return this.seenMoments.splice(0);
  }

  private onCamera(at: { x: number; y: number }): boolean {
    if (at === (this.errand.ship ?? this.sim.ship)) return true;
    const { view } = this;
    return view !== null && Math.hypot(at.x - view.x, at.y - view.y) < view.reach * IN_PICTURE;
  }

  /** On to the next view, by the dice. */
  next(): void {
    const kind = nextRoutine(this.possible(), this.errand.kind, this.roll);
    this.show(kind);
  }

  /** The camera back on the bot, at whatever it was doing. */
  toBot(): void {
    if (this.errand.ship === null) return;
    this.begin(this.bot.plan ? "journey" : this.work, null);
  }

  /** The ship it was on is gone, and has been watched for long enough. */
  lost(): void {
    this.held = false;
    this.next();
  }

  // What can be shown.

  private possible(): RoutineKind[] {
    const kinds: RoutineKind[] = [];
    if (this.miners().length > 0) kinds.push("miner");
    if (this.haulers().length > 0) kinds.push("hauler");
    if (this.fighters().length > 0) kinds.push("fight");
    // A bot that can do nothing more is only shown when there's nothing else.
    if (this.bot.end && kinds.some((kind) => kind !== this.errand.kind)) return kinds;
    kinds.push("mine", "grab");
    if (this.plan && currentStep(this.sim.ship, this.plan) !== null) kinds.push("journey");
    return kinds;
  }

  /** Miners at their rocks, to be followed home: flown, or as records out of view. */
  private miners(): DronePilot[] {
    return this.sim.traffic.filter(
      ({ ship, record, task, towShip }) =>
        !ship.owner && !towShip && ship.critical <= 0 && (record ? record.stage === "mining" && record.arrive - this.sim.now < JOIN_WITHIN : AT_ROCKS.has(task)),
    );
  }

  /** Lane haulers with somewhere to go, and near enough to getting there. */
  private haulers(): LanePilot[] {
    return this.sim.laneHaulers.filter(
      ({ ship, record, idle, rescuing }) => !idle && !rescuing && ship.critical <= 0 && (!record || record.arrive - this.sim.now < JOIN_WITHIN),
    );
  }

  /**
   * Pirates and defenders in a fight right now, nearest the camera first. Only ones with a ship in their
   * sights: one that lost it, or is flying over to help, has nothing to show yet. Once picked, those
   * still count as the same fight (`over`).
   */
  private fighters(): FighterPilot[] {
    const at = this.errand.ship ?? this.sim.ship;
    const far = ({ ship }: FighterPilot) => Math.hypot(ship.x - at.x, ship.y - at.y);
    return this.sim.fighters.filter((pilot) => !pilot.record && pilot.quarry !== null && pilot.ship.critical <= 0).sort((a, b) => far(a) - far(b));
  }

  private show(kind: RoutineKind): void {
    const one = <T extends { ship: Ship }>(pilots: T[]): Ship => pilots[Math.floor(this.roll() * pilots.length)].ship;
    if (kind === "miner") this.begin(kind, one(this.miners()));
    else if (kind === "hauler") this.begin(kind, one(this.haulers()));
    else if (kind === "fight") this.begin(kind, this.fighters()[0].ship);
    else {
      this.workAs(kind);
      this.begin(kind, null);
    }
  }

  private begin(kind: RoutineKind, ship: Ship | null): void {
    this.errand = { kind, ship, since: this.sim.now, under: false, doneAt: null };
  }

  /** How the bot is mining: by the rock, or by the ore. */
  private work: "mine" | "grab" = "mine";

  private workAs(kind: RoutineKind): void {
    if (kind === "journey") {
      this.bot.playAs(this.plan, null);
      return;
    }
    this.work = kind === "grab" ? "grab" : "mine";
    const style: Style = kind === "grab" ? "grab" : "sweep";
    this.bot.playAs(null, style);
  }

  /** Whether what's on is done: its errand and a moment after, or its time is up. */
  private over(): boolean {
    const { sim, errand } = this;
    const { kind, ship } = errand;
    // A ship that's gone is watched on, and the camera says when that's enough (`lost`).
    if (ship && !sim.inWorld(ship)) return false;
    if (sim.now - errand.since > LONGEST[kind]) return true;
    if (!ship) return false;
    if (kind === "fight") {
      const fighting = sim.fighters.some((pilot) => pilot.ship === ship && pilot.fighting);
      if (fighting) errand.doneAt = null;
      else errand.doneAt ??= sim.now;
      return errand.doneAt !== null && sim.now - errand.doneAt >= FIGHT_OVER;
    }
    if (kind === "miner") {
      const ore = sim.oreIn(ship);
      if (ore > 0) errand.under = true;
      else if (errand.under) errand.doneAt ??= sim.now;
    } else if (kind === "hauler") {
      if (!sim.isDocked(ship)) errand.under = true;
      else if (errand.under) errand.doneAt ??= sim.now;
    }
    return errand.doneAt !== null && sim.now - errand.doneAt >= LINGER;
  }

  // What happened.

  /** `where`: the ship it happened to, or the place. The bot's own unless it says otherwise. */
  private moment(kind: MomentKind, text: string, at = this.sim.now, where: { x: number; y: number } = this.sim.ship): void {
    const moment = { at: Math.round(at - this.startedAt), kind, text };
    this.moments.push(moment);
    if (this.onCamera(where)) this.seenMoments.push(moment);
    if (this.moments.length > MOMENTS_KEPT) this.moments.shift();
  }

  /** What the bot's log has gained since the last tick. */
  private noteLog(): void {
    const { log, seen, sim } = this;
    for (; seen.trips < log.trips.length; seen.trips++) this.sold(log.trips[seen.trips].credits);
    for (; seen.purchases < log.purchases.length; seen.purchases++) {
      const { part, price, at } = log.purchases[seen.purchases];
      this.moment("purchase", `The bot bought ${partOf(part).label} for ${Math.round(price)} credits`, at);
    }
    for (; seen.breaks < log.breaks.length; seen.breaks++) this.moment("break", `The bot's ${log.breaks[seen.breaks].what} broke`);
    for (; seen.stalls < log.stalls.length; seen.stalls++) this.moment("stall", `The bot is stuck: ${log.stalls[seen.stalls].why}`);
    if (this.bot.end && !seen.end) {
      seen.end = true;
      this.ended = { at: Math.round(this.seconds), doing: this.bot.doing(sim) };
      this.moment("broke", `The bot can't go on, ${log.end?.reason ?? this.bot.end}`, sim.now);
    }
  }

  /** A sale, or the rest of one: the last blocks out of a hold are paid as a trip of their own. */
  private sold(credits: number): void {
    const { now } = this.sim;
    const last = this.moments[this.moments.length - 1];
    const rest = last !== undefined && last === this.sale?.moment && now - this.sale.at < SAME_SALE;
    const total = credits + (rest ? this.sale!.credits : 0);
    const text = `The bot sold its ore for ${Math.round(total)} credits`;
    if (rest) Object.assign(last, { at: Math.round(now - this.startedAt), text });
    else this.moment("sale", text);
    this.sale = { moment: this.moments[this.moments.length - 1], at: now, credits: total };
  }

  /** What a ship is, in a word or two with its article. */
  private nameOf(ship: Ship): string {
    if (ship === this.sim.ship) return "the bot";
    return this.roster.get(ship)?.name ?? "a ship";
  }

  private lookRound(): void {
    const { sim, fights } = this;
    const roster = (this.roster = new Map());
    const add = (ship: Ship, name: string) => roster.set(ship, { name, wrecks: ship.wrecks });
    for (const { ship, towShip } of sim.traffic) add(ship, towShip ? "a tow ship" : "a miner");
    for (const { ship } of sim.laneHaulers) add(ship, "a hauler");
    for (const { ship } of sim.bayDrones) add(ship, "a drone");
    for (const { ship } of sim.fighters) add(ship, ship.faction === "pirate" ? "a pirate" : "a defender");
    for (const { ship, quarry, record } of sim.fighters) {
      if (record || !quarry) continue;
      const last = fights.get(ship);
      fights.set(ship, sim.now);
      if (last !== undefined && sim.now - last < FIGHT_AGAIN) continue;
      this.moment("fight", `${capital(this.nameOf(ship))} went for ${this.nameOf(quarry)}`, sim.now, ship);
    }
  }

  /** A wreck's event doesn't say whose: it's the ship with one more to its name than at the last look. */
  private noteWreck(player: boolean, at: { x: number; y: number }): void {
    if (player) {
      this.wrecks++;
      this.moment("wreck", "The bot's ship blew up");
      return;
    }
    const lost = [...this.roster].find(([ship, { wrecks }]) => ship.wrecks > wrecks);
    if (lost) lost[1].wrecks = lost[0].wrecks;
    this.moment("wreck", `${capital(lost?.[1].name ?? "a ship")} blew up`, this.sim.now, lost?.[0] === this.errand.ship && lost ? lost[0] : at);
  }

  // What to say about it.

  /** Who the camera is on. */
  who(): string {
    const { ship } = this.errand;
    if (!ship) return `The bot, in a ${hullName(this.sim.ship.model)}`;
    if (this.errand.kind === "miner") return `A miner from ${this.sim.baseName(this.sim.homeBaseOf(ship).id)}`;
    if (this.errand.kind === "hauler") return "A lane hauler";
    const quarry = this.sim.fighters.find((pilot) => pilot.ship === ship)?.quarry;
    return quarry ? `${capital(this.nameOf(ship))} after ${this.nameOf(quarry)}` : capital(this.nameOf(ship));
  }

  /** What it's doing. */
  doing(): string {
    const { sim, errand } = this;
    const { ship } = errand;
    if (!ship) return this.botDoing();
    if (!sim.inWorld(ship)) return "gone";
    const hauler = sim.laneHaulers.find((pilot) => pilot.ship === ship);
    if (hauler) return `${TASK_WORDS[hauler.task] ?? hauler.task}, ${cargoText(hauler.items)}`;
    const pilot = sim.pilots.find((each) => each.ship === ship);
    // Woken this very tick, it hasn't said yet.
    if (!pilot) return "";
    const words = TASK_WORDS[pilot.task] ?? pilot.task;
    return errand.kind === "miner" ? `${words}, ${sim.oreIn(ship)} ore aboard` : words;
  }

  private botDoing(): string {
    const { bot, sim } = this;
    if (bot.end) return `can't go on: ${this.log.end?.reason ?? bot.end}`;
    const stall = this.log.openStall();
    if (stall) return `stuck: ${stall.why}`;
    const { job } = bot.mind;
    const words = job ? (BOT_WORDS[job.action] ?? job.action) : "looking round";
    const step = bot.plan ? currentStep(sim.ship, bot.plan) : null;
    return `${words}, ${sim.oreIn(sim.ship)} ore aboard${bot.plan && step !== null ? `, saving for: ${bot.plan.steps[step].label}` : ""}`;
  }

  report(): WatchReport {
    const { log, sim } = this;
    const since = (at: number) => Math.round(at - this.startedAt);
    return {
      seed: this.seed,
      hull: this.hull,
      seconds: Math.round(this.seconds),
      credits: Math.round(sim.ship.earned - this.startEarned),
      purchases: log.purchases.map(({ at, part, price }) => ({ at: since(at), part: partOf(part).label, price: Math.round(price) })),
      wrecks: this.wrecks,
      stalls: log.stalls.map(({ at, until, doing, why }) => ({ at: since(at), seconds: until === null ? null : Math.round(until - at), doing, why })),
      snags: log.snags.map(({ at, what, why, doing }) => ({ at: since(at), what, why, doing })),
      broke: this.bot.end ? (log.end?.reason ?? this.bot.end) : null,
      end: this.bot.end && this.ended ? { why: this.bot.end, reason: log.end?.reason ?? this.bot.end, ...this.ended } : null,
      moments: this.moments,
      tweaks: changedTuning(sim.tuning),
    };
  }
}

/** A hauler's cargo in words: its two largest lots. */
function cargoText(items: ReadonlyMap<PartId, number>): string {
  const lots = [...items].filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]);
  if (lots.length === 0) return "empty";
  const named = lots.slice(0, 2).map(([id, count]) => `${count} ${partOf(id).label.toLowerCase()}`);
  return `carrying ${named.join(" and ")}${lots.length > 2 ? " and more" : ""}`;
}
