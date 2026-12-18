'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Check, Share2 } from 'lucide-react';
import { useReelVideo } from '@/components/ReelVideo';
import { SHARE_TEXT, canShareVideo, fetchVideo, shareVideo } from '@/lib/share';

// Whether this phone can share an mp4 to its apps, read once: it doesn't change while the page is open. A computer, or
// a browser without file sharing, never shows the button (the download is there).
let shareable: boolean | undefined;
const canShareHere = () => (shareable ??= canShareVideo(navigator, matchMedia('(pointer: coarse)').matches));
const never = () => () => {};

type Phase =
  | { kind: 'idle' }
  | { kind: 'loading'; percent: number | null }
  | { kind: 'ready' }                        // loaded; the browser wants a fresh tap to open the share sheet
  | { kind: 'busy' };

// "I-share sa Facebook" (lib/share.ts): copies the caption and hashtags, then hands the reel's mp4 to the phone's share
// sheet, where the owner picks Facebook. A video in pieces is the one the page already joined; a whole one is fetched
// once, with its progress shown. A share that went through counts as a download for the storage cleanup.
export function ShareButton({ caption, fileName }: { caption: string; fileName: string }) {
  const v = useReelVideo();
  const able = useSyncExternalStore(never, canShareHere, () => false);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [note, setNote] = useState<{ text: string; alert?: boolean } | null>(null);
  const [shared, setShared] = useState(false);
  const fetched = useRef<Blob | null>(null);
  if (!able) return null;

  const pieces = v.total !== undefined;
  const waiting = pieces && !v.blob;            // the page is still joining the pieces (its bar is on the player)

  async function open(blob: Blob) {
    setPhase({ kind: 'busy' });
    const { result, copied, error } = await shareVideo({ blob, fileName, caption, nav: navigator });
    if (result === 'need-tap') {
      setPhase({ kind: 'ready' });
      setNote({ text: SHARE_TEXT.needTap });
      return;
    }
    setPhase({ kind: 'idle' });
    if (result === 'unsupported') return setNote({ text: SHARE_TEXT.unsupported, alert: true });
    if (result === 'failed') return setNote({ text: `${SHARE_TEXT.failed} ${error ?? ''}`.trim(), alert: true });
    if (result === 'shared') {
      setShared(true);
      v.saved?.();
    }
    setNote(caption ? { text: copied ? SHARE_TEXT.copied : SHARE_TEXT.notCopied, alert: !copied } : null);
  }

  async function tap() {
    if (phase.kind === 'loading' || phase.kind === 'busy') return;
    const ready = v.blob ?? fetched.current;
    if (ready) return open(ready);
    if (!v.play) return;
    setNote(null);
    setPhase({ kind: 'loading', percent: 0 });
    try {
      fetched.current = await fetchVideo(v.play, {
        onBytes: (got, total) => setPhase({ kind: 'loading', percent: total ? Math.min(100, Math.floor((100 * got) / total)) : null }),
      });
    } catch {
      setPhase({ kind: 'idle' });
      setNote({ text: 'Hindi nakuha ang video. Subukan ulit.', alert: true });
      return;
    }
    await open(fetched.current);
  }

  const loading = phase.kind === 'loading' ? phase : null;
  const label = waiting ? `I-share sa Facebook ${v.failed ? '' : '(hinihintay ang video…)'}`
    : loading ? `Kinukuha ang video… ${loading.percent === null ? '' : `${loading.percent}%`}`
    : phase.kind === 'ready' ? 'Handa na: i-tap para i-share'
    : phase.kind === 'busy' ? 'Binubuksan ang share…'
    : shared ? 'I-share ulit sa Facebook' : 'I-share sa Facebook';

  return (
    <div className="space-y-2 sm:basis-full">
      <button type="button" onClick={tap} disabled={waiting || !!loading || phase.kind === 'busy'} aria-busy={!!loading || undefined}
        className="btn w-full bg-[#1877f2] text-white hover:bg-[#3b8cf5] sm:w-auto">
        <Share2 aria-hidden="true" className="icon" />{label.trim()}
      </button>
      {loading && (
        <div role="progressbar" aria-label="Kinukuha ang video" aria-valuemin={0} aria-valuemax={100} aria-valuenow={loading.percent ?? undefined}
          className="h-1.5 w-full overflow-hidden rounded-full bg-white/15 sm:max-w-xs">
          <div className={`h-full rounded-full bg-[#1877f2] ${loading.percent === null ? 'w-1/3 animate-pulse' : ''}`}
            style={loading.percent === null ? undefined : { width: `${loading.percent}%` }} />
        </div>
      )}
      {note && <p role={note.alert ? 'alert' : 'status'} className={`text-sm ${note.alert ? 'text-[#f0a49b]' : 'text-emerald-300'}`}>{!note.alert && <Check aria-hidden="true" className="icon mr-1" />}{note.text}</p>}
    </div>
  );
}
