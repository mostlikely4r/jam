import { ShipDemo } from "./demo";
import type { Reel } from "./reel/reel";
import { Chart } from "./chart";
import type { Bot } from "./bot/bot";
import type { WatchPage } from "./bot/watchPage";
import { HullDesigner } from "./designer/hulls";
import { FaceGallery } from "./designer/faces";
import { FlowPage } from "./designer/flow";
import { MindsPage } from "./designer/minds";
import { Designer } from "./designer/designer";
import { applyTo, shipMarks, useLayout, type GameLink } from "./designer/link";
import { shippedWorld } from "./designer/shipped";
import { layoutKey, loadGame, loadStart, saveGame, saveInfo, useSaveLayout, type SaveSlot, type StartFile } from "./save";
import { CLOUD_EFFECT_KINDS, parseWorld, stringifyWorld, type World } from "./designer/world";
import { Audio } from "./audio";
import { LookFade } from "./look";
import { FLAVOURS, SKIES, type Flavour } from "./skies";
import { MUSIC_TIMING, type MusicMode, MusicPlayer, MusicScheduler, musicSettingsFrom, nowPlayingText, usableTracks } from "./music";
import musicList from "./music.json";
import { Radio, type Beat } from "./radio";
import { frameGrowth } from "./stationSize";
import { type Base, type Deposit, DEPOSIT_REACH, IN_DEBT, PLAIN_ORE, type HullPlan, SHIP_RADIUS, type Ship, Sim, STATION_HALF, TICK, targetSpot, type Targetable } from "./sim";
import { blocksToGo, isBuilt } from "./construction";
import { type DragStart, ORDER_RING, Renderer } from "./render";
import { newsLines } from "./newsBoard";
import { type BlueprintId, isGear, isProgram, isProject, PARTS, partOf, type Part, type PartIcon, type PartId, type SubtypeId } from "./parts";
import { droneIds, fullCharges, hullBlueprintId, ITEMS, itemDef, itemsOf } from "./items";
import { PACKAGES, PROGRAM_PARTS } from "./programs";
import { MINDS } from "./minds";
import { canLoad, devNoLimit, hasSubtype, hullMax, setDevNoLimit, shortOf, hullName, mountsHolding, newFitting, newGameHulls, owns, shipModels, tankMounts, } from "./fitting";
import { drawVectorShip, hullPictureSpan } from "./shipArt";
import { LAST_STAGE, STATION_STAGES } from "./stationStages";
import { type ShipModel } from "./parts";
import { blueprintIcon, iconEl } from "./icons";
import { canSupplyLine, partCategory, shopCellState, SHOP_CATEGORIES, type ShopBadge } from "./shop";
import { chartOffers, type ChartOffer } from "./charts";
import { setTip } from "./tooltip";
import { shown } from "./shown";
import { Inventory } from "./inventory";
import { costText, ProgramScreen, shortText } from "./programScreen";
import { dragging, makeDraggable, rotateDrag } from "./drag";
import { applyTuning, changedTuning, DEFAULTS, GROUPS, type Tuning } from "./tuning";
import { DEPOSIT, PIRATES, SHIP } from "./pricing";

const STORAGE_KEY = "jam-tweaks";
/** Where tweaks used to be kept, every value at once. */
const OLD_TUNING_KEY = "flight-test-tuning";
const MAX_FRAME_SECONDS = 0.1;
/** Beyond this, other ships' work can't be heard. */
const HEARING_DISTANCE = 1500;

/** Panel sections the player has opened. Every section starts closed. */
const OPEN_KEY = "space-game-panel-open";
const opened = new Set<string>(loadOpened());

