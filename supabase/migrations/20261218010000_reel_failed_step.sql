-- The step a video stopped on when it failed, for the reel page's steps (web/lib/reel.ts failedStep): the worker clears
-- step with the failure (and the database step_times with it), so it keeps the step here. The worker clears it whenever
-- it takes the reel again, puts it back in line or finishes it, and the website when the owner tries again. Reels from
-- before have none (null), and their page reads the step from the error, as before.
alter table public.reels
  add column failed_step text check (failed_step in ('voice', 'animation', 'frames', 'post', 'upload'));
