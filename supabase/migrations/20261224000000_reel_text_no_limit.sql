-- The texts of a reel have no longest any more (the owner's request, 2026-12-24): the topic was held to 300 characters,
-- the title to 120 and a Drama's song to 150. A topic or a title still can't be blank. Notes, the voice, the script and
-- the feedback never had a limit here. No row changes, and every row there passes the wider checks.
alter table public.reels drop constraint if exists reels_topic_check;
alter table public.reels add constraint reels_topic_check check (length(btrim(topic)) >= 1);
alter table public.reels drop constraint if exists reels_title_check;
alter table public.reels add constraint reels_title_check check (title is null or length(btrim(title)) >= 1);
alter table public.reels drop constraint if exists reels_kanta_check;
