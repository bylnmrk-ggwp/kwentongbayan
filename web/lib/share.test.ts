// node --test lib/share.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHARE_TEXT, canShareVideo, fetchVideo, shareCaption, shareVideo } from './share.ts';

const POST = { caption: 'Alam mo ba kung bakit may mata ang pinya?\n\nI-comment mo!', hashtags: ['#KwentongBayan', '#Alamat'] };
const VIDEO = new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], { type: 'video/mp4' });

test('the caption and hashtags, as they are pasted in Facebook', () => {
  assert.equal(shareCaption(POST), 'Alam mo ba kung bakit may mata ang pinya?\n\nI-comment mo!\n\n#KwentongBayan #Alamat');
  assert.equal(shareCaption({ caption: 'Lang caption', hashtags: [] }), 'Lang caption');
  assert.equal(shareCaption(null), '');
  assert.equal(SHARE_TEXT.copied, 'Nakopya na ang caption — i-paste mo sa Facebook');
});

// A phone's navigator: canShare, share and the clipboard, recording what happens in order.
function fakeNav({ can = true, shareError = null as Error | null, clipboardError = false } = {}) {
  const calls: string[] = [];
  const shared: ShareData[] = [];
  const nav = {
    canShare: (d: ShareData) => { calls.push(`canShare ${d.files?.map(f => `${f.name}:${f.type}`).join(',')}`); return can; },
    share: async (d: ShareData) => { calls.push('share'); shared.push(d); if (shareError) throw shareError; },
    clipboard: { writeText: async (t: string) => { calls.push(`copy ${t.length}`); if (clipboardError) throw new Error('denied'); } },
  };
  return { nav, calls, shared };
}
const named = (name: string) => Object.assign(new Error(name), { name });

test('only a phone that can share an mp4 shows the button; a computer has the download', () => {
  assert.equal(canShareVideo(fakeNav().nav, true), true);
  assert.equal(canShareVideo(fakeNav().nav, false), false, 'a computer (no touch screen)');
  assert.equal(canShareVideo(fakeNav({ can: false }).nav, true), false, 'a browser that cannot share files');
  assert.equal(canShareVideo({}, true), false, 'no Web Share at all');
  assert.equal(canShareVideo(undefined, true), false);
  assert.equal(canShareVideo({ canShare: () => { throw new TypeError('bad'); }, share: async () => {} }, true), false);
});

test('sharing copies the caption first, then opens the share sheet with the mp4', async () => {
  const f = fakeNav();
  const r = await shareVideo({ blob: VIDEO, fileName: 'alamat-ng-pinya.mp4', caption: shareCaption(POST), nav: f.nav });
  assert.deepEqual(r, { result: 'shared', copied: true });
  assert.deepEqual(f.calls, ['canShare alamat-ng-pinya.mp4:video/mp4', `copy ${shareCaption(POST).length}`, 'share']);
  const file = f.shared[0].files![0];
  assert.equal(file.name, 'alamat-ng-pinya.mp4');
  assert.equal(file.type, 'video/mp4');
  assert.equal(file.size, VIDEO.size);
  assert.equal(f.shared[0].text, undefined, 'Facebook ignores text: the caption goes by the clipboard');
});

test('closing the share sheet, or a tap gone stale while the video loaded, is not an error', async () => {
  const cancel = fakeNav({ shareError: named('AbortError') });
  assert.deepEqual(await shareVideo({ blob: VIDEO, fileName: 'a.mp4', caption: 'c', nav: cancel.nav }), { result: 'cancelled', copied: true });
  const stale = fakeNav({ shareError: named('NotAllowedError') });
  assert.deepEqual(await shareVideo({ blob: VIDEO, fileName: 'a.mp4', caption: 'c', nav: stale.nav }), { result: 'need-tap', copied: true });
  const broken = fakeNav({ shareError: new Error('Share failed') });
  assert.deepEqual(await shareVideo({ blob: VIDEO, fileName: 'a.mp4', caption: 'c', nav: broken.nav }),
    { result: 'failed', copied: true, error: 'Share failed' });
});

test('a browser that cannot share this file copies and shares nothing; a clipboard that refuses still shares', async () => {
  const no = fakeNav({ can: false });
  assert.deepEqual(await shareVideo({ blob: VIDEO, fileName: 'a.mp4', caption: 'c', nav: no.nav }), { result: 'unsupported', copied: false });
  assert.deepEqual(no.calls, ['canShare a.mp4:video/mp4']);
  const noCopy = fakeNav({ clipboardError: true });
  assert.deepEqual(await shareVideo({ blob: VIDEO, fileName: 'a.mp4', caption: 'c', nav: noCopy.nav }), { result: 'shared', copied: false });
  const noCaption = fakeNav();
  await shareVideo({ blob: VIDEO, fileName: 'a.mp4', caption: '', nav: noCaption.nav });
  assert.ok(!noCaption.calls.some(c => c.startsWith('copy')));
});

// A signed link answering with the video in chunks.
function served(bytes: Uint8Array, { status = 200, length = bytes.length as number | null, cut = 0 } = {}) {
  return async () => new Response(new ReadableStream({
    start(c) {
      const end = bytes.length - cut;
      for (let i = 0; i < end; i += 3) c.enqueue(bytes.slice(i, Math.min(end, i + 3)));
      c.close();
    },
  }), { status, headers: length === null ? {} : { 'content-length': String(length) } });
}

test('a whole video is fetched for sharing with its progress, byte for byte', async () => {
  const bytes = new Uint8Array(10).map((_, i) => i * 7);
  const seen: [number, number][] = [];
  const blob = await fetchVideo('https://x.supabase.co/storage/v1/object/sign/reels/a/reel.mp4?token=t',
    { get: served(bytes), onBytes: (got, total) => seen.push([got, total]) });
  assert.equal(blob.type, 'video/mp4');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
  assert.deepEqual(seen, [[3, 10], [6, 10], [9, 10], [10, 10]]);
  const unknown: number[] = [];
  await fetchVideo('u', { get: served(bytes, { length: null }), onBytes: (_, total) => unknown.push(total) });
  assert.ok(unknown.every(t => t === 0), 'no size from the server: the bar just moves');
});

test('a video cut short or refused is never offered for sharing', async () => {
  const bytes = new Uint8Array(10);
  await assert.rejects(fetchVideo('u', { get: served(bytes, { cut: 4 }) }), /stopped at 6 of 10 bytes/);
  await assert.rejects(fetchVideo('u', { get: served(bytes, { status: 403 }) }), /HTTP 403/);
});
