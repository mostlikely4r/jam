import { describe, expect, it } from "vitest";
import { canLoad, hullMax, refresh } from "../fitting";
import { homeSim, type Home } from "../home";
import { partOf, type PartId } from "../parts";
import { recipeFor } from "../items";
import { ClickPilot } from "../pilot";
import { onBody, ringOf, SHIP_RADIUS, STATION_HALF, TICK, type Loose, type Rock, type Ship, type Sim } from "../sim";
import { DEFAULTS, type Tuning } from "../tuning";
import { BOT_CALLS, Bot, CRUISE_SPEED, FIRE_CLOSE, PILE_SECONDS, REFUSE_SECONDS, SHIP_CLEARANCE, SIGHT, UNDOCK_SPEED } from "./bot";
import { PLAYER_ACTIONS, PLAYER_TRIGGERS } from "../minds";
import { leadOn, passes, pickTarget, scoopSpot, wayOut, worthShooting } from "./field";
import { BotLog, type RunInfo } from "./log";
import { UPKEEP } from "./shopping";
import { FLOATER_JOURNEY, type Plan } from "./plan";
import { frameMountSpot } from "../frameParts";

/** Where the station frame's dock sits from its middle, along its own axis. */
const DOCK_OFFSET = frameMountSpot("station", "dock")!.x;

/** The plain home, with nothing else in it to make a run hard to read. */
function world(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
  return homeSim(1, {
    ...DEFAULTS,
    floaterStart: true,
    trafficRacers: 0,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
    chatter: false,
    ...extra,
  });
}

/** Wears every module of a kind to a share of its life: past its broken at it stops working. */
function wear(sim: Sim, kind: string, amount: number): void {
  for (const module of Object.values(sim.ship.fit)) {
    if (!module || partOf(module.part).kind !== kind) continue;
    module.wear = amount;
  }
  refresh(sim.ship);
}

/** Reaches the click pilot's own braking arithmetic, as `src/pilot.test.ts` does. */
class Probe extends ClickPilot {
  stopDistance(sim: Sim, speed: number): number {
    return this.stoppingDistance(sim, speed);
  }
}

/** What a report needs of a run, for the tests that read one. */
const INFO: RunInfo = { title: "Floater journey", track: "floater", seed: 1, hours: 2, world: "test" };

/** Dunks the ship in the nearest station's dock, as flying in would leave it. */
function dock(sim: Sim): Sim {
  const { station } = sim;
  sim.ship.x = sim.ship.px = station.x + Math.cos(station.rotation) * DOCK_OFFSET;
  sim.ship.y = sim.ship.py = station.y + Math.sin(station.rotation) * DOCK_OFFSET;
  sim.ship.vx = sim.ship.vy = 0;
  return sim;
}

/** Plays a bot for a stretch of game time: one step of play, then one of the world. */
function play(sim: Sim, bot: Bot, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    playTick(sim, bot);
  }
}

/** A piece of ore lying in space, as a shot or a wreck leaves it. */
function oreAt(x: number, y: number, from: Ship | null = null): Loose {
  return { x, y, px: x, py: y, vx: 0, vy: 0, item: "ore" as PartId, wear: 0, count: 1, kind: 0, from };
}

/** The inputs one tick of play added: what the bot did on it. */
function inputsOf(log: BotLog, from: number) {
  return log.inputs.slice(from);
}

/** One tick of play, with the bot handed a watched sim and the world stepping the real one. */
function playTick(sim: Sim, bot: Bot, hands: Sim = sim): void {
  bot.step(hands === sim ? sim : hands);
  if (bot.end) return;
  sim.step();
}

/** The sim, but any method that isn't one a player's own hands reach throws. */
function watched(sim: Sim): Sim {
  const allowed = new Set<string>([...BOT_CALLS.inputs, ...BOT_CALLS.reads]);
  return new Proxy(sim, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      const name = String(key);
      if (!allowed.has(name)) throw new Error(`the bot called sim.${name}, which isn't a player's to call`);
      return value.bind(target);
    },
  });
}

describe("the bot's hands", () => {
  it("calls nothing a player's own hands can't reach", () => {
    const sim = world();
    const hands = watched(sim);
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    expect(() => {
      for (let i = 0; i < Math.round(20 / TICK); i++) playTick(sim, bot, hands);
    }).not.toThrow();
    // It did something in those 30 seconds, rather than sitting still and passing by default.
    expect(bot.log.inputs.length).toBeGreaterThan(0);
  });

  it("the same seed plays the same run", () => {
    const once = new BotLog();
    play(world(), new Bot({ plan: FLOATER_JOURNEY, log: once }), 40);
    const twice = new BotLog();
    play(world(), new Bot({ plan: FLOATER_JOURNEY, log: twice }), 40);
    expect(twice.events).toEqual(once.events);
    expect(twice.inputs).toEqual(once.inputs);
    expect(once.inputs.length).toBeGreaterThan(0);
  }, 30000);

  it("a fire held down for a while is one input, not one a tick", () => {
    const sim = world();
    // A rock dead ahead, and a ship stopped and facing it, so the only thing to check is the trigger.
    sim.rocks.length = 0;
    // A big rock, so the second of fire it takes is longer than the second this test plays.
    const rock: Rock = sim.makeRock(2, sim.ship.x + 300, sim.ship.y, 0, 0);
    rock.hp = 1000;
    sim.rocks.push(rock);
    sim.ship.angle = 0;
    sim.ship.spin = 0;
    sim.ship.vx = sim.ship.vy = 0;
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    play(sim, bot, 1);
    const fires = bot.log.inputs.filter((input) => input.kind === "fire");
    expect(fires).toHaveLength(1);
    // And it's still held at the end: the burst is one input for as long as it lasts.
    expect(sim.controls.fire).toBe(true);
  });
});

describe("auto-mine in the bot's hands", () => {
  it("may change a program's tweaks, as a player's right click does", () => {
    expect(BOT_CALLS.inputs).toContain("setTweak");
    expect(BOT_CALLS.inputs).toContain("selectTarget");
  });

  it("once Auto-mine works, it picks the rock and never touches the trigger, and the report says when", () => {
    const sim = world();
    sim.rocks.length = 0;
    const rock: Rock = sim.makeRock(2, sim.ship.x + 200, sim.ship.y, 0, 0);
    rock.hp = 1000;
    sim.rocks.push(rock);
    Object.assign(sim.ship, { angle: 0, spin: 0, vx: 0, vy: 0 });
    for (const part of ["turret", "targeting", "turretTracking", "autoMine"] as PartId[]) sim.devSet(sim.ship, part, true);
    expect(sim.ship.parts.has("autoMine")).toBe(true);
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    const hands = watched(sim);
    const seen = new Set(sim.shots);
    let shots = 0;
    for (let i = 0; i < Math.round(5 / TICK); i++) {
      playTick(sim, bot, hands);
      expect(sim.controls.fire).toBe(false);
      for (const shot of sim.shots) {
        if (seen.has(shot)) continue;
        seen.add(shot);
        if (shot.from === sim.ship) shots++;
      }
    }
    expect(shots).toBeGreaterThan(0);
    expect(bot.log.inputs.some((input) => input.kind === "fire")).toBe(false);
    expect(bot.log.inputs.filter((input) => input.kind === "pick")).toHaveLength(1);
    expect(bot.log.autoMineAt).not.toBeNull();
    const flat = JSON.parse(bot.log.json({ title: "t", track: "floater", seed: 1, hours: 1, world: "w" } satisfies RunInfo));
    expect(flat).toHaveProperty("inputsPerHourBeforeAutoMine");
    expect(flat).toHaveProperty("inputsPerHourAfterAutoMine");
    expect(flat).toHaveProperty("longestGapAfterAutoMine");
  }, 30000);
});

