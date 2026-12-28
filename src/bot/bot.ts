/**
 * A player that plays. The bot flies the game's own ship with nothing but what a player has:
 * the click orders (or the flight keys, without Click to move: `./hands.ts`), the turret's aim, the
 * fire button, the dock's shop. It works the first step
 * of its plan it hasn't got and mines in between, asking the game for every price and refusing
 * nothing but what the game refuses. Its worth is the snags it finds: when it stalls, the game
 * didn't support the path the plan meant.
 *
 * What to do is decided by the `player` role in `src/minds.json` (`docs/player-bot-plan.md`), from the
 * triggers and actions of `Bot.MIND` below, so it can be tuned on the Minds page. How it reads a
 * field is in `./field.ts`.
 *
 * `step(sim)` is called once per tick, before `sim.step()`, where the game reads its own input.
 */
import { computerBudget, fitPrograms, hasSubtype, programsUse, works, type Module, type MountId } from "../fitting";
import { pilotGun } from "../guns";
import { isOreItem } from "../items";
import { compileRole, mindsFileNow, newMind, PLAYER_ACTIONS, PLAYER_TRIGGERS, SHIPPED_MINDS, think, type CompiledRole, type Mind, type MindsFile, type Vocabulary } from "../minds";
import { insideOutline, nearOutline } from "../outline";
import { isProgram, partOf, shapeOf, type PartId } from "../parts";
import { HAND_OVER_REACH, isRock, onBody, ringOf, SHIP_RADIUS, STATION_HALF, stationHalves, stationOutline, TICK, type FrameBody, type ItemPlace, type Loose, type Poi, type Rock, type Sim } from "../sim";
import { bestPile, firstOnLine, leadOn, looseInReach, passes, pickTarget, rightInFront, scoopSpot, turnBetween, wayOut, worthShooting, type Pile } from "./field";
import { flownByKeys, KeyHands, ProgramHands, turnPush, type Hands } from "./hands";
import { BotLog, clock } from "./log";
import { currentStep, missingPart, stepName, working, type Plan } from "./plan";
import { SHIP, STATION } from "../pricing";
import { botDice, canWork, mountFor, offerAt, pickText, rollFor, SPARE_SHARE, UPKEEP, USE_MARKS, worthFitting, type Pick } from "./shopping";

/** How long it can go with no step done and no credits earned before the run is stuck, or (with stalls on) stalled. */
export const STUCK_MINUTES = 15;
/** With stalls on, how long it waits where it is at a dead end before it tries its choice again: stocks and prices move. */
export const STALL_RETRY = 60;
/** How far out it looks for a rock worth breaking. */
const ROCK_REACH = 3000;
/** How far out a piece of loose ore is worth a trip: a floater can't chase what drifts away. */
const ORE_REACH = 250;
/**
 * How far out the ore its own shots freed is worth a trip. Its own work is a place it knows, so
 * it goes back for it, and the limit is what it can still catch rather than what it can see.
 */
const OWN_ORE_REACH = 800;
/** Ore this close is picked up before anything is broken: a grab, not a trip. */
const GRAB_DISTANCE = 200;
/** How near the ship a piece of its own ore has to leave the water to have been taken, not lost. */
const OWN_TAKEN = 60;
/** How long it will try for the same piece of ore before leaving it to drift. */
const CHASE_SECONDS = 40;
/** How many seconds of a slow piece's drift to lead it by, so a move through it meets it. */
const ORE_LEAD = 4;
/** How fast a drag closes on drifting ore, for how long it would take: 12 s from some 475 out when measured. */
const MEET_SPEED = 60;
/** Drifting ore that takes longer than this to meet, or opens faster than this, is left to float away. */
const MEET_SECONDS = 20;
const MEET_AWAY = 40;
/** A standing order for ore holds while its spot keeps this near where it was against a still piece. */
const SPOT_KEPT = 60;
/** How far off a rock's edge it fires from: near enough that what it frees lands on the ship. */
export const FIRE_CLOSE = 250;
/** How slow a move straight in at ore lying against a rock is: well under `safeImpactSpeed`. */
const NUDGE_SPEED = 40;
/** How long a slow move takes to turn and get going, before it's on its way. */
const NUDGE_START = 3;
/** How near the ore that slow move starts. */
const NUDGE_REACH = 250;
/** The same pile isn't clicked again sooner than this, and ore this near the last click is the same pile. */
export const PILE_SECONDS = 3;
const SAME_PILE = 150;
/** How far off its edge it parks in front of a rock it goes to. */
const PARK_OFF = 130;
/** A rock drifting faster than this is met by a drag that matches its drift. */
const DRIFTING = 8;
/** How often it looks over the field for its next target, in seconds. */
const LOOK_SECONDS = 1;
/** How long a trip is taken to last, for where the station will be, before it has made one. */
const USUAL_TRIP = 300;
/** The furthest round the field it aims for the station's orbit: further is a way through the rocks. */
const ORBIT_MOST = Math.PI / 3;
/** How long the entry has to stay shut to be clogged: the last block in needs a moment to clear it. */
const CLOG_SECONDS = 0.5;
/** Seconds between two blocks placed, how long it shakes the ship after that, and each way's turn. */
export const PLACE_SECONDS = 0.5;
export const SHAKE_SECONDS = 10;
const SHAKE_TURN = 0.7;
/** How long a station that isn't taking its ore gets. */
export const REFUSE_SECONDS = 60;
/** At a station and nothing changing for this long: it has had what there is. */
const SERVED_SECONDS = 6;
/** How far off its way home may point before the next drag, and the least time between two. */
const HOME_OFF = 0.12;
const HOME_SECONDS = 3;
/** How far ahead on its way home it looks for a rock. */
const HOME_LOOK = 900;
/** The fastest it fires at, so its own drift doesn't carry the shots wide. */
const FIRE_SPEED = 60;
/** How far off a rock the nose or the turret may be, in radians, for a shot to be worth taking. */
const AIM_ANGLE = 0.05;
/** How far past a rock it slips when one is in the way: more than the hull, so a pass is clean. */
export const SHIP_CLEARANCE = 120;
/** Where an order aims has to move this far before it's worth giving another. */
const REPEAT_DISTANCE = 150;
/** How close to the spot it was sent to counts as arrived. */
const ARRIVED = 100;
/** And this long passes, in case the world moves under a standing order. */
const REPEAT_SECONDS = 90;
/** Trips before it looks at a shop again that had nothing for it. */
const LOOK_AGAIN_TRIPS = 5;
/** How far out it counts a rock as in sight: half a 1920-wide window at the default zoom of 0.8. */
export const SIGHT = 1200;
/**
 * The fastest it crosses open space coming in to a field: 170 units a second, which the bare
 * floater can come to rest from in 1,034 units, inside 90% of `SIGHT`. A player's drag of it is
 * 544 pixels on screen (170 * `dragSeconds` 4 s * `zoom` 0.8), a little over a quarter of the
 * window: the user's own half-screen drag is 300 a second, which needs 1,800 to brake, more than
 * the half screen they have.
 */
export const CRUISE_SPEED = 170;
/** How far ahead of the ship a drag's spot sits: a hand starts one just off the ship, not on it. */
const DRAG_START = 60;
/**
 * How far from a station's middle the ship counts as clear of it: past every corner of the solid
 * box, the hull's own radius, and 40 more for the curve the pilot flies getting there.
 */
const STATION_CLEAR = Math.hypot(STATION_HALF, STATION_HALF) + SHIP_RADIUS + 40;
/**
 * How far from a station's middle a trip out still counts as leaving it: the far corner of its
 * dock, so a ship docked anywhere in the berth is leaving, and one passing further out is not.
 */
const STATION_NEAR = Math.hypot(HAND_OVER_REACH + STATION_HALF, STATION_HALF);
/**
 * How fast a trip out backs away from the station it leaves, before it turns for the field: slow
 * enough that a hull rested against the dock's edge has nothing to run into.
 */
export const UNDOCK_SPEED = 60;
/** How far a station is padded when the way to the field is checked: the hull, and a margin. */
const STATION_PAD = SHIP_RADIUS + 20;
/**
 * How far out a way round a station may take the ship before it gives up and drags for the field
 * regardless, in times the distance that is clear of it: a field that close behind sits in the station's own shadow, and no way round.
 */
const STATION_GIVE_UP = 4;

/** Everything the bot may call on the sim: player inputs, and what it reads to decide. */
export const BOT_CALLS = {
  /** What a click, a keypress or a shop click does. */
  inputs: [
    "orderMove",
    "orderMoveStraight",
    "orderTravel",
    "orderStop",
    "buyPart",
    "fitItem",
    "setProgram",
    "chooseHull",
    "selectTarget",
    "setTweak",
    "setCargoTweak",
    "placeLoose",
    "chooseDocking",
    "launch",
    // What the dice bought over: the old part to the locker, or sold (`docs/player-bot-plan.md`, step 7).
    "toLocker",
    "sellItem",
  ],
  /** The ship's own screens: what a player can see before deciding. */
  reads: [
    "isDocked",
    "baseAt",
    "baseOf",
    "baseName",
    "baseField",
    "nearestBase",
    "nearestDock",
    "dockPoint",
    "lockerAt",
    "miningFieldAt",
    "fieldName",
    "oreIn",
    "cargoSpace",
    "partPrice",
    "canBuy",
    "whereBuyGoes",
    "rebuildOffer",
    "shipResponse",
    "canRepair",
    // Called since the first version, and missing here until a watched bot docked in a test.
    "price",
    "hullPrice",
    "ordersAt",
    "turretOff",
    // The bay and the service ring, the meters, and the dock's own prompt (`docs/player-bot-plan.md`).
    "intakeOpen",
    "sellsOre",
    "onBeam",
    "fuelMax",
    "outOfAmmo",
    "dockOpenTo",
    "dockAsking",
    "dockingMode",
    "sellsHere",
    // The broke check, with stalls on: what a box of rounds or a repair costs at each station (`docs/bot-runs-plan.md`).
    "at",
  ],
} as const;

/** Why it heads home with a hold nothing more fits in: a trip that ended full. */
const HOLD_FULL = "the hold is full";

/** The two orders of work it can mine in: a strategy of the minds file each. */
export type Style = "sweep" | "grab";

export interface BotOptions {
  /** The journey it buys its way along, or null to mine and sell alone. */
  plan: Plan | null;
  log?: BotLog;
  /** Game minutes without progress before the run is stuck. Tests shorten it; a run uses STUCK_MINUTES. */
  stuckMinutes?: number;
  /** It took the ship from a running game: a finished journey doesn't end it. */
  live?: boolean;
  /** How it mines. Missing: whatever the player role says, `sweep` as shipped. */
  style?: Style;
  /** The seed of its own dice for upgrades, rolled where it has no journey to follow. Missing: it buys nothing then. */
  dice?: number;
  /**
   * A dead end that can change later is a stall, not the end of the run: it waits and tries again
   * (`docs/bot-runs-plan.md`, step 1). Off: it ends there as `stuck`, as J in the game and `npm run bot` do.
   */
  stalls?: boolean;
}

/** A thing it has paid for and not got working yet, or has just fitted. */
interface Buying {
  part: PartId;
  price: number;
  odds: number | null;
  /** What was on the ship when it was bought: these very modules, so a spare of the player's own isn't taken for one. */
  had: Module[];
}

/** What it has watched of the trip it's on, for the report and the dice. */
interface TripTally {
  credits: number;
  seconds: number;
  inputs: number;
  rounds: number;
  aiming: number;
  travel: number;
  freedAt: number;
  pickedAt: number;
  hullAt: number;
  /** It has had ore aboard since the last sale. */
  ore: boolean;
  ended: string;
  wrecked: boolean;
  /** It began with ore aboard already, so it says nothing. */
  partial: boolean;
}

/** A station it's going to, for its ring or (null) its dock. */
interface Stop {
  station: Poi;
  ring: { x: number; y: number; size: number } | null;
}

/** What it did in the dock it's in, so it says so once. */
interface Visit {
  /** Ore aboard when it came in, and what the dock pays for it. */
  ore: number;
  value: number;
  sold: boolean;
}

/** A wreck not yet accounted for: what it took, and whether the new ship is back. */
interface Loss {
  at: number;
  ore: number;
  cost: number;
}

/** A world position in a station's own axes, so it turns with the station. */
function stationAxes(station: Poi, x: number, y: number): { x: number; y: number } {
  const dx = x - station.x;
  const dy = y - station.y;
  const cos = Math.cos(station.rotation);
  const sin = Math.sin(station.rotation);
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

/**
 * Whether a straight line between two spots given in a station's own axes passes through the
 * square `half` across at its middle: a line that starts inside counts, since it has to leave.
 */
function crossesBox(from: { x: number; y: number }, to: { x: number; y: number }, half: number): boolean {
  let enter = 0;
  let exit = 1;
  for (const [start, span] of [[from.x, to.x - from.x], [from.y, to.y - from.y]] as const) {
    if (span === 0) {
      if (Math.abs(start) > half) return false;
      continue;
    }
    const near = (-half - start) / span;
    const far = (half - start) / span;
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
  }
  return enter <= exit;
}

/** How far from the middle the ship counts as clear of a station: past every corner of the plain square, or of a bigger frame's whole outline. */
function stationClear(station: Poi): number {
  const { x, y } = stationHalves((station as FrameBody).frame);
  return Math.max(STATION_CLEAR, Math.hypot(x, y) + SHIP_RADIUS + 40);
}

/** Whether a straight line in a station's own axes comes within `pad` of it: of the plain square's box, or of the shape of a frame that reaches past it. */
function crossesStation(station: Poi, from: { x: number; y: number }, to: { x: number; y: number }, pad: number): boolean {
  if (crossesBox(from, to, STATION_HALF + pad)) return true;
  if (stationClear(station) <= STATION_CLEAR) return false;
  const { outline } = stationOutline((station as FrameBody).frame);
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SHIP_RADIUS);
  for (let i = 0; i <= steps; i++) {
    const at = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
    if (insideOutline(outline, at.x, at.y) || nearOutline(outline, at.x, at.y, pad)) return true;
  }
  return false;
}

