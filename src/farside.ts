/**
 * What happens to each part of the world out of view, decided once, out loud.
 *
 * Out of view, ships are trip records and fields sleep (see `Sim.recordTraffic`,
 * `Sim.recordFighters`, `Sim.sleepAndWake`). Anything that only runs on flown ships or
 * awake rocks simply doesn't happen there, unless something stands in for it. This list
 * says, for every part of the step and every kind of pilot, which it is.
 *
 * `farside.test.ts` fails when the step calls something, or the pilot file has a pilot
 * class, that isn't in here. That's the point: a new system can't be added without
 * someone deciding what it does out of view. Saying "in view only" is a fine answer, as
 * long as the `far` line says what stands in for it, or why nothing needs to. Then the
 * parity run (`npm run parity`) checks whether the stand-in is any good.
 */
export type FarSide =
  /** Runs the same wherever the camera is: it's cheap, and nothing in it is flown. */
  | { out: "everywhere"; note: string }
  /** Only touches flown ships or awake rocks. `far` says what stands in for it out of view. */
  | { out: "in view only"; far: string }
  /** The machinery that runs things out of view. */
  | { out: "records"; note: string };

/** Every call `Sim.step` makes, by name. */
export const STEP_PARTS: Record<string, FarSide> = {
  discover: { out: "everywhere", note: "What the player's ship has come near: the player is always flown." },
  "clickPilot.update": { out: "everywhere", note: "The player's own autopilot." },
  recordFighters: { out: "records", note: "Pirates and defenders out of view: trips, watches, and dice for when a fight starts. Never on screen (`IN_VIEW`)." },
  recordTraffic: { out: "records", note: "Traffic out of view: trips, mining by the clock, dock visits run by its own pilot, trade runs by its own pilot (a station source in its dock). Never on screen (`IN_VIEW`)." },
  recordLanes: {
    out: "records",
    note: "Lane haulers out of view: a `lane` leg to the end it's bound for by route time, then a stay docked there, where it refuels and trades against the station's real storage and prices (`laneTrade`), and loads or waits as a flown one does. Never on screen (`IN_VIEW`).",
  },
  "pilot.update": {
    out: "in view only",
    far: "Records ask the same mind at each stop: its role's rules in `src/minds.json`, by each action's out-of-view form (`DronePilot.decideLeg`, `Sim.recordLeg`), and their dock visits and buying runs run its in-view rules all at once, so they don't drift apart.",
  },
  settleWanted: {
    out: "in view only",
    far: "A wanted ship settles its fine at a dock the same way wherever it is: a record pays at the end of a leg that ends at one (`recordArrived`, `payWantedFine`). Nothing is turned out of a dock out there: a record's next leg is decided at the stop, and one that can't pay carries on its trip.",
  },
  movePois: { out: "everywhere", note: "Orbits: by the clock anyway." },
  moveDeposits: { out: "everywhere", note: "A few deposits." },
  moveGuards: { out: "everywhere", note: "Turrets ride their station or deposit." },
  sleepAndWake: {
    out: "records",
    note: "Fields far from the camera and every flown ship sleep, and wake with regrowth. One nobody has been near is only a seed, laid the first time it wakes or is mined. A field on screen never sleeps (`IN_VIEW`).",
  },
  carryBodies: {
    out: "in view only",
    far: "Sleeping fields keep their rocks in the field's own frame, so they turn with it on waking. A sleeping field carries nothing else: loose ore or a block left in one stays where it was in space.",
  },
  driftInRocks: { out: "in view only", far: "A sleeping field gets the rocks that would have drifted in all at once on waking (`wakeField`)." },
  moveRocks: {
    out: "in view only",
    far: "Sleeping rocks don't move; a shot gap stays where it was. Blocks in the open out of view just lie there, as loose ore does.",
  },
  dockHasHelm: { out: "in view only", far: "Only asks whether a flown ship's docking has its helm (`docs/docking-plan.md`, step 4)." },
  "pilot.flyDock": { out: "in view only", far: "As for `dockStep`: a record never flies in or out by hand, and is on no beam." },
  dockStep: {
    out: "in view only",
    far: "Pads, berths and lines are for flown ships (`docs/docking-plan.md`, step 4). A record docks with no pad and no fee: its stay is marked on it (`stayAt`), and one whose stay comes into view takes a free place or joins the line (`wakeStay`).",
  },
  swapNews: { out: "in view only", far: "A record swaps news at the start of its dock visit (`dockVisit`)." },
  letGoOfOre: { out: "in view only", far: "Records hold no ore in a beam; loose ore out of view is caught by no one." },
  pullOre: { out: "in view only", far: "Records mine by the clock: `recordOre*` rates, measured from flown ships." },
  pullTowardBodies: { out: "in view only", far: "Records fly the route planner's path, which keeps out of every body's pull." },
  moveOres: { out: "in view only", far: "Loose ore out of view just lies there until someone flown comes by. Forgotten far from every POI and ship, never on screen (`IN_VIEW`)." },
  moveShip: { out: "in view only", far: "Records are placed along their route by the clock (`placeRecord`). A damaged tank leaks out there too: `placeRecord` leaks it each tick, as `moveShip` does flown. Micro asteroids (`gritHits`) leave records alone: ships out of view aren't chasing, and AI ships in view hold the safe speed in grit, so neither side takes damage from it (`docs/cloud-hazards-plan.md`, step 1). Frost (`chillShip`) leaves records alone for the same reason: a record isn't flown through a cloud, and flights out of view are settled by their measured dice, which the cold isn't in (step 2)." },
  towRocks: {
    out: "in view only",
    far: "Traffic tows out of view too, as a `tow` or `block` trip record: it keeps what it carries in its clamp, and the record places the ship, and the load with it, along the route. The player's own clamp is always flown.",
  },
  catchRocks: {
    out: "in view only",
    far: "A record hands its whole rock to the refinery at the end of its trip, or sets its block straight into the site (`Sim.towArrived`), so no catch runs out there. The refinery runs everywhere on what it already holds.",
  },
  touchBodies: { out: "in view only", far: "Record routes never touch a body." },
  burnDown: {
    out: "in view only",
    far: "Only flown ships go critical (from flown hits), and a critical one is never made a record, so it explodes flown. The player's pod is flown wherever it is, as the camera rides it. An NPC's pod is flown in view and a trip record out of it (`moveNpcPods`): placed along a straight line to its station by the clock, in at the time a flown one would take (`podFlightSeconds`).",
  },
  burnOreOnBodies: { out: "in view only", far: "Only loose ore burns, and loose ore out of view doesn't move." },
  upkeepTargets: { out: "everywhere", note: "Only the player picks targets for now, and the player's ship is always flown." },
  autoTarget: {
    out: "everywhere",
    note: "Only flown ships hold targets to search from, and the player is always flown. A record out of view picks nothing, which is what it needs: its mining is a rate, not a queue.",
  },
  moveShots: { out: "in view only", far: "Fights out of view are flown: the dice only say when one starts. Stray shots between traffic aren't modelled yet." },
  fireShots: { out: "in view only", far: "As for shots." },
  burnFires: {
    out: "everywhere",
    note: "Fires run wherever they are; they're cheap and few. But out of view nobody fires a gun, so no fire starts there (`docs/cloud-hazards-plan.md`, step 3). A fire still burning when the camera leaves runs out on its own, as it does in view; only flown ships are in its band, so records never burn.",
  },
  collectOre: { out: "in view only", far: "Records collect at the end of a mining stay, all at once (`takeOre`): plain ore and the field's drops, rolled per broken rock as in view." },
  packLoose: {
    out: "in view only",
    far: "Out of view a ship's scoops are placed at once, and any loose blocks it carried out of view are placed the tick it leaves (`docs/cargo-bays-plan.md`, step 3). Records hold none.",
  },
  shakeLoose: { out: "everywhere", note: "Loose blocks ride only in the player's bays and in AI bays on screen (`docs/cargo-bays-plan.md`, step 3); a ship that leaves view packs them at once, so none ride out there." },
  pullIntakeChunks: { out: "everywhere", note: "Ore on a service ring's beam lands and is paid for wherever the camera is, whoever dropped it, even one that is a record by now. Records drop none: they unload in their visit, all at once (`docs/docking-plan.md`, steps 3 and 4)." },
  unloadOre: { out: "in view only", far: "Records unload during their dock or home visit, run all at once." },
  repairHull: { out: "in view only", far: "As for unloading." },
  mendInCloud: {
    out: "in view only",
    far: "Nanites leave trip records alone: a record isn't flown through a cloud, so nothing mends out there and nothing needs to. A record only loses hull in a fight, and fights out of view are flown.",
  },
  refuel: { out: "in view only", far: "As for unloading: a record fills its tank during its dock or home visit, run all at once (`dockVisit`, `fighterArrived`), from the station's real stock as a flown one does. A record's tank never runs dry out there, since it only burns what its legs were charged." },
  restockAmmo: {
    out: "in view only",
    far: "A record tops up its ammo once at the end of its dock or home visit (`dockVisit`, `fighterArrived`), from the station's real stock as a flown one does: its guns' own boxes first, then the bay (`docs/gun-box-plan.md`). Its mining stay is charged the rounds flown traffic fires for that ore (`chargeMining`, `recordShotsPerOre`), and it never runs dry out there, as its tank doesn't (ammo step 6, `docs/ammo-plan.md`). A fighter record still dry after its home visit stays home and visits again a few seconds on.",
  },
  shortOfAmmo: {
    out: "in view only",
    far: "A record still dry after its dock visit's restock makes the same choice there (`dockVisit`): a job here, a move by `moveHome` (its radio lines only in earshot), or a wait, which `nextLeg` keeps as a stay at its home's dock, visited again every few seconds (ammo step 6). Fighters wait at their base.",
  },
  leaveIfShort: {
    out: "in view only",
    far: "A record runs the same check at the end of its dock visit (`dockVisit`), after it has refuelled from the station's real stock, and moves by the same rule (`moveHome`). Its radio lines are sent only when the player could hear them. Fighters never move.",
  },
  runDry: {
    out: "in view only",
    far: "Running dry, fuel step 4: calls, transfers and rescues happen only between flown ships. A record never runs dry (it burns only what its legs were charged), so it never calls; a ship that runs dry, or flies to one, stays flown and never becomes a record (`callsForFuel`, `rescuing`). Records answering calls are slice 2 (4.5).",
  },
  stockFuel: { out: "everywhere", note: "Once, the first tick with fuel on: every station's starting fuel stock." },
  fireGuards: { out: "in view only", far: "Turrets only fire at flown pirates; a pirate record keeps its watch out of turret range only by luck." },
  spendStationParts: { out: "everywhere", note: "Base economy." },
  buyBlueprints: { out: "everywhere", note: "Base economy." },
  buildProjects: {
    out: "everywhere",
    note: "Base economy: it turns parts into blocks at a pad everywhere. Carrying them is flown, or a `block` record's trip.",
  },
  spendPirateCredits: { out: "everywhere", note: "Pirate base economy." },
  runLanes: { out: "everywhere", note: "Lane haulers spawn and are replaced by lane, wherever they are." },
  deliverBlueprints: { out: "everywhere", note: "Base economy: what nothing will bring arrives at once, wherever the station is." },
  refineBase: { out: "everywhere", note: "Base economy: a whole rock keeps refining while nobody is near." },
  runFactories: { out: "everywhere", note: "Base economy: a station's factories keep working while nobody is near, as its storage does." },
  moveBlackMarket: { out: "everywhere", note: "One ship, flown always. It comes and goes at its lane's far end, never on screen (`IN_VIEW`)." },
  "chatter.update": { out: "everywhere", note: "Radio: it only speaks of what's near the player." },
  "clickPilot.cancel": { out: "everywhere", note: "The player's own autopilot stands down while the player rides a hauler." },
  ride: {
    out: "in view only",
    far: "Nothing stands in: the rider is always on a flown hauler, as a hauler carrying the player never becomes a record (`docs/lane-stops-ride-plan.md`, step 4).",
  },
  rideHint: { out: "everywhere", note: "Radio: a hauler beside the player, docked where the player is, offers the ride once a game." },
  launchDrones: { out: "everywhere", note: "Bay drones (docs/drone-bay-plan.md) launch from the player's ship, which is always flown." },
  throwOre: { out: "everywhere", note: "Bay drones throw ore at their ship: they work round the player, always in view." },
  dockDrones: { out: "everywhere", note: "Bay drones come home to the player's ship, or are lost once far behind it." },
  refuelDrones: { out: "everywhere", note: "Drones in a bay fill from their ship's tanks: the player's, always flown." },
};

