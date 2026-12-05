import { isTurretGun, wearLevel, mountsOf, tankCapacity, tweakMounts, type Module, type Mount, type MountId } from "./fitting";
import { canPlace, entryCells, fits, footprint, reachable, sticks, type GridSpec, type Placed } from "./grid";
import { isItem, partOf, PARTS, type PartId } from "./parts";
import { pickOf, tweaksOf, type ProgramTweak } from "./programs";
import { CARGO_TWEAKS, DRONE_TWEAKS, droneHull, fullCharges, hasCharges, itemDef } from "./items";
import { partIcon } from "./icons";
import { setTip } from "./tooltip";
import { drawVectorShip, hullPictureSpan } from "./shipArt";
import { dragging, makeDraggable, setDragHandlers, type DragAt, type DragPayload } from "./drag";
import type { BuyInto, ItemPlace, Sim, Spot } from "./sim";
import { blockSize, type LooseBlock } from "./looseBay";
import { shipNumbers } from "./shipNumbers";
import { shown } from "./shown";

/** One grid cell on screen, in pixels. */
const CELL = 24;
/** The blueprint's size on screen, in pixels. */
const PRINT = 240;
/** The ship art's unit: a ship radius in its own world units, for the mounts' port anchors. */
const ART_R = 12;
/** How far apart port labels are kept, in pixels. */
const PORT_GAP = 26;

function condition(module: Module): string {
  const level = wearLevel(module.part, module.wear);
  if (level === "destroyed") return " (destroyed)";
  if (level === "broken") return " (broken, not working)";
  if (level === "damaged") return ` (damaged, ${Math.round(module.wear * 100)}% worn)`;
  if (module.wear > 0) return ` (${Math.round(module.wear * 100)}% worn)`;
  return "";
}

/** The icon an item shows on a grid tile: a larger one the larger the item, up to its shorter side. */
function tileIconSize(w: number, h: number): number {
  return Math.max(14, Math.min(w, h) * CELL - 8);
}

/** A module's look on screen: its class for damaged, broken and destroyed. */
function wearClass(module: Module): string {
  const level = wearLevel(module.part, module.wear);
  return level === "fine" ? "" : ` ${level}`;
}

type Selected = { kind: "item"; place: ItemPlace } | null;

/**
 * The ship screen (I) and the locker screen (L). The ship is a blueprint: the hull drawn large
 * with a port on each mount, and the bay as a grid with its entry cell marked (programs have
 * their own screen, K). The locker at the base is a grid too. In a dock, everything can
 * be dragged (R turns what's held) or clicked for its buttons; out in space the screens show.
 */
export class Inventory {
  showShip = false;
  showLocker = false;
  private state = "";
  private selected: Selected = null;
  /** Why the last move was refused, shown until the next one. */
  private message = "";
  /** The ports on the blueprint, by mount, while the screen is up. */
  private ports = new Map<MountId, HTMLElement>();
  /** The footprint shown where a dragged item would land. */
  private preview: HTMLDivElement | null = null;
  /** The open tweak menu, if any. */
  private menu: HTMLDivElement | null = null;
  /** The loose blocks on the bay grids, each with its tile, moved to where it is every frame. */
  private looseTiles: { tile: HTMLDivElement; block: LooseBlock }[] = [];


  constructor(
    private readonly box: HTMLDivElement,
    readonly sim: Sim,
  ) {
    setDragHandlers({
      start: (payload) => this.dragStart(payload),
      hover: (payload, at) => this.dragHover(payload, at),
      drop: (payload, at) => this.dragDrop(payload, at),
      end: () => this.dragEnd(),
    });
    // A click anywhere else puts the tweak menu away.
    document.addEventListener("pointerdown", (event) => {
      if (this.menu && !this.menu.contains(event.target as Node)) this.closeTweaks();
    });
  }

  toggleShip(): void {
    this.showShip = !this.showShip;
    this.sim.discovered.add("used:inventory");
  }

  toggleLocker(): void {
    this.showLocker = !this.showLocker;
    this.sim.discovered.add("used:locker");
  }

  openBoth(): void {
    this.showShip = this.showLocker = true;
    this.sim.discovered.add("used:inventory");
    this.sim.discovered.add("used:locker");
  }

  close(): void {
    this.showShip = this.showLocker = false;
    this.closeTweaks();
  }

  /** Rebuilds the screen when what it shows has changed. Never mid-drag. */
  update(): void {
    if (dragging()) return;
    this.rebuild();
    this.moveLoose();
  }

  /** Puts each loose block's tile where the block is now, turned as it is. */
  private moveLoose(): void {
    for (const { tile, block } of this.looseTiles) {
      const { w, h } = blockSize(block.module);
      tile.style.left = `${(block.x - w / 2) * CELL}px`;
      tile.style.top = `${(block.y - h / 2) * CELL}px`;
      tile.style.transform = `rotate(${block.angle}rad)`;
    }
  }