function loadOpened(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveOpened(): void {
  localStorage.setItem(OPEN_KEY, JSON.stringify([...opened]));
}

/**
 * The tweaks kept in this browser: only what was changed from the defaults. The old store kept
 * every value, so a default changed later never arrived; it's dropped once, unread.
 */
function loadTuning(): Tuning {
  try {
    localStorage.removeItem(OLD_TUNING_KEY);
    return applyTuning({ ...DEFAULTS }, JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"));
  } catch {
    return { ...DEFAULTS };
  }
}

const tuning = loadTuning();
let seed = 1;
const sim = new Sim(seed, tuning);
const canvas = document.getElementById("view") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;
const panel = document.getElementById("panel") as HTMLDivElement;
const shop = document.getElementById("shop") as HTMLDivElement;
// Something dragged from the ship or locker onto the shop is sold.
shop.dataset.drop = "shop";
const inventoryBox = document.getElementById("inventory") as HTMLDivElement;
const programsBox = document.getElementById("programs") as HTMLDivElement;
const dockHint = document.getElementById("dockhint") as HTMLDivElement;
const dockPad = document.getElementById("dockpad") as HTMLDivElement;
/** Whether the dock shop is open: B opens and closes it while docked, and leaving the dock closes it. */
let shopOpen = false;
const renderer = new Renderer(canvas);
/** The first trip beyond home, from the plain look to the new one (`docs/first-colour-plan.md`, slice 3). */
const fade = new LookFade();
const audio = new Audio();
const nowPlaying = document.getElementById("nowplaying") as HTMLDivElement;
let nowPlayingTimer: ReturnType<typeof setTimeout> | null = null;
/** Music under the work (docs/music-plan.md): the line that names a track doubles as its credit. */
const musicTracks = usableTracks(musicList);
const music = new MusicPlayer(new MusicScheduler(musicTracks), 0.6, (track) => {
  nowPlaying.textContent = nowPlayingText(track);
  nowPlaying.classList.add("shown");
  if (nowPlayingTimer) clearTimeout(nowPlayingTimer);
  nowPlayingTimer = setTimeout(() => nowPlaying.classList.remove("shown"), 6000);
});
/** Real seconds since the player's ship last did something: moved, thrusted, shot, took ore, flew a course. */
let idleSeconds = Infinity;
let oreBefore = 0;
/** `?dev` on the address shows the tuning panel, the status lines and every pointer. */
const dev = new URLSearchParams(location.search).has("dev");
/**
 * `?dev&layout=<name>`: a new game in `src/designer/layouts/<name>.json` instead of the shipped
 * world, with saves of its own (`docs/ai-system-plan.md`, step 1). Only in dev.
 */
const layoutName = dev ? new URLSearchParams(location.search).get("layout")?.trim() || null : null;
/** What became of the layout asked for, shown on the start menu and in the dev status lines. */
let layoutNote: string | null = null;
renderer.dev = dev;
hud.hidden = !dev;
// Minds keep a log only in dev, for the Mind log.
MINDS.logging = dev;
/**
 * Dev only: the Mind log (`docs/ai-designer-plan.md`), the main target's role, running job and
 * last lines, turned on from the dev panel's Traffic group.
 */
let mindLogOn = false;
const mindLog = document.createElement("pre");
mindLog.id = "mindlog";
mindLog.hidden = true;
Object.assign(mindLog.style, {
  position: "fixed",
  left: "12px",
  bottom: "12px",
  margin: "0",
  padding: "8px 10px",
  maxWidth: "46ch",
  whiteSpace: "pre-wrap",
  background: "rgba(5, 7, 13, 0.85)",
  border: "1px solid #33405a",
  color: "#cfd8e6",
  font: "12px/1.4 ui-monospace, Consolas, monospace",
  pointerEvents: "none",
  zIndex: "20",
});
document.body.append(mindLog);

/** The Mind log's text for the main target, or what to do to get one. */
function mindLogText(): string {
  const pilot = sim.devTargetPilot();
  if (!pilot) return "MIND LOG\nTarget a traffic ship or wingman (left click).";
  const { job, log } = pilot.mind;
  return [
    `MIND LOG  ${pilot.role}  ${pilot.task}`,
    job ? `job: ${job.action} (${job.relevance}) [${job.reason}]` : "job: none",
    ...log,
  ].join("\n");
}
/** Dev only: what the bot is doing and why, while it plays, and why it stopped until the next key (`docs/player-bot-plan.md`, step 5). */
const botPanel = mindLog.cloneNode() as HTMLPreElement;
botPanel.id = "botpanel";
Object.assign(botPanel.style, { left: "auto", right: "12px" });
document.body.append(botPanel);
/** What the panel keeps saying once the bot has handed the ship back. */
let botSaid: string | null = null;
/** Whether J's bot buys its way along the hull's journey first: off, so the dice pick its upgrades. */
let botJourney = false;
const pauseBox = document.querySelector("#pause .box") as HTMLDivElement;
/** The game's side of the layout: the designer writes through this, and so does the shipped world. */
const gameLink: GameLink = {
  clock: () => sim.now,
  where: () => ({ ship: { x: sim.ship.x, y: sim.ship.y }, field: { x: sim.field.x, y: sim.field.y } }),
  ships: () => shipMarks(sim),
  apply: (layout) => applyTo(sim, layout),
};
/** Dev only: the hull designer, for moving, turning and sizing each hull's mounts. */
const hullDesigner = dev
  ? new HullDesigner(
      () => {
        keys.clear();
        if (paused) setPaused(true);
      },
      () => sim.tidyMounts(),
    )
  : null;

function openHulls(): void {
  if (!hullDesigner) return;
  keys.clear();
  pauseOverlay.hidden = true;
  hullDesigner.open();
}
/** Dev only: every face at every mood, for tuning the shapes in `src/voices.json` by looking. */
const faceGallery = dev
  ? new FaceGallery(() => {
      keys.clear();
      // Opened from the pause menu: go back to it.
      if (paused) setPaused(true);
    })
  : null;

/** Dev only: the Minds page, traffic's rules composed from the vocabulary in code (`docs/ai-designer-plan.md`). */
const mindsPage = dev
  ? new MindsPage(() => {
      keys.clear();
      // Opened from the pause menu: go back to it.
      if (paused) setPaused(true);
    })
  : null;

function openMinds(): void {
  if (!mindsPage) return;
  keys.clear();
  pauseOverlay.hidden = true;
  mindsPage.open();
}

/** Dev only: the Flow page, goods and money on the move (`docs/flow-view-plan.md`). The world runs on behind it. */
const flowPage = dev
  ? new FlowPage(sim, {
      closed: () => keys.clear(),
      time: () => (pausedNow() ? "Paused" : `Time ×${timeScale}`),
      faster: () => {
        if (pausedNow()) setPaused(false);
        else nextTimeScale();
      },
    })
  : null;

/** Dev: time at ×1, ×10, ×30, round again. The panel's button says which. */
function nextTimeScale(): void {
  timeScale = timeScale === 1 ? 10 : timeScale === 10 ? 30 : 1;
  showTimeScale();
}
let showTimeScale = (): void => {};

function openFaces(): void {
  if (!faceGallery) return;
  keys.clear();
  pauseOverlay.hidden = true;
  faceGallery.open();
}
/** Dev only: the system designer, a separate view for laying out stars, planets and places. */
const designer = dev
  ? new Designer(() => {
      keys.clear();
      // Opened from the pause menu: go back to it.
      if (paused) setPaused(true);
    }, gameLink)
  : null;

/** Puts the layout into the game: the designer's in dev, the shipped one otherwise. */
function layOut(): void {
  if (designer) designer.linkToGame();
  else useLayout(shippedWorld(), gameLink);
}

function openDesigner(): void {
  if (!designer) return;
  keys.clear();
  pauseOverlay.hidden = true;
  designer.open();
}

/**
 * Dev only: the player bot at the controls, on any save, and along the hull's journey where that's
 * switched on. The same bot `npm run bot` runs headless, so what it does here is what a run reports.
 * Press again for the ship.
 */
let botPlay: Bot | null = null;
/** The seed of its dice: a new one each time, shown in its log. */
let botSeed = 0;

/** What the bot did and what its purchases came to, in the console once it stops (`docs/player-bot-plan.md`, step 8). */
function botReport(bot: Bot): void {
  console.log(bot.log.text({ title: "Bot report", track: sim.ship.model, seed: botSeed, hours: 0, world: "this game" }, false));
}

async function toggleBot(): Promise<void> {
  botSaid = null;
  if (botPlay) {
    botPlay.release(sim);
    botReport(botPlay);
    botPlay = null;
    console.log("bot: hands off, the ship is yours");
    return;
  }
  // Loaded only when it's asked for, so the bot and its log never reach the shipped game.
  const [{ Bot }, { BotLog }, { planFor }] = await Promise.all([
    import("./bot/bot"),
    import("./bot/log"),
    import("./bot/plan"),
  ]);
  const plan = botJourney ? planFor(sim.ship.model) : null;
  // Every input and every snag goes to the console as it happens: that's the log to read.
  botSeed = Math.floor(Math.random() * 1_000_000);
  botPlay = new Bot({ plan, log: new BotLog((line) => console.log(line)), live: true, dice: botSeed });
  console.log(`bot: playing the ${sim.ship.model}, ${plan?.name ?? "no journey"}`);
  keys.clear();
}
/**
 * Dev only: the demo reel (`docs/demo-reel-plan.md`), open play items as live scenes with Pass and
 * Comment. Loaded when first opened, from the dev panel or with `?dev&reel`, so it never reaches the
 * shipped game. The game holds still behind it.
 */
let reel: Reel | null = null;

async function openReel(record: string | null = null): Promise<void> {
  if (!dev) return;
  if (!reel) {
    const { Reel } = await import("./reel/reel");
    reel ??= new Reel(() => keys.clear());
  }
  keys.clear();
  reel.open();
  if (record !== null) void reel.record(record);
}
/**
 * Dev only: watch mode (`docs/watch-mode-plan.md`), a new game of its own with the bot at the controls and
 * a camera that goes round the ships in it. Loaded when first opened, from the dev panel or with
 * `?dev&watch`. The start menu waits under it, so no game of the user's is running, and none is saved.
 */
let watch: WatchPage | null = null;

/** `seed`: watch that seed again, as a finding's note says to. */
async function openWatch(seed: string | null = null): Promise<void> {
  if (!dev || !designer || watch?.isOpen) return;
  if (!watch) {
    const { WatchPage } = await import("./bot/watchPage");
    watch ??= new WatchPage({ layout: () => designer.layoutText(), start: START, tuning, onClose: () => keys.clear() });
  }
  keys.clear();
  // Whatever's going now is kept as the one to continue, as New game does.
  autosave();
  showStart();
  watch.open(seed && /^\d+$/.test(seed) ? Number(seed) : null);
}
/** The system chart, for whoever has the starmap part. It lives over the game, which keeps running. */
const chart = new Chart(sim, dev);const startOverlay = document.getElementById("start") as HTMLDivElement;
const startBox = document.querySelector("#start .box") as HTMLDivElement;
/** The live demos behind the start menu's ship cards, while it's open. */
let demos: ShipDemo[] = [];

/** What the start menu says about each of the game's own hulls. One it has no line for gets a plain one. */
const SHIP_PITCHES: Record<string, string> = {
  racer: "Quick and twitchy. Hands on the keys, shoot rocks on the move.",
  floater: "Slow and steady, flown with the mouse. Click where to go and let it drift there.",
};

/** The ships the start menu offers, read when it opens: the hulls the ship file marks `newGame`. */
function ships(): { model: ShipModel; name: string; pitch: string }[] {
  return newGameHulls().map((model) => ({ model, name: hullName(model), pitch: SHIP_PITCHES[model] ?? "A hull of your own drawing, with whatever it comes with." }));
}

/** Whether a game is going, rather than waiting on the start menu. Only then is it saved. */
let inGame = false;
/** Seconds until the next automatic save. */
const AUTOSAVE_SECONDS = 30;
let autosaveTimer = AUTOSAVE_SECONDS;

function autosave(): void {
  if (inGame) saveGame(sim, "auto");
}

/** "5 minutes ago", or the date for anything older than a day. */
function ago(savedAt: number): string {
  const minutes = Math.round((Date.now() - savedAt) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return new Date(savedAt).toLocaleDateString();
}

/** Picks up a saved game and goes straight into it. */
function resumeFrom(slot: SaveSlot): boolean {
  if (!loadGame(sim, slot)) return false;
  // A save keeps its own tuning, but the places are laid out as the world is now.
  layOut();
  fade.reset(sim);
  keys.clear();
  buildPanel();
  demos = [];
  startOverlay.hidden = true;
  pauseOverlay.hidden = true;
  paused = false;
  inGame = true;
  autosaveTimer = AUTOSAVE_SECONDS;
  return true;
}

/** Continue and Load lines for the start menu, for whatever saves there are. */
function saveButtons(): HTMLElement[] {
  const lines: HTMLElement[] = [];
  const slots: [SaveSlot, string][] = [
    ["auto", "Continue"],
    ["manual", "Load your saved game"],
  ];
  for (const [slot, label] of slots) {
    const info = saveInfo(slot);
    if (!info) continue;
    const button = document.createElement("button");
    button.className = "resume";
    if (info.fits) {
      button.textContent = `${label} (saved ${ago(info.savedAt)})`;
      button.addEventListener("click", () => resumeFrom(slot));
    } else {
      button.textContent = `${label}: saved by an older version of JAM, so it can't be loaded`;
      button.disabled = true;
    }
    lines.push(button);
  }
  return lines;
}

/** The start menu: pick a ship to begin, or carry on a saved game. The game waits behind it. */
function showStart(): void {
  inGame = false;
  paused = true;
  pauseOverlay.hidden = true;
  startOverlay.hidden = false;
  const title = document.createElement("h1");
  title.textContent = "JAM";
  const sub = document.createElement("p");
  sub.className = "sub";
  sub.textContent = "Just another asteroid miner. Pick your ship.";
  const cards = document.createElement("div");
  cards.className = "cards";
  demos = [];
  for (const ship of ships()) {
    const card = document.createElement("div");
    card.className = "card";
    const view = document.createElement("canvas");
    const name = document.createElement("h2");
    name.textContent = ship.name;
    const pitch = document.createElement("p");
    pitch.textContent = ship.pitch;
    const fly = document.createElement("button");
    fly.textContent = `Fly the ${ship.name}`;
    card.append(view, name, pitch, fly);
    card.addEventListener("click", () => chooseShip(ship.model));
    cards.append(card);
    demos.push(new ShipDemo(view, ship.model));
  }
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "Esc or P pauses, with the controls under Help.";
  // A phone or tablet with no mouse can start a game, then not fly it. Better to say so first.
  const touchOnly = !matchMedia("(any-pointer: fine)").matches;
  const notice = document.createElement("p");
  notice.className = "notice";
  notice.textContent = "JAM needs a keyboard and mouse. Come back on a computer.";
  const layoutLine = document.createElement("p");
  layoutLine.className = "notice";
  layoutLine.textContent = layoutNote ?? "";
  startBox.replaceChildren(title, sub, ...(touchOnly ? [notice] : []), ...(layoutNote ? [layoutLine] : []), ...saveButtons(), cards, hint);
}

function chooseShip(model: ShipModel): void {
  tuning.floaterStart = model === "floater";
  // Any hull the file gives the new game can be flown, the floater's or not.
  tuning.startHull = model;
  saveTuning();
  restart();
  demos = [];
  startOverlay.hidden = true;
  paused = false;
  inGame = true;
  autosaveTimer = AUTOSAVE_SECONDS;
}
const pauseOverlay = document.getElementById("pause") as HTMLDivElement;

/** The player's own settings, kept apart from the tuning. */
interface Settings {
  volume: number;
  muted: boolean;
  musicMode: MusicMode;
  musicVolume: number;
}
const SETTINGS_KEY = "jam-settings";
const settings = loadSettings();
audio.volume = settings.volume;
audio.muted = settings.muted;
music.mode = settings.musicMode;
music.setLevel(settings.musicVolume);

function loadSettings(): Settings {
  try {
    return readSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}"));
  } catch {
    return readSettings({});
  }
}

/** Settings as saved, with defaults for anything an older save lacks or got wrong. */
function readSettings(saved: Record<string, unknown>): Settings {
  return {
    volume: typeof saved.volume === "number" ? saved.volume : 0.5,
    muted: saved.muted === true,
    ...musicSettingsFrom(saved),
  };
}

function saveSettings(): void {
  settings.volume = audio.volume;
  settings.muted = audio.muted;
  settings.musicMode = music.mode;
  settings.musicVolume = music.level;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

const keys = new Set<string>();
let paused = false;
let timeScale = 1;
/** The menu is up, or the designer covers the game. */
const pausedNow = () => paused || (designer?.isOpen ?? false) || (hullDesigner?.isOpen ?? false) || (faceGallery?.isOpen ?? false) || (reel?.isOpen ?? false) || (watch?.isOpen ?? false);

/**
 * The world new games start in, already running for a while (npm run warm makes it). Only
 * used while the layout is the one it was made in; otherwise a game starts from scratch.
 */
const START: StartFile | null = Object.values(import.meta.glob<StartFile>("./start.json", { eager: true, import: "default" }))[0] ?? null;

function restart(): void {
  seed++;
  sim.reset(seed);
  const layout = layoutKey(designer ? designer.layoutText() : stringifyWorld(shippedWorld()));
  if (loadStart(sim, START, layout)) {
    // The places as they are at the start's clock, then a new ship for the player.
    layOut();
    sim.startPlayer();
  }
  buildPanel();
  fade.reset(sim);
}

/**
 * The keys and mouse, in groups, for the help page. A line only shows once it's of use:
 * its part is fitted, or its place has been found. JAM is meant to be discovered.
 */
type HelpLine = [key: string, what: string, shown?: () => boolean];
const has = (id: Part["id"]) => () => sim.ship.parts.has(id);
/** Either level of the autopilot. */
const autopilot = () => sim.autopilotOf(sim.ship) !== null;
/** A help line that shows only while the ship has a working module of a sub-type. */
const hasKind = (subtype: SubtypeId) => () => hasSubtype(sim.ship, subtype);
const found = (place: string) => () => sim.discovered.has(place);
const HELP: [string, HelpLine[]][] = [
  [
    "Flying",
    [
      ["W", "Thrust"],
      ["S", "Thrust backward", hasKind("reverse")],
      ["A / D", "Strafe left and right", hasKind("strafe")],
      ["Q / E or arrows", "Rotate"],
      ["Shift + a flight key", "Ramp that thruster up gently, and back down when you let go"],
      ["X", "Retro on or off: holds you still against what you're near", has("retro")],
      ["Space", "Fire"],
      ["Mouse wheel", "Zoom"],
    ],
  ],
  [
    "Mouse orders",
    [
      ["Right click", "Shift there, keeping your motion", has("clickMove")],
      ["Double right click", "Move there and stop", has("clickMove")],
      ["Right drag", "Move there and keep drifting the way you drew", has("clickMove")],
      ["Right drag from your ship", "Hold a facing", has("clickTurn")],
      ["Right drag from the destination", "Nudge its drift", has("clickMove")],
      ["Right click your ship", "Stop, or cancel an order", has("clickMove")],
      ["Flight keys", "Take over for a moment; the order carries on after", has("clickMove")],
    ],
  ],
  [
    "Trading",
    [
      ["In the dock: click a part", "Buy it and fit it, or sell it; click a program you own to load or unload it", found("dock")],
      ["I", "Your ship: what's fitted and what's in the bay", found("used:inventory")],
      ["K", "Your programs: load them in a dock, change how they work anywhere", found("used:programs")],
      ["L", "Your locker at the base you're docked at", found("used:locker")],
      ["At a deposit: 1 / 2", "Drop your ore / load ore to haul", found("deposit")],
      ["Where someone's selling ore: 1", "Buy a load", found("seller")],
    ],
  ],
  [
    "The clamp",
    [
      ["G", "Grab the nearest rock in reach that isn't drifting too fast, or let go of the one held", hasKind("clamp")],
      ["Let go near a station", "Its catch pulls the rock to the refinery pad beside it, and pays as it works", hasKind("clamp")],
      ["Right click a station", "With a rock in the clamp and Tow control loaded, it flies the pair to the refinery pad and hands it over", has("towControl")],
    ],
  ],
  [
    "Chart",
    [
      ["C", "The chart: what you've found so far", has("starmap")],
      ["C: wheel / drag", "Zoom / pan the chart", has("starmap")],
      ["C: right click", "Menu: move there, or point home or the destination at what you picked", has("starmap")],
      ["C: right click space", "Point the destination at that spot", has("starmap")],
      ["C: pick a place, Enter", "Autopilot flies the course", autopilot],
      ["Flight keys", "Take over from the autopilot; it resumes when you let go", autopilot],
    ],
  ],
  [
    "Game",
    [
      ["Esc or P", "Pause, and this menu"],
      ["M", "Mute"],
    ],
  ],
];

let confirmingNewGame = false;

/** Pauses with the menu open, or resumes with it closed. */
function setPaused(on: boolean): void {
  paused = on;
  pauseOverlay.hidden = !on;
  if (on) showPage("main");
}

function menuButton(text: string, onClick: () => void, className = ""): HTMLButtonElement {
  const button = document.createElement("button");
  button.textContent = text;
  button.className = className;
  button.addEventListener("click", onClick);
  return button;
}

function heading(text: string, level: "h1" | "h2" = "h2"): HTMLElement {
  const element = document.createElement(level);
  element.textContent = text;
  return element;
}

function showPage(page: "main" | "help" | "settings" | "credits"): void {
  const title = heading("JAM", "h1");
  const sub = document.createElement("p");
  sub.className = "sub";
  sub.textContent = "Just another asteroid miner";
  const back = menuButton("Back", () => showPage("main"), "back");
  if (page === "main") {
    confirmingNewGame = false;
    const newGame = menuButton("New game", () => {
      if (!confirmingNewGame) {
        confirmingNewGame = true;
        newGame.textContent = "New game - your ship and money are lost. Click again to start over";
        return;
      }
      // Whatever's going now is kept as the one to continue.
      autosave();
      showStart();
    }, "danger");
    const save = menuButton("Save game", () => {
      save.textContent = saveGame(sim, "manual") ? "Saved" : "Couldn't save: the browser's storage is full or switched off";
    });
    const manual = saveInfo("manual");
    let confirmingLoad = false;
    const load = menuButton(manual ? `Load saved game (saved ${ago(manual.savedAt)})` : "Load saved game: nothing saved yet", () => {
      if (!manual?.fits) return;
      if (!confirmingLoad) {
        confirmingLoad = true;
        load.textContent = "Load saved game - what you have now is lost. Click again to load";
        return;
      }
      if (!resumeFrom("manual")) load.textContent = "Couldn't load that save";
    });
    load.disabled = !manual?.fits;
    pauseBox.replaceChildren(
      title,
      sub,
      menuButton("Resume", () => setPaused(false)),
      menuButton("Help", () => showPage("help")),
      menuButton("Settings", () => showPage("settings")),
      menuButton("Credits", () => showPage("credits")),
      save,
      load,
      newGame,
    );
    if (designer?.draftNote) {
      const note = document.createElement("p");
      note.textContent = designer.draftNote;
      pauseBox.append(note);
    }
    if (designer) pauseBox.append(menuButton("System designer (dev, O)", openDesigner));
    if (hullDesigner) pauseBox.append(menuButton("Hull designer (dev, H)", openHulls));
    if (faceGallery) pauseBox.append(menuButton("Face gallery (dev, F)", openFaces));
    if (mindsPage) pauseBox.append(menuButton("Minds (dev)", openMinds));
    if (dev) {
      // `G` is the clamp's now, so the bot takes the next free key and says so here.
      pauseBox.append(
        menuButton(botPlay ? "Autopilot bot: playing (dev, J) - click for the ship" : "Autopilot bot (dev, J)", () => {
          // It only flies while the game runs.
          setPaused(false);
          void toggleBot();
        }),
      );
    }
    return;
  }
  if (page === "credits") {
    pauseBox.replaceChildren(title, sub, heading("Credits"), ...creditLines(), back);
    return;
  }
  if (page === "help") {
    const intro = document.createElement("p");
    intro.textContent =
      "Shoot rocks to break off ore, fly through it to pick it up, and sell it in the station's dock. Spend what you earn on parts.";
    const parts: HTMLElement[] = [title, sub, intro];
    for (const [group, lines] of HELP) {
      const shown = lines.filter(([, , show]) => !show || show());
      if (shown.length === 0) continue;
      parts.push(heading(group));
      const table = document.createElement("table");
      for (const [key, what] of shown) {
        const row = table.insertRow();
        row.insertCell().textContent = key;
        row.insertCell().textContent = what;
      }
      parts.push(table);
    }
    pauseBox.replaceChildren(...parts, back);
    return;
  }
  const volume = document.createElement("input");
  volume.type = "range";
  volume.min = "0";
  volume.max = "100";
  volume.value = String(Math.round(audio.volume * 100));
  volume.addEventListener("input", () => {
    audio.setVolume(Number(volume.value) / 100);
    saveSettings();
  });
  const volumeLabel = document.createElement("label");
  volumeLabel.textContent = "Volume";
  const mute = document.createElement("label");
  const muteBox = document.createElement("input");
  muteBox.type = "checkbox";
  muteBox.checked = audio.muted;
  muteBox.addEventListener("change", () => {
    if (muteBox.checked !== audio.muted) audio.toggleMute();
    saveSettings();
  });
  mute.append(muteBox, " Mute (M)");
  pauseBox.replaceChildren(title, sub, heading("Settings"), volumeLabel, volume, mute, ...musicSettings(), back);
}

/** Music: how often it plays, how loud under the main volume, and Skip while a track plays. */
function musicSettings(): HTMLElement[] {
  const modes: [MusicMode, string][] = [
    ["off", "Off"],
    ["occasional", "Occasional"],
    ["always", "Always"],
  ];
  const choice = document.createElement("div");
  choice.className = "choice";
  for (const [mode, label] of modes) {
    choice.append(
      menuButton(label, () => {
        music.mode = mode;
        saveSettings();
        showPage("settings");
      }, music.mode === mode ? "on" : ""),
    );
  }
  const level = document.createElement("input");
  level.type = "range";
  level.min = "0";
  level.max = "100";
  level.value = String(Math.round(music.level * 100));
  level.addEventListener("input", () => {
    music.setLevel(Number(level.value) / 100);
    saveSettings();
  });
  const levelLabel = document.createElement("label");
  levelLabel.textContent = "Music volume";
  const parts: HTMLElement[] = [heading("Music"), choice, levelLabel, level];
  const playing = music.playing;
  if (playing) {
    parts.push(
      menuButton(`Skip ${playing.title}`, () => {
        music.skip();
        showPage("settings");
      }),
    );
  }
  if (musicTracks.length === 0) {
    const none = document.createElement("p");
    none.textContent = "No tracks yet.";
    parts.push(none);
  }
  return parts;
}

/** Each track's credit, from the track list: the attribution its source asks for, or the plain facts. */
function creditLines(): HTMLElement[] {
  if (musicTracks.length === 0) {
    const none = document.createElement("p");
    none.textContent = "No music yet.";
    return [heading("Music"), none];
  }
  const lines: HTMLElement[] = [heading("Music")];
  for (const track of musicTracks) {
    const line = document.createElement("p");
    line.className = "credit";
    const text = track.attribution ?? `"${track.title}" ${track.artist}, ${track.licence}`;
    line.textContent = text;
    if (/^https?:\/\//.test(track.source)) {
      const link = document.createElement("a");
      link.href = track.source;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = track.source;
      line.append(document.createElement("br"), link);
    }
    lines.push(line);
  }
  return lines;
}

/** Buys a part, or sells it back if it's fitted. A program the pilot owns is loaded or unloaded instead. */
function tradePart(part: Part): void {
  const { ship } = sim;
  if (isProgram(part.id) && ship.software.has(part.id)) sim.setProgram(ship, part.id, !ship.programs.includes(part.id));
  else if (sellsHere(part)) sim.sellPart(ship, part.id);
  else if (sim.unlocked(part.id)) sim.buyPart(ship, part.id);
  else sim.fundBlueprint(sim.ship, part.id);
  if (!panel.hidden) buildPanel();
}

function tradeDrone(): void {
  if (sim.unlocked("drone")) sim.buyDrone(sim.ship);
  else sim.fundBlueprint(sim.ship, "drone");
}

/** The ship and locker screens, made for whatever world is loaded now. */
let inventoryScreen: Inventory | null = null;
function inventory(): Inventory {
  if (!inventoryScreen || inventoryScreen.sim !== sim) {
    inventoryScreen = new Inventory(inventoryBox, sim);
    }
  return inventoryScreen;
}

/** The program screen (K), made for whatever world is loaded now. */
let programScreen: ProgramScreen | null = null;
function programs(): ProgramScreen {
  if (!programScreen || programScreen.sim !== sim) programScreen = new ProgramScreen(programsBox, sim);
  return programScreen;
}

/**
 * One line of the shop. The style names its color, and without one the line is greyed out.
 * In the dock shop a line is a cell: `label` is the tooltip's name line, `text` its detail
 * lines and `icon` what the cell draws. The deposit, pirate and pod panels still show the
 * text on a button, as they always have.
 */
interface ShopLine {
  tag: string;
  style?: "buy" | "sell" | "unlock" | "partial" | "pending" | "poor";
  /** The tooltip's body lines, newlines and all; on the text buttons, the whole line. */
  text: string;
  /** The tooltip's name line, and the drag label: the item's name. */
  label?: string;
  /** What the dock shop's cell draws. */
  icon?: PartIcon;
  /** What the cell draws instead of an icon: a hull's own drawing. */
  art?: () => HTMLElement;
  enabled: boolean;
}

/** An item the station can't sell yet: paid and on its way, or still to pay for. */
function lockedLine(id: BlueprintId, label: string, icon?: PartIcon, note?: string): ShopLine {
  if (sim.shopBase().blueprintsOrdered.has(id)) {
    const coming = isProject(id) ? "being built from the station's parts" : "coming with the next hauler";
    return { tag: "pending", style: "pending", label, icon, text: `Paid, ${coming}`, enabled: false };
  }
  const left = sim.blueprintLeft(id);
  const price = sim.blueprintPrice(id);
  const owed = left === price ? `${price} credits to unlock` : `${left} of ${price} credits left`;
  const head = note ? `${note}\n${owed}` : owed;
  const { credits } = sim.ship;
  if (credits <= 0) return { tag: "not enough money", style: "poor", label, icon, text: `${head}\nNot enough credits`, enabled: false };
  if (credits < left) return { tag: "unlock partial", style: "partial", label, icon, text: `${head}\nClick to fund what you can`, enabled: true };
  return { tag: "unlock", style: "unlock", label, icon, text: `${head}\nClick to fund it`, enabled: true };
}

/** An item the station can sell, as far as it has what it takes to supply it and the buyer has the credits. */
function saleLine(price: number, label: string, text: string, part: PartId | null = null, icon?: PartIcon): ShopLine {
  const drawn = icon ?? (part ? partOf(part).icon : undefined);
  // What the station spends to supply it: a part comes out of its store, a program is software
  // (nothing of the station goes into it), and a service like a new drone is made from its parts.
  const supplied = canSupplyLine(part === null ? "service" : isProgram(part) ? "program" : "store", {
    stocked: part !== null && sim.canSupply(sim.shopBase(), part),
    hasParts: sim.hasPartsFor(price),
  });
  // The recipe for a part takes items in: without them in store it is locked, and the tooltip says which.
  if (part && !isProgram(part) && !sim.hasInputsFor(sim.shopBase(), part)) {
    return { tag: "lacks", label, icon: drawn, text: `${text}
The station needs ${sim.missingFor(sim.shopBase(), part).join(" and ")} to make it`, enabled: false };
  }
  if (!supplied) return { tag: "out of parts", label, icon: drawn, text: `${text}\nThe station is out of parts`, enabled: false };
  const short = sim.shopRefusal(sim.ship, price);
  if (short) return { tag: "not enough money", style: "poor", label, icon: drawn, text: `${text}
${short}`, enabled: false };
  return { tag: "buy", style: "buy", label, icon: drawn, text, enabled: true };
}

function shopButton(key: string, line: ShopLine, onClick: () => void, drag?: PartId): HTMLButtonElement {
  const button = document.createElement("button");
  // A part for sale can also be dragged onto a mount, the bay or the locker.
  if (drag && line.enabled) makeDraggable(button, () => ({ from: "shop", part: drag }), partOf(drag).label);
  button.className = line.style ?? "";
  button.disabled = !line.enabled;
  button.textContent = `${key ? `${key} ` : ""}[${line.tag}] ${line.text}`;
  button.addEventListener("click", () => {
    onClick();
    button.blur();
  });
  return button;
}

/** A cell's corner badge, drawn rather than typed: a lock, a clock or a tick. */
function badgeSvg(kind: "lock" | "halfLock" | "clock" | "tick"): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("width", "11");
  svg.setAttribute("height", "11");
  svg.setAttribute("aria-hidden", "true");
  const shape = (tag: string, attrs: Record<string, string | number>) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    svg.append(el);
    return el;
  };
  if (kind === "lock" || kind === "halfLock") {
    const gold = "#f0d86a";
    shape("path", { d: "M4 5.4 V4 a2 2 0 0 1 4 0 v1.4", fill: "none", stroke: gold, "stroke-width": 1.3 });
    shape("rect", { x: 2.8, y: 5.4, width: 6.4, height: 4.6, rx: 1, fill: gold });
  } else if (kind === "clock") {
    shape("circle", { cx: 6, cy: 6, r: 4.4, fill: "none", stroke: "#c4a4f0", "stroke-width": 1.2 });
    shape("path", { d: "M6 3.6 V6 L7.9 7.2", fill: "none", stroke: "#c4a4f0", "stroke-width": 1.2, "stroke-linecap": "round" });
  } else {
    shape("polyline", { points: "2.4,6.6 4.9,9 9.6,3.2", fill: "none", stroke: "#8fe3a1", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" });
  }
  if (kind === "halfLock") svg.style.opacity = "0.45";
  return svg;
}

/** A cell's corner badge: a character for the states that read as one, a drawing for the rest. */
function badgeEl(badge: ShopBadge): HTMLElement | null {
  if (badge === "none") return null;
  const span = document.createElement("span");
  span.className = `shop-badge badge-${badge}`;
  if (badge === "sell") span.textContent = "$";
  else if (badge === "load") span.textContent = "\u25b8";
  else if (badge === "run") span.textContent = "\u25a0";
  else span.append(badgeSvg(badge));
  return span;
}

/**
 * One cell of the dock shop's grid: the icon, the state's dimming and badge, and the full
 * tooltip. A cell that can't be bought is `aria-disabled` rather than `disabled`, so its
 * tooltip still shows; its click is ignored.
 */
function shopCell(line: ShopLine, onClick: () => void, drag?: PartId, makes?: string): HTMLButtonElement {
  const cell = document.createElement("button");
  cell.type = "button";
  cell.className = "shop-cell";
  const state = shopCellState(line);
  if (state.dim) cell.classList.add("dim");
  if (line.enabled && drag) makeDraggable(cell, () => ({ from: "shop", part: drag }), line.label ?? partOf(drag).label);
  if (line.art) cell.append(line.art());
  else if (line.icon) cell.append(iconEl(line.icon, 26));
  const badge = badgeEl(state.badge);
  if (badge) cell.append(badge);
  // What the workshop is making of it for you: a bar along the cell's foot, filled each frame.
  const making = makes ? orderOf(makes) : undefined;
  if (makes && making) {
    const bar = document.createElement("span");
    bar.className = "shop-progress";
    const fill = document.createElement("span");
    bar.append(fill);
    cell.append(bar);
    shopBars.push({ fill, makes });
  }
  if (!line.enabled) cell.setAttribute("aria-disabled", "true");
  if (line.label) setTip(cell, () => [line.label, line.text, makes ? orderText(makes) : ""].filter(Boolean).join("\n"));
  cell.addEventListener("click", () => {
    if (!line.enabled) return;
    onClick();
    cell.blur();
  });
  return cell;
}

/** The bars of what the workshop is making for you, on the shop's cells: filled each frame, rebuilt with the shop. */
let shopBars: { fill: HTMLElement; makes: string }[] = [];

/** The first of your orders at this dock's workshop that makes this, if there is one. */
function orderOf(makes: string): { makes: string; progress: number; seconds: number } | undefined {
  return sim.ordersAt(sim.shopBase()).find((order) => order.makes === makes);
}

/** Your order for this at the workshop, in words for its tooltip. */
function orderText(makes: string): string {
  const order = orderOf(makes);
  if (!order) return "";
  if (order.progress >= 1 && order.seconds <= 0) return "Built, waiting for you here";
  return `Being made in the workshop: ${Math.ceil(order.seconds)} s to go`;
}

/** Fills the shop's bars to how far along each order is. */
function fillShopBars(): void {
  for (const { fill, makes } of shopBars) fill.style.width = `${Math.round((orderOf(makes)?.progress ?? 1) * 100)}%`;
}

/** The hauler's arrival, in words for the shop's heading. */
function haulerText(base: Base): string {
  const eta = sim.haulerEta(base);
  if (eta === null) return "no hauler coming";
  if (eta === 0) return "hauler docked";
  const seconds = Math.ceil(eta);
  return `hauler in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

let shopState = "";
// Lives apart from the buttons: its numbers change all the time, and rebuilding
// the buttons mid-click would lose the click.
const shopHeading = document.createElement("h2");

function dropLine(deposit: Deposit): ShopLine {
  const depositPays = sim.price(SHIP, DEPOSIT, PLAIN_ORE);
  const amount = sim.depositSellable(sim.ship, deposit);
  if (sim.oreIn(sim.ship) <= 0) return { tag: "no ore", text: `Drop ore here for ${depositPays} credits each`, enabled: false };
  if (amount <= 0) return { tag: "full", text: "The deposit has no room", enabled: false };
  return { tag: "sell", style: "sell", text: `Drop ${amount} ore for ${amount * depositPays} credits`, enabled: true };
}

function loadLine(deposit: Deposit): ShopLine {
  const depositSells = sim.price(DEPOSIT, SHIP, PLAIN_ORE);
  const orePrice = sim.plainOrePrice();
  const amount = sim.depositBuyable(sim.ship, deposit);
  if (sim.oreCount(deposit.ore) <= 0) return { tag: "empty", text: `Load ore here for ${depositSells} credits each`, enabled: false };
  if (sim.cargoSpace(sim.ship) <= 0) return { tag: "bay full", text: "No room for more ore", enabled: false };
  if (amount <= 0) return { tag: "not enough money", style: "poor", text: `Load ore here for ${depositSells} credits each`, enabled: false };
  const text = `Load ${amount} ore for ${amount * depositSells} credits. The station pays ${amount * orePrice}`;
  return { tag: "buy", style: "buy", text, enabled: true };
}

function updateDepositShop(deposit: Deposit): void {
  const { ship } = sim;
  const title = `Field deposit - your credits ${Math.floor(ship.credits)} - holds ${sim.oreCount(deposit.ore)} ore, ${shown(sim.depositRoom(deposit))} of ${tuning.depositCapacity} room free`;
  if (shopHeading.textContent !== title) shopHeading.textContent = title;
  const state = `deposit ${sim.oreIn(ship)} ${sim.cargoSpace(ship)} ${ship.credits} ${sim.oreCount(deposit.ore)} ${tuning.depositPays} ${tuning.depositSells} ${tuning.depositCapacity}`;
  if (state === shopState) return;
  shopState = state;
  shop.hidden = false;
  shop.replaceChildren(
    shopHeading,
    shopButton("1", dropLine(deposit), () => sim.sellToDeposit(ship, deposit)),
    shopButton("2", loadLine(deposit), () => sim.buyFromDeposit(ship, deposit)),
  );
}

function updatePirateShop(): void {
  const { ship } = sim;
  const held = sim.oreCount(sim.pirateOre);
  const each = sim.price(PIRATES, SHIP, PLAIN_ORE);
  const title = `Pirate base - your credits ${Math.floor(ship.credits)} - ${held} ore for sale at ${each} each`;
  if (shopHeading.textContent !== title) shopHeading.textContent = title;
  const amount = sim.pirateBaseBuyable(ship);
  const state = `pirate ${sim.oreIn(ship)} ${sim.cargoSpace(ship)} ${ship.credits} ${held} ${each}`;
  if (state === shopState) return;
  shopState = state;
  shop.hidden = false;
  const line: ShopLine =
    sim.oreIn(ship) > 0
      ? { tag: "hold not empty", style: "poor", text: "They only sell to an empty hold", enabled: false }
      : held < 1
        ? { tag: "empty", text: `Ore here costs ${each} credits each`, enabled: false }
        : amount <= 0
          ? { tag: "not enough money", style: "poor", text: `Ore here costs ${each} credits each`, enabled: false }
          : { tag: "buy", style: "buy", text: `Load ${amount} ore for ${amount * each} credits. The station pays ${amount * sim.plainOrePrice()}`, enabled: true };
  shop.replaceChildren(shopHeading, shopButton("1", line, () => sim.buyFromPirateBase(ship)));
}

/** After losing the ship: the pod on its way, then the choice of what to fly next, then a rebuild under way. */
function updatePodPanel(): void {
  const down = sim.down!;
  const where = sim.baseName(down.base);
  const offer = down.stage === "choosing" ? sim.rebuildOffer() : null;
  const left = down.stage === "rebuilding" ? Math.ceil(down.readyAt - sim.now) : 0;
  const state = `down ${down.stage} ${sim.ship.credits} ${left} ${offer ? JSON.stringify(offer) : ""}`;
  if (state === shopState) return;
  shopState = state;
  shop.hidden = false;
  const heading = document.createElement("h2");
  if (down.stage === "pod") {
    heading.textContent = `Escape pod - flying itself to ${where}`;
    const note = document.createElement("p");
    note.className = "news";
    note.textContent = "Your programs are with you. What survived of the ship is drifting where it went up.";
    shop.replaceChildren(heading, note);
    return;
  }
  if (down.stage === "rebuilding") {
    heading.textContent = `${where} shipyard - rebuilding your ship, ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} to go`;
    shop.replaceChildren(heading);
    return;
  }
  heading.textContent = `${where} shipyard - your pod is in. What do you fly next?`;
  const bare: ShopLine = { tag: "bare hull", style: "buy", text: `A new ${sim.ship.model} with its own gear: ${sim.hullPrice(sim.ship.model)} credits, ready now`, enabled: true };
  const extras = sim.rebuildExtras();
  const seconds = Math.ceil(offer!.seconds);
  const list = extras.length > 0 ? `, with ${[...new Set(extras)].map((id) => partOf(id).label.toLowerCase()).join(", ")}` : "";
  const rebuild: ShopLine =
    offer!.missing.length > 0
      ? { tag: "can't", text: `Rebuild as it was: the store can't supply ${offer!.missing.map((id) => partOf(id).label.toLowerCase()).join(", ")}`, enabled: false }
      : sim.ship.credits < offer!.cost - sim.hullPrice(sim.ship.model)
        ? { tag: "not enough money", style: "poor", text: `Rebuild as it was${list}: ${offer!.cost} credits`, enabled: false }
        : { tag: "rebuild", style: "unlock", text: `Rebuild as it was${list}: ${offer!.cost} credits, ${seconds} s`, enabled: true };
  shop.replaceChildren(
    heading,
    shopButton("", bare, () => sim.chooseHull(false)),
    shopButton("", rebuild, () => sim.chooseHull(true)),
  );
}

let dockPadState = "";

/**
 * The player's pad, berth or place in line (`docs/docking-plan.md`): its number while claimed, the
 * Ask prompt's two buttons, and the launch button while clamped on a pad. On the way out there's
 * nothing to say.
 */
function updateDockPad(): void {
  if (sim.ship.riding) {
    updateRidePad();
    return;
  }
  // No pad to talk about until the pod is in and there's a ship again.
  const dock = sim.down || sim.ship.dock?.out ? null : sim.ship.dock;
  const asking = sim.dockAsking();
  const place = sim.linePlace();
  const { autoDockFee, launchFee, rideFare } = tuning;
  // A hauler here you could ride (`docs/lane-stops-ride-plan.md`, step 5): where it goes next, never where that is.
  const ride = sim.rideFrom();
  const here = sim.baseAt();
  const rideTo = ride && here ? sim.nextStop(ride, here) : null;
  const refusal = rideTo ? sim.rideRefusal() : null;
  const rideState = rideTo ? `${rideTo.id} ${refusal} ${rideFare}` : "";
  const state = dock || rideTo ? `${dock?.kind} ${dock?.index} ${dock?.stage} ${place} ${asking} ${autoDockFee} ${launchFee} ${rideState}` : "";
  if (state === dockPadState) return;
  dockPadState = state;
  dockPad.hidden = !dock && !rideTo;
  if (!dock && !rideTo) return;
  const label = document.createElement("span");
  const parts: HTMLElement[] = [label];
  const rideRow: HTMLElement[] = [];
  if (rideTo) {
    const text = `Ride along to ${sim.baseName(rideTo.id)}, ${rideFare} credits`;
    const row = padButton(refusal ? `${text} (${refusal})` : text, () => sim.board());
    row.disabled = refusal !== null;
    rideRow.push(row);
  }
  if (!dock) {
    dockPad.replaceChildren(...parts, ...rideRow);
    return;
  }
  const spot = `${dock.kind === "berth" ? "Berth" : "Pad"} ${dock.index + 1}`;
  const button = padButton;
  if (place > 0) label.textContent = `In line: ${ordinal(place)}`;
  else if (dock.stage === "claimed") {
    label.textContent = spot;
    if (asking) parts.push(button(`Auto-dock (${autoDockFee} cr)`, () => sim.chooseDocking("auto")), button("Fly in", () => sim.chooseDocking("hand")));
  } else if (dock.stage === "beamIn") label.textContent = `${spot}: on the beam`;
  else if (dock.stage === "beamOut") label.textContent = dock.kind === "berth" ? "Pushing off" : "On the beam to the launch tube";
  else if (dock.kind === "berth") label.textContent = `${spot}: thrust off`;
  else {
    label.textContent = `${spot}: thrust off for free, or`;
    parts.push(button(`Launch (${launchFee} cr)`, () => sim.launch()));
  }
  dockPad.replaceChildren(...parts, ...rideRow);
}

/** A button on the dock bar that loses the focus once pressed, so the keys fly the ship again. */
function padButton(text: string, act: () => void): HTMLButtonElement {
  const made = document.createElement("button");
  made.textContent = text;
  made.addEventListener("click", () => {
    act();
    made.blur();
  });
  return made;
}

/**
 * Riding a hauler (`docs/lane-stops-ride-plan.md`, step 5): the dock bar says where it's going by
 * name, the fare, and Get off, greyed with the reason where you can't.
 */
function updateRidePad(): void {
  const pilot = sim.haulerRidden();
  const bound = pilot ? sim.bases.find((base) => base.id === pilot.bound) : undefined;
  const at = bound && pilot && sim.dockedAt(pilot.ship) === bound.body;
  const next = at && pilot ? sim.nextStop(pilot, bound) : null;
  const refusal = sim.getOffRefusal();
  const where = !bound ? "Riding along" : at ? `At ${sim.baseName(bound.id)}${next ? `, then on to ${sim.baseName(next.id)}` : ""}` : `Riding to ${sim.baseName(bound.id)}`;
  const text = `${where} - ${tuning.rideFare} credits a leg`;
  const state = `ride ${text} ${refusal}`;
  if (state === dockPadState) return;
  dockPadState = state;
  dockPad.hidden = false;
  const label = document.createElement("span");
  label.textContent = text;
  const off = padButton(refusal ? `Get off (${refusal})` : "Get off", () => sim.getOff());
  off.disabled = refusal !== null;
  dockPad.replaceChildren(label, off);
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${tail}`;
}

function updateShop(): void {
  const { ship } = sim;
  if (sim.down) {
    updatePodPanel();
    return;
  }
  // Every base has a shop, selling from its own stock.
  const base = sim.baseAt();
  const docked = base !== null;
  const deposit = sim.isDocked() ? null : sim.depositAt();
  if (deposit) {
    updateDepositShop(deposit);
    return;
  }
  if (!docked && sim.atPirateBase()) {
    updatePirateShop();
    return;
  }
  if (base) {
    // Your money, not the station's: the tab menu's debug line keeps the station's balance.
    const title = `Dock shop - your credits ${Math.floor(ship.credits)} - ${haulerText(base)}`;
    if (shopHeading.textContent !== title) shopHeading.textContent = title;
  }
  if (!docked) shopOpen = false;
  if (!docked || !shopOpen) hullAsked = null;
  const locker = base ? sim.lockerAt(base) : null;
  fillShopBars();
  const orders = base ? sim.ordersAt(base).map((order) => `${order.makes}${order.progress >= 1 ? "!" : ""}`).join() : "";
  const state = `${shopOpen} ${tuning.fuel} ${orders} ${sim.buyRefused} ${sim.oreIn(ship)} ${ship.hold.length} ${locker?.rows} ${locker?.items.length} ${base?.id} ${ship.home} ${ship.credits} ${[...ship.parts].join()} ${sim.drones.length} ${tuning.partPriceScale} ${tuning.partWeightScale} ${tuning.dronePrice} ${tuning.droneLimit} ${PARTS.map((part) => sim.hasPartsFor(sim.partPrice(part.id))).join()} ${sim.hasPartsFor(tuning.dronePrice)} ${[...sim.shopBase().blueprints].join()} ${[...sim.shopBase().blueprintPaid].join()} ${[...sim.shopBase().blueprintsOrdered].join()} ${sim.unlocked("deposit")} ${tuning.depositPrice} ${tuning.depositParts} ${sim.shopBase().blocks.map((job) => job.carrier?.home ?? "free").join()} ${sim.buildingProject(sim.shopBase())?.build.left ?? 0} ${sim.hasClamp(ship)} ${sim.blockJobFor(ship)?.base.id ?? ""} ${sim.unlocked("stationGuards")} ${sim.unlocked("depositGuards")} ${tuning.stationGuardPrice} ${tuning.stationGuardParts} ${tuning.depositGuardPrice} ${tuning.depositGuardParts} ${tuning.stationUnlocks} ${newsState()} ${[...sim.shopBase().stock].join()} ${JSON.stringify(ship.fit)} ${ship.programs.join()} ${[...ship.software].join()} ${PARTS.map((part) => part.icon.glyph + (part.icon.mark ?? "")).join()} ${ship.model} ${hullAsked} ${shopOpen && base ? hullOffers() : ""} ${wingmenState()} ${PACKAGES.map((pack) => `${pack.id}:${sim.packagePrice(base, pack.id, ship) ?? "no"}`).join()} ${shopOpen && base ? chartOffers(sim, base).map((offer) => `${offer.key}:${offer.price}`).join() : ""}`;
  if (state === shopState) return;
  shopState = state;
  shop.hidden = !docked || !shopOpen;
  dockHint.hidden = !docked || shopOpen;
  if (!docked || !shopOpen) return;

  shopBars = [];
  shop.replaceChildren(shopHeading);
  if (sim.buyRefused) {
    const refused = document.createElement("p");
    refused.className = "refused";
    refused.textContent = sim.buyRefused;
    shop.append(refused);
  }
  if (hullAsked) shop.append(...hullQuestion(hullAsked));
  const open = document.createElement("button");
  open.className = "small";
  open.textContent = "Ship and locker";
  open.addEventListener("click", () => {
    inventory().openBoth();
    open.blur();
  });
  shop.append(open);
  // The one way to set an indicator from the dock: press again at the base it names to clear it.
  const pinned = ship.home === base.id;
  const pin = document.createElement("button");
  pin.className = "small";
  pin.textContent = pinned ? "Unpin as home" : "Pin as home";
  pin.addEventListener("click", () => {
    sim.toggleHome(base.id);
    pin.blur();
  });
  shop.append(pin);
  // With fuel on, what this dock can still fill a tank from.
  if (tuning.fuel) {
    const held = Math.floor(sim.fuelHere(ship));
    const fuel = document.createElement("p");
    fuel.className = "fuel-stock";
    fuel.textContent = held > 0 ? `Fuel here: ${held} of ${sim.fuelTarget(base)}` : "No fuel here";
    shop.append(fuel);
  }

  // The grid: one cell per item, no text, under category headers in the plan's order.
  const grid = document.createElement("div");
  grid.className = "shop-grid";
  // A module is a part and an item at once; a program has its own records. Both are sold here.
  const forSale = [...PARTS.filter(isGear), ...PROGRAM_PARTS];
  for (const category of SHOP_CATEGORIES) {
    const cells =
      category === "Station"
        ? stationCells()
        : category === "Hulls"
          ? hullCells()
          : category === "Ammo"
            ? ammoCells()
            : category === "Drones"
              ? droneCells()
              : forSale.filter((part) => partCategory(part) === category).flatMap((part) => {
            const line = partLine(part);
            return line ? [shopCell(line, () => tradePart(part), line.tag === "buy" ? part.id : undefined, part.id)] : [];
          });
    // A package is no part: it sits beside the programs it holds, as one way to buy several.
    if (category === "Programs") cells.push(...packageCells());
    const offers = category === "Charts" ? chartOffers(sim, base) : [];
    if (category === "Charts") cells.push(...offers.map(chartCell));
    if (cells.length === 0) continue;
    const head = document.createElement("h2");
    head.textContent = category;
    grid.append(head);
    if (category === "Charts") grid.append(buyAllCharts(offers));
    grid.append(...cells);
  }
  shop.append(grid);
  appendWingmen();
  appendNews();
}

/** What the Wingmen section shows, for the shop's change key: each wingman's hull, fit, goal and pending goal. */
function wingmenState(): string {
  return JSON.stringify(
    sim.wingmen().map((pilot) => [
      pilot.ship.model,
      Object.values(pilot.ship.fit).map((module) => module && `${module.part}${module.wear >= 1 ? "x" : ""}`),
      pilot.ship.programs,
      pilot.goal,
      pilot.pendingGoal,
      sim.hullOrderFor(pilot.ship)?.base.id ?? null,
    ]),
  );
}

/**
 * The Wingmen section (`docs/wingman-fits-plan.md`, step 3): a row per wingman of yours, with its
 * hull and fit, its goal with what's still missing dimmed, and Copy my fit / Its own list. A new
 * goal waits for the wingman's next dock.
 */
function appendWingmen(): void {
  const wingmen = sim.wingmen();
  if (wingmen.length === 0) return;
  const heading = document.createElement("h2");
  heading.textContent = "Wingmen";
  heading.className = "news";
  shop.append(heading);
  const icon = (id: PartId, dim = false) => {
    const el = iconEl(partOf(id).icon, 16);
    el.title = partOf(id).label;
    if (dim) el.style.opacity = "0.35";
    return el;
  };
  const line = (...parts: (string | HTMLElement)[]) => {
    const p = document.createElement("p");
    p.className = "news wingman";
    p.append(...parts);
    return p;
  };
  for (const pilot of wingmen) {
    const { ship, goal } = pilot;
    const fitted = Object.values(ship.fit).flatMap((module) => (module ? [icon(module.part, module.wear >= 1)] : []));
    const programs = ship.programs.map((id) => icon(id));
    shop.append(line(`Wingman ${sim.drones.indexOf(pilot) + 1} · ${hullName(ship.model)} `, ...fitted, ...programs));
    if (!goal) shop.append(line("Goal: Its own list"));
    else {
      // What's still missing is dimmed: a mount without the goal's part (or with it destroyed), a program not loaded.
      const has = (mount: string, id: PartId) => ship.fit[mount]?.part === id && ship.fit[mount]!.wear < 1;
      const mounts = Object.entries(goal.fit).flatMap(([mount, id]) => (id ? [icon(id, !has(mount, id))] : []));
      const wanted = goal.programs.map((id) => icon(id, !ship.programs.includes(id)));
      // A goal hull this dock doesn't sell: the wingman swaps only where one is sold.
      const base = sim.baseAt();
      const unsold = goal.model !== ship.model && base !== null && !sim.hullsSold(base).includes(goal.model);
      shop.append(line(`Goal: ${hullName(goal.model)}${unsold ? " (hull not sold here)" : ""} `, ...mounts, ...wanted));
    }
    const order = sim.hullOrderFor(ship);
    if (order) shop.append(line(`Waiting for its new ${hullName(order.order.model).toLowerCase()} hull at ${sim.baseName(order.base.id)}`));
    if (pilot.pendingGoal) shop.append(line(`Waiting: ${pilot.pendingGoal.goal ? "new goal" : "Its own list"} at next dock`));
    const copy = document.createElement("button");
    copy.className = "small";
    copy.textContent = "Copy my fit";
    copy.addEventListener("click", () => {
      sim.orderGoal(pilot, sim.fitOf(sim.ship));
      copy.blur();
    });
    const own = document.createElement("button");
    own.className = "small";
    own.textContent = "Its own list";
    own.addEventListener("click", () => {
      sim.orderGoal(pilot, null);
      own.blur();
    });
    shop.append(copy, " ", own);
  }
}

/** The hull the player clicked to buy, waiting on their yes: the shop asks once before trading in. */
let hullAsked: ShipModel | null = null;

/**
 * The Ammo category: each item a fitted part consumes that comes in boxes. A click buys a box's
 * worth of rounds: the lowest box topped up, or a new full one (`docs/ammo-plan.md`).
 */
function ammoCells(): HTMLButtonElement[] {
  const { ship } = sim;
  const base = sim.shopBase();
  const ids = itemsOf("ammo").map((item) => item.id as PartId);
  return ids.map((id) => {
    const part = partOf(id);
    const full = fullCharges(id, tuning);
    const box = sim.partPrice(id, sim.baseAt());
    // The guns' own boxes fill first, then the bay's lowest, then a new box (`docs/gun-box-plan.md`).
    const next = sim.nextRoundsBuy(ship, id);
    const topping = next !== null && next.into !== "new box";
    const rounds = next ? next.rounds : full;
    const cost = Math.round(sim.roundPrice(ship, id) * rounds);
    const stocked = sim.stockOf(base, id);
    const fills =
      next?.into === "gun" ? `Fills a gun's box: ${rounds} rounds for ${cost} credits`
      : next?.into === "box" ? `Tops up your lowest box: ${rounds} rounds for ${cost} credits`
      : `A new full box for ${cost} credits`;
    const detail = [
      `${box} credits a full box of ${full} rounds`,
      part.description,
      fills,
      `${sim.chargesAboard(ship, id)} rounds aboard`,
      stocked >= 1 ? `${Math.floor(stocked)} boxes in the store` : stocked > 0 ? "Less than a box in the store" : "",
    ].filter((line) => line !== "");
    const text = detail.join("\n");
    const label = part.label;
    if (!sim.consumedBy(ship).includes(id)) return shopCell({ tag: "no use", label, icon: part.icon, text: `${text}\nNothing on your ship uses it`, enabled: false }, () => {});
    if (stocked * full < 1) return shopCell({ tag: "out of parts", label, icon: part.icon, text: `${text}\nThe station is out of it`, enabled: false }, () => {});
    if (!topping && !sim.hasRoomFor(ship, { part: id, wear: 0 })) {
      return shopCell({ tag: "no room", label, icon: part.icon, text: `${text}\nNo room in your bay`, enabled: false }, () => {});
    }
    // Ammo is the dock's service: it comes on credit, into debt if need be (`docs/starter-system-plan.md`, step 8).
    return shopCell({ tag: "buy", style: "buy", label, icon: part.icon, text, enabled: true }, () => {
      sim.buyRounds(ship, id);
      if (!panel.hidden) buildPanel();
    });
  });
}