describe("the journey", () => {
  it("ends on the chart and the autopilot, in ten steps, and not the route planner", () => {
    expect(FLOATER_JOURNEY.steps).toHaveLength(10);
    expect(FLOATER_JOURNEY.steps[9]).toEqual({ label: "system chart, autopilot", parts: ["starmap", "autopilot"] });
    expect(FLOATER_JOURNEY.steps.flatMap((step) => step.parts)).not.toContain("clickRoute");
  });

  it("buys Turret tracking right before Auto-mine, after Targeting and a computer with room for them", () => {
    const order = FLOATER_JOURNEY.steps.flatMap((step) => step.parts);
    expect(order.slice(3, 7)).toEqual(["targeting", "flightComputer", "turretTracking", "autoMine"]);
    // Auto-mine II and Face target are the racer's: not on this journey.
    expect(order).not.toContain("autoMine2");
    expect(order).not.toContain("faceTarget");
  });
});

describe("the run", () => {
  it("ends stuck, naming the step, when there's nothing to work", () => {
    // No rocks and no ore anywhere: mining has nothing to do, so the run can only stall.
    const sim = world({ rockCount: 0 });
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog(), stuckMinutes: 0.5 });
    play(sim, bot, 120);
    expect(bot.end).toBe("stuck");
    expect(bot.log.end?.why).toBe("stuck");
    expect(bot.log.end?.step).toBe("step 1, bay");
    const said = bot.log.events.map((event) => event.text).join("\n");
    expect(said).toContain("stuck on step 1, bay");
    expect(said).toContain("last inputs:");
  });

  it("logs what the shop says when a program won't fit, and plays on", () => {
    const plan: Plan = { name: "A program", steps: [{ label: "targeting", parts: ["targeting"] }] };
    const sim = dock(world());
    expect(sim.isDocked()).toBe(true);
    sim.ship.credits = 1000;
    // Its computer's RAM is all in use, so a bought Targeting has nowhere to run.
    const { ship } = sim;
    ship.fit.computer = { part: "basicComputer", wear: 0 };
    ship.programs.length = 0;
    refresh(ship);
    for (const id of ["starmap", "meters"] as PartId[]) sim.devSet(ship, id, true);
    expect(ship.programs).toEqual(["starmap", "meters"]);
    expect(canLoad(ship, "targeting")).toBe(false);
    const bot = new Bot({ plan, log: new BotLog() });
    play(sim, bot, 30);
    // One snag, in the game's own numbers, and no loop of them.
    expect(bot.log.snags).toHaveLength(1);
    expect(bot.log.snags[0].what).toBe("targeting");
    expect(bot.log.snags[0].why).toMatch(/^not enough RAM: \d+ of \d+ in use/);
    expect(bot.end).toBeNull();
    // The program is the pilot's now, even though it isn't running: bought once, not every tick.
    expect(sim.ship.software.has("targeting")).toBe(true);
    expect(bot.log.inputs.filter((input) => input.kind === "buy")).toHaveLength(1);
  });

  it("flies home by a click on the berth, and ends in the dock", () => {
    const sim = world();
    // A hold full of ore, so the only thing left is the trip home.
    sim.setOre(sim.ship, 100);
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    const hands = watched(sim);
    // A click order, not a course: the journey hasn't got the autopilot yet.
    expect(sim.ship.parts.has("autopilot")).toBe(false);
    let at = -1;
    for (let i = 0; i < Math.round(600 / TICK) && !sim.isDocked(); i++) {
      playTick(sim, bot, hands);
      if (at < 0 && bot.log.inputs.some((input) => input.kind === "move" && input.detail.startsWith("home to"))) at = sim.now;
    }
    expect(at, "set out for home").toBeGreaterThanOrEqual(0);
    expect(sim.isDocked()).toBe(true);
    // There and in, not a chase that never ends: the settle finishes what it arrives at, so a
    // click on the berth is enough however far the dock has gone round.
    expect(sim.now - at).toBeLessThan(240);
  }, 60000);

  it("makes room in a full computer by unloading click-to-turn once the turret is fitted", () => {
    const plan: Plan = { name: "Tracking", steps: [{ label: "turret tracking", parts: ["turretTracking"] }] };
    const sim = dock(world());
    sim.ship.credits = 1000;
    sim.devSet(sim.ship, "turret", true);
    // Owned but with nowhere to run: the computer's CPU is taken by the ship's own programs.
    sim.devSet(sim.ship, "retro", true);
    sim.giveProgram(sim.ship, "turretTracking");
    expect(sim.ship.programs).not.toContain("turretTracking");
    const bot = new Bot({ plan, log: new BotLog() });
    play(sim, bot, 30);
    expect(sim.ship.parts.has("turretTracking")).toBe(true);
    expect(sim.ship.parts.has("clickTurn")).toBe(false);
    // What the bot flies with is untouched: the click orders and the turn keys.
    expect(sim.ship.parts.has("clickMove")).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "unload")).toBe(true);
  });

  it("buys a step's part at the dock and calls it done", () => {
    const plan: Plan = { name: "A part", steps: [{ label: "bay", parts: ["bay"] }] };
    const sim = dock(world());
    sim.ship.credits = 1000;
    const bot = new Bot({ plan, log: new BotLog() });
    play(sim, bot, 20);
    expect(sim.ship.parts.has("bay")).toBe(true);
    expect(bot.end).toBe("goal");
    expect(bot.log.steps).toHaveLength(1);
    expect(bot.log.steps[0].label).toBe("bay");
  });
});

describe("a module that stops working", () => {
  it("sends it home, with its fire held, and says so once", () => {
    const sim = world();
    sim.setOre(sim.ship, 2);
    wear(sim, "gun", 0.6);
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    play(sim, bot, 6);
    const said = bot.log.events.map((event) => event.text);
    expect(said.filter((text) => text.includes("broken at"))).toHaveLength(1);
    expect(said.some((text) => text.startsWith("heading home: gun 2 broken"))).toBe(true);
    expect(bot.log.breaks).toHaveLength(1);
    expect(bot.log.breaks[0].what).toBe("gun 2");
    expect(sim.controls.fire).toBe(false);
    expect(bot.log.inputs.some((input) => input.kind === "move" && input.detail.startsWith("home to"))).toBe(true);
  });

  it("waits for the dock to repair before it shops or leaves", () => {
    const plan: Plan = { name: "A part", steps: [{ label: "bay", parts: ["bay"] }] };
    const sim = dock(world());
    sim.ship.credits = 1000;
    sim.ship.hull = 40;
    const bot = new Bot({ plan, log: new BotLog() });
    let ticks = 0;
    while (sim.canRepair(sim.ship) && ticks < Math.round(120 / TICK)) {
      playTick(sim, bot);
      expect(bot.log.inputs.filter((input) => input.kind === "buy"), "no shopping with repairs owing").toHaveLength(0);
      expect(sim.isDocked(), "no order to leave").toBe(true);
      ticks++;
    }
    expect(ticks, "the dock had repairs to do").toBeGreaterThan(0);
    // The hull first, as the dock does it, and only then the shopping.
    expect(sim.ship.hull).toBe(hullMax(sim.ship.model));
    play(sim, bot, 5);
    expect(bot.log.inputs.filter((input) => input.kind === "buy")).toHaveLength(1);
  });

  it("ends the run when the dock can't fix it", () => {
    const sim = dock(world());
    sim.ship.credits = 0;
    wear(sim, "gun", 1);
    // Repairs come on credit (`docs/starter-system-plan.md`, step 8): it's a dock with no parts that can't.
    const gun = sim.ship.fit.gun!.part;
    // None in store, and none of what it's made from: a broken gun is replaced from its own recipe.
    for (const base of sim.bases) {
      base.stock.set(gun, 0);
      for (const each of recipeFor(gun)!.inputs) base.stock.set(each.item as PartId, 0);
    }
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    play(sim, bot, 2);
    expect(bot.end).toBe("stuck");
    expect(bot.log.end?.reason).toContain("gun 2 broken and the dock can't fix it, 0 cr in hand");
    expect(bot.log.events.map((event) => event.text).join("\n")).toContain(
      "stuck: gun 2 broken and the dock can't fix it, 0 cr in hand",
    );
  });

  it("keeps what a wrecked ship took, after the yard hands a new hull back", () => {
    const sim = world();
    const log = new BotLog();
    const bot = new Bot({ plan: FLOATER_JOURNEY, log });
    play(sim, bot, 1);
    sim.ship.damageTaken += 30;
    sim.ship.upkeep += 90;
    play(sim, bot, 1);
    // The new hull comes back with clean tallies: what the old one took is still the run's.
    sim.ship.damageTaken = 0;
    sim.ship.upkeep = 0;
    play(sim, bot, 1);
    expect(log.damage).toEqual({ hullLost: 30, repairCredits: 90 });
    expect(log.text(INFO)).toContain("Damage: 30 hull lost, 90 cr on repairs");
  });

  it("counts the hull lost and the credits spent on repairs", () => {
    const sim = world();
    const log = new BotLog();
    const bot = new Bot({ plan: FLOATER_JOURNEY, log });
    play(sim, bot, 1);
    sim.ship.damageTaken += 12;
    sim.ship.upkeep += 40;
    play(sim, bot, 1);
    expect(log.text(INFO)).toContain("Damage: 12 hull lost, 40 cr on repairs");
    const flat = JSON.parse(log.json(INFO));
    expect(flat.hullLost).toBe(12);
    expect(flat.repairCredits).toBe(40);
    expect(flat.breaks).toBe(0);
  });
});