  /** Rebuilds the screen when what it shows has changed. */
  private rebuild(): void {
    const { sim } = this;
    const { ship } = sim;
    const base = sim.baseAt();
    const open = this.showShip || this.showLocker;
    const state = open
      ? JSON.stringify([
          this.showShip,
          this.showLocker,
          this.selected,
          this.message,
          base?.id,
          ship.fit,
          // A gun starting or ending a reload shows it.
          [...ship.reloads.keys()],
          ship.hold,
          // What's loose, not where: it moves every frame, and only the tiles follow it.
          ship.loose.map((block) => `${block.bay} ${block.module.part}`),
          ship.programs,
          [...ship.software],
          ship.tweaks,
          ship.credits,
          // The fuel, to the unit the screen shows it in, so burning it doesn't rebuild every frame.
          Math.round(ship.fuel),
          base ? sim.lockerAt(base) : null,
          base ? sim.storageFree(base) : null,
          base ? sim.oreRefusal(base) : null,
          // The dev switch changes what the screen lets you do in flight.
          sim.tuning.fitAnywhere,
          // The designer can change a part's icon in place: it reaches a screen already open.
          PARTS.map((part) => part.icon.glyph + (part.icon.mark ?? "")).join(),
        ])
      : "closed";
    if (state === this.state) return;
    this.state = state;
    this.box.hidden = !open;
    // The screen going away takes its menu with it.
    if (!open) {
      this.closeTweaks();
      return;
    }
    this.ports.clear();
    this.preview = null;
    this.looseTiles = [];
    this.box.replaceChildren(this.statusBar());
    const columns = document.createElement("div");
    columns.className = "columns";
    if (this.showShip) columns.append(this.shipColumn(), this.bayColumn());
    if (this.showLocker) columns.append(this.lockerColumn());
    this.box.append(columns);
  }

  /** In a dock. Only here can things be bought, sold and kept in a locker. */
  private get docked(): boolean {
    return this.sim.baseAt() !== null;
  }

  /**
   * Where fitting happens: in a dock, or anywhere in flight with the dev switch on. In flight the
   * bay stands in for the locker: what comes off a mount goes there, or the move is refused.
   */
  private get fits(): boolean {
    return this.docked || this.sim.tuning.fitAnywhere;
  }

  private redraw(): void {
    this.state = "";
  }

  private heading(text: string): HTMLHeadingElement {
    const h = document.createElement("h2");
    h.textContent = text;
    return h;
  }

  private note(text: string): HTMLParagraphElement {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }

  private button(text: string, act: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.textContent = text;
    button.addEventListener("click", () => {
      act();
      button.blur();
      this.redraw();
    });
    return button;
  }

  /** Why a move was refused, or what's selected and its buttons, or how it all works. */
  private statusBar(): HTMLDivElement {
    const bar = document.createElement("div");
    bar.className = "status";
    if (this.message) {
      bar.classList.add("refused");
      bar.textContent = this.message;
      return bar;
    }
    const item = this.selected ? this.sim.itemAt(this.sim.ship, this.selected.place) : null;
    if (this.selected && item) {
      const label = document.createElement("span");
      label.textContent = `${partOf(item.part).label}${condition(item)}`;
      bar.append(label, ...this.actionsFor(this.selected.place, item), this.button("x", () => (this.selected = null)));
      return bar;
    }
    this.selected = null;
    bar.textContent = this.docked
      ? "Drag things to move them, R turns what you hold. Click one for its buttons, shift click sells it. Drop on the shop to sell."
      : this.fits
        ? "Fitting works here: the bay is the only place a part can go, and there's no selling in flight."
        : "Fitting, loading and storing are done in a dock.";
    return bar;
  }

  /** The buttons for what's selected: the click way of doing what a drag does. */
  private actionsFor(place: ItemPlace, item: Module): HTMLButtonElement[] {
    const { sim } = this;
    const { ship } = sim;
    const act = (text: string, change: () => boolean) =>
      this.button(text, () => {
        if (change()) this.selected = null;
        else this.message = this.refusal({ from: "item", place, module: item, turned: false, grab: { x: 0, y: 0 } }, null);
      });
    if (!this.fits) return place.at === "hold" ? [act("Drop", () => sim.dropItem(ship, place.index))] : [];
    const out: HTMLButtonElement[] = [];
    // An item isn't a module: nothing to fit.
    if (place.at !== "mount" && !isItem(item.part)) out.push(act("Fit", () => sim.fitItem(ship, place)));
    if (place.at !== "mount" && droneHull(item.part)) out.push(act("To drone bay", () => sim.droneIn(ship, place)));
    if (place.at !== "hold") out.push(act("To bay", () => sim.toHold(ship, place)));
    // The locker and the shop belong to a station.
    if (this.docked && place.at !== "locker") out.push(act("To locker", () => sim.toLocker(ship, place)));
    if (place.at !== "mount") {
      const placed = place.at === "hold" ? ship.hold[place.index] : sim.lockerAt(sim.baseAt()!).items[place.index];
      const turned: Spot = { x: placed.x, y: placed.y, turned: !placed.turned, ...(placed.bay !== undefined ? { bay: placed.bay } : {}) };
      out.push(act("Turn", () => (place.at === "hold" ? sim.toHold(ship, place, turned) : sim.toLocker(ship, place, turned))));
      if (this.docked) out.push(this.button(`Sell ${sim.moduleValue(item, sim.baseAt())}`, () => this.sellAt(place, item)));
      // In flight a bay item can still be thrown out to drift.
      else if (place.at === "hold") out.push(act("Drop", () => sim.dropItem(ship, place.index)));
    } else if (this.docked && !partOf(item.part).builtIn) out.push(act(`Sell ${sim.moduleValue(item, sim.baseAt())}`, () => sim.sellPart(ship, item.part)));
    return out;
  }

