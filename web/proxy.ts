import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { redirectFor } from '@/lib/auth';

// Keeps the Supabase session fresh, sends anyone who isn't signed in to /mga-reel, and a signed-in browser away from the
// sign-in pages (lib/auth.ts redirectFor).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let noCache: Record<string, string> = {};    // Supabase's headers that keep auth cookies out of any cache
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        noCache = { ...noCache, ...headers };
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const away = redirectFor(request.nextUrl.pathname, Boolean(data?.claims));

  if (away) {
    const to = NextResponse.redirect(new URL(away, request.url));
    for (const c of response.cookies.getAll()) to.cookies.set(c);
    for (const [key, value] of Object.entries(noCache)) to.headers.set(key, value);
    return to;
  }
  return response;
}

export const config = {
  // Everything but Next's own files, the public brand images (link previews must load without signing in), and the
  // service worker and app manifest, which the browser fetches on its own, without the session (app/manifest.ts,
  // public/sw.js). And /mga-reel, a page of covers and captions the owner wanted open to anyone (app/mga-reel):
  // made from files on the PC, with nothing from the database. Its new-reel form talks only to the visitor's own PC.
  matcher: ['/((?!_next/static|_next/image|logo\\.png|icon\\.png|apple-icon\\.png|opengraph-image|sw\\.js|mga-reel(?:/|$)|manifest\\.webmanifest).*)'],
};
