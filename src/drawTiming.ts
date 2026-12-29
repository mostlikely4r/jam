/**
 * **Time the drawing** (`docs/first-colour-plan.md`, slice 1): what the present view costs to draw,
 * with the light, the flames and the sky off and on. Dev only: the dev panel's Rocks tools load it.
 *
 * Every way gets a renderer and a canvas of its own, and a stand-in for the sim that differs only in
 * its tuning. Anything the drawing sets lands on the stand-in, so the running game isn't touched.
 */
import { Renderer } from "./render";
import type { Ship, Sim } from "./sim";
import type { Tuning } from "./tuning";

const WIDTH = 1920;
const HEIGHT = 1080;
const ROUNDS = 200;
/** Rounds drawn between two breaths, so the page can show how far it is. */
const CHUNK = 10;
/** Ticks the view moves on each round: a frame at 60 a second, so rocks turn as they do in play. */
const TICKS_A_ROUND = 2;

const WAYS = {
  plain: { litLook: false, realFlames: false, colouredSky: false },
  lit: { litLook: true, realFlames: false, colouredSky: false },
  flames: { litLook: false, realFlames: true, colouredSky: false },
  sky: { litLook: false, realFlames: false, colouredSky: true },
  all: { litLook: true, realFlames: true, colouredSky: true },
} satisfies Record<string, Partial<Tuning>>;
type Way = keyof typeof WAYS;

/** The medians, in milliseconds a frame, and what was in view. */
export interface DrawTiming extends Record<Way, number> {
  rocks: number;
  zoom: number;
}

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1];

/** Makes the graphics card finish a canvas's drawing: copies it to a texture and reads one pixel back. */
function flusher(): (canvas: HTMLCanvasElement) => void {
  const gl = document.createElement("canvas").getContext("webgl");
  if (!gl) throw new Error("no WebGL here to time with");
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const texture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture;
  const frame = gl.createFramebuffer();
  const pixel = new Uint8Array(4);
  return (canvas) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  };
}

/** A canvas of the timed size, whatever the window's: the renderer reads its size from the layout. */
function timedCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const dpr = window.devicePixelRatio || 1;
  Object.defineProperty(canvas, "clientWidth", { value: WIDTH / dpr });
  Object.defineProperty(canvas, "clientHeight", { value: HEIGHT / dpr });
  return canvas;
}

/**
 * Draws the view 200 times each way, taking turns, and gives the medians. The game must hold still
 * meanwhile: the caller stops stepping it. `follow` is the ship the camera is on, if not the player's.
 */
export async function timeDrawing(sim: Sim, follow: Ship | null, progress: (share: number) => void): Promise<DrawTiming> {
  const flush = flusher();
  const ways = (Object.keys(WAYS) as Way[]).map((way) => {
    const renderer = new Renderer(timedCanvas());
    renderer.follow = follow;
    const stand = Object.create(sim, { tuning: { value: { ...sim.tuning, ...WAYS[way] } } }) as Sim;
    return { way, renderer, stand, times: [] as number[] };
  });
  let rocks = 0;
  for (let round = 0; round < ROUNDS; round++) {
    // Past 1 the view runs on ahead of the last tick, everything keeping its speed and spin.
    const alpha = 1 + round * TICKS_A_ROUND;
    for (let turn = 0; turn < ways.length; turn++) {
      const { renderer, stand, times } = ways[(turn + round) % ways.length];
      const start = performance.now();
      renderer.draw(stand, alpha, 1 / 60);
      flush(renderer.canvas);
      times.push(performance.now() - start);
    }
    if (round === 0) {
      const { x, y } = ways[0].renderer.viewArea()!;
      const scale = sim.tuning.zoom * (window.devicePixelRatio || 1);
      const inView = (rock: { x: number; y: number; radius: number }) =>
        Math.abs(rock.x - x) < WIDTH / 2 / scale + rock.radius && Math.abs(rock.y - y) < HEIGHT / 2 / scale + rock.radius;
      rocks = sim.rocks.filter(inView).length;
    }
    if (round % CHUNK === CHUNK - 1) {
      progress((round + 1) / ROUNDS);
      await new Promise((resolve) => setTimeout(resolve));
    }
  }
  const medians = Object.fromEntries(ways.map(({ way, times }) => [way, median(times)])) as Record<Way, number>;
  return { ...medians, rocks, zoom: sim.tuning.zoom };
}
