-- The "pinta" style: painted pictures that move (.claude/skills/pinta). Every style allowed before stays allowed.
alter table public.reels drop constraint reels_engine_check;
alter table public.reels add constraint reels_engine_check check (engine in ('auto', 'stick-figure', 'zach-d-films', 'bayan', 'pinta'));
