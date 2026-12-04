import { describe, expect, it } from "vitest";
import { refresh, type Module } from "../fitting";
import { homeSim, type Home } from "../home";
import { partOf, type PartId } from "../parts";
import { onBody, ringOf, TICK, type Rock, type Sim } from "../sim";
import { DEFAULTS, type Tuning } from "../tuning";
import { BOT_CALLS, Bot } from "./bot";
import { BotLog, type RunInfo } from "./log";
import { botDice, canWork, effectsOf, effectText, mountFor, needsOf, oddsOf, offerAt, pickText, rollFor, UPKEEP, worthFitting, type Offer, type Purchase, type Trip } from "./shopping";

/** A quiet home with pads and a ring. */
function world(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
  const sim = homeSim(1, {
    ...DEFAULTS,
    floaterStart: true,
    trafficRacers: 0,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
    chatter: false,
    rockCount: 0,
    stationInterior: true,
    stationIntake: true,
    stationUnlocks: false,
    ...extra,
  });
  return sim;
}

/** The ship on a pad, with so many credits. */
function docked(credits: number, extra: Partial<Tuning> & Partial<Home> = {}): Sim {
  const sim = world(extra);
  sim.dockInside(sim.ship, sim.bases[0]);
  expect(sim.isDocked()).toBe(true);
  sim.ship.credits = credits;
  return sim;
}

/** The sim, but any method that isn't in `BOT_CALLS` throws. */
function watched(sim: Sim): Sim {
  const allowed = new Set<string>([...BOT_CALLS.inputs, ...BOT_CALLS.reads]);
  return new Proxy(sim, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      if (!allowed.has(String(key))) throw new Error(`the bot called sim.${String(key)}, which isn't a player's to call`);
      return value.bind(target);
    },
  });
}

function play(sim: Sim, bot: Bot, seconds: number, until: () => boolean = () => false): void {
  const hands = watched(sim);
  for (let i = 0; i < Math.round(seconds / TICK) && !bot.end && !until(); i++) {
    bot.step(hands);
    sim.step();
    sim.events.length = 0;
  }
}

function trip(changes: Partial<Trip> = {}): Trip {
  return { credits: 100, seconds: 360, inputs: 60, freed: 10, picked: 10, rounds: 20, hullLost: 0, aiming: 0, travel: 0, ended: "", full: false, ...changes };
}

const trips = (count: number, changes: Partial<Trip> = {}): Trip[] => Array.from({ length: count }, () => trip(changes));

function buy(changes: Partial<Purchase> = {}): Purchase {
  return { part: "reverse", replaced: [], price: 200, odds: 0.3, trip: 3, at: 0, fitted: true, ...changes };
}

const OFFER: Offer = {
  candidates: (["bay", "turret", "reverse", "tractor"] as PartId[]).map((part) => ({ part, price: 300 })),
  noRoom: [],
  unmarked: [],
};

describe("the odds", () => {
  it("are tilted by what held it back, and nothing it can use is at zero", () => {
    const flat = oddsOf(OFFER.candidates, new Map(), null);
    for (const each of flat) expect(each.odds).toBeCloseTo(0.25);
    const needs = needsOf(trips(4, { full: true }));
    expect([...needs.keys()]).toEqual(["room"]);
    const odds = oddsOf(OFFER.candidates, needs, null);
    expect(odds[0]).toEqual({ part: "bay", odds: 4 / 7 });
    for (const each of odds) expect(each.odds).toBeGreaterThan(0);
  });

  it("reads each need off the last five trips alone", () => {
    expect(needsOf(trips(5)).size).toBe(0);
    expect(needsOf(trips(2, { full: true })).has("room")).toBe(false);
    expect(needsOf(trips(5, { picked: 6 })).has("ore lost")).toBe(true);
    expect(needsOf(trips(5, { aiming: 100 })).has("aiming")).toBe(true);
    expect(needsOf(trips(5, { travel: 200 })).has("travel")).toBe(true);
    expect(needsOf([], ["autoMine"]).has("computer")).toBe(true);
    expect(needsOf([...trips(5, { travel: 360, full: true }), ...trips(5)]).size).toBe(0);
  });

  it("a part dearer than an hour of its earnings gets a quarter of the weight", () => {
    const odds = oddsOf([{ part: "reverse", price: 200 }, { part: "strafe", price: 2000 }], new Map(), 1000);
    expect(odds[0]).toEqual({ part: "reverse", odds: 0.8 });
    expect(odds[1].odds).toBeCloseTo(0.2);
  });

  it("the same seed rolls the same picks, with the pick, its odds, three others and the need in the log line", () => {
    const run = (seed: number) => {
      const dice = botDice(seed);
      return Array.from({ length: 20 }, () => rollFor(OFFER, trips(4, { full: true }), dice)!.part);
    };
    expect(run(7)).toEqual(run(7));
    expect(new Set(run(7)).size).toBeGreaterThan(1);
    const pick = rollFor(OFFER, trips(4, { full: true }), () => 0)!;
    expect(pickText(pick)).toBe("wants cargo bay (57 %); turret mount 14 %, reverse thruster 14 %, tractor beam 14 %; need: room, 4 of 4 trips full");
    expect(rollFor({ ...OFFER, candidates: [] }, [], () => 0)).toBeNull();
  });
});

