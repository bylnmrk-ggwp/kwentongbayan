import { findPc, parseLink } from './phoneLink.ts';

// The website's own way to the studio on the owner's PC, for a device whose network can't look up the PC's address (a home
// router that drops lookups): the device only needs to reach this site. It opens nothing new. The key the device sends
// must open the owner's gist to find the PC at all, and the PC checks the key and the origin again, as when asked directly.
const NONE = { 'Cache-Control': 'no-store' };
const say = (status: number, error: string) => Response.json({ error }, { status, headers: NONE });

export async function relay(request: Request, path: string): Promise<Response> {
  const post = request.method === 'POST';
  if (!(post ? /^api\/[a-z]+$/ : /^api$/).test(path)) return say(404, 'Wala nito.');
  const key = /^Bearer ([\w-]{43})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const link = parseLink(`${key}.${request.headers.get('x-gist')}`);
  if (!link) return say(401, 'I-scan ulit ang QR code sa PC.');
  try {
    const pc = await findPc(link);
    const origin = request.headers.get('origin');
    const r = await fetch(`${pc}/${path}`, {
      method: request.method, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(50_000),
      headers: { Authorization: `Bearer ${link.key}`, ...(origin && { Origin: origin }), ...(post && { 'Content-Type': request.headers.get('content-type') ?? '' }) },
      ...(post && { body: await request.text() }),
    });
    // X-Pc: where the PC is, for its videos and covers, which are too big to come this way.
    return new Response(r.body, { status: r.status, headers: { ...NONE, 'Content-Type': r.headers.get('content-type') ?? 'application/json', 'X-Pc': pc } });
  } catch {
    return say(502, 'Hindi maabot ang PC mo.');
  }
}
