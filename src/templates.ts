/**
 * AI ship templates (`docs/ai-hulls-plan.md`): a role plus a weighted pool of hulls. A spawn point
 * in the world names a template; spawning picks a hull from its pool by weight. Kept in the ship
 * file (`src/hulls.json`) and edited on the hull designer's Templates page.
 */

/**
 * How much of the player's rules a ship of the template follows, and so which pilot flies it.
 * Cargo is the complex kind for now: today's traffic, living by the player's rules.
 */
export const TEMPLATE_ROLES = ["cargo", "pirate", "defender", "drone"] as const;
export type TemplateRole = (typeof TEMPLATE_ROLES)[number];
export const TEMPLATE_ROLE_NAMES: Record<TemplateRole, string> = {
  cargo: "Cargo (complex: today's traffic)",
  pirate: "Pirate (a fighter)",
  defender: "Defender (a fighter)",
  drone: "Drone",
};

/**
 * What a spawn point's ships do (`docs/starter-system-plan.md`, step 11): the point's side wins for
 * defenders and pirates, whatever the template's role; on no side, the template's role decides.
 */
export function spawnJob(role: TemplateRole, side: "none" | "pirate" | "defender"): TemplateRole {
  return side === "none" ? role : side;
}

/** A job as the designer shows it beside a spawn point. */
export const SPAWN_JOB_NAMES: Record<TemplateRole, string> = {
  cargo: "cargo traffic: miners that live by the player's rules",
  pirate: "pirates",
  defender: "defenders",
  drone: "drones",
};

/** One hull in a template's pool, and how often it's picked against the others. */
export interface PoolHull {
  model: string;
  weight: number;
}

export interface Template {
  /** What spawn points name it by. Never changes once made, so worlds needn't follow. */
  id: string;
  /** The name people read. */
  name: string;
  role: TemplateRole;
  hulls: PoolHull[];
}

/** The templates there are, in the file's order. The array is kept and refilled, so holders see a change. */
export const TEMPLATES: Template[] = [];

/** A template by id, or undefined. */
export function templateOf(id: string): Template | undefined {
  return TEMPLATES.find((each) => each.id === id);
}

/**
 * Templates read from a file: each with an id, a known role and a pool of hulls there are, a
 * weight being a number of at least 0. A repeated id or a repeated hull in one pool is dropped.
 */
export function readTemplates(raw: unknown, models: readonly string[]): Template[] {
  if (!Array.isArray(raw)) return [];
  const out: Template[] = [];
  for (const each of raw as Partial<Template>[]) {
    if (!each || typeof each !== "object" || typeof each.id !== "string" || each.id.trim() === "") continue;
    if (out.some((other) => other.id === each.id)) continue;
    const role = (TEMPLATE_ROLES as readonly unknown[]).includes(each.role) ? (each.role as TemplateRole) : "cargo";
    const hulls: PoolHull[] = [];
    for (const hull of Array.isArray(each.hulls) ? each.hulls : []) {
      if (!hull || typeof hull.model !== "string" || !models.includes(hull.model) || hulls.some((had) => had.model === hull.model)) continue;
      const weight = typeof hull.weight === "number" && Number.isFinite(hull.weight) ? Math.max(0, hull.weight) : 1;
      hulls.push({ model: hull.model, weight });
    }
    const name = typeof each.name === "string" && each.name.trim() !== "" ? each.name.trim() : each.id;
    out.push({ id: each.id, name, role, hulls });
  }
  return out;
}

/** Puts a file's templates into play. */
export function useTemplates(raw: unknown, models: readonly string[]): void {
  TEMPLATES.splice(0, TEMPLATES.length, ...readTemplates(raw, models));
}

/**
 * A hull from a pool, by weight, with `roll` giving a number in [0, 1). A pool whose weights are
 * all 0 picks evenly; an empty one picks nothing.
 */
export function pickHull(pool: readonly PoolHull[], roll: () => number): string | null {
  if (pool.length === 0) return null;
  const total = pool.reduce((sum, hull) => sum + hull.weight, 0);
  if (total <= 0) return pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))].model;
  let left = roll() * total;
  for (const hull of pool) {
    if (hull.weight <= 0) continue;
    left -= hull.weight;
    if (left < 0) return hull.model;
  }
  // Rounding at the very top: the last hull that can be picked.
  return [...pool].reverse().find((hull) => hull.weight > 0)!.model;
}

/** A template id not used yet, from a name: `pirate`, then `pirate2` and on. */
export function newTemplateId(name: string): string {
  const base = name.trim().replace(/[^A-Za-z0-9]+/g, "") || "template";
  let id = base;
  for (let n = 2; TEMPLATES.some((each) => each.id === id); n++) id = `${base}${n}`;
  return id;
}
