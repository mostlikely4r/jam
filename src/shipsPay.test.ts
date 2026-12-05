import { afterEach, describe, expect, it } from "vitest";
import { homeSim } from "./home";
import { PARTS, type PartId } from "./parts";
import { IN_DEBT, PLAIN_ORE, type Sim, TICK } from "./sim";
import { DEFAULTS } from "./tuning";
import { breathe, breatheNow } from "./testing";

afterEach(breathe);

/**
 * `docs/starter-system-plan.md`, slice 2: a station that won't buy says so and keeps your ore aboard
 * (step 5), and a ship below zero still gets the dock's services but nothing from the shop (step 8).
 * The home system alone, with nothing moving but the player.
 */
const QUIET = {
  ...DEFAULTS,
  floaterStart: false,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  chatter: false,
  stationUnlocks: false,
};

const FUEL = "fuel" as PartId;

function world(tuning: Partial<typeof QUIET> = {}): Sim {
  return homeSim(1, { ...QUIET, ...tuning });
}

async function run(sim: Sim, seconds: number): Promise<{ type: string; text?: string }[]> {
  const seen: { type: string; text?: string }[] = [];
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    sim.step();
    seen.push(...sim.events);
    sim.events.length = 0;
    await breatheNow(i);
  }
  return seen;
}

/** The player's home station: the one it docks at. */
function station(sim: Sim) {
  return sim.bases.find((base) => !sim.isHole(base))!;
}

describe("a station that won't buy ore", () => {
  it("says why: no room, or no credits", () => {
    const sim = world();
    const base = station(sim);
    base.account.credits = 1e6;
    expect(sim.oreRefusal(base)).toBeNull();
    base.account.credits = 0;
    expect(sim.oreRefusal(base)).toBe("no credits");
    expect(sim.stationTip(base).text).toContain("Not buying ore: no credits");
    base.account.credits = 1e6;
    base.ore.set(PLAIN_ORE, (base.ore.get(PLAIN_ORE) ?? 0) + Math.ceil(sim.storageFree(base)) + 1);
    expect(sim.oreRefusal(base)).toBe("no room");
    expect(sim.stationTip(base).text).toContain("Not buying ore: no room");
  });

  it("keeps the player's ore aboard, and says so once a docking", async () => {
    const sim = world();
    const base = station(sim);
    base.account.credits = 0;
    sim.setOre(sim.ship, 5);
    expect(sim.devDock(base.id)).not.toBeNull();
    const seen = await run(sim, 10);
    expect(sim.oreIn(sim.ship)).toBe(5);
    const notes = seen.filter((event) => event.type === "bayNote" && event.text?.startsWith("Not buying ore"));
    expect(notes).toHaveLength(1);
    expect(notes[0].text).toBe("Not buying ore: no credits");
    // Once it can pay, the same docking sells.
    base.account.credits = 1e6;
    await run(sim, 10);
    expect(sim.oreIn(sim.ship)).toBe(0);
  });
});

describe("a ship in debt", () => {
  it("still refuels, into deeper debt", async () => {
    const sim = world({ fuel: true });
    const base = station(sim);
    sim.devDock(base.id);
    sim.ship.credits = -100;
    sim.ship.fuel = 0;
    for (const id of Object.keys(sim.ship.tankFuel)) sim.ship.tankFuel[id] = 0;
    await run(sim, 5);
    expect(sim.ship.fuel).toBeGreaterThan(0);
    expect(sim.ship.credits).toBeLessThan(-100);
    expect(sim.market(base).held(FUEL)).toBeGreaterThanOrEqual(0);
  });

  it("can't buy a module: the shop says why", async () => {
    const sim = world();
    const base = station(sim);
    sim.devDock(base.id);
    await run(sim, 1);
    sim.ship.credits = -1;
    expect(sim.shopRefusal(sim.ship, 0)).toBe(IN_DEBT);
    // Anything this shop sells that fits the ship, whatever the shipped world makes it.
    const part = PARTS.map((each) => each.id).find((id) => sim.canBuy(sim.ship, id) && sim.unlocked(id, base) && sim.partPrice(id, base) > 0);
    expect(part).toBeDefined();
    expect(sim.buyPart(sim.ship, part!)).toBe(false);
    expect(sim.buyRefused).toBe(IN_DEBT);
    // Out of debt with the money, it buys.
    sim.ship.credits = 1e6;
    expect(sim.shopRefusal(sim.ship, sim.partPrice(part!, base))).toBeNull();
  });

  it("is summed by role for the Flow view", () => {
    const sim = world();
    sim.ship.credits = -250;
    const player = sim.debtByRole().find((row) => row.role === "player")!;
    expect(player).toEqual({ role: "player", ships: 1, inDebt: 1, debt: 250 });
  });
});
