import type { Metadata } from 'next';
import { Suspense } from 'react';
import { UserRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { pcState } from '@/lib/reel';
import { ElevenLabsCard } from '@/components/ElevenLabsCard';
import { PushToggle } from '@/components/PushToggle';
import { StorageCard } from '@/components/Storage';
import { ThumbnailForm } from '@/components/ThumbnailForm';
import { THUMB_COLUMNS, thumbLook } from '@/lib/thumbnail';
import { elevenStatus } from '@/lib/eleven';
import { PasswordForm } from './PasswordForm';

export const metadata: Metadata = { title: 'Settings' };

// Settings: the account (email, password), phone notifications, the thumbnail's look, the ElevenLabs key for the
// characters' voices, and where the videos are kept (the PC and the cloud).
export default function AccountPage() {
  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-2xl font-bold text-gold">Settings</h1>
      <section className="space-y-3" aria-labelledby="account-title">
        <h2 id="account-title" className="text-lg font-bold text-gold"><UserRound aria-hidden="true" className="icon mr-1.5" />Account</h2>
        <Suspense fallback={null}><SignedInAs /></Suspense>
        <PasswordForm />
      </section>
      <Suspense fallback={null}><PhoneNotifications /></Suspense>
      <Suspense fallback={null}><Thumbnail /></Suspense>
      <Suspense fallback={null}><ElevenLabs /></Suspense>
      <Suspense fallback={null}><StorageCard /></Suspense>
    </div>
  );
}

// Read once per request, after the request's cookies (createClient).
const clock = () => Date.now();

// The switch for phone notifications, with the key the PC signs them with (none until the PC has keys) and whether it
// is on to send the test.
async function PhoneNotifications() {
  const { data } = await (await createClient()).from('worker_status').select('seen_at,push_key').maybeSingle();
  return <PushToggle pushKey={data?.push_key ?? null} pcOnline={pcState(data?.seen_at, clock()).online} />;
}

// The thumbnail's look as saved: the default (the logo on) until the owner saves one.
async function Thumbnail() {
  const { data, error } = await (await createClient()).from('studio_settings').select(THUMB_COLUMNS).maybeSingle();
  return <ThumbnailForm saved={thumbLook(error ? null : data)} />;
}

// What the PC says about the ElevenLabs key (worker_status.elevenlabs): nothing until it has looked.
async function ElevenLabs() {
  const { data } = await (await createClient()).from('worker_status').select('elevenlabs').maybeSingle();
  return <ElevenLabsCard status={elevenStatus(data?.elevenlabs)} />;
}

async function SignedInAs() {
  const { data } = await (await createClient()).auth.getClaims();
  return <p className="text-sm text-cream/70 wrap-anywhere">Signed in as {data?.claims.email}</p>;
}
