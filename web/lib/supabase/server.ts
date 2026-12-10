import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// One client per request, signed in as whoever's session cookie came with it. Row-level security does the rest.
export async function createClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(toSet) {
        try {
          for (const { name, value, options } of toSet) store.set(name, value, options);
        } catch {
          // A page can't set cookies while rendering; proxy.ts has already refreshed the session for this request.
        }
      },
    },
  });
}
