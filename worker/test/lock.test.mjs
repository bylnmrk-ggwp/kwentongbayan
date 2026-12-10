import { test } from 'node:test';
import assert from 'node:assert/strict';
import { singleInstance } from '../lib/lock.mjs';

test('a second worker on the same PC is refused while the first runs, and allowed after it stops', async () => {
  const port = 47000 + Math.floor(Math.random() * 1000);
  const first = await singleInstance(port);
  await assert.rejects(singleInstance(port), { message: /another worker is already running/ });
  await new Promise(r => first.close(r));
  const again = await singleInstance(port);
  await new Promise(r => again.close(r));
});
