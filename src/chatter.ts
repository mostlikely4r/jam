import { PARTS } from "./parts";
import type { Mood, Voice } from "./faces";
// SAFETY: hand-authored data in the same file the faces live in. A pack only writes the kinds it
// has an opinion about, and anything missing falls back to the shared list.
import packFile from "./voices.json";
import type { TurnAway } from "./pilot";
import type { Base, Ore, Poi, Report, ShortOf, Ship, Sim, Target } from "./sim";

/** What a line is about. A voice pack writes its own lines for the kinds it cares to. */
export type LineKind =
  | "approach"
  | "heading_back"
  | "outbound"
  | "all_clear"
  | "fleeing"
  | "engaged"
  | "mayday"
  | "thanks"
  | "bought"
  | "field"
  | "slim"
  | "news";

/** The mood each kind of line is said in. It comes from what happened, never at random. */
const MOOD_OF: Record<LineKind, Mood> = {
  approach: "neutral",
  heading_back: "neutral",
  outbound: "neutral",
  all_clear: "happy",
  fleeing: "scared",
  engaged: "scared",
  mayday: "scared",
  thanks: "happy",
  bought: "happy",
  field: "neutral",
  slim: "tired",
  news: "neutral",
};

/** What a face is, on a line: a key, not a picture, which the radio draws. */
export interface FaceKey {
  voice: Voice;
  mood: Mood;
}

/** One line on the radio. A null speaker is the station. */
export interface ChatterLine {
  speaker: Ship | null;
  name: string;
  text: string;
  x: number;
  y: number;
  /** Who is talking and how it looks. */
  face: FaceKey;
  /** Heard at any distance. */
  mayday: boolean;
  /** Station news for everyone: heard at any distance, without the alarm. */
  broadcast: boolean;
  /** Where the speaker is going, for a button on the line that points the destination there. */
  link?: Target;
}

/** How well a regular knows the player, from how often they met. Lines warm up level by level. */
export type Familiarity = "stranger" | "regular" | "friend";
const LEVELS: Familiarity[] = ["stranger", "regular", "friend"];

/**
 * A regular at a base: who they are, where they live, the ship they fly (null while they have
 * none), how often they met the player, and when last (game seconds). Kept on the sim and saved.
 */
export interface Regular {
  voice: Voice;
  home: string;
  ship: Ship | null;
  meetings: number;
  lastMet: number | null;
}

/** A pack's written lines per level and kind: what a regular says instead of the shared list. */
interface Pack {
  lines?: Partial<Record<Familiarity, Partial<Record<LineKind, string[]>>>>;
}

// SAFETY: the file is hand-authored pack data; `FaceFile` in voices.json's own type covers the
// faces, and this covers the lines. A kind with no entry falls back to the shared list.
const PACKS = packFile as unknown as Record<string, Pack>;

/** The two regulars, in the order they settle at the player's home base. */
const REGULARS: Voice[] = ["gus", "pip"];
const REGULAR_NAMES: Partial<Record<Voice, string>> = { gus: "Gus", pip: "Pip" };

/** Game seconds that count as one meeting: being in radio range again sooner is the same meeting. */
export const MEETING_WINDOW = 300;

/** How well someone with this many meetings knows the player, by the two tweaks. */
export function familiarity(meetings: number, tuning: { regularMeetings: number; friendMeetings: number }): Familiarity {
  if (meetings >= tuning.friendMeetings) return "friend";
  if (meetings >= tuning.regularMeetings) return "regular";
  return "stranger";
}

/**
 * The lines a voice wrote for a kind at a level, if any: the level asked for, or failing that the
 * nearest one below it that has some. Exported so a test can check that a line came from the voice
 * that said it, and that a missing kind or level really falls back.
 */
export function voiceLines(voice: Voice, kind: LineKind, level: Familiarity = "stranger"): string[] | undefined {
  const lines = PACKS[voice]?.lines;
  for (let at = LEVELS.indexOf(level); at >= 0; at--) {
    const found = lines?.[LEVELS[at]]?.[kind];
    if (found && found.length > 0) return found;
  }
  return undefined;
}

const TRAFFIC_NAMES = [
  "Wren",
  "Kestrel",
  "Heron",
  "Magpie",
  "Swift",
  "Plover",
  "Finch",
  "Tern",
  "Lark",
  "Osprey",
  "Petrel",
  "Robin",
];

