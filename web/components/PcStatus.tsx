import { createClient } from '@/lib/supabase/server';

const ONLINE_MS = 60_000;     // the worker beats every 30 s
const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function ago(ms: number) {
  const s = Math.round(ms / 1000);
  if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), 'minute');
  if (s < 86_400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86_400), 'day');
}

// How long ago the worker last checked in; 0 means never. A server component renders once per request, so this is read once.
function heartbeatAge(seenAt: string | undefined) {
  const seen = seenAt ? Date.parse(seenAt) : 0;
  return seen > 0 ? Date.now() - seen : 0;
}

// Whether the PC that makes the reels is on: the worker writes worker_status.seen_at while it runs.
export async function PcStatus() {
  const supabase = await createClient();
  const { data } = await supabase.from('worker_status').select('seen_at').maybeSingle();
  const since = heartbeatAge(data?.seen_at);
  const online = since > 0 && since < ONLINE_MS;
  return (
    <p className={`flex items-center gap-2 text-sm ${online ? 'text-emerald-300' : 'text-[#f0a49b]'}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${online ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400' : 'bg-banig'}`} />
      {online ? 'PC online: reels will be made now'
        : since > 0 ? `PC offline, last seen ${ago(since)}. Reels wait until it is on.`
        : 'PC offline: the worker has never run. Start it on your PC.'}
    </p>
  );
}
