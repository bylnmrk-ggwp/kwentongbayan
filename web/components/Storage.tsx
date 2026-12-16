import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { keepDays, keepNote, keepValue, removedText, storageMeter, type Meter, type StoredVideo } from '@/lib/storage';
import { requestRestore } from '@/app/video-actions';
import { ActionButton } from '@/components/ActionButton';
import { AutoRefresh } from '@/components/AutoRefresh';
import { KeepDaysForm } from '@/components/KeepDaysForm';

// The storage the reels use and its cleanup (lib/storage.ts).

type Supabase = Awaited<ReturnType<typeof createClient>>;

// The owner's cleanup setting: the days a downloaded video stays in the cloud, or null for never.
export async function readKeepDays(supabase: Supabase): Promise<number | null> {
  const { data, error } = await supabase.from('studio_settings').select('keep_video_days').maybeSingle();
  return keepDays(error ? null : data);
}

async function readMeter(supabase: Supabase): Promise<{ meter: Meter | null; keep: number | null }> {
  const [used, keep] = await Promise.all([supabase.rpc('storage_used'), readKeepDays(supabase)]);
  return { meter: storageMeter(used.error || used.data === null ? null : Number(used.data), keep), keep };
}

const tone = { ok: 'bg-emerald-400', warn: 'bg-gold', full: 'bg-banig' } as const;

function Bar({ meter }: { meter: Meter }) {
  return (
    <div role="meter" aria-label="Nagamit na storage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={meter.percent}
      aria-valuetext={meter.text} className="h-2 w-full overflow-hidden rounded-full bg-white/15">
      <div className={`h-full rounded-full ${tone[meter.level]}`} style={{ width: `${Math.max(1, meter.percent)}%` }} />
    </div>
  );
}

// On the reel list: one line with a thin bar; from 80% a warning with what to do.
export async function StorageLine() {
  const { meter } = await readMeter(await createClient());
  if (!meter) return null;
  if (meter.level === 'ok') {
    return (
      <Link href="/account#storage" className="flex items-center gap-3 rounded-lg text-sm text-cream/60 hover:text-gold touch:min-h-11">
        <span className="shrink-0"><span aria-hidden="true">💾 </span>{meter.text}</span>
        <span className="w-24 shrink-0 sm:w-40"><Bar meter={meter} /></span>
      </Link>
    );
  }
  return (
    <div role="alert" className={`space-y-2 rounded-lg border p-3 text-sm ${meter.level === 'full' ? 'border-banig bg-banig/20 text-[#f0a49b]' : 'border-gold/50 bg-gold/10 text-gold'}`}>
      <p className="font-semibold">⚠ {meter.text} ({meter.percent}%)</p>
      <Bar meter={meter} />
      <p className="text-cream/80">{meter.hint}</p>
      <Link href="/account#storage" className="inline-flex items-center font-semibold underline underline-offset-4 touch:min-h-11">Ayusin sa Account</Link>
    </div>
  );
}

// The Account page's card: the meter and how long downloaded videos stay.
export async function StorageCard() {
  const { meter, keep } = await readMeter(await createClient());
  return (
    <section id="storage" className="card scroll-mt-20 space-y-4" aria-labelledby="storage-title">
      <h2 id="storage-title" className="font-serif text-lg font-bold text-gold"><span aria-hidden="true">💾 </span>Storage sa cloud</h2>
      {meter ? (
        <div className="space-y-2">
          <p className="text-sm font-semibold">{meter.text}</p>
          <Bar meter={meter} />
          {meter.hint && <p role="alert" className={`text-sm ${meter.level === 'full' ? 'text-[#f0a49b]' : 'text-gold'}`}>⚠ {meter.hint}</p>}
        </div>
      ) : <p className="text-sm text-cream/60">Hindi makuha ngayon kung gaano karami ang nagamit.</p>}
      <KeepDaysForm keep={keepValue(keep)} />
    </section>
  );
}

// Under a finished reel's download buttons, once the owner has downloaded or shared it: when the video leaves the cloud.
export function KeepNote({ downloadedAt, keep }: { downloadedAt: string | null; keep: number | null }) {
  const note = keepNote(downloadedAt, keep);
  return note ? <p className="text-xs text-cream/55">☁️ {note}</p> : null;
}

// A finished reel whose video the PC took out of the cloud: what happened, and the way back.
export function VideoRemoved({ id, video, thumb }: { id: string; video: StoredVideo; thumb?: string }) {
  const asked = !!video.restore_requested_at;
  return (
    <div className="card space-y-4">
      <div className="grid grid-cols-[5.5rem_1fr] items-start gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing */}
        {thumb ? <img src={thumb} alt="Thumbnail" className="aspect-[9/16] w-full rounded-xl object-cover" />
          : <div className="aspect-[9/16] w-full rounded-xl bg-black/40" />}
        <div className="min-w-0 space-y-2">
          <p className="font-semibold"><span aria-hidden="true">☁️ </span>{removedText(video.downloaded_at)}</p>
          <p className="text-sm text-cream/60">
            May kopya pa nito sa PC mo. Kung kailangan mo ulit ang video, pindutin ang “Ibalik ang video” at ilalagay ito ulit ng PC sa cloud.
          </p>
        </div>
      </div>
      {asked ? (
        <div className="space-y-1">
          <p className="flex items-center gap-3 text-sm" role="status">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-gold border-t-transparent" />
            Ibinabalik ng PC ang video… Kailangang naka-on ang PC. Mag-a-update ang page na ito.
          </p>
          <AutoRefresh every={10_000} />
        </div>
      ) : (
        <ActionButton action={requestRestore.bind(null, id)} className="btn-gold w-full sm:w-auto">Ibalik ang video</ActionButton>
      )}
      {!asked && video.restore_error && <p role="alert" className="text-sm text-[#f0a49b]">{video.restore_error}</p>}
    </div>
  );
}
