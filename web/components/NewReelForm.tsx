'use client';
import { useActionState, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createReel } from '@/app/actions';
import { ENGINES, KINDS, LANGUAGES, durationText, makingMinutes, parseLanguage, readSeconds, scriptLength } from '@/lib/reel';
import { SCRIPT_MAX, parseOwnScript } from '@/lib/script';
import { LengthField } from '@/components/LengthField';

// What the Script box holds, read as the PC will read it: its lines, or why it can't be read.
function readScript(text: string): { lines: string[]; error?: undefined } | { error: string; lines?: undefined } | null {
  if (!text.trim()) return null;
  try {
    return { lines: parseOwnScript(text) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// Folded behind one button until it is needed, so on a phone the reels are on the first screen. It starts open when
// there are no reels yet. With a script in the Script box, the PC makes the video from it as it is: the topic is
// optional and the script decides the length, so the Haba picker steps aside for the estimate.
export function NewReelForm({ defaultVoice, startOpen = false }: { defaultVoice: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [state, action, pending] = useActionState(createReel, null);
  const v = state?.values;
  const [script, setScript] = useState(v?.script ?? '');
  const [language, setLanguage] = useState(v?.language ?? 'tagalog');
  const read = useMemo(() => readScript(script), [script]);
  const own = script.trim() !== '';
  const lang = parseLanguage(language) ?? 'tagalog';
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-gold w-full py-3 text-base">
        <Plus aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.5} />Bagong reel
      </button>
    );
  }
  const seconds = read?.lines ? readSeconds(read.lines, lang) : 0;
  return (
    <form action={action} className="card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-bold text-gold">Bagong reel</h2>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} aria-label="Isara ang form"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-cream/60 hover:bg-white/10 hover:text-gold"><X aria-hidden="true" className="size-5" /></button>
      </div>
      <div>
        <label htmlFor="topic" className="label">Topic o prompt{own && ' (opsyonal)'}</label>
        <input id="topic" name="topic" required={!own} maxLength={300} className="field" defaultValue={v?.topic}
          placeholder={own ? 'Pangalan ng kwento, hal. Ang Walis sa Gabi' : 'Gumawa ka ng nakakatakot na alamat na pang-1M views'}
          aria-describedby={own ? 'topic-own-hint' : 'topic-hint topic-link-hint'} />
        {own ? (
          <p id="topic-own-hint" className="mt-1.5 text-xs text-cream/50">
            Kung wala, ang unang linya ng script mo ang magiging pangalan nito hanggang mapangalanan ni Claude ang kwento.
          </p>
        ) : (
          <>
            <p id="topic-hint" className="mt-1.5 text-xs text-cream/50">
              Isang tiyak na kwento (hal. “Alamat ng Pinya”), o prompt lang at si Claude na ang pipili ng kwento at istilo,
              iba sa mga nagawa mo na. Makikita mo ang napili niya kasama ng script bago mo i-approve.
            </p>
            <p id="topic-link-hint" className="mt-1.5 text-xs text-cream/50">
              May video kang gustong gawan ng sariling bersyon? Isama ang link, hal. “gayahin mo ang kwentong ito https://… pero
              ibang tauhan”. Pakikinggan ito ng PC mo at isusulat muli ang kwento na may bagong tauhan at sariling linya.
              Dapat public ang video.
            </p>
          </>
        )}
      </div>
      <div>
        <label htmlFor="script" className="label">Script (opsyonal)</label>
        <p id="script-hint" className="mb-2 text-xs text-cream/50">
          Kung may sarili kang script, ilagay dito; gagamitin ito nang buo, walang babaguhin. Kung wala, si Claude ang susulat.
        </p>
        <textarea id="script" name="script" rows={4} maxLength={SCRIPT_MAX} value={script} onChange={e => setScript(e.target.value)}
          className="field field-sizing-content max-h-[60vh]" aria-describedby="script-hint script-rules script-read"
          placeholder={'Isang linya bawat sasabihin, hal.\nAlam mo ba kung bakit bawal magwalis sa gabi?\n[lola] "Huwag kang magwawalis, anak."'} />
        <p id="script-rules" className="mt-1.5 text-xs text-cream/50">
          Hindi binabasa ang mga marka gaya ng [0:00–0:08 | HOOK], (0:25–0:50) at HOOK:, at ang iba pang nasa [ ]. Ang [lola],
          [lolo], [batang-babae], [batang-lalaki], [babae] o [ginoo] (o may -2) sa simula ng linya ang pipili ng boses ng tauhan.
        </p>
        <div id="script-read" aria-live="polite">
          {read?.error && <p role="alert" className="mt-2 text-sm text-[#f0a49b]">{read.error}</p>}
          {read?.lines && (
            <div className="mt-2 space-y-2 rounded-lg border border-gold/30 bg-gold/5 p-3">
              <p className="text-sm font-semibold text-gold">
                Mga {seconds} segundo{seconds >= 90 && ` (mga ${Math.round(seconds / 6) / 10} minuto)`} · {read.lines.length} linya
              </p>
              <p className="text-xs text-cream/60">
                Ang script mo ang magpapasya ng haba ng video. Mga {durationText(makingMinutes(scriptLength(read.lines, lang)))} itong
                gagawin ng PC mo.
              </p>
              <details>
                <summary className="-my-1 cursor-pointer py-1 text-sm text-cream/80 hover:text-gold touch:min-h-11 touch:py-3">
                  Tingnan ang babasahin
                </summary>
                <ol className="mt-1 list-decimal space-y-1 pl-6 text-sm text-cream/85 wrap-anywhere">
                  {read.lines.map((l, i) => <li key={i}>{l}</li>)}
                </ol>
              </details>
            </div>
          )}
        </div>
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
          <select id="language" name="language" className="field" value={language} onChange={e => setLanguage(e.target.value)}>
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
        {/* Disabled as well as hidden while there is a script, so its value isn't sent and its minutes box can't block
            the form. */}
        <fieldset disabled={own} hidden={own} className="min-w-0">
          <LengthField id="length" name="length" label="Haba" defaultValue={v?.length || 'short'} key={v?.length}
            hint={<>Sa page mo, ang 30–45 s ang pinakapinapanood hanggang dulo. Mas mahaba, mas matagal gawin: mga 20 minuto ang 30–45 s, mga 30 ang 1 minuto, 45 ang 1.5 minuto, at
              isang oras o higit pa ang 2–3 minuto. Sa mahahaba, may bagong tanong o twist kada 15 segundo para hindi umalis
              ang nanonood.</>} />
        </fieldset>
        {own && (
          <div>
            <p className="label">Haba</p>
            <p className="rounded-lg border border-dashed border-gold/30 px-3 py-2 text-sm text-cream/70">
              {read?.lines ? `Mula sa script mo: mga ${seconds} segundo` : 'Mula sa script mo'}
            </p>
          </div>
        )}
        <div>
          <label htmlFor="kind" className="label">Isang kwento o may episodes</label>
          <select id="kind" name="kind" className="field" defaultValue={v?.kind ?? 'single'} key={v?.kind} aria-describedby="kind-hint">
            {KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
          <p id="kind-hint" className="mt-1.5 text-xs text-cream/50">
            {own
              ? 'May episodes: ang script mo ang Episode 1. Pag ginagawa na ang video nito, may button sa reel para gawin ang susunod na episode, na isusulat ni Claude.'
              : 'May episodes: Episode 1 muna, na may bitin sa dulo. Pag na-approve mo ang script nito, may button sa reel para gawin ang susunod na episode, na tuloy ang kwento at pareho ang mga tauhan.'}
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="notes" className="label">{own ? 'Notes para sa video (opsyonal)' : 'Notes for the script (optional)'}</label>
        <textarea id="notes" name="notes" rows={3} className="field field-sizing-content max-h-[60vh]" defaultValue={v?.notes}
          placeholder={own ? 'Hitsura ng mga tauhan, lugar, oras ng araw, mood ng video…' : 'Para sa mga bata, mas nakakatakot, banggitin ang Bicol…'} />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-gold w-full sm:w-auto">
        {pending ? 'Sending…' : own ? 'Gawin ang video mula sa script ko' : 'Gumawa ng script'}
      </button>
      <p className="text-xs text-cream/50">
        {own
          ? 'Hindi na magsusulat ng bagong script ang PC mo, at hindi mo na ito kailangang i-approve: papangalanan lang nito ang kwento (at pipili ng istilo kung ipinaubaya mo), tapos gagawin na ang video.'
          : 'Your PC writes the script first (2 to 5 minutes; a minute or two more with a video link). You approve it, then it makes the video.'}
      </p>
    </form>
  );
}
