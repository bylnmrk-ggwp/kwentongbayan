import { Suspense } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { STATUS_LABEL, WORKING, folderView, type Folder, type Reel } from '@/lib/reel';
import { deleteFolder } from '@/app/actions';
import { PcStatus } from '@/components/PcStatus';
import { AutoRefresh } from '@/components/AutoRefresh';
import { ThinProgress } from '@/components/RenderProgress';
import { NewReelForm } from '@/components/NewReelForm';
import { ActionButton } from '@/components/ActionButton';
import { FolderPicker, NewFolderForm, RenameFolderForm } from '@/components/Folders';

export default function Home({ searchParams }: PageProps<'/'>) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<p className="text-cream/50">Loading your reels…</p>}>
        <Studio searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const badge: Record<string, string> = {
  done: 'bg-emerald-400/15 text-emerald-300', failed: 'bg-banig/30 text-[#f0a49b]', script_ready: 'bg-gold/20 text-gold',
};

const chip = 'rounded-full px-3 py-1 transition';
const chipOn = `${chip} bg-gold font-semibold text-night`;
const chipOff = `${chip} bg-white/10 text-cream/80 hover:bg-white/20`;

async function Studio({ searchParams }: { searchParams: PageProps<'/'>['searchParams'] }) {
  const supabase = await createClient();
  // The folders, and which folder each reel is in, for the tabs and their counts.
  const [{ data: folderRows }, { data: placed }] = await Promise.all([
    supabase.from('folders').select('id,name').order('name'),
    supabase.from('reels').select('folder'),
  ]);
  const folders = (folderRows ?? []) as Folder[];
  const count = (id: string | null) => (placed ?? []).filter(r => r.folder === id).length;
  const view = folderView((await searchParams).folder, folders);

  let query = supabase.from('reels').select('id,created_at,topic,title,engine,status,post,duration,step,step_times,length,episode,folder')
    .order('created_at', { ascending: false }).limit(100);
  if (view.kind === 'none') query = query.is('folder', null);
  if (view.kind === 'folder') query = query.eq('folder', view.folder.id);
  const { data } = await query;
  const reels = (data ?? []) as Pick<Reel, 'id' | 'created_at' | 'topic' | 'title' | 'engine' | 'status' | 'post' | 'duration' | 'step' | 'step_times' | 'length' | 'episode' | 'folder'>[];
  const done = reels.filter(r => r.status === 'done');
  const { data: signed } = done.length
    ? await supabase.storage.from('reels').createSignedUrls(done.map(r => `${r.id}/thumbnail.jpg`), 3600)
    : { data: [] };
  const thumbs = new Map(done.map((r, i) => [r.id, signed?.[i]?.signedUrl ?? undefined]));

  return (
    <>
      <PcStatus />
      <NewReelForm defaultVoice={process.env.NEXT_PUBLIC_DEFAULT_VOICE ?? ''} />
      <section className="space-y-3">
        <h2 className="font-serif text-xl font-bold text-gold">Mga reel</h2>
        {folders.length > 0 && (
          <nav aria-label="Mga folder" className="flex flex-wrap gap-2 text-sm">
            <Link href="/" className={view.kind === 'all' ? chipOn : chipOff} aria-current={view.kind === 'all' ? 'page' : undefined}>
              Lahat ({placed?.length ?? 0})
            </Link>
            {folders.map(f => {
              const on = view.kind === 'folder' && view.folder.id === f.id;
              return (
                <Link key={f.id} href={`/?folder=${f.id}`} className={on ? chipOn : chipOff} aria-current={on ? 'page' : undefined}>
                  📁 {f.name} ({count(f.id)})
                </Link>
              );
            })}
            <Link href="/?folder=none" className={view.kind === 'none' ? chipOn : chipOff} aria-current={view.kind === 'none' ? 'page' : undefined}>
              Walang folder ({count(null)})
            </Link>
          </nav>
        )}
        <NewFolderForm />
        {view.kind === 'folder' && (
          <div className="card space-y-3">
            <h3 className="font-semibold">📁 {view.folder.name}</h3>
            <RenameFolderForm key={view.folder.id} folder={view.folder} />
            <ActionButton action={deleteFolder.bind(null, view.folder.id)} className="btn-danger"
              confirm="Burahin ang folder na ito? Hindi mabubura ang mga reel sa loob: babalik sila sa Walang folder.">
              Burahin ang folder
            </ActionButton>
          </div>
        )}
        {reels.length === 0 && (
          <p className="text-cream/50">
            {view.kind === 'all' ? 'No reels yet. Start one above.'
              : view.kind === 'none' ? 'Nasa folder na ang lahat ng reel mo.'
              : 'Wala pang reel dito. Sa "Lahat", piliin ang folder na ito sa "Folder:" sa ilalim ng isang reel.'}
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {reels.map(r => (
            <li key={r.id} className="card space-y-2 p-3 transition hover:border-gold/60">
              <Link href={`/reels/${r.id}`} className="flex gap-4">
                {thumbs.get(r.id)
                  // eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing
                  ? <img src={thumbs.get(r.id)} alt="" className="h-28 w-16 shrink-0 rounded-md object-cover" />
                  : <div className="flex h-28 w-16 shrink-0 items-center justify-center rounded-md bg-night/80 text-2xl">🌙</div>}
                <div className="min-w-0 space-y-1">
                  <p className="line-clamp-2 font-semibold">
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
              {folders.length > 0 && <FolderPicker id={r.id} folder={r.folder} folders={folders} />}
            </li>
          ))}
        </ul>
      </section>
      {reels.some(r => WORKING.includes(r.status)) && <AutoRefresh />}
    </>
  );
}
