import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { cloudNote, fetchNote, keepDays, keepNote, keepValue, onPcText, pcFileText, pcLine, storageMeter, type Meter, type PcLine,
  type PcNumbers, type StoredVideo } from '@/lib/storage';
import { requestRestore } from '@/app/video-actions';
import { ActionButton } from '@/components/ActionButton';
import { AutoRefresh } from '@/components/AutoRefresh';
import { KeepDaysForm } from '@/components/KeepDaysForm';
import { PcStatus } from '@/components/PcStatus';

// Where the videos are (lib/storage.ts): on the PC for good, in the cloud for a while.

type Supabase = Awaited<ReturnType<typeof createClient>>;

// The owner's cleanup setting: the days a downloaded video stays in the cloud.
export async function readKeepDays(supabase: Supabase): Promise<number> {
  const { data, error } = await supabase.from('studio_settings').select('keep_video_days').maybeSingle();
  return keepDays(error ? null : data);
}

// The PC's folder and the cloud's budget, as the worker last said them. null before the PC has (or before the
// database has the columns).
export async function readPc(supabase: Supabase): Promise<PcNumbers | null> {
  const { data, error } = await supabase.from('worker_status').select('pc_folder,pc_videos,pc_bytes,pc_free,cloud_budget').maybeSingle();
  return error || !data ? null : (data as PcNumbers);
}

async function readMeter(supabase: Supabase): Promise<{ meter: Meter | null; pc: PcNumbers | null }> {
  const [used, pc] = await Promise.all([supabase.rpc('storage_used'), readPc(supabase)]);
  return { meter: storageMeter(used.error || used.data === null ? null : Number(used.data), pc?.cloud_budget ?? null), pc };
}

const tone = { ok: 'bg-emerald-400', warn: 'bg-gold', full: 'bg-banig' } as const;

function Bar({ meter }: { meter: Meter }) {
  return (
    <div role="meter" aria-label="Nagamit na storage sa cloud" aria-valuemin={0} aria-valuemax={100} aria-valuenow={meter.percent}
      aria-valuetext={meter.text} className="h-2 w-full overflow-hidden rounded-full bg-white/15">
      <div className={`h-full rounded-full ${tone[meter.level]}`} style={{ width: `${Math.max(1, meter.percent)}%` }} />
    </div>
  );
}

// "Pansamantala sa cloud: 90 MB sa 1 GB" with the amount kept on one line on a narrow phone.
function Amount({ text }: { text: string }) {
  const at = text.lastIndexOf(': ');
  return at < 0 ? text : <>{text.slice(0, at + 2)}<span className="whitespace-nowrap">{text.slice(at + 2)}</span></>;
}

function LowDisk({ pc }: { pc: PcLine }) {
  return (
    <div role="alert" className="space-y-1 rounded-lg border border-gold/50 bg-gold/10 p-3 text-sm text-gold">
      <p className="font-semibold">⚠ {pc.text}</p>
      <p className="text-cream/80">{pc.hint}</p>
    </div>
  );
}

// On the reel list: the cloud with a thin bar, and the PC; a warning when the cloud is filling up or the PC's drive is low.
export async function StorageLine() {
  const { meter, pc: numbers } = await readMeter(await createClient());
  const pc = pcLine(numbers);
  if (!meter && !pc) return null;
  return (
    <div className="space-y-2">
      {meter && (meter.level === 'ok' ? (
        <Link href="/account#storage" className="flex items-center gap-3 rounded-lg text-sm text-cream/60 hover:text-gold touch:min-h-11">
          <span className="min-w-0"><span aria-hidden="true">☁️ </span><Amount text={meter.text} /></span>
          <span className="ml-auto w-16 shrink-0 sm:ml-0 sm:w-40"><Bar meter={meter} /></span>
        </Link>
      ) : (
        <div role="alert" className={`space-y-2 rounded-lg border p-3 text-sm ${meter.level === 'full' ? 'border-banig bg-banig/20 text-[#f0a49b]' : 'border-gold/50 bg-gold/10 text-gold'}`}>
          <p className="font-semibold">⚠ {meter.text} ({meter.percent}%)</p>
          <Bar meter={meter} />
          <p className="text-cream/80">{meter.hint}</p>
          <Link href="/account#storage" className="inline-flex items-center font-semibold underline underline-offset-4 touch:min-h-11">Tingnan sa Account</Link>
        </div>
      ))}
      {pc && (pc.low ? <LowDisk pc={pc} /> : (
        <Link href="/account#storage" className="flex items-center rounded-lg text-sm text-cream/60 hover:text-gold touch:min-h-11">
          <span className="min-w-0"><span aria-hidden="true">💻 </span>{pc.text}</span>
        </Link>
      ))}
    </div>
  );
}