describe("out to the field", () => {
  it("leaves the dock on a drag towards the field's marker, at the cruising speed", () => {
    const sim = dock(world());
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    bot.step(sim);
    expect(sim.clickPilot.drifting).toBe(true);
    const spot = sim.clickPilot.spot;
    expect(spot).not.toBeNull();
    const driftX = spot!.vx - sim.ship.vx;
    const driftY = spot!.vy - sim.ship.vy;
    expect(Math.hypot(driftX, driftY)).toBeCloseTo(CRUISE_SPEED, 6);
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    expect(Math.atan2(driftY, driftX)).toBeCloseTo(Math.atan2(field.poi.y - sim.ship.y, field.poi.x - sim.ship.x), 6);
    expect(bot.log.inputs.some((input) => input.kind === "move" && input.detail.includes("drifting"))).toBe(true);
  });

  it("backs out clear of the hull with the field behind the station", () => {
    // The station's dock facing straight away from the field, close enough in to reach, and
    // neither of them turning: a trip out of it is a drag straight through the solid box.
    const sim = dock(
      world({ stationDistance: 1200, stationPhase: Math.PI, stationSpinPhase: Math.PI, orbitPeriod: 1e9, stationRotationPeriod: 1e9 }),
    );
    const station = sim.station;
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    // Nothing on the way to stop for, so the station is the only thing in it.
    sim.rocks.length = 0;
    const cos = Math.cos(station.rotation);
    const sin = Math.sin(station.rotation);
    const dx = field.poi.x - sim.ship.x;
    const dy = field.poi.y - sim.ship.y;
    // The field straight behind the dock, in the station's own axes.
    expect(dx * cos + dy * sin).toBeLessThan(0);
    expect(Math.abs(-dx * sin + dy * cos)).toBeLessThan(1);
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    const reach = STATION_HALF + SHIP_RADIUS;
    let closest = Infinity;
    let reached = 0;
    for (let i = 0; i < Math.round(20 / TICK); i++) {
      playTick(sim, bot);
      // The ship in the station's own axes, as the hull sweep sees it.
      const sx = sim.ship.x - station.x;
      const sy = sim.ship.y - station.y;
      closest = Math.min(closest, Math.max(Math.abs(sx * cos + sy * sin), Math.abs(-sx * sin + sy * cos)) - reach);
      if (!reached && Math.hypot(field.poi.x - sim.ship.x, field.poi.y - sim.ship.y) < field.radius) reached = i * TICK;
    }
    // Never within the hull's width of the solid box, and at the field inside the twenty seconds.
    expect(closest).toBeGreaterThan(0);
    expect(reached).toBeGreaterThan(0);
    expect(reached).toBeLessThan(20);
    // It went round the station, slowly, rather than dragging straight through it.
    expect(bot.log.inputs.some((input) => input.kind === "move" && input.detail.includes("round Station"))).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "move" && input.detail.includes(`drifting ${UNDOCK_SPEED}`))).toBe(true);
  });

  it("backs out clear of the hull when the dock drift has already left it", () => {
    // The drift step 1 measured: the ship is out of the berth, sideways and still moving, before
    // `Bot.leave` ever runs, so the way out has to be given from space.
    const sim = world({ stationDistance: 1200, stationPhase: Math.PI, stationSpinPhase: Math.PI, orbitPeriod: 1e9, stationRotationPeriod: 1e9 });
    const station = sim.station;
    const cos = Math.cos(station.rotation);
    const sin = Math.sin(station.rotation);
    const at = (x: number, y: number) => ({ x: station.x + x * cos - y * sin, y: station.y + x * sin + y * cos });
    // Just out of the berth's side, at the dock's own distance out: inside the station's ring, and
    // still crossing the hull on the way to the field.
    const out = at(DOCK_OFFSET, STATION_HALF + 5);
    Object.assign(sim.ship, { x: out.x, px: out.x, y: out.y, py: out.y, vx: -sin * 70, vy: cos * 70 });
    expect(sim.isDocked()).toBe(false);
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    sim.rocks.length = 0;
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    const reach = STATION_HALF + SHIP_RADIUS;
    let closest = Infinity;
    let reached = false;
    for (let i = 0; i < Math.round(20 / TICK); i++) {
      playTick(sim, bot);
      const sx = sim.ship.x - station.x;
      const sy = sim.ship.y - station.y;
      closest = Math.min(closest, Math.max(Math.abs(sx * cos + sy * sin), Math.abs(-sx * sin + sy * cos)) - reach);
      if (Math.hypot(field.poi.x - sim.ship.x, field.poi.y - sim.ship.y) < field.radius) reached = true;
    }
    expect(closest).toBeGreaterThan(0);
    expect(reached).toBe(true);
    // The way out was still owed, and given from space: round the station, slowly.
    expect(bot.log.inputs.some((input) => input.kind === "move" && input.detail.includes("round Station"))).toBe(true);
  });

  it("stops the moment a rock is in sight, and leaves it alone", () => {
    const sim = dock(world());
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    const dx = field.poi.x - sim.ship.x;
    const dy = field.poi.y - sim.ship.y;
    const out = Math.hypot(dx, dy);
    const rock = sim.makeRock(2, sim.ship.x + (dx / out) * 1000, sim.ship.y + (dy / out) * 1000, 0, 0);
    rock.hp = 500;
    sim.rocks.push(rock);
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    let stopped: { active: boolean; task: string } | null = null;
    for (let i = 0; i < Math.round(20 / TICK); i++) {
      playTick(sim, bot);
      if (stopped === null && bot.log.inputs.some((input) => input.kind === "stop" && input.detail === "a rock in sight")) {
        stopped = { active: sim.clickPilot.active, task: sim.clickPilot.task };
      }
    }
    expect(stopped, "said it stopped for the rock").not.toBeNull();
    // The move is off and the ship is coming to rest, not coasting into what it saw.
    expect(stopped!.active).toBe(true);
    expect(stopped!.task).toBe("stopping");
    expect(sim.ship.damageTaken).toBe(0);
  });

  it("holds the speed to the cruise on a clear trip out", () => {
    const sim = dock(world());
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    let peak = 0;
    for (let i = 0; i < Math.round(120 / TICK); i++) {
      playTick(sim, bot);
      peak = Math.max(peak, Math.hypot(sim.ship.vx, sim.ship.vy));
      if (bot.log.inputs.some((input) => input.kind === "stop")) break;
    }
    // It really is cruising, and the drag holds it there rather than throwing it at the rocks.
    expect(peak).toBeGreaterThan(CRUISE_SPEED * 0.9);
    expect(peak).toBeLessThan(CRUISE_SPEED * 1.25);
  });

  it("gives another leg when the coast would carry it past the field", () => {
    const sim = dock(world());
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    // Out of the dock and on its way, with the drag flown.
    let out = false;
    for (let i = 0; i < Math.round(120 / TICK) && !out; i++) {
      playTick(sim, bot);
      const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
      const away = Math.hypot(field.poi.x - sim.ship.x, field.poi.y - sim.ship.y) - field.radius;
      out = !sim.clickPilot.active && away > 300 && bot.log.inputs.some((input) => input.detail.startsWith("out to"));
    }
    expect(out).toBe(true);
    // Knocked off its heading: coasting at the cruise, straight away from the field.
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    const off = Math.atan2(sim.ship.y - field.poi.y, sim.ship.x - field.poi.x);
    sim.ship.vx = Math.cos(off) * CRUISE_SPEED;
    sim.ship.vy = Math.sin(off) * CRUISE_SPEED;
    const from = bot.log.inputs.length;
    play(sim, bot, 2);
    expect(inputsOf(bot.log, from).some((input) => input.kind === "move" && input.detail.startsWith("deeper into"))).toBe(true);
  });

  it("can come to rest from the cruising speed inside SIGHT", () => {
    const sim = world();
    const probe = new Probe(sim.ship);
    expect(probe.stopDistance(sim, CRUISE_SPEED)).toBeLessThanOrEqual(0.9 * SIGHT);
  });
});

