'use client';
import Link from 'next/link';
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { EllipsisVertical, FolderInput, FolderPlus, Palette, Pencil, Trash2 } from 'lucide-react';
import { createFolder, deleteFolder, moveReel, renameFolder, styleFolder, type FormState } from '@/app/actions';
import { FOLDER_NAME_MAX, type Folder } from '@/lib/reel';
import { FOLDER_ICONS, FOLDER_KULAY, folderLook, parseIcon, parseKulay } from '@/lib/folderStyle';
import { FolderGlyph } from '@/components/FolderGlyph';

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

// One folder in the list: tap it to open it; its menu (the three dots) renames it, changes its colour and icon, or
// deletes it, in place. On a phone, two in a row, the name is under the icon and the menu in the corner.
export function FolderCard({ folder, reels, folders }: { folder: Folder; reels: number; folders: number }) {
  const [mode, setMode] = useState<'view' | 'rename' | 'style' | 'delete'>('view');
  const inside = [reels && `${reels} reel`, folders && `${folders} folder`].filter(Boolean).join(' · ') || 'Walang laman';

  if (mode === 'rename') return <RenameCard folder={folder} done={() => setMode('view')} />;
  if (mode === 'style') return <StyleCard folder={folder} done={() => setMode('view')} />;
  if (mode === 'delete') return <DeleteCard folder={folder} done={() => setMode('view')} />;
  return (
    <div className="card relative flex h-full items-center gap-1 p-0 transition hover:border-gold/60">
      <Link href={`/?folder=${folder.id}`} className="flex min-w-0 flex-1 flex-col gap-1 self-stretch p-2.5 sm:flex-row sm:items-center sm:gap-3 sm:p-3 sm:pr-0">
        <FolderGlyph folder={folder} className="size-6 sm:size-8" />
        <span className="min-w-0">
          <span className="line-clamp-2 text-sm font-semibold leading-tight wrap-anywhere sm:line-clamp-1 sm:text-base sm:leading-snug">{folder.name}</span>
          <span className="block text-xs text-cream/50">{inside}</span>
        </span>
      </Link>
      <FolderMenu name={folder.name} onRename={() => setMode('rename')} onStyle={() => setMode('style')} onDelete={() => setMode('delete')} />
    </div>
  );
}

function FolderMenu({ name, onRename, onStyle, onDelete }: { name: string; onRename: () => void; onStyle: () => void; onDelete: () => void }) {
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
    <div ref={box} className="absolute right-0 top-0 shrink-0 sm:relative sm:pr-1">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label={`Mga opsyon para sa folder na ${name}`}
        className="grid h-11 w-11 place-items-center rounded-full text-cream/70 hover:bg-white/10 hover:text-gold">
        <EllipsisVertical aria-hidden="true" className="size-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-1 top-12 z-20 w-44 overflow-hidden rounded-xl border border-white/15 bg-night shadow-xl shadow-black/40">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onRename(); }} className={item}><Pencil aria-hidden="true" className="icon" />I-rename</button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onStyle(); }} className={item}><Palette aria-hidden="true" className="icon" />Kulay at icon</button>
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

// "Kulay at icon": the folder's colour and icon (lib/folderStyle.ts), shown on the folder at the top as they are picked.
// "Karaniwan" is the default colour: gold for the folder, a logo's own brand colour.
function StyleCard({ folder, done }: { folder: Folder; done: () => void }) {
  const [kulay, setKulay] = useState<string>(parseKulay(folder.kulay) ?? '');
  const [icon, setIcon] = useState<string>(parseIcon(folder.icon) ?? '');
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const r = await styleFolder(folder.id, prev, form);
    if (!r?.error) done();
    return r;
  }, null);
  // The pick wears a ring outside it as well as a white border, so it shows on the white swatch too.
  const ring = 'peer-checked:border-cream peer-checked:ring-2 peer-checked:ring-cream peer-checked:ring-offset-2 peer-checked:ring-offset-dusk peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold';
  const swatch = (value: string, label: string, color: string) => (
    <label key={value || 'karaniwan'} title={label} className="relative cursor-pointer">
      <input type="radio" name="kulay" value={value} checked={kulay === value} onChange={() => setKulay(value)} className="peer sr-only" />
      <span aria-hidden="true" style={{ background: color }}
        className={`block size-9 rounded-full border-2 border-white/15 transition touch:size-11 ${ring}`} />
      <span className="sr-only">{label}</span>
    </label>
  );
  return (
    <form action={action} className="card space-y-4 p-3">
      <p className="flex min-w-0 items-center gap-3">
        <FolderGlyph folder={{ kulay, icon }} className="size-8" />
        <span className="min-w-0 truncate font-semibold">{folder.name}</span>
      </p>
      <fieldset disabled={pending}>
        <legend className="label">Kulay</legend>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative cursor-pointer">
            <input type="radio" name="kulay" value="" checked={kulay === ''} onChange={() => setKulay('')} className="peer sr-only" />
            <span className={`flex h-9 items-center gap-1.5 rounded-full border-2 border-white/15 px-3 text-sm transition touch:h-11 ${ring}`}>
              <span aria-hidden="true" className="size-3.5 rounded-full" style={{ background: folderLook({ icon }).color }} />Karaniwan
            </span>
          </label>
          {FOLDER_KULAY.map(k => swatch(k.key, k.label, k.hex))}
        </div>
      </fieldset>
      <fieldset disabled={pending}>
        <legend className="label">Icon</legend>
        <div className="grid grid-cols-4 gap-2">
          {FOLDER_ICONS.map(i => {
            const value = i.key === 'folder' ? '' : i.key;
            return (
              <label key={i.key} className="relative cursor-pointer">
                <input type="radio" name="icon" value={value} checked={icon === value} onChange={() => setIcon(value)} className="peer sr-only" />
                <span className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-white/10 bg-white/5 px-1 py-2 transition peer-checked:bg-white/10 ${ring}`}>
                  <FolderGlyph folder={{ kulay, icon: i.key }} className="size-6" />
                  <span className="text-[11px] leading-tight text-cream/80">{i.label}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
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
        Burahin ang <span className="font-semibold"><FolderGlyph folder={folder} className="icon mr-1" />{folder.name}</span>? Hindi mabubura ang mga reel at folder sa loob:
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
// `compact`: on a narrow phone card the words "Ilipat sa:" are only for a screen reader.
export function FolderPicker({ id, folder, options, compact = false }: {
  id: string; folder: string | null; options: { id: string; label: string }[]; compact?: boolean;
}) {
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
        <span className={`flex shrink-0 items-center gap-1.5 ${compact ? 'max-sm:sr-only' : ''}`}><FolderInput aria-hidden="true" className="icon" />Ilipat sa:</span>
        <select value={shown} onChange={e => move(e.target.value)} disabled={pending}
          className={`field min-w-0 flex-1 truncate py-1.5 text-sm touch:text-base ${compact ? 'max-sm:px-2' : ''}`}>
          <option value="">Walang folder (Lahat)</option>
          {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="text-xs text-[#f0a49b]">{error}</p>}
    </div>
  );
}
