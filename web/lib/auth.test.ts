import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASSWORD_MIN, passwordProblem, routeAccess, safeNext } from './auth.ts';

test('the sign-in pages are for signed-out users, the email link opens for anyone, and the rest needs a session', () => {
  assert.equal(routeAccess('/login'), 'signedOut');
  assert.equal(routeAccess('/login/nakalimutan'), 'signedOut');
  assert.equal(routeAccess('/auth/confirm'), 'open', 'the link signs in, so it must work signed out and signed in');
  assert.equal(routeAccess('/'), 'signedIn');
  assert.equal(routeAccess('/bagong-password'), 'signedIn', 'the recovery session from the link is the session it needs');
  assert.equal(routeAccess('/reels/x'), 'signedIn');
  assert.equal(routeAccess('/loginx'), 'signedIn', 'only the sign-in pages themselves');
});

test('after the email link, the browser only goes to a page on this site', () => {
  assert.equal(safeNext('/bagong-password'), '/bagong-password');
  assert.equal(safeNext('/reels/1'), '/reels/1');
  for (const away of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/\t/evil.com', '', null, undefined]) {
    assert.equal(safeNext(away), '/bagong-password', String(away));
  }
});

test('a new password needs 12 characters and the same twice, with the account page\'s English messages', () => {
  assert.equal(PASSWORD_MIN, 12);
  assert.equal(passwordProblem('short', 'short'), 'The new password needs at least 12 characters.');
  assert.equal(passwordProblem('a'.repeat(11), 'a'.repeat(11)), 'The new password needs at least 12 characters.');
  assert.equal(passwordProblem('a'.repeat(12), 'b'.repeat(12)), 'The two new passwords are different.');
  assert.equal(passwordProblem('a'.repeat(12), 'a'.repeat(12)), null);
});

test('the new password page says the same in Tagalog', () => {
  assert.equal(passwordProblem('short', 'short', 'tl'), 'Kailangan ng 12 titik o higit pa ang bagong password.');
  assert.equal(passwordProblem('a'.repeat(12), 'b'.repeat(12), 'tl'), 'Magkaiba ang dalawang bagong password.');
  assert.equal(passwordProblem('a'.repeat(12), 'a'.repeat(12), 'tl'), null);
});
