import Link from 'next/link';
import { ChevronRight, House, Laptop, Moon, Search, TriangleAlert, X } from 'lucide-react';
import { canDelete, folderOptions, folderPath, statusLabel, type Folder, type Reel } from '@/lib/reel';
import type { StoredVideo } from '@/lib/storage';
import { SEARCH_LIMIT, searchHref } from '@/lib/search';
import { ThinProgress } from '@/components/RenderProgress';
import { FolderCard, FolderPicker, NewFolderButton } from '@/components/Folders';
import { DeleteReel } from '@/components/DeleteReel';
import { FolderGlyph } from '@/components/FolderGlyph';
import { ReelSearch } from '@/components/ReelSearch';

export type ListedReel = Pick<Reel, 'id' | 'created_at' | 'topic' | 'title' | 'engine' | 'status' | 'post' | 'duration' |
  'step' | 'step_times' | 'length' | 'episode' | 'folder' | 'own_script'> & Partial<Pick<StoredVideo, 'video_removed_at'>>;

// What the search bar found: the reels that match ?q=, in any folder and any status, newest first. `failed` when the
// database didn't answer.
export type Found = { q: string; reels: ListedReel[]; failed: boolean };

const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const badge: Record<string, string> = {
  done: 'bg-emerald-400/15 text-emerald-300', failed: 'bg-banig/30 text-[#f0a49b]', script_ready: 'bg-gold/20 text-gold',
};
const crumb = 'inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 touch:min-h-11 touch:px-3';

