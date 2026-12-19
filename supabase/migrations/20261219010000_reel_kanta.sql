-- The song the owner picks for a Drama (the Kanta field): the post kit names it for them to add in the Facebook or TikTok
-- app, and it is never put in the video. Additive: a new nullable column, and no row changes.
alter table public.reels add column if not exists kanta text check (kanta is null or char_length(kanta) <= 150);
