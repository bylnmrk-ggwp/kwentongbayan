'use client';
import { useState, useTransition } from 'react';
import { nextEpisode } from '@/app/actions';
import { LENGTHS, parseLength, type Length } from '@/lib/reel';

// Starts the next episode of a story told in episodes, with optional notes on where the story should go. Its length
// starts at 30-45 s whatever the last one ran: on the page, minute-long episodes lost most viewers.
export function NextEpisode({ id, episode }: { id: string; episode: number }) {
  const [notes, setNotes] = useState('');
  const [length, setLength] = useState<Length>('short');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const next = episode + 1;
  const run = () => start(async () => {
    setError('');
    const r = await nextEpisode(id, notes, length);
    if (r?.error) setError(r.error);
  });
  return (
    <div className="card space-y-3">
      <h2 className="font-serif text-lg font-bold text-gold">Susunod na episode</h2>
      <p className="text-sm text-cream/70">
        Itutuloy ni Claude ang kwento mula sa bitin ng Episode {episode}, pareho ang mga tauhan, ang istilo at ang boses.
        Makikita mo muna ang script bago gawin ang video.
      </p>
      <div>
        <label htmlFor="next-notes" className="label">Notes para sa Episode {next} (optional)</label>
        <textarea id="next-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={1000} className="field"
          placeholder="Hal. mabubunyag na ang lihim; o “huling episode na ito”" />
      </div>
      <div>
        <label htmlFor="next-length" className="label">Haba ng Episode {next}</label>
        <select id="next-length" value={length} onChange={e => setLength(parseLength(e.target.value) ?? 'short')} className="field"
          aria-describedby="next-length-hint">
          {LENGTHS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <p id="next-length-hint" className="mt-1.5 text-xs text-cream/50">
          Sa page mo, mas pinapanood hanggang dulo ang 30–45 segundo kaysa sa 1 minuto, kahit episode.
        </p>
      </div>
      <button type="button" onClick={run} disabled={pending} className="btn-gold w-full sm:w-auto">
        {pending ? 'Sending…' : `Gumawa ng Episode ${next}`}
      </button>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
