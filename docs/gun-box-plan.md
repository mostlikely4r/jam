# Gun box plan

Written 2026-11-29, from a product talk with the user (queue Q-63, backlog S-93, inbox I-1 from
playing P-16). Built 2026-11-29 (Q-64), steps 1 to 6. Items marked *decided* are the user's calls; the rest is
proposal, open to veto. It changes the ammo model of `docs/ammo-plan.md` (slice 1 built, Q-54) and
comes before that plan's slice 2 (Q-55), which builds on it.

## Why

Since Q-54 every ammo box sits in the cargo bay. Playing P-16, the user found that a full hold of
ore means emptying the ammo first: they caught themselves firing Gun 1 at nothing just to make room
for a last ore (the user's own play). A box held by the gun itself keeps a ship armed with no ammo
taking bay cells, so a full bay never asks you to waste rounds.

Gun 2 also fired forever until now. With a box in each gun, both guns use ammo the same way
(*decided*), and "one gun stays ammo-free" moves on to the laser, as `docs/ammo-plan.md` already
says.

This reverses one line of the ammo plan's **Not doing** ("No magazine part or ammo inside the
gun"): the user's call in this talk replaces it (*decided*). The box is still the same ammo item,
not a new magazine part.

Premises: the problem is from the user's play. The numbers are guesses: the reload time (1.5 s)
and how long a box lasts in Gun 2 (20 rounds at 2 shots a second, about 10 s of fire). That's why
the build stops for the user to try before Q-55 leans on it.

## The picture

**The gun's own box**

- **Each gun that consumes ammo holds one box itself** (*decided*). It takes no bay cell. It's
  stored on the gun's module as its loaded rounds (proposal: a new optional `loaded?: number` on
  `Module` in `src/fitting.ts`, saved; kept apart from `charges`, which means "this item is a box").
  A gun without `loaded` holds no box (0 rounds), not a full one.
- **A new ship starts with 1 box in each gun and 2 in the bay** (*decided*): every new ship, the
  player's, traffic, drones, defenders and pirates, as in the ammo plan.
- **A gun fires only from its own box** (proposal). One round per shot, as today.

**Reloading** (*decided*: automatic, after a pause)

