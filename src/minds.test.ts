import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { homeSim } from "./home";
import { DEFAULTS } from "./tuning";
import type { Sim } from "./sim";
import { DronePilot, roleFor } from "./pilot";
import {
  ACTIONS,
  compileRole,
  MINDS,
  mindsText,
  newMind,
  SHIPPED_MINDS,
  think,
  TRIGGERS,
  useMindsFile,
  wordsOf,
  type ActionImpl,
  type ActionWord,
  type CompiledRole,
  type MindsFile,
  type Vocabulary,
} from "./minds";

// Traffic's decisions as rules (`docs/ai-designer-plan.md`, step 1). The table below was written
// against `DronePilot`'s old if-ladder before the port, and passes unchanged after it: the rules in
// `src/minds.json` reproduce the ladder.

const QUIET = {
  ...DEFAULTS,
  quoteEmpty: 1,
  quoteFull: 1,
  trafficRacers: 1,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  chatter: false,
  haulers: false,
  stationUnlocks: false,
  trafficRecords: false,
  fighterRecords: false,
  repairCost: 1,
};

/** One traffic racer, flown (the player's ship parked beside it), placed by the situation. */
function world(): { sim: Sim; pilot: DronePilot } {
  const sim = homeSim(1, { ...QUIET });
  return { sim, pilot: sim.traffic[0] };
}

function place(sim: Sim, pilot: DronePilot, at: { x: number; y: number }): void {
  Object.assign(pilot.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0 });
  // The player's ship beside it, so it's in view and flown.
  Object.assign(sim.ship, { x: at.x + 300, y: at.y, px: at.x + 300, py: at.y, vx: 0, vy: 0 });
}

const inField = (sim: Sim, pilot: DronePilot) => place(sim, pilot, { x: sim.field.x + 50, y: sim.field.y });
const atDock = (sim: Sim, pilot: DronePilot) => place(sim, pilot, sim.dockPoint(false, sim.station));

interface Situation {
  name: string;
  set: (sim: Sim, pilot: DronePilot) => void;
  /** What its display says it's doing after one decision. */
  task: string | RegExp;
  hauling: boolean;
}

const MINING = /^(to field|to far field|gathering|to rock|shooting|idle)$/;

const TABLE: Situation[] = [
  { name: "nothing to do: it mines", set: inField, task: MINING, hauling: false },
  {
    name: "a full hold: it hauls",
    set: (sim, pilot) => {
      inField(sim, pilot);
      sim.setOre(pilot.ship, sim.deliveryLoad(pilot.ship));
    },
    task: "to station",
    hauling: true,
  },
  {
    name: "hull 20 with ore aboard: home",
    set: (sim, pilot) => {
      inField(sim, pilot);
      sim.setOre(pilot.ship, 2);
      pilot.ship.hull = 20;
    },
    task: "to station",
    hauling: true,
  },
  {
    // Repairs are a dock's service, on credit (`docs/starter-system-plan.md`, step 8).
    name: "hull 20, broke and empty: in for repairs on credit",
    set: (sim, pilot) => {
      inField(sim, pilot);
      pilot.ship.hull = 20;
      sim.accountOf(pilot.ship).credits = 0;
    },
    task: "to station",
    hauling: true,
  },
  {
    name: "docked and damaged, empty: it's repaired",
    set: (sim, pilot) => {
      atDock(sim, pilot);
      pilot.ship.hull = 20;
      sim.accountOf(pilot.ship).credits = 1000;
    },
    task: "repairing",
    // The low hull marks it bound for home, though the dock's repair comes first.
    hauling: true,
  },
  {
    name: "fuel low in the field: home",
    set: (sim, pilot) => {
      sim.tuning.fuel = true;
      inField(sim, pilot);
      pilot.ship.fuel = 0.05;
    },
    task: "to station",
    hauling: true,
  },
  {
    name: "guns dry with ore aboard: home with it",
    set: (sim, pilot) => {
      inField(sim, pilot);
      sim.setOre(pilot.ship, 2);
      sim.devDrainAmmo(pilot.ship, 0);
    },
    task: "to station",
    hauling: true,
  },
  {
    name: "guns dry and idle in the field: home for ammo",
    set: (sim, pilot) => {
      inField(sim, pilot);
      sim.devDrainAmmo(pilot.ship, 0);
    },
    task: "to station",
    hauling: true,
  },
  {
    name: "attacked: it runs to report",
    set: (sim, pilot) => {
      inField(sim, pilot);
      pilot.report(sim.ship);
    },
    task: "fleeing",
    hauling: false,
  },
  {
    name: "a wanted ship in view: it flees",
    set: (sim, pilot) => {
      inField(sim, pilot);
      sim.ship.wanted = true;
    },
    task: "fleeing",
    hauling: false,
  },
  {
    // Fleeing comes before the load is marked for home.
    name: "a wanted ship in view, laden: it flees",
    set: (sim, pilot) => {
      inField(sim, pilot);
      sim.setOre(pilot.ship, sim.deliveryLoad(pilot.ship));
      sim.ship.wanted = true;
    },
    task: "fleeing",
    hauling: false,
  },
  {
    name: "carrying parts from a trade: to sell",
    set: (sim, pilot) => {
      inField(sim, pilot);
      pilot.carrying = { to: sim.bases[0].id, item: "gun2", home: false };
    },
    task: "to sell",
    hauling: false,
  },
  {
    name: "a trade chosen: to buy",
    set: (sim, pilot) => {
      inField(sim, pilot);
      pilot.trading = { source: "pirate base", to: sim.bases[0], item: "ore", count: 5, buy: 1, sell: 2, rate: 1 } as DronePilot["trading"];
      sim.pirateOre.set("ore", 50);
    },
    task: "to buy",
    hauling: false,
  },
  {
    name: "a tow ship ready, empty, in the field: tow work",
    set: (sim, pilot) => {
      inField(sim, pilot);
      pilot.towShip = true;
      sim.devSet(pilot.ship, "towControl", true);
      sim.devSet(pilot.ship, "clamp", true);
    },
    task: /^(to field|to far field|to rock|clamping|towing|searching|to the rock)$|tow/,
    hauling: false,
  },
  {
    name: "docked with ore: unloading",
    set: (sim, pilot) => {
      atDock(sim, pilot);
      sim.setOre(pilot.ship, sim.deliveryLoad(pilot.ship));
    },
    task: "unloading",
    hauling: true,
  },
];