describe("mining close and clean", () => {
  /** The ship at rest inside the field, with the field's own rocks out, so a test's rock is all there is. */
  function cleared(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
    const sim = world(extra);
    sim.rocks.length = 0;
    // Inside the field: a rock outside its edge is drawn back in, and wouldn't hold still under the ore.
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    sim.ship.x = sim.ship.px = field.poi.x - field.radius * 0.4;
    sim.ship.y = sim.ship.py = field.poi.y;
    sim.ship.vx = sim.ship.vy = 0;
    sim.ship.spin = 0;
    return sim;
  }

  it("goes in close before it fires, rather than shooting from the gun's full reach", () => {
    const sim = cleared();
    const rock = sim.makeRock(1, sim.ship.x + 900, sim.ship.y, 0, 0);
    rock.hp = 4000;
    sim.rocks.push(rock);
    sim.ship.angle = 0;
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    const near = rock.radius + FIRE_CLOSE;
    let shots = 0;
    let far = 0;
    for (let i = 0; i < Math.round(40 / TICK); i++) {
      const at = Math.hypot(rock.x - sim.ship.x, rock.y - sim.ship.y);
      const before = bot.log.inputs.length;
      playTick(sim, bot);
      for (const input of inputsOf(bot.log, before)) {
        if (input.kind !== "fire") continue;
        shots++;
        if (at > near) far++;
      }
    }
    // It moved in, and every burst it opened was from inside the close range.
    expect(bot.log.inputs.some((input) => input.kind === "move")).toBe(true);
    expect(shots, "it fired at all").toBeGreaterThan(0);
    expect(far, "no shot from beyond the close range").toBe(0);
  }, 30000);

  it("grabbing, goes back for ore its own shot freed before it breaks another rock", () => {
    const sim = cleared();
    // A rock it could break straight away, and a piece its own gun freed 600 out: a trip, but its own.
    const rock = sim.makeRock(2, sim.ship.x + 250, sim.ship.y, 0, 0);
    rock.hp = 4000;
    sim.rocks.push(rock);
    sim.ores.push(oreAt(sim.ship.x - 600, sim.ship.y, sim.ship));
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog(), style: "grab" });
    play(sim, bot, 6);
    const said = bot.log.inputs.map((input) => `${input.kind} ${input.detail}`);
    expect(said.some((line) => line.startsWith("move through a piece of ore"))).toBe(true);
    expect(said.some((line) => line.startsWith("fire")), "nothing broken for a second rock").toBe(false);
  }, 30000);

  it("works the pieces of the rock it broke until they are gone, before it starts another", () => {
    const sim = cleared();
    // A rock that breaks in one shot, and a bigger one further off that scores better once its
    // pieces are small: without the set of worked rocks, the bot would turn to the bigger one.
    const rock = sim.makeRock(2, sim.ship.x + 300, sim.ship.y, 0, 0);
    rock.hp = 40;
    sim.rocks.push(rock);
    const better = sim.makeRock(2, sim.ship.x - 700, sim.ship.y, 0, 0);
    better.hp = 4000;
    sim.rocks.push(better);
    sim.ship.angle = 0;
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    const worked = new Set<Rock>([rock]);
    const seen = new Set(sim.rocks);
    let broke = false;
    for (let i = 0; i < Math.round(120 / TICK); i++) {
      const before = bot.log.inputs.length;
      playTick(sim, bot);
      for (const each of sim.rocks) {
        if (seen.has(each)) continue;
        seen.add(each);
        worked.add(each);
        broke = true;
      }
      // Every burst it opens is at a rock of the set it's working.
      for (const input of inputsOf(bot.log, before)) {
        if (input.kind !== "fire") continue;
        const aim = sim.ship.aim;
        let nearest: Rock | null = null;
        let best = Infinity;
        for (const each of sim.rocks) {
          const away = aim === null ? Infinity : Math.hypot(each.x - aim.x, each.y - aim.y);
          if (away < best) {
            best = away;
            nearest = each;
          }
        }
        expect(nearest !== null && worked.has(nearest), "a shot at a rock it set out on").toBe(true);
      }
      const left = [...worked].filter((each) => each.hp > 0 && sim.rocks.includes(each));
      if (broke && left.length === 0) break;
    }
    // It broke the rock it set out on, worked its pieces, and never turned to the better one.
    expect(broke, "it broke the rock it set out on").toBe(true);
    expect(worked.size).toBeGreaterThan(1);
    expect(better.hp).toBe(4000);
  }, 60000);

  it("goes in at the ore a rock holds against itself, slowly, rather than round the rock", () => {
    const sim = cleared();
    const rock = sim.makeRock(1, sim.ship.x - 500, sim.ship.y, 0, 0);
    rock.hp = 4000;
    sim.rocks.push(rock);
    const start = { x: rock.x, y: rock.y };
    const from = { x: sim.ship.x, y: sim.ship.y };
    // Its own ore, lying against the rock's near side: inside the reach of a hull up against it.
    const ore = oreAt(rock.x + rock.radius - 8, rock.y, sim.ship);
    sim.ores.push(ore);
    sim.ship.angle = Math.PI;
    const bot = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog() });
    let closest = Infinity;
    let speedAtTake: number | null = null;
    let last = 0;
    for (let i = 0; i < Math.round(20 / TICK); i++) {
      last = Math.hypot(sim.ship.vx, sim.ship.vy);
      playTick(sim, bot);
      closest = Math.min(closest, Math.hypot(rock.x - sim.ship.x, rock.y - sim.ship.y));
      if (sim.oreIn(sim.ship) > 0) {
        speedAtTake = last;
        break;
      }
    }
    // The order goes at the ore through the rock's line, not round the rock: a way round the
    // rock keeps a hull's clearance from it, which is the slip this step takes away.
    const spot = bot.log.inputs.find((input) => input.kind === "move" && input.detail.startsWith("through a piece of ore"));
    expect(spot, "an order at the ore").toBeDefined();
    const [x, y] = spot!.detail.replace(/^through a piece of ore at /, "").split(", ").map(Number);
    const out = Math.hypot(x - from.x, y - from.y) || 1;
    const across = Math.abs((start.x - from.x) * ((y - from.y) / out) - (start.y - from.y) * ((x - from.x) / out));
    expect(across, "the order goes at the rock, not round it").toBeLessThan(rock.radius + 20);    // In at it, well inside the clearance a way round the rock would have kept.
    expect(closest).toBeLessThan(rock.radius + SHIP_CLEARANCE / 2);
    expect(sim.oreIn(sim.ship), "the ore in the bay within 20 s").toBeGreaterThan(0);
    // A walking pace, which `safeImpactSpeed` makes free: no dent, and no hull lost.
    expect(speedAtTake).not.toBeNull();
    expect(speedAtTake!).toBeLessThan(sim.tuning.safeImpactSpeed);
    expect(sim.ship.damageTaken).toBe(0);
  }, 30000);
});

