-- "Ikaw na ang bahala": the owner types only a prompt and leaves the story and the style to Claude. Such a reel's
-- engine is 'auto' until the worker writes its script, which names the style Claude picked; a reel can't reach the
-- video step while it is still 'auto'. title is the story Claude chose when the owner's prompt named none.
alter table public.reels drop constraint reels_engine_check;
alter table public.reels add constraint reels_engine_check check (engine in ('auto', 'stick-figure', 'zach-d-films'));
alter table public.reels add constraint reels_auto_until_script check (engine <> 'auto' or status in ('queued', 'scripting', 'failed'));
alter table public.reels add column title text check (title is null or length(btrim(title)) between 1 and 120);
