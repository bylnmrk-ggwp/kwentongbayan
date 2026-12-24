import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { WORKING, brief, currentFolder, folderPath, type Folder } from '@/lib/reel';
import { SEARCH_LIMIT, searchFilter, searchParam, searchValue } from '@/lib/search';
import { PcStatus } from '@/components/PcStatus';
import { AutoRefresh } from '@/components/AutoRefresh';
import { NewReelForm } from '@/components/NewReelForm';
import { ReelBrowser, type Found, type ListedReel } from '@/components/ReelBrowser';
import { LoadingCards, Slide } from '@/components/Slide';
import { PushPrompt } from '@/components/PushToggle';

const LISTED = 'id,created_at,topic,title,engine,status,post,duration,step,step_times,length,episode,folder,own_script,video_removed_at';

export default function Home({ searchParams }: PageProps<'/'>) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<LoadingCards label="Loading your reels…" />}>
        <Studio searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Studio({ searchParams }: { searchParams: PageProps<'/'>['searchParams'] }) {
  const supabase = await createClient();
  const params = await searchParams;
  // All folders, and which folder each reel is in, for the folder cards and their counts.
  const [{ data: folderRows }, { data: placedRows }] = await Promise.all([
    supabase.from('folders').select('id,name,parent,kulay,icon').order('name'),
    supabase.from('reels').select('folder'),
  ]);
  const folders = (folderRows ?? []) as Folder[];
  const current = currentFolder(params.folder, folders);

  // A search (?q=) looks through every reel, in any folder and any status, in the database itself; the list shows
  // what it found instead of the folder. A search with no letters or numbers finds nothing.
  const q = searchValue(searchParam(params.q));
  let found: Found | null = null;
  let reels: ListedReel[] = [];
  if (q) {
    const filter = searchFilter(q);
    const { data, error } = filter
      ? await supabase.from('reels').select(LISTED).or(filter).order('created_at', { ascending: false }).limit(SEARCH_LIMIT)
      : { data: [], error: null };
    found = { q, reels: (data ?? []) as ListedReel[], failed: !!error };
  } else {
    // Only the reels directly in the open folder; at the top, the reels in no folder.
    const query = supabase.from('reels').select(LISTED).order('created_at', { ascending: false }).limit(100);
    const { data } = await (current ? query.eq('folder', current.id) : query.is('folder', null));
    reels = (data ?? []) as ListedReel[];
  }
  // A card shows two or three lines, so only the start of a long topic goes to the browser.
  const short = (r: ListedReel): ListedReel => ({ ...r, topic: brief(r.topic), title: r.title && brief(r.title) });
  reels = reels.map(short);
  if (found) found = { ...found, reels: found.reels.map(short) };
  const shown = found?.reels ?? reels;
  const done = shown.filter(r => r.status === 'done');
  const { data: signed } = done.length
    ? await supabase.storage.from('reels').createSignedUrls(done.map(r => `${r.id}/thumbnail.jpg`), 3600)
    : { data: [] };
  const thumbs = new Map(done.map((r, i) => [r.id, signed?.[i]?.signedUrl ?? undefined]));

  return (
    <Slide place={current?.id ?? 'top'} depth={folderPath(current, folders).length} className="space-y-8">
      <PcStatus />
      <Suspense fallback={null}><PhoneBar /></Suspense>
      <NewReelForm defaultVoice={process.env.NEXT_PUBLIC_DEFAULT_VOICE ?? ''} startOpen={(placedRows ?? []).length === 0} />
      <ReelBrowser current={current} folders={folders} reels={reels} placed={(placedRows ?? []).map(r => r.folder)} thumbs={thumbs}
        found={found} />
      {shown.some(r => WORKING.includes(r.status)) && <AutoRefresh />}
    </Slide>
  );
}

// Under the PC's status, once: the offer of phone notifications. Where the videos are (the PC and the cloud) is on the
// Settings page, not here (the owner asked to keep the reel list free of it).
async function PhoneBar() {
  const { data } = await (await createClient()).from('worker_status').select('push_key').maybeSingle();
  return (
    <PushPrompt pushKey={data?.push_key ?? null} />
  );
}