const HAULER_NAME = "Long Haul";
/** Seconds between a lane hauler's lines, so a waiting one doesn't say it every time it asks. */
const HAULER_TALK_COOLDOWN = 300;
const BLACK_MARKET_NAME = "No Name";
const BLACK_MARKET_HELLO = ["Open for business. What've you got?", "Usual terms. Ore for parts.", "Make it quick."];
export const HEADING_BACK = [
  "Hold's full, heading back.",
  "Coming home with a load.",
  "That's a full hold. Turning for the station.",
  "Packing it in for now. Heading back.",
];
export const APPROACH = [
  "On approach, requesting dock.",
  "Station in sight. Requesting a berth.",
  "Coming up on the dock now.",
  "Final approach. Permission to dock?",
];
export const OUTBOUND = [
  "Heading back out to the field.",
  "Unloaded. Back to the rocks.",
  "Off to the field again.",
  "Empty hold. Going back out.",
];
const TO_DEPOSIT = ["Off to pick up a load at the deposit.", "Making a run to the deposit.", "Going to fetch some ore from the deposit."];
const TO_PIRATES = ["Making a run to the pirate base. Wish me luck.", "Heading out to buy from the pirates.", "Going shopping at the pirate base."];
const PIRATE_WARNING = ["Watch yourself out there, {name}.", "Your funeral, {name}.", "Keep your hold empty till you're there, {name}."];
const ALL_CLEAR = ["Looks clear. Heading back out.", "Think it's gone. Back to work.", "Quiet again. I'm going back out."];
const SEE_OFF = ["Good hunting, {name}.", "Fly safe, {name}.", "Clear skies, {name}."];
export const BOUGHT = ["Just fitted a {part}.", "New {part} on board. Let's see what it can do.", "Treated myself to a {part}."];
const BOUGHT_OWNED = ["Fitted a {part}, on your account.", "Bought a {part} with your credits."];
const BOUGHT_REPLY = ["Enjoy the {part}, {name}.", "Pleasure doing business, {name}."];
const FIELD = [
  "Quiet day in the field.",
  "Plenty of rock out here.",
  "Nice and steady today.",
  "Good shooting weather.",
  "Anyone else hear that? Never mind.",
];
const SLIM = ["Slim pickings out here.", "Not much left in this corner.", "Running out of rock over here."];
const FLEEING = ["Pirate! Running for the station!", "Contact, pirate. I'm heading home.", "Pirate on scope, bugging out!"];
const ENGAGED = ["Taking fire, engaging the pirate!", "Pirate engaged, I'm hit!", "Under fire, staying on it!"];
const MAYDAY = ["Mayday, mayday! Pirate on me!", "Mayday! Taking fire!", "Mayday! I can't shake it!"];
export const THANKS = [
  "Thanks for the rocks!",
  "I owe you one.",
  "Nice shooting. I'll take it from here.",
  "Appreciated, friend.",
  "That one's yours, really. Thanks.",
];
const NEWS = ["Word from {base}: they sell {item}, {price} credits.", "Heard at {base}: {item} for {price} credits.", "{base} has {item} in, {price} credits."];
const NEWS_FOR_PLAYER = ["On the board: {base} sells {item}, {price} credits.", "News on the board for you: {item} at {base}, {price} credits."];
const NEWS_REPLY = ["Thanks, {name}. It's on the board.", "Noted, {name}. Putting it up on the board."];
const GREETING = ["Welcome back.", "Good to see you again.", "Dock's open when you need it.", "Welcome home."];
/** Turned away where its ore isn't bought (no room, no credits): what it does instead, and why. `{eta}` is the hauler's time, `{station}` where it goes. */
const WAIT_SOON = ["Not buying yet. Hauler's {eta} out, I'll wait.", "They're not buying. Hauler's due in {eta}, I'll sit tight."];
const WAIT_LONG = ["Nobody's buying. I'll wait it out at home.", "Not buying here. Guess I'm waiting."];
const TO_DEPOSIT_BROKE = ["Selling at the deposit, need the cash.", "Not buying and I'm short. Deposit it is."];
const TO_DEPOSIT_SELL = ["Not buying here. Taking my load to the deposit.", "They won't take it. The deposit will."];
const BACK_TO_ROCKS = ["Not buying here. Back to the rocks to fill up.", "They won't take my load. I'll top it up and come back."];
const TO_STATION = ["Not buying here. Trying {station}.", "They won't take it. Taking my load to {station}."];
/** A wait in words, as a pilot would say it: "under a minute", "a minute", "3 minutes". */
function minutes(seconds: number): string {
  const whole = Math.round(seconds / 60);
  if (seconds < 45) return "under a minute";
  return whole <= 1 ? "a minute" : `${whole} minutes`;
}
/** Seconds before the same ship says why it was turned away again. */
const TURNED_AWAY_COOLDOWN = 30;

