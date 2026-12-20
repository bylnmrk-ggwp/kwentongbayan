'use client';
import { useActionState, useState } from 'react';
import { ImageIcon, RotateCcw } from 'lucide-react';
import { saveThumbLook } from '@/app/actions';
import { DEFAULT_LOOK, THUMB_FONT, THUMB_KULAY, THUMB_PUWESTO, type ThumbLook } from '@/lib/thumbnail';

// The thumbnail's look on the Settings page (lib/thumbnail.ts): the Kwentong Bayan logo on or off, and the title's
// colour, font and place, with a small preview that follows each pick. The PC draws every new reel's thumbnail with it.

const FONT_FAMILY = { klasiko: 'var(--font-lora), Georgia, serif', makapal: 'var(--font-jakarta), system-ui, sans-serif' } as const;
const FONT_STYLE = { klasiko: { fontWeight: 700, lineHeight: 1.08, letterSpacing: '.02em' }, makapal: { fontWeight: 800, lineHeight: 1.04 } } as const;

// The thumbnail at about a ninth of its size, laid out as brand/thumbnail.html lays it out (sizes in 1080ths of the width).
function Preview({ look }: { look: ThumbLook }) {
  const fill = THUMB_KULAY.find(k => k.key === look.kulay)!.fill;
  const middle = look.puwesto === 'gitna';
  return (
    <div aria-hidden="true" className="relative aspect-[9/16] w-28 shrink-0 overflow-hidden rounded-xl border border-white/15 [container-type:inline-size] sm:w-32"
      style={{ background: 'radial-gradient(circle at 50% 38%, #4b5a8f, #1c2350 60%, #0b0f2c)' }}>
      <div className="absolute inset-0" style={{ background: middle
        ? 'linear-gradient(to top, rgba(9,12,41,.97) 0%, rgba(9,12,41,.9) 30%, rgba(9,12,41,.8) 50%, rgba(9,12,41,.6) 62%, rgba(9,12,41,0) 76%)'
        : 'linear-gradient(to top, rgba(9,12,41,.97) 0%, rgba(9,12,41,.94) 30%, rgba(9,12,41,.7) 50%, rgba(9,12,41,0) 64%)' }} />
      {look.logo && (
        // eslint-disable-next-line @next/next/no-img-element -- a tiny copy of the logo in a preview
        <img src="/logo.png" alt="" className="absolute left-[37.96%] top-[11.98%] w-[24.07%] drop-shadow" />
      )}
      <p className="absolute left-[9.26%] w-[81.48%] text-center uppercase [text-wrap:balance]"
        style={{ fontFamily: FONT_FAMILY[look.font], ...FONT_STYLE[look.font], fontSize: '11cqw',
          ...(middle ? { top: '50%', translate: '0 -50%' } : { bottom: '22.92%' }), filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.85))' }}>
        {/* backgroundImage, not the background shorthand: a new colour would reset the clip and draw a block */}
        <span style={{ backgroundImage: fill, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Alamat ng Pinya</span>
      </p>
    </div>
  );
}

export function ThumbnailForm({ saved }: { saved: ThumbLook }) {
  const [look, setLook] = useState<ThumbLook>(saved);
  const [state, action, pending] = useActionState(saveThumbLook, null);
  const set = (part: Partial<ThumbLook>) => setLook(l => ({ ...l, ...part }));
  const isDefault = (Object.keys(DEFAULT_LOOK) as (keyof ThumbLook)[]).every(k => look[k] === DEFAULT_LOOK[k]);
  // The pick wears a ring outside it as well as a white border, so it shows on the white swatch too (as Folders.tsx).
  const ring = 'peer-checked:border-cream peer-checked:ring-2 peer-checked:ring-cream peer-checked:ring-offset-2 peer-checked:ring-offset-dusk peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold';
  return (
    <section className="card space-y-4" aria-labelledby="thumb-title">
      <h2 id="thumb-title" className="text-lg font-bold text-gold"><ImageIcon aria-hidden="true" className="icon mr-1.5" />Thumbnail</h2>
      <form action={action} className="space-y-4">
        <div className="flex gap-4">
          <Preview look={look} />
          <div className="min-w-0 space-y-2 text-sm text-cream/70">
            <p>Ganito ang thumbnail ng mga susunod mong video. Ang larawan ay mula sa sariling video nito.</p>
            <p className="text-xs text-cream/55">Hindi nagbabago ang thumbnail ng mga video na tapos na.</p>
          </div>
        </div>

        <fieldset disabled={pending}>
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/40 p-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">Logo ng Kwentong Bayan</span>
              <span className="block text-xs text-cream/55">Ang pangalan ng channel mo sa itaas ng thumbnail</span>
            </span>
            <input type="checkbox" role="switch" name="logo" checked={look.logo} onChange={e => set({ logo: e.target.checked })} className="peer sr-only" />
            <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-white/20 transition peer-checked:bg-gold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/60 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
          </label>
        </fieldset>

        <fieldset disabled={pending}>
          <legend className="label">Kulay ng pamagat</legend>
          <div className="flex flex-wrap gap-3">
            {THUMB_KULAY.map(k => (
              <label key={k.key} className="relative flex cursor-pointer flex-col items-center gap-1">
                <input type="radio" name="kulay" value={k.key} checked={look.kulay === k.key} onChange={() => set({ kulay: k.key })} className="peer sr-only" />
                <span aria-hidden="true" style={{ background: k.fill }} className={`block size-9 rounded-full border-2 border-white/15 transition touch:size-11 ${ring}`} />
                <span className="text-xs text-cream/75">{k.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={pending}>
          <legend className="label">Font ng pamagat</legend>
          <div className="seg w-fit">
            {THUMB_FONT.map(f => (
              <label key={f.key} className="chip">
                <input type="radio" name="font" value={f.key} checked={look.font === f.key} onChange={() => set({ font: f.key })} className="sr-only" />
                <span style={{ fontFamily: FONT_FAMILY[f.key], fontWeight: FONT_STYLE[f.key].fontWeight }}>{f.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={pending}>
          <legend className="label">Puwesto ng pamagat</legend>
          <div className="seg w-fit">
            {THUMB_PUWESTO.map(p => (
              <label key={p.key} className="chip">
                <input type="radio" name="puwesto" value={p.key} checked={look.puwesto === p.key} onChange={() => set({ puwesto: p.key })} className="sr-only" />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>

        {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-emerald-300">{state.ok}</p>}
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          <button type="submit" disabled={pending} className="btn-gold">{pending ? 'Sine-save…' : 'I-save'}</button>
          <button type="button" onClick={() => setLook(DEFAULT_LOOK)} disabled={pending || isDefault} className="btn-ghost">
            <RotateCcw aria-hidden="true" className="icon" />Ibalik sa dati
          </button>
        </div>
      </form>
    </section>
  );
}
