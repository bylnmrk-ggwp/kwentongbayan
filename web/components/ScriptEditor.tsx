'use client';
import { useState, useTransition } from 'react';
import { approveReel, requestChanges } from '@/app/actions';
import { estimateSeconds, wordCount } from '@/lib/reel';

// The script waiting for approval: pick the hook, edit any line, then approve it or send it back with notes.
export function ScriptEditor({ id, hooks, script, hookIndex }: { id: string; hooks: string[]; script: string[]; hookIndex: number }) {
  const [lines, setLines] = useState(script);
  const [hook, setHook] = useState(hookIndex);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const seconds = estimateSeconds(lines);

  const pickHook = (i: number) => {
    setHook(i);
    setLines(ls => [hooks[i], ...ls.slice(1)]);
  };
  const run = (call: () => ReturnType<typeof approveReel>) => start(async () => {
    setError('');
    const r = await call();
    if (r?.error) setError(r.error);
  });

  return (
    <div className="space-y-6">
      <fieldset className="card space-y-2">
        <legend className="font-serif text-lg font-bold text-gold">Pick the hook (the first line)</legend>
        {hooks.map((h, i) => (
          <label key={i} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${hook === i ? 'border-gold bg-gold/10' : 'border-white/10'}`}>
            <input type="radio" name="hook" checked={hook === i} onChange={() => pickHook(i)} className="mt-1 accent-[#ecbd52]" />
            <span>{h}</span>
          </label>
        ))}
      </fieldset>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-lg font-bold text-gold">Script</h2>
          <span className={`text-sm ${seconds < 28 || seconds > 45 ? 'text-[#f0a49b]' : 'text-cream/60'}`}>
            {wordCount(lines)} words · about {seconds} s {seconds < 28 || seconds > 45 ? '(aim for 30 to 40 s)' : ''}
          </span>
        </div>
        {lines.map((line, i) => (
          <div key={i} className="flex gap-3">
            <span className="w-6 pt-2 text-right text-xs text-cream/40">{i + 1}</span>
            <textarea value={line} rows={2} aria-label={`Line ${i + 1}`}
              onChange={e => setLines(ls => ls.map((l, j) => (j === i ? e.target.value : l)))}
              className="field resize-y [field-sizing:content]" />
          </div>
        ))}
        <p className="text-xs text-cream/50">Clear a line to remove it. 6 to 20 lines.</p>
        <button type="button" disabled={pending} onClick={() => run(() => approveReel(id, lines, hook))} className="btn-gold">
          {pending ? 'Sending…' : 'Approve and make the video'}
        </button>
      </div>

      <div className="card space-y-3">
        <h2 className="font-serif text-lg font-bold text-gold">Or ask for a new version</h2>
        <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={2} maxLength={2000} className="field"
          placeholder="Mas nakakatakot, mas maikli, dagdagan ng Tagalog…" aria-label="What to change" />
        <button type="button" disabled={pending || !feedback.trim()} onClick={() => run(() => requestChanges(id, feedback))} className="btn-ghost">
          Rewrite the script
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
