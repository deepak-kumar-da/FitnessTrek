"""Weight-change regression against net calories + honest held-out evaluation.

Fits an ordinary least-squares (OLS) regression of weekly weight change (kg/day)
against daily net calorie balance (`eaten_kcal - tdee - burned_kcal`) on the training
split and evaluates on a chronologically held-out split against a zero-change baseline
and the physiological constant fallback (`1 / 7700 kg/kcal`).
"""

from __future__ import annotations

import argparse
import csv
import math
import random
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class NetCalorieObservation:
    day_index: int
    net_kcal_per_day: float
    delta_weight_kg_per_day: float


@dataclass(frozen=True)
class LinearRegressionModel:
    slope_kg_per_kcal: float
    intercept_kg_per_day: float


@dataclass(frozen=True)
class RegressionEvalMetrics:
    train_count: int
    held_out_count: int
    slope_kg_per_kcal: float
    intercept_kg_per_day: float
    ols_mae_kg_per_week: float
    ols_rmse_kg_per_week: float
    ols_r2: float
    zero_baseline_mae_kg_per_week: float
    fallback_7700_mae_kg_per_week: float


def fit_ols_regression(observations: list[NetCalorieObservation]) -> LinearRegressionModel:
    if len(observations) < 2:
        raise ValueError('At least 2 observations are required to fit OLS regression.')

    n = len(observations)
    mean_x = sum(o.net_kcal_per_day for o in observations) / n
    mean_y = sum(o.delta_weight_kg_per_day for o in observations) / n

    num = sum(
        (o.net_kcal_per_day - mean_x) * (o.delta_weight_kg_per_day - mean_y) for o in observations
    )
    den = sum((o.net_kcal_per_day - mean_x) ** 2 for o in observations)
    if den == 0:
        return LinearRegressionModel(slope_kg_per_kcal=1.0 / 7700.0, intercept_kg_per_day=0.0)

    slope = num / den
    intercept = mean_y - slope * mean_x
    return LinearRegressionModel(slope_kg_per_kcal=slope, intercept_kg_per_day=intercept)


def evaluate_held_out(
    train_obs: list[NetCalorieObservation],
    test_obs: list[NetCalorieObservation],
) -> RegressionEvalMetrics:
    if not test_obs:
        raise ValueError('Held-out split must contain at least 1 observation.')

    model = fit_ols_regression(train_obs)
    y_true = [o.delta_weight_kg_per_day * 7.0 for o in test_obs]
    y_ols = [
        (model.intercept_kg_per_day + model.slope_kg_per_kcal * o.net_kcal_per_day) * 7.0
        for o in test_obs
    ]
    y_zero = [0.0 for _ in test_obs]
    y_7700 = [(o.net_kcal_per_day / 7700.0) * 7.0 for o in test_obs]

    def mae(preds: list[float]) -> float:
        return sum(abs(p - t) for p, t in zip(preds, y_true)) / len(y_true)

    def rmse(preds: list[float]) -> float:
        return math.sqrt(sum((p - t) ** 2 for p, t in zip(preds, y_true)) / len(y_true))

    mean_true = sum(y_true) / len(y_true)
    ss_tot = sum((t - mean_true) ** 2 for t in y_true)
    ss_res = sum((t - p) ** 2 for p, t in zip(y_ols, y_true))
    r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 0 else 0.0

    return RegressionEvalMetrics(
        train_count=len(train_obs),
        held_out_count=len(test_obs),
        slope_kg_per_kcal=model.slope_kg_per_kcal,
        intercept_kg_per_day=model.intercept_kg_per_day,
        ols_mae_kg_per_week=round(mae(y_ols), 4),
        ols_rmse_kg_per_week=round(rmse(y_ols), 4),
        ols_r2=round(r2, 4),
        zero_baseline_mae_kg_per_week=round(mae(y_zero), 4),
        fallback_7700_mae_kg_per_week=round(mae(y_7700), 4),
    )


