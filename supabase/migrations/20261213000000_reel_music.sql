-- Background music under the voice, picked on the website for each reel: on (the default) or off. With it off the
-- reel has only the voice and its sound effects, for instance so the owner can add a song from Facebook's own music
-- library when posting.
alter table public.reels add column music boolean not null default true;
