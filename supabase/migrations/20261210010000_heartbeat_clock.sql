-- The worker's heartbeat is stamped by the database, not the PC: the website compares it with its own clock, and a PC
-- clock that runs ahead or behind would show the PC as offline (or as never having run) while it works.
create or replace function public.stamp_seen_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.seen_at := now();
  return new;
end;
$$;

create trigger stamp_seen_at before update on public.worker_status
  for each row execute function public.stamp_seen_at();
