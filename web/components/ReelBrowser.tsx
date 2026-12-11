import Link from 'next/link';
import { STATUS_LABEL, folderOptions, folderPath, type Folder, type Reel } from '@/lib/reel';
import { ThinProgress } from '@/components/RenderProgress';
import { FolderCard, FolderPicker, NewFolderButton } from '@/components/Folders';

export type ListedReel = Pick<Reel, 'id' | 'created_at' | 'topic' | 'title' | 'engine' | 'status' | 'post' | 'duration' |
  'step' | 'step_times' | 'length' | 'episode' | 'folder'>;

const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const badge: Record<string, string> = {
  done: 'bg-emerald-400/15 text-emerald-300', failed: 'bg-banig/30 text-[#f0a49b]', script_ready: 'bg-gold/20 text-gold',
};

// The reels list, opened at one folder like a phone's file manager: the path to it, the folders inside it, then only
// the reels that are directly in it. At the top (Lahat) that is the reels in no folder, so a reel put in a folder
// shows only inside it.
export function ReelBrowser({ current, folders, reels, placed, thumbs }: {
  current: Folder | null;                       // null: the top (Lahat)
  folders: Folder[];                            // all of the owner's folders
  reels: ListedReel[];                          // the reels directly in `current`
  placed: (string | null)[];                    // every reel's folder, for the counts on the folder cards
  thumbs: Map<string, string | undefined>;
}) {
  const here = current?.id ?? null;
  const inside = folders.filter(f => f.parent === here);
  const path = folderPath(current, folders);
  const options = folderOptions(folders);
  const empty = inside.length === 0 && reels.length === 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-bold text-gold">Mga reel</h2>
        <NewFolderButton key={here ?? 'top'} parent={here} />
      </div>

      {current && (
        <nav aria-label="Kinaroroonan" className="-mx-1 overflow-x-auto">
          <ol className="flex w-max items-center gap-1 px-1 text-sm">
            <li><Link href="/" className="rounded-full px-2 py-1.5 text-cream/70 hover:bg-white/10 hover:text-gold">🏠 Lahat</Link></li>
            {path.map((f, i) => (
              <li key={f.id} className="flex items-center gap-1">
                <span aria-hidden className="text-cream/40">›</span>
                {i === path.length - 1
                  ? <span aria-current="page" className="max-w-[12rem] truncate rounded-full bg-gold/15 px-2 py-1.5 font-semibold text-gold">📁 {f.name}</span>
                  : <Link href={`/?folder=${f.id}`} className="max-w-[10rem] truncate rounded-full px-2 py-1.5 text-cream/70 hover:bg-white/10 hover:text-gold">{f.name}</Link>}
              </li>
            ))}
          </ol>
        </nav>
      )}

      {inside.length > 0 && (
        <ul aria-label="Mga folder" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
          {inside.map(f => (
            <li key={f.id}>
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

      {reels.length > 0 && (
        <ul aria-label="Mga reel" className="grid gap-3 sm:grid-cols-2">
          {reels.map(r => (
            <li key={r.id} className="card space-y-3 p-3 transition hover:border-gold/60">
              <Link href={`/reels/${r.id}`} className="flex gap-3">
                {thumbs.get(r.id)
                  // eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing
                  ? <img src={thumbs.get(r.id)} alt="" className="h-24 w-[3.375rem] shrink-0 rounded-md object-cover sm:h-28 sm:w-16" />
                  : <div className="flex h-24 w-[3.375rem] shrink-0 items-center justify-center rounded-md bg-night/80 text-2xl sm:h-28 sm:w-16">🌙</div>}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="line-clamp-2 font-semibold leading-snug">
                    {r.episode && !r.post && <span className="mr-1.5 text-gold">EP {r.episode}</span>}
                    {r.post?.titles[0] ?? r.title ?? r.topic}
                  </p>
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${badge[r.status] ?? 'bg-white/10 text-cream/70'}`}>
                    {STATUS_LABEL[r.status]}
                  </span>
                  {r.status === 'rendering' && <ThinProgress step={r.step} times={r.step_times} length={r.length} />}
                  <p className="text-xs text-cream/45">{when.format(new Date(r.created_at))}</p>
                </div>
              </Link>
              {options.length > 0 && <FolderPicker id={r.id} folder={r.folder} options={options} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
