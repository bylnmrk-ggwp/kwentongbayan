'use client';
import Link from 'next/link';
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { EllipsisVertical, Folder as FolderIcon, FolderInput, FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { createFolder, deleteFolder, moveReel, renameFolder, type FormState } from '@/app/actions';
import { FOLDER_NAME_MAX, type Folder } from '@/lib/reel';

const errorText = 'text-sm text-[#f0a49b]';

// "Bagong folder": opens a small form that makes a folder inside the one the list is open at.
export function NewFolderButton({ parent }: { parent: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const r = await createFolder(prev, form);
    if (!r?.error) setOpen(false);
    return r;
  }, null);
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="btn-ghost shrink-0 px-3 py-2"><FolderPlus aria-hidden="true" className="icon" />Bagong folder</button>;
  }
  return (
    <form action={action} className="card w-full space-y-3 p-4">
      <input type="hidden" name="parent" value={parent ?? ''} />
      <label htmlFor="new-folder" className="label">Pangalan ng bagong folder</label>
      <input id="new-folder" name="name" required autoFocus maxLength={FOLDER_NAME_MAX} defaultValue={state?.values?.name}
        placeholder="Hal. Mga Aswang" className="field" />
      {state?.error && <p role="alert" className={errorText}>{state.error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-gold flex-1 sm:flex-none">{pending ? 'Gumagawa…' : 'Gumawa'}</button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn-ghost flex-1 sm:flex-none">Kanselahin</button>
      </div>
    </form>
  );
}

// One folder in the list: tap it to open it; its menu (the three dots) renames or deletes it in place.
export function FolderCard({ folder, reels, folders }: { folder: Folder; reels: number; folders: number }) {
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
  const inside = [reels && `${reels} reel`, folders && `${folders} folder`].filter(Boolean).join(' · ') || 'Walang laman';

  if (mode === 'rename') return <RenameCard folder={folder} done={() => setMode('view')} />;
  if (mode === 'delete') return <DeleteCard folder={folder} done={() => setMode('view')} />;
  return (
    <div className="card flex items-center gap-1 p-0 transition hover:border-gold/60">
      <Link href={`/?folder=${folder.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3">
        <FolderIcon aria-hidden="true" className="size-8 shrink-0 text-gold" fill="currentColor" fillOpacity={0.2} strokeWidth={1.75} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{folder.name}</span>
          <span className="block text-xs text-cream/50">{inside}</span>
        </span>
      </Link>
      <FolderMenu name={folder.name} onRename={() => setMode('rename')} onDelete={() => setMode('delete')} />
    </div>
  );
}

function FolderMenu({ name, onRename, onDelete }: { name: string; onRename: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  const item = 'flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-white/10 focus:bg-white/10 focus:outline-none';
  return (
    <div ref={box} className="relative shrink-0 pr-1">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label={`Mga opsyon para sa folder na ${name}`}
        className="grid h-11 w-11 place-items-center rounded-full text-cream/70 hover:bg-white/10 hover:text-gold">
        <EllipsisVertical aria-hidden="true" className="size-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-1 top-12 z-20 w-40 overflow-hidden rounded-xl border border-white/15 bg-night shadow-xl shadow-black/40">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onRename(); }} className={item}><Pencil aria-hidden="true" className="icon" />I-rename</button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onDelete(); }} className={`${item} text-[#f0a49b]`}><Trash2 aria-hidden="true" className="icon" />Burahin</button>
        </div>
      )}
    </div>
  );
}

function RenameCard({ folder, done }: { folder: Folder; done: () => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const r = await renameFolder(folder.id, prev, form);
    if (!r?.error) done();
    return r;
  }, null);
  return (
    <form action={action} className="card space-y-3 p-3">
      <label htmlFor={`rename-${folder.id}`} className="label">Bagong pangalan</label>
      <input id={`rename-${folder.id}`} name="name" required autoFocus maxLength={FOLDER_NAME_MAX}
        defaultValue={state?.values?.name ?? folder.name} className="field" />
      {state?.error && <p role="alert" className={errorText}>{state.error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-gold flex-1 px-3">{pending ? 'Sine-save…' : 'I-save'}</button>
        <button type="button" onClick={done} disabled={pending} className="btn-ghost flex-1 px-3">Kanselahin</button>
      </div>
    </form>
  );
}

function DeleteCard({ folder, done }: { folder: Folder; done: () => void }) {
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const remove = () => start(async () => {
    setError('');
    const r = await deleteFolder(folder.id);
    if (r?.error) setError(r.error);
    else done();
  });
  return (
    <div className="card space-y-3 border-banig/60 p-3" role="alertdialog" aria-label={`Burahin ang ${folder.name}?`}>
      <p className="text-sm">
        Burahin ang <span className="font-semibold"><FolderIcon aria-hidden="true" className="icon mr-1" />{folder.name}</span>? Hindi mabubura ang mga reel at folder sa loob:
        ililipat sila sa labas nito.
      </p>
      {error && <p role="alert" className={errorText}>{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={remove} disabled={pending} className="btn-danger flex-1 px-3">{pending ? 'Binubura…' : 'Burahin'}</button>
        <button type="button" onClick={done} disabled={pending} className="btn-ghost flex-1 px-3">Huwag</button>
      </div>
    </div>
  );
}

// Moves one reel into a folder, or out of all of them. It shows the new folder at once and goes back if the move fails.
export function FolderPicker({ id, folder, options }: { id: string; folder: string | null; options: { id: string; label: string }[] }) {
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
        <span className="flex shrink-0 items-center gap-1.5"><FolderInput aria-hidden="true" className="icon" />Ilipat sa:</span>
        <select value={shown} onChange={e => move(e.target.value)} disabled={pending}
          className="field min-w-0 flex-1 truncate py-1.5 text-sm touch:text-base">
          <option value="">Walang folder (Lahat)</option>
          {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="text-xs text-[#f0a49b]">{error}</p>}
    </div>
  );
}
