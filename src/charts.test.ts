import { describe, expect, it } from "vitest";
import { chartOffers, chartPrice, treeSum, type ChartStep } from "./charts";
import { applyTo, layoutFor, stationsFor } from "./designer/link";
import { chartBubbleOf, makeChild, orbitSum, seedWorld, walk, type NodeKind, type World, type WorldNode } from "./designer/world";
import { homeSim } from "./home";
import type { PartId } from "./parts";
import type { Base, Sim } from "./sim";
import { DEFAULTS } from "./tuning";

/**
 * Charts sold at stations (`docs/uncharted-plan.md`, step 2): what a station knows (its family and
 * its bubble), and prices by the sum of orbits, squared. On a small world the test builds, all of
 * it standing still so the bubble's reach is the same at any time:
 *
 *     Sun (star)
 *       Big (planet), 1,000,000 out
 *         Small (moon), 100,000 out
 *           Port (station), 5,000 out       <- the player docks here; bubble 10,000
 *           Near (field), 8,000 out         <- 3,000 from Port: inside
 *         Ring (field), 50,000 out          <- 55,000 from Port: outside
 *           Yard (station), 1,000 out       <- bubble 100,000: Big's orbit / 10, the field is no body
 *           Hidden (field), 6,000 out       <- 1,000 from Port, but not sold on charts
 *       Belt (field), 2,000,000 out
 *         Lone (station), 500 out           <- its nearest body is the star: bubble 200,050
 */
const QUIET = {
  ...DEFAULTS,
  trafficRacers: 0,
  trafficFloaters: 0,
  pirates: 0,
  defenders: 0,
  testDrones: 0,
  haulers: false,
  chatter: false,
  stationUnlocks: false,
  chartPrice: 5,
  chartPriceAt: 43900,
};

function child(world: World, parent: WorldNode, kind: NodeKind, name: string, orbitRadius: number, extra: Partial<WorldNode> = {}): WorldNode {
  const node = { ...makeChild(world, parent, kind), name, orbitRadius, orbitPeriod: 0, orbitPhase: 0, spinPeriod: 0, ...extra };
  parent.children.push(node);
  return node;
}

function testWorld() {
  const sun: WorldNode = { ...seedWorld().root, id: "sun", name: "Sun", kind: "star", orbitRadius: 0, orbitPeriod: 0, children: [] };
  const world: World = { version: 1, root: sun, lanes: [] };
  const big = child(world, sun, "planet", "Big", 1000000, { pull: 0, pullAccel: 0, atmosphere: 0 });
  const small = child(world, big, "moon", "Small", 100000, { pull: 0, pullAccel: 0, atmosphere: 0 });
  const port = child(world, small, "station", "Port", 5000);
  const near = child(world, small, "field", "Near", 8000, { rocks: 0, rockInflow: 0 });
  const hidden = child(world, small, "field", "Hidden", 6000, { rocks: 0, rockInflow: 0, chartSold: false });
  const ring = child(world, big, "field", "Ring", 50000, { rocks: 0, rockInflow: 0 });
  const yard = child(world, ring, "station", "Yard", 1000);
  const belt = child(world, sun, "field", "Belt", 2000000, { rocks: 0, rockInflow: 0 });
  const lone = child(world, belt, "station", "Lone", 500);
  return { world, sun, big, small, port, near, hidden, ring, yard, belt, lone };
}

/** The test world in a sim, the player docked at Port with the System chart fitted and credits to spend. */
function dockedAtPort(credits = 100000, starmap = true): { sim: Sim; port: Base } {
  const { world } = testWorld();
  const sim = homeSim(1, { ...QUIET });
  applyTo(sim, layoutFor(world));
  const port = sim.bases.find((base) => base.spec.name === "Port")!;
  sim.devDock(port.id);
  sim.ship.credits = credits;
  sim.devForgetChart();
  if (starmap) sim.giveProgram(sim.ship, "starmap" as PartId);
  return { sim, port };
}

