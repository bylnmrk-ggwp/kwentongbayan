import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEND_MAX_BYTES, sendProblem } from './send.ts';

test('4 million letters go through; more than one request can carry is stopped with a reason, before it is sent', () => {
  assert.equal(sendProblem(['a'.repeat(4_000_000), 'notes']), null);
  assert.match(sendProblem(['a'.repeat(5_000_000)])!, /Walang nabura/);
  assert.ok(sendProblem(['ñ'.repeat(3_000_000)]), 'counted in bytes, not letters');
  assert.ok(SEND_MAX_BYTES < 4_500_000, "under Vercel's limit");
});

test("no text box of the reel forms has a limit, and the server's own limit is Vercel's", () => {
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const f of ['NewReelForm', 'NextEpisode', 'ScriptEditor', 'KantaField']) assert.doesNotMatch(read(`components/${f}.tsx`), /maxLength/, f);
  assert.match(read('next.config.ts'), /bodySizeLimit: '4\.5mb'/);
});
