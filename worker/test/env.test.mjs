import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setEnv } from '../lib/env.mjs';

test('setEnv replaces lines that are there, adds the rest, and keeps every other line', () => {
  assert.equal(setEnv('A=1\nFB_PAGE_ID=old\nB=2\n', { FB_PAGE_ID: '7', FB_PAGE_TOKEN: 't' }), 'A=1\nFB_PAGE_ID=7\nB=2\nFB_PAGE_TOKEN=t\n');
  assert.equal(setEnv('A=1\r\nB=2', { C: '3' }), 'A=1\r\nB=2\r\nC=3\r\n', 'Windows line endings stay');
  assert.equal(setEnv('', { C: '3' }), 'C=3\n');
  assert.equal(setEnv('# FB_PAGE_ID=x\nFB_PAGE_ID_OLD=y\n', { FB_PAGE_ID: '7' }), '# FB_PAGE_ID=x\nFB_PAGE_ID_OLD=y\nFB_PAGE_ID=7\n', 'only the exact key');
});
