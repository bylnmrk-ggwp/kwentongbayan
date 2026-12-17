-- The Code page picks up by itself after the PC stops (a restart, a power cut) or loses the internet: a message that
-- was being worked on goes back in line when the worker starts again, and carries on Claude's session in the same copy
-- (worker/lib/code.mjs). Each time the PC takes a message counts, so one that keeps stopping the PC is not taken
-- forever: after 3, it fails instead.
alter table public.code_runs add column attempts int not null default 0 check (attempts >= 0);
