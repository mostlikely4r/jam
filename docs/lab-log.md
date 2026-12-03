# Lab log

The mining lab's tables (`docs/mining-lab-plan.md`), newest last: `npm run lab` appends one each run.

## 2026-12-03 05:49 — ffa437d (with uncommitted changes) — mining lab, 30 min a run at most, seeds 1..4, 182 s, 80 runs

`npx vite-node src/profile/lab-run.ts` (`docs/mining-lab-plan.md`). The standard traffic AI on
one hull and fit among the same rocks, from empty to a full hold. Not a parity run.

```
| Fit                              | Hold | Filled | Minutes | Ore a minute | Rounds / ore | Fuel / ore | Other ends |
| -------------------------------- | ---- | ------ | ------- | ------------ | ------------ | ---------- | ---------- |
| racer gun2 tractorAll            | 7    | 4/4    | 0.3     | 14.6         | 1.8          | 0.26       | -          |
| racer gun2 tractor               | 7    | 4/4    | 0.3     | 13.1         | 1.8          | 0.26       | -          |
| racer gun1 tractorAll            | 7    | 4/4    | 0.3     | 13.0         | 5.0          | 0.24       | -          |
| racer gun1 tractor               | 7    | 4/4    | 0.3     | 12.3         | 4.8          | 0.23       | -          |
| racer gun2                       | 7    | 4/4    | 0.3     | 11.4         | 1.6          | 0.28       | -          |
| floater gun2 turret tractorAll   | 7    | 4/4    | 0.4     | 10.4         | 1.8          | 0.38       | -          |
| floater gun2 turret tractor      | 7    | 4/4    | 0.4     | 10.1         | 1.8          | 0.38       | -          |
| racer gun1                       | 7    | 4/4    | 0.4     | 9.0          | 5.1          | 0.34       | -          |
| floaterCopy as it comes          | 47   | 2/4    | 2.1     | 8.8          | 2.4          | 0.68       | 2 low fuel |
| floater gun1 turret tractorAll   | 7    | 4/4    | 0.4     | 8.7          | 4.4          | 0.40       | -          |
| floater gun1 turret tractor      | 7    | 4/4    | 0.5     | 8.6          | 3.9          | 0.45       | -          |
| floater gun2 tractorAll          | 7    | 4/4    | 0.5     | 8.0          | 1.8          | 0.62       | -          |
| floater gun1 tractorAll          | 7    | 4/4    | 0.5     | 7.3          | 5.2          | 0.64       | -          |
| floater gun2 turret              | 7    | 4/4    | 0.6     | 7.0          | 1.8          | 0.51       | -          |
| floaterCopy gun1 in every turret | 47   | 1/4    | 3.5     | 6.8          | 3.4          | 0.81       | 3 low fuel |
| floater gun1 tractor             | 7    | 4/4    | 0.7     | 6.3          | 5.6          | 0.60       | -          |
| floater gun2 tractor             | 7    | 4/4    | 0.7     | 6.1          | 1.7          | 0.76       | -          |
| floater gun1 turret              | 7    | 4/4    | 0.8     | 5.2          | 4.9          | 0.76       | -          |
| floater gun2                     | 7    | 4/4    | 0.8     | 5.1          | 2.1          | 0.77       | -          |
| floater gun1                     | 7    | 4/4    | 0.7     | 5.1          | 5.1          | 0.79       | -          |
```

Can't be fitted:
- racer gun1 turret: no mount for turret
- racer gun1 turret tractor: no mount for turret
- racer gun1 turret tractorAll: no mount for turret
- racer gun2 turret: no mount for turret
- racer gun2 turret tractor: no mount for turret
- racer gun2 turret tractorAll: no mount for turret