describe("traffic's decisions (the old ladder, as rules)", () => {
  for (const situation of TABLE) {
    it(situation.name, () => {
      const { sim, pilot } = world();
      situation.set(sim, pilot);
      pilot.update(sim);
      if (typeof situation.task === "string") expect(pilot.task).toBe(situation.task);
      else expect(pilot.task).toMatch(situation.task);
      expect(pilot.isHauling).toBe(situation.hauling);
    });
  }
});

afterEach(() => vi.restoreAllMocks());

// The engine on a vocabulary of its own: what the decisions do, apart from any pilot.

interface Toy {
  /** Which triggers fire. */
  on: Set<string>;
  /** What each action is: not useful, not possible, failing; what ran and what stopped. */
  useless: Set<string>;
  impossible: Set<string>;
  failing: Set<string>;
  finished: Set<string>;
  ran: string[];
  stopped: string[];
  idle: number;
  /** Out of view: which actions have a far form, and what ran there. */
  farForms: Set<string>;
  farRan: string[];
  farIdle: number;
}

function toy(): Toy {
  return { on: new Set(), useless: new Set(), impossible: new Set(), failing: new Set(), finished: new Set(), ran: [], stopped: [], idle: 0, farForms: new Set(), farRan: [], farIdle: 0 };
}

const toyAction = (id: string): ActionImpl<Toy> => ({
  isUseful: (c) => !c.useless.has(id),
  isPossible: (c) => !c.impossible.has(id),
  done: (c) => c.finished.has(id),
  run: (c) => {
    c.ran.push(id);
    return !c.failing.has(id);
  },
  stop: (c) => void c.stopped.push(id),
  far: (c) => {
    if (!c.farForms.has(id)) throw new Error(`${id} has no far form here`);
    c.farRan.push(id);
    return !c.failing.has(id);
  },
});

const TOY_WORDS = {
  triggers: { a: { text: "a" }, b: { text: "b" }, c: { text: "c" } },
  actions: {
    low: { text: "low" },
    mid: { text: "mid" },
    high: { text: "high" },
    dock: { text: "dock" },
    sell: { text: "sell", prerequisites: ["dock"] },
    homeRepair: { text: "repair at home", alternatives: ["nearRepair"] },
    nearRepair: { text: "repair at the nearest" },
    buy: { text: "buy", instant: true },
  } as Record<string, ActionWord>,
};

