-- How long a reel runs, picked on the website: 'short' (30 to 45 s, the length every reel had before), '60s', '90s'
-- or 'long' (2 to 3 minutes). The worker sizes the script, the voice take and the video to it.
alter table public.reels
  add column length text not null default 'short' check (length in ('short', '60s', '90s', 'long'));

-- A story told in episodes ("May episodes"). series is the first episode's id, shared by every episode of the story,
-- and episode is the number; a single story ("Isang kwento") has neither. There is no foreign key on purpose: deleting
-- one episode must not delete or cut off the others, which still find each other by series.
alter table public.reels add column series uuid, add column episode int;
alter table public.reels add constraint reels_episode_check
  check ((series is null) = (episode is null) and (episode is null or episode between 1 and 99));
-- Each episode number exists once per story, so a double tap on "next episode" makes one reel, not two.
create unique index reels_series_episode_idx on public.reels (series, episode) where series is not null;
