import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { copyHull, HULL_INFO, HULL_MOUNTS, type Mount, refresh, removeHull, shipFileNow, useShipFile } from "./fitting";
import type { PartId, ShipModel, ThrusterRole } from "./parts";
import { TICK, type Sim } from "./sim";
import { DEFAULTS } from "./tuning";
import { Drive, turnSeconds } from "./drive";
import { FacePilot } from "./pilot";
import { breathe } from "./testing";

// The drive, `docs/drive-plan.md` step 1: every pilot flies by the thrusters fitted to its hull.
// Each test draws its own hull, so nothing here reads what the shipped hulls hold.

const shipped = shipFileNow();
afterEach(() => {
  removeHull(HULL);
  useShipFile(shipped);
});
afterEach(breathe);

const HULL = "driveTestHull" as ShipModel;

interface Thrusters {
  mains?: number;
  reverse?: boolean;
  strafe?: boolean;
  /** How far forward the turn thrusters sit, in ship radii: their lever, so how hard they turn. */
  turnLever?: number;
  /** How many times heavier than the hull it's copied from: a lane hauler is a slow, heavy ship. */
  heavier?: number;
}

/**
 * A hull of its own, with only the thrusters asked for. Its mounts take nothing in the shops: the
 * parts are put on directly, as a yard would.
 */
function drawHull(sim: Sim, { mains = 1, reverse = false, strafe = false, turnLever = 0.7, heavier = 1 }: Thrusters): void {
  copyHull(sim.ship.model, HULL);
  HULL_INFO[HULL].weight = (HULL_INFO[HULL].weight ?? sim.tuning.weight) * heavier;
  const mount = (id: string, role: ThrusterRole, x: number, y: number, angle: number): Mount =>
    ({ id, name: id, role, types: [], x, y, angle, scale: 1 }) as unknown as Mount;
  // The copy keeps its other mounts (a computer to run the click programs on); its thrusters are ours.
  const mounts: Mount[] = HULL_MOUNTS[HULL].filter((each) => !each.role);
  for (let i = 0; i < mains; i++) mounts.push(mount(`main${i}`, "thrusterMain", -1, (i - (mains - 1) / 2) * 0.3, 180));
  if (reverse) mounts.push(mount("reverse", "thrusterReverse", 1, 0, 0));
  if (strafe) {
    mounts.push(mount("strafeRight", "thrusterStrafeRight", 0, -0.5, 270));
    mounts.push(mount("strafeLeft", "thrusterStrafeLeft", 0, 0.5, 90));
  }
  // Flame to the left pushes the nose right, and the other way round.
  mounts.push(mount("turnRight", "thrusterRotateRight", turnLever, 0, 270));
  mounts.push(mount("turnLeft", "thrusterRotateLeft", turnLever, 0, 90));
  HULL_MOUNTS[HULL] = mounts;
  const { ship } = sim;
  ship.model = HULL;
  ship.fit = {};
  ship.programs = [];
  ship.software.clear();
  const put = (id: string, part: string) => ((ship.fit as Record<string, { part: PartId; wear: number }>)[id] = { part: part as PartId, wear: 0 });
  for (let i = 0; i < mains; i++) put(`main${i}`, "racerMain");
  if (reverse) put("reverse", "reverse");
  if (strafe) {
    put("strafeRight", "strafe");
    put("strafeLeft", "strafe");
  }
  put("turnRight", "turnThrusters");
  put("turnLeft", "turnThrusters");
  refresh(ship);
  sim.devSet(ship, "clickMove" as PartId, true);
  sim.devSet(ship, "clickTurn" as PartId, true);
}

/** A pilot that only flies to a still spot and stops there, as traffic and haulers fly between stops. */
class Flier extends FacePilot {
  go(sim: Sim, to: { x: number; y: number }): void {
    Object.assign(this.ship.controls, { thrust: 0, strafe: 0, turn: 0, stabilize: false });
    this.flyTo(sim, { x: to.x, y: to.y, px: to.x, py: to.y }, 0, 0, null);
  }
}

/** The player alone in open space, nothing about, nothing carrying it. */
function open(): Sim {
  const sim = homeSim(1, {
    ...DEFAULTS,
    testDrones: 0,
    trafficRacers: 0,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
    floaterStart: false,
    chatter: false,
    fuel: false,
    rockCount: 0,
    rockInflow: 0,
  });
  return sim;
}