export class Bot {
  /** The journey it buys its way along, or null on the dice. `playAs` changes it. */
  plan: Plan | null;
  readonly log: BotLog;
  /** Why the run ended, once it has: the goal is reached, it's stuck, or (with stalls on) it's broke. */
  end: "goal" | "stuck" | "broke" | null = null;
  /** The step it's on, in words, for whatever is watching it play. */
  where = "";
  /** The step it last started, so each is announced once. -1 until the first tick. */
  private at = -1;
  private began = false;
  private readonly stuck: number;
  private readonly stalls: boolean;
  /** At a dead end with stalls on: when it tries its choice again. Null while it isn't waiting. */
  private waitUntil: number | null = null;
  private readonly live: boolean;
  private style: Style | null;
  private lastProgress = 0;
  /** The ship's earned credits as last seen, for what counts as progress. */
  private earned = 0;
  /** Wrecks this ship had last time it was looked at. */
  private wrecks = 0;
  /** Ore counted on the tick before: the wreck itself empties the bay. */
  private oreAboard = 0;
  /** The most ore it has had aboard, so a hold filling up counts as the run working. */
  private oreBest = 0;
  /** The wreck still to be accounted for. */
  private loss: Loss | null = null;
  /** Said once per wreck: the pod is on its way. */
  private podSaid = false;
  /** The dock it's in, when it's in one. */
  private visit: Visit | null = null;
  /** When the last order was given, so a standing one isn't repeated. */
  private orderAt: number | null = null;
  /** When a click order was last given, so a loop of them can't flood the log. */
  private clickedAt: number | null = null;
  /** The ore it's after, and since when: what drifts away isn't worth chasing for ever. */
  private chase: { ore: Loose; since: number } | null = null;
  /** Ore it has given up on. */
  private ignored = new Set<Loose>();
  /**
   * The rocks it's working: the one it set out on, and the pieces its breaks made of it. Kept
   * until all of them are gone, since a new nearest one every tick would be a dancer.
   */
  private worked = new Set<Rock>();
  /** Every rock it has seen, so a piece a break has just made can be told from one drifting in. */
  private known = new Set<Rock>();
  /** Where each rock of `worked` was last seen, for telling its pieces from the rest of the field. */
  private wasAt = new Map<Rock, { x: number; y: number }>();
  /** Ore its own shots freed that is still out there, and where it last saw each piece. */
  private ownOre = new Map<Loose, { x: number; y: number; count: number }>();
  /** The standoff point it picked beside a rock, and where the rock was then, kept while it stays put. */
  private beside: { rock: Rock; x: number; y: number; at: { x: number; y: number } } | null = null;
  /** Which way the turn keys are held, when they last went down, so a held turn is one input. */
  private turnPush = 0;
  private turnAt: number | null = null;
  /** Whether it's holding the fire button down. */
  private firing = false;
  /** Why it last set out for home, so the trip is announced once. */
  private homeSaid: string | null = null;
  /** The field a trip out is flying to, kept until it's stopped or in: one drag a trip. */
  private outbound: Poi | null = null;
  /** The station a trip out is still getting clear of, or null. */
  private clearing: Poi | null = null;
  /** Which way round that station it goes: settled once, so a field dead behind can't flap it. */
  private exitSide = 1;
  /** What it's doing and why, by the rules (`src/minds.ts`). */
  readonly mind: Mind = newMind();
  /** The sim of this tick, for the rules' triggers and actions. */
  private game!: Sim;
  /** The player role made ready, and the minds file it came from. */
  private role: { file: MindsFile; made: CompiledRole } | null = null;
  /** Nothing more fits, until some ore has left the ship. */
  private full = false;
  /** Why it's taking home a hold that isn't full, until some ore has left the ship. */
  private takeHome: string | null = null;
  /** Seconds the entry has been shut. */
  private shut = 0;
  /** Clearing the entry: when the last block was placed, the ones that won't place, and since when it shakes. */
  private clearingEntry: { placedAt: number; tried: Set<unknown>; shakeAt: number | null } | null = null;
  /** The station it's going to or at, and what it has watched there. */
  private stop: Stop | null = null;
  private watch: { state: string; since: number; ore: number; oreSince: number } | null = null;
  /** Stations that wouldn't take its ore, until one does. */
  private refused = new Set<Poi>();
  /** Stations that had no rounds for its empty guns, or couldn't fix what's broken, until it's served. */
  private unserved = new Set<Poi>();
  /** The credits it had when a service was done with it: not worth asking again without more. */
  private servedWith: number | null = null;
  /** What a station's shop wouldn't sell it: "station part". */
  private noSale = new Set<string>();
  /** The rock it set out for, when it last looked for one, the one it's shooting, and whether it's scooping. */
  private target: Rock | null = null;
  private lookedAt = -Infinity;
  private shooting: Rock | null = null;
  private scooping = false;
  /**
   * The last order for ore: the piece, when, and where the order's spot was against it. The field
   * moves and carries both, so a place in the world would say the ore had moved when it hadn't.
   * `until`: for a drag, when it's done: Infinity is once the pilot has flown it, a nudge has its own time.
   */
  private pileClick: { ore: Loose; at: number; dx: number; dy: number; vx: number; vy: number; until: number | null } | null = null;
  /** The way out of the field it took to fly home, settled once: null is straight home. */
  private outWay: number | null | undefined = undefined;
  /** The last drag home: out of the field, past a rock, or the one burn for home itself, and its heading. */
  private homeLeg: { kind: "out" | "slip" | "home"; heading: number } | null = null;
  /** When it last clicked or dragged for home. */
  private homeClickAt: number | null = null;
  /** When it last left a dock or a ring, and how long its trips take. */
  private tripAt: number | null = null;
  private tripSeconds = USUAL_TRIP;
  /** Whether it was in a dock last tick, so arriving is said once. */
  private port = false;
  /** Snags already said, by part and reason: the same refusal at every dock is one finding. */
  private said = new Set<string>();
  /** The mounts that don't work, as last seen: a break is said once, and a repaired one again. */
  private broken = new Set<MountId>();
  /** The mount that broke most recently, for why it's heading home. */
  private brokeMount: MountId | null = null;
  /** The hull and the upkeep the run began with, so the report says what it cost. */
  private hullAt = 0;
  private upkeepAt = 0;
  /** Its dice, and what they were seeded with: null buys along the journey alone. */
  private readonly dice: { seed: number; roll: () => number } | null;
  /** What the dice picked: it saves up for that. */
  private pick: Pick | null = null;
  /** What it has bought and is getting fitted. */
  private buying: Buying | null = null;
  /** In a dock: whether it has looked at the shop there, and whether it's done shopping this visit. */
  private shop: { looked: boolean; done: boolean } | null = null;
  /** Visits in a row the shop couldn't sell the pick, and the credits earned by then: it makes a trip before it asks again. */
  private misses = 0;
  private missedAt: number | null = null;
  /** The trips it had made when a shop had nothing for it. */
  private nothingAt: number | null = null;
  /** The trip it's on, and what it had seen at the last tick. */
  private trip!: TripTally;
  private tripEarned = 0;
  private tripInputs = 0;
  private shots = new WeakSet<object>();
  /** Its hands on the ship: the click pilot's orders, or the keys without Click to move (`./hands.ts`). */
  private readonly program = new ProgramHands();
  private readonly keys = new KeyHands();

  constructor(options: BotOptions) {
    this.plan = options.plan;
    this.log = options.log ?? new BotLog();
    this.stuck = (options.stuckMinutes ?? STUCK_MINUTES) * 60;
    this.stalls = options.stalls ?? false;
    this.live = options.live ?? false;
    this.style = options.style ?? null;
    this.dice = options.dice === undefined ? null : { seed: options.dice, roll: botDice(options.dice) };
  }

  /**
   * The vocabulary in code (`PLAYER_TRIGGERS` and `PLAYER_ACTIONS` in `src/minds.ts`). Nothing in here
   * runs out of view: it's the player's own ship.
   */
  static readonly MIND: Vocabulary<Bot> = {
    words: { triggers: PLAYER_TRIGGERS, actions: PLAYER_ACTIONS },
    triggers: {
      wrecked: (b) => !!b.game.down,
      workOnPad: (b) => b.hasDockWork(),
      onPad: (b) => b.game.isDocked(),
      moduleBroken: (b) => b.brokenReason(b.game) !== null,
      hullBelow: (b, value) => b.game.ship.hull < value && b.worthAsking(),
      fuelBelow: (b, value) => b.game.tuning.fuel && b.game.fuelMax(b.game.ship) > 0 && b.game.ship.fuel < (b.game.fuelMax(b.game.ship) * value) / 100 && b.worthAsking(),
      // Out of rounds, it scoops what lies loose first, as a player would before flying off for more.
      gunsDry: (b) => b.game.outOfAmmo(b.game.ship) && !b.oreToScoop(),
      holdFull: (b) => b.full || b.takeHome !== null,
      entryClogged: (b) => b.shut >= CLOG_SECONDS && b.game.ship.loose.length > 0,
      wantsShop: (b) => b.wantsShop(),
    },
    actions: {
      rebuild: { run: (b) => (b.down(b.game), true), done: (b) => !b.game.down },
      useDock: { isUseful: (b) => b.hasDockWork(), run: (b) => b.useDock() },
      leaveDock: { run: (b) => b.leaveDock(), done: (b) => !b.game.isDocked() },
      goToService: { run: (b) => b.service(), done: (b) => b.game.isDocked(), stop: (b) => b.leaveStop() },
      sell: {
        isUseful: (b) => b.oreAboard > 0 || b.game.onBeam(b.game.ship),
        run: (b) => b.sell(),
        stop: (b) => b.leaveStop(),
      },
      clearEntry: {
        isPossible: (b) => b.game.ship.loose.length > 0,
        run: (b) => b.clearEntry(),
        stop: (b) => void b.stopClearing(),
      },
      goToDock: { isUseful: (b) => b.wantsShop(), run: (b) => b.goToDock(), stop: (b) => b.leaveStop() },
      mine: { run: (b) => b.sweep() },
      mineGrab: { run: (b) => b.grab() },
    },
    noAction: (b) => b.trigger(b.game, false, ""),
    noActionFar: () => {},
  };

  /** One tick of play, before the world moves. */
  step(sim: Sim): void {
    if (this.end) return;
    this.game = sim;
    if (!this.began) this.begin(sim);
    // The wreck itself empties the bay: what was aboard is read before the hold is counted again.
    this.noteWreck(sim);
    this.noteHold(sim);
    this.noteDamage(sim);
    this.noteOwnOre(sim);
    this.noteTally(sim);
    if (!sim.down) {
      this.noteBack(sim);
      this.track(sim);
      // Over: no order, key or trigger left held behind it.
      if (this.end) {
        this.release(sim);
        return;
      }
      if (this.log.autoMineAt === null && this.autoMines(sim)) {
        this.log.autoMineAt = sim.now;
        this.log.event(sim.now, "auto-mine working: the trigger is the program's from here");
      }
      const docked = sim.isDocked();
      if (docked && !this.port) this.arrive(sim);
      this.port = docked;
      this.noteBreaks(sim, docked);
      // The beam has the ship: nothing to steer, and any key would take it back.
      const stage = sim.ship.dock?.stage;
      if (stage === "beamIn" || stage === "beamOut") {
        this.trigger(sim, false, "");
        if (this.keys.active) this.keys.cancel(sim);
        this.letGoTurn(sim);
        return;
      }
      this.noteShop(sim, docked);
      // At a dead end: it waits where it is, then tries again.
      if (this.waitUntil !== null) {
        if (sim.now < this.waitUntil) return;
        this.waitUntil = null;
      }
    }
    // Each tick turns by hand afresh, or not at all.
    this.letGoTurn(sim);
    think(this.mind, this.playerRole(), Bot.MIND, this);
    if (sim.down) {
      if (this.keys.active) this.keys.cancel(sim);
    } else if (this.hands(sim).byKeys) this.keys.step(sim);
    // A stall the actions found ends it here, and the game takes the ship back on this very tick.
    if (this.end) this.release(sim);
    if (sim.ship.earned !== this.earned) {
      this.earned = sim.ship.earned;
      this.log.sample(sim.now, this.earned);
    }
  }

  /**
   * Another way to play from here on, with the ship, the log and what it was saving for as they are:
   * watch mode's routines (`docs/watch-mode-plan.md`, step 3). The step it had got to is kept too, so
   * coming back to a journey doesn't announce it all again.
   */
  playAs(plan: Plan | null, style: Style | null): void {
    this.plan = plan;
    this.style = style;
    this.role = null;
    if (this.began) this.where = this.stepText(this.game);
  }

  /** Hands the ship back: no order, no fire, no turn key held. */
  release(sim: Sim): void {
    this.trigger(sim, false, "");
    const hands = this.hands(sim);
    if (hands.active) hands.stop(sim);
    this.keys.cancel(sim);
    this.turnPush = 0;
    Object.assign(sim.controls, { thrust: 0, strafe: 0, turn: 0, fire: false });
    this.orderAt = null;
    this.outbound = null;
    this.clearing = null;
  }

  /** The hands it flies with this tick: the keys while Click to move isn't working, else the click pilot. */
  private hands(sim: Sim): Hands {
    if (flownByKeys(sim.ship)) return this.keys;
    if (this.keys.active) this.keys.cancel(sim);
    return this.program.on(sim);
  }

  /** What it's doing, for the panel on screen: the job, what it's after, and the last of its log. */
  status(): string[] {
    const { job } = this.mind;
    const lines = [
      `BOT  role player  ${this.where}`,
      this.end ? `over: ${this.log.end?.reason ?? this.end}` : job ? `job: ${job.action} (${job.relevance}) [${job.reason}]` : "job: none",
    ];
    const step = this.plan && this.began ? currentStep(this.game.ship, this.plan) : null;
    lines.push(this.plan && step !== null ? `saving for: ${this.plan.steps[step].label}` : this.pick ? `saving for: ${partOf(this.pick.part).label.toLowerCase()} (${Math.round(this.pick.odds * 100)} %)` : "saving for: nothing");
    const bought = this.log.lastPurchase();
    if (bought) lines.push(`last bought: ${bought}`);
    lines.push(...this.log.last.map((line) => `${clock(this.log.since(line.at))}  ${line.text}`));
    return lines;
  }

  /**
   * The player role, made ready from the minds file in play. A draft from before the role existed
   * falls back to the shipped one. A `style` swaps the mining strategy for its own.
   */
  private playerRole(): CompiledRole {
    const file = mindsFileNow();
    if (this.role?.file === file) return this.role.made;
    const source = file.roles.some((role) => role.id === "player") ? file : SHIPPED_MINDS;
    const data = structuredClone(source);
    const role = data.roles.find((each) => each.id === "player");
    if (role && this.style) role.strategies = [...role.strategies.filter((id) => id !== "sweep" && id !== "grab"), this.style];
    this.role = { file, made: compileRole("player", Bot.MIND.words, data) };
    return this.role.made;
  }

  /** The step it's on, or that it's mining without a journey. */
  private stepText(sim: Sim): string {
    return this.plan ? stepName(sim.ship, this.plan) : "no journey";
  }

  /** The ore aboard, and whether the entry lets more in: a full hold stays one until ore has left. */
  private noteHold(sim: Sim): void {
    const { ship } = sim;
    const ore = sim.oreIn(ship);
    if (ore < this.oreAboard) {
      this.full = false;
      this.takeHome = null;
    }
    this.oreAboard = ore;
    if (sim.intakeOpen(ship)) {
      this.shut = 0;
      return;
    }
    this.shut += TICK;
    if (this.shut >= CLOG_SECONDS && ship.loose.length === 0 && ore > 0) this.full = true;
  }

  /** Something to pay a station with, and not just back from one that did nothing for it, unless it can pay more now. */
  private worthAsking(): boolean {
    const { credits } = this.game.ship;
    if (this.oreAboard > 0) return true;
    return credits >= 1 && (this.servedWith === null || credits > this.servedWith);
  }

