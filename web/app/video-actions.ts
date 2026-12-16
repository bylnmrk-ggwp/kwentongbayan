'use server';
// The storage cleanup's side of the website (lib/storage.ts): a download or share is recorded, a removed video can be
// asked back, and the owner picks how long a downloaded video stays in the cloud. Each call runs as the signed-in
// owner, so row-level security keeps it to their own reels and settings.
import { refresh } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { parseKeep } from '@/lib/storage';
import type { FormState } from '@/app/actions';

// The owner downloaded or shared the reel's video: from now, the PC may take it out of the cloud after the days they
// picked. Only a finished reel whose video is still there counts. The page isn't refreshed, so a video playing keeps
// playing.
export async function markDownloaded(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from('reels').update({ downloaded_at: new Date().toISOString() })
    .eq('id', String(id ?? '')).eq('status', 'done').is('video_removed_at', null);
  return error ? { error: error.message } : null;
}

// "Ibalik ang video": the PC uploads its copy again (worker/lib/cleanup.mjs runRestores).
export async function requestRestore(id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('reels').update({ restore_requested_at: new Date().toISOString(), restore_error: null })
    .eq('id', String(id ?? '')).eq('status', 'done').not('video_removed_at', 'is', null).select('id');
  if (error) return { error: error.message };
  if (!data.length) return { error: 'Nandito na ulit ang video. I-reload ang page.' };
  refresh();
  return null;
}

// How many days after a download the video leaves the cloud, or "Huwag burahin".
export async function saveKeepDays(_: FormState, form: FormData): Promise<FormState> {
  const value = String(form.get('keep') ?? '');
  const days = parseKeep(value);
  if (days === undefined) return { error: 'Pumili mula sa listahan.', values: { keep: value } };
  const supabase = await createClient();
  const { error } = await supabase.from('studio_settings').upsert({ keep_video_days: days }, { onConflict: 'owner' });
  if (error) return { error: 'Hindi na-save. Subukan ulit.', values: { keep: value } };
  refresh();
  return { ok: 'Na-save.', values: { keep: value } };
}
