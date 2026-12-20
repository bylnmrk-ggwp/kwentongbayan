'use client';
import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { fetchPieces, type Pieces } from '@/lib/pieces';

// Where the reel page gets its video. 'whole': one signed link to play and one to download, as every reel had before.
// 'pieces': a video too big for one upload (lib/pieces.ts), downloaded here piece by piece and joined into one mp4,
// whose link in this browser plays it and downloads it under the same file name as a whole one.
export type VideoSource =
  | { kind: 'whole'; play?: string; download?: string }
  | { kind: 'pieces'; id: string; urls: string[]; list: Pieces; fileName: string };

type Video = { play?: string; download?: string; fileName?: string; got?: number; total?: number; failed?: boolean; retry?: () => void;
  blob?: Blob; saved?: () => void };
const VideoContext = createContext<Video>({});

// The video as the share button (ShareButton.tsx) needs it: the joined pieces' blob, when there are pieces, and
// `saved`, to say the owner downloaded or shared it (the storage cleanup counts from then).
export const useReelVideo = () => useContext(VideoContext);

type Joined = { url?: string; got: number; failed?: boolean; blob?: Blob };

// Downloads and joins the pieces once per reel: a page refresh that signs new links doesn't start it over. The joined
// video's link is let go when the page closes or the reel changes, so the browser frees its memory.
function useJoined(source: VideoSource): Joined & { retry: () => void } {
  const [joined, setJoined] = useState<Joined>({ got: 0 });
  const [attempt, setAttempt] = useState(0);
  const pieces = source.kind === 'pieces' ? source : null;
  const key = pieces ? `${pieces.id}:${pieces.list.size}` : '';
  const current = useEffectEvent(() => pieces);
  useEffect(() => {
    const p = current();
    if (!p) return;
    const stop = new AbortController();
    let url: string | null = null, gone = false, shown = -1;
    const onBytes = (got: number) => {
      const percent = Math.floor((100 * got) / p.list.size);
      if (percent !== shown && !gone) {                 // about a hundred updates, not one for every chunk
        shown = percent;
        setJoined({ got });
      }
    };
    fetchPieces(p.urls, p.list, { signal: stop.signal, onBytes }).then(video => {
      url = URL.createObjectURL(video);
      if (gone) URL.revokeObjectURL(url);
      else setJoined({ url, got: p.list.size, blob: video });
    }, () => {
      if (!gone) setJoined(j => ({ ...j, failed: true }));
    });
    return () => {
      gone = true;
      stop.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, attempt]);
  return { ...joined, retry: () => { setJoined({ got: 0 }); setAttempt(a => a + 1); } };
}

// Holds the reel's video for the player and the download button inside it. `onSaved` runs when the owner downloads
// or shares the video.
export function ReelVideo({ source, children, onSaved }: { source: VideoSource; children: ReactNode; onSaved?: () => unknown }) {
  const joined = useJoined(source);
  const saved = onSaved && (() => { void Promise.resolve(onSaved()).catch(() => {}); });
  const value: Video = source.kind === 'whole'
    ? { play: source.play, download: source.download, saved }
    : { play: joined.url, download: joined.url, fileName: source.fileName, got: joined.got, total: source.list.size,
      failed: joined.failed, retry: joined.retry, blob: joined.blob, saved };
  return <VideoContext.Provider value={value}>{children}</VideoContext.Provider>;
}

const mb = (bytes: number) => Math.round(bytes / 1e6);

// `frame` is the reel's own shape (lib/reel.ts frameClass): 9:16, or the 16:9 or 4:5 it was made in.
export function VideoPlayer({ poster, frame = 'aspect-[9/16]' }: { poster?: string; frame?: string }) {
  const v = useContext(VideoContext);
  if (v.play || v.total === undefined) {
    return (
      <video src={v.play} controls playsInline preload="metadata" poster={poster}
        className={`${frame} w-full rounded-xl bg-black object-contain`} />
    );
  }
  const percent = Math.min(100, Math.floor((100 * (v.got ?? 0)) / Math.max(1, v.total)));
  return (
    <div className={`relative ${frame} w-full overflow-hidden rounded-xl bg-black`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing */}
      {poster && <img src={poster} alt="" className="h-full w-full object-cover opacity-30" />}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center" aria-live="polite">
        {v.failed ? (
          <>
            <p role="alert" className="text-sm text-[#f0a49b]">Hindi nakuha ang buong video.</p>
            <button type="button" onClick={v.retry} className="btn-gold">Subukan ulit</button>
            <p className="text-xs text-cream/60">Kung ayaw pa rin, i-reload ang page.</p>
          </>
        ) : (
          <>
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-gold border-t-transparent" />
            <p className="text-sm font-semibold">Kinukuha ang video… {percent}%</p>
            <div role="progressbar" aria-label="Kinukuha ang video" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
              className="h-1.5 w-3/4 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-gold" style={{ width: `${percent}%` }} />
            </div>
            <p className="text-xs text-cream/60">{mb(v.got ?? 0)} / {mb(v.total)} MB</p>
          </>
        )}
      </div>
    </div>
  );
}

export function VideoDownload() {
  const v = useContext(VideoContext);
  if (v.download || v.total === undefined) return <a href={v.download} download={v.fileName} onClick={v.saved} className="btn-gold"><Download aria-hidden="true" className="icon" />Download video</a>;
  return (
    <span aria-disabled="true" className="btn-gold cursor-wait opacity-50">
      <Download aria-hidden="true" className="icon" />Download video {v.failed ? '' : '(hinihintay…)'}
    </span>
  );
}