function park(sim: Sim, x: number, y: number, angle = 0): void {
  const { ship } = sim;
  ship.x = ship.px = x;
  ship.y = ship.py = y;
  ship.vx = ship.vy = 0;
  ship.angle = angle;
  ship.spin = 0;
  sim.step();
}

/** How a move was flown: shares of the moving ticks, thruster flips, and whether it ended. */
function flyOrder(sim: Sim, seconds: number) {
  const { ship } = sim;
  let moving = 0;
  let main = 0;
  let reverse = 0;
  let tailFirst = 0;
  let flips = 0;
  let before = new Set<string>();
  let ticks = 0;
  for (; ticks < Math.round(seconds / TICK) && sim.clickPilot.active; ticks++) {
    sim.step();
    sim.events.length = 0;
    const firing = new Set<string>(ship.firing.keys());
    for (const id of firing) if (!before.has(id)) flips++;
    for (const id of before) if (!firing.has(id)) flips++;
    before = firing;
    if (Math.hypot(ship.vx, ship.vy) < 1) continue;
    moving++;
    if (firing.has("thrusterMain")) main++;
    if (firing.has("thrusterReverse")) reverse++;
    if (ship.vx * Math.cos(ship.angle) + ship.vy * Math.sin(ship.angle) < 0) tailFirst++;
  }
  return { ended: !sim.clickPilot.active, seconds: ticks * TICK, main: main / moving, reverse: reverse / moving, tailFirst: tailFirst / moving, flipsPerSecond: flips / (ticks * TICK) };
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

describe("the drive", () => {
  it("a hull with four mains and one reverse flies a long trip nose first and brakes on its mains", () => {
    const sim = open();
    drawHull(sim, { mains: 4, reverse: true, strafe: true, turnLever: 1.225, heavier: 30 });
    park(sim, 40000, 40000, 0);
    const { ship } = sim;
    // A heavy hull cruises slowly by its own thrust (Q-135); this is about the shape of the trip,
    // not its speed, so it gets the room to cruise at about what traffic does.
    sim.tuning.cruiseRoom = 300 ** 2 / (2 * sim.tuning.thrust * sim.shipResponse(ship));
    const pilot = new Flier(ship);
    const to = { x: 52000, y: 40000 };
    let moving = 0;
    let main = 0;
    let reverse = 0;
    let tailFirst = 0;
    let flips = 0;
    let before = new Set<string>();
    let ticks = 0;
    for (; ticks < Math.round(240 / TICK); ticks++) {
      pilot.go(sim, to);
      sim.step();
      sim.events.length = 0;
      const firing = new Set<string>(ship.firing.keys());
      for (const id of firing) if (!before.has(id)) flips++;
      for (const id of before) if (!firing.has(id)) flips++;
      before = firing;
      const speed = Math.hypot(ship.vx, ship.vy);
      // Arrived: at the spot and slow, where a hauler would be taken into its dock.
      if (speed < 5 && Math.hypot(ship.x - to.x, ship.y - to.y) < 20) break;
      if (speed < 1) continue;
      moving++;
      if (firing.has("thrusterMain")) main++;
      if (firing.has("thrusterReverse")) reverse++;
      if (ship.vx * Math.cos(ship.angle) + ship.vy * Math.sin(ship.angle) < 0) tailFirst++;
    }
    // It gets there and stops, nose first most of the way, braking on its mains after one flip.
    expect(Math.hypot(ship.x - to.x, ship.y - to.y)).toBeLessThan(20);
    expect(main).toBeGreaterThan(reverse * 3);
    expect(tailFirst / moving).toBeLessThan(1 / 3);
    // A quiet burn, a coast and a brake: no flicker of thrusters the whole way.
    expect(flips / (ticks * TICK)).toBeLessThan(1);
  });

  it("the trip profile flips onto strong mains for a long stop, and takes a short one on the reverse", () => {
    const sim = open();
    drawHull(sim, { mains: 4, reverse: true, turnLever: 1.225, heavier: 30 });
    const drive = new Drive(sim.ship);
    expect(drive.brakeWay(sim, 2)).toBe("thrusterReverse");
    expect(drive.brakeWay(sim, 300)).toBe("thrusterMain");
    // Whichever way it brakes, the two sums stay each other's inverse.
    for (const speed of [0, 5, 50, 120, 300]) expect(drive.stoppingSpeed(sim, drive.stoppingDistance(sim, speed))).toBeCloseTo(speed, 6);
  });

  it("a strong reverse still takes a short hop backwards without turning round", () => {
    const sim = open();
    drawHull(sim, { mains: 1, reverse: true });
    park(sim, 40000, 40000, 0);
    let nose = 0;
    let angle = sim.ship.angle;
    expect(sim.orderMove(39940, 40000)).toBe(true);
    for (let i = 0; i < Math.round(20 / TICK) && sim.clickPilot.active; i++) {
      sim.step();
      nose += Math.abs(Math.atan2(Math.sin(sim.ship.angle - angle), Math.cos(sim.ship.angle - angle)));
      angle = sim.ship.angle;
    }
    expect(sim.clickPilot.active).toBe(false);
    expect(nose).toBeLessThan(1);
    expect(Math.hypot(sim.ship.x - 39940, sim.ship.y - 40000)).toBeLessThan(10);
  });

  it("predicts the turn of a hull whose turn thrusters push 1.75 times one, within 10%", () => {
    const sim = open();
    drawHull(sim, { mains: 4, reverse: true, turnLever: 1.225 });
    park(sim, 40000, 40000, 0);
    const drive = new Drive(sim.ship);
    const spin = drive.numbers(sim).spin;
    // The turn thrusters' real push: 1.75 times what one at the tuned lever gives.
    expect(spin).toBeCloseTo(((sim.tuning.rotationThrust * Math.PI) / 180) * sim.shipResponse(sim.ship) * 1.75, 6);
    const target = Math.PI - 0.01;
    const predicted = turnSeconds(spin, target);
    sim.clickPilot.face(sim, target);
    let flown = -1;
    for (let i = 0; i < Math.round(30 / TICK); i++) {
      sim.step();
      if (Math.abs(Math.atan2(Math.sin(target - sim.ship.angle), Math.cos(target - sim.ship.angle))) < 0.12) {
        flown = (i + 1) * TICK;
        break;
      }
    }
    expect(flown).toBeGreaterThan(0);
    expect(Math.abs(flown - predicted) / predicted).toBeLessThan(0.1);
  });

  it("with the work owning the nose, a change is made around it instead of turning", () => {
    const sim = open();
    drawHull(sim, { mains: 1, reverse: true, strafe: true });
    park(sim, 40000, 40000, 0);
    const { ship } = sim;
    const drive = new Drive(ship);
    // A change of velocity straight astern, with a gun's aim holding the nose at 0.
    for (let i = 0; i < Math.round(2 / TICK); i++) {
      drive.steer(sim, -400, 0, 1, 0);
      sim.step();
    }
    expect(Math.abs(wrap(ship.angle))).toBeLessThan(0.1);
    expect(ship.vx).toBeLessThan(-50);
  });

  it("with no work for the nose, the drive turns it round to burn its mains", () => {
    const sim = open();
    drawHull(sim, { mains: 1, strafe: true });
    park(sim, 40000, 40000, 0);
    const { ship } = sim;
    const drive = new Drive(ship);
    for (let i = 0; i < Math.round(2 / TICK); i++) {
      drive.steer(sim, -400, 0, 1, null);
      sim.step();
    }
    // Turned round onto its mains, which push the way the change needs.
    expect(Math.abs(wrap(ship.angle - Math.PI))).toBeLessThan(0.6);
    expect(ship.vx).toBeLessThan(-50);
  });

  it("with nothing but a main and two turn thrusters, a trip is turn-then-burn and still arrives", () => {
    const sim = open();
    drawHull(sim, { mains: 1 });
    park(sim, 40000, 40000, Math.PI / 2);
    expect(sim.orderMove(41500, 40000)).toBe(true);
    const flight = flyOrder(sim, 120);
    expect(flight.ended).toBe(true);
    expect(Math.hypot(sim.ship.x - 41500, sim.ship.y - 40000)).toBeLessThan(10);
    expect(flight.reverse).toBe(0);
  });
});