/** A station with its service ring and pads, and nothing to mine: the world the bot used to fail in. */
function ringed(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
  return world({ stationInterior: true, stationIntake: true, rockCount: 0, ...extra });
}

/** Puts the ship at rest at a spot in the station's own axes. */
function putAt(sim: Sim, x: number, y: number): void {
  const at = onBody(sim.station, { x, y });
  Object.assign(sim.ship, { x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, spin: 0 });
}

/** Plays until the test holds or the seconds run out, through watched hands; says whether it held. */
function playUntil(sim: Sim, bot: Bot, seconds: number, test: () => boolean): boolean {
  const hands = watched(sim);
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    playTick(sim, bot, hands);
    sim.events.length = 0;
    if (test()) return true;
    if (bot.end) return test();
  }
  return false;
}

describe("selling in the service ring", () => {
  it("sells its hold in the ring and gets paid", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x + 900, 300);
    sim.setOre(sim.ship, 100);
    const aboard = sim.oreIn(sim.ship);
    expect(aboard).toBeGreaterThan(0);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 240, () => sim.oreIn(sim.ship) === 0 && !sim.onBeam(sim.ship))).toBe(true);
    expect(sim.ship.credits).toBeGreaterThan(0);
    expect(bot.end).toBeNull();
    expect(bot.log.events.some((event) => event.text.includes("ring, sold"))).toBe(true);
    // Loose blocks are worth what placed ones are.
    expect(bot.log.events.some((event) => event.text.includes("for 0 cr"))).toBe(false);
  }, 30000);

  it("clamped on a pad with ore, it launches and sells in the ring", () => {
    const sim = ringed();
    sim.dockInside(sim.ship, sim.bases[0]);
    sim.setOre(sim.ship, 4);
    expect(sim.isDocked()).toBe(true);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 300, () => sim.oreIn(sim.ship) === 0 && !sim.onBeam(sim.ship))).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "launch")).toBe(true);
    expect(sim.ship.earned).toBeGreaterThan(0);
  }, 30000);

  it("turns Sell ore on when it's off, and says so", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x, ring.y);
    sim.setOre(sim.ship, 100);
    sim.setCargoTweak(sim.ship, "sellOre", "off");
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 60, () => sim.oreIn(sim.ship) === 0)).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "tweak" && input.detail === "Sell ore on")).toBe(true);
  }, 30000);

  it("leaves a ring that takes nothing, and with no other station is stuck, saying why", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x, ring.y);
    sim.setOre(sim.ship, 100);
    const bot = new Bot({ plan: null });
    // A station with no room for any ore.
    sim.storageFree = () => 0;
    expect(playUntil(sim, bot, REFUSE_SECONDS + 60, () => bot.end !== null)).toBe(true);
    expect(bot.end).toBe("stuck");
    expect(bot.log.end?.reason).toBe("stuck: no station takes my ore");
  }, 30000);

  it("out of ammo, goes on from a ring with no rounds, and stops with the reason when none has any", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x, ring.y);
    sim.ship.credits = 100;
    sim.devDrainAmmo(sim.ship, 0);
    expect(sim.outOfAmmo(sim.ship)).toBe(true);
    for (const base of sim.bases) for (const id of sim.consumedBy(sim.ship)) base.stock.delete(id);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 120, () => bot.end !== null)).toBe(true);
    expect(bot.log.events.some((event) => event.text.startsWith("heading home: out of ammo"))).toBe(true);
    expect(bot.log.events.some((event) => event.text.includes("has no rounds"))).toBe(true);
    expect(bot.log.end?.reason).toBe("stuck: out of ammo, and no station has rounds");
    expect(bot.log.events.some((event) => event.text.includes("nothing earned for"))).toBe(false);
    // An empty gun is never fired at anything.
    expect(bot.log.inputs.some((input) => input.kind === "fire")).toBe(false);
  }, 30000);

  it("out of ammo, is rearmed in a ring that has rounds", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x, ring.y);
    sim.ship.credits = 100;
    sim.devDrainAmmo(sim.ship, 0);
    for (const id of sim.consumedBy(sim.ship)) sim.bases[0].stock.set(id, 10);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 60, () => !sim.outOfAmmo(sim.ship))).toBe(true);
    expect(bot.end).toBeNull();
  }, 30000);

  it("goes to the dock to shop, and answers the prompt on Ask", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x + 500, 200);
    sim.ship.credits = 1000;
    sim.devHandDock = true;
    expect(sim.dockingMode()).toBe("ask");
    const plan: Plan = { name: "A part", steps: [{ label: "bay", parts: ["bay"] }] };
    const bot = new Bot({ plan });
    expect(playUntil(sim, bot, 240, () => sim.isDocked())).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "dock" && input.detail === "beamed in")).toBe(true);
    expect(playUntil(sim, bot, 600, () => bot.end === "goal")).toBe(true);
  }, 60000);
});

describe("the player role", () => {
  it("the player's words match the bot's code, and none of them runs out of view", () => {
    expect(Object.keys(Bot.MIND.triggers).sort()).toEqual(Object.keys(PLAYER_TRIGGERS).sort());
    expect(Object.keys(Bot.MIND.actions).sort()).toEqual(Object.keys(PLAYER_ACTIONS).sort());
    for (const [id, word] of Object.entries(PLAYER_ACTIONS)) expect(word.inViewOnly && !Bot.MIND.actions[id].far, id).toBe(true);
  });
});

describe("wanting a shop", () => {
  it("stays out with the money in hand while no dock is open to it, and goes once one is", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x + 900, 300);
    sim.ship.credits = 1000;
    const open = sim.dockOpenTo.bind(sim);
    sim.dockOpenTo = () => false;
    const bot = new Bot({ plan: { name: "A part", steps: [{ label: "bay", parts: ["bay"] }] } });
    play(sim, bot, 2);
    expect(bot.mind.job?.action).not.toBe("goToDock");
    sim.dockOpenTo = open;
    play(sim, bot, 2);
    expect(bot.mind.job?.action).toBe("goToDock");
  });
});

describe("shopping on the dice", () => {
  it("out in space with credits: flies to a dock, rolls there, buys it and fits it", () => {
    const sim = world({ stationInterior: true, stationIntake: true, stationUnlocks: false });
    sim.ship.credits = 3000;
    expect(sim.isDocked()).toBe(false);
    const bot = new Bot({ plan: null, dice: 3 });
    playUntil(sim, bot, 900, () => bot.log.purchases.length > 0);
    const [purchase] = bot.log.purchases;
    expect(purchase, bot.log.events.map((event) => event.text).join(", ")).toMatchObject({ fitted: true });
    expect(sim.ship.parts.has(purchase.part)).toBe(true);
    const at = (start: string) => bot.log.events.findIndex((event) => event.text.startsWith(start));
    expect(at("wants ")).toBeGreaterThan(-1);
    expect(at("bought ")).toBeGreaterThan(at("wants "));
    expect(sim.ship.credits).toBeGreaterThanOrEqual(UPKEEP);
  }, 60000);
});

