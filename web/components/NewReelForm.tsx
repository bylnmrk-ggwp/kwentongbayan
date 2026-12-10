'use client';
import { useActionState } from 'react';
import { createReel } from '@/app/actions';
import { ENGINES, LANGUAGES } from '@/lib/reel';

export function NewReelForm({ defaultVoice }: { defaultVoice: string }) {
  const [state, action, pending] = useActionState(createReel, null);
  const v = state?.values;
  return (
    <form action={action} className="card space-y-4">
      <h2 className="font-serif text-xl font-bold text-gold">Bagong reel</h2>
      <div>
        <label htmlFor="topic" className="label">Topic o prompt</label>
        <input id="topic" name="topic" required maxLength={300} className="field" defaultValue={v?.topic}
          placeholder="Gumawa ka ng nakakatakot na alamat na pang-1M views" aria-describedby="topic-hint topic-link-hint" />
        <p id="topic-hint" className="mt-1.5 text-xs text-cream/50">
          Isang tiyak na kwento (hal. “Alamat ng Pinya”), o prompt lang at si Claude na ang pipili ng kwento at istilo,
          iba sa mga nagawa mo na. Makikita mo ang napili niya kasama ng script bago mo i-approve.
        </p>
        <p id="topic-link-hint" className="mt-1.5 text-xs text-cream/50">
          May video kang gustong gawan ng sariling bersyon? Isama ang link, hal. “gayahin mo ang kwentong ito https://… pero
          ibang tauhan”. Pakikinggan ito ng PC mo at isusulat muli ang kwento na may bagong tauhan at sariling linya.
          Dapat public ang video.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="engine" className="label">Style</label>
          <select id="engine" name="engine" className="field" defaultValue={v?.engine ?? 'auto'} key={v?.engine}>
            {ENGINES.map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="language" className="label">Voiceover language</label>
          <select id="language" name="language" className="field" defaultValue={v?.language ?? 'tagalog'} key={v?.language}>
            {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="voice" className="label">Voice (optional)</label>
          <input id="voice" name="voice" maxLength={100} defaultValue={v?.voice ?? defaultVoice} className="field"
            placeholder="Blank: the Tagalog storyteller (English: your Voicebox voice)" />
        </div>
      </div>
      <div>
        <label htmlFor="notes" className="label">Notes for the script (optional)</label>
        <textarea id="notes" name="notes" maxLength={1000} rows={2} className="field" defaultValue={v?.notes}
          placeholder="Para sa mga bata, mas nakakatakot, banggitin ang Bicol…" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-gold">{pending ? 'Sending…' : 'Gumawa ng script'}</button>
      <p className="text-xs text-cream/50">Your PC writes the script first (2 to 5 minutes; a minute or two more with a video link). You approve it, then it makes the video.</p>
    </form>
  );
}
