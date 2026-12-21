// ElevenLabs for the reels' voices (worker/lib/eleven.mjs). The owner pastes their API key on Settings; the
// website puts it in elevenlabs_inbox, which it can never read back, and the PC moves it into worker/.env within a
// few seconds. The PC says what became of it in worker_status.elevenlabs: on or off, the plan, the characters used
// this month, and why a key was refused. Never the key.

// What an ElevenLabs key looks like (sk_ and 48 letters now, 32 before), the spaces a copy brings taken off; null: not
// one. The same as worker/lib/eleven.mjs and the table's check.
export function parseElevenKey(text: string): string | null {
  const key = String(text ?? '').trim();
  return /^[A-Za-z0-9_-]{20,200}$/.test(key) ? key : null;
}

export type ElevenStatus = { on: boolean; tier: string | null; used: number | null; limit: number | null; error: string | null; checkedAt: string | null };

const count = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
const words = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// worker_status.elevenlabs as the PC wrote it, or null when it never has.
export function elevenStatus(raw: unknown): ElevenStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return { on: r.on === true, tier: words(r.tier), used: count(r.used), limit: count(r.limit), error: words(r.error), checkedAt: words(r.checked_at) };
}

// The card's first line: whether the reels read with ElevenLabs, and how much of the month is used.
export function elevenLine(s: ElevenStatus | null): string {
  if (!s) return 'Hindi pa naka-set. Ang mga boses ng PC ang bumabasa sa mga reel.';
  if (!s.on) return 'Naka-off: ang mga boses ng PC ang bumabasa sa mga reel.';
  const plan = s.tier ? ` (plan: ${s.tier})` : '';
  const used = s.used !== null && s.limit !== null ? ` Nagamit ngayong buwan: ${s.used.toLocaleString('en')} sa ${s.limit.toLocaleString('en')} titik.` : '';
  return `Naka-on${plan}: ang mga default na boses ng ElevenLabs ang bumabasa sa Tagalog na reel, ang kuwentista at ang mga tauhan ([lola], [ginoo], …); ang mga bata ay boses pa rin ng PC.${used}`;
}
