from pathlib import Path

from fitnesstrek_etl.normalize import (
    FoodRecord,
    deduplicate_foods,
    is_food_outlier,
    normalize_name,
    parse_foodcom_recipes,
    parse_ifct_csv,
    parse_open_food_facts,
    parse_usda_directory,
)


def test_normalize_name_and_outlier_detection() -> None:
    assert normalize_name("  Paneer, Fresh (Low-Fat)! ") == "paneer fresh low fat"
    assert is_food_outlier(920, 0, 0, 100) is True
    assert is_food_outlier(250, 110, 0, 0) is True
    assert is_food_outlier(265, 18, 3.5, 20) is False


def test_parse_usda_ifct_off_and_deduplicate(tmp_path: Path) -> None:
    usda_dir = tmp_path / "usda"
    usda_dir.mkdir()
    (usda_dir / "food.csv").write_text(
        "fdc_id,description\n101,Cheddar Cheese\n102,Whole Wheat Pasta\n103,Pure Fat Outlier\n",
        encoding="utf-8",
    )
    (usda_dir / "food_nutrient.csv").write_text(
        "fdc_id,nutrient_id,amount\n"
        "101,1008,403\n101,1003,24.9\n101,1005,1.3\n101,1004,33.1\n"
        "102,1008,350\n102,1003,13.0\n102,1005,71.0\n102,1004,2.5\n"
        "103,1008,950\n103,1004,99\n",
        encoding="utf-8",
    )
    (usda_dir / "food_portion.csv").write_text(
        "fdc_id,gram_weight,portion_description\n101,28,1 oz slice\n",
        encoding="utf-8",
    )

    usda_foods, usda_stats = parse_usda_directory(usda_dir)
    assert usda_stats.usable_rows == 3
    assert usda_stats.outliers_flagged == 1
    assert usda_foods[0].default_serving_g == 28.0

    ifct_csv = tmp_path / "ifct.csv"
    ifct_csv.write_text(
        "code,food_name,enerc_kj,protcnt,choavldf,fatce\n"
        "IFCT01,Paneer (Cottage Cheese),1109,18.3,1.2,20.8\n"
        "IFCT02,Whole Wheat Pasta,1464,13.0,71.0,2.5\n",
        encoding="utf-8",
    )
    ifct_foods, ifct_stats = parse_ifct_csv(ifct_csv)
    assert ifct_stats.usable_rows == 2
    assert round(ifct_foods[0].kcal_per_100g, 1) == 265.1

    off_csv = tmp_path / "products.csv"
    off_csv.write_text(
        "code,product_name,energy-kcal_100g,proteins_100g,carbohydrates_100g,fat_100g,serving_quantity,serving_size\n"
        "8901234567890,Whole Wheat Pasta,352,12.5,70,2.0,75,75 g\n"
        "8901234567891,Roasted Almonds,579,21,22,50,30,30 g\n",
        encoding="utf-8",
    )
    off_foods, off_stats = parse_open_food_facts(off_csv)
    assert off_stats.usable_rows == 2
    assert off_foods[0].barcode == "8901234567890"

    deduped, removed = deduplicate_foods([*usda_foods, *ifct_foods, *off_foods])
    # 'Whole Wheat Pasta' appears in all 3 sources -> 2 duplicates removed, IFCT wins by source priority
    assert removed == 2
    pasta = next(f for f in deduped if f.normalized_name == "whole wheat pasta")
    assert pasta.source == "ifct"
    assert pasta.to_row()["kcal_per_100g"] == 349.9


def test_parse_foodcom_recipes_defaults_images_to_null(tmp_path: Path) -> None:
    recipes_csv = tmp_path / "RAW_recipes.csv"
    recipes_csv.write_text(
        'id,name,minutes,tags,nutrition,steps,ingredients,servings\n'
        '10,creamy paneer pasta,25,"[\'vegetarian\', \'dinner\']","[480.0, 20.0, 10.0, 15.0, 40.0, 12.0, 20.0]","[\'Boil pasta\', \'Simmer paneer\']","[\'whole wheat pasta\', \'paneer\', \'heavy cream\']",2\n'
        '11,Creamy Paneer Pasta!,30,"[\'vegetarian\']","[480.0, 20.0, 10.0, 15.0, 40.0, 12.0, 20.0]","[\'Boil\']","[\'pasta\']",2\n',
        encoding="utf-8",
    )

    recipes, stats, dupes = parse_foodcom_recipes(recipes_csv)
    assert stats.usable_rows == 1
    assert dupes == 1
    rec = recipes[0]
    assert rec.thumb_path is None
    assert rec.full_path is None
    assert rec.kcal_per_serving == 480.0
    assert rec.protein_per_serving == 20.0  # 40% DV * 50g
    assert rec.carbs_per_serving == 60.0  # 20% DV * 300g
    assert rec.fat_per_serving == 13.0  # 20% DV * 65g
    assert rec.diet_tags == ["vegetarian"]
    assert rec.meal_types == ["dinner"]
    assert "dairy" in rec.allergens
    assert "gluten" in rec.allergens
    assert len(rec.ingredients) == 3

    manifest = tmp_path / "images.csv"
    manifest.write_text(
        "source_id,thumb_path,full_path\n10,recipes/10/thumb.webp,recipes/10/full.webp\n",
        encoding="utf-8",
    )
    recipes_with_img, _, _ = parse_foodcom_recipes(recipes_csv, image_manifest_path=manifest)
    assert recipes_with_img[0].thumb_path == "recipes/10/thumb.webp"
    assert recipes_with_img[0].full_path == "recipes/10/full.webp"
