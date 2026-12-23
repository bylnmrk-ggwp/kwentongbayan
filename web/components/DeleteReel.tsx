'use client';
import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteReel } from '@/app/actions';

// The bin on a reel's card in the list. It asks first, on the card itself, and the list stays where it is.
export function DeleteReel({ id, title }: { id: string; title: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const remove = () => start(async () => {
    setError('');
    const r = await deleteReel(id, true);
    if (r?.error) setError(r.error);
  });
  if (!asking) {
    return (
      <button type="button" onClick={() => { setError(''); setAsking(true); }} aria-label={`Burahin ang reel na ${title}`} title="Burahin"
        className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 text-[#f0a49b] hover:border-banig hover:bg-banig hover:text-cream">
        <Trash2 aria-hidden="true" className="size-5" />
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={`Burahin ang reel na ${title}?`} className="w-full space-y-3 rounded-xl border border-banig/60 p-3">
      <p className="text-sm">Burahin ang reel na ito, pati ang video at thumbnail nito sa website? Hindi na ito maibabalik.</p>
      {error && <p role="alert" className="text-sm text-[#f0a49b]">{error}</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={remove} disabled={pending} className="btn-danger px-3 sm:flex-1">{pending ? 'Binubura…' : 'Burahin'}</button>
        <button type="button" autoFocus onClick={() => setAsking(false)} disabled={pending} className="btn-ghost px-3 sm:flex-1">Huwag</button>
      </div>
    </div>
  );
}