  private begin(sim: Sim): void {
    this.began = true;
    this.log.begin(sim.now);
    this.lastProgress = sim.now;
    this.earned = sim.ship.earned;
    this.wrecks = sim.ship.wrecks;
    this.hullAt = sim.ship.damageTaken;
    this.upkeepAt = sim.ship.upkeep;
    this.where = this.stepText(sim);
    this.tripEarned = sim.ship.earned;
    this.trip = this.newTrip(sim);
    for (const shot of sim.shots) this.shots.add(shot);
    this.log.event(sim.now, `${this.live ? "bot in" : "new game"}, ${sim.ship.model}, ${Math.round(sim.ship.credits)} cr`);
    if (this.dice) this.log.event(sim.now, `its dice for upgrades: seed ${this.dice.seed}`);
  }

  // Its trips, for the report and the dice (`./shopping.ts`).

  private newTrip(sim: Sim): TripTally {
    const { own, damage } = this.log;
    return {
      credits: 0,
      seconds: 0,
      inputs: 0,
      rounds: 0,
      aiming: 0,
      travel: 0,
      freedAt: own.freed,
      pickedAt: own.picked,
      hullAt: damage.hullLost,
      ore: false,
      ended: "",
      wrecked: false,
      partial: !this.log.trips.length && sim.oreIn(sim.ship) > 0,
    };
  }

  /**
   * Keeps the trip it's on, from one sale to the next: it ends once the ore it had is off the ship and
   * paid for. Time in a dock, and the way there to shop, is the shopping's and not the trip's.
   */
  private noteTally(sim: Sim): void {
    const { ship } = sim;
    const { trip, log } = this;
    const shopping = !sim.down && (sim.isDocked() || this.mind.job?.action === "goToDock");
    if (!shopping) {
      trip.seconds += TICK;
      trip.inputs += log.inputs.length - this.tripInputs;
    }
    this.tripInputs = log.inputs.length;
    for (const shot of sim.shots) {
      if (shot.from !== ship || this.shots.has(shot)) continue;
      this.shots.add(shot);
      trip.rounds++;
    }
    const earned = Math.max(0, ship.earned - this.tripEarned);
    this.tripEarned = ship.earned;
    if (this.oreAboard > 0) trip.ore = true;
    // The last of a sale, landing after the trip was closed, is that trip's.
    const before = log.trips[log.trips.length - 1];
    if (earned > 0 && !trip.ore && before) before.credits += earned;
    else trip.credits += earned;
    if (!trip.ore || trip.credits <= 0 || this.oreAboard > 0 || sim.onBeam(ship)) return;
    if (!trip.partial) {
      const { own, damage } = log;
      log.trips.push({
        credits: trip.credits,
        seconds: trip.seconds,
        inputs: trip.inputs,
        freed: own.freed - trip.freedAt,
        picked: own.picked - trip.pickedAt,
        rounds: trip.rounds,
        hullLost: damage.hullLost - trip.hullAt,
        aiming: trip.aiming,
        travel: trip.travel,
        ended: trip.wrecked ? `wrecked, then ${trip.ended || "sold"}` : trip.ended || "sold",
        full: trip.ended === HOLD_FULL,
      });
    }
    this.trip = this.newTrip(sim);
  }

  // The dice: what to buy where there's no journey, or it's finished.

  /** Whether the dice have the say: there are some, and no journey step is left. */
  private dicing(sim: Sim): boolean {
    return this.dice !== null && (!this.plan || currentStep(sim.ship, this.plan) === null);
  }

  private fittedModules(sim: Sim): Module[] {
    return Object.values(sim.ship.fit).flatMap((module) => (module ? [module] : []));
  }

  /** Each tick out of the beam: notes what it bought once that works, and in a dock looks at the shop once and rolls. */
  private noteShop(sim: Sim, docked: boolean): void {
    if (!docked) {
      this.shop = null;
      return;
    }
    const shop = (this.shop ??= { looked: false, done: false });
    if (this.buying && working(sim.ship, this.buying.part)) {
      this.bought(sim, true);
      shop.looked = false;
    }
    const base = sim.baseAt();
    if (!base || shop.looked || shop.done || this.buying || !this.dicing(sim)) return;
    shop.looked = true;
    const { pick } = this;
    if (pick) {
      if (sim.sellsHere(sim.ship, pick.part)) {
        this.misses = 0;
        this.missedAt = null;
        return;
      }
      this.missed(sim);
      if (this.pick) return;
    }
    const offer = offerAt(sim, sim.ship, base);
    for (const part of offer.unmarked) this.log.unmarked.add(part);
    this.pick = rollFor(offer, this.log.trips, this.dice!.roll);
    this.nothingAt = this.pick ? null : this.log.trips.length;
    this.log.event(sim.now, this.pick ? pickText(this.pick) : `nothing it could use at ${sim.baseName(base.id)}`);
  }

  /** A visit where the shop couldn't sell the pick: after two in a row it rolls again. */
  private missed(sim: Sim): void {
    if (!this.pick) return;
    this.misses++;
    this.missedAt = sim.ship.earned;
    if (this.shop) this.shop.done = true;
    this.log.event(sim.now, `no ${partOf(this.pick.part).label.toLowerCase()} to be had here`);
    if (this.misses < 2) return;
    this.dropPick();
    if (this.shop) this.shop.done = false;
  }

  private dropPick(): void {
    this.pick = null;
    this.misses = 0;
    this.missedAt = null;
  }

  /** What it bought is working, or won't go on: for the report, and the old part is put away. */
  private bought(sim: Sim, fitted: boolean): void {
    const { buying } = this;
    if (!buying) return;
    this.buying = null;
    const on = this.fittedModules(sim);
    const replaced = fitted ? buying.had.filter((module) => !on.includes(module)) : [];
    this.log.purchases.push({ part: buying.part, replaced: replaced.map((module) => module.part), price: buying.price, odds: buying.odds, trip: this.log.trips.length, at: sim.now, fitted });
    if (this.pick?.part === buying.part) this.dropPick();
    if (buying.odds === null) return;
    for (const module of replaced) this.putAway(sim, module);
    if (fitted && partOf(buying.part).kind === "computer") this.loadOwned(sim);
  }

  /**
   * An old part the dice replaced: into the locker, or it stays in the bay if it takes little of it, or
   * else it's sold. It would take ore room for good there.
   */
  private putAway(sim: Sim, old: Module): void {
    const { ship, now } = sim;
    const label = partOf(old.part).label.toLowerCase();
    const index = ship.hold.findIndex((item) => item.module === old);
    // Gone to the locker by itself.
    if (index < 0) return;
    if (sim.toLocker(ship, { at: "hold", index })) {
      this.log.input(now, "store", `${label} in the locker`);
      return;
    }
    let cells = 0;
    for (const module of Object.values(ship.fit)) {
      const grid = works(module) ? partOf(module.part).bay : undefined;
      if (grid) cells += grid.w * grid.h;
    }
    const { w, h } = shapeOf(old.part);
    if (w * h <= cells * SPARE_SHARE) return;
    if (sim.sellItem(ship, { at: "hold", index })) this.log.input(now, "sell", `${label}, no room to keep it`);
    else this.snag(sim, old.part, "no room to keep it, and the station won't buy it");
  }

  /** A new computer: what it owns and can use is loaded, as far as it fits. */
  private loadOwned(sim: Sim): void {
    const { ship } = sim;
    for (const id of ship.software) {
      if (!USE_MARKS[id] || ship.programs.includes(id)) continue;
      if (sim.setProgram(ship, id, true)) this.log.input(sim.now, "load", partOf(id).label.toLowerCase());
    }
  }

  // The plan, and how the run ends.

  /** Announces the step it's on, and ends the run at the goal or once it has stalled. */
  private track(sim: Sim): void {
    const { now } = sim;
    const step = this.plan ? currentStep(sim.ship, this.plan) : null;
    if (this.plan && step === null && this.at < this.plan.steps.length) {
      // The last step done counts too, so the report has the time of it.
      for (let done = Math.max(0, this.at); done < this.plan.steps.length; done++) this.log.step(done, this.plan.steps[done].label, now);
      this.at = this.plan.steps.length;
      this.where = this.stepText(sim);
      this.log.event(now, `goal reached: all ${this.plan.steps.length} steps`);
      // Playing in the game it goes on mining: only a run ends at its goal.
      if (!this.live) {
        this.finish(sim, "goal");
        return;
      }
    }
    if (this.plan && step !== null && step !== this.at) {
      // Steps only go backwards when a wreck takes something away, which the log says above.
      if (this.at >= 0 && step > this.at) for (let done = this.at; done < step; done++) this.log.step(done, this.plan.steps[done].label, now);
      this.at = step;
      this.where = this.stepText(sim);
      this.log.event(now, `step ${step + 1}: ${this.plan.steps[step].label}`);
      this.lastProgress = now;
      this.orderAt = null;
      this.log.closeStall(now);
    }
    if (sim.ship.earned > this.earned) {
      this.earned = sim.ship.earned;
      this.log.sample(now, this.earned);
      this.lastProgress = now;
      this.log.closeStall(now);
      // Sold: the next load starts from here.
      this.oreBest = this.oreAboard;
    }
    // A hold filling up is the run working, even before anything is sold: mining close to the
    // rock takes longer per load than shooting from across the field, and being slow at it isn't
    // being stuck.
    if (this.oreAboard > this.oreBest) {
      this.oreBest = this.oreAboard;
      this.lastProgress = now;
    }
    if (now - this.lastProgress <= this.stuck) return;
    if (!this.stalls) this.finish(sim, "stuck");
    // It keeps flying what it's doing: a stall that's already open says it.
    else if (!this.log.openStall()) this.stall(sim, `nothing bought and nothing earned for ${Math.round(this.stuck / 60)} game minutes`, false);
  }

  /**
   * A dead end: no station takes its ore, none has rounds or can fix what's broken. Without stalls
   * the run ends there. With them it's a stall, unless it's broke: it waits where it is and tries
   * again in a game minute, every station a fresh choice, since stocks and prices move.
   */
  private deadEnd(sim: Sim, reason: string): void {
    if (!this.stalls) {
      this.finish(sim, "stuck", reason);
      return;
    }
    const broke = this.broke(sim);
    if (broke) {
      this.finish(sim, "broke", `broke: ${broke}`);
      return;
    }
    this.stall(sim, reason.replace(/^stuck: /, ""), true);
  }

  /** Opens a stall, or keeps the one open for the same reason. `wait`: it had nothing to do, so it waits and tries again. */
  private stall(sim: Sim, why: string, wait: boolean): void {
    this.log.stall(sim.now, this.doing(sim), why);
    if (!wait) return;
    this.waitUntil = sim.now + STALL_RETRY;
    this.refused.clear();
    this.unserved.clear();
    this.leaveStop();
    this.release(sim);
  }

  /** What it's doing and where, in words: for a stall, and the runs' record once a minute. */
  doing(sim: Sim): string {
    const { ship } = sim;
    const job = this.mind.job?.action ?? "no job";
    const base = sim.baseAt();
    const where = this.waitUntil !== null
      ? `waiting ${base ? `at ${sim.baseName(base.id)}` : `in ${sim.fieldName(sim.miningFieldAt(ship.x, ship.y).id)}`}`
      : this.stop
        ? `flying to ${this.nameOf(sim, this.stop.station)}`
        : sim.isDocked() && base
          ? `docked at ${sim.baseName(base.id)}`
          : `in ${sim.fieldName(sim.miningFieldAt(ship.x, ship.y).id)}`;
    return `${job}, ${where}${sim.outOfAmmo(ship) ? ", guns empty" : ""}`;
  }

  /**
   * Whether it can do nothing at all (`docs/bot-runs-plan.md`, step 1): what stops it mining (no
   * rounds for any gun, a broken gun), nothing aboard to sell, and fewer credits than the cheapest
   * fix for it at any station's price. In words with the numbers, or null while it can still go on.
   */
  private broke(sim: Sim): string | null {
    const { ship } = sim;
    if (this.oreAboard > 0 || sim.onBeam(ship)) return null;
    const credits = Math.round(ship.credits);
    const needs: string[] = [];
    if (sim.outOfAmmo(ship)) {
      let cheapest = Infinity;
      for (const module of Object.values(ship.fit)) {
        const item = module ? partOf(module.part).consumes?.item : undefined;
        if (!item) continue;
        for (const base of sim.bases) cheapest = Math.min(cheapest, sim.price(sim.at(base), SHIP, item as PartId));
      }
      if (ship.credits >= cheapest) return null;
      needs.push(`no rounds, the cheapest box ${Number.isFinite(cheapest) ? `${Math.round(cheapest)} cr` : "nowhere"}`);
    }
    const gun = this.brokenGun(sim);
    if (gun) {
      const { part, wear } = gun;
      let cheapest = wear < 1 ? sim.tuning.repairCost : Infinity;
      if (wear >= 1) for (const base of sim.bases) cheapest = Math.min(cheapest, sim.price(sim.at(base), SHIP, part));
      if (ship.credits >= cheapest) return null;
      needs.push(`the ${partOf(part).label.toLowerCase()} broken, the cheapest repair ${Number.isFinite(cheapest) ? `${Math.round(cheapest)} cr` : "nowhere"}`);
    }
    if (needs.length === 0) return null;
    return `${needs.join("; ")}, nothing aboard to sell, ${credits} cr in hand`;
  }

  /** A gun that doesn't work, or null: what stops it mining besides its rounds. */
  private brokenGun(sim: Sim): Module | null {
    for (const module of Object.values(sim.ship.fit) as (Module | undefined)[]) {
      // `works` narrows, so the broken one is told by what it is first.
      if (module && partOf(module.part).consumes && !works(module as Module | undefined)) return module;
    }
    return null;
  }

  private finish(sim: Sim, why: "goal" | "stuck" | "broke", reason?: string): void {
    const step = this.stepText(sim);
    // A journey's last buy counts, though the run ends on it.
    if (this.buying && working(sim.ship, this.buying.part)) this.bought(sim, true);
    this.end = why;
    this.log.closeStall(sim.now);
    this.log.end = { why, at: sim.now, step, reason };
    if (reason) this.log.event(sim.now, reason);
    if (why === "stuck") {
      const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
      const past = Math.hypot(field.poi.x - sim.ship.x, field.poi.y - sim.ship.y) - field.radius;
      const last = this.log.inputs.slice(-3).map((input) => `${input.kind} ${input.detail}`);
      this.log.event(
        sim.now,
        [
          reason ? `stuck on ${step}` : `stuck on ${step}: nothing bought and nothing earned for ${Math.round(this.stuck / 60)} game minutes`,
          `  at ${Math.round(sim.ship.x)}, ${Math.round(sim.ship.y)}, ${Math.round(past)} past the edge of ${sim.fieldName(field.id)}`,
          `  credits ${Math.round(sim.ship.credits)}, ${sim.oreIn(sim.ship)} ore aboard`,
          `  last inputs: ${last.join(" | ") || "none"}`,
        ].join("\n"),
      );
    }
    this.release(sim);
  }

