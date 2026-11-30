import { PARTS } from "./parts";
import { isGoodsReport, type Base, type Report, type Sim, type Target } from "./sim";

/** One line of the dock's board: what it says, and where its click points the destination. */
export interface NewsLine {
  text: string;
  /** The place the line names: the field its ore came from, or the base that has it for sale. */
  target?: Target;
}

/**
 * The dock's news board, newest first: what's sold where, at what price, and how long ago it was
 * seen. Every line that names a place to go carries its target, so a click sends the ship there
 * (S-45, I-1): ore to the field it came from, a price to the base that has it.
 */
export function newsLines(sim: Sim, at: Base | null): NewsLine[] {
  if (!at) return [];
  return [...at.board].sort((a, b) => b.seen - a.seen).map((report) => newsLine(sim, at, report));
}

/** One report as the board shows it. */
function newsLine(sim: Sim, at: Base, report: Report): NewsLine {
  const item = PARTS.find((part) => part.id === report.item)?.label ?? report.item;
  if (report.field) {
    const field = sim.miningFields().find((each) => each.id === report.field);
    const text = `${item} mined in ${sim.fieldName(report.field)}`;
    // A field that's gone from the world (a new layout) leaves its line as plain words.
    return field ? { text, target: { poi: field.poi } } : { text };
  }
  // The dock's own board names no place to go: you're there.
  const away = report.base === at.id ? null : (sim.bases.find((each) => each.id === report.base) ?? null);
  const where = away ? `at ${sim.baseName(report.base)}` : report.base === at.id ? "here" : `at ${report.base}`;
  const target: Target | undefined = away ? { poi: away.body } : undefined;
  const minutes = Math.floor((sim.now - report.seen) / 60);
  const age = minutes < 1 ? "just now" : minutes < 120 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
  // A board's goods price (`docs/lanes-prices-plan.md`, step 4): what it sells at, and buys at.
  if (isGoodsReport(report)) {
    const buys = report.buys! > 0 ? `, buys at ${report.buys}` : ", doesn't buy";
    return { text: `${item} ${where}: sells at ${report.price}${buys}, seen ${age}`, ...(target ? { target } : {}) };
  }
  return { text: `${item} ${where}, ${report.price} credits, seen ${age}`, ...(target ? { target } : {}) };
}