const DOCKING_COOLDOWN = 60;
const OUTBOUND_COOLDOWN = 60;
/** Close enough to the dock to ask for it, the same distance the station greets the player at. */
const APPROACH_DISTANCE = 900;
/** Tasks a ship does at the station, and the ones that mean it's back in the field. */
const AT_STATION = new Set(["unloading", "repairing", "sheltering"]);
const FLEEING_COOLDOWN = 30;
const MAYDAY_COOLDOWN = 30;
const THANKS_COOLDOWN = 180;
const GREETING_COOLDOWN = 120;
const STATION_REPLY_DELAY = 1.5;
/** The chance a miner staying on answers one who moves away because its station ran short. */
const STAY_ANSWER_CHANCE = 0.5;
const HOLD_OUT = ["I'll hold out a while longer."];
/** Long enough for the wreck to play out on screen first. */
const PLAYER_REBUILT_DELAY = 2.6;
const FIELD_CHATTER_MIN = 150;
const FIELD_CHATTER_MAX = 360;
/** Ore picked up at least this far from the player counts as taken, not shared. */
const THANKS_DISTANCE = 400;
const GREETING_NEAR = 900;
const GREETING_FAR = 1500;
const SLIM_RADIUS = 800;
const SLIM_ROCKS = 3;
const FIELD_TASKS = new Set(["to rock", "shooting", "gathering", "idle"]);

/**
 * Radio talk: traffic saying what it's doing, the station answering, thanks for ore the
 * player broke loose, and maydays when a pirate attacks. It only says things that happened.
 */
export class Chatter {
  private time = 0;
  private names = new WeakMap<Ship, string>();
  private nextName = 0;
  private tasks = new WeakMap<Ship, string>();
  private cooldowns = new WeakMap<Ship, Map<string, number>>();
  private stationCooldowns = new Map<string, number>();
  private nextFieldTalk = new WeakMap<Ship, number>();
  /** Station lines still to come, which station says each, and in what mood. */
  private replies: { at: number; text: string; from: Poi; mood: Mood }[] = [];
  /** Ships that asked for the dock on this trip home. */
  private approached = new WeakSet<Ship>();
  private playerFar = true;
  private random: () => number;

  constructor(seed: number) {
    let state = seed * 7919 + 17;
    this.random = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
  }

  nameOf(sim: Sim, ship: Ship): string {
    let name = this.names.get(ship);
    if (name) return name;
    const regular = this.regularOf(sim, ship)?.voice;
    const drone = sim.drones.findIndex((pilot) => pilot.ship === ship);
    if (ship.faction === "defender") name = "Defender";
    else if (ship.faction === "pirate") name = "Unknown";
    else if (regular) name = REGULAR_NAMES[regular] ?? "Traffic";
    else if (drone >= 0) name = ship.owner ? `Your wingman ${drone + 1}` : `Wingman ${drone + 1}`;
    else name = TRAFFIC_NAMES[this.nextName++ % TRAFFIC_NAMES.length];
    this.names.set(ship, name);
    return name;
  }

  /**
   * Settles the two regulars, once a game: the first traffic ships whose home is the player's home
   * base become Gus and Pip, in that order, as strangers. The record goes on the sim, which saves
   * it. Names, faces and meetings only; the world's generator is not asked.
   */
  private settle(sim: Sim): Regular[] {
    if (sim.regulars) return sim.regulars;
    const home = sim.homeBaseOf(sim.ship).id;
    const waiting = [...REGULARS];
    const settled: Regular[] = [];
    for (const pilot of sim.traffic) {
      if (waiting.length === 0) break;
      if (sim.homeBaseOf(pilot.ship).id !== home) continue;
      settled.push({ voice: waiting.shift()!, home, ship: pilot.ship, meetings: 0, lastMet: null });
    }
    sim.regulars = settled;
    return settled;
  }

  /** The regular flying a ship, if it is one. The player never is. */
  private regularOf(sim: Sim, ship: Ship): Regular | undefined {
    if (ship === sim.ship) return undefined;
    return this.settle(sim).find((regular) => regular.ship === ship);
  }

