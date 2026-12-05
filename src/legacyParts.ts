import type { Definition, SubtypeId } from "./parts";

/**
 * What an items file from before module definitions (`docs/module-definitions-plan.md`) left to the
 * code: each shipped module's sub-type and the stats `parts.ts` kept for it. Read only for a module
 * item that names no sub-type, so a draft kept from before still loads as it did; the next Save
 * writes every stat into the item itself. Never add to it: a new definition is a copy, in the file.
 */
export const LEGACY_MODULES: Record<string, Partial<Definition> & { subtype: SubtypeId }> = {
  reverse: { subtype: "reverse", short: "rev", weight: 0.15, tier: 1 },
  strafe: { subtype: "strafe", set: 2, short: "strafe", weight: 0.25, tier: 1 },
  gun2: { subtype: "gun2", short: "gun2", weight: 0.05, tier: 0 },
  tractor: { subtype: "cone", short: "tractor", weight: 0.1, tier: 2 },
  tractorAll: { subtype: "allRound", short: "tractor 360", weight: 0.1, tier: 2, held: true },
  clamp: { subtype: "clamp", short: "clamp", weight: 0.1, tier: 2 },
  turret: { subtype: "turret", short: "turret", weight: 0.1, tier: 1 },
  bay: { subtype: "bay", short: "bay", weight: 0.1, bay: { w: 4, h: 5, entry: { x: 1, y: 0, size: 2 } }, tier: 1 },
  largeBay: { subtype: "bay", short: "bay+", weight: 0.25, bay: { w: 5, h: 10, entry: { x: 1, y: 0, size: 3 } }, tier: 2 },
  smallBay: { subtype: "bay", builtIn: true, short: "bay-", weight: 0, bay: { w: 2, h: 5, entry: { x: 0, y: 0, size: 2 } }, tier: 0 },
  smallTank: { subtype: "tank", tank: 10, builtIn: true, short: "tank-", weight: 0, tier: 0 },
  mediumTank: { subtype: "tank", tank: 20, short: "tank", weight: 0, tier: 1 },
  largeTank: { subtype: "tank", tank: 40, short: "tank+", weight: 0, tier: 2 },
  droneBay: { subtype: "droneBay", drones: 2, short: "drones", weight: 0.05, tier: 1 },
  droneTank: { subtype: "tank", tank: 2, short: "tank d", weight: 0, tier: 0 },
  flightComputer: { subtype: "computer", cpu: 6, ram: 6, short: "comp", weight: 0.03, tier: 1 },
  navComputer: { subtype: "computer", cpu: 3, ram: 10, short: "nav", weight: 0.04, tier: 2 },
  combatComputer: { subtype: "computer", cpu: 10, ram: 3, short: "cmbt", weight: 0.04, tier: 2 },
  commandComputer: { subtype: "computer", cpu: 10, ram: 10, short: "cmd", weight: 0.05, tier: 2 },
  gun1: { subtype: "gun1", builtIn: true, short: "gun1", weight: 0, tier: 0 },
  racerMain: { subtype: "main", engine: "racer", builtIn: true, short: "main", weight: 0, tier: 0 },
  landingMain: { subtype: "main", engine: "racer", builtIn: true, power: 5, short: "land", weight: 0, tier: 2, held: true },
  floaterMain: { subtype: "main", engine: "floater", builtIn: true, short: "main", weight: 0, tier: 0 },
  turnThrusters: { subtype: "turn", set: 2, builtIn: true, short: "turn", weight: 0, tier: 0 },
  basicComputer: { subtype: "computer", cpu: 3, ram: 4, builtIn: true, short: "comp", weight: 0, tier: 0 },
};