// The reels list, opened at one folder like a phone's file manager: the search bar, the path to the folder, the
// folders inside it, then only the reels that are directly in it. At the top (Lahat) that is the reels in no folder,
// so a reel put in a folder shows only inside it. While searching, it shows what the search found instead, from every
// folder, each with the folder it is in.
export function ReelBrowser({ current, folders, reels, placed, thumbs, found }: {
  current: Folder | null;                       // null: the top (Lahat)
  folders: Folder[];                            // all of the owner's folders
  reels: ListedReel[];                          // the reels directly in `current`
  placed: (string | null)[];                    // every reel's folder, for the counts on the folder cards
  thumbs: Map<string, string | undefined>;
  found: Found | null;                          // null: no search
}) {
  const here = current?.id ?? null;
  const inside = folders.filter(f => f.parent === here);
  const path = folderPath(current, folders);
  const options = folderOptions(folders);
  const empty = inside.length === 0 && reels.length === 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-gold">Mga reel</h2>
        <NewFolderButton key={here ?? 'top'} parent={here} />
      </div>

      <ReelSearch q={found?.q ?? ''} folder={here} />

      {found ? <SearchResults found={found} here={here} options={options} folders={folders} thumbs={thumbs} /> : (
        <>
          {current && (
            <nav aria-label="Kinaroroonan">
              <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm">
                <li><Link href="/" className={`${crumb} text-cream/70 hover:bg-white/10 hover:text-gold`}><House aria-hidden="true" className="icon" />Lahat</Link></li>
                {path.map((f, i) => (
                  <li key={f.id} className="flex min-w-0 items-center gap-1">
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-cream/40" />
                    {i === path.length - 1
                      ? <span aria-current="page" className={`${crumb} max-w-[14rem] bg-gold/15 font-semibold text-gold`}><FolderGlyph folder={f} /><span className="min-w-0 truncate">{f.name}</span></span>
                      : <Link href={`/?folder=${f.id}`} className={`${crumb} max-w-[10rem] text-cream/70 hover:bg-white/10 hover:text-gold`}><span className="min-w-0 truncate">{f.name}</span></Link>}
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {inside.length > 0 && (
            <ul aria-label="Mga folder" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {inside.map(f => (
                // Renaming, styling or deleting it needs the whole row on a phone.
                <li key={f.id} className="min-w-0 max-sm:has-[form,[role=alertdialog]]:col-span-2">
                  <FolderCard folder={f} reels={placed.filter(p => p === f.id).length} folders={folders.filter(x => x.parent === f.id).length} />
                </li>
              ))}
            </ul>
          )}

          {empty && (
            <p className="text-cream/50">
              {current ? 'Walang laman ang folder na ito. Para maglagay ng reel dito, piliin ito sa "Ilipat sa" ng reel.'
                : 'No reels yet. Start one above.'}
            </p>
          )}

          {reels.length > 0 && <ReelCards reels={reels} options={options} thumbs={thumbs} label="Mga reel" />}
        </>
      )}
    </section>
  );
}

// What a search found, or why it found nothing, with a way back to the list.
function SearchResults({ found, here, options, folders, thumbs }: {
  found: Found; here: string | null; options: { id: string; label: string }[]; folders: Folder[];
  thumbs: Map<string, string | undefined>;
}) {
  const back = searchHref('', here);
  const said = `“${found.q.trim()}”`;
  if (found.failed || found.reels.length === 0) {
    return (
      <div role="status" className="card space-y-3 text-center">
        {found.failed
          ? <TriangleAlert aria-hidden="true" className="mx-auto size-8 text-[#f0a49b]" />
          : <Search aria-hidden="true" className="mx-auto size-8 text-cream/50" />}
        <p className="font-semibold wrap-anywhere">
          {found.failed ? 'Hindi natuloy ang paghahanap. Subukan ulit.' : `Walang reel na tugma sa ${said}.`}
        </p>
        {!found.failed && (
          <p className="text-sm text-cream/60">
            Hinanap ito sa pamagat at topic ng lahat ng reel mo, sa bawat folder. Subukan ang ibang salita, o mas maikli.
          </p>
        )}
        <Link href={back} className="btn-ghost w-full sm:w-auto"><X aria-hidden="true" className="icon" />Burahin ang hinahanap</Link>
      </div>
    );
  }
  const capped = found.reels.length >= SEARCH_LIMIT;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p role="status" className="min-w-0 text-sm text-cream/70 wrap-anywhere">
          {capped ? `Ang ${SEARCH_LIMIT} pinakabagong reel` : `${found.reels.length} reel`} na tugma sa{' '}
          <span className="font-semibold text-cream">{said}</span>, mula sa lahat ng folder
          {capped && '. Dagdagan ang salita para lumiit ang listahan'}
        </p>
        <Link href={back} className="inline-flex items-center gap-1 text-sm text-gold hover:underline touch:min-h-11"><X aria-hidden="true" className="icon" />Burahin ang hinahanap</Link>
      </div>
      <ReelCards reels={found.reels} options={options} folders={folders} thumbs={thumbs} label="Mga nahanap na reel" showFolder />
    </div>
  );
}

// The reels as cards, two in a row: the picture above the words on a phone, beside them on a wider screen. On a phone the
// picture is its lower part, where the thumbnail has its title and faces, so a card isn't too tall. `showFolder` says which folder each is in, for
// search results that come from every folder.
function ReelCards({ reels, options, folders = [], thumbs, label, showFolder = false }: {
  reels: ListedReel[]; options: { id: string; label: string }[]; folders?: Folder[]; thumbs: Map<string, string | undefined>;
  label: string; showFolder?: boolean;
}) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-3">
      {reels.map(r => (
        <li key={r.id} className="card flex min-w-0 flex-col gap-2 p-2.5 transition sm:gap-3 sm:p-3 hover:border-gold/60">
          <Link href={`/reels/${r.id}`} className="flex flex-col gap-2 sm:flex-row sm:gap-3">
            {thumbs.get(r.id)
              // eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing
              ? <img src={thumbs.get(r.id)} alt="" className="aspect-[4/5] w-full rounded-md sm:aspect-auto sm:h-28 sm:w-16 sm:shrink-0 object-cover object-bottom" />
              : <div className="flex items-center justify-center bg-night/80 aspect-[4/5] w-full rounded-md sm:aspect-auto sm:h-28 sm:w-16 sm:shrink-0"><Moon aria-hidden="true" className="size-6 text-gold/60" /></div>}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="line-clamp-2 text-sm font-semibold leading-snug wrap-anywhere sm:line-clamp-3 sm:text-base">
                {r.episode && !r.post && <span className="mr-1.5 text-gold">EP {r.episode}</span>}
                {r.post?.titles[0] ?? r.title ?? r.topic}
              </p>
              <span className="flex flex-wrap gap-1.5">
                <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${badge[r.status] ?? 'bg-white/10 text-cream/70'}`}>
                  {statusLabel(r)}
                </span>
                {/* The video is only on the PC now: "Kunin mula sa PC" on its page brings it back (lib/storage.ts). */}
                {r.status === 'done' && r.video_removed_at && (
                  <span title="Wala sa cloud ang video: nasa PC mo" className="inline-block rounded-full bg-white/10 px-2 py-0.5 text-xs text-cream/75">
                    <Laptop aria-hidden="true" className="icon mr-1" />Nasa PC
                  </span>
                )}
              </span>
              {r.status === 'rendering' && <ThinProgress step={r.step} times={r.step_times} length={r.length} />}
              {showFolder && options.length > 0 && (
                <p className="truncate text-xs text-cream/60">
                  {r.folder
                    ? <><FolderGlyph folder={folders.find(f => f.id === r.folder)} className="icon mr-1" />{options.find(o => o.id === r.folder)?.label ?? 'Folder'}</>
                    : <><House aria-hidden="true" className="icon mr-1" />Lahat (walang folder)</>}
                </p>
              )}
              <p className="text-xs text-cream/55">{when.format(new Date(r.created_at))}</p>
            </div>
          </Link>
          {/* The question before deleting takes a line of its own under the picker, so this row wraps. */}
          <div className="mt-auto flex flex-wrap items-start justify-end gap-2">
            {options.length > 0 && <div className="min-w-0 flex-1"><FolderPicker id={r.id} folder={r.folder} options={options} compact /></div>}
            {canDelete(r.status) && <DeleteReel id={r.id} title={r.post?.titles[0] ?? r.title ?? r.topic} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
