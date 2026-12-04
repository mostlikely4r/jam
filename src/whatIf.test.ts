import { describe, expect, it } from "vitest";
import { runLoop, type LoopGood, type LoopInput, type Said } from "./loop";
import { copyLoopInput, sliderRange, whatIfText } from "./whatIf";

// The Flow page's what-if numbers, `docs/flow-view-plan.md` step 6, on numbers of the test's own.

const good = (id: string, holePays: number | null, holeAsks: number | null, stationPays: number | null, stationAsks: number | null): LoopGood => ({
  id,
  hole: { pays: holePays, asks: holeAsks },
  station: { pays: stationPays, asks: stationAsks },
});

function value(said: Said): number {
  if (said.value === null) throw new Error(said.why);
  return said.value;
}

/** A loop that loses: haulers take 2 goods down a round trip that burns 30 fuel, so they lose money. */
function loses(): LoopInput {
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
    trip: { fuel: 30, down: 2, up: 30 },
  };
}

describe("the what-if numbers", () => {
  it("are a copy deep enough that trying a number leaves the measured ones as they were", () => {
    const measured = loses();
    const tried = copyLoopInput(measured);
    expect(tried).not.toBe(measured);
    expect(tried.trip).not.toBe(measured.trip);
    expect(tried.goods[0].hole).not.toBe(measured.goods[0].hole);
    expect(tried.recipes[1].inputs[0]).not.toBe(measured.recipes[1].inputs[0]);

    tried.goods[0].hole.pays = 20;
    tried.goods[1].station.asks = 9;
    tried.recipes[1].inputs[0].n = 4;
    tried.recipes[2].yields = 3;
    tried.perOre.fuel = 2;
    tried.trip.down = 50;

    expect(measured.goods[0].hole.pays).toBe(10);
    expect(measured.goods[1].station.asks).toBe(4);
    expect(measured.recipes[1].inputs[0].n).toBe(2);
    expect(measured.recipes[2].yields).toBeUndefined();
    expect(measured.perOre.fuel).toBe(0.5);
    expect(measured.trip.down).toBe(2);
    expect(value(runLoop(measured).surplus)).toBeCloseTo(-17, 9);
    expect(value(runLoop(tried).surplus)).not.toBeCloseTo(-17, 9);
  });

  it("turn the plan's try positive: a load of 100 down, and 0.3 ore in an ammo box", () => {
    expect(value(runLoop(loses()).surplus)).toBeLessThan(0);
    const tried = copyLoopInput(loses());
    tried.trip.down = 100;
    // 0.15 ore into each of the 2 parts a box takes: 0.3 ore in an ammo box.
    tried.recipes[1].inputs[0].n = 0.15;
    const answer = runLoop(tried);
    expect(value(answer.oreToAmmo)).toBeCloseTo(0.05 * 0.3, 9);
    expect(value(answer.surplus)).toBeGreaterThan(0);
  });
});

describe("a slider's reach", () => {
  it("is from nothing to twice the number, in steps small enough to see it move", () => {
    expect(sliderRange(10)).toEqual({ max: 20, step: 1 });
    expect(sliderRange(2.4)).toEqual({ max: 4.8, step: 0.1 });
    // Below one, twice it is too fine to drag on, so the reach keeps room.
    expect(sliderRange(0.3)).toEqual({ max: 1, step: 0.01 });
    expect(sliderRange(0)).toEqual({ max: 1, step: 0.01 });
    expect(sliderRange(1000)).toEqual({ max: 2000, step: 1 });
  });
});

describe("the numbers copied out", () => {
  it("carry the prices, the recipes, the trip and the answer", () => {
    const tried = copyLoopInput(loses());
    tried.trip.down = 100;
    const text = whatIfText(tried, runLoop(tried));
    expect(text).toContain("The hole pays, for one: ore 10, part 25");
    expect(text).toContain("The hole asks, for one: fuel 2");
    expect(text).toContain("part: ore 2");
    expect(text).toContain("goods down 100");
    expect(text).toContain("surplus ");
    // The hole doesn't buy ammo, so its line there can't be said.
    expect(text).toMatch(/^\s+ammo: .*can't say \(the hole has no price for ammo\)/m);
  });

  it("say what isn't measured, and why a number can't be said", () => {
    const tried = copyLoopInput(loses());
    tried.perOre = { fuel: null, ammo: null };
    const text = whatIfText(tried, runLoop(tried));
    expect(text).toContain("Burned for each ore mined: fuel not measured, ammo boxes not measured");
    expect(text).toContain("can't say (no ore mined yet");
  });

  it("say what the numbers were measured over, so a reader knows which world they came from", () => {
    const tried = copyLoopInput(loses());
    const note = "Measured over the last 12 game minutes, as an hour's worth, fuel on";
    const text = whatIfText(tried, runLoop(tried), note);
    expect(text.split("\n")[0]).toBe("What if, from the Flow page");
    expect(text.split("\n")[1]).toBe(note);
    // Without one, the copy starts where it always did: the prices.
    const bare = whatIfText(tried, runLoop(tried));
    expect(bare.split("\n")[1]).toContain("The hole pays, for one:");
  });
});
