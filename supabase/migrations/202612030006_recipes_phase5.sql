-- FitnessTrek Phase 5: Recipe search/filter indexes, favorites index, and Storage bucket

create index if not exists idx_recipes_normalized_name_trgm
  on public.recipes using gin (normalized_name gin_trgm_ops);

create index if not exists idx_recipes_name_trgm
  on public.recipes using gin (name gin_trgm_ops);

create index if not exists idx_recipes_diet_tags_gin
  on public.recipes using gin (diet_tags);

create index if not exists idx_recipes_meal_types_gin
  on public.recipes using gin (meal_types);

create index if not exists idx_recipes_protein_desc
  on public.recipes (protein_per_serving desc, kcal_per_serving asc);

create index if not exists idx_recipes_created_desc
  on public.recipes (created_at desc, id);

create index if not exists idx_recipes_kcal
  on public.recipes (kcal_per_serving);

create index if not exists idx_favorites_user_active
  on public.favorites (user_id, created_at desc)
  where deleted_at is null;

-- Ensure Supabase Storage bucket for resized recipe images (paths stored in recipes.thumb_path / full_path)
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public)
    values ('recipe-images', 'recipe-images', true)
    on conflict (id) do nothing;
  end if;

  if to_regclass('storage.objects') is not null then
    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage'
        and tablename = 'objects'
        and policyname = 'recipe_images_public_read'
    ) then
      create policy "recipe_images_public_read"
        on storage.objects for select to authenticated, anon
        using (bucket_id = 'recipe-images');
    end if;
  end if;
end $$;
