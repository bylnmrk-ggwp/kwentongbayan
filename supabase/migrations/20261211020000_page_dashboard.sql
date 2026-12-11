-- The page dashboard (docs/superpowers/specs/2026-12-11-page-dashboard-design.md).

-- The nightly report's niche suggestion: {keep: {niche, why}, try: {niche, why}, avoid: {niche, why} | null,
-- followers}. Reports written before this have none and show their one-line niche instead.
alter table public.reports add column plan jsonb;

-- The Facebook page's numbers, read by the worker on the PC every hour while it is on (and with each nightly report).
-- The website reads them for the dashboard; the Page token itself never leaves the PC.
create table public.page_stats (
  id          bigint generated always as identity primary key,
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  taken_at    timestamptz not null default now(),
  followers   int,                     -- the page's followers
  plays       bigint,                  -- all its reels' plays together
  reels       jsonb                    -- [{id, posted, title, seconds, link, plays, avg_ms, followers, reactions,
                                       --   comments, shares, retention}]; dropped after 2 days to keep the table small
);
create index page_stats_owner_taken_idx on public.page_stats (owner, taken_at desc);

alter table public.page_stats enable row level security;
create policy "owners read their page stats" on public.page_stats
  for select to authenticated using (owner = (select auth.uid()));
-- Only the worker (secret key) writes them.
revoke insert, update, delete on public.page_stats from anon, authenticated;
