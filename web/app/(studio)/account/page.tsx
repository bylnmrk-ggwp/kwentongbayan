import type { Metadata } from 'next';
import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { PasswordForm } from './PasswordForm';

export const metadata: Metadata = { title: 'Account' };

export default function AccountPage() {
  return (
    <div className="max-w-md space-y-6">
      <h1 className="font-serif text-2xl font-bold text-gold">Account</h1>
      <Suspense fallback={null}><SignedInAs /></Suspense>
      <PasswordForm />
    </div>
  );
}

async function SignedInAs() {
  const { data } = await (await createClient()).auth.getClaims();
  return <p className="text-sm text-cream/70 wrap-anywhere">Signed in as {data?.claims.email}</p>;
}
