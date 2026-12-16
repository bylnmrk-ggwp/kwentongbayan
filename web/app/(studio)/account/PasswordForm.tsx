'use client';
import { useActionState } from 'react';
import { changePassword } from '@/app/actions';

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="card space-y-4">
      <h2 className="font-serif text-lg font-bold text-gold">Change password</h2>
      <div>
        <label htmlFor="current" className="label">Current password</label>
        <input id="current" name="current" type="password" required autoComplete="current-password" className="field" />
      </div>
      <div>
        <label htmlFor="password" className="label">New password (12 characters or more)</label>
        <input id="password" name="password" type="password" required minLength={12} autoComplete="new-password" className="field" />
      </div>
      <div>
        <label htmlFor="confirm" className="label">New password again</label>
        <input id="confirm" name="confirm" type="password" required minLength={12} autoComplete="new-password" className="field" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-emerald-300">{state.ok}</p>}
      <button type="submit" disabled={pending} className="btn-gold w-full sm:w-auto">{pending ? 'Saving…' : 'Change password'}</button>
    </form>
  );
}
