/** Which sky is over a place (`docs/skies-plan.md`): bodies name theirs, smaller over larger, with slow edges. */
import { describe, expect, it } from "vitest";
import { bodiesFor } from "./designer/link";
import { shippedWorld } from "./designer/shipped";
import { copiesOf, familyReach, makeChild, parseWorld, seedWorld, stringifyWorld, walk } from "./designer/world";
import { FLAVOURS, OPEN_SPACE, SKIES, skyOver, type SkyColors } from "./skies";

const luminance = (colors: SkyColors) => colors.reduce((sum, [r, g, b]) => sum + 0.2126 * r + 0.7152 * g + 0.0722 * b, 0);

describe("the sky over a place", () => {
  const planet = { flavour: "gooseberry", reach: 1000, x: 0, y: 0 } as const;
  const moon = { flavour: "fig", reach: 100, x: 500, y: 0 } as const;

  it("is open space's away from every body, and a body's own out to its reach", () => {
    expect(skyOver(0, 0, [])).toEqual(SKIES[OPEN_SPACE].colors);
    expect(skyOver(1500, 0, [planet])).toEqual(SKIES[OPEN_SPACE].colors);
    expect(skyOver(0, 0, [planet])).toEqual(SKIES.gooseberry.colors);
    expect(skyOver(-1000, 0, [planet])).toEqual(SKIES.gooseberry.colors);
  });

  it("fades across the edge without a jump", () => {
    const red = (x: number) => skyOver(-x, 0, [planet])[2][0];
    const [from, to] = [SKIES.gooseberry.colors[2][0], SKIES[OPEN_SPACE].colors[2][0]];
    expect(red(1250)).toBeCloseTo((from + to) / 2, 6);
    for (let x = 900; x < 1600; x += 5) expect(Math.abs(red(x + 5) - red(x))).toBeLessThan(Math.abs(to - from) * 0.02);
  });

  it("puts a moon's own sky over its planet's, whichever comes first", () => {
    for (const bodies of [[planet, moon], [moon, planet]]) {
      expect(skyOver(500, 50, bodies)).toEqual(SKIES.fig.colors);
      expect(skyOver(200, 0, bodies)).toEqual(SKIES.gooseberry.colors);
    }
  });

  it("keeps every flavour near the home one's darkness, so ore and shots read on it", () => {
    const home = luminance(SKIES[OPEN_SPACE].colors);
    for (const flavour of FLAVOURS) expect(luminance(SKIES[flavour].colors) / home, flavour).toBeLessThan(1.6);
  });
});

describe("a body's sky in the world file", () => {
  it("is kept on a body, reaches all that goes round it, and is dropped when it means nothing", () => {
    const world = seedWorld();
    const plain = stringifyWorld(world);
    expect(plain).not.toContain('"sky"');
    const node = walk(world).find((entry) => entry.node.kind === "planet")!.node;
    const moon = makeChild(world, node, "moon");
    node.children.push(moon);
    moon.orbitRadius = 90000;
    moon.eccentricity = 0.5;
    node.sky = "raspberry";
    const read = parseWorld(stringifyWorld(world))!;
    const again = walk(read).find((entry) => entry.node.id === node.id)!.node;
    expect(again.sky).toBe("raspberry");
    expect(familyReach(again)).toBeGreaterThanOrEqual(135000 + moon.radius);
    expect(bodiesFor(read).find((body) => body.name === node.name)!.sky).toEqual({ flavour: "raspberry", reach: familyReach(again) });
    expect(bodiesFor(read).find((body) => body.name === moon.name)!.sky).toBeUndefined();

    const raw = JSON.parse(stringifyWorld(world));
    raw.root.sky = "marmite";
    expect(parseWorld(JSON.stringify(raw))!.root.sky).toBeUndefined();
    const field = walk(world).find((entry) => entry.node.kind === "field")!.node;
    field.sky = "fig";
    delete node.sky;
    expect(stringifyWorld(world)).not.toContain('"sky"');
  });

  it("reaches a moon's copies too, where they wander farther out than it", () => {
    const world = seedWorld();
    const moon = makeChild(world, world.root, "moon");
    Object.assign(moon, { orbitRadius: 1e8, count: 8, orbitVariance: 20 });
    world.root.children.push(moon);
    const farthest = Math.max(...copiesOf(moon).map((copy) => copy.orbitRadius));
    expect(farthest).toBeGreaterThan(moon.orbitRadius);
    expect(familyReach(world.root)).toBeCloseTo(farthest + moon.radius, 3);
  });

  it("the shipped world's skies all reach the game", () => {
    const named = walk(shippedWorld()).filter(({ node }) => node.sky).map(({ node }) => node.sky);
    expect(bodiesFor(shippedWorld()).flatMap((body) => (body.sky ? [body.sky.flavour] : [])).sort()).toEqual(named.sort());
  });
});
