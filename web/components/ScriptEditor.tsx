'use client';
import { useState, useTransition } from 'react';
import { approveReel, requestChanges } from '@/app/actions';
import { sendProblem } from '@/lib/send';
import { ENGINES, estimateSeconds, estimateSlowSeconds, lengthOf, parseStyle, wordCount, type Engine, type Language, type Length, type Uri } from '@/lib/reel';

// The script waiting for approval: pick the hook, edit any line, keep or change the style, then approve it or send it
// back with notes.
export function ScriptEditor({ id, hooks, script, hookIndex, engine, length, language, uri, approve = approveReel, change = requestChanges }:
  { approve?: typeof approveReel; change?: typeof requestChanges; id: string; hooks: string[]; script: string[]; hookIndex: number; engine: Engine; length: Length; language: Language; uri: Uri | null }) {
  const [lines, setLines] = useState(script);
  const [hook, setHook] = useState(hookIndex);
  const [style, setStyle] = useState(engine === 'auto' ? 'stick-figure' : engine);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const seconds = estimateSeconds(lines, language, uri);
  const { seconds: [lo, hi], lines: [minLines] } = lengthOf(length);
  const off = estimateSlowSeconds(lines, language, uri) < lo - 2 || seconds > hi;   // right for the everyday pace or the slow one

  const pickHook = (i: number) => {
    setHook(i);
    setLines(ls => [hooks[i], ...ls.slice(1)]);
  };
  const run = (texts: string[], call: () => ReturnType<typeof approveReel>) => start(async () => {
    const problem = sendProblem(texts);
    setError(problem ?? '');
    if (problem) return;
    const r = await call();
    if (r?.error) setError(r.error);
  });

  return (
    <div className="space-y-6">
      <fieldset className="card space-y-2">
        <legend className="text-lg font-bold text-gold">Pick the hook (the first line)</legend>
        {hooks.map((h, i) => (
          <label key={i} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${hook === i ? 'border-gold bg-gold/10' : 'border-white/10'}`}>
            <input type="radio" name="hook" checked={hook === i} onChange={() => pickHook(i)} className="mt-1 accent-[#ecbd52]" />
            <span className="min-w-0 wrap-anywhere">{h}</span>
          </label>
        ))}
      </fieldset>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-gold">Script</h2>
          <span className={`text-sm ${off ? 'text-[#f0a49b]' : 'text-cream/60'}`}>
            {wordCount(lines)} words · about {seconds} s {off ? `(aim for ${lo} to ${hi} s)` : ''}
          </span>
        </div>
        {lines.map((line, i) => (
          <div key={i} className="flex gap-3">
            <span className="w-6 pt-2 text-right text-xs text-cream/55">{i + 1}</span>
            <textarea value={line} rows={2} aria-label={`Line ${i + 1}`}
              onChange={e => setLines(ls => ls.map((l, j) => (j === i ? e.target.value : l)))}
              className="field resize-y [field-sizing:content]" />
          </div>
        ))}
        <p className="text-xs text-cream/50">Clear a line to remove it. At least {minLines} lines; as long as you like.</p>
        <p className="text-xs text-cream/50">
          Boses ng tauhan: a line that starts with [lolo], [lola], [batang-lalaki], [batang-babae], [babae] or [ginoo] is
          said in that character&rsquo;s own voice (add -2 for a second one, like [lola-2]). Lines without one are the narrator.
          How they say it goes after a bar, in English: [lola|scared, whispering] is acted that way and never read aloud.
        </p>
        <div>
          <label htmlFor="style" className="label">Style of the video</label>
          <select id="style" value={style} onChange={e => setStyle(parseStyle(e.target.value) ?? 'stick-figure')} className="field">
            {ENGINES.filter(e => e.value !== 'auto').map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
        </div>
        <button type="button" disabled={pending} onClick={() => run(lines, () => approve(id, lines, hook, style))} className="btn-gold w-full sm:w-auto">
          {pending ? 'Sending…' : 'Approve and make the video'}
        </button>
      </div>

      <div className="card space-y-3">
        <h2 className="text-lg font-bold text-gold">Or ask for a new version</h2>
        <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={2}
          className="field field-sizing-content max-h-[60vh]"
          placeholder="Mas nakakatakot, mas maikli, dagdagan ng Tagalog…" aria-label="What to change" />
        <button type="button" disabled={pending || !feedback.trim()} onClick={() => run([feedback], () => change(id, feedback))} className="btn-ghost w-full sm:w-auto">
          Rewrite the script
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
