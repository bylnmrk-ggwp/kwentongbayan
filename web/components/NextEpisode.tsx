'use client';
import { useState, useTransition } from 'react';
import { nextEpisode } from '@/app/actions';

// Starts the next episode of a story told in episodes, with optional notes on where the story should go.
export function NextEpisode({ id, episode }: { id: string; episode: number }) {
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const next = episode + 1;
  const run = () => start(async () => {
    setError('');
    const r = await nextEpisode(id, notes);
    if (r?.error) setError(r.error);
  });
  return (
    <div className="card space-y-3">
      <h2 className="font-serif text-lg font-bold text-gold">Susunod na episode</h2>
      <p className="text-sm text-cream/70">
        Itutuloy ni Claude ang kwento mula sa bitin ng Episode {episode}, pareho ang mga tauhan, ang istilo, ang boses at
        ang haba. Makikita mo muna ang script bago gawin ang video.
      </p>
      <div>
        <label htmlFor="next-notes" className="label">Notes para sa Episode {next} (optional)</label>
        <textarea id="next-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={1000} className="field"
          placeholder="Hal. mabubunyag na ang lihim; o “huling episode na ito”" />
      </div>
      <button type="button" onClick={run} disabled={pending} className="btn-gold">
        {pending ? 'Sending…' : `Gumawa ng Episode ${next}`}
      </button>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
