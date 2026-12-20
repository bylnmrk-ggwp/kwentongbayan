-- "Bagong web app" on the Code page: a conversation that asks for the code of a web app of the owner's own, not a change
-- to the studio. The PC builds it in the conversation's own folder outside the repo, pushes nothing, and zips the folder
-- to the bucket after each message: code/<owner>/apps/<message id>.zip, which the owner's existing code-folder policies
-- already let them read (worker/lib/code.mjs). The kind is the conversation's: the website sends its first message's.
alter table public.code_runs
  add column kind    text not null default 'studio' check (kind in ('studio', 'app')),
  add column app_zip text check (app_zip is null or app_zip ~* '^code/[0-9a-f-]{36}/apps/[0-9a-f-]{36}\.zip$');
grant insert (kind) on public.code_runs to authenticated;
