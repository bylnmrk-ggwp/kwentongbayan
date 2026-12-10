'use client';
import { useActionState } from 'react';
import { signIn } from '@/app/actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="card space-y-4 text-left">
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" required autoComplete="username" className="field"
          defaultValue={state?.values?.email} />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="field" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-gold w-full">{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
