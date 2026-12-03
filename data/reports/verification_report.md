# FitnessTrek ETL Verification Report

- **Generated at:** `2026-12-03T09:16:57.662308+00:00`
- **Mode:** `live-load`

## Foods Summary

- **Total deduplicated foods:** 460387
- **Usable non-outlier rows:** 457311
- **Outliers flagged (e.g., kcal > 900/100g):** 3076
- **Duplicates removed (normalized_name):** 1411911

| Source        | Raw Rows | Usable Rows | Skipped | Outliers | Null Counts                                                                                      |
| ------------- | -------: | ----------: | ------: | -------: | ------------------------------------------------------------------------------------------------ |
| usda          |  2010212 |     1872298 |  137914 |    17015 | barcode=5, carbs_per_100g=14737, fat_per_100g=28219, kcal_per_100g=137913, protein_per_100g=8193 |
| ifct          |        0 |           0 |       0 |        0 | none                                                                                             |
| openfoodfacts |  4942441 |           0 | 4942441 |        0 | none                                                                                             |

## Recipes Summary

- **Total deduplicated recipes:** 229369
- **Duplicates removed:** 2267
- **Food.com:** raw=231637, usable=229369, skipped=1, nulls=(thumb_path=231636)

## Database Upsert Counts

- `foods`: 460387
- `recipes`: 229369
- `recipe_ingredients`: 2075897

## Sample Queries (`paneer`, `pasta`)

### Query: `paneer`

- MEDIUM SPICE PANEER TIKKA MASALA CHEESE CREAMY SAUCE CUMIN BASMATI RICE, MEDIUM SPICE (`usda`) — 153.0 kcal / 100g
- PALAK PANEER (`usda`) — 163.0 kcal / 100g
- SHAHI PANEER (`usda`) — 141.0 kcal / 100g
- TANDOOR CHEF, THE ORIGINAL NAN PIZZA, SPINACH & PANEER CHEESE (`usda`) — 242.0 kcal / 100g
- CREAMED SPINACH & CHEESE WITH RICE &RAJMAH DAL MADE WITH ORGANIC SPINACH, RICE & BEANS INDIAN PALAK PANEER (`usda`) — 106.0 kcal / 100g

### Query: `pasta`

- SHOPRITE, PUTTANESCA PASTA SAUCE (`usda`) — 40.0 kcal / 100g
- GOURMET PASTA SAUCE (`usda`) — 48.0 kcal / 100g
- PREMIUM QUALITY VODKA PASTA SAUCE (`usda`) — 95.0 kcal / 100g
- TOMATO BASIL PREMIUM QUALITY PASTA SAUCE (`usda`) — 59.0 kcal / 100g
- MARINARA SAUCE, PREMIUM QUALITY PASTA SAUCE (`usda`) — 92.0 kcal / 100g
