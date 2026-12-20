-- Files on the Code page, both ways. The owner attaches any file to a message (a picture, a video, a ZIP, a document):
-- the phone puts it straight in the private reels bucket, code/<owner>/files/<uuid>/<name>, by a signed upload link
-- the website makes as the owner (their existing code-folder policies allow it), so a video of up to 50 MB never goes
-- through the website. Claude sends files back by leaving them in its message's outbox on the PC, which uploads them
-- to code/<owner>/out/<message id>/<name> (worker/lib/code.mjs). Three days after a message ends, the PC takes its
-- files (and the screenshots of before) out of the cloud, which is only 1 GB, and keeps them on the PC.
alter table public.code_runs
  add column files            text[] not null default '{}' check (cardinality(files) <= 10),
  add column reply_files      text[] not null default '{}' check (cardinality(reply_files) <= 20),
  add column files_removed_at timestamptz;
-- The website names the files it attached; what Claude sent and the cleanup are the PC's (secret key).
grant insert (files) on public.code_runs to authenticated;
