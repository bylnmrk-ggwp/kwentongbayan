-- Code: the owner types a change on the studio's Code page (from the phone), with screenshots if they like, and Claude
-- Code on the PC makes it in its own copy of the repo (worker/lib/code.mjs). The PC runs the tests and the build,
-- applies a new migration, pushes to main (Vercel deploys the website from it), and then brings its own folder up to
-- date. Each message is one run; a reply carries on the same conversation (thread) and Claude's same session.
create table public.code_runs (
  id                 uuid primary key default gen_random_uuid(),
  owner              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at         timestamptz not null default now(),
  thread             uuid not null,          -- the conversation: its first message's id
  prompt             text not null check (length(prompt) between 1 and 20000),
  images             text[] not null default '{}' check (cardinality(images) <= 4),  -- code/<owner>/<uuid>.jpg in the reels bucket
  status             text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'stopped')),
  activity           text,                   -- what Claude is doing right now, one line (the page's spinner)
  reply              text,                   -- Claude's answer at the end
  session_id         text,                   -- Claude Code's session, for a reply to carry on
  commit_sha         text,                   -- what went to main; null: nothing to push
  error              text,
  stop_requested_at  timestamptz,            -- "Ihinto": the PC stops Claude
  started_at         timestamptz,
  finished_at        timestamptz,
  live_at            timestamptz             -- when the PC's own folder took the change (skills and worker run from it)
);
create index code_runs_thread on public.code_runs (owner, thread, created_at);
create index code_runs_queue on public.code_runs (owner, status, created_at);

-- What Claude does as it works, one row a step: its words, each tool it uses, and the PC's own notes (the checks,
-- the push). The page shows them as they come.
create table public.code_events (
  id    bigint generated always as identity primary key,
  run   uuid not null references public.code_runs (id) on delete cascade,
  at    timestamptz not null default now(),
  kind  text not null check (kind in ('text', 'tool', 'note', 'error')),
  body  text not null check (length(body) <= 4000)
);
create index code_events_run on public.code_events (run, id);

alter table public.code_runs enable row level security;
create policy "owners read their code runs" on public.code_runs
  for select to authenticated using (owner = (select auth.uid()));
create policy "owners send code runs" on public.code_runs
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners stop their code runs" on public.code_runs
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
-- The website may send a message (its id, thread, words and pictures) and ask for a stop; the worker (secret key)
-- writes everything else.
revoke all on public.code_runs from anon;
revoke insert, update, delete on public.code_runs from authenticated;
grant insert (id, thread, prompt, images) on public.code_runs to authenticated;
grant update (stop_requested_at) on public.code_runs to authenticated;

alter table public.code_events enable row level security;
create policy "owners read their code steps" on public.code_events
  for select to authenticated using (
    exists (select 1 from public.code_runs r where r.id = run and r.owner = (select auth.uid())));
revoke all on public.code_events from anon;
revoke insert, update, delete on public.code_events from authenticated;

-- The screenshots: code/<owner>/<uuid>.jpg in the private reels bucket. The website uploads them as the owner (and takes
-- them back out when the message itself cannot be saved); the worker reads them with the secret key.
create policy "owners add code images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'reels' and (storage.foldername(name))[1] = 'code' and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy "owners read code images" on storage.objects
  for select to authenticated using (
    bucket_id = 'reels' and (storage.foldername(name))[1] = 'code' and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy "owners delete code images" on storage.objects
  for delete to authenticated using (
    bucket_id = 'reels' and (storage.foldername(name))[1] = 'code' and (storage.foldername(name))[2] = (select auth.uid())::text);
