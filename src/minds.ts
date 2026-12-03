import file from "./minds.json";

/**
 * Minds (`docs/ai-designer-plan.md`): what an AI pilot does, as rules the designer composes from a
 * vocabulary written in code, in the style of the cmangos playerbots engine.
 *
 * - A **trigger** is a named test, written in code, with at most one number the designer sets
 *   ("hull below [30]"). It answers true, false, or no answer (null) where it means nothing.
 * - An **action** is a named thing a pilot does, written in code: **instant** (done the moment it
 *   runs, and the engine goes on looking for a job), or a **job** that runs tick by tick until it is
 *   done or fails. It says whether it is useful and possible now, which actions must come first
 *   (prerequisites), which to try instead (alternatives), and what to let go of when replaced.
 * - A **rule** is one trigger (with its number) and one or more actions, each with a relevance.
 * - A **strategy** is a named list of rules, plus default actions for when no rule fires.
 * - A **role** is an ordered list of strategies. A pilot has one role.
 *
 * Kept in `src/minds.json`, edited on the designer's Minds page. The vocabulary's words and their
 * descriptions are here, so the page can show them; what they do lives with the pilot that flies
 * them (`DronePilot.MIND` in `src/pilot.ts`).
 */

export interface RuleAction {
  action: string;
  relevance: number;
}

export interface Rule {
  trigger: string;
  /** The trigger's number, for a trigger that takes one. Missing: the trigger's default. */
  value?: number;
  actions: RuleAction[];
}

/** Whose words a role or a strategy is written in: traffic's, or the player bot's (`docs/player-bot-plan.md`). */
export type VocabularyId = "traffic" | "player";

export interface Strategy {
  id: string;
  name: string;
  /** Missing: traffic's. */
  vocabulary?: "player";
  rules: Rule[];
  /** Tried at their relevance (0 unless given) when nothing better starts. */
  defaults: RuleAction[];
}

export interface Role {
  id: string;
  name: string;
  /** Missing: traffic's. */
  vocabulary?: "player";
  strategies: string[];
}

export interface MindsFile {
  roles: Role[];
  strategies: Strategy[];
}

/** A trigger's words: what it tests, and its number if it takes one. */
export interface TriggerWord {
  text: string;
  value?: { label: string; default: number; min: number; max: number; step: number };
}

/** An action's words: what it does, whether it's instant, and what comes first or instead. */
export interface ActionWord {
  text: string;
  instant?: boolean;
  /** Runs only on a flown ship: a trip record out of view skips it and looks further down. */
  inViewOnly?: boolean;
  prerequisites?: string[];
  alternatives?: string[];
}

/**
 * Traffic's vocabulary: the branches of `DronePilot`'s old decision ladder, one trigger and one
 * action each, with the choices inside a branch (which field, which buyer, whether a trade pays)
 * still made in code inside the action.
 */
export const TRIGGERS: Record<string, TriggerWord> = {
  threatSeen: { text: "A pirate, or a ship wanted by the station, is in view (only for a pilot that flees, with traffic fleeing switched on). No answer out of view" },
  reporting: { text: "It was attacked and is running home to report the attacker. No answer out of view" },
  rescuing: { text: "It has answered a fuel call and is flying to the ship that made it. No answer out of view" },
  carryingParts: { text: "It bought parts on a trade and is taking them to sell" },
  canRepairHere: { text: "Docked with an empty hold where it can be repaired" },
  hullBelow: {
    text: "Its hull is below the number, and it can pay for repairs (ore aboard, or credits)",
    value: { label: "hull below", default: 30, min: 0, max: 1000, step: 1 },
  },
  crippled: { text: "It can't do its work out there (no working gun, say), and it can pay for repairs" },
  atShopEmpty: { text: "At a shop with an empty hold" },
  hullOnOrder: { text: "A wingman with a new hull on order at a workshop, and an empty hold" },
  dryAndIdle: { text: "Its guns all dry, nothing aboard, and no job that needs no gun" },
  fuelLow: { text: "Not enough fuel left for its trip home with a margin" },
  gunsDry: { text: "Its guns all dry out of a dock, and not on a trade run" },
  towReady: { text: "A tow ship with a working clamp and Tow control loaded, and an empty hold" },
  hauling: { text: "It has turned for a buyer with its load and still has ore aboard" },
  holdFull: { text: "Its hold has a full load to sell" },
  emptyAndFree: { text: "An empty hold and no load to take anywhere" },
  purseOverFee: {
    text: "It could be beamed or fly by hand, and its purse holds the fee the number of times over: asked once on the way in (the beam) and once on the way out (the launch). No answer out of view",
    value: { label: "times the fee", default: 20, min: 0, max: 1000, step: 1 },
  },
  oreOnBeam: { text: "In a service ring with an empty hold, its ore still on the beam and not yet paid for. No answer out of view" },
  wantsShop: { text: "At a station's service ring with an empty hold, and something inside worth a pad: an upgrade it can pay for and keep its buffer, or a new goal. No answer out of view" },
};

