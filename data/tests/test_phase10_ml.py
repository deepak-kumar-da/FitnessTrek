from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ml.recipe_recommender import (  # noqa: E402
    default_benchmark_corpus,
    evaluate_recommender,
    render_recommender_report,
)
from ml.weight_prediction import (  # noqa: E402
    evaluate_held_out,
    generate_physiological_cohort,
    render_weight_report,
)


def test_weight_prediction_regression_beats_zero_baseline() -> None:
    obs = generate_physiological_cohort(num_weeks=80, seed=42)
    split = int(len(obs) * 0.6)
    metrics = evaluate_held_out(obs[:split], obs[split:])

    assert metrics.ols_mae_kg_per_week < metrics.zero_baseline_mae_kg_per_week
    assert metrics.ols_r2 > 0.7
    report = render_weight_report(metrics, 'Cohort test')
    assert 'Held-Out MAE' in report


def test_content_based_recommender_beats_random_baseline() -> None:
    recipes, queries = default_benchmark_corpus()
    metrics = evaluate_recommender(recipes, queries, top_k=5)

    assert metrics.precision_at_k >= metrics.random_precision_at_k
    assert metrics.macro_cosine_at_k >= metrics.random_macro_cosine_at_k
    report = render_recommender_report(metrics, 'Benchmark corpus')
    assert 'Precision@5' in report
