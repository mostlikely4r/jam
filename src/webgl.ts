/**
 * A WebGL canvas of its own for something drawn on the graphics card and then laid on the screen as a
 * picture: the rocks (`rockLayer.ts`) and the sky (`sky.ts`). It looks after having no WebGL, and after
 * a context that is lost and comes back.
 */
export interface GlCanvas {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  /** Whether it can be drawn on now: false while its context is lost. */
  ready(): boolean;
}

/**
 * Makes one, or null where there's no WebGL, or only a slow stand-in for it. `setUp` puts everything
 * it needs on the card and says whether that worked; it runs again when a lost context comes back.
 */
export function openGl(options: WebGLContextAttributes, setUp: (gl: WebGLRenderingContext) => boolean): GlCanvas | null {
  // The tests' page has no elements to make.
  if (typeof document === "undefined" || typeof document.createElement !== "function") return null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { depth: false, failIfMajorPerformanceCaveat: true, ...options });
  if (!gl || !setUp(gl)) return null;
  let whole = true;
  canvas.addEventListener("webglcontextlost", (event) => {
    // Stopping the event is how a page asks for its context back.
    event.preventDefault();
    whole = false;
  });
  canvas.addEventListener("webglcontextrestored", () => (whole = setUp(gl)));
  return { canvas, gl, ready: () => whole && !gl.isContextLost() };
}

/** A program from its two shaders, in use; null if the card won't have it. */
export function useProgram(gl: WebGLRenderingContext, vertex: string, fragment: string): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  return program;
}
