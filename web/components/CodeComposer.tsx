'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Paperclip, SendHorizontal, X } from 'lucide-react';
import { sendCode } from '@/app/code-actions';
import { IMAGE_EDGE, MAX_IMAGES, PROMPT_MAX, imagesProblem, type CodeKind } from '@/lib/code';

type Picked = { file: File; url: string };

// A picture made smaller on the phone before it is sent (IMAGE_EDGE pixels on its long side, as a JPEG), so a photo of
// several MB goes up in a moment and stays small in the cloud. One the browser can't draw goes as it is; the server
// checks it either way.
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (blob) return new File([blob], 'larawan.jpg', { type: 'image/jpeg' });
  } catch {
    // not an image this browser can draw
  }
  return file;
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
// is a change to the studio or a new web app: the words, up to four pictures (a screenshot of what to fix, or a drawing
// of the app), and Ipadala. Ctrl+Enter sends from a keyboard; on a phone, Enter is a new line.
export function CodeComposer({ thread, kind: threadKind = 'studio' }: { thread?: string; kind?: CodeKind }) {
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<CodeKind>('studio');
  const kind = thread ? threadKind : picked;
  const ask = ASK[kind];
  const [text, setText] = useState('');
  const [pics, setPics] = useState<Picked[]>([]);
  const [error, setError] = useState('');
  const [shrinking, setShrinking] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  // The previews' blob: links are let go when the page closes.
  const urls = useRef<string[]>([]);
  useEffect(() => { urls.current = pics.map(p => p.url); }, [pics]);
  useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), []);

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setError('');
    const room = MAX_IMAGES - pics.length;
    if (list.length > room) setError(`Hanggang ${MAX_IMAGES} larawan lang sa isang mensahe.`);
    setShrinking(true);
    const files = await Promise.all([...list].slice(0, Math.max(0, room)).map(shrink));
    setShrinking(false);
    setPics(old => [...old, ...files.map(file => ({ file, url: URL.createObjectURL(file) }))]);
    if (picker.current) picker.current.value = '';
  };
  const remove = (i: number) => setPics(old => {
    URL.revokeObjectURL(old[i].url);
    return old.filter((_, j) => j !== i);
  });

  // A new conversation opens its page; a sent reply empties the box; a refused one keeps the words and pictures.
  const send = () => {
    const tooBig = imagesProblem(pics.map(p => p.file.size));
    if (tooBig) { setError(tooBig); return; }
    if (!text.trim()) { setError(kind === 'app' ? 'Isulat muna ang web app na gusto mo.' : 'Isulat muna ang gusto mong baguhin.'); return; }
    setError('');
    const form = new FormData();
    form.set('prompt', text);
    if (thread) form.set('thread', thread);
    else form.set('kind', kind);
    for (const p of pics) form.append('images', p.file);
    start(async () => {
      const result = await sendCode(null, form);
      if (result?.error) { setError(result.error); return; }
      setText('');
      setPics(old => { old.forEach(p => URL.revokeObjectURL(p.url)); return []; });
    });
  };
  return (
    <form onSubmit={e => { e.preventDefault(); send(); }} className="card space-y-3">
      {!thread && (
        <div role="radiogroup" aria-label="Para saan ang mensahe" className="seg w-fit">
          {(['studio', 'app'] as const).map(k => (
            <label key={k} className="chip">
              <input type="radio" name="kind" value={k} checked={picked === k} onChange={() => setPicked(k)} disabled={pending} className="sr-only" />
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
        className="field min-h-24 resize-y" aria-describedby="code-hint" disabled={pending} />
      {pics.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Mga larawang ipapadala">
          {pics.map((p, i) => (
            <li key={p.url} className="relative">
              {/* a preview of a picture on this phone: next/image has nothing to optimise in a blob: URL */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`Larawan ${i + 1}`} className="h-20 w-20 rounded-lg border border-white/15 object-cover" />
              <button type="button" onClick={() => remove(i)} disabled={pending} aria-label={`Alisin ang larawan ${i + 1}`}
                className="absolute -top-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-night text-sm text-cream/80 ring-1 ring-white/20 hover:text-gold touch:h-9 touch:w-9"><X aria-hidden="true" className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={e => add(e.target.files)} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || shrinking} className="btn-gold">{pending ? 'Ipinapadala…' : <>Ipadala<SendHorizontal aria-hidden="true" className="icon" /></>}</button>
        <button type="button" onClick={() => picker.current?.click()} disabled={pending || shrinking || pics.length >= MAX_IMAGES} className="btn-ghost">
          {shrinking ? 'Inihahanda…' : <><Paperclip aria-hidden="true" className="icon" />{`Larawan${pics.length ? ` (${pics.length}/${MAX_IMAGES})` : ''}`}</>}
        </button>
      </div>
      <p id="code-hint" className="text-xs text-cream/50">{ask.hint}</p>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </form>
  );
}
