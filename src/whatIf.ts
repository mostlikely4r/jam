/**
 * The Flow page's what-if numbers (`docs/flow-view-plan.md`, step 6): a copy of the measured loop
 * input, deep enough that the page's sliders can try prices, recipes, burns and loads without
 * touching the sim, and the text **Copy numbers** puts on the clipboard. No sim and no DOM in it, so
 * a test hands it numbers of its own.
 */
import { LOOP_ACTORS, type BestUse, type LoopAnswer, type LoopGood, type LoopInput, type Said } from "./loop";

/** A copy deep enough that editing it leaves the measured numbers as they were. */
export function copyLoopInput(input: LoopInput): LoopInput {
  return {
    ...input,
    goods: input.goods.map((good) => ({ ...good, hole: { ...good.hole }, station: { ...good.station } })),
    recipes: input.recipes.map((recipe) => ({ ...recipe, inputs: recipe.inputs.map((each) => ({ ...each })) })),
    perOre: { ...input.perOre },
    trip: { ...input.trip },
  };
}

/** A slider's reach: from nothing up to twice a number, in steps small enough to see it move. */
export function sliderRange(value: number): { max: number; step: number } {
  const size = Math.max(0, value);
  const step = size >= 10 ? 1 : size >= 1 ? 0.1 : 0.01;
  const max = Math.max(1, Math.ceil((size * 2) / step) * step);
  return { max: Math.round(max * 1000) / 1000, step };
}

/** A number to read: whole from a hundred up, one digit after the point below, two below one. */
export function number(value: number): string {
  const size = Math.abs(value);
  const digits = size >= 100 ? 0 : size >= 1 ? 1 : 2;
  return value.toLocaleString("en-US", { maximumFractionDigits: digits }).replace(/^-0$/, "0");
}

/** What a number says, or why there is none. */
export const said = (value: Said): string => (value.value === null ? `can't say (${value.why})` : number(value.value));

/** A number read as it stands in the what-if copy, where none is nothing measured. */
const read = (value: number | null): string => (value === null ? "not measured" : number(value));

/** What one of a good goes for on one side: the goods that trade it, and the price. */
function priced(goods: LoopGood[], of: (good: LoopGood) => number | null): string {
  const trading = goods.filter((good) => of(good) !== null).map((good) => `${good.id} ${number(of(good)!)}`);
  return trading.length > 0 ? trading.join(", ") : "nothing";
}

/** A good's best use in words. */
export function used(best: BestUse): string {
  if (best.use === null) return "nobody buys it";
  return best.use === "make" ? `make ${best.makes}` : best.use;
}

/** The what-if numbers with the answer they give, as text to bring to the price talk. `note` says what they
 * were measured over (how many game minutes, and whether fuel was on): without it a reader can't tell which
 * world the numbers came from, and they read very differently with fuel off. */
export function whatIfText(input: LoopInput, answer: LoopAnswer, note: string | null = null): string {
  const side = (which: "hole" | "station", sign: "pays" | "asks") => priced(input.goods, (good) => good[which][sign]);
  const makes = input.recipes.map((recipe) => {
    const takes = recipe.inputs.map(({ item, n }) => `${item} ${number(n)}`).join(", ") || "nothing";
    return `${recipe.makes}: ${takes}${recipe.yields === undefined ? "" : ` gives ${number(recipe.yields)}`}`;
  });
  return [
    "What if, from the Flow page",
    ...(note === null ? [] : [note]),
    `The hole pays, for one: ${side("hole", "pays")}`,
    `The hole asks, for one: ${side("hole", "asks")}`,
    `Stations pay, for one: ${side("station", "pays")}`,
    `Stations ask, for one: ${side("station", "asks")}`,
    `Makes: ${makes.join("; ") || "nothing"}`,
    `Burned for each ore mined: fuel ${read(input.perOre.fuel)}, ammo boxes ${read(input.perOre.ammo)}`,
    `A round trip to the hole: fuel ${read(input.trip.fuel)}, goods down ${read(input.trip.down)}, back ${read(input.trip.up)}`,
    `The loop, for each ore mined: surplus ${said(answer.surplus)}; ${LOOP_ACTORS.map((actor) => `${actor} ${said(answer.shares[actor])}`).join(", ")}`,
    `  ore into ammo ${said(answer.oreToAmmo)}, break-even load down ${said(answer.breakEvenLoad)}, a miner can afford ${said(answer.minerFuelLimit)} fuel an ore`,
    "Each good, for one: costs to make, at the hole, what making adds there, a station's margin, best use",
    ...input.goods.map((good, i) => {
      const each = answer.goods[i];
      return `  ${good.id}: ${said(each.cost)}, ${said(each.atHole)}, ${said(each.holeAdds)}, ${said(each.stationMargin)}, ${used(each.bestUse)}`;
    }),
  ].join("\n");
}
