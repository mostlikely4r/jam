/**
 * A scene of the demo reel (`docs/demo-reel-plan.md`, step 1): a small world on a fixed seed, set up
 * to show one built thing, with what to say and where to point while it plays. A dev tool: only the
 * reel page and the scene test read it, and the game never does.
 *
 * Each scene lives in its own file under `scenes/` and is listed in `scenes/index.ts`.
 */
import { TICK, type Ship, type Sim } from "../sim";
import type { Tuning } from "../tuning";

/** One short sentence, shown from `from` seconds into the scene until the next caption. */
export interface Caption {
  from: number;
  text: string;
}

/** Breaks a caption into lines no wider than `width`. */
export function wrap(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.length - 1;
    if (last >= 0 && measure(`${lines[last]} ${word}`) <= width) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** A labelled arrow at a place in the world, from `from` until `until` seconds into the scene. */
export interface Pointer {
  from: number;
  until: number;
  label: string;
  /** Where it points now, in world units, or null for nowhere this moment. */
  at(sim: Sim): { x: number; y: number } | null;
}

/** One way of drawing the scene: a label over its half, and the tuning that makes it different. */
export interface Variant {
  label: string;
  tuning: Partial<Tuning>;
}

export interface Scene {
  id: string;
  title: string;
  /** How long one showing lasts, 20 to 40 seconds. */
  seconds: number;
  captions: Caption[];
  pointers: Pointer[];
  /** One or two. Two are drawn side by side, from the same seed, so they move in step. */
  variants: Variant[];
  /** A new world for one showing, always from the same seed, with `tuning` laid over the scene's own. */
  make(tuning: Partial<Tuning>): Sim;
  /** Called before every step with the seconds since the showing began: the player's orders and keys. */
  act(sim: Sim, seconds: number): void;
  /** The ship the camera is on, where the scene moves it off the player's: null is the player's. */
  follow?(sim: Sim, seconds: number): Ship | null;
  /** Which of `STATION_STAGES` the station nearest the player is drawn as (`src/stationStages.ts`). Without it, as it is. */
  stationStage?(seconds: number): number;
  /** Whether the thing the scene is there to show has happened yet. Read by the scene test. */
  reached(sim: Sim): boolean;
}

/** One showing of a scene in one variant: its world and how far in it is. */
export class SceneRun {
  readonly sim: Sim;
  /** Seconds since the showing began, in whole ticks. */
  seconds = 0;

  constructor(
    readonly scene: Scene,
    readonly variant: Variant,
  ) {
    this.sim = scene.make(variant.tuning);
  }

  /** One tick: the scene's orders, then the world. */
  step(): void {
    this.scene.act(this.sim, this.seconds);
    this.sim.step();
    this.seconds += TICK;
  }

  /** The ship to draw round, or null for the player's. */
  get follow(): Ship | null {
    return this.scene.follow?.(this.sim, this.seconds) ?? null;
  }

  /** The stage to draw the nearest station as. */
  get stationStage(): number {
    return this.scene.stationStage?.(this.seconds) ?? 0;
  }

  get over(): boolean {
    return this.seconds >= this.scene.seconds;
  }

  /** The caption showing now, or null before the first. */
  caption(): string | null {
    let text: string | null = null;
    for (const caption of this.scene.captions) if (caption.from <= this.seconds) text = caption.text;
    return text;
  }

  /** The pointers showing now, with where each points; one pointing nowhere is left out. */
  pointers(): { label: string; x: number; y: number }[] {
    const shown: { label: string; x: number; y: number }[] = [];
    for (const pointer of this.scene.pointers) {
      if (this.seconds < pointer.from || this.seconds >= pointer.until) continue;
      const at = pointer.at(this.sim);
      if (at) shown.push({ label: pointer.label, ...at });
    }
    return shown;
  }
}

/**
 * A place kept where it was in the ship's frame (a field that drifts and turns), so a pointer at
 * something left behind (a gap in a trail, a puff) stays on it as the field carries it on.
 */
export interface FrameMark {
  frame: { x: number; y: number; rotation?: number };
  /** In the frame's own turn, from its middle. */
  dx: number;
  dy: number;
}

/** Marks where `x, y` is now in the frame that carries the player's ship. */
export function markInFrame(sim: Sim, x: number, y: number): FrameMark {
  const frame = sim.ship.frame;
  const turn = -("rotation" in frame ? frame.rotation : 0);
  const rx = x - frame.x;
  const ry = y - frame.y;
  return { frame, dx: rx * Math.cos(turn) - ry * Math.sin(turn), dy: rx * Math.sin(turn) + ry * Math.cos(turn) };
}

/** Where a mark is now, carried with its frame. */
export function markNow(mark: FrameMark): { x: number; y: number } {
  const turn = mark.frame.rotation ?? 0;
  return {
    x: mark.frame.x + mark.dx * Math.cos(turn) - mark.dy * Math.sin(turn),
    y: mark.frame.y + mark.dx * Math.sin(turn) + mark.dy * Math.cos(turn),
  };
}

/** The tuning every scene starts from: a quiet world, nothing in it but what the scene shows. */
export const QUIET: Partial<Tuning> = {
  pirates: 0,
  defenders: 0,
  trafficRacers: 0,
  trafficFloaters: 0,
  testDrones: 0,
  haulers: false,
  chatter: false,
  showPoiZones: false,
  showTraffic: false,
  dragAbsolute: true,
};

/** Per world, what a scene keeps between ticks. Worlds are made fresh for every showing. */
export function sceneState<T>(fresh: () => T): (sim: Sim) => T {
  const states = new WeakMap<Sim, T>();
  return (sim) => {
    let state = states.get(sim);
    if (!state) {
      state = fresh();
      states.set(sim, state);
    }
    return state;
  };
}
