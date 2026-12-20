'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Paperclip, SendHorizontal, X } from 'lucide-react';
import { codeUploads, sendCode } from '@/app/code-actions';
import { FILE_MAX_BYTES, MAX_FILES, PROMPT_MAX, fileKind, filesProblem, type CodeKind } from '@/lib/code';
import { formatBytes } from '@/lib/storage';
import { FileIcon } from '@/components/CodeFiles';

// A file picked to send: a picture's preview, and once uploaded, where it went in the bucket, so sending again after
// a refusal doesn't upload a video twice.
type Picked = { file: File; url: string | null; path?: string };

// Puts one file in the bucket by its signed upload link (app/code-actions.ts codeUploads), straight from the phone,
// telling `onBytes` how far it has gone. XMLHttpRequest, not fetch: only it tells an upload's progress.
function upload(url: string, file: File, type: string, onBytes: (n: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('content-type', type);
    xhr.upload.onprogress = e => onBytes(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(file);
  });
}

// What the box asks and shows as an example, for a change to the studio and for a web app of the owner's own.
const ASK: Record<CodeKind, { label: string; example: string; reply: string; hint: string }> = {
  studio: {
    label: 'Ano ang gusto mong baguhin sa studio?',
    example: 'Hal. Gawing mas malaki ang button na Bagong reel sa phone, at lagyan ng kulay ginto.',
    reply: 'Hal. Ayusin mo ang test na pumalya, tapos i-push.',
    hint: 'Gagawin ito ni Claude Code sa PC mo, susuriin (tests at build), at ipu-push sa main. Makikita mo rito ang bawat hakbang habang ginagawa.',
  },
  app: {
    label: 'Anong web app ang gagawin?',
    example: 'Hal. Gumawa ng to-do list app na gumagana sa phone, may dark mode, at naaalala ang listahan kahit isara.',
    reply: 'Hal. Dagdagan ng button na pambura ng lahat, at gawing asul ang kulay.',
    hint: 'Gagawin ito ni Claude Code sa sariling folder sa PC mo, hiwalay sa studio (walang ipu-push). Pagkatapos, may button para i-download ang code bilang ZIP.',
  },
};