// The Account page's card: the PC (where the videos live), the cloud (where they pass through), and how long a
// downloaded video stays there.
export async function StorageCard() {
  const supabase = await createClient();
  const [{ meter, pc: numbers }, keep] = await Promise.all([readMeter(supabase), readKeepDays(supabase)]);
  const pc = pcLine(numbers);
  return (
    <section id="storage" className="card scroll-mt-20 space-y-5" aria-labelledby="storage-title">
      <h2 id="storage-title" className="font-serif text-lg font-bold text-gold"><span aria-hidden="true">💾 </span>Saan nakatago ang mga video</h2>

      <div className="space-y-2">
        <h3 className="font-semibold"><span aria-hidden="true">💻 </span>Sa PC mo: dito talaga nakatago</h3>
        {pc ? (
          <>
            {pc.low ? <LowDisk pc={pc} /> : <p className="text-sm">{pc.text}</p>}
            <p className="text-sm text-cream/60 wrap-anywhere">
              Bawat tapos na video, kasama ang thumbnail at caption, ay nasa folder na <span className="font-semibold text-cream/85">{pc.folder ?? 'Kwentong Bayan Videos'}</span>.
              Hindi ito binubura ng PC.
            </p>
          </>
        ) : (
          <p className="text-sm text-cream/60">
            Bawat tapos na video ay kinokopya ng PC sa folder na Kwentong Bayan Videos sa Desktop. Lalabas dito ang bilang pagbukas ng PC.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold"><span aria-hidden="true">☁️ </span>Sa cloud: pansamantala lang</h3>
        {meter ? (
          <>
            <p className="text-sm">{meter.text}</p>
            <Bar meter={meter} />
            {meter.hint && <p role="alert" className={`text-sm ${meter.level === 'full' ? 'text-[#f0a49b]' : 'text-gold'}`}>⚠ {meter.hint}</p>}
          </>
        ) : <p className="text-sm text-cream/60">Hindi makuha ngayon kung gaano karami ang nasa cloud.</p>}
        <p className="text-sm text-cream/60">{cloudNote(numbers?.cloud_budget)}</p>
      </div>

      <KeepDaysForm keep={keepValue(keep)} />
    </section>
  );
}

// Under a finished reel's download buttons: when the video leaves the cloud, and where the PC's copy is.
export function KeepNote({ downloadedAt, keep, pcFile, folder }: {
  downloadedAt: string | null; keep: number; pcFile?: string | null; folder?: string | null;
}) {
  const where = pcFileText(pcFile, folder);
  return (
    <div className="space-y-1 text-xs text-cream/55">
      <p><span aria-hidden="true">☁️ </span>{keepNote(downloadedAt, keep)}</p>
      {where && <p className="wrap-anywhere"><span aria-hidden="true">💻 </span>Nasa PC: {where}</p>}
    </div>
  );
}

// A finished reel whose video is only on the PC: where it is, and "Kunin mula sa PC" to have it in the cloud again.
export function VideoOnPc({ id, video, thumb, keep, folder }: {
  id: string; video: StoredVideo; thumb?: string; keep: number; folder?: string | null;
}) {
  const asked = !!video.restore_requested_at;
  const where = pcFileText(video.pc_file, folder);
  return (
    <div className="card space-y-4">
      <div className="grid grid-cols-[5.5rem_1fr] items-start gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing */}
        {thumb ? <img src={thumb} alt="Thumbnail" className="aspect-[9/16] w-full rounded-xl object-cover" />
          : <div className="aspect-[9/16] w-full rounded-xl bg-black/40" />}
        <div className="min-w-0 space-y-2">
          <p className="font-semibold"><span aria-hidden="true">💻 </span>Nasa PC mo ang video na ito.</p>
          <p className="text-sm text-cream/70">{onPcText(video.downloaded_at)}</p>
          {where && <p className="text-xs text-cream/55 wrap-anywhere">{where}</p>}
        </div>
      </div>
      {!asked && video.restore_error && <p role="alert" className="text-sm text-[#f0a49b]">{video.restore_error}</p>}
      {asked ? (
        <div className="space-y-2">
          <p className="flex items-center gap-3 text-sm" role="status">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-gold border-t-transparent" />
            Ipinapadala ng PC ang video sa cloud… Ilang minuto lang ito habang naka-on ang PC. Mag-a-update ang page na ito.
          </p>
          <PcStatus forVideo />
          <AutoRefresh every={10_000} />
        </div>
      ) : (
        <div className="space-y-2">
          <ActionButton action={requestRestore.bind(null, id)} className="btn-gold w-full sm:w-auto">Kunin mula sa PC</ActionButton>
          <p className="text-xs text-cream/55">{fetchNote(keep)}</p>
          <PcStatus forVideo />
        </div>
      )}
    </div>
  );
}
