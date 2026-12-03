# FitnessTrek Food & Recipe Data Pipeline

This directory contains the Python ETL pipeline that normalizes and idempotently loads food composition and recipe datasets into Supabase (`foods`, `recipes`, and `recipe_ingredients`).

> **Important:** Raw datasets (`data/raw/`) are gitignored and must **never** be committed to the repository.

## Datasets, Download Links & Licenses

1. **USDA FoodData Central (Foundation / SR Legacy / Branded CSVs)**
   - **Download:** https://fdc.nal.usda.gov/download-datasets.html
   - **Expected files in `data/raw/usda/`:** `food.csv`, `food_nutrient.csv`, `nutrient.csv` (optional), `food_portion.csv` (optional)
   - **License:** CC0 1.0 Universal (Public Domain) — U.S. Department of Agriculture, Agricultural Research Service.

2. **IFCT (Indian Food Composition Tables)**
   - **Download / Source:** National Institute of Nutrition (ICMR-NIN), India — https://www.nin.res.in/downloads/IFCT%202017%20Book.pdf (provide your structured CSV in `data/raw/ifct/ifct.csv`).
   - **Expected columns:** Any standard IFCT column names for food name (`name` / `food_name` / `description`), code (`code` / `source_id`), energy (`kcal` / `enerc_kcal` / `energy_kcal`, or `enerc_kj` which is auto-converted), protein (`protein` / `protcnt`), carbs (`carbs` / `choavldf`), and fat (`fat` / `fatce`).
   - **License:** Copyright ICMR–National Institute of Nutrition; educational/research attribution required. Verify redistribution terms before commercial use.

3. **Open Food Facts (Subset)**
   - **Download:** https://world.openfoodfacts.org/data (CSV/TSV/JSONL export, e.g., `en.openfoodfacts.org.products.csv.gz` filtered to rows with `code`, `product_name`, and per-100 g nutrients).
   - **Expected file:** `data/raw/openfoodfacts/products.csv` (or `.tsv` / `.jsonl`)
   - **License:** Open Database License (ODbL) v1.0; individual contents under Database Contents License (DbCL) v1.0. Attribution required.

4. **Food.com Recipes Dataset**
   - **Download:** https://www.kaggle.com/datasets/shuyangli94/food-com-recipes-and-user-interactions (`RAW_recipes.csv`)
   - **Expected file:** `data/raw/foodcom/RAW_recipes.csv`
   - **Optional user-provided image manifest:** `data/raw/foodcom/images.csv` (`source_id,thumb_path,full_path`). When omitted, `thumb_path` and `full_path` are stored as `null` so the app shows placeholders.
   - **License:** Non-commercial / research use (check Kaggle dataset page before any commercial deployment).

## Setup & Usage

1. Create and activate a Python virtual environment, then install dependencies:

   ```bash
   python -m venv data/.venv
   # Windows PowerShell: data/.venv/Scripts/Activate.ps1
   # macOS/Linux: source data/.venv/bin/activate
   pip install -r data/requirements.txt
   ```

2. Copy `data/.env.example` to `data/.env` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

3. Place the downloaded raw datasets under `data/raw/` matching the structure above.

4. Run a dry-run first (normalizes, deduplicates, flags outliers, and writes `data/reports/verification_report.md` without touching the database):

   ```bash
   python data/load_all.py --raw-dir data/raw --dry-run
   ```

5. Load into Supabase (safe to re-run; upserts in batches with no duplicates):

   ```bash
   python data/load_all.py --raw-dir data/raw
   ```

6. Run ETL unit tests:

   ```bash
   pytest data/tests
   ```
