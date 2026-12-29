/**
 * Lit rocks, cheap (`docs/first-colour-plan.md`, slice 1). A lit rock is some 15 faces, and as canvas
 * paths, a hundred rocks of them cost tens of milliseconds a frame. So the faces of every rock in view
 * go to the graphics card in one go, onto a see-through picture that the renderer lays over the
 * screen. They are worked out anew each frame, so nothing is cached and nothing pops or blurs.
 *
 * One WebGL canvas serves every `Renderer` on the page. Without WebGL, or while its context is lost,
 * `drawRockFaces` gives null and the renderer draws the faces as paths.
 */
import { faceTone, rockFaces, type RockFace } from "./litLook";
import { openGl, useProgram } from "./webgl";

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

  /** The rocks' faces in paint order, lit from the world angle `light`, by `strength` (0 is plain grey). */
  fill(rocks: PlacedRock[], light: number, strength = 1): void {
    this.corners = 0;
    for (const rock of rocks) {
      const faces = rockFaces(rock.shape);
      // The top face comes first: its ring may dent inward, so its fan can reach past it, and the sides cover that.
      const paint = (face: RockFace) => this.face(rock, face.points, faceTone(rock.grey, face, light - rock.angle, strength));
      for (const face of faces) if (!face.normal) paint(face);
      for (const face of faces) if (face.normal) paint(face);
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
  private readonly card = openGl({ antialias: true }, (gl) => this.setUp(gl));

  /** The program and the buffer. False if the card won't have them. */
  private setUp(gl: WebGLRenderingContext): boolean {
    const program = useProgram(gl, CORNER_SHADER, PIXEL_SHADER);
    if (!program) return false;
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

  draw(rocks: PlacedRock[], light: number, strength: number, width: number, height: number): HTMLCanvasElement | null {
    if (!this.card?.ready()) return null;
    const { mesh, card: { canvas, gl } } = this;
    // It only grows: renderers of different sizes take turns on it, and a new size is a new picture.
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    mesh.fill(rocks, light, strength);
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

/** The page's one card, made when the first lit rock is drawn. */
let card: RockCard | undefined;

/**
 * Every rock's faces, in order, on a see-through picture whose top left `width` by `height` is the
 * screen, lit by `strength` (0 is the rock's plain grey). Lay it down before anything else asks for one:
 * it's the same picture every time. Null when it can't be made just now.
 */
export function drawRockFaces(rocks: PlacedRock[], light: number, strength: number, width: number, height: number): HTMLCanvasElement | null {
  card ??= new RockCard();
  return card.draw(rocks, light, strength, width, height);
}