  /** The voice a speaker talks in, which is also how its line is drawn. */
  private voiceOf(sim: Sim, ship: Ship | null): Voice {
    if (!ship) return "station";
    return this.regularOf(sim, ship)?.voice ?? "generic";
  }

  /**
   * A regular in radio range of the player has met them: once per window of game time, however
   * long they stay near. Nothing is met while the player has no ship.
   */
  private meet(sim: Sim): void {
    if (sim.down) return;
    const now = sim.now;
    for (const regular of this.settle(sim)) {
      const { ship } = regular;
      if (!ship) continue;
      if (regular.lastMet !== null && now - regular.lastMet < MEETING_WINDOW) continue;
      if (Math.hypot(ship.x - sim.ship.x, ship.y - sim.ship.y) > sim.tuning.chatterRange) continue;
      regular.meetings++;
      regular.lastMet = now;
    }
  }

  update(sim: Sim, dt: number): void {
    this.time += dt;
    const due = this.replies.filter((reply) => reply.at <= this.time);
    this.replies = this.replies.filter((reply) => reply.at > this.time);
    for (const reply of due) this.stationSays(sim, reply.text, false, reply.from, reply.mood);
    this.meet(sim);

    for (const pilot of [...sim.traffic, ...sim.drones]) {
      const { ship, task } = pilot;
      const before = this.tasks.get(ship);
      this.tasks.set(ship, task);
      const name = this.nameOf(sim, ship);
      // Its own base answers it.
      const home = sim.homeBaseOf(ship).body;
      const dock = sim.dockPoint(false, sim.nearestDock(ship.x, ship.y));
      const nearDock = Math.hypot(ship.x - dock.x, ship.y - dock.y) < APPROACH_DISTANCE;
      if (task !== "to station") this.approached.delete(ship);
      if (task === "to station" && sim.oreIn(ship) > 0 && nearDock && !this.approached.has(ship)) {
        // Close in: it asks for the dock, and the station clears it.
        this.approached.add(ship);
        if (this.ready(ship, "approach", DOCKING_COOLDOWN)) {
          this.sayKind(sim, ship, "approach", APPROACH);
          this.reply(`Roger, ${name}, cleared to dock.`, STATION_REPLY_DELAY, sim.nearestDock(ship.x, ship.y));
        }
      } else if (task !== before && task === "to station" && sim.oreIn(ship) > 0) {
        // Turning for home, out in the field. Nobody needs to answer that.
        if (this.ready(ship, "heading back", DOCKING_COOLDOWN)) this.sayKind(sim, ship, "heading_back", HEADING_BACK);
      } else if (task !== before && task === "to buy" && pilot.trading) {
        // Off to buy a load. The station has an opinion about buying from pirates.
        if (this.ready(ship, "outbound", OUTBOUND_COOLDOWN)) {
          const pirates = pilot.trading.source === "pirate base";
          this.sayKind(sim, ship, "outbound", pirates ? TO_PIRATES : TO_DEPOSIT);
          this.reply(
            (pirates ? this.pick(PIRATE_WARNING) : this.pick(SEE_OFF)).replace("{name}", name),
            STATION_REPLY_DELAY,
            home,
            pirates ? "annoyed" : "neutral",
          );
        }
      } else if (task !== before && before !== undefined && AT_STATION.has(before) && FIELD_TASKS.has(task)) {
        // Leaving the station for the field. Once there are other places, this says which.
        if (this.ready(ship, "outbound", OUTBOUND_COOLDOWN)) {
          if (before === "sheltering") this.sayKind(sim, ship, "all_clear", ALL_CLEAR);
          else this.sayKind(sim, ship, "outbound", OUTBOUND);
          this.reply(this.pick(SEE_OFF).replace("{name}", name), STATION_REPLY_DELAY, home);
        }
      } else if (task !== before && task === "fleeing") {
        if (this.ready(ship, "fleeing", FLEEING_COOLDOWN)) {
          this.sayKind(sim, ship, "fleeing", FLEEING);
          this.reply(`${name}, the dock is clear. Come on in.`, STATION_REPLY_DELAY, home);
        }
      } else if (FIELD_TASKS.has(task)) {
        this.fieldTalk(sim, ship);
      }
    }

    for (const pilot of sim.fighters) {
      const { ship, task } = pilot;
      const before = this.tasks.get(ship);
      this.tasks.set(ship, task);
      if (ship.faction === "defender" && task !== before && task === "responding") {
        if (this.ready(ship, "responding", MAYDAY_COOLDOWN)) this.sayText(sim, ship, "On my way.", "neutral");
      }
    }

    // Whichever base the player comes in to greets them.
    const near = sim.nearestDock(sim.ship.x, sim.ship.y);
    const dock = sim.dockPoint(false, near);
    const distance = Math.hypot(sim.ship.x - dock.x, sim.ship.y - dock.y);
    if (distance > GREETING_FAR) this.playerFar = true;
    if (distance < GREETING_NEAR && this.playerFar) {
      this.playerFar = false;
      if (this.stationReady("greeting", GREETING_COOLDOWN)) this.stationSays(sim, this.pick(GREETING), false, near);
    }
  }

