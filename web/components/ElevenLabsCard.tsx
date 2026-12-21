'use client';
import { useActionState } from 'react';
import { AudioLines, KeyRound } from 'lucide-react';
import { removeElevenKey, saveElevenKey } from '@/app/eleven-actions';
import { elevenLine, type ElevenStatus } from '@/lib/eleven';
import { ActionButton } from '@/components/ActionButton';

// Where ElevenLabs makes API keys (its docs: "API Keys", or "MCP and API" in the sidebar, on the API Keys tab).
const KEYS_PAGE = 'https://elevenlabs.io/app/developers/api-keys';

// Settings → ElevenLabs: the owner's API key for the reels' voices (lib/eleven.ts). The key goes to the PC and is
// never shown again; the card shows what the PC says about it.
export function ElevenLabsCard({ status }: { status: ElevenStatus | null }) {
  const [state, save, pending] = useActionState(saveElevenKey, null);
  return (
    <section className="card space-y-3" aria-labelledby="eleven-title">
      <h2 id="eleven-title" className="text-lg font-bold text-gold"><AudioLines aria-hidden="true" className="icon mr-1.5" />ElevenLabs</h2>
      <p className="text-sm text-cream/80">{elevenLine(status)}</p>
      {status?.error && <p role="alert" className="text-sm text-[#f0a49b]">{status.error}</p>}
      <form action={save} className="space-y-2">
        <label htmlFor="eleven-key" className="label">{status?.on ? 'Palitan ang API key' : 'API key'}</label>
        <input id="eleven-key" name="key" type="password" autoComplete="off" spellCheck={false} required maxLength={200}
          placeholder="sk_…" className="field font-mono" disabled={pending} />
        <button type="submit" disabled={pending} className="btn-gold"><KeyRound aria-hidden="true" className="icon" />{pending ? 'Sine-save…' : 'I-save sa PC'}</button>
        {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-emerald-300">{state.ok}</p>}
      </form>
      {status?.on && (
        <ActionButton action={removeElevenKey} confirm="Alisin ang key? Babalik sa mga boses ng PC ang mga reel.">Alisin ang key</ActionButton>
      )}
      <p className="text-xs text-cream/50">
        Kunin ang key sa{' '}
        <a href={KEYS_PAGE} target="_blank" rel="noreferrer" className="underline hover:text-gold">pahina ng API Keys ng ElevenLabs</a>{' '}
        (o sa menu sa kaliwa: MCP and API → API Keys). Gumawa ng bago, iwang bukas ang lahat ng permission at Never ang
        expire, at kopyahin agad. Diretso ito sa PC (worker/.env) at hindi na ipapakita ulit.
        May bayad ang ElevenLabs pagkaubos ng libreng titik bawat buwan; kapag kulang na o may problema, ang mga boses ng PC
        ang babasa sa buong reel, kaya hindi pumapalya ang reel.
      </p>
    </section>
  );
}
