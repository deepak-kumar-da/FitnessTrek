from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ml.evaluate_model import (  # noqa: E402
    MealEvalSample,
    compute_evaluation_summary,
    extract_top3,
    render_markdown_report,
)


def test_extract_top3_normalizes_various_endpoint_payloads() -> None:
    hf_payload = [
        {'label': 'chocolate_cake', 'score': 0.18},
        {'label': 'margherita_pizza', 'score': 0.72},
        {'label': 'tiramisu', 'score': 0.07},
        {'label': 'lasagna', 'score': 0.03},
    ]
    assert extract_top3(hf_payload) == [
        ('margherita pizza', 0.72),
        ('chocolate cake', 0.18),
        ('tiramisu', 0.07),
    ]

    wrapped_payload = {
        'predictions': [
            {'name': 'Sushi', 'confidence': 85},
            {'name': 'Sashimi', 'confidence': 10},
        ]
    }
    assert extract_top3(wrapped_payload) == [
        ('sushi', 0.85),
        ('sashimi', 0.1),
    ]


def test_compute_evaluation_summary_and_markdown_report() -> None:
    samples = [
        MealEvalSample('m1.jpg', 'pizza', [('pizza', 0.88), ('focaccia', 0.08), ('pasta', 0.04)]),
        MealEvalSample('m2.jpg', 'sushi', [('sashimi', 0.52), ('sushi', 0.39), ('ramen', 0.09)]),
        MealEvalSample('m3.jpg', 'salad', [('soup', 0.61), ('stew', 0.25), ('curry', 0.14)]),
    ]
    summary = compute_evaluation_summary(samples)

    assert summary.total_samples == 3
    assert summary.top1_correct == 1
    assert summary.top3_correct == 2
    assert summary.top1_accuracy == round(1 / 3, 4)
    assert summary.top3_accuracy == round(2 / 3, 4)
    assert len(summary.failures) == 2

    md = render_markdown_report(summary, 'Unit Test Fixture')
    assert 'Top-1 Accuracy:** 33.3% (1/3)' in md
    assert 'Top-3 Accuracy:** 66.7% (2/3)' in md
    assert 'Confusion Matrix' in md
    assert 'Failure Examples' in md
    assert 'm2.jpg' in md
    assert 'm3.jpg' in md
