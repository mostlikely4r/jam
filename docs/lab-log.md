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

## 2026-12-03 21:31 — a37fd60 (with uncommitted changes) — mining lab, 30 min a run at most, seeds 1..2, only "floater", 73 s, 28 runs

`npx vite-node src/profile/lab-run.ts` (`docs/mining-lab-plan.md`). The standard traffic AI on
one hull and fit among the same rocks, from empty to a full hold. Not a parity run.

```
| Fit                              | Hold | Filled | Minutes | Ore a minute | Rounds / ore | Fuel / ore | Other ends |
| -------------------------------- | ---- | ------ | ------- | ------------ | ------------ | ---------- | ---------- |
| floater gun2 tractorAll          | 7    | 2/2    | 0.4     | 10.6         | 1.8          | 0.46       | -          |
| floater gun2 tractor             | 7    | 2/2    | 0.4     | 9.1          | 1.6          | 0.47       | -          |
| floater gun2 turret tractorAll   | 7    | 2/2    | 0.5     | 8.4          | 2.5          | 0.44       | -          |
| floaterCopy gun1 in every turret | 47   | 1/2    | 2.3     | 8.3          | 3.0          | 0.73       | 1 low fuel |
| floater gun2 turret tractor      | 7    | 2/2    | 0.5     | 8.0          | 1.9          | 0.49       | -          |
| floater gun2                     | 7    | 2/2    | 0.6     | 7.2          | 2.9          | 0.62       | -          |
| floater gun1 tractor             | 7    | 2/2    | 0.6     | 7.1          | 5.4          | 0.66       | -          |
| floater gun1 turret tractorAll   | 7    | 2/2    | 0.6     | 6.9          | 6.9          | 0.50       | -          |
| floaterCopy as it comes          | 47   | 1/2    | 2.9     | 6.8          | 2.9          | 0.86       | 1 low fuel |
| floater gun2 turret              | 7    | 2/2    | 0.6     | 6.8          | 1.8          | 0.43       | -          |
| floater gun1 tractorAll          | 7    | 2/2    | 0.6     | 6.6          | 6.0          | 0.67       | -          |
| floater gun1                     | 7    | 2/2    | 0.6     | 6.6          | 4.9          | 0.71       | -          |
| floater gun1 turret tractor      | 7    | 2/2    | 0.7     | 5.8          | 5.4          | 0.56       | -          |
| floater gun1 turret              | 7    | 2/2    | 0.9     | 4.7          | 5.3          | 0.58       | -          |
```

## 2026-12-06 09:24 — aa90b3f (with uncommitted changes) — mining lab, 30 min a run at most, seeds 1..4, 251 s, 116 runs

`npx vite-node src/profile/lab-run.ts` (`docs/mining-lab-plan.md`). The standard traffic AI on
one hull and fit among the same rocks, from empty to a full hold. Not a parity run.

```
| Fit                              | Hold | Filled | Minutes | Ore a minute | Rounds / ore | Fuel / ore | Other ends |
| -------------------------------- | ---- | ------ | ------- | ------------ | ------------ | ---------- | ---------- |
| racer gun2                       | 7    | 4/4    | 0.2     | 17.0         | 1.6          | 0.19       | -          |
| racer gun2 tractorAll            | 7    | 4/4    | 0.3     | 16.3         | 1.9          | 0.23       | -          |
| racer gun1 tractorAll            | 7    | 4/4    | 0.3     | 15.1         | 4.6          | 0.23       | -          |
| racer gun2 tractor               | 7    | 4/4    | 0.3     | 14.8         | 1.8          | 0.22       | -          |
| racer gun1 tractor               | 7    | 4/4    | 0.3     | 13.2         | 4.9          | 0.26       | -          |
| floater gun2 tractorAll          | 7    | 4/4    | 0.4     | 12.0         | 1.7          | 0.41       | -          |
| floater gun2 tractor             | 7    | 4/4    | 0.3     | 12.0         | 1.5          | 0.35       | -          |
| racer gun1                       | 7    | 4/4    | 0.4     | 11.1         | 5.1          | 0.28       | -          |
| floater gun2 turret tractor      | 7    | 4/4    | 0.4     | 10.2         | 1.9          | 0.39       | -          |
| floater gun2 turret tractorAll   | 7    | 4/4    | 0.4     | 10.1         | 2.1          | 0.38       | -          |
| racer laser tractor              | 7    | 4/4    | 0.4     | 10.0         | 0.0          | 0.25       | -          |
| racer laser tractorAll           | 7    | 4/4    | 0.4     | 9.3          | 0.0          | 0.26       | -          |
| floater gun2 turret              | 7    | 4/4    | 0.4     | 9.2          | 2.1          | 0.33       | -          |
| floater gun2                     | 7    | 4/4    | 0.4     | 9.1          | 2.3          | 0.48       | -          |
| floater gun1 turret tractorAll   | 7    | 4/4    | 0.4     | 8.9          | 5.5          | 0.40       | -          |
| floater gun1 tractorAll          | 7    | 4/4    | 0.4     | 8.6          | 5.3          | 0.53       | -          |
| floater gun1 tractor             | 7    | 4/4    | 0.4     | 8.3          | 5.1          | 0.53       | -          |
| floater gun1 turret tractor      | 7    | 4/4    | 0.4     | 8.0          | 4.8          | 0.42       | -          |
| racer laser                      | 7    | 4/4    | 0.5     | 7.6          | 0.0          | 0.33       | -          |
| floater gun1                     | 7    | 4/4    | 0.5     | 7.5          | 4.8          | 0.59       | -          |
| floater laser turret tractor     | 7    | 4/4    | 0.6     | 7.1          | 0.0          | 0.56       | -          |
| floater laser turret tractorAll  | 7    | 4/4    | 0.6     | 6.2          | 0.0          | 0.59       | -          |
| floater gun1 turret              | 7    | 4/4    | 0.6     | 6.0          | 4.9          | 0.55       | -          |
| floater laser tractor            | 7    | 4/4    | 0.7     | 6.0          | 0.0          | 0.56       | -          |
| floater laser                    | 7    | 4/4    | 0.7     | 5.7          | 0.0          | 0.63       | -          |
| floater laser tractorAll         | 7    | 4/4    | 0.7     | 5.6          | 0.0          | 0.64       | -          |
| floaterCopy as it comes          | 47   | 0/4    | -       | 5.2          | 3.1          | 1.34       | 4 low fuel |
| floaterCopy gun1 in every turret | 47   | 0/4    | -       | 4.8          | 3.5          | 1.46       | 4 low fuel |
| floater laser turret             | 7    | 4/4    | 0.9     | 4.3          | 0.0          | 0.88       | -          |
```

Can't be fitted:
- racer gun1 turret: no mount for turret
- racer gun1 turret tractor: no mount for turret
- racer gun1 turret tractorAll: no mount for turret
- racer gun2 turret: no mount for turret
- racer gun2 turret tractor: no mount for turret
- racer gun2 turret tractorAll: no mount for turret
- racer laser turret: no mount for turret
- racer laser turret tractor: no mount for turret
- racer laser turret tractorAll: no mount for turret
