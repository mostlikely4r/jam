import { type Fitting, hasSubtype } from "./fitting";
import { partOf, type SubtypeId, subtypeOf } from "./parts";
import type { Tuning } from "./tuning";

/**
 * A gun's numbers in one place (`docs/laser-plan.md`, step 1): every reader asks here rather than
 * doing its own sum from the tuning. Gun 1 and Gun 2 fire shots that fly; the laser is a beam,
 * which hits where it points and bites a few times a second.
 */
export interface Gun {
  /** A beam hits where it points, with no flight time, and stops at the first thing on its line. */
  beam: boolean;
  /** How far it carries from the muzzle. */
  reach: number;
  /** Shots, or a beam's bites, a second. */
  perSecond: number;
  /** What one hit takes from a rock's hp. */
  rock: number;
  /** What one hit deals to a ship. */
  ship: number;
  /** A hit may free ore that stays with the rock, and a rock it breaks flings nothing. */
  precise: boolean;
  /** The chance one hit frees ore, for a precise gun. */
  frees: number;
  /** How fast its shot flies: Infinity for a beam, so a lead takes no flight time. */
  speed: number;
}

/** The gun-like tuning the numbers come from. */
type GunTuning = Pick<
  Tuning,
  "shotSpeed" | "shotLife" | "shotsPerSecond" | "gun2ShotsPerSecond" | "shotDamage" | "preciseChance" | "turretRange" | "laserBites" | "laserBite" | "laserRange"
>;

/**
 * One gun's numbers, by its sub-type and whether it sits in a turret, which cuts its reach. Anything
 * that isn't Gun 2 or the laser answers as Gun 1, as the sim always has.
 */
export function gunOf(tuning: GunTuning, subtype: SubtypeId | undefined, turret: boolean): Gun {
  const cut = turret ? tuning.turretRange : 1;
  const range = tuning.shotSpeed * tuning.shotLife;
  if (subtype === "laser") {
    return {
      beam: true,
      reach: range * tuning.laserRange * cut,
      perSecond: tuning.laserBites,
      rock: tuning.laserBite,
      ship: tuning.shotDamage * tuning.laserBite,
      precise: true,
      frees: tuning.preciseChance * tuning.laserBite,
      speed: Infinity,
    };
  }
  const precise = subtype === "gun2";
  return {
    beam: false,
    reach: range * cut,
    perSecond: precise ? tuning.gun2ShotsPerSecond : tuning.shotsPerSecond,
    rock: 1,
    ship: tuning.shotDamage,
    precise,
    frees: precise ? tuning.preciseChance : 0,
    speed: tuning.shotSpeed,
  };
}

/**
 * The gun an AI pilot flies by: the longest reaching of the guns fitted, its reach cut by the turret
 * when the ship has one and `turretCut` asks for it, as the pilots always judged. A ship with no gun
 * answers as Gun 1.
 */
export function pilotGun(tuning: GunTuning, ship: Pick<Fitting, "fit" | "parts">, turretCut = true): Gun {
  const turret = turretCut && hasSubtype(ship, "turret");
  let best: Gun | null = null;
  for (const module of Object.values(ship.fit)) {
    if (!module || partOf(module.part)?.kind !== "gun") continue;
    const gun = gunOf(tuning, subtypeOf(module.part), turret);
    if (!best || gun.reach > best.reach) best = gun;
  }
  return best ?? gunOf(tuning, "gun1", turret);
}