  /** Someone other than the player picked up ore the player's shot broke loose. */
  pickedUp(sim: Sim, ship: Ship, ore: Ore): void {
    if (ore.from !== sim.ship || ship === sim.ship || ship.owner || ship.faction) return;
    if (Math.hypot(ore.x - sim.ship.x, ore.y - sim.ship.y) < THANKS_DISTANCE) return;
    if (!this.ready(ship, "thanks", THANKS_COOLDOWN)) return;
    this.sayKind(sim, ship, "thanks", THANKS);
    // Being thanked for ore you broke loose counts as one more meeting.
    const regular = this.regularOf(sim, ship);
    if (regular) regular.meetings++;
  }

  /** A ship took a hit. A pirate's attack brings a mayday heard everywhere. */
  shot(sim: Sim, ship: Ship, from: Ship): void {
    if (from.faction !== "pirate" || ship.faction === "pirate" || ship === sim.ship) return;
    if (!this.ready(ship, "mayday", MAYDAY_COOLDOWN)) return;
    if (ship.faction === "defender") this.sayKind(sim, ship, "engaged", ENGAGED, true);
    else this.sayKind(sim, ship, "mayday", MAYDAY, true);
  }

  blackMarketArrived(sim: Sim): void {
    const spot = sim.blackMarket;
    if (!spot) return;
    this.lineFrom(sim, BLACK_MARKET_NAME, this.pick(BLACK_MARKET_HELLO), spot.x, spot.y);
  }

  blackMarketLeaving(sim: Sim, cargo: number): void {
    const spot = sim.blackMarket;
    if (!spot) return;
    const text = cargo > 0 ? `${cargo} ore aboard. No questions asked.` : "Nothing for us. Wasted trip.";
    this.lineFrom(sim, BLACK_MARKET_NAME, text, spot.x, spot.y);
  }

  /** The pirates bought a new hull: there will be one more of them. */
  blackMarketHull(sim: Sim): void {
    const spot = sim.blackMarket;
    if (!spot) return;
    this.lineFrom(sim, BLACK_MARKET_NAME, "One hull, as ordered. Fly it well.", spot.x, spot.y);
  }

  /**
   * A lane hauler done trading at an end says what it's doing next: off to the other end with what
   * it carries, over empty for a load, or waiting with nothing worth carrying.
   */
  haulerTraded(sim: Sim, ship: Ship, here: Base, next: Base | null, aboard: number): void {
    if (!this.ready(ship, "lane", HAULER_TALK_COOLDOWN)) return;
    const there = next ? sim.baseName(next.id) : "";
    const text = !next
      ? "Nothing worth carrying either way. We'll wait here."
      : aboard > 0
        ? `Loaded and away to ${there}.`
        : `Nothing for us here. Going over to ${there} empty.`;
    this.lineFrom(sim, HAULER_NAME, text, ship.x, ship.y);
    if (next && aboard > 0) this.reply(`Safe trip, ${HAULER_NAME}.`, STATION_REPLY_DELAY, here.body);
  }

  /**
   * A hauler loading beside the player says once that there's room to ride along
   * (`docs/lane-stops-ride-plan.md`, step 6): where it goes next by name, and the fare.
   */
  rideOffer(sim: Sim, ship: Ship, next: Base): void {
    const text = `Room on the clamp for one, if you want to ride along to ${sim.baseName(next.id)}. ${sim.tuning.rideFare} credits a leg.`;
    this.lineFrom(sim, HAULER_NAME, text, ship.x, ship.y);
  }

  /** What a ship is called on the radio, where the player is just "you". */
  private called(sim: Sim, ship: Ship): string {
    return ship === sim.ship ? "you" : this.nameOf(sim, ship);
  }

