'use server';
// The Settings page's ElevenLabs card (lib/eleven.ts): save a key for the PC to take, or take it out. Runs as the
// signed-in owner; row-level security lets them add to elevenlabs_inbox, never read it.
import { refresh } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { parseElevenKey } from '@/lib/eleven';
import type { FormState } from '@/app/actions';

export async function saveElevenKey(_: FormState, form: FormData): Promise<FormState> {
  const key = parseElevenKey(String(form.get('key') ?? ''));
  if (!key) return { error: 'Hindi ito mukhang API key ng ElevenLabs. Kopyahin ang buong key (nagsisimula sa sk_).' };
  const supabase = await createClient();
  const { error } = await supabase.from('elevenlabs_inbox').insert({ api_key: key });
  if (error) return { error: 'Hindi na-save. Subukan ulit.' };
  refresh();
  return { ok: 'Na-save. Kukunin ito ng PC sa loob ng ilang segundo (kapag bukas ito) at susuriin.' };
}

// "Alisin": the PC takes the key out of worker/.env; the characters go back to the PC's voices.
export async function removeElevenKey(): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from('elevenlabs_inbox').insert({ api_key: '' });
  if (error) return { error: 'Hindi naalis. Subukan ulit.' };
  refresh();
  return null;
}
