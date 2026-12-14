'use client';
import { useState, type ReactNode } from 'react';
import { LENGTHS, TYPED_MINUTES, lengthMinutes, makingMinutes, minutesLength, type Length } from '@/lib/reel';

const TYPED = 'typed';
const duration = (minutes: number) => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h} oras${m ? ` at ${m} minuto` : ''}` : `${m} minuto`;
};

// How long a reel runs: one of the list's lengths, or "Ikaw ang maglalagay ng minuto", which opens a box for the
// minutes. It hands on one value, the list's ('short', '60s', …) or the typed minutes in seconds ('150s'), or '' while
// the typed minutes aren't a length yet: as a hidden form field called `name`, and to onChange.
export function LengthField({ id, label, name, defaultValue = 'short', onChange, hint }: {
  id: string; label: string; name?: string; defaultValue?: string; onChange?: (length: Length | '') => void; hint?: ReactNode;
}) {
  const typedAtFirst = lengthMinutes(defaultValue);
  const [choice, setChoice] = useState(typedAtFirst === null ? defaultValue : TYPED);
  const [minutes, setMinutes] = useState(typedAtFirst === null ? '' : String(typedAtFirst));
  const valueOf = (c: string, m: string): Length | '' => (c === TYPED ? minutesLength(Number(m)) ?? '' : (c as Length));
  const value = valueOf(choice, minutes);
  const pick = (c: string, m: string) => { setChoice(c); setMinutes(m); onChange?.(valueOf(c, m)); };
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} value={choice} onChange={e => pick(e.target.value, minutes)} className="field" aria-describedby={`${id}-hint`}>
        {LENGTHS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        <option value={TYPED}>Ikaw ang maglalagay ng minuto…</option>
      </select>
      {choice === TYPED && (
        <div className="mt-2">
          <label htmlFor={`${id}-minutes`} className="label">Ilang minuto</label>
          <input id={`${id}-minutes`} type="number" inputMode="decimal" required autoFocus value={minutes}
            min={TYPED_MINUTES.min} max={TYPED_MINUTES.max} step={TYPED_MINUTES.step} placeholder="hal. 2.5"
            onChange={e => pick(TYPED, e.target.value)} className="field" aria-describedby={`${id}-minutes-hint`} />
          <p id={`${id}-minutes-hint`} className="mt-1.5 text-xs text-cream/50" aria-live="polite">
            {value
              ? `Mga ${duration(makingMinutes(value))} gawin ang video pagka-approve mo ng script.`
              : `${TYPED_MINUTES.min} hanggang ${TYPED_MINUTES.max} minuto, kada kalahating minuto (hal. 2 o 2.5).`}
          </p>
        </div>
      )}
      {name && <input type="hidden" name={name} value={value} />}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-cream/50">{hint}</p>}
    </div>
  );
}
