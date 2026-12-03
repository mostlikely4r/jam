/**
 * The blueprint's own rules, away from the page: how wide the view is at a slider position, the
 * grid's step where the user has zoomed to, and how big a part may be drawn on its mount. Plain
 * functions, so they test on their own, as `shapes.ts` and `multiselect.ts` do; `hulls.ts` draws
 * the page around them.
 */

/** The slider's own positions: one number for each step of the scale bar. */
export const SCALE_SLIDER_STEPS = 1000;
/** The view at the slider's ends: a radius across the short side, and four hundred of them. */
export const NARROWEST_ACROSS = 1;
export const WIDEST_ACROSS = 400;
/** A doubling at every eighth of the bar, so a hull sits a fifth of the way along it. */
const OCTAVES = Math.log2(WIDEST_ACROSS / NARROWEST_ACROSS);

const tidy = (value: number) => Math.round(value * 1000) / 1000;

/**
 * How many radii the view holds across, at a slider position: the scale the slider asks for. A
 * doubling every eighth of the bar, so the same drag is a big step on a small hull's scale and a
 * small one on a station frame's.
 */
export function acrossOfSlider(at: number): number {
  const held = Math.max(0, Math.min(SCALE_SLIDER_STEPS, Number.isFinite(at) ? at : 0));
  return tidy(NARROWEST_ACROSS * 2 ** ((held / SCALE_SLIDER_STEPS) * OCTAVES));
}

/** The slider position that asks for this view, so the slider shows the scale the drawing is at. */
export function sliderOfAcross(across: number): number {
  const held = Math.max(NARROWEST_ACROSS, Math.min(WIDEST_ACROSS, Number.isFinite(across) ? across : NARROWEST_ACROSS));
  return Math.round((Math.log2(held / NARROWEST_ACROSS) / OCTAVES) * SCALE_SLIDER_STEPS);
}

/** The pixels the grid keeps between its fine lines, at the least and at the most, as the user zooms. */
export const GRID_MIN_PX = 10;
export const GRID_MAX_PX = 90;

/**
 * The grid's step in radii where the view is now, from the level its kind of drawing starts at: a
 * part alone on a twentieth, a hull on a quarter, a frame many radii across on a whole one. The
 * step halves as the user zooms in and doubles as they zoom out, so a line always sits a readable
 * few pixels from the next, and snapping to the grid stays a step the eye can follow.
 */
export function gridStep(base: number, pixelsPerRadius: number): number {
  let step = base;
  if (Number.isFinite(pixelsPerRadius) && pixelsPerRadius > 0) {
    while (step * pixelsPerRadius < GRID_MIN_PX) step *= 2;
    while (step * pixelsPerRadius > GRID_MAX_PX) step /= 2;
  }
  return step;
}

/** How big a part may be drawn on its mount: smaller than this and it's lost, and big frames want more than 4 radii. */
export const PART_SCALE_MIN = 0.2;
export const PART_SCALE_MAX = 20;

/** A part's own size, kept between the two ends and rounded as the file keeps it. */
export function clampMountScale(scale: number): number {
  const held = Math.max(PART_SCALE_MIN, Math.min(PART_SCALE_MAX, Number.isFinite(scale) ? scale : 1));
  return Math.round(held * 1000) / 1000;
}

/**
 * How far one notch of the wheel, or one press of + or −, moves a part's size. Coarser on a big
 * part, so a tank at 4 is a few notches from 8 rather than forty.
 */
export function scaleStep(scale: number): number {
  if (scale >= 10) return 0.5;
  if (scale >= 4) return 0.25;
  return 0.1;
}