/**
 * The Drones category (`docs/drone-bay-plan.md`, step 4): the items that ride in a drone bay, sold
 * at the stations whose lists hold them. One with a bay to go in is stowed there; otherwise it's
 * cargo like any item.
 */
function droneCells(): HTMLButtonElement[] {
  const { ship } = sim;
  const base = sim.shopBase();
  return droneIds().flatMap((id) => {
    // Only where the station sells it, as a module's cell is: nowhere else has anything to do with it.
    if (!sim.unlocked(id)) return [];
    const part = partOf(id);
    const price = sim.partPrice(id, sim.baseAt());
    const where = sim.whereBuyGoes(ship, id);
    if (!where) {
      return [shopCell({ tag: "no room", label: part.label, icon: part.icon, text: `${price} credits\n${part.description}\nNo room on your ship or in your locker here`, enabled: false }, () => {})];
    }
    const detail = [`${price} credits`, part.description];
    const stocked = Math.floor(sim.stockOf(base, id));
    if (stocked > 0) detail.push(`${stocked} in the store`);
    if (where === "bay") detail.push("Goes into your drone bay");
    const text = detail.join("\n");
    return [shopCell(saleLine(price, part.label, text, id, part.icon), () => {
      sim.buyPart(ship, id);
      if (!panel.hidden) buildPanel();
    })];
  });
}

