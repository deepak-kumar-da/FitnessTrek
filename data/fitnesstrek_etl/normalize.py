from __future__ import annotations

import ast
import csv
import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable

KJ_TO_KCAL = 4.184

SOURCE_PRIORITY: dict[str, int] = {
    "ifct": 3,
    "usda": 2,
    "openfoodfacts": 1,
}

KNOWN_DIET_TAGS = {
    "vegetarian",
    "vegan",
    "gluten-free",
    "dairy-free",
    "low-carb",
    "high-protein",
    "low-fat",
    "low-calorie",
    "keto",
    "paleo",
    "diabetic",
    "healthy",
}

KNOWN_MEAL_TAGS = {
    "breakfast",
    "lunch",
    "dinner",
    "snacks",
    "brunch",
    "appetizers",
    "main-dish",
    "side-dishes",
    "desserts",
}

ALLERGEN_KEYWORDS: dict[str, tuple[str, ...]] = {
    "dairy": ("milk", "cheese", "butter", "cream", "yogurt", "paneer", "ghee", "whey"),
    "gluten": ("wheat", "flour", "bread", "pasta", "barley", "rye", "semolina"),
    "eggs": ("egg", "eggs", "mayonnaise"),
    "peanuts": ("peanut", "peanuts", "peanut butter"),
    "tree_nuts": ("almond", "cashew", "walnut", "pecan", "pistachio", "hazelnut"),
    "soy": ("soy", "soya", "tofu", "edamame", "tempeh"),
    "seafood": ("fish", "salmon", "tuna", "shrimp", "prawn", "crab", "lobster"),
}


@dataclass(slots=True)
class FoodRecord:
    name: str
    normalized_name: str
    source: str
    source_id: str
    barcode: str | None
    kcal_per_100g: float
    protein_per_100g: float
    carbs_per_100g: float
    fat_per_100g: float
    default_serving_g: float
    serving_label: str
    is_outlier: bool

    def to_row(self) -> dict[str, object]:
        return {
            "name": self.name,
            "normalized_name": self.normalized_name,
            "source": self.source,
            "source_id": self.source_id,
            "barcode": self.barcode,
            "kcal_per_100g": round(self.kcal_per_100g, 2),
            "protein_per_100g": round(self.protein_per_100g, 2),
            "carbs_per_100g": round(self.carbs_per_100g, 2),
            "fat_per_100g": round(self.fat_per_100g, 2),
            "default_serving_g": round(self.default_serving_g, 2),
            "serving_label": self.serving_label,
            "is_outlier": self.is_outlier,
        }


@dataclass(slots=True)
class RecipeIngredientRecord:
    sort_order: int
    name: str
    quantity: float | None = None
    unit: str | None = None
    grams: float | None = None


@dataclass(slots=True)
class RecipeRecord:
    name: str
    normalized_name: str
    source: str
    source_id: str
    minutes: int | None
    servings: int
    steps: list[str]
    kcal_per_serving: float
    protein_per_serving: float
    carbs_per_serving: float
    fat_per_serving: float
    diet_tags: list[str]
    allergens: list[str]
    meal_types: list[str]
    thumb_path: str | None
    full_path: str | None
    ingredients: list[RecipeIngredientRecord] = field(default_factory=list)

    def to_row(self) -> dict[str, object]:
        return {
            "name": self.name,
            "normalized_name": self.normalized_name,
            "source": self.source,
            "source_id": self.source_id,
            "minutes": self.minutes,
            "servings": self.servings,
            "steps": self.steps,
            "kcal_per_serving": round(self.kcal_per_serving, 2),
            "protein_per_serving": round(self.protein_per_serving, 2),
            "carbs_per_serving": round(self.carbs_per_serving, 2),
            "fat_per_serving": round(self.fat_per_serving, 2),
            "diet_tags": self.diet_tags,
            "allergens": self.allergens,
            "meal_types": self.meal_types,
            "thumb_path": self.thumb_path,
            "full_path": self.full_path,
        }