  /**
   * Sells what's in the bay or the locker: the Sell button and a shift click make the same sale,
   * and the message line says why when the station won't take it.
   */
  private sellAt(place: ItemPlace, module: Module): void {
    const { sim } = this;
    if (sim.sellItem(sim.ship, place)) {
      this.message = "";
      this.selected = null;
    } else this.message = sim.sellRefused ?? this.refusal({ from: "item", place, module, turned: false, grab: { x: 0, y: 0 } }, null);
    this.redraw();
  }

  // The ship: blueprint and ports.

  private shipColumn(): HTMLDivElement {
    const { sim } = this;
    const { ship } = sim;
    const column = document.createElement("div");
    column.className = "column";
    column.append(this.heading(`Ship - ${ship.model}`));
    for (const line of shipNumbers(sim.accountOf(ship).credits, ship.fuel, sim.fuelMax(ship), sim.tuning.fuel)) {
      column.append(this.note(line));
    }
    const print = document.createElement("div");
    print.className = "blueprint";
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PRINT;
    const ctx = canvas.getContext("2d");
    // The picture's room comes from the hull's own outline and mounts, so a bigger hull draws
    // smaller rather than spilling out of the blueprint.
    const scale = PRINT / hullPictureSpan(ship.model);
    if (ctx) {
      // Nose up.
      ctx.translate(PRINT / 2, PRINT / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.scale(scale, scale);
      // Its tanks, at how full they are: out of play they aren't drawn at all, as in the game.
      const capacity = tankCapacity(ship);
      drawVectorShip(ctx, ship, [111, 122, 140], sim.tuning.fuel ? (capacity > 0 ? ship.fuel / capacity : 0) : null);
    }
    print.append(canvas);
    const mounts = mountsOf(ship).filter((mount) => !mount.decal && (ship.fit[mount.id] || !isTurretGun(mount.id)));
    const spots = this.portSpots(mounts, scale);
    const lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    lines.setAttribute("width", String(PRINT));
    lines.setAttribute("height", String(PRINT));
    lines.classList.add("leaders");
    print.append(lines);
    mounts.forEach((mount, i) => {
      const { x, y, ax, ay } = spots[i];
      const leader = document.createElementNS("http://www.w3.org/2000/svg", "line");
      leader.setAttribute("x1", String(ax));
      leader.setAttribute("y1", String(ay));
      leader.setAttribute("x2", String(x));
      leader.setAttribute("y2", String(y));
      lines.append(leader);
      print.append(this.port(mount, x, y));
    });
    column.append(print);
    // Programs have a screen of their own.
    column.append(this.note("Programs: K"));
    return column;
  }

  /**
   * Where each mount's port goes on the blueprint: at the mount, pushed apart from the others
   * so none overlap, with the mount's own spot kept for the leader line.
   */
  private portSpots(mounts: Mount[], scale: number): { x: number; y: number; ax: number; ay: number }[] {
    const anchors = mounts.map((mount) => ({ ax: PRINT / 2 + mount.y * ART_R * scale, ay: PRINT / 2 - mount.x * ART_R * scale }));
    const spots = anchors.map(({ ax, ay }, i) => ({ x: ax + (i % 3) * 0.1, y: ay + (i % 2) * 0.1, ax, ay }));
    for (let round = 0; round < 80; round++) {
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          const a = spots[i];
          const b = spots[j];
          // Labels are wider than tall: keep them apart more across than down.
          const dx = (b.x - a.x) / 1.8;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy) || 0.01;
          if (distance >= PORT_GAP) continue;
          const push = (PORT_GAP - distance) / 2;
          a.x -= (dx / distance) * push * 1.8;
          a.y -= (dy / distance) * push;
          b.x += (dx / distance) * push * 1.8;
          b.y += (dy / distance) * push;
        }
      }
      for (const spot of spots) {
        spot.x = Math.max(30, Math.min(PRINT - 30, spot.x));
        spot.y = Math.max(10, Math.min(PRINT - 10, spot.y));
      }
    }
    return spots;
  }

  private port(mount: Mount, x: number, y: number): HTMLDivElement {
    const { sim } = this;
    const { ship } = sim;
    const module = ship.fit[mount.id];
    const port = document.createElement("div");
    port.className = `port${module ? wearClass(module) : " empty"}`;
    port.style.left = `${x}px`;
    port.style.top = `${y}px`;
    if (module) {
      const part = partOf(module.part);
      port.append(partIcon(part, 18));
      // A gun with a box of its own shows its rounds as a box tile does (`docs/gun-box-plan.md`),
      // dims while it reloads, and greys out with a 0 only when it's dry: none in it, none to load.
      const boxed = part.consumes !== undefined && hasCharges(part.consumes.item);
      const dry = part.consumes !== undefined && !this.sim.hasRounds(this.sim.ship, mount);
      const share = this.sim.reloadShare(this.sim.ship, mount.id);
      const reloading = share !== null;
      if (dry) port.classList.add("dry");
      if (reloading) {
        // A sweep that clears as the box seats, picked up where the reload already is.
        const total = Math.max(0.01, this.sim.tuning.reloadSeconds);
        port.classList.add("reloading");
        port.style.setProperty("--reload", `${total}s`);
        port.style.setProperty("--reload-done", `${-share * total}s`);
      }
      if (boxed || dry) {
        const rounds = document.createElement("span");
        rounds.className = "rounds";
        rounds.textContent = String(this.sim.loadedIn(module));
        port.append(rounds);
      }
      const full = boxed ? fullCharges(part.consumes!.item, this.sim.tuning) : 0;
      const ammoLine = dry ? "\nOut of ammo" : reloading ? "\nReloading from the bay" : boxed ? `\n${this.sim.loadedIn(module)} of ${full} rounds` : "";
      const bay = part.bay !== undefined;
      const drones = part.kind === "droneBay";
      if (drones) this.dronesOn(port, mount, module);
      setTip(port, () => `${mount.name}: ${part.label}${condition(module)}${ammoLine}${drones ? this.dronesLine(mount, module) : ""}${bay || drones ? "\nRight click for the bay's settings" : ""}`);
      if (bay) this.cargoMenuOn(port);
      if (drones) this.droneMenuOn(port);
    } else {
      port.textContent = "+";
      setTip(port, () => `${mount.name}: empty. Takes ${mount.types.join(", ")}`);
    }
    if (this.fits) port.dataset.drop = `mount:${mount.id}`;
    this.ports.set(mount.id, port);
    if (!module) return port;
    const place: ItemPlace = { at: "mount", mount: mount.id };
    if (this.isSelected(place)) port.classList.add("selected");
    port.addEventListener("click", () => this.select(place));
    if (this.fits) makeDraggable(port, () => ({ from: "item", place, module, turned: false, grab: this.centre(module, false) }), partOf(module.part).label);
    return port;
  }

  /**
   * A drone bay's drones on its port (`docs/drone-bay-plan.md`): each aboard as its icon, dimmed
   * while it fills from your tanks, dragged out to the bay grid or the locker where fitting works.
   */
  private dronesOn(port: HTMLElement, mount: Mount, module: Module): void {
    const { sim } = this;
    (module.drones ?? []).forEach((entry, index) => {
      const icon = partIcon(partOf(entry.item), 14);
      icon.classList.add("drone");
      if (sim.tuning.fuel && entry.fuel < sim.droneTankOf(entry.item) - 1e-6) icon.classList.add("filling");
      port.append(icon);
      if (!this.fits) return;
      // Its own drag, not the bay's.
      icon.addEventListener("pointerdown", (event) => event.stopPropagation());
      const dragged: Module = { part: entry.item, wear: entry.wear };
      makeDraggable(icon, () => ({ from: "drone", mount: mount.id, index, module: dragged }), partOf(entry.item).label);
    });
    const out = sim.dronesOutOf(sim.ship, mount.id).length;
    if (out > 0) {
      const away = document.createElement("span");
      away.className = "rounds";
      away.textContent = `+${out}`;
      port.append(away);
    }
  }

  /** The tooltip's lines for a drone bay: each drone aboard with its fuel, how many are out, and the room left. */
  private dronesLine(mount: Mount, module: Module): string {
    const { sim } = this;
    const lines = (module.drones ?? []).map((entry) => {
      const name = itemDef(entry.item)?.name ?? partOf(entry.item).label;
      const fuel = sim.tuning.fuel ? `: fuel ${entry.fuel.toFixed(1)} of ${sim.droneTankOf(entry.item)}` : "";
      return `\n${name}${fuel}`;
    });
    const out = sim.dronesOutOf(sim.ship, mount.id).length;
    const room = sim.droneRoom(sim.ship, mount.id);
    return `${lines.join("")}${out > 0 ? `\n${out} out` : ""}${room > 0 ? `\nRoom for ${room} more` : ""}\nV sends them out and calls them in`;
  }

  /** Right click on a drone bay's port opens its settings: the Fuel reserve. */
  private droneMenuOn(element: HTMLElement): void {
    element.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.openTweaks(DRONE_TWEAKS, event.clientX, event.clientY, "Drone bay");
    });
  }

  /** Right click on a cargo bay (its port, or the bay's heading) opens the bay's settings: Sell ore and Keep ammo boxes. */
  private cargoMenuOn(element: HTMLElement): void {
    element.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.openTweaks(CARGO_TWEAKS, event.clientX, event.clientY, "Cargo bay");
    });
  }

  /**
   * The tweak menu for the cargo bay (`cargo`): a row of buttons for each tweak,
   * the current pick lit.
   */
  private openTweaks(id: string, clientX: number, clientY: number, label: string): void {
    this.closeTweaks();
    const { ship } = this.sim;
    const menu = document.createElement("div");
    menu.id = "tweakmenu";
    const title = document.createElement("b");
    title.textContent = label;
    menu.append(title);
    const tweaks = tweaksOf(id);
    if (tweaks.length === 0) {
      const note = document.createElement("span");
      note.textContent = id === CARGO_TWEAKS || id === DRONE_TWEAKS ? "The bay has no settings." : "This program has no tweaks.";
      menu.append(note);
    }
    for (const tweak of tweaks) {
      // A tweak that repeats per mount is a row for each mount it covers: "Fires: Turret gun".
      if (tweak.each) {
        const mounts = tweakMounts(ship, tweak);
        if (mounts.length === 0) {
          const note = document.createElement("span");
          note.textContent = `${tweak.name}: ${tweak.each === "gun" ? "No guns fitted" : "Nothing it applies to is fitted"}`;
          menu.append(note);
        }
        for (const mount of mounts) menu.append(this.tweakRow(id, tweak, `${tweak.name}: ${mount.name}`, mount.id, clientX, clientY, label));
        continue;
      }
      menu.append(this.tweakRow(id, tweak, tweak.name, undefined, clientX, clientY, label));
    }
    document.body.append(menu);
    // Keeps the whole menu on the screen, wherever the click was.
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(clientX, window.innerWidth - box.width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(clientY, window.innerHeight - box.height - 8))}px`;
    this.menu = menu;
  }

  /** One row of the tweak menu: its name and a button for each option, the current pick lit. */
  private tweakRow(id: string, tweak: ProgramTweak, label: string, mount: MountId | undefined, clientX: number, clientY: number, title: string): HTMLElement {
    const { ship } = this.sim;
    const row = document.createElement("div");
    row.className = "tweak";
    const name = document.createElement("span");
    name.textContent = label;
    row.append(name);
    const picked = pickOf(ship.tweaks, id, tweak.id, mount);
    for (const option of tweak.options) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = option.name;
      if (option.id === picked) button.className = "on";
      button.addEventListener("click", () => {
        if (id === CARGO_TWEAKS) this.sim.setCargoTweak(ship, tweak.id, option.id);
        else if (id === DRONE_TWEAKS) this.sim.setDroneTweak(ship, tweak.id, option.id);
        else this.sim.setTweak(ship, id as PartId, tweak.id, option.id, mount);
        this.openTweaks(id, clientX, clientY, title);
        this.redraw();
      });
      row.append(button);
    }
    return row;
  }

  private closeTweaks(): void {
    this.menu?.remove();
    this.menu = null;
  }

  // The bay and the locker: grids.

  private bayColumn(): HTMLDivElement {
    const { sim } = this;
    const { ship } = sim;
    const column = document.createElement("div");
    column.className = "column";
    const bays = sim.bays(ship);
    // The bay's own boxes: the guns show theirs on their ports.
    const rounds = sim.bayCharges(ship);
    const ammo = rounds > 0 || sim.consumedBy(ship).length > 0 ? `, ${rounds} rounds` : "";
    const word = bays.length > 1 ? "Bays" : "Bay";
    const bayHeading = this.heading(bays.length > 0 ? `${word} - ${sim.oreIn(ship)} ore, room for ${sim.cargoSpace(ship)}${ammo}` : "Bay - none fitted");
    setTip(bayHeading, () => "Right click for the bay's settings: Sell ore and Keep ammo boxes");
    this.cargoMenuOn(bayHeading);
    column.append(bayHeading);
    if (bays.length === 0) {
      column.append(this.note("Without a working bay the ship carries nothing."));
      return column;
    }
    // Each bay its own grid, side by side, front to back.
    const row = document.createElement("div");
    row.className = "bays";
    const names = new Map(mountsOf(ship).map((mount) => [mount.id, mount.name]));
    let blocked = 0;
    let sealed = false;
    for (const { mount, grid } of bays) {
      const items = ship.hold.flatMap((item, index): [Placed, number][] => (item.bay === mount ? [[item, index]] : []));
      const packed = items.map(([item]) => item);
      const free = reachable(grid, packed).size;
      const empty = grid.w * grid.h - packed.reduce((sum, item) => sum + footprint(item).w * footprint(item).h, 0);
      if (free === 0) blocked++;
      else if (free < empty) sealed = true;
      const cell = document.createElement("div");
      if (bays.length > 1) cell.append(this.note(names.get(mount) ?? mount));
      const view = this.gridView("hold", grid, items, mount);
      for (const block of sim.looseIn(ship, mount)) view.append(this.looseTile(block));
      cell.append(view);
      row.append(cell);
    }
    column.append(row);
    if (ship.loose.length > 0) {
      const clogged = blocked < bays.length && !sim.intakeOpen(ship) ? " They clog the way in now." : "";
      column.append(this.note(`Lit blocks are loose.${clogged} Click one to place it${this.fits ? ", or drag it" : ""}; a burn shakes them about.`));
    }
    if (blocked === bays.length) column.append(this.note(bays.length > 1 ? "Every entry is blocked: no ore can come in." : "The entry is blocked: no ore can come in."));
    else if (blocked > 0) column.append(this.note("A bay's entry is blocked: ore goes to the others."));
    if (sealed) column.append(this.note("Shaded cells are sealed off from the entry: ore can't reach them."));
    return column;
  }

  private lockerColumn(): HTMLDivElement {
    const { sim } = this;
    const column = document.createElement("div");
    column.className = "column";
    const base = sim.baseAt();
    if (!base) {
      const kept = [...sim.lockers].filter(([, { items }]) => items.length > 0).map(([id, { items }]) => `${sim.baseName(id)} (${items.length})`);
      column.append(this.heading("Locker"), this.note(kept.length > 0 ? `Not docked. You have things kept at ${kept.join(", ")}.` : "Not docked. Every base has a locker for you."));
      return column;
    }
    const locker = sim.lockerAt(base);
    const grid = sim.lockerGrid(locker);
    column.append(this.heading(`Locker at ${sim.baseName(base.id)}`), this.gridView("locker", grid, locker.items.map((item, index): [Placed, number] => [item, index])));
    const free = Math.max(0, sim.storageFree(base));
    column.append(this.note(`The station has ${shown(free)} cells of storage free.`));
    // A station that won't buy ore says so here too (`docs/starter-system-plan.md`, step 5).
    const refusal = sim.oreRefusal(base);
    if (refusal) column.append(this.note(`Not buying ore: ${refusal}. Your ore stays aboard.`));
    if (free >= sim.tuning.lockerWidth) {
      column.append(
        this.button(`Buy a row: ${sim.tuning.lockerRowPrice} credits`, () => {
          this.message = sim.buyLockerRow() ? "" : "Not enough credits";
        }),
      );
    }
    return column;
  }

  /**
   * A bay or locker grid: its cells, the entry and sealed pockets in a bay, and the items on it,
   * each with its index in the hold or locker. A bay's grid names its mount.
   */
  private gridView(kind: "hold" | "locker", spec: GridSpec, entries: [Placed, number][], bay?: MountId): HTMLDivElement {
    const view = document.createElement("div");
    view.className = "grid";
    view.style.width = `${spec.w * CELL}px`;
    view.style.height = `${spec.h * CELL}px`;
    if (kind === "hold" ? this.fits : this.docked) view.dataset.drop = kind;
    if (bay !== undefined) view.dataset.bay = bay;
    const items = entries.map(([item]) => item);
    if (spec.entry) {
      const packed = items;
      const open = reachable(spec, packed);
      const taken = new Set(packed.flatMap((item) => [...cellKeys(spec, item)]));
      for (let k = 0; k < spec.w * spec.h; k++) {
        if (open.has(k) || taken.has(k)) continue;
        view.append(this.block("pocket", k % spec.w, Math.floor(k / spec.w), 1, 1));
      }
      for (const cell of entryCells(spec)) {
        const entry = this.block("entry", cell.x, cell.y, 1, 1);
        setTip(entry, () => "The entry: everything comes in through here");
        view.append(entry);
      }
    }
    entries.forEach(([item, index]) => {
      const place: ItemPlace = { at: kind, index };
      const { w, h } = footprint(item);
      const tile = this.block(`item${wearClass(item.module)}`, item.x, item.y, w, h);
      const part = partOf(item.module.part);
      tile.append(partIcon(part, tileIconSize(w, h)));
      const charged = hasCharges(item.module.part);
      if (charged) {
        const rounds = document.createElement("span");
        rounds.className = "rounds";
        rounds.textContent = String(this.sim.chargesIn(item.module));
        tile.append(rounds);
      }
      setTip(tile, () => {
        const lines = [`${part.label}${condition(item.module)}`];
        if (charged) lines.push(`${this.sim.chargesIn(item.module)} of ${fullCharges(item.module.part, this.sim.tuning)} rounds`);
        if (this.docked) lines.push(`Sell value ${this.sim.moduleValue(item.module, this.sim.baseAt())} credits. Shift click sells it`);
        return lines.join("\n");
      });
      if (this.isSelected(place)) tile.classList.add("selected");
      // Shift click sells it: the quick way, without picking it up first.
      tile.addEventListener("click", (event) => {
        if (this.docked && event.shiftKey) this.sellAt(place, item.module);
        else this.select(place);
      });
      if (this.fits) {
        let grab = this.centre(item.module, item.turned);
        // Held where it was picked up, so it lands the way it's carried.
        tile.addEventListener("pointerdown", (event) => {
          const rect = tile.getBoundingClientRect();
          grab = { x: Math.floor((event.clientX - rect.left) / CELL), y: Math.floor((event.clientY - rect.top) / CELL) };
        });
        makeDraggable(tile, () => ({ from: "item", place, module: item.module, turned: item.turned, grab }), part.label);
      }
      view.append(tile);
    });
    return view;
  }

  /**
   * A loose block's tile (`docs/cargo-bays-plan.md`, step 2): lit, and moved where the block is
   * every frame. A click places it; docked, it can be dragged as any item can.
   */
  private looseTile(block: LooseBlock): HTMLDivElement {
    const { sim } = this;
    const { w, h } = blockSize(block.module);
    const tile = this.block(`item loose${wearClass(block.module)}`, block.x - w / 2, block.y - h / 2, w, h);
    const part = partOf(block.module.part);
    tile.append(partIcon(part, tileIconSize(w, h)));
    setTip(tile, () => `${part.label}${condition(block.module)}, loose. Click to place it`);
    tile.addEventListener("click", () => {
      const index = sim.ship.loose.indexOf(block);
      this.message = index >= 0 && sim.placeLoose(sim.ship, index) ? "" : "No spot where it sticks";
      this.redraw();
    });
    if (this.fits) {
      makeDraggable(tile, () => ({ from: "item", place: { at: "loose", index: sim.ship.loose.indexOf(block) }, module: block.module, turned: false, grab: this.centre(block.module, false) }), part.label);
    }
    this.looseTiles.push({ tile, block });
    return tile;
  }

  private block(className: string, x: number, y: number, w: number, h: number): HTMLDivElement {
    const block = document.createElement("div");
    block.className = className;
    block.style.left = `${x * CELL}px`;
    block.style.top = `${y * CELL}px`;
    block.style.width = `${w * CELL}px`;
    block.style.height = `${h * CELL}px`;
    return block;
  }

  /** The cell of an item's footprint to hold it by: its middle. */
  private centre(module: Module, turned: boolean): { x: number; y: number } {
    const { w, h } = footprint({ module, turned });
    return { x: Math.floor((w - 1) / 2), y: Math.floor((h - 1) / 2) };
  }

  private isSelected(place: ItemPlace): boolean {
    return JSON.stringify(this.selected?.place) === JSON.stringify(place);
  }

  private select(place: ItemPlace): void {
    this.selected = this.isSelected(place) ? null : { kind: "item", place };
    this.message = "";
    this.redraw();
  }

  // Dragging.

  /** The module a payload would put on a grid. */
  private moduleOf(payload: DragPayload): Module | null {
    if (payload.from === "shop") return { part: payload.part, wear: 0 };
    if (payload.from === "item" || payload.from === "drone") return payload.module;
    return null;
  }

  /** Where on a grid the held item would land, from where the pointer is. */
  private spotAt(view: HTMLElement, payload: DragPayload, at: DragAt): Spot | null {
    const module = this.moduleOf(payload);
    if (!module) return null;
    const rect = view.getBoundingClientRect();
    const cx = Math.floor((at.x - rect.left) / CELL);
    const cy = Math.floor((at.y - rect.top) / CELL);
    const grab = payload.from === "item" && at.turned === payload.turned ? payload.grab : this.centre(module, at.turned);
    const spot: Spot = { x: cx - grab.x, y: cy - grab.y, turned: at.turned };
    if (view.dataset.bay !== undefined) spot.bay = view.dataset.bay;
    return spot;
  }

  /** What dropping here would do, or null if nothing. */
  private action(payload: DragPayload, at: DragAt): (() => boolean) | null {
    const drop = at.target?.dataset.drop;
    if (!drop) return null;
    const { sim } = this;
    const { ship } = sim;
    if (drop.startsWith("mount:")) {
      const mount = drop.slice("mount:".length);
      if (payload.from === "shop") return () => sim.buyPart(ship, payload.part, { at: "mount", mount });
      // A drone goes into a drone bay, not onto a mount.
      if (payload.from === "item" && droneHull(payload.module.part)) return () => sim.droneIn(ship, payload.place, mount);
      if (payload.from === "item") return () => sim.fitItem(ship, payload.place, mount);
      return null;
    }
    if (drop === "hold" || drop === "locker") {
      const spot = this.spotAt(at.target!, payload, at);
      if (!spot) return null;
      if (payload.from === "shop") return () => sim.buyPart(ship, payload.part, { at: drop, spot } as BuyInto);
      if (payload.from === "drone") return () => sim.droneOut(ship, payload.mount, payload.index, drop, spot);
      if (payload.from !== "item") return null;
      return drop === "hold" ? () => sim.toHold(ship, payload.place, spot) : () => sim.toLocker(ship, payload.place, spot);
    }
    if (drop === "shop" && payload.from === "item") {
      const { place, module } = payload;
      return place.at === "mount" ? () => sim.sellPart(ship, module.part) : () => sim.sellItem(ship, place);
    }
    return null;
  }

  /** Lights up the mounts the held item can go on, and dims the rest. */
  private dragStart(payload: DragPayload): void {
    this.message = "";
    for (const [mount, port] of this.ports) {
      const act = this.action(payload, { target: port, x: 0, y: 0, turned: false });
      const legal = act !== null && this.sim.dryRun(this.sim.ship, act);
      port.classList.add(legal ? "legal" : "dim");
      if (payload.from === "item" && payload.place.at === "mount" && payload.place.mount === mount) port.classList.add("lifted");
    }
  }

  /** Over a grid, shows where the held item would land: green if it can, red if not. */
  private dragHover(payload: DragPayload, at: DragAt): void {
    const view = at.target;
    const grid = view && (view.dataset.drop === "hold" || view.dataset.drop === "locker") ? view : null;
    const module = this.moduleOf(payload);
    if (!grid || !module) {
      this.preview?.remove();
      this.preview = null;
      return;
    }
    const spot = this.spotAt(grid, payload, at)!;
    const { w, h } = footprint({ module, turned: spot.turned });
    const act = this.action(payload, at);
    const legal = act !== null && this.sim.dryRun(this.sim.ship, act);
    const preview = this.block(`preview ${legal ? "ok" : "bad"}`, spot.x, spot.y, w, h);
    this.preview?.remove();
    grid.append(preview);
    this.preview = preview;
  }

  private dragDrop(payload: DragPayload, at: DragAt): void {
    const act = this.action(payload, at);
    if (!act) return;
    if (act()) {
      this.message = "";
      this.selected = null;
    } else this.message = this.refusal(payload, at);
  }

  private dragEnd(): void {
    this.preview?.remove();
    this.preview = null;
    this.redraw();
  }

  /** Why a move was refused, in words. */
  private refusal(payload: DragPayload, at: DragAt | null): string {
    const { sim } = this;
    const { ship } = sim;
    if (payload.from === "shop") return sim.buyRefused ?? "It can't go there";
    if (payload.from !== "item") return "It can't go there";
    const { place, module } = payload;
    if (place.at === "mount" && ((module.drones?.length ?? 0) > 0 || sim.dronesOutOf(ship, place.mount).length > 0)) return "A drone bay comes off only empty, with its drones home";
    if (droneHull(module.part) && at?.target?.dataset.drop?.startsWith("mount:")) return "A drone goes into a drone bay with room";
    if (place.at === "hold") {
      const floating = sim.floatingWithout(ship, place.index);
      const staying = at?.target?.dataset.drop === "hold";
      if (floating.length > 0 && !staying) return `Taking it out would leave your ${floating.map((each) => partOf(each.part).label.toLowerCase()).join(" and ")} floating`;
    }
    const drop = at?.target?.dataset.drop;
    if (drop === "hold" && at) {
      const spot = this.spotAt(at.target!, payload, at)!;
      const bay = spot.bay ?? sim.bays(ship)[0]?.mount;
      const grid = sim.bayOf(ship, bay);
      if (!grid) return "It can't go there";
      const rest = sim.packed(ship, place.at === "hold" ? ship.hold.filter((_, index) => index !== place.index) : ship.hold).filter((each) => each.bay === bay);
      const item = { module, ...spot };
      if (!fits(grid, rest, item)) return "It doesn't fit there";
      if (!canPlace(grid, rest, item) || ![...rest, item].every((each) => sticks(grid, [...rest, item], each))) return "In the bay everything has to touch a wall, or something that does";
      return "The ore aboard wouldn't fit any more";
    }
    if (drop === "locker") return "It doesn't fit there";
    if (drop?.startsWith("mount:")) return "That mount won't take it, or what's on it has nowhere to go";
    if (drop === "shop") {
      if (isItem(module.part) && sim.sellRefused) return sim.sellRefused;
      return partOf(module.part).builtIn ? "The hull's own gear isn't sold back from its mount" : "The shop won't take it";
    }
    return "No room for it there";
  }
}

/** The cells an item covers, each as y * w + x. */
function cellKeys(grid: GridSpec, item: Placed): Set<number> {
  const { w, h } = footprint(item);
  const keys = new Set<number>();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) keys.add((item.y + y) * grid.w + item.x + x);
  return keys;
}
