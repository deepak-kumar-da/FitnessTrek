from __future__ import annotations

import argparse
from pathlib import Path

from dotenv import load_dotenv

from fitnesstrek_etl.normalize import (
    FoodRecord,
    SourceParseStats,
    deduplicate_foods,
    parse_foodcom_recipes,
    parse_ifct_csv,
    parse_open_food_facts,
    parse_usda_directory,
)
from fitnesstrek_etl.report import build_verification_report, write_verification_reports
from fitnesstrek_etl.supabase_loader import SupabaseRestLoader


def _find_first_file(directory: Path, suffixes: tuple[str, ...]) -> Path | None:
    if not directory.exists():
        return None
    for suffix in suffixes:
        matches = sorted(directory.glob(f"*{suffix}"))
        if matches:
            return matches[0]
    return None


def run_pipeline(
    *,
    raw_dir: Path,
    report_dir: Path,
    dry_run: bool,
    batch_size: int,
    usda_limit: int | None,
    off_limit: int | None,
    recipes_limit: int | None,
) -> dict[str, object]:
    all_foods: list[FoodRecord] = []
    food_stats: list[SourceParseStats] = []

    usda_dir = raw_dir / "usda"
    usda_foods, usda_stat = parse_usda_directory(usda_dir, limit=usda_limit)
    all_foods.extend(usda_foods)
    food_stats.append(usda_stat)

    ifct_file = _find_first_file(raw_dir / "ifct", (".csv",))
    if ifct_file is not None:
        ifct_foods, ifct_stat = parse_ifct_csv(ifct_file)
        all_foods.extend(ifct_foods)
        food_stats.append(ifct_stat)
    else:
        food_stats.append(SourceParseStats(source="ifct"))

    off_file = _find_first_file(raw_dir / "openfoodfacts", (".csv", ".tsv", ".jsonl"))
    if off_file is not None:
        off_foods, off_stat = parse_open_food_facts(off_file, limit=off_limit)
        all_foods.extend(off_foods)
        food_stats.append(off_stat)
    else:
        food_stats.append(SourceParseStats(source="openfoodfacts"))

    deduped_foods, food_dupes_removed = deduplicate_foods(all_foods)

    foodcom_csv = raw_dir / "foodcom" / "RAW_recipes.csv"
    image_manifest = raw_dir / "foodcom" / "images.csv"
    recipes, recipe_stat, recipe_dupes_removed = parse_foodcom_recipes(
        foodcom_csv,
        image_manifest_path=image_manifest if image_manifest.exists() else None,
        limit=recipes_limit,
    )

    db_counts: dict[str, int] | None = None
    sample_db_queries: dict[str, list[dict[str, object]]] | None = None

    if not dry_run:
        with SupabaseRestLoader(batch_size=batch_size) as loader:
            upserted_foods = loader.upsert_foods(deduped_foods)
            upserted_recipes, upserted_ingredients = loader.upsert_recipes(recipes)
            db_counts = {
                "foods": upserted_foods,
                "recipes": upserted_recipes,
                "recipe_ingredients": upserted_ingredients,
            }
            sample_db_queries = {
                "paneer": loader.search_foods_by_name("paneer"),
                "pasta": loader.search_foods_by_name("pasta"),
            }

    report = build_verification_report(
        mode="dry-run" if dry_run else "live-load",
        food_stats=food_stats,
        recipe_stats=recipe_stat,
        deduped_foods=deduped_foods,
        food_duplicates_removed=food_dupes_removed,
        recipes=recipes,
        recipe_duplicates_removed=recipe_dupes_removed,
        db_counts=db_counts,
        sample_queries=sample_db_queries,
    )
    md_path, json_path = write_verification_reports(report, report_dir)
    print(f"Wrote verification reports: {md_path} and {json_path}")
    return report


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent / ".env")

    parser = argparse.ArgumentParser(description="FitnessTrek Food & Recipe ETL Loader")
    parser.add_argument("--raw-dir", type=Path, default=Path("data/raw"))
    parser.add_argument("--report-dir", type=Path, default=Path("data/reports"))
    parser.add_argument("--batch-size", type=int, default=500)
    parser.add_argument("--usda-limit", type=int, default=None)
    parser.add_argument("--off-limit", type=int, default=None)
    parser.add_argument("--recipes-limit", type=int, default=None)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    run_pipeline(
        raw_dir=args.raw_dir,
        report_dir=args.report_dir,
        dry_run=args.dry_run,
        batch_size=args.batch_size,
        usda_limit=args.usda_limit,
        off_limit=args.off_limit,
        recipes_limit=args.recipes_limit,
    )


if __name__ == "__main__":
    main()