def generate_physiological_cohort(num_weeks: int = 80, seed: int = 42) -> list[NetCalorieObservation]:
    """Generates realistic multi-week energy-balance windows with hydration noise."""
    rng = random.Random(seed)
    rows: list[NetCalorieObservation] = []
    for idx in range(num_weeks):
        net_kcal = rng.uniform(-750.0, 450.0)
        metabolic_noise = rng.gauss(0.0, 0.022)  # ~0.15 kg/week water-weight fluctuation
        delta_per_day = (net_kcal / 7700.0) + metabolic_noise
        rows.append(
            NetCalorieObservation(
                day_index=idx * 7,
                net_kcal_per_day=round(net_kcal, 1),
                delta_weight_kg_per_day=delta_per_day,
            )
        )
    return rows


def load_observations_csv(csv_path: Path) -> list[NetCalorieObservation]:
    rows: list[NetCalorieObservation] = []
    with csv_path.open('r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader):
            rows.append(
                NetCalorieObservation(
                    day_index=int(row.get('day_index', idx * 7)),
                    net_kcal_per_day=float(row['net_kcal_per_day']),
                    delta_weight_kg_per_day=float(row['delta_weight_kg_per_day']),
                )
            )
    return rows


def render_weight_report(metrics: RegressionEvalMetrics, dataset_note: str) -> str:
    learned_kcal_per_kg = (
        round(1.0 / metrics.slope_kg_per_kcal, 1) if metrics.slope_kg_per_kcal != 0 else 0.0
    )
    lines = [
        '# FitnessTrek Weight Prediction Evaluation Report',
        '',
        f'- **Dataset:** {dataset_note}',
        f'- **Train / Held-Out Split:** {metrics.train_count} / {metrics.held_out_count} weekly windows (chronological)',
        f'- **Learned Slope:** `{metrics.slope_kg_per_kcal:.7f}` kg/kcal (~`{learned_kcal_per_kg}` kcal/kg; physiological reference `7700` kcal/kg)',
        f'- **Learned Intercept:** `{metrics.intercept_kg_per_day:.5f}` kg/day',
        '',
        '## Held-Out Metrics (Weekly Weight Change Error)',
        '',
        '| Model | Held-Out MAE (kg/week) | Held-Out RMSE (kg/week) | Held-Out R^2 |',
        '|---|---:|---:|---:|',
        f'| OLS Linear Regression (`delta_w ~ net_kcal`) | {metrics.ols_mae_kg_per_week:.3f} | {metrics.ols_rmse_kg_per_week:.3f} | {metrics.ols_r2:.3f} |',
        f'| Physiological Fallback (`net_kcal / 7700`) | {metrics.fallback_7700_mae_kg_per_week:.3f} | - | - |',
        f'| Zero-Change Baseline (`0 kg/week`) | {metrics.zero_baseline_mae_kg_per_week:.3f} | - | - |',
        '',
        '## Production Fallback & Limitations',
        '',
        '- In `packages/shared` (`predictGoalWeightDate`), when fewer than 3 weight entries span >= 2 days or the observed slope moves away from the goal, the app falls back to energy-balance (`7700 kcal/kg`) or surfaces an insufficient-data prompt.',
        '- Short-term hydration, glycogen, and sodium shifts create ~0.15-0.30 kg/week noise that linear regression cannot predict from calories alone.',
        '',
    ]
    return '\n'.join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description='Evaluate OLS weight change regression.')
    parser.add_argument('--csv', type=Path, help='Optional CSV (day_index,net_kcal_per_day,delta_weight_kg_per_day)')
    parser.add_argument(
        '--out',
        type=Path,
        default=Path(__file__).resolve().parent / 'weight_prediction_report.md',
    )
    args = parser.parse_args()

    if args.csv:
        obs = load_observations_csv(args.csv)
        note = f'User CSV `{args.csv}` ({len(obs)} windows)'
    else:
        obs = generate_physiological_cohort(num_weeks=80, seed=42)
        note = 'Simulated energy-balance cohort (80 weekly windows with +/-0.15 kg/wk hydration noise; awaiting real longitudinal user export)'

    split = max(2, int(len(obs) * 0.6))
    metrics = evaluate_held_out(obs[:split], obs[split:])
    report = render_weight_report(metrics, note)
    args.out.write_text(report, encoding='utf-8')
    print(f'Wrote {args.out}: MAE={metrics.ols_mae_kg_per_week:.3f} kg/wk, R2={metrics.ols_r2:.3f}')


if __name__ == '__main__':
    main()
