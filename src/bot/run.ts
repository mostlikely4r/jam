/**
 * A no-player run: the bot plays a new game of the shipped world in node, faster than real
 * time, and reports how the session went. The same bot plays in the running game behind `?dev`.
 *
 * Run with: npm run bot -- [track] [game hours] [seed] [--style sweep|grab] [--dice] [--inputs] [--json]
 * --dice leaves the journey out: it rolls for its upgrades, with the run's seed, until the time is up.
 * The track is the floater or the racer, which has no journey and is always on the dice; it flies by
 * the keys until it has Click to move. The track defaults to the floater, the limit to 6 game hours,
 * the seed to 1. What happens is printed as it does (with --inputs, every input too), and once a game
 * hour how fast it runs, so a run that is cut off still shows something. --json prints only the one line at the end.
 */
import { useLayout } from "../designer/link";
import { shippedWorld } from "../designer/shipped";
import { linkTo } from "../profile/world";
import { Sim, TICK } from "../sim";
import { DEFAULTS } from "../tuning";
import { Bot, type Style } from "./bot";
import { BotLog, type RunInfo } from "./log";
import { planFor, stepName } from "./plan";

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

// The racer has no journey written: it plays on the dice, flown by the keys until it has Click to move.
if (track !== "floater" && track !== "racer") {
  console.error(`No track called "${track}": the floater and the racer are the ones there are.`);
  process.exit(1);
}
const dice = args.includes("--dice") || track === "racer";
const plan = dice ? null : planFor("floater");

// A new game of the shipped world, from scratch: no chatter, and the ship the track asks for.
// Not the warmed start a player's new game gets: that carries the world's dice with it, so
// every seed would play the same game. Worth settling when runs want a warmed world on purpose.
const sim = new Sim(seed, { ...DEFAULTS, chatter: false, floaterStart: track === "floater" });
useLayout(shippedWorld(), linkTo(sim));
sim.reset(seed);

const log = new BotLog(json ? null : (line) => console.log(line), args.includes("--inputs"));
const bot = new Bot({ plan, log, style, dice: seed });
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

const info: RunInfo = { title: plan?.name ?? `${track[0].toUpperCase()}${track.slice(1)} on the dice`, track, seed, hours, world: style ? `shipped world, ${style}` : "shipped world" };
console.log(json ? log.json(info) : log.text(info, false));
