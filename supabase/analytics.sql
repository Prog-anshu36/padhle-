create table public.syncstudy_visits (
  id uuid primary key,
  visited_at timestamptz not null default now()
);
alter table public.syncstudy_visits enable row level security;
revoke all on public.syncstudy_visits from public, anon, authenticated;
grant insert (id) on public.syncstudy_visits to anon;
create policy "Record a SyncStudy visit" on public.syncstudy_visits for insert to anon with check (true);
create view public.syncstudy_daily_usage as
select (visited_at at time zone 'Asia/Kolkata')::date as day, count(*) as visits
from public.syncstudy_visits group by 1;
revoke all on public.syncstudy_daily_usage from public, anon, authenticated;
