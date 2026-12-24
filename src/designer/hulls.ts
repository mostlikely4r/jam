/**
 * Dev only: the hull designer. Three pages, each a designer of its own, every section of the
 * side panel collapsible and collapsed until opened:
 * - Hulls: pick a hull from the list. It has what it's used for, the programs its computer
 *   comes with, its own stats and its mounts drawn big, as a blueprint, to add, remove, move,
 *   turn and size. A mount has a name, the mount types it supports, the part a bare hull comes
 *   with there and, for a thruster, the control that fires it. Below "Bare hull comes with",
 *   a preview picks a part to overlay on the blueprint as it shows in game: it starts on the
 *   part the bare hull comes with, none or any part that fits can be picked instead. What's on
 *   a mount goes with it and works the way it faces: a thruster pushes away from its flame, a
 *   gun fires and a tractor looks the way they point. Each mount also has a transparency and
 *   a draw order for how it shows in game: 0 is the hull level and below 0 draws underneath
 *   the hull. A decal mount's preview picks the decal it shows (the cockpit glass, say), for
 *   looks only.
 * - Parts: pick a part from the list. Which mount types it fits: it goes on a mount that supports
 *   one of them. Its stats can be edited, kept in the ship file over the code's. Its icon is
 *   picked from the glyph set, with three colours and a mark, kept the same way. A decal part is
 *   looks only, and only for decal mounts. "Show on hull" can be none, to show just the part.
 * - Mount types: the list both pick from.
 * - Items: one generic list of goods: each is an ore, a part made from ore, or a module. A type,
 *   a shape, a volume, a price, a blueprint price, an icon with a glow for when it floats loose,
 *   and the recipe that makes it, kept on the item. A module is an item and a part at once, with
 *   the same id: the item owns what shows and what it costs. Kept in src/items.json.
 * - Programs: what a pilot buys and loads into a computer. Their own records, because they need
 *   different stats: a flat price, a tier and an icon, and nothing a station's stock provides.
 *   Kept in src/programs.json, saved with its own button.
 * Changes are in the game at once; Save writes them all to src/hulls.json, which the game ships with.
 */
import { newTemplateId, TEMPLATE_ROLE_NAMES, TEMPLATE_ROLES, TEMPLATES, type TemplateRole } from "../templates";
import {
  shipModels,
  copyHull,
  hullsChanged,
  removeHull,
  decalChoices,
  DECAL_PARTS,
  facing,
  HULL_EDGE,
  HULL_INFO,
  HULL_MOUNTS,
  isFrame,
  HULL_SHAPES,
  HULL_USE_NAMES,
  HULL_USES,
  hullDefaults,
  defaultInsideOf,
  insideMountOf,
  pruneDefaultInside,
  addPoint,
  dragPoint,
  hullIdName,
  hullInfo,
  hullName,
  isDecal,
  removePoint,
  SHAPE_ROLES,
  SHAPE_ROLE_NAMES,
  type ArtShape,
  type HullPoint,
  type ShapeDrive,
  type ShapeFade,
  type ShapeRole,
  MOUNT_TYPES,
  mountTakes,
  mountThrust,
  onEdge,
  onGrid,
  MOUNT_ACCEPTS,
  acceptsChanged,
  partMounts,
  setAccepts,
  resetPartStats,
  brokenAt,
  damagedAt,
  validThresholds,
  wearLevel,
  PART_ART,
  resetPartArt,
  SHIPPED_SHIPS,
  shipFileNow,
  THRUSTER_ROLES,
  turretGunId,
  topUpShipFile,
  useShipFile,
  type HullUse,
  type HullInfo,
  type Loadout,
  type Module,
  type Mount,
  type MountId,
  type PartArt,
  type ShipFile,
  itemOwned,
  programsUse,
  type Budget,
} from "../fitting";
import { PART_KINDS, partOf, PARTS, SHIP_MODELS, SUBTYPES, type Part, type PartIcon, type PartId, type PartKind, type ShipModel, type ThrusterRole } from "../parts";
import { defaultFactory, defaultRecipeTime, FACTORY_KINDS, ITEMS, ITEM_TYPES, itemDef, itemsFileNow, SHIPPED_ITEMS, useItemsFile, type FactoryKind, type ItemDef, type ItemsFile, type ItemType } from "../items";
import { PACKAGES, packageDef, PROGRAMS, PROGRAM_PARTS, programDef, programsFileNow, SHIPPED_PROGRAMS, useProgramsFile, needsMet, type ProgramDef, type ProgramPackage, type ProgramsFile } from "../programs";
import type { GlyphId } from "../glyphs";
import { EVERY_GLYPH, glyphIcon, iconEl } from "../icons";
import { DEFAULTS } from "../tuning";
import { HULL_BLUEPRINT_SHARE, worth } from "../pricing";
import { bayBoxes, drawBay, drawDecal, drawDecals, drawHull, drawPartArt, drawTanks, drawTurret, GLASS_HEX, hullArtReach, METAL_HEX, RIM_HEX, setArtMount, setArtState, setArtTime, SHADE_HEX, tankBoxes } from "../shipArt";
import { drawFrame } from "../stationArt";
import { SpinMemory, WarmMemory, type ArtState } from "../artState";
import { multiSelect, withoutPick, withPick } from "./multiselect";
import { blinkOf, blinkStart, defaultShade, dragHandle, driveFields, driveOf, fadeStart, hitShape, insidePolygon, previewState, restFor, shapeGrips, spinOf, type BlinkFields, type DriveChoice, type ShapeHandle } from "./shapes";
import { acrossOfSlider, clampMountScale, gridStep, SCALE_SLIDER_STEPS, scaleStep, sliderOfAcross } from "./blueprint";
import { UndoStack } from "./undo";
import { shippedWorld } from "./shipped";
import { copyChoices, copyDefinition, copyName, deleteDefinition, renameDefinition, type CopySource } from "./definitions";
import { stationSettings, walk } from "./world";
import { FRAME_PART_KINDS, FRAME_PARTS, framePartRefusal, type FramePartKind } from "../frameParts";
import { RoomEditor } from "./rooms";
import { frameLayoutProblems, mountInterior, placeOf } from "./interiors";

/** The hulls the game's own code flies by name (traffic, a new game, pirates, defenders): never removed. */
const CODE_HULLS: readonly ShipModel[] = ["racer", "floater", "defender", "pirate", "drone"];

/** Why a hull can't be removed, in words, or null when it can: the code flies it, or the world file names it. */
export function whyKeepHull(model: ShipModel): string | null {
  if (CODE_HULLS.includes(model)) return "One of the game's own hulls: its code flies it by name.";
  if (SHIP_MODELS.length <= 1) return "The last hull.";
  const named = walk(shippedWorld())
    .map((entry) => entry.node)
    .filter((node) => node.spawns.includes(model) || (node.kind === "station" && stationSettings(node).hulls.includes(model)))
    .map((node) => node.name);
  if (named.length > 0) return `The world file names it at ${named.join(", ")}: take it off there first.`;
  return null;
}

const R = 12;
const DRAFT_KEY = "jam-ships-draft";
const ITEMS_DRAFT_KEY = "jam-items-draft";
const PROGRAMS_DRAFT_KEY = "jam-programs-draft";
const byName = (a: string, b: string) => a.localeCompare(b);
/** Every hull the file has now, alphabetically by name: the order of the drop down lists. */
const hullList = (): ShipModel[] => [...SHIP_MODELS].sort((a, b) => byName(hullName(a), hullName(b)));

/** What each kind of shape is called in the panel. */
const SHAPE_KIND_NAMES: Record<ArtShape["kind"], string> = {
  polygon: "Polygon",
  circle: "Circle",
  rect: "Rect",
  ellipse: "Ellipse",
  arc: "Arc",
  ring: "Ring",
  wedge: "Wedge",
};
const ROLE_NAMES: Record<ThrusterRole, string> = {
  thrusterMain: "Main (W)",
  thrusterReverse: "Reverse (S)",
  thrusterStrafeLeft: "Strafe left (A)",
  thrusterStrafeRight: "Strafe right (D)",
  thrusterRotateLeft: "Turn left (Q)",
  thrusterRotateRight: "Turn right (E)",
};
/** Controls that mirror each other across the ship's middle line. */
const MIRROR_ROLE: Partial<Record<ThrusterRole, ThrusterRole>> = {
  thrusterRotateLeft: "thrusterRotateRight",
  thrusterRotateRight: "thrusterRotateLeft",
  thrusterStrafeLeft: "thrusterStrafeRight",
  thrusterStrafeRight: "thrusterStrafeLeft",
};
/** The parts that go on mounts (or show as decals), alphabetically by label: the parts page's order. */
/** Every part there is, alphabetically: worked out each time, since definitions come and go. */
const fitted = (): Part[] => [...PARTS].sort((a, b) => byName(a.label, b.label));
/** The programs a hull's computer can come with, alphabetically. */
const PROGRAM_LIST = [...PROGRAM_PARTS].sort((a, b) => byName(a.label, b.label));

type Page = "hulls" | "parts" | "types" | "items" | "programs" | "templates";

/** What the blueprint can hide: view state, never saved. */
type Layer = "hull" | "parts" | "mounts" | "decals" | "bay" | "effects";

/** The layer toggles, beside the canvas, in the order they show. */
const LAYERS: [Layer, string][] = [
  ["hull", "Hull shape"],
  ["parts", "Fitted parts"],
  ["mounts", "Mounts"],
  ["decals", "Decals"],
  ["bay", "Cargo bay"],
  ["effects", "Thrust and gun lines"],
];

const STYLE = `
#hulls { position: fixed; inset: 0; z-index: 50; background: #05070d; display: flex; font: 13px system-ui, sans-serif; color: #cfd8e6; }
#hulls[hidden] { display: none; }
#hulls canvas { position: static; flex: 1; min-width: 0; width: auto; height: 100%; cursor: default; }
#hulls .side { width: 340px; flex: none; box-sizing: border-box; padding: 12px 14px; overflow-y: auto; background: #0b0f18; border-right: 1px solid #222a3a; }
#hulls h1 { font-size: 15px; margin: 0 0 8px; color: #8fb4ff; letter-spacing: 2px; }
#hulls h2 { font-size: 12px; margin: 16px 0 6px; color: #8fe3a1; text-transform: uppercase; letter-spacing: 1px; }
#hulls p { margin: 0 0 6px; color: #7f8ba0; }
#hulls button, #hulls input, #hulls select { background: #1a2233; color: #cfd8e6; border: 1px solid #33405a; font: inherit; padding: 4px 7px; }
#hulls button { cursor: pointer; margin: 0 4px 4px 0; }
#hulls button:hover { background: #26324a; }
#hulls button.on { background: #26324a; border-color: #8fb4ff; }
#hulls button.danger { color: #e88a8a; border-color: #a84f4f; }
#hulls .list button { display: block; width: 100%; text-align: left; margin: 0 0 2px; border-color: transparent; background: none; }
#hulls .list button.on { background: #26324a; border-color: #4a5b80; }
#hulls .list .moved { color: #ffd479; }
#hulls .list .dim { color: #6a7486; }
#hulls .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 8px; }
#hulls label { display: block; color: #9aa6ba; margin-top: 6px; }
#hulls label input[type=number], #hulls label input[type=text], #hulls label select { width: 100%; box-sizing: border-box; margin-top: 2px; }
#hulls .checks label { display: inline-block; margin: 2px 10px 2px 0; color: #cfd8e6; }
#hulls .checks input { margin: 0 4px 0 0; vertical-align: middle; }
#hulls .row { display: flex; gap: 4px; align-items: center; margin-bottom: 4px; }
#hulls .row input[type=text] { flex: 1; min-width: 0; }
#hulls .does { color: #9fd8ff; white-space: pre-line; margin: 8px 0; }
#hulls .status { color: #8fb4ff; min-height: 1.2em; margin-top: 6px; }
#hulls .keys { color: #6a7486; font-size: 12px; white-space: pre-line; }
#hulls details { border: 1px solid #222a3a; border-radius: 4px; margin: 8px 0; padding: 0 8px 4px; background: #0e1420; }
#hulls details > summary { font-size: 12px; margin: 6px 0; color: #8fe3a1; text-transform: uppercase; letter-spacing: 1px; cursor: pointer; user-select: none; }
#hulls details > summary:hover { color: #c0f4cf; }
#hulls label input[type=range] { width: 100%; box-sizing: border-box; margin-top: 2px; }
#hulls .glyphs { display: grid; grid-template-columns: repeat(6, 28px); gap: 3px; margin: 6px 0; }
#hulls button.glyph { padding: 1px; border-color: #33405a; }
#hulls button.glyph.on { border-color: #8fb4ff; background: #26324a; }
#hulls .icon-previews { display: flex; gap: 16px; align-items: flex-end; margin: 6px 0; }
#hulls .icon-colours { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; margin: 6px 0; }
#hulls .icon-colours input[type=color] { width: 100%; box-sizing: border-box; padding: 1px 2px; }
#hulls .stack { border: 1px solid #222a3a; border-radius: 4px; padding: 4px 6px; margin: 6px 0; }
#hulls .stack .row { margin-bottom: 2px; }
#hulls table.loadouts { border-collapse: collapse; width: 100%; font-size: 11px; }
#hulls table.loadouts th, #hulls table.loadouts td { border: 1px solid #222a3a; padding: 3px 4px; text-align: left; vertical-align: top; }
#hulls table.loadouts th { color: #9aa6ba; font-weight: normal; }
#hulls table.loadouts td.none { color: #4a5568; }
#hulls table.loadouts .ok { color: #8fe3a1; }
#hulls table.loadouts .warn { color: #f0d86a; }
#hulls table.loadouts .bad { color: #e88a8a; }
#hulls .viewbar { position: absolute; right: 12px; top: 12px; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
#hulls .viewbar[hidden] { display: none; }
#hulls .viewbar button { margin: 0; padding: 2px 7px; font-size: 11px; background: rgba(11, 15, 24, 0.85); border-color: #33405a; }
#hulls .viewbar button:not(.on) { color: #6a7486; }
#hulls .viewbar button.on { border-color: #8fb4ff; }
#hulls .viewbar .state { margin-top: 6px; font-size: 11px; color: #9aa6ba; display: flex; align-items: center; gap: 4px; }
#hulls .viewbar .state input { width: 90px; margin: 0; }
#hulls .viewbar .state .readout { font-size: 10px; color: #6a7486; min-width: 26px; }
`;

