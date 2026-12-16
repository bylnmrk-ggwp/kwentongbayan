-- The PC is where the videos live; the cloud is a short-lived drop box for the phone.
--
-- The worker copies every finished reel into a folder on the owner's PC (Desktop\Kwentong Bayan Videos,
-- worker/lib/pcfolder.mjs). The bucket keeps only the newest videos, so the owner can watch, download or share them on
-- the phone: the worker takes a video out a day after it is downloaded or shared (1, 3 or 7 days, picked on the Account
-- page), and keeps all the bucket's videos under a budget (CLOUD_VIDEO_BUDGET_MB on the PC, 700 MB unless set), the
-- oldest out first (worker/lib/room.mjs). "Kunin mula sa PC" on the reel page puts one back.

-- pc_file: the video's file name in the PC's folder, written once the worker has copied it there. It is how the
-- worker knows what was copied (the owner may rename or delete files there, and two reels can share a name), and where
-- "Kunin mula sa PC" finds the copy when reels/<slug>/ no longer has it.
-- uploaded_at: when the video last went into the bucket (a new reel or "Kunin mula sa PC"), so the budget takes out the
-- longest-there first, and a video just put back is the newest.
alter table public.reels
  add column pc_file     text check (pc_file is null or length(pc_file) between 5 and 255),
  add column uploaded_at timestamptz;

-- What the PC's folder holds and how much the drive has free, for the meter on the website; and the budget the PC
-- keeps the bucket's videos under. The worker writes them; signed-in users can already read worker_status.
alter table public.worker_status
  add column pc_folder    text   check (pc_folder is null or length(pc_folder) <= 500),
  add column pc_videos    int    check (pc_videos is null or pc_videos >= 0),
  add column pc_bytes     bigint check (pc_bytes is null or pc_bytes >= 0),
  add column pc_free      bigint check (pc_free is null or pc_free >= 0),
  add column cloud_budget bigint check (cloud_budget is null or cloud_budget > 0);

-- How long a downloaded or shared video stays: 1, 3 or 7 days, 1 until the owner picks. "Huwag burahin" is gone, since
-- the PC keeps every video and the budget would take it out anyway: a setting of never, or of more than 7 days, becomes
-- 7, the longest choice.
update public.studio_settings set keep_video_days = 7 where keep_video_days is null or keep_video_days > 7;
alter table public.studio_settings drop constraint if exists studio_settings_keep_video_days_check;
alter table public.studio_settings
  alter column keep_video_days set default 1,
  alter column keep_video_days set not null,
  add constraint studio_settings_keep_video_days_check check (keep_video_days between 1 and 7);

-- The bytes of video each reel has in the bucket (reel.mp4, or its pieces and their list), from the real object
-- sizes, for the worker's budget. It reads storage.objects as its owner. Only the worker, with the secret key
-- (service_role), may call it.
create function public.cloud_videos() returns table (reel text, bytes bigint)
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(o.name))[1], sum(coalesce((o.metadata ->> 'size')::bigint, 0))::bigint
  from storage.objects o
  where o.bucket_id = 'reels' and o.name ~ '/reel\.mp4(\.json|\.[0-9]{3,})?$'
  group by 1;
$$;

revoke execute on function public.cloud_videos() from public, anon, authenticated;
grant execute on function public.cloud_videos() to service_role;
