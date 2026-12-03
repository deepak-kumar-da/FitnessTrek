-- FitnessTrek Phase 7: Last-write-wins (updated_at) trigger enforcement & 7-day app_logs error views

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  -- Enforce Last-Write-Wins on explicit client updated_at writes (e.g., offline replay upserts).
  -- Returning NULL cancels the stale update silently while keeping the newer stored row.
  if new.updated_at is distinct from old.updated_at and new.updated_at < old.updated_at then
    return null;
  end if;

  if new.updated_at is null or new.updated_at is not distinct from old.updated_at then
    new.updated_at = now();
  end if;

  return new;
end;
$$;

create index if not exists idx_app_logs_level_created
  on public.app_logs (level, created_at desc)
  where deleted_at is null;

-- Top recurring errors in the last 7 days grouped by screen, message, and app version
create or replace view public.v_top_errors_7d
with (security_invoker = true) as
select
  screen,
  message,
  app_version,
  count(*)::integer as error_count,
  count(distinct user_id)::integer as affected_users,
  max(created_at) as last_seen_at
from public.app_logs
where level = 'error'
  and deleted_at is null
  and created_at >= now() - interval '7 days'
group by screen, message, app_version
order by error_count desc, last_seen_at desc;

-- Top error volume by screen and release over the last 7 days
create or replace view public.v_top_errors_by_screen_7d
with (security_invoker = true) as
select
  screen,
  app_version,
  count(*)::integer as error_count,
  max(created_at) as last_seen_at
from public.app_logs
where level = 'error'
  and deleted_at is null
  and created_at >= now() - interval '7 days'
group by screen, app_version
order by error_count desc, last_seen_at desc;

grant select on public.v_top_errors_7d to authenticated;
grant select on public.v_top_errors_by_screen_7d to authenticated;
