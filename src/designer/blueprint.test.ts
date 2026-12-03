/**
 * The blueprint's own rules, tested without a page: the scale slider, the grid's step as the user
 * zooms, and the size a part may be drawn at.
 */
import { describe, expect, it } from "vitest";
import { acrossOfSlider, clampMountScale, GRID_MAX_PX, GRID_MIN_PX, gridStep, PART_SCALE_MAX, PART_SCALE_MIN, SCALE_SLIDER_STEPS, scaleStep, sliderOfAcross } from "./blueprint";

describe("the scale slider", () => {
  it("runs from a radius across to four hundred, bigger at every step along it", () => {
    expect(acrossOfSlider(0)).toBeCloseTo(1, 3);
    expect(acrossOfSlider(SCALE_SLIDER_STEPS)).toBeCloseTo(400, 0);
    for (let at = 0; at < SCALE_SLIDER_STEPS; at += 25) expect(acrossOfSlider(at + 25)).toBeGreaterThan(acrossOfSlider(at));
  });

  it("takes the view the drawing already has, so grabbing it doesn't jump", () => {
    for (const across of [1.41, 4.2, 18.79, 74.26, 400]) {
      expect(acrossOfSlider(sliderOfAcross(across))).toBeCloseTo(across, 0);
    }
  });

  it("clamps a position or a view outside the bar", () => {
    expect(acrossOfSlider(-500)).toBeCloseTo(1, 3);
    expect(acrossOfSlider(99999)).toBeCloseTo(400, 0);
    expect(sliderOfAcross(0.01)).toBe(0);
    expect(sliderOfAcross(100000)).toBe(SCALE_SLIDER_STEPS);
  });
});

describe("the blueprint grid", () => {
  /** The pixels a hull's quarter-radius line sits from the next, with the whole ship in view. */
  const hull = (zoom = 1) => gridStep(1 / 4, 166 * zoom);

  it("keeps its fine lines a readable few pixels apart", () => {
    for (const zoom of [0.6, 1, 2, 4, 6]) {
      expect(hull(zoom) * 166 * zoom).toBeGreaterThanOrEqual(GRID_MIN_PX);
      expect(hull(zoom) * 166 * zoom).toBeLessThanOrEqual(GRID_MAX_PX);
    }
  });

  it("goes finer as the user zooms in, and coarser as they zoom out", () => {
    expect(hull(1)).toBe(1 / 4);
    expect(hull(4)).toBe(1 / 8);
    expect(hull(0.5)).toBe(1 / 4);
    expect(gridStep(1 / 4, 166 * 0.2)).toBe(1 / 2);
  });

  it("starts from the level its kind of drawing is on", () => {
    // A part alone is drawn huge, so its lines are a twentieth of a radius.
    expect(gridStep(1 / 20, 700 / 0.6)).toBe(1 / 20);
    // A frame many radii across starts at a whole radius, and a radius sits under ten pixels there.
    expect(gridStep(1, 700 / 74)).toBe(2);
  });

  it("gives a hull's own line where the page used to snap", () => {
    // Shift snapped every drawing to 0.05 before the snap followed the grid; a hull's line is a quarter.
    expect(hull(1)).toBeCloseTo(0.25, 6);
  });

  it("leaves a step alone it can't measure a zoom for", () => {
    expect(gridStep(1 / 4, 0)).toBe(1 / 4);
    expect(gridStep(1 / 4, Number.NaN)).toBe(1 / 4);
  });
});

describe("the size a part is drawn at", () => {
  it("goes well past the four radii a hauler's own parts used to stop at", () => {
    expect(PART_SCALE_MAX).toBeGreaterThan(4);
    expect(clampMountScale(4.5)).toBe(4.5);
    expect(clampMountScale(8)).toBe(8);
    expect(clampMountScale(99)).toBe(PART_SCALE_MAX);
  });

  it("keeps a part from shrinking out of sight, and rounds as the file does", () => {
    expect(clampMountScale(0.05)).toBe(PART_SCALE_MIN);
    expect(clampMountScale(-3)).toBe(PART_SCALE_MIN);
    expect(clampMountScale(1.23456)).toBe(1.235);
    expect(clampMountScale(Number.NaN)).toBe(1);
  });

  it("takes a bigger notch on a bigger part, so twenty is a few notches away", () => {
    expect(scaleStep(1)).toBe(0.1);
    expect(scaleStep(3.9)).toBe(0.1);
    expect(scaleStep(4)).toBe(0.25);
    expect(scaleStep(9.9)).toBe(0.25);
    expect(scaleStep(10)).toBe(0.5);
    expect(scaleStep(20)).toBe(0.5);
  });
});
