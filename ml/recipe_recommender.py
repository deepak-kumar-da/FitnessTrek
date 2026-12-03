"""Content-based recipe recommender & offline metric evaluation.

Recommends recipes matching remaining calorie budget, macro proportions (cosine
similarity over carbs/protein/fat energy vectors), and preferred diet tags (Jaccard
overlap). Evaluates Precision@K, Macro Cosine@K, and Diet Hit@K against a random/
calorie-naive baseline.
"""

from __future__ import annotations

import argparse
import math
import random
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class RecipeCandidate:
    recipe_id: str
    name: str
    kcal: float
    protein_g: float
    carbs_g: float
    fat_g: float
    diet_tags: tuple[str, ...]


@dataclass(frozen=True)
class BudgetQuery:
    remaining_kcal: float
    remaining_carbs_g: float
    remaining_protein_g: float
    remaining_fat_g: float
    preferred_tags: tuple[str, ...]


@dataclass(frozen=True)
class RecommenderMetrics:
    num_queries: int
    top_k: int
    precision_at_k: float
    macro_cosine_at_k: float
    diet_hit_at_k: float
    random_precision_at_k: float
    random_macro_cosine_at_k: float


def cosine_macro_similarity(query: BudgetQuery, recipe: RecipeCandidate) -> float:
    qc = max(20.0, query.remaining_carbs_g * 4.0)
    qp = max(20.0, query.remaining_protein_g * 4.0)
    qf = max(18.0, query.remaining_fat_g * 9.0)
    q_norm = math.hypot(qc, qp, qf)

    rc = max(0.0, recipe.carbs_g * 4.0)
    rp = max(0.0, recipe.protein_g * 4.0)
    rf = max(0.0, recipe.fat_g * 9.0)
    r_norm = math.hypot(rc, rp, rf)

    if q_norm == 0 or r_norm == 0:
        return 0.0
    return (qc * rc + qp * rp + qf * rf) / (q_norm * r_norm)


def score_recipe(query: BudgetQuery, recipe: RecipeCandidate) -> float:
    cos = cosine_macro_similarity(query, recipe)
    desired_kcal = min(max(query.remaining_kcal, 150.0), 650.0)
    diff_ratio = abs(recipe.kcal - desired_kcal) / max(desired_kcal, 250.0)
    overshoot = 0.72 if recipe.kcal > query.remaining_kcal else 1.0
    cal_fit = math.exp(-diff_ratio) * overshoot
    macro_fit = 0.65 * cos + 0.35 * cal_fit

    if query.preferred_tags:
        q_set = {t.lower() for t in query.preferred_tags}
        r_set = {t.lower() for t in recipe.diet_tags}
        union = q_set | r_set
        tag_score = len(q_set & r_set) / len(union) if union else 0.0
        return 0.72 * macro_fit + 0.28 * tag_score
    return 0.9 * macro_fit + 0.05


def is_relevant_recommendation(query: BudgetQuery, recipe: RecipeCandidate) -> bool:
    fits_kcal = recipe.kcal <= query.remaining_kcal * 1.15
    fits_macros = cosine_macro_similarity(query, recipe) >= 0.72
    if query.preferred_tags:
        q_tags = {t.lower() for t in query.preferred_tags}
        r_tags = {t.lower() for t in recipe.diet_tags}
        return fits_kcal and fits_macros and bool(q_tags & r_tags)
    return fits_kcal and fits_macros


def recommend_top_k(
    recipes: list[RecipeCandidate],
    query: BudgetQuery,
    top_k: int = 5,
) -> list[RecipeCandidate]:
    ranked = sorted(recipes, key=lambda r: score_recipe(query, r), reverse=True)
    return ranked[:top_k]


def evaluate_recommender(
    recipes: list[RecipeCandidate],
    queries: list[BudgetQuery],
    top_k: int = 5,
    seed: int = 42,
) -> RecommenderMetrics:
    rng = random.Random(seed)
    cb_prec_sum = 0.0
    cb_cos_sum = 0.0
    cb_diet_sum = 0.0
    rnd_prec_sum = 0.0
    rnd_cos_sum = 0.0

    for q in queries:
        top = recommend_top_k(recipes, q, top_k=top_k)
        cb_prec_sum += sum(1 for r in top if is_relevant_recommendation(q, r)) / max(len(top), 1)
        cb_cos_sum += sum(cosine_macro_similarity(q, r) for r in top) / max(len(top), 1)
        if q.preferred_tags:
            q_tags = {t.lower() for t in q.preferred_tags}
            cb_diet_sum += sum(
                1 for r in top if q_tags & {t.lower() for t in r.diet_tags}
            ) / max(len(top), 1)
        else:
            cb_diet_sum += 1.0

        rnd_sample = rng.sample(recipes, min(top_k, len(recipes)))
        rnd_prec_sum += sum(
            1 for r in rnd_sample if is_relevant_recommendation(q, r)
        ) / max(len(rnd_sample), 1)
        rnd_cos_sum += sum(cosine_macro_similarity(q, r) for r in rnd_sample) / max(
            len(rnd_sample), 1
        )

    n = max(len(queries), 1)
    return RecommenderMetrics(
        num_queries=len(queries),
        top_k=top_k,
        precision_at_k=round(cb_prec_sum / n, 4),
        macro_cosine_at_k=round(cb_cos_sum / n, 4),
        diet_hit_at_k=round(cb_diet_sum / n, 4),
        random_precision_at_k=round(rnd_prec_sum / n, 4),
        random_macro_cosine_at_k=round(rnd_cos_sum / n, 4),
    )


