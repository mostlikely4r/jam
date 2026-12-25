/**
 * Which pieces of a watch run are worth keeping (`docs/watch-mode-plan.md`, step 6). Plain rules, shared by
 * the page that records (`./clips.ts`) and the dev server that keeps the files (`./clipStore.ts`).
 */
import type { Moment, MomentKind } from "./watch";

/** How long a piece is, in seconds. */
export const PIECE_SECONDS = 20;
/** What a moment's clip must have before and after it: near the edge of a piece, the next one is kept too. */
export const LEAD = 5;
export const TAIL = 5;
/** A run's reel is at most this long, in seconds. */
export const REEL_SECONDS = 600;
/** How many runs keep their clips. */
export const REELS_KEPT = 5;
/** A run's id, which its files' names start with: `run-20261225-143005-1234`. */
export const REEL_ID = /^run-\d{8}-\d{6}-\d+$/;

/** One kept piece. Times are seconds into the run. */
export interface Clip {
  file: string;
  from: number;
  until: number;
  /** How long the video is. */
  seconds: number;
  moments: Moment[];
}

/** What's kept beside a run's clips, as `<run id>.json`. vibeview reads it. */
export interface ReelNote {
  run: string;
  seed: number;
  hull: string;
  /** When it was recorded, ISO, and the commit it ran on. */
  date: string;
  commit: string | null;
  /** In order of time. */
  clips: Clip[];
  /** How often each kind of moment came by on camera, the dropped clips' too: what's rare in this run. */
  counts: Partial<Record<MomentKind, number>>;
  /** The latest moments counted: one between two pieces comes with both, also when the first was dropped. */
  counted: string[];
}

/** The moments a piece shows, or leads up to, or sees the end of. None: it isn't worth keeping. */
export function momentsOf(from: number, until: number, moments: readonly Moment[]): Moment[] {
  return moments.filter(({ at }) => at + TAIL >= from && at - LEAD <= until);
}

/** The clips that fit in a reel: the rarest kinds of moment first, and of equals the latest. In order of time. */
export function fitReel(clips: readonly Clip[], counts: ReelNote["counts"], most = REEL_SECONDS): Clip[] {
  const rarity = (clip: Clip) => Math.min(...clip.moments.map(({ kind }) => counts[kind] ?? 0));
  const kept: Clip[] = [];
  let total = 0;
  for (const clip of [...clips].sort((a, b) => rarity(a) - rarity(b) || b.from - a.from)) {
    if (total + clip.seconds > most) break;
    total += clip.seconds;
    kept.push(clip);
  }
  return kept.sort((a, b) => a.from - b.from);
}