- When a gun's box runs empty and the bay holds a box of its ammo, the gun **reloads by itself**:
  after `reloadSeconds` (proposal: 1.5 s, a new tuning number in `src/tuning.ts` with the tab
  menu's Ammo group), the **lowest box in the bay moves into the gun** whole. The bay box leaves the
  bay, so its cell comes free, and the bay settles as it does today when a box empties (including
  the repack when a pocket is sealed, in `useCharges`).
- A gun reloads only when empty (proposal). A part-used gun box is topped up at the dock or the
  shop, never swapped mid-flight.
- While it reloads the gun doesn't fire and gives no dry click. A `reload` sim event starts the
  pause (a short sound in `src/audio.ts`, the player's ship only, like `dry`).
- Two guns empty at once each take a box, lowest first. If only one box is left, the first gun to
  ask gets it.
- Reloading happens out of the player's hands for AI ships too: same rule, same timer.

**Gun 2 consumes** (*decided*)

- Gun 2 uses **the same ammo box as Gun 1** (*decided*): one round per shot. `consumes: { item:
  "ammo", each: 1 }` on `gun2` in `src/items.json` and on Gun 2's default in `src/parts.ts`. At 2
  shots a second against Gun 1's 7, a box lasts it about 3.5 times as long. Ammo types are later
  (S-80's notes).
- A racer or any ship with both guns shares the bay's spare boxes between them.

**Running dry**

- A gun is dry when its own box is empty and no box of its ammo is in the bay. Then today's signs
  apply: the dry click on fire (`dry` event, at most once per the gun's cooldown), "Out of ammo"
  once when the last round aboard goes, and the grey icon with a 0.
- **Rounds aboard** (`Sim.chargesAboard`) counts the guns' boxes and the bay's (proposal), so
  "Out of ammo", the running-low light (`shipArtState` in `src/artState.ts`) and the AI's
  go-home check (`outOfAmmo`) keep working as one total.
- `hasRounds(ship, mount)` becomes: this gun's box has a round, or the bay has a box it can reload
  from. Firing itself needs a loaded round and no reload under way.
- AI: unchanged. A ship whose working guns are all dry goes home (traffic and drones `hauling =
  true`, fighters `headHome`). A reload pause isn't dry.

**The bay's Keep ammo boxes**

- **It counts spare boxes in the bay only** (*decided*). The dock always fills every gun's box
  first, then tops the bay up to the count.
- **The default becomes 2** (*decided*, from 1 + 2), on all three bay items' `keepAmmo` tweak in
  `src/items.json`. 0 means flying with only what's in the guns, and the bay stays free for ore.

**At the dock and the shop**

- `restockAmmo` (in `src/sim.ts`): after the ore sells, as today, it **tops up each gun's box
  first** (an empty gun gets a full box, a part-used one its missing rounds), **then** the bay up
  to Keep ammo boxes full boxes, lowest box first. It stops at what the station holds and the purse
  can pay, as today. Who pays is unchanged.
- The shop's Ammo cell (`Sim.buyRounds`) fills the guns' boxes first, then the bay, the way it
  tops the lowest box first today (proposal).
- A gun's loaded rounds are part of its worth: selling a gun pays for its rounds as a box would,
  and the stock gets that share of a box (proposal). A gun taken off a mount keeps its loaded
  rounds. A gun bought new comes empty, and reloads from the bay as soon as it's fitted and
  someone fires it (proposal).

**How it shows**

- In the ship screen (I), **each gun's icon shows its rounds** the way a box tile does (proposal),
  and its tooltip says "n of 20 rounds". While it reloads, the icon shows a short sweep or dims.
  It greys out with a 0 only when the gun is dry (no rounds in it and none to reload).
- The dev panel's ammo lines (`src/main.ts`, "rounds aboard") count the guns too.

**Out of view**

- Trip records keep counting rounds aboard as one total (proposal). When Q-55 charges a record's
  mining stay, it takes rounds from the guns' boxes first, then the bay's, with no reload pause out
  there. Restocking at `dockVisit` and `fighterArrived` uses the same `restockAmmo`, so guns fill
  first. Q-55 needs no other change for this.

## The build

One slice, committed in steps.

**1. The gun's box and reloading.** *built* `Module.loaded`, saved. `fireGun` takes its round from the
gun's box. A new per-mount reload timer (on the ship, beside the gun cooldowns) starts when a gun
that consumes is empty and a box is in the bay; when it ends, the lowest bay box moves into the
gun. `hasRounds`, `outOfAmmo` and `chargesAboard` as under **Running dry**. `useCharges` keeps its
role for records (Q-55), drawing guns first. The `reload` event and its sound. New ships get one
box per consuming gun plus the bay's Keep count. `reloadSeconds` in `src/tuning.ts`, in the tab
menu's Ammo group.

**2. Gun 2 consumes.** *built* The item data and the part default. Suites that assume Gun 2 fires forever
(the floater, auto-mine, targeting, the bot) get boxes or run with `gunsFireFreely`
(`src/testing.ts`), changing only where they assume that.

**3. The dock, the shop, the bay setting.** *built* `restockAmmo` and `buyRounds` fill guns first. Keep
ammo boxes counts the bay only, default 2. Gun worth includes its rounds. `shipArtState`'s supply
is rounds aboard over (guns' full boxes + Keep count's rounds).

**4. How it shows.** *built* The gun icon's rounds, tooltip, reload sweep and dry grey in
`src/inventory.ts`; the dev panel's counts.

**5. Saves.** *built* `SAVE_VERSION` goes from 20 to 21. Loading an older save: each gun that consumes
ammo (Gun 1 and now Gun 2) takes the lowest box from its ship's bay into itself, so nothing is
created or lost; a ship with no box left over has an empty gun that fills at its next dock. A stored
Keep ammo boxes pick stays as it was; a missing one reads as the new default 2.

**6. Probe.** *built* (logged 2026-11-29; the probe now runs with ammo on, `--free` for the old world) Rerun `src/profile/ammo-probe.ts` in the background after step 5, logged to
`docs/parity-log.md`: per trip, how it ended, now with Gun 2's ships firing from boxes. Never gates
done.

**What changed from the plan in the build:**

- The bay box leaves the bay when the reload *starts*, not when it ends: the gun holds it at once
  but doesn't fire until `reloadSeconds` are up. Its cell frees a beat sooner, and two empty guns
  can't both count on the last box: the second is dry at once, as the plan wants.
- A gun with a few rounds left that drops below one shot's worth takes the box with what it has;
  with `each: 1` that only ever happens at 0.
- The shop's Ammo cell says what the next click fills ("Fills a gun's box", "Tops up your
  lowest box", "A new full box"), from `Sim.nextRoundsBuy`.
- A "Reloading" word floats over the ship for a second, with the sound, so the beat is visible
  outside the ship screen too.
- The dev panel's Ammo group: "Down to 3 rounds" now takes each gun's box to 3 and leaves the
  bay alone (a few shots to a reload); the old drain is "Down to 3 rounds aboard".
- Tests that read a bay's room with the floater (deposit sales) clear its boxes first, since its
  Gun 2 now carries some.

**Stop here for the user to try** (a play item). Does the gun's box free the bay the way you
wanted? Is a 1.5 s reload a fair beat, and is it audible and visible enough? Does a box in Gun 2
last long enough? Tune `reloadSeconds` and `ammoRounds` in the tab menu's Ammo group.

## How we'll know

- **Unit tests** (in `src/ammo.test.ts`):
  - A new ship has one full box in each consuming gun and 2 in the bay.
  - A shot takes a round from the gun's box, never from the bay.
  - An empty gun with a bay box reloads after `reloadSeconds`: no shot and no dry click meanwhile,
    then the lowest bay box is in the gun and its cell is free. Two empty guns and one box: one
    reloads, the other is dry.
  - No box in the gun or the bay: the dry click once per cooldown, and "Out of ammo" once.
  - Gun 2 consumes one round per shot.
  - The dock fills a part-used gun box first, then the bay to Keep ammo boxes; Keep 0 leaves the
    bay empty with the guns full. The shop's Ammo cell fills guns first.
  - Selling a gun pays for its loaded rounds.
  - A fully dry traffic miner still goes home; one that's reloading doesn't.
  - Saves: a version 20 save loads with the lowest bay box moved into each consuming gun, and the
    bay's other boxes as they were.
- **Existing suites** (`automine`, `targeting`, `pilot`, `shop`, `farside`, `save`, `sim`,
  `records`, `fuel`) pass, changing only where they assume Gun 2 fires forever, all boxes sit in
  the bay, or the Keep default is 3.
- Full check: `npm test`, then `npm run build`.

**Try it:** `npm run dev`, new game in the racer. Open the ship screen (I): each gun shows 20
rounds, the bay holds 2 boxes. Hold Space at nothing until Gun 1's box runs out: a short reload,
then the gun shows 20 again and the bay has one box less, with its cell free. Fill the bay with ore
and keep mining: the guns still fire. Dock: the ore sells, the gun's box tops up, then the bay goes
back to 2 boxes. Right click the bay and set Keep ammo boxes to 0: the next dock leaves the bay
empty for ore with the guns full. The tab menu's Ammo group has "Down to 3 rounds" to get to a
reload quickly.

## Needs first

- Ammo slice 1 (Q-54, built 2026-11-28): the box item, charges, `useCharges`, `restockAmmo`,
  `buyRounds`, the cargo tweaks, the `dry` and `outOfAmmo` events.
- Nothing else. Q-55 (ammo slice 2) waits on this build.

## Not in this build

- **Ammo types** (a heavier round for Gun 2, damage types for the hunt): S-80's notes.
- **The laser**, the ammo-free mining tool, bought later.
- **Choosing which box a gun reloads from**, or reloading a part-used gun by hand.
- **No-ammo-at-the-dock moves and out-of-view charging:** Q-55, on this model.

## Not doing

- **No reload by hand or only at the dock.** A gun reloads itself after a pause (*decided*).
- **No separate ammo for Gun 2.** One ammo box for both guns (*decided*).
- **The Keep count doesn't include the guns' boxes** (*decided*).
