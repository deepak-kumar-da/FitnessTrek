"""Evaluate hosted food recognition predictions across labeled test meal images.

Computes honest Top-1 accuracy, Top-3 accuracy, confusion matrix counts, and failure
examples, and renders a Markdown evaluation report (`ml/evaluation_report.md`).
"""

from __future__ import annotations

import argparse
import base64
import csv
import json
from dataclasses import dataclass
from pathlib import Path

import httpx


@dataclass(frozen=True)
class MealEvalSample:
    sample_id: str
    true_label: str
    top3_predictions: list[tuple[str, float]]


@dataclass(frozen=True)
class EvaluationSummary:
    total_samples: int
    top1_correct: int
    top3_correct: int
    top1_accuracy: float
    top3_accuracy: float
    labels: list[str]
    confusion_matrix: list[list[int]]
    failures: list[dict[str, object]]


def normalize_label(label: str) -> str:
    return ' '.join(label.replace('_', ' ').replace('-', ' ').lower().split())


def extract_top3(payload: object) -> list[tuple[str, float]]:
    items: list[object] = []
    if isinstance(payload, list):
        items = payload
    elif isinstance(payload, dict):
        candidate = (
            payload.get('predictions')
            or payload.get('results')
            or payload.get('dishes')
            or []
        )
        if isinstance(candidate, list):
            items = candidate

    parsed: list[tuple[str, float]] = []
    for row in items:
        if not isinstance(row, dict):
            continue
        raw_label = row.get('label') or row.get('name') or row.get('dish') or row.get('class')
        if not isinstance(raw_label, str) or not raw_label.strip():
            continue
        raw_conf = row.get('confidence') or row.get('score') or row.get('probability') or 0.0
        conf = float(raw_conf)
        if conf > 1.0 and conf <= 100.0:
            conf /= 100.0
        conf = max(0.0, min(1.0, conf))
        parsed.append((normalize_label(raw_label), round(conf, 4)))

    parsed.sort(key=lambda pair: pair[1], reverse=True)
    return parsed[:3]


def compute_evaluation_summary(samples: list[MealEvalSample]) -> EvaluationSummary:
    if not samples:
        raise ValueError('Cannot evaluate zero samples.')

    label_set = set()
    for sample in samples:
        label_set.add(normalize_label(sample.true_label))
        if sample.top3_predictions:
            label_set.add(sample.top3_predictions[0][0])

    labels = sorted(label_set)
    label_idx = {lbl: idx for idx, lbl in enumerate(labels)}
    matrix = [[0 for _ in labels] for _ in labels]

    top1_correct = 0
    top3_correct = 0
    failures: list[dict[str, object]] = []

    for sample in samples:
        true_lbl = normalize_label(sample.true_label)
        top3 = [(normalize_label(lbl), conf) for lbl, conf in sample.top3_predictions[:3]]
        pred1 = top3[0][0] if top3 else '<none>'
        conf1 = top3[0][1] if top3 else 0.0

        if pred1 in label_idx:
            matrix[label_idx[true_lbl]][label_idx[pred1]] += 1

        if pred1 == true_lbl:
            top1_correct += 1
        else:
            failures.append(
                {
                    'sample_id': sample.sample_id,
                    'true_label': true_lbl,
                    'predicted_top1': pred1,
                    'confidence': conf1,
                    'top3': [lbl for lbl, _ in top3],
                }
            )

        if any(lbl == true_lbl for lbl, _ in top3):
            top3_correct += 1

    total = len(samples)
    return EvaluationSummary(
        total_samples=total,
        top1_correct=top1_correct,
        top3_correct=top3_correct,
        top1_accuracy=round(top1_correct / total, 4),
        top3_accuracy=round(top3_correct / total, 4),
        labels=labels,
        confusion_matrix=matrix,
        failures=failures,
    )