/** A hull drawn small, nose up, with its own gear: what its cell in the shop shows. */
function hullArt(model: ShipModel): HTMLElement {
  const box = document.createElement("span");
  box.className = "part-icon";
  box.style.width = box.style.height = "26px";
  box.style.borderColor = "#9aa6bd";
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 52;
  canvas.style.width = canvas.style.height = "100%";
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(26, 26);
    ctx.rotate(-Math.PI / 2);
    // The cell's room comes from the hull's own outline and mounts, so a bigger hull draws smaller
    // rather than spilling out of the cell.
    const unit = 52 / hullPictureSpan(model);
    ctx.scale(unit, unit);
    drawVectorShip(ctx, { model, ...newFitting(model, () => 0) }, [111, 122, 140]);
  }
  box.append(canvas);
  return box;
}

/** What a hull costs against the one you fly, in words. */
function netText(net: number, tradeIn: number): string {
  const trade = `less ${tradeIn} for your ${hullName(sim.ship.model).toLowerCase()}`;
  if (net > 0) return `${trade}: you pay ${net}`;
  if (net < 0) return `${trade}: you get ${-net} back`;
  return `${trade}: an even swap`;
}

/** Part labels with how many of each, in words: "Turn thrusters ×2, Gun 2". */
function partsText(ids: PartId[]): string {
  const counts = new Map<PartId, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => `${partOf(id).label}${n > 1 ? ` \u00d7${n}` : ""}`).join(", ");
}

/** The lines of what buying a hull does: price, what moves over, and where the rest goes. */
function hullPlanLines(plan: HullPlan): string[] {
  const lines = [`${plan.price} credits, ${netText(plan.net, plan.tradeIn)}`];
  lines.push(plan.moved.length > 0 ? `Moves over: ${partsText(plan.moved.map((each) => each.part))}` : "Comes with its own gear only");
  if (plan.locker.length > 0) lines.push(`To your locker: ${partsText(plan.locker.map((each) => each.module.part))}`);
  if (plan.bay.length > 0) lines.push(`To the new bay: ${partsText(plan.bay)}`);
  if (plan.unloaded.length > 0) lines.push(`Not loaded, no slot: ${partsText(plan.unloaded)}`);
  return lines;
}

/**
 * What every hull on sale here would do now, in words: part of the shop's redraw key, so a cell
 * or the question never shows a plan that a rearranged locker or bay has changed.
 */
function hullOffers(): string {
  return sim
    .hullsSold(sim.shopBase())
    .map((model) => {
      const plan = sim.planHull(sim.ship, model);
      return `${model}: ${"refused" in plan ? plan.refused : hullPlanLines(plan).join("; ")}`;
    })
    .join(" | ");
}

/**
 * The Hulls category: what this station sells, the one you fly shown but not for sale. A hull it
 * wants but can't sell yet shows its blueprint, to fund, or that it's on its way.
 */
function hullCells(): HTMLButtonElement[] {
  const { ship } = sim;
  const sold = sim.hullsSold(sim.shopBase());
  return sim.hullsListed(sim.shopBase()).map((model) => {
    const label = `${hullName(model)} hull`;
    const art = () => hullArt(model);
    if (!sold.includes(model)) {
      const id = hullBlueprintId(model);
      return shopCell({ ...lockedLine(id, label, undefined, "Not sold here yet: its blueprint"), art }, () => sim.fundBlueprint(ship, id));
    }
    if (model === ship.model) return shopCell({ tag: "yours", label, art, text: "You fly one", enabled: false }, () => {});
    if (orderOf(model)) return shopCell({ tag: "being built", label, art, text: "Yours, being built", enabled: false }, () => {}, undefined, model);
    const plan = sim.planHull(ship, model);
    if ("refused" in plan) {
      const tradeIn = sim.hullTradeIn(ship);
      const price = `${sim.hullPrice(model)} credits, ${netText(sim.hullPrice(model) - tradeIn, tradeIn)}`;
      const poor = plan.refused === "Not enough credits" || plan.refused === IN_DEBT;
      return shopCell({ tag: poor ? "not enough money" : "refused", style: poor ? "poor" : undefined, label, art, text: `${price}\n${plan.refused}`, enabled: false }, () => {});
    }
    const text = [...hullPlanLines(plan), "Click to buy, trading in yours"].join("\n");
    return shopCell({ tag: "buy", style: "buy", label, art, text, enabled: true }, () => {
      hullAsked = model;
    });
  });
}

/** The shop's one question before a hull is bought: what it does, and a yes or a no. */
function hullQuestion(model: ShipModel): HTMLElement[] {
  const plan = sim.planHull(sim.ship, model);
  if ("refused" in plan) {
    hullAsked = null;
    return [];
  }
  const ask = document.createElement("p");
  ask.className = "ask";
  ask.textContent = [`Buy the ${hullName(model).toLowerCase()} hull, trading in your ${hullName(sim.ship.model).toLowerCase()}?`, ...hullPlanLines(plan)].join("\n");
  const yes = document.createElement("button");
  yes.className = "small buy";
  yes.textContent = "Buy it";
  yes.addEventListener("click", () => {
    hullAsked = null;
    sim.buyHull(sim.ship, model);
    yes.blur();
  });
  const no = document.createElement("button");
  no.className = "small";
  no.textContent = "Not now";
  no.addEventListener("click", () => {
    hullAsked = null;
    no.blur();
  });
  return [ask, yes, no];
}

