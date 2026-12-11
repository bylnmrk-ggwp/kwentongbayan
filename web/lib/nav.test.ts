import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCurrent } from './nav.ts';

test('the sidebar marks the page that is open, and a reel counts as Mga reel', () => {
  assert.equal(isCurrent('/', '/'), true);
  assert.equal(isCurrent('/', '/reels/0b7c'), true);
  assert.equal(isCurrent('/', '/dashboard'), false);
  assert.equal(isCurrent('/dashboard', '/dashboard'), true);
  assert.equal(isCurrent('/reports', '/reports/2026-12-11'), true);
  assert.equal(isCurrent('/reports', '/reportsx'), false);
  assert.equal(isCurrent('/account', '/'), false);
});