  /** Someone shot a pirate, and now every pirate knows. */
  marked(sim: Sim, pirate: Ship, attacker: Ship): void {
    const text = attacker === sim.ship ? "You'll regret that." : `Big mistake, ${this.nameOf(sim, attacker)}.`;
    this.sayText(sim, pirate, text, "angry");
  }

  /** A ship that took one hit too many runs for the station to tell. */
  reporting(sim: Sim, victim: Ship, attacker: Ship): void {
    const text =
      attacker === sim.ship
        ? "Stop shooting at me! I'm reporting you."
        : `${this.nameOf(sim, attacker)} is firing on me! Heading in to report it.`;
    this.sayText(sim, victim, text, "scared");
  }

  /** The station puts out word of a wanted ship, to everyone. */
  reported(sim: Sim, attacker: Ship, victim: Ship): void {
    const defender = sim.fighters.some((pilot) => pilot.ship.faction === "defender");
    const who = this.called(sim, attacker);
    const law = defender ? " Defender, go get them." : "";
    const text =
      attacker === sim.ship
        ? `${this.nameOf(sim, victim)} reports you fired on them. You're wanted.${law}`
        : `All ships, ${who} attacked ${this.nameOf(sim, victim)} and is wanted.${law}`;
    this.stationSays(sim, text, true, sim.nearestDock(victim.x, victim.y), "annoyed");
  }

  /** A wanted ship docked with the money to settle up: the station takes the fine and clears it. */
  fined(sim: Sim, ship: Ship, base: Base, fine: number): void {
    const text = ship === sim.ship ? `Fine of ${fine} paid. You're clear.` : `${this.nameOf(sim, ship)} paid its fine.`;
    this.stationSays(sim, text, false, base.body);
  }

  /** A ship docked with word the board didn't have: it tells the station, which posts it. */
  newsBrought(sim: Sim, ship: Ship, base: Base, reports: Report[]): void {
    this.sayKind(sim, ship, "news", NEWS, false, (pattern) => this.newsLine(sim, pattern, reports));
    this.reply(this.pick(NEWS_REPLY).replace("{name}", this.nameOf(sim, ship)), STATION_REPLY_DELAY, base.body);
  }

  /** The player docked where the board has word they hadn't heard: the station passes it on. */
  newsForPlayer(sim: Sim, base: Base, reports: Report[]): void {
    this.reply(this.newsLine(sim, this.pick(NEWS_FOR_PLAYER), reports), STATION_REPLY_DELAY, base.body);
  }

  /** One report as a line, with a word on any others. */
  private newsLine(sim: Sim, pattern: string, reports: Report[]): string {
    const [report] = reports;
    const label = PARTS.find((part) => part.id === report.item)?.label ?? report.item;
    const item = /^[aeiou]/i.test(label) ? `an ${label.toLowerCase()}` : `a ${label.toLowerCase()}`;
    const more = reports.length > 1 ? " And more, it's all on the board." : "";
    const text = pattern.replace("{base}", sim.baseName(report.base)).replace("{item}", item).replace("{price}", report.price.toLocaleString("en-US"));
    return `${text[0].toUpperCase()}${text.slice(1)}${more}`;
  }

  /** A ship other than the player bought a part at the station. */
  bought(sim: Sim, ship: Ship, part: string): void {
    const name = this.nameOf(sim, ship);
    this.sayKind(sim, ship, "bought", ship.owner ? BOUGHT_OWNED : BOUGHT, false, (line) => line.replace("{part}", part));
    if (!ship.owner) this.reply(this.pick(BOUGHT_REPLY).replace("{part}", part).replace("{name}", name), STATION_REPLY_DELAY, sim.baseAt(ship)?.body ?? sim.homeBaseOf(ship).body);
  }

  /** News that matters out in the field goes out to everyone, not just those near the station. */
  depositBuilt(sim: Sim, from: Poi): void {
    this.stationSays(sim, "The field deposit is up. Drop your ore there or haul it in.", true, from);
  }

  guardsBuilt(sim: Sim, from: Poi, atStation: boolean): void {
    this.stationSays(sim, atStation ? "Station turrets are online." : "Turrets are up at the field deposit.", true, from);
  }

