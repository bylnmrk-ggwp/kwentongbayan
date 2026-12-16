-- Storage cleanup. The free plan holds 1 GB in all, and a reel takes about 27 MB a minute. Once the owner has
-- downloaded or shared a reel's video, the worker on the PC deletes the video from the bucket after the days the
-- owner picked (worker/lib/cleanup.mjs), and keeps the thumbnail, the post kit, the script and the row. The PC keeps
-- its own copy (reels/<slug>/), so "Ibalik ang video" can upload it again.

alter table public.reels
  add column downloaded_at        timestamptz,    -- the last time the owner downloaded or shared the video
  add column video_removed_at     timestamptz,    -- when the worker deleted the video from the bucket
  add column restore_requested_at timestamptz,    -- "Ibalik ang video": the PC uploads it again, then clears this
  add column restore_error        text check (restore_error is null or length(restore_error) <= 500);

-- What the hourly cleanup looks for.
create index reels_downloaded_idx on public.reels (owner, downloaded_at)
  where downloaded_at is not null and video_removed_at is null;

-- The owner's settings, one row per owner (none yet: the defaults). keep_video_days: how many days after a download
-- the video leaves the bucket; null is "huwag burahin" (never).
create table public.studio_settings (
  owner            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  keep_video_days  int default 7 check (keep_video_days is null or keep_video_days between 1 and 365),
  updated_at       timestamptz not null default now()
);

create trigger studio_settings_touch before update on public.studio_settings
for each row execute function public.touch_updated_at();

alter table public.studio_settings enable row level security;

create policy "owners read their settings" on public.studio_settings
  for select to authenticated using (owner = (select auth.uid()));
create policy "owners add their settings" on public.studio_settings
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners change their settings" on public.studio_settings
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

revoke all on public.studio_settings from anon;
revoke delete on public.studio_settings from authenticated;

-- How many bytes the reels bucket holds, from the real object sizes, for the storage meter. It reads storage.objects
-- as its owner, so it also counts files the website can't see (a reel's files left behind after its row went), which
-- the plan counts too. Only a signed-in user may call it (sign-ups are off: that is the owner); anyone else gets null.
create function public.storage_used() returns bigint
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null
              else coalesce(sum(coalesce((o.metadata ->> 'size')::bigint, 0)), 0)::bigint end
  from storage.objects o
  where o.bucket_id = 'reels';
$$;

revoke execute on function public.storage_used() from public, anon;
grant execute on function public.storage_used() to authenticated;
