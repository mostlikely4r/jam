import { FollowCam, WRECK_FADE_SECONDS, WRECK_WATCH_SECONDS } from "./followCam";
import type { FighterPilot, DronePilot } from "./pilot";
import type { ThrusterId } from "./tuning";
import { DEFAULT_BROKEN_AT, facing, hullEdge, hullMax, hullMounts, hullPods, hullsFor, newFitting, tankCapacity, tractorMounts, turretGunId, turretMounts, works, type Module } from "./fitting";
import { footprint, gridRect, type Rect } from "./grid";
import { blockSize, type LooseBlock } from "./looseBay";
import { builtShare, isBuilt } from "./construction";
import { isItem, partOf } from "./parts";
import { isOreItem } from "./items";
import { pickOf } from "./programs";
import { relativeLine, willCollide, type Motion } from "./relative";
import { FIRE_RAYS, frontToward } from "./fire";
import { cloudAt, cloudBanks, cloudPuffs, cloudStops, cloudStrength, strengthAt, type CloudPuff } from "./clouds";
import { bayBoxes, type BayBox, colorOf, drawFrost, drawTurret, drawVectorShip, hullTint, mix, setArtLight, setArtState, setArtTime } from "./shipArt";
import { DEFAULT_LIGHT, faceTone, rockFaces } from "./litLook";
import { PLAIN, type Look } from "./look";
import { SKIES, skyOver, type Flavour, type SkyColors } from "./skies";
import { Sky } from "./sky";
import { drawRockFaces, overEarlier, type PlacedRock } from "./rockLayer";
import { breath, Exhaust, glowColor, nozzles, plumePixels, plumeSize, PUFF_COLOR, type Color } from "./exhaust";
import { arrivingPiece, shownPieces, stationPieces } from "./stationPieces";
import { armBerth, MOUTH_MOVES, onStage, realStage } from "./stationStages";
import { type BerthLook, drawDepositArt, drawPirateBaseArt, drawStationArt, type InteriorLook, type RingLook } from "./stationArt";
import { holdApproach, shipArtState, stationArtState, SpinMemory, WarmMemory, type ArtState, type HeldApproach } from "./artState";
import { haulerPods, PodBoard, podLayout } from "./pods";
import { canvasTip } from "./tooltip";
import {
  BLACK_MARKET_LENGTH,
  BLACK_MARKET_WIDTH,
  BLOCK_RADIUS,
  bodyAt,
  DEPOSIT_FRAME,
  DEPOSIT_HALF,
  berthsOf,
  PIRATE_BASE_RADIUS,
  Sim,
  SHIP_RADIUS,
  shipReach,
  mountSpot,
  STATION_HALF,
  working,
  zoneOf,
  ringOf,
  TICK,
  targetSpot,
  isBlock,
  type Base,
  type FrameBody,
  type Poi,
  type PoiReading,
  type Ship,
  type SimEvent,
  type PodFlight,
  type Targetable,
  type CloudSpec,
} from "./sim";

/** Under this many pixels across on screen, a rock whose faces are paths draws flat even with the light on (`docs/working-look-plan.md`, step 2). */
const ROCK_LIT_MIN_PIXELS = 8;
/** A rock's own grey, by its tier. */
const rockGrey = (tier: number): [number, number, number] => (tier === 2 ? [60, 66, 78] : tier === 1 ? [74, 80, 93] : [90, 96, 109]);
/** How often a damaged part sparks, as the share of frames it does. A broken one sparks every frame. */
const DAMAGED_SPARKS = 0.08;
/** A trail's layers, wide and soft to thin: width against the ribbon's, alpha, and whether it is the pale core. */
/** How finely a trail's brightness is stepped, so segments alike share one fill. */
const TRAIL_SHADES = 64;
const TRAIL_LAYERS: readonly (readonly [number, number, boolean])[] = [
  [1.5, 0.1, false],
  [0.55, 0.24, false],
  [0.17, 0.5, true],
];
/** How long one pulse of a fuel call's ring takes to spread out, in milliseconds. */
const FUEL_CALL_PULSE_MS = 1600;
const ORE_COLORS = ["#ff9d5c", "#6fe0c8", "#e9d36a"];

/** An empty pod place's cradle: dark deck, two low rails and a clamp at each side. */
function drawPodCradle(ctx: CanvasRenderingContext2D, pod: { x: number; y: number; w: number; h: number }, r: number): void {
  const x = pod.x * r;
  const y = pod.y * r;
  const w = pod.w * r;
  const h = pod.h * r;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(14,18,28,0.88)";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.08);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,132,150,0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = "rgba(160,172,190,0.55)";
  ctx.lineWidth = Math.max(1, w * 0.055);
  for (const side of [-1, 1]) {
    const yy = side * h * 0.3;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + w * 0.15, yy);
    ctx.lineTo(w / 2 - w * 0.15, yy);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(178,190,208,0.65)";
  const cw = w * 0.11;
  const ch = h * 0.55;
  for (const side of [-1, 1]) ctx.fillRect(side * (w / 2 - cw * 0.6) - cw / 2, -ch / 2, cw, ch);
  ctx.restore();
}

/** One cargo pod, in its item's colour, on its place or sliding there. */
function drawPod(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string): void {
  ctx.save();
  ctx.translate(x, y);
  const radius = Math.min(w, h) * 0.2;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = "rgba(10,14,22,0.55)";
  ctx.lineWidth = Math.max(1.2, w * 0.07);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.beginPath();
  ctx.roundRect(-w / 2 + w * 0.16, -h / 2 + h * 0.1, w * 0.68, h * 0.14, radius * 0.5);
  ctx.fill();
  ctx.restore();
}
/**
 * Each look's puffs or specks, worked out once: the same look is drawn the same every frame. Keyed
 * and seeded by the cloud's id and the look's place in it, so two looks of a kind don't overlap.
 */
