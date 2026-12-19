import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { cameFromEmailLink } from '@/lib/auth';
import { NewPasswordForm } from './NewPasswordForm';
import { SignOutForLink } from './SignOutForLink';

export const metadata: Metadata = { title: 'Bagong password' };

// Opened by the email link (app/auth/confirm/route.ts), signed in with the session it made.
export default function NewPasswordPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-6 text-center">
      <h1 className="text-2xl font-bold text-gold">Bagong password</h1>
      <Suspense fallback={null}><FromEmailLink /></Suspense>
    </div>
  );
}

// Read once per request, after the request's cookies (createClient).
const clock = () => Date.now();

// The form only for a session from the email link (setNewPassword checks again when it is sent). Any other signed-in
// browser gets no form: Settings changes the password with the current one, or signing out lets it ask for a link.
async function FromEmailLink() {
  const { data } = await (await createClient()).auth.getClaims();
  if (data && cameFromEmailLink(data.claims.amr, clock() / 1000)) {
    return (
      <>
        <p className="text-sm text-cream/60">Gumawa ng bagong password para sa Kwentong Bayan Studio.</p>
        <NewPasswordForm />
      </>
    );
  }
  return (
    <div className="card space-y-4 text-left text-sm text-cream/80">
      <p>
        Para palitan ang password habang naka-sign in, pumunta sa{' '}
        <Link href="/account" className="text-gold underline underline-offset-4">Account → Change password</Link>.
      </p>
      <SignOutForLink />
    </div>
  );
}
