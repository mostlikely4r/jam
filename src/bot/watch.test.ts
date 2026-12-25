/** Watch mode (`docs/watch-mode-plan.md`, slice 1), in small worlds of its own: no drawing, no page. */
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIRST_FIELD, homeSim, type Home } from "../home";
import { FighterPilot } from "../pilot";
import { FIELD_SLEEP_DISTANCE, TICK, type Sim } from "../sim";
import { DEFAULTS, type Tuning } from "../tuning";
import type { PartId } from "../parts";
import { botDice } from "./shopping";
import { nextRoutine, ROUTINES, WatchRun, type RoutineKind } from "./watch";
import { isReport, keepRun, lastRuns, RUNS_LISTED } from "./watchRuns";

function world(extra: Partial<Tuning> & Partial<Home> = {}): Sim {
  return homeSim(1, { ...DEFAULTS, floaterStart: true, trafficRacers: 0, trafficFloaters: 0, pirates: 0, defenders: 0, chatter: false, ...extra });
}

function steps(run: WatchRun, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / TICK); i++) run.step();
}

/** Moves the clock on without flying there: what's timed is the camera, not the world. */
function later(run: WatchRun, seconds: number): void {
  (run as unknown as { errand: { since: number } }).errand.since -= seconds;
}

describe("the routine dice", () => {
  const order = (seed: number, possible: readonly RoutineKind[] = ROUTINES) => {
    const roll = botDice(seed);
    const kinds: RoutineKind[] = [];
    for (let i = 0; i < 200; i++) kinds.push(nextRoutine(possible, kinds[kinds.length - 1] ?? null, roll));
    return kinds;
  };

  it("never give the same one twice running, and reach them all", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const kinds = order(seed);
      for (let i = 1; i < kinds.length; i++) expect(kinds[i]).not.toBe(kinds[i - 1]);
      expect(new Set(kinds).size).toBe(ROUTINES.length);
    }
  });

  it("are the same for a seed, and differ between seeds", () => {
    expect(order(7)).toEqual(order(7));
    expect(order(7)).not.toEqual(order(8));
  });

  it("give only what's possible, and the same again when there is nothing else", () => {
    expect(new Set(order(3, ["mine", "grab"]))).toEqual(new Set(["mine", "grab"]));
    expect(nextRoutine(["mine"], "mine", () => 0.5)).toBe("mine");
  });
});

describe("a run", () => {
  it("begins on the bot and moves on by itself, but not while it's held", () => {
    const run = new WatchRun(world(), 1);
    expect(run.routine).toBe("mine");
    expect(run.follow).toBeNull();
    run.held = true;
    later(run, 3600);
    steps(run, 0.1);
    expect(run.routine).toBe("mine");
    run.held = false;
    steps(run, 0.1);
    expect(run.routine).not.toBe("mine");
  });

  it("follows a miner from its rock until its ore is off, then moves on", () => {
    const sim = world({ trafficRacers: 1 });
    const run = new WatchRun(sim, 1);
    const pilot = sim.traffic[0];
    pilot.task = "shooting";
    (run as unknown as { show(kind: RoutineKind): void }).show("miner");
    expect(run.follow).toBe(pilot.ship);
    let aboard = 1;
    sim.oreIn = () => aboard;
    steps(run, 0.1);
    aboard = 0;
    steps(run, 4);
    expect(run.follow).toBe(pilot.ship);
    steps(run, 5);
    expect(run.routine).not.toBe("miner");
  });

  it("leaves a lost ship to the camera, and goes on once it says so", () => {
    const sim = world({ trafficRacers: 1 });
    const run = new WatchRun(sim, 1);
    sim.traffic[0].task = "shooting";
    (run as unknown as { show(kind: RoutineKind): void }).show("miner");
    const { ship } = sim.traffic[0];
    sim.traffic = [];
    run.held = true;
    later(run, 3600);
    steps(run, 0.1);
    expect(run.follow).toBe(ship);
    run.lost();
    expect(run.follow).toBeNull();
    expect(run.held).toBe(false);
  });

  it("goes back to the bot when asked", () => {
    const sim = world({ trafficRacers: 1 });
    const run = new WatchRun(sim, 1);
    sim.traffic[0].task = "shooting";
    (run as unknown as { show(kind: RoutineKind): void }).show("miner");
    run.toBot();
    expect(run.follow).toBeNull();
    expect(run.routine).toBe("mine");
  });
});

