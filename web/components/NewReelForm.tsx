'use client';
import { memo, useActionState, useDeferredValue, useMemo, useState } from 'react';
import { ChevronDown, Clapperboard, FileText, Lightbulb, Plus, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { createReel, type FormState } from '@/app/actions';
import { ENGINES, KINDS, LANGUAGES, RATIOS, URI, durationText, makingMinutes, parseLanguage, parseLength, parseUri, readSeconds, scriptLength, type Kind, type Length, type Uri } from '@/lib/reel';
import { parseOwnScript } from '@/lib/script';
import { sendProblem } from '@/lib/send';
import { LengthField } from '@/components/LengthField';
import { KantaField } from '@/components/KantaField';

// What the Script box holds, read as the PC will read it: its lines, or why it can't be read.
function readScript(text: string): { lines: string[]; error?: undefined } | { error: string; lines?: undefined } | null {
  if (!text.trim()) return null;
  try {
    return { lines: parseOwnScript(text) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

type Make = typeof createReel;

// Text too big for one request is stopped here, where it is still in its boxes (lib/send.ts).
async function sendReel(make: Make, before: FormState, form: FormData): Promise<FormState> {
  const values = Object.fromEntries([...form].map(([name, value]) => [name, String(value)]));
  const error = sendProblem(Object.values(values));
  return error ? { error, values } : make(before, form);
}

// The lines as they will be read, listed only while it is open: a long script has thousands.
const ReadAloud = memo(function ReadAloud({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={e => setOpen(e.currentTarget.open)}>
      <summary className="-my-1 cursor-pointer py-1 text-sm text-cream/80 hover:text-gold touch:min-h-11 touch:py-3">
        Tingnan ang babasahin
      </summary>
      {open && (
        <ol className="mt-1 max-h-[60vh] list-decimal space-y-1 overflow-auto pl-10 text-sm text-cream/85 wrap-anywhere">
          {lines.map((l, i) => <li key={i}>{l}</li>)}
        </ol>
      )}
    </details>
  );
});

// React resets a form to its defaults when its action ends. A select's default is set only when it mounts, so the
// option picked becomes the default as it is picked, and a failed submit still shows it.
const keepPicked = (select: HTMLSelectElement) => { for (const o of select.options) o.defaultSelected = o.selected; };

// What "Gusto mo" asks for: something that fits the story's kind, or, with the owner's own script, the pictures.
const NOTES_PLACEHOLDER: Record<Uri | '', string> = {
  '': 'Para sa mga bata, mas nakakatakot, banggitin ang Bicol…',
  'araw-araw': 'Hal. sa palengke, si Lola at ang apo niya, may kurot sa dulo…',
  misteryo: 'Hal. ang tanong na masasagot lang sa huling linya…',
  drama: 'Hal. mag-asawa, isang sakripisyong hindi napansin, tahimik na dulo…',
  nakakatakot: 'Hal. lumang bahay sa probinsya, gabi, walang kuryente…',
  paliwanag: 'Hal. ang tanong na sasagutin: bakit maalat ang dagat?',
};
const KIND_CHIP: Record<Kind, string> = { single: 'Isang kwento', series: 'May episodes' };

// The story maker. Folded behind one button until it is needed, so on a phone the reels are on the first screen; it
// starts open when there are no reels yet. The topic, the story's kind (Uri), what the owner wants and the length are
// on top; the owner's own script, the style, the voice and episodes are folded under "Iba pang ayos". With a script
// in the Script box the PC makes the video from it as it is: the topic is optional and the script decides the length,
// so the length chips step aside for the estimate. The Uri chips are radios that a second tap clears: no Uri leaves
// the kind to Claude, as before. Every field keeps what was sent after a failed submit: state.values holds the same
// values, the chips' and selects' defaults follow what was picked, and the script, Uri, language and length live here.
// `make` queues the reel: on the website, or on /mga-reel straight in the owner's PC; `onOpen` runs as the form opens.
export function NewReelForm({ defaultVoice, startOpen = false, make = createReel, onOpen }: {
  defaultVoice: string; startOpen?: boolean; make?: Make; onOpen?: () => void;
}) {
  const [open, setOpen] = useState(startOpen);
  const [state, action, pending] = useActionState(sendReel.bind(null, make), null);
  const v = state?.values;
  const [script, setScript] = useState(v?.script ?? '');
  const [language, setLanguage] = useState(v?.language ?? 'tagalog');
  const [uri, setUri] = useState(v?.uri ?? '');
  const [length, setLength] = useState<Length | ''>('short');
  // A failed submit hands back what was sent (state.values): the Uri chip and the length chip are picked from it, as
  // the other fields are. The length chips are drawn again from it (`sent` keys them); with an own script no length
  // was sent, and the chip picked before stays.
  const [sent, setSent] = useState({ values: v, count: 0 });
  if (sent.values !== v) {
    setSent({ values: v, count: sent.count + 1 });
    if (v) {
      setUri(parseUri(v.uri ?? '') ?? '');
      const sentLength = parseLength(v.length ?? '');
      if (sentLength) setLength(sentLength);
    }
  }
  const typed = useDeferredValue(script);     // a very long script is read just after the typing, never in its way
  const read = useMemo(() => readScript(typed), [typed]);
  const own = script.trim() !== '';
  const lang = parseLanguage(language) ?? 'tagalog';
  const chosen = URI.find(u => u.value === uri);
  if (!open) {
    return (
      <button type="button" onClick={() => { setOpen(true); onOpen?.(); }} className="btn-gold w-full py-3 text-base">
        <Plus aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.5} />Bagong reel
      </button>
    );
  }
  const story = parseUri(uri);
  const seconds = read?.lines ? readSeconds(read.lines, lang, story) : 0;
  // The making time of what is chosen; none while it isn't a length yet (Iba open with no minutes, a script not readable).
  const making = own ? (read?.lines ? makingMinutes(scriptLength(read.lines, lang, story)) : null) : length ? makingMinutes(length) : null;
  const steps = [
    { icon: Lightbulb, title: <>Sabihin ang <span className="text-gold">idea</span></>,
      note: own ? 'Ang sarili mong script, nasa Iba pang ayos. Opsyonal na ang topic.'
        : 'Topic o prompt, ang uri at ang gusto mo. Puwede ring link ng video na gagawan mo ng sariling bersyon.' },
    { icon: FileText, title: <>Basahin ang <span className="text-gold">script</span></>,
      note: own ? 'Wala nang i-aapprove: gagamitin nang buo ang script mo, walang babaguhin.'
        : 'Isusulat ito ng PC mo sa 2–5 minuto (isa o dalawa pa kung may link). Ayusin kung gusto mo, tapos i-approve.' },
    { icon: Clapperboard, title: <>Gagawin ng PC ang <span className="text-gold">video</span></>,
      note: `Kusa ang boses, mga eksena, pamagat at caption.${making === null ? '' : ` Mga ${durationText(making)} ${own ? 'itong gagawin' : 'pagka-approve mo'}.`}` },
  ];
  return (
    <div className="space-y-3">
      <form action={action} className="card space-y-5">
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <Sparkles aria-hidden="true" className="size-5 shrink-0 text-gold" />
              <span>Gumawa ng <span className="text-gold">kwento</span></span>
            </h2>
            <div className="flex items-center gap-2 sm:ml-auto">
              <label htmlFor="language" className="text-sm text-cream/70">Wika</label>
              <select id="language" name="language" className="field w-auto" defaultValue={language}
                onChange={e => { keepPicked(e.currentTarget); setLanguage(e.currentTarget.value); }}>
                {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} disabled={pending} aria-label="Isara ang form"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-cream/60 hover:bg-white/10 hover:text-gold"><X aria-hidden="true" className="size-5" /></button>
        </div>

        {/* The topic's hints sit right under it. On a wide card the Uri tray sits beside the topic, and the hints go under
            both; on a phone (a narrow card) the tray comes after the hints. */}
        <div className="@container">
          <div className="grid gap-x-4 @3xl:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <label htmlFor="topic" className="label">Topic o prompt{own && ' (opsyonal)'}</label>
              <textarea id="topic" name="topic" rows={1} required={!own} className="field field-sizing-content max-h-[60vh]" defaultValue={v?.topic}
                placeholder={own ? 'Pangalan ng kwento, hal. Ang Walis sa Gabi' : 'Gumawa ka ng nakakatakot na alamat na pang-1M views'}
                aria-describedby={own ? 'topic-own-hint' : 'topic-hint topic-link-hint'} />
            </div>
            <div className="@3xl:col-span-2 @3xl:row-start-2">
              {own ? (
                <p id="topic-own-hint" className="mt-2 text-xs text-cream/60">
                  Kung wala, ang unang linya ng script mo ang magiging pangalan nito hanggang mapangalanan ni Claude ang kwento.
                </p>
              ) : (
                <>
                  <p id="topic-hint" className="mt-2 text-xs text-cream/60">
                    Isang tiyak na kwento (hal. “Alamat ng Pinya”), o prompt lang at si Claude na ang pipili ng kwento at istilo,
                    iba sa mga nagawa mo na. Makikita mo ang napili niya kasama ng script bago mo i-approve.
                  </p>
                  <p id="topic-link-hint" className="mt-1.5 text-xs text-cream/60">
                    May video kang gustong gawan ng sariling bersyon? Isama ang link, hal. “gayahin mo ang kwentong ito https://… pero
                    ibang tauhan”. Pakikinggan ito ng PC mo at isusulat muli ang kwento na may bagong tauhan at sariling linya.
                    Dapat public ang video.
                  </p>
                </>
              )}
            </div>
            <fieldset className="mt-4 min-w-0 @3xl:col-start-2 @3xl:row-start-1 @3xl:mt-0" aria-describedby="notes-hint">
              <legend className="label">Uri ng kwento <span className="font-normal text-cream/60">(opsyonal)</span></legend>
              <div className="seg">
                {URI.map(u => (
                  <label key={u.value} className="chip grow">
                    <input type="radio" name="uri" value={u.value} className="sr-only" defaultChecked={uri === u.value}
                      onChange={() => setUri(u.value)}
                      onClick={e => { if (uri === u.value) { e.currentTarget.checked = false; setUri(''); } }} />
                    {u.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>

        <div>
          <label htmlFor="notes" className="label">
            {own ? 'Gusto mo sa video' : 'Gusto mo'} <span className="font-normal text-cream/60">(opsyonal)</span>
          </label>
          <textarea id="notes" name="notes" rows={3} className="field field-sizing-content max-h-[60vh]" defaultValue={v?.notes}
            placeholder={own ? 'Hitsura ng mga tauhan, lugar, oras ng araw, mood ng video…' : NOTES_PLACEHOLDER[chosen?.value ?? '']}
            aria-describedby="notes-hint" />
          <p id="notes-hint" className="mt-1.5 text-xs text-cream/60" aria-live="polite">
            {own ? 'Para sa mga larawan at sa video; hindi nito babaguhin ang script mo.'
              : chosen ? `${chosen.hint} I-tap ulit ang ${chosen.label} para si Claude ang humusga.`
              : 'Kung walang napiling uri, si Claude ang huhusga mula sa topic mo.'}
          </p>
        </div>

        {story === 'drama' && <KantaField key={sent.count} id="kanta" name="kanta" defaultValue={v?.kanta} />}

        <div>
          {/* Disabled as well as hidden while there is a script, so its value isn't sent and its minutes box can't block
              the form. */}
          <fieldset disabled={own} hidden={own} className="min-w-0">
            <LengthField key={sent.count} id="length" name="length" label="Haba" defaultValue={length || 'short'} onChange={setLength}
              hint={<>Sa page mo, ang 30–45 s ang pinakapinapanood hanggang dulo. Sa mahahaba, may bagong tanong o twist kada 15
                segundo para hindi umalis ang nanonood.</>} />
          </fieldset>
          {own && (
            <div>
              <p className="label">Haba</p>
              <p className="rounded-xl border border-dashed border-gold/30 px-3 py-2 text-sm text-cream/70">
                {read?.lines ? `Mula sa script mo: mga ${seconds} segundo` : 'Mula sa script mo'}
              </p>
            </div>
          )}
        </div>

        {/* The frame it is posted in. Keyed like the length chips, so a failed submit shows the one that was sent. */}
        <fieldset key={`ratio-${sent.count}`} className="min-w-0" aria-describedby="ratio-hint">
          <legend className="label">Sukat ng video</legend>
          <div className="seg sm:w-fit">
            {RATIOS.map(r => (
              <label key={r.value} className="chip grow flex-col gap-0 px-3 py-1.5 leading-tight">
                <input type="radio" name="ratio" value={r.value} className="sr-only" defaultChecked={(v?.ratio || '9:16') === r.value} />
                <span className="font-semibold">{r.label}</span>
                <span className="text-[11px] font-normal opacity-70">{r.where}</span>
              </label>
            ))}
          </div>
          <p id="ratio-hint" className="mt-1.5 text-xs text-cream/60">
            Sa 16:9, pahiga ang mismong animation (1920x1080): puno ang screen, walang itim o malabo sa gilid. Sa 4:5, ginagawa
            itong patayo (9:16) at ang gitna ang natitira, kung nasaan ang mga mukha at caption.
          </p>
        </fieldset>

        <details className="group rounded-xl border border-white/10 bg-black/20">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 select-none hover:bg-white/5
            touch:min-h-11 [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0 text-cream/60" />
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium whitespace-nowrap">Iba pang ayos</span>
                {own && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-gold">May script ka</span>}
              </span>
              <span className="block text-xs text-cream/60">Sariling script, istilo, boses, episodes</span>
            </span>
            <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0 text-cream/60 transition group-open:rotate-180" />
          </summary>
          <div className="space-y-5 border-t border-white/10 p-4">
            <div>
              <label htmlFor="script" className="label">Sariling script (opsyonal)</label>
              <p id="script-hint" className="mb-2 text-xs text-cream/60">
                Kung may sarili kang script, ilagay dito; gagamitin ito nang buo, walang babaguhin. Kung wala, si Claude ang susulat.
              </p>
              <textarea id="script" name="script" rows={4} value={script} onChange={e => setScript(e.target.value)}
                className="field field-sizing-content max-h-[60vh]" aria-describedby="script-hint script-rules script-read"
                placeholder={'Isang linya bawat sasabihin, hal.\nAlam mo ba kung bakit bawal magwalis sa gabi?\n[lola] "Huwag kang magwawalis, anak."'} />
              <p id="script-rules" className="mt-1.5 text-xs text-cream/60">
                Hindi binabasa ang mga marka gaya ng [0:00–0:08 | HOOK], (0:25–0:50) at HOOK:, at ang iba pang nasa [ ]. Ang [lola],
                [lolo], [batang-babae], [batang-lalaki], [babae] o [ginoo] (o may -2) sa simula ng linya ang pipili ng boses ng tauhan.
                Para umarte ang tauhan, isulat pagkatapos ng | kung paano niya ito sinasabi, hal. [lola|takot, pabulong]: hindi ito binabasa.
              </p>
              <div id="script-read" aria-live="polite">
                {read?.error && <p role="alert" className="mt-2 text-sm text-[#f0a49b]">{read.error}</p>}
                {read?.lines && (
                  <div className="mt-2 space-y-2 rounded-xl border border-gold/30 bg-gold/5 p-3">
                    <p className="text-sm font-semibold text-gold">
                      Mga {seconds} segundo{seconds >= 90 && ` (mga ${Math.round(seconds / 6) / 10} minuto)`} · {read.lines.length} linya
                    </p>
                    <p className="text-xs text-cream/70">
                      Ang script mo ang magpapasya ng haba ng video. Mga {durationText(makingMinutes(scriptLength(read.lines, lang, story)))} itong
                      gagawin ng PC mo.
                    </p>
                    <ReadAloud lines={read.lines} />
                  </div>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="engine" className="label">Istilo</label>
                <select id="engine" name="engine" className="field" defaultValue={v?.engine ?? 'auto'} onChange={e => keepPicked(e.currentTarget)}>
                  {ENGINES.map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="voice" className="label">Boses <span className="font-normal text-cream/60">(opsyonal)</span></label>
                <input id="voice" name="voice" defaultValue={v?.voice ?? defaultVoice} className="field"
                  placeholder="Blangko: ang Tagalog na kuwentista (English: ang boses mo sa Voicebox)" />
              </div>
            </div>
            <fieldset className="min-w-0" aria-describedby="kind-hint">
              <legend className="label">Isang kwento o may episodes</legend>
              <div className="seg sm:w-fit">
                {KINDS.map(k => (
                  <label key={k.value} className="chip grow px-3">
                    <input type="radio" name="kind" value={k.value} className="sr-only" defaultChecked={(v?.kind || 'single') === k.value} />
                    {KIND_CHIP[k.value]}
                  </label>
                ))}
              </div>
              <p id="kind-hint" className="mt-1.5 text-xs text-cream/60">
                {own
                  ? 'May episodes: ang script mo ang Episode 1. Pag ginagawa na ang video nito, may button sa reel para gawin ang susunod na episode, na isusulat ni Claude.'
                  : 'May episodes: Episode 1 muna, na may bitin sa dulo. Pag na-approve mo ang script nito, may button sa reel para gawin ang susunod na episode, na tuloy ang kwento at pareho ang mga tauhan.'}
              </p>
            </fieldset>
          </div>
        </details>

        {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
        <div className="space-y-2">
          <button type="submit" disabled={pending} className="btn-gold w-full py-3 text-base">
            <Sparkles aria-hidden="true" className="size-4 shrink-0" />
            {pending ? 'Ipinapadala…' : own ? 'Gawing video ang script ko' : 'Isulat ang kwento'}
          </button>
          {own && (
            <p className="text-xs text-cream/60">
              Hindi na magsusulat ng bagong script ang PC mo, at hindi mo na ito kailangang i-approve: papangalanan lang nito ang
              kwento (at pipili ng istilo kung ipinaubaya mo), tapos gagawin na ang video.
            </p>
          )}
        </div>
      </form>

      <ol className="grid gap-3 sm:grid-cols-3" aria-label="Paano nagagawa ang reel">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-2xl border border-white/10 bg-dusk p-4">
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full border border-white/15 text-xs font-semibold text-cream/80">{i + 1}</span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <s.icon aria-hidden="true" className="size-4 shrink-0 text-cream/70" /><span>{s.title}</span>
              </p>
              <p className="mt-1 text-xs text-cream/60">{s.note}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