// The box at the bottom of a conversation (with `thread`, of its `kind`), or for a new one, which asks first whether it
// is a change to the studio or a new web app: the words, up to ten files of any kind (a screenshot of what to fix, a
// video, a ZIP of code, a document), and Ipadala. The files go up first, straight to the bucket with a progress bar,
// then the message that names them. Ctrl+Enter sends from a keyboard; on a phone, Enter is a new line.
export function CodeComposer({ thread, kind: threadKind = 'studio' }: { thread?: string; kind?: CodeKind }) {
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<CodeKind>('studio');
  const kind = thread ? threadKind : picked;
  const ask = ASK[kind];
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Picked[]>([]);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<number | null>(null);    // bytes uploaded so far, while the files go up
  const picker = useRef<HTMLInputElement>(null);
  // The previews' blob: links are let go when the page closes.
  const urls = useRef<string[]>([]);
  useEffect(() => { urls.current = files.flatMap(p => p.url ?? []); }, [files]);
  useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), []);
  const busy = pending || sent !== null;

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const room = MAX_FILES - files.length;
    const more = [...list].slice(0, Math.max(0, room))
      .map(file => ({ file, url: fileKind(file.name) === 'image' ? URL.createObjectURL(file) : null }));
    const all = [...files, ...more];
    setError(list.length > room ? `Hanggang ${MAX_FILES} file lang sa isang mensahe.` : filesProblem(all.map(p => p.file.size)) ?? '');
    setFiles(all);
    if (picker.current) picker.current.value = '';
  };
  const remove = (i: number) => setFiles(old => {
    if (old[i].url) URL.revokeObjectURL(old[i].url!);
    return old.filter((_, j) => j !== i);
  });

  // The files not yet in the bucket go up, a signed link each; then the message. A new conversation opens its page, a
  // sent reply empties the box, a refused one keeps the words and files (what went up stays up for the next try).
  const send = async () => {
    if (busy) return;
    const tooBig = filesProblem(files.map(p => p.file.size));
    if (tooBig) { setError(tooBig); return; }
    if (!text.trim()) { setError(kind === 'app' ? 'Isulat muna ang web app na gusto mo.' : 'Isulat muna ang gusto mong baguhin.'); return; }
    setError('');
    let list = files;
    const todo = list.flatMap((p, i) => p.path ? [] : [i]);
    if (todo.length) {
      let done = list.reduce((a, p) => a + (p.path ? p.file.size : 0), 0);
      setSent(done);
      try {
        const got = await codeUploads(todo.map(i => ({ name: list[i].file.name, size: list[i].file.size })));
        if ('error' in got) { setError(got.error); return; }
        for (const [n, i] of todo.entries()) {
          const slot = got.slots[n], file = list[i].file;
          await upload(slot.url, file, slot.type, b => setSent(done + b));
          done += file.size;
          list = list.map((p, j) => j === i ? { ...p, path: slot.path } : p);
          setFiles(list);
        }
      } catch {
        setError('Hindi na-upload ang file (baka nawala ang internet). Pindutin ulit ang Ipadala.');
        return;
      } finally {
        setSent(null);
      }
    }
    const form = new FormData();
    form.set('prompt', text);
    if (thread) form.set('thread', thread);
    else form.set('kind', kind);
    for (const p of list) form.append('files', p.path!);
    start(async () => {
      const result = await sendCode(null, form);
      if (result?.error) {
        setError(result.error);
        if (result.reupload) setFiles(old => old.map(p => ({ ...p, path: undefined })));
        return;
      }
      setText('');
      setFiles(old => { old.forEach(p => p.url && URL.revokeObjectURL(p.url)); return []; });
    });
  };
  const total = files.reduce((a, p) => a + p.file.size, 0);
  return (
    <form onSubmit={e => { e.preventDefault(); send(); }} className="card space-y-3">
      {!thread && (
        <div role="radiogroup" aria-label="Para saan ang mensahe" className="seg w-fit">
          {(['studio', 'app'] as const).map(k => (
            <label key={k} className="chip">
              <input type="radio" name="kind" value={k} checked={picked === k} onChange={() => setPicked(k)} disabled={busy} className="sr-only" />
              {k === 'studio' ? 'Baguhin ang studio' : 'Bagong web app'}
            </label>
          ))}
        </div>
      )}
      <label htmlFor={thread ? 'reply' : 'prompt'} className="label">
        {thread ? 'Mag-reply kay Claude' : ask.label}
      </label>
      <textarea id={thread ? 'reply' : 'prompt'} value={text} onChange={e => setText(e.target.value)} maxLength={PROMPT_MAX} rows={thread ? 3 : 5}
        onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }}
        placeholder={thread ? ask.reply : ask.example}
        className="field min-h-24 resize-y" aria-describedby="code-hint" disabled={busy} />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Mga file na ipapadala">
          {files.map((p, i) => (
            <li key={`${p.file.name}-${p.file.size}-${p.file.lastModified}-${i}`} className="relative">
              {p.url ? (
                // a preview of a picture on this phone: next/image has nothing to optimise in a blob: URL
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt={p.file.name} className="h-20 w-20 rounded-lg border border-white/15 object-cover" />
              ) : (
                <span className={`flex h-20 w-36 flex-col justify-center gap-1 rounded-lg border bg-white/5 px-2.5 text-xs ${p.file.size > FILE_MAX_BYTES ? 'border-[#f0a49b]' : 'border-white/15'}`}>
                  <FileIcon name={p.file.name} className="size-5 text-gold" />
                  <span className="line-clamp-2 break-all text-cream/85">{p.file.name}</span>
                  <span className="text-cream/50">{formatBytes(p.file.size)}</span>
                </span>
              )}
              <button type="button" onClick={() => remove(i)} disabled={busy} aria-label={`Alisin ang ${p.file.name}`}
                className="absolute -top-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-night text-sm text-cream/80 ring-1 ring-white/20 hover:text-gold touch:h-9 touch:w-9"><X aria-hidden="true" className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {sent !== null && (
        <div role="status" className="space-y-1">
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${total ? Math.min(100, (sent / total) * 100) : 0}%` }} />
          </div>
          <p className="text-xs text-cream/60">Ina-upload ang mga file: {formatBytes(sent)} sa {formatBytes(total)}</p>
        </div>
      )}
      <input ref={picker} type="file" multiple hidden onChange={e => add(e.target.files)} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn-gold">{busy ? (sent !== null ? 'Ina-upload…' : 'Ipinapadala…') : <>Ipadala<SendHorizontal aria-hidden="true" className="icon" /></>}</button>
        <button type="button" onClick={() => picker.current?.click()} disabled={busy || files.length >= MAX_FILES} className="btn-ghost">
          <Paperclip aria-hidden="true" className="icon" />{`File${files.length ? ` (${files.length}/${MAX_FILES})` : ''}`}
        </button>
      </div>
      <p id="code-hint" className="text-xs text-cream/50">
        {ask.hint} Puwedeng maglakip ng larawan, video, ZIP o dokumento (hanggang {MAX_FILES} file, 50 MB bawat isa), at puwede ring magpadala si Claude ng file pabalik.
      </p>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </form>
  );
}
