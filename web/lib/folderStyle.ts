// A folder's own colour and icon (supabase/migrations/20261219020000_folder_kulay.sql), picked from these short lists
// in the folder's menu. null is the default: the gold folder, or a brand icon in its brand's own colour. The database
// only keeps the values short and plain, so a colour or icon added here needs no migration; a value these lists no
// longer have draws as the default.

// Colours that read on the near-black page (each at least 3:1 against it, like any icon).
export const FOLDER_KULAY = [
  { key: 'ginto', label: 'Ginto', hex: '#ecbd52' },
  { key: 'pula', label: 'Pula', hex: '#f87171' },
  { key: 'kahel', label: 'Kahel', hex: '#fb923c' },
  { key: 'dilaw', label: 'Dilaw', hex: '#fde047' },
  { key: 'berde', label: 'Berde', hex: '#4ade80' },
  { key: 'langit', label: 'Langit', hex: '#38bdf8' },
  { key: 'asul', label: 'Asul', hex: '#3b82f6' },
  { key: 'lila', label: 'Lila', hex: '#a78bfa' },
  { key: 'rosas', label: 'Rosas', hex: '#f472b6' },
  { key: 'puti', label: 'Puti', hex: '#e4e4e7' },
] as const;

// The folder itself, or a social media logo. `tint` is the icon's colour when the owner picks none: the brand's own,
// or the page's text colour for a black logo (black on the near-black page would not show).
export const FOLDER_ICONS = [
  { key: 'folder', label: 'Folder', tint: '#ecbd52' },
  { key: 'facebook', label: 'Facebook', tint: '#0866ff' },
  { key: 'messenger', label: 'Messenger', tint: '#0866ff' },
  { key: 'tiktok', label: 'TikTok', tint: '#f4f4f6' },
  { key: 'youtube', label: 'YouTube', tint: '#ff0000' },
  { key: 'instagram', label: 'Instagram', tint: '#ff0069' },
  { key: 'threads', label: 'Threads', tint: '#f4f4f6' },
  { key: 'x', label: 'X', tint: '#f4f4f6' },
] as const;

export type FolderKulay = (typeof FOLDER_KULAY)[number]['key'];
export type FolderIconKey = (typeof FOLDER_ICONS)[number]['key'];

// A picked colour as it is saved: '' (the default) is null, a colour on the list is its key, anything else undefined.
export function parseKulay(raw: unknown): FolderKulay | null | undefined {
  const v = String(raw ?? '').trim();
  if (!v) return null;
  return FOLDER_KULAY.find(k => k.key === v)?.key;
}

// A picked icon as it is saved: '' or 'folder' (the default) is null, a logo on the list is its key, anything else undefined.
export function parseIcon(raw: unknown): FolderIconKey | null | undefined {
  const v = String(raw ?? '').trim();
  if (!v || v === 'folder') return null;
  return FOLDER_ICONS.find(i => i.key === v)?.key;
}

// What a folder is drawn with: its icon (a value no longer on the list is the folder) and that icon's colour.
export function folderLook(f: { kulay?: string | null; icon?: string | null } | null | undefined): { icon: FolderIconKey; color: string } {
  const icon = FOLDER_ICONS.find(i => i.key === f?.icon) ?? FOLDER_ICONS[0];
  const kulay = FOLDER_KULAY.find(k => k.key === f?.kulay);
  return { icon: icon.key, color: kulay?.hex ?? icon.tint };
}