/** The Station category: the things that aren't parts, with icons set in code from the same glyph set. */
function stationCells(): HTMLButtonElement[] {
  const { ship } = sim;
  const full = sim.drones.length >= tuning.droneLimit;
  const droneLine: ShopLine = full
    ? { tag: "at limit", label: "New wingman", icon: blueprintIcon("drone"), text: `You're at your wingman limit (${tuning.droneLimit})`, enabled: false }
    : !sim.unlocked("drone")
      ? lockedLine("drone", "New wingman", blueprintIcon("drone"))
      : saleLine(
          tuning.dronePrice,
          "New wingman",
          `${tuning.dronePrice} credits\nEarns for you (${sim.drones.length}/${tuning.droneLimit})`,
          null,
          blueprintIcon("drone"),
        );

  const depositLine: ShopLine = sim.unlocked("deposit")
    ? { tag: "built", label: "Field deposit", icon: blueprintIcon("deposit"), text: "Built: open at the field's edge", enabled: false }
    : lockedLine("deposit", "Field deposit", blueprintIcon("deposit"), `${tuning.depositParts} station parts to build`);

  const stationGuardLine: ShopLine = sim.unlocked("stationGuards")
    ? { tag: "built", label: "Station turrets", icon: blueprintIcon("stationGuards"), text: "Built: on guard", enabled: false }
    : lockedLine("stationGuards", "Station turrets", blueprintIcon("stationGuards"), `${tuning.stationGuardParts} station parts to build`);

  let depositGuardLine: ShopLine;
  if (sim.unlocked("depositGuards")) depositGuardLine = { tag: "built", label: "Deposit turrets", icon: blueprintIcon("depositGuards"), text: "Built: on guard", enabled: false };
  else if (!sim.unlocked("deposit")) depositGuardLine = { tag: "needs a deposit", label: "Deposit turrets", icon: blueprintIcon("depositGuards"), text: "Needs a field deposit first", enabled: false };
  else depositGuardLine = lockedLine("depositGuards", "Deposit turrets", blueprintIcon("depositGuards"), `${tuning.depositGuardParts} station parts to build`);

  const job = blockJobLine();
  return [
    shopCell(droneLine, tradeDrone),
    shopCell(depositLine, () => sim.fundBlueprint(ship, "deposit")),
    shopCell(stationGuardLine, () => sim.fundBlueprint(ship, "stationGuards")),
    shopCell(depositGuardLine, () => sim.fundBlueprint(ship, "depositGuards")),
    ...(job ? [shopCell(job, takeBlock)] : []),
  ];
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The crate a block is drawn as, in the shop. */
const BLOCK_ICON: PartIcon = { glyph: "crate", primary: "#4a4f5d", secondary: "#aab1bd", border: "#c4a4f0" };

/** The line for carrying a construction block out to a base's project, or null with none building. */
function blockJobLine(): ShopLine | null {
  const base = sim.shopBase();
  const project = sim.buildingProject(base);
  if (!project) return null;
  const name = "frame" in project ? capital(frameGrowth(project.frame)?.label ?? "station") : "guns" in project ? "Deposit turrets" : "Field deposit";
  const blocks = blocksToGo(project.build, sim.blockSize());
  const deposit = sim.blockDeposit();
  const pay = Math.round(project.build.purse / Math.max(1, project.build.blocks));
  const { ship } = sim;
  const note = `${name}: ${blocks} block${blocks === 1 ? "" : "s"} to go
Deposit ${deposit}, pays ${pay} a block`;
  if (!sim.hasClamp(ship)) return { tag: "needs a clamp", label: "Carry a block", icon: BLOCK_ICON, text: `${note}
Fit a clamp to carry one`, enabled: false };
  const mine = sim.blockJobFor(ship);
  if (mine) {
    const here = mine.base === base;
    return {
      tag: "yours",
      label: "Carry a block",
      icon: BLOCK_ICON,
      text: `${note}
${here ? "Your block waits at the block pad, just off the dock: take it with G" : `You have a block waiting at ${sim.baseName(mine.base.id)}`}`,
      enabled: false,
    };
  }
  if (!base.blocks.some((each) => each.carrier === null)) {
    return { tag: "waiting for a block", label: "Carry a block", icon: BLOCK_ICON, text: `${note}
No block is ready at the pad yet`, enabled: false };
  }
  if (ship.credits < deposit) return { tag: "not enough money", style: "poor", label: "Carry a block", icon: BLOCK_ICON, text: `${note}
Not enough credits`, enabled: false };
  return { tag: "buy", style: "buy", label: "Carry a block", icon: BLOCK_ICON, text: `${note}
Click to take one, then press G by the block pad, just off the dock`, enabled: true };
}

/** Takes a construction block job at the dock, paying its deposit. */
function takeBlock(): void {
  sim.takeBlockJob(sim.ship);
  if (!panel.hidden) buildPanel();
}

/** Changes when the board does, or a minute passes, so the ages stay right. */
function newsState(): string {
  return newsLines(sim, sim.baseAt()).map((line) => line.text).join("|");
}

function appendNews(): void {
  const lines = newsLines(sim, sim.baseAt());
  const heading = document.createElement("h2");
  heading.textContent = "News board";
  heading.className = "news";
  shop.append(heading);
  if (lines.length === 0) {
    const empty = document.createElement("p");
    empty.className = "news";
    empty.textContent = "Nothing on the board.";
    shop.append(empty);
    return;
  }
  for (const line of lines) {
    // A line that names a place to go is a button that points the destination there: a field its
    // ore came from, or a base that has what it sells.
    if (!line.target) {
      const item = document.createElement("p");
      item.className = "news";
      item.textContent = line.text;
      shop.append(item);
      continue;
    }
    const go = document.createElement("button");
    go.type = "button";
    go.className = "ore";
    go.textContent = line.text;
    const target = line.target;
    go.addEventListener("click", () => {
      sim.toggleDestination(target);
      go.blur();
    });
    shop.append(go);
  }
}

/**
 * One part's line in the shop, or null when it has no place there: a held part not sold
 * here, or a hull's own gear while its mount is filled. The text is the tooltip's detail.
 */
function partLine(part: Part): ShopLine | null {
  const { ship } = sim;
  const price = sim.partPrice(part.id, sim.baseAt());
  if (isProgram(part.id)) {
    if (ship.software.has(part.id)) {
      const loaded = ship.programs.includes(part.id);
      const cost = costText(part.id);
      if (loaded) return { tag: "loaded", style: "sell", label: part.label, icon: part.icon, text: `Running, ${cost}. Click to unload it and free them`, enabled: true };
      return canLoad(ship, part.id)
        ? { tag: "load", style: "buy", label: part.label, icon: part.icon, text: `Yours, not running. Takes ${cost}. Click to load it`, enabled: true }
        : { tag: "no room", label: part.label, icon: part.icon, text: `Yours, not running. Takes ${cost}\nThe computer ${shortText(shortOf(ship, part.id))}`, enabled: false };
    }
  } else if (sellsHere(part)) {
    if (part.builtIn) return null;
    const value = mountsHolding(ship, part.id).reduce((sum, mount) => sum + sim.moduleValue(ship.fit[mount]!, sim.baseAt()), 0);
    return { tag: "sell", style: "sell", label: part.label, icon: part.icon, text: `Sell for ${value} credits, -${(part.weight * tuning.partWeightScale).toFixed(2)} weight`, enabled: true };
  }
  if (part.held && !sim.unlocked(part.id)) return null;
  // A module this station neither sells nor wants isn't in its shop: there's nothing to do with it here.
  if (!sim.shopLists(part.id)) return null;
  if (part.builtIn && !sim.canBuy(ship, part.id)) return null;
  if (!sim.canBuy(ship, part.id)) return { tag: "doesn't fit", label: part.label, icon: part.icon, text: `${part.description}\nNo mount on your ship takes it`, enabled: false };
  if (!sim.unlocked(part.id)) return lockedLine(part.id, part.label, part.icon);
  const detail = [`${price} credits${isProgram(part.id) ? `, takes ${costText(part.id)}` : `, +${(part.weight * tuning.partWeightScale).toFixed(2)} weight`}`];
  detail.push(part.description);
  const stocked = isProgram(part.id) ? 0 : sim.stockOf(sim.shopBase(), part.id);
  if (stocked > 0) detail.push(`${stocked} in the store`);
  const goes = replacedBy(part);
  if (goes) detail.push(goes);
  return saleLine(price, part.label, detail.join("\n"), part.id, part.icon);
}

/** A chart's tile, by what it is of (`docs/uncharted-plan.md`, step 2). */
function chartIcon(offer: ChartOffer): PartIcon {
  const border = "#9fc4ff";
  if (offer.kind === "field") return { glyph: "diamond", primary: "#8a7a66", secondary: "#d8c8a8", border };
  if (offer.kind === "station") return { glyph: "stationTurret", primary: "#4f6f8f", secondary: "#cfe3ff", border };
  if (offer.kind === "pirate base") return { glyph: "crosshair", primary: "#b04a3a", secondary: "#ffb09a", border };
  if (offer.kind === "cloud") return { glyph: "dome", primary: "#6f7f9a", secondary: "#e6eeff", border };
  if (offer.what === "star") return { glyph: "star", primary: "#e8c050", secondary: "#fff2b0", border };
  return { glyph: "dome", primary: offer.what === "moon" ? "#8f8f9a" : "#3f7f6a", secondary: "#e0f0e8", border };
}

/** One chart on offer: its name and price on the tooltip; a click buys it, dimmed when the credits are short. */
function chartCell(offer: ChartOffer): HTMLButtonElement {
  const short = sim.shopRefusal(sim.ship, offer.price);
  const text = [`Chart: ${offer.what}, ${offer.price} credits`, short ?? "Click to buy it: it goes on your chart (C)"].join("\n");
  return shopCell({ tag: short ? "not enough money" : "buy", style: short ? "poor" : "buy", label: offer.name, icon: chartIcon(offer), text, enabled: !short }, () => sim.buyChart(offer.key));
}

/** The Charts section's head: every chart on offer here at once, at the full sum. */
function buyAllCharts(offers: ChartOffer[]): HTMLButtonElement {
  const total = offers.reduce((sum, offer) => sum + offer.price, 0);
  const button = document.createElement("button");
  button.className = "small";
  button.style.gridColumn = "1 / -1";
  button.style.justifySelf = "start";
  button.textContent = `Buy all (${total} credits)`;
  button.disabled = sim.shopRefusal(sim.ship, total) !== null;
  button.addEventListener("click", () => {
    sim.buyAllCharts();
    button.blur();
  });
  return button;
}

/** A package's tile: a crate, since it's a set of programs and has no icon of its own. */
const PACKAGE_ICON: PartIcon = { glyph: "crate", primary: "#2f6e74", secondary: "#7fdfe6", border: "#c4a4f0" };

/**
 * The Programs category's package tiles (`docs/computer-plan.md`, step 2): a package on offer here,
 * bought as one at a discount on the programs the pilot doesn't own yet. Its tooltip names the
 * programs, which are already yours, and what the package saves.
 */
function packageCells(): HTMLButtonElement[] {
  const { ship } = sim;
  const base = sim.shopBase();
  return PACKAGES.flatMap((pack) => {
    const price = sim.packagePrice(base, pack.id, ship);
    // Not offered: the station doesn't sell every program in it, or the pilot owns them all.
    if (price === undefined) return [];
    const missing = pack.programs.filter((id) => !ship.software.has(id as PartId));
    const single = missing.reduce((sum, id) => sum + sim.partPrice(id as PartId, base), 0);
    const saving = single - price;
    const held = pack.programs.map((id) => `${partOf(id as PartId).label}${ship.software.has(id as PartId) ? " (yours)" : ""}`).join(", ");
    const detail = [`${price} credits${saving > 0 ? `, ${saving} less than one at a time` : ""}`, held];
    if (pack.description) detail.push(pack.description);
    const short = sim.shopRefusal(ship, price);
    const poor = short !== null;
    detail.push(short ?? "Click to buy them together");
    return [
      shopCell({ tag: poor ? "not enough money" : "buy", style: poor ? "poor" : "buy", label: pack.name, icon: PACKAGE_ICON, text: detail.join("\n"), enabled: !poor }, () =>
        sim.buyPackage(ship, pack.id),
      ),
    ];
  });
}

/**
 * Whether a part's cell sells the one you have rather than buying another: you have it fitted and
 * no free mount would take a second. With a mount still free, the cell buys one for it.
 */
function sellsHere(part: Part): boolean {
  return owns(sim.ship, part.id) && sim.whereBuyGoes(sim.ship, part.id) !== "mount";
}

/**
 * Where buying a part would put it, in words, or nothing when it goes on a mount. A bay is the one
 * buy that takes something off: it swaps out a smaller one (`S-44`).
 */
function replacedBy(part: Part): string {
  if (isProgram(part.id)) return "";
  const goes = sim.whereBuyGoes(sim.ship, part.id);
  if (goes === "mount") return "";
  if (goes === "bay") return "Goes into your drone bay";
  if (goes === "hold") return "Goes in your bay";
  if (goes === "locker") return "Goes in your locker here";
  if (goes === "swap") {
    const swap = sim.baySwap(sim.ship, part.id);
    if (!swap) return "Replaces your smallest bay";
    const where = swap.to === "locker" ? ", it goes in your locker here" : ", it goes in the new bay";
    return `Replaces your ${partOf(swap.part).label.toLowerCase()}${where}`;
  }
  return "No room on the ship or in your locker here";
}

function saveTuning(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(changedTuning(tuning)));
}

/** The tab menu's line of the player's burn, while it's built: the frame loop keeps it current. */
let fuelReadout: HTMLParagraphElement | null = null;
/** The tab menu's Nav count (`docs/navigation-plan.md`), kept current by the frame loop like the burn. */
let navReadout: HTMLParagraphElement | null = null;

/** Nav count: ships that came into view inside a place they go round (should be 0), and AI ships inside one now. */
function navText(): string {
  return `Nav count: ${sim.navWokeInside} came into view inside a place they go round (should stay 0); ${sim.devNavInsideNow()} AI ships inside a round or keep-out place now (some may be going there)`;
}

function setRetro(on: boolean): void {
  tuning.retro = on;
  saveTuning();
  buildPanel();
}

/**
 * The tab menu, in three bands: the tools reached for every session on top and always open, the
 * tuning sliders folded under them, and the one-off tools a feature was built with folded at the
 * bottom. A new tool goes at the bottom until it earns a place on top.
 */
function buildPanel(): void {
  panel.replaceChildren();

  const retro = document.createElement("button");
  retro.className = tuning.retro ? "retro on" : "retro";
  const hasRetro = sim.ship.parts.has("retro");
  retro.textContent = `Retro thrust: ${tuning.retro ? "ON" : "OFF"} (X)${hasRetro ? "" : " - needs the part"}`;
  retro.addEventListener("click", () => setRetro(!tuning.retro));
  panel.append(retro);

  buildEveryday();

  bandHeading("Tuning");
  for (const group of GROUPS) buildTuningGroup(group, fold(group.title, group.title));
  const reset = document.createElement("button");
  reset.textContent = "Reset to defaults";
  reset.addEventListener("click", () => {
    Object.assign(tuning, DEFAULTS);
    // The places' own numbers come from the layout, not the defaults.
    layOut();
    saveTuning();
    opened.clear();
    saveOpened();
    buildPanel();
  });
  const copy = document.createElement("button");
  copy.textContent = "Copy values";
  copy.addEventListener("click", () => {
    void navigator.clipboard.writeText(JSON.stringify(tuning, null, 2));
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy values"), 1000);
  });
  panel.append(reset, copy);

  bandHeading("Feature test tools");
  buildTestTools();
}

/** A band's title in the tab menu: not a fold, just a divider. */
function bandHeading(text: string): void {
  const heading = document.createElement("h2");
  heading.className = "band";
  heading.textContent = text;
  panel.append(heading);
}

/** A folding section of the tab menu; `key` is what remembers it open. Returns its body. */
function fold(title: string, key: string): HTMLDivElement {
  const heading = document.createElement("h2");
  const body = document.createElement("div");
  body.hidden = !opened.has(key);
  heading.className = body.hidden ? "group closed" : "group";
  heading.textContent = title;
  heading.addEventListener("click", () => {
    if (opened.has(key)) opened.delete(key);
    else opened.add(key);
    saveOpened();
    body.hidden = !opened.has(key);
    heading.className = body.hidden ? "group closed" : "group";
  });
  panel.append(heading, body);
  return body;
}

/** A tab menu button that hands the keyboard back to the ship once clicked. */
function devButton(text: string, act: (button: HTMLButtonElement) => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.textContent = text;
  button.addEventListener("click", () => {
    act(button);
    button.blur();
  });
  return button;
}

/** A tab menu checkbox with its label, handing the keyboard back once changed. */
function devCheck(text: string, checked: boolean, set: (on: boolean) => void): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "toggle";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = checked;
  box.addEventListener("change", () => {
    set(box.checked);
    box.blur();
  });
  label.append(box, ` ${text}`);
  return label;
}

/** A line of tools in the tab menu, wrapping when it runs out of width. */
function devRow(...items: HTMLElement[]): HTMLDivElement {
  const row = document.createElement("div");
  row.className = "row tools";
  row.append(...items);
  return row;
}

