-- Folders inside folders. A folder's parent is set when it is made (the website can still only rename a folder), and
-- deleting a folder moves its reels and its folders up to the folder it was in, so nothing inside is lost.

alter table public.folders add column parent uuid;
alter table public.folders add constraint folders_parent_fkey
  foreign key (parent, owner) references public.folders (id, owner) on delete cascade;
create index folders_parent_idx on public.folders (parent);

-- One name per place: two folders in the same folder can't share a name (any case), but folders in different places can.
drop index public.folders_owner_name_idx;
create unique index folders_place_name_idx on public.folders (owner, parent, lower(btrim(name))) nulls not distinct;

-- Deletes one of the caller's folders after moving what is inside it up a level, in one transaction. It runs as the
-- table owner because the website may not change a folder's parent, so it checks the caller owns the folder itself.
create function public.delete_folder(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  f public.folders;
begin
  select * into f from public.folders where id = target and owner = (select auth.uid());
  if not found then
    return;
  end if;
  update public.reels set folder = f.parent where folder = f.id and owner = f.owner;
  update public.folders set parent = f.parent where parent = f.id and owner = f.owner;
  delete from public.folders where id = f.id and owner = f.owner;
end $$;

revoke execute on function public.delete_folder(uuid) from public, anon;
grant execute on function public.delete_folder(uuid) to authenticated;