  // What broke, and what the hits cost.

  /**
   * Notices a module that has stopped working: every one of them, not only the gun, and one
   * that breaks, is repaired and breaks again is two breaks. Said in space only, since a docked
   * ship is being repaired by its dock and its break is not the run's news.
   */
  private noteBreaks(sim: Sim, docked: boolean): void {
    const found = new Set<MountId>();
    for (const [mount, module] of Object.entries(sim.ship.fit) as [MountId, Module | undefined][]) {
      if (!module || works(module)) continue;
      found.add(mount);
      if (this.broken.has(mount)) continue;
      this.brokeMount = mount;
      if (docked) continue;
      const label = this.labelOf(mount, sim);
      this.log.broke(sim.now, label);
      this.log.event(sim.now, `${label} broken at ${Math.round(sim.ship.x)}, ${Math.round(sim.ship.y)}`);
    }
    this.broken = found;
  }

  /** The module that isn't working, in the shop's words, or null while every one does. */
  private brokenReason(sim: Sim): string | null {
    const newest = this.brokeMount;
    if (newest !== null && sim.ship.fit[newest] && !works(sim.ship.fit[newest])) return this.labelOf(newest, sim);
    for (const [mount, module] of Object.entries(sim.ship.fit) as [MountId, Module | undefined][]) {
      if (module && !works(module)) return this.labelOf(mount, sim);
    }
    return null;
  }

  private labelOf(mount: MountId, sim: Sim): string {
    const module = sim.ship.fit[mount];
    return module ? partOf(module.part).label.toLowerCase() : "module";
  }

  /**
   * What the hits have cost so far: hull lost, and credits on repairs and rebuilds. Counted as
   * the growth of the ship's own two tallies each tick, so a wreck that reset them would lose
   * nothing (it doesn't: `respawn` and `bareHull` leave both alone).
   */
  private noteDamage(sim: Sim): void {
    const { damageTaken, upkeep } = sim.ship;
    const hull = Math.max(0, damageTaken - this.hullAt);
    const credits = Math.max(0, upkeep - this.upkeepAt);
    this.hullAt = damageTaken;
    this.upkeepAt = upkeep;
    if (hull === 0 && credits === 0) return;
    this.log.damage = {
      hullLost: this.log.damage.hullLost + hull,
      repairCredits: this.log.damage.repairCredits + credits,
    };
  }

  /**
   * Counts the ore its own shots freed, and how much of it the ship took: a piece that leaves the
   * water within a hull's length of the ship was taken, not lost to the drift.
   */
  private noteOwnOre(sim: Sim): void {
    const { ship } = sim;
    const here = new Set(sim.ores);
    for (const ore of sim.ores) {
      if (ore.from !== ship) continue;
      const was = this.ownOre.get(ore);
      if (!was) this.log.own.freed += ore.count;
      // Scooped a piece at a time: what it holds goes down before it's gone.
      else if (ore.count < was.count && Math.hypot(ore.x - ship.x, ore.y - ship.y) < OWN_TAKEN) this.log.own.picked += was.count - ore.count;
      this.ownOre.set(ore, { x: ore.x, y: ore.y, count: ore.count });
    }
    for (const [ore, at] of this.ownOre) {
      if (here.has(ore)) continue;
      this.ownOre.delete(ore);
      if (Math.hypot(at.x - ship.x, at.y - ship.y) < OWN_TAKEN) this.log.own.picked += at.count;
    }
  }

  // A wreck, the pod, and the yard.

  private noteWreck(sim: Sim): void {
    if (sim.ship.wrecks <= this.wrecks) return;
    this.wrecks = sim.ship.wrecks;
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    this.log.event(sim.now, `wrecked in ${sim.fieldName(field.id)}, ${this.oreAboard} ore and ${Math.max(0, Math.round(sim.ship.credits))} cr aboard`);
    this.loss = { at: sim.now, ore: this.oreAboard, cost: 0 };
    this.trip.wrecked = true;
    if (this.buying) this.bought(sim, false);
    this.visit = null;
    this.orderAt = null;
    this.outbound = null;
    this.clearing = null;
    this.trigger(sim, false, "");
  }

  /** The yard has handed the ship back: says what the wreck cost, and plays on from the dock. */
  private noteBack(sim: Sim): void {
    const loss = this.loss;
    if (!loss || !sim.isDocked()) return;
    this.loss = null;
    this.podSaid = false;
    const minutes = Math.max(1, Math.round((sim.now - loss.at) / 60));
    this.log.wrecks.push({ at: loss.at, ore: loss.ore, back: sim.now, cost: loss.cost });
    this.log.event(sim.now, `back in a ship ${minutes} min later, the yard took ${loss.cost} cr, ${Math.round(sim.ship.credits)} cr aboard`);
    this.visit = null;
    this.orderAt = null;
    this.lastProgress = sim.now;
  }

  /** Riding the pod, or waiting on the yard: the game flies it, and the choice is the player's. */
  private down(sim: Sim): void {
    this.trigger(sim, false, "");
    this.visit = null;
    this.orderAt = null;
    const down = sim.down;
    if (!down) return;
    if (down.stage === "pod") {
      // Said once the wreck itself is on the record, so the log reads in the order it happened.
      if (this.podSaid || !this.loss) return;
      this.podSaid = true;
      this.log.event(sim.now, "the pod is on its way to the yard");
      return;
    }
    if (down.stage !== "choosing") return;
    // A journey is worth keeping: rebuild as it was when that can be paid for, else a bare hull.
    const offer = sim.rebuildOffer();
    const hull = sim.hullPrice(sim.ship.model);
    if (offer.missing.length === 0 && sim.ship.credits >= offer.cost - hull) {
      this.log.input(sim.now, "rebuild", `as it was, ${offer.cost} cr and ${Math.ceil(offer.seconds)} s`);
      if (this.loss) this.loss.cost = offer.cost;
      if (sim.chooseHull(true)) return;
    }
    this.log.input(sim.now, "hull", `a bare ${sim.ship.model}, ${hull} cr`);
    if (this.loss) this.loss.cost = hull;
    sim.chooseHull(false);
  }

  // In a dock: sell, buy, leave.

  /** In the dock at last: the trip is over, so nothing is flown and nothing is fired at. */
  private arrive(sim: Sim): void {
    this.trigger(sim, false, "");
    if (this.hands(sim).active) this.hands(sim).stop(sim);
    this.orderAt = null;
    this.visit = null;
    this.homeSaid = null;
    this.outbound = null;
    this.clearing = null;
    this.stop = null;
    this.watch = null;
    this.noteTrip(sim);
  }

  /** A trip ends at a dock or a ring: how long they take says where the station will be after the next. */
  private noteTrip(sim: Sim): void {
    if (this.tripAt === null) return;
    const took = sim.now - this.tripAt;
    this.tripAt = null;
    if (took > 30) this.tripSeconds = this.tripSeconds * 0.5 + took * 0.5;
  }

  /** Whether the dock it's in buys ore itself: one with a service ring only takes it there. */
  private dockBuys(sim: Sim): boolean {
    const body = sim.baseAt()?.body;
    return !!body && ringOf(body) === null && !this.refused.has(body);
  }

  /** The part the journey wants next, or else what the dice picked, or null. */
  private wanted(sim: Sim): PartId | null {
    const step = this.plan ? currentStep(sim.ship, this.plan) : null;
    if (this.plan && step !== null) return missingPart(sim.ship, this.plan.steps[step]);
    // Bought and not yet working: the workshop has it, or it's to be fitted.
    return this.dicing(sim) ? (this.buying?.part ?? this.pick?.part ?? null) : null;
  }

  /** What a part costs it in all: the dice leave the upkeep alone, a journey's step doesn't. */
  private needsCredits(sim: Sim, price: number): number {
    return this.dicing(sim) ? price + UPKEEP : price;
  }

  /** Whether there's anything to wait for or do in the dock it's in. */
  private hasDockWork(): boolean {
    const sim = this.game;
    const { ship } = sim;
    const base = sim.baseAt();
    if (!base || !sim.isDocked()) return false;
    if (this.oreAboard > 0 && this.dockBuys(sim)) return true;
    // What a dock still repairs, and a module it can't, which ends the run here.
    if (sim.canRepair(ship) || (this.brokenReason(sim) !== null && this.oreAboard === 0 && !sim.onBeam(ship))) return true;
    if (sim.ordersAt(base).length > 0) return true;
    const want = this.wanted(sim);
    if (!want || this.shop?.done || this.noSale.has(`${base.id} ${want}`)) return false;
    return this.ownsLoose(sim, want) || ship.credits >= this.needsCredits(sim, sim.partPrice(want, base));
  }

  /** Whether it owns a part that isn't working: a program not loaded, or a part in the bay or the locker here. */
  private ownsLoose(sim: Sim, want: PartId): boolean {
    const base = sim.baseAt();
    return sim.ship.software.has(want) || sim.ship.hold.some((item) => item.module.part === want) || (!!base && sim.lockerAt(base).items.some((item) => item.module.part === want));
  }

  /** In the dock: waits for it to buy and repair, then shops. */
  private useDock(): boolean {
    const sim = this.game;
    const base = sim.baseAt();
    if (!base) return false;
    const { now } = sim;
    this.trigger(sim, false, "");
    const ore = this.oreAboard;
    const visit = this.visit ?? (this.visit = { ore, value: this.oreValue(sim), sold: false });
    // A dock without a ring sells the ore aboard by itself, a piece at a time: stay until it's gone.
    if (ore > 0 && this.dockBuys(sim)) {
      this.sellingOn(sim);
      if (this.stalled(sim)) this.refuse(sim, base.body);
      return true;
    }
    if (visit.ore > 0 && ore === 0 && !visit.sold) {
      visit.sold = true;
      this.refused.clear();
      this.log.event(now, `docked at ${sim.baseName(base.id)}, sold ${visit.ore} ore for ${visit.value} cr, ${Math.round(sim.ship.credits)} in hand`);
    }
    // The dock repairs hull first, then worn modules, then destroyed ones: wait for it, so a
    // broken gun doesn't leave the dock with the bot. Then shop.
    if (sim.canRepair(sim.ship)) return true;
    // Done, and a module still doesn't work: this dock can't fix it, and nothing out there will.
    if (this.cantFix(sim)) return true;
    const want = this.wanted(sim);
    const before = sim.ship.credits;
    if (this.buy(sim)) {
      if (sim.ship.credits < before) this.lastProgress = now;
      return true;
    }
    if (want && this.dicing(sim)) this.notSold(sim);
    else if (want) this.noSale.add(`${base.id} ${want}`);
    return true;
  }

  /** The dice's pick couldn't be bought or fitted here: done shopping this visit. */
  private notSold(sim: Sim): void {
    // Paid for, and it won't go on: the old part stays, and it wants something else.
    if (this.buying) this.bought(sim, false);
    // Short of the money isn't the shop's doing: it saves on.
    else if (this.pick && sim.ship.credits >= this.needsCredits(sim, sim.partPrice(this.pick.part, sim.baseAt()))) this.missed(sim);
    if (this.shop) this.shop.done = true;
  }

  /** Ends the run when a module is broken with nothing left to sell for it. Says whether it did. */
  private cantFix(sim: Sim): boolean {
    const broken = this.brokenReason(sim);
    if (!broken || this.oreAboard > 0 || sim.onBeam(sim.ship)) return false;
    this.deadEnd(sim, `stuck: ${broken} broken and the dock can't fix it, ${Math.round(sim.ship.credits)} cr in hand`);
    return true;
  }

  /** Sell ore is off: it turns it on, as the player would in the ship screen. */
  private sellingOn(sim: Sim): void {
    if (sim.sellsOre(sim.ship)) return;
    if (sim.setCargoTweak(sim.ship, "sellOre", "on")) this.log.input(sim.now, "tweak", "Sell ore on");
  }

  /** Whether no ore has left the ship for a minute at a station. */
  private stalled(sim: Sim): boolean {
    const { now } = sim;
    const watch = (this.watch ??= { state: "", since: now, ore: this.oreAboard, oreSince: now });
    if (this.oreAboard !== watch.ore || sim.onBeam(sim.ship)) {
      watch.ore = this.oreAboard;
      watch.oreSince = now;
    }
    return now - watch.oreSince >= REFUSE_SECONDS;
  }

  /** A station that won't take its ore is left for the next: with none left, it's stuck. */
  private refuse(sim: Sim, station: Poi): void {
    this.refused.add(station);
    this.stop = null;
    this.watch = null;
    this.log.event(sim.now, `${this.nameOf(sim, station)} takes no more of its ore`);
    // Still with ore to sell: on to the next, out of the dock if it's in one.
    this.takeHome = "ore the last station wouldn't take";
    if (!this.pickStop(sim, "sell")) this.deadEnd(sim, "stuck: no station takes my ore");
  }

  private nameOf(sim: Sim, station: Poi): string {
    return sim.baseName(sim.baseOf(station)?.id ?? "");
  }

  /** Out of the dock: the launch from a pad or a berth, and from a dock zone the way out by hand. */
  private leaveDock(): boolean {
    const sim = this.game;
    const { ship } = sim;
    this.visit = null;
    this.tripAt = sim.now;
    this.trigger(sim, false, "");
    // Ore this pad wouldn't sell: to the ring with it.
    if (this.oreAboard > 0 && this.takeHome === null) this.takeHome = "ore the pad doesn't sell";
    // A pad with nothing to load its guns with: the next station for that.
    const pad = sim.baseAt();
    if (pad && sim.outOfAmmo(ship)) this.unserved.add(pad.body);
    if (ship.dock?.stage === "clamped") {
      const base = sim.baseAt();
      if (sim.launch()) this.log.input(sim.now, "launch", base ? `from ${sim.baseName(base.id)}` : "");
      return true;
    }
    this.leave(sim);
    return true;
  }

  /** What the dock pays for the ore aboard: each item's price from a ship to a station. */
  private oreValue(sim: Sim): number {
    let value = 0;
    for (const { module } of [...sim.ship.hold, ...sim.ship.loose]) if (isOreItem(module.part)) value += sim.price(SHIP, STATION, module.part);
    return value;
  }