describe("sweeping", () => {
  /** The ship at rest in the field, the rocks out, the station too far to matter. */
  function cleared(): Sim {
    const sim = world();
    sim.rocks.length = 0;
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    Object.assign(sim.ship, { x: field.poi.x - field.radius * 0.4, y: field.poi.y, vx: 0, vy: 0, spin: 0, angle: 0 });
    sim.ship.px = sim.ship.x;
    sim.ship.py = sim.ship.y;
    return sim;
  }
  function rockAt(sim: Sim, tier: number, dx: number, dy: number, hp = 4000): Rock {
    const rock = sim.makeRock(tier, sim.ship.x + dx, sim.ship.y + dy, 0, 0);
    rock.hp = hp;
    sim.rocks.push(rock);
    return rock;
  }

  it("shoots the rock in reach and its pieces before it fetches a lone ore, then scoops", () => {
    const sim = cleared();
    const rock = rockAt(sim, 1, 250, 0, 8);
    let pieces = 0;
    sim.ores.push(oreAt(sim.ship.x - 400, sim.ship.y, sim.ship));
    const bot = new Bot({ plan: null });
    const clicked = () => bot.log.inputs.some((input) => input.detail.startsWith("through a piece of ore"));
    const near = () => sim.rocks.filter((each) => worthShooting(sim.ship, each)).length;
    const went = playUntil(sim, bot, 90, () => {
      if (!sim.rocks.includes(rock)) pieces = Math.max(pieces, near());
      return clicked();
    });
    expect(went).toBe(true);
    // The rock was broken and its pieces dealt with before the first click for ore.
    expect(sim.rocks.includes(rock)).toBe(false);
    expect(pieces).toBeGreaterThan(0);
    const loose = sim.ores.reduce((sum, ore) => sum + ore.count, 0);
    expect(near() === 0 || loose >= sim.cargoSpace(sim.ship)).toBe(true);
    const aboard = sim.ship.loose.length + sim.ship.hold.length;
    expect(playUntil(sim, bot, 120, () => sim.ship.loose.length + sim.ship.hold.length > aboard)).toBe(true);
    // What it took of its own is counted, a piece at a time.
    play(sim, bot, 2 * TICK);
    expect(bot.log.own.picked).toBeGreaterThan(0);
  }, 30000);

  it("stops shooting a rock once what lies loose would fill the bay", () => {
    const sim = cleared();
    const rock = rockAt(sim, 2, 280, 0);
    const bot = new Bot({ plan: null });
    const room = sim.cargoSpace(sim.ship);
    expect(playUntil(sim, bot, 180, () => bot.log.inputs.some((input) => input.detail.startsWith("through a piece of ore")))).toBe(true);
    expect(sim.rocks.includes(rock)).toBe(true);
    expect(sim.ores.reduce((sum, ore) => sum + ore.count, 0)).toBeGreaterThanOrEqual(room);
  }, 30000);

  it("ignores a small rock off to the side, and takes one right in front", () => {
    const sim = cleared();
    const ship = sim.ship;
    const side = sim.makeRock(0, ship.x, ship.y + 250, 0, 0);
    expect(pickTarget(ship, [side], 8)).toBeNull();
    const front = sim.makeRock(0, ship.x + 250, ship.y, 0, 0);
    expect(pickTarget(ship, [side, front], 8)).toBe(front);
    const large = sim.makeRock(2, ship.x - 700, ship.y, 0, 0);
    expect(pickTarget(ship, [side, front, large], 8)).toBe(large);
  });

  it("picks a medium rock with a nearly full bay, and a still one over one that drifts off", () => {
    const sim = cleared();
    const ship = sim.ship;
    const large = sim.makeRock(2, ship.x + 400, ship.y, 0, 0);
    const medium = sim.makeRock(1, ship.x, ship.y + 900, 0, 0);
    expect(pickTarget(ship, [large, medium], 8)).toBe(large);
    expect(pickTarget(ship, [large, medium], 2)).toBe(medium);
    const drifting = sim.makeRock(2, ship.x + 400, ship.y, 60, 0);
    const still = sim.makeRock(2, ship.x - 600, ship.y, 0, 0);
    expect(pickTarget(ship, [drifting, still], 8)).toBe(still);
  });

  it("never clicks on or behind a rock for ore, whichever side of it the ore lies", () => {
    const sim = cleared();
    const ship = sim.ship;
    const rock = sim.makeRock(2, ship.x + 400, ship.y, 0, 0);
    for (let side = 0; side < 12; side++) {
      const angle = (side / 12) * Math.PI * 2;
      for (const gap of [5, 30, 80]) {
        const ore = { x: rock.x + Math.cos(angle) * (rock.radius + gap), y: rock.y + Math.sin(angle) * (rock.radius + gap) };
        const spot = scoopSpot(ship, ore, [rock]);
        if (!spot) continue;
        // Not on it, and the line there doesn't cross it: so not behind it either.
        const length = Math.hypot(spot.x - ship.x, spot.y - ship.y) || 1;
        const along = Math.max(0, Math.min(length, ((rock.x - ship.x) * (spot.x - ship.x) + (rock.y - ship.y) * (spot.y - ship.y)) / length));
        const nearest = Math.hypot(ship.x + ((spot.x - ship.x) / length) * along - rock.x, ship.y + ((spot.y - ship.y) / length) * along - rock.y);
        expect(nearest, `side ${side}, gap ${gap}`).toBeGreaterThan(rock.radius);
      }
    }
    // Ore straight behind it has no such click.
    expect(scoopSpot(ship, { x: rock.x + 200, y: rock.y }, [rock])).toBeNull();
  });

  it("grabbing, clicks no more than once in two seconds for a rock that drifts", () => {
    const sim = cleared();
    const rock = sim.makeRock(2, sim.ship.x + 900, sim.ship.y, 0, 30);
    sim.rocks.push(rock);
    const bot = new Bot({ plan: null, style: "grab" });
    playUntil(sim, bot, 25, () => false);
    const clicks = bot.log.inputs.filter((input) => input.detail.startsWith("beside a rock"));
    expect(clicks.length).toBeGreaterThan(0);
    for (let i = 1; i < clicks.length; i++) expect(clicks[i].at - clicks[i - 1].at).toBeGreaterThanOrEqual(2 - TICK);
  });

  it("outside the field with some ore and no rock in sight, it goes on to the field and not home", () => {
    const sim = cleared();
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    Object.assign(sim.ship, { x: field.poi.x - field.radius - 900, y: field.poi.y });
    sim.ship.px = sim.ship.x;
    sim.setOre(sim.ship, 2);
    for (const style of ["sweep", "grab"] as const) {
      const bot = new Bot({ plan: null, style });
      play(sim, bot, 2);
      expect(bot.mind.job?.action, style).toBe(style === "sweep" ? "mine" : "mineGrab");
      expect(bot.log.events.some((event) => event.text.startsWith("heading home")), style).toBe(false);
      bot.release(sim);
    }
  });

  it("doesn't click the same pile twice within the seconds it gives one", () => {
    const sim = cleared();
    for (let i = 0; i < 4; i++) sim.ores.push(oreAt(sim.ship.x + 500 + i * 20, sim.ship.y + i * 15, sim.ship));
    const bot = new Bot({ plan: null });
    playUntil(sim, bot, 30, () => false);
    const clicks = bot.log.inputs.filter((input) => input.kind === "move" && input.detail.includes("ore"));
    expect(clicks.length).toBeGreaterThan(0);
    for (let i = 1; i < clicks.length; i++) expect(clicks[i].at - clicks[i - 1].at).toBeGreaterThanOrEqual(PILE_SECONDS - TICK);
    expect(sim.oreIn(sim.ship)).toBeGreaterThan(0);
  }, 30000);

  /** Ore off to one side, drifting across. */
  function driftingOre(sim: Sim, dx: number, vx: number, vy: number): Loose {
    const ore = { ...oreAt(sim.ship.x + dx, sim.ship.y, sim.ship), vx, vy };
    sim.ores.push(ore);
    return ore;
  }
  const forOre = (bot: Bot) => bot.log.inputs.filter((input) => input.kind === "move" && input.detail.includes("ore"));

  it("takes ore that drifts off with one drag, left alone while it's flown", () => {
    for (const style of ["sweep", "grab"] as const) {
      const sim = cleared();
      driftingOre(sim, 400, 12, 16);
      const bot = new Bot({ plan: null, style });
      expect(playUntil(sim, bot, 40, () => sim.oreIn(sim.ship) > 0), style).toBe(true);
      expect(forOre(bot).map((input) => input.detail.split(" at ")[0]), style).toEqual(["with a piece of drifting ore"]);
    }
  }, 30000);

  it("gives another order once something has knocked the ore off its way", () => {
    const sim = cleared();
    const ore = driftingOre(sim, 500, 0, 20);
    const bot = new Bot({ plan: null });
    playUntil(sim, bot, PILE_SECONDS + 1, () => false);
    expect(forOre(bot)).toHaveLength(1);
    ore.vy = -20;
    playUntil(sim, bot, 1, () => false);
    expect(forOre(bot)).toHaveLength(2);
  });

  it("doesn't take an order given since for one that still goes to the ore", () => {
    const sim = cleared();
    driftingOre(sim, 500, 0, 20);
    const bot = new Bot({ plan: null });
    playUntil(sim, bot, PILE_SECONDS + 1, () => false);
    expect(forOre(bot)).toHaveLength(1);
    const rock = rockAt(sim, 2, -600, 0);
    (bot as unknown as { goBeside(sim: Sim, rock: Rock): void }).goBeside(sim, rock);
    expect(sim.clickPilot.active).toBe(true);
    playUntil(sim, bot, 1, () => false);
    expect(forOre(bot)).toHaveLength(2);
  });

  it("lets ore float away that drifts off too fast, or is too far to meet in time", () => {
    for (const [dx, vx] of [[300, 60], [300, 42], [780, 30]]) {
      for (const style of ["sweep", "grab"] as const) {
        const sim = cleared();
        driftingOre(sim, dx, vx, 0);
        const bot = new Bot({ plan: null, style });
        playUntil(sim, bot, 5, () => false);
        expect(forOre(bot), `${style}, ${dx} out at ${vx}`).toHaveLength(0);
      }
    }
  });

  it("from deep in a field leaves by the clear side, and straight home when that is clear", () => {
    const sim = cleared();
    const ship = { x: 0, y: 0 };
    const field = { poi: { x: 0, y: 0 }, radius: 3000 };
    const home = { x: 8000, y: 0 };
    expect(wayOut(ship, field, [], home)).toBeNull();
    const wall = Array.from({ length: 10 }, (_, i) => sim.makeRock(2, 500 + i * 200, 0, 0, 0));
    const out = wayOut(ship, field, wall, home);
    expect(out).not.toBeNull();
    expect(Math.abs(out!)).toBeGreaterThan(0.1);
    // Outside the field there's nothing to get out of.
    expect(wayOut({ x: 4000, y: 0 }, field, wall, home)).toBeNull();
  });

  it("a full ship deep in the field is out of it before it turns for the station", () => {
    const sim = cleared();
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    const { ship, station } = sim;
    const away = Math.hypot(station.x - ship.x, station.y - ship.y);
    const ux = (station.x - ship.x) / away;
    const uy = (station.y - ship.y) / away;
    // A thick belt of rocks on the straight way home.
    for (let out = 400; out < 2400; out += 250) sim.rocks.push(sim.makeRock(2, ship.x + ux * out, ship.y + uy * out, 0, 0));
    sim.setOre(ship, 100);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 5, () => bot.log.inputs.some((input) => input.detail.includes("out of") && input.detail.includes("first")))).toBe(true);
    expect(playUntil(sim, bot, 180, () => Math.hypot(ship.x - field.poi.x, ship.y - field.poi.y) > field.radius)).toBe(true);
    expect(sim.ship.damageTaken).toBe(0);
  }, 60000);
});

