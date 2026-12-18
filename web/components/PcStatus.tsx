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

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type PcNow = ReturnType<typeof pcState>;

// Whether the PC is on now, from the worker's heartbeat: read once by a page that also needs it elsewhere (the reel
// page's steps don't pulse while the PC is off), and handed to PcStatus.
export async function readPcState(supabase: Supabase): Promise<PcNow> {
  const { data } = await supabase.from('worker_status').select('seen_at').maybeSingle();
  return pcState(data?.seen_at, now());
}

// Whether the PC that makes the reels is on: the worker's heartbeat in worker_status.seen_at, said for what waits on
// it: the reels, a video for "Kunin mula sa PC" (sent only while the PC is on), or a message on the Code page.
const TEXT = {
  reels: { online: 'PC online: reels will be made now', offline: (ago: string) => `PC offline, last seen ${ago}. Reels wait until it is on.`,
    never: 'PC offline: the worker has never run. Start it on your PC.' },
  video: { online: 'PC online: maipapadala na ang video.', offline: (ago: string) => `PC offline, huling nakita ${ago}. Ipapadala ang video pagbukas ng PC.`,
    never: 'PC offline: hindi pa tumatakbo ang worker. Buksan ito sa PC mo.' },
  code: { online: 'PC online: sisimulan agad ni Claude ang mensahe mo.', offline: (ago: string) => `PC offline, huling nakita ${ago}. Itutuloy ng PC ang mensahe nang kusa pagbalik nito o ng internet.`,
    never: 'PC offline: hindi pa tumatakbo ang worker. Buksan ito sa PC mo.' },
};

export async function PcStatus({ about = 'reels', pc: known }: { about?: keyof typeof TEXT; pc?: PcNow }) {
  const pc = known ?? await readPcState(await createClient());
  const t = TEXT[about];
  const text = pc.online ? t.online : pc.ago !== null ? t.offline(ago(pc.ago)) : t.never;
  return (
    <p className={`flex items-center gap-2 text-sm ${pc.online ? 'text-emerald-300' : 'text-[#f0a49b]'}`}>
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${pc.online ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400' : 'bg-banig'}`} />
      {text}
    </p>
  );
}
