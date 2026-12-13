'use client';
import { useActionState, useState } from 'react';
import { createReel } from '@/app/actions';
import { ENGINES, KINDS, LANGUAGES, LENGTHS, MUSIC } from '@/lib/reel';

// Folded behind one button until it is needed, so on a phone the reels are on the first screen. It starts open when
// there are no reels yet.
export function NewReelForm({ defaultVoice, startOpen = false }: { defaultVoice: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [state, action, pending] = useActionState(createReel, null);
  const v = state?.values;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-gold w-full py-3 text-base">
        ＋ Bagong reel
      </button>
    );
  }
  return (
    <form action={action} className="card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-bold text-gold">Bagong reel</h2>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} aria-label="Isara ang form"
          className="grid h-10 w-10 place-items-center rounded-full text-xl text-cream/60 hover:bg-white/10 hover:text-gold">✕</button>
      </div>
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
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="length" className="label">Haba</label>
          <select id="length" name="length" className="field" defaultValue={v?.length ?? 'short'} key={v?.length}
            aria-describedby="length-hint">
            {LENGTHS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          <p id="length-hint" className="mt-1.5 text-xs text-cream/50">
            Sa page mo, ang 30–45 s ang pinakapinapanood hanggang dulo. Mas mahaba, mas matagal gawin: mga 20 minuto ang 30–45 s, mga 30 ang 1 minuto, 45 ang 1.5 minuto, at
            isang oras o higit pa ang 2–3 minuto. Sa mahahaba, may bagong tanong o twist kada 15 segundo para hindi umalis
            ang nanonood.
          </p>
        </div>
        <div>
          <label htmlFor="kind" className="label">Isang kwento o may episodes</label>
          <select id="kind" name="kind" className="field" defaultValue={v?.kind ?? 'single'} key={v?.kind} aria-describedby="kind-hint">
            {KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
          <p id="kind-hint" className="mt-1.5 text-xs text-cream/50">
            May episodes: Episode 1 muna, na may bitin sa dulo. Pag na-approve mo ang script nito, may button sa reel para
            gawin ang susunod na episode, na tuloy ang kwento at pareho ang mga tauhan.
          </p>
        </div>
        <div>
          <label htmlFor="music" className="label">Background music</label>
          <select id="music" name="music" className="field" defaultValue={v?.music ?? 'on'} key={v?.music} aria-describedby="music-hint">
            {MUSIC.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <p id="music-hint" className="mt-1.5 text-xs text-cream/50">
            ON: gagawa ang PC ng sariling music na bagay sa kwento (piano kung malungkot at tungkol sa pamilya, gitara kung
            sa mag-jowa o mag-asawa, kaba kung nakakatakot), mahina sa ilalim ng boses. OFF: kung magdadagdag ka ng kanta
            mula sa music ng Facebook pag-post (hal. Panaginip o Alice).
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="notes" className="label">Notes for the script (optional)</label>
        <textarea id="notes" name="notes" maxLength={1000} rows={2} className="field" defaultValue={v?.notes}
          placeholder="Para sa mga bata, mas nakakatakot, banggitin ang Bicol…" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-gold w-full sm:w-auto">{pending ? 'Sending…' : 'Gumawa ng script'}</button>
      <p className="text-xs text-cream/50">Your PC writes the script first (2 to 5 minutes; a minute or two more with a video link). You approve it, then it makes the video.</p>
    </form>
  );
}
