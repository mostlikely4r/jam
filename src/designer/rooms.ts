/**
 * Dev only: the room editor (`docs/docking-plan.md`, step 2). A station's interior drawn inside
 * its frame's outline as a grid of cells: pick a room kind from the palette and click an empty cell to place
 * it, click a room to select it, right-click to turn it, Delete to remove it. A hangar's size and
 * pads have their own fields; its doors follow the rooms placed beside it (`fitDoors`), and
 * **Next entry** picks which of them is its entry, so which wall its pads stand along. What
 * `checkInterior` finds wrong is listed live, and the routes from the mouth to each pad and on to
 * the tubes are drawn faintly. Each mouth's and tube's way out through the hull (its throat,
 * `docs/free-shape-stations-plan.md`) shows as a strip, red when it fails.
 *
 * The editor holds nothing of its own: every change is handed to its host as a new list of
 * rooms, and the host keeps it (a frame's mount, or a place's override). Both the hull designer
 * and the system designer use it.
 */
import { cellAllowed, cellRange, checkInterior, doorOnGrid, fitDoors, interiorCells, interiorRoute, interiorSpots, interiorThroats, interiorWalls, roomAt, roomCells, ROOM_KINDS, THROAT_REACH, type InteriorPlace, type Room, type RoomKind } from "../interior";
import { outlineBounds } from "../outline";

const NAMES: Record<RoomKind, string> = { mouth: "Mouth", straight: "Straight", bend: "Bend", junction: "Junction", hangar: "Hangar", tube: "Launch tube" };
const FLOORS: Record<RoomKind, string> = { mouth: "#2f4a5e", straight: "#2a3644", bend: "#2a3644", junction: "#2a3644", hangar: "#33402f", tube: "#4a3a2c" };
/** Canvas pixels the station's outline is drawn across, its widest way. */
const SIZE = 300;

/** What the editor remembers per host between rebuilds of its panel: the kind picked, the turn last placed with, the room selected. */
const MEMORY = new Map<string, { pick: RoomKind; turn: number; selected: number }>();

export class RoomEditor {
  readonly element: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly palette: HTMLDivElement;
  private readonly fields: HTMLDivElement;
  private readonly problems: HTMLUListElement;
  private readonly memory: { pick: RoomKind; turn: number; selected: number };
  private rooms: Room[];

  /**
   * `key` names what's being edited (a frame, or a place), so a rebuilt panel keeps its pick and
   * selection. `changed` gets every new layout.
   */
  constructor(
    key: string,
    rooms: readonly Room[],
    private readonly place: InteriorPlace,
    private readonly changed: (rooms: Room[]) => void,
  ) {
    this.rooms = rooms.map((room) => JSON.parse(JSON.stringify(room)) as Room);
    let memory = MEMORY.get(key);
    if (!memory) MEMORY.set(key, (memory = { pick: "straight", turn: 0, selected: -1 }));
    this.memory = memory;
    if (this.memory.selected >= this.rooms.length) this.memory.selected = -1;

    this.element = document.createElement("div");
    this.element.className = "room-editor";
    const hint = document.createElement("p");
    hint.textContent = "Pick a room, click an empty cell to place it. Click a room to select it, right-click to turn it, Delete to remove it. A hangar's doors open where rooms beside it open into it.";
    this.palette = document.createElement("div");
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE + 40;
    this.canvas.height = SIZE + 40;
    this.canvas.tabIndex = 0;
    this.canvas.style.display = "block";
    // Narrower panels shrink it; clicks are scaled back in `cellAt`.
    this.canvas.style.maxWidth = "100%";
    this.canvas.style.height = "auto";
    this.canvas.style.outline = "none";
    this.ctx = this.canvas.getContext("2d")!;
    this.fields = document.createElement("div");
    this.problems = document.createElement("ul");
    this.problems.style.color = "#f0a080";
    this.problems.style.paddingLeft = "18px";
    this.element.append(hint, this.palette, this.canvas, this.fields, this.problems);
    this.listen();
    this.refresh();
  }