const TOY: Vocabulary<Toy> = {
  words: TOY_WORDS,
  // "c" means nothing out of view.
  triggers: { a: (c) => c.on.has("a"), b: (c) => c.on.has("b"), c: (c, _, level) => (level === "far" ? null : c.on.has("c")) },
  actions: Object.fromEntries(
    Object.keys(TOY_WORDS.actions).map((id) => {
      const made = toyAction(id);
      // "high" runs in view only.
      if (id === "high") delete made.far;
      return [id, made];
    }),
  ),
  noAction: (c) => void c.idle++,
  noActionFar: (c) => void c.farIdle++,
};

/** A role of one strategy, from rules written short: trigger → [action, relevance]. */
function toyRole(rules: [string, [string, number][]][], defaults: [string, number][] = []): CompiledRole {
  const data: MindsFile = {
    roles: [{ id: "toy", name: "Toy", strategies: ["s"] }],
    strategies: [
      {
        id: "s",
        name: "S",
        rules: rules.map(([trigger, actions]) => ({ trigger, actions: actions.map(([action, relevance]) => ({ action, relevance })) })),
        defaults: defaults.map(([action, relevance]) => ({ action, relevance })),
      },
    ],
  };
  return compileRole("toy", TOY_WORDS, data);
}

describe("the minds engine", () => {
  afterEach(() => {
    MINDS.logging = false;
  });

  it("tries the highest relevance first", () => {
    const c = toy();
    c.on = new Set(["a", "b"]);
    const mind = newMind();
    think(mind, toyRole([["a", [["low", 10]]], ["b", [["high", 50]]]], [["mid", 0]]), TOY, c);
    expect(c.ran).toEqual(["high"]);
    expect(mind.job).toEqual({ action: "high", relevance: 50, reason: "b" });
  });

  it("keeps a running job against an equal or lower one, and stops it for a higher", () => {
    const c = toy();
    const mind = newMind();
    const role = toyRole([["a", [["mid", 30]]], ["b", [["low", 30]]], ["c", [["high", 60]]]]);
    c.on = new Set(["a"]);
    think(mind, role, TOY, c);
    expect(mind.job?.action).toBe("mid");
    // An equal relevance doesn't take over: the job carries on.
    c.on = new Set(["a", "b"]);
    c.ran = [];
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["mid"]);
    // Its trigger gone quiet, a job still runs until it's done.
    c.on = new Set();
    c.ran = [];
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["mid"]);
    // A higher one does, and the job's stop runs.
    c.on = new Set(["c"]);
    c.ran = [];
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["high"]);
    expect(c.stopped).toEqual(["mid"]);
    expect(mind.job?.action).toBe("high");
  });

  it("opens the decision again when the job is done", () => {
    const c = toy();
    const mind = newMind();
    const role = toyRole([["a", [["high", 60]]]], [["low", 0]]);
    c.on = new Set(["a"]);
    think(mind, role, TOY, c);
    c.on = new Set();
    c.finished.add("high");
    c.ran = [];
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["low"]);
    expect(mind.job?.action).toBe("low");
  });

  it("skips what isn't useful or possible, and logs why", () => {
    MINDS.logging = true;
    const c = toy();
    c.on = new Set(["a", "b"]);
    c.useless.add("high");
    c.impossible.add("mid");
    const mind = newMind();
    think(mind, toyRole([["a", [["high", 55]]], ["b", [["mid", 30]]]], [["low", 0]]), TOY, c);
    expect(c.ran).toEqual(["low"]);
    expect(mind.log).toEqual(["try: high useless (55)", "try: mid impossible (30)", "do: low (0) [default]"]);
  });

  it("runs an instant action and goes on to a job", () => {
    const c = toy();
    c.on = new Set(["a"]);
    const mind = newMind();
    think(mind, toyRole([["a", [["buy", 68]]]], [["low", 0]]), TOY, c);
    expect(c.ran).toEqual(["buy", "low"]);
    expect(mind.job?.action).toBe("low");
  });

  it("does a prerequisite first, then the action once it's met", () => {
    const c = toy();
    c.on = new Set(["a"]);
    const mind = newMind();
    const role = toyRole([["a", [["sell", 40]]]]);
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["dock"]);
    expect(mind.job).toEqual({ action: "dock", relevance: 40.1, reason: "sell" });
    // Docked: the prerequisite is no longer useful, and the action runs.
    c.useless.add("dock");
    c.ran = [];
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["sell"]);
  });

  it("stops a running job when a prerequisite of a higher action takes over", () => {
    const c = toy();
    const mind = newMind();
    const role = toyRole([["a", [["sell", 40]]]], [["low", 0]]);
    think(mind, role, TOY, c);
    expect(mind.job?.action).toBe("low");
    c.on = new Set(["a"]);
    think(mind, role, TOY, c);
    expect(mind.job?.action).toBe("dock");
    expect(c.stopped).toEqual(["low"]);
  });

  it("tries the alternatives of an impossible action, and of one that fails", () => {
    const c = toy();
    c.on = new Set(["a"]);
    c.impossible.add("homeRepair");
    const role = toyRole([["a", [["homeRepair", 50]]]], [["low", 0]]);
    let mind = newMind();
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["nearRepair"]);
    expect(mind.job).toEqual({ action: "nearRepair", relevance: 50, reason: "a" });
    c.impossible.clear();
    c.failing.add("homeRepair");
    c.ran = [];
    mind = newMind();
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["homeRepair", "nearRepair"]);
  });

  it("goes down the list when a running job fails", () => {
    const c = toy();
    c.on = new Set(["a"]);
    const mind = newMind();
    const role = toyRole([["a", [["high", 60]]]], [["low", 0]]);
    think(mind, role, TOY, c);
    c.failing.add("high");
    c.ran = [];
    think(mind, role, TOY, c);
    expect(c.ran).toEqual(["high", "low"]);
    expect(mind.job?.action).toBe("low");
  });

  it("skips unknown names with a warning, and with nothing possible holds and logs it", () => {
    MINDS.logging = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const data: MindsFile = {
      roles: [{ id: "odd", name: "Odd", strategies: ["s", "missing"] }],
      strategies: [{ id: "s", name: "S", rules: [{ trigger: "nope", actions: [{ action: "low", relevance: 1 }] }, { trigger: "a", actions: [{ action: "vanish", relevance: 5 }] }], defaults: [{ action: "gone", relevance: 0 }] }],
    };
    const role = compileRole("odd", TOY_WORDS, data);
    expect(role).toEqual({ rules: [], defaults: [] });
    const said = warn.mock.calls.map((call) => String(call[0])).join("\n");
    for (const name of ["nope", "vanish", "gone", "missing"]) expect(said).toContain(name);
    const c = toy();
    const mind = newMind();
    think(mind, role, TOY, c);
    expect(c.idle).toBe(1);
    expect(mind.log).toEqual(["no action"]);
  });

  it("logs a decision repeated each tick once", () => {
    MINDS.logging = true;
    const c = toy();
    c.on = new Set(["a"]);
    c.useless.add("high");
    const mind = newMind();
    const role = toyRole([["a", [["high", 60]]]], [["low", 0]]);
    for (let i = 0; i < 5; i++) think(mind, role, TOY, c);
    expect(mind.log).toEqual(["try: high useless (60)", "do: low (0) [default]", "try: high useless (60)"]);
  });
});

