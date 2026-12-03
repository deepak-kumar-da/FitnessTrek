-- FitnessTrek Phase 2: Idempotent upserts for recipe_ingredients & catalog search indexes

alter table public.recipe_ingredients
  add constraint recipe_ingredients_recipe_sort_unique unique (recipe_id, sort_order);

create index if not exists idx_foods_normalized_name on public.foods (normalized_name);
create index if not exists idx_foods_barcode on public.foods (barcode) where barcode is not null;
create index if not exists idx_recipes_normalized_name on public.recipes (normalized_name);
