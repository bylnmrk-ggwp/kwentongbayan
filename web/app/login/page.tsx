import type { Metadata } from 'next';
import Image from 'next/image';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-6 text-center">
      <Image src="/logo.png" alt="" width={140} height={140} className="mx-auto" priority />
      <div>
        <h1 className="font-serif text-2xl font-bold text-gold">Kwentong Bayan Studio</h1>
        <p className="text-sm text-cream/60">Mga alamat at kwento ng ating bayan</p>
      </div>
      <LoginForm />
    </div>
  );
}