export const ACTIONS: Record<string, ActionWord> = {
  payBeam: { text: "Pays to be beamed in. Not chosen, it flies in by hand for free", instant: true, inViewOnly: true },
  payLaunch: { text: "Pays to be launched out of the tube. Not chosen, it flies out by hand for free", instant: true, inViewOnly: true },
  waitForBeam: { text: "Holds in the service ring until its ore has landed and been paid for", inViewOnly: true },
  dockToShop: { text: "Lines up for a pad, goes in and shops there", inViewOnly: true },
  flee: { text: "Runs for the nearest dock, letting go of anything in its clamp, and shelters there until it's quiet", inViewOnly: true },
  rescue: { text: "Flies to the ship that called for fuel and matches its drift for the transfer", inViewOnly: true },
  deliverParts: { text: "Takes the parts it bought to the station it chose, sells them, and takes what's left home" },
  repair: { text: "Holds at its stop, the service ring or a pad, while it's repaired" },
  goHome: { text: "Takes what it has aboard to a buyer, the nearest dock when it's hurt or short of fuel (the same job as haul)" },
  haul: { text: "Takes its load to sell: the best buyer its news knows, a deposit, or the nearest dock" },
  shopUpgrades: { text: "Buys the next upgrade it can use and still keep its buffer; may turn tow ship", instant: true },
  shopDrones: { text: "A test drone: buys its next part, then a new drone", instant: true },
  waitForHull: { text: "Waits at the workshop's dock until its new hull is handed over" },
  waitForAmmo: { text: "Waits at home for ammo, or heads home from a station elsewhere" },
  tow: { text: "A tow ship's work: a block to a building site, or a whole rock home. Fails when there's nothing worth towing" },
  trade: { text: "Picks a field, then buys where its news says a trade beats its mining. Fails when no trade pays" },
  mine: { text: "Mines the field it picked, and turns for home once there's nothing left to mine" },
};

/**
 * The player bot's vocabulary (`docs/player-bot-plan.md`): what `Bot.MIND` in `src/bot/bot.ts` tests
 * and does with a player's own inputs. Dev only, and every action is in view only.
 */
export const PLAYER_TRIGGERS: Record<string, TriggerWord> = {
  wrecked: { text: "Riding the pod, or choosing a hull at the yard" },
  workOnPad: { text: "Docked with something to do there: ore the dock takes, a repair, an order being built, or something to buy" },
  onPad: { text: "Docked" },
  moduleBroken: { text: "A fitted module doesn't work" },
  hullBelow: { text: "Its hull is below the number, and it has credits or ore to pay with", value: { label: "hull below", default: 30, min: 0, max: 1000, step: 1 } },
  fuelBelow: { text: "Its tanks are below this share of full (only with fuel switched on)", value: { label: "% of full", default: 30, min: 0, max: 100, step: 1 } },
  gunsDry: { text: "Its guns are all out of ammo" },
  holdFull: { text: "Nothing more fits after clearing the entry, or it has turned for home with what it has. Until some ore has left the ship" },
  entryClogged: { text: "Nothing can get in through the entry, and something is loose in the bay" },
  wantsShop: { text: "An empty hold, nothing of its own on the beam, and the credits for what it wants to buy" },
};

export const PLAYER_ACTIONS: Record<string, ActionWord> = {
  rebuild: { text: "Waits out the pod, then picks a hull: as it was if it can pay, else a bare one", inViewOnly: true },
  useDock: { text: "Waits for the dock to buy and repair, then shops", inViewOnly: true },
  leaveDock: { text: "Out of the dock: the launch from a pad or berth, the way out by hand from a dock zone", inViewOnly: true },
  goToService: { text: "Flies to a station's service ring (or a dock, without one) and stays until it's repaired, refuelled and rearmed", inViewOnly: true },
  sell: { text: "Flies to a station's service ring (or a dock, without one) and stays until its ore is sold and paid for", inViewOnly: true },
  clearEntry: { text: "Places the loose blocks one at a time, then shakes the ship to free the entry", inViewOnly: true },
  goToDock: { text: "Flies to a dock to shop", inViewOnly: true },
  mine: { text: "Mines by sweeping: breaks all that's worth breaking there, then scoops the piles", inViewOnly: true },
  mineGrab: { text: "Mines by grabbing: each piece of its own ore before the next shot", inViewOnly: true },
};

