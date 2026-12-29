/**
 * The coloured sky behind the game (`docs/first-colour-plan.md`, slice 2): the guide's `SKY` shader
 * (`docs/vision-guide.html`), drawn small a few times a second and stretched over the screen. It moves
 * slowly and is soft, so nobody sees either. Without WebGL it is a still gradient of the same colours.
 */
import { openGl, useProgram, type GlCanvas } from "./webgl";

type Color = [number, number, number];

/** Blackcurrant, the home flavour, dark to light: nearly black, with colour you only notice after a while. */
export const BLACKCURRANT: readonly Color[] = [
  [18, 12, 34],
  [51, 40, 92],
  [122, 74, 120],
  [201, 184, 255],
];

/** The small picture's width, in pixels; its height follows the screen's shape. */
const WIDTH = 480;
/** The least time between two drawings of it, in seconds: about 11 a second. */
const REDRAW_SECONDS = 0.09;
/** How far the ship flies for the sky to slide by about one screen height, in world units. */
const SLIDE = 60000;

/** The small picture's size for a screen. */
export function skySize(width: number, height: number): { width: number; height: number } {
  return { width: WIDTH, height: Math.max(120, Math.round((WIDTH * height) / Math.max(1, width))) };
}

/** What a sky is drawn from. */
export interface SkyView {
  /** Where the camera is, in world units. */
  x: number;
  y: number;
  /** Where the light comes from, as a world angle: its glow is on that side. */
  light: number;
  /** How bright, 0 (black) to 1 (as the guide has it). */
  brightness: number;
}

const VERTEX = `attribute vec2 spot; void main() { gl_Position = vec4(spot, 0.0, 1.0); }`;

/*
 * The guide's shader, with two changes: it can be dimmed, and the noise's lattice wraps every 1,024 cells.
 * World positions run into the millions, where the hash would run out of digits; both corners of a
 * cell wrap alike, so there is no seam.
 */
const FRAGMENT = `
precision highp float;
uniform vec2 size, place, sun;
uniform float time, bright;
uniform vec3 a, b, c, d;
float h(vec2 x) { x = fract(mod(x, 1024.0) * vec2(123.34, 456.21)); x += dot(x, x + 45.32); return fract(x.x * x.y); }
float n(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
}
float F(vec2 x) {
  float v = 0.0, k = 0.5;
  for (int i = 0; i < 6; i++) { v += k * n(x); x = mat2(0.8, 0.6, -0.6, 0.8) * x * 2.03 + 7.1; k *= 0.5; }
  return v;
}
void main() {
  vec2 u = (gl_FragCoord.xy - 0.5 * size) / size.y;
  u.y = -u.y;
  vec2 q = u * 1.15 + place;
  vec2 w = vec2(F(q * 0.9 + time * 0.006), F(q * 0.9 + 5.2 - time * 0.005));
  float v = F(q * 1.1 + w * 1.9);
  float v2 = F(q * 1.1 + w * 1.9 + sun * 0.09);
  float band = 0.5 + 0.5 * sin(dot(u, vec2(0.45, 1.0)) * 2.2 + w.x * 3.0 + 0.6);
  vec3 k = mix(a, b, smoothstep(0.28, 0.72, v) * 0.75 + band * 0.25);
  k = mix(k, c, pow(smoothstep(0.42, 0.86, v * 0.72 + band * 0.3), 1.7) * 0.85);
  k += d * max(v - v2, 0.0) * 1.5;
  k = mix(k, a * 0.7, (1.0 - smoothstep(0.28, 0.52, v)) * 0.55);
  float g = length(u - sun * vec2(0.95, 0.62));
  k += mix(c, d, 0.6) * (0.55 * exp(-g * 3.2) + 0.18 * exp(-g * 1.1));
  k *= (1.0 - 0.32 * dot(u, u)) * bright;
  k += (h(gl_FragCoord.xy) - 0.5) / 90.0 * min(1.0, bright * 2.0);
  gl_FragColor = vec4(k, 1.0);
}`;