/** Every pilot class in pilot.ts. */
export const PILOTS: Record<string, FarSide> = {
  ClickPilot: { out: "everywhere", note: "The player's own ship: always flown, it's where the camera is." },
  DronePilot: {
    out: "records",
    note: "Traffic becomes a record out of view. The player's drones stay flown: they work near the player. A record's mind (`think` in `src/minds.ts`, level \"far\") picks each next leg by the same rules a flown one flies by; actions marked in view only (flee, rescue) are skipped there, and triggers with no answer there (a threat seen, reporting, rescuing) never fire.",
  },
  FighterPilot: { out: "records", note: "Pirates and defenders become records out of view." },
  LanePilot: {
    out: "records",
    note: "Lane haulers become `lane` records out of view (docs/lanes-prices-plan.md, step 5): legs between their ends and stays docked at them.",
  },
  CollectorPilot: {
    out: "everywhere",
    note: "A bay drone works round its ship, the player's: it's flown wherever the player is, and lost if left far behind.",
  },
  FacePilot: {
    out: "everywhere",
    note: "Face target's hands: it turns a flown ship's nose within its own tick, so it goes wherever that ship is flown.",
  },
};

/**
 * Every rule that puts something to sleep, makes it a record, forgets it or lets it leave, by the
 * `Sim` method that runs it, and how it keeps its hands off what is on screen. Each asks
 * `Sim.inView` (the camera's screen plus `VIEW_MARGIN`) before it acts; with no view set (tests,
 * no-player runs, the bots) that is never true, and the rule keeps its distance alone.
 *
 * `farside.test.ts` fails when a method asks `inView` and isn't here, or is here and doesn't.
 */
export const IN_VIEW: Record<string, string> = {
  recordTraffic: "Traffic on screen isn't made a record, and a record that comes on screen is flown again.",
  recordFighters: "As for traffic: pirates and defenders on screen stay flown.",
  recordLanes: "As for traffic: a lane hauler on screen stays flown, and a record that comes on screen is flown again.",
  sleepAndWake: "A field any of whose disc is on screen stays awake, and a sleeping one wakes.",
  layExtraField: "A new field on screen is laid with its rocks at once, not left as a seed.",
  moveOres: "Loose ore and loot on screen aren't forgotten, however far from POIs and ships.",
  scoopsLoose: "An AI ship on screen gets what it scoops as loose blocks and stops now and then to pack them; out of view it places at once (`docs/cargo-bays-plan.md`, step 3).",
  moveBlackMarket: "The black market doesn't appear at its lane's far end while that is on screen, and leaving, flies on until it's off it.",
  moveNpcPods: "An NPC's escape pod on screen is flown; off it, a record placed along a straight line by the clock, flown again once it comes back on screen.",
};

/** Calls in the step that aren't world systems at all. */
export const NOT_PARTS = new Set(["profile.begin", "bodies.map"]);
