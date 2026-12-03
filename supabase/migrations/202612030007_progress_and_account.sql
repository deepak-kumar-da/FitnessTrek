-- FitnessTrek Phase 6: Server-side SQL progress aggregation views/RPCs & data purge function

-- Per-day per-user aggregated view (security_invoker ensures caller RLS applies)
create or replace view public.v_daily_progress_summary
with (security_invoker = true) as
with active_dates as (
  select user_id, logged_at from public.food_logs where deleted_at is null
  union
  select user_id, logged_at from public.workout_logs where deleted_at is null
  union
  select user_id, logged_at from public.water_logs where deleted_at is null
  union
  select user_id, logged_at from public.weight_logs where deleted_at is null
),
food_agg as (
  select
    user_id,
    logged_at,
    round(coalesce(sum(kcal), 0)::numeric, 1) as eaten_kcal,
    round((coalesce(sum(carbs), 0) * 4)::numeric, 1) as carbs_kcal,
    round((coalesce(sum(protein), 0) * 4)::numeric, 1) as protein_kcal,
    round((coalesce(sum(fat), 0) * 9)::numeric, 1) as fat_kcal
  from public.food_logs
  where deleted_at is null
  group by user_id, logged_at
),
workout_agg as (
  select
    user_id,
    logged_at,
    round(coalesce(sum(burned_kcal), 0)::numeric, 1) as burned_kcal,
    coalesce(sum(coalesce(steps, 0)), 0)::integer as steps
  from public.workout_logs
  where deleted_at is null
  group by user_id, logged_at
),
water_agg as (
  select
    user_id,
    logged_at,
    coalesce(sum(amount_ml), 0)::integer as water_ml
  from public.water_logs
  where deleted_at is null
  group by user_id, logged_at
),
weight_agg as (
  select
    user_id,
    logged_at,
    round(avg(weight_kg)::numeric, 2) as avg_weight_kg
  from public.weight_logs
  where deleted_at is null
  group by user_id, logged_at
)
select
  d.user_id,
  d.logged_at,
  w.avg_weight_kg,
  coalesce(f.eaten_kcal, 0) as eaten_kcal,
  coalesce(f.carbs_kcal, 0) as carbs_kcal,
  coalesce(f.protein_kcal, 0) as protein_kcal,
  coalesce(f.fat_kcal, 0) as fat_kcal,
  coalesce(wo.burned_kcal, 0) as burned_kcal,
  coalesce(wo.steps, 0) as steps,
  coalesce(wa.water_ml, 0) as water_ml
from active_dates d
left join food_agg f on f.user_id = d.user_id and f.logged_at = d.logged_at
left join workout_agg wo on wo.user_id = d.user_id and wo.logged_at = d.logged_at
left join water_agg wa on wa.user_id = d.user_id and wa.logged_at = d.logged_at
left join weight_agg w on w.user_id = d.user_id and w.logged_at = d.logged_at;

grant select on public.v_daily_progress_summary to authenticated;