def default_benchmark_corpus() -> tuple[list[RecipeCandidate], list[BudgetQuery]]:
    recipes = [
        RecipeCandidate('r1', 'Grilled Paneer Bowl', 460, 38, 36, 16, ('High Protein', 'Vegetarian')),
        RecipeCandidate('r2', 'Lentil Spinach Dal', 340, 22, 48, 6, ('Vegan', 'Vegetarian', 'Gluten Free')),
        RecipeCandidate('r3', 'Salmon Quinoa Salad', 510, 39, 40, 20, ('High Protein', 'Gluten Free')),
        RecipeCandidate('r4', 'Egg White Veggie Omelette', 280, 29, 10, 12, ('High Protein', 'Low Carb', 'Vegetarian')),
        RecipeCandidate('r5', 'Tofu Stir Fry', 390, 28, 34, 14, ('Vegan', 'Vegetarian', 'High Protein')),
        RecipeCandidate('r6', 'Greek Yogurt Berry Bowl', 310, 25, 38, 6, ('High Protein', 'Vegetarian')),
        RecipeCandidate('r7', 'Chickpea Avocado Wrap', 490, 18, 56, 20, ('Vegan', 'Vegetarian')),
        RecipeCandidate('r8', 'Grilled Chicken Rice Plate', 560, 48, 58, 12, ('High Protein', 'Gluten Free')),
        RecipeCandidate('r9', 'Creamy Alfredo Pasta', 890, 22, 92, 46, ('Vegetarian',)),
        RecipeCandidate('r10', 'Butter Croissant Pair', 760, 10, 82, 44, ('Vegetarian',)),
        RecipeCandidate('r11', 'Turkey Zucchini Skillet', 360, 42, 16, 12, ('High Protein', 'Low Carb', 'Gluten Free')),
        RecipeCandidate('r12', 'Black Bean Tacos', 440, 21, 58, 12, ('Vegan', 'Vegetarian')),
    ]
    queries = [
        BudgetQuery(550, 45, 40, 18, ('High Protein',)),
        BudgetQuery(420, 40, 28, 12, ('Vegan',)),
        BudgetQuery(600, 50, 45, 16, ('Gluten Free',)),
        BudgetQuery(350, 20, 30, 12, ('Low Carb',)),
        BudgetQuery(500, 50, 32, 16, ('Vegetarian',)),
        BudgetQuery(480, 40, 36, 16, ()),
    ]
    return recipes, queries


def render_recommender_report(metrics: RecommenderMetrics, source_note: str) -> str:
    lines = [
        '# FitnessTrek Recipe Recommender Evaluation Report',
        '',
        f'- **Corpus:** {source_note}',
        f'- **Evaluated Queries:** {metrics.num_queries} held-out remaining-budget profiles (`K={metrics.top_k}`)',
        '',
        '## Offline Evaluation Metrics',
        '',
        '| Method | Precision@5 | Mean Macro Cosine@5 | Diet Tag Hit Rate@5 |',
        '|---|---:|---:|---:|',
        f'| Content-Based Similarity (Macro Cosine + Diet Jaccard + Kcal Fit) | {metrics.precision_at_k:.3f} | {metrics.macro_cosine_at_k:.3f} | {metrics.diet_hit_at_k:.3f} |',
        f'| Random Uniform Baseline | {metrics.random_precision_at_k:.3f} | {metrics.random_macro_cosine_at_k:.3f} | - |',
        '',
        '## Production Fallback & Graceful Degradation',
        '',
        '- `recommendRecipesForRemaining` runs deterministically in TypeScript (`packages/shared`) using local/cached catalog recipes when offline or when any remote service is unavailable.',
        '',
    ]
    return '\n'.join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description='Evaluate content-based recipe recommender.')
    parser.add_argument(
        '--out',
        type=Path,
        default=Path(__file__).resolve().parent / 'recommender_report.md',
    )
    args = parser.parse_args()

    recipes, queries = default_benchmark_corpus()
    metrics = evaluate_recommender(recipes, queries, top_k=5)
    report = render_recommender_report(
        metrics, f'{len(recipes)}-recipe macro-labeled evaluation benchmark corpus'
    )
    args.out.write_text(report, encoding='utf-8')
    print(
        f'Wrote {args.out}: Precision@5={metrics.precision_at_k:.3f}, MacroCos={metrics.macro_cosine_at_k:.3f}'
    )


if __name__ == '__main__':
    main()