describe("the sum of orbits", () => {
  it("adds each one's orbits up to where the chains meet, that one's own left out", () => {
    const { world, port, near, ring, yard, small, big, sun, lone } = testWorld();
    // Siblings: each one's own orbit round Small.
    expect(orbitSum(world, port, near)).toBe(5000 + 8000);
    // Cousins: up to Big from each side.
    expect(orbitSum(world, port, yard)).toBe(5000 + 100000 + 50000 + 1000);
    // A node and its own ancestor: only the way up.
    expect(orbitSum(world, port, small)).toBe(5000);
    expect(orbitSum(world, port, big)).toBe(105000);
    expect(orbitSum(world, port, sun)).toBe(1105000);
    expect(orbitSum(world, ring, ring)).toBe(0);
    // Across the star.
    expect(orbitSum(world, port, lone)).toBe(1105000 + 2000500);
  });

  it("counts a copy at its original's orbit, as its own thing", () => {
    const steps = (...pairs: [string, number][]): ChartStep[] => pairs.map(([node, orbit]) => ({ node, orbit }));
    const original = steps(["sun", 0], ["big", 1000], ["moon", 200]);
    const copy = steps(["sun", 0], ["big", 1000], ["moon:1", 200]);
    const station = steps(["sun", 0], ["big", 1000], ["moon", 200], ["port", 30]);
    expect(treeSum(station, original)).toBe(30);
    // The copy isn't Port's ancestor: the way goes up to Big and down again.
    expect(treeSum(station, copy)).toBe(30 + 200 + 200);
  });
});

describe("a station's chart bubble", () => {
  it("is 1/10 of its nearest body's orbit, or of its way out to the star, unless set", () => {
    const { world, port, yard, lone } = testWorld();
    // Under a moon: the moon's orbit round the planet.
    expect(chartBubbleOf(world, port)).toBe(10000);
    // Under a field under a planet: the field is no body, so the planet's orbit round the star.
    expect(chartBubbleOf(world, yard)).toBe(100000);
    // The nearest body is the star: its own orbit sum up to it.
    expect(chartBubbleOf(world, lone)).toBe(200050);
    lone.chartBubble = 1234;
    expect(chartBubbleOf(world, lone)).toBe(1234);
  });

  it("goes onto the station's spec", () => {
    const { world } = testWorld();
    const bubbles = Object.fromEntries(stationsFor(world).map((spec) => [spec.name, spec.chartBubble]));
    expect(bubbles).toEqual({ Port: 10000, Yard: 100000, Lone: 200050 });
  });
});

describe("a chart's price", () => {
  it("is chartPrice at chartPriceAt, four times as much at double the distance, never below 1", () => {
    const tuning = { chartPrice: 5, chartPriceAt: 43900 };
    expect(chartPrice(43900, tuning)).toBe(5);
    expect(chartPrice(87800, tuning)).toBe(20);
    expect(chartPrice(21950, tuning)).toBe(1);
    expect(chartPrice(0, tuning)).toBe(1);
    // 5 x (13,000 / 43,900)^2 = 0.44, never below 1; 5 x (1,105,000 / 43,900)^2 = 3,167.9.
    expect(chartPrice(13000, tuning)).toBe(1);
    expect(chartPrice(1105000, tuning)).toBe(3168);
  });
});

