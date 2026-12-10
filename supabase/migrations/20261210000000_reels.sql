-- Kwentong Bayan online studio: reels queued on the website and made by the worker on the owner's PC.

create table public.reels (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  topic       text not null check (length(btrim(topic)) between 1 and 300),
  engine      text not null default 'stick-figure' check (engine in ('stick-figure', 'zach-d-films')),
  voice       text not null default '',
  notes       text not null default '',
  status      text not null default 'queued'
              check (status in ('queued', 'scripting', 'script_ready', 'revise', 'approved', 'rendering', 'done', 'failed')),
  hooks       jsonb,          -- 3 hook options, best first
  hook_index  int,
  script      jsonb,          -- the sentences, script[0] is the hook
  feedback    text,           -- the owner's notes when sending a script back
  slug        text,           -- reels/<slug> on the PC
  post        jsonb,          -- {titles: [3], caption, hashtags: [3-5], thumbnail_text}
  duration    real,
  error       text
);

create index reels_status_created_idx on public.reels (status, created_at);
create index reels_owner_idx on public.reels (owner);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger reels_touch before update on public.reels
for each row execute function public.touch_updated_at();

alter table public.reels enable row level security;

create policy "owners read their reels" on public.reels
  for select to authenticated using (owner = (select auth.uid()));
create policy "owners add reels" on public.reels
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners change their reels" on public.reels
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "owners delete their reels" on public.reels
  for delete to authenticated using (owner = (select auth.uid()));

-- The worker's heartbeat, so the website can say whether the PC is on.
create table public.worker_status (
  id       int primary key default 1 check (id = 1),
  seen_at  timestamptz not null default 'epoch'
);
insert into public.worker_status (id) values (1);

alter table public.worker_status enable row level security;
create policy "signed-in users see the PC status" on public.worker_status
  for select to authenticated using (true);

-- Finished files: <reel id>/reel.mp4, <reel id>/thumbnail.jpg, <reel id>/post.md. Only the worker uploads.
insert into storage.buckets (id, name, public, file_size_limit)
values ('reels', 'reels', false, 52428800);

create policy "owners read their reel files" on storage.objects
  for select to authenticated using (
    bucket_id = 'reels' and exists (
      select 1 from public.reels r
      where r.id::text = (storage.foldername(name))[1] and r.owner = (select auth.uid())));

create policy "owners delete their reel files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'reels' and exists (
      select 1 from public.reels r
      where r.id::text = (storage.foldername(name))[1] and r.owner = (select auth.uid())));
