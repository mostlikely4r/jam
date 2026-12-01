# AI systems log

One entry per try at an AI-designed system (`docs/ai-system-plan.md`). Design and play notes sit
next to this file as `<name>-design.md` and `<name>-play.md`.

## Quill · 2026-11-30 designed, 2026-12-01 played

- **Model:** Claude Opus 5.5 (`claude-opus-5-5`), Q-95 build session.
- **Layout:** `ai-quill` (recipe `quill` in `src/designer/recipes.ts`); world data only, no new
  items, hulls, programs or code.
- **Played:** about 1 hour, two games (the first ended out of ammo at home).
- **Targets chosen:** shopping journey, then floating idle mining as its payoff.

| Target | Forecast | Rating |
|---|---|---|
| Shopping journey | 3 | 4 |
| Floating idle mining | 3 | 3 |
| Optional tinkering during downtime | not chosen | 3 |
| Come back to what changed / your work becomes something | not chosen | 3 |

**Verdict (user):** "It was a bit of a mystery (and that's what I hope to achieve with the AI
designer). But the system is too much in flux (broken ammo, docking, etc.) to properly interact
with the main premise."

**Predicted and seen**
- The want landed: Corvid Yard's shop was full of things worth buying, far from home.
- Three of five predicted dislikes came true: the price of the want (credits slowed, money cheat
  used for the chart), not knowing where things are (the board only listed home's goods), the
  cold start (no hauler came).

**Missed**
- **Stillwater was never found.** The calm cloud field was the design's centre and the place
  the idle-mining payoff would happen; the only pointer to it was a line of traffic miners, and
  that didn't read. The idle-mining 3 came from the home field, as in the shipped game.
- **The trip felt long and empty**, though measured at about 2½ min for a floater; the predicted
  pirate risk on the way didn't happen.
- **Dead ends the design didn't foresee:** home sold out of ammo in the first game (fixed since
  in `5f07c7a`), and Corvid Yard had zero fuel, stranding the player at the prize. Both come
  from the cold-start economy, not the design.

**What to keep**
- A far shop holding the play-changing items, with home's shop kept thin: it made the want.
- The finding itself: an AI design lives or dies on whether its pieces can be found. The next
  brief should ask how the player learns each place exists.
- A sense of mystery is what the user wants from an AI designer.

**Decision (user, 2026-12-01):** it proved the concept of an AI designer. The road pauses here;
the missing pieces (discoverability, stations that starve, empty routes) are learned from in
normal play. Quill stays as a layout (`?dev&layout=ai-quill`); nothing is shipped.
