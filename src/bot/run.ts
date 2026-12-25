/**
 * A no-player run: the bot plays a new game of the shipped world in node, faster than real
 * time, and reports how the session went. The same bot plays in the running game behind `?dev`.
 *
 * Run with: npm run bot -- [track] [game hours] [seed] [--style sweep|grab] [--dice] [--fuel] [--stalls] [--inputs] [--json]
 * --dice leaves the journey out: it rolls for its upgrades, with the run's seed, until the time is up.
 * --fuel turns the world's fuel switch on (it is off in the shipped defaults), as the game's dev
 * panel does: ships burn fuel, stations stock it, and the bot pays for it.
 * --stalls goes on through a dead end instead of stopping there, as the bot runs do: with --dice and
 * --fuel it flies the very game a seed of `npm run botruns` flew.
 * The track is the floater or the racer, which has no journey and is always on the dice; it flies by
 * the keys until it has Click to move. The track defaults to the floater, the limit to 6 game hours,
 * the seed to 1. What happens is printed as it does (with --inputs, every input too), and once a game
 * hour how fast it runs, so a run that is cut off still shows something. --json prints only the one line at the end.
 */
import { TICK } from "../sim";
import { Bot, type Style } from "./bot";
import { botGame, botPlan, botTitle, isTrack } from "./game";
import { BotLog, type RunInfo } from "./log";
import { stepName } from "./plan";

const args = process.argv.slice(2);
const json = args.includes("--json");
const styleAt = args.indexOf("--style");
const style = styleAt >= 0 ? (args[styleAt + 1] as Style) : undefined;
if (style !== undefined && style !== "sweep" && style !== "grab") {
  console.error("--style is sweep or grab");
  process.exit(1);
}
const words = args.filter((arg, index) => !arg.startsWith("--") && (styleAt < 0 || index !== styleAt + 1));
const track = (words[0] ?? "floater").toLowerCase();
const hours = Number(words[1]) || 6;
const seed = Number(words[2]) || 1;

if (!isTrack(track)) {
  console.error(`No track called "${track}": the floater and the racer are the ones there are.`);
  process.exit(1);
}
const plan = botPlan(track, args.includes("--dice"));
const sim = botGame(track, seed, { fuel: args.includes("--fuel") });

const log = new BotLog(json ? null : (line) => console.log(line), args.includes("--inputs"));
const bot = new Bot({ plan, log, style, dice: seed, stalls: args.includes("--stalls") });
const began = performance.now();
const ticks = Math.round((hours * 3600) / TICK);
for (let i = 0; i < ticks; i++) {
  bot.step(sim);
  if (bot.end) break;
  sim.step();
  if (!json && (i + 1) % Math.round(3600 / TICK) === 0) {
    const real = (performance.now() - began) / 1000;
    console.log(`-- ${Math.round((i + 1) * TICK / 3600)} game h in ${Math.round(real / 60)} min: ${((i + 1) * TICK / real).toFixed(1)} game seconds a real second`);
  }
}
if (!bot.end) {
  const step = plan ? stepName(sim.ship, plan) : "no journey";
  log.end = { why: "time", at: sim.now, step };
  log.event(sim.now, `${hours} h up on ${step}`);
}

const info: RunInfo = { title: botTitle(track, plan), track, seed, hours, world: style ? `shipped world, ${style}` : "shipped world" };
console.log(json ? log.json(info) : log.text(info, false));
