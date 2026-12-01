/**
 * A small world with a landing site (`docs/landing-plan.md`, step 2), for its tests and the
 * landing-fuel probe (`src/profile/landing.ts`): the home field and station, and a moon the size
 * and pull of the shipped one with the moon port grounded on it.
 */
import { MOON_PORT_PARTS } from "../designer/recipes";
import { homeSim, homeStations } from "../home";
import { type Base, type Sim, type SolidBody, type StationSpec, stationHalves } from "../sim";
import { DEFAULTS, type Tuning } from "../tuning";


/**
 * A moon pulling as the shipped one does (100 at its surface, full from 3,750 in, none past
 * 7,500), still on the home field's orbit `apart` radians round from home, and on it a landing site
 * at its top with the moon port's parts. A lane runs home ↔ site.
 */
export function siteWorld(extra: Partial<Tuning> = {}, seed = 1, apart = 0.45): { sim: Sim; moon: SolidBody; site: Base; home: Base } {
  const sim = homeSim(seed, {
    ...DEFAULTS,
    rockCount: 0,
    testDrones: 0,
    trafficRacers: 0,
    trafficFloaters: 0,
    pirates: 0,
    defenders: 0,
    chatter: false,
    stationUnlocks: false,
    fieldOrbitRadius: 60000,
    fieldOrbitPeriod: 0,
    orbitPeriod: 0,
    stationRotationPeriod: 0,
    ...extra,
  });
  const home = Math.atan2(sim.field.y, sim.field.x);
  const moonOrbit = { radius: 60000, period: 0, phase: home + apart, sign: 1 as const };
  const moon: SolidBody = {
    name: "Moon",
    kind: "moon",
    radius: 3000,
    surface: "damage",
    pullStart: 7500,
    pullFull: 3750,
    pullAccel: 100,
    atmosphere: 0,
    burnSpeed: 0,
    spinPeriod: 0,
    orbits: [moonOrbit],
  };
  sim.bodies = [moon];
  // Its top, the side away from the home field's centre: the site's up.
  const phase = moonOrbit.phase;
  const port = JSON.parse(JSON.stringify(MOON_PORT_PARTS)) as StationSpec["parts"] & { storage: { cells: number } };
  port.storage.cells = 100000;
  const spec: StationSpec = {
    id: "site:0",
    name: "Moon port",
    frame: "landingSite",
    rotationPeriod: 0,
    spinPhase: phase,
    orbits: [moonOrbit, { radius: moon.radius + stationHalves("landingSite").x, period: 0, phase, sign: 1 }],
    carryFull: 2000,
    carryNone: 6000,
    ground: "Moon",
    parts: port,
  };
  sim.applyLayout(undefined, homeStations(sim, spec));
  return { sim, moon, site: sim.bases[1], home: sim.bases[0] };
}