describe("home on one burn", () => {
  /** A full hold far out in open space, the station going by at some speed. */
  function farOut(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
    const sim = ringed(extra);
    sim.rocks.length = 0;
    const field = sim.miningFieldAt(sim.ship.x, sim.ship.y);
    const { station, ship } = sim;
    // Off the station's side of the field, square to the way out to it.
    const out = Math.atan2(station.y - field.poi.y, station.x - field.poi.x) + 0.9;
    const far = Math.hypot(station.x - field.poi.x, station.y - field.poi.y);
    Object.assign(ship, { x: field.poi.x + Math.cos(out) * far, y: field.poi.y + Math.sin(out) * far, vx: 0, vy: 0, spin: 0 });
    ship.px = ship.x;
    ship.py = ship.y;
    sim.setOre(ship, 100);
    return sim;
  }
  const drags = (bot: Bot) => bot.log.inputs.filter((input) => input.kind === "move" && input.detail.startsWith("home") && input.detail.includes("drifting"));

  it("comes home to a station that moves across its way with one drag before it's in sight, and sells", () => {
    const sim = farOut({ orbitPeriod: 400 });
    const start = Math.hypot(sim.station.x - sim.ship.x, sim.station.y - sim.ship.y);
    expect(start).toBeGreaterThan(SIGHT * 2);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 300, () => sim.oreIn(sim.ship) === 0 && !sim.onBeam(sim.ship))).toBe(true);
    expect(drags(bot)).toHaveLength(1);
  }, 30000);

  it("still slips past a rock on the way, and then heads for home again", () => {
    const sim = farOut();
    const { ship, station } = sim;
    const away = Math.hypot(station.x - ship.x, station.y - ship.y);
    const rock = sim.makeRock(2, ship.x + ((station.x - ship.x) / away) * 1300, ship.y + ((station.y - ship.y) / away) * 1300, 0, 0);
    sim.rocks.push(rock);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 300, () => sim.oreIn(sim.ship) === 0 && !sim.onBeam(sim.ship))).toBe(true);
    expect(drags(bot).length).toBeGreaterThan(1);
    expect(sim.ship.damageTaken).toBe(0);
  }, 30000);

  it("aims where the station will be, and tells a near pass from a wide one", () => {
    const ship = (aim: { x: number; y: number }) => ({ vx: (aim.x / Math.hypot(aim.x, aim.y)) * CRUISE_SPEED, vy: (aim.y / Math.hypot(aim.x, aim.y)) * CRUISE_SPEED });
    for (const held of [0, 1500]) {
      const aim = leadOn(5000, 0, 0, 54, CRUISE_SPEED, held);
      expect(aim.y, `held ${held}`).toBeGreaterThan(500);
      expect(passes(5000, 0, 0, 54, ship(aim), held), `held ${held}`).toBeLessThan(60);
    }
    // The last stretch, where the station carries the ship, needs no lead.
    expect(leadOn(5000, 0, 0, 54, CRUISE_SPEED, 1500).y).toBeLessThan(leadOn(5000, 0, 0, 54, CRUISE_SPEED, 0).y);
    expect(passes(5000, 0, 0, 54, ship({ x: 1, y: 0 }), 0)).toBeGreaterThan(SIGHT);
    // Behind it: as far as it is.
    expect(passes(-900, 0, 0, 0, ship({ x: 1, y: 0 }), 0)).toBe(900);
  });
});

describe("the hold", () => {
  it("clears a clogged entry, which isn't a full hold", () => {
    const sim = world();
    // Some of the bay taken already: loose blocks then have nowhere to tumble clear to.
    sim.setOre(sim.ship, 5);
    let guard = 0;
    while (sim.intakeOpen(sim.ship) && guard++ < 40) sim.devScoopLoose(sim.ship, 1);
    const packed = sim.ship.hold.length;
    expect(sim.intakeOpen(sim.ship)).toBe(false);
    expect(sim.ship.loose.length).toBeGreaterThan(0);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 30, () => sim.ship.hold.length > packed)).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "place")).toBe(true);
    expect(bot.log.events.some((event) => event.text.startsWith("the entry is clogged"))).toBe(true);
    // Clogged isn't full: nothing is said about going home before the blocks have had their go.
    expect(bot.log.events.some((event) => event.text.startsWith("heading home"))).toBe(false);
  }, 30000);

  it("goes home with a hold nothing more fits in", () => {
    const sim = world();
    sim.setOre(sim.ship, 100);
    expect(sim.intakeOpen(sim.ship)).toBe(false);
    const bot = new Bot({ plan: null });
    expect(playUntil(sim, bot, 5, () => bot.log.events.some((event) => event.text.startsWith("heading home: the hold is full")))).toBe(true);
  });
});

describe("handing the ship back", () => {
  it("leaves no order, fire or turn behind", () => {
    const sim = world();
    const bot = new Bot({ plan: null, live: true });
    for (const seconds of [3, 20, 40]) {
      play(sim, bot, seconds);
      bot.release(sim);
      expect(sim.clickPilot.active).toBe(false);
      expect(sim.controls).toMatchObject({ thrust: 0, strafe: 0, turn: 0, fire: false });
    }
  }, 30000);

  it("plays on past a finished journey in the game", () => {
    const sim = world();
    const plan: Plan = { name: "Nothing", steps: [{ label: "click to move", parts: ["clickMove"] }] };
    const bot = new Bot({ plan, live: true });
    play(sim, bot, 2);
    expect(bot.end).toBeNull();
    expect(bot.log.events.filter((event) => event.text.startsWith("goal reached"))).toHaveLength(1);
    expect(bot.status().join("\n")).toContain("job:");
  });
});

