-- FitnessTrek Phase 6 Bugfix: Fix PL/pgSQL 42702 ambiguous column references in Progress RPCs
-- Recreates get_progress_series and get_progress_overview with #variable_conflict use_column,
-- distinct internal CTE column aliases, and explicit table-alias qualification on every column.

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
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_start date;
  v_end date := coalesce(p_end_date, current_date);
  v_raw_end date := coalesce(p_end_date, current_date);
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
      gs.bucket_ts::date as b_date,
      case
        when p_granularity = 'daily' then to_char(gs.bucket_ts, 'MM/DD')
        when p_granularity = 'weekly' then to_char(gs.bucket_ts, 'MM/DD')
        else to_char(gs.bucket_ts, 'Mon YY')
      end as b_label
    from generate_series(
      v_start::timestamp,
      v_end::timestamp,
      case
        when p_granularity = 'daily' then interval '1 day'
        when p_granularity = 'weekly' then interval '1 week'
        else interval '1 month'
      end
    ) as gs(bucket_ts)
  ),
  food_b as (
    select
      case
        when p_granularity = 'daily' then fl.logged_at
        when p_granularity = 'weekly' then date_trunc('week', fl.logged_at)::date
        else date_trunc('month', fl.logged_at)::date
      end as f_b_date,
      round(coalesce(sum(fl.kcal), 0)::numeric, 1) as f_eaten_kcal,
      round((coalesce(sum(fl.carbs), 0) * 4)::numeric, 1) as f_carbs_kcal,
      round((coalesce(sum(fl.protein), 0) * 4)::numeric, 1) as f_protein_kcal,
      round((coalesce(sum(fl.fat), 0) * 9)::numeric, 1) as f_fat_kcal
    from public.food_logs fl
    where fl.user_id = v_uid
      and fl.deleted_at is null
      and fl.logged_at >= v_start
      and fl.logged_at <= v_raw_end
    group by 1
  ),
  workout_b as (
    select
      case
        when p_granularity = 'daily' then wl.logged_at
        when p_granularity = 'weekly' then date_trunc('week', wl.logged_at)::date
        else date_trunc('month', wl.logged_at)::date
      end as wo_b_date,
      round(coalesce(sum(wl.burned_kcal), 0)::numeric, 1) as wo_burned_kcal,
      coalesce(sum(coalesce(wl.steps, 0)), 0)::integer as wo_steps
    from public.workout_logs wl
    where wl.user_id = v_uid
      and wl.deleted_at is null
      and wl.logged_at >= v_start
      and wl.logged_at <= v_raw_end
    group by 1
  ),
  water_b as (
    select
      case
        when p_granularity = 'daily' then wal.logged_at
        when p_granularity = 'weekly' then date_trunc('week', wal.logged_at)::date
        else date_trunc('month', wal.logged_at)::date
      end as wa_b_date,
      coalesce(sum(wal.amount_ml), 0)::integer as wa_water_ml
    from public.water_logs wal
    where wal.user_id = v_uid
      and wal.deleted_at is null
      and wal.logged_at >= v_start
      and wal.logged_at <= v_raw_end
    group by 1
  ),
  weight_b as (
    select
      case
        when p_granularity = 'daily' then wtl.logged_at
        when p_granularity = 'weekly' then date_trunc('week', wtl.logged_at)::date
        else date_trunc('month', wtl.logged_at)::date
      end as w_b_date,
      round(avg(wtl.weight_kg)::numeric, 2) as w_avg_weight_kg
    from public.weight_logs wtl
    where wtl.user_id = v_uid
      and wtl.deleted_at is null
      and wtl.logged_at >= v_start
      and wtl.logged_at <= v_raw_end
    group by 1
  )
  select
    b.b_date as bucket_date,
    b.b_label as label,
    w.w_avg_weight_kg as avg_weight_kg,
    coalesce(f.f_eaten_kcal, 0) as eaten_kcal,
    coalesce(f.f_carbs_kcal, 0) as carbs_kcal,
    coalesce(f.f_protein_kcal, 0) as protein_kcal,
    coalesce(f.f_fat_kcal, 0) as fat_kcal,
    coalesce(wo.wo_burned_kcal, 0) as burned_kcal,
    coalesce(wo.wo_steps, 0) as steps,
    coalesce(wa.wa_water_ml, 0) as water_ml
  from buckets b
  left join food_b f on f.f_b_date = b.b_date
  left join workout_b wo on wo.wo_b_date = b.b_date
  left join water_b wa on wa.wa_b_date = b.b_date
  left join weight_b w on w.w_b_date = b.b_date
  order by b.b_date asc;
end;
$$;

grant execute on function public.get_progress_series(text, date) to authenticated;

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
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_end date := coalesce(p_end_date, current_date);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  return query
  with logged_days as (
    select distinct s.s_logged_at as ld_logged_at
    from (
      select fl.logged_at as s_logged_at
      from public.food_logs fl
      where fl.user_id = v_uid
        and fl.deleted_at is null
        and fl.logged_at <= v_end
      union
      select wl.logged_at as s_logged_at
      from public.workout_logs wl
      where wl.user_id = v_uid
        and wl.deleted_at is null
        and wl.logged_at <= v_end
    ) s
  ),
  numbered as (
    select
      ld.ld_logged_at as n_logged_at,
      ld.ld_logged_at - (row_number() over (order by ld.ld_logged_at asc))::integer as n_grp
    from logged_days ld
  ),
  islands as (
    select
      min(n.n_logged_at) as isl_start_date,
      max(n.n_logged_at) as isl_end_date,
      count(*)::integer as isl_streak_len
    from numbered n
    group by n.n_grp
  ),
  latest_w as (
    select wlog.weight_kg as lw_weight_kg
    from public.weight_logs wlog
    where wlog.user_id = v_uid
      and wlog.deleted_at is null
    order by wlog.logged_at desc, wlog.created_at desc
    limit 1
  ),
  profile_w as (
    select p.start_weight_kg as pw_start_weight_kg
    from public.profiles p
    where p.id = v_uid
  )
  select
    coalesce(
      (select lw.lw_weight_kg from latest_w lw),
      (select pw.pw_start_weight_kg from profile_w pw),
      70
    )::numeric as latest_weight_kg,
    coalesce(
      (
        select isl.isl_streak_len
        from islands isl
        where isl.isl_end_date in (v_end, v_end - 1)
        order by isl.isl_end_date desc
        limit 1
      ),
      0
    )::integer as current_streak_days,
    coalesce((select max(isl2.isl_streak_len) from islands isl2), 0)::integer as longest_streak_days,
    (select count(*)::integer from logged_days ld2) as total_logged_days;
end;
$$;

grant execute on function public.get_progress_overview(date) to authenticated;
