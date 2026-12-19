// Who may open which page, and the new-password rule, shared by proxy.ts, the password forms and their actions. Kept
// free of Next and Supabase so the tests can run it.

export const PASSWORD_MIN = 12;

// The cookie /auth/confirm sets once the email link works. Only with it can /bagong-password set a password without the
// current one: the recovery session alone is an ordinary session, the same one an open studio on the phone has.
export const RECOVERY_COOKIE = 'kb-recovery';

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

// signedOut: the sign-in pages, which send a signed-in user to the studio. open: the email link, which signs the browser
// in, so it must work either way. signedIn: everything else, which sends a signed-out user to /login.
export function routeAccess(pathname: string): 'signedOut' | 'open' | 'signedIn' {
  if (pathname === '/login' || pathname === '/login/nakalimutan') return 'signedOut';
  if (pathname === '/auth/confirm') return 'open';
  return 'signedIn';
}

const NEW_PASSWORD = '/bagong-password';
const HERE = 'https://kwentongbayan.invalid';

// Where the email link goes after it signs in: a page on this site only, so a link can't send the owner elsewhere.
// "//x" and "/\x" are other sites to a browser, and the URL parser drops tabs and line breaks ("/\t/x" is "//x"), so the
// last check asks the parser itself where the path lands.
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return NEW_PASSWORD;
  try {
    return new URL(next, HERE).origin === HERE ? next : NEW_PASSWORD;
  } catch {
    return NEW_PASSWORD;
  }
}
