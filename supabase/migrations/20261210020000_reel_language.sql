-- The narration language the owner picks for each reel on the website: pure Tagalog (the default) or English.
alter table public.reels
  add column language text not null default 'tagalog' check (language in ('tagalog', 'english'));
