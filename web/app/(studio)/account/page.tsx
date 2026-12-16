import type { Metadata } from 'next';
import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { pcState } from '@/lib/reel';
import { PushToggle } from '@/components/PushToggle';
import { StorageCard } from '@/components/Storage';
import { PasswordForm } from './PasswordForm';

export const metadata: Metadata = { title: 'Account' };

export default function AccountPage() {
  return (
    <div className="max-w-md space-y-6">
      <h1 className="font-serif text-2xl font-bold text-gold">Account</h1>
      <Suspense fallback={null}><SignedInAs /></Suspense>
      <Suspense fallback={null}><PhoneNotifications /></Suspense>
      <Suspense fallback={null}><StorageCard /></Suspense>
      <PasswordForm />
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

async function SignedInAs() {
  const { data } = await (await createClient()).auth.getClaims();
  return <p className="text-sm text-cream/70 wrap-anywhere">Signed in as {data?.claims.email}</p>;
}