describe("moments", () => {
  it("come out of the bot's log, once each, with their times", () => {
    const run = new WatchRun(world(), 1);
    steps(run, 1);
    const { log, sim } = run;
    log.trips.push({ credits: 41.6, seconds: 60, inputs: 1, freed: 1, picked: 1, rounds: 1, hullLost: 0, aiming: 0, travel: 0, ended: "sold", full: false });
    log.purchases.push({ part: "bay" as PartId, replaced: [], price: 120, odds: null, trip: 1, at: sim.now, fitted: true });
    log.broke(sim.now, "gun");
    log.stall(sim.now, "mine, in First", "nowhere to go");
    log.snag(sim.now, "gun", "no room", "useDock, docked at Home");
    steps(run, 1);
    const kinds = run.moments.map((moment) => moment.kind);
    expect(kinds).toEqual(["sale", "purchase", "break", "stall"]);
    expect(run.moments[0]).toEqual({ at: 1, kind: "sale", text: "The bot sold its ore for 42 credits" });
    const report = run.report();
    expect(report.stalls).toEqual([{ at: 1, seconds: null, doing: "mine, in First", why: "nowhere to go" }]);
    expect(report.purchases).toHaveLength(1);
    expect(report.snags).toEqual([{ at: 1, what: "gun", why: "no room", doing: "useDock, docked at Home" }]);
    expect(report.end).toBeNull();
    expect(isReport(JSON.parse(JSON.stringify(report)))).toBe(true);
  });

  it("count a hold paid for in parts as one sale, and the next hold as another", () => {
    const run = new WatchRun(world(), 1);
    const trip = { credits: 80, seconds: 60, inputs: 1, freed: 1, picked: 1, rounds: 1, hullLost: 0, aiming: 0, travel: 0, ended: "sold", full: false };
    run.log.trips.push(trip);
    steps(run, 2);
    run.log.trips.push({ ...trip, credits: 16 });
    steps(run, 21);
    run.log.trips.push(trip);
    steps(run, 0.1);
    expect(run.moments.filter((moment) => moment.kind === "sale").map((moment) => moment.text)).toEqual(["The bot sold its ore for 96 credits", "The bot sold its ore for 80 credits"]);
  });

  it("name the wreck, the bot's or another's, once however long the frame", () => {
    const sim = world({ trafficRacers: 1, askHull: false });
    const run = new WatchRun(sim, 1);
    steps(run, 0.1);
    const { ship } = sim.traffic[0];
    ship.wrecks++;
    sim.events.push({ type: "wreck", x: ship.x, y: ship.y, player: false });
    sim.events.push({ type: "wreck", x: 0, y: 0, player: true });
    steps(run, 0.5);
    expect(run.moments.map((moment) => moment.text)).toEqual(["A miner blew up", "The bot's ship blew up"]);
    expect(run.report().wrecks).toBe(1);
    expect(run.takeEvents().filter((event) => event.type === "wreck")).toHaveLength(2);
    expect(run.takeEvents()).toHaveLength(0);
  });

  it("say who went for whom, once a fight", () => {
    const sim = world({ pirates: 1, trafficRacers: 1, fighterRecords: false });
    const run = new WatchRun(sim, 1);
    const pirate = sim.fighters.find((pilot) => pilot.ship.faction === "pirate")!;
    Object.defineProperty(pirate, "quarry", { get: () => sim.traffic[0]?.ship ?? null });
    expect(pirate).toBeInstanceOf(FighterPilot);
    steps(run, 3);
    expect(run.moments.filter((moment) => moment.kind === "fight").map((moment) => moment.text)).toEqual(["A pirate went for a miner"]);
  });
});

describe("moments for the clips", () => {
  it("are the ones the camera was there for", () => {
    const sim = world({ trafficRacers: 1 });
    const run = new WatchRun(sim, 1);
    steps(run, 0.1);
    run.log.broke(sim.now, "gun");
    steps(run, 0.1);
    expect(run.takeSeen().map((moment) => moment.kind)).toEqual(["break"]);
    // On a miner far off, the bot's own troubles are out of the picture.
    sim.traffic[0].task = "shooting";
    (run as unknown as { show(kind: RoutineKind): void }).show("miner");
    run.view = { x: sim.ship.x + 50000, y: sim.ship.y, reach: 1000 };
    run.log.broke(sim.now, "gun");
    sim.traffic[0].ship.wrecks++;
    sim.events.push({ type: "wreck", x: 0, y: 0, player: false });
    steps(run, 0.1);
    expect(run.takeSeen().map((moment) => moment.kind)).toEqual(["wreck"]);
    expect(run.moments).toHaveLength(3);
    // Unless it's in the picture as well.
    run.view = { x: sim.ship.x, y: sim.ship.y, reach: 1000 };
    run.log.broke(sim.now, "gun");
    steps(run, 0.1);
    expect(run.takeSeen()).toHaveLength(1);
    expect(run.takeSeen()).toHaveLength(0);
  });
});

describe("the world while the camera is elsewhere", () => {
  const away = { x: FIELD_SLEEP_DISTANCE * 50, y: 0, reach: 1000 };

  it("keeps the bot's field awake, where a camera on its own lets it sleep", () => {
    const sim = world();
    const asleep = () => sim.sleeping.has(FIRST_FIELD);
    sim.setView(away, true);
    for (let i = 0; i < 5; i++) sim.step();
    expect(asleep()).toBe(false);
    sim.setView(away);
    for (let i = 0; i < 5; i++) sim.step();
    expect(asleep()).toBe(true);
  });

  it("forgets that with a new game", () => {
    const sim = world();
    sim.setView(away, true);
    sim.reset(2);
    sim.setView(away);
    for (let i = 0; i < 5; i++) sim.step();
    expect(sim.sleeping.has(FIRST_FIELD)).toBe(true);
  });
});

describe("runs kept", () => {
  it("are listed newest first, at most ten, past one that can't be read", async () => {
    const dir = await mkdtemp(join(tmpdir(), "watch-test-"));
    try {
      const report = new WatchRun(world(), 5).report();
      const at = (second: number) => new Date(2026, 11, 25, 12, 0, second);
      for (let i = 0; i < 12; i++) await keepRun(dir, { ...report, seconds: i }, { hash: "abc1234", date: "" }, at(i));
      // A second in the same second is kept beside the first, never over it.
      await keepRun(dir, { ...report, seconds: 99 }, null, at(11));
      await writeFile(join(dir, "2026-12-25 23-00-00.json"), "{");
      await writeFile(join(dir, "notes.json"), "{}");
      expect(await readdir(dir)).toHaveLength(15);
      const runs = await lastRuns(dir);
      expect(runs).toHaveLength(RUNS_LISTED);
      expect(runs.slice(0, 3).map((run) => run.seconds)).toEqual([99, 11, 10]);
      expect(runs[1].commit).toBe("abc1234");
      expect(await lastRuns(join(dir, "none"))).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("must look like a run", () => {
    expect(isReport(null)).toBe(false);
    expect(isReport({ seed: 1 })).toBe(false);
    expect(isReport("run")).toBe(false);
  });
});
