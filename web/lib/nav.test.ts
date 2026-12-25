import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV, OPEN_NAV, isCurrent } from './nav.ts';

test('the sidebar marks the page that is open, and a reel counts as Mga reel', () => {
  assert.equal(isCurrent('/', '/'), true);
  assert.equal(isCurrent('/', '/reels/0b7c'), true);
  assert.equal(isCurrent('/', '/dashboard'), false);
  assert.equal(isCurrent('/dashboard', '/dashboard'), true);
  assert.equal(isCurrent('/reports', '/reports/2026-12-11'), true);
  assert.equal(isCurrent('/reports', '/reportsx'), false);
  assert.equal(isCurrent('/account', '/'), false);
  assert.equal(isCurrent('/code', '/code/0b7c'), true, 'a conversation counts as Code');
});

test('the sidebar has Code but no Mga report button for now (the reports page is still there, linked from the dashboard)', () => {
  assert.deepEqual(NAV.map(page => page.href), ['/', '/dashboard', '/code', '/account']);
});

test('the open page has the same sidebar, with its own list as Mga reel', () => {
  assert.deepEqual(OPEN_NAV.map(page => page.label), NAV.map(page => page.label));
  assert.deepEqual(OPEN_NAV.map(page => page.href), ['/mga-reel#', '/mga-reel#dashboard', '/mga-reel#code', '/mga-reel#account']);
  assert.equal(isCurrent('/mga-reel', '/mga-reel'), true);
});
