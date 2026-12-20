-- The frame a reel is posted in, picked on the Bagong reel form: 9:16 (TikTok, Reels, Shorts), 16:9 (YouTube) or 4:5
-- (an Instagram or Facebook feed post). Every reel is still made 9:16; the PC turns the finished video and its thumbnail
-- into the picked frame before it uploads them (worker/lib/media.mjs reframe). Reels from before are 9:16, the default.
-- Additive: a new column with a default, and no row changes.
alter table public.reels
  add column if not exists ratio text not null default '9:16' check (ratio in ('9:16', '16:9', '4:5'));
