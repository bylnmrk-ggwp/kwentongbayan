import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { WORKING, currentFolder, type Folder } from '@/lib/reel';
import { PcStatus } from '@/components/PcStatus';
import { AutoRefresh } from '@/components/AutoRefresh';
import { NewReelForm } from '@/components/NewReelForm';
import { ReelBrowser, type ListedReel } from '@/components/ReelBrowser';

export default function Home({ searchParams }: PageProps<'/'>) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<p className="text-cream/50">Loading your reels…</p>}>
        <Studio searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Studio({ searchParams }: { searchParams: PageProps<'/'>['searchParams'] }) {
  const supabase = await createClient();
  // All folders, and which folder each reel is in, for the folder cards and their counts.
  const [{ data: folderRows }, { data: placedRows }] = await Promise.all([
    supabase.from('folders').select('id,name,parent').order('name'),
    supabase.from('reels').select('folder'),
  ]);
  const folders = (folderRows ?? []) as Folder[];
  const current = currentFolder((await searchParams).folder, folders);

  // Only the reels directly in the open folder; at the top, the reels in no folder.
  const query = supabase.from('reels').select('id,created_at,topic,title,engine,status,post,duration,step,step_times,length,episode,folder')
    .order('created_at', { ascending: false }).limit(100);
  const { data } = await (current ? query.eq('folder', current.id) : query.is('folder', null));
  const reels = (data ?? []) as ListedReel[];
  const done = reels.filter(r => r.status === 'done');
  const { data: signed } = done.length
    ? await supabase.storage.from('reels').createSignedUrls(done.map(r => `${r.id}/thumbnail.jpg`), 3600)
    : { data: [] };
  const thumbs = new Map(done.map((r, i) => [r.id, signed?.[i]?.signedUrl ?? undefined]));

  return (
    <>
      <PcStatus />
      <NewReelForm defaultVoice={process.env.NEXT_PUBLIC_DEFAULT_VOICE ?? ''} startOpen={(placedRows ?? []).length === 0} />
      <ReelBrowser current={current} folders={folders} reels={reels} placed={(placedRows ?? []).map(r => r.folder)} thumbs={thumbs} />
      {reels.some(r => WORKING.includes(r.status)) && <AutoRefresh />}
    </>
  );
}