describe("what a station offers", () => {
  it("its family even outside its bubble, what's inside its bubble, cheapest first", () => {
    const { sim, port } = dockedAtPort();
    const offers = chartOffers(sim, port);
    // The star is charted from the start; Big and Small are family; Near is 3,000 away, in the
    // bubble. Ring, Yard, Belt and Lone are outside it, and Hidden isn't sold on charts.
    expect(offers.map((offer) => offer.name)).toEqual(["Near", "Small", "Big"]);
    // Near 5,000 + 8,000; Small 5,000 up; Big 105,000 up: 5 x (105,000 / 43,900)^2 = 28.6.
    expect(offers.map((offer) => offer.price)).toEqual([1, 1, 29]);
    expect(offers.map((offer) => offer.key)).toEqual([`chart:extra:${fieldId(sim, "Near")}`, "chart:body:Small", "chart:body:Big"]);
  });

  it("leaves out what is already charted", () => {
    const { sim, port } = dockedAtPort();
    sim.discovered.add("chart:body:Big");
    expect(chartOffers(sim, port).map((offer) => offer.name)).toEqual(["Near", "Small"]);
  });

  it("is nothing without the System chart fitted, or away from the dock", () => {
    const { sim, port } = dockedAtPort(100000, false);
    expect(chartOffers(sim, port)).toEqual([]);
    sim.giveProgram(sim.ship, "starmap" as PartId);
    expect(chartOffers(sim, port).length).toBeGreaterThan(0);
    // Docked at another station, Port sells nothing to it.
    sim.devDock(sim.bases.find((base) => base.spec.name === "Yard")!.id);
    expect(sim.baseAt()).not.toBe(port);
    expect(chartOffers(sim, port)).toEqual([]);
    expect(chartOffers(sim, null)).toEqual([]);
  });

  it("a station whose bubble is set wider sells what that reaches", () => {
    const { world, port: portNode } = testWorld();
    // Ring is 55,000 from Port and Yard 56,000: a bubble of 60,000 takes both in.
    portNode.chartBubble = 60000;
    const sim = homeSim(1, { ...QUIET });
    applyTo(sim, layoutFor(world));
    const port = sim.bases.find((base) => base.spec.name === "Port")!;
    sim.devDock(port.id);
    sim.devForgetChart();
    sim.giveProgram(sim.ship, "starmap" as PartId);
    expect(chartOffers(sim, port).map((offer) => offer.name)).toEqual(expect.arrayContaining(["Ring", "Yard"]));
    expect(chartOffers(sim, port).map((offer) => offer.name)).not.toContain("Hidden");
  });
});

describe("buying charts", () => {
  it("takes the credits, puts the thing on the chart, and refuses when they're short", () => {
    const { sim, port } = dockedAtPort(30);
    const big = chartOffers(sim, port).find((offer) => offer.name === "Big")!;
    expect(big.price).toBe(29);
    const stationCredits = port.account.credits;
    expect(sim.buyChart(big.key)).toBe(true);
    expect(sim.ship.credits).toBe(1);
    expect(port.account.credits).toBe(stationCredits + 29);
    expect(sim.discovered.has("chart:body:Big")).toBe(true);
    // The chart and the pilots read it as found, through the same keys.
    expect(sim.chartSeenBody(sim.bodies.find((body) => body.name === "Big")!)).toBe(true);
    expect(chartOffers(sim, port).map((offer) => offer.name)).not.toContain("Big");
    // 1 credit left: Small costs 1, so a second buy goes through, then nothing is left for Near.
    expect(sim.buyChart("chart:body:Small")).toBe(true);
    const near = chartOffers(sim, port)[0];
    expect(sim.buyChart(near.key)).toBe(false);
    expect(sim.buyRefused).toBe("Not enough credits");
    expect(sim.discovered.has(near.key)).toBe(false);
    // Something not on offer here isn't sold.
    expect(sim.buyChart("chart:body:Nowhere")).toBe(false);
  });

  it("buys every offer at once, at the full sum", () => {
    const { sim, port } = dockedAtPort(1000);
    const offers = chartOffers(sim, port);
    const total = offers.reduce((sum, offer) => sum + offer.price, 0);
    expect(total).toBe(31);
    expect(sim.buyAllCharts()).toBe(true);
    expect(sim.ship.credits).toBe(1000 - 31);
    for (const offer of offers) expect(sim.discovered.has(offer.key)).toBe(true);
    const near = sim.extraFields.find((extra) => extra.spec.name === "Near")!;
    expect(sim.chartSeenPoi(near.poi)).toBe(true);
    expect(chartOffers(sim, port)).toEqual([]);
  });

  it("buys none of them when the sum is short", () => {
    const { sim, port } = dockedAtPort(30);
    expect(sim.buyAllCharts()).toBe(false);
    expect(sim.ship.credits).toBe(30);
    expect(chartOffers(sim, port)).toHaveLength(3);
  });
});

/** The game's id for a field of the test world, by name. */
function fieldId(sim: Sim, name: string): string {
  return sim.extraFields.find((extra) => extra.spec.name === name)!.spec.id;
}

// Keeps the world builder honest: every node it makes is where the picture above says.
it("the test world is the one drawn above", () => {
  const { world } = testWorld();
  expect(walk(world).map((entry) => entry.node.name)).toEqual(["Sun", "Big", "Small", "Port", "Near", "Hidden", "Ring", "Yard", "Belt", "Lone"]);
});
