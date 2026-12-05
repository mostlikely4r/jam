/**
 * Module definitions in the hull designer (`docs/module-definitions-plan.md`, step 6): copying
 * one, renaming it and deleting it. A definition is a module item in src/items.json; its place on
 * the mount types' lists and its drawn art are the hull file's. Kept out of the panel code so the
 * rules can be tested without a page.
 */
import { acceptLike, acceptNowhere, DECAL_PARTS, HULL_INFO, HULL_MOUNTS, MOUNT_ACCEPTS, PART_ART, hullName, acceptsChanged } from "../fitting";
import { ITEMS, itemsFileNow, useItemsFile, type ItemDef } from "../items";
import { definitionsOf, isDefinition, partOf, PARTS, SHIP_MODELS, SUBTYPES, type PartId, type SubtypeId } from "../parts";
import { PROGRAMS } from "../programs";
import { stationSettings, walk, type World } from "./world";

/** Where a copy comes from: a definition there is, or a sub-type's code defaults. */
export type CopySource = { definition: PartId } | { subtype: SubtypeId };

/**
 * An id made from a name: camelCase, letters and digits only, unique against every item, program
 * and hull id. It never changes after, so saves and worlds needn't follow a rename.
 */
export function definitionId(name: string): PartId {
  const words = name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((word) => word !== "");
  const camel = words.map((word, i) => (i === 0 ? word.charAt(0).toLowerCase() + word.slice(1) : word.charAt(0).toUpperCase() + word.slice(1))).join("");
  const stem = /^[A-Za-z]/.test(camel) ? camel : `module${camel}`;
  const taken = new Set<string>([...ITEMS.map((item) => item.id), ...PARTS.map((part) => part.id), ...PROGRAMS.map((program) => program.id), ...SHIP_MODELS]);
  if (!taken.has(stem)) return stem;
  let n = 2;
  while (taken.has(`${stem}${n}`)) n++;
  return `${stem}${n}`;
}

/** The module item a definition is, as the file would keep it now: every stat in it. */
function fileItem(id: PartId): ItemDef | undefined {
  return itemsFileNow().items.find((item) => item.id === id && item.type === "module");
}

/** A sub-type's code defaults as a module item, under a new id and name. */
function defaultsItem(subtype: SubtypeId, id: PartId, name: string): ItemDef {
  const { label: _label, icon, shape, price, description, consumes, ...stats } = JSON.parse(JSON.stringify(SUBTYPES[subtype].defaults)) as (typeof SUBTYPES)[SubtypeId]["defaults"];
  return {
    id,
    name,
    type: "module",
    subtype,
    ...stats,
    description,
    shape: shape ?? { w: 1, h: 1 },
    price,
    blueprintPrice: Math.round(price * 0.75),
    icon,
    ...(consumes ? { consumes } : {}),
  };
}

/**
 * Copies a definition, or makes one from a sub-type's defaults, under a new name. A copy has
 * everything of its source: stats, icon, art, recipe, and a place on every mount type's list
 * its source is on. One from defaults goes on every list that has a definition of its sub-type.
 * No station sells it until one is given its blueprint. Answers the new id.
 */
export function copyDefinition(source: CopySource, name: string): PartId {
  const label = name.trim() || "New module";
  const id = definitionId(label);
  const file = itemsFileNow();
  let item: ItemDef;
  let at = file.items.length;
  if ("definition" in source) {
    const from = fileItem(source.definition);
    if (!from) throw new Error(`No module definition "${source.definition}" to copy`);
    item = { ...JSON.parse(JSON.stringify(from)), id, name: label };
    at = file.items.findIndex((each) => each.id === source.definition) + 1;
  } else {
    item = defaultsItem(source.subtype, id, label);
    const last = file.items.map((each) => each.subtype).lastIndexOf(source.subtype);
    if (last >= 0) at = last + 1;
  }
  file.items.splice(at, 0, item);
  useItemsFile(file);
  if ("definition" in source) {
    acceptLike(id, source.definition);
    const art = PART_ART[source.definition];
    if (art) PART_ART[id] = JSON.parse(JSON.stringify(art));
  } else {
    const kin = definitionsOf(source.subtype)
      .map((part) => part.id)
      .filter((each) => each !== id);
    for (const list of Object.values(MOUNT_ACCEPTS)) if (kin.some((each) => list.includes(each)) && !list.includes(id)) list.push(id);
    acceptsChanged();
  }
  return id;
}

