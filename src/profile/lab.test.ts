/**
 * The mining lab's rules (`docs/mining-lab-plan.md`): a run is the same run twice, a short limit ends
 * as time, a part with no mount is named rather than flown, and every fit of a seed meets the same
 * rocks. The hulls and parts come from the data, by asking which takes what: the user's hulls are in
 * flux, so no list of them is copied here.
 */
import { describe, expect, it } from "vitest";
import { mountsFor, newFitting, shipModels } from "../fitting";
import type { PartId, ShipModel } from "../parts";
import { labRun, prepare, type Fit } from "./lab";

/** Six game seconds: long enough to fly and shoot, short enough that each run is well under a second. */
const SHORT = 0.1;

/** Whether a hull takes a part, asked of the fitting rules on the hull's own default fit. */
function takes(model: ShipModel, id: PartId): boolean {
  return mountsFor({ ...newFitting(model), model }, id).length > 0;
}

/** A hull and a fit of it that really goes on: the first hull in the file with a gun mount, and Gun 1. */
function gunShip(): Fit {
  for (const model of shipModels()) if (takes(model, "gun1" as PartId)) return { name: `${model} gun1`, model, parts: ["gun1" as PartId] };
  throw new Error("no hull in the file takes a gun");
}

/** A hull that has no mount for a part, and that part: the first hull the part won't go on. */
function withoutMount(id: PartId): { model: ShipModel; part: PartId } {
  for (const model of shipModels()) if (!takes(model, id)) return { model, part: id };
  throw new Error(`every hull in the file takes ${id}`);
}

describe("the mining lab", () => {
  it("flies the same run twice, given the same fit and seed", () => {
    const fit = gunShip();
    const once = labRun(fit, 3, SHORT);
    const twice = labRun(fit, 3, SHORT);
    expect(once).toEqual(twice);
    expect(once.fitted).toBe(true);
  });

  it("ends a short run as time, with a hold to fill", () => {
    const outcome = labRun(gunShip(), 1, SHORT);
    if (!outcome.fitted) throw new Error(`the fit went on no mount: ${outcome.missing.join(", ")}`);
    expect(outcome.run.end).toBe("time");
    expect(outcome.run.seconds).toBeCloseTo(SHORT * 60, 5);
    expect(outcome.run.hold).toBeGreaterThan(0);
  });

  it("names the part a hull has no mount for, rather than flying it", () => {
    const { model, part } = withoutMount("turret" as PartId);
    expect(labRun({ name: `${model} ${part}`, model, parts: [part] }, 1, SHORT)).toEqual({ fitted: false, missing: [part] });
  });

  it("starts every fit of a seed among the same rocks", () => {
    const gun = gunShip();
    const one = prepare(gun, 5);
    const other = prepare({ name: "tractor", model: gun.model, parts: ["tractor" as PartId] }, 5);
    const missing = [...("missing" in one ? one.missing : []), ...("missing" in other ? other.missing : [])];
    if ("missing" in one || "missing" in other) throw new Error(`a fit went on no mount: ${missing.join(", ")}`);
    const { sim, ship } = one.prepared;
    expect([other.prepared.ship.x, other.prepared.ship.y]).toEqual([ship.x, ship.y]);
    // The same rocks in the same places: the field is laid from the seed alone.
    const rocks = (each: typeof sim) => each.rocks.map((rock) => [rock.x, rock.y, rock.radius]);
    expect(rocks(other.prepared.sim)).toEqual(rocks(sim));
  });

  it("puts every part of a fit that goes on the ship", () => {
    const gun = gunShip();
    const outcome = prepare(gun, 1);
    expect("prepared" in outcome).toBe(true);
    if ("prepared" in outcome) expect(Object.values(outcome.prepared.ship.fit).map((module) => module?.part)).toContain("gun1");
  });
});
