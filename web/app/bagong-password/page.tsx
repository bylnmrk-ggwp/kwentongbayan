import type { Metadata } from 'next';
import { NewPasswordForm } from './NewPasswordForm';

export const metadata: Metadata = { title: 'Bagong password' };

// Opened by the email link (app/auth/confirm/route.ts), signed in with the recovery session it made.
export default function NewPasswordPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-6 text-center">
      <div>
        <h1 className="text-2xl font-bold text-gold">Bagong password</h1>
        <p className="text-sm text-cream/60">Gumawa ng bagong password para sa Kwentong Bayan Studio.</p>
      </div>
      <NewPasswordForm />
    </div>
  );
}