def render_markdown_report(summary: EvaluationSummary, source_desc: str) -> str:
    lines = [
        '# FitnessTrek Food Recognition Evaluation Report',
        '',
        f'- **Evaluation Source:** {source_desc}',
        f'- **Total Test Meals:** {summary.total_samples}',
        f'- **Top-1 Accuracy:** {summary.top1_accuracy * 100:.1f}% ({summary.top1_correct}/{summary.total_samples})',
        f'- **Top-3 Accuracy:** {summary.top3_accuracy * 100:.1f}% ({summary.top3_correct}/{summary.total_samples})',
        '',
        '## Confusion Matrix (Rows = True Label, Columns = Top-1 Predicted)',
        '',
    ]

    header = '| True \\ Pred | ' + ' | '.join(summary.labels) + ' |'
    sep = '|---|' + '|'.join('---:' for _ in summary.labels) + '|'
    lines.extend([header, sep])
    for idx, row_label in enumerate(summary.labels):
        row_cells = ' | '.join(str(val) for val in summary.confusion_matrix[idx])
        lines.append(f'| {row_label} | {row_cells} |')

    lines.extend(['', '## Failure Examples', ''])
    if not summary.failures:
        lines.append('None observed in this evaluation run.')
    else:
        lines.extend(
            [
                '| Sample | True Label | Predicted Top-1 | Confidence | Top-3 Returned |',
                '|---|---|---|---:|---|',
            ]
        )
        for item in summary.failures[:15]:
            top3_str = ', '.join(str(x) for x in item['top3'])
            lines.append(
                f"| {item['sample_id']} | {item['true_label']} | {item['predicted_top1']} | "
                f"{float(item['confidence']) * 100:.1f}% | {top3_str} |"
            )

    lines.append('')
    return '\n'.join(lines)


def evaluate_live_endpoint(
    manifest_csv: Path,
    endpoint: str,
    api_key: str | None = None,
) -> list[MealEvalSample]:
    headers = {'Content-Type': 'application/json', 'Accept': 'application/json'}
    if api_key:
        headers['Authorization'] = api_key if api_key.startswith('Bearer ') else f'Bearer {api_key}'

    samples: list[MealEvalSample] = []
    with manifest_csv.open('r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            img_path = (manifest_csv.parent / row['image_path']).resolve()
            true_label = row['true_label'].strip()
            encoded = base64.b64encode(img_path.read_bytes()).decode('ascii')
            resp = httpx.post(
                endpoint,
                headers=headers,
                json={'image_base64': encoded, 'mime_type': 'image/jpeg', 'mode': 'food', 'top_k': 3},
                timeout=20.0,
            )
            resp.raise_for_status()
            samples.append(
                MealEvalSample(
                    sample_id=row['image_path'],
                    true_label=true_label,
                    top3_predictions=extract_top3(resp.json()),
                )
            )
    return samples


def main() -> None:
    parser = argparse.ArgumentParser(description='Evaluate food image recognition predictions.')
    parser.add_argument('--manifest', type=Path, help='CSV with columns: image_path,true_label')
    parser.add_argument('--endpoint', type=str, help='Hosted FOOD_RECOGNITION_ENDPOINT URL')
    parser.add_argument('--api-key', type=str, default=None, help='Optional bearer token')
    parser.add_argument(
        '--out',
        type=Path,
        default=Path(__file__).resolve().parent / 'evaluation_report.md',
        help='Output markdown report path',
    )
    args = parser.parse_args()

    if not args.manifest or not args.endpoint:
        raise SystemExit(
            'Both --manifest (image_path,true_label CSV) and --endpoint (FOOD_RECOGNITION_ENDPOINT) are required.'
        )

    samples = evaluate_live_endpoint(args.manifest, args.endpoint, args.api_key)
    summary = compute_evaluation_summary(samples)
    report = render_markdown_report(summary, f'Live endpoint `{args.endpoint}` on `{args.manifest}`')
    args.out.write_text(report, encoding='utf-8')
    print(
        f'Wrote {args.out}: top-1={summary.top1_accuracy:.3f}, top-3={summary.top3_accuracy:.3f}'
    )


if __name__ == '__main__':
    main()
