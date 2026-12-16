-- The owner's own script ("Script" on the Bagong reel form). Such a reel is queued with its lines already in `script`,
-- and own_script tells it apart from a script Claude drafted: the worker writes nothing and changes no word of it (it
-- names the story, picks the style if that was left to Claude, and may give a quoted line its character's voice tag
-- after checking in code that the words are the same), then makes the video without waiting for approval
-- (worker/lib/stages.mjs readyOwnScript). Reels from before are Claude's drafts, so the default is false.
alter table public.reels add column own_script boolean not null default false;

-- An owner's script always has its lines. The CASE keeps jsonb_array_length away from anything that isn't an array.
alter table public.reels add constraint reels_own_script_lines check (
  not own_script or case when jsonb_typeof(script) = 'array' then jsonb_array_length(script) > 0 else false end
);

-- Row-level security needs no change: "owners add reels" checks only that the new row is the owner's, and no column
-- grant limits what the owner's insert may set, so the website can insert script, own_script and status 'queued' as
-- it inserts every reel.