describe("a racer, flown by the keys (docs/player-bot-plan.md, step 9)", () => {
  /** The home with a bare racer in it, which comes with no programs. */
  function racerWorld(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
    const sim = world({ floaterStart: false, ...extra });
    expect(sim.ship.parts.has("clickMove")).toBe(false);
    return sim;
  }

  it("calls nothing a player's own hands can't reach, and never gives a click order", () => {
    const sim = racerWorld();
    const hands = watched(sim);
    const bot = new Bot({ plan: null, log: new BotLog(), dice: 1 });
    let thrust = false;
    for (let i = 0; i < Math.round(40 / TICK); i++) {
      playTick(sim, bot, hands);
      expect(sim.clickPilot.active).toBe(false);
      if (sim.ship.controls.thrust !== 0) thrust = true;
    }
    // It flew on the keys: it set out, burning, and said where it was going.
    expect(thrust).toBe(true);
    expect(bot.log.inputs.some((input) => input.kind === "move")).toBe(true);
  }, 30000);

  it("sells its hold in the ring from the far side of the station, going round it", () => {
    const sim = racerWorld({ stationInterior: true, stationIntake: true, rockCount: 0 });
    putAt(sim, -900, 200);
    sim.setOre(sim.ship, 100);
    const bot = new Bot({ plan: null });
    const hull = sim.ship.hull;
    expect(playUntil(sim, bot, 120, () => sim.oreIn(sim.ship) === 0 && !sim.onBeam(sim.ship))).toBe(true);
    expect(sim.ship.credits).toBeGreaterThan(0);
    // Round the station, not through it.
    expect(sim.ship.hull).toBe(hull);
    expect(sim.clickPilot.active).toBe(false);
  }, 30000);

  it("mines and sells on the keys", () => {
    const sim = racerWorld({ stationInterior: true, stationIntake: true });
    const bot = new Bot({ plan: null, log: new BotLog() });
    expect(playUntil(sim, bot, 600, () => sim.ship.earned > 0)).toBe(true);
    expect(bot.end).toBeNull();
  }, 120000);

  it("J off lets go of every key, mid-flight", () => {
    const sim = racerWorld({ rockCount: 0 });
    const bot = new Bot({ plan: null, log: new BotLog() });
    sim.setOre(sim.ship, 100);
    // On its way home, burning or turning.
    let held = false;
    for (let i = 0; i < Math.round(30 / TICK) && !held; i++) {
      playTick(sim, bot);
      held = sim.ship.controls.thrust !== 0 || sim.ship.controls.turn !== 0;
    }
    expect(held).toBe(true);
    bot.release(sim);
    expect(sim.ship.controls).toMatchObject({ thrust: 0, strafe: 0, turn: 0, fire: false });
    sim.step();
    expect(sim.ship.controls).toMatchObject({ thrust: 0, strafe: 0, turn: 0 });
  }, 30000);

  it("hands the flying to the click pilot once Click to move works", () => {
    const sim = racerWorld({ rockCount: 0 });
    const bot = new Bot({ plan: null, log: new BotLog() });
    sim.setOre(sim.ship, 100);
    play(sim, bot, 3);
    expect(sim.clickPilot.active).toBe(false);
    sim.ship.programs.push("clickMove");
    refresh(sim.ship);
    expect(sim.ship.parts.has("clickMove")).toBe(true);
    let clicked = false;
    for (let i = 0; i < Math.round(20 / TICK) && !clicked; i++) {
      playTick(sim, bot);
      clicked = sim.clickPilot.active;
    }
    expect(clicked).toBe(true);
  }, 30000);
});

describe("the end of a run", () => {
  it("leaves no key, order or trigger held once it has ended", () => {
    const sim = world({ floaterStart: false, rockCount: 0 });
    // No rocks to work: it ends stuck soon, by the short limit it is given.
    const bot = new Bot({ plan: null, log: new BotLog(), stuckMinutes: 0.5 });
    sim.setOre(sim.ship, 100);
    for (let i = 0; i < Math.round(120 / TICK) && !bot.end; i++) playTick(sim, bot);
    expect(bot.end).not.toBeNull();
    expect(sim.ship.controls).toMatchObject({ thrust: 0, strafe: 0, turn: 0, fire: false });
    expect(sim.clickPilot.active).toBe(false);
  }, 30000);
});

describe("stalls (docs/bot-runs-plan.md, step 1)", () => {
  /** In the ring with empty guns, some credits, and no rounds at any station. */
  function dryInRing(): Sim {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x, ring.y);
    sim.ship.credits = 100;
    sim.devDrainAmmo(sim.ship, 0);
    for (const base of sim.bases) for (const id of sim.consumedBy(sim.ship)) base.stock.delete(id);
    return sim;
  }

  it("with no rounds anywhere, it stalls instead of ending, and goes on once rounds arrive", () => {
    const sim = dryInRing();
    const bot = new Bot({ plan: null, stalls: true });
    expect(playUntil(sim, bot, 120, () => bot.log.stalls.length > 0)).toBe(true);
    expect(bot.end).toBeNull();
    const stall = bot.log.stalls[0];
    expect(stall.why).toBe("out of ammo, and no station has rounds");
    expect(stall.doing).toContain("guns empty");
    expect(stall.until).toBeNull();
    // It waits and asks again: the same reason stays one stall.
    play(sim, bot, 180);
    expect(bot.end).toBeNull();
    expect(bot.log.stalls).toHaveLength(1);
    // Rounds come in: it's rearmed on a later try, and sells what it has, which is progress.
    for (const id of sim.consumedBy(sim.ship)) sim.bases[0].stock.set(id, 10);
    expect(playUntil(sim, bot, 240, () => !sim.outOfAmmo(sim.ship))).toBe(true);
    sim.setOre(sim.ship, 4);
    expect(playUntil(sim, bot, 300, () => stall.until !== null)).toBe(true);
    expect(stall.until! - stall.at).toBeGreaterThan(180);
    expect(bot.log.text(INFO)).toMatch(/Stalls: .*out of ammo, and no station has rounds/);
    expect(JSON.parse(bot.log.json(INFO))["stall1.why"]).toBe("out of ammo, and no station has rounds");
  }, 60000);

  it("15 minutes without progress is a stall with stalls on, and the end without them", () => {
    const on = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog(), stuckMinutes: 0.5, stalls: true });
    play(world({ rockCount: 0 }), on, 120);
    expect(on.end).toBeNull();
    expect(on.log.stalls).toHaveLength(1);
    expect(on.log.stalls[0].why).toBe("nothing bought and nothing earned for 1 game minutes");
    const off = new Bot({ plan: FLOATER_JOURNEY, log: new BotLog(), stuckMinutes: 0.5 });
    play(world({ rockCount: 0 }), off, 120);
    expect(off.end).toBe("stuck");
    expect(off.log.stalls).toHaveLength(0);
  }, 30000);

  it("with no rounds, nothing to sell and too few credits for a box anywhere, it ends broke", () => {
    const sim = ringed();
    const ring = ringOf(sim.station)!;
    putAt(sim, ring.x, ring.y);
    sim.devDrainAmmo(sim.ship, 0);
    sim.ship.credits = 0;
    const bot = new Bot({ plan: null, stalls: true });
    expect(playUntil(sim, bot, 120, () => bot.end !== null)).toBe(true);
    expect(bot.end).toBe("broke");
    expect(bot.log.end?.why).toBe("broke");
    expect(bot.log.end?.reason).toMatch(/^broke: no rounds, the cheapest box \d+ cr, nothing aboard to sell, 0 cr in hand$/);
  }, 30000);
});
