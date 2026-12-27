'use client';
import { useState, useTransition } from 'react';
import type { Pc, PcReel } from '@/components/PcStudio';
import { LengthField } from '@/components/LengthField';
import { ENGINES, RATIOS, URI, retryStatus, type Length } from '@/lib/reel';

// Makes a stopped or failed reel again, with the choices of a new one: its style, length, kind and frame. A new style
// or frame keeps the script and goes straight to the video; a new length or kind, or words on what to change, has the
// script written again first, for the owner to approve (studio-pc/server.mjs `retry` decides the same way).
// `startOpen` shows the choices at once: for a reel the owner has just stopped.
export function TryAgain({ reel, pc, startOpen = false }: { reel: PcReel; pc: Pc; startOpen?: boolean }) {
  const was = reel.length ?? 'short';
  const [open, setOpen] = useState(startOpen);
  const [engine, setEngine] = useState<string>(reel.engine);
  const [length, setLength] = useState<Length | ''>(was);
  const [uri, setUri] = useState<string>(reel.uri ?? '');
  const [ratio, setRatio] = useState<string>(reel.ratio ?? '9:16');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const own = !!reel.own_script;
  const video = retryStatus(reel) === 'approved' && (own || (length === was && uri === (reel.uri ?? '') && !feedback.trim()));
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn-gold">Try again</button>;
  const run = () => start(async () => {
    setError('');
    const r = await pc.retry(reel.id, { engine, ratio, ...(!own && { length, uri, feedback }) });
    if (r?.error) setError(r.error);
  });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="again-engine" className="label">Istilo</label>
          <select id="again-engine" className="field" value={engine} onChange={e => setEngine(e.target.value)}>
            {ENGINES.filter(e => e.value !== 'auto' || !reel.script).map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="again-ratio" className="label">Sukat ng video</label>
          <select id="again-ratio" className="field" value={ratio} onChange={e => setRatio(e.target.value)}>
            {RATIOS.map(r => <option key={r.value} value={r.value}>{r.label} · {r.where}</option>)}
          </select>
        </div>
      </div>
      {!own && (
        <>
          <LengthField id="again-length" label="Haba" defaultValue={was} onChange={setLength} />
          <div>
            <label htmlFor="again-uri" className="label">Uri ng kwento</label>
            <select id="again-uri" className="field" value={uri} onChange={e => setUri(e.target.value)}>
              <option value="">Si Claude ang pipili</option>
              {URI.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="again-feedback" className="label">Babaguhin sa kwento <span className="font-normal text-cream/60">(opsyonal)</span></label>
            <textarea id="again-feedback" rows={2} className="field field-sizing-content max-h-[60vh]" value={feedback} onChange={e => setFeedback(e.target.value)} />
          </div>
        </>
      )}
      <p className="text-sm text-cream/70" aria-live="polite">
        {video ? 'Pareho ang script, kaya gagawin agad ang video.' : own ? 'Ihahanda ulit ang script mo, tapos gagawin ang video.' : 'Isusulat muna ulit ang script, at ia-approve mo bago gawin ang video.'}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={run} disabled={pending || !length} className="btn-gold">{pending ? 'Ipinapadala…' : video ? 'Gawin ang video' : own ? 'Gawin ulit' : 'Isulat ulit ang script'}</button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost">Isara</button>
      </div>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