const round = (value: number, step: number) => Math.round(value / step) * step;
const clean = (value: number) => Math.round(value * 1000) / 1000;
const wrapDegrees = (angle: number) => {
  const a = ((((angle + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
};

/** What a mount is drawn holding: the hull's own part there, or else the first part that fits it. A decal mount holds none: its decal is drawn on the hull. */
function shownPart(mount: Mount): PartId | null {
  if (mount.decal) return null;
  const own = mount.default;
  if (own && mountTakes(mount, own)) return own;
  return fitted().find((part) => mountTakes(mount, part.id))?.id ?? null;
}

/** The CPU and RAM of a hull's own computer, and the most CPU and the most RAM of any computer it can mount. */
function computerBudgets(model: ShipModel): { own: Budget; largest: Budget } {
  const most = (computers: Part[]): Budget => ({
    cpu: computers.reduce((top, part) => Math.max(top, part.cpu ?? 0), 0),
    ram: computers.reduce((top, part) => Math.max(top, part.ram ?? 0), 0),
  });
  const own = Object.values(hullDefaults(model))
    .flatMap((id) => (id ? [partOf(id)] : []))
    .filter((part) => part.kind === "computer");
  const mountable = PARTS.filter((part) => part.kind === "computer" && HULL_MOUNTS[model].some((mount) => mountTakes(mount, part.id)));
  return { own: most(own), largest: most(mountable) };
}

export class HullDesigner {
  readonly element: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly side: HTMLDivElement;
  private page: Page = "hulls";
  private model: ShipModel = "racer";
  private selected: MountId | null = "thrusterMain";
  private part: PartId = fitted()[0].id;
  private hover: MountId | null = null;
  /**
   * A frame mount's part: what a bare frame comes with on it (`src/frameParts.ts`). Every frame
   * part is listed; one the mount or the frame refuses can't be picked, and says why ("Station
   * only for now" for a thin part on another frame).
   */
  /**
   * A frame's interior mount: its rooms in the room editor (`docs/docking-plan.md`, step 2). The
   * layout is every place's default, unless a place keeps its own; it is saved with the hulls.
   */
  private roomsSection(mount: Mount): HTMLElement[] {
    if (!isFrame(this.model) || mount.framePart !== "interior") return [];
    const part = mountInterior(this.model, mount.id);
    if (!part) return [];
    const editor = new RoomEditor(`frame:${this.model}:${mount.id}`, part.data.rooms, placeOf(this.model, part), (rooms) => {
      mount.data = { ...(mount.data ?? {}), rooms };
      // Redrawn by the editor itself, so the panel isn't rebuilt; each edit is one step to undo.
      this.changed(false);
      this.settle();
    });
    const note = document.createElement("p");
    note.textContent = "The rooms every place with this frame has, unless the place keeps its own (the system designer's Interior group).";
    return [this.section("rooms", "Interior rooms", note, editor.element)];
  }

  private framePartPicker(mount: Mount): HTMLElement {
    const wrap = document.createElement("div");
    const select = document.createElement("select");
    select.append(new Option("nothing", ""));
    const refused: string[] = [];
    for (const kind of FRAME_PART_KINDS) {
      const why = framePartRefusal(this.model, mount, kind);
      const option = new Option(why ? `${FRAME_PARTS[kind].name} (${why})` : FRAME_PARTS[kind].name, kind, false, mount.framePart === kind);
      option.disabled = why !== null;
      select.append(option);
      // Only a refusal that isn't just the mount's type is worth spelling out.
      if (why && mount.types.includes(FRAME_PARTS[kind].mountType)) refused.push(`${FRAME_PARTS[kind].name}: ${why}`);
    }
    select.addEventListener("change", () => {
      const kind = select.value as FramePartKind | "";
      const was = mount.framePart;
      if (!kind || framePartRefusal(this.model, mount, kind) !== null) delete mount.framePart;
      else mount.framePart = kind;
      // The data was the old part's.
      if (mount.framePart !== was) delete mount.data;
      this.changed();
    });
    const note = document.createElement("p");
    note.textContent = refused.length > 0 ? `Refused here: ${refused.join("; ")}.` : "Frame parts go on the mount types of the same name.";
    wrap.append(this.labelled("Frame comes with (a frame part)", select), note);
    return wrap;
  }

  /** The part each mount's preview overlays on the blueprint, keyed `model:mount`: "none", or a part. Unset, it starts on the part the bare hull comes with. */
  private preview: Partial<Record<string, PartId | "none">> = {};
  /** The parts page's blueprint hull: null shows just the part, no hull. */
  private showOn: ShipModel | null = null;
  /** The wear the parts page draws the selected part at, from the wear slider: looks only. */
  private partWear = 0;
  /** The sections the user has opened: every section starts collapsed. */
  private opened = new Set<string>();
  private drag: { kind: "move" | "turn"; moved: boolean } | { kind: "point" | "centre"; index: number; moved: boolean } | { kind: "handle"; handle: ShapeHandle; moved: boolean } | null = null;
  private status = "";
  /** Screen pixels per world unit, and where the ship's middle is on screen. */
  private zoom = 10;
  private cx = 0;
  private cy = 0;
  /** How far the user zoomed in, and how far they pushed the ship off the middle. View state, never saved. */
  private viewZoom = 1;
  private pan = { x: 0, y: 0 };
  /**
   * The ship's scale the user set on the viewbar's slider, as radii across the view; null fits the
   * drawing, so drawing further out shrinks it. Set once, the view holds still while they draw.
   * View state, never saved.
   */
  private heldAcross: number | null = null;
  /**
   * The blueprint grid's step in radii where the view is now: what Shift snaps to, following the
   * grid, which goes finer as the user zooms in. Set where the canvas is drawn.
   */
  private snapStep = 1 / 4;
  private scaleSlider: HTMLInputElement | null = null;
  private scaleReadout: HTMLSpanElement | null = null;
  /** The layers the user hid on the blueprint: view state too, kept across rebuilds. */
  private readonly hidden = new Set<Layer>();
  /** Draws every light at rest, for placing one without it flashing under the cursor. View state too. */
  private still = false;
  /**
   * The State row: what the preview pretends is happening to the ship, so a light driven by a state
   * can be seen while it's drawn. `firedAt` is when Fire was last pressed, in seconds. View state too.
   */
  private readonly stateRow = { throttle: 0, approach: false, low: false, firedAt: null as number | null };
  /** Where the preview's driven spins have got to, as the renderer keeps them for each ship. */
  private readonly previewSpins = new SpinMemory();
  /** Where the preview's thruster nozzles' warmth has got to, as the renderer keeps it for each ship. */
  private readonly previewWarm = new WarmMemory();
  /** Where the cursor last was on the canvas, for a turret's gun to follow. */
  private at: [number, number] | null = null;
  /** Ctrl-Z's snapshots, one stack for the three pages. */
  private readonly undo: UndoStack;
  /**
   * What the canvas has picked to draw as shapes: the hull's outline and shapes on the hulls page,
   * or the picked part's own drawn art on the parts page. `null` is a mount.
   */
  private shape: number | "edge" | null = null;
  /** The point of the picked shape being dragged, while one is. */
  private point: number | null = null;
  /** The point under the cursor, so it can light up before it is grabbed. */
  private hoverPoint: number | null = null;
  /** The handle under the pointer, drawn hot as the hovered point is. */
  private hoverHandle: ShapeHandle | null = null;
  /** Mirror drawing: a point's twin across the middle line moves with it. On until turned off. */
  private mirrored = true;
  /** A drag, a held wheel or a slider counts as one step: no snapshot until it settles. */
  private gesturing = false;
  private gestureTimer = 0;
  private readonly viewbar: HTMLDivElement;

  /** `onMountsChanged`: mounts came or went, so ships tidy away what's on ones that are gone. */
  constructor(
    private readonly onClose: () => void,
    private readonly onMountsChanged: () => void,
  ) {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);
    this.element = document.createElement("div");
    this.element.id = "hulls";
    this.element.hidden = true;
    this.side = document.createElement("div");
    this.side.className = "side";
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d")!;
    this.viewbar = document.createElement("div");
    this.viewbar.className = "viewbar";
    this.element.append(this.side, this.canvas, this.viewbar);
    document.body.append(this.element);
    this.listen();
    // Unsaved work from before a reload carries on. A draft no different from the shipped file
    // is dropped, so the file as it is now plays, and a later change to it isn't hidden.
    try {
      const draftOf = (key: string, shipped: unknown): string | null => {
        const text = localStorage.getItem(key);
        if (text === null || text !== JSON.stringify(shipped)) return text;
        localStorage.removeItem(key);
        return null;
      };
      // The items first: a definition copied in the draft has to be there before the hull file's lists and art name it.
      const items = draftOf(ITEMS_DRAFT_KEY, itemsFileNow());
      if (items) useItemsFile(JSON.parse(items));
      const draft = draftOf(DRAFT_KEY, shipFileNow());
      if (draft) {
        // One kept from before the shipped file grew gets what it's missing, or the game can't
        // find a hull it names (a draft from before station frames has no station).
        const { file, added } = topUpShipFile(JSON.parse(draft) as ShipFile, SHIPPED_SHIPS);
        if (added.length > 0) console.warn(`jam: your hull draft predates ${added.join(", ")}; the shipped ones are put in`);
        useShipFile(file);
      }
      const programs = draftOf(PROGRAMS_DRAFT_KEY, programsFileNow());
      if (programs) useProgramsFile(JSON.parse(programs));
    } catch {
      /* no draft */
    }
    // Undo starts from the drafts as they came back, so the first change steps back to the file.
    this.undo = new UndoStack(100, this.snapshot());
    this.fillViewbar();
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  open(): void {
    this.element.hidden = false;
    if (this.selected && !this.mount()) this.selected = this.mounts()[0]?.id ?? null;
    this.rebuild();
    requestAnimationFrame(() => this.frame());
  }

  close(): void {
    this.element.hidden = true;
    this.drag = null;
    this.onClose();
  }

  private mounts(): Mount[] {
    return HULL_MOUNTS[this.model];
  }

  private mount(id: MountId | null = this.selected): Mount | undefined {
    return id === null ? undefined : this.mounts().find((mount) => mount.id === id);
  }

  private shippedMount(id: MountId): Mount | undefined {
    return SHIPPED_SHIPS.hulls[this.model]?.mounts.find((mount) => mount.id === id);
  }

  /** After any change: kept as a draft, and the panel shows it. */
  private changed(rebuild = true): void {
    const mount = this.mount();
    if (mount) {
      mount.x = clean(mount.x);
      mount.y = clean(mount.y);
      mount.angle = clean(wrapDegrees(mount.angle));
      mount.scale = clampMountScale(mount.scale);
    }
    this.writeDrafts();
    // A change that redraws without rebuilding — a drag, a held wheel, a slider — comes in a burst:
    // the snapshot waits until it settles, so the whole gesture is one step to undo.
    if (!rebuild) this.burst();
    if (!this.gesturing) this.undo.record(this.snapshot());
    this.status = "Not saved";
    if (rebuild) this.rebuild();
    else this.refreshFields();
  }

  /** The three files as they are now, as one snapshot: what Ctrl-Z steps through. */
  private snapshot(): string {
    return JSON.stringify({ ships: shipFileNow(), items: itemsFileNow(), programs: programsFileNow() });
  }

  /** Keeps the drafts as they are now, and drops any that says nothing the shipped file doesn't. */
  private writeDrafts(): void {
    const keep = (key: string, shipped: unknown, now: unknown) => {
      const text = JSON.stringify(now);
      if (text === JSON.stringify(shipped)) localStorage.removeItem(key);
      else localStorage.setItem(key, text);
    };
    try {
      keep(DRAFT_KEY, SHIPPED_SHIPS, shipFileNow());
      keep(ITEMS_DRAFT_KEY, SHIPPED_ITEMS, itemsFileNow());
      keep(PROGRAMS_DRAFT_KEY, SHIPPED_PROGRAMS, programsFileNow());
    } catch {
      /* storage blocked: the change still holds until reload */
    }
  }

  /** Puts a snapshot back into play, all three files at once. */
  private restore(text: string): void {
    const { ships, items, programs } = JSON.parse(text) as { ships: ShipFile; items: Partial<ItemsFile>; programs: Partial<ProgramsFile> };
    useItemsFile(items);
    useShipFile(ships);
    useProgramsFile(programs);
    this.writeDrafts();
    this.onMountsChanged();
    // A shape picked by its place in the list may be a different one after a step back.
    this.shape = null;
    this.point = null;
    this.status = "Not saved";
    this.rebuild();
  }

  /** One step back or forward: Ctrl-Z, or Ctrl-Shift-Z and Ctrl-Y. */
  private step(way: "undo" | "redo"): void {
    const text = way === "undo" ? this.undo.undo() : this.undo.redo();
    if (text === null) {
      this.status = way === "undo" ? "Nothing to undo" : "Nothing to redo";
      this.refreshFields();
      return;
    }
    this.restore(text);
  }

  /** A change that comes in a burst, from a held wheel or a slider: it counts as one step. */
  private burst(): void {
    this.gesturing = true;
    if (this.gestureTimer) clearTimeout(this.gestureTimer);
    this.gestureTimer = window.setTimeout(() => this.settle(), 400);
  }

  /** Ends a burst: the drag, the held wheel or the slider is one step to undo. */
  private settle(): void {
    if (this.gestureTimer) clearTimeout(this.gestureTimer);
    this.gestureTimer = 0;
    if (!this.gesturing) return;
    this.gesturing = false;
    this.undo.record(this.snapshot());
  }

  /** Selects nothing: the wheel zooms then, and the mount section goes away. */
  private deselect(): void {
    this.gesturing = false;
    this.selected = null;
    this.shape = null;
    this.point = null;
    this.rebuild();
  }

  /** The zoom that fits what's drawn, at this canvas size: the whole ship, or a part on its own. */
  private fitZoom(width: number, height: number): number {
    return Math.max(this.alone() ? 4 : 0.05, Math.min(width, height) / (R * (this.heldAcross ?? this.autoAcross())));
  }

  /**
   * How many radii the view holds across when it fits the drawing: a part on its own is a twelfth
   * of a hull's size, so its view fits about half a radius. A frame for a station is many radii
   * across, so the view zooms out to all of it and its mounts.
   */
  private autoAcross(): number {
    return this.alone() ? 0.6 : Math.max(4.2, this.reach() * 2.1);
  }

  /** How far the shown hull reaches from its middle, in radii: its outline and its mounts. */
  private reach(): number {
    const model = this.page === "parts" && this.showOn !== null ? this.showOn : this.model;
    return hullArtReach(model);
  }

  /** Back to the whole ship in view: the fit button, or key 0. The scale goes back to following the drawing. */
  private fitView(): void {
    this.viewZoom = 1;
    this.pan = { x: 0, y: 0 };
    this.heldAcross = null;
    this.refreshViewbar();
  }

  /** Zooms by `factor`, keeping the point at (sx, sy) where it is, so the wheel works toward the pointer. */
  private zoomAt(factor: number, sx: number, sy: number): void {
    const next = clean(Math.max(0.5, Math.min(6, this.viewZoom * factor)));
    if (next === this.viewZoom) return;
    const [x, y] = this.fromScreen(sx, sy);
    this.viewZoom = next;
    const rect = this.canvas.getBoundingClientRect();
    const unit = R * this.fitZoom(rect.width, rect.height) * this.viewZoom;
    this.pan = { x: sx - x * unit - rect.width / 2, y: sy - y * unit - rect.height / 2 };
    this.refreshViewbar();
  }

  // ---------- view ----------

  /** Whether a layer of the blueprint shows: all of them, until the user hides one. */
  private shown(layer: Layer): boolean {
    return !this.hidden.has(layer);
  }

  private toggleLayer(layer: Layer): void {
    if (this.hidden.has(layer)) this.hidden.delete(layer);
    else this.hidden.add(layer);
    this.refreshViewbar();
  }

  /** The toggles beside the canvas: one eye per layer, and the fit button. */
  private fillViewbar(): void {
    for (const [layer, title] of LAYERS) {
      const eye = this.button("", () => this.toggleLayer(layer));
      eye.dataset.layer = layer;
      eye.title = `Show or hide the ${title.toLowerCase()}`;
      this.viewbar.append(eye);
    }
    const fit = this.button("Fit (0)", () => this.fitView());
    fit.dataset.fit = "1";
    fit.title = "Back to the whole ship in view, its scale following the drawing";
    this.viewbar.append(fit);
    // The scale: the view's own width in radii, so drawing further out doesn't shrink it under the
    // user. Unset, it follows the drawing and the readout says so.
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = String(SCALE_SLIDER_STEPS);
    slider.step = "1";
    slider.dataset.scale = "1";
    slider.title = "The ship's scale: drag left for a bigger ship, right for a smaller one. Fit (0) goes back to following the drawing.";
    slider.addEventListener("input", () => {
      this.heldAcross = acrossOfSlider(Number(slider.value));
      this.refreshScale();
    });
    const readout = document.createElement("span");
    readout.className = "readout";
    const scaleRow = document.createElement("label");
    scaleRow.className = "state scale";
    scaleRow.append("Scale", slider, readout);
    this.scaleSlider = slider;
    this.scaleReadout = readout;
    this.viewbar.append(scaleRow);
    const still = this.button("", () => {
      this.still = !this.still;
      this.refreshViewbar();
    });
    still.dataset.still = "1";
    still.title = "Draw every light at rest, to place one without it flashing under the cursor";
    this.viewbar.append(still);
    // The State row: what's happening to the ship, for lights and spins driven by a state.
    const throttle = document.createElement("input");
    throttle.type = "range";
    throttle.min = "0";
    throttle.max = "1";
    throttle.step = "0.05";
    throttle.value = String(this.stateRow.throttle);
    throttle.title = "Every thruster's firing, for shapes driven by the throttle";
    throttle.addEventListener("input", () => (this.stateRow.throttle = Number(throttle.value)));
    const row = document.createElement("label");
    row.className = "state";
    row.append("Throttle", throttle);
    this.viewbar.append(row);
    for (const [key, title] of [
      ["approach", "A dock near and closing, for shapes driven by an approach"],
      ["low", "Every item at a tenth of full, for shapes driven by running low"],
    ] as const) {
      const toggle = this.button("", () => {
        this.stateRow[key] = !this.stateRow[key];
        this.refreshViewbar();
      });
      toggle.dataset.state = key;
      toggle.title = title;
      this.viewbar.append(toggle);
    }
    const fire = this.button("Fire", () => (this.stateRow.firedAt = performance.now() / 1000));
    fire.dataset.fire = "1";
    fire.title = "Every gun fires once, for shapes driven by firing";
    this.viewbar.append(fire);
    this.refreshViewbar();
  }

  /**
   * What the preview draws a state-driven shape with: the State row, as a snapshot, over the mounts
   * of the hull shown and the items there are. Null with Still on: still wins.
   */
  private previewArtState(model: ShipModel): ArtState | null {
    if (this.still) return null;
    const mounts = (model === this.model ? this.mounts() : HULL_MOUNTS[model] ?? []).flatMap((mount) => [mount.id, turretGunId(mount.id)]);
    const now = performance.now() / 1000;
    const state = previewState(
      { ...this.stateRow, sinceFire: this.stateRow.firedAt === null ? null : now - this.stateRow.firedAt },
      ITEMS.map((item) => item.id),
      mounts,
    );
    state.spins = this.previewSpins;
    state.warm = this.previewWarm;
    return state;
  }

  /** The scale slider as the view has it: the width in radii it holds, and how far that is from fitting. */
  private refreshScale(): void {
    const across = this.heldAcross;
    if (this.scaleSlider) {
      // Unset, the slider sits where the drawing's own fit is, so taking hold of it doesn't jump.
      const showing = across ?? this.autoAcross();
      if (document.activeElement !== this.scaleSlider) this.scaleSlider.value = String(sliderOfAcross(showing));
    }
    if (this.scaleReadout) {
      this.scaleReadout.textContent = across === null ? "fit" : `×${this.tidyNumber(this.autoAcross() / across)}`;
    }
  }

  private tidyNumber(value: number): string {
    return String(Math.round(value * 10) / 10);
  }

  private refreshViewbar(): void {
    for (const button of this.viewbar.querySelectorAll("button")) {
      // The fit button, Still and the State row aren't layers: they say their own state below.
      if (button.dataset.fit || button.dataset.still || button.dataset.fire) continue;
      if (button.dataset.state) {
        const key = button.dataset.state as "approach" | "low";
        button.textContent = `${this.stateRow[key] ? "◉" : "○"} ${key === "approach" ? "Approach" : "Low"}`;
        button.className = this.stateRow[key] ? "on" : "";
        continue;
      }
      const layer = button.dataset.layer as Layer;
      const on = this.shown(layer);
      button.textContent = `${on ? "\u25c9" : "\u25cb"} ${LAYERS.find(([each]) => each === layer)![1]}`;
      button.className = on ? "on" : "";
    }
    const still = this.viewbar.querySelector("button[data-still]");
    if (still) {
      still.textContent = `${this.still ? "\u25c9" : "\u25cb"} Still`;
      still.className = this.still ? "on" : "";
    }
    this.refreshScale();
  }

  // ---------- side panel ----------

  private fields: Partial<Record<"x" | "y" | "angle" | "scale", HTMLInputElement>> = {};
  private does: HTMLDivElement | null = null;
  private statusLine: HTMLDivElement | null = null;

  private button(text: string, action: () => void, className = ""): HTMLButtonElement {
    const b = document.createElement("button");
    b.textContent = text;
    if (className) b.className = className;
    b.addEventListener("click", action);
    return b;
  }

  /**
   * A collapsible section of the side panel: collapsed unless opened before, and what the user
   * opened stays open across rebuilds. Every section starts collapsed.
   */
  private section(key: string, title: string, ...children: HTMLElement[]): HTMLDetailsElement {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = title;
    details.append(summary, ...children);
    if (this.opened.has(key)) details.open = true;
    details.addEventListener("toggle", () => {
      if (details.open) this.opened.add(key);
      else this.opened.delete(key);
    });
    return details;
  }

  /** A drop down list: `options` are [value, text] in the order shown. */
  private dropdown(options: [string, string][], value: string, onChange: (value: string) => void): HTMLSelectElement {
    const box = document.createElement("select");
    for (const [optionValue, text] of options) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = text;
      box.append(option);
    }
    box.value = value;
    box.addEventListener("change", () => onChange(box.value));
    return box;
  }

  /** A control with a caption above it, for the side panel. */
  private labelled(text: string, box: HTMLElement): HTMLLabelElement {
    const label = document.createElement("label");
    label.textContent = text;
    label.append(box);
    return label;
  }

  /** A number field for the panel: whole steps by `step`, and `set` handed every value typed. */
  private numberField(value: number, set: (value: number) => void, step = 0.05): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "number";
    input.step = String(step);
    input.value = String(value);
    input.addEventListener("change", () => {
      const typed = Number(input.value);
      if (Number.isFinite(typed)) set(typed);
    });
    return input;
  }

  /** A checkbox with its caption beside it, for the panel. */
  private tick(text: string, on: boolean, set: (on: boolean) => void): HTMLLabelElement {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = on;
    box.addEventListener("change", () => set(box.checked));
    label.style.color = "#cfd8e6";
    label.append(box, ` ${text}`);
    return label;
  }

  /**
   * A Driven by choice and the fields its state takes: an approach's range, a running-low's item and
   * line. `choices` are the drives on offer, `set` handed the drive they make (undefined: the clock).
   */
  private driveControls(choices: [DriveChoice, string][], drive: ShapeDrive | undefined, set: (drive: ShapeDrive | undefined) => void): HTMLElement[] {
    const fields = driveFields(drive);
    const put = (change: Partial<typeof fields>) => set(driveOf({ ...fields, ...change }));
    const out: HTMLElement[] = [this.labelled("Driven by", this.dropdown(choices, fields.state, (value) => put({ state: value as DriveChoice })))];
    if (fields.state === "approach") {
      out.push(this.labelled("Range (world units from the dock)", this.numberField(fields.range, (value) => put({ range: value }), 50)));
    }
    if (fields.state === "low") {
      const items: [string, string][] = ITEMS.map((item) => [item.id, item.name]);
      // An item the file names that the item list has lost still shows, so it isn't changed by looking.
      if (!items.some(([id]) => id === fields.item)) items.push([fields.item, fields.item]);
      out.push(
        this.labelled("Item", this.dropdown(items, fields.item, (value) => put({ item: value }))),
        this.labelled("Low at (% of full)", this.numberField(Math.round(fields.share * 100), (value) => put({ share: Math.max(0, Math.min(100, value)) / 100 }), 5)),
      );
    }
    return out;
  }

  /**
   * A list of ids picked out of a long set: the picked ones as chips, a filter for the rest.
   * `options` are [id, text] in their own order, `picked` the ids on, in the order they were
   * picked, and `pick` flips one. Mount types by default.
   */
  private multi(
    key: string,
    picked: readonly string[],
    pick: (id: string, on: boolean) => void,
    options: [string, string][] = MOUNT_TYPES.map((type): [string, string] => [type, type]),
    none = "No mount types yet: add some on the Mount types page.",
  ): HTMLDivElement {
    return multiSelect({
      key,
      options: options.map(([id, label]) => ({ id, label })),
      picked: () => picked,
      pick,
      changed: () => this.changed(),
      none,
    });
  }

  /** A hull the file still has, after the list changed under the designer: the racer, or the first. */
  private keepModel(): void {
    if (HULL_MOUNTS[this.model]) return;
    this.model = HULL_MOUNTS.racer ? "racer" : SHIP_MODELS[0] ?? "";
    this.selected = null;
    this.shape = null;
  }

  private rebuild(): void {
    this.keepModel();
    const title = document.createElement("h1");
    title.textContent = "HULL DESIGNER";
    const pages = document.createElement("div");
    for (const [page, name] of [
      ["hulls", "Hulls"],
      ["parts", "Parts"],
      ["types", "Mount types"],
      ["items", "Items"],
      ["programs", "Programs"],
      ["templates", "Templates"],
    ] as [Page, string][]) {
      pages.append(this.button(name, () => ((this.page = page), this.rebuild()), page === this.page ? "on" : ""));
    }
    const body =
      this.page === "hulls"
        ? this.hullsPage()
        : this.page === "parts"
          ? this.partsPage()
          : this.page === "items"
            ? this.itemsPage()
            : this.page === "programs"
              ? this.programsPage()
              : this.page === "templates"
                ? this.templatesPage()
                : this.typesPage();

    const file = this.section(
      "file",
      "File",
      this.button("Save hulls and modules (src/hulls.json, src/items.json)", () => void this.save()),
      this.button("Save items to src/items.json", () => void this.saveFile("items")),
      this.button("Save programs to src/programs.json", () => void this.saveFile("programs")),
      this.button("Throw away changes", () => {
        useItemsFile(SHIPPED_ITEMS);
        useShipFile(SHIPPED_SHIPS);
        useProgramsFile(SHIPPED_PROGRAMS);
        this.writeDrafts();
        if (!this.mount()) this.selected = this.mounts()[0]?.id ?? null;
        this.onMountsChanged();
        this.status = "Back to src/hulls.json as loaded";
        // A throw-away is a change like any other: Ctrl-Z brings the work back.
        this.gesturing = false;
        this.undo.record(this.snapshot());
        this.rebuild();
      }),
      this.button("Close (Esc)", () => this.close()),
    );
    this.statusLine = document.createElement("div");
    this.statusLine.className = "status";
    this.statusLine.textContent = this.status;
    file.append(this.statusLine);

    this.side.replaceChildren(title, pages, ...body, file);
    // The layer toggles are the blueprint's; the items page draws something else.
    this.viewbar.hidden = this.page === "items";
  }

  /** The loops a hull is meant for, each with the programs it needs and the ones that help. */
  private loadoutsEditor(info: HullInfo): HTMLElement[] {
    const note = document.createElement("p");
    note.textContent = "A loadout is a set of programs for one loop, such as mining or a long trip. Core is what the loop needs to work; comfort is what makes it pleasant. A hull lists only the loops it's meant for.";
    const out: HTMLElement[] = [note];
    info.loadouts.forEach((loadout, index) => {
      const block = document.createElement("div");
      block.className = "stack";
      const name = document.createElement("input");
      name.type = "text";
      name.value = loadout.name;
      name.addEventListener("change", () => {
        const wanted = name.value.trim();
        if (!wanted) {
          name.value = loadout.name;
          return;
        }
        // Two loadouts on one hull can't share a name: the table would show only the first.
        if (wanted !== loadout.name && info.loadouts.some((each) => each !== loadout && each.name === wanted)) {
          this.status = "Two loadouts on one hull can't share a name";
          name.value = loadout.name;
          return;
        }
        loadout.name = wanted;
        this.changed();
      });
      block.append(this.labelled("Loop", name));
      const list = (label: string, key: "core" | "comfort", hint: string) => {
        const ticks = this.multi(
          `loadout:${this.model}:${loadout.name}:${key}`,
          loadout[key],
          (id, on) => {
            loadout[key] = on ? withPick(loadout[key], id) : withoutPick(loadout[key], id);
          },
          PROGRAM_LIST.map((part): [string, string] => [part.id, part.label]),
          "No programs yet.",
        );
        const line = document.createElement("p");
        line.textContent = hint;
        block.append(this.labelled(label, ticks), line);
      };
      list("Core: what the loop needs", "core", "Without these the loop doesn't work.");
      list("Comfort: what makes it pleasant", "comfort", "These make the loop nice rather than possible.");
      block.append(this.button("Remove this loadout", () => (info.loadouts.splice(index, 1), this.changed()), "danger"));
      out.push(block);
    });
    out.push(
      this.button("Add a loadout", () => {
        let n = 1;
        while (info.loadouts.some((each) => each.name === (n === 1 ? "new loop" : `new loop ${n}`))) n++;
        info.loadouts.push({ name: n === 1 ? "new loop" : `new loop ${n}`, core: [], comfort: [] });
        this.changed();
      }),
    );
    return out;
  }

  private hullsPage(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent = "Drag a mount to move it, its knob to turn it. What's on it moves with it and works the way it faces.";

    const models = this.labelled(
      "Hull",
      this.dropdown(
        hullList().map((model) => [model, hullName(model)]),
        this.model,
        (value) => {
          this.model = value as ShipModel;
          // A hull change keeps nothing picked as nothing picked.
          this.shape = null;
          if (this.selected) this.selected = this.mounts()[0]?.id ?? null;
          this.rebuild();
        },
      ),
    );
    const info = hullInfo(this.model);
    // The name people read, in the shop and the start menu: its id in words until this says otherwise.
    const named = document.createElement("input");
    named.type = "text";
    named.value = info.name ?? "";
    named.placeholder = hullIdName(this.model);
    named.addEventListener("change", () => {
      const text = named.value.trim();
      if (text === "") delete info.name;
      else info.name = text;
      // Its blueprint item goes by its name too.
      hullsChanged();
      this.changed();
    });
    const namedNote = document.createElement("p");
    namedNote.textContent = "The name people read, in the shop, the start menu and this list. Empty: the id in words. The id itself never changes, so saves and worlds needn't follow a rename.";
    const usedBy = this.multi(
      `used:${this.model}`,
      info.usedBy,
      (use, on) => {
        info.usedBy = on ? withPick(info.usedBy, use as HullUse) : withoutPick(info.usedBy, use as HullUse);
      },
      HULL_USES.map((use): [string, string] => [use, HULL_USE_NAMES[use]]),
    );
    const usedNote = document.createElement("p");
    usedNote.textContent = "Some of these the game reads (New game, Lane hauler and the frames); the rest are kept for later.";
    const aiOnly = document.createElement("label");
    const aiBox = document.createElement("input");
    aiBox.type = "checkbox";
    aiBox.checked = info.aiOnly === true;
    aiBox.addEventListener("change", () => {
      if (aiBox.checked) info.aiOnly = true;
      else delete info.aiOnly;
      this.changed();
    });
    aiOnly.append(aiBox, " AI only: no shop sells it, no station funds its blueprint, and a new game never offers it");
    const docks = document.createElement("select");
    docks.append(new Option("Inside, on a pad", "interior"), new Option("Outside, at a berth", "berth"));
    docks.value = info.docks ?? "interior";
    docks.addEventListener("change", () => {
      if (docks.value === "berth") info.docks = "berth";
      else delete info.docks;
      this.changed();
    });
    const programs = this.multi(
      `programs:${this.model}`,
      info.programs,
      (id, on) => {
        info.programs = on ? withPick(info.programs, id) : withoutPick(info.programs, id);
      },
      PROGRAM_LIST.map((part): [string, string] => [part.id, part.label]),
    );
    const programsNote = document.createElement("p");
    programsNote.textContent = "Loaded into its computer in order, each that fits its CPU and RAM, and the pilot owns them.";

    const list = document.createElement("div");
    list.className = "list";
    for (const mount of this.mounts()) {
      const b = this.button(mount.name, () => this.select(mount.id), mount.id === this.selected ? "on" : "");
      const was = this.shippedMount(mount.id);
      const mark = document.createElement("span");
      mark.className = "moved";
      if (!was) mark.textContent = "  • new";
      else if (JSON.stringify(was) !== JSON.stringify(mount)) mark.textContent = "  • changed";
      if (mark.textContent) b.append(mark);
      list.append(b);
    }
    const add = this.button("Add a mount", () => this.addMount());

    // The hull's own stats: what a bare hull costs, weighs and can take. Left empty,
    // the game's own values are used, so the shipped hulls change nothing.
    const stat = (key: "price" | "blueprintPrice" | "weight" | "hull", label: string, fallback: string) => {
      const input = document.createElement("input");
      input.type = "number";
      input.step = "1";
      input.min = "0";
      input.value = info[key] === undefined ? "" : String(info[key]);
      input.placeholder = fallback;
      input.addEventListener("change", () => {
        if (input.value.trim() === "") delete info[key];
        else {
          const value = Number(input.value);
          if (Number.isFinite(value) && value >= 0) info[key] = value;
        }
        this.changed();
      });
      return this.labelled(label, input);
    };
    const statsNote = document.createElement("p");
    statsNote.textContent = `Left empty, the game's own: ${DEFAULTS.rebuildCost} credits for a bare hull, weight ${DEFAULTS.weight} and 100 hull points. Cargo room comes only from fitted bays: each hull comes with the small one.`;
    const out: HTMLElement[] = [
      intro,
      this.section("hull", "Hull", models, this.labelled("Name", named), namedNote, ...this.hullButtons()),
      this.section("hullshape", "Shape", ...this.shapesEditor()),
      this.section("used", "Used by", usedBy, usedNote, aiOnly, this.labelled("Docks at a station", docks)),
      this.section("programs", "Default programs", programs, programsNote),
      this.section("loadouts", "Loadouts", ...this.loadoutsEditor(info)),
      this.section(
        `stats:${this.model}`,
        "Hull stats",
        stat("price", "Price of a bare hull", `${DEFAULTS.rebuildCost} credits`),
        // Empty: 1.5 times what the hull sells for, with its own gear, at the game's default tuning.
        stat("blueprintPrice", "Blueprint price (what a station pays to sell it)", `${Math.round(HULL_BLUEPRINT_SHARE * worth({ hull: this.model }, DEFAULTS))} credits`),
        stat("weight", "Bare hull weight", String(DEFAULTS.weight)),
        stat("hull", "Hull points", "100"),
        statsNote,
      ),
      this.section("mounts", "Mounts", list, add),
    ];
    const mount = this.mount();
    // The keys show whatever is picked, so they're there before a mount is.
    if (!mount) return [...out, this.keysSection()];

    const name = document.createElement("label");
    name.textContent = "Name";
    const nameBox = document.createElement("input");
    nameBox.type = "text";
    nameBox.value = mount.name;
    nameBox.addEventListener("change", () => {
      mount.name = nameBox.value.trim() || mount.name;
      this.changed();
    });
    name.append(nameBox);

    const decal = document.createElement("label");
    const decalBox = document.createElement("input");
    decalBox.type = "checkbox";
    decalBox.checked = mount.decal === true;
    decalBox.addEventListener("change", () => {
      if (decalBox.checked) {
        mount.decal = true;
        delete mount.role;
        delete mount.default;
        delete mount.defaultInside;
      } else delete mount.decal;
      this.onMountsChanged();
      this.changed();
    });
    decal.style.color = "#cfd8e6";
    decal.append(decalBox, " Decal: shows a random decal part, looks only");

    const role = document.createElement("label");
    role.textContent = "Fired by (for a thruster on it)";
    const roleBox = document.createElement("select");
    for (const [value, text] of [["", "nothing: not a thruster mount"], ...THRUSTER_ROLES.map((id) => [id, ROLE_NAMES[id]])]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      roleBox.append(option);
    }
    roleBox.value = mount.role ?? "";
    roleBox.addEventListener("change", () => {
      if (roleBox.value) mount.role = roleBox.value as ThrusterRole;
      else delete mount.role;
      this.changed();
    });
    role.append(roleBox);

    const supports = this.multi(
      `types:${this.model}:${mount.id}`,
      mount.types,
      (type, on) => {
        mount.types = on ? withPick(mount.types, type) : withoutPick(mount.types, type);
      },
    );
    const takes = document.createElement("p");
    const fitting = fitted().filter((part) => mountTakes(mount, part.id));
    const fits = fitting.map((part) => part.label);
    takes.textContent = mount.decal
      ? fits.length
        ? `Shows one of: ${fits.join(", ")}`
        : "Shows nothing yet: flag a part as a decal on the Parts page and give it one of these types."
      : fits.length
        ? `Takes: ${fits.join(", ")}`
        : "Takes nothing yet.";

    const bare = this.labelled(
      "Bare hull comes with",
      this.dropdown(
        [["", "nothing"], ...fitting.map((part): [string, string] => [part.id, part.label])],
        fitting.some((part) => part.id === mount.default) ? mount.default! : "",
        (value) => {
          if (value) mount.default = value as PartId;
          else delete mount.default;
          // What the default held goes with it, once it holds nothing any more.
          pruneDefaultInside(mount);
          this.changed();
        },
      ),
    );

    // What that default part comes holding: a turret's gun, or a drone bay's drones. A drone bay
    // holds them in itself, so what fits is the drones there are (`docs/drone-bay-plan.md`, step 6).
    const droneBay = mount.default !== undefined && partOf(mount.default).kind === "droneBay";
    const inside = insideMountOf(mount);
    const insideParts: [string, string][] = droneBay
      ? ITEMS.filter((item) => item.type === "drone").map((item): [string, string] => [item.id, item.name])
      : inside
        ? fitted().filter((part) => mountTakes(inside, part.id)).map((part): [string, string] => [part.id, part.label])
        : [];
    const holds =
      insideParts.length === 0
        ? null
        : this.labelled(
            droneBay ? "Comes with drones" : "Comes with",
            this.dropdown(
              [["", "nothing"], ...insideParts],
              defaultInsideOf(mount)?.part ?? "",
              (value) => {
                if (value) mount.defaultInside = [value as PartId];
                else delete mount.defaultInside;
                this.changed();
              },
            ),
          );

    // A part to overlay on the blueprint as it shows in game, chosen per mount: it starts on
    // the part the bare hull comes with (a decal mount, on its first fitting decal), and none
    // or any part that fits can be picked instead.
    const choices: [string, string][] = mount.decal
      ? decalChoices(mount).map((id): [string, string] => [id, partOf(id).label])
      : fitting.map((part): [string, string] => [part.id, part.label]);
    const chosen = this.preview[`${this.model}:${mount.id}`];
    const shown =
      chosen === "none" || (chosen !== undefined && !choices.some(([id]) => id === chosen))
        ? ""
        : chosen !== undefined
          ? chosen
          : (this.previewOf(this.model, mount) ?? "");
    const preview = this.labelled(
      "Preview (overlaid on the blueprint)",
      this.dropdown(
        [["", "none"], ...choices],
        shown,
        (value) => {
          const key = `${this.model}:${mount.id}`;
          if (value) this.preview[key] = value as PartId;
          else this.preview[key] = "none";
        },
      ),
    );

    const grid = document.createElement("div");
    grid.className = "fields";
    const field = (key: "x" | "y" | "angle" | "scale", label: string, step: number) => {
      const wrap = document.createElement("label");
      wrap.textContent = label;
      const input = document.createElement("input");
      input.type = "number";
      input.step = String(step);
      input.value = String(mount[key]);
      input.addEventListener("change", () => {
        const value = Number(input.value);
        if (!Number.isFinite(value)) return;
        mount[key] = value;
        this.changed();
      });
      wrap.append(input);
      this.fields[key] = input;
      return wrap;
    };
    grid.append(field("x", "x (to the nose, radii)", 0.05), field("y", "y (to the right, radii)", 0.05), field("angle", "faces (°, clockwise)", 15), field("scale", "size", 0.1));

    // How what's on the mount shows in game: how transparent, and which layer it draws on.
    const alpha = document.createElement("label");
    alpha.textContent = "Transparency, as drawn in game";
    const alphaBox = document.createElement("input");
    alphaBox.type = "range";
    alphaBox.min = "0";
    alphaBox.max = "1";
    alphaBox.step = "0.05";
    alphaBox.value = String(mount.alpha ?? 1);
    const alphaRead = document.createElement("span");
    alphaRead.textContent = `  ${Math.round((mount.alpha ?? 1) * 100)}% solid`;
    alphaBox.addEventListener("input", () => {
      const value = Number(alphaBox.value);
      if (value >= 0.999) delete mount.alpha;
      else mount.alpha = clean(value);
      alphaRead.textContent = `  ${Math.round((mount.alpha ?? 1) * 100)}% solid`;
      this.changed(false);
    });
    alpha.append(alphaBox, alphaRead);

    const order = document.createElement("label");
    order.textContent = "Draw order in game";
    const orderBox = document.createElement("input");
    orderBox.type = "number";
    orderBox.step = "1";
    orderBox.value = String(mount.order ?? 0);
    orderBox.addEventListener("change", () => {
      const value = Number(orderBox.value);
      if (!Number.isFinite(value) || value === 0) delete mount.order;
      else mount.order = value;
      this.changed();
    });
    order.append(orderBox);
    const orderNote = document.createElement("p");
    orderNote.textContent = "0, the default, draws at the hull level with the other parts; below 0 draws underneath the hull itself, so only what sticks out past its edge shows.";

    this.does = document.createElement("div");
    this.does.className = "does";
    this.does.textContent = this.describe(mount);

    const tools = document.createElement("div");
    const was = this.shippedMount(mount.id);
    if (was) {
      tools.append(
        this.button("Back as shipped", () => {
          Object.assign(mount, JSON.parse(JSON.stringify(was)));
          if (!was.role) delete mount.role;
          if (!was.default) delete mount.default;
          if (!was.defaultInside) delete mount.defaultInside;
          if (!was.decal) delete mount.decal;
          if (!was.alpha) delete mount.alpha;
          if (!was.order) delete mount.order;
          this.onMountsChanged();
          this.changed();
        }),
      );
    }
    tools.append(this.button("Mirrored copy", () => this.mirrorMount(mount)));
    tools.append(this.button("Remove mount", () => this.removeMount(mount), "danger"));

    return [
      ...out,
      this.section(
        // One key for every mount, so a section opened for one stays open for the next.
        "mount",
        mount.name,
        name,
        decal,
        ...(mount.decal ? [] : [role, bare, ...(holds ? [holds] : [])]),
        ...(isFrame(this.model) ? [this.framePartPicker(mount)] : []),
        preview,
        supports,
        takes,
        grid,
        alpha,
        order,
        orderNote,
        this.does,
        tools,
      ),
      ...this.roomsSection(mount),
      this.keysSection(),
    ];
  }

  private partsPage(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent =
      "Each module is a definition: its name, stats and art, on a sub-type whose behaviour is code. Copy one to make a new module; it works like the one it came from. The blueprint lights up the mounts it would go on.";
    const list = this.labelled(
      "Part",
      this.dropdown(
        fitted().map((each): [string, string] => [each.id, each.label + (isDecal(each.id) ? " (decal)" : "")]),
        this.part,
        (value) => {
          this.part = value as PartId;
          this.shape = null;
          this.partWear = 0;
          this.rebuild();
        },
      ),
    );
    if (!fitted().some((each) => each.id === this.part)) this.part = fitted()[0].id;
    const part = partOf(this.part);
    const decal = document.createElement("label");
    const decalBox = document.createElement("input");
    decalBox.type = "checkbox";
    decalBox.checked = isDecal(part.id);
    decalBox.addEventListener("change", () => {
      const at = DECAL_PARTS.indexOf(part.id);
      if (decalBox.checked && at < 0) DECAL_PARTS.push(part.id);
      else if (!decalBox.checked && at >= 0) DECAL_PARTS.splice(at, 1);
      this.onMountsChanged();
      this.changed();
    });
    decal.style.color = "#cfd8e6";
    decal.append(decalBox, " Decal: looks only. It shows, at random, on decal mounts that fit it, and is never fitted or sold");
    const fits = document.createElement("p");
    const takenBy = partMounts(part.id);
    fits.textContent = takenBy.length
      ? `Taken by mount types: ${takenBy.join(", ")}. Which definitions a type takes is set on the Mount types page.`
      : "No mount type takes it yet: tick it on the Mount types page.";
    const where = document.createElement("p");
    const lines = hullList().map((model) => {
      const mounts = HULL_MOUNTS[model].filter((mount) => mountTakes(mount, part.id)).map((mount) => mount.name);
      return `${hullName(model)}: ${mounts.length ? mounts.join(", ") : "nowhere"}`;
    });
    where.textContent = lines.join("\n");
    where.style.whiteSpace = "pre-line";
    const set = document.createElement("p");
    if ((part.set ?? 1) > 1) set.textContent = `Comes as a set of ${part.set}: it needs that many mounts it fits.`;
    const models = this.labelled(
      "Show on hull",
      this.dropdown(
        [["", "none: just the part"], ...hullList().map((model): [string, string] => [model, hullName(model)])],
        this.showOn ?? "",
        (value) => {
          this.showOn = value ? (value as ShipModel) : null;
          this.rebuild();
        },
      ),
    );

    // The part's stats, editable: kept in src/hulls.json over the code's own values in parts.ts.
    const stat = (key: "price" | "weight" | "cpu" | "ram" | "set" | "explosive" | "tank" | "power", label: string, step: number) => {
      const input = document.createElement("input");
      input.type = "number";
      input.step = String(step);
      input.min = "0";
      input.value = String(part[key] ?? 0);
      input.addEventListener("change", () => {
        const value = Number(input.value);
        if (!Number.isFinite(value) || value < 0) return;
        part[key] = value;
        this.changed();
      });
      return this.labelled(label, input);
    };
    // A whole number of cells. A bay's entry is kept on the grid's edge.
    const cells = (label: string, now: number, min: number, set: (value: number) => void) => {
      const input = document.createElement("input");
      input.type = "number";
      input.step = "1";
      input.min = String(min);
      input.value = String(now);
      input.addEventListener("change", () => {
        const value = Number(input.value);
        if (!Number.isInteger(value) || value < min) return;
        set(value);
        if (part.bay) part.bay.entry = { ...part.bay.entry, ...onEdge(part.bay.w, part.bay.h, part.bay.entry) };
        this.changed(true);
      });
      return this.labelled(label, input);
    };
    const tier = this.labelled(
      "Sold",
      this.dropdown(
        [
          ["0", "from the start"],
          ["1", "after a little ore is sold"],
          ["2", "after much more ore is sold"],
        ],
        String(part.tier),
        (value) => {
          part.tier = value === "2" ? 2 : value === "1" ? 1 : 0;
          this.changed();
        },
      ),
    );
    // Damage levels: wear, from 0 (new) to 1 (destroyed). Damaged at can't come after broken at.
    const threshold = (key: "damagedAt" | "brokenAt", label: string, now: number) => {
      const input = document.createElement("input");
      input.type = "number";
      input.step = "0.05";
      input.min = "0";
      input.max = "1";
      input.value = String(now);
      input.addEventListener("change", () => {
        const value = Number(input.value);
        const next = { damaged: damagedAt(part.id), broken: brokenAt(part.id), [key === "damagedAt" ? "damaged" : "broken"]: value };
        if (!validThresholds(next.damaged, next.broken)) {
          input.value = String(now);
          input.title = "Damaged at has to be from 0 up to broken at, and broken at no more than 1.";
          return;
        }
        part[key] = value;
        this.changed();
      });
      return this.labelled(label, input);
    };
    const wearValue = document.createElement("span");
    const showWear = () => (wearValue.textContent = ` ${Math.round(this.partWear * 100)}%: ${wearLevel(part.id, this.partWear)}`);
    const wearSlider = document.createElement("input");
    wearSlider.type = "range";
    wearSlider.min = "0";
    wearSlider.max = "1";
    wearSlider.step = "0.01";
    wearSlider.value = String(this.partWear);
    wearSlider.addEventListener("input", () => {
      this.partWear = Number(wearSlider.value);
      showWear();
      this.draw();
    });
    showWear();
    const wearRow = this.labelled("Draw it worn (looks only)", wearSlider);
    wearRow.append(wearValue);
    const statsNote = document.createElement("p");
    statsNote.textContent = part.subtype
      ? "Kept in src/items.json with the module's item, and in the game at once. Its shape, blueprint price, icon and recipe are on the Items page."
      : "Kept in src/hulls.json over the part's own values in parts.ts, and in the game at once.";
    // A definition's name and price are its item's: edited here too, so a copy can be made whole on one page.
    const definition = part.subtype !== undefined;
    const itemField = (label: string, now: string, type: "text" | "number", set: (item: ItemDef, value: string) => boolean) => {
      const input = document.createElement("input");
      input.type = type;
      if (type === "number") {
        input.step = "10";
        input.min = "0";
      }
      input.value = now;
      input.addEventListener("change", () => {
        const item = this.liveItem(part.id);
        if (item && set(item, input.value)) this.itemsChanged();
        else input.value = now;
      });
      return this.labelled(label, input);
    };
    const name = definition
      ? itemField("Name", part.label, "text", (_item, value) => renameDefinition(part.id, value))
      : null;
    const price = definition
      ? itemField("Price", String(part.price), "number", (item, value) => {
          const credits = Number(value);
          if (!Number.isFinite(credits) || credits < 0) return false;
          item.price = credits;
          return true;
        })
      : null;
    const stats = this.section(
      `stats:${part.id}`,
      "Stats",
      ...(part.subtype ? [this.note(`Sub-type: ${SUBTYPES[part.subtype].name} (id ${part.id}). It works the way its sub-type does, with these numbers.`)] : []),
      ...(name ? [name] : []),
      ...(price ? [price] : itemOwned(part.id) ? [] : [stat("price", "Price", 10)]),
      stat("weight", "Weight", 0.01),
      ...(part.tank !== undefined ? [stat("tank", "Fuel it holds", 1)] : []),
      ...(part.power !== undefined ? [stat("power", "Power (the racer's full is 1)", 0.1)] : []),
      ...(!itemOwned(part.id) && part.shape !== undefined
        ? [cells("Cells it takes across", part.shape.w, 1, (value) => (part.shape!.w = value)), cells("Cells it takes down", part.shape.h, 1, (value) => (part.shape!.h = value))]
        : []),
      ...(part.bay !== undefined
        ? [
            cells("Bay grid across", part.bay.w, 1, (value) => (part.bay!.w = value)),
            cells("Bay grid down", part.bay.h, 1, (value) => (part.bay!.h = value)),
            cells("Bay entry cell across (from 0)", part.bay.entry.x, 0, (value) => (part.bay!.entry.x = value)),
            cells("Bay entry cell down (from 0)", part.bay.entry.y, 0, (value) => (part.bay!.entry.y = value)),
            cells("Bay entry width in cells", part.bay.entry.size ?? 1, 1, (value) => (part.bay!.entry.size = value)),
          ]
        : []),
      ...(part.cpu !== undefined ? [stat("cpu", "CPU", 1)] : []),
      ...(part.ram !== undefined ? [stat("ram", "RAM", 1)] : []),
      ...(part.drones !== undefined ? [cells("Drones it carries", part.drones, 1, (value) => (part.drones = value))] : []),
      ...(part.set !== undefined ? [stat("set", "Comes as a set of", 1)] : []),
      ...(part.explosive !== undefined ? [stat("explosive", "Explosive (hull points)", 5)] : []),
      threshold("damagedAt", "Damaged at (wear 0 to 1: works, but worse)", damagedAt(part.id)),
      threshold("brokenAt", "Broken at (wear 0 to 1: stops working)", brokenAt(part.id)),
      wearRow,
      tier,
      this.button(definition ? "Back to shipped stats" : "Back to coded stats", () => {
        resetPartStats(part.id);
        // The plan's own call: the art goes back with the stats.
        resetPartArt(part.id);
        this.changed();
      }),
      statsNote,
    );
    return [
      intro,
      this.section("part", "Part", list, decal, ...(definition ? [this.button("Delete this module", () => this.deleteDefinitionNow(part.id), "danger")] : [])),
      this.section("copy", "Copy a module", ...this.copyPicker()),
      stats,
      this.section(`art:${part.id}`, "Art", ...this.artEditor(part)),
      this.section("partshape", "Shapes drawn on it", ...this.shapesEditor()),
      ...(itemOwned(part.id) ? [] : [this.section(`icon:${part.id}`, "Icon", ...this.iconPicker(part))]),
      this.section(`fits:${part.id}`, `${part.label} fits`, fits, set),
      this.section("goes", "Goes on", where, models),
    ];
  }

  /** Where the Copy picker stands: the definition or sub-type it copies, and the name it'll take. */
  private copyFrom: string | null = null;
  private copyAs = "";

  /**
   * Copy: pick a definition, or a sub-type's code defaults, and a name. The copy works like its
   * source, takes its stats, art, recipe and mount lists, and is picked to edit at once.
   */
  private copyPicker(): HTMLElement[] {
    const choices = copyChoices();
    const own = choices.find((each) => "definition" in each.source && each.source.definition === this.part);
    if (!choices.some((each) => each.value === this.copyFrom)) {
      this.copyFrom = own?.value ?? choices[0]?.value ?? null;
      this.copyAs = "";
    }
    const chosen = choices.find((each) => each.value === this.copyFrom);
    if (!chosen) return [];
    const from = this.labelled(
      "Copy",
      this.dropdown(
        choices.map((each): [string, string] => [each.value, each.label]),
        chosen.value,
        (value) => {
          this.copyFrom = value;
          this.copyAs = "";
          this.rebuild();
        },
      ),
    );
    const name = document.createElement("input");
    name.type = "text";
    name.value = this.copyAs || copyName(chosen.source);
    name.addEventListener("input", () => (this.copyAs = name.value));
    const go = this.button("Copy", () => {
      const id = copyDefinition(chosen.source as CopySource, name.value || copyName(chosen.source));
      this.part = id;
      this.copyFrom = null;
      this.copyAs = "";
      this.shape = null;
      this.itemsChanged();
      this.onMountsChanged();
    });
    const note = this.note("No station sells a new module until one is given its blueprint in the system designer (O). Save writes src/items.json and src/hulls.json.");
    return [from, this.labelled("Name", name), go, note];
  }

  /** Deletes the module on the parts page, or says where the files still name it. */
  private deleteDefinitionNow(id: PartId): void {
    const done = deleteDefinition(id, shippedWorld());
    if ("refused" in done) {
      this.status = `Can't delete ${partOf(id).label}: clear these first: ${done.refused.join("; ")}`;
      this.rebuild();
      return;
    }
    this.part = fitted()[0].id;
    this.shape = null;
    this.itemsChanged();
    this.onMountsChanged();
  }

  /** A line of text for the panel. */
  private note(text: string): HTMLParagraphElement {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }

  /**
   * How the part draws, over the code's own art: stretched wide or tall, faded, and in colours of
   * its own. Kept in the ship file, only where it differs from the code's.
   */
  private artEditor(part: { id: PartId }): HTMLElement[] {
    const art: PartArt = PART_ART[part.id] ?? {};
    /** Writes one value of the part's art, dropping it when it says nothing the code doesn't. */
    const set = (key: Exclude<keyof PartArt, "shapes">, value: number | string | undefined, rebuild = true) => {
      const now: PartArt = { ...(PART_ART[part.id] ?? {}) };
      if (value === undefined) delete now[key];
      else if (key === "scaleX" || key === "scaleY" || key === "alpha") now[key] = value as number;
      else now[key] = value as string;
      if (Object.keys(now).length > 0) PART_ART[part.id] = now;
      else delete PART_ART[part.id];
      this.changed(rebuild);
    };
    const scale = (key: "scaleX" | "scaleY", label: string) => {
      const input = document.createElement("input");
      input.type = "number";
      input.step = "0.05";
      input.min = "0.2";
      input.max = "4";
      input.value = String(art[key] ?? 1);
      input.addEventListener("change", () => {
        const value = Number(input.value);
        if (!Number.isFinite(value) || value <= 0) return;
        const wanted = clean(Math.max(0.2, Math.min(4, value)));
        set(key, wanted === 1 ? undefined : wanted);
      });
      return this.labelled(label, input);
    };
    const alpha = document.createElement("input");
    alpha.type = "range";
    alpha.min = "0";
    alpha.max = "1";
    alpha.step = "0.05";
    alpha.value = String(art.alpha ?? 1);
    const readout = document.createElement("span");
    readout.textContent = `  ${Math.round((art.alpha ?? 1) * 100)}% solid`;
    alpha.addEventListener("input", () => {
      const wanted = clean(Math.max(0, Math.min(1, Number(alpha.value))));
      readout.textContent = `  ${Math.round(wanted * 100)}% solid`;
      set("alpha", wanted >= 0.999 ? undefined : wanted, false);
    });
    const alphaWrap = document.createElement("span");
    alphaWrap.append(alpha, readout);
    const colour = (key: "metal" | "rim" | "shade" | "glass", label: string, fallback: string) => {
      const input = document.createElement("input");
      input.type = "color";
      input.value = art[key] ?? fallback;
      input.addEventListener("change", () => set(key, input.value === fallback ? undefined : input.value.toLowerCase()));
      return this.labelled(label, input);
    };
    const note = document.createElement("p");
    note.textContent = "Drawn this way in the blueprint and in the game, on top of the mount's own size and transparency. Only what differs is kept in src/hulls.json, and Back to coded stats resets it.";
    return [
      scale("scaleX", "Width against the code's"),
      scale("scaleY", "Height against the code's"),
      this.labelled("Transparency", alphaWrap),
      colour("metal", "Metal", METAL_HEX),
      colour("rim", "Edge", RIM_HEX),
      colour("shade", "Shade", SHADE_HEX),
      colour("glass", "Glass", GLASS_HEX),
      note,
    ];
  }

  /**
   * The part's icon: a glyph from the whole set, three colours and a mark, with live previews
   * at shop size and at a 2×2 bay tile size. Colour changes redraw in place, so the picker's
   * own popup stays open; everything else goes through `changed()` like the other stats.
   */
  private iconPicker(part: { icon: PartIcon }, onChange: (rebuild?: boolean) => void = (rebuild = true) => this.changed(rebuild), glow = false): HTMLElement[] {
    const redraws: (() => void)[] = [];
    const glyphs = document.createElement("div");
    glyphs.className = "glyphs";
    for (const id of EVERY_GLYPH) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.title = id;
      cell.addEventListener("click", () => {
        part.icon = { ...part.icon, glyph: id as GlyphId };
        onChange();
      });
      const draw = () => {
        cell.className = `glyph${part.icon.glyph === id ? " on" : ""}`;
        cell.replaceChildren(glyphIcon(id, part.icon.primary, part.icon.secondary, 22));
      };
      draw();
      redraws.push(draw);
      glyphs.append(cell);
    }
    const colours = document.createElement("div");
    colours.className = "icon-colours";
    for (const key of ["primary", "secondary", "border"] as const) {
      const input = document.createElement("input");
      input.type = "color";
      input.value = part.icon[key];
      input.addEventListener("input", () => {
        part.icon[key] = input.value;
        for (const redraw of redraws) redraw();
        onChange(false);
      });
      colours.append(this.labelled(key, input));
    }
    if (glow) {
      // Items only: the colour it glows when it floats loose. Without one it glows in its border colour.
      const input = document.createElement("input");
      input.type = "color";
      input.value = part.icon.glow ?? part.icon.border;
      input.addEventListener("input", () => {
        part.icon.glow = input.value;
        onChange(false);
      });
      colours.append(this.labelled("glow", input));
    }
    const mark = document.createElement("input");
    mark.type = "text";
    mark.value = part.icon.mark ?? "";
    mark.placeholder = "such as *, +, !, 2 or 360";
    mark.addEventListener("change", () => {
      const { mark: _old, ...rest } = part.icon;
      part.icon = { ...rest, ...(mark.value.trim() ? { mark: mark.value } : {}) };
      onChange();
    });
    const markNote = document.createElement("p");
    markNote.textContent = "Free text in the corner. The icon shows at most its first 3 characters.";
    const previews = document.createElement("div");
    previews.className = "icon-previews";
    for (const [size, label] of [
      [28, "shop"],
      [48, "2×2 tile"],
    ] as [number, string][]) {
      const wrap = document.createElement("div");
      const draw = () => wrap.replaceChildren(iconEl(part.icon, size));
      draw();
      redraws.push(draw);
      previews.append(this.labelled(label, wrap));
    }
    const note = document.createElement("p");
    note.textContent = glow ? "Kept in src/items.json, and in the game at once." : "Kept in src/hulls.json over the part's own icon in parts.ts, and in the game at once.";
    return [glyphs, colours, this.labelled("Mark", mark), markNote, previews, note];
  }

  // ---------- items ----------

  /** The item the Items page is on. */
  private itemId: string | null = null;

  /** An item edit is in: puts it back through the file reader (which tidies it) so the game plays with it, then keeps the draft. */
  private itemsChanged(rebuild = true): void {
    useItemsFile(itemsFileNow());
    try {
      localStorage.setItem(ITEMS_DRAFT_KEY, JSON.stringify(itemsFileNow()));
    } catch {
      /* storage blocked: the change still holds until reload */
    }
    this.status = "Not saved";
    this.changed(rebuild);
  }

  /** The live record of an item, by id: it changes whenever the file is read back, so nothing keeps hold of one. */
  private liveItem(id: string): ItemDef {
    return ITEMS.find((item) => item.id === id)!;
  }

  /**
   * The Items page: every good in the game. An item has a type (an ore, a part or a module), a
   * name, a shape on the grid, a volume for everywhere else, a price, a blueprint price and an
   * icon with a glow for when it floats loose. What it's made from is its own recipe: its inputs,
   * the factory that runs it and its time. Kept in src/items.json.
   */
  private itemsPage(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent =
      "Every good: ore, the parts made from it, and the modules made from those. A module is an item and a part at once, with the same id: the item owns what shows and what it costs. A recipe runs on a factory part of the kind it names, for its time divided by the part's speed: a module on a station's workshop when it's bought, a part at the hub until ore factories exist.";
    if (this.itemId === null || !itemDef(this.itemId)) this.itemId = ITEMS[0]?.id ?? null;
    const id = this.itemId;
    const list = this.labelled(
      "Item",
      this.dropdown(
        ITEMS.map((each): [string, string] => [each.id, `${each.name} (${each.type})`]),
        id ?? "",
        (value) => {
          this.itemId = value;
          this.rebuild();
        },
      ),
    );
    const newRow = document.createElement("div");
    newRow.className = "row";
    const newBox = document.createElement("input");
    newBox.type = "text";
    newBox.placeholder = "id of a new item";
    let newType: ItemType = "part";
    const typeBox = this.dropdown(
      ITEM_TYPES.filter((type) => type !== "module" && type !== "blueprint").map((type): [string, string] => [type, type]),
      newType,
      (value) => (newType = value as ItemType),
    );
    const addItem = () => {
      const name = newBox.value.trim();
      if (!name || ITEMS.some((each) => each.id === name) || PARTS.some((part) => part.id === name)) {
        this.status = "An item's id must be new, and not a part's";
        this.rebuild();
        return;
      }
      ITEMS.push({
        id: name,
        name,
        type: newType,
        description: "",
        shape: { w: 1, h: 1 },
        price: 10,
        blueprintPrice: 0,
        icon: { glyph: "crate", primary: "#566274", secondary: "#c8d4e8", border: "#f0d86a" },
      });
      this.itemId = name;
      this.itemsChanged();
    };
    newBox.addEventListener("keydown", (event) => {
      if (event.key === "Enter") addItem();
    });
    newRow.append(newBox, typeBox, this.button("Add", addItem));
    const moduleNote = document.createElement("p");
    moduleNote.textContent = "A module's item is its module's, so it can't be added or deleted here: pick the module to set what it costs and how it looks.";

    const body: HTMLElement[] = [intro, this.section("itemlist", "Items", list, newRow, moduleNote)];
    if (id !== null) {
      const item = this.liveItem(id);
      const text = (label: string, value: string, set: (def: ItemDef, value: string) => void, area = false) => {
        const input = area ? document.createElement("textarea") : document.createElement("input");
        if (input instanceof HTMLInputElement) input.type = "text";
        input.value = value;
        input.addEventListener("change", () => {
          set(this.liveItem(id), input.value);
          this.itemsChanged();
        });
        return this.labelled(label, input);
      };
      const number = (label: string, value: number | undefined, min: number, step: number, set: (def: ItemDef, value: number | undefined) => void, blank = "") => {
        const input = document.createElement("input");
        input.type = "number";
        input.min = String(min);
        input.step = String(step);
        input.value = value === undefined ? "" : String(value);
        input.placeholder = blank;
        input.addEventListener("change", () => {
          const read = Number(input.value);
          if (input.value === "") set(this.liveItem(id), undefined);
          else if (Number.isFinite(read) && read >= min) set(this.liveItem(id), read);
          else return;
          this.itemsChanged();
        });
        return this.labelled(label, input);
      };
      const area = item.shape.w * item.shape.h;
      body.push(
        this.section(
          `item:${id}`,
          "Item",
          text("Name", item.name, (def, value) => (def.name = value.trim() || def.id)),
          text("Description", item.description, (def, value) => (def.description = value), true),
          this.labelled(
            "Type",
            this.dropdown(
              // A blueprint item is worked out from its module, never one of the file's.
              ITEM_TYPES.filter((type) => type !== "blueprint").map((type): [string, string] => [type, type]),
              item.type,
              (value) => {
                // A module is a module because a module names it: its item's type is the module's.
                if (value === "module" && item.type !== "module") {
                  this.status = "Only a module can be a module item";
                  this.rebuild();
                  return;
                }
                this.liveItem(id).type = value as ItemType;
                this.itemsChanged();
              },
            ),
          ),
          number("Price", item.price, 0, 5, (def, value) => (def.price = value ?? 0)),
          number("Blueprint price", item.blueprintPrice, 0, 5, (def, value) => (def.blueprintPrice = value ?? 0)),
          number("Cells across", item.shape.w, 1, 1, (def, value) => (def.shape = { ...def.shape, w: Math.max(1, Math.round(value ?? 1)) })),
          number("Cells down", item.shape.h, 1, 1, (def, value) => (def.shape = { ...def.shape, h: Math.max(1, Math.round(value ?? 1)) })),
          number(
            `Volume (blank: the shape's area, ${area})`,
            item.volume,
            0.1,
            0.5,
            (def, value) => {
              if (value === undefined || value <= 0) delete def.volume;
              else def.volume = value;
            },
            String(area),
          ),
          this.tick("Brought by hand: lane haulers and trade runs leave it alone", item.handCarried === true, (on) => {
            const def = this.liveItem(id);
            if (on) def.handCarried = true;
            else delete def.handCarried;
            this.itemsChanged();
          }),
          this.tick("Its field's rocks glow, in its icon's glow colour", item.glowsInRock === true, (on) => {
            const def = this.liveItem(id);
            if (on) def.glowsInRock = true;
            else delete def.glowsInRock;
            this.itemsChanged();
          }),
          this.button(
            "Delete this item",
            () => {
              if (this.liveItem(id).type === "module") {
                this.status = "A module's item goes with the module: it can't be deleted here";
                this.rebuild();
                return;
              }
              ITEMS.splice(ITEMS.findIndex((each) => each.id === id), 1);
              this.itemId = null;
              this.itemsChanged();
            },
            "danger",
          ),
        ),
      );
      const owner = {
        get icon(): PartIcon {
          return ITEMS.find((each) => each.id === id)!.icon;
        },
        set icon(value: PartIcon) {
          ITEMS.find((each) => each.id === id)!.icon = value;
        },
      };
      body.push(this.section(`itemicon:${id}`, "Icon and glow", ...this.iconPicker(owner, (rebuild = true) => this.itemsChanged(rebuild), true)));
      body.push(this.section(`recipe:${id}`, "Recipe", ...this.recipeRows(id)));
    }
    return body;
  }

  /** What an item is made from, on the item itself: the items it takes in, how many it makes, the factory that runs it and how long it takes. */
  private recipeRows(id: string): HTMLElement[] {
    const live = () => this.liveItem(id);
    const rows: HTMLElement[] = [];
    const note = document.createElement("p");
    note.textContent =
      live().type === "ore"
        ? "An ore is mined, not made: it has no recipe, and is picked in a field as a drop chance."
        : live().type === "part"
          ? "A part is made at the hub, off-screen, when haulers bring its inputs, until ore factories exist."
          : "A module is made by the workshop of the station that sells it, when it's bought: the bar runs for its time over the workshop's speed.";
    rows.push(note);
    if (live().type === "ore") return rows;
    const recipe = live().recipe;
    if (!recipe) {
      rows.push(
        this.button("+ recipe", () => {
          const other = ITEMS.find((each) => each.id !== id);
          if (!other) return;
          const inputs = [{ item: other.id, n: 1 }];
          live().recipe = { inputs, conditions: { factory: defaultFactory(live().type) }, time: defaultRecipeTime(live().type, inputs, 1) };
          this.itemsChanged();
        }),
      );
      return rows;
    }
    const options = (): [string, string][] => ITEMS.filter((each) => each.id !== id).map((each): [string, string] => [each.id, `${each.name} (${each.type})`]);
    const count = (value: number, set: (value: number) => void) => {
      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.step = "1";
      input.value = String(value);
      input.style.width = "56px";
      input.addEventListener("change", () => {
        const read = Number(input.value);
        if (!Number.isInteger(read) || read < 1) return;
        set(read);
        this.itemsChanged();
      });
      return input;
    };
    const head = document.createElement("div");
    head.className = "row";
    head.append(
      document.createTextNode("makes ×"),
      count(recipe.yields ?? 1, (value) => (live().recipe!.yields = value)),
      this.button(
        "×",
        () => {
          delete live().recipe;
          this.itemsChanged();
        },
        "danger",
      ),
    );
    rows.push(head);
    const runs = document.createElement("div");
    runs.className = "row";
    const time = document.createElement("input");
    time.type = "number";
    time.min = "0";
    time.step = "any";
    time.value = String(recipe.time);
    time.style.width = "64px";
    time.title = "Seconds of work at speed 1: a factory part at speed 20 takes a twentieth of it";
    time.addEventListener("change", () => {
      const read = Number(time.value);
      if (!Number.isFinite(read) || read < 0) return;
      live().recipe!.time = read;
      this.itemsChanged();
    });
    runs.append(
      document.createTextNode("on a"),
      this.dropdown(
        FACTORY_KINDS.map((kind): [string, string] => [kind, kind === "ore" ? "ore factory" : kind]),
        recipe.conditions.factory,
        (value) => {
          live().recipe!.conditions.factory = value as FactoryKind;
          this.itemsChanged();
        },
      ),
      document.createTextNode("for"),
      time,
      document.createTextNode("s of work"),
    );
    rows.push(runs);
    recipe.inputs.forEach((ingredient, at) => {
      const row = document.createElement("div");
      row.className = "row";
      const choices = options();
      const shown = choices.some(([value]) => value === ingredient.item) ? choices : ([[ingredient.item, ingredient.item], ...choices] as [string, string][]);
      row.append(
        document.createTextNode("from"),
        count(ingredient.n, (value) => (live().recipe!.inputs[at].n = value)),
        this.dropdown(shown, ingredient.item, (value) => {
          live().recipe!.inputs[at].item = value;
          this.itemsChanged();
        }),
        this.button(
          "×",
          () => {
            live().recipe!.inputs.splice(at, 1);
            // A recipe with nothing to take in is no recipe, but a hole's.
            if (live().recipe!.inputs.length === 0 && live().recipe!.conditions.factory !== "hole") delete live().recipe;
            this.itemsChanged();
          },
          "danger",
        ),
      );
      rows.push(row);
    });
    const first = options()[0];
    if (first) {
      rows.push(
        this.button("+ input", () => {
          live().recipe!.inputs.push({ item: first[0], n: 1 });
          this.itemsChanged();
        }),
      );
    }
    return rows;
  }

  /** What the canvas shows for an item: its shape as cells on the grid, in its colours, with the glow it has loose in the world. */
  private drawItem(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const item = this.itemId ? ITEMS.find((each) => each.id === this.itemId) : undefined;
    ctx.fillStyle = "#7f8ba0";
    ctx.font = "12px system-ui, sans-serif";
    if (!item) {
      ctx.fillText("No item yet: add one in the side panel", 14, height - 14);
      return;
    }
    const cell = Math.min(width, height) / 10;
    const left = this.cx - (item.shape.w * cell) / 2;
    const top = this.cy - (item.shape.h * cell) / 2 - cell * 1.2;
    for (let y = 0; y < item.shape.h; y++) {
      for (let x = 0; x < item.shape.w; x++) {
        ctx.fillStyle = item.icon.primary;
        ctx.fillRect(left + x * cell + 1, top + y * cell + 1, cell - 2, cell - 2);
        ctx.strokeStyle = item.icon.border;
        ctx.lineWidth = 2;
        ctx.strokeRect(left + x * cell + 1, top + y * cell + 1, cell - 2, cell - 2);
      }
    }
    // Loose in the world: a small glowing bead, as the game draws it.
    ctx.save();
    ctx.shadowColor = item.icon.glow ?? item.icon.border;
    ctx.shadowBlur = 28;
    ctx.fillStyle = item.icon.primary;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy + cell * 2, cell * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = item.icon.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy + cell * 2, cell * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#7f8ba0";
    ctx.fillText(`${item.name} (${item.type}): on the grid (above) and loose in space (below). Volume ${item.volume ?? item.shape.w * item.shape.h}.`, 14, height - 14);
  }

  // ---------- programs ----------

  /** The template the Templates page is on. */
  private templateId: string | null = null;

  /**
   * The Templates page (`docs/ai-hulls-plan.md`): AI ship templates, each a role and a weighted
   * pool of hulls. A spawn point in the world designer names one; spawning picks a hull from the
   * pool by weight and fits it bare.
   */
  private templatesPage(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent = "A template is a role and a pool of hulls. A spawn point in the system designer names a template and makes its ships when a new game starts: each a hull from the pool, picked by weight, with that hull's bare fit, flown as the role is today.";
    if (this.templateId === null || !TEMPLATES.some((each) => each.id === this.templateId)) this.templateId = TEMPLATES[0]?.id ?? null;
    const id = this.templateId;
    const body: HTMLElement[] = [intro];
    const pick = this.labelled(
      "Template",
      this.dropdown(
        TEMPLATES.map((each): [string, string] => [each.id, each.name]),
        id ?? "",
        (value) => {
          this.templateId = value;
          this.rebuild();
        },
      ),
    );
    const newRow = document.createElement("div");
    newRow.className = "row";
    const newBox = document.createElement("input");
    newBox.type = "text";
    newBox.placeholder = "name of a new template";
    const add = () => {
      const name = newBox.value.trim();
      if (!name) return;
      const made = newTemplateId(name);
      TEMPLATES.push({ id: made, name, role: "pirate", hulls: [] });
      this.templateId = made;
      this.changed();
    };
    newBox.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add();
    });
    newRow.append(newBox, this.button("Add", add));
    body.push(this.section("templatelist", "Templates", ...(TEMPLATES.length > 0 ? [pick] : []), newRow));
    const template = TEMPLATES.find((each) => each.id === id);
    if (!template) return body;
    const name = document.createElement("input");
    name.type = "text";
    name.value = template.name;
    name.addEventListener("change", () => {
      template.name = name.value.trim() || template.id;
      this.changed();
    });
    const idNote = document.createElement("p");
    idNote.textContent = `Its id is ${template.id}: spawn points name it by that, so a rename leaves them as they are.`;
    const role = this.dropdown(
      TEMPLATE_ROLES.map((each): [string, string] => [each, TEMPLATE_ROLE_NAMES[each]]),
      template.role,
      (value) => {
        template.role = value as TemplateRole;
        this.changed();
      },
    );
    const pool = this.multi(
      `template:${template.id}`,
      template.hulls.map((hull) => hull.model),
      (model, on) => {
        template.hulls = on ? [...template.hulls, { model, weight: 1 }] : template.hulls.filter((hull) => hull.model !== model);
      },
      shipModels().map((model): [string, string] => [model, hullName(model)]),
      "No ship hulls yet.",
    );
    const weights = template.hulls.map((hull) =>
      this.labelled(
        `${hullName(hull.model)}: weight`,
        this.numberField(hull.weight, (value) => {
          hull.weight = Math.max(0, Number.isFinite(value) ? value : 0);
          this.changed();
        }, 1),
      ),
    );
    const total = template.hulls.reduce((sum, hull) => sum + hull.weight, 0);
    const share = document.createElement("p");
    share.textContent =
      template.hulls.length === 0
        ? "An empty pool makes no ships."
        : total <= 0
          ? "Every weight is 0: each hull is picked as often as the others."
          : template.hulls.map((hull) => `${hullName(hull.model)} ${Math.round((hull.weight / total) * 100)}%`).join(", ");
    body.push(
      this.section(
        `template:${template.id}:edit`,
        "Template",
        this.labelled("Name", name),
        idNote,
        this.labelled("Role", role),
        this.labelled("Hulls", pool),
        ...weights,
        share,
        this.button(
          "Delete this template",
          () => {
            TEMPLATES.splice(TEMPLATES.indexOf(template), 1);
            this.templateId = null;
            this.changed();
          },
          "danger",
        ),
      ),
    );
    return body;
  }

  /** The program the Programs page is on. */
  private programId: string | null = null;

  /** A program edit is in: puts it back through the file reader (which tidies it) so the game plays with it, then keeps the draft. */
  private programsChanged(rebuild = true): void {
    useProgramsFile(programsFileNow());
    try {
      localStorage.setItem(PROGRAMS_DRAFT_KEY, JSON.stringify(programsFileNow()));
    } catch {
      /* storage blocked: the change still holds until reload */
    }
    this.status = "Not saved";
    this.changed(rebuild);
  }

  private liveProgram(id: string): ProgramDef {
    return PROGRAMS.find((program) => program.id === id)!;
  }

  /**
   * The Programs page: what a pilot buys and loads into a computer. Not items and not modules:
   * a program has a flat price, takes nothing from a station's stock, and stays with the pilot
   * through death. Kept in src/programs.json.
   */
  private programsPage(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent = "Programs: bought and owned by the pilot, and loaded into a computer, each taking some of its CPU and RAM. They cost credits and nothing else, and a pilot keeps them through death. A hull comes with its own list of them.";
    if (this.programId === null || !programDef(this.programId)) this.programId = PROGRAMS[0]?.id ?? null;
    const id = this.programId;
    const list = this.labelled(
      "Program",
      this.dropdown(
        PROGRAMS.map((each): [string, string] => [each.id, each.name]),
        id ?? "",
        (value) => {
          this.programId = value;
          this.rebuild();
        },
      ),
    );
    const newRow = document.createElement("div");
    newRow.className = "row";
    const newBox = document.createElement("input");
    newBox.type = "text";
    newBox.placeholder = "id of a new program";
    const add = () => {
      const name = newBox.value.trim();
      if (!name || PROGRAMS.some((each) => each.id === name) || PARTS.some((part) => part.id === name) || ITEMS.some((each) => each.id === name)) {
        this.status = "A program's id must be new, and not a part's or an item's";
        this.rebuild();
        return;
      }
      PROGRAMS.push({ id: name, name, short: name, description: "", price: 100, tier: 0, cpu: 0, ram: 0, icon: { glyph: "chip", primary: "#2f6e74", secondary: "#7fdfe6", border: "#c4a4f0" } });
      this.programId = name;
      this.programsChanged();
    };
    newBox.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add();
    });
    newRow.append(newBox, this.button("Add", add));
    const body: HTMLElement[] = [intro, this.section("programlist", "Programs", list, newRow)];
    if (id !== null) {
      const program = this.liveProgram(id);
      const text = (label: string, value: string, set: (def: ProgramDef, value: string) => void, area = false) => {
        const input = area ? document.createElement("textarea") : document.createElement("input");
        if (input instanceof HTMLInputElement) input.type = "text";
        input.value = value;
        input.addEventListener("change", () => {
          set(this.liveProgram(id), input.value);
          this.programsChanged();
        });
        return this.labelled(label, input);
      };
      const price = document.createElement("input");
      price.type = "number";
      price.min = "0";
      price.step = "10";
      price.value = String(program.price);
      price.addEventListener("change", () => {
        const value = Number(price.value);
        if (!Number.isFinite(value) || value < 0) return;
        this.liveProgram(id).price = value;
        this.programsChanged();
      });
      // What it takes of a computer while loaded (docs/computer-plan.md): whole numbers, 0 or more.
      const budget = (key: "cpu" | "ram", label: string) => {
        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.step = "1";
        input.value = String(program[key]);
        input.addEventListener("change", () => {
          const value = Number(input.value);
          if (!Number.isFinite(value) || value < 0) return;
          this.liveProgram(id)[key] = value;
          this.programsChanged();
        });
        return this.labelled(label, input);
      };
      body.push(
        this.section(
          `program:${id}`,
          "Program",
          text("Name", program.name, (def, value) => (def.name = value.trim() || def.id)),
          text("Short name", program.short, (def, value) => (def.short = value.trim() || def.name.slice(0, 5))),
          text("Description", program.description, (def, value) => (def.description = value), true),
          this.labelled("Price", price),
          budget("cpu", "CPU it takes"),
          budget("ram", "RAM it takes"),
          this.labelled(
            "Sold",
            this.dropdown(
              [
                ["0", "from the start"],
                ["1", "after a little ore is sold"],
                ["2", "after much more ore is sold"],
              ],
              String(program.tier),
              (value) => {
                this.liveProgram(id).tier = value === "2" ? 2 : value === "1" ? 1 : 0;
                this.programsChanged();
              },
            ),
          ),
          this.button(
            "Delete this program",
            () => {
              PROGRAMS.splice(PROGRAMS.findIndex((each) => each.id === id), 1);
              this.programId = null;
              this.programsChanged();
            },
            "danger",
          ),
        ),
      );
      const owner = {
        get icon(): PartIcon {
          return PROGRAMS.find((each) => each.id === id)!.icon;
        },
        set icon(value: PartIcon) {
          PROGRAMS.find((each) => each.id === id)!.icon = value;
        },
      };
      body.push(this.section(`programicon:${id}`, "Icon", ...this.iconPicker(owner, (rebuild = true) => this.programsChanged(rebuild))));
      body.push(this.section(`tweaks:${id}`, "Tweaks", ...this.tweaksEditor(id)));
      body.push(this.section(`needs:${id}`, "Needs", ...this.needsEditor(id)));
    }
    body.push(this.section("loadouttable", "Loadout table", ...this.loadoutTable()));
    // The packages come last: they're a way to buy the programs above, not a program themselves.
    body.push(...this.packagesEditor());
    return body;
  }

  /** The package the Programs page's Packages section is on. */
  private packageId: string | null = null;

  /** A package the file still has, after the list changed under the designer. */
  private livePackage(id: string): ProgramPackage | undefined {
    return PACKAGES.find((each) => each.id === id);
  }

  /**
   * The Packages section of the Programs page (`docs/computer-plan.md`, step 2): a package is a
   * set of programs bought together at a discount, priced by the programs a pilot doesn't own
   * yet. It's saved with the programs, and is only a way to buy: never an item or a program.
   */
  private packagesEditor(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent = "A package is a set of programs bought together, at a discount off the sum of the programs a pilot doesn't own yet. It's offered only at a station that sells every program in it, and it's only a way to buy: never an item, a blueprint or a program of its own. Two programs at least, and a discount up to 90%.";
    if (this.packageId === null || !packageDef(this.packageId)) this.packageId = PACKAGES[0]?.id ?? null;
    const id = this.packageId;
    const list = this.labelled(
      "Package",
      this.dropdown(
        PACKAGES.map((each): [string, string] => [each.id, each.name]),
        id ?? "",
        (value) => {
          this.packageId = value;
          this.rebuild();
        },
      ),
    );
    const newRow = document.createElement("div");
    newRow.className = "row";
    const newBox = document.createElement("input");
    newBox.type = "text";
    newBox.placeholder = "id of a new package";
    const add = () => {
      const name = newBox.value.trim();
      if (!name || PACKAGES.some((each) => each.id === name)) {
        this.status = "A package's id must be new";
        this.rebuild();
        return;
      }
      if (PROGRAMS.length < 2) {
        this.status = "A package needs two programs or more to hold";
        this.rebuild();
        return;
      }
      PACKAGES.push({ id: name, name, description: "", programs: PROGRAMS.slice(0, 2).map((each) => each.id), discount: 0.2 });
      this.packageId = name;
      this.programsChanged();
    };
    newBox.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add();
    });
    newRow.append(newBox, this.button("Add", add));
    const out: HTMLElement[] = [intro, this.section("packagelist", "Packages", list, newRow)];
    if (id === null) return out;
    const pack = this.livePackage(id);
    if (!pack) return out;
    const name = document.createElement("input");
    name.type = "text";
    name.value = pack.name;
    name.addEventListener("change", () => {
      const live = this.livePackage(id);
      if (!live) return;
      live.name = name.value.trim() || live.id;
      this.programsChanged();
    });
    const description = document.createElement("textarea");
    description.value = pack.description;
    description.addEventListener("change", () => {
      const live = this.livePackage(id);
      if (!live) return;
      live.description = description.value;
      this.programsChanged();
    });
    const percent = document.createElement("input");
    percent.type = "number";
    percent.min = "0";
    percent.max = "90";
    percent.step = "5";
    percent.value = String(Math.round(pack.discount * 100));
    percent.addEventListener("change", () => {
      const live = this.livePackage(id);
      if (!live) return;
      const typed = Number(percent.value);
      if (!Number.isFinite(typed) || typed < 0 || typed > 90) return;
      live.discount = typed / 100;
      this.programsChanged();
    });
    const programs = this.multi(
      `package:${id}`,
      pack.programs,
      (programId, on) => {
        const live = this.livePackage(id);
        if (!live) return;
        live.programs = on ? [...live.programs, programId] : live.programs.filter((each) => each !== programId);
      },
      PROGRAM_LIST.map((part): [string, string] => [part.id, part.label]),
      "No programs to put in a package yet.",
    );
    out.push(
      this.section(
        `package:${id}:edit`,
        "Package",
        this.labelled("Name", name),
        this.labelled("Description", description),
        this.labelled("Discount (% off what a pilot doesn't own yet)", percent),
        this.labelled("Programs, in the order buying loads them", programs),
        this.button(
          "Delete this package",
          () => {
            PACKAGES.splice(PACKAGES.findIndex((each) => each.id === id), 1);
            this.packageId = null;
            this.programsChanged();
          },
          "danger",
        ),
      ),
    );
    return out;
  }

  /** Which programs a hull's loadouts hold, and whether they fit the computer it comes with and the largest it can mount. */
  private loadoutTable(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent = "Do the programs a hull would run fit its computer? A red cell is creep: the loop can't fit even its core, and it says which of CPU and RAM is short. 'Core only' means the loop works but the comfort programs are over the computer's CPU or RAM. A loadout naming a program without the one it needs doesn't work either.";
    const names: string[] = [];
    for (const model of hullList()) for (const loadout of HULL_INFO[model].loadouts) if (!names.includes(loadout.name)) names.push(loadout.name);
    if (names.length === 0) {
      const none = document.createElement("p");
      none.textContent = "No hull has a loadout yet: add one under Default programs on the Hulls page.";
      return [intro, none];
    }
    const table = document.createElement("table");
    table.className = "loadouts";
    const head = document.createElement("tr");
    const heading = (text: string) => {
      const box = document.createElement("th");
      box.textContent = text;
      return box;
    };
    head.append(heading("Hull"));
    for (const name of names) head.append(heading(name));
    table.append(head);
    for (const model of hullList()) {
      const row = document.createElement("tr");
      row.append(heading(hullName(model)));
      for (const name of names) {
        const loadout = HULL_INFO[model].loadouts.find((each) => each.name === name);
        if (!loadout) {
          const td = document.createElement("td");
          td.className = "none";
          td.textContent = "-";
          row.append(td);
        } else row.append(this.loadoutCell(model, loadout));
      }
      table.append(row);
    }
    return [intro, table];
  }

  /** One cell: how the loadout fits the hull's own computer, and the largest one it can mount. */
  private loadoutCell(model: ShipModel, loadout: Loadout): HTMLTableCellElement {
    const td = document.createElement("td");
    const all = new Set([...loadout.core, ...loadout.comfort]);
    const line = (label: string, budget: Budget) => {
      const box = document.createElement("div");
      const name = `${label} ${budget.cpu}/${budget.ram}`;
      const core = programsUse(loadout.core);
      const every = programsUse(all);
      const over = (use: Budget) => use.cpu > budget.cpu || use.ram > budget.ram;
      if (over(core)) {
        box.className = "bad";
        const short = [core.cpu > budget.cpu ? `${core.cpu - budget.cpu} CPU` : "", core.ram > budget.ram ? `${core.ram - budget.ram} RAM` : ""].filter(Boolean);
        box.textContent = `${name}: ${short.join(" and ")} short`;
      } else if (over(every)) {
        box.className = "warn";
        box.textContent = `${name}: core only`;
      } else {
        box.className = "ok";
        box.textContent = `${name}: fits`;
      }
      td.append(box);
    };
    const { own, largest } = computerBudgets(model);
    line("own", own);
    line("max", largest);
    const loaded = [...all];
    for (const id of loaded) {
      if (needsMet(id, loaded)) continue;
      const needs = (programDef(id)?.needs ?? []).map((each) => programDef(each)?.name ?? each);
      const box = document.createElement("div");
      box.className = "bad";
      box.textContent = `${programDef(id)?.name ?? id} needs ${needs.join(", ")}`;
      td.append(box);
    }
    return td;
  }

  /** The programs a program can't do without: a pick for each of the others. */
  private needsEditor(id: string): HTMLElement[] {
    const ticks = this.multi(
      `needs:${id}`,
      this.liveProgram(id).needs ?? [],
      (each, on) => {
        const live = this.liveProgram(id);
        const needs = new Set(live.needs ?? []);
        if (on) needs.add(each);
        else needs.delete(each);
        if (needs.size > 0) live.needs = [...needs];
        else delete live.needs;
        this.programsChanged();
      },
      PROGRAM_LIST.filter((part) => part.id !== id).map((part): [string, string] => [part.id, part.label]),
      "No other programs to need.",
    );
    const note = document.createElement("p");
    note.textContent = "A program that needs another does nothing without it loaded. The loadout table warns about a loadout that leaves one out.";
    return [ticks, note];
  }

  /**
   * The tweaks of a program: each a named choice about how it works. Tweak and option ids are
   * fixed here, since a pilot's pick names them; names, the default and the list can change.
   */
  private tweaksEditor(id: string): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent = "A tweak changes how a program does its job, never what the job is. Every option should be worth picking sometimes.";
    const out: HTMLElement[] = [intro];
    const text = (value: string, set: (value: string) => void) => {
      const input = document.createElement("input");
      input.type = "text";
      input.value = value;
      input.addEventListener("change", () => {
        set(input.value.trim());
        this.programsChanged();
      });
      return input;
    };
    const liveTweak = (tweakId: string) => this.liveProgram(id).tweaks?.find((each) => each.id === tweakId);
    for (const tweak of this.liveProgram(id).tweaks ?? []) {
      const block = document.createElement("div");
      block.className = "stack";
      const head = document.createElement("div");
      head.className = "row";
      const tag = document.createElement("span");
      tag.textContent = tweak.id;
      tag.style.color = "#6a7486";
      head.append(
        text(tweak.name, (value) => {
          const live = liveTweak(tweak.id);
          if (live && value) live.name = value;
        }),
        tag,
        this.button(
          "×",
          () => {
            const live = this.liveProgram(id);
            live.tweaks = (live.tweaks ?? []).filter((each) => each.id !== tweak.id);
            if (live.tweaks.length === 0) delete live.tweaks;
            this.programsChanged();
          },
          "danger",
        ),
      );
      block.append(this.labelled("Tweak", head));
      block.append(
        this.labelled(
          "Default",
          this.dropdown(
            tweak.options.map((option): [string, string] => [option.id, option.name]),
            tweak.default,
            (value) => {
              const live = liveTweak(tweak.id);
              if (live) live.default = value;
              this.programsChanged();
            },
          ),
        ),
      );
      // A tweak can repeat per mount: one pick for each mount holding a working part of a kind.
      block.append(
        this.labelled(
          "Per mount",
          this.dropdown(
            [["", "No: one pick"] as [string, string], ...PART_KINDS.filter((kind) => kind !== "program" && kind !== "item").map((kind): [string, string] => [kind, `Each ${kind}`])],
            tweak.each ?? "",
            (value) => {
              const live = liveTweak(tweak.id);
              if (!live) return;
              if (value) live.each = value as PartKind;
              else delete live.each;
              this.programsChanged();
            },
          ),
        ),
      );
      for (const option of tweak.options) {
        const row = document.createElement("div");
        row.className = "row";
        row.append(
          text(option.name, (value) => {
            const live = liveTweak(tweak.id)?.options.find((each) => each.id === option.id);
            if (live && value) live.name = value;
          }),
        );
        const tag = document.createElement("span");
        tag.textContent = option.id;
        tag.style.color = "#6a7486";
        row.append(
          tag,
          this.button(
            "×",
            () => {
              const live = liveTweak(tweak.id);
              if (!live) return;
              if (live.options.length <= 2) {
                this.status = "A tweak needs at least two options";
                this.rebuild();
                return;
              }
              live.options = live.options.filter((each) => each.id !== option.id);
              if (live.default === option.id) live.default = live.options[0].id;
              this.programsChanged();
            },
            "danger",
          ),
        );
        block.append(row);
      }
      block.append(
        this.button("Add an option", () => {
          const live = liveTweak(tweak.id);
          if (!live) return;
          const taken = new Set(live.options.map((each) => each.id));
          let n = 1;
          while (taken.has(`option${n}`)) n++;
          live.options.push({ id: `option${n}`, name: `Option ${n}` });
          this.programsChanged();
        }),
      );
      out.push(block);
    }
    out.push(
      this.button("Add a tweak", () => {
        const live = this.liveProgram(id);
        live.tweaks ??= [];
        const taken = new Set(live.tweaks.map((each) => each.id));
        let n = 1;
        while (taken.has(`tweak${n}`)) n++;
        live.tweaks.push({ id: `tweak${n}`, name: `Tweak ${n}`, default: "a", options: [{ id: "a", name: "A" }, { id: "b", name: "B" }] });
        this.programsChanged();
      }),
    );
    return out;
  }

  private typesPage(): HTMLElement[] {
    const intro = document.createElement("p");
    intro.textContent =
      "The mount types mounts support, each with the module definitions it accepts: an item fits a mount when its definition is on one of the mount's types' lists. Renaming one renames it everywhere; removing one takes it off every mount.";
    const rows: HTMLElement[] = [];
    for (const type of [...MOUNT_TYPES]) {
      const row = document.createElement("div");
      row.className = "row";
      const box = document.createElement("input");
      box.type = "text";
      box.value = type;
      box.addEventListener("change", () => {
        const name = box.value.trim();
        if (!name || name === type || MOUNT_TYPES.includes(name)) return;
        this.renameType(type, name);
        this.changed();
      });
      const used = hullList().reduce((sum, model) => sum + HULL_MOUNTS[model].filter((mount) => mount.types.includes(type)).length, 0);
      const parts = (MOUNT_ACCEPTS[type] ?? []).length;
      const count = document.createElement("span");
      count.className = "dim";
      count.textContent = `${used} mounts, ${parts} parts`;
      count.style.color = "#6a7486";
      row.append(box, count, this.button("×", () => (this.removeType(type), this.changed()), "danger"));
      rows.push(row);
      // What it accepts: every definition, grouped by type, with a box each.
      const byType = fitted().sort((a, b) => byName(a.kind, b.kind) || byName(a.label, b.label));
      rows.push(
        this.section(
          `accepts:${type}`,
          `${type} accepts`,
          this.multi(
            `accepts:${type}`,
            MOUNT_ACCEPTS[type] ?? [],
            (id, on) => setAccepts(type, id as PartId, on),
            byType.map((part): [string, string] => [part.id, `${part.kind} · ${part.label}${isDecal(part.id) ? " (decal)" : ""}`]),
            "No parts yet.",
          ),
        ),
      );
    }
    const addRow = document.createElement("div");
    addRow.className = "row";
    const addBox = document.createElement("input");
    addBox.type = "text";
    addBox.placeholder = "new mount type";
    const add = () => {
      const name = addBox.value.trim();
      if (!name || MOUNT_TYPES.includes(name)) return;
      MOUNT_TYPES.push(name);
      this.changed();
    };
    addBox.addEventListener("keydown", (event) => {
      if (event.key === "Enter") add();
    });
    addRow.append(addBox, this.button("Add", add));
    return [intro, this.section("types", "Mount types", ...rows, addRow)];
  }

  private renameType(from: string, to: string): void {
    MOUNT_TYPES[MOUNT_TYPES.indexOf(from)] = to;
    for (const model of hullList()) for (const mount of HULL_MOUNTS[model]) mount.types = mount.types.map((type) => (type === from ? to : type));
    if (MOUNT_ACCEPTS[from]) {
      MOUNT_ACCEPTS[to] = MOUNT_ACCEPTS[from];
      delete MOUNT_ACCEPTS[from];
    }
    acceptsChanged();
  }

  private removeType(type: string): void {
    MOUNT_TYPES.splice(MOUNT_TYPES.indexOf(type), 1);
    for (const model of hullList()) for (const mount of HULL_MOUNTS[model]) mount.types = mount.types.filter((each) => each !== type);
    delete MOUNT_ACCEPTS[type];
    acceptsChanged();
  }

  private newId(): MountId {
    const taken = new Set(hullList().flatMap((model) => HULL_MOUNTS[model].map((mount) => mount.id)));
    let n = 1;
    while (taken.has(`mount${n}`)) n++;
    return `mount${n}`;
  }

  private addMount(): void {
    const id = this.newId();
    this.mounts().push({ id, name: `New mount ${id.slice(5)}`, types: [], x: 0, y: 0, angle: 0, scale: 1 });
    this.selected = id;
    this.onMountsChanged();
    this.changed();
  }

  /** A copy on the other side of the middle line, its control swapped left for right. */
  private mirrorMount(mount: Mount): void {
    const id = this.newId();
    const copy: Mount = { ...JSON.parse(JSON.stringify(mount)), id, name: `${mount.name} (mirrored)`, y: -mount.y, angle: -mount.angle };
    if (mount.role) copy.role = MIRROR_ROLE[mount.role] ?? mount.role;
    this.mounts().push(copy);
    this.selected = id;
    this.onMountsChanged();
    this.changed();
  }

  private removeMount(mount: Mount): void {
    const mounts = this.mounts();
    const at = mounts.indexOf(mount);
    mounts.splice(at, 1);
    this.selected = mounts[Math.min(at, mounts.length - 1)]?.id ?? null;
    // Whatever was on it goes into the ship's bay.
    this.onMountsChanged();
    this.changed();
  }

  /** Updates the boxes without rebuilding the panel, so a drag doesn't lose focus or flicker. */
  private refreshFields(): void {
    const mount = this.mount();
    if (mount) {
      for (const key of ["x", "y", "angle", "scale"] as const) {
        const input = this.fields[key];
        if (input && document.activeElement !== input) input.value = String(mount[key]);
      }
      if (this.does) this.does.textContent = this.describe(mount);
    }
    if (this.statusLine) this.statusLine.textContent = this.status;
    // Drawing further out changes what fitting the view comes to, so the scale's readout follows.
    this.refreshScale();
  }

  private select(id: MountId): void {
    this.selected = id;
    this.shape = null;
    this.rebuild();
  }

  /** What a part on this mount does from where it is, in words. */
  private describe(mount: Mount): string {
    const percent = (value: number) => `${Math.round(Math.abs(value) * 100)}%`;
    const side = (degrees: number, what: string) => {
      const a = Math.round(wrapDegrees(degrees));
      if (a === 0) return `${what} straight ahead`;
      if (Math.abs(a) === 180) return `${what} straight back`;
      return `${what} ${Math.abs(a)}° ${a > 0 ? "right" : "left"} of the nose`;
    };
    const lines: string[] = [];
    if (mount.decal) {
      lines.push("A decal mount: it shows a random decal part that fits it, for looks only. Nothing real goes here, and hits pass it by.");
      return lines.join("\n");
    }
    if (mount.role) {
      const { push, turn } = mountThrust(mount);
      if (mount.role === "thrusterRotateLeft" || mount.role === "thrusterRotateRight") {
        const way = mount.role === "thrusterRotateRight" ? "right" : "left";
        const other = way === "right" ? "left" : "right";
        if (Math.abs(turn) < 0.005) lines.push("A thruster here turns the ship not at all: it pushes through the middle.");
        else lines.push(turn > 0 ? `A thruster here turns the ship ${way} at ${percent(turn)} of standard.` : `A thruster here turns the ship ${other} (backwards!) at ${percent(turn)} of standard.`);
      } else {
        const parts = [];
        if (Math.abs(push.x) > 0.005) parts.push(`${percent(push.x)} ${push.x > 0 ? "ahead" : "back"}`);
        if (Math.abs(push.y) > 0.005) parts.push(`${percent(push.y)} ${push.y > 0 ? "right" : "left"}`);
        lines.push(`A thruster here pushes the ship ${parts.join(", ")} (full strength whichever way it faces; no twist).`);
      }
    }
    const shown = shownPart(mount);
    const kind = shown ? partOf(shown).kind : null;
    if (kind === "gun" || kind === "turret") lines.push(side(mount.angle, "A gun here fires") + (kind === "turret" ? "; a turret rests that way and aims itself." : "."));
    if (kind === "tractor") lines.push(side(mount.angle, "A tractor here catches ore") + " (the all-round one all round).");
    if (kind === "computer") lines.push("A computer sits inside the hull and shows nothing.");
    if (kind === "section") lines.push("A cargo bay shows as a box; the ore rides in it.");
    if (kind === "tank") lines.push("A fuel tank shows as a small box either side of the bay, filled to the ship's level.");
    if (kind === "thruster" && !mount.role) lines.push("No control fires it: a thruster here does nothing.");
    lines.push("Hits land on whatever is mounted nearest them.");
    return lines.join("\n");
  }

  /** Writes one of the designer's own files out: the items, or the programs. */
  private async saveFile(which: "items" | "programs"): Promise<void> {
    const [url, name, file, shipped, draft] =
      which === "items"
        ? ["/__items", "src/items.json", itemsFileNow(), SHIPPED_ITEMS, ITEMS_DRAFT_KEY]
        : ["/__programs", "src/programs.json", programsFileNow(), SHIPPED_PROGRAMS, PROGRAMS_DRAFT_KEY];
    try {
      const response = await fetch(url, { method: "POST", body: JSON.stringify(file, null, 2) + "\n" });
      this.status = response.ok ? `Saved to ${name}` : `Couldn't save (${response.status})`;
      if (response.ok) {
        Object.assign(shipped, file);
        localStorage.removeItem(draft);
      }
    } catch (error) {
      this.status = `Couldn't save: ${String(error)}`;
    }
    this.rebuild();
  }

  private async save(): Promise<void> {
    const refused = frameLayoutProblems();
    if (refused.length > 0) {
      this.status = `Can't save: ${refused.join(" / ")}`;
      this.rebuild();
      return;
    }
    try {
      const file = shipFileNow();
      const response = await fetch("/__hulls", { method: "POST", body: JSON.stringify(file, null, 2) + "\n" });
      this.status = response.ok ? "Saved to src/hulls.json" : `Couldn't save (${response.status})`;
      if (response.ok) {
        Object.assign(SHIPPED_SHIPS, file);
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch (error) {
      this.status = `Couldn't save: ${String(error)}`;
    }
    // The module definitions are the items: a hull file naming a copy needs the items file that has it.
    if (this.status.startsWith("Saved")) {
      const hulls = this.status;
      await this.saveFile("items");
      if (this.status.startsWith("Saved")) this.status = `${hulls} and src/items.json`;
    }
    this.rebuild();
  }

  // ---------- the shapes a hull or a part is drawn with ----------

  /** Whether the parts page is drawing just the part: no hull under it, so no outline either. */
  private alone(): boolean {
    return this.page === "parts" && this.showOn === null;
  }

  /** The shapes the canvas draws and the panel lists: a hull's, or the picked part's own drawn art. */
  private shapes(): ArtShape[] {
    if (this.page === "parts") return PART_ART[this.part]?.shapes ?? [];
    return HULL_SHAPES[this.model] ?? [];
  }

  /** Where a shape edit goes: a hull's list, or the picked part's art, made if it isn't there yet. */
  private shapeList(): ArtShape[] {
    if (this.page !== "parts") return (HULL_SHAPES[this.model] ??= []);
    const art = (PART_ART[this.part] ??= {});
    return (art.shapes ??= []);
  }

  /** A hull's outline: the body it's filled with, and the line its shapes clip against. */
  private outline(): HullPoint[] {
    return this.page === "parts" ? [] : HULL_EDGE[this.model] ?? [];
  }

  /** The shape picked, with its own settings; the outline has none, so this is null for it. */
  private pickedShape(): ArtShape | null {
    return this.shape === null || this.shape === "edge" ? null : this.shapes()[this.shape] ?? null;
  }

  /** The points being edited: the outline's, or the picked shape's. */
  private pickedPoints(): HullPoint[] | null {
    if (this.shape === "edge") return this.outline();
    if (this.shape === null) return null;
    return this.shapes()[this.shape]?.points ?? null;
  }

  /** Writes edited points back where they came from. */
  private setPoints(points: HullPoint[]): void {
    if (this.shape === "edge") {
      const edge = (HULL_EDGE[this.model] ??= []);
      edge.splice(0, edge.length, ...points);
      return;
    }
    if (this.shape === null) return;
    const shape = this.shapes()[this.shape];
    if (shape) shape.points = points;
  }

  /** Picks a shape, or the outline: a mount is let go of, so the wheel and the panel are the shape's. */
  private selectShape(which: number | "edge" | null, rebuild = true): void {
    this.shape = which;
    this.point = null;
    if (which !== null) this.selected = null;
    if (rebuild) this.rebuild();
  }

  /** Adds a shape to the picked hull or part, at the middle of the view, and picks it. */
  private addShape(kind: ArtShape["kind"]): void {
    const [fx, fy] = this.fromScreen(this.cx, this.cy);
    const x = clean(fx);
    const y = clean(fy);
    const shape: ArtShape =
      kind === "polygon"
        ? { kind, role: "shade", points: [[x + 0.3, y], [x, y - 0.3], [x - 0.3, y], [x, y + 0.3]] }
        : kind === "circle"
          ? { kind, role: "glass", x, y, r: 0.25 }
          : kind === "ellipse"
            ? { kind, role: "glass", x, y, rx: 0.3, ry: 0.2 }
            : kind === "ring"
              ? { kind, role: "shade", x, y, r: 0.25, inner: 0.125 }
              : kind === "arc" || kind === "wedge"
                ? { kind, role: kind === "arc" ? "rim" : "shade", x, y, r: 0.25, from: -45, to: 45 }
                : { kind, role: "shade", x, y, w: 0.6, h: 0.4 };
    const list = this.shapeList();
    list.push(shape);
    this.selectShape(list.length - 1, false);
    this.changed();
  }

  /** Adds the shading the defender, the drone and the pirate have: the outline's own, scaled and moved. */
  private addDefaultShade(): void {
    const shape = defaultShade(this.outline());
    if (!shape) return;
    const list = this.shapeList();
    list.push(shape);
    this.selectShape(list.length - 1, false);
    this.changed();
  }

  /** Takes the picked shape off the hull or the part. The outline is never removed. */
  private removeShape(): void {
    if (this.shape === null || this.shape === "edge") return;
    this.shapes().splice(this.shape, 1);
    this.selectShape(null, false);
    this.changed();
  }

  /** The page's keys, picked mount or not. */
  private keysSection(): HTMLElement {
    const keys = document.createElement("div");
    keys.className = "keys";
    keys.textContent = [
      "Drag a mount: move it (Shift lands it on the grid's lines)",
      "Drag the knob, or wheel: turn it (Shift: 1°, else 15°)",
      "Ctrl + wheel, or + and −: size, a bigger notch on a bigger part",
      "Nothing selected: the wheel zooms toward the pointer, 0 fits it back",
      "The scale slider holds the ship's size while you draw; Fit (0) follows the drawing again",
      "Ctrl-Z: undo    Ctrl-Shift-Z or Ctrl-Y: redo",
      "Arrows: nudge (Shift: finer)    Q / E: turn",
      "Tab: next mount    Delete: remove it    Esc: nothing selected, then close",
      "",
      "Green arrows: which way each thruster pushes the ship.",
    ].join("\n");
    return this.section("keys", "Keys", keys);
  }

  /** New hull, a copy of the one shown, and Remove, with why not when it can't be removed. */
  private hullButtons(): HTMLElement[] {
    const why = whyKeepHull(this.model);
    const remove = this.button("Remove hull", () => this.removeHull(), "danger");
    remove.disabled = why !== null;
    const note = document.createElement("p");
    note.textContent = why ?? "A new hull starts as a copy of this one. Ctrl-Z undoes a removal until you save.";
    return [this.button("New hull (copy of this one)", () => this.copyHull(), "on"), remove, note];
  }

  /** Takes the shown hull out, unless something still needs it, and shows the first one left. */
  private removeHull(): void {
    if (whyKeepHull(this.model) !== null) return;
    removeHull(this.model);
    this.model = hullList()[0];
    this.selectShape(null, false);
    this.selected = HULL_MOUNTS[this.model]?.[0]?.id ?? null;
    this.onMountsChanged();
    this.changed();
  }

  /**
   * A new hull from the picked one: its outline, shapes, mounts and stats, under a name of its
   * own. What it's used for starts empty, so a copy doesn't quietly join the new game's ships.
   */
  private copyHull(): void {
    const from = this.model;
    let id = `${from}Copy`;
    let n = 2;
    while (SHIP_MODELS.includes(id)) id = `${from}Copy${n++}`;
    copyHull(from, id);
    this.model = id;
    this.selectShape(null, false);
    this.selected = HULL_MOUNTS[id][0]?.id ?? null;
    this.onMountsChanged();
    this.changed();
  }

  /** The shape controls: the list, the add buttons, mirroring, and the picked shape's own settings. */
  private shapesEditor(): HTMLElement[] {
    const note = document.createElement("p");
    const onParts = this.page === "parts";
    note.textContent = onParts
      ? "The shapes this part is drawn with, in its own frame, facing the nose. A part with shapes is drawn from them instead of the code's art; one without keeps the code's."
      : "The outline is the hull's body: what it's filled with, and the line everything else clips against. The shapes over it are shading, panels and decals, drawn in draw order. Drag a point to move it, click a segment to add one, right-click a point or Delete to remove one.";
    const list = document.createElement("div");
    list.className = "list";
    const outline = this.outline();
    if (outline.length > 0) list.append(this.button(`Outline (${outline.length} points)`, () => this.selectShape("edge"), this.shape === "edge" ? "on" : ""));
    for (const [index, shape] of this.shapes().entries()) {
      // A shape that changes colour or glows is marked, so what moves reads off the list, and so is
      // one that spins.
      const mark = `${shape.blink || shape.glow !== undefined ? " \u2726" : ""}${shape.spin ? " \u27f3" : ""}`;
      const label = `${index + 1}. ${SHAPE_KIND_NAMES[shape.kind]}, ${shape.role}${mark}`;
      list.append(this.button(label, () => this.selectShape(index), this.shape === index ? "on" : ""));
    }
    if (list.childElementCount === 0) {
      const none = document.createElement("p");
      none.textContent = "Nothing drawn yet.";
      list.append(none);
    }

    const mirror = document.createElement("label");
    const mirrorBox = document.createElement("input");
    mirrorBox.type = "checkbox";
    mirrorBox.checked = this.mirrored;
    mirrorBox.addEventListener("change", () => {
      this.mirrored = mirrorBox.checked;
      this.changed(false);
    });
    mirror.style.color = "#cfd8e6";
    mirror.append(mirrorBox, " Mirror: a point and its twin across the middle line move together");

    const out: HTMLElement[] = [
      note,
      list,
      this.button("Add a polygon", () => this.addShape("polygon")),
      this.button("Add a circle", () => this.addShape("circle")),
      this.button("Add a rect", () => this.addShape("rect")),
      this.button("Add an ellipse", () => this.addShape("ellipse")),
      this.button("Add an arc", () => this.addShape("arc")),
      this.button("Add a ring", () => this.addShape("ring")),
      this.button("Add a wedge", () => this.addShape("wedge")),
    ];
    // The shading the game's own hulls already have is a hull's, not a part's: a part has no outline.
    if (!onParts && outline.length >= 3) out.push(this.button("Add default shade", () => this.addDefaultShade()));
    out.push(mirror);

    const shape = this.pickedShape();
    if (shape) {
      out.push(
        this.labelled(
          "Colour",
          this.dropdown(
            SHAPE_ROLES.map((role): [string, string] => [role, SHAPE_ROLE_NAMES[role]]),
            shape.role,
            (value) => {
              shape.role = value as ShapeRole;
              this.changed();
            },
          ),
        ),
      );
      out.push(this.labelled("Draw order", this.numberField(shape.order ?? 0, (value) => {
        if (value === 0) delete shape.order;
        else shape.order = Math.round(value);
        this.changed();
      }, 1)));
      const alpha = document.createElement("input");
      alpha.type = "range";
      alpha.min = "0";
      alpha.max = "1";
      alpha.step = "0.05";
      alpha.value = String(shape.alpha ?? 1);
      alpha.addEventListener("input", () => {
        const value = Number(alpha.value);
        if (value >= 0.999) delete shape.alpha;
        else shape.alpha = clean(value);
        this.changed(false);
      });
      out.push(this.labelled("Transparency", alpha));
      if (!onParts) out.push(this.tick("Clipped to the outline", shape.clip === true, (on) => {
        if (on) shape.clip = true;
        else delete shape.clip;
        this.changed();
      }));
      // What only some kinds have: a rect's corners, a polygon's open line, the width of a line.
      if (shape.kind === "rect") {
        out.push(this.labelled("Corner radius", this.numberField(shape.corner ?? 0, (value) => {
          const most = Math.min(shape.w ?? 0, shape.h ?? 0) / 2;
          if (value <= 0) delete shape.corner;
          else shape.corner = clean(Math.min(value, most));
          this.changed();
        })));
      }
      if (shape.kind === "polygon") {
        out.push(this.tick("Open: a line through its points, not closed back", shape.open === true, (on) => {
          if (on) shape.open = true;
          else delete shape.open;
          this.changed();
        }));
      }
      const aLine = shape.role === "rim" || shape.kind === "arc" || (shape.kind === "polygon" && (shape.open === true || (shape.points?.length ?? 0) === 2));
      if (aLine) {
        out.push(this.labelled("Line width (0: the hull's own)", this.numberField(shape.width ?? 0, (value) => {
          if (value <= 0) delete shape.width;
          else shape.width = clean(value);
          this.changed();
        }, 0.5)));
      }
      if (onParts) {
        out.push(this.tick("Only while working: gone once the part is damaged", shape.working === true, (on) => {
          if (on) shape.working = true;
          else delete shape.working;
          this.changed();
        }));
      }
      // The gradient: none, a line across the shape, or round from a middle outward.
      out.push(
        this.labelled(
          "Gradient",
          this.dropdown(
            [
              ["none", "None (one flat colour)"],
              ["line", "Line: one end to the other"],
              ["round", "Round: from a middle outward"],
            ],
            shape.fade?.type ?? "none",
            (value) => {
              const wanted = value as "none" | ShapeFade["type"];
              if (wanted === "none") delete shape.fade;
              else if (shape.fade?.type !== wanted) {
                // A new gradient starts across the shape's own box, keeping the colour it faded to.
                const to = shape.fade?.to;
                shape.fade = to ? { ...fadeStart(shape, wanted), to } : fadeStart(shape, wanted);
              }
              this.changed();
            },
          ),
        ),
      );
      if (shape.fade) {
        out.push(
          this.labelled(
            "Fades to",
            this.dropdown(
              [["", "Clear"], ...SHAPE_ROLES.map((role): [string, string] => [role, SHAPE_ROLE_NAMES[role]])],
              shape.fade.to ?? "",
              (value) => {
                if (!shape.fade) return;
                if (value === "") delete shape.fade.to;
                else shape.fade.to = value as ShapeRole;
                this.changed();
              },
            ),
          ),
        );
      }
      // Glow: a halo round the shape, steady where it doesn't change colour, and tied to the flash
      // where it does. 0 is no glow.
      out.push(
        this.labelled(
          "Glow (0: none)",
          this.numberField(
            shape.glow ?? 0,
            (value) => {
              if (value > 0) shape.glow = clean(value);
              else delete shape.glow;
              this.changed();
            },
            0.01,
          ),
        ),
      );
      // The colour change: none, a blink that snaps on and off, or a pulse that fades up and back.
      out.push(
        this.labelled(
          "Colour change",
          this.dropdown(
            [
              ["none", "None (drawn in its role's colour)"],
              ["snap", "Snap on and off (a blink)"],
              ["fade", "Fade up and back (a pulse)"],
            ],
            shape.blink ? (shape.blink.fade === true ? "fade" : "snap") : "none",
            (value) => {
              const wanted = value as "none" | "snap" | "fade";
              if (wanted === "none") delete shape.blink;
              else {
                // Kept as it was where the shape already changes colour: turning snap to fade, or
                // back, keeps its colours and times. A new one starts as a nav light.
                const blink = shape.blink ? { ...shape.blink } : blinkStart();
                if (wanted === "fade") blink.fade = true;
                else delete blink.fade;
                shape.blink = blink;
              }
              this.changed();
            },
          ),
        ),
      );
      if (shape.blink) {
        // The fields as the light has them now, so a change to one goes back through the same rule.
        const fields = (): BlinkFields => {
          const now = shape.blink!;
          return { colour: now.colour, rest: now.rest ?? null, on: now.on, off: now.off, offset: now.offset ?? 0, fade: now.fade === true, drive: now.drive ?? null };
        };
        const put = (change: Partial<BlinkFields>, rebuild = true) => {
          const next = blinkOf({ ...fields(), ...change });
          // A flash of nothing never comes on, so a light whose fields can't work keeps the ones it has.
          if (next) shape.blink = next;
          this.changed(rebuild);
        };
        // What drives it: the clock, as slice one had it, or one of the ship's states.
        const driven = shape.blink.drive?.state ?? "clock";
        out.push(
          ...this.driveControls(
            [
              ["clock", "Clock (blinks on its timing)"],
              ["throttle", "Throttle (lit as much as it fires)"],
              ["approach", "Approach (blinks near a dock)"],
              ["low", "Running low (blinks when low)"],
              ["fired", "Firing (one flash a shot)"],
            ],
            shape.blink.drive,
            (drive) => put({ drive: drive ?? null }),
          ),
        );
        const flash = document.createElement("input");
        flash.type = "color";
        flash.value = shape.blink.colour;
        flash.addEventListener("input", () => put({ colour: flash.value }, false));
        out.push(this.labelled("Flash colour", flash));
        const roleRest = shape.blink.rest === undefined;
        out.push(
          this.tick("Rest in the role colour", roleRest, (on) => put({ rest: on ? null : restFor(shape.blink!.colour) })),
        );
        const rest = document.createElement("input");
        rest.type = "color";
        rest.value = shape.blink.rest ?? restFor(shape.blink.colour);
        rest.disabled = roleRest;
        rest.addEventListener("input", () => put({ rest: rest.value }, false));
        out.push(this.labelled("Rest colour", rest));
        // The timing the drive ignores is greyed out: a throttle lights by its amount, a shot by its age.
        const on = this.numberField(shape.blink.on, (value) => put({ on: Math.max(0.05, value) }), 0.1);
        const off = this.numberField(shape.blink.off, (value) => put({ off: Math.max(0, value) }), 0.1);
        const offset = this.numberField(shape.blink.offset ?? 0, (value) => put({ offset: value }), 0.1);
        on.disabled = driven === "throttle";
        off.disabled = driven === "throttle" || driven === "fired";
        offset.disabled = driven === "throttle" || driven === "fired";
        out.push(
          this.labelled(driven === "fired" ? "On (seconds the flash lasts)" : "On (seconds)", on),
          this.labelled("Off (seconds)", off),
          this.labelled("Offset (seconds)", offset),
        );
      }
      // Spin: turning on its own about a pivot, steadily or as a state drives it. 0 is no spin.
      const putSpin = (change: { speed?: number; pivot?: HullPoint | null; drive?: ShapeDrive }) => {
        const now = shape.spin;
        const pivot = now?.x !== undefined && now.y !== undefined ? ([now.x, now.y] as HullPoint) : null;
        const next = spinOf({
          speed: change.speed ?? now?.speed ?? 0,
          pivot: "pivot" in change ? (change.pivot ?? null) : pivot,
          drive: "drive" in change ? change.drive : now?.drive,
        });
        if (next) shape.spin = next;
        else delete shape.spin;
        this.changed();
      };
      out.push(this.labelled("Spin (degrees a second, 0: none)", this.numberField(shape.spin?.speed ?? 0, (value) => putSpin({ speed: value }), 5)));
      if (shape.spin) {
        out.push(
          ...this.driveControls(
            [
              ["clock", "Nothing (turns steadily)"],
              ["throttle", "Throttle (winds up with it)"],
              ["approach", "Approach (turns near a dock)"],
              ["low", "Running low (turns when low)"],
            ],
            shape.spin.drive,
            (drive) => putSpin({ drive }),
          ),
        );
        const centre = this.button("Pivot: back to the centre", () => putSpin({ pivot: null }));
        centre.title = "Drag the pivot's handle on the canvas to move it; this puts it back on the shape's own centre";
        centre.disabled = shape.spin.x === undefined;
        out.push(centre);
      }
      out.push(this.button("Remove this shape", () => this.removeShape(), "danger"));
    }
    return out;
  }

  // ---------- canvas ----------

  private toScreen(x: number, y: number): [number, number] {
    return [this.cx + x * R * this.zoom, this.cy + y * R * this.zoom];
  }

  private fromScreen(sx: number, sy: number): [number, number] {
    return [(sx - this.cx) / (R * this.zoom), (sy - this.cy) / (R * this.zoom)];
  }

  /** Where a mount's turning knob is on screen. */
  private knob(mount: Mount): [number, number] {
    const [x, y] = this.toScreen(mount.x, mount.y);
    const a = facing(mount);
    return [x + Math.cos(a) * 46, y + Math.sin(a) * 46];
  }

  private pick(sx: number, sy: number): { id: MountId; kind: "move" | "turn" } | null {
    const selected = this.mount();
    if (selected && this.page === "hulls") {
      const [kx, ky] = this.knob(selected);
      if (Math.hypot(kx - sx, ky - sy) < 10) return { id: selected.id, kind: "turn" };
    }
    let best: { id: MountId; kind: "move" | "turn" } | null = null;
    let bestDistance = 14;
    for (const mount of this.mounts()) {
      const [x, y] = this.toScreen(mount.x, mount.y);
      const distance = Math.hypot(x - sx, y - sy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { id: mount.id, kind: "move" };
      }
    }
    return best;
  }

  /**
   * What a click on the canvas lands on among the shapes: a point to drag, the middle of a segment
   * to add one to, or a shape itself. Points of any shape are picked first, whatever is selected,
   * then the segment middles of the picked one, then the shapes under the pointer, top one first.
   * The outline counts as the body underneath the rest, so clicking the bare hull picks it.
   */
  private pickShape(sx: number, sy: number): { shape: number | "edge"; point?: number; add?: number; handle?: ShapeHandle } | null {
    const reach = 9;
    let best: { shape: number | "edge"; point: number; distance: number } | null = null;
    const consider = (shape: number | "edge", points: HullPoint[]) => {
      points.forEach(([x, y], index) => {
        const [px, py] = this.toScreen(x, y);
        const distance = Math.hypot(px - sx, py - sy);
        if (distance <= reach && (best === null || distance < best.distance)) best = { shape, point: index, distance };
      });
    };
    const outline = this.outline();
    if (outline.length > 0) consider("edge", outline);
    this.shapes().forEach((shape, index) => {
      if (shape.points) consider(index, shape.points);
    });
    if (best !== null) {
      const hit: { shape: number | "edge"; point: number } = best;
      return hit;
    }
    // The picked shape's own handles: its middle, its sizes, its angles and its gradient's ends.
    const shown = this.pickedShape();
    if (shown && this.shape !== null && this.shape !== "edge") {
      for (const grip of shapeGrips(shown)) {
        const [px, py] = this.toScreen(grip.at[0], grip.at[1]);
        if (Math.hypot(px - sx, py - sy) <= reach) return { shape: this.shape, handle: grip.handle };
      }
    }
    // A click on the middle of a segment of the picked shape puts a point there.
    const picked = this.pickedPoints();
    if (picked && picked.length >= 3 && this.shape !== null) {
      for (let i = 0; i < picked.length; i++) {
        const [ax, ay] = picked[i];
        const [bx, by] = picked[(i + 1) % picked.length];
        const [px, py] = this.toScreen((ax + bx) / 2, (ay + by) / 2);
        if (Math.hypot(px - sx, py - sy) <= reach) return { shape: this.shape, add: i };
      }
    }
    const [x, y] = this.fromScreen(sx, sy);
    const shapes = this.shapes();
    for (let index = shapes.length - 1; index >= 0; index--) {
      const shape = shapes[index];
      const hit = hitShape(shape, x, y);
      if (hit) return { shape: index };
    }
    if (outline.length >= 3 && insidePolygon(outline, x, y)) return { shape: "edge" };
    return null;
  }

  /** The picked shape's points and segment middles, over everything, so they can be dragged. */
  private drawShapeHandles(): void {
    const { ctx } = this;
    const shape = this.pickedShape();
    if (shape) {
      // Its own handles: a cross for the middle, rings for sizes and angles, diamonds for a gradient,
      // and a ringed cross for a spin's pivot, which a polygon has too.
      for (const grip of shapeGrips(shape)) {
        const [sx, sy] = this.toScreen(grip.at[0], grip.at[1]);
        const hot = grip.handle === this.hoverHandle;
        const fade = grip.handle === "fadeFrom" || grip.handle === "fadeEnd" || grip.handle === "fadeMiddle" || grip.handle === "reach";
        ctx.strokeStyle = hot ? "#ffd479" : fade ? "rgba(200,170,255,0.9)" : grip.handle === "pivot" ? "rgba(120,220,255,0.95)" : "rgba(255,212,121,0.9)";
        ctx.fillStyle = hot ? "#ffd479" : "#0a1a2e";
        ctx.lineWidth = 1.4;
        if (grip.handle === "pivot") {
          ctx.beginPath();
          ctx.arc(sx, sy, 6, 0, Math.PI * 2);
          ctx.moveTo(sx - 9, sy);
          ctx.lineTo(sx + 9, sy);
          ctx.moveTo(sx, sy - 9);
          ctx.lineTo(sx, sy + 9);
          ctx.stroke();
        } else if (fade) {
          ctx.beginPath();
          ctx.moveTo(sx, sy - 5);
          ctx.lineTo(sx + 5, sy);
          ctx.lineTo(sx, sy + 5);
          ctx.lineTo(sx - 5, sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (grip.handle === "middle") {
          ctx.beginPath();
          ctx.moveTo(sx - 7, sy);
          ctx.lineTo(sx + 7, sy);
          ctx.moveTo(sx, sy - 7);
          ctx.lineTo(sx, sy + 7);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      // A line fade shows the line it runs along, a round one the circle it reaches. A polygon's
      // gradient has no handles, so no guide either.
      const fade = shape.kind === "polygon" ? undefined : shape.fade;
      ctx.setLineDash([4, 4]);
      if (fade?.type === "line" && fade.from && fade.end) {
        const [ax, ay] = this.toScreen(fade.from[0], fade.from[1]);
        const [bx, by] = this.toScreen(fade.end[0], fade.end[1]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      } else if (fade?.type === "round" && fade.reach !== undefined) {
        const [cx, cy] = this.toScreen(fade.x ?? 0, fade.y ?? 0);
        ctx.beginPath();
        ctx.arc(cx, cy, fade.reach * R * this.zoom, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    const points = this.pickedPoints();
    if (!points) return;
    if (this.shape === "edge" || points.length >= 3) {
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        const [sx, sy] = this.toScreen((ax + bx) / 2, (ay + by) / 2);
        ctx.strokeStyle = "rgba(143,227,161,0.6)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    points.forEach(([x, y], index) => {
      const [sx, sy] = this.toScreen(x, y);
      const hot = index === this.point || index === this.hoverPoint;
      ctx.fillStyle = hot ? "#ffd479" : "#ffffff";
      ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
      ctx.strokeStyle = "#0a1a2e";
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
    });
  }

  /** Takes a point off the picked shape, or the outline, with its twin. A polygon keeps three. */
  private removeShapePoint(shape: number | "edge", index: number): void {
    const points = shape === "edge" ? this.outline() : shape === null ? null : this.shapes()[shape]?.points;
    if (!points) return;
    const next = removePoint(points, index, this.mirrored);
    if (next === points) return;
    this.selectShape(shape, false);
    this.setPoints(next);
    this.changed();
  }

  private listen(): void {
    const point = (event: MouseEvent): [number, number] => {
      const rect = this.canvas.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    };
    this.canvas.addEventListener("mousedown", (event) => {
      const [sx, sy] = point(event);
      const grip = this.pickShape(sx, sy);
      // The right button takes a point off the shape being drawn.
      if (event.button === 2) {
        if (grip?.point !== undefined) this.removeShapePoint(grip.shape, grip.point);
        return;
      }
      // A point of a shape first: grabbing one is always what the click meant. Then a handle of the
      // picked shape, a mount, the middle of a segment (which adds one), then the shape itself.
      if (grip?.point !== undefined) {
        this.selectShape(grip.shape, false);
        this.point = grip.point;
        this.gesturing = true;
        this.drag = { kind: "point", index: grip.point, moved: false };
        this.rebuild();
        return;
      }
      if (grip?.handle !== undefined) {
        this.gesturing = true;
        this.drag = { kind: "handle", handle: grip.handle, moved: false };
        this.rebuild();
        return;
      }
      const hit = this.pick(sx, sy);
      if (hit) {
        if (this.page !== "hulls") this.page = "hulls";
        if (hit.id !== this.selected) this.select(hit.id);
        else this.rebuild();
        // The whole drag is one step: it settles when the button comes up.
        this.gesturing = true;
        this.drag = { kind: hit.kind, moved: false };
        return;
      }
      if (grip?.add !== undefined && this.shape !== null) {
        const points = this.pickedPoints();
        if (points) {
          const [x, y] = this.fromScreen(sx, sy);
          this.setPoints(addPoint(points, grip.add, [clean(x), clean(y)], this.mirrored));
          this.changed();
          return;
        }
      }
      if (grip) {
        // A click on a circle or a rect drags it; on a polygon, it only picks it.
        this.selectShape(grip.shape, false);
        const shape = this.pickedShape();
        this.gesturing = shape !== null && shape.kind !== "polygon";
        this.drag = this.gesturing ? { kind: "centre", index: 0, moved: false } : null;
        this.rebuild();
        return;
      }
      // A click on nothing selects nothing: the wheel zooms then, and the sections go.
      if (this.selected || this.shape !== null) this.deselect();
    });
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    window.addEventListener("mousemove", (event) => {
      if (!this.isOpen) return;
      const [sx, sy] = point(event);
      this.at = [sx, sy];
      if (!this.drag) {
        const hit = this.pick(sx, sy);
        const grip = this.pickShape(sx, sy);
        this.hover = hit?.id ?? null;
        this.hoverPoint = grip?.point ?? null;
        this.hoverHandle = grip?.handle ?? null;
        this.canvas.style.cursor = grip?.point !== undefined || grip?.handle !== undefined ? "grab" : hit ? (hit.kind === "turn" ? "crosshair" : "move") : "default";
        return;
      }
      // A handle of the picked shape: its middle, a size, an angle's end or its gradient's.
      if (this.drag.kind === "handle") {
        const shape = this.pickedShape();
        if (shape) {
          const [x, y] = this.fromScreen(sx, sy);
          Object.assign(shape, dragHandle(shape, this.drag.handle, [clean(x), clean(y)], event.shiftKey ? this.snapStep : 0));
        }
        this.drag.moved = true;
        this.changed(false);
        return;
      }
      // A point of a shape, and the twin mirroring gives it, then a circle or a rect's middle.
      if (this.drag.kind === "point" || this.drag.kind === "centre") {
        const shape = this.pickedShape();
        const [x, y] = this.fromScreen(sx, sy);
        const step = event.shiftKey ? this.snapStep : 0;
        if (this.drag.kind === "point") {
          const points = this.pickedPoints();
          if (!points) return;
          this.setPoints(dragPoint(points, this.drag.index, [clean(x), clean(y)], this.mirrored, step));
        } else if (shape && shape.kind !== "polygon") {
          shape.x = step > 0 ? onGrid(x, step) : clean(x);
          shape.y = step > 0 ? onGrid(y, step) : clean(y);
        }
        this.drag.moved = true;
        this.changed(false);
        return;
      }
      const mount = this.mount();
      if (!mount) return;
      if (this.drag.kind === "move") {
        const [x, y] = this.fromScreen(sx, sy);
        // Shift lands it on the grid's lines; without, as fine as it ever was.
        const step = event.shiftKey ? this.snapStep : 0.01;
        mount.x = round(x, step);
        mount.y = round(y, step);
      } else {
        const [mx, my] = this.toScreen(mount.x, mount.y);
        mount.angle = round((Math.atan2(sy - my, sx - mx) * 180) / Math.PI, event.shiftKey ? 1 : 15);
      }
      this.drag.moved = true;
      this.changed(false);
    });
    window.addEventListener("mouseup", () => {
      const dragged = this.drag;
      this.drag = null;
      this.point = null;
      if (dragged?.moved) this.rebuild();
      this.settle();
    });
    this.canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const [sx, sy] = point(event);
        // A picked circle or rect sizes and turns on the wheel; a polygon has no size of its own,
        // so there the wheel is the view's, as it is with nothing picked.
        const shape = this.pickedShape();
        if (shape) {
          const way = event.deltaY > 0 ? 1 : -1;
          const fine = event.shiftKey ? 0.01 : 0.05;
          if (shape.kind === "circle") {
            shape.r = clean(Math.max(0.02, (shape.r ?? 0.2) + way * fine));
            this.changed(false);
            return;
          }
          if (shape.kind === "rect") {
            if (event.ctrlKey) {
              shape.w = clean(Math.max(0.02, (shape.w ?? 0.2) + way * 0.05));
              shape.h = clean(Math.max(0.02, (shape.h ?? 0.2) + way * 0.05));
            } else shape.angle = clean(wrapDegrees((shape.angle ?? 0) + way * (event.shiftKey ? 1 : 15)));
            this.changed(false);
            return;
          }
          if (shape.kind === "ellipse") {
            if (event.ctrlKey) {
              const grow = (value: number) => clean(Math.max(0.02, value + way * fine));
              shape.rx = grow(shape.rx ?? 0.2);
              shape.ry = grow(shape.ry ?? 0.2);
            } else shape.angle = clean(wrapDegrees((shape.angle ?? 0) + way * (event.shiftKey ? 1 : 15)));
            this.changed(false);
            return;
          }
          if (shape.kind === "ring") {
            if (event.ctrlKey) shape.inner = clean(Math.max(0.01, Math.min((shape.r ?? 0.2) - 0.01, (shape.inner ?? 0.1) + way * 0.05)));
            else {
              shape.r = clean(Math.max(0.02, (shape.r ?? 0.2) + way * fine));
              if ((shape.inner ?? 0) >= shape.r) shape.inner = clean(shape.r - 0.01);
            }
            this.changed(false);
            return;
          }
          if (shape.kind === "arc" || shape.kind === "wedge") {
            shape.r = clean(Math.max(0.02, (shape.r ?? 0.2) + way * fine));
            this.changed(false);
            return;
          }
        }
        // With a mount picked on the hulls page the wheel turns and sizes it; with none, it's the
        // view's, zooming toward the pointer.
        if (this.page !== "hulls" || !this.mount()) {
          if (this.page !== "items") this.zoomAt(event.deltaY > 0 ? 1 / 1.12 : 1.12, sx, sy);
          return;
        }
        const mount = this.mount()!;
        const way = event.deltaY > 0 ? 1 : -1;
        // The same notch + and − take, so the wheel and the keys land on the same sizes; `changed`
        // rounds it to the file's three places and holds it between the two ends.
        if (event.ctrlKey) mount.scale -= way * scaleStep(mount.scale);
        else mount.angle += way * (event.shiftKey ? 1 : 15);
        this.changed(false);
      },
      { passive: false },
    );
    window.addEventListener("keydown", (event) => {
      if (!this.isOpen) return;
      // What's typed in a field is the field's own, Ctrl-Z included.
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.ctrlKey || event.metaKey) {
        if (event.code === "KeyZ") {
          event.preventDefault();
          event.stopPropagation();
          this.step(event.shiftKey ? "redo" : "undo");
          return;
        }
        if (event.code === "KeyY") {
          event.preventDefault();
          event.stopPropagation();
          this.step("redo");
          return;
        }
      }
      if (event.code === "Escape") {
        // Esc selects nothing first, so a mount can be let go of without leaving; then it closes.
        if ((this.selected && this.page === "hulls") || this.shape !== null) this.deselect();
        else this.close();
        return;
      }
      if (event.code === "Digit0" || event.code === "Numpad0") {
        this.fitView();
        return;
      }
      // Delete takes the picked shape off, unless the outline is picked: a hull has to have one.
      if (event.code === "Delete" && this.shape !== null && this.shape !== "edge") {
        event.preventDefault();
        this.removeShape();
        return;
      }
      const mount = this.mount();
      if (!mount || this.page !== "hulls") return;
      const nudge = event.shiftKey ? 0.01 : 0.05;
      const turn = event.shiftKey ? 1 : 15;
      let handled = true;
      switch (event.code) {
        case "ArrowLeft":
          mount.x -= nudge;
          break;
        case "ArrowRight":
          mount.x += nudge;
          break;
        case "ArrowUp":
          mount.y -= nudge;
          break;
        case "ArrowDown":
          mount.y += nudge;
          break;
        case "KeyQ":
          mount.angle -= turn;
          break;
        case "KeyE":
          mount.angle += turn;
          break;
        case "Equal":
        case "NumpadAdd":
          mount.scale += scaleStep(mount.scale);
          break;
        case "Minus":
        case "NumpadSubtract":
          mount.scale -= scaleStep(mount.scale);
          break;
        case "Delete":
          event.preventDefault();
          this.removeMount(mount);
          return;
        case "Tab": {
          const mounts = this.mounts();
          const next = mounts[(mounts.indexOf(mount) + (event.shiftKey ? mounts.length - 1 : 1)) % mounts.length];
          this.select(next.id);
          event.preventDefault();
          return;
        }
        default:
          handled = false;
      }
      if (!handled) return;
      event.preventDefault();
      event.stopPropagation();
      this.changed(false);
    });
  }

  private frame(): void {
    if (!this.isOpen) return;
    this.draw();
    requestAnimationFrame(() => this.frame());
  }

  private draw(): void {
    const { canvas, ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    const width = rect.width;
    const height = rect.height;
    // The ship fills most of the view, with room round it for parts that stick out; the user's own
    // zoom and pan sit on top of that fit. View state, never saved.
    this.zoom = this.fitZoom(width, height) * this.viewZoom;
    this.cx = width / 2 + this.pan.x;
    this.cy = height / 2 + this.pan.y;
    const unit = R * this.zoom;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0a1a2e";
    ctx.fillRect(0, 0, width, height);

    // Blueprint grid: a line every step, stronger every fourth. The step is the level this kind of
    // drawing starts at (a part alone on a twentieth, a hull on a quarter, a frame many radii
    // across on a whole one) halved while the user zooms in, so the snap that follows it stays a
    // step the eye can see.
    const base = this.alone() ? 1 / 20 : this.reach() > 4 ? 1 : 1 / 4;
    this.snapStep = gridStep(base, R * this.zoom);
    // The lines the view needs: as far as its own middle is from the canvas's furthest corner.
    const far = Math.max(this.cx, width - this.cx, this.cy, height - this.cy);
    const lines = Math.ceil(far / (R * this.zoom * this.snapStep)) + 1;
    for (let i = -lines; i <= lines; i++) {
      ctx.strokeStyle = i % 4 === 0 ? "rgba(120,170,230,0.28)" : "rgba(120,170,230,0.1)";
      ctx.lineWidth = 1;
      const [x] = this.toScreen(i * this.snapStep, 0);
      const [, y] = this.toScreen(0, i * this.snapStep);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    // The ship's size for hits and bumps.
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, unit, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (this.page === "items") {
      this.drawItem(ctx, width, height);
      return;
    }

    // The art's clock: shapes blink on the blueprint as they will in the game, unless Still is on.
    setArtTime(this.still ? null : performance.now() / 1000);
    // And what's happening to the ship, from the State row, for the shapes a state drives.
    setArtState(this.previewArtState(this.page === "parts" && this.showOn !== null ? this.showOn : this.model));

    // The parts page with no hull to show: just the selected part, drawn as in game.
    if (this.alone()) {
      const part = partOf(this.part);
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.scale(this.zoom, this.zoom);
      if (isDecal(part.id) || part.kind === "cockpit") drawDecal(ctx, part.id);
      else drawPartArt(ctx, part.id, this.partWear, part.engine !== undefined);
      ctx.restore();
      this.drawShapeHandles();
      ctx.fillStyle = "#7f8ba0";
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillText(`${part.label}${isDecal(part.id) ? ", a decal" : ""}: drawn as in game, facing the nose`, 14, height - 14);
      setArtTime(null);
      setArtState(null);
      return;
    }

    // The hull, with each mount's preview on it, layered and ordered as in game.
    const model = this.page === "parts" && this.showOn !== null ? this.showOn : this.model;
    const mounts = model === this.model ? this.mounts() : HULL_MOUNTS[model];
    const decal = (mount: Mount): PartId | null => this.previewOf(model, mount);
    const byOrder = (a: Mount, b: Mount) => (a.order ?? 0) - (b.order ?? 0);
    // What the user hid, if anything: the blueprint draws the rest.
    const parts = this.shown("parts");
    const decals = this.shown("decals");
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.scale(this.zoom, this.zoom);
    // Below the hull first, so only what sticks out past its edge shows, then the hull and the rest,
    // each layer in draw order, the way the game draws them.
    if (decals) drawDecals(ctx, model, decal, "below");
    if (parts) for (const mount of mounts.filter((each) => (each.order ?? 0) < 0).sort(byOrder)) this.drawPreview(ctx, model, mount);
    // A frame is only its shapes, in its own colours, as the game draws a station; a ship's hull fills its outline.
    if (this.shown("hull")) {
      if (isFrame(model)) drawFrame(ctx, model);
      else drawHull(ctx, model, [120, 150, 190]);
    }
    if (decals) drawDecals(ctx, model, decal, "above");
    // Each bay's box, as in game: the bay the preview shows on its mount, or else the empty well.
    const spots = mounts.filter((each) => each.types.includes("cargo bay"));
    if (spots.length > 0 && this.shown("bay")) {
      const fit: Partial<Record<MountId, Module>> = {};
      for (const spot of spots) {
        const shown = this.previewOf(model, spot);
        if (shown && partOf(shown).kind === "section") fit[spot.id] = { part: shown, wear: 0 };
      }
      for (const box of bayBoxes({ model, fit })) drawBay(ctx, box);
    }
    // The fuel tanks, full: what each preview shows on its mount, in its mount's transparency.
    const tanks: Partial<Record<MountId, Module>> = {};
    if (parts) {
      for (const mount of mounts) {
        if (!mount.types.includes("fuel tank")) continue;
        const shown = this.previewOf(model, mount);
        if (shown && mountTakes(mount, shown)) tanks[mount.id] = { part: shown, wear: 0 };
      }
      drawTanks(ctx, tankBoxes({ model, fit: tanks }, 1));
      for (const mount of mounts.filter((each) => (each.order ?? 0) >= 0).sort(byOrder)) this.drawPreview(ctx, model, mount);
    }
    ctx.restore();

    // What each does, then the handles on top.
    const onParts = this.page === "parts";
    for (const mount of this.shown("effects") ? mounts : []) {
      const [x, y] = this.toScreen(mount.x, mount.y);
      const on = mount.id === this.selected && !onParts;
      const green = on ? "#8fe3a1" : "rgba(143,227,161,0.55)";
      if (mount.role) {
        const { push, turn } = mountThrust(mount);
        const turning = mount.role === "thrusterRotateLeft" || mount.role === "thrusterRotateRight";
        this.arrow(x, y, push.x, push.y, (on ? 60 : 34) * (turning ? Math.min(2, Math.max(0.15, Math.abs(turn))) : 1), green);
      }
      const shown = shownPart(mount);
      const kind = shown ? partOf(shown).kind : null;
      const a = facing(mount);
      if (kind === "gun" || kind === "turret") {
        ctx.strokeStyle = on ? "rgba(255,120,100,0.9)" : "rgba(255,120,100,0.45)";
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * unit * 2.2, y + Math.sin(a) * unit * 2.2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (kind === "tractor") {
        const half = (15 * Math.PI) / 180;
        ctx.fillStyle = on ? "rgba(150,240,220,0.18)" : "rgba(150,240,220,0.08)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, unit * 1.6, a - half, a + half);
        ctx.closePath();
        ctx.fill();
      }
    }
    for (const mount of this.shown("mounts") ? mounts : []) {
      const [x, y] = this.toScreen(mount.x, mount.y);
      const on = mount.id === this.selected && !onParts;
      const hover = mount.id === this.hover;
      const lit = onParts && mountTakes(mount, this.part);
      ctx.strokeStyle = lit ? "#8fe3a1" : on ? "#ffd479" : hover ? "#ffffff" : "rgba(220,230,250,0.6)";
      ctx.lineWidth = on || lit ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(x, y, on || lit ? 8 : 6, 0, Math.PI * 2);
      ctx.stroke();
      if (on || hover || lit) {
        ctx.fillStyle = lit ? "#8fe3a1" : on ? "#ffd479" : "#dfe7f3";
        ctx.font = "12px system-ui, sans-serif";
        ctx.fillText(mount.name, x + 10, y - 10);
      }
    }
    // The selected mount's turning knob.
    const selected = this.mount();
    if (selected && !onParts && this.shown("mounts")) {
      const [sx, sy] = this.toScreen(selected.x, selected.y);
      const [kx, ky] = this.knob(selected);
      ctx.strokeStyle = "rgba(255,212,121,0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(kx, ky);
      ctx.stroke();
      ctx.fillStyle = "#ffd479";
      ctx.beginPath();
      ctx.arc(kx, ky, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // The shape being drawn: its points, and the middles of its segments, on top of everything.
    this.drawShapeHandles();

    ctx.fillStyle = "#7f8ba0";
    ctx.font = "12px system-ui, sans-serif";
    const square = this.alone() ? "a twentieth" : "a quarter";
    ctx.fillText(`${hullName(model)}: nose to the right, one square ${square} of the ship's radius`, 14, height - 14);
    setArtTime(null);
    setArtState(null);
  }

  /**
   * The part a mount's preview overlays: the one picked below "Bare hull comes with", or,
   * until one is, the part the bare hull comes with. A decal mount starts on the first decal
   * that fits it. "none" shows nothing.
   */
  private previewOf(model: ShipModel, mount: Mount): PartId | null {
    const chosen = this.preview[`${model}:${mount.id}`];
    if (chosen === "none") return null;
    if (chosen) return mountTakes(mount, chosen) ? chosen : null;
    if (mount.decal) return decalChoices(mount)[0] ?? null;
    return mount.default && mountTakes(mount, mount.default) ? mount.default : null;
  }

  /** One mount's preview part, drawn on the blueprint as it shows in game, transparency and all. */
  private drawPreview(ctx: CanvasRenderingContext2D, model: ShipModel, mount: Mount): void {
    // A decal mount's preview is its decal, drawn with the hull's own decals; a cargo bay's is
    // its box, drawn with the bay. In game neither shows as a part of its own.
    if (mount.decal) return;
    const id = this.previewOf(model, mount);
    if (!id) return;
    const part = partOf(id);
    if (part.kind === "section" || part.kind === "tank") return;
    if (part.kind === "turret") {
      // A turret is a circle with its gun on it: here the gun follows the pointer, so it turns.
      const [sx, sy] = this.toScreen(mount.x, mount.y);
      const aim = this.at ? Math.atan2(this.at[1] - sy, this.at[0] - sx) : facing(mount);
      const gun = defaultInsideOf(mount)?.part ?? fitted().find((each) => each.kind === "gun")?.id;
      drawTurret(ctx, {
        x: mount.x * R,
        y: mount.y * R,
        angle: aim,
        scale: mount.scale,
        alpha: mount.alpha,
        part: id,
        gun: gun ? { part: gun, wear: 0 } : null,
        gunMount: turretGunId(mount.id),
      });
      return;
    }
    ctx.save();
    ctx.translate(mount.x * R, mount.y * R);
    ctx.rotate(facing(mount));
    ctx.scale(mount.scale, mount.scale);
    if ((mount.alpha ?? 1) < 1) ctx.globalAlpha = mount.alpha!;
    // Its lights read its own mount, as in game: its thruster's firing, its gun's shots.
    const was = setArtMount({ id: mount.id, role: mount.role, gun: part.kind === "gun" });
    // On the parts page the selected part shows at the wear slider's wear.
    drawPartArt(ctx, id, this.page === "parts" && id === this.part ? this.partWear : 0, part.engine !== undefined);
    setArtMount(was);
    ctx.restore();
  }

  private arrow(x: number, y: number, dx: number, dy: number, length: number, color: string): void {
    const { ctx } = this;
    const ex = x + dx * length;
    const ey = y + dy * length;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const a = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(a) * 6, ey + Math.sin(a) * 6);
    ctx.lineTo(ex + Math.cos(a + 2.4) * 7, ey + Math.sin(a + 2.4) * 7);
    ctx.lineTo(ex + Math.cos(a - 2.4) * 7, ey + Math.sin(a - 2.4) * 7);
    ctx.closePath();
    ctx.fill();
  }
}
