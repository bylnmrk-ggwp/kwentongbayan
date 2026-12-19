import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { RECOVERY_COOKIE, safeNext } from '@/lib/auth';

// The link in the "Nakalimutan ang password?" email. It signs this browser in (the session cookies come with the
// redirect) and marks it as having come from the email, for 15 minutes, so /bagong-password lets it set a password.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (!(await signInFromLink(params))) redirect('/login/nakalimutan?mali=1');
  (await cookies()).set(RECOVERY_COOKIE, '1', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 900 });
  redirect(safeNext(params.get('next')));
}

// `code`: Supabase's default link, which only works in the browser that asked for it (its code verifier is a cookie
// there). `token_hash`: the link from the edited email template (README), which works in any browser or app.
async function signInFromLink(params: URLSearchParams): Promise<boolean> {
  const code = params.get('code'), tokenHash = params.get('token_hash'), type = params.get('type');
  if (type !== null && type !== 'recovery') return false;    // a sign-up or email-change link is not a password reset
  const supabase = await createClient();
  if (code) return !(await supabase.auth.exchangeCodeForSession(code)).error;
  if (tokenHash && type === 'recovery') return !(await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })).error;
  return false;
}