-- Aggregated time-series RPC for Daily (14d), Weekly (12w), Monthly (12m) charts
create or replace function public.get_progress_series(
  p_granularity text default 'daily',
  p_end_date date default current_date
)
returns table (
  bucket_date date,
  label text,
  avg_weight_kg numeric,
  eaten_kcal numeric,
  carbs_kcal numeric,
  protein_kcal numeric,
  fat_kcal numeric,
  burned_kcal numeric,
  steps integer,
  water_ml integer
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_start date;
  v_end date := coalesce(p_end_date, current_date);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_granularity = 'daily' then
    v_start := v_end - 13;
  elsif p_granularity = 'weekly' then
    v_start := date_trunc('week', v_end)::date - (11 * 7);
    v_end := date_trunc('week', v_end)::date;
  elsif p_granularity = 'monthly' then
    v_start := (date_trunc('month', v_end) - interval '11 months')::date;
    v_end := date_trunc('month', v_end)::date;
  else
    raise exception 'Invalid granularity: %. Expected daily, weekly, or monthly.', p_granularity;
  end if;

  return query
  with buckets as (
    select
      gs::date as b_date,
      case
        when p_granularity = 'daily' then to_char(gs, 'MM/DD')
        when p_granularity = 'weekly' then to_char(gs, 'MM/DD')
        else to_char(gs, 'Mon YY')
      end as b_label
    from generate_series(
      v_start::timestamp,
      v_end::timestamp,
      case
        when p_granularity = 'daily' then interval '1 day'
        when p_granularity = 'weekly' then interval '1 week'
        else interval '1 month'
      end
    ) as gs
  ),
  food_b as (
    select
      case
        when p_granularity = 'daily' then logged_at
        when p_granularity = 'weekly' then date_trunc('week', logged_at)::date
        else date_trunc('month', logged_at)::date
      end as b_date,
      round(coalesce(sum(kcal), 0)::numeric, 1) as eaten_kcal,
      round((coalesce(sum(carbs), 0) * 4)::numeric, 1) as carbs_kcal,
      round((coalesce(sum(protein), 0) * 4)::numeric, 1) as protein_kcal,
      round((coalesce(sum(fat), 0) * 9)::numeric, 1) as fat_kcal
    from public.food_logs
    where user_id = v_uid
      and deleted_at is null
      and logged_at >= v_start
      and logged_at <= coalesce(p_end_date, current_date)
    group by 1
  ),
  workout_b as (
    select
      case
        when p_granularity = 'daily' then logged_at
        when p_granularity = 'weekly' then date_trunc('week', logged_at)::date
        else date_trunc('month', logged_at)::date
      end as b_date,
      round(coalesce(sum(burned_kcal), 0)::numeric, 1) as burned_kcal,
      coalesce(sum(coalesce(steps, 0)), 0)::integer as steps
    from public.workout_logs
    where user_id = v_uid
      and deleted_at is null
      and logged_at >= v_start
      and logged_at <= coalesce(p_end_date, current_date)
    group by 1
  ),
  water_b as (
    select
      case
        when p_granularity = 'daily' then logged_at
        when p_granularity = 'weekly' then date_trunc('week', logged_at)::date
        else date_trunc('month', logged_at)::date
      end as b_date,
      coalesce(sum(amount_ml), 0)::integer as water_ml
    from public.water_logs
    where user_id = v_uid
      and deleted_at is null
      and logged_at >= v_start
      and logged_at <= coalesce(p_end_date, current_date)
    group by 1
  ),
  weight_b as (
    select
      case
        when p_granularity = 'daily' then logged_at
        when p_granularity = 'weekly' then date_trunc('week', logged_at)::date
        else date_trunc('month', logged_at)::date
      end as b_date,
      round(avg(weight_kg)::numeric, 2) as avg_weight_kg
    from public.weight_logs
    where user_id = v_uid
      and deleted_at is null
      and logged_at >= v_start
      and logged_at <= coalesce(p_end_date, current_date)
    group by 1
  )
  select
    b.b_date as bucket_date,
    b.b_label as label,
    w.avg_weight_kg,
    coalesce(f.eaten_kcal, 0) as eaten_kcal,
    coalesce(f.carbs_kcal, 0) as carbs_kcal,
    coalesce(f.protein_kcal, 0) as protein_kcal,
    coalesce(f.fat_kcal, 0) as fat_kcal,
    coalesce(wo.burned_kcal, 0) as burned_kcal,
    coalesce(wo.steps, 0) as steps,
    coalesce(wa.water_ml, 0) as water_ml
  from buckets b
  left join food_b f on f.b_date = b.b_date
  left join workout_b wo on wo.b_date = b.b_date
  left join water_b wa on wa.b_date = b.b_date
  left join weight_b w on w.b_date = b.b_date
  order by b.b_date asc;
end;
$$;

grant execute on function public.get_progress_series(text, date) to authenticated;

-- Aggregated overview RPC returning streaks, total active days, and latest weight in SQL
create or replace function public.get_progress_overview(
  p_end_date date default current_date
)
returns table (
  latest_weight_kg numeric,
  current_streak_days integer,
  longest_streak_days integer,
  total_logged_days integer
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_end date := coalesce(p_end_date, current_date);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  return query
  with logged_days as (
    select distinct logged_at
    from (
      select logged_at from public.food_logs where user_id = v_uid and deleted_at is null and logged_at <= v_end
      union
      select logged_at from public.workout_logs where user_id = v_uid and deleted_at is null and logged_at <= v_end
    ) s
  ),
  numbered as (
    select
      logged_at,
      logged_at - (row_number() over (order by logged_at asc))::integer as grp
    from logged_days
  ),
  islands as (
    select
      min(logged_at) as start_date,
      max(logged_at) as end_date,
      count(*)::integer as streak_len
    from numbered
    group by grp
  ),
  latest_w as (
    select weight_kg
    from public.weight_logs
    where user_id = v_uid and deleted_at is null
    order by logged_at desc, created_at desc
    limit 1
  ),
  profile_w as (
    select start_weight_kg from public.profiles where id = v_uid
  )
  select
    coalesce((select weight_kg from latest_w), (select start_weight_kg from profile_w), 70)::numeric as latest_weight_kg,
    coalesce(
      (
        select streak_len
        from islands
        where end_date in (v_end, v_end - 1)
        order by end_date desc
        limit 1
      ),
      0
    )::integer as current_streak_days,
    coalesce((select max(streak_len) from islands), 0)::integer as longest_streak_days,
    (select count(*)::integer from logged_days) as total_logged_days;
end;
$$;

grant execute on function public.get_progress_overview(date) to authenticated;

-- Purge all user-owned database rows cleanly for account deletion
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
  delete from public.app_logs where user_id = v_uid;
  delete from public.profiles where id = v_uid;
end;
$$;

grant execute on function public.delete_my_data() to authenticated;
