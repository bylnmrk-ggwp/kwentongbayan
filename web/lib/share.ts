// "I-share sa Facebook": on an Android phone, the reel's mp4 goes straight to the phone's share sheet (the Web Share
// API with files), where the owner picks Facebook (or Reels or Stories), with no download and upload in between. The
// caption and hashtags are copied first, to paste in Facebook. Where a browser can't share a video file (a computer,
// an old browser), the button stays hidden and the download button is there as before.
import type { Post } from '@/lib/reel';

// The post kit's caption and hashtags, as the "Copy caption and hashtags" button copies them.
export function shareCaption(post: Pick<Post, 'caption' | 'hashtags'> | null | undefined): string {
  if (!post) return '';
  const tags = (post.hashtags ?? []).join(' ');
  return [post.caption?.trim(), tags].filter(Boolean).join('\n\n');
}

type ShareNav = {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

// Whether this browser can share an mp4 file, on a touch screen (a phone's share sheet has Facebook; a computer's
// doesn't, and it has the download).
export function canShareVideo(nav: ShareNav | undefined, touch: boolean): boolean {
  if (!touch || typeof nav?.canShare !== 'function' || typeof nav.share !== 'function') return false;
  try {
    return nav.canShare({ files: [new File([], 'reel.mp4', { type: 'video/mp4' })] });
  } catch {
    return false;
  }
}

// shared:      the owner picked an app and sent it there
// cancelled:   they closed the share sheet
// need-tap:    the video took long enough to load that the browser wants a fresh tap before it opens the sheet
// unsupported: this browser can't share this file after all (the download is the way)
// failed:      anything else, with the browser's reason
export type ShareResult = 'shared' | 'cancelled' | 'need-tap' | 'unsupported' | 'failed';

export const SHARE_TEXT = {
  copied: 'Nakopya na ang caption — i-paste mo sa Facebook',
  notCopied: 'Hindi nakopya ang caption: kopyahin ito sa ibaba bago i-post.',
  needTap: 'Handa na ang video. I-tap ulit para buksan ang share.',
  unsupported: 'Hindi ma-share ng phone na ito ang video. I-download na lang ito.',
  failed: 'Hindi na-share ang video.',
};

// Copies the caption, then opens the share sheet with the video. Must run from a tap: the browser opens the sheet only
// then.
export async function shareVideo({ blob, fileName, caption, nav }: { blob: Blob; fileName: string; caption: string; nav: ShareNav }):
  Promise<{ result: ShareResult; copied: boolean; error?: string }> {
  const file = new File([blob], fileName, { type: 'video/mp4' });
  const data: ShareData = { files: [file] };
  let ok = false;
  try {
    ok = !!nav.canShare?.(data) && typeof nav.share === 'function';
  } catch {
    ok = false;
  }
  if (!ok) return { result: 'unsupported', copied: false };
  let copied = false;
  if (caption && nav.clipboard) {
    try {
      await nav.clipboard.writeText(caption);
      copied = true;
    } catch {
      copied = false;
    }
  }
  try {
    await nav.share!(data);
    return { result: 'shared', copied };
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === 'AbortError') return { result: 'cancelled', copied };
    if (name === 'NotAllowedError') return { result: 'need-tap', copied };
    return { result: 'failed', copied, error: (e as Error)?.message ?? String(e) };
  }
}

// Downloads a whole reel.mp4 from its signed link into memory, for sharing, with how many bytes have come so far for
// the loading bar. `total` is the size the server gives, or 0 when it doesn't.
export async function fetchVideo(url: string,
  { signal, onBytes, get = (u, init) => fetch(u, init) }:
  { signal?: AbortSignal; onBytes?: (got: number, total: number) => void; get?: (url: string, init: RequestInit) => Promise<Response> } = {}): Promise<Blob> {
  const res = await get(url, { signal });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.byteLength;
    onBytes?.(got, total);
  }
  if (total && got !== total) throw new Error(`the video stopped at ${got} of ${total} bytes`);
  return new Blob(chunks, { type: 'video/mp4' });
}
