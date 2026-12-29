# Six skies

Written and built 2026-12-29 (Q-161, backlog S-130), after the moment you leave home passed (P-100). The user:
"Add all 5 now please" (*decided*): the five skies of `docs/vision-guide.html` that `docs/first-colour-plan.md` left for later, at once and
not one at a time. The rest here is proposal.

## What was built

- **The skies** are in `src/skies.ts`, with the guide's colours. Apricot, Gooseberry, Elderflower and Raspberry are turned down (0.75, 0.75, 0.65, 0.85): at full the first three were
  about twice as bright as Blackcurrant, and small ore and shots would have been lost. Now the middle of each is 1.1 to 1.4 times Blackcurrant's.
- **A body names its sky:** `sky` in the world file, a select under "Size, ground and air" in the system designer. It lies over the body and
  all that goes round it, whole out to the farthest of its family, and fades out by 1.5 times that. A smaller sky lies over a larger one.
  Where nothing names one it is Blackcurrant.
- It is drawing only. Sim, saves and the moment itself are as they were, and the first colour is still Blackcurrant, since the home moon names it.
- **Dev panel,** First colour: a select that puts any sky over wherever you are. It needs the sky in colour (**Play the moment**, or the **Coloured sky** switch).
- Reel scene: `six-skies`.

## Where each one is

| Sky | The guide says | In the shipped world |
|---|---|---|
| Blackcurrant | The home field | The home moon, and open space |
| Gooseberry | Yards and the busy lane | The first Planet and its family, but the home moon |
| Raspberry | The dense nebula | Mire: no dense nebula is placed yet |
| Apricot | Near the giant planet | Bulwark |
| Elderflower | The frozen edge | Gloam, the outermost |
| Fig | The graveyard | Kettle, the dead belt: there is no graveyard yet |

Ember, Speck, Tessel, Pale and Duo name none, so they are under open space's.

**Try it**

- `npm run dev`, open with `?dev`, press Tab, and under First colour click **Play the moment**. Then pick each sky in the select beside it.
  Mine a little under each: does the ore stand out? Is any too strong, or too faint to tell from the next?
- In a game that has left home, ride or fly from the home moon to the Planet base: the sky should turn green so slowly that you only notice once it has.
- Are they in the right places? Change them in the system designer (O): pick a planet, **Sky**.

## Not in this build

- **A sky on a cloud or a field.** Raspberry belongs in a dense nebula; when one is placed, clouds can name a sky too.
- **The guide's own sun for each sky.** The glow stays on the side the real star is, so sky and hulls agree.
