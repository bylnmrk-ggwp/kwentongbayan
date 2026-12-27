// The owner's phone and the studio on their PC. A QR code on the PC opens /mga-reel#susi=<key>.<gist id> once; the key
// stays in this browser and goes with every order (studio-pc/phone.mjs). The PC's address changes each time its studio
// opens, so the PC keeps it in the gist, sealed with the key: only the key opens it, and nobody else can swap it.
export type PhoneLink = { key: string; gist: string };
const KEPT = 'pc-susi';

export function parseLink(raw: string | null | undefined): PhoneLink | null {
  const m = /^([\w-]{43})\.([0-9a-f]{20,40})$/.exec(raw ?? '');
  return m && { key: m[1], gist: m[2] };
}

// Keeps the link a scanned QR code holds (the whole address, or only its key part), or null when it is another code.
export function keepLink(scanned: string): PhoneLink | null {
  const raw = scanned.trim().replace(/^https:\/\/[^#]*#susi=/, ''), link = parseLink(raw);
  try { if (link) localStorage.setItem(KEPT, raw); } catch { /* private window: good until it closes */ }
  return link;
}

// The link from the QR code, kept and taken out of the address (and the history), or the one kept before.
export function readLink(): PhoneLink | null {
  const scanned = /^#susi=(.+)$/.exec(location.hash)?.[1];
  try {
    if (scanned) {
      keepLink(scanned);
      history.replaceState(null, '', location.pathname);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    return parseLink(scanned) ?? parseLink(localStorage.getItem(KEPT));
  } catch {
    return parseLink(scanned);
  }
}

// One scan is meant to last: asks the browser not to clear this site's storage by itself, as it may when space runs low
// or the site goes unvisited. True when it agrees; the key works either way until something clears it.
export async function keepForGood(storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = globalThis.navigator?.storage): Promise<boolean> {
  try { return !!storage?.persist && (await storage.persisted() || await storage.persist()); } catch { return false; }
}

const bytes = (s: string) => Uint8Array.from(atob(s.trim().replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// Opens what the PC sealed: 12 bytes of nonce, then the AES-256-GCM text and its tag. Throws for a wrong key.
export async function unseal(sealed: string, key: string): Promise<string> {
  const raw = bytes(sealed);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`address ${key}`));
  const aes = await crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, aes, raw.slice(12)));
}

// Where the PC's studio is now: only from the owner's own gists. GitHub keeps a copy for minutes, so each ask has its own address.
export async function findPc({ key, gist }: PhoneLink, signal?: AbortSignal): Promise<string> {
  const r = await fetch(`https://gist.githubusercontent.com/bylnmrk-ggwp/${gist}/raw/studio.txt?t=${Date.now()}`, { cache: 'no-store', referrerPolicy: 'no-referrer', signal });
  if (!r.ok) throw new Error(String(r.status));
  const url = await unseal(await r.text(), key);
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url)) throw new Error('address');
  return url;
}
