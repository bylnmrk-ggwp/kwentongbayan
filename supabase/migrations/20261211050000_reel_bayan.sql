-- The "bayan" style: a 3D Filipino barangay acted by 2D cartoon people (.claude/skills/bayan).
alter table public.reels drop constraint reels_engine_check;
alter table public.reels add constraint reels_engine_check check (engine in ('auto', 'stick-figure', 'zach-d-films', 'bayan'));
