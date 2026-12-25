'use client';
import { useState, useTransition } from 'react';
import { nextEpisode } from '@/app/actions';
import type { Length, Uri } from '@/lib/reel';
import { sendProblem } from '@/lib/send';
import { LengthField } from '@/components/LengthField';
import { KantaField } from '@/components/KantaField';

// Starts the next episode of a story told in episodes, with optional notes on where the story should go. Its length
// starts at 30-45 s whatever the last one ran: on the page, minute-long episodes lost most viewers.
// A Drama keeps the last episode's song in the Kanta box unless the owner changes it.
export function NextEpisode({ id, episode, uri, kanta, make = nextEpisode }: { make?: typeof nextEpisode; id: string; episode: number; uri: Uri | null; kanta: string | null }) {
  const [notes, setNotes] = useState('');
  const [song, setSong] = useState(kanta ?? '');
  const [length, setLength] = useState<Length | ''>('short');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const next = episode + 1;
  const run = () => start(async () => {
    const problem = sendProblem([notes, song]);
    setError(problem ?? '');
    if (problem) return;
    const r = await make(id, notes, length, uri === 'drama' ? song : '');
    if (r?.error) setError(r.error);
  });
  return (
    <div className="card space-y-3">
      <h2 className="text-lg font-bold text-gold">Susunod na episode</h2>
      <p className="text-sm text-cream/70">
        Itutuloy ni Claude ang kwento mula sa bitin ng Episode {episode}, pareho ang mga tauhan, ang istilo at ang boses.
        Makikita mo muna ang script bago gawin ang video.
      </p>
      <div>
        <label htmlFor="next-notes" className="label">Notes para sa Episode {next} (optional)</label>
        <textarea id="next-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={3} className="field field-sizing-content max-h-[60vh]"
          placeholder="Hal. mabubunyag na ang lihim; o “huling episode na ito”" />
      </div>
      {uri === 'drama' && <KantaField id="next-kanta" defaultValue={kanta ?? ''} onChange={setSong} />}
      <LengthField id="next-length" label={`Haba ng Episode ${next}`} onChange={setLength}
        hint={<>Sa page mo, mas pinapanood hanggang dulo ang 30–45 segundo kaysa sa 1 minuto, kahit episode.</>} />
      <button type="button" onClick={run} disabled={pending} className="btn-gold w-full sm:w-auto">
        {pending ? 'Sending…' : `Gumawa ng Episode ${next}`}
      </button>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
