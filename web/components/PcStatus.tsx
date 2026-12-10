import { createClient } from '@/lib/supabase/server';
import { pcState } from '@/lib/reel';

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function ago(ms: number) {
  const s = Math.round(ms / 1000);
  if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), 'minute');
  if (s < 86_400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86_400), 'day');
}

// A server component renders once per request, so the clock is read once.
const now = () => Date.now();

// Whether the PC that makes the reels is on: the worker's heartbeat in worker_status.seen_at.
export async function PcStatus() {
  const supabase = await createClient();
  const { data } = await supabase.from('worker_status').select('seen_at').maybeSingle();
  const pc = pcState(data?.seen_at, now());
  return (
    <p className={`flex items-center gap-2 text-sm ${pc.online ? 'text-emerald-300' : 'text-[#f0a49b]'}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${pc.online ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400' : 'bg-banig'}`} />
      {pc.online ? 'PC online: reels will be made now'
        : pc.ago !== null ? `PC offline, last seen ${ago(pc.ago)}. Reels wait until it is on.`
        : 'PC offline: the worker has never run. Start it on your PC.'}
    </p>
  );
}
