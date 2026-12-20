-- The thumbnail's look, the owner's pick on the Settings page (web/lib/thumbnail.ts). The PC draws every new reel's
-- thumbnail with it (brand/thumbnail.html). thumb_logo: the Kwentong Bayan logo, the channel's name, at the top; on
-- until the owner turns it off. The rest: the title's colour, its font and where it sits; null is the default, the look
-- every thumbnail had before. The lists live in the website, so a new choice needs no migration: the database only
-- keeps the values short and plain. Additive: new columns on the owner's settings row, and no row changes.
alter table public.studio_settings
  add column if not exists thumb_logo    boolean not null default true,
  add column if not exists thumb_kulay   text check (thumb_kulay   is null or thumb_kulay   ~ '^[a-z]{1,20}$'),
  add column if not exists thumb_font    text check (thumb_font    is null or thumb_font    ~ '^[a-z]{1,20}$'),
  add column if not exists thumb_puwesto text check (thumb_puwesto is null or thumb_puwesto ~ '^[a-z]{1,20}$');
