export const DEFAULTS = {
  weight: 1,
  thrust: 420,
  reverseThrust: 220,
  sideThrust: 200,
  rotationThrust: 400,
  /** With Shift held, how many seconds a thruster key takes to ramp from off to full. */
  throttleRamp: 1.5,

  retro: false,

  shotSpeed: 1100,
  shotsPerSecond: 7,
  shotLife: 1.1,
  rockToughness: 6,
  oreChance: 0.45,
  /** How fast broken pieces drift apart. Zero keeps them moving with the rock. */
  rockBreakSpeed: 0,
  /**
   * A rock that leaves its field faster than this (its own speed, not the field's) is knocked out:
   * nothing pulls it back, and after `rockStraySeconds` out it's gone. Slower ones, the field's own
   * drift, are pulled gently back in, so the field doesn't empty.
   */
  rockStraySpeed: 40,
  rockStraySeconds: 30,
  /** Gun 1 only: the chance each piece of ore from a break flies off, and what it's worth. */
  flingChance: 0.3,
  flingOreAmount: 3,

  /** Draws each place's carrying zones. Every place's own ranges are in its spec, from the layout. */
  showPoiZones: false,
  /** Loose ore this far from every POI's edge and every ship is gone for good. */
  oreForgetDistance: 6000,

  /** Whether a station rebuilds wrecked ships, when its spec doesn't say. A wreck goes to the nearest station that does. */
  stationShipyard: true,
  /**
   * Cells of storage at a base whose spec doesn't say. The player's lockers, its store of whole
   * modules and the ore it holds for the hauler all come out of it. 1200, up from 300: a hull
   * that mines on its own comes back with more ore than a station used to hold at all.
   */
  stationStorage: 1200,
  /** How many cells across a locker is. */
  lockerWidth: 6,
  /** The rows of locker every base gives the player for free. */
  lockerFreeRows: 2,
  /** What one more row of locker costs, bought once and kept. */
  lockerRowPrice: 500,
  dockDrag: 0.25,
  /**
   * Docking inside a station (`docs/docking-plan.md`, step 1). Every number here is a guess to
   * judge in play. World units per room cell of an interior: 5 cells across the station's square.
   */
  interiorCell: 60,
  /** The slowdown inside a station's interior, as the dock's. */
  interiorDrag: 0.25,
  /** The share of the speed along a wall lost in a bump: the part into the wall is all removed. */
  wallScrape: 0.1,
  /** How near the mouth a ship gets its pad, and how far away it loses it. */
  dockClaimRange: 600,
  dockLoseRange: 1200,
  /** Landing: the middle within this of its own pad, slower than `landSpeed`, for half a second. */
  padRadius: 14,
  landSpeed: 15,
  /** The guidance beam catches a ship set to auto this near the mouth and this slow. */
  beamCatch: 150,
  beamCatchSpeed: 60,
  /** How fast the beam carries a ship along its route. */
  beamSpeed: 60,
  /** What being beamed in costs, and what the automatic launch costs. Ships that can't pay go free. */
  autoDockFee: 10,
  launchFee: 10,
  /** How fast the launch tube fires a ship out. */
  launchSpeed: 250,
  /** Everyone docks the new way (`docs/docking-plan.md`, step 4), guesses too: a hand clamp at a berth, the middle within this of it. */
  berthRadius: 20,
  /** How far apart AI ships hold in line off a mouth or a berth. */
  lineSpacing: 110,
  /** How fast an AI ship flies through an interior, or onto a berth, by hand. */
  handDockSpeed: 30,
  /** Seconds a ship with nothing left to do but wait keeps its pad or berth while others are in line. */
  dockYieldSeconds: 20,
  /**
   * The service ring (`docs/docking-plan.md`, step 3), guesses too: a ship in its field slower than
   * `intakeSpeed` (against the station) is served, and drops an ore item every `intakeDrop`
   * seconds onto the beam, which pulls it in at `intakeBeamSpeed`.
   */
  intakeSpeed: 80,
  intakeDrop: 0.2,
  intakeBeamSpeed: 120,

  repairCost: 2,
  repairSpeed: 25,
  rebuildCost: 300,
  /** What a station pays for what it buys back (parts, programs, hulls): a share of its worth. Ore has its own contract. */
  stationBuyShare: 0.6,
  /**
   * Goods quotes (`docs/lanes-prices-plan.md`): a station's price for a good is its worth times a
   * factor of its stock against its target: `quoteEmpty` with none, 1 at target, `quoteFull` at
   * `quoteFullAt` times the target or more, straight between. It buys at its quote times
   * `goodsBuyShare`; ore from miners is paid the quote in full.
   */
  quoteEmpty: 2,
  quoteFull: 0.5,
  quoteFullAt: 2,
  goodsBuyShare: 0.9,
  /** The ore a station that buys ore keeps as its target, for its ore quote. */
  oreTarget: 200,

  safeImpactSpeed: 90,
  /** Hull lost each second for every unit/s a ship goes past a body's burn speed in its air. */
  burnDamage: 0.03,
  damagePerSpeed: 0.12,
  bounce: 0.45,
  /**
   * Landing on a moon (`docs/landing-plan.md`, step 1): touching down slower than this along the
   * surface rests on it instead of bouncing. Then the ground eats the sideways speed at
   * `groundFriction` units/s² and the spin at `groundSpinFriction` rad/s². Guesses to play with.
   */
  restSpeed: 15,
  groundFriction: 150,
  groundSpinFriction: 4,

  partPriceScale: 1,
  partWeightScale: 1,

  /** Dev switch: fitting, unloading programs and the like work in flight, the bay standing in for the locker. */
  fitAnywhere: false,

  floaterStart: true,
  /** The hull the start menu puts the player in. Empty: the floater, or the racer, by `floaterStart`. */
  startHull: "",
  floaterEngine: 0.2,
  /** A course's top speed. The burn out and the brake in keep the trip time right; this only
   * keeps a very long course sane, so stars sit near this and moons well under it. */
  autopilotSpeed: 20000,
  /** A drag order's line is how far the destination drifts in this many seconds. */
  dragSeconds: 4,
  /** A drawn drift is measured against what carries things at the spot, not the ship's motion. */
  dragAbsolute: false,
  /** A drag from the destination nudges its drift by this share of what the same drag would set. */
  nudgeShare: 0.25,
  gun2ShotsPerSecond: 2,
  /** The laser's beam bites this many times a second (`docs/laser-plan.md`). */
  laserBites: 4,
  /** One bite, as a share of a Gun 2 hit: on a rock, on a ship and in its chance to free ore. */
  laserBite: 0.25,
  /** The laser's reach, as a share of the guns'. */
  laserRange: 0.5,
  preciseChance: 0.25,
  turretTurnSpeed: 150,
  turretRange: 0.3333,
  tractorRange: 175,
  /** How wide the tractor beam's catching cone is ahead of the nose, in degrees. 360 catches all round. */
  tractorCone: 30,
  tractorPull: 120,
  tractorSpeed: 100,
  /**
   * How long the player's tractor holds an item at the mouth of a clogged bay, in seconds, trying
   * the entry each tick, before it lets the item go (`docs/cargo-bays-plan.md`, step 2).
   */
  entryWait: 3,
  /**
   * An AI ship in view stops to pack once it holds this many loose blocks, or its entry clogs
   * (`docs/cargo-bays-plan.md`, step 3).
   */
  packAfter: 4,
  /** ...and snaps one into place every this many seconds while it packs, coasting meanwhile. */
  packEach: 1,

  /** A clamp grabs a rock whose edge is this close to the ship's edge (see `docs/clamp-tow-plan.md`). */
  clampRange: 40,
  /** ...and only when it's this slow against the ship. Faster than that, the clamp is refused. */
  clampSpeed: 30,
  /** How much of a towed rock's mass adds to the ship's weight: all of it, unless this is turned down. */
  towMassScale: 1,
  /** The share of a bump's damage a towed rock takes: what hurts it as it would a ship. */
  towDamageScale: 1,
  /** What a whole rock is worth in ore, over what mining it would give: the refinery gets all of it. */
  wholeRockBonus: 2,
  /** How near a station its catch picks up a rock let go of, and how hard it pulls it in, at most. */
  catchRange: 900,
  catchPull: 15,
  /** Seconds the refinery takes over each ore of a whole rock. */
  refineSeconds: 4,
  /** How near a project's site its catch picks up a block let go of, and how hard it pulls it in. */
  siteRange: 300,
  /** Blocks that may wait at a station's block pad at once. */
  blocksWaiting: 2,
  /** The chance a floater that has bought everything else turns tow ship, once a stay. */
  towShipChance: 0.25,
  /** The most of a base's traffic that may be tow ships, as a share. */
  towShipShare: 0.2,

  /** How far from the ship a target stays picked. Past it, it drops and doesn't come back on its own. */
  targetRange: 1500,
  /** Seconds of relative drift a relative line shows: a long line is fast, none is matched. */
  relativeSeconds: 2,
  /** How far ahead the will-collide test looks, in seconds. */
  collideSeconds: 10,

  trafficRacers: 1,
  trafficFloaters: 1,
  showTraffic: false,
  trafficFlees: true,
  /** Traffic and drones don't fire with another ship in the line (`docs/wanted-plan.md`, step 3). */
  holdFireForShips: true,
  /** Traffic far from the camera runs as trip records instead of flown ships. */
  trafficRecords: true,
  /** Ore a minute a racer, then a floater, mines in a field while it's a record: measured from flown ones. */
  recordOreRacer: 4.6,
  recordOreFloater: 2.6,
  /** Pirates and defenders far from the camera with nothing to fight run as trip records too. */
  fighterRecords: true,
  /** Ore a minute a pirate mines in its field while it's a record. */
  recordOrePirate: 4.6,

  /**
   * Fuel: every thruster that fires burns it, on every ship and on the hauler. Off, nothing
   * burns anywhere and the game is the game it was before fuel (see docs/fuel-plan.md).
   */
  fuel: false,
  /** Fuel one thruster burns in a second at full output, so one half open burns half of it. */
  fuelPerThrust: 0.1,
  /**
   * What a ship out of view burns for each 1000 units of its trip: the flown burn per 1000 the
   * same hull made, measured in the step-1 census. A record costs what a flown ship would.
   */
  recordFuelRacer: 0.21,
  recordFuelFloater: 0.26,
  recordFuelPirate: 0.32,
  recordFuelDefender: 0.12,
  /** What a unit of fuel costs at a dock. Step 3 makes it the station's own price. */
  fuelPrice: 5,
  /**
   * A ship heads home when its fuel is under this many trips home: the route planner's path
   * home, at its hull's burn for each 1000 units of it. Near 1 it's cutting it fine.
   */
  fuelReturn: 1.5,
  /**
   * What a damaged fuel tank leaks in a second, as a share of what it holds full: 0.01 empties a
   * tank in a little over a minute and a half. The ship keeps what its other tanks hold.
   */
  fuelLeak: 0.01,
  /**
   * The fuel a station keeps in stock, and starts with once fuel is on: its hauler brings fuel
   * from the nearest hole that makes it up to this, and its dock sells only what it holds.
   */
  fuelStationTarget: 200,
  /**
   * The band a traffic miner's own line falls in, as shares of its station's fuel target: each
   * miner's place in it is rolled once, and below its line the miner moves to another station.
   */
  fuelLeaveLow: 0.1,
  fuelLeaveHigh: 0.25,
  /**
   * Running dry (fuel step 4): two ships this close, drifting together slower than
   * `fuelTransferSpeed`, trade fuel when one is under 10% and the other over 50%, at
   * `fuelTransferRate` a second, free.
   */
  fuelTransferRange: 60,
  fuelTransferSpeed: 15,
  fuelTransferRate: 2,
  /** Whether the player's own tank gives to a ship short of fuel alongside, like anyone's. */
  fuelPlayerGives: true,
  /** Seconds between looks for a rescuer for each open fuel call. */
  fuelRescueCheck: 2,
  /**
   * A ship asleep as a trip record answers a fuel call within this distance (by the same rules as
   * a flown one): it wakes where its record has it and flies the rescue. Fuel step 4.5.
   */
  fuelRecordReach: 8000,
  /**
   * Clouds (`docs/clouds-plan.md`, step 2) do two things to the ships inside: dampening and
   * nanites. One set of numbers for every cloud; per-cloud values wait for terrain to need them.
   */
  /**
   * Dampening: above this speed a ship's own speed bleeds off toward it. Half the floater's usual
   * cruise (80), so a cloud is felt by everything from a racer down; one value, for the try.
   */
  cloudSpeed: 40,
  /** Dampening: how fast the excess bleeds off a second at a full cloud. A rate, so a fast ship coasts down. */
  cloudDrag: 0.5,
  /** Dampening: extra fuel burnt while thrusting at a full cloud: 1 is double the usual burn. */
  cloudFuel: 1,
  /** Nanites: hull points mended a second at a full cloud. A quarter of the dock's speed, so docking stays the quick fix. */
  cloudRepair: 6.25,
  /**
   * Micro asteroids (`docs/cloud-hazards-plan.md`, step 1): below this speed of a ship's own
   * nothing hits. A little over half the floater's cruise (80).
   */
  gritSpeed: 50,
  /** Micro asteroids: hits a second at a full cloud, times the square of how far over the safe speed, in safe speeds. */
  gritRate: 1,
  /** Micro asteroids: hull a hit takes, and module wear where it lands. Under half a shot (4). */
  gritDamage: 1.5,
  /**
   * Frozen (`docs/cloud-hazards-plan.md`, step 2): a gun or a thruster that sits idle in a frozen
   * cloud cools by this much a second, so a full cloud takes 20 s to chill it right through.
   */
  coldRate: 0.05,
  /** Frozen: how fast using a module warms it again, inside a frozen cloud or out: two seconds to warm it right through. */
  warmRate: 0.5,
  /** Frozen: how fast everything thaws once out of a frozen cloud, a second. */
  thawRate: 0.03,
  /** Frozen: the share of its push a thruster loses when fully cold, so a cold engine starts at 30%. */
  coldThrust: 0.7,
  /** Frozen: the chance a fully cold gun has of misfiring on a shot: nothing fires, no round goes, and it warms by a quarter. */
  coldMisfire: 0.8,
  /**
   * Flammable (`docs/cloud-hazards-plan.md`, step 3): the chance a shot fired in flammable cloud has
   * of starting a fire at the muzzle, at a full cloud. A beam rolls it once a second while it's on.
   */
  fireChance: 0.3,
  /** Flammable: how fast a fire's front runs at a full cloud, before each direction's own 0.6 to 1.4. Faster than a floater's cruise. */
  fireSpeed: 120,
  /** Flammable: how deep the band of flame behind a front is. Only the band hurts; behind it is burned out. */
  fireBand: 300,
  /** Flammable: how far from its start a fire runs before it dies, fading over the last fifth: about twice the screen at the widest zoom. */
  fireReach: 6000,
  /** Flammable: hull a ship in the band loses a second at full heat, and module wear on the side facing the fire. */
  fireDamage: 3,
  /**
   * Navigation (`docs/navigation-plan.md`): the margin a path keeps outside a place that ships go
   * round, so ordinary drift doesn't carry it inside.
   */
  navClearance: 150,
  /**
   * The chance each second that a pirate, then a defender, keeping watch as a record starts
   * on a ship in its field it would go after. Then both are flown, and the fight is real.
   * Measured from flown ones (`npm run census`): attacks begun per second spent calm in
   * their field with such a ship there.
   */
  recordSpotPirate: 0.00026,
  recordSpotDefender: 0.0004,
  chatter: true,
  /** Hull edges and rock faces lit from the star (`docs/working-look-plan.md`, steps 1 and 2). Off draws as before. */
  litLook: false,
  /** Plumes, puffs and trails from the thrusters that fire (`docs/real-flames-plan.md`). Off draws as before. */
  realFlames: false,
  /** The coloured sky behind the game (`docs/first-colour-plan.md`, slice 2). Off is black. */
  colouredSky: false,
  /** How bright that sky is: 0 is black, 1 as the guide has it. */
  skyBrightness: 0.4,
  /** How long a main engine's trail lasts, in seconds of sim time; at 0, plumes and puffs and no trails. */
  trailSeconds: 4,
  haulers: true,
  /** The shop only sells what the station has bought a blueprint for. */
  stationUnlocks: false,
  /** A body shows on the chart once the ship has been this many of its radii from it,
   * or inside its air, whichever reaches further. */
  bodySight: 4,
  /** A body is charted from this many times the reach routes keep clear of (its pull and air), too:
   * the ship feels the pull before it bites (`docs/uncharted-plan.md`). The plan's 1.5 was too late:
   * a ship at cruise heading straight at a Planet-sized body hit it; 3 grazed it, 4 clears it. */
  bodyFeel: 4,
  /** What a chart costs at `chartPriceAt` along the tree (`docs/uncharted-plan.md`, step 2); it grows with the square of the distance. */
  chartPrice: 5,
  /** The sum of orbits a chart costs `chartPrice` at: the home Station's neighbour fields. */
  chartPriceAt: 43900,
  /** Credits the station holds back before spending on blueprints. */
  stationCashBuffer: 300,
  trafficBuffer: 400,
  /** Where traffic starts: this share of the field's radius past its middle, away from the player's start. */
  trafficStartShare: 0.4,
  /**
   * How much better a trade it knows of must pay than its own mining, credits a second, for traffic
   * to go trading instead (`docs/lanes-prices-plan.md`, step 4): 0.2 is 20% better.
   */
  tradeEdge: 0.2,
  /** How much higher a miner counts its own home's ore price when choosing where to sell: 0.1 is 10%. */
  homeOreBonus: 0.1,
  /**
   * Seconds traffic sits at a station that refuses its ore (no room, no credits) before it decides what to do
   * instead: the next station, a deposit, more mining, or a wait at home. Long enough not to flicker
   * on a store that's emptying anyway.
   */
  turnAwaySeconds: 5,
  /**
   * A miner whose ore was refused takes it to another station only if the fuel there and home
   * again costs at most this share of what the load sells for there (`docs/starter-system-plan.md`,
   * step 6).
   */
  refusedFuelShare: 0.5,
  /** Seconds news of what's sold where is trusted, from when it was seen. */
  newsLife: 7200,
  /** After pirates kill a ship, how many seconds before it will buy from them again. */
  pirateGrudgeSeconds: 900,
  /** Hits from one ship before traffic runs home to report it, and how many seconds each hit takes to be forgotten. */
  trafficPatience: 3,
  /**
   * Credits a wanted ship pays the station it docks at to clear its mark
   * (`docs/wanted-plan.md`, step 4): taken from what its load just earned there.
   */
  wantedFine: 150,
  /**
   * Seconds a wanted ship that can't pay sits in a dock before it's turned out to its work again.
   * The player is never turned out: the fine waits for the credits.
   */
  wantedShelterSeconds: 20,
  /**
   * The chance that traffic leaving the station heads for another field at random: a nearer one
   * more often, each weighted by 1 / (trip seconds)^`fieldWanderPower` (`docs/laser-plan.md`, step 6).
   */
  fieldWanderChance: 0.02,
  /** How much nearer fields win a wander: each is weighted by 1 / (trip seconds, at least 60)^this. 0: evenly. */
  fieldWanderPower: 2,
  /** Up to this many seconds of trip each field is let off by luck, so a field nearly as near gets picked too. */
  fieldLuckSeconds: 60,
  /** Seconds of trip a ship will take on to go back to the field it worked last. */
  fieldHabitSeconds: 60,
  /** A field holding less than this share of its rocks counts as empty. */
  fieldEmptyShare: 0.3,
  /** After pirates kill a ship, the chance on each trip that it keeps away from that field, and for how many seconds. */
  fieldFearChance: 0.5,
  fieldFearSeconds: 1800,
  grudgeFadeSeconds: 60,
  /** A victim this close to a defender reports to it there and then, instead of flying home. */
  witnessRange: 800,
  /** Traffic leaves ore it didn't break loose alone within this distance of the player: the size of the dock area. */
  trafficOreGap: 150,
  droneBuffer: 500,
  /** Puts a deposit in the world without paying for it, for testing. */
  depositFree: false,
  /** How far outside the edge of its POI a deposit sits. */
  depositGap: 300,
  /** How close a ship has to be to trade with a deposit. */
  depositReach: 150,
  depositCapacity: 300,
  /** Credits a deposit pays per ore dropped, and asks per ore bought. */
  depositPays: 3,
  depositSells: 7,
  /** The share of full loads traffic drops at a deposit for no reason but saving the trip. */
  depositDropChance: 0.25,
  /** Credits to fund a deposit, and the station's parts it's then built from. */
  depositPrice: 3000,
  depositParts: 150,
  /** Parts per second going into construction. */
  depositBuildRate: 0.5,
  /** How far from what they stand on the turrets reach. Pirates treat this as their edge. */
  guardRange: 1200,
  guardShotsPerSecond: 1,
  /** Radians per second. */
  guardTurn: 3,
  stationGuardCount: 4,
  /** The station's turrets float in an arc facing the field: how wide, and how far out. */
  stationGuardArc: 60,
  stationGuardDistance: 450,
  depositGuardCount: 2,
  stationGuardPrice: 3500,
  stationGuardParts: 120,
  depositGuardPrice: 2000,
  depositGuardParts: 60,
  guardsStationFree: false,
  guardsDepositFree: false,
  /** Items a lane hauler moves a second, in or out, at a dock. */
  haulerLoadRate: 2,
  /** Room a lane hauler has for items, in volume (an item's volume starts as the area of its shape). */
  haulerVolume: 480,
  /**
   * The share of a lane hauler's hold whose load pays its round trip to the hole
   * (`docs/starter-system-plan.md`, step 2): a station's carry, the spread on its ore and fuel, is
   * the trip's fuel at the hole's price over this share of the hold.
   */
  carryLoadShare: 0.25,
  /** A new lane hauler's credits, from outside the world (`docs/lanes-prices-plan.md`). */
  laneStartCredits: 2000,
  /** Seconds before a lost lane hauler is replaced. */
  laneRespawn: 600,
  /** Seconds a lane hauler with nothing worth carrying waits at its end before asking again. */
  laneWait: 30,
  /** How fast a lane hauler cruises between its ends. */
  laneCruiseSpeed: 400,
  /** Credits a ride on a lane hauler costs a leg, paid to the hauler as it leaves each stop (`docs/lane-stops-ride-plan.md`, step 6). */
  rideFare: 5,
  /** Seconds at least a lane hauler stays loading while the player is docked beside it, so there's time to board. */
  rideHold: 20,
  /**
   * How fast a lane hauler touches down on a landing site, units/s relative to the ground
   * (`docs/landing-plan.md`, step 2). Its descent slows to this by the top of the site's dock.
   */
  touchdownSpeed: 20,
  /**
   * Fuel a lane hauler's trip record pays for each landing on a grounded site, and again for each
   * climb back up, on top of its legs (`docs/landing-plan.md`, step 3). Measured from flown landings
   * (`src/profile/landing.ts`, 2026-12-01): about 3.5 down and 1.0 up, so 2.27 each on average.
   */
  landingFuel: 2.27,
  /** What a lane hauler adds to a blueprint's price for bringing it, as a share. */
  laneDeliveryFee: 0.2,
  /** A base asks for a part while it holds fewer of it than this. */
  itemTarget: 4,
  /**
   * Rounds in a full ammo box (`docs/ammo-plan.md`). Set from step 1's measurement: a starter's 3
   * boxes last about 1.5 full loads, and less than a full tank's worth of mining fires.
   */
  ammoRounds: 20,
  /** Seconds an empty gun takes to load a box from the bay (`docs/gun-box-plan.md`). A guess, for the user to tune. */
  reloadSeconds: 1.5,
  /** Ammo boxes every station keeps as its target, so its price rises as its stock falls and haulers bring more. */
  ammoTarget: 30,
  /**
   * Rounds a trip record is charged for each ore its mining stay takes, out of view (ammo step 6,
   * `docs/ammo-plan.md`): what flown traffic fires, measured at 2.9 shots an ore with both guns
   * firing from boxes (`docs/parity-log.md`, 2026-11-29).
   */
  recordShotsPerOre: 2.9,
  chatterRange: 1500,
  /** Meetings before a regular knows the player as a regular, and talks like it (`docs/chatter-faces-plan.md`). */
  regularMeetings: 3,
  /** Meetings before a regular counts the player a friend. */
  friendMeetings: 10,

  pirates: 1,
  defenders: 1,
  visionRange: 1500,
  visionAngle: 45,
  sightLines: true,
  detectSeconds: 1,
  /**
   * Seconds a fighter keeps its target while it's out of its cone but still in view
   * (`docs/wanted-plan.md`, step 2): a ship crossing its nose doesn't shake it off.
   */
  keepTargetSeconds: 4,
  shotDamage: 4,
  /** Hits wear the module on the nearest mount, as well as the hull. */
  moduleDamage: true,
  /** Hull points of hits a module takes before it's destroyed. Half that and it stops working. */
  moduleToughness: 30,
  /** How much tougher a ship's core is: main and turning thrusters, and the computer. */
  coreToughness: 2.5,
  /** Seconds a ship is out of control after its hull gives out, before it explodes. */
  criticalSeconds: 2.5,
  /** After a wreck, the pod flies to a shipyard and you pick a bare hull or a rebuild. Off: a bare hull, at once. */
  askHull: true,
  /** The top speed of the player's escape pod, flying itself to a shipyard. */
  podSpeed: 1500,
  /** The pod's push and brake, as a share of a bare racer's main thrust: never below 1. */
  podThrust: 1,
  /** How long a full rebuild takes, and how much longer for each part beyond the bare hull. */
  rebuildSeconds: 20,
  rebuildSecondsPerPart: 4,
  pirateStartOre: 40,
  pirateLimit: 2,
  /** The pirate base's starting money, and what it keeps back for rebuilds before buying anything. */
  pirateStartCredits: 800,
  pirateReserve: 300,
  /** Once every pirate is fully fitted, the base buys new hulls from the black market, up to this many pirates. */
  pirateCapMax: 4,
  pirateHullPrice: 1000,
  /** Range for buying ore at the pirate base. */
  pirateBaseReach: 400,
  /** The black market: when it first calls, how often, what it pays per ore and how much it takes. */
  blackMarketFirst: 450,
  blackMarketInterval: 600,
  /** What the black market pays for an ore, as a share of the item's own price. */
  blackMarketShare: 0.5,
  blackMarketCapacity: 300,
  /** A hurt pirate that can pay for repairs breaks off and goes home, even mid-fight. */
  pirateRetreats: true,
  stationStartCredits: 300,
  stationStartOre: 40,
  /** Of each part its services and its workshop use, what a station starts with. */
  stationStartParts: 10,
  /**
   * The station buys each part its services use (a block's: carbon fibre and steel) from haulers
   * up to this many: repairs, rebuilds, hulls and projects take them, by the block's recipe.
   */
  stationPartsTarget: 40,
  /** Of each part its services use, what a station keeps back from rebuilds and projects, for repairs. */
  stationReserveParts: 5,

  // Station growth (`docs/station-growth-plan.md`).
  /** A station that stays short of something builds a part that makes it. */
  stationGrowth: true,
  /** Short: it holds less than this share of its target. */
  growthShortShare: 0.5,
  /** Seconds in a row it has to be short before it starts building. */
  growthShortSeconds: 600,
  /** Credits a station puts up for having the blocks of a bigger frame brought, shared over them (`docs/station-arm-plan.md`). */
  armPrice: 480,
  /** Seconds that frame takes to slide onto the station. */
  armSlideSeconds: 12,

  defenderPrice: 500,

  testDrones: 0,
  dronePrice: 500,
  droneLimit: 5,
  droneParts: 5,
  /** How full its bay an AI ship waits for before delivering. */
  deliverShare: 1,
  /** How short an AI pilot keeps its braking between places: it cruises no faster than its own
   * thrust can stop it within this distance, so a sluggish hull cruises slower and a hot one
   * faster, by the square root of its thrust (Q-135). At 100: a racer about 290, a floater 125. */
  cruiseRoom: 100,
  droneFieldSpeed: 100,

  // Bay drones (`docs/drone-bay-plan.md`): gear that launches from a drone bay. Guesses, to tune.
  /** How far from your ship a collector looks for loose ore. */
  droneWorkRadius: 600,
  /** How fast a collector throws ore at your ship, over your own speed. */
  droneThrowSpeed: 60,
  /** Seconds before ore a collector threw may be caught again, by any drone. */
  droneThrowSeconds: 8,
  /** Fuel a second a drone in its bay takes from your tanks. */
  droneRefuelRate: 0.5,
  /** Seconds between one drone launching and the next. */
  droneLaunchGap: 0.5,

  zoom: 0.8,
  lookahead: 0,
};

