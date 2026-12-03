/**
 * Numbers the player reads (`S-96`): one digit after the point where there's a fraction, two only
 * where one would round what's there away to nothing, and none where the number is whole. The
 * volumes the game keeps in (a store's room, a hold's) are fractions of a cell, and a tooltip
 * showing fourteen of them is not a reading.
 */
export function shown(value: number): string {
  // A limit that isn't one: a base that keeps nothing it buys, a hull with no tanks. Said in words.
  if (!Number.isFinite(value)) return Number.isNaN(value) ? "?" : value > 0 ? "no limit" : "-no limit";
  const one = Math.round(value * 10) / 10;
  // A tenth of a cell that is really there: two digits, or the number would read as none.
  if (one === 0 && value !== 0) return String(Math.round(value * 100) / 100);
  return String(one);
}
