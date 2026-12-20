import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { RUN_FIELDS, STEP_FIELDS, type CodeRun, type CodeStep } from '@/lib/code';
import { CodeComposer } from '@/components/CodeComposer';
import { CodeLive } from '@/components/CodeLive';
import { PcStatus } from '@/components/PcStatus';

export const metadata: Metadata = { title: 'Code' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 1000;   // the most rows Supabase gives in one answer

// One conversation on the Code page: the messages, Claude's work on each as it happens, and the box to reply.
export default function CodeThreadPage({ params }: PageProps<'/code/[thread]'>) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/code" className="inline-flex items-center gap-1.5 text-sm text-cream/60 hover:text-gold"><ArrowLeft aria-hidden="true" className="icon" />Lahat ng usapan</Link>
        <Suspense fallback={null}><PcStatus about="code" /></Suspense>
      </div>
      <Suspense fallback={<p className="text-cream/50">Loading the conversation…</p>}>
        <Conversation params={params} />
      </Suspense>
    </div>
  );
}

async function Conversation({ params }: { params: Promise<{ thread: string }> }) {
  const { thread } = await params;
  if (!UUID.test(thread)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from('code_runs').select(RUN_FIELDS).eq('thread', thread).order('created_at');
  const runs = (data ?? []) as CodeRun[];
  if (!runs.length) notFound();

  // Every step so far, a page of rows at a time (a big change can take more than one).
  const steps: CodeStep[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data: rows } = await supabase.from('code_events').select(STEP_FIELDS).in('run', runs.map(r => r.id))
      .order('id').range(from, from + PAGE - 1);
    steps.push(...((rows ?? []) as CodeStep[]));
    if (!rows || rows.length < PAGE) break;
  }

  // The pictures are in the private bucket: links that work for an hour.
  const paths = runs.flatMap(r => r.images);
  const images: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from('reels').createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) images[s.path] = s.signedUrl;
  }

  return (
    <>
      <h1 className="text-xl font-bold text-gold line-clamp-2 sm:text-2xl">{runs[0].prompt}</h1>
      {/* A new message (sent from here) loads the conversation anew. */}
      <CodeLive key={runs.map(r => r.id).join()} thread={thread} runs={runs} steps={steps} images={images} />
      <CodeComposer thread={thread} kind={runs[0].kind} />
    </>
  );
}
