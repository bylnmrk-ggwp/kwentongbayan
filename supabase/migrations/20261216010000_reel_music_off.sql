-- Every new reel is made with no background music, only the voice and its sound effects: the owner chose that for all
-- reels, and the website no longer asks. The website sends music = false itself (web/lib/reel.ts newReel); this
-- default does the same for any insert that leaves it out. Reels made before keep what they had.
alter table public.reels alter column music set default false;