  /** A station starts on a bigger frame, or it stands (`docs/station-arm-plan.md`): said to those near, as station talk is. */
  sizeStarted(sim: Sim, from: Poi, what: string, short: string): void {
    this.stationSays(sim, `We keep running short of ${short}, so we're building a ${what}. Blocks are at the pad: we pay for every one towed over.`, false, from);
  }

  sizeStands(sim: Sim, from: Poi, what: string): void {
    this.stationSays(sim, `The ${what} is on. The way in is at its end now.`, false, from);
  }

  unlocked(sim: Sim, from: Poi, names: string[]): void {
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    this.stationSays(sim, `New blueprint${names.length > 1 ? "s" : ""} in. The shop now stocks ${list}.`, true, from);
  }

  /**
   * A shop has ideas for what a ship just brought in (`docs/laser-plan.md`, slice 3): it holds
   * enough of a material for one more blueprint.
   */
  ideasFor(sim: Sim, from: Poi, names: string[]): void {
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    this.stationSays(sim, `Now that is a good pile of ore. We could use it: ${list} ${names.length > 1 ? "are" : "is"} on our list now.`, true, from);
  }

  defenderLaunched(sim: Sim, from: Poi): void {
    this.stationSays(sim, "Defender launching. Stay safe out there.", true, from);
  }

  trafficReplaced(sim: Sim, ship: Ship, from: Poi): void {
    this.stationSays(sim, `${this.nameOf(sim, ship)}, you're cleared for departure. Welcome back.`, false, from);
  }

  /**
   * A miner moving away for good, because its station ran short, says why and where, with the
   * real share left and the station it's going to. Now and then a miner staying on at the same
   * station answers, and the station signs it off.
   */
  movedHome(sim: Sim, ship: Ship, from: Base, to: Base, reason: ShortOf, share: number): void {
    const where = sim.baseName(to.id);
    const text = reason === "fuel" ? `Fuel's down to ${Math.round(share * 100)}% here. I'm moving to ${where}.` : `No rounds left here. I'm off to ${where}.`;
    this.sayText(sim, ship, text, "tired", false, { poi: to.body });
    if (this.random() < STAY_ANSWER_CHANCE) {
      const stays = sim.traffic.find(({ ship: other }) => {
        if (other === ship || other.home !== from.id) return false;
        if (sim.dockedAt(other) === from.body) return true;
        const field = sim.ownField(other);
        return Math.hypot(other.x - field.poi.x, other.y - field.poi.y) < field.radius;
      });
      if (stays) this.sayText(sim, stays.ship, this.pick(HOLD_OUT), "neutral");
    }
    this.reply("Copy, safe flight.", STATION_REPLY_DELAY, from.body);
  }

  /** A ship's tank ran empty out in the open: it calls for help (fuel step 4). */
  fuelCall(sim: Sim, ship: Ship): void {
    this.shipSays(sim, ship, "Running on fumes out here. Anyone spare some fuel?", "scared");
  }

  /** A ship took a fuel call and is on its way to the caller. */
  rescueComing(sim: Sim, ship: Ship): void {
    this.shipSays(sim, ship, "On my way. Hold tight.", "neutral");
  }

  /** A rescuer's caller has its fuel: it signs off and goes back to work. */
  rescueDone(sim: Sim, ship: Ship): void {
    this.shipSays(sim, ship, "There you go, safe flight.", "happy");
  }

  /** A line from a ship, a lane hauler under its own call sign. The radio keeps what's out of range. */
  private shipSays(sim: Sim, ship: Ship, text: string, mood: Mood): void {
    if (sim.laneHaulers.some((pilot) => pilot.ship === ship)) this.lineFrom(sim, HAULER_NAME, text, ship.x, ship.y);
    else this.sayText(sim, ship, text, mood);
  }

  /** Traffic turned away at a full store says what it'll do instead, and why, with where it's going. */
  turnedAway(sim: Sim, ship: Ship, choice: TurnAway, base: Base, link: Target | null): void {
    if (!this.ready(ship, "turned away", TURNED_AWAY_COOLDOWN)) return;
    let text: string;
    let mood: Mood = "neutral";
    if (choice === "wait") {
      const eta = sim.haulerEta(base);
      text = eta !== null && eta < 600 ? this.pick(WAIT_SOON).replace("{eta}", minutes(eta)) : this.pick(WAIT_LONG);
      mood = "tired";
    } else if (choice === "deposit") {
      const next = sim.wishlistFor(ship)[0];
      const broke = sim.accountOf(ship).credits < (next ? sim.partPrice(next) : 100);
      text = this.pick(broke ? TO_DEPOSIT_BROKE : TO_DEPOSIT_SELL);
    } else if (choice === "mine") {
      text = this.pick(BACK_TO_ROCKS);
      mood = "tired";
    } else {
      const to = link?.poi ? sim.bases.find((each) => each.body === link.poi) : undefined;
      text = this.pick(TO_STATION).replace("{station}", to ? sim.baseName(to.id) : "the next station");
      mood = "annoyed";
    }
    this.sayText(sim, ship, text, mood, false, link ?? undefined);
  }

