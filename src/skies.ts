/**
 * The skies by name (`docs/skies-plan.md`): jam flavours, from the vision guide's "Six jars on the
 * shelf", and which one is over a place. A body in the world names its sky, which lies over everything
 * that goes round it; space between is Blackcurrant. Drawing only: nothing in the sim reads it.
 */
export type SkyColor = readonly [number, number, number];

/** Dark to light: the deep, the haze, the clouds and the glow. */
export type SkyColors = readonly [SkyColor, SkyColor, SkyColor, SkyColor];

export const FLAVOURS = ["blackcurrant", "apricot", "gooseberry", "raspberry", "elderflower", "fig"] as const;
export type Flavour = (typeof FLAVOURS)[number];

export interface SkySpec {
  /** What the designer and the dev panel call it. No player sees it. */
  name: string;
  feel: string;
  colors: SkyColors;
}

/**
 * The guide's colours. The bright flavours are turned down by `level`, so that rocks, ore and shots
 * stand out as well as they do on Blackcurrant.
 */
function sky(name: string, feel: string, level: number, ...colors: [SkyColor, SkyColor, SkyColor, SkyColor]): SkySpec {
  const down = ([r, g, b]: SkyColor): SkyColor => [r * level, g * level, b * level];
  return { name, feel, colors: [down(colors[0]), down(colors[1]), down(colors[2]), down(colors[3])] };
}

export const SKIES: Record<Flavour, SkySpec> = {
  blackcurrant: sky("Blackcurrant", "nearly black, quiet and safe", 1, [18, 12, 34], [51, 40, 92], [122, 74, 120], [201, 184, 255]),
  apricot: sky("Apricot", "endless late afternoon", 0.75, [43, 26, 61], [163, 71, 90], [255, 154, 74], [255, 227, 174]),
  gooseberry: sky("Gooseberry", "clear, practical working light", 0.75, [10, 36, 48], [23, 106, 108], [127, 196, 138], [234, 255, 201]),
  raspberry: sky("Raspberry", "thick and beautiful", 0.85, [38, 10, 36], [138, 28, 76], [240, 80, 106], [255, 208, 196]),
  elderflower: sky("Elderflower", "bright, thin and cold", 0.65, [23, 40, 74], [74, 127, 176], [191, 224, 234], [255, 255, 255]),
  fig: sky("Fig", "dust and old brass light", 1, [23, 17, 15], [74, 51, 54], [143, 106, 85], [232, 199, 154]),
};

/** The home flavour, and the sky wherever no body names one. */
export const OPEN_SPACE: Flavour = "blackcurrant";

/** A body's sky fades out by this many times its reach. */
const FADE_OUT = 1.5;

/** A sky a body names: whole out to `reach` from its middle, gone by `FADE_OUT` times that. */
export interface BodySky {
  flavour: Flavour;
  reach: number;
}

/**
 * The colours over a spot, from every body with a sky and where it is now. A smaller sky lies over a
 * larger one, so a moon can have its own inside its planet's, and every edge is a slow fade.
 */
export function skyOver(x: number, y: number, bodies: readonly (BodySky & { x: number; y: number })[]): SkyColors {
  let colors = SKIES[OPEN_SPACE].colors;
  for (const body of [...bodies].sort((a, b) => b.reach - a.reach)) {
    const out = (Math.hypot(body.x - x, body.y - y) / body.reach - 1) / (FADE_OUT - 1);
    if (!(out < 1)) continue;
    const t = 1 - Math.max(0, out);
    colors = blend(colors, SKIES[body.flavour].colors, t * t * (3 - 2 * t));
  }
  return colors;
}

function blend(from: SkyColors, to: SkyColors, share: number): SkyColors {
  if (share >= 1) return to;
  const one = (i: 0 | 1 | 2 | 3): SkyColor => {
    const [a, b] = [from[i], to[i]];
    return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
  };
  return [one(0), one(1), one(2), one(3)];
}
