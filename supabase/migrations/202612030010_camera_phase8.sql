-- FitnessTrek Phase 8: Camera scan logs, scan training consent, barcode index, and private scans storage

alter table public.profiles
  add column if not exists scan_training_consent boolean not null default false;

create index if not exists idx_foods_barcode
  on public.foods (barcode)
  where barcode is not null;

create table if not exists public.scan_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  image_path text not null,
  predicted_label text,
  confirmed_label text not null,
  confidence numeric(5, 4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger set_scan_logs_updated_at
  before update on public.scan_logs
  for each row execute function public.set_updated_at();

create index if not exists idx_scan_logs_user_created
  on public.scan_logs (user_id, created_at desc)
  where deleted_at is null;

alter table public.scan_logs enable row level security;

create policy "scan_logs_select_own"
  on public.scan_logs for select to authenticated
  using (auth.uid() = user_id);

create policy "scan_logs_insert_own"
  on public.scan_logs for insert to authenticated
  with check (auth.uid() = user_id);

create policy "scan_logs_update_own"
  on public.scan_logs for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "scan_logs_delete_own"
  on public.scan_logs for delete to authenticated
  using (auth.uid() = user_id);

-- Private Supabase Storage bucket for consented food scan images (<user_id>/<uuid>.jpg)
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public)
    values ('scans', 'scans', false)
    on conflict (id) do nothing;
  end if;

  if to_regclass('storage.objects') is not null then
    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage'
        and tablename = 'objects'
        and policyname = 'scans_user_read'
    ) then
      create policy "scans_user_read"
        on storage.objects for select to authenticated
        using (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage'
        and tablename = 'objects'
        and policyname = 'scans_user_insert'
    ) then
      create policy "scans_user_insert"
        on storage.objects for insert to authenticated
        with check (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage'
        and tablename = 'objects'
        and policyname = 'scans_user_delete'
    ) then
      create policy "scans_user_delete"
        on storage.objects for delete to authenticated
        using (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
    end if;
  end if;
end $$;

-- Keep delete_my_data() aligned with user-owned tables including scan_logs
create or replace function public.delete_my_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  delete from public.food_logs where user_id = v_uid;
  delete from public.water_logs where user_id = v_uid;
  delete from public.weight_logs where user_id = v_uid;
  delete from public.workout_logs where user_id = v_uid;
  delete from public.custom_workouts where user_id = v_uid;
  delete from public.favorites where user_id = v_uid;
  delete from public.scan_logs where user_id = v_uid;
  delete from public.app_logs where user_id = v_uid;
  delete from public.profiles where id = v_uid;
end;
$$;

grant execute on function public.delete_my_data() to authenticated;
