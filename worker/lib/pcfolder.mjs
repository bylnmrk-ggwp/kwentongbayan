// The PC is where the videos live. Every finished reel is copied into one folder on the Desktop, "Kwentong Bayan
// Videos" (VIDEO_FOLDER in worker/.env puts it elsewhere), named by the day it was made and its story, with its
// thumbnail and its caption beside it:
//   2026-12-10 Ang manananggal ng Kabisayaan.mp4             the finished video, full quality (reels/<slug>/<slug>.mp4)
//   2026-12-10 Ang manananggal ng Kabisayaan.jpg             the thumbnail
//   2026-12-10 Ang manananggal ng Kabisayaan - caption.txt   the caption and hashtags, the titles, the first comment
// The cloud only holds the newest videos for a while, for the phone (lib/room.mjs, lib/cleanup.mjs).
//
// The worker never overwrites or deletes a file in that folder (a copy goes to "<name>.mp4.partial", its own scratch
// file, and is renamed only onto a name nobody has), and never moves what reels/<slug>/ needs: it copies.
//
// What was copied is kept on the reel's row (reels.pc_file, the video's file name), not guessed from the names in the
// folder: the owner may rename, move or delete a file there, and two reels can share a day and a title. The row is
// also what "Kunin mula sa PC" reads to find the copy when reels/<slug>/ no longer has it. A copy made just before a
// power cut, before the row was written, is known again by its name and its size, so it is never copied twice.
import { closeSync, constants, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, statfsSync,
  writeFileSync } from 'node:fs';
