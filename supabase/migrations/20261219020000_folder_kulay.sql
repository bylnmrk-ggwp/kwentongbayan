-- Each folder can have its own colour and icon (a social media logo), picked from short lists in the folder's menu on
-- the website (web/lib/folderStyle.ts). null is the default: the gold folder, a logo in its brand's colour. The lists
-- live in the website, so a new colour needs no migration: the database only keeps the values short and plain.
alter table public.folders
  add column if not exists kulay text check (kulay is null or kulay ~ '^[a-z]{1,20}$'),
  add column if not exists icon  text check (icon  is null or icon  ~ '^[a-z]{1,20}$');

-- The owner may change these as well as the name (20261211030000_reel_folders.sql lets only the name change).
grant update (kulay, icon) on public.folders to authenticated;