  /** What's wrong with the layout being edited: empty when it may be saved. */
  get issues(): string[] {
    return checkInterior(this.rooms, this.place);
  }

  private listen(): void {
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.canvas.addEventListener("mousedown", (event) => {
      event.preventDefault();
      this.canvas.focus();
      const cell = this.cellAt(event);
      if (!cell) return;
      const at = roomAt(this.rooms, cell.cx, cell.cy);
      if (event.button === 2) {
        if (at < 0) return;
        this.rooms[at].turn = (this.rooms[at].turn + 1) % 4;
        if (this.rooms[at].kind !== "hangar") this.memory.turn = this.rooms[at].turn;
        this.memory.selected = at;
        this.commit();
        return;
      }
      if (event.button !== 0) return;
      if (at >= 0) {
        this.memory.selected = at;
        this.refresh();
        return;
      }
      // A hangar's size and doors say all a turn would, so it comes unturned, growing right and down.
      const hangar = this.memory.pick === "hangar";
      const room: Room = { kind: this.memory.pick, x: cell.cx, y: cell.cy, turn: hangar ? 0 : this.memory.turn };
      if (hangar) Object.assign(room, { w: 2, h: 2, pads: 2, doors: [] });
      this.rooms.push(room);
      this.memory.selected = this.rooms.length - 1;
      this.commit();
    });
    // The designers' own keys (Delete a mount, O to leave) wait while the editor has the keyboard.
    this.canvas.addEventListener("keydown", (event) => {
      if (event.code !== "Delete" && event.code !== "Backspace") return;
      event.preventDefault();
      event.stopPropagation();
      this.remove();
    });
  }

  private remove(): void {
    const at = this.memory.selected;
    if (at < 0 || at >= this.rooms.length) return;
    this.rooms.splice(at, 1);
    this.memory.selected = -1;
    this.commit();
  }

  /** Hands the new layout to the host, with each hangar's doors fitted to its neighbours. */
  private commit(): void {
    this.rooms = fitDoors(this.rooms);
    this.changed(this.rooms.map((room) => JSON.parse(JSON.stringify(room)) as Room));
    this.refresh();
  }

  /** Canvas pixels per station unit: the station's outline spans `SIZE` its widest way, its middle centred. */
  private scale(): number {
    const { minX, minY, maxX, maxY } = outlineBounds(this.place.outline);
    return SIZE / (2 * Math.max(-minX, -minY, maxX, maxY, 1));
  }

  private toCanvas(x: number, y: number): { x: number; y: number } {
    const k = this.scale();
    return { x: this.canvas.width / 2 + x * k, y: this.canvas.height / 2 + y * k };
  }

  /** The grid cell under the mouse, or null outside the cells a layout may use. */
  private cellAt(event: MouseEvent): { cx: number; cy: number } | null {
    const box = this.canvas.getBoundingClientRect();
    const px = ((event.clientX - box.left) * this.canvas.width) / box.width;
    const py = ((event.clientY - box.top) * this.canvas.height) / box.height;
    const k = this.scale();
    const x = (px - this.canvas.width / 2) / k;
    const y = (py - this.canvas.height / 2) / k;
    const cx = Math.round((x - this.place.x) / this.place.cell);
    const cy = Math.round((y - this.place.y) / this.place.cell);
    const range = cellRange(this.place);
    if (cx < range.x[0] || cx > range.x[1] || cy < range.y[0] || cy > range.y[1]) return null;
    return { cx, cy };
  }