/** The top band: what gets a ship, a place and the clock where a test needs them. Always open. */
function buildEveryday(): void {
  const body = document.createElement("div");
  body.className = "everyday";
  panel.append(body);
  const said = document.createElement("p");

  // Faster time, for watching factories, haulers and holes at work: ×1, ×10, ×30, round again.
  const fast = devButton("", () => nextTimeScale());
  showTimeScale = () => (fast.textContent = `Time ×${timeScale}`);
  showTimeScale();
  const money = devButton("+1,000 credits", () => {
    sim.ship.credits += 1000;
  });
  // Goods and money on the move (`docs/flow-view-plan.md`, step 3). Opening it starts measuring.
  const flow = devButton("Flow", () => {
    keys.clear();
    flowPage?.open();
  });
  // Open play items as live scenes, to judge at a glance (`docs/demo-reel-plan.md`).
  const reelButton = devButton("Demo reel", () => void openReel());
  reelButton.title = "Play items as live scenes, with Pass and Comment. Also ?dev&reel";
  // The bot in a new game of its own, to glance at (`docs/watch-mode-plan.md`).
  const watchButton = devButton("Watch", () => void openWatch());
  watchButton.title = "A new game the bot plays, with a camera that goes round. Your game is saved first, to continue later. Also ?dev&watch";
  body.append(devRow(fast, money, flow, reelButton, watchButton));
  navReadout = document.createElement("p");
  navReadout.className = "value";
  navReadout.textContent = navText();
  body.append(navReadout);

  // Straight into a dock, the nearest or the one picked, for trying a shop without the trip.
  const dockPick = document.createElement("select");
  // Filled when opened, so it lists the stations of the world loaded now.
  const fillDocks = () => {
    const picked = dockPick.value;
    dockPick.replaceChildren(new Option("nearest station", ""), ...sim.bases.map((base) => new Option(sim.baseName(base.id), base.id)));
    dockPick.value = sim.bases.some((base) => base.id === picked) ? picked : "";
  };
  fillDocks();
  dockPick.addEventListener("focus", fillDocks);
  const dockNow = devButton("Dock at", () => {
    const where = sim.devDock(dockPick.value || undefined);
    said.textContent = where ? `Docked at ${where}` : "No station";
  });
  body.append(devRow(dockNow, dockPick));

  // Any hull, free, wherever the ship is: the carry-over a bought one gets, the station's list ignored.
  const hullPick = document.createElement("select");
  for (const model of shipModels()) hullPick.append(new Option(hullName(model), model));
  hullPick.value = sim.ship.model;
  const swap = devButton("Switch hull", () => {
    const why = sim.devChangeHull(sim.ship, hullPick.value as ShipModel);
    if (why) said.textContent = why;
    else {
      hullPick.value = sim.ship.model;
      said.textContent = `Flying the ${hullName(sim.ship.model).toLowerCase()} now`;
    }
  });
  body.append(devRow(swap, hullPick));

  // Any item, straight into the bay: what the designers make, and what a test ship needs.
  const pick = document.createElement("select");
  for (const item of ITEMS) pick.append(new Option(`${item.name} (${item.type})`, item.id));
  const add = devButton("Add to bay", () => {
    const id = pick.value as PartId;
    if (!sim.holdSpotFor(sim.ship, { part: id, wear: 0 })) {
      said.textContent = "There's no room in the bay for that";
      return;
    }
    sim.placeInBay(sim.ship, id);
    said.textContent = `${itemDef(id)!.name} is in the bay`;
  });
  add.title = "Any item in the game, free, into your bay";
  body.append(devRow(add, pick));

  // Any module, free, straight onto a mount that takes it: the laser to try, among them (`docs/laser-plan.md`).
  const modulePick = document.createElement("select");
  for (const part of PARTS) if (part.subtype) modulePick.append(new Option(part.label, part.id));
  const putOn = devButton("Put on", () => {
    const id = modulePick.value as PartId;
    sim.devSet(sim.ship, id, true);
    said.textContent = owns(sim.ship, id) ? `${partOf(id).label} is on` : `No mount on the ${hullName(sim.ship.model).toLowerCase()} takes a ${partOf(id).label.toLowerCase()}`;
  });
  putOn.title = "Any module, free, onto a mount that takes it: whatever was there goes";
  body.append(devRow(putOn, modulePick));

  // Any program, free: loaded if the computer has the room, owned either way.
  const programPick = document.createElement("select");
  for (const part of PROGRAM_PARTS) programPick.append(new Option(part.label, part.id));
  const give = devButton("Give program", () => {
    const id = programPick.value as PartId;
    sim.devSet(sim.ship, id, true);
    said.textContent = `${partOf(id).label}: ${sim.ship.programs.includes(id) ? "running" : `yours, not loaded, ${shortText(shortOf(sim.ship, id)) || "no room"}`}`;
  });
  give.title = "Loaded if the computer has the CPU and RAM (else a Command computer goes on), owned either way";
  body.append(devRow(give, programPick));
  // Computer step 1 (docs/computer-plan.md): any program loads and runs, whatever the CPU and RAM.
  body.append(devCheck("Ignore CPU and RAM", devNoLimit(sim.ship), (on) => setDevNoLimit(sim.ship, on)));

  // The bots of the work in hand: J's player bot, and the AI designer's mind log (`docs/ai-designer-plan.md`).
  const journey = devButton(`Bot journey: ${botJourney ? "ON" : "OFF"}`, (button) => {
    botJourney = !botJourney;
    button.textContent = `Bot journey: ${botJourney ? "ON" : "OFF"}`;
  });
  journey.title = "Whether J's bot buys its way along the hull's journey before it rolls for upgrades. Read when J starts it.";
  const mind = devButton(`Mind log: ${mindLogOn ? "ON" : "OFF"}`, (button) => {
    mindLogOn = !mindLogOn;
    button.textContent = `Mind log: ${mindLogOn ? "ON" : "OFF"}`;
  });
  // Hurt the main target, to try a repair rule.
  const hurt = devButton("Hurt target", () => {
    said.textContent = sim.devHurtTarget();
  });
  body.append(devRow(journey, mind, hurt), said);
}

/** One tuning group: its sliders, then its switches. */
function buildTuningGroup(group: (typeof GROUPS)[number], body: HTMLDivElement): void {
  for (const slider of group.sliders) {
    const label = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = slider.label;
    const value = document.createElement("span");
    value.className = "value";
    const shown = (n: number) => (n === Infinity ? "∞" : String(n));
    value.textContent = shown(tuning[slider.key]);

    // With no limit allowed, one step past the maximum stands for infinity.
    const top = slider.infinite ? slider.max + slider.step : slider.max;
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(slider.min);
    input.max = String(top);
    input.step = String(slider.step);
    input.value = String(Math.min(tuning[slider.key], top));
    input.addEventListener("input", () => {
      const picked = Number(input.value);
      tuning[slider.key] = slider.infinite && picked >= top ? Infinity : picked;
      value.textContent = shown(tuning[slider.key]);
      saveTuning();
    });
    // Hand the keyboard straight back to the ship.
    input.addEventListener("change", () => input.blur());
    const row = document.createElement("div");
    row.className = "row";
    row.append(name, value);
    label.append(row, input);
    body.append(label);
  }
  for (const { key, label } of group.switches ?? []) {
    body.append(devCheck(label, tuning[key], (on) => {
      tuning[key] = on;
      saveTuning();
    }));
  }
}

/**
 * The bottom band: tools a feature was built and played with, kept for when it's looked at again.
 * Each folds on its own, remembered apart from the tuning groups of the same name.
 */
function buildTestTools(): void {
  const section = (title: string): HTMLDivElement => fold(title, `test: ${title}`);

  // Docking inside (`docs/docking-plan.md`): off the nearest mouth with a pad claimed, a switch that
  // pretends the strafe and reverse thrusters are fitted, lines with no pad given out (step 4), and
  // the service ring, worn and with ore, to try a pass (step 3).
  {
    const body = section("Docking");
    const said = document.createElement("p");
    const toMouth = devButton("To the mouth", () => {
      const where = sim.devToMouth();
      said.textContent = where ? `Off the mouth of ${where}` : "No station with an interior";
    });
    const toRing = devButton("To the ring, worn", () => {
      const where = sim.devToRing();
      said.textContent = where ? `Outside the service ring of ${where}: fly through slowly` : "No station with a service ring";
    });
    body.append(
      devRow(toMouth, toRing),
      devCheck("Can dock by hand", sim.devHandDock, (on) => (sim.devHandDock = on)),
      devCheck("Pads full", sim.devPadsFull, (on) => (sim.devPadsFull = on)),
      said,
    );
  }

  // The uncharted autopilot (`docs/uncharted-plan.md`): forget the chart but the star, from any save,
  // to watch the question marks and the late swerve; and chart everything to get back.
  section("Chart").append(
    devButton("Forget the chart", () => sim.devForgetChart()),
    devButton("Chart everything", () => sim.devChartEverything()),
  );

  // The first colour (`docs/first-colour-plan.md`, slice 3): the moment you leave home, again or not yet.
  {
    const set = (to: "plain" | "left") => {
      // A switch left on would hide the fade.
      Object.assign(tuning, { litLook: false, realFlames: false, colouredSky: false });
      saveTuning();
      sim.devLook(to);
      fade.reset(sim);
      buildPanel();
    };
    const play = devButton("Play the moment", () => set("left"));
    play.title = "Turns the three look switches off and starts the 20 second fade, where you are";
    const plain = devButton("Back to plain", () => set("plain"));
    plain.title = "Turns the three look switches off, as before you left home. Out beyond the line the moment starts again at once";
    // Any of the skies, here and now (`docs/skies-plan.md`), without flying there. It lasts until the page is reloaded.
    const pick = document.createElement("select");
    pick.append(new Option("Sky: the place's own", ""));
    for (const flavour of FLAVOURS) pick.append(new Option(`Sky: ${SKIES[flavour].name}`, flavour, false, flavour === renderer.skyEverywhere));
    pick.title = "Shows once the sky is in colour: Play the moment, or Coloured sky";
    pick.addEventListener("change", () => {
      renderer.skyEverywhere = (pick.value || null) as Flavour | null;
      pick.blur();
    });
    section("First colour").append(devRow(play, plain, pick));
  }

  // Landing (`docs/landing-plan.md`, step 1): a spot 1,500 above the Moon, to let the pull take
  // you down and brake gently, with no flying out to find it.
  section("Landing").append(devButton("Above the Moon", () => {
    if (!sim.devAbove("Moon", 1500)) sim.say("There's no body called Moon here");
  }));

  {
    const body = section("Fuel");
    // A reading of the player's own burn, kept up to date by the frame loop.
    fuelReadout = document.createElement("p");
    fuelReadout.className = "value";
    fuelReadout.textContent = fuelText();
    // A stranded tank filled at once, without waiting for a rescuer (step 4) to come by.
    body.append(fuelReadout, devButton("Fill the tank", () => sim.fillTank(sim.ship)));
    // Step 3: a shortage at the nearest station, or its stock back, without waiting it out.
    for (const [label, share] of [["Nearest station's fuel to 5%", 0.05], ["Nearest station's fuel to full", 1]] as const) {
      body.append(devButton(label, () => sim.devFuelStock(share)));
    }
    // Step 4: run dry without flying it out, yourself or the nearest miner, to watch a rescue.
    body.append(
      devButton("Empty my tank", () => sim.devEmptyTank()),
      devButton("Strand a miner", () => {
        if (!sim.devStrandMiner()) sim.say("No traffic flying near enough to strand");
      }),
    );
  }

  {
    // Testing ammo without mining it dry: boxes topped up for free, or all but a few rounds spent.
    const body = section("Ammo");
    const said = document.createElement("p");
    body.append(
      devButton("Fill my ammo boxes (free)", () => {
        const added = sim.devAmmo(sim.ship);
        said.textContent = added > 0 ? `${added} rounds added: ${sim.chargesAboard(sim.ship)} aboard` : "No room for more boxes";
      }),
      // Each gun's box down to 3, the bay untouched: a few shots to a reload (`docs/gun-box-plan.md`).
      devButton("Down to 3 rounds", () => {
        sim.devDrainGuns(sim.ship, 3);
        said.textContent = `Guns at 3 rounds each: ${sim.chargesAboard(sim.ship)} rounds aboard, ${sim.bayCharges(sim.ship)} in the bay`;
      }),
      devButton("Down to 3 rounds aboard", () => {
        sim.devDrainAmmo(sim.ship, 3);
        said.textContent = `${sim.chargesAboard(sim.ship)} rounds aboard`;
      }),
      said,
    );
  }

  {
    const body = section("Bay and drones");
    // Loose blocks (`docs/cargo-bays-plan.md`, step 2): ore straight in through the entry, to see a clog without mining.
    body.append(devButton("Scoop 5 ore loose", () => {
      const taken = sim.devScoopLoose(sim.ship, 5);
      if (taken < 5) sim.say(taken === 0 ? "The bay's entry is clogged" : `Only ${taken} got in: the entry clogged`);
    }));
    // A drone bay with full collectors on the drone bay mount (`docs/drone-bay-plan.md`): V sends them out.
    const said = document.createElement("p");
    body.append(devButton("Give drone bay", () => {
      said.textContent = sim.devGiveDroneBay(sim.ship) ?? "A drone bay with its drones aboard: V sends them out";
    }), said);
  }

  {
    // Familiarity (`docs/chatter-faces-plan.md`, step 2): a meeting with every regular now, to
    // hear their lines warm up without flying near them every five minutes.
    const body = section("Regulars");
    const said = document.createElement("p");
    body.append(devButton("Meet the regulars once more", () => {
      const regulars = sim.devMeetRegulars();
      said.textContent = regulars.length > 0
        ? regulars.map((regular) => `${regular.voice}: ${regular.meetings}${regular.ship ? "" : " (shipless)"}`).join(", ")
        : "No regulars at your home base";
    }), said);
  }

  {
    // Refusing ore and ships that pay (`docs/starter-system-plan.md`, slice 2): a station that won't
    // buy, without waiting for one to fill up or run dry, and a loss to watch rebuilt and charged.
    const body = section("Refusal and rebuilds");
    const said = document.createElement("p");
    const fill = devButton("Fill this station", () => {
      const name = sim.devFillStation();
      said.textContent = name ? `${name}: storage full` : "Dock first";
    });
    const empty = devButton("Empty its account", () => {
      const name = sim.devEmptyAccount();
      said.textContent = name ? `${name}: no credits` : "Dock first";
    });
    const wreck = devButton("Wreck nearest ship", () => {
      const name = sim.devWreckNearest();
      said.textContent = name ? `${name} wrecked` : "No traffic or defender to wreck";
    });
    const me = devButton("Wreck my ship", () => {
      said.textContent = sim.devWreckMe() ? "Your pod is out" : "Undock first";
    });
    body.append(devRow(fill, empty), devRow(wreck, me), said);
  }

  {
    // Cloud hazards (`docs/cloud-hazards-plan.md`): a cloud round you with one effect at full
    // strength, quicker than flying to one. It goes when the game restarts.
    const body = section("Clouds");
    const said = document.createElement("p");
    const pick = document.createElement("select");
    const names: Record<string, string> = { grit: "micro asteroids", frozen: "frozen", flammable: "flammable" };
    for (const kind of CLOUD_EFFECT_KINDS) pick.append(new Option(names[kind] ?? kind, kind, false, kind === "grit"));
    const here = devButton("Cloud here", () => {
      said.textContent = sim.devCloudHere(pick.value as (typeof CLOUD_EFFECT_KINDS)[number]);
    });
    body.append(devRow(pick, here), said);
  }

  {
    // The working look (`docs/working-look-plan.md`, step 6): what the nearest station's parts look
    // like outside, from its bare frame to everything it has. The drawing only; a reload resets it.
    const body = section("Station growth");
    const label = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = "Station parts shown";
    const value = document.createElement("span");
    value.className = "value";
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    const shown = () => (value.textContent = `${Math.round(renderer.stationShown * 100)}%`);
    input.value = String(Math.round(renderer.stationShown * 100));
    input.addEventListener("input", () => {
      renderer.stationShown = Number(input.value) / 100;
      shown();
    });
    input.addEventListener("change", () => input.blur());
    shown();
    const row = document.createElement("div");
    row.className = "row";
    row.append(name, value);
    label.append(row, input);
    label.title = "The station nearest you, from its bare frame to every part it has: shop, storage, factory, refinery. Only how it's drawn";
    // What it could grow into (Q-150): the same station at true size, stage by stage.
    const stageLabel = document.createElement("label");
    const stageName = document.createElement("span");
    stageName.textContent = "Station size";
    const stageValue = document.createElement("span");
    stageValue.className = "value";
    const stageInput = document.createElement("input");
    stageInput.type = "range";
    stageInput.min = "0";
    stageInput.max = String(LAST_STAGE);
    stageInput.step = "1";
    const staged = () => (stageValue.textContent = STATION_STAGES[renderer.stationStage]);
    stageInput.value = String(renderer.stationStage);
    stageInput.addEventListener("input", () => {
      renderer.stationStage = Number(stageInput.value);
      staged();
    });
    stageInput.addEventListener("change", () => stageInput.blur());
    staged();
    const stageRow = document.createElement("div");
    stageRow.className = "row";
    stageRow.append(stageName, stageValue);
    stageLabel.append(stageRow, stageInput);
    stageLabel.title = "The station nearest you as it could grow, at true size, with a hauler at the long arm's berth for scale. Fly over it and its rooms show. Only how it's drawn: ships still use the old ways in and out, and you fly through all of it";
    // Growing for real (`docs/station-growth-plan.md`, step 4), without waiting out a shortage or hauling.
    const said = document.createElement("p");
    const start = devButton("Start expansion", () => {
      said.textContent = sim.devStartExpansion();
    });
    start.title = "The station you're docked at, or else the nearest, starts building without being short for ten minutes";
    const bring = devButton("Bring its parts", () => {
      said.textContent = sim.devBringParts();
    });
    bring.title = "Puts what its expansion, and the blocks of its long arm, still lack into its stock, with no credits moved. It fills at its usual rate";
    // The bigger frame (`docs/station-arm-plan.md`), without the shortage or the tows.
    const arm = devButton("Start arm", () => {
      said.textContent = sim.devStartArm();
    });
    arm.title = "The station you're docked at, or else the nearest, starts building the long arm without being short of steel for ten minutes, and is given the money if it lacks it. Only one whose layout says it grows can";
    const block = devButton("Add a block", () => {
      said.textContent = sim.devAddArmBlock();
    });
    block.title = "Sets one block into the arm, from nowhere";
    const finish = devButton("Finish arm", () => {
      said.textContent = sim.devFinishArm();
    });
    finish.title = "Sets every block in. The arm goes on once every ship has left the dock and is out of its way";
    body.append(label, stageLabel, devRow(start, bring), devRow(arm, block, finish), said);
  }

  {
    const body = section("Haulers and the wanted");
    const said = document.createElement("p");
    // Lanes (`docs/lanes-prices-plan.md`): lose a lane hauler without waiting for pirates, to see it replaced.
    // The ride (`docs/lane-stops-ride-plan.md`, step 6): a hauler at your station, ready to board.
    const here = devButton("Hauler here", () => {
      said.textContent = sim.devHaulerHere();
    });
    const wreck = devButton("Wreck the nearest lane hauler", () => {
      const { ship } = sim;
      const nearest = [...sim.laneHaulers].sort((a, b) => Math.hypot(a.ship.x - ship.x, a.ship.y - ship.y) - Math.hypot(b.ship.x - ship.x, b.ship.y - ship.y))[0];
      if (nearest) sim.devWreckHauler(nearest);
    });
    // A chase to watch without waiting for one traffic ship to hit another, and the money a
    // wanted one needs for its fine (`docs/wanted-plan.md`, steps 1 and 5).
    const mark = devButton("Mark nearest hauler wanted", () => {
      const name = sim.devMarkWanted();
      said.textContent = name ? `${name} is wanted` : "No traffic to mark";
    });
    const fund = devButton("Fund nearest hauler", () => {
      const name = sim.devFundHauler();
      said.textContent = name ? `${name} has ${sim.tuning.wantedFine} credits for a fine` : "No traffic to fund";
    });
    body.append(devRow(here, wreck), devRow(mark, fund), said);
  }

  {
    // Wingman fits (`docs/wingman-fits-plan.md`): money for them to buy with, and a dock to take a goal at.
    const body = section("Wingmen");
    const said = document.createElement("p");
    const rich = devButton("Wingmen rich", () => {
      sim.devWingmenRich();
      said.textContent = "20,000 credits in your account";
    });
    const home = devButton("Wingmen dock now", () => {
      const moved = sim.devWingmenDock();
      said.textContent = moved > 0 ? `${moved} wingm${moved === 1 ? "an" : "en"} at home dock` : "You have no wingmen";
    });
    body.append(devRow(rich, home), said);
  }

  {
    // A rock to try a gun on (`docs/dev-tools-plan.md`, step 3): the field's rocks are hundreds of
    // units apart, and hunting one by eye at default zoom is the slow part of trying a beam.
    const body = section("Rocks");
    const said = document.createElement("p");
    const near = devButton("Next to a rock", () => {
      said.textContent = sim.devNearRock() ? "150 off a rock, nose on it: hold fire" : "No rock in this field";
    });
    near.title = "Your ship at rest 150 off the nearest rock's surface, facing it";
    // The crystal field (`docs/laser-plan.md`, slice 2): there, and a miner sent there for the news.
    const crystals = devButton("To the crystals", () => {
      const name = sim.devToGlowingField();
      said.textContent = name ? `At the edge of ${name}` : "No field here drops a glowing ore";
    });
    crystals.title = "Your ship at rest just outside the nearest field whose rocks glow";
    const send = devButton("Send a miner there", () => {
      said.textContent = sim.devSendToGlowingField() ?? "No glowing field, or no traffic miner";
    });
    send.title = "The traffic miner nearest you goes to the nearest glowing field on its next trip out of a dock";
    // The unlock (`docs/laser-plan.md`, slice 3): ten of the ore a station has ideas for, to take there.
    const give = devButton("Give 10 crystals", () => {
      const given = sim.devGiveMaterials(10);
      said.textContent = given > 0 ? `${given} in your bay` : "No station has ideas for a material, or there's no room";
    });
    give.title = "Ten of the ore some station has ideas for, into your bay, as far as there's room";
    // What this view costs to draw, plain, lit, with flames and with the sky (`docs/first-colour-plan.md`, slice 1).
    const time = devButton("Time the drawing", () => void timeTheDrawing(said));
    time.title = "Draws the present view 200 times each way at 1920 by 1080, and shows the median time a frame. The game holds still meanwhile";
    body.append(devRow(near, crystals, send), devRow(give, time), said);
  }
}