const cloudInsides = new Map<string, CloudPuff[]>();
function cloudInside(cloud: CloudSpec, index: number): CloudPuff[] {
  const kind = cloud.looks[index].kind;
  const seed = `${cloud.id}:${index}`;
  const key = `${seed}:${kind}`;
  let inside = cloudInsides.get(key);
  if (!inside) {
    inside = cloudPuffs(seed, kind);
    cloudInsides.set(key, inside);
  }
  return inside;
}
/** How much of its opacity a grit look's glow gets: its specks are what you see (`docs/cloud-hazards-plan.md`). */
const GRIT_GLOW = 0.3;
/** Seconds between one grit speck's glints. */
const GRIT_GLINT_PERIOD = 5;
/** How much of that a glint lasts. */
const GRIT_GLINT_SHARE = 0.06;
/** How many grit streaks a ship sees at a full cloud. */
const GRIT_STREAKS = 28;
/** How many near misses at most spark off a ship's leading edge at the safe speed and a full cloud. */
const GRIT_MISSES = 4;
/** From this share of the safe speed, near misses start. */
const GRIT_NEAR = 0.8;
/** How fast grit drifts on its own, in world units a second: what a ship sitting still sees. */
const GRIT_DRIFT_SPEED = 10;
/** How far round a ship grit streaks are drawn, in world units. */
const GRIT_STREAK_RANGE = SHIP_RADIUS * 6;
/** Radians a second an ice crystal turns, and how fast it twinkles (`docs/cloud-hazards-plan.md`, step 2). */
const ICE_TURN = 0.35;
const ICE_TWINKLE = 1.8;
/** How many pieces each ray's stretch of a fire's front is broken into when drawn, so its edge is ragged. */
const FIRE_SUBDIVIDE = 4;
/** Each ship's own seed for its streaks, kept only here: the sim has no part in it. */
const gritSeeds = new WeakMap<Ship, number>();
function gritSeed(ship: Ship): number {
  let seed = gritSeeds.get(ship);
  if (seed === undefined) {
    seed = (Math.random() * 4294967296) >>> 0;
    gritSeeds.set(ship, seed);
  }
  return seed;
}
/** A number from 0 to 1 that is always the same for the same three numbers. */
function hash01(seed: number, a: number, b: number): number {
  let h = Math.imul(seed ^ Math.imul(a + 0x9e3779b9, 0x85ebca6b), 0xc2b2ae35) ^ Math.imul(b + 0x27d4eb2f, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** How long the mark where a pirate was last seen takes to fade away. */
const GHOST_MILLISECONDS = 30000;
const PING_SECONDS = 1.4;
/** After a wreck the view stays on it, fades to black, and fades back in on the rebuilt ship. */
/** The colour of a destination arrow, by the kind of thing pinned. `space` is the neutral one. */
const POINTER_COLORS: Record<string, string> = {
  field: "#8fb4ff",
  station: "#8fe3a1",
  "pirate base": "#d06a5a",
  deposit: "#d8a860",
  planet: "#6a90c8",
  star: "#e8c860",
  space: "#a8adb8",
};
const POINTER_NEUTRAL = "#a8adb8";
/** The full-hold flash: the station arrow saying come and sell. */
const POINTER_HOME_FLASH = "#f4fff6";
const POINTER_HOME = "#8fe3a1";
/** How near an arrow the mouse has to be, in screen pixels, for its tooltip. Its word counts too. */
const POINTER_HOVER = 22;
/** A ping from off screen: how long it shows, how deep it reaches in and how much of the edge it covers, as shares of the screen, and how far off its direction may be. */
const EDGE_PING_SECONDS = 2;
const EDGE_PING_DEPTH = 0.1;
const EDGE_PING_SPAN = 0.45;
const EDGE_PING_SPREAD = Math.PI / 3;
const GUARD_RADIUS = 16;
/** The circle a station's refinery takes a whole rock on: big enough for the biggest rock. */
const REFINERY_PAD = 72;
const GUARD_BARREL = 30;
const DRONE_COLOR = [180, 200, 120];
const OWNED_DRONE_COLOR = [120, 190, 255];
const TRAFFIC_COLOR = [150, 155, 165];
/** A lane hauler: a warm freighter tan, so it reads apart from the grey traffic. */
const HAULER_COLOR = [196, 170, 120];
const ORDER_COLOR = "rgba(143, 180, 255, 0.8)";
/** The order's circle at its destination, in world units. */
export const ORDER_RING = 12;
/** What a right drag started on. */
export type DragStart = "ship" | "destination" | "space";
/** The circle around the ship for a facing, in world units. */
const ORDER_SHIP_RING = 30;
const PIRATE_COLOR = [235, 90, 80];
const DEFENDER_COLOR = [110, 235, 170];
/** The hollow marker shows the distance this many seconds ahead at the current closing speed. */
const MARKER_LOOK_SECONDS = 3;
const MARKER_SCALE = 14;
const MARKER_MAX_OFFSET = 90;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

/** A short word in the world that rises and fades: a refinery's credits coming in. */
interface Float {
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

interface Star {
  x: number;
  y: number;
  depth: number;
}

/** A speck of dust: still in whatever carries the ship, so it shows the ship's own motion. */
interface Mote {
  x: number;
  y: number;
  /** Below 1 it moves slower than the world, which reads as further off. */
  depth: number;
  bright: number;
}

const MOTES = 140;
/** How much of a second's motion each speck smears into a streak. */
const DUST_STREAK = 1 / 30;

const PLANET_MARKS = 1500;

/** How each kind of body looks, until they get looks of their own. */
const BODY_LOOKS: Record<string, { ground: string; dark: string; light: string; haze: string; glow: number }> = {
  star: { ground: "#f4c55a", dark: "rgba(200, 120, 30, 0.35)", light: "rgba(255, 240, 180, 0.35)", haze: "rgba(255, 200, 90, 0.5)", glow: 1.3 },
  planet: { ground: "#20344f", dark: "rgba(12, 24, 42, 0.45)", light: "rgba(70, 105, 150, 0.22)", haze: "rgba(120, 170, 235, 0.4)", glow: 1.04 },
  moon: { ground: "#3a3f48", dark: "rgba(20, 22, 28, 0.45)", light: "rgba(120, 128, 140, 0.25)", haze: "rgba(170, 178, 192, 0.2)", glow: 1.02 },
  asteroid: { ground: "#4a4036", dark: "rgba(25, 20, 15, 0.45)", light: "rgba(130, 115, 95, 0.25)", haze: "rgba(0, 0, 0, 0)", glow: 1.01 },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mod(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/** Where an arrow's nose is on the screen, and the word it says beside it. */
interface Arrow {
  nose: { x: number; y: number };
  /** The word's middle, and how far it reaches each side of it. */
  word: { x: number; y: number; halfWidth: number };
}

/** An arrow with something to name, which is what a tooltip needs: the two indicators. */
interface NamedArrow extends Arrow {
  /** What the arrow says. */
  label: string;
  /** The name of what it points at. */
  name: string;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private floats: Float[] = [];
  /** `bend` turns an off-screen ping's direction a little, so it says roughly where, not exactly. */
  private pings: { speaker: Ship | null; x: number; y: number; mayday: boolean; age: number; bend: number }[] = [];
  /** Where the player last saw each pirate, in the axes of what it was near. */
  private ghosts = new WeakMap<Ship, { poi: Poi; x: number; y: number; seenAt: number }>();
  /**
   * How far each ship's own lights are into their cycle: made up the first time it's drawn, so ships
   * of one hull blink out of step, and kept as long as the ship lives. Never saved: a loaded game
   * simply gets new ones, which nobody can tell apart.
   */
  private phases = new WeakMap<Ship, number>();
  /**
   * What each ship's state-driven shapes remember between frames: the approach it last showed and
   * until when it holds, and where its driven spins have got to. Never saved, as the phases aren't.
   */
  private artMemory = new WeakMap<Ship, { approach?: HeldApproach; spins: SpinMemory; warm: WarmMemory }>();
  /** Each ship's pod places over time, for pods sliding in or out at a berth (`docs/working-look-plan.md`, step 3). */
  private podBoards = new WeakMap<Ship, PodBoard>();
  private stars: Star[] = [];
  private motes: Mote[] = [];
  /** Where the marks on a body's ground are, as shares of its radius. */
  private planetMarks: { angle: number; distance: number; size: number; light: boolean }[] = [];
  private flash = 0;
  /** Shows what strangers shouldn't need: pointers to every ship. */
  dev = false;
  /**
   * Dev only: how much of the station nearest the player shows outside, 0 its bare frame to 1
   * everything it has (`docs/working-look-plan.md`, step 6). Drawing only: never saved, and the sim
   * doesn't know.
   */
  stationShown = 1;
  /**
   * Dev only: which of `STATION_STAGES` the station nearest the player is drawn as, 0 as it is
   * (Q-150). Drawing only, as `stationShown` is.
   */
  stationStage = 0;
  /** The player's wreck, watched for a moment before the view returns to the rebuilt ship. */
  private wreck: { x: number; y: number; age: number } | null = null;
  /** Which way the escape pod points: the way it last moved. */
  private podAngle = 0;
  /** How ships and their parts are drawn: a player setting (V), while the look is being chosen. */
  /** The world being drawn, for details drawn deep inside. */
  private sim: Sim | null = null;
  /** Whether the player is watching their wreck, and shouldn't be flying. */
  get watchingWreck(): boolean {
    return this.wreck !== null && this.wreck.age < WRECK_WATCH_SECONDS + WRECK_FADE_SECONDS;
  }
  private view = { camX: 0, camY: 0, scale: 1, dpr: 1, width: 0, height: 0 };
  private cam: FollowCam | null = null;
  /**
   * The ship the camera is on, or null for the player's (`docs/watch-mode-plan.md`, step 2). One that
   * is lost is watched for as long as the player's own wreck is, then this is null again.
   */
  get follow(): Ship | null {
    return this.cam?.ship ?? null;
  }
  set follow(ship: Ship | null) {
    if (ship !== this.follow) this.cam = ship && new FollowCam(ship);
  }
  /**
   * How far the picture has come from plain to the new look (`docs/first-colour-plan.md`). The switches
   * `litLook`, `realFlames` and `colouredSky` put their part of it at full, whatever this says.
   */
  look: Look = PLAIN;
  /** How strong the light and the flames are this frame, on the player's ship and on everything else. */
  private lit = { own: 0, world: 0 };
  private flames = { own: 0, world: 0 };
  private readonly sky = new Sky();
  /** Dev: this sky everywhere, whatever the place's own. Null is as the world says. */
  skyEverywhere: Flavour | null = null;
  /**
   * Where the light comes from this frame, as a world angle, or null with no light on at all
   * (`docs/working-look-plan.md`, step 1): from the view's middle toward the nearest star, worked out
   * once a frame so everything on screen agrees; from the upper left with no star.
   */
  private light: number | null = null;
  /** Trails, lingering jets and drifting puffs, with `realFlames` on (`docs/real-flames-plan.md`). Never saved. */
  private exhaust = new Exhaust();
  /** Plume pictures and glows, made once per colour. */
  private plumes = new Map<string, HTMLCanvasElement>();
  private glows = new Map<string, HTMLCanvasElement>();
  /** The sim time being drawn this frame: `sim.now` less the part of a tick still to come. */
  private drawnNow = 0;
  /** Whether tanks are in play this frame: the fuel switch is on. */
  private showFuel = false;
  /** Where each station came out this frame, so its tooltip can be found from the pointer. */
  private stationSpots: { base: Base; x: number; y: number; rotation: number }[] = [];
  /** A right drag in progress, in screen pixels, for its preview. */
  drag: {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    on: DragStart;
    dragged: boolean;
  } | null = null;
  /** A left drag in progress, in screen pixels: the box selection's preview. */
  selectBox: { fromX: number; fromY: number; toX: number; toY: number } | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    for (let i = 0; i < 260; i++) {
      this.stars.push({
        x: Math.random() * 4000,
        y: Math.random() * 4000,
        depth: 0.08 + Math.random() * 0.35,
      });
    }
    for (let i = 0; i < MOTES; i++) {
      this.motes.push({ x: Math.random(), y: Math.random(), depth: 0.45 + Math.random() * 0.55, bright: 0.25 + Math.random() * 0.5 });
    }
    for (let i = 0; i < PLANET_MARKS; i++) {
      const size = 0.004 + Math.random() * Math.random() * 0.05;
      this.planetMarks.push({
        angle: Math.random() * Math.PI * 2,
        distance: Math.sqrt(Math.random()) * (1 - size),
        size,
        light: Math.random() < 0.4,
      });
    }
  }

  /**
   * What the last drawn frame showed: the camera's centre and how far the screen reaches from
   * it to a corner, in world units. Before the first frame, nothing.
   */
  viewArea(): { x: number; y: number; reach: number } | null {
    const { camX, camY, scale, width, height } = this.view;
    if (width <= 0 || height <= 0) return null;
    return { x: camX, y: camY, reach: Math.hypot(width, height) / 2 / scale };
  }

  /** The world position under a point on the screen, as of the last drawn frame. */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const { camX, camY, scale, dpr, width, height } = this.view;
    return {
      x: camX + (clientX * dpr - width / 2) / scale,
      y: camY + (clientY * dpr - height / 2) / scale,
    };
  }

  /** Where a world position is on the screen, as of the last drawn frame. */
  worldToScreen(x: number, y: number): { x: number; y: number } {
    const { camX, camY, scale, dpr, width, height } = this.view;
    return {
      x: ((x - camX) * scale + width / 2) / dpr,
      y: ((y - camY) * scale + height / 2) / dpr,
    };
  }

  /**
   * A ring that grows from whoever just spoke on the radio. From off screen, the edge of a
   * big ring reaches in from roughly that side instead.
   */
  addPing(line: { speaker: Ship | null; x: number; y: number; mayday: boolean }): void {
    const { speaker, x, y, mayday } = line;
    this.pings.push({ speaker, x, y, mayday, age: 0, bend: (Math.random() - 0.5) * EDGE_PING_SPREAD });
  }

  addEvents(events: SimEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case "hit":
          this.burst(event.x, event.y, 4, "#ffd9a0", 110, 0.22, 2);
          break;
        case "break":
          this.burst(event.x, event.y, Math.round(event.radius / 2) + 6, "#9aa3b2", 150, 0.6, 3);
          break;
        case "pickup":
          this.burst(event.x, event.y, 6, ORE_COLORS[event.kind], 90, 0.3, 2);
          break;
        case "sale":
          this.burst(event.x, event.y, 5, "#8fe3a1", 110, 0.35, 2);
          break;
        case "payout":
          this.burst(event.x, event.y, 3, "#ffd479", 70, 0.3, 2);
          if (event.amount > 0) {
            const life = 1.2;
            this.floats.push({ x: event.x, y: event.y, text: `+${event.amount}`, life, maxLife: life, color: "#ffd479" });
          }
          break;
        case "outOfAmmo": {
          // Floats up from the ship once, the way a refinery's payout shows where it was paid.
          const life = 2;
          this.floats.push({ x: event.x, y: event.y, text: "Out of ammo", life, maxLife: life, color: "#e88a8a" });
          break;
        }
        case "dry":
          break;
        case "reload": {
          // A short word over the ship while a gun takes a box from the bay (`docs/gun-box-plan.md`).
          const life = 1;
          this.floats.push({ x: event.x, y: event.y, text: "Reloading", life, maxLife: life, color: "#9aa6bd" });
          break;
        }
        case "bayNote": {
          const life = 1.6;
          this.floats.push({ x: event.x, y: event.y, text: event.text, life, maxLife: life, color: "#f0d86a" });
          break;
        }
        case "grit":
          // A micro asteroid's hit: a bright spark where it lands, as a rock knock gives.
          this.burst(event.x, event.y, 9, "#fff1c4", 180, 0.35, 1.6);
          if (event.player && !this.cam) this.flash = Math.min(0.5, this.flash + event.damage / 80);
          break;
        case "ignite":
          // Flammable cloud catching at the muzzle (`docs/cloud-hazards-plan.md`, step 3).
          this.burst(event.x, event.y, 16, "#ffb347", 140, 0.6, 2.2);
          break;
        case "misfire":
          // A cold gun's misfire: a small puff of frost at the muzzle, and no shot (`docs/cloud-hazards-plan.md`, step 2).
          this.burst(event.x, event.y, 4, "#d8f0ff", 55, 0.3, 1.4);
          break;
        case "impact":
          this.burst(event.x, event.y, 10, "#ff7a5c", 200, 0.4, 2);
          if (event.player && !this.cam) this.flash = Math.min(0.5, this.flash + event.damage / 50);
          break;
        case "wreck":
          this.burst(event.x, event.y, 50, "#ffb36b", 320, 1, 3);
          // With the camera on another ship, the player's wreck is news and not the view.
          if (event.player && !this.cam) {
            this.flash = 0.7;
            // With a pod out the view is already riding it: no wreck to watch, no fade.
            if (!this.sim?.down) this.wreck = { x: event.x, y: event.y, age: 0 };
          }
          break;
        case "shot":
          break;
      }
    }
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    life: number,
    size: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const dir = Math.random() * Math.PI * 2;
      const velocity = speed * (0.3 + Math.random() * 0.7);
      const particleLife = life * (0.5 + Math.random() * 0.5);
      this.particles.push({
        x,
        y,
        vx: Math.cos(dir) * velocity,
        vy: Math.sin(dir) * velocity,
        life: particleLife,
        maxLife: particleLife,
        color,
        size,
      });
    }
  }

  /** `alpha` is how far the display sits between the last two simulation ticks. */
  draw(sim: Sim, alpha: number, frameSeconds: number, pointer: { x: number; y: number } | null = null): void {
    const { ctx, canvas } = this;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * dpr);
    const height = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const { ship, tuning } = sim;
    this.showFuel = tuning.fuel;
    const shipX = lerp(ship.px, ship.x, alpha);
    const shipY = lerp(ship.py, ship.y, alpha);
    // A new game, or a load, remembers no exhaust from the last one.
    if (sim !== this.sim) this.exhaust.clear();
    this.sim = sim;
    this.drawnNow = sim.now - (1 - alpha) * TICK;
    const { look } = this;
    this.lit = tuning.litLook ? { own: 1, world: 1 } : { own: look.own, world: look.world };
    this.flames = tuning.realFlames ? { own: 1, world: 1 } : { own: look.own, world: look.world };
    const flaming = this.flames.own > 0 || this.flames.world > 0;
    if (!flaming) this.exhaust.clear();
    else this.exhaust.prune(this.drawnNow, tuning.trailSeconds);
    if (this.wreck) this.wreck.age += frameSeconds;
    if (this.wreck && this.wreck.age > WRECK_WATCH_SECONDS + WRECK_FADE_SECONDS * 2) this.wreck = null;
    const onWreck = this.wreck !== null && this.wreck.age < WRECK_WATCH_SECONDS + WRECK_FADE_SECONDS;
    // The view rides with the escape pod from the tick it pops out until there's a new ship.
    if (this.cam && !this.cam.update(sim, frameSeconds)) this.cam = null;
    const followed = this.cam;
    const at = followed?.spot(alpha, tuning.lookahead);
    const pod = sim.podView;
    const podX = pod ? lerp(pod.px, pod.x, alpha) : 0;
    const podY = pod ? lerp(pod.py, pod.y, alpha) : 0;
    const camX = at ? at.x : onWreck ? this.wreck!.x : pod ? podX : shipX + ship.vx * tuning.lookahead;
    const camY = at ? at.y : onWreck ? this.wreck!.y : pod ? podY : shipY + ship.vy * tuning.lookahead;
    const scale = tuning.zoom * dpr;
    this.view = { camX, camY, scale, dpr, width, height };
    const sky = tuning.colouredSky ? 1 : look.sky;
    const lit = this.lit.own > 0 || this.lit.world > 0;
    const light = lit || sky > 0 ? this.lightAt(sim, camX, camY, alpha) : DEFAULT_LIGHT;
    this.light = lit ? light : null;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, 0, width, height);
    this.sky.draw(ctx, width, height, { x: camX, y: camY, light, brightness: tuning.skyBrightness, colors: this.skyColors(sim, camX, camY, alpha) }, sky, frameSeconds);
    this.drawStars(width, height, dpr);
    // Riding the pod, the dust streams past at the pod's speed.
    const moving = followed ? (followed.lost ? null : followed.ship) : onWreck ? null : pod ?? ship;
    this.drawDust(followed?.ship ?? ship, camX, camY, scale, width, height, dpr, alpha, moving);

    ctx.setTransform(scale, 0, 0, scale, width / 2 - camX * scale, height / 2 - camY * scale);
    const halfW = width / 2 / scale + 80;
    const halfH = height / 2 / scale + 80;
    const visible = (x: number, y: number, r: number) =>
      Math.abs(x - camX) < halfW + r && Math.abs(y - camY) < halfH + r;

    this.drawBodies(sim, alpha, visible);
    this.drawClouds(sim, alpha, "back", visible);
    // Trails go under stations, rocks and ships, so one never hides something to click.
    if (flaming) this.drawTrails(sim, alpha, visible);
    this.stationSpots = [];
    this.findRoofed(sim);
    for (const base of sim.bases) this.drawStation(sim, base, alpha);
    this.drawDeposits(sim, alpha);
    this.drawBlockPads(sim, alpha);
    this.drawBlocks(sim, alpha, visible);
    this.drawBlockSite(sim);
    this.drawGuards(sim, alpha);
    this.drawBlackMarket(sim, alpha);
    this.drawPirateBase(sim, alpha);
    if (tuning.showPoiZones) this.drawPoiZones(sim, alpha);
    this.drawClickTarget(sim, alpha);
    // The clamp arms go under the rocks they hold, so only the gap between shows.
    for (const other of sim.ships) this.drawClamp(sim, other, alpha);
    this.drawRocks(sim, alpha, visible);
    for (const base of sim.bases) this.drawRefinery(sim, base, alpha);
    this.drawOres(sim, alpha, visible);
    this.drawLoot(sim, alpha, visible);
    this.drawShots(sim, alpha);
    this.drawPings(alpha, frameSeconds);
    this.updateParticles(frameSeconds);
    this.drawFloats(frameSeconds);
    this.drawTractor(sim, ship, shipX, shipY, alpha, true);
    this.drawFuelBeams(sim, alpha);
    // Every other ship that pulls ore draws the same lines to what its beam has caught, traffic
    // included; the faint cone at full range stays the player's own (S-45, I-2).
    for (const other of sim.ships) {
      if (other === ship) continue;
      this.drawTractor(sim, other, lerp(other.px, other.x, alpha), lerp(other.py, other.y, alpha), alpha, false);
    }
    // Puffs from small thrusters drift under the ships that blew them.
    if (flaming) this.drawPuffs(alpha);
    for (const pilot of sim.traffic) {
      // A trip record is always far out of view: nothing to draw.
      if (pilot.record) continue;
      const other = pilot.ship;
      const x = lerp(other.px, other.x, alpha);
      const y = lerp(other.py, other.y, alpha);
      this.drawShip(other, x, y, alpha, TRAFFIC_COLOR);
      if (tuning.showTraffic) this.drawTask(sim, pilot, x, y, "#a8adb8");
    }
    // Lane haulers are always flown (`farside.ts`): drawn like traffic, in their own colour.
    for (const pilot of sim.laneHaulers) {
      const other = pilot.ship;
      const x = lerp(other.px, other.x, alpha);
      const y = lerp(other.py, other.y, alpha);
      this.drawShip(other, x, y, alpha, HAULER_COLOR);
      if (tuning.showTraffic) this.drawTask(sim, pilot, x, y, "#d8c08a");
    }
    for (const pilot of sim.fighters) if (!pilot.record) this.drawFighter(sim, pilot, alpha);
    for (const drone of sim.drones) this.drawDrone(sim, drone, alpha);
    // Bay drones (`docs/drone-bay-plan.md`): small ships of the player's colour family.
    for (const pilot of sim.bayDrones) this.drawShip(pilot.ship, lerp(pilot.ship.px, pilot.ship.x, alpha), lerp(pilot.ship.py, pilot.ship.y, alpha), alpha, OWNED_DRONE_COLOR, false);
    if (!sim.down?.exploded) this.drawShip(ship, shipX, shipY, alpha, [200, 215, 235]);
    this.drawNote(sim, shipX, shipY);
    this.drawFuelCall(sim, shipX, shipY);
    if (sim.down && sim.down.stage === "pod") this.drawPod(sim.down, alpha);
    // Lost NPCs' pods on their way home; one out of view is a record, and isn't drawn.
    for (const pod of sim.pods) if (!pod.record && visible(pod.x, pod.y, 20)) this.drawPod(pod, alpha, false);
    this.drawGritStreaks(sim, alpha, visible);
    // The front layer goes over every ship, which is the whole point of it: it hides things.
    this.drawClouds(sim, alpha, "front", visible);
    // Fires burn over the ships and the front clouds, under the markers (`docs/cloud-hazards-plan.md`, step 3).
    this.drawFires(sim, visible);
    // The player's own markers are about the player's ship: nothing to say on a view of another.
    if (!followed) {
      this.drawRelative(sim, alpha);
      this.drawTargets(sim, alpha);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawEdgePings(alpha);
    if (!followed) this.drawPointers(sim, width, height, scale, dpr, pointer);
    this.stationTip(sim, pointer, dpr);
    this.drawDrag(sim, scale, dpr, shipX, shipY, alpha);
    this.drawSelectBox(dpr);
    if (this.wreck) {
      // Black at the switch from the wreck to the rebuilt ship, fading either side of it.
      const fromSwitch = Math.abs(this.wreck.age - (WRECK_WATCH_SECONDS + WRECK_FADE_SECONDS));
      const dark = Math.max(0, 1 - fromSwitch / WRECK_FADE_SECONDS);
      if (dark > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${dark})`;
        ctx.fillRect(0, 0, width, height);
      }
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 70, 50, ${this.flash * 0.35})`;
      ctx.fillRect(0, 0, width, height);
      this.flash = Math.max(0, this.flash - frameSeconds * 1.8);
    }
  }

  /** The far stars: so far off that nothing in the system moves them. */
  private drawStars(width: number, height: number, dpr: number): void {
    const { ctx } = this;
    for (const star of this.stars) {
      const x = star.x * (width / 4000);
      const y = star.y * (height / 4000);
      const brightness = Math.round(70 + star.depth * 300);
      ctx.fillStyle = `rgb(${brightness}, ${brightness}, ${Math.min(255, brightness + 25)})`;
      const size = (star.depth > 0.3 ? 2 : 1) * dpr;
      ctx.fillRect(x, y, size, size);
    }
  }

  /**
   * The near dust: still in whatever carries the ship, so parked in a field it hangs still,
   * and on the move it streams past at the ship's own speed. Wraps round the screen, so
   * there's always the same amount whatever the zoom.
   */
  private drawDust(ship: Ship, camX: number, camY: number, scale: number, width: number, height: number, dpr: number, alpha: number, moving: { vx: number; vy: number } | null): void {
    const { ctx } = this;
    // Where the camera is in the carried frame: the world position less all the carrying.
    const offX = camX - lerp(ship.prevCarriedX, ship.carriedX, alpha);
    const offY = camY - lerp(ship.prevCarriedY, ship.carriedY, alpha);
    // Watching the wreck the camera holds still, and so does the dust.
    const vx = moving?.vx ?? 0;
    const vy = moving?.vy ?? 0;
    ctx.lineCap = "round";
    for (const mote of this.motes) {
      const x = mod(mote.x * width - offX * scale * mote.depth, width);
      const y = mod(mote.y * height - offY * scale * mote.depth, height);
      const dx = vx * scale * mote.depth * DUST_STREAK;
      const dy = vy * scale * mote.depth * DUST_STREAK;
      const shade = Math.round(90 + mote.bright * 110 * mote.depth);
      ctx.strokeStyle = `rgba(${shade}, ${shade}, ${shade + 15}, ${mote.bright})`;
      ctx.lineWidth = (mote.depth > 0.8 ? 1.5 : 1) * dpr;
      ctx.beginPath();
      ctx.moveTo(x, y);
      // A streak trails back the way it's going past, and is a dot at rest.
      ctx.lineTo(x + dx + (Math.abs(dx) + Math.abs(dy) < 0.5 ? 0.5 : 0), y + dy);
      ctx.stroke();
    }
  }

  /**
   * Stars, planets, moons and asteroids: placeholders for now, a disc of ground under a thin
   * glow, with marks on it so that flying over it can be seen and felt.
   */
  private drawBodies(sim: Sim, alpha: number, visible: (x: number, y: number, r: number) => boolean): void {
    const { ctx } = this;
    const { camX, camY, scale, width, height } = this.view;
    const halfDiagonal = Math.hypot(width, height) / 2 / scale;
    const time = sim.now - (1 - alpha) * TICK;
    sim.bodies.forEach((body, index) => {
      const look = BODY_LOOKS[body.kind] ?? BODY_LOOKS.planet;
      const { radius } = body;
      const { x: cx, y: cy } = bodyAt(body, time);
      // The air thins from the ground out to its edge. Without any, a thin glow.
      const glowRadius = body.atmosphere > radius ? body.atmosphere : radius * look.glow;
      if (radius <= 0 || Math.hypot(cx - camX, cy - camY) - halfDiagonal > glowRadius) return;
      const glow = ctx.createRadialGradient(cx, cy, radius, cx, cy, glowRadius);
      glow.addColorStop(0, look.haze);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = look.ground;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      // Each body turns its marks a different way round, so no two look the same.
      const turn = index * 2.4 + (body.spinPhase ?? 0) + (body.spinPeriod !== 0 ? (Math.PI * 2 * time) / body.spinPeriod : 0);
      for (const light of [false, true]) {
        ctx.fillStyle = light ? look.light : look.dark;
        ctx.beginPath();
        for (const mark of this.planetMarks) {
          if (mark.light !== light) continue;
          const x = cx + Math.cos(mark.angle + turn) * mark.distance * radius;
          const y = cy + Math.sin(mark.angle + turn) * mark.distance * radius;
          const size = mark.size * radius;
          if (!visible(x, y, size)) continue;
          ctx.moveTo(x + size, y);
          ctx.arc(x, y, size, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    });
  }

  /**
   * Clouds: soft ellipses you fly through, with a hole, a fade, a turn and, from step 2, an arc:
   * a cloud of less than 360 degrees is a wall with a gap. What is drawn is each cloud's looks, every
   * one filling its cloud's outline on its own layer: gas is a smooth glow with a few puffs in it,
   * dust is dimmer and grainy, patchy is banks of cover drifting with gaps between them. Nothing is
   * solid (docs/clouds-plan.md).
   */
  private drawClouds(sim: Sim, alpha: number, layer: "back" | "front", visible: (x: number, y: number, r: number) => boolean): void {
    if (sim.clouds.length === 0) return;
    const { ctx, view } = this;
    const time = sim.now - (1 - alpha) * TICK;
    // Every look on this layer, lower draw order first; ties by the cloud's place, then the look's in it.
    const ordered = sim.clouds
      .flatMap((cloud, cloudIndex) => cloud.looks.map((look, lookIndex) => ({ cloud, cloudIndex, look, lookIndex })))
      .filter((entry) => entry.look.layer === layer)
      .sort((a, b) => a.look.drawOrder - b.look.drawOrder || a.cloudIndex - b.cloudIndex || a.lookIndex - b.lookIndex);
    for (const { cloud, look, lookIndex } of ordered) {
      const at = cloudAt(cloud, time);
      if (!visible(at.x, at.y, cloud.radius)) continue;
      const halfWidth = Math.max(0.5, cloud.width / 2);
      const halfHeight = Math.max(0.5, cloud.height / 2);
      const [red, green, blue] = colorOf(look.color, [127, 178, 230]);
      const paint = (strength: number) => `rgba(${red}, ${green}, ${blue}, ${strength})`;
      const cos = Math.cos(at.turn);
      const sin = Math.sin(at.turn);
      // The arc, in radians each side of the cloud's own +x axis: 360 is all the way round.
      const half = (Math.max(1, Math.min(360, cloud.arc)) * Math.PI) / 360;
      const wedge = half < Math.PI;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(at.turn);
      ctx.scale(halfWidth, halfHeight);
      // In the cloud's own unit circle the shape's rule is the gradient's stops, so the fill
      // and `cloudStrength` can't drift apart. Scaled, it is the ellipse itself.
      ctx.beginPath();
      if (wedge) {
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 1, -half, half);
        ctx.closePath();
        // The wedge clips the puffs and banks too, so the arc's ends are as hard as `cloudStrength` says.
        ctx.clip();
      } else {
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
      }
      // Patchy has no glow under its banks: between them is a gap you can see through.
      // Grit's glow is faint: what you see of it is its specks.
      if (look.kind !== "patchy") {
        const glowShare = look.kind === "grit" ? GRIT_GLOW : 1;
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const d of cloudStops(cloud)) glow.addColorStop(d, paint(strengthAt(cloud, d) * look.opacity * glowShare));
        ctx.fillStyle = glow;
        ctx.fill();
      }
      if (look.kind === "patchy") {
        // Each bank a firm core and a soft rim, fading with the cloud at its own spot.
        for (const bank of cloudBanks(cloud.id, lookIndex, look, time)) {
          const strength = strengthAt(cloud, Math.hypot(bank.x, bank.y)) * look.opacity * bank.brightness;
          if (strength < 0.01 || bank.size <= 0) continue;
          const soft = ctx.createRadialGradient(bank.x, bank.y, 0, bank.x, bank.y, bank.size);
          soft.addColorStop(0, paint(strength));
          soft.addColorStop(0.55, paint(strength));
          soft.addColorStop(1, paint(0));
          ctx.fillStyle = soft;
          ctx.beginPath();
          ctx.arc(bank.x, bank.y, bank.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (look.kind === "gas") {
        for (const puff of cloudInside(cloud, lookIndex)) {
          const strength = strengthAt(cloud, Math.hypot(puff.x, puff.y)) * look.opacity * puff.brightness;
          if (strength < 0.01) continue;
          const soft = ctx.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, puff.size);
          soft.addColorStop(0, paint(strength));
          soft.addColorStop(1, paint(0));
          ctx.fillStyle = soft;
          ctx.beginPath();
          ctx.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      if (look.kind !== "dust" && look.kind !== "grit" && look.kind !== "ice") continue;
      const grit = look.kind === "grit";
      const ice = look.kind === "ice";
      // Specks are dots of a screen size, so they stay dots however the cloud is stretched.
      for (const speck of cloudInside(cloud, lookIndex)) {
        const along = speck.x * halfWidth;
        const across = speck.y * halfHeight;
        const x = at.x + along * cos - across * sin;
        const y = at.y + along * sin + across * cos;
        // The cloud's own rule at that spot, so specks fade at the hole and stop at the arc's ends.
        const strength = cloudStrength(cloud, at, x, y) * look.opacity * speck.brightness;
        if (strength < 0.02) continue;
        if (!visible(x, y, 2)) continue;
        const size = speck.size / view.scale;
        if (!grit && !ice) {
          ctx.fillStyle = paint(strength);
          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        if (ice) {
          // Ice: a tiny six-pointed star that turns slowly and catches the light on its own beat.
          const turn = (speck.phase ?? 0) * Math.PI * 2 + time * ICE_TURN;
          const twinkle = 0.6 + 0.4 * Math.sin(time * ICE_TWINKLE + (speck.phase ?? 0) * Math.PI * 2);
          ctx.strokeStyle = paint(Math.min(1, strength * twinkle));
          ctx.lineWidth = Math.max(0.6, size * 0.5);
          for (let arm = 0; arm < 3; arm++) {
            const a = turn + (arm * Math.PI) / 3;
            const dx = Math.cos(a) * size * 1.6;
            const dy = Math.sin(a) * size * 1.6;
            ctx.beginPath();
            ctx.moveTo(x - dx, y - dy);
            ctx.lineTo(x + dx, y + dy);
            ctx.stroke();
          }
          continue;
        }
        // Grit: a hard little diamond, and now and then a short glint as it catches the light,
        // each speck on its own seeded beat of the clock.
        const beat = (((time / GRIT_GLINT_PERIOD + (speck.phase ?? 0)) % 1) + 1) % 1;
        const glint = beat < GRIT_GLINT_SHARE ? Math.sin((beat / GRIT_GLINT_SHARE) * Math.PI) : 0;
        ctx.fillStyle = paint(Math.min(1, strength * (1 + glint)));
        ctx.beginPath();
        ctx.moveTo(x, y - size * 1.3);
        ctx.lineTo(x + size, y);
        ctx.lineTo(x, y + size * 1.3);
        ctx.lineTo(x - size, y);
        ctx.closePath();
        ctx.fill();
        if (glint > 0) {
          const spike = size * (2 + 4 * glint);
          ctx.strokeStyle = `rgba(255, 250, 235, ${Math.min(1, strength * glint)})`;
          ctx.lineWidth = 1 / view.scale;
          ctx.beginPath();
          ctx.moveTo(x - spike, y);
          ctx.lineTo(x + spike, y);
          ctx.moveTo(x, y - spike);
          ctx.lineTo(x, y + spike);
          ctx.stroke();
        }
      }
    }
  }

  /**
   * Micro asteroids round every flown ship in grit (`docs/cloud-hazards-plan.md`, step 1): short
   * streaks stream past it, as many as the amount, longer and brighter the nearer it is to the
   * safe speed. From 80% of it a few streaks spark off the hull's leading edge as near misses, only
   * a look, so the danger shows before the first hit. Seeded per ship and by the clock: no sim state.
   */
  /**
   * Fires (`docs/cloud-hazards-plan.md`, step 3): each front a ragged band of flame along its rays,
   * a hot edge on the outside and smoke fading toward the burned-out inside, which isn't drawn. The
   * edge is broken up between the rays and flickers by the clock; it holds no state of its own.
   */
  private drawFires(sim: Sim, visible: (x: number, y: number, r: number) => boolean): void {
    if (sim.fires.length === 0) return;
    const { ctx, view } = this;
    const time = sim.now;
    const band = Math.max(1, sim.tuning.fireBand);
    const steps = FIRE_RAYS * FIRE_SUBDIVIDE;
    const px = 1 / view.scale;
    ctx.save();
    for (let f = 0; f < sim.fires.length; f++) {
      const fire = sim.fires[f];
      const most = Math.max(...fire.reach);
      if (!visible(fire.x, fire.y, most + band)) continue;
      const seed = Math.floor(fire.factors[0] * 1e6) ^ (f * 7919);
      // The front and the inside edge of its band, broken up between the rays and licking in and out.
      const outer: { x: number; y: number; heat: number }[] = [];
      const inner: { x: number; y: number }[] = [];
      for (let s = 0; s < steps; s++) {
        const angle = (s / steps) * Math.PI * 2;
        const front = frontToward(fire, angle);
        const lick = (hash01(seed, s, 0) - 0.5) * 0.35 + Math.sin(time * (5 + hash01(seed, s, 1) * 4) + s * 1.7) * 0.2;
        const out = Math.max(0, front.reach + lick * band * 0.5 * front.heat);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        outer.push({ x: fire.x + cos * out, y: fire.y + sin * out, heat: front.heat });
        const back = Math.max(0, front.reach - band);
        inner.push({ x: fire.x + cos * back, y: fire.y + sin * back });
      }
      // Smoke and the body of the flame: each piece of band shades from flame at the front to nothing inside.
      for (let s = 0; s < steps; s++) {
        const t = (s + 1) % steps;
        const heat = (outer[s].heat + outer[t].heat) / 2;
        if (heat <= 0.01) continue;
        const fromX = (outer[s].x + outer[t].x) / 2;
        const fromY = (outer[s].y + outer[t].y) / 2;
        const toX = (inner[s].x + inner[t].x) / 2;
        const toY = (inner[s].y + inner[t].y) / 2;
        const shade = ctx.createLinearGradient(fromX, fromY, toX, toY);
        const flicker = 0.85 + 0.15 * Math.sin(time * 11 + s * 2.3);
        shade.addColorStop(0, `rgba(255, 150, 60, ${(0.55 * heat * flicker).toFixed(3)})`);
        shade.addColorStop(0.35, `rgba(200, 70, 30, ${(0.35 * heat).toFixed(3)})`);
        shade.addColorStop(1, "rgba(40, 30, 28, 0)");
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.moveTo(outer[s].x, outer[s].y);
        ctx.lineTo(outer[t].x, outer[t].y);
        ctx.lineTo(inner[t].x, inner[t].y);
        ctx.lineTo(inner[s].x, inner[s].y);
        ctx.closePath();
        ctx.fill();
      }
      // The hot edge: a wide orange glow, and a thin bright line on it.
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const [width, color, share] of [
        [10, "255, 140, 50", 0.35],
        [3, "255, 230, 150", 0.9],
      ] as const) {
        ctx.lineWidth = width * px;
        for (let s = 0; s < steps; s++) {
          const t = (s + 1) % steps;
          const heat = Math.min(outer[s].heat, outer[t].heat);
          if (heat <= 0.01) continue;
          ctx.strokeStyle = `rgba(${color}, ${(share * heat * (0.75 + 0.25 * Math.sin(time * 9 + s))).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(outer[s].x, outer[s].y);
          ctx.lineTo(outer[t].x, outer[t].y);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }

  private drawGritStreaks(sim: Sim, alpha: number, visible: (x: number, y: number, r: number) => boolean): void {
    if (sim.clouds.length === 0) return;
    const { ctx, view } = this;
    const time = sim.now - (1 - alpha) * TICK;
    const safe = Math.max(1, sim.tuning.gritSpeed);
    for (const ship of sim.ships) {
      if (this.roofed.has(ship)) continue;
      const x = lerp(ship.px, ship.x, alpha);
      const y = lerp(ship.py, ship.y, alpha);
      // Round a big hull the ring is wider, so the streaks aren't hidden under it.
      const around = Math.max(GRIT_STREAK_RANGE, 2.5 * Math.max(shipReach(ship, 1, 0), shipReach(ship, 0, 1)));
      if (!visible(x, y, around)) continue;
      const amount = sim.cloudsOn(ship).grit;
      if (amount <= 0) continue;
      const speed = Math.hypot(ship.vx, ship.vy);
      // How near the safe speed, 0 still to 1 at it, and past it.
      const near = speed / safe;
      const toward = Math.min(1, near);
      const seed = gritSeed(ship);
      // The grit streams past the way the ship isn't going. On top of that it drifts a little its
      // own way, seeded per ship, so a ship sitting still sees it drift by, and the flow turns
      // smoothly as the ship gets going.
      const driftAngle = hash01(seed, -1, -1) * Math.PI * 2;
      const relX = -ship.vx + Math.cos(driftAngle) * GRIT_DRIFT_SPEED;
      const relY = -ship.vy + Math.sin(driftAngle) * GRIT_DRIFT_SPEED;
      const flow = Math.max(1e-6, Math.hypot(relX, relY));
      const flowX = relX / flow;
      const flowY = relY / flow;
      const count = Math.round(GRIT_STREAKS * amount);
      const length = 3 + 38 * toward * toward + 20 * Math.max(0, Math.min(1, near - 1));
      const bright = 0.12 + 0.55 * toward;
      ctx.lineWidth = (near >= 1 ? 1.5 : 1) / Math.max(0.5, view.scale);
      ctx.lineCap = "round";
      for (let i = 0; i < count; i++) {
        // Each streak lives for a beat, then comes again somewhere new.
        const life = 0.5 + hash01(seed, i, 0) * 0.5;
        const cycle = time / life + hash01(seed, i, 1);
        const round = Math.floor(cycle);
        const age = cycle - round;
        const angle = hash01(seed, i, 2 + round * 7) * Math.PI * 2;
        const reach = around * Math.sqrt(hash01(seed, i, 3 + round * 7));
        // It crosses the ship's neighbourhood at the speed the grit goes past it.
        const travel = flow * life;
        const headX = x + Math.cos(angle) * reach + flowX * travel * (age - 0.5);
        const headY = y + Math.sin(angle) * reach + flowY * travel * (age - 0.5);
        const fade = Math.sin(age * Math.PI) * bright;
        ctx.strokeStyle = `rgba(214, 200, 172, ${fade})`;
        ctx.beginPath();
        ctx.moveTo(headX, headY);
        ctx.lineTo(headX - flowX * length, headY - flowY * length);
        ctx.stroke();
      }
      // Near misses: from 80% of the safe speed, a few streaks end on the hull's leading edge.
      const misses = Math.round(GRIT_MISSES * amount * Math.max(0, Math.min(1, (near - GRIT_NEAR) / (1 - GRIT_NEAR))));
      for (let i = 0; i < misses; i++) {
        const life = 0.25 + hash01(seed, 100 + i, 0) * 0.35;
        const cycle = time / life + hash01(seed, 100 + i, 1);
        const round = Math.floor(cycle);
        const age = cycle - round;
        // Only a share of each beat lands, so the sparks come and go.
        if (hash01(seed, 100 + i, 2 + round * 7) > 0.55) continue;
        const spread = (hash01(seed, 100 + i, 3 + round * 7) - 0.5) * 1.6;
        const angle = Math.atan2(-flowY, -flowX) + spread;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const edge = shipReach(ship, dx, dy);
        const hitX = x + dx * edge;
        const hitY = y + dy * edge;
        const tail = length * 1.4 * (1 - age);
        ctx.strokeStyle = `rgba(255, 236, 190, ${0.8 * (1 - age)})`;
        ctx.beginPath();
        ctx.moveTo(hitX, hitY);
        ctx.lineTo(hitX - flowX * tail, hitY - flowY * tail);
        ctx.stroke();
        // The spark where it glances off.
        const spark = (2 + 3 * (1 - age)) / Math.max(0.5, view.scale);
        ctx.fillStyle = `rgba(255, 245, 210, ${1 - age})`;
        ctx.beginPath();
        ctx.arc(hitX, hitY, spark, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** A station from its frame, with its dock and the ore and parts its base holds. */
  private drawStation(sim: Sim, base: Base, alpha: number): void {
    const { ctx } = this;
    const station = base.body;
    const x = lerp(station.px, station.x, alpha);
    const y = lerp(station.py, station.y, alpha);

    ctx.save();
    ctx.translate(x, y);
    const rotation = lerp(station.prevRotation, station.rotation, alpha);
    ctx.rotate(rotation);
    this.stationSpots.push({ base, x, y, rotation });
    // Its lights read what's happening to it: a ship closing on its dock.
    setArtTime(performance.now() / 1000);
    setArtState(stationArtState(sim, station));
    setArtLight(this.light === null ? null : this.light - rotation, this.lit.world);
    const zone = zoneOf(station);
    const fuel = sim.tuning.fuel ? sim.fuelShare(base) : null;
    const pieces = stationPieces(station.frame, working(station) ? station.parts : [], { fuel, refining: base.refining !== null, factories: base.factories });
    // What it's building is the sim's to say: the dev slider only works on what stands.
    const arriving = arrivingPiece(station.frame, station.parts, sim.growthLook(base));
    const real = realStage(station.frame);
    const stage = Math.max(real.stage, this.stageOf(sim, station));
    const standing = this.stationShown < 1 && this.nearestStation(sim) === base ? shownPieces(pieces, this.stationShown) : pieces;
    drawStationArt(ctx, {
      // A stage it is for real is drawn round the frame it grew from.
      frame: real.core,
      zone: zone && { x: zone.x, y: zone.y, size: zone.size, inUse: sim.dockedAt() === station },
      berths: stage >= MOUTH_MOVES && real.stage < MOUTH_MOVES ? [] : this.berthLooks(sim, base),
      ore: sim.oreCount(base.ore),
      parts: sim.partsHeld(base),
      half: STATION_HALF,
      // Its fuel stock against its target: it drains as ships fill up and the hauler is late.
      // Its tanks outside show it where the frame has a place for them.
      tank: pieces.some((piece) => piece.kind === "storage") ? null : fuel,
      pieces: arriving ? [...standing, arriving] : standing,
      // With fuel off its tanks have no level of their own: drawn full.
      stage: stage > 0 ? { stage, real: real.stage, fuel: fuel ?? 1, hot: base.refining !== null, open: this.roofOpen(sim, station) } : null,
      growing: sim.frameLook(base),
      interior: this.interiorLook(sim, base),
      ring: this.ringLook(sim, base),
    });
    if (stage >= MOUTH_MOVES && real.stage < MOUTH_MOVES) this.drawStageShip(this.light === null ? null : this.light - rotation);
    setArtTime(null);
    setArtState(null);
    setArtLight(null);
    ctx.restore();
  }

  /** The stage a station is drawn as (`stationStage`): 0 for all but the nearest, and for a grounded one, which has no room round it. */
  private stageOf(sim: Sim, station: Poi): number {
    if (this.stationStage === 0) return 0;
    const base = this.nearestStation(sim);
    return base?.body === station && base.spec.ground === undefined ? this.stationStage : 0;
  }

  /** A hauler at the long arm's berth, for scale (Q-150): only a picture, in the station's frame, half its pods full. */
  private drawStageShip(light: number | null): void {
    const [model] = hullsFor("hauler");
    if (!model) return;
    const { ctx } = this;
    const r = SHIP_RADIUS;
    const berth = armBerth(Math.max(0, ...hullEdge(model).map(([x]) => x)) * r);
    ctx.save();
    ctx.translate(berth.x, berth.y);
    ctx.rotate(berth.angle);
    setArtTime(null);
    setArtState(null);
    setArtLight(light === null ? null : light - berth.angle, this.lit.world);
    drawVectorShip(ctx, { model, ...newFitting(model, () => 0) }, HAULER_COLOR as Color);
    const pods = hullPods(model);
    pods.forEach((pod, i) => {
      drawPodCradle(ctx, pod, r);
      if (i < pods.length / 2) drawPod(ctx, pod.x * r, pod.y * r, pod.w * r, pod.h * r, ORE_COLORS[0]);
    });
    ctx.restore();
  }

  /** The station nearest the player, for the dev slider. */
  private nearestStation(sim: Sim): Base | null {
    let best: Base | null = null;
    let gap = Infinity;
    for (const base of sim.bases) {
      const d = Math.hypot(base.body.x - sim.ship.x, base.body.y - sim.ship.y);
      if (d < gap) [gap, best] = [d, base];
    }
    return best;
  }

  /** A station's berths as drawn: a lane hauler's cargo moves while it loads, any other ship's while its hold is sold off. */
  private berthLooks(sim: Sim, base: Base): BerthLook[] {
    const berths = berthsOf(base.body);
    if (berths.length === 0) return [];
    const at = new Map<number, boolean>();
    const note = (ship: Ship, loading: boolean) => {
      const { dock } = ship;
      if (dock?.kind === "berth" && dock.base === base.id && dock.stage === "clamped") at.set(dock.index, loading || ship.unloadTimer > 0);
    };
    note(sim.ship, false);
    for (const pilot of sim.pilots) note(pilot.ship, "loading" in pilot && pilot.loading > 0);
    return berths.map((berth, index) => ({ x: berth.x, y: berth.y, dx: berth.dx, dy: berth.dy, ship: at.has(index), cargo: at.get(index) ?? false }));
  }

  /** A station's service ring as drawn (`docs/docking-plan.md`, step 3): lit while it serves the player, with the ore on its beam. */
  private ringLook(sim: Sim, base: Base): RingLook | null {
    const ring = ringOf(base.body);
    if (!ring) return null;
    const chunks = sim.intakeChunks
      .filter((chunk) => chunk.base === base.id)
      .map((chunk) => ({ x: chunk.x, y: chunk.y, color: (isItem(chunk.item) ? partOf(chunk.item).icon?.primary : undefined) ?? ORE_COLORS[0] }));
    return { x: ring.x, y: ring.y, size: ring.size, slot: ring.slot, serving: sim.ringBase(sim.ship) === base, chunks };
  }

  /**
   * A station's interior as drawn: the roof open while the player is inside its outline or on its
   * beam, the player's pad lit, and the rest of the beam's route while they ride it.
   */
  private interiorLook(sim: Sim, base: Base): InteriorLook | null {
    const interior = sim.interiorOf(base.body);
    if (!interior) return null;
    const { ship } = sim;
    const dock = ship.dock?.base === base.id ? ship.dock : null;
    const open = this.roofOpen(sim, base.body);
    let beam: InteriorLook["beam"] = null;
    if (dock?.route && (dock.stage === "beamIn" || dock.stage === "beamOut")) {
      // From where the ship is on to the route's end.
      let left = dock.along ?? 0;
      const route = dock.route;
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1];
        const b = route[i];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (left <= length) {
          const t = length > 0 ? left / length : 1;
          beam = [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, ...route.slice(i)];
          break;
        }
        left -= length;
      }
    }
    return {
      cell: interior.place.cell,
      cells: interior.cells,
      throats: interior.throats,
      walls: interior.walls,
      pads: interior.spots.pads,
      mouth: interior.spots.mouth,
      tubes: interior.spots.tubes,
      open,
      mine: dock?.kind === "pad" && dock.index >= 0 ? dock.index : null,
      beam,
    };
  }

  /** Each deposit from its frame: a construction site while it's built, then its ring, its deck and its ore. */
  private drawDeposits(sim: Sim, alpha: number): void {
    const { ctx } = this;
    const here = sim.depositAt();
    setArtLight(this.light, this.lit.world);
    for (const deposit of sim.deposits) {
      ctx.save();
      ctx.translate(lerp(deposit.px, deposit.x, alpha), lerp(deposit.py, deposit.y, alpha));
      drawDepositArt(ctx, {
        frame: DEPOSIT_FRAME,
        built: builtShare(deposit.build),
        reach: sim.tuning.depositReach,
        here: deposit === here,
        ore: sim.oreCount(deposit.ore),
        half: DEPOSIT_HALF,
      });
      ctx.restore();
    }
    setArtLight(null);
  }

  /** Turrets: faint while being built, with a barrel once finished. POI zones also show their reach. */
  private drawGuards(sim: Sim, alpha: number): void {
    const { ctx } = this;
    for (const battery of sim.batteries) {
      const built = isBuilt(battery.build);
      ctx.globalAlpha = built ? 1 : 0.25 + 0.5 * builtShare(battery.build);
      for (const guard of battery.guns) {
        const x = lerp(guard.px, guard.x, alpha);
        const y = lerp(guard.py, guard.y, alpha);
        ctx.fillStyle = "#6b7280";
        ctx.strokeStyle = "#aab1bd";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, GUARD_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (!built) continue;
        const angle = lerp(guard.prevAngle, guard.angle, alpha);
        ctx.strokeStyle = "#6eeba9";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * GUARD_BARREL, y + Math.sin(angle) * GUARD_BARREL);
        ctx.stroke();
        if (!sim.tuning.showPoiZones) continue;
        ctx.strokeStyle = "rgba(110, 235, 170, 0.35)";
        ctx.lineWidth = 2;
        ctx.setLineDash([24, 18]);
        ctx.beginPath();
        ctx.arc(x, y, sim.tuning.guardRange, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }
  }

  /**
   * A line to each piece of ore the beam has caught, and for the player a faint cone at full range
   * of each tractor. Any ship that pulls ore gets its lines (`draw`); the cone is the player's own.
   */
  private drawTractor(
    sim: Sim,
    ship: Ship,
    x: number,
    y: number,
    alpha: number,
    showRange: boolean,
  ): void {
    if (!sim.tractorOn(ship)) return;
    const { ctx } = this;
    const range = sim.tuning.tractorRange;
    ctx.lineWidth = 1;
    if (showRange) {
      ctx.strokeStyle = "rgba(111, 224, 200, 0.12)";
      const angle = lerp(ship.prevAngle, ship.angle, alpha);
      // One cone or circle per tractor, from its own mount, turned its own way.
      for (const { mount, module } of tractorMounts(ship)) {
        const cone = sim.tractorCone(module.part);
        const spot = mountSpot({ x, y, angle }, mount);
        ctx.beginPath();
        if (cone >= 360) {
          ctx.arc(spot.x, spot.y, range, 0, Math.PI * 2);
        } else {
          const look = angle + facing(mount);
          const half = (cone / 2) * (Math.PI / 180);
          ctx.moveTo(spot.x, spot.y);
          ctx.arc(spot.x, spot.y, range, look - half, look + half);
          ctx.closePath();
        }
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "rgba(111, 224, 200, 0.45)";
    ctx.beginPath();
    for (const ore of sim.ores) {
      if (ore.caughtBy !== ship) continue;
      ctx.moveTo(x, y);
      ctx.lineTo(lerp(ore.px, ore.x, alpha), lerp(ore.py, ore.y, alpha));
    }
    ctx.stroke();
  }

  /** The pirate base from its frame, with its docking ring and its ore. */
  private drawPirateBase(sim: Sim, alpha: number): void {
    const base = sim.pirateBase;
    if (!base) return;
    const { ctx } = this;
    ctx.save();
    ctx.translate(lerp(base.px, base.x, alpha), lerp(base.py, base.y, alpha));
    setArtLight(this.light, this.lit.world);
    drawPirateBaseArt(ctx, { frame: base.frame, radius: PIRATE_BASE_RADIUS, ore: sim.oreCount(sim.pirateOre) });
    setArtLight(null);
    ctx.restore();
  }

  /**
   * The order being flown: a circle at the destination, with a line for how it drifts
   * against the ship, and a line from the ship for a facing it holds.
   */
  /**
   * Each POI's carrying zones: a solid ring where it stops carrying fully, a dashed one
   * where it stops carrying at all. Infinite ranges have no ring.
   */
  private drawPoiZones(sim: Sim, alpha: number): void {
    const { ctx } = this;
    const pois = [...sim.extraFields.map((extra) => extra.poi), ...sim.docks, ...(sim.pirateBase ? [sim.pirateBase] : [])];
    ctx.lineWidth = 2;
    for (const poi of pois) {
      const { full, none } = sim.carryRange(poi);
      const x = lerp(poi.px, poi.x, alpha);
      const y = lerp(poi.py, poi.y, alpha);
      ctx.strokeStyle = "rgba(200, 160, 255, 0.45)";
      if (full !== Infinity) {
        ctx.beginPath();
        ctx.arc(x, y, poi.reach + full, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (none !== Infinity && none > full) {
        ctx.setLineDash([24, 18]);
        ctx.strokeStyle = "rgba(200, 160, 255, 0.3)";
        ctx.beginPath();
        ctx.arc(x, y, poi.reach + none, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  private drawClickTarget(sim: Sim, alpha: number): void {
    const { ctx } = this;
    const { ship, clickPilot, tuning } = sim;
    ctx.strokeStyle = ORDER_COLOR;
    ctx.lineWidth = 1.5;
    const face = clickPilot.facing();
    if (face !== null) {
      const x = lerp(ship.px, ship.x, alpha);
      const y = lerp(ship.py, ship.y, alpha);
      ctx.beginPath();
      ctx.arc(x, y, ORDER_SHIP_RING, 0, Math.PI * 2);
      ctx.moveTo(x + Math.cos(face) * ORDER_SHIP_RING, y + Math.sin(face) * ORDER_SHIP_RING);
      ctx.lineTo(x + Math.cos(face) * ORDER_SHIP_RING * 2, y + Math.sin(face) * ORDER_SHIP_RING * 2);
      ctx.stroke();
    }
    const target = clickPilot.target();
    if (!target) return;
    const x = lerp(target.px, target.x, alpha);
    const y = lerp(target.py, target.y, alpha);
    ctx.beginPath();
    ctx.arc(x, y, ORDER_RING, 0, Math.PI * 2);
    const spot = clickPilot.spot;
    if (clickPilot.drifting && spot) {
      // Measured the way new drags are: against what carries things there, or as seen from the ship.
      const vx = tuning.dragAbsolute ? spot.vx : (target.x - target.px - (ship.x - ship.px)) / TICK;
      const vy = tuning.dragAbsolute ? spot.vy : (target.y - target.py - (ship.y - ship.py)) / TICK;
      ctx.moveTo(x, y);
      ctx.lineTo(x + vx * tuning.dragSeconds, y + vy * tuning.dragSeconds);
    }
    ctx.stroke();
  }

  /** The preview of a right drag: what the order will be when it's let go. */
  private drawDrag(sim: Sim, scale: number, dpr: number, shipX: number, shipY: number, alpha: number): void {
    const { drag, ctx } = this;
    if (!drag) return;
    ctx.strokeStyle = ORDER_COLOR;
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    const target = sim.clickPilot.target();
    if (drag.on === "destination" && target) {
      // The nudge as it will land: from the drifting destination, scaled down.
      const at = this.worldToScreen(lerp(target.px, target.x, alpha), lerp(target.py, target.y, alpha));
      const cx = at.x * dpr;
      const cy = at.y * dpr;
      const share = sim.tuning.nudgeShare;
      ctx.arc(cx, cy, ORDER_RING * scale * 1.6, 0, Math.PI * 2);
      if (drag.dragged) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (drag.toX - drag.fromX) * share * dpr, cy + (drag.toY - drag.fromY) * share * dpr);
      }
    } else if (drag.on === "ship") {
      const at = this.worldToScreen(shipX, shipY);
      const cx = at.x * dpr;
      const cy = at.y * dpr;
      const ring = ORDER_SHIP_RING * scale;
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      if (drag.dragged) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (drag.toX - drag.fromX) * dpr, cy + (drag.toY - drag.fromY) * dpr);
      }
    } else {
      const cx = drag.fromX * dpr;
      const cy = drag.fromY * dpr;
      ctx.arc(cx, cy, ORDER_RING * scale, 0, Math.PI * 2);
      if (drag.dragged) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(drag.toX * dpr, drag.toY * dpr);
      }
    }
    ctx.stroke();
  }

  /** The preview of a left drag: the box the selection will catch. Drawn in screen pixels. */
  private drawSelectBox(dpr: number): void {
    const box = this.selectBox;
    if (!box) return;
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = "rgba(143, 180, 255, 0.9)";
    ctx.fillStyle = "rgba(143, 180, 255, 0.08)";
    ctx.lineWidth = dpr;
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    const x = Math.min(box.fromX, box.toX) * dpr;
    const y = Math.min(box.fromY, box.toY) * dpr;
    const w = Math.abs(box.toX - box.fromX) * dpr;
    const h = Math.abs(box.toY - box.fromY) * dpr;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    ctx.restore();
  }

  /** A box round each picked thing, the main target's brighter. */
  private drawTargets(sim: Sim, alpha: number): void {
    const { ship } = sim;
    if (!ship.parts.has("targeting")) return;
    const { ctx } = this;
    ship.targets.forEach((target, index) => {
      const spot = targetSpot(target);
      const x = lerp(spot.px, spot.x, alpha);
      const y = lerp(spot.py, spot.y, alpha);
      const size = Math.max(8, spot.radius + 5);
      ctx.strokeStyle = index === 0 ? "#ffe9a3" : "rgba(143, 180, 255, 0.8)";
      ctx.lineWidth = index === 0 ? 2 : 1.2;
      ctx.strokeRect(x - size, y - size, size * 2, size * 2);
    });
  }

  /**
   * The Relative lines program: for each target the tweaks say to show, a line along how it
   * moves against the reference, as long as that relative velocity in `relativeSeconds`. The
   * inversion: with the main target as the reference and only it to show, the ship draws
   * instead, since the main target against itself would be nothing.
   */
  private drawRelative(sim: Sim, alpha: number): void {
    const { ship, tuning } = sim;
    if (!ship.parts.has("targeting") || !ship.parts.has("relativeLines")) return;
    const show = pickOf(ship.tweaks, "relativeLines", "show");
    const relativeTo = pickOf(ship.tweaks, "relativeLines", "relativeTo");
    const main = sim.mainTarget(ship);
    if (relativeTo === "main" && !main) return;
    const motionOf = (target: Targetable): Motion => {
      const spot = targetSpot(target);
      return { x: lerp(spot.px, spot.x, alpha), y: lerp(spot.py, spot.y, alpha), vx: spot.vx, vy: spot.vy, radius: spot.radius };
    };
    const shipMotion: Motion = { x: lerp(ship.px, ship.x, alpha), y: lerp(ship.py, ship.y, alpha), vx: ship.vx, vy: ship.vy, radius: SHIP_RADIUS };
    const mainMotion = main ? motionOf(main) : null;
    const reference = relativeTo === "main" && mainMotion ? mainMotion : shipMotion;
    let subjects: Motion[];
    if (show === "main") {
      if (!mainMotion) return;
      // The inversion: the main target against itself is nothing, so the ship draws instead.
      subjects = [relativeTo === "main" ? shipMotion : mainMotion];
    } else {
      // The main target is the reference when relative to it: the same Motion means no line,
      // which is the inversion's rule, rather than a zero-length line thrown away after.
      const targets = ship.targets.map((target) => (mainMotion && target === main ? mainMotion : motionOf(target)));
      subjects = show === "collide" ? targets.filter((target) => willCollide(target, reference, tuning.collideSeconds)) : targets;
    }
    const { ctx } = this;
    ctx.strokeStyle = "rgba(127, 223, 230, 0.75)";
    ctx.lineWidth = 1.5;
    for (const subject of subjects) {
      const line = relativeLine(subject, reference, tuning.relativeSeconds);
      if (!line || Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y) < 1) continue;
      ctx.beginPath();
      ctx.moveTo(line.from.x, line.from.y);
      ctx.lineTo(line.to.x, line.to.y);
      ctx.stroke();
    }
  }

  private drawRocks(
    sim: Sim,
    alpha: number,
    visible: (x: number, y: number, r: number) => boolean,
  ): void {
    // A field that drops a crystal glows faintly (`docs/laser-plan.md`, step 7). Only rocks near
    // one of those few fields are asked which field they're in.
    const glowing = sim.glowingFields();
    const glowNear = glowing.size === 0 ? [] : sim.miningFields().filter((field) => glowing.has(field.id));
    // The halos first, so none lies over a neighbour's rock.
    if (glowNear.length > 0) {
      for (const rock of sim.rocks) {
        const x = lerp(rock.px, rock.x, alpha);
        const y = lerp(rock.py, rock.y, alpha);
        if (!visible(x, y, rock.radius * 2)) continue;
        if (!glowNear.some((field) => Math.hypot(rock.x - field.poi.x, rock.y - field.poi.y) < field.radius * 1.5)) continue;
        const colour = glowing.get(sim.miningFieldAt(rock.x, rock.y).id);
        if (colour) this.drawRockGlow(x, y, rock.radius, colour);
      }
    }
    if (this.light !== null && this.lit.world > 0 && this.drawLitRocks(sim, this.light, alpha, visible)) return;
    for (const rock of sim.rocks) {
      const x = lerp(rock.px, rock.x, alpha);
      const y = lerp(rock.py, rock.y, alpha);
      if (!visible(x, y, rock.radius * 1.2)) continue;
      this.drawRockShape(x, y, lerp(rock.prevAngle, rock.angle, alpha), rock.radius, rock.shape, rock.tier);
    }
  }

  /**
   * Every rock in view, lit, its faces drawn by the graphics card in one go (`rockLayer.ts`) and its
   * outline here. False if the card can't, with nothing drawn.
   */
  private drawLitRocks(sim: Sim, light: number, alpha: number, visible: (x: number, y: number, r: number) => boolean): boolean {
    const { ctx } = this;
    const { camX, camY, scale, width, height } = this.view;
    const spots: { x: number; y: number; angle: number; radius: number; shape: number[] }[] = [];
    const placed: PlacedRock[] = [];
    for (const rock of sim.rocks) {
      const x = lerp(rock.px, rock.x, alpha);
      const y = lerp(rock.py, rock.y, alpha);
      if (!visible(x, y, rock.radius * 1.2)) continue;
      const { radius, shape } = rock;
      const angle = lerp(rock.prevAngle, rock.angle, alpha);
      spots.push({ x, y, angle, radius, shape });
      placed.push({ x: (x - camX) * scale + width / 2, y: (y - camY) * scale + height / 2, angle, radius: radius * scale, shape, grey: rockGrey(rock.tier) });
    }
    if (placed.length === 0) return true;
    const faces = drawRockFaces(placed, light, this.lit.world, width, height);
    if (!faces) return false;
    const layFaces = () => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(faces, 0, 0, width, height, 0, 0, width, height);
      ctx.restore();
    };
    layFaces();
    const over = overEarlier(placed);
    spots.forEach(({ x, y, angle, radius, shape }, i) => {
      this.rockPath(x, y, angle, radius, shape);
      if (over[i]) {
        // The outline of the rock under it is on top by now: this one's faces go back over that.
        ctx.save();
        ctx.clip();
        layFaces();
        ctx.restore();
      }
      this.strokeLitRock();
    });
    return true;
  }

  /** A faint halo behind a rock, in a colour like "#ff4a5a": soft, so it reads before any label does. */
  private drawRockGlow(x: number, y: number, radius: number, colour: string): void {
    const { ctx } = this;
    const reach = radius * 1.9;
    const glow = ctx.createRadialGradient(x, y, radius * 0.6, x, y, reach);
    glow.addColorStop(0, withAlpha(colour, 0.28));
    glow.addColorStop(1, withAlpha(colour, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, reach, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Construction blocks: square crates, at a pad, drifting, or in the clamp. */
  private drawBlocks(sim: Sim, alpha: number, visible: (x: number, y: number, r: number) => boolean): void {
    for (const block of sim.blocks) {
      const x = lerp(block.px, block.x, alpha);
      const y = lerp(block.py, block.y, alpha);
      if (!visible(x, y, block.radius * 1.2)) continue;
      this.drawBlockShape(x, y, lerp(block.prevAngle, block.angle, alpha), block.held !== undefined);
    }
  }

  /** A block's crate: a plain square, brighter at the edge while the clamp or a site has it. */
  private drawBlockShape(x: number, y: number, angle: number, held: boolean): void {
    const { ctx } = this;
    const half = BLOCK_RADIUS * 0.72;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = "#6b7280";
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.strokeStyle = held ? "#8fe3a1" : "#aab1bd";
    ctx.lineWidth = 3;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    // A band across it, so it reads as a crate and not a wall.
    ctx.strokeStyle = "rgba(170, 177, 189, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Each station's block pad: where the blocks it makes wait, and where a carrier comes alongside
   * to take one. Drawn only while blocks are waiting there, so it's not clutter on every station.
   */
  private drawBlockPads(sim: Sim, alpha: number): void {
    const { ctx } = this;
    for (const base of sim.bases) {
      if (base.blocks.length === 0) continue;
      const at = sim.blockSpot(base);
      const was = sim.blockSpot(base, true);
      const x = lerp(was.x, at.x, alpha);
      const y = lerp(was.y, at.y, alpha);
      // The pad: where a block waits, and the only place one is taken.
      ctx.strokeStyle = "rgba(196, 164, 240, 0.7)";
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(x, y, REFINERY_PAD, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(196, 164, 240, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - REFINERY_PAD * 0.45, y);
      ctx.lineTo(x + REFINERY_PAD * 0.45, y);
      ctx.moveTo(x, y - REFINERY_PAD * 0.45);
      ctx.lineTo(x, y + REFINERY_PAD * 0.45);
      ctx.stroke();
      // The blocks themselves, laid beside the cross.
      base.blocks.forEach((_, i) => {
        const side = i === 0 ? -1 : 1;
        this.drawBlockShape(x + side * BLOCK_RADIUS * 1.5, y, 0, false);
      });
    }
  }

  /**
   * The site of the block in the player's clamp: how near it is set into the frame, drawn while
   * there's a block to place, as the refinery's catch ring is while there's a rock to hand over.
   */
  private drawBlockSite(sim: Sim): void {
    const held = sim.ship.tow;
    if (!held || !isBlock(held) || !sim.siteOpen(held.site)) return;
    const { ctx } = this;
    const at = sim.siteSpot(held.site);
    ctx.strokeStyle = "rgba(143, 227, 161, 0.14)";
    ctx.lineWidth = 2;
    ctx.setLineDash([26, 22]);
    ctx.beginPath();
    ctx.arc(at.x, at.y, sim.tuning.siteRange, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** The colours of the sky over a point (`src/skies.ts`). */
  private skyColors(sim: Sim, x: number, y: number, alpha: number): SkyColors {
    if (this.skyEverywhere) return SKIES[this.skyEverywhere].colors;
    const time = sim.now - (1 - alpha) * TICK;
    return skyOver(x, y, sim.bodies.flatMap((body) => (body.sky ? [{ ...body.sky, ...bodyAt(body, time) }] : [])));
  }

  /** The light's world angle from a point: toward the nearest star, or from the upper left with none. */
  private lightAt(sim: Sim, x: number, y: number, alpha: number): number {
    const time = sim.now - (1 - alpha) * TICK;
    let best: { x: number; y: number } | null = null;
    let gap = Infinity;
    for (const body of sim.bodies) {
      if (body.kind !== "star") continue;
      const at = bodyAt(body, time);
      const d = Math.hypot(at.x - x, at.y - y);
      if (d < gap) [gap, best] = [d, at];
    }
    // The light shines from the star, so a face toward it is lit: the angle points at the star.
    return best && gap > 0 ? Math.atan2(best.y - y, best.x - x) : DEFAULT_LIGHT;
  }

  /** The path round a rock's outline, as its dice shaped it. */
  private rockPath(x: number, y: number, angle: number, radius: number, shape: number[]): void {
    const { ctx } = this;
    ctx.beginPath();
    for (let i = 0; i < shape.length; i++) {
      const a = angle + (i / shape.length) * Math.PI * 2;
      const r = radius * shape[i];
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /** The outline of a lit rock, along the path just made: a plain rock's, softer as the light comes on. */
  private strokeLitRock(): void {
    this.ctx.strokeStyle = `rgba(124, 132, 148, ${1 - 0.45 * this.lit.world})`;
    this.ctx.lineWidth = 1.5;
    this.ctx.stroke();
  }

  /** One rock, filled by its tier; with the light on, cut into lit faces, each its own path: for a rock or two, or with no graphics card. */
  private drawRockShape(x: number, y: number, angle: number, radius: number, shape: number[], tier: number): void {
    const { ctx } = this;
    if (this.light !== null && this.lit.world > 0 && radius * 2 * this.view.scale >= ROCK_LIT_MIN_PIXELS) {
      const grey = rockGrey(tier);
      // The faces turn with the rock, the light stays put, so the light in the rock's frame turns back.
      const light = this.light - angle;
      const cos = Math.cos(angle) * radius;
      const sin = Math.sin(angle) * radius;
      for (const face of rockFaces(shape)) {
        ctx.beginPath();
        face.points.forEach(([fx, fy], i) => {
          const px = x + fx * cos - fy * sin;
          const py = y + fx * sin + fy * cos;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        const [r, g, b] = faceTone(grey, face, light, this.lit.world);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill();
        // A hairline of the same colour closes the seams the canvas leaves between faces.
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
      this.rockPath(x, y, angle, radius, shape);
      this.strokeLitRock();
      return;
    }
    this.rockPath(x, y, angle, radius, shape);
    ctx.fillStyle = tier === 2 ? "#3c424e" : tier === 1 ? "#4a505d" : "#5a606d";
    ctx.fill();
    ctx.strokeStyle = "#7c8494";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /** A clamp's arm: a line from the mount on the hull to the rock it holds. */
  private drawClamp(sim: Sim, ship: Ship, alpha: number): void {
    const rock = ship.tow;
    if (!rock) return;
    const { ctx } = this;
    const mount = sim.clampMount(ship);
    const x = lerp(ship.px, ship.x, alpha);
    const y = lerp(ship.py, ship.y, alpha);
    const angle = lerp(ship.prevAngle, ship.angle, alpha);
    const mx = (mount?.x ?? 0) * SHIP_RADIUS;
    const my = (mount?.y ?? 0) * SHIP_RADIUS;
    ctx.strokeStyle = "rgba(111, 224, 200, 0.8)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * mx - Math.sin(angle) * my, y + Math.sin(angle) * mx + Math.cos(angle) * my);
    ctx.lineTo(lerp(rock.px, rock.x, alpha), lerp(rock.py, rock.y, alpha));
    ctx.stroke();
  }

  /**
   * A station's refinery: the pad beside it to let a whole rock go on, and the rock it's working
   * through, shrinking as the ore comes out. The pad is a marker for a hand-over, so it shows
   * only while the clamp holds a rock, and takes itself away while the station's hauler is parked
   * on it: nothing to read there, just the freighter.
   */
  private drawRefinery(sim: Sim, base: Base, alpha: number): void {
    const { ctx } = this;
    const at = sim.refinerySpot(base);
    const was = sim.refinerySpot(base, true);
    const x = lerp(was.x, at.x, alpha);
    const y = lerp(was.y, at.y, alpha);
    const refining = base.refining;

    if (sim.ship.tow) {
      // How far the catch reaches, while there's a rock to hand over.
      const station = base.body;
      ctx.strokeStyle = "rgba(111, 224, 200, 0.1)";
      ctx.lineWidth = 2;
      ctx.setLineDash([26, 22]);
      ctx.beginPath();
      ctx.arc(lerp(station.px, station.x, alpha), lerp(station.py, station.y, alpha), sim.tuning.catchRange, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // The pad: where the rock goes, and the only place it's taken in.
      ctx.strokeStyle = "rgba(111, 224, 200, 0.7)";
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(x, y, REFINERY_PAD, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // A cross on it, so it reads as a spot to put something rather than a thing itself.
      ctx.strokeStyle = "rgba(111, 224, 200, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - REFINERY_PAD * 0.45, y);
      ctx.lineTo(x + REFINERY_PAD * 0.45, y);
      ctx.moveTo(x, y - REFINERY_PAD * 0.45);
      ctx.lineTo(x, y + REFINERY_PAD * 0.45);
      ctx.stroke();
    }

    if (!refining) return;
    this.drawRockShape(x, y, refining.angle, refining.radius, refining.shape, refining.tier);
  }

  /** The words in the world that rise and fade: a refinery's credits coming in. */
  private drawFloats(seconds: number): void {
    const { ctx } = this;
    this.floats = this.floats.filter((float) => {
      float.life -= seconds;
      if (float.life <= 0) return false;
      const risen = (1 - float.life / float.maxLife) * 26;
      ctx.globalAlpha = Math.min(1, float.life * 1.6);
      ctx.fillStyle = float.color;
      ctx.font = "14px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(float.text, float.x, float.y - 12 - risen);
      return true;
    });
    ctx.globalAlpha = 1;
  }

  /** A short word to the player, over the ship, for something they just did that didn't happen. */
  private drawNote(sim: Sim, x: number, y: number): void {
    const note = sim.note;
    if (!note) return;
    const { ctx } = this;
    ctx.globalAlpha = Math.min(1, note.left * 2);
    ctx.fillStyle = "#ffd8a8";
    ctx.font = "14px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(note.text, x, y - SHIP_RADIUS - 14);
    ctx.globalAlpha = 1;
  }

  private drawOres(
    sim: Sim,
    alpha: number,
    visible: (x: number, y: number, r: number) => boolean,
  ): void {
    const { ctx } = this;
    for (const ore of sim.ores) {
      const x = lerp(ore.px, ore.x, alpha);
      const y = lerp(ore.py, ore.y, alpha);
      if (!visible(x, y, 8)) continue;
      ctx.fillStyle = ORE_COLORS[ore.kind];
      if (ore.count > 1) {
        // Worth more: bigger, with a bright edge.
        ctx.fillRect(x - 6, y - 6, 12, 12);
        ctx.strokeStyle = "#fff6d8";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 6, y - 6, 12, 12);
      } else {
        ctx.fillRect(x - 4, y - 4, 8, 8);
      }
    }
  }

  /** Modules adrift: little crates, bright-edged so they read as something to pick up. */
  private drawLoot(sim: Sim, alpha: number, visible: (x: number, y: number, r: number) => boolean): void {
    const { ctx } = this;
    for (const loot of sim.loot) {
      const x = lerp(loot.px, loot.x, alpha);
      const y = lerp(loot.py, loot.y, alpha);
      if (!visible(x, y, 12)) continue;
      const icon = isItem(loot.item) ? partOf(loot.item).icon : null;
      if (icon) {
        // An item glows in the colour its designer gave it, so it reads from far off.
        const glow = icon.glow ?? icon.border;
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = 14;
        ctx.fillStyle = icon.primary;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = icon.border;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = loot.wear >= DEFAULT_BROKEN_AT ? "#8a5a3a" : "#8d99ad";
      ctx.fillRect(x - 5, y - 4, 10, 8);
      ctx.strokeStyle = "#e6f0ff";
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 5, y - 4, 10, 8);
    }
  }

  private drawShots(sim: Sim, alpha: number): void {
    const { ctx } = this;
    ctx.strokeStyle = "#fff2b0";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const shot of sim.shots) {
      const x = lerp(shot.px, shot.x, alpha);
      const y = lerp(shot.py, shot.y, alpha);
      ctx.moveTo(x, y);
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      ctx.lineTo(x - (shot.vx / speed) * 14, y - (shot.vy / speed) * 14);
    }
    ctx.stroke();
    this.drawBeams(sim, alpha);
  }

  /**
   * The lasers lit this tick (`docs/laser-plan.md`): a thin bright red line with a soft edge, carried
   * along with its ship between ticks, and sparks where it bites.
   */
  private drawBeams(sim: Sim, alpha: number): void {
    if (sim.beams.length === 0) return;
    const { ctx } = this;
    ctx.save();
    ctx.lineCap = "round";
    for (const beam of sim.beams) {
      const { from } = beam;
      const ox = lerp(from.px, from.x, alpha) - beam.shipX;
      const oy = lerp(from.py, from.y, alpha) - beam.shipY;
      const x = beam.x + ox;
      const y = beam.y + oy;
      const ex = beam.ex + ox;
      const ey = beam.ey + oy;
      for (const [width, colour] of [
        [7, "rgba(255, 60, 60, 0.12)"],
        [3.5, "rgba(255, 70, 70, 0.35)"],
        [1.4, "#ffd0d0"],
      ] as const) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      if (!beam.hit) continue;
      ctx.fillStyle = "rgba(255, 190, 140, 0.95)";
      for (let i = 0; i < 4; i++) {
        if (Math.random() < 0.4) continue;
        ctx.fillRect(ex + (Math.random() - 0.5) * 10, ey + (Math.random() - 0.5) * 10, 1.6, 1.6);
      }
    }
    ctx.restore();
  }

  private updateParticles(seconds: number): void {
    const { ctx } = this;
    this.particles = this.particles.filter((p) => {
      p.life -= seconds;
      if (p.life <= 0) return false;
      p.x += p.vx * seconds;
      p.y += p.vy * seconds;
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      return true;
    });
    ctx.globalAlpha = 1;
  }

  /** The ships under a station's roof this frame, so not drawn: those at a berth, or with the roof open to the player, are. */
  private readonly roofed = new Set<Ship>();

  private findRoofed(sim: Sim): void {
    this.roofed.clear();
    for (const pilot of sim.pilots) {
      const station = pilot.ship.dock ? sim.underRoof(pilot.ship) : null;
      if (station && !this.roofOpen(sim, station)) this.roofed.add(pilot.ship);
    }
  }

  /** Whether a station's roof is drawn faded: the ship the camera is on is inside its outline or held by its dock, or over what a dev stage adds. */
  private roofOpen(sim: Sim, station: Poi): boolean {
    const ship = this.follow ?? sim.ship;
    const stage = this.stageOf(sim, station);
    // What it has for real is solid: only inside it does the roof open.
    if (stage > realStage((station as FrameBody).frame).stage) {
      const [dx, dy] = [ship.x - station.x, ship.y - station.y];
      const [cos, sin] = [Math.cos(station.rotation), Math.sin(station.rotation)];
      if (onStage(stage, dx * cos + dy * sin, dy * cos - dx * sin)) return true;
    }
    return sim.insideStation(ship) === station || (ship.dock?.kind === "pad" && ship.dock.stage !== "claimed" && sim.dockBase(ship)?.body === station);
  }

  private drawDrone(sim: Sim, drone: DronePilot, alpha: number): void {
    const { ship } = drone;
    const x = lerp(ship.px, ship.x, alpha);
    const y = lerp(ship.py, ship.y, alpha);
    this.drawShip(ship, x, y, alpha, ship.owner ? OWNED_DRONE_COLOR : DRONE_COLOR, false);
    this.drawTask(sim, drone, x, y, ship.owner ? "#8fc8ff" : "#f2c572");
  }

  /**
   * A pirate only shows when the player has a line of sight to it, and then its cone shows
   * too. Otherwise there's a fading mark where it was last seen. The traffic readouts show
   * everything, along with what each ship is doing. So does the camera on another ship: it isn't
   * the player's eyes.
   */
  private drawFighter(sim: Sim, pilot: FighterPilot, alpha: number): void {
    const { ctx } = this;
    const { ship } = pilot;
    const { tuning } = sim;
    const x = lerp(ship.px, ship.x, alpha);
    const y = lerp(ship.py, ship.y, alpha);
    const pirate = ship.faction === "pirate";
    if (pirate && !tuning.showTraffic && !this.cam && !sim.playerSees(ship)) {
      this.drawGhost(ship);
      return;
    }
    if (pirate) {
      const poi = sim.nearestPoi(ship.x, ship.y);
      const dx = ship.x - poi.x;
      const dy = ship.y - poi.y;
      const cos = Math.cos(poi.rotation);
      const sin = Math.sin(poi.rotation);
      this.ghosts.set(ship, {
        poi,
        x: dx * cos + dy * sin,
        y: -dx * sin + dy * cos,
        seenAt: performance.now(),
      });
    }
    if (tuning.showTraffic || pirate) {
      const half = ((tuning.visionAngle / 2) * Math.PI) / 180;
      const angle = lerp(ship.prevAngle, ship.angle, alpha);
      ctx.fillStyle = pirate ? "rgba(235, 90, 80, 0.07)" : "rgba(110, 235, 170, 0.07)";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, tuning.visionRange, angle - half, angle + half);
      ctx.closePath();
      ctx.fill();
    }
    if (tuning.showTraffic) this.drawTask(sim, pilot, x, y, pirate ? "#eb5a50" : "#6eebaa");
    this.drawShip(ship, x, y, alpha, pirate ? PIRATE_COLOR : DEFENDER_COLOR);

    // A ring that closes as it spots the player, and is whole once it has.
    const spotted = pirate ? pilot.spotted(sim, sim.ship) : 0;
    if (spotted > 0) {
      ctx.strokeStyle = "#ff7a6e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, SHIP_RADIUS + 14, -Math.PI / 2, -Math.PI / 2 + spotted * Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Where a ping comes from right now, and where that is on the canvas. */
  private pingSpot(ping: Renderer["pings"][number], alpha: number) {
    const { speaker } = ping;
    const x = speaker ? lerp(speaker.px, speaker.x, alpha) : ping.x;
    const y = speaker ? lerp(speaker.py, speaker.y, alpha) : ping.y;
    const { camX, camY, scale, width, height } = this.view;
    const screenX = (x - camX) * scale + width / 2;
    const screenY = (y - camY) * scale + height / 2;
    const onScreen = screenX >= 0 && screenX <= width && screenY >= 0 && screenY <= height;
    return { x, y, screenX, screenY, onScreen };
  }

  private pingColor(ping: Renderer["pings"][number]): string {
    return ping.mayday ? "#ff6b5c" : ping.speaker ? "#a8d8ff" : "#8fe3a1";
  }

  private drawPings(alpha: number, frameSeconds: number): void {
    const { ctx } = this;
    this.pings = this.pings.filter((ping) => ping.age < Math.max(PING_SECONDS, EDGE_PING_SECONDS));
    for (const ping of this.pings) {
      ping.age += frameSeconds;
      const { x, y, onScreen } = this.pingSpot(ping, alpha);
      if (!onScreen || ping.age >= PING_SECONDS) continue;
      const share = Math.min(1, ping.age / PING_SECONDS);
      ctx.globalAlpha = (1 - share) * 0.8;
      ctx.strokeStyle = this.pingColor(ping);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, SHIP_RADIUS + 6 + share * (ping.mayday ? 160 : 70), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * For lines from off screen: the edge of a big ring pushes in a little way from roughly
   * the side it came from, covering part of that edge, then fades. In canvas pixels.
   */
  private drawEdgePings(alpha: number): void {
    const { ctx } = this;
    const { width, height, dpr } = this.view;
    const centerX = width / 2;
    const centerY = height / 2;
    for (const ping of this.pings) {
      if (ping.age >= EDGE_PING_SECONDS) continue;
      const { screenX, screenY, onScreen } = this.pingSpot(ping, alpha);
      if (onScreen) continue;
      const angle = Math.atan2(screenY - centerY, screenX - centerX) + ping.bend;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      // How far from the middle of the screen to its edge, this way.
      const toEdge = Math.min(
        Math.abs(dx) > 1e-6 ? centerX / Math.abs(dx) : Infinity,
        Math.abs(dy) > 1e-6 ? centerY / Math.abs(dy) : Infinity,
      );
      const share = Math.min(1, ping.age / EDGE_PING_SECONDS);
      const reach = Math.min(width, height) * EDGE_PING_DEPTH * Math.sqrt(share);
      // A ring this big pokes in `reach` deep across about EDGE_PING_SPAN of the screen.
      const span = Math.min(width, height) * EDGE_PING_SPAN;
      const depth = Math.min(width, height) * EDGE_PING_DEPTH;
      const radius = (span * span) / 4 / (2 * depth) + depth / 2;
      const ringX = centerX + dx * (toEdge - reach + radius);
      const ringY = centerY + dy * (toEdge - reach + radius);
      ctx.globalAlpha = (1 - share) * 0.85;
      ctx.strokeStyle = this.pingColor(ping);
      ctx.lineWidth = 3 * dpr;
      ctx.beginPath();
      ctx.arc(ringX, ringY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The black market's freighter: dark, with a red stripe, and flames when it burns. */
  private drawBlackMarket(sim: Sim, alpha: number): void {
    const market = sim.blackMarket;
    if (!market) return;
    const { ctx } = this;
    const half = BLACK_MARKET_LENGTH / 2;
    ctx.save();
    ctx.translate(lerp(market.px, market.x, alpha), lerp(market.py, market.y, alpha));
    ctx.rotate(market.angle);
    // Burning forward speeds it up; braking fires from the nose.
    const real = this.flames.world;
    if (real > 0) {
      // The same plume as a ship's, in its stripe's red.
      const red = glowColor([184, 72, 60]);
      if (market.burn > 0) this.drawPlume(-half + 6, 0, Math.PI, 1, 2.4, red, 0, real);
      if (market.burn < 0) this.drawPlume(half - 6, 0, 0, 1, 2.4, red, 0, real);
    }
    if (real < 1) {
      if (real > 0) ctx.globalAlpha = 1 - real;
      if (market.burn > 0) this.drawFlame(-half - 4, 0, Math.PI, 3, 12);
      if (market.burn < 0) this.drawFlame(half + 4, 0, 0, 3, 12);
      if (real > 0) ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#2a2226";
    ctx.strokeStyle = "#7a3a3a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(-half, -BLACK_MARKET_WIDTH / 2, BLACK_MARKET_LENGTH, BLACK_MARKET_WIDTH);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#b8483c";
    ctx.fillRect(-half, -4, BLACK_MARKET_LENGTH, 8);
    ctx.restore();
  }

  /** A fading mark where a pirate was last seen, carried along with what it was near. */
  private drawGhost(ship: Ship): void {
    const ghost = this.ghosts.get(ship);
    if (!ghost) return;
    const fade = 1 - (performance.now() - ghost.seenAt) / GHOST_MILLISECONDS;
    if (fade <= 0) return;
    const { ctx } = this;
    const cos = Math.cos(ghost.poi.rotation);
    const sin = Math.sin(ghost.poi.rotation);
    const x = ghost.poi.x + ghost.x * cos - ghost.y * sin;
    const y = ghost.poi.y + ghost.x * sin + ghost.y * cos;
    ctx.globalAlpha = 0.7 * fade;
    ctx.strokeStyle = "#eb5a50";
    ctx.fillStyle = "#eb5a50";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(x, y, SHIP_RADIUS + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "16px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", x, y);
    ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 1;
  }

  private drawTask(
    sim: Sim,
    pilot: { task: string; ship: Ship },
    x: number,
    y: number,
    color: string,
  ): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.font = "14px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${pilot.task} ${sim.oreIn(pilot.ship)}/${sim.cargoSpace(pilot.ship)}`, x, y + SHIP_RADIUS + 22);
  }

  private drawShip(
    ship: Ship,
    x: number,
    y: number,
    alpha: number,
    [red, green, blue]: number[],
    /** Whether it leaves a trail: drones don't, or a swarm would scribble the screen full. */
    trail = true,
  ): void {
    if (this.roofed.has(ship)) return;
    const { ctx } = this;
    const angle = lerp(ship.prevAngle, ship.angle, alpha);

    if (ship.burning > 0) {
      const reach = 26 + ship.burning * 34;
      const heat = ctx.createRadialGradient(x, y, 4, x, y, reach);
      heat.addColorStop(0, `rgba(255, 170, 70, ${0.85 * ship.burning})`);
      heat.addColorStop(1, "rgba(255, 90, 30, 0)");
      ctx.fillStyle = heat;
      ctx.beginPath();
      ctx.arc(x, y, reach, 0, Math.PI * 2);
      ctx.fill();
    }

    // Direction of travel, since with inertia it often differs from the nose.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 5) {
      const length = Math.min(90, 20 + speed * 0.08);
      ctx.strokeStyle = "rgba(143, 180, 255, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (ship.vx / speed) * length, y + (ship.vy / speed) * length);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const r = SHIP_RADIUS;
    const real = this.strengthOf(ship, this.flames);
    if (real > 0) this.drawExhaust(ship, x, y, angle, alpha, [red, green, blue], trail);
    // The old flame goes as the real one comes.
    if (real > 0) ctx.globalAlpha = 1 - real;
    // A flame's size shows its throttle. Even the faintest trim stays visible. Each comes out of
    // its thruster, the way it faces.
    if (real < 1) for (const mount of hullMounts(ship.model)) {
      if (!mount.role || !works(ship.fit[mount.id])) continue;
      const level = ship.firing.get(mount.role as ThrusterId);
      if (level === undefined) continue;
      const main = mount.role === "thrusterMain";
      const turn = mount.role === "thrusterRotateLeft" || mount.role === "thrusterRotateRight";
      const [length, width, out] = main ? [2, 4, 1.5] : turn ? [0.7, 2, 1] : [1, 3, 1];
      const direction = facing(mount);
      const size = mount.scale;
      const x = mount.x * r + Math.cos(direction) * out * size;
      const y = mount.y * r + Math.sin(direction) * out * size;
      this.drawFlame(x, y, direction, length * size * (0.2 + 0.8 * level), width * size * (0.5 + 0.5 * level));
    }

    if (real > 0) ctx.globalAlpha = 1;

    // Worn by share of its own hull, so a 300-point hull starts at its own colour, not past blue.
    const tint = hullTint([red, green, blue], ship.hull, hullMax(ship.model));
    const now = performance.now() / 1000;
    setArtTime(now + this.phaseOf(ship));
    setArtState(this.artStateOf(ship, now));
    // The light in the ship's own frame: the world's, turned back by the ship's heading.
    setArtLight(this.light === null ? null : this.light - angle, this.strengthOf(ship, this.lit));
    const hurt = drawVectorShip(ctx, ship, tint, this.tankFill(ship));
    // A broken part sparks all the time; a damaged one now and then.
    for (const { at: [bx, by], broken } of hurt) if (broken || Math.random() < DAMAGED_SPARKS) this.drawSparks(bx, by);
    this.drawCargo(ship);
    this.drawPods(ship);
    // Critical: it's coming apart.
    if (ship.critical > 0) for (let i = 0; i < 3; i++) this.drawSparks((Math.random() - 0.5) * r * 2, (Math.random() - 0.5) * r * 1.6);
    // Every turret draws on its own mount, with its own gun, turned its own way.
    for (const base of turretMounts(ship)) {
      const turret = ship.fit[base.id];
      if (!turret) continue;
      const slot = turretGunId(base.id);
      const gun = ship.fit[slot];
      const held = ship.turretAngles[slot] ?? facing(base);
      const before = ship.prevTurretAngles[slot] ?? held;
      const turn = Math.atan2(Math.sin(held - before), Math.cos(held - before));
      const metal = colorOf(moduleColor(turret, "#c9d4e6"));
      drawTurret(ctx, {
        x: base.x * r,
        y: base.y * r,
        // The aim is smoothed between steps, so the gun doesn't jump on its base.
        angle: before + turn * alpha,
        scale: base.scale ?? 1,
        alpha: base.alpha,
        part: turret.part,
        gun: gun ?? null,
        gunMount: slot,
        colours: { metal, rim: mix(metal, [255, 255, 255], 0.35) },
      });
      // Frost over a turret's gun that has gone cold (`docs/cloud-hazards-plan.md`, step 2).
      const chill = Math.max(turret.cold ?? 0, gun?.cold ?? 0);
      if (chill > 0.02) drawFrost(ctx, { id: slot, x: base.x * r, y: base.y * r, scale: base.scale ?? 1 }, chill);
    }
    ctx.restore();
    setArtTime(null);
    setArtState(null);
    setArtLight(null);
    this.drawStanding(ship, x, y);
  }

  /** The player's ship is ahead of everything else in the new look. */
  private strengthOf(ship: object, strengths: { own: number; world: number }): number {
    return ship === this.sim?.ship ? strengths.own : strengths.world;
  }

  /**
   * What's happening to a ship, for its state-driven shapes: its own snapshot, with the approach held
   * a moment after it stops, and the spins' memory kept with the ship.
   */
  private artStateOf(ship: Ship, now: number): ArtState | null {
    if (!this.sim) return null;
    let memory = this.artMemory.get(ship);
    if (!memory) {
      memory = { spins: new SpinMemory(), warm: new WarmMemory() };
      this.artMemory.set(ship, memory);
    }
    const state = shipArtState(this.sim, ship);
    memory.approach = holdApproach(state.approach, memory.approach, now);
    state.approach = memory.approach.distance;
    state.spins = memory.spins;
    state.warm = memory.warm;
    return state;
  }

  /** The phase a ship's lights blink to: made up on first sight, and kept for as long as it lives. */
  private phaseOf(ship: Ship): number {
    let phase = this.phases.get(ship);
    if (phase === undefined) {
      phase = Math.random() * 60;
      this.phases.set(ship, phase);
    }
    return phase;
  }

  /**
   * How full a ship's tanks read, for their art: what it holds against what it has fitted. With
   * fuel off there's no level to show, so no tank art either, and the game looks as it always did.
   */
  private tankFill(ship: Ship): number | null {
    if (!this.showFuel) return null;
    const capacity = tankCapacity(ship);
    return capacity > 0 ? ship.fuel / capacity : 0;
  }

  /**
   * An escape pod: a small capsule with a blinking light, flying itself to a shipyard. The player's
   * keeps the way it last moved; an NPC's (`sim.pods`) points the way it's going.
   */
  private drawPod(down: PodFlight, alpha: number, player = true): void {
    const { ctx } = this;
    const x = lerp(down.px, down.x, alpha);
    const y = lerp(down.py, down.y, alpha);
    const dx = down.x - down.px;
    const dy = down.y - down.py;
    const moving = Math.hypot(dx, dy) > 0.01;
    if (moving && player) this.podAngle = Math.atan2(dy, dx);
    const angle = player ? this.podAngle : Math.atan2(down.vy, down.vx);
    const cruising = down.flying;
    const now = performance.now();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (cruising) {
      const flicker = 0.8 + Math.random() * 0.4;
      ctx.fillStyle = "rgba(255, 170, 80, 0.9)";
      ctx.beginPath();
      ctx.moveTo(-6, -2.5);
      ctx.lineTo(-6 - 12 * flicker, 0);
      ctx.lineTo(-6, 2.5);
      ctx.closePath();
      ctx.fill();
    }
    // A blunt capsule, nose forward.
    ctx.fillStyle = "#dfe7f3";
    ctx.strokeStyle = "#8d99ad";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.quadraticCurveTo(6, -5, 0, -5);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-6, 4);
    ctx.lineTo(0, 5);
    ctx.quadraticCurveTo(6, 5, 8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#4a6a8f";
    ctx.beginPath();
    ctx.arc(2.5, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // A beacon that blinks, with a ring so it reads at any zoom.
    if (Math.floor(now / 450) % 2 === 0) {
      ctx.fillStyle = "#ff6b5c";
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 107, 92, 0.45)";
      ctx.lineWidth = 1.5 / Math.max(0.3, this.view.scale / this.view.dpr);
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** A few flickering sparks: a part that's broken but not gone. */
  private drawSparks(x: number, y: number): void {
    const { ctx } = this;
    ctx.fillStyle = "rgba(255, 220, 120, 0.9)";
    for (let i = 0; i < 2; i++) {
      if (Math.random() < 0.6) continue;
      ctx.fillRect(x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 6, 1.2, 1.2);
    }
  }

  /**
   * What's in the bays: every item on its cell of its bay's grid, ore in its own colour. A lane
   * hauler carries its load apart from its bays (`tuning.haulerVolume`): its boxes fill front to
   * back with blocks, in proportion to how full it is.
   */
  private drawCargo(ship: Ship): void {
    const sim = this.sim;
    if (!sim) return;
    const boxes = bayBoxes(ship);
    const hauler = sim.laneHaulers.find((pilot) => pilot.ship === ship);
    // A hull with pod places shows its hauler's load as pods, not bay blocks.
    const pods = hauler !== undefined && haulerPods(ship.model, true);
    let blocks = hauler && !pods ? Math.round((sim.bayTotal(ship) * sim.haulerVolumeUsed(hauler)) / Math.max(1, sim.tuning.haulerVolume)) : 0;
    for (const { mount, grid } of sim.bays(ship)) {
      const box = boxes.find((each) => each.mount === mount);
      if (!box || pods) continue;
      const cells: { rect: Rect; ore: boolean; broken: boolean }[] = [];
      if (hauler) {
        // Row by row from the far end of the bay, away from its entry, as packing would go.
        const fill = Math.min(blocks, grid.w * grid.h);
        blocks -= fill;
        for (let i = 0; i < fill; i++) cells.push({ rect: gridRect(box, grid, i % grid.w, grid.h - 1 - Math.floor(i / grid.w), 1, 1), ore: true, broken: false });
      } else {
        for (const item of ship.hold) {
          if (item.bay !== mount) continue;
          const { w, h } = footprint(item);
          cells.push({ rect: gridRect(box, grid, item.x, item.y, w, h), ore: isOreItem(item.module.part), broken: !isOreItem(item.module.part) && !works(item.module) });
        }
      }
      if (cells.length > 0) this.drawBayCells(box, cells);
      const loose = ship.loose.filter((block) => block.bay === mount);
      if (loose.length > 0) this.drawLoose(box, grid, loose);
    }
  }

  /**
   * A lane hauler's load on a hull with pod places (`docs/working-look-plan.md`, step 3): pods from
   * the front, each in its item's colour, cradles where empty, and a changed pod sliding in or out
   * at the near side while clamped.
   */
  private drawPods(ship: Ship): void {
    const sim = this.sim;
    if (!sim) return;
    const places = hullPods(ship.model);
    const hauler = sim.laneHaulerOf(ship);
    if (!hauler || places.length === 0) return;
    const layout = podLayout(hauler.items, sim.tuning.haulerVolume);
    while (layout.length < places.length) layout.push(null);
    const clamped = ship.dock?.stage === "clamped";
    const now = performance.now() / 1000;
    let board = this.podBoards.get(ship);
    if (!board) {
      board = new PodBoard(layout);
      this.podBoards.set(ship, board);
    } else board.update(layout, clamped, now);
    const near = clamped ? this.podNearSide(ship) : 1;
    const { ctx } = this;
    const r = SHIP_RADIUS;
    const edge = hullEdge(ship.model);
    const halfHeight = edge.length > 0 ? Math.max(...edge.map(([, y]) => Math.abs(y))) * r : 4 * r;
    ctx.save();
    if (edge.length >= 3) {
      ctx.beginPath();
      edge.forEach(([x, y], i) => (i ? ctx.lineTo(x * r, y * r) : ctx.moveTo(x * r, y * r)));
      ctx.closePath();
      ctx.clip();
    }
    for (const pod of places) drawPodCradle(ctx, pod, r);
    for (let slot = 0; slot < places.length; slot++) {
      const pod = places[slot];
      const seen = board.seen(slot, now);
      if (!seen.item) continue;
      const placeY = pod.y * r;
      const edgeY = near * (halfHeight + (pod.h * r) / 2 + 2);
      const y = placeY + (edgeY - placeY) * seen.away;
      const colour = partOf(seen.item).icon?.primary ?? ORE_COLORS[0];
      drawPod(ctx, pod.x * r, y, pod.w * r, pod.h * r, colour);
    }
    ctx.restore();
  }

  /** Which way across the hull (its +y or -y) is the side nearest the dock or berth it's clamped at. */
  private podNearSide(ship: Ship): number {
    const sim = this.sim;
    const dock = ship.dock;
    if (!sim || !dock || dock.stage !== "clamped") return 1;
    const base = sim.bases.find((each) => each.id === dock.base);
    if (!base) return 1;
    const station = base.body;
    let wx: number;
    let wy: number;
    if (dock.kind === "berth") {
      const berth = berthsOf(station)[dock.index];
      if (!berth) return 1;
      // The berth's out direction is in the station's axes; turn it to the ship's.
      const cos = Math.cos(station.rotation);
      const sin = Math.sin(station.rotation);
      wx = berth.dx * cos - berth.dy * sin;
      wy = berth.dx * sin + berth.dy * cos;
    } else {
      wx = station.x - ship.x;
      wy = station.y - ship.y;
    }
    const sc = Math.cos(-ship.angle);
    const ss = Math.sin(-ship.angle);
    const localY = wx * ss + wy * sc;
    // Out from the body is away from the near side; the station side is opposite it.
    return localY > 0 ? -1 : 1;
  }

  /** Loose blocks in a bay box, tumbling where they are on its grid, rimmed in the entry's yellow (`docs/cargo-bays-plan.md`, step 2). */
  private drawLoose(box: BayBox, grid: { w: number; h: number }, blocks: LooseBlock[]): void {
    const { ctx } = this;
    ctx.save();
    if ((box.alpha ?? 1) < 1) ctx.globalAlpha = box.alpha;
    ctx.translate(box.x, box.y);
    ctx.rotate(box.angle);
    // From the grid's cells into the box: across the grid is across the box, its rows run back from the front end.
    ctx.transform(0, box.h / grid.w, -box.w / grid.h, 0, box.w / 2, -box.h / 2);
    ctx.lineWidth = 0.12;
    ctx.strokeStyle = "rgba(240, 216, 106, 0.95)";
    for (const block of blocks) {
      const { w, h } = blockSize(block.module);
      const ore = isOreItem(block.module.part);
      ctx.save();
      ctx.translate(block.x, block.y);
      ctx.rotate(block.angle);
      ctx.fillStyle = ore ? ORE_COLORS[0] : !works(block.module) ? "rgba(140, 100, 70, 0.85)" : "rgba(70, 120, 140, 0.85)";
      ctx.fillRect(-w / 2 + 0.06, -h / 2 + 0.06, w - 0.12, h - 0.12);
      ctx.strokeRect(-w / 2 + 0.06, -h / 2 + 0.06, w - 0.12, h - 0.12);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * The player's loose block nearest a world point, by index in `Ship.loose`, measured in the
   * ship's own units (cells are tiny on screen, so whoever clicks the ship means the nearest).
   * Null without any.
   */
  looseAt(x: number, y: number): number | null {
    const sim = this.sim;
    if (!sim) return null;
    const ship = sim.ship;
    if (ship.loose.length === 0) return null;
    // Into the ship's frame.
    const dx = x - ship.x;
    const dy = y - ship.y;
    const sx = dx * Math.cos(ship.angle) + dy * Math.sin(ship.angle);
    const sy = -dx * Math.sin(ship.angle) + dy * Math.cos(ship.angle);
    const boxes = bayBoxes(ship);
    let best: number | null = null;
    let closest = Infinity;
    for (const { mount, grid } of sim.bays(ship)) {
      const box = boxes.find((each) => each.mount === mount);
      if (!box) continue;
      // Into the box, then onto its grid: the other way round from drawing.
      const ox = sx - box.x;
      const oy = sy - box.y;
      const bx = ox * Math.cos(box.angle) + oy * Math.sin(box.angle);
      const by = -ox * Math.sin(box.angle) + oy * Math.cos(box.angle);
      const across = box.h / grid.w;
      const along = box.w / grid.h;
      const gx = (by + box.h / 2) / across;
      const gy = (box.w / 2 - bx) / along;
      ship.loose.forEach((block, index) => {
        if (block.bay !== mount) return;
        const distance = Math.hypot((block.x - gx) * across, (block.y - gy) * along);
        if (distance < closest) {
          closest = distance;
          best = index;
        }
      });
    }
    return best;
  }

  /** The cells of one bay box, in its frame and its transparency. */
  private drawBayCells(box: BayBox, cells: { rect: Rect; ore: boolean; broken: boolean }[]): void {
    // The bay's transparency covers what rides in it too.
    const { ctx } = this;
    ctx.save();
    if ((box.alpha ?? 1) < 1) ctx.globalAlpha = box.alpha;
    ctx.translate(box.x, box.y);
    ctx.rotate(box.angle);
    for (const cell of cells) {
      const { rect } = cell;
      ctx.fillStyle = cell.ore ? ORE_COLORS[0] : cell.broken ? "rgba(140, 100, 70, 0.85)" : "rgba(70, 120, 140, 0.85)";
      ctx.strokeStyle = "rgba(160, 220, 230, 0.9)";
      ctx.lineWidth = 0.25;
      ctx.fillRect(rect.x + 0.1, rect.y + 0.1, rect.w - 0.2, rect.h - 0.2);
      ctx.strokeRect(rect.x + 0.1, rect.y + 0.1, rect.w - 0.2, rect.h - 0.2);
    }
    ctx.restore();
  }

  /** A faint red ring while pirates have marked the ship, and a blinking light while it's wanted. */
  private drawStanding(ship: Ship, x: number, y: number): void {
    const { ctx } = this;
    if (ship.marked) {
      ctx.strokeStyle = "rgba(235, 90, 80, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, SHIP_RADIUS + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (ship.wanted && Math.floor(performance.now() / 400) % 2 === 0) {
      ctx.fillStyle = "#ff4a3d";
      ctx.beginPath();
      ctx.arc(x, y - SHIP_RADIUS - 9, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Out of fuel and calling for help (fuel step 4): a slow ring pulsing out, in the fuel colour.
    if (ship.fuelCall !== null && this.showFuel) {
      const pulse = (performance.now() / FUEL_CALL_PULSE_MS) % 1;
      ctx.strokeStyle = `rgba(255, 176, 58, ${0.7 * (1 - pulse)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, SHIP_RADIUS + 6 + pulse * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /**
   * Fuel flowing between two ships alongside (fuel step 4): a beam in the fuel colour from the
   * giver to the taker, like the tractor's lines, with a bright bead running along it.
   */
  private drawFuelBeams(sim: Sim, alpha: number): void {
    if (!this.showFuel) return;
    const { ctx } = this;
    for (const taker of sim.ships) {
      const giver = taker.fuelFrom;
      if (!giver) continue;
      const fromX = lerp(giver.px, giver.x, alpha);
      const fromY = lerp(giver.py, giver.y, alpha);
      const toX = lerp(taker.px, taker.x, alpha);
      const toY = lerp(taker.py, taker.y, alpha);
      ctx.strokeStyle = "rgba(255, 176, 58, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(toX, toY);
      ctx.stroke();
      const along = (performance.now() / 600) % 1;
      ctx.fillStyle = "#ffb03a";
      ctx.beginPath();
      ctx.arc(fromX + (toX - fromX) * along, fromY + (toY - fromY) * along, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The player's own fuel call, over the ship while it lasts: the HUD line every player sees. */
  private drawFuelCall(sim: Sim, x: number, y: number): void {
    if (!this.showFuel || sim.ship.fuelCall === null || sim.note) return;
    const { ctx } = this;
    ctx.fillStyle = "#ffb03a";
    ctx.font = "14px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText("Out of fuel: calling for help", x, y - SHIP_RADIUS - 14);
  }

  /**
   * Real flames on a ship (`docs/real-flames-plan.md`), drawn in its own frame before the hull goes
   * over: a plume from each main engine that fires, a short white jet from each small thruster that
   * fired in the last moment. It also tells the exhaust memory what it saw, for trails and puffs.
   */
  private drawExhaust(ship: Ship, x: number, y: number, angle: number, alpha: number, color: number[], trail: boolean): void {
    const sim = this.sim!;
    const now = this.drawnNow;
    const list = nozzles(hullMounts(ship.model), (id) => works(ship.fit[id as keyof typeof ship.fit]), ship.firing, SHIP_RADIUS);
    // Too small to see a nozzle: the plume alone, holding still.
    const tiny = SHIP_RADIUS * 2 * this.view.scale < 10;
    const glow = glowColor(color);
    this.exhaust.observe(ship, { x, y, angle, vx: ship.vx, vy: ship.vy, carried: ship, alpha }, list, now, {
      trailSeconds: sim.tuning.trailSeconds,
      trail,
      puffs: !tiny,
      color: glow,
    });
    const phase = this.phaseOf(ship);
    const real = this.strengthOf(ship, this.flames);
    for (const nozzle of list) {
      if (nozzle.role === "thrusterMain") {
        if (nozzle.level !== null) this.drawPlume(nozzle.x, nozzle.y, nozzle.direction, nozzle.level, nozzle.scale, glow, tiny ? null : phase, real);
        continue;
      }
      if (tiny) continue;
      const strength = this.exhaust.jet(ship, nozzle.id, now);
      if (strength > 0) this.drawJet(nozzle.x, nozzle.y, nozzle.direction, strength, nozzle.scale, nozzle.role === "thrusterReverse", real);
    }
  }

  /** A soft tongue of light from a nozzle in the current frame, `level` 0 to 1; a null phase holds it still, and `real` is how far real flames are on. */
  private drawPlume(x: number, y: number, direction: number, level: number, scale: number, color: Color, phase: number | null, real: number): void {
    const { ctx } = this;
    const { length, width } = plumeSize(level);
    const r = SHIP_RADIUS * scale;
    const long = length * r * (phase === null ? 1 : breath(this.drawnNow, phase));
    const wide = width * r;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(x, y);
    ctx.rotate(direction);
    // A little into the hull, which goes over it, so it starts at the nozzle's mouth.
    ctx.globalAlpha = Math.min(1, 0.35 + level) * real;
    ctx.drawImage(this.plumeOf(color), -0.12 * r, -wide / 2, long, wide);
    const halo = r * 1.2 * (0.5 + level);
    ctx.globalAlpha = 0.5 * level * real;
    ctx.drawImage(this.glowOf(color), -halo, -halo, halo * 2, halo * 2);
    ctx.restore();
  }

  /** A small thruster's short cold jet; a reverse thruster's is twice as long, being a brake. */
  private drawJet(x: number, y: number, direction: number, strength: number, scale: number, brake: boolean, real: number): void {
    const { ctx } = this;
    const r = SHIP_RADIUS * scale;
    const long = 1.3 * r * (0.35 + 0.65 * strength) * (brake ? 2 : 1);
    const wide = 0.5 * r;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(x, y);
    ctx.rotate(direction);
    ctx.globalAlpha = Math.min(1, 0.25 + 0.7 * strength) * real;
    ctx.drawImage(this.plumeOf(PUFF_COLOR), -0.05 * r, -wide / 2, long, wide);
    const halo = r * 0.6;
    ctx.globalAlpha = 0.5 * strength * real;
    ctx.drawImage(this.glowOf([215, 235, 255]), -halo, -halo, halo * 2, halo * 2);
    ctx.restore();
  }

  /** Each main engine's ribbon, where it burned: the plume's colour round a thin pale core, fading with age. */
  private drawTrails(sim: Sim, alpha: number, visible: (x: number, y: number, r: number) => boolean): void {
    const { ctx } = this;
    const life = sim.tuning.trailSeconds;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const { ship, color, scale, points: all } of this.exhaust.ribbons(this.drawnNow, alpha, life)) {
      // The older, fainter part with every other point: nobody sees the corners there.
      const points = all.filter((p, i) => i === 0 || i === all.length - 1 || p.age < 0.35 || i % 2 === 0);
      // Off screen as a whole: skip it.
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      if (!visible((minX + maxX) / 2, (minY + maxY) / 2, Math.max(maxX - minX, maxY - minY) / 2 + 40)) continue;
      ctx.globalAlpha = this.strengthOf(ship, this.flames);
      const n = points.length;
      const normals = points.map((_, i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(n - 1, i + 1)];
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return [-(b.y - a.y) / l, (b.x - a.x) / l];
      });
      const strength = points.map((p) => p.level * (1 - p.age) ** 1.5);
      const width = points.map((p) => 0.3 * SHIP_RADIUS * scale * (0.55 + 0.75 * p.age));
      const pale = mix(color, [255, 255, 255], 0.65);
      for (const [spread, alphaOf, [red, green, blue]] of TRAIL_LAYERS.map(([w, a, core]) => [w, a, core ? pale : color] as const)) {
        // Neighbouring segments of about the same brightness go in one fill: a trail fades slowly.
        let shade = -1;
        for (let i = 1; i < n; i++) {
          const a = Math.round(((strength[i - 1] + strength[i]) / 2) * alphaOf * TRAIL_SHADES) / TRAIL_SHADES;
          if (a !== shade) {
            if (shade > 0) ctx.fill();
            shade = a;
            if (a <= 0) continue;
            ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${a})`;
            ctx.beginPath();
          }
          if (a <= 0) continue;
          const p = points[i - 1];
          const q = points[i];
          const u = Math.max(0.5, width[i - 1] * spread);
          const v = Math.max(0.5, width[i] * spread);
          const [mx, my] = normals[i - 1];
          const [kx, ky] = normals[i];
          ctx.moveTo(p.x + mx * u, p.y + my * u);
          ctx.lineTo(q.x + kx * v, q.y + ky * v);
          ctx.lineTo(q.x - kx * v, q.y - ky * v);
          ctx.lineTo(p.x - mx * u, p.y - my * u);
          ctx.closePath();
        }
        if (shade > 0) ctx.fill();
      }
    }
    ctx.restore();
  }

  /** The puffs that drifted off small thrusters: soft round white, growing and fading. */
  private drawPuffs(alpha: number): void {
    const { ctx } = this;
    const soft = this.glowOf([232, 244, 255]);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const puff of this.exhaust.drifting(this.drawnNow, alpha)) {
      ctx.globalAlpha = puff.alpha * this.strengthOf(puff.ship, this.flames);
      ctx.drawImage(soft, puff.x - puff.radius, puff.y - puff.radius, puff.radius * 2, puff.radius * 2);
    }
    ctx.restore();
  }

  /** A plume's picture in a colour, made once and kept. */
  private plumeOf(color: Color): HTMLCanvasElement {
    const key = color.join();
    let canvas = this.plumes.get(key);
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 96;
      const context = canvas.getContext("2d")!;
      const image = context.createImageData(256, 96);
      image.data.set(plumePixels(color, 256, 96));
      context.putImageData(image, 0, 0);
      this.plumes.set(key, canvas);
    }
    return canvas;
  }

  /** A soft round glow in a colour, made once and kept. */
  private glowOf(color: Color): HTMLCanvasElement {
    const key = color.join();
    let canvas = this.glows.get(key);
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const context = canvas.getContext("2d")!;
      const [red, green, blue] = color;
      const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 1)`);
      gradient.addColorStop(0.35, `rgba(${red}, ${green}, ${blue}, 0.35)`);
      gradient.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
      context.fillStyle = gradient;
      context.fillRect(0, 0, 64, 64);
      this.glows.set(key, canvas);
    }
    return canvas;
  }

  /** Exhaust in the ship's local space: `direction` is where the flame points. */
  private drawFlame(x: number, y: number, direction: number, length: number, width: number): void {
    const { ctx } = this;
    const reach = SHIP_RADIUS * length * (0.75 + Math.random() * 0.5);
    const cos = Math.cos(direction);
    const sin = Math.sin(direction);
    ctx.fillStyle = "#ffae57";
    ctx.beginPath();
    ctx.moveTo(x - sin * width, y + cos * width);
    ctx.lineTo(x + cos * reach, y + sin * reach);
    ctx.lineTo(x + sin * width, y - cos * width);
    ctx.closePath();
    ctx.fill();
  }

  /** The two indicators, home and destination, and then a marker for each of the dev's own. */
  private drawPointers(sim: Sim, width: number, height: number, scale: number, dpr: number, pointer: { x: number; y: number } | null): void {
    const viewHalfWidth = width / 2 / scale;
    const viewHalfHeight = height / 2 / scale;
    const meters = sim.ship.parts.has("meters");
    // Where the two arrows came out, so a tooltip can hang off whichever one the mouse is on.
    const arrows: NamedArrow[] = [];
    for (const { slot, label, name, reading } of sim.pointers(viewHalfWidth, viewHalfHeight)) {
      // Home flashes once the hold is full: the arrow saying come and sell, home or far from it.
      const full = slot === "home" && sim.oreIn(sim.ship) >= sim.cargoSpace(sim.ship);
      const lit = full && Math.floor(performance.now() / 350) % 2 === 0;
      const color = slot === "home" ? (lit ? POINTER_HOME_FLASH : POINTER_HOME) : (POINTER_COLORS[label] ?? POINTER_NEUTRAL);
      const arrow = this.drawPointer(reading, color, label, slot === "home" ? 0.22 : 0.34, meters, width, height, dpr);
      if (name) arrows.push({ ...arrow, label, name });
    }
    this.arrowTip(arrows, pointer, dpr);
    if (!this.dev) return;
    for (let i = 0; i < sim.drones.length; i++) {
      const drone = sim.drones[i];
      const reading = sim.readShip(drone.ship, viewHalfWidth, viewHalfHeight);
      if (reading.distance > 0) {
        const owned = drone.ship.owner !== null;
        this.drawPointer(
          reading,
          owned ? "#8fc8ff" : "#f2c572",
          owned ? `your wingman ${i + 1}` : `wingman ${i + 1}`,
          0.28,
          meters,
          width,
          height,
          dpr,
        );
      }
    }
    if (!sim.tuning.showTraffic) return;
    sim.traffic.forEach((pilot, i) => {
      const reading = sim.readShip(pilot.ship, viewHalfWidth, viewHalfHeight);
      if (reading.distance > 0) {
        this.drawPointer(reading, "#a8adb8", `traffic ${i + 1}`, 0.28, meters, width, height, dpr);
      }
    });
    for (const pilot of sim.laneHaulers) {
      const reading = sim.readShip(pilot.ship, viewHalfWidth, viewHalfHeight);
      if (reading.distance > 0) this.drawPointer(reading, "#d8c08a", "hauler", 0.28, meters, width, height, dpr);
    }
    for (const pilot of sim.fighters) {
      const reading = sim.readShip(pilot.ship, viewHalfWidth, viewHalfHeight);
      const pirate = pilot.ship.faction === "pirate";
      if (reading.distance > 0) {
        this.drawPointer(
          reading,
          pirate ? "#eb5a50" : "#6eebaa",
          pirate ? "pirate" : "defender",
          0.28,
          meters,
          width,
          height,
          dpr,
        );
      }
    }
  }

  /**
   * Past the arrow's tip, the solid marker sits further out the greater the
   * distance, and reaches the tip as the POI comes into view. The hollow marker is the distance
   * a few seconds ahead: inside the solid one when closing, outside when not.
   * Those marks and the numbers need the meters part. The arrow and name don't.
   * Answers where the arrow's nose is, so a tooltip can hang off it.
   */
  private drawPointer(
    reading: PoiReading,
    color: string,
    name: string,
    ring: number,
    meters: boolean,
    width: number,
    height: number,
    dpr: number,
  ): Arrow {
    const { ctx } = this;
    const dir = Math.atan2(reading.dy, reading.dx);
    const radius = Math.min(width, height) * ring;
    const tip = 14 * dpr;
    const offset = (distance: number) =>
      Math.min(MARKER_MAX_OFFSET, MARKER_SCALE * Math.log1p(distance / 100)) * dpr;
    const ahead = Math.max(0, reading.distance - reading.closing * MARKER_LOOK_SECONDS);
    const nose = { x: width / 2 + Math.cos(dir) * radius, y: height / 2 + Math.sin(dir) * radius };

    ctx.save();
    ctx.translate(nose.x, nose.y);
    ctx.rotate(dir);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ctx.moveTo(tip, 0);
    ctx.lineTo(-8 * dpr, -9 * dpr);
    ctx.lineTo(-8 * dpr, 9 * dpr);
    ctx.closePath();
    ctx.fill();

    if (meters) {
      this.tracePointerMark(tip + offset(reading.distance), dpr);
      ctx.fill();
      this.tracePointerMark(tip + offset(ahead), dpr);
      ctx.stroke();
    }
    ctx.restore();

    const speed = Math.round(Math.abs(reading.closing));
    const trend = speed === 0 ? "" : ` ${reading.closing > 0 ? "\u2193" : "\u2191"}${speed}`;
    const text = meters ? `${name} ${Math.round(reading.distance)}${trend}` : name;
    const word = { x: width / 2 + Math.cos(dir) * (radius - 52 * dpr), y: height / 2 + Math.sin(dir) * (radius - 52 * dpr) };
    ctx.fillStyle = color;
    ctx.font = `${12 * dpr}px Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.fillText(text, word.x, word.y);
    // Measured after the transform is back, so the width is in the same pixels as the drawing.
    return { nose, word: { ...word, halfWidth: ctx.measureText(text).width / 2 } };
  }

  /**
   * The tooltip for whichever of the two arrows the mouse is over: the word the arrow says,
   * then the name of the thing it points at. Called every frame, so it goes when the pointer
   * does, and it stays off while something's being dragged.
   */
  private arrowTip(arrows: NamedArrow[], pointer: { x: number; y: number } | null, dpr: number): void {
    if (!pointer) {
      canvasTip(null, () => "");
      return;
    }
    const x = pointer.x * dpr;
    const y = pointer.y * dpr;
    let best: NamedArrow | null = null;
    let closest = Infinity;
    for (const arrow of arrows) {
      const { nose, word } = arrow;
      // On the arrow itself, or anywhere along the word it says.
      const toNose = Math.hypot(x - nose.x, y - nose.y);
      const onWord = Math.abs(x - word.x) <= word.halfWidth && Math.abs(y - word.y) <= 8 * dpr;
      const gap = onWord ? 0 : toNose;
      if (gap < closest && (onWord || toNose <= POINTER_HOVER * dpr)) {
        closest = gap;
        best = arrow;
      }
    }
    if (!best) {
      canvasTip(null, () => "");
      return;
    }
    // Kept in a const of its own, so the tooltip's content reads it without a narrowing.
    const arrow = best;
    canvasTip({ x: arrow.nose.x / dpr, y: arrow.nose.y / dpr }, () => `${arrow.label}\n${arrow.name}`);
  }

  /**
   * The tooltip for a station the mouse is over: its name, what it holds, when its hauler comes
   * and what it would pay for the ore in the hold, with a red cross when it's full. Asked every
   * frame, so it follows the station round its orbit and goes when the pointer does.
   */
  private stationTip(sim: Sim, pointer: { x: number; y: number } | null, dpr: number): void {
    if (!pointer) return;
    const { camX, camY, scale, width, height } = this.view;
    const at = { x: camX + (pointer.x * dpr - width / 2) / scale, y: camY + (pointer.y * dpr - height / 2) / scale };
    for (const spot of this.stationSpots) {
      if (!onStation(sim, spot, at)) continue;
      const tip = sim.stationTip(spot.base, sim.ship, this.dev);
      canvasTip(pointer, () => tip.text, tip.full);
      return;
    }
  }

  private tracePointerMark(x: number, dpr: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x + 6 * dpr, 0);
    ctx.lineTo(x - 3 * dpr, -5 * dpr);
    ctx.lineTo(x - 3 * dpr, 5 * dpr);
    ctx.closePath();
  }
}

/** Whether a world point is on a station drawn at `spot`: its body, what is being built beside it, or its dock zone. */
function onStation(sim: Sim, spot: { base: Base; x: number; y: number; rotation: number }, at: { x: number; y: number }): boolean {
  const dx = at.x - spot.x;
  const dy = at.y - spot.y;
  const cos = Math.cos(spot.rotation);
  const sin = Math.sin(spot.rotation);
  // Back into the station's own frame, where its box sits square.
  const x = dx * cos + dy * sin;
  const y = -dx * sin + dy * cos;
  const zone = zoneOf(spot.base.body);
  return sim.overStationAt(spot.base, { x, y }) || (!!zone && Math.hypot(x - zone.x, y - zone.y) <= zone.size);
}

/** A module's colour: its own while it works, orange once damaged, near black once destroyed. */
function moduleColor(module: Module, working: string): string {
  if (module.wear >= 1) return "#2e2a28";
  if (!works(module)) return "#ff8a3a";
  return working;
}

/** A colour like "#ff4a5a" (or "#f45") with an alpha, as "rgba(...)". Anything else comes back as it was. */
function withAlpha(colour: string, alpha: number): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour)?.[1];
  if (!hex) return colour;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