describe("what it could buy", () => {
  it("is what the dock sells it, that it lacks and can use, and lists the rest", () => {
    const sim = docked(0);
    const offer = offerAt(sim, sim.ship, sim.bases[0]);
    expect(offer.candidates.length).toBeGreaterThan(0);
    for (const { part, price } of offer.candidates) {
      expect(sim.sellsHere(sim.ship, part), part).toBe(true);
      expect(sim.ship.parts.has(part), part).toBe(false);
      expect(price).toBe(sim.partPrice(part, sim.bases[0]));
      expect(partOf(part).kind, "fuel is off").not.toBe("tank");
    }
    const all = offer.candidates.map((each) => each.part);
    for (const part of offer.unmarked) expect(all).not.toContain(part);
    expect(offer.unmarked.length).toBeGreaterThan(0);
  });

  it("a part that needs another waits for it, and a program with no room is a need for a computer", () => {
    const sim = docked(0);
    const { ship } = sim;
    const parts = () => offerAt(sim, ship, sim.bases[0]);
    expect(parts().candidates.some((each) => each.part === "turretTracking")).toBe(false);
    for (const part of ["targeting", "turret"] as PartId[]) sim.devSet(ship, part, true);
    expect(parts().candidates.some((each) => each.part === "turretTracking")).toBe(true);
    ship.fit.computer = { part: "basicComputer", wear: 0 };
    ship.programs.splice(0, ship.programs.length, "clickMove", "targeting");
    refresh(ship);
    const offer = parts();
    expect(offer.noRoom).toContain("turretTracking");
    expect(offer.candidates.some((each) => each.part === "turretTracking")).toBe(false);
  });

  it("never takes a computer that can't run Click to move or what it uses, nor a smaller bay or tank", () => {
    const { ship } = docked(0, { fuel: true });
    ship.fit.computer = { part: "flightComputer", wear: 0 };
    ship.programs.splice(0, ship.programs.length, "clickMove", "targeting", "turretTracking");
    refresh(ship);
    // 4 CPU in use, and the navigation computer has 3.
    expect(worthFitting(ship, "navComputer")).toBe(false);
    expect(worthFitting(ship, "basicComputer")).toBe(false);
    expect(worthFitting(ship, "commandComputer")).toBe(true);
    ship.fit.section = { part: "largeBay", wear: 0 };
    expect(worthFitting(ship, "bay")).toBe(false);
    ship.fit.tankLeft = { part: "largeTank", wear: 0 };
    ship.fit.tankRight = { part: "smallTank", wear: 0 };
    expect(mountFor(ship, "mediumTank")).toBe("tankRight");
    ship.fit.tankRight = { part: "mediumTank", wear: 0 };
    expect(worthFitting(ship, "mediumTank")).toBe(false);
  });
});

describe("buying on the dice", () => {
  it("rolls in the dock, buys and fits it, and leaves the world's dice alone", () => {
    const sim = docked(5000);
    let drawn = 0;
    // Private to the sim: the test only counts the draws.
    const world = sim as unknown as { random: () => number };
    const random = world.random;
    const bot = new Bot({ plan: null, dice: 3 });
    world.random = () => (drawn++, random.call(sim));
    bot.step(watched(sim));
    expect(drawn, "the roll drew nothing from the sim").toBe(0);
    expect(bot.log.events.some((event) => event.text.startsWith("wants "))).toBe(true);
    play(sim, bot, 600, () => bot.log.purchases.length > 0);
    const [purchase] = bot.log.purchases;
    expect(purchase.fitted).toBe(true);
    expect(purchase.odds).toBeGreaterThan(0);
    expect(sim.ship.parts.has(purchase.part)).toBe(true);
    expect(canWork(sim.ship, true)).toBe(true);
    expect(sim.ship.credits).toBeGreaterThanOrEqual(UPKEEP);
  }, 60000);

  it("keeps its upkeep: with too little for anything, it buys nothing", () => {
    const sim = docked(UPKEEP + 10);
    const bot = new Bot({ plan: null, dice: 3 });
    play(sim, bot, 5);
    expect(bot.log.inputs.some((input) => input.kind === "buy")).toBe(false);
    expect(bot.log.purchases).toHaveLength(0);
  });

  it("without dice or a journey it buys nothing", () => {
    const sim = docked(5000);
    const bot = new Bot({ plan: null });
    play(sim, bot, 5);
    expect(bot.log.inputs.some((input) => input.kind === "buy")).toBe(false);
  });

  it("rolls again after two visits where the shop can't sell the pick, with a trip between", () => {
    const sim = docked(UPKEEP + 10);
    const bot = new Bot({ plan: null, dice: 3 });
    bot.step(watched(sim));
    const wants = () => bot.log.events.filter((event) => event.text.startsWith("wants "));
    expect(wants()).toHaveLength(1);
    const sells = sim.sellsHere.bind(sim);
    const picked = (bot as unknown as { pick: { part: PartId } }).pick.part;
    sim.sellsHere = (ship, id) => id !== picked && sells(ship, id);
    const visit = () => {
      // Back on the pad, on a visit of its own: the step before launched it.
      sim.dockInside(sim.ship, sim.bases[0]);
      (bot as unknown as { shop: unknown }).shop = null;
      bot.step(watched(sim));
    };
    visit();
    expect(wants()).toHaveLength(1);
    visit();
    expect(wants()).toHaveLength(2);
    expect((bot as unknown as { pick: { part: PartId } }).pick.part).not.toBe(picked);
  });
});

