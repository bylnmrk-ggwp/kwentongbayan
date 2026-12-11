-- Folders on the website: the owner sorts their reels into named folders they can rename and delete.
-- A reel is in one folder or none. Deleting a folder keeps its reels: they go back to "no folder".

create table public.folders (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  name        text not null check (length(btrim(name)) between 1 and 60),
  unique (id, owner)   -- for the reels' foreign key below
);

-- One name per owner, whatever the case, so two folders can't look the same in the list.
create unique index folders_owner_name_idx on public.folders (owner, lower(btrim(name)));

alter table public.folders enable row level security;

create policy "owners read their folders" on public.folders
  for select to authenticated using (owner = (select auth.uid()));
create policy "owners add folders" on public.folders
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "owners rename their folders" on public.folders
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "owners delete their folders" on public.folders
  for delete to authenticated using (owner = (select auth.uid()));

-- Only the name can change after a folder is made.
revoke all on public.folders from anon;
revoke update on public.folders from authenticated;
grant update (name) on public.folders to authenticated;

-- The key includes the owner, so a reel can only go into a folder of the same owner (a foreign key check
-- doesn't go through row-level security). Deleting the folder clears only the reel's folder, not its owner.
alter table public.reels add column folder uuid;
alter table public.reels add constraint reels_folder_fkey
  foreign key (folder, owner) references public.folders (id, owner) on delete set null (folder);
create index reels_folder_idx on public.reels (folder);
