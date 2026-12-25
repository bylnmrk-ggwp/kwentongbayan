// Who may open which page, the new-password rule and the email-link check, shared by proxy.ts, the password pages and
// their actions. Kept free of Next and Supabase so the tests can run it.

export const PASSWORD_MIN = 12;

// How long after the email link /bagong-password may set a password without the current one.
export const RECOVERY_WINDOW_S = 900;

export const LINK_EXPIRED = 'Luma na ang link. Humingi ng bago sa Nakalimutan ang password.';

const PROBLEMS = {
  en: { short: `The new password needs at least ${PASSWORD_MIN} characters.`, different: 'The two new passwords are different.' },
  tl: { short: `Kailangan ng ${PASSWORD_MIN} titik o higit pa ang bagong password.`, different: 'Magkaiba ang dalawang bagong password.' },
};

// What is wrong with a new password typed twice, or null. English for Settings, Tagalog for the new password page.
export function passwordProblem(next: string, confirm: string, lang: keyof typeof PROBLEMS = 'en'): string | null {
  if (next.length < PASSWORD_MIN) return PROBLEMS[lang].short;
  if (next !== confirm) return PROBLEMS[lang].different;
  return null;
}

// Whether the session came from the email link in the last 15 minutes, from the `amr` claim of its signed JWT (read
// with getClaims, which checks the signature, so a browser can't fake it). The ?code link signs in as `recovery`, the
// token_hash link as `otp`; this site has no other OTP or magic-link sign-in, so `otp` too means the owner's inbox.
// Only the object form counts: the string form carries no time.
export function cameFromEmailLink(amr: unknown, nowS: number): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some(entry => typeof entry === 'object' && entry !== null
    && (entry.method === 'recovery' || entry.method === 'otp')
    && typeof entry.timestamp === 'number' && nowS - entry.timestamp < RECOVERY_WINDOW_S);
}

// signedOut: the sign-in pages, which send a signed-in user to the studio. open: the email link, which signs the browser
// in, so it must work either way. signedIn: everything else, which sends a signed-out user to the open page,
// /mga-reel, not to a sign-in form (the owner's word, 2026-12-25). /login itself still opens by its address.
export function routeAccess(pathname: string): 'signedOut' | 'open' | 'signedIn' {
  if (pathname === '/login' || pathname === '/login/nakalimutan') return 'signedOut';
  if (pathname === '/auth/confirm') return 'open';
  return 'signedIn';
}

// Where proxy.ts sends this browser instead, or null to let it through.
export function redirectFor(pathname: string, signedIn: boolean): '/' | '/mga-reel' | null {
  const access = routeAccess(pathname);
  if (access === 'signedOut' && signedIn) return '/';
  if (access === 'signedIn' && !signedIn) return '/mga-reel';
  return null;
}

const NEW_PASSWORD = '/bagong-password';
const HERE = 'https://kwentongbayan.invalid';
const otherSite = (path: string) => path.startsWith('//') || path.startsWith('/\\');

// Where the email link goes after it signs in: a page on this site only, so a link can't send the owner elsewhere.
// "//x" and "/\x" are other sites to a browser, and the URL parser drops tabs and line breaks ("/\t/x" is "//x"), so the
// parser itself says where the path lands, and its cleaned path is what goes into the redirect. That path is checked
// again: working out dot segments makes "/.//x", "/..//x" and "/%2e//x" into "//x".
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || otherSite(next)) return NEW_PASSWORD;
  try {
    const url = new URL(next, HERE), out = url.pathname + url.search + url.hash;
    return url.origin === HERE && !otherSite(out) ? out : NEW_PASSWORD;
  } catch {
    return NEW_PASSWORD;
  }
}

// The server log line for an error Supabase returned. Its message can quote the email typed in, so only the status and
// the code (or the error's name) go in.
export function authErrorLine(where: string, error: { status?: number; code?: string; name?: string }): string {
  return `${where}: Supabase ${error.status ?? '-'} ${error.code ?? error.name ?? 'error'}`;
}