@dataclass(slots=True)
class SourceParseStats:
    source: str
    raw_rows: int = 0
    usable_rows: int = 0
    skipped_rows: int = 0
    outliers_flagged: int = 0
    null_counts: dict[str, int] = field(default_factory=dict)

    def increment_null(self, column: str) -> None:
        self.null_counts[column] = self.null_counts.get(column, 0) + 1


def normalize_name(raw_name: str) -> str:
    """Normalizes a food or recipe name for deduplication and indexing."""
    ascii_text = (
        unicodedata.normalize("NFKD", raw_name).encode("ascii", "ignore").decode("ascii")
    )
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", ascii_text.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def parse_float(value: object) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        num = float(value)
        return num if num == num else None  # reject NaN
    text = str(value).strip()
    if not text or text.lower() in {"na", "n/a", "null", "none", "nan", "-"}:
        return None
    try:
        num = float(text.replace(",", ""))
        return num if num == num else None
    except ValueError:
        return None


def parse_int(value: object) -> int | None:
    num = parse_float(value)
    if num is None:
        return None
    return int(round(num))


def clean_barcode(raw_barcode: object) -> str | None:
    if raw_barcode is None:
        return None
    digits = re.sub(r"[^0-9]", "", str(raw_barcode).strip())
    if len(digits) < 6 or len(digits) > 18:
        return None
    return digits


def is_food_outlier(kcal: float, protein: float, carbs: float, fat: float) -> bool:
    """Flags physically impossible per-100g values (e.g., > 900 kcal/100g)."""
    if kcal < 0 or kcal > 900:
        return True
    if protein < 0 or carbs < 0 or fat < 0:
        return True
    if protein > 100 or carbs > 100 or fat > 100:
        return True
    if (protein + carbs + fat) > 105:
        return True
    return False


def _clean_macro(value: float | None) -> tuple[float, bool]:
    if value is None:
        return 0.0, True
    return max(0.0, value), False


def deduplicate_foods(records: Iterable[FoodRecord]) -> tuple[list[FoodRecord], int]:
    """Deduplicates food records by normalized_name using source priority and completeness."""
    chosen: dict[str, FoodRecord] = {}
    duplicates_removed = 0

    def rank(rec: FoodRecord) -> tuple[int, int, int, int]:
        has_barcode = 1 if rec.barcode else 0
        non_outlier = 0 if rec.is_outlier else 1
        macro_score = sum(
            1 for v in (rec.protein_per_100g, rec.carbs_per_100g, rec.fat_per_100g) if v > 0
        )
        return (SOURCE_PRIORITY.get(rec.source, 0), non_outlier, has_barcode, macro_score)

    for record in records:
        if not record.normalized_name:
            continue
        existing = chosen.get(record.normalized_name)
        if existing is None:
            chosen[record.normalized_name] = record
        else:
            duplicates_removed += 1
            if rank(record) > rank(existing):
                chosen[record.normalized_name] = record

    return list(chosen.values()), duplicates_removed


