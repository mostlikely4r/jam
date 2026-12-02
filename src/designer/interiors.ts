/**
 * The interiors the designers edit (`docs/docking-plan.md`, step 2): where a frame's or a place's
 * layout sits, and what stops a Save. A frame's layout is the default, saved to `src/hulls.json`;
 * a place may keep its own as an override on the frame's `interior` mount, saved to
 * `src/designer/world.json`. Neither file is written while it holds a layout `checkInterior` refuses.
 */
import { hullMounts, isFrame } from "../fitting";
import { FRAME_PARTS, partOn, resolveParts, type FramePart, type PartOverrides } from "../frameParts";
import type { InteriorPlace, Room } from "../interior";
import { SHIP_MODELS, type ShipModel } from "../parts";
import { interiorPlace, interiorProblems } from "../sim";
import { DEFAULTS } from "../tuning";
import { walk, type World, type WorldNode } from "./world";

/** The interior a frame has with these overrides, or none. */
export function interiorPart(frame: ShipModel, overrides?: PartOverrides): FramePart<"interior"> | undefined {
  return partOn(resolveParts(frame, overrides), "interior");
}

/** Where an interior's rooms sit, at the default cell size where it names none. */
export function placeOf(frame: ShipModel, part: FramePart<"interior">): InteriorPlace {
  return interiorPlace(frame, part, DEFAULTS.interiorCell);
}

/** A frame mount's interior as the hull designer holds it: the part read from the mount's data. */
export function mountInterior(frame: ShipModel, mountId: string): FramePart<"interior"> | undefined {
  const mount = hullMounts(frame).find((each) => each.id === mountId);
  if (!mount || mount.framePart !== "interior") return undefined;
  return { kind: "interior", mount: mount.id, data: FRAME_PARTS.interior.read(mount.data ?? {}) };
}

/** Why the hull file can't be saved, by frame: each frame whose own layout `checkInterior` refuses. */
export function frameLayoutProblems(): string[] {
  const out: string[] = [];
  for (const model of SHIP_MODELS) {
    if (!isFrame(model)) continue;
    const part = interiorPart(model);
    if (!part) continue;
    const problems = interiorProblems(model, part, DEFAULTS.interiorCell);
    if (problems.length > 0) out.push(`${model}'s interior: ${problems.join("; ")}`);
  }
  return out;
}

/** Whether a place keeps a layout of its own, rather than its frame's. */
export function ownsInterior(node: Pick<WorldNode, "frame" | "parts">): boolean {
  const part = interiorPart(node.frame);
  return !!part && !!node.parts[part.mount];
}

/** Gives a place its own layout, or drops it (null) to use its frame's. */
export function setOwnInterior(node: Pick<WorldNode, "frame" | "parts">, rooms: Room[] | null): void {
  const part = interiorPart(node.frame);
  if (!part) return;
  if (rooms === null) delete node.parts[part.mount];
  else node.parts[part.mount] = { ...(node.parts[part.mount] ?? {}), part: "interior", rooms: JSON.parse(JSON.stringify(rooms)) as Room[] };
}

/** Why the world file can't be saved, by place: each place whose own layout `checkInterior` refuses. */
export function worldLayoutProblems(world: World): string[] {
  const out: string[] = [];
  for (const { node } of walk(world)) {
    if (!node.frame || !ownsInterior(node)) continue;
    const part = interiorPart(node.frame, node.parts);
    if (!part) continue;
    const problems = interiorProblems(node.frame, part, DEFAULTS.interiorCell);
    if (problems.length > 0) out.push(`${node.name}'s interior: ${problems.join("; ")}`);
  }
  return out;
}
