/** Every scene of the demo reel, by id. A play item names one with `- demo: <id>`. */
import type { Scene } from "../scene";
import { colouredSky } from "./coloured-sky";
import { firstColour } from "./first-colour";
import { litHulls } from "./lit-hulls";
import { realFlames } from "./real-flames";
import { sixSkies } from "./six-skies";
import { stationArm } from "./station-arm";
import { stationGrows } from "./station-grows";
import { stationSizes } from "./station-sizes";
import { stationWorks } from "./station-works";
import { watchMode } from "./watch-mode";
import { workingLook } from "./working-look";

export const SCENES: readonly Scene[] = [litHulls, realFlames, workingLook, stationWorks, stationGrows, watchMode, stationSizes, stationArm, colouredSky, firstColour, sixSkies];

export function sceneById(id: string): Scene | null {
  return SCENES.find((scene) => scene.id === id) ?? null;
}