export type Tuning = typeof DEFAULTS;

/**
 * The values that differ from the defaults: all a browser or a save keeps of the tuning, so a
 * default changed later reaches it, rather than the old one staying frozen in its copy.
 */
export function changedTuning(tuning: Tuning): Partial<Tuning> {
  const changed: Partial<Tuning> = {};
  for (const key of Object.keys(DEFAULTS) as (keyof Tuning)[]) {
    if (tuning[key] !== DEFAULTS[key]) Object.assign(changed, { [key]: tuning[key] });
  }
  return changed;
}

/** Puts kept changes into a tuning: only keys it knows, and JSON's null back to infinity. */
export function applyTuning(into: Tuning, changed: Record<string, unknown>): Tuning {
  for (const key of Object.keys(DEFAULTS) as (keyof Tuning)[]) {
    if (!(key in changed)) continue;
    const value = changed[key] === null ? Infinity : changed[key];
    if (typeof value === typeof DEFAULTS[key]) Object.assign(into, { [key]: value });
  }
  return into;
}

/** Which control a thruster answers to: the same roles the mounts carry. */
export type ThrusterId = import("./parts").ThrusterRole;
export type TuningKey = {
  [K in keyof Tuning]: Tuning[K] extends number ? K : never;
}[keyof Tuning];