import { copyFile, rename, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

export const FOLDER_NAME = 'Kwentong Bayan Videos';
const SLUG = /^[a-z0-9][a-z0-9-]*$/;         // the same rule as lib/stages.mjs: reels/<slug> stays inside reels/
// A copy is not made when it would leave the disk with less than this free: a full disk stops the renders too.
export const KEEP_FREE = 2e9;

// --- Where the folder is ---

// The Desktop: <home>\Desktop, or, when OneDrive's "back up your Desktop" has moved it there and the plain one is gone,
// <OneDrive>\Desktop.
export function desktopFolder(env = process.env, { home = homedir(), exists = existsSync } = {}) {
  const plain = join(home, 'Desktop');
  if (exists(plain)) return plain;
  for (const od of [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial, join(home, 'OneDrive')]) {
    if (od && exists(join(od, 'Desktop'))) return join(od, 'Desktop');
  }
  return plain;
}

// VIDEO_FOLDER when set (a relative one is under the home folder), else "Kwentong Bayan Videos" on the Desktop.
export function videoFolder(env = process.env, { home = homedir(), exists = existsSync } = {}) {
  const set = String(env.VIDEO_FOLDER ?? '').trim();
  return set ? resolve(home, set) : join(desktopFolder(env, { home, exists }), FOLDER_NAME);
}

// --- Names ---

// The longest story part of a name, so the whole path stays well under Windows' 260 characters.
export const TITLE_MAX = 80;
const chars = s => Array.from(s);

// Text made safe for a Windows file name: none of < > : " / \ | ? * or control characters, no dot or space at the
// end, and at most `max` characters, cut at a word where it can be.
export function safeName(text, max = TITLE_MAX) {
  let s = String(text ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s*:\s*/g, ' - ')              // "Ibong Adarna: Ang Bunsong" -> "Ibong Adarna - Ang Bunsong"
    .replace(/"/g, "'")
    .replace(/[/\\|]/g, '-')
    .replace(/[<>?*]/g, '')
    .replace(/\s+/g, ' ');
  const trim = t => t.replace(/^[\s.-]+|[\s.-]+$/g, '');
  s = trim(s);
  if (chars(s).length > max) {
    const cut = chars(s).slice(0, max).join('');
    const space = cut.lastIndexOf(' ');
    s = trim(space > max / 2 ? cut.slice(0, space) : cut);
  }
  return s;
}

// The day a reel was made, in Manila: 2026-12-10.
const manila = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' });
export function madeOn(createdAt) {
  const at = Date.parse(createdAt);
  const parts = Object.fromEntries(manila.formatToParts(Number.isFinite(at) ? at : Date.now()).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// "2026-12-10 Ang manananggal ng Kabisayaan", "2026-12-12 EP3 Ibong Adarna - Ang Bunsong Pinagtaksilan": the day it was
// made, so the folder sorts by date, then the story as the reel page names it.
export function exportBase(reel, max = TITLE_MAX) {
  const story = reel.title || reel.topic || reel.post?.titles?.[0] || reel.slug || 'reel';
  const title = safeName(`${reel.episode ? `EP${reel.episode} ` : ''}${story}`, max) || safeName(reel.slug, max) || 'reel';
  return `${madeOn(reel.created_at)} ${title}`;
}

// The three files of a reel in the folder.
export const filesFor = base => ({ video: `${base}.mp4`, thumb: `${base}.jpg`, caption: `${base} - caption.txt` });
// The base of a recorded video name ("x.mp4" -> "x").
export const baseOf = file => String(file).replace(/\.mp4$/i, '');
// Every name a recorded video takes up, lower-cased: Windows names are the same in any case.
export const takenBy = file => Object.values(filesFor(baseOf(file))).map(n => n.toLowerCase());

// How long the story part may be in `dir`: the path, with " (99) - caption.txt" on the end, stays under 250.
export const titleMax = dir => Math.max(12, Math.min(TITLE_MAX, 250 - dir.length - 1 - 11 - 19));

// The name for a reel's files: `want`, else "want (2)", "want (3)" …, the first whose three files are free in the folder
// and not another reel's. A video already there by that name with the same size, a good mp4 and no reel's name on it,
// is this reel's own copy from before a power cut: it is taken as made, not copied again.
export function chooseBase(dir, want, size, recorded, present) {
  for (let n = 1; ; n++) {
    const base = n === 1 ? want : `${want} (${n})`;
    const f = filesFor(base);
    const names = Object.values(f).map(x => x.toLowerCase());
    if (names.some(x => recorded.has(x))) continue;
    if (present.has(f.video.toLowerCase())) {
      if (sameCopy(join(dir, f.video), size)) return { base, adopted: true };
      continue;
    }
    if (names.some(x => present.has(x))) continue;
    return { base, adopted: false };
  }
}

function sameCopy(file, size) {
  try {
    return statSync(file).size === size && looksLikeMp4(file);
  } catch {
    return false;
  }
}

// --- What a good file is ---

function head(file, n) {
  const buf = Buffer.alloc(n);
  const fd = openSync(file, 'r');
  try {
    return buf.subarray(0, readSync(fd, buf, 0, n, 0));
  } finally {
    closeSync(fd);
  }
}

// An mp4 starts with its "ftyp" box. A file a power cut left as zeros (or cut short to nothing) doesn't, and is never
// uploaded or copied as the owner's video.
export function looksLikeMp4(file) {
  try {
    if (statSync(file).size < 12) return false;
    return head(file, 12).toString('latin1', 4, 8) === 'ftyp';
  } catch {
    return false;
  }
}

// A JPEG starts with FF D8 FF.
export function looksLikeJpeg(file) {
  try {
    const b = head(file, 3);
    return b.length === 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  } catch {
    return false;
  }
}

// --- The PC's copies of a reel ---

// The copy in reels/<slug>/: upload.mp4, the file that was uploaded, or else the finished <slug>.mp4, which is made
// into upload.mp4 the same way (logo, size) before it goes up. null when the folder has neither.
export function localVideo(root, slug) {
  if (!root || !slug || !SLUG.test(slug)) return null;
  const dir = join(root, 'reels', slug);
  const upload = join(dir, 'upload.mp4'), finished = join(dir, `${slug}.mp4`);
  if (looksLikeMp4(upload)) return { upload, from: null };
  if (looksLikeMp4(finished)) return { upload, from: finished };
  return null;
}

// The copy in the video folder that the reel's row names (reels.pc_file), when it is still there and good.
export function desktopVideo(dir, file) {
  if (!dir || !file || basename(file) !== file || !/\.mp4$/i.test(file)) return null;
  const path = join(dir, file);
  return looksLikeMp4(path) ? path : null;
}

// Whether the PC has a good copy of a reel's video to put back: the only condition for taking it out of the cloud.
export const hasPcCopy = (deps, reel) => !!(localVideo(deps.root, reel.slug) || desktopVideo(deps.videoDir, reel.pc_file));

// The video to copy into the folder: the finished <slug>.mp4 at full quality, else upload.mp4 (smaller, with the
// logo) when only that one is good.
export function sourceVideo(root, slug) {
  if (!root || !slug || !SLUG.test(slug)) return null;
  const dir = join(root, 'reels', slug);
  const finished = join(dir, `${slug}.mp4`), upload = join(dir, 'upload.mp4');
  if (looksLikeMp4(finished)) return { file: finished, full: true };
  if (looksLikeMp4(upload)) return { file: upload, full: false };
  return null;
}

// The caption file: the caption and hashtags first, ready to paste, then the titles and the first comment. From the
// reel's post kit; a reel without one on its row gets the post.md the PC wrote. null when there is neither.
export function captionText(reel, root) {
  const p = reel.post;
  if (p && typeof p.caption === 'string') {
    const lines = [p.caption.trim()];
    if (Array.isArray(p.hashtags) && p.hashtags.length) lines.push('', p.hashtags.join(' '));
    if (Array.isArray(p.titles) && p.titles.length) lines.push('', 'Mga pamagat:', ...p.titles.map((t, i) => `${i + 1}. ${t}`));
    if (typeof p.first_comment === 'string' && p.first_comment.trim()) lines.push('', 'Unang comment (i-pin):', p.first_comment.trim());
    return `${lines.join('\r\n')}\r\n`;
  }
  if (!root || !reel.slug || !SLUG.test(reel.slug)) return null;
  try {
    const md = readFileSync(join(root, 'reels', reel.slug, 'post.md'), 'utf8');
    return md.trim() && !md.includes('\u0000') ? md : null;
  } catch {
    return null;
  }
}

// Free bytes on the drive the folder is on (or will be on: the nearest folder above it that exists). null: unknown.
export function freeBytes(dir) {
  for (let d = dir; d; ) {
    try {
      const s = statfsSync(d);
      return Number(s.bavail) * Number(s.bsize);
    } catch {
      const up = dirname(d);
      if (up === d) return null;
      d = up;
    }
  }
  return null;
}

const gb = bytes => `${(bytes / 1e9).toFixed(1)} GB`;

// --- Copying ---

// One reel into the folder: the video (through a .partial scratch file, so a power cut never leaves a half video under
// the real name), then the thumbnail and the caption, each only where no file is. `recorded`: the names other reels'
// copies have (takenBy). Returns { file, bytes, full, adopted }, or null when the PC has no good video of the reel.
export async function exportReel({ root, videoDir }, reel, recorded = new Set()) {
  const src = sourceVideo(root, reel.slug);
  if (!src) return null;
  const size = statSync(src.file).size;
  mkdirSync(videoDir, { recursive: true });
  const present = new Set(readdirSync(videoDir).map(n => n.toLowerCase()));
  const { base, adopted } = chooseBase(videoDir, exportBase(reel, titleMax(videoDir)), size, recorded, present);
  const names = filesFor(base);
  const video = join(videoDir, names.video);
  if (!adopted) {
    const free = freeBytes(videoDir);
    if (free !== null && free - size < KEEP_FREE) {
      throw new Error(`not copied: the PC's disk would have less than ${gb(KEEP_FREE)} free (${gb(free)} free now)`);
    }
    const part = `${video}.partial`;
    await copyFile(src.file, part);                   // only ever this scratch file of ours is written over
    if ((await stat(part)).size !== size || !looksLikeMp4(part)) throw new Error(`the copy of ${basename(src.file)} came out wrong`);
    if (existsSync(video)) throw new Error(`"${names.video}" appeared in the folder while copying: left alone`);
    await rename(part, video);
  }
  const thumb = join(root, 'reels', reel.slug, 'thumbnail.jpg');
  if (looksLikeJpeg(thumb)) await copyFile(thumb, join(videoDir, names.thumb), constants.COPYFILE_EXCL).catch(keepExisting);
  const caption = captionText(reel, root);
  if (caption) {
    try {
      writeFileSync(join(videoDir, names.caption), caption, { flag: 'wx' });
    } catch (e) {
      keepExisting(e);
    }
  }
  return { file: names.video, bytes: size, full: src.full, adopted };
}

// A file already there is the owner's (or ours from an earlier try): it stays as it is.
function keepExisting(e) {
  if (e?.code !== 'EEXIST') throw e;
}

// Copies run one at a time, so two can never pick the same free name.
function serially(deps, job) {
  const g = (deps.guard ??= {});
  const run = (g.exports ?? Promise.resolve()).then(job);
  g.exports = run.catch(() => {});
  return run;
}

// Copies a reel that was just made (lib/stages.mjs, before it is marked done). A copy that fails never fails the reel:
// it is logged, and the hourly pass (runExports) tries again. Returns the video's file name, or null.
export async function exportNew(deps, reel) {
  if (!deps.videoDir) return null;
  try {
    const out = await serially(deps, async () =>
      exportReel(deps, reel, new Set((await deps.store.pcFiles()).flatMap(takenBy))));
    if (!out) {
      deps.log?.(`pc folder: ${reel.slug}: no good video on this PC to copy`);
      return null;
    }
    (deps.guard ??= {}).pcChanged = true;
    deps.log?.(`pc folder: copied ${reel.slug} as "${out.file}"${out.full ? '' : ' (the upload copy: the full-quality one is not good)'}`);
    return out.file;
  } catch (e) {
    deps.log?.(`pc folder: ${reel.slug}: ${e.message}`);
    return null;
  }
}

// The backfill, and the hourly try again: copies the finished reels not in the folder yet (reels.pc_file is null),
// oldest first, at most `limit` a pass so the other chores don't wait long. A reel that can't be copied is left for
// the next hourly pass (`fresh`: a new hour, so the ones left are tried again); one with no video on the PC is said in
// the log only once. Returns how many went, and whether more are waiting.
export async function runExports(deps, { limit = 10, fresh = false } = {}) {
  const { store, log } = deps;
  if (fresh || !deps.exportSkipped) deps.exportSkipped = new Set();
  const skipped = deps.exportSkipped, noted = (deps.exportNoted ??= new Set());
  const pending = (await store.unexportedReels()).filter(r => !skipped.has(r.id));
  if (!pending.length) return { copied: 0, more: false };
  let copied = 0;
  await serially(deps, async () => {
    const recorded = new Set((await store.pcFiles()).flatMap(takenBy));
    for (const reel of pending.slice(0, limit)) {
      const name = reel.slug ?? reel.id;
      try {
        const out = await exportReel(deps, reel, recorded);
        if (!out) {
          skipped.add(reel.id);
          if (!noted.has(reel.id)) log?.(`pc folder: ${name}: no good video on this PC to copy`);
          noted.add(reel.id);
          continue;
        }
        await store.update(reel.id, { pc_file: out.file });
        takenBy(out.file).forEach(n => recorded.add(n));
        copied++;
        log?.(`pc folder: ${out.adopted ? 'found the copy' : 'copied'} ${name} as "${out.file}"`);
      } catch (e) {
        skipped.add(reel.id);
        log?.(`pc folder: ${name}: ${e.message}`);
      }
    }
  });
  if (copied) (deps.guard ??= {}).pcChanged = true;
  return { copied, more: pending.length > limit };     // the ones tried this pass are left out of the next
}

// What the folder holds, for the website's meter: its videos (the .mp4 files in it), their bytes, and the drive's
// free space.
export function pcStats(dir) {
  let videos = 0, bytes = 0;
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isFile() || !/\.mp4$/i.test(e.name)) continue;
      videos++;
      bytes += statSync(join(dir, e.name)).size;
    }
  } catch {
    // not made yet: nothing in it
  }
  return { pc_folder: dir, pc_videos: videos, pc_bytes: bytes, pc_free: freeBytes(dir) };
}
