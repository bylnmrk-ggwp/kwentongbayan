-- The story's kind (Uri), picked on the website's form: the PC writes the script and paces the voice from it.
-- Reels made before this have none (null) and are made exactly as they were.
alter table public.reels add column uri text check (uri in ('araw-araw', 'misteryo', 'nakakatakot', 'paliwanag'));