/** A vocabulary's words, for the Minds page and for compiling a role. */
export function wordsOf(id: VocabularyId | undefined): { triggers: Record<string, TriggerWord>; actions: Record<string, ActionWord> } {
  return id === "player" ? { triggers: PLAYER_TRIGGERS, actions: PLAYER_ACTIONS } : { triggers: TRIGGERS, actions: ACTIONS };
}

/** One line of a mind's log is kept for each of this many. */
export const LOG_LINES = 20;

/** Whether minds keep their logs: only with `?dev`, for the Mind log. */
export const MINDS = { logging: false };

/**
 * Where a decision is made: on a flown ship each tick ("view"), or at a trip record's stop out of
 * view ("far"), where an action sets the record's next leg instead of flying.
 */
export type Level = "view" | "far";

/** What a pilot is doing and why, kept with the pilot. */
export interface Mind {
  /** The running job: its action, its relevance, and the trigger that started it. */
  job: { action: string; relevance: number; reason: string } | null;
  /** The actions whose triggers fired on the last decision. */
  fired: Set<string>;
  /** The last lines, newest last, while `MINDS.logging` is on. */
  log: string[];
  /** The last decision's lines, so a decision repeated each tick logs once. */
  lastLines: string;
}

export function newMind(): Mind {
  return { job: null, fired: new Set(), log: [], lastLines: "" };
}

/** What an action does, in code. `C` is what it reads: the pilot and its world. */
export interface ActionImpl<C> {
  /** Worth doing now. Missing: always. */
  isUseful?(c: C): boolean;
  /** Can be done now. Missing: always. */
  isPossible?(c: C): boolean;
  /** One tick of it. A job answers false when it fails (nothing to do after all). */
  run(c: C): boolean;
  /** A job that's finished. A job also ends once it's no longer useful. */
  done?(c: C): boolean;
  /** Run once a higher job has taken over. */
  stop?(c: C): void;
  /**
   * Its out-of-view form: at a trip record's stop, sets the record's next leg. Answers false when
   * it fails, as `run` does. Missing: it runs in view only, and is impossible out of view.
   */
  far?(c: C): boolean;
}

/** A vocabulary in code: what its triggers test, what its actions do, and what a pilot does with nothing to do. */
export interface Vocabulary<C> {
  /** A trigger may answer null, no answer, at a level where it means nothing: it never fires there. */
  triggers: Record<string, (c: C, value: number, level: Level) => boolean | null>;
  actions: Record<string, ActionImpl<C>>;
  /** The words: which actions are instant, and their prerequisites and alternatives. */
  words: { triggers: Record<string, TriggerWord>; actions: Record<string, ActionWord> };
  /** Nothing possible: it holds at its dock, or heads home. */
  noAction(c: C): void;
  /** The same out of view: a record's leg that holds at its dock, or heads home. */
  noActionFar(c: C): void;
}

/** A role made ready to run: its rules in order, and its defaults. */
export interface CompiledRole {
  rules: { trigger: string; value: number; actions: RuleAction[] }[];
  defaults: RuleAction[];
}

let current: MindsFile = cleanFile(file);
let compiled = new Map<string, CompiledRole>();
const warned = new Set<string>();

/** The file as shipped. */
export const SHIPPED_MINDS: MindsFile = cleanFile(file);

/** The minds in play now: the shipped file, or the designer's draft. */
export function mindsFileNow(): MindsFile {
  return current;
}

/** Puts a minds file in play, at once: every pilot decides by it from its next tick. */
export function useMindsFile(data: unknown): void {
  current = cleanFile(data);
  compiled = new Map();
}

function warn(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`minds: ${message}`);
}

