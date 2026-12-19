'use client';
import { useActionState } from 'react';
import { requestPasswordReset } from '@/app/actions';

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <form action={action} className="card space-y-4 text-left">
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="field"
          defaultValue={state?.values?.email} />
      </div>
      {state?.error && <p role="alert" className="text-sm text-[#f0a49b]">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-emerald-300">{state.ok}</p>}
      <button type="submit" disabled={pending} className="btn-gold w-full">{pending ? 'Ipinapadala…' : 'Ipadala ang link'}</button>
    </form>
  );
}