const NAMES = ["size", "place", "sun", "time", "bright", "a", "b", "c", "d"] as const;

/** The page's one sky canvas, whoever asks; null once it's known there is none. */
let card: GlCanvas | null | undefined;
let spots: Partial<Record<(typeof NAMES)[number], WebGLUniformLocation | null>> = {};

function setUp(gl: WebGLRenderingContext): boolean {
  const program = useProgram(gl, VERTEX, FRAGMENT);
  if (!program) return false;
  // One triangle that covers the whole picture.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const spot = gl.getAttribLocation(program, "spot");
  gl.enableVertexAttribArray(spot);
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
  spots = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)]));
  return true;
}

/** The sky as it is now, on the shared canvas: to be copied before anyone else asks. Null without WebGL. */
function shade(width: number, height: number, view: SkyView, time: number): HTMLCanvasElement | null {
  if (card === undefined) card = openGl({ antialias: false, alpha: false }, setUp);
  if (!card?.ready()) return null;
  const { canvas, gl } = card;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  gl.viewport(0, 0, width, height);
  gl.uniform2f(spots.size!, width, height);
  gl.uniform2f(spots.place!, view.x / SLIDE, view.y / SLIDE);
  gl.uniform2f(spots.sun!, Math.cos(view.light), Math.sin(view.light));
  gl.uniform1f(spots.time!, time);
  gl.uniform1f(spots.bright!, view.brightness);
  (["a", "b", "c", "d"] as const).forEach((name, i) => gl.uniform3f(spots[name]!, BLACKCURRANT[i][0] / 255, BLACKCURRANT[i][1] / 255, BLACKCURRANT[i][2] / 255));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return canvas;
}

/** One renderer's sky: its own small picture, and its own clock, which stands still while the game is paused. */
export class Sky {
  private picture: HTMLCanvasElement | null = null;
  private clock = 0;
  private drawnAt = -Infinity;
  private drawnFor = "";

  /** Lays the sky over a `width` by `height` canvas, in its pixels, `strength` 0 to 1. `seconds` since the last frame: 0 while paused. */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, view: SkyView, strength: number, seconds: number): void {
    if (strength <= 0) return;
    this.clock += seconds;
    ctx.save();
    ctx.globalAlpha = Math.min(1, strength);
    const picture = this.update(width, height, view);
    if (picture) {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture, 0, 0, width, height);
    } else {
      ctx.fillStyle = this.gradient(ctx, width, height, view);
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  /** The small picture, drawn again when it's due. Null when it can't be. */
  private update(screenWidth: number, screenHeight: number, view: SkyView): HTMLCanvasElement | null {
    const { width, height } = skySize(screenWidth, screenHeight);
    // The knob shows at once, paused or not; what only drifts waits its turn.
    const key = `${height} ${view.brightness}`;
    if (this.picture && key === this.drawnFor && this.clock - this.drawnAt < REDRAW_SECONDS) return this.picture;
    const shaded = shade(width, height, view, this.clock);
    if (!shaded) {
      this.picture = null;
      return null;
    }
    this.picture ??= document.createElement("canvas");
    if (this.picture.width !== width) this.picture.width = width;
    if (this.picture.height !== height) this.picture.height = height;
    this.picture.getContext("2d")!.drawImage(shaded, 0, 0);
    this.drawnAt = this.clock;
    this.drawnFor = key;
    return this.picture;
  }

  /** The still stand-in: dark away from the light, warmer toward it. */
  private gradient(ctx: CanvasRenderingContext2D, width: number, height: number, view: SkyView): CanvasGradient {
    const x = (Math.cos(view.light) * width) / 2;
    const y = (Math.sin(view.light) * height) / 2;
    const gradient = ctx.createLinearGradient(width / 2 - x, height / 2 - y, width / 2 + x, height / 2 + y);
    [0, 0.45, 1].forEach((stop, i) => gradient.addColorStop(stop, `rgb(${BLACKCURRANT[i].map((part) => Math.round(part * view.brightness)).join(",")})`));
    return gradient;
  }
}