/** The bot about to fit a pick that's in the bay, over a part on the ship. */
function swapping(part: PartId, mount: string, old: PartId, setup: (sim: Sim) => void = () => {}): { sim: Sim; bot: Bot; was: Module } {
  // No money yet, so the roll of its own buys nothing.
  const sim = docked(0);
  const { ship } = sim;
  const was: Module = { part: old, wear: 0 };
  ship.fit[mount] = was;
  ship.hold = [];
  ship.loose = [];
  refresh(ship);
  setup(sim);
  const bot = new Bot({ plan: null, dice: 1 });
  bot.step(watched(sim));
  Object.assign(bot, { pick: { part, odds: 0.2, others: [], needs: [] }, shop: { looked: true, done: false } });
  sim.dockInside(ship, sim.bases[0]);
  ship.credits = 5000;
  return { sim, bot, was };
}

describe("a swap", () => {
  it("puts the new part on and keeps the old one in the locker", () => {
    const { sim, bot, was } = swapping("tractor", "tractor", "clamp");
    play(sim, bot, 600, () => bot.log.purchases.length > 0);
    expect(bot.log.purchases[0]).toMatchObject({ part: "tractor", replaced: ["clamp"], fitted: true });
    expect(sim.ship.fit.tractor?.part).toBe("tractor");
    expect(sim.lockerAt(sim.bases[0]).items.some((item) => item.module === was)).toBe(true);
    expect(sim.ship.hold.some((item) => item.module === was)).toBe(false);
    expect(canWork(sim.ship, true)).toBe(true);
  }, 60000);

  it("sells the old part when the locker is full and the bay is small", () => {
    const { sim, bot, was } = swapping("tractor", "tractor", "clamp", (s) => {
      s.toLocker = () => false;
      s.putInLocker = () => false;
    });
    play(sim, bot, 600, () => bot.log.purchases.length > 0);
    expect(bot.log.purchases[0]).toMatchObject({ part: "tractor", fitted: true });
    expect(bot.log.inputs.some((input) => input.kind === "sell")).toBe(true);
    expect(sim.ship.hold.some((item) => item.module === was)).toBe(false);
  }, 60000);

  it("that the ship refuses leaves the old part on, and is a snag", () => {
    const { sim, bot, was } = swapping("tractor", "tractor", "clamp", (s) => {
      s.fitItem = () => false;
    });
    play(sim, bot, 600, () => bot.log.purchases.length > 0);
    expect(bot.log.purchases[0]).toMatchObject({ part: "tractor", fitted: false });
    expect(sim.ship.fit.tractor).toBe(was);
    expect(bot.log.snags.some((snag) => snag.why === "the ship wouldn't take it")).toBe(true);
  }, 60000);
});

