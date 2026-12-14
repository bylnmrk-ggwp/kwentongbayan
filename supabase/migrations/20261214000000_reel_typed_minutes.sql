-- The owner can type how many minutes a reel runs instead of picking one from the list: 30 s to 5 minutes in half
-- minutes, kept in seconds like the list's '60s' and '90s' (which are 1 and 1.5 minutes). A longer video won't fit
-- Supabase's 50 MB upload at a bitrate that still looks sharp. The CASE checks the number only once the text is one.
alter table public.reels drop constraint reels_length_check;
alter table public.reels add constraint reels_length_check check (
  case when length ~ '^[0-9]{2,3}s$' then rtrim(length, 's')::int between 30 and 300 and rtrim(length, 's')::int % 30 = 0
       else length in ('short', 'long') end
);
