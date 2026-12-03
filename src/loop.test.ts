import { describe, expect, it } from "vitest";
import { LOOP_ACTORS, runLoop, type LoopAnswer, type LoopGood, type LoopInput, type Said } from "./loop";

// The ore and fuel loop, `docs/flow-view-plan.md` step 1, on numbers of the test's own.

const good = (id: string, holePays: number | null, holeAsks: number | null, stationPays: number | null, stationAsks: number | null): LoopGood => ({
  id,
  hole: { pays: holePays, asks: holeAsks },
  station: { pays: stationPays, asks: stationAsks },
});

/** A loop that works: 10 for an ore at the hole, 2 for a fuel, 4 ore for an ammo box. */
function works(): LoopInput {
  return {
    goods: [good("ore", 10, null, 8, 9), good("fuel", null, 2, 3, 4), good("part", 25, null, 22, 24), good("ammo", null, null, 50, 55)],
    recipes: [
      { makes: "fuel", inputs: [] },
      { makes: "part", inputs: [{ item: "ore", n: 2 }] },
      { makes: "ammo", inputs: [{ item: "part", n: 2 }] },
    ],
    ore: "ore",
    fuel: "fuel",
    ammo: "ammo",
    perOre: { fuel: 0.5, ammo: 0.05 },
    trip: { fuel: 20, down: 50, up: 100 },
  };
}

function value(said: Said): number {
  if (said.value === null) throw new Error(said.why);
  return said.value;
}

const why = (said: Said): string | null => (said.value === null ? said.why : null);

function sharesAddUp(answer: LoopAnswer): void {
  const sum = LOOP_ACTORS.reduce((total, actor) => total + value(answer.shares[actor]), 0);
  expect(sum).toBeCloseTo(value(answer.surplus), 9);
}

const goodOf = (answer: LoopAnswer, id: string) => answer.goods.find((each) => each.id === id)!;

describe("the loop", () => {
  it("that works has a surplus: the hole's pay for the ore ammo leaves, less the fuel burned", () => {
    const answer = runLoop(works());
    expect(value(answer.oreToAmmo)).toBeCloseTo(0.2, 9);
    // 0.8 ore at 10, less 2 a unit for 0.5 by the miner and 20 × 0.8/50 by the hauler.
    expect(value(answer.surplus)).toBeCloseTo(8 - 2 * (0.5 + 0.32), 9);
    expect(value(answer.minerFuelLimit)).toBeCloseTo((8 - 0.05 * 55) / 4, 9);
    sharesAddUp(answer);
  });

  it("shares add up to the surplus whatever the prices in between, and don't change it", () => {
    const before = value(runLoop(works()).surplus);
    for (const [ore, fuel, ammo] of [[1, 9, 2], [30, 0, 80], [10, 5, 5]]) {
      const input = works();
      input.goods[0].station = { pays: ore, asks: ore + 1 };
      input.goods[1].station = { pays: fuel, asks: fuel * 2 };
      input.goods[3].station = { pays: ammo, asks: ammo + 3 };
      const answer = runLoop(input);
      expect(value(answer.surplus)).toBeCloseTo(before, 9);
      sharesAddUp(answer);
    }
  });

  it("breaks with haulers too empty, and says the load that breaks even", () => {
    const empty = { ...works(), trip: { fuel: 20, down: 2, up: 100 } };
    const answer = runLoop(empty);
    expect(value(answer.surplus)).toBeLessThan(0);
    sharesAddUp(answer);
    const load = value(answer.breakEvenLoad);
    expect(load).toBeGreaterThan(2);
    expect(value(runLoop({ ...empty, trip: { ...empty.trip, down: load } }).surplus)).toBeCloseTo(0, 9);
  });

  it("counts the trips that bring the fuel back, when that takes more of them", () => {
    const thin = runLoop({ ...works(), trip: { fuel: 20, down: 50, up: 0.5 } });
    // One trip for each ore mined, for its half a fuel.
    expect(value(thin.surplus)).toBeCloseTo(8 - 2 * (0.5 + 20), 9);
    expect(why(thin.breakEvenLoad)).toMatch(/too little fuel/);
    sharesAddUp(thin);
  });

  it("says so when ammo eats the ore", () => {
    const answer = runLoop({ ...works(), perOre: { fuel: 0.5, ammo: 0.5 } });
    expect(value(answer.oreToAmmo)).toBeCloseTo(2, 9);
    expect(value(answer.surplus)).toBeLessThan(0);
    expect(why(answer.breakEvenLoad)).toMatch(/ammo eats/);
    sharesAddUp(answer);
  });

  it("marks a station paying more than the next buyer gives", () => {
    const input = works();
    input.goods[0].station = { pays: 16, asks: 16 };
    expect(value(goodOf(runLoop(input), "ore").stationMargin)).toBeLessThan(0);
    expect(value(goodOf(runLoop(works()), "ore").stationMargin)).toBeGreaterThan(0);
  });

  it("marks a part worth less than its ore at the hole", () => {
    expect(value(goodOf(runLoop(works()), "part").holeAdds)).toBeCloseTo(25 - 20, 9);
    const input = works();
    input.goods[2] = good("part", 16, null, 14, 16);
    const answer = runLoop(input);
    expect(value(goodOf(answer, "part").holeAdds)).toBeCloseTo(-4, 9);
    expect(goodOf(answer, "ore").bestUse).toEqual({ use: "hole", value: 10 });
    expect(goodOf(runLoop(works()), "ore").bestUse).toMatchObject({ use: "make", makes: "part", value: 12.5 });
  });

  it("counts a recipe's yield in the cost and the ore", () => {
    const input = works();
    input.recipes[2].yields = 4;
    const answer = runLoop(input);
    expect(value(goodOf(answer, "ammo").cost)).toBeCloseTo((2 * 24) / 4, 9);
    expect(value(answer.oreToAmmo)).toBeCloseTo(0.05, 9);
    sharesAddUp(answer);
  });
});

describe("what can't be said", () => {
  it("is null with a reason: no hole price, nothing carried, nothing measured", () => {
    const noPrice = works();
    noPrice.goods[0].hole.pays = null;
    expect(why(runLoop(noPrice).surplus)).toMatch(/no price for ore/);
    expect(why(goodOf(runLoop(noPrice), "ore").atHole)).toMatch(/no price/);

    const nothing = runLoop({ ...works(), trip: { fuel: 20, down: 0, up: 100 } });
    expect(why(nothing.surplus)).toMatch(/take nothing/);
    expect(why(nothing.shares.hauler)).toMatch(/take nothing/);
    // What doesn't hang on the haulers is still said.
    expect(value(nothing.shares.miner)).toBeGreaterThan(0);

    const unmeasured = runLoop({ ...works(), perOre: { fuel: null, ammo: null }, trip: { fuel: null, down: null, up: null } });
    expect(why(unmeasured.surplus)).toMatch(/no ore mined/);
    expect(why(unmeasured.breakEvenLoad)).toMatch(/no ore mined/);
  });

  it("is a reason for a thing nothing makes, made from nothing, or made from itself", () => {
    const answer = runLoop(works());
    expect(why(goodOf(answer, "ore").cost)).toMatch(/nothing makes/);
    expect(why(goodOf(answer, "fuel").cost)).toMatch(/from nothing/);
    const round = works();
    round.recipes[1].inputs = [{ item: "ammo", n: 1 }];
    expect(why(runLoop(round).oreToAmmo)).toMatch(/made from itself/);
  });
});
