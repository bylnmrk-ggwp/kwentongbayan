import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { keepForGood, keepLink, parseLink, unseal } from './phoneLink.ts';

const key = randomBytes(32).toString('base64url');
// As the PC seals it (studio-pc/phone.mjs seal).
function seal(text: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', createHash('sha256').update(`address ${key}`).digest(), iv);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}

test('the QR link is a key and a gist, and nothing else', () => {
  const gist = 'a1'.repeat(16);
  assert.deepEqual(parseLink(`${key}.${gist}`), { key, gist });
  for (const bad of ['', null, key, `${key}.`, `${key}.${gist}/../x`, `${key}.xyz`, `short.${gist}`]) assert.equal(parseLink(bad), null, String(bad));
});

test('a scanned code is the whole link; another code is refused', () => {
  const gist = 'a1'.repeat(16);
  assert.deepEqual(keepLink(`https://kwentongbayan.vercel.app/mga-reel#susi=${key}.${gist}`), { key, gist });
  for (const bad of ['https://example.com', 'WIFI:S:x;;', '']) assert.equal(keepLink(bad), null, bad);
});

test('only the key opens the PC\'s address, and a changed one is refused', async () => {
  const sealed = seal('https://a-b.trycloudflare.com');
  assert.equal(await unseal(`${sealed}\n`, key), 'https://a-b.trycloudflare.com');
  await assert.rejects(unseal(sealed, randomBytes(32).toString('base64url')));
  const bent = Buffer.from(sealed, 'base64url'); bent[14] ^= 1;
  await assert.rejects(unseal(bent.toString('base64url'), key));
});

test('the browser is asked once to keep the key for good, and a refusal or an old browser breaks nothing', async () => {
  let asked = 0;
  const browser = (kept: boolean, agrees: boolean) => ({ persisted: async () => kept, persist: async () => { asked++; return agrees; } });
  assert.equal(await keepForGood(browser(false, true)), true);
  assert.equal(await keepForGood(browser(true, false)), true);
  assert.equal(asked, 1);
  assert.equal(await keepForGood(browser(false, false)), false);
  assert.equal(await keepForGood({ persisted: async () => { throw new Error('no'); }, persist: async () => true }), false);
});
