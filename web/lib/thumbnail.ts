// The thumbnail's look: the owner's pick on the Settings page, saved in studio_settings (supabase/migrations/
// 20261220010000_thumbnail_look.sql). The PC draws every new reel's thumbnail with it (worker/lib/media.mjs, then
// brand/thumbnail.html, which draws the same choices: thumbnail.test.ts checks). The first of each list is the
// default, the look every thumbnail had before: the logo on, the title in gold Lora at the bottom. A default is saved
// as null, so a value no longer listed here draws as the default too.

export const THUMB_KULAY = [
  { key: 'ginto', label: 'Ginto', fill: 'linear-gradient(#fff2c4, #f3c65c 50%, #c7892d)' },
  { key: 'puti', label: 'Puti', fill: 'linear-gradient(#ffffff, #f4f4f4 50%, #d2d2d2)' },
  { key: 'dilaw', label: 'Dilaw', fill: 'linear-gradient(#fffbd0, #ffe14d 50%, #f5b800)' },
  { key: 'pula', label: 'Pula', fill: 'linear-gradient(#ffc9c0, #ff5a4a 50%, #d4231c)' },
] as const;
export const THUMB_FONT = [
  { key: 'klasiko', label: 'Klasiko' },     // Lora, the channel's own letters
  { key: 'makapal', label: 'Makapal' },     // Plus Jakarta Sans, extra bold
] as const;
export const THUMB_PUWESTO = [
  { key: 'ibaba', label: 'Sa ibaba' },
  { key: 'gitna', label: 'Sa gitna' },
] as const;

export type ThumbLook = {
  logo: boolean;
  kulay: (typeof THUMB_KULAY)[number]['key'];
  font: (typeof THUMB_FONT)[number]['key'];
  puwesto: (typeof THUMB_PUWESTO)[number]['key'];
};
export const DEFAULT_LOOK: ThumbLook = { logo: true, kulay: THUMB_KULAY[0].key, font: THUMB_FONT[0].key, puwesto: THUMB_PUWESTO[0].key };

export type ThumbRow = { thumb_logo?: boolean | null; thumb_kulay?: string | null; thumb_font?: string | null; thumb_puwesto?: string | null };
export const THUMB_COLUMNS = 'thumb_logo,thumb_kulay,thumb_font,thumb_puwesto';

const listed = <K extends string>(list: readonly { key: K }[], v: unknown): K | undefined => list.find(c => c.key === v)?.key;

// The saved look, each choice the default where nothing (or nothing listed) is saved. Only a saved false turns the
// logo off.
export function thumbLook(row: ThumbRow | null | undefined): ThumbLook {
  return {
    logo: row?.thumb_logo !== false,
    kulay: listed(THUMB_KULAY, row?.thumb_kulay) ?? DEFAULT_LOOK.kulay,
    font: listed(THUMB_FONT, row?.thumb_font) ?? DEFAULT_LOOK.font,
    puwesto: listed(THUMB_PUWESTO, row?.thumb_puwesto) ?? DEFAULT_LOOK.puwesto,
  };
}

// The form's choices as they are saved: a default as null. undefined when one isn't on its list. `logo` is the
// switch's value: 'on' when it is on (a switch that is off sends nothing).
export function parseThumbLook(form: { logo?: unknown; kulay?: unknown; font?: unknown; puwesto?: unknown }): Required<ThumbRow> | undefined {
  const kulay = listed(THUMB_KULAY, form.kulay), font = listed(THUMB_FONT, form.font), puwesto = listed(THUMB_PUWESTO, form.puwesto);
  if (!kulay || !font || !puwesto) return undefined;
  const orNull = <T,>(v: T, d: T) => (v === d ? null : v);
  return { thumb_logo: form.logo === 'on', thumb_kulay: orNull(kulay, DEFAULT_LOOK.kulay), thumb_font: orNull(font, DEFAULT_LOOK.font),
    thumb_puwesto: orNull(puwesto, DEFAULT_LOOK.puwesto) };
}
