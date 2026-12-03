from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence

from .normalize import FoodRecord, RecipeRecord, SourceParseStats


def build_verification_report(
    *,
    mode: str,
    food_stats: Sequence[SourceParseStats],
    recipe_stats: SourceParseStats | None,
    deduped_foods: Sequence[FoodRecord],
    food_duplicates_removed: int,
    recipes: Sequence[RecipeRecord],
    recipe_duplicates_removed: int,
    db_counts: dict[str, int] | None = None,
    sample_queries: dict[str, list[dict[str, object]]] | None = None,
) -> dict[str, object]:
    total_outliers = sum(1 for item in deduped_foods if item.is_outlier)
    usable_non_outliers = len(deduped_foods) - total_outliers

    local_samples: dict[str, list[dict[str, object]]] = {}
    for term in ("paneer", "pasta"):
        matches = [
            {
                "name": food.name,
                "source": food.source,
                "kcal_per_100g": round(food.kcal_per_100g, 2),
                "protein_per_100g": round(food.protein_per_100g, 2),
            }
            for food in deduped_foods
            if term in food.normalized_name
        ][:5]
        local_samples[term] = matches

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mode": mode,
        "foods": {
            "total_deduplicated": len(deduped_foods),
            "usable_non_outlier_rows": usable_non_outliers,
            "outliers_flagged": total_outliers,
            "duplicates_removed": food_duplicates_removed,
            "by_source": [asdict(stat) for stat in food_stats],
        },
        "recipes": {
            "total_deduplicated": len(recipes),
            "duplicates_removed": recipe_duplicates_removed,
            "by_source": asdict(recipe_stats) if recipe_stats else None,
        },
        "db_upserted": db_counts,
        "sample_search_local": local_samples,
        "sample_search_db": sample_queries,
    }


def render_markdown_report(report: dict[str, object]) -> str:
    foods = report["foods"]  # type: ignore[index]
    recipes = report["recipes"]  # type: ignore[index]
    lines: list[str] = [
        "# FitnessTrek ETL Verification Report",
        "",
        f"- **Generated at:** `{report['generated_at']}`",
        f"- **Mode:** `{report['mode']}`",
        "",
        "## Foods Summary",
        "",
        f"- **Total deduplicated foods:** {foods['total_deduplicated']}",
        f"- **Usable non-outlier rows:** {foods['usable_non_outlier_rows']}",
        f"- **Outliers flagged (e.g., kcal > 900/100g):** {foods['outliers_flagged']}",
        f"- **Duplicates removed (normalized_name):** {foods['duplicates_removed']}",
        "",
        "| Source | Raw Rows | Usable Rows | Skipped | Outliers | Null Counts |",
        "| --- | ---: | ---: | ---: | ---: | --- |",
    ]

    for src in foods["by_source"]:
        nulls = ", ".join(f"{k}={v}" for k, v in sorted(src["null_counts"].items())) or "none"
        lines.append(
            f"| {src['source']} | {src['raw_rows']} | {src['usable_rows']} | "
            f"{src['skipped_rows']} | {src['outliers_flagged']} | {nulls} |"
        )

    lines.extend(
        [
            "",
            "## Recipes Summary",
            "",
            f"- **Total deduplicated recipes:** {recipes['total_deduplicated']}",
            f"- **Duplicates removed:** {recipes['duplicates_removed']}",
        ]
    )

    if recipes["by_source"]:
        rsrc = recipes["by_source"]
        nulls = ", ".join(f"{k}={v}" for k, v in sorted(rsrc["null_counts"].items())) or "none"
        lines.append(
            f"- **Food.com:** raw={rsrc['raw_rows']}, usable={rsrc['usable_rows']}, "
            f"skipped={rsrc['skipped_rows']}, nulls=({nulls})"
        )

    if report.get("db_upserted"):
        db = report["db_upserted"]
        lines.extend(
            [
                "",
                "## Database Upsert Counts",
                "",
                f"- `foods`: {db.get('foods', 0)}",  # type: ignore[union-attr]
                f"- `recipes`: {db.get('recipes', 0)}",  # type: ignore[union-attr]
                f"- `recipe_ingredients`: {db.get('recipe_ingredients', 0)}",  # type: ignore[union-attr]
            ]
        )

    lines.extend(["", "## Sample Queries (`paneer`, `pasta`)", ""])
    samples = report.get("sample_search_db") or report.get("sample_search_local") or {}
    for term, rows in samples.items():  # type: ignore[union-attr]
        lines.append(f"### Query: `{term}`")
        if not rows:
            lines.append("_No matching rows in current run._")
        else:
            for item in rows:
                lines.append(
                    f"- {item['name']} (`{item['source']}`) — {item['kcal_per_100g']} kcal / 100g"
                )
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def write_verification_reports(report: dict[str, object], report_dir: Path) -> tuple[Path, Path]:
    report_dir.mkdir(parents=True, exist_ok=True)
    json_path = report_dir / "verification_report.json"
    md_path = report_dir / "verification_report.md"

    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown_report(report), encoding="utf-8")
    return md_path, json_path