  private fieldTalk(sim: Sim, ship: Ship): void {
    const next = this.nextFieldTalk.get(ship);
    if (next === undefined) {
      this.nextFieldTalk.set(ship, this.time + this.between(FIELD_CHATTER_MIN, FIELD_CHATTER_MAX));
      return;
    }
    if (this.time < next) return;
    this.nextFieldTalk.set(ship, this.time + this.between(FIELD_CHATTER_MIN, FIELD_CHATTER_MAX));
    const rocksNear = sim.rocks.filter(
      (rock) => Math.hypot(rock.x - ship.x, rock.y - ship.y) < SLIM_RADIUS,
    ).length;
    if (rocksNear < SLIM_ROCKS) this.sayKind(sim, ship, "slim", SLIM);
    else this.sayKind(sim, ship, "field", FIELD);
  }

  private sayKind(
    sim: Sim,
    ship: Ship,
    kind: LineKind,
    shared: string[],
    mayday = false,
    shape: (line: string) => string = (line) => line,
  ): void {
    const regular = this.regularOf(sim, ship);
    const level = regular ? familiarity(regular.meetings, sim.tuning) : "stranger";
    const pool = voiceLines(this.voiceOf(sim, ship), kind, level) ?? shared;
    this.sayText(sim, ship, shape(this.pick(pool)), MOOD_OF[kind], mayday);
  }

  private sayText(sim: Sim, ship: Ship, text: string, mood: Mood, mayday = false, link?: Target): void {
    sim.events.push({
      type: "chatter",
      speaker: ship,
      name: this.nameOf(sim, ship),
      text,
      x: ship.x,
      y: ship.y,
      face: { voice: this.voiceOf(sim, ship), mood },
      mayday,
      broadcast: false,
      ...(link ? { link } : {}),
    });
  }

  private lineFrom(sim: Sim, name: string, text: string, x: number, y: number): void {
    sim.events.push({
      type: "chatter",
      speaker: null,
      name,
      text,
      x,
      y,
      face: { voice: "station", mood: "neutral" },
      mayday: false,
      broadcast: false,
    });
  }

  private stationSays(sim: Sim, text: string, broadcast: boolean, from: Poi, mood: Mood = "neutral"): void {
    const dock = sim.dockPoint(false, from);
    sim.events.push({
      type: "chatter",
      speaker: null,
      name: "Station",
      text,
      x: dock.x,
      y: dock.y,
      face: { voice: "station", mood },
      mayday: false,
      broadcast,
    });
  }

  private reply(text: string, delay: number, from: Poi, mood: Mood = "neutral"): void {
    this.replies.push({ at: this.time + delay, text, from, mood });
  }

  /** The player's ship was wrecked and rebuilt in the dock. Said once the wreck has been watched. */
  playerRebuilt(cost: number, cleared: boolean, at: Poi): void {
    const price = cost > 0 ? ` That's ${cost} credits.` : "";
    const record = cleared ? " Fresh hull, clean record." : "";
    this.reply(`We've rebuilt your ship.${price}${record}`, PLAYER_REBUILT_DELAY, at);
  }

  private ready(ship: Ship, kind: string, cooldown: number): boolean {
    let map = this.cooldowns.get(ship);
    if (!map) {
      map = new Map();
      this.cooldowns.set(ship, map);
    }
    const last = map.get(kind);
    if (last !== undefined && this.time - last < cooldown) return false;
    map.set(kind, this.time);
    return true;
  }

  private stationReady(kind: string, cooldown: number): boolean {
    const last = this.stationCooldowns.get(kind);
    if (last !== undefined && this.time - last < cooldown) return false;
    this.stationCooldowns.set(kind, this.time);
    return true;
  }

  private pick(lines: string[]): string {
    return lines[Math.floor(this.random() * lines.length)];
  }

  private between(low: number, high: number): number {
    return low + this.random() * (high - low);
  }
}
