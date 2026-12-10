'use client';
import { useState, useTransition } from 'react';
import type { FormState } from '@/app/actions';

// A button that runs a server action and shows its error. With `confirm`, it asks first, on the page itself.
export function ActionButton({ action, children, className = 'btn-ghost', confirm }: {
  action: () => Promise<FormState>; children: React.ReactNode; className?: string; confirm?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const run = () => start(async () => {
    setError('');
    const r = await action();
    if (r?.error) setError(r.error);
    setAsking(false);
  });
  return (
    <div className="space-y-2">
      {asking ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">{confirm}</span>
          <button type="button" onClick={run} disabled={pending} className={className}>{pending ? 'Working…' : 'Yes'}</button>
          <button type="button" onClick={() => setAsking(false)} disabled={pending} className="btn-ghost">Cancel</button>
        </div>
      ) : (
        <button type="button" onClick={confirm ? () => setAsking(true) : run} disabled={pending} className={className}>
          {pending ? 'Working…' : children}
        </button>
      )}
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
    </div>
  );
}