/** The words unknown to the shipped vocabulary are dropped when a role is compiled, not here: the file keeps them. */
function cleanFile(data: unknown): MindsFile {
  const raw = (data ?? {}) as Partial<MindsFile>;
  const text = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);
  const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
  const actionsOf = (list: unknown): RuleAction[] =>
    (Array.isArray(list) ? list : [])
      .filter((each) => each && typeof each.action === "string")
      .map((each) => ({ action: each.action, relevance: number(each.relevance) ?? 0 }));
  // Only the player bot's is written down, so a file of traffic's alone comes out as it was.
  const vocabulary = (value: unknown) => (value === "player" ? { vocabulary: "player" as const } : {});
  const strategies = (Array.isArray(raw.strategies) ? raw.strategies : [])
    .filter((each) => each && typeof each.id === "string")
    .map((each) => ({
      id: each.id,
      name: text(each.name, each.id),
      ...vocabulary(each.vocabulary),
      rules: (Array.isArray(each.rules) ? each.rules : [])
        .filter((rule) => rule && typeof rule.trigger === "string")
        .map((rule) => {
          const value = number(rule.value);
          return { trigger: rule.trigger, ...(value === undefined ? {} : { value }), actions: actionsOf(rule.actions) };
        }),
      defaults: actionsOf(each.defaults),
    }));
  const roles = (Array.isArray(raw.roles) ? raw.roles : [])
    .filter((each) => each && typeof each.id === "string")
    .map((each) => ({
      id: each.id,
      name: text(each.name, each.id),
      ...vocabulary(each.vocabulary),
      strategies: (Array.isArray(each.strategies) ? each.strategies : []).filter((id) => typeof id === "string"),
    }));
  return { roles, strategies };
}

/** The file as text, keys in a fixed order, so saving an unchanged file changes nothing. */
export function mindsText(data: MindsFile): string {
  const clean = cleanFile(data);
  return `${JSON.stringify(clean, null, 2)}\n`;
}

/**
 * A role ready to run, by the words this vocabulary knows. An unknown role, strategy, trigger or
 * action is skipped with a console warning, once: bad data never crashes a pilot.
 */
export function compileRole(roleId: string, words: { triggers: Record<string, TriggerWord>; actions: Record<string, ActionWord> }, data: MindsFile = current): CompiledRole {
  const cached = data === current ? compiled.get(roleId) : undefined;
  if (cached) return cached;
  const made: CompiledRole = { rules: [], defaults: [] };
  const role = data.roles.find((each) => each.id === roleId);
  if (!role) warn(`no role "${roleId}"`);
  const known = (each: RuleAction, where: string) => {
    if (words.actions[each.action]) return true;
    warn(`unknown action "${each.action}" in ${where}`);
    return false;
  };
  for (const id of role?.strategies ?? []) {
    const strategy = data.strategies.find((each) => each.id === id);
    if (!strategy) {
      warn(`unknown strategy "${id}" in role "${roleId}"`);
      continue;
    }
    for (const rule of strategy.rules) {
      const trigger = words.triggers[rule.trigger];
      if (!trigger) {
        warn(`unknown trigger "${rule.trigger}" in strategy "${id}"`);
        continue;
      }
      const actions = rule.actions.filter((each) => known(each, `strategy "${id}"`));
      if (actions.length > 0) made.rules.push({ trigger: rule.trigger, value: rule.value ?? trigger.value?.default ?? 0, actions });
    }
    made.defaults.push(...strategy.defaults.filter((each) => known(each, `strategy "${id}"`)));
  }
  if (data === current) compiled.set(roleId, made);
  return made;
}

/** Which strategies use a strategy: the roles that list it. */
export function rolesUsing(data: MindsFile, strategyId: string): Role[] {
  return data.roles.filter((role) => role.strategies.includes(strategyId));
}

interface Candidate {
  action: string;
  relevance: number;
  reason: string;
}

/**
 * One decision moment, adapted from playerbots' `Engine::DoNextAction`. Every rule whose trigger
 * fires puts its actions forward, the defaults join them, and they're tried from the highest
 * relevance down: one not useful or not possible is skipped, one with a prerequisite still to do
 * puts that forward first (a little above itself), one impossible or failed puts its alternatives
 * forward. An instant action runs and the looking goes on; the first job that starts wins.
 *
 * A running job keeps its relevance: only a strictly higher one replaces it, and then its `stop`
 * runs. A job that's done, or fails, opens the decision to everything again. Nothing at all: the
 * vocabulary's `noAction`, and the log says so.
 *
 * Out of view (`level` "far", at a trip record's stop) the same rules decide, by each action's
 * `far` form: one without it is impossible there, and a trigger with no answer there never fires.
 * A record has no job ticking between stops, so each stop decides afresh, with no running job to
 * beat; what it picks becomes the job a flown ship carries on with when it comes into view.
 */
