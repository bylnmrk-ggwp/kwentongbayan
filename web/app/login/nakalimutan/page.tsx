import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { ForgotForm } from './ForgotForm';

export const metadata: Metadata = { title: 'Nakalimutan ang password' };

// Emails a link that signs this browser in and opens /bagong-password (app/actions.ts requestPasswordReset).
export default function ForgotPage({ searchParams }: PageProps<'/login/nakalimutan'>) {
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-6 text-center">
      <Image src="/logo.png" alt="" width={140} height={140} className="mx-auto" priority />
      <div>
        <h1 className="text-2xl font-bold text-gold">Nakalimutan ang password?</h1>
        <p className="text-sm text-cream/60">Ilagay ang email mo. Padadalhan ka ng link para gumawa ng bagong password.</p>
      </div>
      <Suspense fallback={null}><LinkFailed searchParams={searchParams} /></Suspense>
      <ForgotForm />
      <Link href="/login" className="inline-flex min-h-11 items-center text-sm text-cream/70 underline-offset-4 hover:text-gold hover:underline">Bumalik sa Sign in</Link>
    </div>
  );
}

// ?mali=1: /auth/confirm could not use the link (old, used already, or opened in another browser).
async function LinkFailed({ searchParams }: { searchParams: PageProps<'/login/nakalimutan'>['searchParams'] }) {
  if ((await searchParams).mali !== '1') return null;
  return <p role="alert" className="text-sm text-[#f0a49b]">Hindi gumana o luma na ang link. Humingi ng bago sa ibaba.</p>;
}
