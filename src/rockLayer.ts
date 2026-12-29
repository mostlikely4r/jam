/**
 * Lit rocks, cheap (`docs/first-colour-plan.md`, slice 1). A lit rock is some 15 faces, and as canvas
 * paths, a hundred rocks of them cost tens of milliseconds a frame. So the faces of every rock in view
 * go to the graphics card in one go, onto a see-through picture that the renderer lays over the
 * screen. They are worked out anew each frame, so nothing is cached and nothing pops or blurs.
 *
 * One WebGL canvas serves every `Renderer` on the page. Without WebGL, or while its context is lost,
 * `drawRockFaces` gives null and the renderer draws the faces as paths.
 */
import { lightTone, rockFaceLight, rockFaces } from "./litLook";

/** A rock as it lies on the screen, in pixels. */
export interface PlacedRock {
  x: number;
  y: number;
  angle: number;
  radius: number;
  shape: number[];
  grey: [number, number, number];
}

/** One corner: x and y as floats, then red, green, blue and alpha as bytes. */
const CORNER_BYTES = 12;

/** Triangles for the card, in a buffer that is kept from frame to frame and grows when it must. */
export class RockMesh {
  corners = 0;
  bytes = new ArrayBuffer(CORNER_BYTES * 8192);
  floats = new Float32Array(this.bytes);
  colours = new Uint8Array(this.bytes);

  /** The rocks' faces in paint order, lit from the world angle `light`. */
  fill(rocks: PlacedRock[], light: number): void {
    this.corners = 0;
    for (const rock of rocks) {
      const faces = rockFaces(rock.shape);
      // The top face comes first: its ring may dent inward, so its fan can reach past it, and the sides cover that.
      for (const face of faces) if (!face.normal) this.face(rock, face.points, lightTone(rock.grey, rockFaceLight(face, light - rock.angle)));
      for (const face of faces) if (face.normal) this.face(rock, face.points, lightTone(rock.grey, rockFaceLight(face, light - rock.angle)));
    }
  }

  private face(rock: PlacedRock, points: [number, number][], colour: [number, number, number]): void {
    const cos = Math.cos(rock.angle) * rock.radius;
    const sin = Math.sin(rock.angle) * rock.radius;
    this.reserve((points.length - 2) * 3);
    for (let i = 2; i < points.length; i++) {
      this.corner(rock, points[0], cos, sin, colour);
      this.corner(rock, points[i - 1], cos, sin, colour);
      this.corner(rock, points[i], cos, sin, colour);
    }
  }

  private corner(rock: PlacedRock, [px, py]: [number, number], cos: number, sin: number, colour: [number, number, number]): void {
    const at = this.corners++ * CORNER_BYTES;
    this.floats[at / 4] = rock.x + px * cos - py * sin;
    this.floats[at / 4 + 1] = rock.y + px * sin + py * cos;
    this.colours[at + 8] = colour[0];
    this.colours[at + 9] = colour[1];
    this.colours[at + 10] = colour[2];
    this.colours[at + 11] = 255;
  }

  private reserve(more: number): void {
    if ((this.corners + more) * CORNER_BYTES <= this.bytes.byteLength) return;
    const before = this.colours;
    this.bytes = new ArrayBuffer(this.bytes.byteLength * 2);
    this.floats = new Float32Array(this.bytes);
    this.colours = new Uint8Array(this.bytes);
    this.colours.set(before);
  }
}

/** For each rock, whether it may lie over one painted before it, and so over that one's outline. */
export function overEarlier(rocks: PlacedRock[]): boolean[] {
  const reach = rocks.map((rock) => rock.radius * Math.max(...rock.shape));
  return rocks.map((rock, i) => {
    for (let j = 0; j < i; j++) if (Math.hypot(rock.x - rocks[j].x, rock.y - rocks[j].y) < reach[i] + reach[j]) return true;
    return false;
  });
}

const CORNER_SHADER = `
attribute vec2 spot;
attribute vec4 colour;
uniform vec2 size;
varying vec4 shade;
void main() {
  shade = colour;
  gl_Position = vec4(spot.x / size.x * 2.0 - 1.0, 1.0 - spot.y / size.y * 2.0, 0.0, 1.0);
}`;
const PIXEL_SHADER = `
precision mediump float;
varying vec4 shade;
void main() { gl_FragColor = shade; }`;

class RockCard {
  private readonly mesh = new RockMesh();
  private size: WebGLUniformLocation | null = null;

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly gl: WebGLRenderingContext) {}

  /** Null where there's no WebGL, or only a slow stand-in for it. */
  static make(): RockCard | null {
    // The tests' page has no elements to make.
    if (typeof document === "undefined" || typeof document.createElement !== "function") return null;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", { antialias: true, depth: false, failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    const card = new RockCard(canvas, gl);
    if (!card.setUp()) return null;
    // Asking for the context back is what stopping the event does; everything on the card is gone by then.
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      card.size = null;
    });
    canvas.addEventListener("webglcontextrestored", () => void card.setUp());
    return card;
  }

  /** The program and the buffer. False if the card won't have them. */
  private setUp(): boolean {
    const { gl } = this;
    const program = gl.createProgram();
    if (!program) return false;
    for (const [type, source] of [[gl.VERTEX_SHADER, CORNER_SHADER], [gl.FRAGMENT_SHADER, PIXEL_SHADER]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return false;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const spot = gl.getAttribLocation(program, "spot");
    const colour = gl.getAttribLocation(program, "colour");
    gl.enableVertexAttribArray(spot);
    gl.enableVertexAttribArray(colour);
    gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, CORNER_BYTES, 0);
    gl.vertexAttribPointer(colour, 4, gl.UNSIGNED_BYTE, true, CORNER_BYTES, 8);
    this.size = gl.getUniformLocation(program, "size");
    return this.size !== null;
  }

  draw(rocks: PlacedRock[], light: number, width: number, height: number): HTMLCanvasElement | null {
    const { gl, canvas, mesh } = this;
    if (!this.size || gl.isContextLost()) return null;
    // It only grows: renderers of different sizes take turns on it, and a new size is a new picture.
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    mesh.fill(rocks, light);
    // The picture's top left, which WebGL counts from the bottom.
    gl.viewport(0, canvas.height - height, width, height);
    gl.uniform2f(this.size, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.colours.subarray(0, mesh.corners * CORNER_BYTES), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.corners);
    return canvas;
  }
}

/** The page's one card, made when the first lit rock is drawn; null once it's known there is none. */
let card: RockCard | null | undefined;

/**
 * Every rock's faces, in order, on a see-through picture whose top left `width` by `height` is the
 * screen. Lay it down before anything else asks for one: it's the same picture every time. Null
 * when it can't be made just now.
 */
export function drawRockFaces(rocks: PlacedRock[], light: number, width: number, height: number): HTMLCanvasElement | null {
  if (card === undefined) card = RockCard.make();
  return card?.draw(rocks, light, width, height) ?? null;
}
