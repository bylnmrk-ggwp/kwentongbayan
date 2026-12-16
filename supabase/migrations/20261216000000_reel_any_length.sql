-- The minutes the owner types have no longest any more: 30 s or more in half minutes, kept in seconds like the list's
-- '60s' and '90s'. A video too big for Supabase's 50 MB upload now goes up in pieces that the reel page joins again
-- (worker/lib/pieces.mjs, web/lib/pieces.ts), so the 5-minute limit of 20261214000000_reel_typed_minutes.sql is gone.
-- At most 6 digits (999990 s, about 277 hours) only so the cast to int can never overflow; the CASE checks the number
-- only once the text is one.
alter table public.reels drop constraint reels_length_check;
alter table public.reels add constraint reels_length_check check (
  case when length ~ '^[0-9]{2,6}s$' then rtrim(length, 's')::int >= 30 and rtrim(length, 's')::int % 30 = 0
       else length in ('short', 'long') end
);