describe("the minds engine out of view", () => {
  afterEach(() => {
    MINDS.logging = false;
  });

  it("runs the far forms, skips an action with none, and leaves silent triggers unfired", () => {
    MINDS.logging = true;
    const c = toy();
    c.on = new Set(["a", "c"]);
    c.farForms = new Set(["mid", "low"]);
    const mind = newMind();
    const role = toyRole([["a", [["high", 60]]], ["c", [["mid", 50]]]], [["low", 0]]);
    think(mind, role, TOY, c, "far");
    // high has no far form; c has no answer out of view, so mid never comes up.
    expect(c.ran).toEqual([]);
    expect(c.farRan).toEqual(["low"]);
    expect(mind.fired.has("mid")).toBe(false);
    expect(mind.job?.action).toBe("low");
    expect(mind.log).toEqual(["far try: high impossible (60)", "far do: low (0) [default]"]);
  });

  it("decides afresh at each stop: no running job to beat, none stopped", () => {
    const c = toy();
    c.on = new Set(["a"]);
    c.farForms = new Set(["mid", "low"]);
    const mind = newMind();
    mind.job = { action: "mid", relevance: 50, reason: "a" };
    think(mind, toyRole([["a", [["low", 10]]]]), TOY, c, "far");
    expect(c.farRan).toEqual(["low"]);
    expect(c.stopped).toEqual([]);
    expect(mind.job?.action).toBe("low");
  });

  it("with nothing possible out of view, holds by the far form of no action", () => {
    const c = toy();
    c.on = new Set(["a"]);
    const mind = newMind();
    think(mind, toyRole([["a", [["high", 60]]]]), TOY, c, "far");
    expect(c.farIdle).toBe(1);
    expect(c.idle).toBe(0);
    expect(mind.job).toBeNull();
  });
});