def parse_usda_directory(usda_dir: Path, limit: int | None = None) -> tuple[list[FoodRecord], SourceParseStats]:
    """Parses USDA FoodData Central CSVs (food.csv, food_nutrient.csv, optional food_portion/branded_food)."""
    stats = SourceParseStats(source="usda")
    food_csv = usda_dir / "food.csv"
    nutrient_csv = usda_dir / "food_nutrient.csv"
    if not food_csv.exists() or not nutrient_csv.exists():
        return [], stats

    foods_meta: dict[str, str] = {}
    with food_csv.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            stats.raw_rows += 1
            fdc_id = (row.get("fdc_id") or "").strip()
            name = (row.get("description") or "").strip()
            if not fdc_id or not name:
                stats.skipped_rows += 1
                continue
            foods_meta[fdc_id] = name
            if limit is not None and len(foods_meta) >= limit * 2:
                break

    # Standard USDA FDC nutrient IDs: 1008=Energy(kcal), 2047/2048=Atwater(kcal), 1062=kJ, 1003=Protein, 1005=Carbs, 1004=Fat
    nutrients_by_fdc: dict[str, dict[str, float]] = {}
    with nutrient_csv.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            fdc_id = (row.get("fdc_id") or "").strip()
            if fdc_id not in foods_meta:
                continue
            nutrient_id = (row.get("nutrient_id") or "").strip()
            amount = parse_float(row.get("amount"))
            if amount is None:
                continue
            bucket = nutrients_by_fdc.setdefault(fdc_id, {})
            if nutrient_id == "1008":
                bucket["kcal"] = amount
            elif nutrient_id in {"2047", "2048"} and "kcal" not in bucket:
                bucket["kcal"] = amount
            elif nutrient_id == "1062" and "kcal" not in bucket:
                bucket["kcal_kj"] = amount
            elif nutrient_id == "1003":
                bucket["protein"] = amount
            elif nutrient_id == "1005":
                bucket["carbs"] = amount
            elif nutrient_id == "1004":
                bucket["fat"] = amount

    portions: dict[str, tuple[float, str]] = {}
    portion_csv = usda_dir / "food_portion.csv"
    if portion_csv.exists():
        with portion_csv.open("r", encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                fdc_id = (row.get("fdc_id") or "").strip()
                if fdc_id not in foods_meta or fdc_id in portions:
                    continue
                grams = parse_float(row.get("gram_weight"))
                if grams and grams > 0:
                    label = (
                        row.get("portion_description")
                        or row.get("modifier")
                        or f"{round(grams)} g"
                    ).strip()
                    portions[fdc_id] = (grams, label[:80])

    barcodes: dict[str, str] = {}
    branded_csv = usda_dir / "branded_food.csv"
    if branded_csv.exists():
        with branded_csv.open("r", encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                fdc_id = (row.get("fdc_id") or "").strip()
                if fdc_id not in foods_meta:
                    continue
                bc = clean_barcode(row.get("gtin_upc"))
                if bc:
                    barcodes[fdc_id] = bc
                if fdc_id not in portions:
                    sz = parse_float(row.get("serving_size"))
                    unit = (row.get("serving_size_unit") or "g").strip().lower()
                    if sz and sz > 0 and unit in {"g", "gm", "grams"}:
                        portions[fdc_id] = (sz, f"{round(sz)} g")

    records: list[FoodRecord] = []
    for fdc_id, name in foods_meta.items():
        if limit is not None and len(records) >= limit:
            break
        n = nutrients_by_fdc.get(fdc_id, {})
        kcal = n.get("kcal")
        if kcal is None and "kcal_kj" in n:
            kcal = n["kcal_kj"] / KJ_TO_KCAL
        if kcal is None:
            stats.increment_null("kcal_per_100g")
            stats.skipped_rows += 1
            continue

        protein, p_null = _clean_macro(n.get("protein"))
        carbs, c_null = _clean_macro(n.get("carbs"))
        fat, f_null = _clean_macro(n.get("fat"))
        if p_null:
            stats.increment_null("protein_per_100g")
        if c_null:
            stats.increment_null("carbs_per_100g")
        if f_null:
            stats.increment_null("fat_per_100g")

        barcode = barcodes.get(fdc_id)
        if barcode is None:
            stats.increment_null("barcode")

        serving_g, serving_label = portions.get(fdc_id, (100.0, "100 g"))
        outlier = is_food_outlier(kcal, protein, carbs, fat)
        if outlier:
            stats.outliers_flagged += 1

        norm = normalize_name(name)
        if not norm:
            stats.skipped_rows += 1
            continue

        records.append(
            FoodRecord(
                name=name,
                normalized_name=norm,
                source="usda",
                source_id=fdc_id,
                barcode=barcode,
                kcal_per_100g=max(0.0, kcal),
                protein_per_100g=protein,
                carbs_per_100g=carbs,
                fat_per_100g=fat,
                default_serving_g=serving_g,
                serving_label=serving_label,
                is_outlier=outlier,
            )
        )
        stats.usable_rows += 1

    return records, stats


def _pick_col(row: dict[str, str], candidates: tuple[str, ...]) -> str | None:
    lowered = {k.strip().lower(): v for k, v in row.items() if k is not None}
    for candidate in candidates:
        if candidate in lowered and lowered[candidate] is not None:
            val = lowered[candidate].strip()
            if val:
                return val
    return None


def parse_ifct_csv(ifct_path: Path) -> tuple[list[FoodRecord], SourceParseStats]:
    """Parses the IFCT (Indian Food Composition Tables) CSV with flexible column matching."""
    stats = SourceParseStats(source="ifct")
    if not ifct_path.exists():
        return [], stats

    records: list[FoodRecord] = []
    with ifct_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for index, row in enumerate(csv.DictReader(handle), start=1):
            stats.raw_rows += 1
            name = _pick_col(row, ("name", "food_name", "food name", "description", "item"))
            if not name:
                stats.skipped_rows += 1
                continue

            source_id = _pick_col(row, ("source_id", "code", "food_code", "id")) or f"ifct-{index}"
            kcal = parse_float(
                _pick_col(row, ("kcal_per_100g", "kcal", "energy_kcal", "enerc_kcal", "energy"))
            )
            if kcal is None:
                kj = parse_float(_pick_col(row, ("enerc_kj", "energy_kj", "kj")))
                if kj is not None:
                    kcal = kj / KJ_TO_KCAL
            if kcal is None:
                stats.increment_null("kcal_per_100g")
                stats.skipped_rows += 1
                continue

            protein, p_null = _clean_macro(
                parse_float(_pick_col(row, ("protein_per_100g", "protein", "protcnt", "protein_g")))
            )
            carbs, c_null = _clean_macro(
                parse_float(
                    _pick_col(
                        row, ("carbs_per_100g", "carbs", "choavldf", "carbohydrates", "carbohydrate")
                    )
                )
            )
            fat, f_null = _clean_macro(
                parse_float(_pick_col(row, ("fat_per_100g", "fat", "fatce", "total_fat", "fat_g")))
            )

            if p_null:
                stats.increment_null("protein_per_100g")
            if c_null:
                stats.increment_null("carbs_per_100g")
            if f_null:
                stats.increment_null("fat_per_100g")
            stats.increment_null("barcode")

            serving_g = (
                parse_float(_pick_col(row, ("default_serving_g", "serving_g", "serving_size_g")))
                or 100.0
            )
            serving_label = (
                _pick_col(row, ("serving_label", "serving")) or f"{round(serving_g)} g"
            )
            outlier = is_food_outlier(kcal, protein, carbs, fat)
            if outlier:
                stats.outliers_flagged += 1

            norm = normalize_name(name)
            if not norm:
                stats.skipped_rows += 1
                continue

            records.append(
                FoodRecord(
                    name=name,
                    normalized_name=norm,
                    source="ifct",
                    source_id=source_id,
                    barcode=None,
                    kcal_per_100g=max(0.0, kcal),
                    protein_per_100g=protein,
                    carbs_per_100g=carbs,
                    fat_per_100g=fat,
                    default_serving_g=serving_g if serving_g > 0 else 100.0,
                    serving_label=serving_label,
                    is_outlier=outlier,
                )
            )
            stats.usable_rows += 1

    return records, stats


def parse_open_food_facts(
    off_path: Path, limit: int | None = None
) -> tuple[list[FoodRecord], SourceParseStats]:
    """Parses an Open Food Facts subset (.csv, .tsv, or .jsonl)."""
    stats = SourceParseStats(source="openfoodfacts")
    if not off_path.exists():
        return [], stats

    def iter_rows() -> Iterable[dict[str, object]]:
        suffix = off_path.suffix.lower()
        if suffix == ".jsonl":
            with off_path.open("r", encoding="utf-8") as handle:
                for line in handle:
                    line = line.strip()
                    if line:
                        yield json.loads(line)
        else:
            delimiter = "\t" if suffix == ".tsv" else ","
            with off_path.open("r", encoding="utf-8-sig", newline="") as handle:
                for row in csv.DictReader(handle, delimiter=delimiter):
                    yield row

    records: list[FoodRecord] = []
    for index, row in enumerate(iter_rows(), start=1):
        if limit is not None and len(records) >= limit:
            break
        stats.raw_rows += 1
        name = str(
            row.get("product_name") or row.get("product_name_en") or row.get("name") or ""
        ).strip()
        if not name:
            stats.skipped_rows += 1
            continue

        barcode = clean_barcode(row.get("code") or row.get("barcode"))
        source_id = barcode or f"off-{index}"
        if barcode is None:
            stats.increment_null("barcode")

        nutriments = row.get("nutriments") if isinstance(row.get("nutriments"), dict) else row
        kcal = parse_float(
            nutriments.get("energy-kcal_100g")
            or nutriments.get("energy-kcal")
            or nutriments.get("kcal_per_100g")
        )
        if kcal is None:
            kj = parse_float(nutriments.get("energy_100g") or nutriments.get("energy-kj_100g"))
            if kj is not None:
                kcal = kj / KJ_TO_KCAL
        if kcal is None:
            stats.increment_null("kcal_per_100g")
            stats.skipped_rows += 1
            continue

        protein, p_null = _clean_macro(
            parse_float(nutriments.get("proteins_100g") or nutriments.get("protein_per_100g"))
        )
        carbs, c_null = _clean_macro(
            parse_float(
                nutriments.get("carbohydrates_100g") or nutriments.get("carbs_per_100g")
            )
        )
        fat, f_null = _clean_macro(
            parse_float(nutriments.get("fat_100g") or nutriments.get("fat_per_100g"))
        )
        if p_null:
            stats.increment_null("protein_per_100g")
        if c_null:
            stats.increment_null("carbs_per_100g")
        if f_null:
            stats.increment_null("fat_per_100g")

        serving_g = parse_float(row.get("serving_quantity")) or 100.0
        if serving_g <= 0:
            serving_g = 100.0
        serving_label = str(row.get("serving_size") or f"{round(serving_g)} g").strip()[:80]

        outlier = is_food_outlier(kcal, protein, carbs, fat)
        if outlier:
            stats.outliers_flagged += 1

        norm = normalize_name(name)
        if not norm:
            stats.skipped_rows += 1
            continue

        records.append(
            FoodRecord(
                name=name,
                normalized_name=norm,
                source="openfoodfacts",
                source_id=source_id,
                barcode=barcode,
                kcal_per_100g=max(0.0, kcal),
                protein_per_100g=protein,
                carbs_per_100g=carbs,
                fat_per_100g=fat,
                default_serving_g=serving_g,
                serving_label=serving_label,
                is_outlier=outlier,
            )
        )
        stats.usable_rows += 1

    return records, stats


def _safe_literal_list(raw: object) -> list[str]:
    if isinstance(raw, list):
        return [str(item).strip() for item in raw if str(item).strip()]
    if not isinstance(raw, str) or not raw.strip():
        return []
    try:
        parsed = ast.literal_eval(raw)
        if isinstance(parsed, list):
            return [str(item).strip() for item in parsed if str(item).strip()]
    except (ValueError, SyntaxError):
        return []
    return []


def _safe_nutrition_list(raw: object) -> list[float]:
    if isinstance(raw, list):
        return [float(x) for x in raw]
    if not isinstance(raw, str) or not raw.strip():
        return []
    try:
        parsed = ast.literal_eval(raw)
        if isinstance(parsed, list):
            return [float(x) for x in parsed]
    except (ValueError, SyntaxError, TypeError):
        return []
    return []


def _detect_allergens(ingredients: list[str]) -> list[str]:
    joined = " ".join(ingredients).lower()
    found = [
        allergen
        for allergen, keywords in ALLERGEN_KEYWORDS.items()
        if any(re.search(rf"\b{re.escape(kw)}\b", joined) for kw in keywords)
    ]
    return sorted(found)


def _load_image_manifest(manifest_path: Path | None) -> dict[str, tuple[str | None, str | None]]:
    if manifest_path is None or not manifest_path.exists():
        return {}
    mapping: dict[str, tuple[str | None, str | None]] = {}
    with manifest_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            sid = (row.get("source_id") or "").strip()
            if not sid:
                continue
            thumb = (row.get("thumb_path") or "").strip() or None
            full = (row.get("full_path") or "").strip() or None
            mapping[sid] = (thumb, full)
    return mapping


def parse_foodcom_recipes(
    recipes_path: Path,
    image_manifest_path: Path | None = None,
    limit: int | None = None,
) -> tuple[list[RecipeRecord], SourceParseStats, int]:
    """
    Parses Food.com RAW_recipes.csv.
    Food.com nutrition format: [kcal, total_fat_%DV, sugar_%DV, sodium_%DV, protein_%DV, sat_fat_%DV, carbs_%DV]
    Converted using standard 2000-kcal FDA Daily Values (fat 65g, protein 50g, carbs 300g).
    """
    stats = SourceParseStats(source="foodcom")
    if not recipes_path.exists():
        return [], stats, 0

    images = _load_image_manifest(image_manifest_path)
    chosen: dict[str, RecipeRecord] = {}
    duplicates_removed = 0

    with recipes_path.open("r", encoding="utf-8-sig", newline="") as handle:
        for index, row in enumerate(csv.DictReader(handle), start=1):
            if limit is not None and len(chosen) >= limit:
                break
            stats.raw_rows += 1

            name = (row.get("name") or "").strip()
            source_id = (row.get("id") or "").strip() or f"foodcom-{index}"
            if not name:
                stats.skipped_rows += 1
                continue

            norm = normalize_name(name)
            if not norm:
                stats.skipped_rows += 1
                continue

            nutrition = _safe_nutrition_list(row.get("nutrition"))
            if not nutrition:
                stats.increment_null("kcal_per_serving")
                stats.skipped_rows += 1
                continue

            kcal = max(0.0, nutrition[0])
            fat_g = max(0.0, (nutrition[1] / 100.0) * 65.0) if len(nutrition) > 1 else 0.0
            protein_g = max(0.0, (nutrition[4] / 100.0) * 50.0) if len(nutrition) > 4 else 0.0
            carbs_g = max(0.0, (nutrition[6] / 100.0) * 300.0) if len(nutrition) > 6 else 0.0

            minutes = parse_int(row.get("minutes"))
            if minutes is None or minutes < 0:
                stats.increment_null("minutes")
                minutes = None

            servings = parse_int(row.get("servings")) or 1
            if servings <= 0:
                servings = 1

            steps = _safe_literal_list(row.get("steps"))
            ingredients_raw = _safe_literal_list(row.get("ingredients"))
            tags = {t.lower() for t in _safe_literal_list(row.get("tags"))}

            diet_tags = sorted(tags & KNOWN_DIET_TAGS)
            meal_types = sorted(tags & KNOWN_MEAL_TAGS)
            allergens = _detect_allergens(ingredients_raw)

            thumb_path, full_path = images.get(source_id, (None, None))
            if thumb_path is None:
                stats.increment_null("thumb_path")

            ingredients = [
                RecipeIngredientRecord(sort_order=idx, name=ing_name)
                for idx, ing_name in enumerate(ingredients_raw)
            ]

            record = RecipeRecord(
                name=name.title() if name.islower() else name,
                normalized_name=norm,
                source="foodcom",
                source_id=source_id,
                minutes=minutes,
                servings=servings,
                steps=steps,
                kcal_per_serving=kcal,
                protein_per_serving=protein_g,
                carbs_per_serving=carbs_g,
                fat_per_serving=fat_g,
                diet_tags=diet_tags,
                allergens=allergens,
                meal_types=meal_types,
                thumb_path=thumb_path,
                full_path=full_path,
                ingredients=ingredients,
            )

            if norm in chosen:
                duplicates_removed += 1
                continue

            chosen[norm] = record
            stats.usable_rows += 1

    return list(chosen.values()), stats, duplicates_removed
