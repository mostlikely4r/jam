/**
 * How the demo reel draws a scene's pointers (`docs/demo-reel-plan.md`, step 2): on the live page and,
 * larger, in a recording for the phone.
 */
import type { LookFade } from "../look";
import type { Renderer } from "../render";
import type { SceneRun } from "./scene";

/** One variant's half of the picture: its world, its canvas and how it's drawn. */
export interface Pane {
  run: SceneRun;
  canvas: HTMLCanvasElement;
  renderer: Renderer;
  /** Turns the picture to colour if the scene's ship leaves home, as in the game. */
  fade: LookFade;
}

/** A pointer's ring, in pixels: wide enough to leave what it rings in sight. */
const RING = 24;

/** Draws a pane's world as it is now: `alpha` into the coming tick, `seconds` since the last drawing. */
export function drawPane(pane: Pane, alpha: number, seconds: number, size = 1): void {
  const { sim } = pane.run;
  pane.renderer.addEvents(sim.events);
  sim.events.length = 0;
  const { follow } = pane.run;
  if (pane.renderer.follow !== follow) pane.renderer.follow = follow;
  pane.renderer.stationStage = pane.run.stationStage;
  pane.fade.update(sim, seconds, true);
  pane.renderer.look = pane.fade.look;
  pane.renderer.draw(sim, alpha, seconds);
  drawPointers(pane, size);
}

/** Each pointer as a ring on its place and a line out to its label, `size` times the live page's. */
function drawPointers(pane: Pane, size: number): void {
  const ctx = pane.canvas.getContext("2d");
  if (!ctx) return;
  const width = pane.canvas.clientWidth;
  const height = pane.canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  const ring = RING * size;
  const away = 90 * size;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const pointer of pane.run.pointers()) {
    const at = pane.renderer.worldToScreen(pointer.x, pointer.y);
    if (at.x < 0 || at.y < 0 || at.x > width || at.y > height) continue;
    ctx.font = `600 ${22 * size}px system-ui, sans-serif`;
    const wide = ctx.measureText(pointer.label).width;
    // Up and to the left, unless that runs off the pane: a label that kept jumping sides as its
    // place crossed the middle would be hard to follow. Pulled in so the whole label stays on.
    const right = at.x < width * 0.3;
    const lx = right ? Math.min(at.x + away, width - 10 - wide) : Math.max(at.x - away, 10 + wide);
    const ly = at.y + (at.y < height * 0.25 ? 80 : -80) * size;
    ctx.strokeStyle = "#ffd27a";
    ctx.lineWidth = 2.5 * size;
    ctx.beginPath();
    ctx.arc(at.x, at.y, ring, 0, Math.PI * 2);
    const angle = Math.atan2(ly - at.y, lx - at.x);
    ctx.moveTo(at.x + Math.cos(angle) * ring, at.y + Math.sin(angle) * ring);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.textAlign = right ? "left" : "right";
    ctx.textBaseline = ly < at.y ? "bottom" : "top";
    ctx.lineWidth = 5 * size;
    ctx.strokeStyle = "#05070d";
    ctx.strokeText(pointer.label, lx, ly);
    ctx.fillStyle = "#ffd27a";
    ctx.fillText(pointer.label, lx, ly);
  }
  ctx.restore();
}
