# FitnessTrek Weight Prediction Evaluation Report

- **Dataset:** Simulated energy-balance cohort (80 weekly windows with +/-0.15 kg/wk hydration noise; awaiting real longitudinal user export)
- **Train / Held-Out Split:** 48 / 32 weekly windows (chronological)
- **Learned Slope:** `0.0001251` kg/kcal (~`7991.9` kcal/kg; physiological reference `7700` kcal/kg)
- **Learned Intercept:** `-0.00148` kg/day

## Held-Out Metrics (Weekly Weight Change Error)

| Model                                        | Held-Out MAE (kg/week) | Held-Out RMSE (kg/week) | Held-Out R^2 |
| -------------------------------------------- | ---------------------: | ----------------------: | -----------: |
| OLS Linear Regression (`delta_w ~ net_kcal`) |                  0.134 |                   0.176 |        0.799 |
| Physiological Fallback (`net_kcal / 7700`)   |                  0.131 |                       - |            - |
| Zero-Change Baseline (`0 kg/week`)           |                  0.386 |                       - |            - |

## Production Fallback & Limitations

- In `packages/shared` (`predictGoalWeightDate`), when fewer than 3 weight entries span >= 2 days or the observed slope moves away from the goal, the app falls back to energy-balance (`7700 kcal/kg`) or surfaces an insufficient-data prompt.
- Short-term hydration, glycogen, and sodium shifts create ~0.15-0.30 kg/week noise that linear regression cannot predict from calories alone.
