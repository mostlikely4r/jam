/**
 * The ship screen's own numbers (I), worded like the bay's heading and kept plain, so they test
 * without a window: your credits, then what the tanks hold of what they hold in all.
 */
export function shipNumbers(credits: number, fuel: number, capacity: number, fuelOn: boolean): string[] {
  const lines = [`Credits ${Math.round(credits).toLocaleString("en-US")}`];
  // Fuel out of play reads nowhere else on this screen either: the ship art leaves its tanks off.
  if (!fuelOn) return lines;
  lines.push(capacity > 0 ? `Fuel ${Math.round(fuel)} of ${capacity}` : "No fuel tanks fitted");
  return lines;
}
