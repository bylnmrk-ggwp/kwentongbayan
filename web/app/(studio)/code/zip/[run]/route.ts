import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { zipName } from '@/lib/code';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "I-download ang code": a web app's ZIP from one message (worker/lib/code.mjs packApp), named by its conversation's
// first words. Row-level security keeps it to the owner's own; the link to the private bucket works for a minute, just
// long enough for the download to start.
export async function GET(_request: Request, ctx: RouteContext<'/code/zip/[run]'>) {
  const { run } = await ctx.params;
  if (!UUID.test(run)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from('code_runs').select('thread,app_zip').eq('id', run).maybeSingle();
  if (!data?.app_zip) notFound();
  const { data: first } = await supabase.from('code_runs').select('prompt').eq('thread', data.thread).order('created_at')
    .limit(1).maybeSingle();
  const { data: signed } = await supabase.storage.from('reels')
    .createSignedUrl(data.app_zip, 60, { download: zipName(first?.prompt ?? '') });
  if (!signed?.signedUrl) notFound();
  redirect(signed.signedUrl);
}
