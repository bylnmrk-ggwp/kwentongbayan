-- ElevenLabs for the characters' voices. The owner pastes their ElevenLabs API key on Settings; the website puts it
-- here, and the worker on the PC takes it (worker/lib/eleven.mjs): it checks it with ElevenLabs, writes it into
-- worker/.env, and deletes the row, so the key stays in the database only until the PC's next chores pass (20 s while
-- it is on). The website may add a row but never read one back, so a key, once saved, is never shown again; an empty
-- key is "Alisin" (take it out of worker/.env). The worker reads and deletes with the secret key.
create table public.elevenlabs_inbox (
  id          bigint generated always as identity primary key,
  owner       uuid not null default auth.uid(),       -- a row lives only until the PC takes it: no link to keep
  created_at  timestamptz not null default now(),
  api_key     text not null check (api_key = '' or api_key ~ '^[A-Za-z0-9_-]{20,200}$')
);

alter table public.elevenlabs_inbox enable row level security;
create policy "owners send their elevenlabs key" on public.elevenlabs_inbox
  for insert to authenticated with check (owner = (select auth.uid()));
revoke all on public.elevenlabs_inbox from anon, authenticated;
grant insert (api_key) on public.elevenlabs_inbox to authenticated;

-- What the PC says about it for the Settings card: on or off, the plan and the characters used this month, and why a
-- key was refused. Never the key. Signed-in users can already read worker_status.
alter table public.worker_status add column elevenlabs jsonb;