  /** Buys the next thing the journey needs, if this shop will sell it. Says whether it did anything. */
  private buy(sim: Sim): boolean {
    const { ship, now } = sim;
    const want = this.wanted(sim);
    if (!want) return false;
    const label = partOf(want).label.toLowerCase();
    this.makeRoom(sim, want);
    // Owned but not running: a program the computer has no room for, which the game reports by doing nothing.
    if (ship.software.has(want)) {
      if (sim.setProgram(ship, want, true)) {
        this.log.event(now, `${label} loaded and running`);
        return true;
      }
      this.snag(sim, want, this.slotsReason(sim, want));
      return false;
    }
    // What it bought is being built in the workshop: it waits in the dock for it, as a player does.
    const base = sim.baseAt();
    if (base && sim.ordersAt(base).length > 0) return true;
    // Bought already and handed over into the bay or the locker: fit it from there.
    if (!isProgram(want)) {
      const inHold = ship.hold.findIndex((item) => item.module.part === want);
      const inLocker = base ? sim.lockerAt(base).items.findIndex((item) => item.module.part === want) : -1;
      const from = inHold >= 0 ? { at: "hold" as const, index: inHold } : inLocker >= 0 ? { at: "locker" as const, index: inLocker } : null;
      if (from) {
        if (this.fit(sim, want, from)) this.log.event(now, `${label} fitted`);
        else {
          this.snag(sim, want, "the ship wouldn't take it");
          // The dice want something else then; a journey's step stays what it is.
          if (this.dicing(sim)) return false;
        }
        return true;
      }
    }
    if (!sim.canBuy(ship, want)) {
      this.snag(sim, want, "this shop can't sell it to this ship");
      return false;
    }
    // Where the game would put it, asked before it's bought: a bay that isn't free swaps out the smallest, or else goes in the hold.
    const where = sim.whereBuyGoes(ship, want);
    const price = sim.partPrice(want, base);
    // What it can't pay for, the shop's own line won't sell: mine some more first.
    if (ship.credits < this.needsCredits(sim, price)) return false;
    this.log.input(now, "buy", `${label} for ${price} cr`);
    const buying: Buying = { part: want, price, odds: this.dicing(sim) ? (this.pick?.odds ?? null) : null, had: this.fittedModules(sim) };
    if (!sim.buyPart(ship, want)) {
      this.snag(sim, want, sim.buyRefused ?? "the shop turned it down");
      return false;
    }
    this.buying = buying;
    if (isProgram(want)) {
      if (working(ship, want)) this.log.event(now, `bought ${label} (${price}), running`);
      else this.snag(sim, want, this.slotsReason(sim, want));
      return true;
    }
    if (base && sim.ordersAt(base).some((order) => order.makes === want)) {
      this.log.event(now, `bought ${label} (${price}), being built`);
      return true;
    }
    if (where === null || where === "mount" || where === "swap") {
      this.log.event(now, `bought ${label} (${price}), fitted`);
      return true;
    }
    // It went into the bay or the locker: fit it from there, as a click on Fit does.
    const index = where === "hold" ? ship.hold.length - 1 : base ? sim.lockerAt(base).items.length - 1 : -1;
    if (index >= 0 && this.fit(sim, want, where === "hold" ? { at: "hold", index } : { at: "locker", index })) {
      this.log.event(now, `bought ${label} (${price}), fitted`);
    } else {
      this.snag(sim, want, "the ship wouldn't take it");
      if (this.dicing(sim)) return false;
    }
    return true;
  }

  /**
   * Fits a part from the bay or the locker, over what's there. The dice's bays and tanks go on the
   * smallest mount, and nothing goes on that would leave the ship unable to work.
   */
  private fit(sim: Sim, want: PartId, from: ItemPlace): boolean {
    const { ship } = sim;
    if (!this.dicing(sim)) return sim.fitItem(ship, from);
    const byClicks = ship.parts.has("clickMove");
    const could = canWork(ship, byClicks);
    if (!worthFitting(ship, want)) return false;
    const mount = mountFor(ship, want) ?? undefined;
    if (!sim.fitItem(ship, from, mount)) {
      // No room in the bay for the old part: from the locker, it goes there.
      if (from.at !== "hold" || !sim.toLocker(ship, from)) return false;
      const base = sim.baseAt();
      const index = base ? sim.lockerAt(base).items.findIndex((item) => item.module.part === want) : -1;
      if (index < 0 || !sim.fitItem(ship, { at: "locker", index }, mount)) return false;
    }
    if (could && !canWork(ship, byClicks)) this.snag(sim, want, "fitted, and the ship can't work with it");
    return true;
  }

  /**
   * Makes room in a full computer for a program the journey still wants. The turret aims for
   * the ship, so click-to-turn is the one that goes: what it does by hand the bot does with the
   * turn keys anyway. A player unloads it in the program screen the same way.
   */
  private makeRoom(sim: Sim, want: PartId): void {
    const { ship } = sim;
    if (!isProgram(want) || fitPrograms([...ship.programs.filter((id) => id !== want), want], computerBudget(ship)).dropped.length === 0) return;
    if (!hasSubtype(ship, "turret") || !ship.parts.has("clickTurn")) return;
    if (!sim.setProgram(ship, "clickTurn", false)) return;
    this.log.input(sim.now, "unload", `${partOf("clickTurn").label.toLowerCase()}, making room for ${partOf(want).label.toLowerCase()}`);
  }

  /** Why a program won't load, in the game's own numbers: the budget that's short, as "not enough RAM: 3 of 4 in use". */
  private slotsReason(sim: Sim, want: PartId): string {
    const { ship } = sim;
    const budget = computerBudget(ship);
    const use = programsUse(ship.programs.filter((id) => id !== want));
    const need = programsUse([want]);
    const short = (["cpu", "ram"] as const).filter((key) => use[key] + need[key] > budget[key]);
    if (short.length === 0) return "the computer wouldn't load it";
    return short.map((key) => `not enough ${key.toUpperCase()}: ${use[key]} of ${budget[key]} in use`).join(", ");
  }

  /** Out of the dock and back to the rocks: a drag towards the field, at the cruising speed. */
  private leave(sim: Sim): void {
    const base = sim.baseAt();
    if (!base?.body) return;
    this.visit = null;
    // One drag a trip: the dock calls this every tick until the ship is out of it.
    if (this.outbound) return;
    this.outTo(sim, `out to ${sim.fieldName(this.field(sim).id)}`);
  }

  /**
   * The way out of a station's own space, before the trip out proper: back out of the dock's open
   * side, then round the station on the side the field is on when the straight way to it crosses
   * the hull, at the undocking speed. One drag a leg. Says whether the trip out is still waiting
   * on it, in which case nothing is given towards the field yet.
   *
   * A field on the dock's own side leaves after the open-side leg alone, so there is one rule.
   * Which side it goes round is the side the field is on, settled when the way out starts.
   */
  private wayOut(sim: Sim, to: { x: number; y: number }, what: string): boolean {
    const { ship } = sim;
    const station = this.stationLeaving(sim);
    if (!station) {
      this.clearing = null;
      return false;
    }
    const here = stationAxes(station, ship.x, ship.y);
    const field = stationAxes(station, to.x, to.y);
    const out = Math.hypot(here.x, here.y);
    // Past every corner, with a clear way to the field: the trip out proper from here.
    const clear = stationClear(station);
    if (out >= clear && !crossesStation(station, here, field, STATION_PAD)) {
      this.clearing = null;
      return false;
    }
    // A field so close behind that no way round the near side clears it is not worth going round
    // for ever: past this the trip out is given as it used to be.
    if (out > clear * STATION_GIVE_UP) {
      this.clearing = null;
      return false;
    }
    if (this.clearing !== station) {
      this.clearing = station;
      this.exitSide = field.y !== 0 ? Math.sign(field.y) : Math.sign(here.y) || 1;
    }
    // One drag a leg: while the last leg's drag is still flying, it has the work in hand. A ship
    // still drifting out of a berth gets a leg straight away, whatever speed it drifted at.
    if (this.hands(sim).active) return true;
    const cos = Math.cos(station.rotation);
    const sin = Math.sin(station.rotation);
    // Away from the face it's at first (the dock's open side, the ring's, the tube's), as a player
    // backs out, then along the station's own side.
    const backing = out < clear;
    const away = Math.abs(here.x) >= Math.abs(here.y) ? { x: Math.sign(here.x) || 1, y: 0 } : { x: 0, y: Math.sign(here.y) };
    const way = backing ? away : { x: 0, y: this.exitSide };
    const ux = way.x * cos - way.y * sin;
    const uy = way.x * sin + way.y * cos;
    const base = sim.baseOf(station);
    const name = base ? sim.baseName(base.id) : "the station";
    this.dragAt(sim, ux, uy, UNDOCK_SPEED, `${what}, ${backing ? `out of ${name}'s dock` : `round ${name}`}`);
    return true;
  }

  /**
   * A drag that puts the ship on a heading at a speed of its own, rather than adding to the speed
   * it already has: the drawn velocity is against the ship's own motion, which is what the game's
   * `dragAbsolute` setting draws. Backing out of a station at sixty it goes sixty, and the trip
   * out that follows is the cruising speed rather than the cruising speed plus the backing out.
   */
  private dragAt(sim: Sim, ux: number, uy: number, speed: number, what: string): void {
    const { ship, now } = sim;
    const spot = { x: ship.x + ux * DRAG_START, y: ship.y + uy * DRAG_START };
    this.log.input(now, "move", `${what} at ${Math.round(spot.x)}, ${Math.round(spot.y)}, drifting ${speed}`);
    this.drift(sim, spot, ux * speed, uy * speed);
    this.orderAt = now;
    this.clickedAt = now;
  }

  /** A drag to a spot, ending up at a velocity against the surroundings, whatever the drag's own setting draws. */
  private drift(sim: Sim, spot: { x: number; y: number }, vx: number, vy: number): void {
    this.hands(sim).drag(sim, spot.x, spot.y, vx, vy);
  }

  /** The station a trip out still has to clear first, or null when none is close enough to be in it. */
  private stationLeaving(sim: Sim): Poi | null {
    const { ship } = sim;
    const dock = sim.nearestDock(ship.x, ship.y);
    return Math.hypot(dock.x - ship.x, dock.y - ship.y) <= STATION_NEAR + stationClear(dock) - STATION_CLEAR ? dock : null;
  }

  /**
   * Sets out for a field the way the user flies: a right drag towards its marker, a start's
   * length long, so the ship comes up to `CRUISE_SPEED` and coasts there rather than being
   * thrown at the rocks by a click on the far side of the field.
   *
   * Out of a station's own space it backs clear of the hull first: see `wayOut`.
   */
  private outTo(sim: Sim, what: string, again = false): void {
    if (this.outbound && !again) return;
    const { ship } = sim;
    const field = this.field(sim);
    if (this.wayOut(sim, field.poi, what)) return;
    const aim = this.fieldAim(sim, field);
    const dx = aim.x - ship.x;
    const dy = aim.y - ship.y;
    const out = Math.hypot(dx, dy) || 1;
    this.tripAt ??= sim.now;
    this.dragAt(sim, dx / out, dy / out, CRUISE_SPEED, what);
    this.outbound = field.poi;
  }

  /**
   * Where a trip out aims: the part of the field the station will be near after a usual trip, so the
   * way home stays short. Where the station hardly moves round the field, that's the near side.
   */
  private fieldAim(sim: Sim, field: { poi: Poi; radius: number }): { x: number; y: number } {
    const station = sim.nearestDock(sim.ship.x, sim.ship.y);
    const { poi } = field;
    const rx = station.x - poi.x;
    const ry = station.y - poi.y;
    const out = Math.hypot(rx, ry);
    if (out < 1) return poi;
    const vx = (station.x - station.px - (poi.x - poi.px)) / TICK;
    const vy = (station.y - station.py - (poi.y - poi.py)) / TICK;
    const round = ((rx * vy - ry * vx) / (out * out)) * this.tripSeconds;
    const angle = Math.atan2(ry, rx) + Math.max(-ORBIT_MOST, Math.min(ORBIT_MOST, round));
    return { x: poi.x + Math.cos(angle) * field.radius * 0.8, y: poi.y + Math.sin(angle) * field.radius * 0.8 };
  }

  /** Whether any rock worth breaking is close enough to stop for: small ones aren't. */
  private sighted(sim: Sim): boolean {
    const { ship } = sim;
    for (const rock of sim.rocks) {
      if (rock.arriving || rock.hp <= 0 || rock.tier === 0) continue;
      if (Math.hypot(rock.x - ship.x, rock.y - ship.y) <= SIGHT) return true;
    }
    return false;
  }

  /** Stops the trip out where it is: the drag cancelled, then the coast braked, as two clicks do. */
  private stopOut(sim: Sim): void {
    this.outbound = null;
    this.clearing = null;
    // A click on the ship cancels the move and leaves it coasting; the second stops the coast.
    this.hands(sim).stop(sim);
    this.hands(sim).stop(sim);
    this.orderAt = null;
    this.clickedAt = sim.now;
  }

  // Out in space: rock, ore, and the way home.

  /** The trip out, while there is one: clear of the station, then the drag until a rock is in sight. Says whether it's still on it. */
  private tripOut(sim: Sim): boolean {
    const { ship } = sim;
    this.visit = null;
    this.leaveStop();
    // Getting clear of the station it just left, before the trip out proper is given.
    if (this.clearing) {
      this.trip.travel += TICK;
      this.outTo(sim, `out to ${sim.fieldName(this.field(sim).id)}`);
      return true;
    }
    if (!this.outbound) return false;
    this.trip.travel += TICK;
    // A drag towards the field, stopped the moment a rock comes into sight.
    if (this.sighted(sim)) {
      this.log.input(sim.now, "stop", "a rock in sight");
      this.stopOut(sim);
      return true;
    }
    const field = this.field(sim);
    const inside = Math.hypot(field.poi.x - ship.x, field.poi.y - ship.y) < field.radius;
    // Still out and nothing in sight: the drag is doing the work, so there's nothing to give it.
    if (!inside) {
      // Unless the coast has died, short of the rocks, or would carry it past the field: then one more
      // leg. A leg that ended off its heading (on the keys, one given up as stuck) would coast on for ever.
      const poi = field.poi;
      const vx = (poi.x - poi.px - (ship.x - ship.px)) / TICK + ship.vx;
      const vy = (poi.y - poi.py - (ship.y - ship.py)) / TICK + ship.vy;
      const wide = passes(poi.x - ship.x, poi.y - ship.y, vx, vy, ship, 0) > field.radius;
      if (!this.hands(sim).active && (Math.hypot(ship.vx, ship.vy) < CRUISE_SPEED * 0.5 || wide)) {
        this.outTo(sim, `deeper into ${sim.fieldName(field.id)}`, true);
      }
      return true;
    }
    // At the field: the work takes it from here.
    this.outbound = null;
    return false;
  }

  /** Nothing to work: deeper into the field, or home with what it has. */
  private nothingToWork(sim: Sim): void {
    const { ship } = sim;
    this.trigger(sim, false, "");
    const field = this.field(sim);
    // Outside it and nothing to work: a trip out to the rocks, as from the dock, whatever is aboard.
    const outside = Math.hypot(field.poi.x - ship.x, field.poi.y - ship.y) - field.radius;
    if (this.oreAboard > 0 && outside <= 0) {
      this.takeHome ??= "nothing left in reach";
      return;
    }
    if (outside > 0) {
      this.outTo(sim, `deeper into ${sim.fieldName(field.id)}`);
      return;
    }
    const spot = { x: field.poi.x - field.radius * 0.4, y: field.poi.y };
    if (Math.hypot(spot.x - ship.x, spot.y - ship.y) > field.radius * 0.5) {
      this.head(sim, spot, `deeper into ${sim.fieldName(field.id)}`);
      return;
    }
    // Sitting in an empty field: nothing to do until rocks drift in.
    if (this.hands(sim).active) this.hands(sim).stop(sim);
  }

  // Mining by sweeping: all that's worth breaking there, then the piles (docs/player-bot-plan.md, step 2).

  private sweep(): boolean {
    const sim = this.game;
    const { ship, now } = sim;
    if (this.tripOut(sim)) return true;
    this.noteRocks(sim);
    const loose = looseInReach(ship, sim.ores, this.ignored);
    const room = sim.cargoSpace(ship);
    // With the guns dry there's nothing to shoot: it scoops what lies there, then goes for rounds.
    const rock = sim.outOfAmmo(ship) ? null : this.rockHere(sim);
    // It scoops once nothing there is worth shooting, or what lies loose would fill the bay, and
    // then until the piles are gone. A single piece doesn't stop it shooting.
    if (loose.length === 0) this.scooping = false;
    else if (!rock || loose.reduce((sum, ore) => sum + ore.count, 0) >= room) this.scooping = true;
    if (this.scooping) {
      const held = this.chase && loose.includes(this.chase.ore) ? { ore: this.chase.ore, count: this.chase.ore.count } : null;
      const pile = held ?? bestPile(ship, loose);
      if (pile) this.scoop(sim, pile);
      return true;
    }
    this.chase = null;
    if (rock) {
      this.fireAt(sim, rock);
      return true;
    }
    if (this.target && (this.target.hp <= 0 || !sim.rocks.includes(this.target))) this.target = null;
    if (!this.target && now - this.lookedAt >= LOOK_SECONDS) {
      this.lookedAt = now;
      this.target = pickTarget(ship, sim.rocks, room);
      this.worked.clear();
      if (this.target) this.worked.add(this.target);
      else this.nothingToWork(sim);
    }
    if (this.target) this.goBeside(sim, this.target);
    return true;
  }

  /**
   * The rock to shoot from where it is: the one it's on while that's worth a shot, or else the one
   * that takes the least turning. The pieces of what it broke count, and medium and large rocks by
   * them. A small rock it didn't make only counts right in front.
   */
  private rockHere(sim: Sim): Rock | null {
    const { ship } = sim;
    const gunReach = this.reach(sim) * 0.8;
    const busy = this.shooting !== null;
    const ok = (rock: Rock) => {
      if (!worthShooting(ship, rock) || Math.hypot(rock.x - ship.x, rock.y - ship.y) > gunReach) return false;
      // Too fast past it, or at it: an order has to slow the ship down first.
      if (Math.hypot(rock.vx - ship.vx, rock.vy - ship.vy) > FIRE_SPEED) return false;
      // The first shot at what it set out for is from close, so what it frees lies near.
      return busy || this.inReach(sim, rock);
    };
    if (this.shooting && sim.rocks.includes(this.shooting) && ok(this.shooting)) return this.shooting;
    const target = this.target && this.target.hp > 0 && sim.rocks.includes(this.target) ? this.target : null;
    let best: Rock | null = null;
    let bestCost = Infinity;
    for (const rock of sim.rocks) {
      if (rock.tier === 0 && !this.worked.has(rock) && !rightInFront(ship, rock)) continue;
      // With a target still to reach, what it passes on the way isn't worked.
      if (target && rock !== target && !busy && !this.worked.has(rock)) continue;
      if (!ok(rock)) continue;
      const cost = Math.abs(turnBetween(ship.angle, Math.atan2(rock.y - ship.y, rock.x - ship.x))) + Math.hypot(rock.x - ship.x, rock.y - ship.y) / 400;
      if (cost < bestCost) {
        bestCost = cost;
        best = rock;
      }
    }
    this.shooting = best;
    if (best) this.worked.add(best);
    return best;
  }

  /** Flies to just in front of a rock, on the side it comes from: a double click, or a drag matching its drift. */
  private goBeside(sim: Sim, rock: Rock): void {
    const { ship, now } = sim;
    this.trigger(sim, false, "");
    const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y) || 1;
    const off = Math.min(rock.radius + PARK_OFF, this.reach(sim) * 0.6);
    const spot = { x: rock.x + ((ship.x - rock.x) / distance) * off, y: rock.y + ((ship.y - rock.y) / distance) * off };
    const standing = this.beside?.rock === rock && this.hands(sim).active && Math.hypot(this.beside.at.x - rock.x, this.beside.at.y - rock.y) < REPEAT_DISTANCE;
    if (standing || (this.clickedAt !== null && now - this.clickedAt < 2)) return;
    this.beside = { rock, x: spot.x, y: spot.y, at: { x: rock.x, y: rock.y } };
    const run = this.clearRun(sim, spot, rock);
    const drifts = run === spot && Math.hypot(rock.vx, rock.vy) > DRIFTING;
    this.log.input(now, "move", `beside a rock at ${Math.round(run.x)}, ${Math.round(run.y)}${drifts ? ", matching its drift" : ""}`);
    if (drifts) this.drift(sim, run, rock.vx, rock.vy);
    else this.hands(sim).click(sim, run.x, run.y);
    this.clicked(sim);
  }

