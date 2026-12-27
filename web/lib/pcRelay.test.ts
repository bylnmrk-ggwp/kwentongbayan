import assert from 'node:assert/strict';
import { createCipheriv, createHash } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { relay } from './pcRelay.ts';

const KEY = 'k'.repeat(43), GIST = 'a'.repeat(32), PC = 'https://some-pc-name.trycloudflare.com', LIVE = 'https://kwentongbayan.vercel.app';
const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
function sealed(text: string) {
  const iv = Buffer.alloc(12, 7), c = createCipheriv('aes-256-gcm', createHash('sha256').update(`address ${KEY}`).digest(), iv);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}
function net(address = PC) {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return url.startsWith('https://gist.') ? new Response(sealed(address)) : Response.json({ reels: [] });
  }) as typeof fetch;
  return calls;
}
const ask = (init: RequestInit = {}, key = KEY) => new Request(`${LIVE}/mga-reel/pc/api`, { ...init, headers: { authorization: `Bearer ${key}`, 'x-gist': GIST, ...init.headers } });

test('the list comes through the site, with where the PC is', async () => {
  const calls = net(), r = await relay(ask(), 'api');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-pc'), PC);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(calls[1].url, `${PC}/api`);
});

test('an order carries its own origin, never a made-up one', async () => {
  for (const origin of [LIVE, 'https://iba.example']) {
    const calls = net();
    await relay(ask({ method: 'POST', body: '{"id":"x"}', headers: { origin, 'content-type': 'application/json' } }), 'api/cancel');
    const h = calls[1].init.headers as Record<string, string>;
    assert.equal(h.Origin, origin);
    assert.equal(calls[1].init.body, '{"id":"x"}');
  }
});

test('without the right key nothing reaches the PC', async () => {
  const calls = net();
  assert.equal((await relay(ask({}, 'short'), 'api')).status, 401);
  assert.equal(calls.length, 0);
  assert.equal((await relay(ask({}, 'x'.repeat(43)), 'api')).status, 502);
  assert.ok(calls.every(c => c.url.startsWith('https://gist.')));
});

test('only the studio orders, and only to a tunnel address', async () => {
  let calls = net();
  for (const path of ['', 'api/cancel', '../x', 'video.mp4']) assert.equal((await relay(ask(), path)).status, 404);
  assert.equal(calls.length, 0);
  calls = net('https://iba.example');
  assert.equal((await relay(ask(), 'api')).status, 502);
  assert.ok(calls.every(c => c.url.startsWith('https://gist.')));
});
