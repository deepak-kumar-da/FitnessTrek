-- FitnessTrek Phase 9: Allow public read-only SELECT on catalog recipes and recipe_ingredients
-- so SEO recipe pages (/recipes, /recipes/[id]) can render server-side metadata with the anon key
-- (website never uses SUPABASE_SERVICE_ROLE_KEY; user-owned tables remain strictly authenticated-only).

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'recipes'
      and policyname = 'recipes_select_anon'
  ) then
    create policy "recipes_select_anon"
      on public.recipes for select to anon
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'recipe_ingredients'
      and policyname = 'recipe_ingredients_select_anon'
  ) then
    create policy "recipe_ingredients_select_anon"
      on public.recipe_ingredients for select to anon
      using (true);
  end if;
end $$;