export type SwitchKey = {
  [K in keyof Tuning]: Tuning[K] extends boolean ? K : never;
}[keyof Tuning];

export interface Slider {
  key: TuningKey;
  label: string;
  min: number;
  max: number;
  step: number;
  /** One step past the maximum means no limit at all. */
  infinite?: boolean;
}

export interface Group {
  title: string;
  sliders: Slider[];
  switches?: { key: SwitchKey; label: string }[];
}

export const GROUPS: Group[] = [
  {
    title: "Thrusters",
    sliders: [
      { key: "weight", label: "Weight", min: 0.25, max: 5, step: 0.05 },
      { key: "thrust", label: "Main thrust", min: 100, max: 1500, step: 10 },
      { key: "reverseThrust", label: "Reverse thrust", min: 0, max: 1000, step: 10 },
      { key: "sideThrust", label: "Side thrust", min: 0, max: 1000, step: 10 },
      { key: "rotationThrust", label: "Rotation thrust", min: 30, max: 1500, step: 10 },
      { key: "throttleRamp", label: "Shift throttle: seconds from off to full", min: 0.2, max: 6, step: 0.1 },
    ],
  },
  {
    title: "Shooting",
    sliders: [
      { key: "shotSpeed", label: "Shot speed", min: 300, max: 3000, step: 25 },
      { key: "shotsPerSecond", label: "Shots per second", min: 1, max: 20, step: 0.5 },
      { key: "shotLife", label: "Shot life (s)", min: 0.2, max: 3, step: 0.05 },
      { key: "rockToughness", label: "Rock toughness", min: 1, max: 20, step: 1 },
      { key: "oreChance", label: "Ore chance", min: 0, max: 1, step: 0.05 },
      { key: "rockBreakSpeed", label: "Broken pieces drift apart at", min: 0, max: 60, step: 1 },
      { key: "rockStraySpeed", label: "A rock leaving its field faster than this flies off", min: 0, max: 200, step: 5 },
      { key: "rockStraySeconds", label: "A rock knocked out of its field is gone after (s)", min: 1, max: 300, step: 1 },
      { key: "flingChance", label: "Gun 1: chance break ore flies off", min: 0, max: 1, step: 0.05 },
      { key: "flingOreAmount", label: "Gun 1: ore a flung piece is worth", min: 1, max: 10, step: 1 },
    ],
  },
  // The field's, station's and pirate base's own numbers live in the system designer (O).
  {
    title: "POI carrying",
    sliders: [],
    switches: [{ key: "showPoiZones", label: "Show POI zones (each place's carrying is set in the designer)" }],
  },
  {
    title: "Loose ore",
    sliders: [
      {
        key: "oreForgetDistance",
        label: "Gone when this far from every POI and ship",
        min: 1000,
        max: 20000,
        step: 500,
        infinite: true,
      },
    ],
  },
  {
    title: "Station",
    sliders: [
      { key: "dockDrag", label: "Dock zone slowdown", min: 0, max: 3, step: 0.05 },
      { key: "interiorDrag", label: "Slowdown inside a station", min: 0, max: 3, step: 0.05 },
      { key: "wallScrape", label: "Speed lost along a wall in a bump", min: 0, max: 1, step: 0.05 },
      { key: "dockClaimRange", label: "Pad claimed this near the mouth", min: 100, max: 3000, step: 50 },
      { key: "dockLoseRange", label: "Pad lost this far from the mouth", min: 200, max: 6000, step: 50 },
      { key: "padRadius", label: "Landing: this near the pad's middle", min: 2, max: 40, step: 1 },
      { key: "landSpeed", label: "Landing: slower than", min: 1, max: 60, step: 1 },
      { key: "beamCatch", label: "Beam catches this near the mouth", min: 20, max: 600, step: 10 },
      { key: "beamCatchSpeed", label: "Beam catches slower than", min: 5, max: 300, step: 5 },
      { key: "beamSpeed", label: "Beam carries at", min: 10, max: 300, step: 5 },
      { key: "autoDockFee", label: "Auto-dock fee (credits)", min: 0, max: 200, step: 1 },
      { key: "launchFee", label: "Launch fee (credits)", min: 0, max: 200, step: 1 },
      { key: "launchSpeed", label: "Launch tube speed", min: 50, max: 800, step: 10 },
      { key: "berthRadius", label: "Berth: clamps this near its middle", min: 2, max: 80, step: 1 },
      { key: "lineSpacing", label: "Space between AI ships in line", min: 40, max: 400, step: 10 },
      { key: "handDockSpeed", label: "AI ships flying in by hand at", min: 5, max: 120, step: 5 },
      { key: "dockYieldSeconds", label: "Idle ship gives its pad up after (s)", min: 1, max: 300, step: 1 },
      { key: "intakeSpeed", label: "Service ring serves slower than", min: 10, max: 300, step: 5 },
      { key: "intakeDrop", label: "Service ring: seconds between ore drops", min: 0.05, max: 2, step: 0.05 },
      { key: "intakeBeamSpeed", label: "Service ring beam pulls ore at", min: 20, max: 500, step: 10 },
    ],
  },
  {
    title: "Repairs",
    sliders: [
      { key: "repairCost", label: "Credits per hull point", min: 0, max: 20, step: 1 },
      { key: "repairSpeed", label: "Hull points per second", min: 1, max: 100, step: 1 },
      { key: "rebuildCost", label: "A hull's frame, where the hull designer sets no price (a rebuild adds its parts)", min: 0, max: 2000, step: 50 },
    ],
  },
  {
    title: "Impacts",
    sliders: [
      { key: "safeImpactSpeed", label: "Safe impact speed", min: 0, max: 400, step: 5 },
      { key: "damagePerSpeed", label: "Damage per speed", min: 0, max: 0.6, step: 0.01 },
      { key: "bounce", label: "Bounce", min: 0, max: 1, step: 0.05 },
      { key: "restSpeed", label: "Ground: rests on it slower than this along the surface", min: 0, max: 100, step: 1 },
      { key: "groundFriction", label: "Ground: sideways speed it eats per second", min: 0, max: 600, step: 10 },
      { key: "groundSpinFriction", label: "Ground: spin it eats per second", min: 0, max: 40, step: 1 },
    ],
  },
  {
    title: "Parts",
    sliders: [
      { key: "partPriceScale", label: "Part A a module is made from: share of its price", min: 0, max: 5, step: 0.1 },
      { key: "stationBuyShare", label: "A station buys back at: share of worth", min: 0, max: 1, step: 0.05 },
      { key: "quoteEmpty", label: "Goods: price with none in stock, times worth", min: 1, max: 5, step: 0.1 },
      { key: "quoteFull", label: "Goods: price well above target, times worth", min: 0.05, max: 1, step: 0.05 },
      { key: "quoteFullAt", label: "Goods: stock (times target) where the low price starts", min: 1.1, max: 5, step: 0.1 },
      { key: "goodsBuyShare", label: "Goods: a station buys at its price times", min: 0.5, max: 1, step: 0.01 },
      { key: "oreTarget", label: "Goods: ore a station keeps as its target", min: 0, max: 2000, step: 10 },
      { key: "partWeightScale", label: "Weight scale", min: 0, max: 5, step: 0.1 },
    ],
    switches: [{ key: "fitAnywhere", label: "Fit anywhere: the ship screen works in flight, the bay standing in for the locker" }],
  },
  {
    title: "New ship",
    sliders: [
      { key: "floaterEngine", label: "Engine power, all thrusters", min: 0.05, max: 1, step: 0.05 },
      { key: "autopilotSpeed", label: "Autopilot top speed", min: 1000, max: 60000, step: 500 },
      { key: "dragSeconds", label: "Drag order: seconds of drift the line shows", min: 1, max: 15, step: 0.5 },
      { key: "nudgeShare", label: "Nudge from the destination: share of a full drag", min: 0.05, max: 1, step: 0.05 },
      { key: "gun2ShotsPerSecond", label: "Gun 2 shots per second", min: 0.5, max: 7, step: 0.5 },
      { key: "preciseChance", label: "Gun 2 chance a hit frees ore", min: 0, max: 1, step: 0.05 },
      { key: "laserBites", label: "Laser bites per second", min: 1, max: 20, step: 1 },
      { key: "laserBite", label: "Laser bite: share of a Gun 2 hit", min: 0.05, max: 1, step: 0.05 },
      { key: "laserRange", label: "Laser share of the gun range", min: 0.1, max: 1, step: 0.05 },
      { key: "turretTurnSpeed", label: "Turret turn speed (degrees per second)", min: 30, max: 720, step: 10 },
      { key: "turretRange", label: "Turret share of the gun's range", min: 0.1, max: 1, step: 0.05 },
      { key: "tractorRange", label: "Tractor range", min: 50, max: 1500, step: 25 },
      { key: "tractorCone", label: "Tractor cone (degrees)", min: 5, max: 360, step: 5 },
      { key: "tractorPull", label: "Tractor pull strength", min: 10, max: 600, step: 10 },
      { key: "tractorSpeed", label: "Tractor ore speed", min: 10, max: 400, step: 10 },
      { key: "entryWait", label: "Seconds the tractor holds a piece at a clogged bay", min: 0, max: 15, step: 0.5 },
      { key: "packAfter", label: "Traffic in view packs at this many loose blocks", min: 1, max: 20, step: 1 },
      { key: "packEach", label: "Traffic packing: seconds per block", min: 0, max: 5, step: 0.25 },
      { key: "clampRange", label: "Clamp reach past the ship (40)", min: 0, max: 400, step: 5 },
      { key: "clampSpeed", label: "Clamp: fastest the rock may drift", min: 5, max: 200, step: 5 },
      { key: "towMassScale", label: "Towed rock's mass, as a share of its own", min: 0, max: 3, step: 0.1 },
      { key: "towDamageScale", label: "Towed rock's damage share", min: 0, max: 3, step: 0.1 },
      { key: "wholeRockBonus", label: "Whole rock ore, over mining it", min: 1, max: 5, step: 0.25 },
      { key: "catchRange", label: "Station catch range", min: 100, max: 3000, step: 50 },
      { key: "catchPull", label: "Catch pull strength", min: 1, max: 200, step: 1 },
      { key: "refineSeconds", label: "Refinery: seconds an ore", min: 0.5, max: 30, step: 0.5 },
    ],
    switches: [
      { key: "floaterStart", label: "Start in the new ship (on restart)" },
      { key: "dragAbsolute", label: "Drag drift is against the POI, not your motion" },
    ],
  },
  {
    title: "Targeting",
    sliders: [
      { key: "targetRange", label: "Lock range", min: 200, max: 6000, step: 50 },
      { key: "relativeSeconds", label: "Relative line: seconds of drift it shows", min: 0.5, max: 10, step: 0.5 },
      { key: "collideSeconds", label: "Will-collide looks this many seconds ahead", min: 1, max: 60, step: 1 },
    ],
  },
  {
    title: "Traffic",
    sliders: [
      { key: "trafficRacers", label: "First ships (on restart)", min: 0, max: 10, step: 1 },
      { key: "trafficFloaters", label: "New ships (on restart)", min: 0, max: 10, step: 1 },
      { key: "chatterRange", label: "Radio range", min: 300, max: 5000, step: 100 },
      { key: "regularMeetings", label: "Meetings before a regular knows you", min: 1, max: 20, step: 1 },
      { key: "friendMeetings", label: "Meetings before a regular is a friend", min: 1, max: 40, step: 1 },
      { key: "recordOreRacer", label: "Ore a minute a racer mines out of view", min: 0, max: 20, step: 0.1 },
      { key: "recordOreFloater", label: "Ore a minute a floater mines out of view", min: 0, max: 20, step: 0.1 },
      { key: "recordOrePirate", label: "Ore a minute a pirate mines out of view", min: 0, max: 20, step: 0.1 },
      { key: "recordSpotPirate", label: "Chance a second a pirate out of view starts on a ship", min: 0, max: 0.01, step: 0.00002 },
      { key: "recordSpotDefender", label: "Chance a second a defender out of view starts on a ship", min: 0, max: 0.01, step: 0.00002 },
      { key: "bodySight", label: "Bodies show on the chart from this many radii", min: 1, max: 20, step: 0.5 },
      { key: "bodyFeel", label: "Bodies show on the chart from this many of their keep-out reach", min: 1, max: 5, step: 0.1 },
      { key: "chartPrice", label: "Charts at a station cost this at the distance below", min: 1, max: 100, step: 1 },
      { key: "chartPriceAt", label: "Distance along the orbits a chart costs that at", min: 5000, max: 500000, step: 100 },
      { key: "trailSeconds", label: "Trails last (seconds)", min: 0, max: 20, step: 0.5 },
      { key: "skyBrightness", label: "Sky brightness", min: 0, max: 1, step: 0.05 },
    ],
    switches: [
      { key: "showTraffic", label: "Show traffic readouts and arrows" },
      { key: "trafficFlees", label: "Traffic flees from pirates" },
      { key: "holdFireForShips", label: "Traffic holds fire with a ship in the way" },
      { key: "trafficRecords", label: "Traffic out of view runs as trip records" },
      { key: "fighterRecords", label: "Pirates and defenders out of view run as trip records" },
      { key: "sightLines", label: "Rocks block sight" },
      { key: "chatter", label: "Radio chatter" },
      { key: "litLook", label: "Lit hulls and rocks" },
      { key: "realFlames", label: "Real flames, puffs and trails" },
      { key: "colouredSky", label: "Coloured sky" },
      { key: "haulers", label: "Lane haulers run the trade lanes" },
      { key: "stationUnlocks", label: "Shop needs blueprints the station pays for" },
    ],
  },
  {
    title: "Ammo",
    sliders: [
      { key: "ammoRounds", label: "Rounds in a full ammo box", min: 1, max: 200, step: 1 },
      { key: "reloadSeconds", label: "Seconds a gun takes to reload a box", min: 0, max: 10, step: 0.1 },
      { key: "ammoTarget", label: "Ammo boxes a station keeps as its target", min: 0, max: 200, step: 1 },
      { key: "recordShotsPerOre", label: "Rounds out of view per ore mined", min: 0, max: 10, step: 0.1 },
    ],
  },
  {
    title: "Fuel",
    sliders: [
      { key: "fuelPerThrust", label: "Fuel a second of full thrust burns", min: 0.01, max: 2, step: 0.01 },
      { key: "fuelPrice", label: "Credits a unit of fuel costs at a dock", min: 0, max: 60, step: 1 },
      { key: "fuelReturn", label: "Go home when fuel is under: times the trip home", min: 0.5, max: 4, step: 0.1 },
      { key: "fuelLeak", label: "A damaged tank leaks a second, of what it holds", min: 0, max: 0.1, step: 0.002 },
      { key: "fuelStationTarget", label: "Fuel a station keeps in stock (and starts with)", min: 0, max: 1000, step: 10 },
      { key: "fuelLeaveLow", label: "Miners move away below: the most patient one's line", min: 0, max: 1, step: 0.01 },
      { key: "fuelLeaveHigh", label: "Miners move away below: the most nervous one's line", min: 0, max: 1, step: 0.01 },
      { key: "recordFuelRacer", label: "A racer record burns this much per 1000 flown", min: 0, max: 5, step: 0.01 },
      { key: "recordFuelFloater", label: "A floater record burns this much per 1000 flown", min: 0, max: 5, step: 0.01 },
      { key: "recordFuelPirate", label: "A pirate record burns this much per 1000 flown", min: 0, max: 5, step: 0.01 },
      { key: "recordFuelDefender", label: "A defender record burns this much per 1000 flown", min: 0, max: 5, step: 0.01 },
      { key: "fuelTransferRange", label: "Ships trade fuel within this distance", min: 10, max: 300, step: 5 },
      { key: "fuelTransferSpeed", label: "...drifting apart slower than this", min: 1, max: 100, step: 1 },
      { key: "fuelTransferRate", label: "Fuel a second a transfer moves", min: 0.1, max: 20, step: 0.1 },
      { key: "fuelRescueCheck", label: "Seconds between looks for a rescuer", min: 0.5, max: 10, step: 0.5 },
      { key: "fuelRecordReach", label: "A sleeping ship wakes to answer a call within", min: 0, max: 30000, step: 500 },
    ],
    switches: [
      { key: "fuel", label: "Fuel: thrusters burn it (the fuel experiment)" },
      { key: "fuelPlayerGives", label: "Player gives fuel to a ship short of it alongside" },
    ],
  },
  {
    title: "Clouds",
    sliders: [
      { key: "cloudSpeed", label: "Dampening: a ship's own speed bleeds down to this", min: 0, max: 500, step: 5 },
      { key: "cloudDrag", label: "Dampening: bleed a second at a full cloud (a rate)", min: 0, max: 4, step: 0.05 },
      { key: "cloudFuel", label: "Dampening: extra fuel at a full cloud (1 is double)", min: 0, max: 4, step: 0.1 },
      { key: "cloudRepair", label: "Nanites: hull points mended a second at a full cloud", min: 0, max: 50, step: 0.25 },
      { key: "gritSpeed", label: "Micro asteroids: safe speed, nothing hits below it", min: 0, max: 500, step: 5 },
      { key: "gritRate", label: "Micro asteroids: hits a second at a full cloud, one safe speed over", min: 0, max: 10, step: 0.1 },
      { key: "gritDamage", label: "Micro asteroids: hull and module wear per hit", min: 0, max: 20, step: 0.25 },
      { key: "coldRate", label: "Frozen: cold gained a second by an idle module, at a full cloud", min: 0, max: 0.5, step: 0.005 },
      { key: "warmRate", label: "Frozen: warmth a second from using a module", min: 0, max: 3, step: 0.05 },
      { key: "thawRate", label: "Frozen: warmth a second out of the cloud", min: 0, max: 1, step: 0.01 },
      { key: "coldThrust", label: "Frozen: the share of its push a thruster loses when cold", min: 0, max: 1, step: 0.05 },
      { key: "coldMisfire", label: "Frozen: a cold gun's chance of misfiring", min: 0, max: 1, step: 0.05 },
      { key: "fireChance", label: "Flammable: a shot's chance of starting a fire, at a full cloud", min: 0, max: 1, step: 0.05 },
      { key: "fireSpeed", label: "Flammable: how fast a fire's front runs", min: 0, max: 600, step: 5 },
      { key: "fireBand", label: "Flammable: how deep the band of flame is", min: 0, max: 2000, step: 10 },
      { key: "fireReach", label: "Flammable: how far a fire runs before it dies", min: 0, max: 30000, step: 100 },
      { key: "fireDamage", label: "Flammable: hull and module wear a second in the band", min: 0, max: 30, step: 0.25 },
    ],
  },
  {
    title: "Navigation",
    sliders: [
      { key: "navClearance", label: "Margin kept outside a place ships go round", min: 0, max: 1000, step: 10 },
    ],
  },
  {
    title: "Pirate and defender",
    sliders: [
      { key: "pirates", label: "Pirates (on restart)", min: 0, max: 5, step: 1 },
      { key: "defenders", label: "Defenders (on restart)", min: 0, max: 5, step: 1 },
      { key: "visionRange", label: "Vision range", min: 300, max: 5000, step: 100 },
      { key: "visionAngle", label: "Vision cone (degrees)", min: 10, max: 360, step: 5 },
      { key: "detectSeconds", label: "Seconds in the cone before being spotted", min: 0, max: 5, step: 0.25 },
      { key: "keepTargetSeconds", label: "Seconds a target is kept outside the cone (in view)", min: 0, max: 15, step: 0.5 },
      { key: "shotDamage", label: "Damage per shot to a ship", min: 0, max: 50, step: 1 },
      { key: "moduleToughness", label: "Hits a part takes before it's destroyed (hull points)", min: 5, max: 200, step: 5 },
      { key: "coreToughness", label: "How much tougher the core parts are", min: 1, max: 10, step: 0.5 },
      { key: "pirateStartOre", label: "Pirate base starting ore (on restart)", min: 0, max: 500, step: 5 },
      { key: "pirateLimit", label: "Pirates the base starts out fielding", min: 0, max: 10, step: 1 },
      { key: "pirateCapMax", label: "Most pirates it can grow to", min: 0, max: 10, step: 1 },
      { key: "pirateStartCredits", label: "Pirate base starting credits (on restart)", min: 0, max: 5000, step: 50 },
      { key: "pirateReserve", label: "Credits the pirate base keeps for rebuilds", min: 0, max: 2000, step: 50 },
      { key: "pirateHullPrice", label: "Black market price of a new pirate hull", min: 0, max: 5000, step: 50 },
      { key: "pirateBaseReach", label: "Range for buying ore at the pirate base", min: 200, max: 1000, step: 25 },
      { key: "blackMarketFirst", label: "Seconds until the black market first calls", min: 0, max: 3000, step: 30 },
      { key: "blackMarketInterval", label: "Seconds between black market calls (0: never)", min: 0, max: 3000, step: 30 },
      { key: "blackMarketShare", label: "Black market pays: share of the ore's price", min: 0, max: 1, step: 0.05 },
      { key: "blackMarketCapacity", label: "Black market hold", min: 0, max: 1000, step: 10 },
      { key: "stationStartCredits", label: "Station starting balance (on restart)", min: 0, max: 5000, step: 100 },
      { key: "stationStartOre", label: "Station starting ore (on restart)", min: 0, max: 500, step: 10 },
      { key: "stationStartParts", label: "Station starting stock of each part it uses (on restart)", min: 0, max: 500, step: 5 },
      { key: "stationPartsTarget", label: "Each service part (block's) the station buys up to", min: 0, max: 1000, step: 10 },
      { key: "stationReserveParts", label: "Of each service part, what the station keeps for repairs", min: 0, max: 200, step: 1 },
      { key: "defenderPrice", label: "Credits of parts in a new defender", min: 0, max: 5000, step: 50 },
    ],
    switches: [{ key: "pirateRetreats", label: "Hurt pirates retreat to repair" }],
  },
  {
    title: "Station growth",
    sliders: [
      { key: "growthShortShare", label: "A station is short below this share of its target", min: 0, max: 1, step: 0.05 },
      { key: "growthShortSeconds", label: "Seconds short before it starts building", min: 0, max: 3600, step: 30 },
      { key: "armPrice", label: "Credits a station pays for the tows of an arm", min: 0, max: 5000, step: 60 },
      { key: "armSlideSeconds", label: "Seconds the arm takes to slide on", min: 0, max: 60, step: 1 },
    ],
    switches: [{ key: "stationGrowth", label: "Stations build a part that makes what they stay short of" }],
  },
  {
    title: "Turrets",
    sliders: [
      { key: "guardRange", label: "Reach, from each turret", min: 300, max: 4000, step: 50 },
      { key: "guardShotsPerSecond", label: "Shots per second, each", min: 0, max: 7, step: 0.1 },
      { key: "guardTurn", label: "Turning speed", min: 0.5, max: 12, step: 0.5 },
      { key: "stationGuardCount", label: "Turrets at the station (when built)", min: 1, max: 8, step: 1 },
      { key: "stationGuardArc", label: "Width of the station's arc (degrees)", min: 0, max: 360, step: 5 },
      { key: "stationGuardDistance", label: "Distance from the station", min: 200, max: 2000, step: 50 },
      { key: "depositGuardCount", label: "Turrets at the deposit (when built)", min: 1, max: 8, step: 1 },
      { key: "stationGuardPrice", label: "Credits to fund the station's", min: 0, max: 20000, step: 100 },
      { key: "stationGuardParts", label: "Parts to build the station's", min: 1, max: 1000, step: 10 },
      { key: "depositGuardPrice", label: "Credits to fund the deposit's", min: 0, max: 20000, step: 100 },
      { key: "depositGuardParts", label: "Parts to build the deposit's", min: 1, max: 1000, step: 10 },
    ],
    switches: [
      { key: "guardsStationFree", label: "Station turrets for free (testing)" },
      { key: "guardsDepositFree", label: "Deposit turrets for free, once it has a deposit (testing)" },
    ],
  },
  {
    title: "Field deposit",
    sliders: [
      { key: "depositGap", label: "Distance outside the field", min: -2000, max: 3000, step: 50 },
      { key: "depositReach", label: "Reach for trading", min: 50, max: 500, step: 10 },
      { key: "depositCapacity", label: "Ore it holds", min: 10, max: 2000, step: 10 },
      { key: "depositPays", label: "Credits it pays per ore", min: 0, max: 50, step: 1 },
      { key: "depositSells", label: "Credits it asks per ore", min: 0, max: 50, step: 1 },
      { key: "depositDropChance", label: "Share of full loads traffic drops", min: 0, max: 1, step: 0.05 },
      { key: "depositPrice", label: "Credits to fund one", min: 0, max: 20000, step: 100 },
      { key: "depositParts", label: "Parts to build one", min: 1, max: 1000, step: 10 },
      { key: "depositBuildRate", label: "Parts per second while building (every project)", min: 0.1, max: 10, step: 0.1 },
    ],
    switches: [{ key: "depositFree", label: "Deposit built for free (testing)" }],
  },
  {
    title: "Haulers",
    sliders: [
      { key: "haulerLoadRate", label: "Items a lane hauler moves per second at a dock", min: 0.5, max: 40, step: 0.5 },
      { key: "haulerVolume", label: "Room a lane hauler has for items (volume)", min: 0, max: 2000, step: 10 },
      { key: "carryLoadShare", label: "Share of a hauler's hold that pays its trip to the hole (sets the carry)", min: 0.05, max: 1, step: 0.05 },
      { key: "laneStartCredits", label: "A new lane hauler's credits", min: 0, max: 20000, step: 100 },
      { key: "laneRespawn", label: "Seconds before a lost lane hauler is replaced", min: 0, max: 3600, step: 30 },
      { key: "laneWait", label: "Seconds an idle lane hauler waits before asking again", min: 5, max: 600, step: 5 },
      { key: "laneCruiseSpeed", label: "Lane hauler cruise speed", min: 200, max: 6000, step: 100 },
      { key: "rideFare", label: "Credits a ride on a hauler costs a leg", min: 0, max: 200, step: 1 },
      { key: "rideHold", label: "Seconds a hauler waits to board you at least", min: 0, max: 120, step: 5 },
      { key: "touchdownSpeed", label: "Lane hauler's touchdown speed on a landing site", min: 5, max: 100, step: 5 },
      { key: "landingFuel", label: "Fuel a lane hauler record pays per landing or climb", min: 0, max: 20, step: 0.1 },
      { key: "laneDeliveryFee", label: "Lane hauler's fee for bringing a blueprint (share)", min: 0, max: 1, step: 0.05 },
      { key: "itemTarget", label: "Parts a base holds before it stops asking", min: 0, max: 50, step: 1 },
      { key: "stationCashBuffer", label: "Credits the station holds back from blueprints", min: 0, max: 5000, step: 50 },
      { key: "trafficBuffer", label: "Credits traffic keeps before buying parts", min: 0, max: 3000, step: 50 },
      { key: "tradeEdge", label: "Traffic trades when a trade beats its mining by", min: 0, max: 3, step: 0.05 },
      { key: "homeOreBonus", label: "Miners count their home's ore price higher by", min: 0, max: 1, step: 0.05 },
      { key: "turnAwaySeconds", label: "Seconds traffic waits at a refusing store before choosing", min: 0, max: 120, step: 1 },
      { key: "refusedFuelShare", label: "Refused miners try another station if its fuel costs at most", min: 0, max: 1, step: 0.05 },
      { key: "newsLife", label: "Seconds news of what's sold where is trusted", min: 600, max: 36000, step: 600 },
      { key: "pirateGrudgeSeconds", label: "Seconds traffic won't buy from pirates after they kill it", min: 0, max: 3600, step: 60 },
      { key: "trafficPatience", label: "Hits from one ship before traffic reports it", min: 1, max: 10, step: 1 },
      { key: "wantedFine", label: "Credits a wanted ship pays a dock to be clear", min: 0, max: 2000, step: 10 },
      { key: "wantedShelterSeconds", label: "Seconds a wanted ship waits in a dock for its fine", min: 0, max: 120, step: 1 },
      { key: "fieldWanderChance", label: "Chance traffic heads for any other field", min: 0, max: 1, step: 0.01 },
      { key: "fieldWanderPower", label: "How much a nearer field wins a wander (0: evenly)", min: 0, max: 4, step: 0.25 },
      { key: "fieldLuckSeconds", label: "Seconds of trip traffic shrugs off by luck", min: 0, max: 1200, step: 10 },
      { key: "fieldHabitSeconds", label: "Seconds of trip traffic takes on to go back to its last field", min: 0, max: 1200, step: 10 },
      { key: "fieldEmptyShare", label: "Field counts as empty below this share of its rocks", min: 0, max: 1, step: 0.05 },
      { key: "fieldFearChance", label: "Chance traffic avoids the field pirates killed it in", min: 0, max: 1, step: 0.05 },
      { key: "fieldFearSeconds", label: "Seconds traffic remembers where pirates killed it", min: 0, max: 7200, step: 60 },
      { key: "grudgeFadeSeconds", label: "Seconds for each hit to be forgotten", min: 5, max: 600, step: 5 },
      { key: "witnessRange", label: "Distance at which a victim reports to a defender in person", min: 0, max: 3000, step: 50 },
      { key: "trafficOreGap", label: "Traffic leaves others' ore this close to you alone", min: 0, max: 1000, step: 25 },
      { key: "droneBuffer", label: "Credits your wingmen leave you before buying parts", min: 0, max: 5000, step: 50 },
    ],
  },
  {
    title: "Wingmen",
    sliders: [
      { key: "droneParts", label: "Parts a test wingman may buy", min: 0, max: 5, step: 1 },
      { key: "testDrones", label: "Test wingmen, self-funded (on restart)", min: 0, max: 5, step: 1 },
      { key: "dronePrice", label: "Price of a new wingman", min: 0, max: 5000, step: 50 },
      { key: "droneLimit", label: "Most wingmen allowed", min: 0, max: 10, step: 1 },
      { key: "deliverShare", label: "Delivers when this full", min: 0.1, max: 1, step: 0.05 },
      { key: "cruiseRoom", label: "AI cruise: distance it can stop within", min: 20, max: 1000, step: 10 },
      { key: "droneFieldSpeed", label: "Speed in the field", min: 30, max: 300, step: 5 },
    ],
  },
  {
    title: "Bay drones",
    sliders: [
      { key: "droneWorkRadius", label: "A collector works this far from your ship", min: 100, max: 2000, step: 25 },
      { key: "droneThrowSpeed", label: "It throws ore at you this fast", min: 10, max: 300, step: 5 },
      { key: "droneThrowSeconds", label: "Thrown ore nobody catches again for (s)", min: 0, max: 30, step: 0.5 },
      { key: "droneRefuelRate", label: "Fuel a second a drone takes in its bay", min: 0.05, max: 5, step: 0.05 },
      { key: "droneLaunchGap", label: "Seconds between launches", min: 0, max: 3, step: 0.1 },
    ],
  },
  {
    title: "Towing and blocks",
    sliders: [
      { key: "siteRange", label: "Site catch range", min: 100, max: 1500, step: 25 },
      { key: "blocksWaiting", label: "Blocks that may wait at a pad", min: 1, max: 6, step: 1 },
      { key: "towShipChance", label: "Chance a floater turns tow ship, a stay", min: 0, max: 1, step: 0.05 },
      { key: "towShipShare", label: "Most of a base's traffic that tows, as a share", min: 0, max: 1, step: 0.05 },
    ],
  },
  {
    title: "View",
    sliders: [
      { key: "zoom", label: "Zoom", min: 0.35, max: 2, step: 0.05 },
      { key: "lookahead", label: "Look-ahead (s)", min: 0, max: 1, step: 0.05 },
    ],
  },
];
