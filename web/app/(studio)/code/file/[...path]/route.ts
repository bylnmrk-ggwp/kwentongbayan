import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fileName, isCodeFile } from '@/lib/code';

// A file on the Code page, one the owner attached or one Claude sent (lib/code.ts fileUrl): /code/file/<owner>/files/
// <uuid>/<name>, …/out/<message id>/<name>, or a screenshot of before, <owner>/<uuid>.jpg. Row-level security keeps it
// to the owner's own; the page shows it from a link to the private bucket that works for an hour, and ?dl=1 downloads
// it under its own name.
export async function GET(request: Request, ctx: RouteContext<'/code/file/[...path]'>) {
  const { path } = await ctx.params;
  const object = `code/${path.join('/')}`;
  if (!isCodeFile(object)) notFound();
  const download = new URL(request.url).searchParams.has('dl');
  const supabase = await createClient();
  const { data } = await supabase.storage.from('reels').createSignedUrl(object, 3600, download ? { download: fileName(object) } : undefined);
  if (!data?.signedUrl) notFound();
  redirect(data.signedUrl);
}
