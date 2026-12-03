from __future__ import annotations

import argparse
from pathlib import Path

from dotenv import load_dotenv

from fitnesstrek_etl.supabase_loader import SupabaseRestLoader
from fitnesstrek_etl.workout_catalog import (
    WORKOUT_CATALOG_ACTIVITIES,
    render_workout_catalog_sql,
)


def seed_workouts(
    *,
    dry_run: bool = False,
    batch_size: int = 100,
    write_sql_path: Path | None = None,
) -> int:
    if write_sql_path is not None:
        write_sql_path.parent.mkdir(parents=True, exist_ok=True)
        write_sql_path.write_text(render_workout_catalog_sql(), encoding="utf-8")
        print(f"Wrote SQL seed script: {write_sql_path}")

    if dry_run:
        print(f"Dry-run validated {len(WORKOUT_CATALOG_ACTIVITIES)} MET compendium workouts.")
        return len(WORKOUT_CATALOG_ACTIVITIES)

    with SupabaseRestLoader(batch_size=batch_size) as loader:
        count = loader.upsert_workout_catalog(WORKOUT_CATALOG_ACTIVITIES)
        print(f"Upserted {count} workout_catalog rows to Supabase.")
        return count


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent / ".env")

    parser = argparse.ArgumentParser(description="FitnessTrek MET Workout Catalog Seeder")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--batch-size", type=int, default=100)
    parser.add_argument("--write-sql", type=Path, default=None)
    args = parser.parse_args()

    seed_workouts(
        dry_run=args.dry_run,
        batch_size=args.batch_size,
        write_sql_path=args.write_sql,
    )


if __name__ == "__main__":
    main()
