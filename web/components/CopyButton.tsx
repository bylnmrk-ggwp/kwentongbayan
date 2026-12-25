'use client';
import { useState } from 'react';
import { Check } from 'lucide-react';

export function CopyButton({ text, label = 'Copy', done = 'Copied' }: { text: string; label?: string; done?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 1500);
  }
  return (
    <button type="button" onClick={copy} className="btn-ghost shrink-0 px-3 py-1 text-xs touch:text-sm">
      {state === 'copied' ? <>{done}<Check aria-hidden="true" className="icon" /></> : state === 'failed' ? 'Select and copy it' : label}
    </button>
  );
}