describe("before and after", () => {
  it("compares at most five trips a side, between the purchases either side", () => {
    const list = [...trips(4, { credits: 100 }), ...trips(7, { credits: 200 }), ...trips(3, { credits: 50 })];
    const [first, second] = effectsOf([buy({ trip: 4, odds: 0.05 }), buy({ trip: 11, part: "strafe" })], list);
    expect(first.before).toMatchObject({ trips: 4, creditsAnHour: 1000 });
    expect(first.after).toMatchObject({ trips: 5, creditsAnHour: 2000 });
    expect(first.flag).toBe("surprise");
    expect(second.before).toMatchObject({ trips: 5, creditsAnHour: 2000 });
    expect(second.flag).toBe("worse");
  });

  it("says too few trips under three on a side", () => {
    const [effect] = effectsOf([buy({ trip: 2 })], trips(8));
    expect(effect.before).toBeNull();
    expect(effect.flag).toBeNull();
    expect(effectText(effect)).toContain("too few trips");
  });

  it("flags a surprise only from an unlikely pick, and no effect only for a dear one", () => {
    const up = [...trips(3), ...trips(3, { credits: 130 })];
    expect(effectsOf([buy({ odds: 0.05 })], up)[0].flag).toBe("surprise");
    expect(effectsOf([buy({ odds: 0.5 })], up)[0].flag).toBeNull();
    expect(effectsOf([buy({ odds: null })], up)[0].flag).toBeNull();
    const flat = [...trips(3), ...trips(3, { credits: 102 })];
    expect(effectsOf([buy({ price: 600 })], flat)[0].flag).toBe("no effect");
    expect(effectsOf([buy({ price: 200 })], flat)[0].flag).toBeNull();
    const down = [...trips(3), ...trips(3, { credits: 70 })];
    expect(effectsOf([buy()], down)[0].flag).toBe("worse");
  });

  it("a part that never went on doesn't cut the trips in two", () => {
    const [good] = effectsOf([buy({ trip: 3 }), buy({ trip: 5, fitted: false })], trips(8));
    expect(good.after?.trips).toBe(5);
  });

  it("the report has a row a purchase, says the flags are hints, and lists what it has no use for", () => {
    const log = new BotLog();
    log.trips = [...trips(3), ...trips(3, { credits: 130 })];
    log.purchases = [buy({ odds: 0.05 })];
    log.unmarked.add("clamp");
    const info: RunInfo = { title: "Dice", track: "floater", seed: 1, hours: 1, world: "test" };
    const text = log.text(info);
    expect(text).toContain("hints, not proof");
    expect(text).toContain("reverse thruster, 200 cr, odds 5 %: 1000 → 1300 cr/h");
    expect(text).toContain("[surprise]");
    expect(text).toContain("the bot has no use for it: clamp");
    const flat = JSON.parse(log.json(info));
    expect(flat).toMatchObject({ purchases: 1, purchase1: "reverse", "purchase1.flag": "surprise", "purchase1.after.creditsAnHour": 1300 });
  });
});

describe("its trips", () => {
  it("run from one sale to the next, each with what it earned and why it went home; one it began with ore says nothing", () => {
    const sim = world();
    const ring = ringOf(sim.station)!;
    // Off the ring: in it, the beam would have the ore before the bot knew its hold was full.
    const at = onBody(sim.station, { x: ring.x + 500, y: ring.y });
    // Something to work nearby, so it's the hold that sends it home and not an empty field.
    sim.rocks.push(Object.assign(sim.makeRock(2, at.x + 900, at.y, 0, 0), { hp: 1000 }));
    const bot = new Bot({ plan: null });
    const sell = () => {
      const { earned } = sim.ship;
      Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
      sim.setOre(sim.ship, 100);
      play(sim, bot, 300, () => sim.oreIn(sim.ship) === 0 && !sim.onBeam(sim.ship) && sim.ship.earned > earned);
      play(sim, bot, 1);
      return sim.ship.earned - earned;
    };
    sell();
    expect(bot.log.trips).toHaveLength(0);
    const earned = sell();
    expect(bot.log.trips).toHaveLength(1);
    expect(bot.log.trips[0]).toMatchObject({ credits: earned, full: true, ended: "the hold is full" });
    expect(bot.log.trips[0].seconds).toBeGreaterThan(0);
  }, 60000);
});

describe("Turret tracking without Auto-mine", () => {
  it("picks the rock it shoots, so the turret turns to it, and pulls the trigger itself", () => {
    const sim = world();
    for (const part of ["turret", "targeting", "turretTracking"] as PartId[]) sim.devSet(sim.ship, part, true);
    expect(sim.ship.parts.has("turretTracking")).toBe(true);
    const { ship } = sim;
    Object.assign(ship, { angle: 0, spin: 0, vx: 0, vy: 0 });
    const rock: Rock = sim.makeRock(2, ship.x, ship.y + 200, 0, 0);
    rock.hp = 1000;
    sim.rocks.push(rock);
    const bot = new Bot({ plan: null });
    play(sim, bot, 10, () => bot.log.inputs.some((input) => input.kind === "fire"));
    expect(ship.targets[0]).toBe(rock);
    expect(bot.log.inputs.filter((input) => input.kind === "pick")).toHaveLength(1);
    expect(bot.log.inputs.some((input) => input.kind === "fire")).toBe(true);
  });
});

describe("a ship flown by the keys", () => {
  it("can work without Click to move, and a ship that flew by clicks can't once it's gone", () => {
    const sim = world({ floaterStart: false });
    expect(sim.ship.parts.has("clickMove")).toBe(false);
    expect(canWork(sim.ship, false)).toBe(true);
    expect(canWork(sim.ship, true)).toBe(false);
  });
});
