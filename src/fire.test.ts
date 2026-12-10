/** A fire's burning front on its own, without the sim (`docs/cloud-hazards-plan.md`, step 3). */
import { describe, expect, it } from "vitest";
import { FIRE_RAYS, fade, fireOut, heatAt, nearFront, rayAngle, startFire, stepFire } from "./fire";

const RULES = { speed: 100, band: 300, reach: 6000 };
const full = () => 1;

/** Runs a fire for `seconds` at steps of a tenth. */
function burn(fire: ReturnType<typeof startFire>, seconds: number, amount: (x: number, y: number) => number = full, rules = RULES): void {
  for (let t = 0; t < seconds - 1e-9; t += 0.1) stepFire(fire, rules, amount, 0.1);
}

describe("a fire's front", () => {
  it("advances outward from where it started", () => {
    const fire = startFire(500, -200, 7);
    burn(fire, 2);
    for (let i = 0; i < FIRE_RAYS; i++) {
      expect(fire.reach[i]).toBeGreaterThan(RULES.speed * 0.6 * 2 * 0.99);
      expect(fire.reach[i]).toBeLessThan(RULES.speed * 1.4 * 2 * 1.01);
    }
    expect(fireOut(fire)).toBe(false);
  });

  it("runs at different speeds in different directions, smoothly round the ring", () => {
    const fire = startFire(0, 0, 11);
    burn(fire, 5);
    const least = Math.min(...fire.reach);
    const most = Math.max(...fire.reach);
    expect(most / least).toBeGreaterThan(1.2);
    // Neighbours are alike: no step between two rays is more than a share of the whole spread.
    for (let i = 0; i < FIRE_RAYS; i++) {
      const next = fire.reach[(i + 1) % FIRE_RAYS];
      expect(Math.abs(next - fire.reach[i])).toBeLessThan((most - least) * 0.6);
    }
    // The same seed gives the same shape; another, another.
    expect(startFire(0, 0, 11).factors).toEqual(fire.factors);
    expect(startFire(0, 0, 12).factors).not.toEqual(fire.factors);
  });

  it("stops and goes out where there is no flammable cloud", () => {
    // Flammable only on the +x side of the start.
    const fire = startFire(0, 0, 3);
    burn(fire, 3, (x) => (x > -1 ? 1 : 0));
    const right = 0;
    const left = FIRE_RAYS / 2;
    expect(fire.reach[right]).toBeGreaterThan(100);
    // It burns the one step off the start, where the cloud still was, and no further.
    const stopped = fire.reach[left];
    expect(stopped).toBeLessThan(RULES.speed * 1.4 * 0.1 + 1e-9);
    expect(fire.heat[left]).toBe(0);
    // Once out it stays out, even if the cloud comes back.
    burn(fire, 1);
    expect(fire.reach[left]).toBe(stopped);
  });

  it("runs slower and cooler in thin cloud", () => {
    const thick = startFire(0, 0, 5);
    const thin = startFire(0, 0, 5);
    burn(thick, 2);
    burn(thin, 2, () => 0.5);
    expect(thin.reach[4]).toBeCloseTo(thick.reach[4] / 2, 6);
    expect(thin.heat[4]).toBeCloseTo(0.5, 6);
  });

  it("fades out over the last fifth of its reach, and is out there", () => {
    expect(fade(0, 6000)).toBe(1);
    expect(fade(4800, 6000)).toBe(1);
    expect(fade(5400, 6000)).toBeCloseTo(0.5, 9);
    expect(fade(6000, 6000)).toBe(0);
    const fire = startFire(0, 0, 9);
    const short = { ...RULES, reach: 800 };
    burn(fire, 4, full, short);
    expect(fireOut(fire)).toBe(false);
    burn(fire, 20, full, short);
    expect(fireOut(fire)).toBe(true);
    for (const reach of fire.reach) expect(reach).toBeLessThanOrEqual(800);
  });
});

describe("a fire's heat", () => {
  const fire = startFire(0, 0, 21);
  burn(fire, 10);
  const angle = rayAngle(6);
  const reach = fire.reach[6];
  const at = (distance: number) => heatAt(fire, RULES.band, Math.cos(angle) * distance, Math.sin(angle) * distance);

  it("is the front's heat inside the band", () => {
    expect(at(reach - 10)).toBeCloseTo(fire.heat[6], 9);
    expect(at(reach - RULES.band + 10)).toBeGreaterThan(0);
  });

  it("is nothing behind the band, where it's burned out, and ahead of the front", () => {
    expect(at(reach - RULES.band - 10)).toBe(0);
    expect(at(0)).toBe(0);
    expect(at(reach + 10)).toBe(0);
  });

  it("keeps a new fire from starting near the front, on either side, but not deep behind it", () => {
    const near = (distance: number) => nearFront(fire, RULES.band, Math.cos(angle) * distance, Math.sin(angle) * distance);
    expect(near(reach + 100)).toBe(true);
    expect(near(reach - 100)).toBe(true);
    expect(near(reach + RULES.band + 10)).toBe(false);
    expect(near(reach - RULES.band - 10)).toBe(false);
  });
});
