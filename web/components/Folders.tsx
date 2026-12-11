'use client';
import { useActionState, useOptimistic, useState, useTransition } from 'react';
import { createFolder, moveReel, renameFolder } from '@/app/actions';
import { FOLDER_NAME_MAX, type Folder } from '@/lib/reel';

export function NewFolderForm() {
  const [state, action, pending] = useActionState(createFolder, null);
  return (
    <details className="text-sm" open={!!state?.error}>
      <summary className="cursor-pointer text-cream/70 hover:text-gold">＋ Bagong folder</summary>
      <form action={action} className="mt-2 flex flex-wrap items-start gap-2">
        <label htmlFor="new-folder" className="sr-only">Pangalan ng folder</label>
        <input id="new-folder" name="name" required maxLength={FOLDER_NAME_MAX} defaultValue={state?.values?.name}
          placeholder="Hal. Mga Aswang" className="field max-w-xs flex-1" />
        <button type="submit" disabled={pending} className="btn-gold">{pending ? 'Gumagawa…' : 'Gumawa ng folder'}</button>
        {state?.error && <p role="alert" className="w-full text-sm text-[#f0a49b]">{state.error}</p>}
      </form>
    </details>
  );
}

export function RenameFolderForm({ folder }: { folder: Folder }) {
  const [state, action, pending] = useActionState(renameFolder.bind(null, folder.id), null);
  return (
    <form action={action} className="flex flex-wrap items-start gap-2">
      <label htmlFor="rename-folder" className="sr-only">Bagong pangalan ng folder</label>
      <input id="rename-folder" name="name" required maxLength={FOLDER_NAME_MAX} defaultValue={state?.values?.name ?? folder.name}
        className="field max-w-xs flex-1" />
      <button type="submit" disabled={pending} className="btn-ghost">{pending ? 'Sine-save…' : 'I-rename'}</button>
      {state?.error && <p role="alert" className="w-full text-sm text-[#f0a49b]">{state.error}</p>}
      {state?.ok && !pending && <p role="status" className="w-full text-sm text-emerald-300">Na-rename na.</p>}
    </form>
  );
}

// Moves one reel into a folder, or out of all of them. It shows the new folder at once and goes back if the move fails.
export function FolderPicker({ id, folder, folders }: { id: string; folder: string | null; folders: Folder[] }) {
  const [shown, show] = useOptimistic(folder ?? '');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const move = (value: string) => start(async () => {
    setError('');
    show(value);
    const r = await moveReel(id, value || null);
    if (r?.error) setError(r.error);
  });
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-2 text-xs text-cream/60">
        Folder:
        <select value={shown} onChange={e => move(e.target.value)} disabled={pending} className="field w-auto py-1 text-xs">
          <option value="">Walang folder</option>
          {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="text-xs text-[#f0a49b]">{error}</p>}
    </div>
  );
}