describe("the minds file", () => {
  it("names only words the vocabulary knows, and every role's strategies exist", () => {
    const strategies = new Set(SHIPPED_MINDS.strategies.map((each) => each.id));
    for (const role of SHIPPED_MINDS.roles) {
      for (const id of role.strategies) {
        expect(strategies).toContain(id);
        expect(SHIPPED_MINDS.strategies.find((each) => each.id === id)!.vocabulary, id).toBe(role.vocabulary);
      }
    }
    for (const strategy of SHIPPED_MINDS.strategies) {
      const { triggers, actions } = wordsOf(strategy.vocabulary);
      for (const rule of strategy.rules) {
        expect(triggers).toHaveProperty(rule.trigger);
        for (const each of rule.actions) expect(actions).toHaveProperty(each.action);
      }
      for (const each of strategy.defaults) expect(actions).toHaveProperty(each.action);
    }
  });

  it("keeps a role's and a strategy's vocabulary, and writes none where there is none", () => {
    const data = {
      roles: [{ id: "a", name: "A", strategies: ["s"] }, { id: "b", name: "B", vocabulary: "player", strategies: ["t"] }],
      strategies: [{ id: "s", name: "S", rules: [], defaults: [] }, { id: "t", name: "T", vocabulary: "player", rules: [], defaults: [] }],
    } as MindsFile;
    expect(mindsText(data)).toBe(`${JSON.stringify(data, null, 2)}\n`);
  });

  it("has a role for every kind of drone pilot", () => {
    const roles = SHIPPED_MINDS.roles.map((role) => role.id);
    for (const buys of ["drones", "upgrades", "nothing"] as const) for (const flees of [true, false]) expect(roles).toContain(roleFor(buys, flees));
  });

  it("writes back the same text it was read from", () => {
    const text = readFileSync(new URL("./minds.json", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    expect(mindsText(JSON.parse(text))).toBe(text);
  });

  it("every vocabulary word has code behind it, and the code no word without one", () => {
    expect(Object.keys(DronePilot.MIND.triggers).sort()).toEqual(Object.keys(TRIGGERS).sort());
    expect(Object.keys(DronePilot.MIND.actions).sort()).toEqual(Object.keys(ACTIONS).sort());
  });

  it("an action is marked in view only exactly when it has no out-of-view form", () => {
    for (const [id, word] of Object.entries(ACTIONS)) expect(!DronePilot.MIND.actions[id].far, id).toBe(Boolean(word.inViewOnly));
  });
});

describe("rules the designer changes", () => {
  afterEach(() => useMindsFile(SHIPPED_MINDS));

  /** The shipped file with traffic's repair rule set to send it home below this hull. */
  function hullLine(value: number): MindsFile {
    const data = structuredClone(SHIPPED_MINDS);
    const rule = data.strategies.find((each) => each.id === "repair")!.rules.find((each) => each.trigger === "hullBelow")!;
    rule.value = value;
    return data;
  }

  it("raising hull below to 90 sends a miner at 80 home", () => {
    const { sim, pilot } = world();
    inField(sim, pilot);
    sim.setOre(pilot.ship, 2);
    pilot.ship.hull = 80;
    pilot.update(sim);
    expect(pilot.isHauling).toBe(false);
    useMindsFile(hullLine(90));
    pilot.update(sim);
    expect(pilot.isHauling).toBe(true);
    expect(pilot.task).toBe("to station");
    expect(pilot.mind.job).toEqual({ action: "goHome", relevance: 60, reason: "hullBelow" });
  });

  it("the dev panel's Hurt target and Mind log show a miner turning home", () => {
    MINDS.logging = true;
    try {
      useMindsFile(hullLine(90));
      const { sim, pilot } = world();
      inField(sim, pilot);
      // Ore aboard: it can pay for a repair.
      sim.setOre(pilot.ship, 2);
      pilot.update(sim);
      expect(sim.devHurtTarget()).toMatch(/first/);
      sim.ship.targets = [pilot.ship];
      expect(sim.devTargetPilot()).toBe(pilot);
      const full = pilot.ship.hull;
      sim.devHurtTarget();
      expect(pilot.ship.hull).toBeCloseTo(full * 0.75);
      pilot.update(sim);
      expect(pilot.mind.log.at(-1)).toBe("stop: mine ← goHome (60) [hullBelow]");
      // At the shipped 30, a miner hurt the same keeps mining.
      useMindsFile(SHIPPED_MINDS);
      const other = world();
      inField(other.sim, other.pilot);
      other.sim.setOre(other.pilot.ship, 2);
      other.sim.ship.targets = [other.pilot.ship];
      other.sim.devHurtTarget();
      other.pilot.update(other.sim);
      expect(other.pilot.mind.job?.action).toBe("mine");
    } finally {
      MINDS.logging = false;
    }
  });

  it("a role without flee keeps hauling past a threat", () => {
    const data = structuredClone(SHIPPED_MINDS);
    data.roles.find((role) => role.id === "traffic")!.strategies = data.roles.find((role) => role.id === "traffic")!.strategies.filter((id) => id !== "flee");
    useMindsFile(data);
    const { sim, pilot } = world();
    inField(sim, pilot);
    sim.setOre(pilot.ship, sim.deliveryLoad(pilot.ship));
    sim.ship.wanted = true;
    pilot.update(sim);
    expect(pilot.task).toBe("to station");
    expect(pilot.mind.job?.action).toBe("haul");
  });
});

describe("out of view, through the same rules", () => {
  afterEach(() => useMindsFile(SHIPPED_MINDS));

  /** A record's next leg from where it is now: its mind decides at level "far". */
  function leg(sim: Sim, pilot: DronePilot): NonNullable<DronePilot["record"]> {
    pilot.record = null;
    (sim as unknown as { startRecord(pilot: DronePilot): void }).startRecord(pilot);
    return pilot.record!;
  }

  const chosenTrade = (sim: Sim, pilot: DronePilot) => {
    pilot.trading = { source: "pirate base", to: sim.bases[0], item: "ore", count: 5, buy: 1, sell: 2, rate: 1 } as DronePilot["trading"];
    sim.pirateOre.set("ore", 50);
  };

  it("mines on in its field, hauls a full load, and sets off on a chosen trade", () => {
    const { sim, pilot } = world();
    inField(sim, pilot);
    pilot.working = sim.miningFieldAt(pilot.ship.x, pilot.ship.y).id;
    expect(leg(sim, pilot)).toMatchObject({ goal: "field", stage: "mining" });
    sim.setOre(pilot.ship, sim.deliveryLoad(pilot.ship));
    expect(leg(sim, pilot)).toMatchObject({ goal: "dock", stage: "travel" });
    expect(pilot.mind.job?.action).toBe("haul");
    sim.setOre(pilot.ship, 0);
    chosenTrade(sim, pilot);
    expect(leg(sim, pilot)).toMatchObject({ goal: "trade", target: "pirate base" });
  });

  it("a role without the trade strategy never trades out of view", () => {
    const data = structuredClone(SHIPPED_MINDS);
    const traffic = data.roles.find((role) => role.id === "traffic")!;
    traffic.strategies = traffic.strategies.filter((id) => id !== "trade");
    useMindsFile(data);
    const { sim, pilot } = world();
    inField(sim, pilot);
    chosenTrade(sim, pilot);
    expect(leg(sim, pilot).goal).toBe("field");
    expect(pilot.mind.job?.action).toBe("mine");
  });

  it("raising hull below to 90 sends a record at 80 home", () => {
    const { sim, pilot } = world();
    inField(sim, pilot);
    pilot.working = sim.miningFieldAt(pilot.ship.x, pilot.ship.y).id;
    sim.setOre(pilot.ship, 2);
    pilot.ship.hull = 80;
    expect(leg(sim, pilot).stage).toBe("mining");
    const data = structuredClone(SHIPPED_MINDS);
    data.strategies.find((each) => each.id === "repair")!.rules.find((each) => each.trigger === "hullBelow")!.value = 90;
    useMindsFile(data);
    expect(leg(sim, pilot)).toMatchObject({ goal: "dock", stage: "travel" });
    expect(pilot.mind.job).toEqual({ action: "goHome", relevance: 60, reason: "hullBelow" });
  });

  it("a threat in view means nothing out of view: a laden record hauls, it doesn't flee", () => {
    MINDS.logging = true;
    try {
      const { sim, pilot } = world();
      inField(sim, pilot);
      sim.setOre(pilot.ship, sim.deliveryLoad(pilot.ship));
      sim.ship.wanted = true;
      pilot.update(sim);
      expect(pilot.mind.job?.action).toBe("flee");
      leg(sim, pilot);
      expect(pilot.mind.log.at(-1)).toBe("far do: haul (40) [holdFull]");
    } finally {
      MINDS.logging = false;
    }
  });
});
