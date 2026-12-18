'use client';
import { useState, type ReactNode } from 'react';
import { LENGTH_CHIPS, OTHER_LENGTH, TYPED_MINUTES, durationText, lengthChip, makingMinutes, minutesLength, type Length, type LengthChip } from '@/lib/reel';

// How long a reel runs, as a row of chips (lib/reel.ts LENGTH_CHIPS): 30–45 s, 1, 1½, 2 or 3 minutes, or Iba, which
// opens a box for the minutes. It hands on one value, the chip's ('short', '60s', …) or the typed minutes in seconds
// ('150s'), or '' while the typed minutes aren't a length yet: as a hidden form field called `name`, and to onChange.
// The chips are radios, so the arrow keys move along them. Each one's default follows the choice: React resets a form
// to its defaults when its action ends, and a failed submit then still shows the chip that was sent.
export function LengthField({ id, label, name, defaultValue = 'short', onChange, hint }: {
  id: string; label: string; name?: string; defaultValue?: string; onChange?: (length: Length | '') => void; hint?: ReactNode;
}) {
  const [first] = useState(() => lengthChip(defaultValue));
  const [choice, setChoice] = useState<LengthChip>(first.chip);
  const [minutes, setMinutes] = useState(first.minutes);
  const [tapped, setTapped] = useState(false);        // Iba was tapped just now, so its box takes the focus
  const valueOf = (c: LengthChip, m: string): Length | '' => (c === OTHER_LENGTH ? minutesLength(Number(m)) ?? '' : c);
  const value = valueOf(choice, minutes);
  const pick = (c: LengthChip, m: string) => { setChoice(c); setMinutes(m); onChange?.(valueOf(c, m)); };
  return (
    <fieldset className="min-w-0" aria-describedby={`${id}-time${hint ? ` ${id}-hint` : ''}`}>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {LENGTH_CHIPS.map(c => (
          <label key={c.value} className="chip">
            <input type="radio" name={`${id}-chip`} id={`${id}-${c.value}`} value={c.value} className="sr-only"
              defaultChecked={choice === c.value} onChange={() => { setTapped(true); pick(c.value, minutes); }} />
            {c.label}
          </label>
        ))}
      </div>
      {choice === OTHER_LENGTH && (
        <div className="mt-3 max-w-60">
          <label htmlFor={`${id}-minutes`} className="label">Ilang minuto</label>
          <input id={`${id}-minutes`} type="number" inputMode="decimal" required autoFocus={tapped} value={minutes}
            min={TYPED_MINUTES.min} step={TYPED_MINUTES.step} placeholder="hal. 2.5"
            onChange={e => pick(OTHER_LENGTH, e.target.value)} className="field" aria-describedby={`${id}-time`} />
        </div>
      )}
      <p id={`${id}-time`} className="mt-2 text-xs text-cream/60" aria-live="polite">
        {value
          ? `Mga ${durationText(makingMinutes(value))} gawin ang video pagka-approve mo ng script.`
          : `${TYPED_MINUTES.min} minuto pataas, kada kalahating minuto (hal. 2, 2.5 o 10).`}
      </p>
      {name && <input type="hidden" name={name} value={value} />}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-cream/60">{hint}</p>}
    </fieldset>
  );
}
