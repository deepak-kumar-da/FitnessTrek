import json
from pathlib import Path

import httpx

from fitnesstrek_etl.normalize import FoodRecord, RecipeIngredientRecord, RecipeRecord
from fitnesstrek_etl.supabase_loader import SupabaseRestLoader
from load_all import run_pipeline


def test_supabase_loader_batches_and_is_idempotent() -> None:
    recorded_requests: list[tuple[str, str, list[dict[str, object]]]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8")) if request.content else []
        recorded_requests.append((request.url.path, str(request.url.params), body))
        if request.url.path.endswith("/recipes"):
            rows = [
                {
                    "id": f"uuid-{idx}",
                    "source": item["source"],
                    "source_id": item["source_id"],
                }
                for idx, item in enumerate(body, start=1)
            ]
            return httpx.Response(200, json=rows)
        return httpx.Response(201, json=[])

    transport = httpx.MockTransport(handler)
    foods = [
        FoodRecord(
            name=f"Food {i}",
            normalized_name=f"food {i}",
            source="usda",
            source_id=str(i),
            barcode=None,
            kcal_per_100g=120.0,
            protein_per_100g=10.0,
            carbs_per_100g=12.0,
            fat_per_100g=3.0,
            default_serving_g=100.0,
            serving_label="100 g",
            is_outlier=False,
        )
        for i in range(5)
    ]
    recipes = [
        RecipeRecord(
            name="Paneer Bowl",
            normalized_name="paneer bowl",
            source="foodcom",
            source_id="99",
            minutes=15,
            servings=1,
            steps=["Mix"],
            kcal_per_serving=420.0,
            protein_per_serving=25.0,
            carbs_per_serving=30.0,
            fat_per_serving=18.0,
            diet_tags=["vegetarian"],
            allergens=["dairy"],
            meal_types=["lunch"],
            thumb_path=None,
            full_path=None,
            ingredients=[RecipeIngredientRecord(sort_order=0, name="paneer")],
        )
    ]

    with SupabaseRestLoader(
        supabase_url="https://example.supabase.co",
        service_role_key="test-service-key",
        batch_size=2,
        transport=transport,
    ) as loader:
        upserted_foods = loader.upsert_foods(foods)
        upserted_recipes, upserted_ings = loader.upsert_recipes(recipes)
        # Second run is identical & idempotent
        upserted_foods_2 = loader.upsert_foods(foods)

    assert upserted_foods == 5
    assert upserted_foods_2 == 5
    assert upserted_recipes == 1
    assert upserted_ings == 1
    # 3 food batches (2+2+1) + 1 recipe batch + 1 ingredient batch + 3 food batches = 8 calls
    assert len(recorded_requests) == 8
    assert "on_conflict=source%2Csource_id" in recorded_requests[0][1]
    assert "on_conflict=recipe_id%2Csort_order" in recorded_requests[4][1]


def test_run_pipeline_dry_run_creates_verification_reports(tmp_path: Path) -> None:
    raw_dir = tmp_path / "raw"
    (raw_dir / "ifct").mkdir(parents=True)
    (raw_dir / "openfoodfacts").mkdir(parents=True)
    (raw_dir / "ifct" / "ifct.csv").write_text(
        "code,name,kcal,protein,carbs,fat\nIFCT1,Fresh Paneer,265,18.3,1.2,20.8\n",
        encoding="utf-8",
    )
    (raw_dir / "openfoodfacts" / "products.csv").write_text(
        "code,product_name,energy-kcal_100g,proteins_100g,carbohydrates_100g,fat_100g\n"
        "12345678,Durum Pasta,350,12,72,1.5\n",
        encoding="utf-8",
    )

    report_dir = tmp_path / "reports"
    report = run_pipeline(
        raw_dir=raw_dir,
        report_dir=report_dir,
        dry_run=True,
        batch_size=100,
        usda_limit=None,
        off_limit=None,
        recipes_limit=None,
    )

    assert (report_dir / "verification_report.md").exists()
    assert (report_dir / "verification_report.json").exists()
    samples = report["sample_search_local"]
    assert isinstance(samples, dict)
    assert len(samples["paneer"]) == 1
    assert len(samples["pasta"]) == 1
