'use client';
import { useActionState } from 'react';
import { saveKeepDays } from '@/app/video-actions';
import { KEEP_CHOICES } from '@/lib/storage';

// How long a downloaded or shared video stays in the cloud before the PC takes it out (lib/storage.ts).
export function KeepDaysForm({ keep }: { keep: string }) {
  const [state, action, pending] = useActionState(saveKeepDays, null);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="keep" className="label">Alisin sa cloud ang video matapos mo itong i-download o i-share, pagkalipas ng</label>
        <select id="keep" name="keep" defaultValue={state?.values?.keep ?? keep} key={state?.values?.keep ?? keep} className="field">
          {KEEP_CHOICES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>
      <p className="text-xs text-cream/55">
        Video lang ang inaalis sa cloud. Nananatili ang thumbnail, caption at script, at nasa PC mo pa rin ang video: makukuha mo ito ulit
        sa page ng reel gamit ang “Kunin mula sa PC”. Wala nang “Huwag burahin”: may hangganan ang cloud, kaya kapag puno na ito,
        inaalis ng PC ang pinakalumang video kahit hindi pa lumilipas ang araw na pinili mo, at kahit hindi pa ito na-download.
      </p>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-emerald-300">{state.ok}</p>}
      <button type="submit" disabled={pending} className="btn-gold w-full sm:w-auto">{pending ? 'Sine-save…' : 'I-save'}</button>
    </form>
  );
}