  /** Notes an order just given. */
  private clicked(sim: Sim): void {
    this.orderAt = sim.now;
    this.clickedAt = sim.now;
  }

  /**
   * One pass through a pile: a click on the line through the ore that never lands on or behind a
   * rock, or a slow move straight in where it lies against one. What can't be reached that way, or
   * keeps getting away, is left. The same pile isn't clicked again within `PILE_SECONDS`. Drifting
   * ore gets one drag that matches its drift, left alone until it's flown.
   */
  private scoop(sim: Sim, pile: Pile): void {
    const { ship, now } = sim;
    const { ore } = pile;
    this.trigger(sim, false, "");
    this.shooting = null;
    const away = Math.hypot(ore.x - ship.x, ore.y - ship.y);
    this.aimAt(sim, ore.x, ore.y);
    if (this.chase?.ore !== ore) {
      if (this.ignored.size > 100) this.ignored = new Set([...this.ignored].filter((each) => sim.ores.includes(each)));
      this.chase = { ore, since: now };
    } else if (now - this.chase.since > CHASE_SECONDS) {
      this.ignored.add(ore);
      this.chase = null;
      return;
    }
    const last = this.pileClick;
    const moved = last === null ? Infinity : Math.hypot(last.ore.x - ore.x, last.ore.y - ore.y);
    if (last && now - last.at < (moved < SAME_PILE ? PILE_SECONDS : 1)) return;
    if (last?.ore === ore && this.oreOrderStands(sim, last)) return;
    const drifting = Math.hypot(ore.vx, ore.vy) > DRIFTING;
    const opening = (ore.vx * (ore.x - ship.x) + ore.vy * (ore.y - ship.y)) / (away || 1);
    const meet = away / Math.max(1, MEET_SPEED - opening);
    if (drifting && (opening > MEET_AWAY || meet > MEET_SECONDS)) {
      this.ignored.add(ore);
      this.chase = null;
      return;
    }
    const lead = drifting ? meet : Math.min(ORE_LEAD, away / Math.max(40, Math.hypot(ship.vx, ship.vy)));
    const at = { x: ore.x + ore.vx * lead, y: ore.y + ore.vy * lead };
    const lies = scoopSpot(ship, drifting ? ore : at, sim.rocks);
    // Drifting ore also has to be clear where the ship would meet it.
    const spot = drifting && lies && !lies.slow && firstOnLine(ship, at, sim.rocks) ? null : lies;
    if (!spot) {
      // A rock is in front of it: past that first, if there's a clear way.
      const run = this.clearRun(sim, at);
      if (firstOnLine(ship, run, sim.rocks) || sim.rocks.some((rock) => Math.hypot(rock.x - run.x, rock.y - run.y) < rock.radius + SHIP_RADIUS)) {
        this.ignored.add(ore);
        this.chase = null;
        return;
      }
      this.log.input(now, "move", `round a rock to some ore at ${Math.round(run.x)}, ${Math.round(run.y)}`);
      this.hands(sim).click(sim, run.x, run.y);
      this.clickedOre(sim, ore, run);
      return;
    }
    if (spot.slow && away < NUDGE_REACH) {
      // A drag that starts just off the ship and stops for nothing: it may touch the rock.
      const slowLead = drifting ? away / NUDGE_SPEED : lead;
      const tx = ore.x + ore.vx * slowLead - ship.x;
      const ty = ore.y + ore.vy * slowLead - ship.y;
      const ux = tx / (Math.hypot(tx, ty) || 1);
      const uy = ty / (Math.hypot(tx, ty) || 1);
      const start = Math.min(DRAG_START, away / 2);
      const from = { x: ship.x + ux * start, y: ship.y + uy * start };
      this.log.input(now, "move", `through a piece of ore at ${Math.round(from.x)}, ${Math.round(from.y)}, slowly`);
      this.drift(sim, from, ux * NUDGE_SPEED, uy * NUDGE_SPEED);
      this.clickedOre(sim, ore, from, now + away / NUDGE_SPEED + NUDGE_START);
      return;
    }
    if (drifting && !spot.slow) {
      // On the ore and moving as it does: the order's spot goes along with it, so the ship ends up at it.
      this.log.input(now, "move", `with a piece of drifting ore at ${Math.round(ore.x)}, ${Math.round(ore.y)}`);
      this.drift(sim, ore, ore.vx, ore.vy);
      this.clickedOre(sim, ore, ore, Infinity);
      return;
    }
    this.log.input(now, "move", `through a piece of ore at ${Math.round(spot.x)}, ${Math.round(spot.y)}`);
    this.hands(sim).click(sim, spot.x, spot.y);
    this.clickedOre(sim, ore, spot);
  }

  /** Notes an order just given for ore. With `until` it's a drag, left alone until then. */
  private clickedOre(sim: Sim, ore: Loose, spot: { x: number; y: number }, until: number | null = null): void {
    this.pileClick = { ore, at: sim.now, dx: spot.x - ore.x, dy: spot.y - ore.y, vx: ore.vx, vy: ore.vy, until };
    this.clicked(sim);
  }

  /** Whether the last order for this ore still has the work in hand. */
  private oreOrderStands(sim: Sim, last: NonNullable<Bot["pileClick"]>): boolean {
    const { ore } = last;
    const hands = this.hands(sim);
    // Another order since: whatever is being flown now isn't for this ore.
    if (this.clickedAt !== last.at) return false;
    if (last.until !== null) {
      // Hit, or caught by a tractor: what it was given for isn't where the ore goes now.
      if (Math.hypot(ore.vx - last.vx, ore.vy - last.vy) * MEET_SECONDS > SAME_PILE) return false;
      // A nudge coasts on past the ore with its order still standing, so it has a time instead.
      return last.until === Infinity ? hands.active : sim.now < last.until;
    }
    const { spot } = hands;
    if (!spot || hands.task !== "flying") return false;
    return Math.hypot(spot.x - ore.x - last.dx, spot.y - ore.y - last.dy) < SPOT_KEPT;
  }

  // Mining by grabbing: each piece of its own ore before the next shot, with the same clicks.

  private grab(): boolean {
    const sim = this.game;
    const { ship } = sim;
    if (this.tripOut(sim)) return true;
    this.noteRocks(sim);
    // With Auto-mine the program pulls the trigger: while a rock it picked is still in reach, the
    // hold fills on its own, and there is nothing to do but wait.
    if (this.autoMines(sim)) {
      this.trigger(sim, false, "");
      if (ship.targets.some((target) => isRock(target) && this.inReach(sim, target))) return true;
    }
    const seen = this.nearestRock(sim);
    const field = this.field(sim);
    // From outside the field a rock out of sight is the trip out's, not a click across open space.
    const far = seen !== null && Math.hypot(seen.x - ship.x, seen.y - ship.y) > SIGHT && Math.hypot(field.poi.x - ship.x, field.poi.y - ship.y) > field.radius;
    if (far) this.worked.clear();
    const rock = far || sim.outOfAmmo(ship) ? null : seen;
    const ore = this.nearestOre(sim);
    // Ore its own shots freed is the work it set in motion: back for that before it breaks
    // anything else, however far it has drifted. Any other ore is a grab when it's close.
    const close = ore && (ore.from === ship || !rock || Math.hypot(ore.x - ship.x, ore.y - ship.y) < GRAB_DISTANCE);
    if (ore && (close || !rock || !this.inReach(sim, rock))) this.scoop(sim, { ore, count: ore.count });
    else if (rock) this.shoot(sim, rock);
    else this.nothingToWork(sim);
    return true;
  }

  /** Whether ore lies loose in reach with room for it aboard: worth scooping before going for rounds. */
  private oreToScoop(): boolean {
    const sim = this.game;
    const { ship } = sim;
    if (this.full || sim.cargoSpace(ship) <= 0) return false;
    return looseInReach(ship, sim.ores, this.ignored).length > 0 || (this.style === "grab" && this.nearestOre(sim) !== null);
  }

  /** The field it works: the one whose edge is nearest the ship, as a player drifting in would pick. */
  private field(sim: Sim): { id: string; poi: Poi; radius: number; full: number } {
    return sim.miningFieldAt(sim.ship.x, sim.ship.y);
  }

  /** The nearest piece of ore close enough to be worth the trip, or null. */
  private nearestOre(sim: Sim): Loose | null {
    const { ship } = sim;
    // The piece it is already after stays the one it is after: a new nearest one every tick would
    // have it turning between two of them, reaching neither.
    const held = this.chase?.ore;
    if (held && !this.ignored.has(held) && sim.ores.includes(held) && this.oreReach(sim, held) > Math.hypot(held.x - ship.x, held.y - ship.y)) {
      return held;
    }
    let best: Loose | null = null;
    let bestDistance = Infinity;
    for (const ore of sim.ores) {
      if (this.ignored.has(ore)) continue;
      const reach = this.oreReach(sim, ore);
      const distance = Math.hypot(ore.x - ship.x, ore.y - ship.y);
      if (distance < reach && distance < bestDistance) {
        bestDistance = distance;
        best = ore;
      }
    }
    return best;
  }

  /** How far out a piece of ore is worth a trip: its own shots' work goes further than anyone's. */
  private oreReach(sim: Sim, ore: Loose): number {
    return ore.from === sim.ship ? OWN_ORE_REACH : ORE_REACH;
  }

