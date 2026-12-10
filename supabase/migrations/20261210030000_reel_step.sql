-- Live progress while the PC makes a video: the worker saves the step it has reached, and the database stamps when
-- each step started (the website compares those times with its own clock, so a PC clock that runs ahead or behind
-- must not set them). step is null whenever no video is being made.
alter table public.reels
  add column step text check (step in ('voice', 'animation', 'frames', 'post', 'upload')),
  add column step_times jsonb;     -- {"voice": "<when it started>", "animation": ...}, written only by the trigger

create function public.stamp_step_times() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.step := null;
    new.step_times := null;
  elsif new.step is distinct from old.step then
    new.step_times := case when new.step is null then null
                           else coalesce(old.step_times, '{}'::jsonb) || jsonb_build_object(new.step, now()) end;
  else
    new.step_times := old.step_times;
  end if;
  return new;
end;
$$;

create trigger reels_stamp_step before insert or update on public.reels
  for each row execute function public.stamp_step_times();