export function think<C>(mind: Mind, role: CompiledRole, vocabulary: Vocabulary<C>, c: C, level: Level = "view"): void {
  const lines: string[] = [];
  const { actions, words } = vocabulary;
  const far = level === "far";
  const queue: Candidate[] = [];
  const fired = new Set<string>();
  if (far) mind.job = null;
  for (const rule of role.rules) {
    if (vocabulary.triggers[rule.trigger]?.(c, rule.value, level) !== true) continue;
    for (const each of rule.actions) {
      queue.push({ action: each.action, relevance: each.relevance, reason: rule.trigger });
      fired.add(each.action);
    }
  }
  for (const each of role.defaults) queue.push({ action: each.action, relevance: each.relevance, reason: "default" });
  // Highest first; equal ones keep the role's order.
  queue.sort((a, b) => b.relevance - a.relevance);
  mind.fired = fired;

  if (mind.job) {
    const running = actions[mind.job.action];
    if (!running || running.done?.(c) || (running.isUseful && !running.isUseful(c))) mind.job = null;
  }

  const tried = new Set<string>();
  const insert = (each: Candidate) => {
    const at = queue.findIndex((other) => other.relevance < each.relevance);
    queue.splice(at < 0 ? queue.length : at, 0, each);
  };
  const alternatives = (from: Candidate) => {
    for (const alternative of words.actions[from.action]?.alternatives ?? []) {
      if (tried.has(alternative) || !actions[alternative]) continue;
      lines.push(`else: ${alternative} for ${from.action} (${from.relevance})`);
      insert({ action: alternative, relevance: from.relevance, reason: from.reason });
    }
  };
  const done = () => {
    if (!MINDS.logging) return;
    // Out of view, each line says so: "far do: haul (40) [holdFull]".
    const said = far ? lines.map((line) => `far ${line}`) : lines;
    const joined = said.join("\n");
    if (joined === mind.lastLines) return;
    mind.lastLines = joined;
    mind.log.push(...said);
    if (mind.log.length > LOG_LINES) mind.log.splice(0, mind.log.length - LOG_LINES);
  };

  // Each action is tried at most once a decision, so this ends.
  for (;;) {
    const floor = mind.job ? mind.job.relevance : -Infinity;
    const index = queue.findIndex((each) => each.relevance > floor && !tried.has(each.action));
    if (index < 0) {
      if (!mind.job) break;
      // Nothing above the running job: it carries on.
      const job = mind.job;
      // Never out of view: there each stop starts with no job.
      if (actions[job.action].run(c)) return done();
      lines.push(`try: ${job.action} failed (${job.relevance})`);
      tried.add(job.action);
      mind.job = null;
      alternatives(job);
      continue;
    }
    const each = queue.splice(index, 1)[0];
    tried.add(each.action);
    const action = actions[each.action];
    if (action.isUseful && !action.isUseful(c)) {
      lines.push(`try: ${each.action} useless (${each.relevance})`);
      continue;
    }
    const needs = (words.actions[each.action]?.prerequisites ?? []).filter((id) => actions[id] && !tried.has(id) && (actions[id].isUseful?.(c) ?? true));
    if (needs.length > 0) {
      // Prerequisites first, a little above it; it comes up again once they're done.
      for (const id of needs) {
        lines.push(`need: ${id} for ${each.action} (${each.relevance})`);
        insert({ action: id, relevance: each.relevance + 0.1, reason: each.action });
      }
      continue;
    }
    if ((far && !action.far) || (action.isPossible && !action.isPossible(c))) {
      lines.push(`try: ${each.action} impossible (${each.relevance})`);
      alternatives(each);
      continue;
    }
    const was = mind.job;
    const go = far ? action.far!.bind(action) : action.run.bind(action);
    if (words.actions[each.action]?.instant) {
      go(c);
      lines.push(`do: ${each.action} (${each.relevance}) [${each.reason}]`);
      continue;
    }
    if (!go(c)) {
      lines.push(`try: ${each.action} failed (${each.relevance})`);
      alternatives(each);
      continue;
    }
    if (was && was.action !== each.action) {
      actions[was.action].stop?.(c);
      lines.push(`stop: ${was.action} ← ${each.action} (${each.relevance}) [${each.reason}]`);
    } else lines.push(`do: ${each.action} (${each.relevance}) [${each.reason}]`);
    mind.job = { action: each.action, relevance: each.relevance, reason: each.reason };
    return done();
  }
  mind.job = null;
  if (far) vocabulary.noActionFar(c);
  else vocabulary.noAction(c);
  lines.push("no action");
  done();
}