/** Renames a definition: its name only. Its id stays, so nothing that names it has to follow. */
export function renameDefinition(id: PartId, name: string): boolean {
  const label = name.trim();
  const item = ITEMS.find((each) => each.id === id && each.type === "module");
  if (!item || label === "") return false;
  const file = itemsFileNow();
  const kept = file.items.find((each) => each.id === id)!;
  kept.name = label;
  useItemsFile(file);
  return true;
}

/**
 * Every place the files name a definition, in words: a hull's mount default or what it holds
 * inside, a hull's loadout, a station's shop in the world file (what it sells, wants or stocks),
 * and an item's recipe. A definition named anywhere can't be deleted.
 */
export function whereNamed(id: PartId, world: World): string[] {
  const out: string[] = [];
  for (const model of SHIP_MODELS) {
    for (const mount of HULL_MOUNTS[model] ?? []) {
      if (mount.default === id) out.push(`${hullName(model)}: ${mount.name}'s default`);
      if (mount.defaultInside?.includes(id)) out.push(`${hullName(model)}: inside ${mount.name}`);
    }
    for (const loadout of HULL_INFO[model]?.loadouts ?? []) {
      if (loadout.core.includes(id) || loadout.comfort.includes(id)) out.push(`${hullName(model)}: the ${loadout.name} loadout`);
    }
  }
  const blueprint = `blueprint:${id}`;
  for (const { node } of walk(world)) {
    if (node.kind !== "station") continue;
    const shop = stationSettings(node);
    if (shop.unlocked.includes(id)) out.push(`${node.name}: sells it (world file)`);
    if (shop.wanted.includes(id)) out.push(`${node.name}: saves for its blueprint (world file)`);
    if (shop.items.some((each) => each.item === id || each.item === blueprint)) out.push(`${node.name}: stocks it (world file)`);
  }
  for (const item of ITEMS) if (item.recipe?.inputs.some((each) => each.item === id)) out.push(`${item.name}: its recipe takes it in`);
  return out;
}

/**
 * Deletes a definition, unless the files still name it: then nothing changes and the places are
 * answered, to clear first. A save holding one is fine: it drops it on load.
 */
export function deleteDefinition(id: PartId, world: World): { deleted: true } | { refused: string[] } {
  if (!isDefinition(id)) return { refused: [`${id} isn't a module definition`] };
  const named = whereNamed(id, world);
  if (named.length > 0) return { refused: named };
  const file = itemsFileNow();
  file.items = file.items.filter((item) => item.id !== id);
  useItemsFile(file);
  acceptNowhere(id);
  delete PART_ART[id];
  const decal = DECAL_PARTS.indexOf(id);
  if (decal >= 0) DECAL_PARTS.splice(decal, 1);
  return { deleted: true };
}

/** The picker's choices: each definition by name, then each sub-type's code defaults. */
export function copyChoices(): { value: string; label: string; source: CopySource }[] {
  const definitions = PARTS.filter((part) => part.subtype !== undefined)
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((part) => ({ value: `def:${part.id}`, label: part.label, source: { definition: part.id } as CopySource }));
  const defaults = Object.values(SUBTYPES).map((each) => ({ value: `sub:${each.id}`, label: `${each.name} (code defaults)`, source: { subtype: each.id } as CopySource }));
  return [...definitions, ...defaults];
}

/** What a copy is named to start with: "<name> copy". */
export function copyName(source: CopySource): string {
  return "definition" in source ? `${partOf(source.definition).label} copy` : `New ${SUBTYPES[source.subtype].name.toLowerCase()}`;
}