  /** The rock it's working, or else the nearest one worth breaking, or null. */
  private nearestRock(sim: Sim): Rock | null {
    const { ship } = sim;
    // One rock to the end: while anything of the rock it set out on is left -- its pieces are
    // rocks too -- that comes before anything new, however much better the rest of the field looks.
    const left = this.workedLeft(sim);
    if (left) return left;
    let best: Rock | null = null;
    let bestScore = Infinity;
    for (const rock of sim.rocks) {
      if (rock.arriving || rock.hp <= 0) continue;
      const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y);
      if (distance > ROCK_REACH) continue;
      // A bigger rock holds more ore for the same turning: the nearest of the biggest it can see.
      const score = distance / (rock.tier + 1);
      if (score < bestScore) {
        bestScore = score;
        best = rock;
      }
    }
    this.worked.clear();
    if (best) this.worked.add(best);
    return best;
  }

  /** The nearest rock still standing of the set it's working, or null once the set is done. */
  private workedLeft(sim: Sim): Rock | null {
    let best: Rock | null = null;
    let bestDistance = Infinity;
    for (const rock of this.worked) {
      // Broken, or gone from the field: not this rock's work any more.
      if (rock.hp <= 0 || !sim.rocks.includes(rock)) {
        this.worked.delete(rock);
        continue;
      }
      const distance = Math.hypot(rock.x - sim.ship.x, rock.y - sim.ship.y);
      // Out of reach for the moment is not the same as finished: a piece a break set down just
      // past `ROCK_REACH` stays in the set, and is worked if the ship comes back to it. It isn't
      // flown to either, which is what a rock knocked out of the field would cost.
      if (distance > ROCK_REACH) continue;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = rock;
      }
    }
    return best;
  }

  /**
   * Keeps the set of rocks it's working up to date: a worked rock that has gone was broken, and
   * the rocks that have just appeared at its spot are its pieces, so they join the set.
   */
  private noteRocks(sim: Sim): void {
    for (const rock of this.worked) {
      if (rock.hp > 0 && sim.rocks.includes(rock)) continue;
      this.worked.delete(rock);
      const at = this.wasAt.get(rock);
      this.wasAt.delete(rock);
      if (!at) continue;
      // The pieces are set down around where it stood, so the next rock to break doesn't fall
      // into the set by having drifted past.
      const spread = rock.radius * 3;
      for (const piece of sim.rocks) {
        if (this.known.has(piece)) continue;
        if (Math.hypot(piece.x - at.x, piece.y - at.y) > spread) continue;
        this.worked.add(piece);
      }
    }
    for (const rock of sim.rocks) {
      this.known.add(rock);
      if (this.worked.has(rock)) this.wasAt.set(rock, { x: rock.x, y: rock.y });
    }
    // A long run meets more rocks than it can remember; the set that matters is small.
    if (this.known.size > 2000) this.known = new Set(sim.rocks);
  }

  /** Breaks the rock it's beside: parks it close, then turns the hull on it by hand and fires. */
  private shoot(sim: Sim, rock: Rock): void {
    const { ship } = sim;
    // Close enough to fire from: near the rock, so what it frees lands within the ship's own
    // reach, with the nose on it and the drift small. A click order that has arrived settles on
    // its spot for a long while, tumbling as it trims the last of its speed, so a player clicks
    // the ship to stop and turns by hand. That handover is here, as soon as it's in range and slow.
    const inRange = this.inReach(sim, rock);
    const slow = Math.hypot(ship.vx, ship.vy) < FIRE_SPEED * 2.5;
    if (!inRange || !slow) {
      if (inRange) this.trigger(sim, false, "");
      this.goBeside(sim, rock);
      return;
    }
    this.fireAt(sim, rock);
  }

  /** Turns on a rock by hand and fires, whatever order still stands cancelled: it doesn't stop first. */
  private fireAt(sim: Sim, rock: Rock): void {
    const { ship, now } = sim;
    const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    // Where the rock will be when a shot gets there, less the way the ship carries its own shots.
    // A beam hits where it points, so it leads by nothing.
    const flight = distance / pilotGun(sim.tuning, ship).speed;
    const aimX = rock.x + (rock.vx - ship.vx) * flight;
    const aimY = rock.y + (rock.vy - ship.vy) * flight;
    this.aimAt(sim, aimX, aimY);
    if (this.hands(sim).active) {
      this.log.input(now, "stop", "close enough to shoot");
      this.hands(sim).stop(sim);
      this.orderAt = null;
    }
    const aim = Math.atan2(aimY - ship.y, aimX - ship.x);
    // The hull's own gun shoots where the nose points; a turret turns to the aim on its own.
    const off = hasSubtype(ship, "turret") ? sim.turretOff(ship, aim - ship.angle) : Math.abs(turnBetween(ship.angle, aim));
    const aimed = off < (this.firing ? AIM_ANGLE * 3 : AIM_ANGLE);
    if (!aimed) this.trip.aiming += TICK;
    if (this.autoMines(sim)) {
      // The program fires: the bot picks the rock, once, and its pieces join the picks as it breaks.
      this.trigger(sim, false, "");
      if (!ship.targets.includes(rock)) {
        sim.selectTarget(ship, rock);
        this.log.input(now, "pick", "a rock to mine");
      }
      // A turret that tracks needs no hull turned under it; the hull's own gun does.
      if (!this.tracks(sim)) this.turnTo(sim, aim);
      return;
    }
    // Turret tracking turns the turret to what's picked, so without Auto-mine the bot has to pick it too.
    if (this.tracks(sim) && ship.targets[0] !== rock) {
      sim.selectTarget(ship, rock);
      if (ship.targets[0] === rock) this.log.input(now, "pick", "a rock to shoot");
    }
    this.turnTo(sim, aim);
    this.trigger(sim, aimed, "at a rock", distance);
  }

  /** Whether a rock is close enough that breaking it is worth a shot. */
  private inReach(sim: Sim, rock: Rock): boolean {
    return Math.hypot(rock.x - sim.ship.x, rock.y - sim.ship.y) <= this.fireDistance(sim, rock);
  }

  /**
   * How close a rock has to be before a shot is worth it: near, so the ore lands on the ship, and
   * no further than the guns carry, since a turret cuts their reach to a third.
   */
  private fireDistance(sim: Sim, rock: Rock): number {
    return Math.min(rock.radius + FIRE_CLOSE, this.reach(sim) * 0.8);
  }

  /** How far its longest reaching gun carries, which the turret cuts to a third of (`src/guns.ts`). */
  private reach(sim: Sim): number {
    return pilotGun(sim.tuning, sim.ship).reach;
  }

  // Stations: the ring to sell and be served in, the dock to shop at.

  /**
   * The nearest station for an errand that hasn't turned it down, kept until it's done there. To shop,
   * its dock; otherwise its service ring, or its dock where it has none and the dock is open to it.
   */
  private pickStop(sim: Sim, errand: "sell" | "serve" | "shop"): Stop | null {
    if (this.stop && (this.stop.ring === null || errand !== "shop")) return this.stop;
    this.stop = this.nearestStop(sim, errand);
    return this.stop;
  }

  /** The nearest station open to it for an errand, whatever it's on its way to. */
  private nearestStop(sim: Sim, errand: "sell" | "serve" | "shop"): Stop | null {
    const { ship } = sim;
    const shop = errand === "shop";
    let best: Stop | null = null;
    let bestDistance = Infinity;
    for (const base of sim.bases) {
      const station = base.body;
      if (errand === "sell" && this.refused.has(station)) continue;
      if (errand === "serve" && this.unserved.has(station)) continue;
      const ring = shop ? null : ringOf(station);
      if (!ring && !sim.dockOpenTo(station, ship)) continue;
      const distance = Math.hypot(station.x - ship.x, station.y - ship.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { station, ring };
      }
    }
    return best;
  }

  private leaveStop(): void {
    this.stop = null;
    this.watch = null;
    this.homeSaid = null;
    this.outWay = undefined;
    this.homeLeg = null;
  }

  /** Whether it's in its stop's ring, slow enough to be served. */
  private inRing(sim: Sim, stop: Stop): boolean {
    if (!stop.ring) return false;
    const at = onBody(stop.station, stop.ring);
    const { ship } = sim;
    return Math.hypot(ship.x - at.x, ship.y - at.y) <= stop.ring.size && Math.hypot(ship.vx, ship.vy) < sim.tuning.intakeSpeed;
  }

  /** To a station's ring with its ore, and there until it's gone and paid for. */
  private sell(): boolean {
    const sim = this.game;
    const stop = this.pickStop(sim, "sell");
    if (!stop) {
      this.deadEnd(sim, "stuck: no station takes my ore");
      return true;
    }
    this.sellingOn(sim);
    this.flyTo(sim, stop, this.takeHome ?? HOLD_FULL);
    if (!this.inRing(sim, stop)) {
      this.watch = null;
      this.trip.travel += TICK;
      return true;
    }
    this.noteTrip(sim);
    const visit = (this.visit ??= { ore: this.oreAboard, value: this.oreValue(sim), sold: false });
    if (this.oreAboard < visit.ore) this.refused.clear();
    // The last of it is on the beam: said here, since the job ends as it lands.
    if (this.oreAboard === 0 && !visit.sold) {
      visit.sold = true;
      this.log.event(sim.now, `in ${this.nameOf(sim, stop.station)}'s ring, sold ${visit.ore} ore for ${visit.value} cr`);
    }
    if (this.oreAboard > 0 && this.stalled(sim)) this.refuse(sim, stop.station);
    return true;
  }

  /** To a station's ring (or dock) to be repaired, refuelled and rearmed, and there until nothing more happens. */
  private service(): boolean {
    const sim = this.game;
    const { ship, now } = sim;
    const broken = this.brokenReason(sim);
    const dry = sim.outOfAmmo(ship);
    if (dry && !broken && this.oreAboard === 0 && ship.credits < 1 && !sim.onBeam(ship)) {
      this.deadEnd(sim, "stuck: out of ammo, with nothing to pay for rounds");
      return true;
    }
    const stop = this.pickStop(sim, "serve");
    if (!stop) {
      this.deadEnd(sim, broken ? `stuck: no station can fix the ${broken}, ${Math.round(ship.credits)} cr in hand` : dry ? "stuck: out of ammo, and no station has rounds" : "stuck: no station to be served at");
      return true;
    }
    const fuelLow = sim.tuning.fuel && sim.fuelMax(ship) > 0 && ship.fuel < sim.fuelMax(ship) * 0.5;
    this.flyTo(sim, stop, broken ? `${broken} broken` : dry ? "out of ammo" : fuelLow ? "fuel is low" : "the hull is low");
    if (!this.inRing(sim, stop)) {
      this.watch = null;
      this.trip.travel += TICK;
      return true;
    }
    if (this.oreAboard > 0) this.sellingOn(sim);
    // Hull, modules, fuel, rounds and ore: while any of it still changes, it's being served.
    let wear = 0;
    for (const module of Object.values(ship.fit)) wear += module?.wear ?? 0;
    const state = [ship.hull, wear, ship.fuel, ship.hold.length, ship.loose.length, sim.outOfAmmo(ship)].join(" ");
    const watch = (this.watch ??= { state, since: now, ore: this.oreAboard, oreSince: now });
    if (watch.state !== state || sim.onBeam(ship) || sim.canRepair(ship)) {
      watch.state = state;
      watch.since = now;
    }
    if (now - watch.since < SERVED_SECONDS) return true;
    if (broken && ship.credits < 1 && this.oreAboard === 0) {
      this.cantFix(sim);
      return true;
    }
    if (broken || dry) {
      // It can still pay, so what's missing is the station's: on to the next that hasn't been tried.
      this.unserved.add(stop.station);
      this.log.event(now, `${this.nameOf(sim, stop.station)} ${broken ? `can't fix the ${broken}` : "has no rounds"}, ${Math.round(ship.credits)} cr in hand`);
      this.lastProgress = now;
      this.leaveStop();
      return true;
    }
    this.unserved.clear();
    this.servedWith = ship.credits;
    this.log.event(now, `served in ${this.nameOf(sim, stop.station)}'s ring, ${Math.round(ship.credits)} cr in hand`);
    this.leaveStop();
    // Ore it wouldn't take goes on to the next station, by `sell`.
    if (this.oreAboard > 0) this.refuse(sim, stop.station);
    // Done: the rules look for the next job at once.
    return false;
  }

  /** An empty hold, nothing on the beam, and the credits for what the journey wants next at the nearest dock. */
  private wantsShop(): boolean {
    const sim = this.game;
    const { ship } = sim;
    if (sim.isDocked() || this.oreAboard > 0 || sim.onBeam(ship)) return false;
    const want = this.wanted(sim);
    if (!want && !this.wantsLook(sim)) return false;
    // It couldn't be had last time: a trip first.
    if (this.dicing(sim) && this.missedAt !== null && ship.earned <= this.missedAt) return false;
    // The dock it would fly to, which isn't the nearest when that one is closed to it.
    const stop = this.nearestStop(sim, "shop");
    const base = stop ? sim.baseOf(stop.station) : undefined;
    if (!base) return false;
    if (!want) return true;
    if (this.noSale.has(`${base.id} ${want}`)) return false;
    return ship.software.has(want) || ship.credits >= this.needsCredits(sim, sim.partPrice(want, base));
  }

  /** Nothing picked and some credits over the upkeep: worth a look at a shop, unless the last one had nothing for it. */
  private wantsLook(sim: Sim): boolean {
    if (!this.dicing(sim) || sim.ship.credits <= UPKEEP) return false;
    return this.nothingAt === null || this.log.trips.length >= this.nothingAt + LOOK_AGAIN_TRIPS;
  }

  /** To a dock to shop: the dock prompt answered, and no orders while the beam has the ship. */
  private goToDock(): boolean {
    const sim = this.game;
    const stop = this.pickStop(sim, "shop");
    if (!stop) return false;
    this.flyTo(sim, stop, "to shop");
    return true;
  }

  /** The station's prompt: beamed in. Docking on By hand goes to Auto, since it doesn't fly in by hand. */
  private answerDock(sim: Sim): void {
    const { ship, now } = sim;
    if (sim.dockAsking()) {
      sim.chooseDocking("auto");
      this.log.input(now, "dock", "beamed in");
    } else if (sim.dockingMode() === "hand" && sim.setCargoTweak(ship, "docking", "auto")) {
      this.log.input(now, "tweak", "Docking on Auto");
    }
  }

  /**
   * The way to a station the user flies: out of the field by its clearest side when the straight way
   * runs into rocks, a drag towards the station, and once it's in view a click on the ring (or the
   * dock). With the autopilot, a course does the long part. A click there goes round the station.
   */
  private flyTo(sim: Sim, stop: Stop, why: string): void {
    const { ship, now } = sim;
    const { station, ring } = stop;
    this.trigger(sim, false, "");
    // The field it left is done with: from the station it looks afresh.
    this.target = null;
    this.shooting = null;
    this.scooping = false;
    this.worked.clear();
    this.outbound = null;
    this.clearing = null;
    const name = this.nameOf(sim, station);
    if (this.homeSaid === null) {
      this.homeSaid = why;
      if (this.oreAboard > 0) this.trip.ended = why;
      this.log.event(now, `heading home: ${why}, ${this.oreAboard} ore aboard`);
    }
    const spot = ring ? onBody(station, ring) : sim.dockPoint(false, station, ship);
    if (!ring) this.answerDock(sim);
    const distance = Math.hypot(spot.x - ship.x, spot.y - ship.y);
    if (distance > SIGHT) {
      // A course is the click pilot's: flown by the keys, it drags home as a player without Click to move would.
      if ((ship.parts.has("autopilot") || ship.parts.has("autopilot2")) && !this.hands(sim).byKeys) {
        // A course chases the place as it moves: given once, and again if it has lost it.
        if (this.hands(sim).isCourse && this.orderAt !== null && now - this.orderAt < REPEAT_SECONDS) return;
        this.log.input(now, "course", `home to ${name}`);
        sim.orderTravel(station);
        this.clicked(sim);
        return;
      }
      this.dragHome(sim, station, spot, name);
      return;
    }
    // In the ring and slow: it stays, and is clicked back in only when it has drifted to the edge.
    if (ring && !this.hands(sim).active && distance < ring.size * 0.6 && Math.hypot(ship.vx, ship.vy) < sim.tuning.intakeSpeed * 0.5) return;
    // The station turns and moves: the click is given again once its spot has left the last one.
    const going = this.hands(sim).spot;
    const stale =
      !this.hands(sim).active || this.hands(sim).isCourse || this.hands(sim).drifting || !going || Math.hypot(going.x - spot.x, going.y - spot.y) > (ring ? ring.size / 2 : 60);
    if (!stale || (this.homeClickAt !== null && now - this.homeClickAt < HOME_SECONDS)) return;
    this.homeClickAt = now;
    // The click pilot goes round the station by itself; the keys go by a corner of it first.
    const run = this.clearRun(sim, this.hands(sim).byKeys ? this.roundStation(sim, station, spot) : spot);
    this.log.input(now, "move", `home to ${name} at ${Math.round(run.x)}, ${Math.round(run.y)}`);
    this.hands(sim).click(sim, run.x, run.y);
    this.clicked(sim);
  }

  /**
   * The long part of the way home: one burn at where the station will be, and then a coast. Another
   * drag only past a rock, back from one or out of the field, when the coast has died, or when it
   * would pass the station without ever seeing it. The rest is put right once it's in sight.
   */
  private dragHome(sim: Sim, stop: Poi, spot: { x: number; y: number }, name: string): void {
    const { ship, now } = sim;
    const field = this.field(sim);
    const inside = Math.hypot(ship.x - field.poi.x, ship.y - field.poi.y) < field.radius;
    if (!inside) this.outWay = null;
    else if (this.outWay === undefined) this.outWay = wayOut(ship, field, sim.rocks, spot);
    const out = this.outWay ?? null;
    const what = out === null ? `home to ${name}` : `home to ${name}, out of ${sim.fieldName(field.id)} first`;
    // How the station moves against what carries the ship, which is what the ship's own speed is against.
    const vx = (stop.x - stop.px - (ship.x - ship.px)) / TICK + ship.vx;
    const vy = (stop.y - stop.py - (ship.y - ship.py)) / TICK + ship.vy;
    // Near it, it carries the ship along: from halfway to the field's edge, or its full range.
    const gap = Math.hypot(stop.x - field.poi.x, stop.y - field.poi.y) - field.radius;
    const held = Math.max(0, Math.min(stop.carry.full, gap / 2));
    const speed = Math.hypot(ship.vx, ship.vy);
    const motion = Math.atan2(ship.vy, ship.vx);
    const burning = this.hands(sim).active && this.hands(sim).drifting;
    const leg = this.homeLeg;
    // Still burning, it's the course it was given that counts; coasting, the one it's on.
    const going = burning && leg ? { vx: Math.cos(leg.heading) * CRUISE_SPEED, vy: Math.sin(leg.heading) * CRUISE_SPEED } : ship;
    const onCourse =
      out === null && leg?.kind === "home" && (burning || speed >= CRUISE_SPEED * 0.5) && passes(spot.x - ship.x, spot.y - ship.y, vx, vy, going, held) <= SIGHT;
    const aim = leadOn(spot.x - ship.x, spot.y - ship.y, vx, vy, CRUISE_SPEED, held);
    let heading = out ?? (onCourse ? (burning ? leg!.heading : motion) : Math.atan2(aim.y, aim.x));
    let kind: "out" | "slip" | "home" = out === null ? "home" : "out";
    // A rock ahead is slipped past.
    const ahead = { x: ship.x + Math.cos(heading) * HOME_LOOK, y: ship.y + Math.sin(heading) * HOME_LOOK };
    if (firstOnLine(ship, ahead, sim.rocks)) {
      const run = this.clearRun(sim, ahead);
      heading = Math.atan2(run.y - ship.y, run.x - ship.x);
      kind = "slip";
    } else if (onCourse) return;
    const off = speed < CRUISE_SPEED * 0.5 ? Infinity : Math.abs(turnBetween(motion, heading));
    if (off < HOME_OFF && speed < CRUISE_SPEED * 1.3) {
      // Pointing home by itself, but an order for another way would still turn it off again.
      if (!burning) this.homeLeg = { kind, heading };
      return;
    }
    if (this.homeClickAt !== null && now - this.homeClickAt < (this.hands(sim).active ? HOME_SECONDS * 2 : HOME_SECONDS)) return;
    this.homeClickAt = now;
    this.homeLeg = { kind, heading };
    this.dragAt(sim, Math.cos(heading), Math.sin(heading), CRUISE_SPEED, what);
  }

  // The bay: what's loose is packed, and what won't pack is shaken free.

  /** Places a block at a time as a left click on the ship does, then shakes the ship. Still shut after that: the hold is full. */
  private clearEntry(): boolean {
    const sim = this.game;
    const { ship, now } = sim;
    this.trigger(sim, false, "");
    let work = this.clearingEntry;
    if (!work) {
      work = this.clearingEntry = { placedAt: -Infinity, tried: new Set(), shakeAt: null };
      this.log.event(now, `the entry is clogged, ${ship.loose.length} loose`);
      // Two clicks on the ship: the order off, then the coast braked, so it doesn't drift into a rock.
      if (this.hands(sim).active) this.hands(sim).stop(sim);
      this.hands(sim).stop(sim);
    }
    if (ship.loose.length === 0 || (work.shakeAt !== null && sim.intakeOpen(ship))) return this.stopClearing();
    if (now - work.placedAt >= PLACE_SECONDS) {
      const tried = work.tried;
      const index = ship.loose.findIndex((block) => !tried.has(block));
      if (index >= 0) {
        work.placedAt = now;
        const block = ship.loose[index];
        this.log.input(now, "place", "a loose block");
        if (!sim.placeLoose(ship, index)) tried.add(block);
        return true;
      }
      // Each has had its go. Open again: good enough, the last few tumble.
      if (sim.intakeOpen(ship)) return this.stopClearing();
      if (work.shakeAt === null) {
        work.shakeAt = now;
        this.log.input(now, "shake", "the ship, to free the entry");
      }
    }
    if (work.shakeAt === null) return true;
    if (now - work.shakeAt >= SHAKE_SECONDS) {
      this.full = this.oreAboard > 0;
      return this.stopClearing();
    }
    if (this.hands(sim).active) this.hands(sim).stop(sim);
    ship.controls.turn = Math.floor((now - work.shakeAt) / SHAKE_TURN) % 2 === 0 ? 1 : -1;
    return true;
  }

  /** Done packing. Answers false, so the rules look for the next job at once. */
  private stopClearing(): false {
    this.clearingEntry = null;
    this.letGoTurn(this.game);
    this.shut = 0;
    return false;
  }

  /** Lets go of the turn keys, unless an order is flying the ship. */
  private letGoTurn(sim: Sim): void {
    if (!this.hands(sim).flying) sim.ship.controls.turn = 0;
  }

  /**
   * A click order to a spot, as a player gives with a right click. While one is flying it's left
   * alone: the click pilot stops where it was told, and the next one comes from there.
   */
  private head(sim: Sim, spot: { x: number; y: number }, what: string): void {
    const { now } = sim;
    // No more than one click a second: a loop of them would say nothing a player could read,
    // and a player's hand couldn't click faster either.
    if (this.clickedAt !== null && now - this.clickedAt < 1) return;
    // A click order brings the ship to rest on its spot and ends itself, so a click for a spot
    // it is already at is one it doesn't need. (It used to stand for twenty to forty seconds,
    // tumbling: docs/dock-click-plan.md, finding 2.)
    //
    // Close enough means at the spot it meant to reach, not at a slip round a rock on the way:
    // that point is one to fly through, and stopping on it leaves the ship beside the rock it
    // was getting past, ordering the same slip again.
    const target = this.hands(sim).target();
    const meant = target !== null && Math.hypot(target.x - spot.x, target.y - spot.y) < ARRIVED;
    const close = meant && Math.hypot(target!.x - sim.ship.x, target!.y - sim.ship.y) < ARRIVED;
    if (this.hands(sim).active && close) {
      this.log.input(now, "stop", "close enough");
      this.hands(sim).stop(sim);
      this.orderAt = null;
      return;
    }
    if (this.hands(sim).target() !== null && this.orderAt !== null && now - this.orderAt < REPEAT_SECONDS) {
      return;
    }
    if (this.hands(sim).active && this.hands(sim).target() === null) this.hands(sim).stop(sim);
    const run = this.clearRun(sim, spot);
    this.log.input(now, "move", `${what} at ${Math.round(run.x)}, ${Math.round(run.y)}`);
    // The plain click a player gives, not the chart's straight line: a click on a pad comes
    // round the station to the dock instead of through the solid box, which is where a run
    // home used to end up sitting, 500 units out with its order still "flying".
    this.hands(sim).click(sim, run.x, run.y);
    this.orderAt = now;
    this.clickedAt = now;
  }

  /**
   * Where a ship flown by the keys heads first so as not to fly through a station's solid box: the
   * corner that gives the shortest way, clear of the box, when the straight line to the spot crosses
   * it. A corner the spot can be reached from in a straight line wins; from right behind the station
   * there may be none, and the next click goes on from the corner. A spot inside the box (a dock's
   * own zone) is flown to as it is.
   */
  private roundStation(sim: Sim, station: Poi, spot: { x: number; y: number }): { x: number; y: number } {
    const half = STATION_HALF + SHIP_RADIUS;
    const clear = stationClear(station);
    const here = stationAxes(station, sim.ship.x, sim.ship.y);
    const to = stationAxes(station, spot.x, spot.y);
    const inside = (at: { x: number; y: number }) => Math.abs(at.x) < half && Math.abs(at.y) < half;
    if (inside(here) || inside(to) || !crossesStation(station, here, to, SHIP_RADIUS)) return spot;
    let best: { x: number; y: number } | null = null;
    let bestWay = Infinity;
    for (const [cx, cy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const corner = { x: cx * clear, y: cy * clear };
      if (crossesStation(station, here, corner, SHIP_RADIUS)) continue;
      // A corner the rest of the way is clear from comes first; from the far side that's the far corner.
      const through = crossesStation(station, corner, to, SHIP_RADIUS) ? clear * STATION_GIVE_UP * 10 : 0;
      const way = Math.hypot(corner.x - here.x, corner.y - here.y) + Math.hypot(to.x - corner.x, to.y - corner.y) + through;
      if (way < bestWay) {
        bestWay = way;
        best = corner;
      }
    }
    if (!best) return spot;
    const cos = Math.cos(station.rotation);
    const sin = Math.sin(station.rotation);
    return { x: station.x + best.x * cos - best.y * sin, y: station.y + best.x * sin + best.y * cos };
  }

  /**
   * How far it dares fly in one click order. A straight order flies at speed and smashes into
   * whatever drifts across its line, so it looks along the line and slips past the first rock
   * on it. A player sees that rock; a bot has to work it out. The rock the ore lies against is
   * left out: going to that ore means touching it, and a touch at walking pace costs nothing.
   */
  private clearRun(sim: Sim, to: { x: number; y: number }, exclude: Rock | null = null): { x: number; y: number } {
    const { ship } = sim;
    const dx = to.x - ship.x;
    const dy = to.y - ship.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 150) return to;
    const ux = dx / distance;
    const uy = dy / distance;
    let first: Rock | null = null;
    let firstAt = Infinity;
    for (const rock of sim.rocks) {
      if (rock.hp <= 0 || rock === exclude) continue;
      const rx = rock.x - ship.x;
      const ry = rock.y - ship.y;
      const along = rx * ux + ry * uy;
      if (along <= 0 || along > distance + rock.radius) continue;
      if (Math.abs(rx * uy - ry * ux) > rock.radius + SHIP_CLEARANCE / 2) continue;
      if (along < firstAt) {
        firstAt = along;
        first = rock;
      }
    }
    if (!first) return to;
    // Past it on the side it's not, anchored to the rock so the order holds still as the ship comes on.
    const across = (first.x - ship.x) * uy - (first.y - ship.y) * ux;
    const slip = across >= 0 ? -1 : 1;
    const clear = first.radius + SHIP_CLEARANCE;
    return { x: first.x - uy * slip * clear + ux * clear, y: first.y + ux * slip * clear + uy * clear };
  }

  /**
   * Turns the hull by hand, as the keys do, to point the nose at something. The click pilot's
   * facing order whips a bare floater about: nothing on the hull damps a spin, and the order
   * changes every tick for a rock that drifts. A hand on the keys, with the spin held in its
   * own correction, comes to rest pointing where it was told.
   */
  private turnTo(sim: Sim, angle: number): void {
    const { ship } = sim;
    const push = turnPush(sim, ship, angle);
    // A held turn is one input: said when it starts, not every tick it's held.
    if (push !== 0 && (push !== this.turnPush || this.turnAt === null || sim.now - this.turnAt > 2)) {
      this.log.input(sim.now, "turn", `${Math.round((angle * 180) / Math.PI)} deg`);
      this.turnAt = sim.now;
    }
    this.turnPush = push;
    ship.controls.turn = push;
  }

  /** Where the turret, or the player's mouse, is pointed. With Turret tracking, the program aims instead. */
  private aimAt(sim: Sim, x: number, y: number): void {
    if (this.tracks(sim)) return;
    sim.ship.aim = { x, y };
  }

  /** Whether Turret tracking is working: a turret, the program, and Targeting it needs. */
  private tracks(sim: Sim): boolean {
    const { parts } = sim.ship;
    return hasSubtype(sim.ship, "turret") && parts.has("turretTracking") && parts.has("targeting");
  }

  /** Whether Auto-mine is working: the program and Targeting it needs. The trigger is then its. */
  private autoMines(sim: Sim): boolean {
    const { parts } = sim.ship;
    return parts.has("autoMine") && parts.has("targeting");
  }

  /** Fire is one input a burst: pressing it counts, holding it doesn't. */
  private trigger(sim: Sim, on: boolean, what: string, from = 0): void {
    // With Auto-mine working the bot never presses fire: the program shoots.
    if (on && this.autoMines(sim)) return;
    if (on === this.firing) return;
    this.firing = on;
    sim.controls.fire = on;
    if (!on) return;
    this.log.input(sim.now, "fire", what);
    // How far out it opens a burst, for the report's median: the distance to the rock it fires at.
    if (from > 0) this.log.fired.push(from);
  }

  /** A snag is said once per part and reason. */
  private snag(sim: Sim, part: PartId, why: string): void {
    const key = `${part}: ${why}`;
    if (this.said.has(key)) return;
    this.said.add(key);
    this.log.snag(sim.now, partOf(part).label.toLowerCase(), why, this.doing(sim));
  }
}