/** Whether the drawing is being timed: the game holds still until it's done. */
let timingDraw = false;

async function timeTheDrawing(said: HTMLElement): Promise<void> {
  if (timingDraw) return;
  timingDraw = true;
  said.textContent = "Timing…";
  try {
    const { timeDrawing } = await import("./drawTiming");
    const took = await timeDrawing(sim, renderer.follow, (share) => (said.textContent = `Timing… ${Math.round(share * 100)}%`));
    const ms = (n: number) => n.toFixed(1);
    said.textContent = `Zoom ${took.zoom}, ${took.rocks} rocks: plain ${ms(took.plain)} ms, lit ${ms(took.lit)}, flames ${ms(took.flames)}, sky ${ms(took.sky)}, all ${ms(took.all)}`;
  } catch (error) {
    said.textContent = `Couldn't time it: ${error instanceof Error ? error.message : error}`;
  } finally {
    timingDraw = false;
  }
}

/** What the ship's motion is measured against, for the status line. */
function frameText(): string {
  const { frame, frameShare } = sim.ship;
  if (frameShare <= 0) return "Free of any POI";
  if (frameShare >= 1) return `Moving relative to ${frame.name}`;
  return `Moving partly relative to ${frame.name} (${Math.round(frameShare * 100)}%)`;
}

/** Each thruster key's throttle, 0 to 1, and the keys that drive it. */
const throttle = { forward: 0, back: 0, left: 0, right: 0, turnLeft: 0, turnRight: 0 };
const THROTTLE_KEYS: Record<keyof typeof throttle, string[]> = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA"],
  right: ["KeyD"],
  turnLeft: ["KeyQ", "ArrowLeft"],
  turnRight: ["KeyE", "ArrowRight"],
};

/**
 * A key fires its thruster at full while held. With Shift held it ramps instead: up while
 * the key is down, down once it's let go. Letting go of Shift snaps back to full or off.
 */
function updateThrottle(seconds: number): void {
  const fine = keys.has("ShiftLeft") || keys.has("ShiftRight");
  const step = seconds / Math.max(0.01, tuning.throttleRamp);
  for (const name of Object.keys(throttle) as (keyof typeof throttle)[]) {
    const held = THROTTLE_KEYS[name].some((code) => keys.has(code));
    if (!fine) throttle[name] = held ? 1 : 0;
    else throttle[name] = Math.min(1, Math.max(0, throttle[name] + (held ? step : -step)));
  }
}

function readControls(seconds: number): void {
  updateThrottle(seconds);
  // The bot has the controls: the keys wait until it hands them back.
  if (botPlay) return;
  // Watching the wreck, or riding in the pod: there's nothing to fly.
  if (renderer.watchingWreck || sim.down) {
    Object.assign(sim.controls, { thrust: 0, strafe: 0, turn: 0, fire: false });
    return;
  }
  sim.controls.fire = keys.has("Space");
  const thrust = throttle.forward - throttle.back;
  const strafe = throttle.right - throttle.left;
  const turn = throttle.turnRight - throttle.turnLeft;
  // The keys fly while held. The order waits and takes back over once they're let go.
  if (thrust !== 0 || strafe !== 0 || turn !== 0) sim.clickPilot.handsOn();
  if (sim.clickPilot.flying) return;
  sim.controls.thrust = thrust;
  sim.controls.strafe = strafe;
  sim.controls.turn = turn;
}

window.addEventListener("keydown", (event) => {
  audio.start();
  // Picking a ship comes first.
  if (!startOverlay.hidden) return;
  // The designer has its own keys, and the game holds still behind it.
  if (designer?.isOpen || hullDesigner?.isOpen || faceGallery?.isOpen || mindsPage?.isOpen || flowPage?.isOpen || reel?.isOpen || watch?.isOpen) return;
  if (!botPlay) botSaid = null;
  if (event.code === "KeyJ" && dev && !event.repeat) {
    void toggleBot();
    return;
  }
  if (hullDesigner && event.code === "KeyH" && !event.repeat) {
    openHulls();
    return;
  }
  if (faceGallery && event.code === "KeyF" && !event.repeat) {
    openFaces();
    return;
  }
  if (designer && event.code === "KeyO" && !event.repeat) {
    openDesigner();
    return;
  }
  // The chart is up: the world runs on behind it, and the keys wait.
  if (chart.isOpen) {
    if (event.repeat) return;
    if (event.code === "KeyC" || event.code === "Escape") {
      chart.close();
      keys.clear();
      return;
    }
    if (event.code === "Enter") {
      const pick = chart.selection;
      if (pick?.place) {
        const flew = pick.poi
          ? sim.orderTravel(pick.poi)
          : sim.orderTravelDeposit(pick.deposit!);
        if (flew) chart.close();
      }
    }
    return;
  }
  if (event.code === "Escape" || event.code === "KeyP") {
    if (!event.repeat) setPaused(!paused);
    return;
  }
  if (event.code === "KeyM" && !event.repeat) {
    audio.toggleMute();
    saveSettings();
    return;
  }
  // The menu is up: the game waits.
  if (paused) return;
  // The clamp's key: grabs a rock, or lets go of the one held.
  if (event.code === "KeyG" && !event.repeat) {
    sim.toggleClamp();
    return;
  }
  // The drones' key (`docs/drone-bay-plan.md`): sends them out, or calls them home. Nothing without a drone.
  if (event.code === "KeyV" && !event.repeat) {
    sim.toggleDrones();
    return;
  }
  // The chart needs its part. Without it the key does nothing: JAM is meant to be discovered.
  if (event.code === "KeyI" && !event.repeat) inventory().toggleShip();
  if (event.code === "KeyL" && !event.repeat) inventory().toggleLocker();
  if (event.code === "KeyK" && !event.repeat) programs().toggle();
  if (event.code === "KeyB" && !event.repeat && sim.baseAt()) shopOpen = !shopOpen;
  if (event.code === "KeyC" && !event.repeat && sim.ship.parts.has("starmap")) {
    keys.clear();
    chart.open();
    return;
  }
  if (event.code === "Tab") {
    event.preventDefault();
    if (dev) panel.hidden = !panel.hidden;
    return;
  }
  if (event.code === "Space" || event.code.startsWith("Arrow")) event.preventDefault();
  if (event.repeat) return;
  // While something is dragged, R turns it and never restarts.
  if (event.code === "KeyR") {
    if (dragging()) rotateDrag();
    else if (dev) restart();
  }
  if (event.code === "KeyX") setRetro(!tuning.retro);
  const deposit = sim.isDocked() ? null : sim.depositAt();
  if (deposit && event.code === "Digit1") sim.sellToDeposit(sim.ship, deposit);
  if (deposit && event.code === "Digit2") sim.buyFromDeposit(sim.ship, deposit);
  if (!deposit && !sim.isDocked() && sim.atPirateBase() && event.code === "Digit1") sim.buyFromPirateBase(sim.ship);
  keys.add(event.code);
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {
  keys.clear();
  // A drag or a box can't be let go of when the window no longer has the pointer.
  drag = null;
  selecting = null;
});
// The same, for a pointer the browser takes away mid-drag.
window.addEventListener("pointercancel", () => {
  drag = null;
  selecting = null;
});
// Closing or leaving the tab saves too, so walking away never loses anything.
window.addEventListener("pagehide", autosave);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) autosave();
});
/** Shorter drags than this, in screen pixels, count as a click. */
const DRAG_PIXELS = 10;
/** A second right click this soon after the first, in the same place, makes a double click. */
const DOUBLE_CLICK_MS = 350;
/**
 * A right drag in progress, in screen pixels. What it starts on decides what it does:
 * your own ship sets a facing, the current destination nudges its drift, space moves.
 */
let drag: { fromX: number; fromY: number; toX: number; toY: number; on: DragStart } | null = null;
/** The last right click that could be the first half of a double click. */
let lastClick: { x: number; y: number; time: number } | null = null;
/** A left drag in progress, in screen pixels: picking with a box. Ctrl adds to the queue. */
let selecting: { fromX: number; fromY: number; toX: number; toY: number; add: boolean } | null = null;

/** How far a screen point is from a world position, in screen pixels. */
function screenDistance(clientX: number, clientY: number, x: number, y: number): number {
  const at = renderer.worldToScreen(x, y);
  return Math.hypot(clientX - at.x, clientY - at.y);
}

/** How near a click has to be to count as on something this big, in screen pixels. */
function reachScreen(radius: number): number {
  return Math.max(18, radius * tuning.zoom * 1.6);
}

/** Whether a screen point is on a world position, with room for a quick click. */
function near(clientX: number, clientY: number, x: number, y: number, radius: number): boolean {
  return screenDistance(clientX, clientY, x, y) < reachScreen(radius);
}

/** What a right press lands on. The ship comes first, as the smaller and more used target. */
function dragStart(clientX: number, clientY: number): DragStart {
  if (near(clientX, clientY, sim.ship.x, sim.ship.y, SHIP_RADIUS)) return "ship";
  const target = sim.clickPilot.target();
  if (target && near(clientX, clientY, target.x, target.y, ORDER_RING)) return "destination";
  return "space";
}

/** The nearest deposit a screen point lands on, if any: a right click there can mean a block placed. */
function depositAt(clientX: number, clientY: number): Deposit | null {
  let best: Deposit | null = null;
  let closest = Infinity;
  for (const deposit of sim.deposits) {
    const distance = screenDistance(clientX, clientY, deposit.x, deposit.y);
    if (distance >= reachScreen(DEPOSIT_REACH) || distance >= closest) continue;
    best = deposit;
    closest = distance;
  }
  return best;
}

/** The nearest station a screen point lands on, or on what it is building beside it, if any: a right click there can mean a hand-over, or a block placed. */
function stationAt(clientX: number, clientY: number): Base | null {
  let best: Base | null = null;
  let closest = Infinity;
  const spot = renderer.screenToWorld(clientX, clientY);
  for (const base of sim.bases) {
    const distance = screenDistance(clientX, clientY, base.body.x, base.body.y);
    if ((distance >= reachScreen(STATION_HALF) && !sim.overStation(base, spot.x, spot.y)) || distance >= closest) continue;
    best = base;
    closest = distance;
  }
  return best;
}

const STATION_CORNER = Math.hypot(STATION_HALF, STATION_HALF);

/**
 * What a left click lands on: the nearest targetable thing the pointer is over, by the same
 * reach the right button uses. Nothing: empty space, which clears the picks.
 */
function pickAt(clientX: number, clientY: number): Targetable | null {
  const at = renderer.screenToWorld(clientX, clientY);
  let best: Targetable | null = null;
  let closest = Infinity;
  for (const target of sim.targetables()) {
    if (target === sim.ship) continue;
    const spot = targetSpot(target);
    const distance = screenDistance(clientX, clientY, spot.x, spot.y);
    // A station with an arm reaches far one way only: past the plain square's corners, its shape counts.
    const over = "spec" in target && spot.radius > STATION_CORNER ? distance < reachScreen(STATION_CORNER) || sim.overStation(target, at.x, at.y) : distance < reachScreen(spot.radius);
    if (over && distance < closest) {
      best = target;
      closest = distance;
    }
  }
  return best;
}

canvas.addEventListener("mousedown", (event) => {
  audio.start();
  // A left click on your own ship places the loose block in its bays nearest the pointer (`docs/cargo-bays-plan.md`, step 2).
  if (event.button === 0 && !renderer.watchingWreck && sim.ship.loose.length > 0 && near(event.clientX, event.clientY, sim.ship.x, sim.ship.y, SHIP_RADIUS)) {
    const spot = renderer.screenToWorld(event.clientX, event.clientY);
    const index = renderer.looseAt(spot.x, spot.y);
    if (index !== null) {
      sim.placeLoose(sim.ship, index);
      return;
    }
  }
  if (event.button === 0 && !renderer.watchingWreck && sim.ship.parts.has("targeting")) {
    selecting = { fromX: event.clientX, fromY: event.clientY, toX: event.clientX, toY: event.clientY, add: event.ctrlKey || event.metaKey };
  }
  if (event.button !== 2 || renderer.watchingWreck) return;
  const { clientX: x, clientY: y } = event;
  drag = { fromX: x, fromY: y, toX: x, toY: y, on: dragStart(x, y) };
});
window.addEventListener("mouseup", (event) => {
  if (event.button === 0 && selecting) {
    const { fromX, fromY, add } = selecting;
    selecting = null;
    if (!sim.ship.parts.has("targeting")) return;
    // Measured on screen, as the right drag is: what reads as a click is one here too.
    if (Math.hypot(event.clientX - fromX, event.clientY - fromY) >= DRAG_PIXELS) {
      const from = renderer.screenToWorld(fromX, fromY);
      const to = renderer.screenToWorld(event.clientX, event.clientY);
      sim.boxTargets(sim.ship, from, to, add);
    } else {
      const target = pickAt(fromX, fromY);
      if (add) sim.toggleTarget(sim.ship, target);
      else sim.selectTarget(sim.ship, target);
    }
    return;
  }
  if (event.button !== 2 || !drag) return;
  const { fromX, fromY, on } = drag;
  drag = null;
  // Measured on screen: the view follows the ship, so this is motion as seen from it.
  const dx = (event.clientX - fromX) / tuning.zoom;
  const dy = (event.clientY - fromY) / tuning.zoom;
  const dragged = Math.hypot(event.clientX - fromX, event.clientY - fromY) >= DRAG_PIXELS;
  // The first click's destination is right here, so this comes before asking what was hit.
  const first = lastClick;
  lastClick = null;
  if (!dragged && on !== "ship") {
    const spot = renderer.screenToWorld(fromX, fromY);
    const isDouble =
      first && event.timeStamp - first.time < DOUBLE_CLICK_MS && Math.hypot(fromX - first.x, fromY - first.y) < DRAG_PIXELS;
    if (isDouble) {
      sim.orderMove(spot.x, spot.y);
      return;
    }
    lastClick = { x: fromX, y: fromY, time: event.timeStamp };
  }
  if (on === "ship") {
    if (dragged) sim.orderFace(Math.atan2(dy, dx));
    else sim.orderStop();
    return;
  }
  if (on === "destination") {
    // A click on the destination leaves it be.
    const scale = tuning.nudgeShare / tuning.dragSeconds;
    if (dragged) sim.orderNudge(dx * scale, dy * scale);
    return;
  }
  const spot = renderer.screenToWorld(fromX, fromY);
  // A click on a station with a rock in the clamp is a hand-over, if Tow control can fly it.
  if (!dragged) {
    const station = stationAt(fromX, fromY);
    if (station && (sim.orderDeliver(station) || sim.orderPlace(station))) return;
    const deposit = depositAt(fromX, fromY);
    if (deposit && sim.orderPlace(deposit)) return;
  }
  if (dragged) sim.orderMove(spot.x, spot.y, dx / tuning.dragSeconds, dy / tuning.dragSeconds);
  else sim.orderTranslate(spot.x, spot.y);
});
/**
 * Right click is the game's, anywhere on the screen: wherever a handler of the game's own doesn't
 * use it, it does nothing at all rather than open the browser's menu (`S-96`). A field the
 * designer types into is the one place the browser's own menu is still the useful one.
 */