  private refresh(): void {
    this.buildPalette();
    this.buildFields();
    const issues = this.issues;
    this.problems.replaceChildren(...issues.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
    if (issues.length === 0) this.problems.replaceChildren(Object.assign(document.createElement("li"), { textContent: "No problems: it can be saved.", style: "color:#9fd49f" }));
    this.draw();
  }

  private buildPalette(): void {
    this.palette.replaceChildren(
      ...ROOM_KINDS.map((kind) => {
        const button = document.createElement("button");
        button.textContent = NAMES[kind];
        if (kind === this.memory.pick) button.className = "on";
        button.addEventListener("click", () => {
          this.memory.pick = kind;
          this.buildPalette();
        });
        return button;
      }),
    );
  }

  private buildFields(): void {
    const room = this.rooms[this.memory.selected];
    if (!room) {
      this.fields.replaceChildren();
      return;
    }
    const title = document.createElement("p");
    title.textContent = `Selected: ${NAMES[room.kind]} at (${room.x}, ${room.y}), turned ${room.turn * 90}°`;
    const turn = button("Turn", () => {
      room.turn = (room.turn + 1) % 4;
      if (room.kind !== "hangar") this.memory.turn = room.turn;
      this.commit();
    });
    const out: HTMLElement[] = [title, turn, button("Remove", () => this.remove(), "danger")];
    if (room.kind === "hangar") {
      const number = (text: string, value: number, min: number, set: (value: number) => void) => {
        const label = document.createElement("label");
        label.textContent = text;
        const input = document.createElement("input");
        input.type = "number";
        input.min = String(min);
        input.max = "4";
        input.step = "1";
        input.value = String(value);
        input.addEventListener("change", () => {
          const typed = Math.round(Number(input.value));
          if (!Number.isFinite(typed)) return;
          set(Math.max(min, Math.min(4, typed)));
          this.commit();
        });
        label.append(input);
        return label;
      };
      out.push(
        number("Wide (cells)", room.w ?? 2, 2, (value) => (room.w = value)),
        number("Deep (cells)", room.h ?? 2, 2, (value) => (room.h = value)),
        number("Pads", room.pads ?? 1, 1, (value) => (room.pads = value)),
      );
      const doors = room.doors ?? [];
      if (doors.length > 1) {
        out.push(
          button("Next entry", () => {
            room.doors = [...doors.slice(1), doors[0]];
            this.commit();
          }),
        );
      }
      const note = document.createElement("p");
      note.textContent = doors.length === 0 ? "No doors yet: place a room that opens into it." : `${doors.length} door${doors.length === 1 ? "" : "s"}; its pads stand along the wall facing the entry (bright).`;
      out.push(note);
    }
    this.fields.replaceChildren(...out);
  }

  private draw(): void {
    const { ctx, place } = this;
    const k = this.scale();
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#0b0f16";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    // The station's outline, faint and whole, under everything.
    ctx.fillStyle = "#141b26";
    ctx.beginPath();
    place.outline.forEach((point, i) => {
      const at = this.toCanvas(point.x, point.y);
      if (i === 0) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
    });
    ctx.closePath();
    ctx.fill();
    // The cells a layout may use: those wholly inside the outline.
    const range = cellRange(place);
    ctx.strokeStyle = "rgba(120,140,170,0.25)";
    ctx.lineWidth = 1;
    for (let cx = range.x[0]; cx <= range.x[1]; cx++) {
      for (let cy = range.y[0]; cy <= range.y[1]; cy++) {
        if (!cellAllowed(place, cx, cy)) continue;
        const at = this.toCanvas(place.x + (cx - 0.5) * place.cell, place.y + (cy - 0.5) * place.cell);
        ctx.strokeRect(at.x, at.y, place.cell * k, place.cell * k);
      }
    }
    // The floors, the selected room's brighter.
    const selected = this.rooms[this.memory.selected];
    const picked = new Set(selected ? roomCells(selected).map(([cx, cy]) => `${cx},${cy}`) : []);
    for (const cell of interiorCells(this.rooms, place)) {
      const at = this.toCanvas(cell.x - place.cell / 2, cell.y - place.cell / 2);
      ctx.fillStyle = FLOORS[cell.kind];
      ctx.fillRect(at.x, at.y, place.cell * k, place.cell * k);
      const cx = Math.round((cell.x - place.x) / place.cell);
      const cy = Math.round((cell.y - place.y) / place.cell);
      if (picked.has(`${cx},${cy}`)) {
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(at.x, at.y, place.cell * k, place.cell * k);
      }
    }
    // The ways out through the hull: each throat's strip, red when it fails.
    for (const throat of interiorThroats(this.rooms, place)) {
      const [dx, dy] = [Math.round(Math.cos((throat.side * Math.PI) / 2)), Math.round(Math.sin((throat.side * Math.PI) / 2))];
      const far = THROAT_REACH * place.cell;
      const ends = throat.exits ?? throat.from.map((point) => ({ x: point.x + dx * far, y: point.y + dy * far }));
      const corners = [throat.from[0], throat.from[1], ends[1], ends[0]].map((point) => this.toCanvas(point.x, point.y));
      ctx.fillStyle = throat.problem ? "rgba(240,90,70,0.45)" : FLOORS[throat.kind];
      ctx.beginPath();
      corners.forEach((at, i) => (i === 0 ? ctx.moveTo(at.x, at.y) : ctx.lineTo(at.x, at.y)));
      ctx.closePath();
      ctx.fill();
    }
    // The walls, the station's outline among them.
    ctx.strokeStyle = "#9fb3cc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const wall of interiorWalls(this.rooms, place)) {
      const a = this.toCanvas(wall.ax, wall.ay);
      const b = this.toCanvas(wall.bx, wall.by);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    // The routes, faint: the mouth to each pad, each pad to each tube.
    const spots = interiorSpots(this.rooms, place);
    ctx.strokeStyle = "rgba(120,220,255,0.35)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    const line = (points: { x: number; y: number }[]) => {
      if (points.length < 2) return;
      ctx.beginPath();
      points.forEach((point, i) => {
        const at = this.toCanvas(point.x, point.y);
        if (i === 0) ctx.moveTo(at.x, at.y);
        else ctx.lineTo(at.x, at.y);
      });
      ctx.stroke();
    };
    spots.pads.forEach((_, index) => {
      line(interiorRoute(this.rooms, place, { kind: "mouth" }, { kind: "pad", index }));
      spots.tubes.forEach((__, tube) => line(interiorRoute(this.rooms, place, { kind: "pad", index }, { kind: "tube", index: tube })));
    });
    ctx.setLineDash([]);
    // The pads with their numbers, as the game counts them.
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    spots.pads.forEach((pad, index) => {
      const at = this.toCanvas(pad.x, pad.y);
      ctx.strokeStyle = "#e8d070";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(at.x, at.y, place.cell * k * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#e8d070";
      ctx.fillText(String(index + 1), at.x, at.y);
    });
    ctx.font = "bold 12px sans-serif";
    // The ways out: the mouth in, the tubes out.
    const arrow = (spot: { x: number; y: number; dx: number; dy: number }, color: string, text: string) => {
      // Just outside the opening, in the canvas's margin.
      const at = this.toCanvas(spot.x + (spot.dx * 10) / k, spot.y + (spot.dy * 10) / k);
      ctx.fillStyle = color;
      ctx.fillText(text, at.x, at.y);
    };
    if (spots.mouth) arrow(spots.mouth, "#7fd0ff", "in");
    for (const tube of spots.tubes) arrow(tube, "#ffb070", "out");
    // A selected hangar's entry, bright.
    if (selected?.kind === "hangar" && selected.doors?.[0]) {
      const door = doorOnGrid(selected, selected.doors[0]);
      const [dx, dy] = [Math.round(Math.cos((door.side * Math.PI) / 2)), Math.round(Math.sin((door.side * Math.PI) / 2))];
      const mid = this.toCanvas(place.x + (door.cx + dx / 2) * place.cell, place.y + (door.cy + dy / 2) * place.cell);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(mid.x, mid.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function button(text: string, action: () => void, className = ""): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = text;
  if (className) b.className = className;
  b.addEventListener("click", action);
  return b;
}
