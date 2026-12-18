-- A fifth kind of story (Uri): Drama, a sad story told by "ako", read with slow drama pauses over the channel's own
-- music (the owner asked on 2026-12-19 for the voice-over and music of a story reel they sent). The check only widens:
-- every value it allowed before is still allowed, and no row changes.
alter table public.reels drop constraint if exists reels_uri_check;
alter table public.reels add constraint reels_uri_check
  check (uri in ('araw-araw', 'misteryo', 'nakakatakot', 'paliwanag', 'drama'));