document.addEventListener("contextmenu", (event) => {
  if ((event.target as HTMLElement | null)?.closest("input, textarea, [contenteditable]")) return;
  event.preventDefault();
});
/** Where the mouse is on screen, so the turret keeps aiming there as the view moves. */
let mouse: { x: number; y: number } | null = null;
window.addEventListener("mousemove", (event) => {
  if (drag) {
    drag.toX = event.clientX;
    drag.toY = event.clientY;
  }
  if (selecting) {
    selecting.toX = event.clientX;
    selecting.toY = event.clientY;
  }
  if (event.target !== canvas) return;
  mouse = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener("mouseleave", () => {
  mouse = null;
});
canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const zoom = tuning.zoom * (event.deltaY > 0 ? 0.92 : 1.08);
    tuning.zoom = Math.round(Math.max(0.35, Math.min(2, zoom)) * 100) / 100;
    saveTuning();
    if (!panel.hidden) buildPanel();
  },
  { passive: false },
);

function cargoText(ship: Ship): string {
  const space = sim.cargoSpace(ship);
  return space === Infinity ? "∞" : String(space);
}

/** The fuel burnt since the player's last dock, and the tanks it's out of: a reading, not a setting. */
function fuelText(): string {
  const burned = sim.ship.burned.toFixed(1);
  const tank = `${sim.ship.fuel.toFixed(1)}/${sim.fuelMax(sim.ship)}`;
  // Each tank on its own, so a leak shows as one of them running down.
  const tanks = tankMounts(sim.ship).map(({ mount }) => (sim.ship.tankFuel[mount.id] ?? 0).toFixed(1));
  const split = tanks.length > 1 ? ` (${tanks.join(" + ")})` : "";
  const low = sim.ship.fuel <= 0 ? " - no fuel, drifting" : "";
  return `Tank ${tank}${split}${low}. Burned since your last dock: ${burned}${tuning.fuel ? "" : " (fuel is off)"}`;
}

function partList(ship: Ship): string {
  const owned = [...PARTS, ...PROGRAM_PARTS].filter((part) => ship.parts.has(part.id) && !part.builtIn);
  return owned.length > 0 ? owned.map((part) => part.short).join(" ") : "none";
}

let lastTime = performance.now();
// A line's button points the destination where the speaker is going, as the news board's ore lines do.
const radio = new Radio(document.getElementById("chatter")!, (target) => sim.toggleDestination(target));
let accumulator = 0;
let fps = 60;
let hudTimer = 0;

/**
 * Whether the ship is at work, for the music: anything it did in the last little while counts,
 * auto-mining too, since it's the ship that's busy and not the hands. Shots carry no owner, so a
 * shot close by the ship is taken as its own.
 */
function updateMusic(paused: boolean, seconds: number): void {
  const { ship } = sim;
  const ore = sim.oreIn(ship);
  const busy =
    Math.hypot(ship.vx, ship.vy) > MUSIC_TIMING.crawl ||
    ship.firing.size > 0 ||
    ship.controls.fire ||
    sim.clickPilot.flying ||
    ore > oreBefore ||
    sim.events.some((event) => event.type === "shot" && Math.hypot(event.x - ship.x, event.y - ship.y) < SHIP_RADIUS * 4);
  oreBefore = ore;
  if (!paused) idleSeconds = busy ? 0 : idleSeconds + seconds;
  music.connect(audio.musicOutput());
  music.update({ atWork: idleSeconds < MUSIC_TIMING.workMemory, docked: sim.baseAt(ship) !== null, paused, seconds });
}

/** In the dev HUD beside the sway line: why the faces are still, in the order `beatNow` gives up. */
function swayOffReason(): string {
  if (!music.playing) return "no track playing";
  if (music.position === null) return "no audio position";
  if (audio.muted) return "muted";
  if (music.level <= 0) return "music volume at zero";
  return "no beat";
}

/**
 * What the radio faces sway to (docs/chatter-faces-sway-plan.md): the playing track's tempo and
 * its own position, so the dip lands on the beat. Nothing playing, muted or the music volume at
 * zero leaves the faces still. The OS's reduced-motion setting is deliberately not consulted: the
 * user turned it on and still wanted the faces moving, and the rest of the game moves regardless.
 */
function beatNow(): Beat | null {
  const track = music.playing;
  const position = music.position;
  if (!track || position === null || audio.muted || music.level <= 0) return null;
  return { bpm: track.bpm, position: position - (track.beat ?? 0) };
}

function frame(now: number): void {
  const paused = pausedNow();
  mindLog.hidden = !mindLogOn;
  if (mindLogOn) mindLog.textContent = mindLogText();
  botPanel.hidden = !botPlay && botSaid === null;
  if (!botPanel.hidden) botPanel.textContent = botPlay ? botPlay.status().join("\n") : botSaid;
  const seconds = Math.min(MAX_FRAME_SECONDS, (now - lastTime) / 1000);
  lastTime = now;
  if (seconds > 0) fps += (1 / seconds - fps) * 0.05;

  // Watch mode covers everything, for hours at a time: nothing under it is run or drawn.
  if (watch?.isOpen) {
    updateMusic(true, seconds);
    audio.setThrust(false);
    audio.setBeam(false);
    watch.update(seconds);
    requestAnimationFrame(frame);
    return;
  }
  // Timing the drawing: the game holds still, so the view it times is the one on screen.
  if (timingDraw) {
    updateMusic(true, seconds);
    audio.setThrust(false);
    audio.setBeam(false);
    requestAnimationFrame(frame);
    return;
  }
  // The reel covers the start menu's cards: no need to run them under it.
  if (reel?.isOpen) reel.update(seconds);
  else for (const demo of demos) demo.update(seconds);
  autosaveTimer -= seconds;
  if (autosaveTimer <= 0) {
    autosaveTimer = AUTOSAVE_SECONDS;
    autosave();
  }
  readControls(paused ? 0 : seconds);
  if (!botPlay) sim.ship.aim = mouse ? renderer.screenToWorld(mouse.x, mouse.y) : null;
  if (!paused) {
    accumulator += seconds * timeScale;
    while (accumulator >= TICK) {
      // The bot plays the ship before each step, where the game reads its own input.
      if (botPlay) {
        botPlay.step(sim);
        if (botPlay.end) {
          console.log(`bot: run over, ${botPlay.end}`);
          botSaid = botPlay.status().join("\n");
          botReport(botPlay);
          botPlay = null;
        }
      }
      sim.step();
      accumulator -= TICK;
    }
  }

  for (const event of sim.events) {
    if (event.type !== "chatter" || !sim.hears(event)) continue;
    radio.add(event, sim.ship);
    renderer.addPing(event);
    audio.beep(event.mayday);
  }
  radio.update(beatNow());
  renderer.addEvents(sim.events);
  audio.play(
    sim.events.filter(
      (event) => Math.hypot(event.x - sim.ship.x, event.y - sim.ship.y) < HEARING_DISTANCE,
    ),
  );
  updateMusic(paused || !inGame, seconds);
  sim.events.length = 0;
  audio.setThrust(!paused && sim.ship.firing.size > 0);
  audio.setBeam(!paused && sim.beams.some((beam) => beam.from === sim.ship));
  updateShop();
  updateDockPad();
  inventory().update();
  programs().update();
  renderer.drag = drag && {
    ...drag,
    dragged: Math.hypot(drag.toX - drag.fromX, drag.toY - drag.fromY) >= DRAG_PIXELS,
  };
  renderer.selectBox =
    selecting && Math.hypot(selecting.toX - selecting.fromX, selecting.toY - selecting.fromY) >= DRAG_PIXELS ? selecting : null;
  sim.screen = { halfWidth: window.innerWidth / 2 / tuning.zoom, halfHeight: window.innerHeight / 2 / tuning.zoom };
  // Real seconds, not the sped-up clock's, and only while the player is looking at the game.
  fade.update(sim, seconds, inGame && !paused && !chart.isOpen && !document.hidden);
  renderer.look = fade.look;
  // The mouse is passed along for the arrows' tooltips, which are drawn and so can't be hit
  // any other way: only while the game's own view is what's under the pointer.
  renderer.draw(sim, paused ? 1 : accumulator / TICK, paused ? 0 : seconds, paused || chart.isOpen ? null : mouse);
  // The sim wakes and sleeps around what the camera shows: the wreck, the pod's ride, the lead.
  sim.setView(renderer.viewArea());
  chart.draw(sim);
  flowPage?.update(seconds);

  hudTimer -= seconds;
  if (dev && hudTimer <= 0) {
    hudTimer = 0.1;
    if (fuelReadout) fuelReadout.textContent = fuelText();
    if (navReadout) navReadout.textContent = navText();
    // The base the player is docked at, or the nearest.
    const base = sim.shopBase();
    const speed = Math.hypot(sim.ship.vx, sim.ship.vy);
    // Ten bars, whatever the numbers: a blown-up ship has no tanks left, and fuel over nothing is Infinity.
    const bars = (share: number) => (Number.isFinite(share) ? Math.max(0, Math.min(10, share)) : 0);
    const hullBars = bars(Math.ceil((sim.ship.hull / hullMax(sim.ship.model)) * 10));
    // The tank, as a bar and a number, only while fuel is in play.
    const fuelBars = bars(Math.round((sim.ship.fuel / sim.fuelMax(sim.ship)) * 10));
    const fuelLine = tuning.fuel
      ? [`Fuel  [${"#".repeat(fuelBars)}${".".repeat(10 - fuelBars)}] ${sim.ship.fuel.toFixed(1)}/${sim.fuelMax(sim.ship)}${sim.ship.fuelCall !== null ? "  Out of fuel: calling for help" : sim.ship.fuel <= 0 ? "  NO FUEL: drifting" : ""}${sim.ship.fuelFrom ? "  Taking fuel" : ""}`]
      : [];
    // What the clouds are doing to the ship, while they're doing it (`docs/clouds-plan.md`, step 2).
    const cloudHere = sim.cloudsOn(sim.ship);
    const cloudLine = [
      cloudHere.dampening > 0 ? `Dampening ${Math.round(cloudHere.dampening * 100)}%` : "",
      cloudHere.nanites > 0 ? `Nanites ${Math.round(cloudHere.nanites * 100)}%` : "",
      cloudHere.grit > 0 ? `Micro asteroids ${Math.round(cloudHere.grit * 100)}%, safe under ${Math.round(sim.tuning.gritSpeed)}` : "",
      cloudHere.frozen > 0 ? `Frozen ${Math.round(cloudHere.frozen * 100)}%` : "",
      cloudHere.flammable > 0 ? `Flammable ${Math.round(cloudHere.flammable * 100)}%` : "",
      !sim.isDocked(sim.ship) && sim.fireHeatAt(sim.ship.x, sim.ship.y) > 0 ? "Burning!" : "",
    ].filter(Boolean);
    // Why the radio faces do or don't nod: the tempo they're swaying to, or what's stopping them.
    const beat = beatNow();
    hud.textContent = [
      ...(layoutNote ? [layoutNote] : []),
      `Speed ${Math.round(speed)}  (top ${Math.round(sim.stats.topSpeed)})`,
      `Spin  ${Math.round((sim.ship.spin * 180) / Math.PI)} deg/s  Retro ${sim.ship.parts.has("retro") ? (tuning.retro ? "ON" : "off") : "none"}`,
      `Hull  [${"#".repeat(hullBars)}${".".repeat(10 - hullBars)}]`,
      ...fuelLine,
      ...(cloudLine.length > 0 ? [`Cloud ${cloudLine.join("  ")}`] : []),
      `Ore   ${sim.oreIn(sim.ship)}/${cargoText(sim.ship)}  (best ${sim.stats.bestOre})  Credits ${sim.ship.credits}  Upkeep ${sim.ship.upkeep}`,
      `Parts ${partList(sim.ship)}  Weight ${sim.shipWeight(sim.ship).toFixed(2)}`,
      `${frameText()}${sim.isDocked() ? "  DOCKED" : ""}${botPlay ? `  BOT: ${botPlay.where}` : ""}${sim.ship.marked ? "  MARKED by pirates" : ""}${sim.ship.wanted ? "  WANTED by the station" : ""}${sim.clickPilot.active ? `  ${sim.clickPilot.isCourse ? "Course" : "Click order"}: ${sim.clickPilot.task}` : ""}${sim.isDocked() && sim.ship.hull < hullMax(sim.ship.model) && !sim.hasPartsFor(tuning.repairCost) ? "  No repairs: the station is out of parts" : ""}`,
      `Sway  ${beat ? `${beat.bpm} bpm @ ${beat.position.toFixed(1)}s` : swayOffReason()}`,
      `Rocks ${sim.rocks.length}  Wrecks ${sim.ship.wrecks}`,
      ...sim.drones.flatMap((drone, index) => {
        const { ship } = drone;
        const hull = Math.round((ship.hull / hullMax(ship.model)) * 100);
        return [
          `${ship.owner ? "YOURS " : ""}Wingman ${index + 1} ${drone.task} ${sim.oreIn(ship)}/${cargoText(ship)}  Hull ${hull}%  ${ship.owner ? `Earned ${ship.earned}` : `Credits ${ship.credits}`}  Trips ${ship.trips}  Wrecks ${ship.wrecks}  Upkeep ${ship.upkeep}`,
          `  Parts ${partList(ship)}  Weight ${sim.shipWeight(ship).toFixed(2)}`,
        ];
      }),
      ...(tuning.showTraffic
        ? sim.traffic.map(
            ({ ship, task }, index) =>
              `Traffic ${index + 1} ${ship.model} ${task} ${sim.oreIn(ship)}/${cargoText(ship)}  Hull ${Math.round((ship.hull / hullMax(ship.model)) * 100)}%  Credits ${ship.credits}  Trips ${ship.trips}  Wrecks ${ship.wrecks}`,
          )
        : []),
      ...(tuning.showTraffic
        ? sim.fighters.map(
            ({ ship, task }) =>
              `${ship.faction === "pirate" ? "Pirate" : "Defender"} ${task}  Hull ${Math.round((ship.hull / hullMax(ship.model)) * 100)}%  Ore ${sim.oreIn(ship)}  Wrecks ${ship.wrecks}`,
          )
        : []),
      ...(tuning.showTraffic
        ? [`${sim.baseName(base.id)} balance ${base.account.credits}  Ore held ${sim.oreCount(base.ore)}  Service parts held ${Math.floor(sim.partsHeld(base))}  Next blueprint ${sim.blueprintQueue(base)[0] ?? "none"}${sim.deposits.some((deposit) => deposit.base === base.id && !isBuilt(deposit.build)) ? "  Building deposit" : ""}  Lost traffic ${base.lostTraffic.length}  Pirate base ore ${sim.oreCount(sim.pirateOre)} credits ${Math.floor(sim.pirateCredits)} pirates ${sim.fighters.filter((pilot) => pilot.ship.faction === "pirate").length}/${sim.pirateCap}${sim.blackMarket ? `  Black market ${sim.blackMarket.stage}` : ""}`]
        : []),
      `FPS   ${Math.round(fps)}${paused ? "  PAUSED" : ""}`,
    ].join("\n");
  }

  requestAnimationFrame(frame);
}

/**
 * The layout named on the address, read the way the designer's Load reads one, and handed to the
 * designer so laying out and restarting use it. Its key differs from the start file's, so its games
 * start cold. Missing or unreadable, the shipped world plays, with its own saves, and the screen says so.
 */
async function loadNamedLayout(): Promise<void> {
  if (!layoutName || !designer) return;
  let world: World | null = null;
  try {
    const response = /^[\w-]+$/.test(layoutName) ? await fetch(`/__world?layout=${encodeURIComponent(layoutName)}`) : null;
    world = response?.ok ? parseWorld(await response.text()) : null;
  } catch {
    world = null;
  }
  if (!world) {
    layoutNote = `No layout ${layoutName}`;
    return;
  }
  layoutNote = `Layout ${layoutName}, cold start`;
  useSaveLayout(layoutName);
  designer.useWorld(world, layoutNote);
}

void loadNamedLayout().then(() => {
  buildPanel();
  layOut();
  showStart();
  requestAnimationFrame(frame);
  // `?dev&reel`: straight to the demo reel, past the start menu, to sit on a second screen.
  // With `&record=<scene id>` it records that scene for the phone first.
  const query = new URLSearchParams(location.search);
  if (dev && query.has("reel")) void openReel(query.get("record"));
  // `?dev&watch`: straight to watch mode, the same way. `&watch=<seed>` watches a seed again.
  else if (dev && query.has("watch")) void openWatch(query.get("watch"));
});

// Same commands a player uses, for automated tests and LLMs driving the game.
Object.assign(window, {
  game: {
    sim,
    restart,
    setTimeScale(scale: number) {
      timeScale = scale;
    },
    getFps: () => fps,
  },
});
