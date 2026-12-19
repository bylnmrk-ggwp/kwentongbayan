import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authErrorLine, safeNext } from '@/lib/auth';

// The link in the "Nakalimutan ang password?" email. It signs this browser in (the session cookies come with the
// redirect); the session's signed `amr` claim is what later lets /bagong-password set a password (lib/auth.ts
// cameFromEmailLink).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (!(await signInFromLink(params))) redirect('/login/nakalimutan?mali=1');
  redirect(safeNext(params.get('next')));
}

// `code`: Supabase's default link, which only works in the browser that asked for it (its code verifier is a cookie
// there). `token_hash`: the link from the edited email template (README), which works in any browser or app.
async function signInFromLink(params: URLSearchParams): Promise<boolean> {
  const code = params.get('code'), tokenHash = params.get('token_hash'), type = params.get('type');
  if (type !== null && type !== 'recovery') return false;    // a sign-up or email-change link is not a password reset
  if (!code && !(tokenHash && type)) return false;
  const supabase = await createClient();
  const { error } = code ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash! });
  if (error) console.error(authErrorLine('auth/confirm', error));
  return !error;
}
