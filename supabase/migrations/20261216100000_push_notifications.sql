-- Phone notifications (Web Push): the PC tells the owner's phone when a script is ready, a video is done or a reel
-- failed, even with the studio closed. Each phone (browser) that turned them on keeps one subscription here; the
-- worker on the PC sends to every one of the owner's (worker/lib/notify.mjs) and drops the ones the phone has turned
-- off (the push service answers 404 or 410).

create table public.push_subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  owner              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at         timestamptz not null default now(),
  endpoint           text not null check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh             text not null check (length(p256dh) between 1 and 200),
  auth               text not null check (length(auth) between 1 and 100),
  test_requested_at  timestamptz,            -- "Subukan ang abiso": the PC sends this phone a test, then clears it
  unique (owner, endpoint)
);

alter table public.push_subscriptions enable row level security;

create policy "owners read their push subscriptions" on public.push_subscriptions
  for select to authenticated using (owner = (select auth.uid()));
create policy "owners add push subscriptions" on public.push_subscriptions
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners ask for a test push" on public.push_subscriptions
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "owners delete their push subscriptions" on public.push_subscriptions
  for delete to authenticated using (owner = (select auth.uid()));

-- The website may add, read and delete its own phones, and only ask for a test; the worker (secret key) sends.
revoke all on public.push_subscriptions from anon;
revoke update on public.push_subscriptions from authenticated;
grant update (test_requested_at) on public.push_subscriptions to authenticated;

-- The VAPID public key the PC signs its pushes with, published by the worker when it starts (null: none set in
-- worker/.env, so no pushes). The website subscribes the phone with this key, so the two can never disagree; the
-- private key never leaves the PC. Signed-in users can already read worker_status.
alter table public.worker_status add column push_key text check (push_key is null or push_key ~ '^[A-Za-z0-9_-]{80,100}$');
