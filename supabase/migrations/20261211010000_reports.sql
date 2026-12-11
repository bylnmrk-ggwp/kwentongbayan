-- The nightly report on the owner's Facebook page: which reels and stories bring views and followers, the niche to
-- focus on, and three stories to make next. The worker on the PC writes one for each day (Manila time) after 9 PM,
-- from the page's numbers (Meta Graph API); the website pops it up until the owner closes it.
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  for_date    date not null,           -- the Manila day the report covers
  followers   int,                     -- the page's followers when it was written
  niche       text,                    -- one line: the niche to focus on
  body        text,                    -- the report itself, plain text
  suggestions jsonb,                   -- [{topic, why, length, kind}] x 3: stories to make next
  data        jsonb,                   -- the numbers it was written from
  error       text,                    -- why the page couldn't be read, instead of a report
  seen_at     timestamptz,             -- when the owner closed the pop-up
  unique (owner, for_date),
  check ((error is null) = (body is not null))
);

alter table public.reports enable row level security;
create policy "owners read their reports" on public.reports
  for select to authenticated using (owner = (select auth.uid()));
create policy "owners close their reports" on public.reports
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
-- The website may only mark a report seen; the worker (secret key) writes everything else.
revoke insert, update, delete on public.reports from anon, authenticated;
grant update (seen_at) on public.reports to authenticated;
