'use client';
import { useActionState } from 'react';
import { setNewPassword, signOut } from '@/app/actions';
import { LINK_EXPIRED, PASSWORD_MIN } from '@/lib/auth';
import { SignOutForLink } from './SignOutForLink';

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(setNewPassword, null);
  return (
    <>
      <form action={action} className="card space-y-4 text-left">
        <div>
          <label htmlFor="password" className="label">Bagong password ({PASSWORD_MIN} titik o higit pa)</label>
          <input id="password" name="password" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className="field" />
        </div>
        <div>
          <label htmlFor="confirm" className="label">Ulitin ang bagong password</label>
          <input id="confirm" name="confirm" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className="field" />
        </div>
        {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-emerald-300">{state.ok}</p>}
        <button type="submit" disabled={pending} className="btn-gold w-full">{pending ? 'Sine-save…' : 'I-save ang bagong password'}</button>
      </form>
      {/* The link's 15 minutes ran out while the form was open: the way to a new link, outside the form above. */}
      {state?.error === LINK_EXPIRED && <SignOutForLink />}
      {/* The password changed but this browser could not sign out (setNewPassword): the studio's own sign-out. */}
      {state?.ok && <form action={signOut}><button type="submit" className="btn-ghost w-full">Mag-sign out</button></form>}
    </>
  );
}
