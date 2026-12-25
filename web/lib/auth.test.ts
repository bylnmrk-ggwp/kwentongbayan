import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASSWORD_MIN, RECOVERY_WINDOW_S, authErrorLine, cameFromEmailLink, passwordProblem, redirectFor, routeAccess, safeNext } from './auth.ts';

test('the sign-in pages are for signed-out users, the email link opens for anyone, and the rest needs a session', () => {
  assert.equal(routeAccess('/login'), 'signedOut');
  assert.equal(routeAccess('/login/nakalimutan'), 'signedOut');
  assert.equal(routeAccess('/auth/confirm'), 'open', 'the link signs in, so it must work signed out and signed in');
  assert.equal(routeAccess('/'), 'signedIn');
  assert.equal(routeAccess('/bagong-password'), 'signedIn', 'the recovery session from the link is the session it needs');
  assert.equal(routeAccess('/reels/x'), 'signedIn');
  assert.equal(routeAccess('/loginx'), 'signedIn', 'only the sign-in pages themselves');
});

test('the proxy sends a signed-out browser to the open page and a signed-in one away from the sign-in pages', () => {
  const signedOut = { '/': '/mga-reel', '/login': null, '/login/nakalimutan': null, '/auth/confirm': null, '/bagong-password': '/mga-reel',
    '/account': '/mga-reel', '/reels/1': '/mga-reel', '/code': '/mga-reel' };
  const signedIn = { '/': null, '/login': '/', '/login/nakalimutan': '/', '/auth/confirm': null, '/bagong-password': null,
    '/account': null, '/reels/1': null };
  for (const [path, to] of Object.entries(signedOut)) assert.equal(redirectFor(path, false), to, `${path} signed out`);
  for (const [path, to] of Object.entries(signedIn)) assert.equal(redirectFor(path, true), to, `${path} signed in`);
});

test('after the email link, the browser only goes to a page on this site', () => {
  assert.equal(safeNext('/bagong-password'), '/bagong-password');
  assert.equal(safeNext('/reels/1'), '/reels/1');
  assert.equal(safeNext('/reels/1?a=b#c'), '/reels/1?a=b#c');
  for (const away of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/\t/evil.com', '', null, undefined]) {
    assert.equal(safeNext(away), '/bagong-password', String(away));
  }
});

test('a path that only becomes another site once the dot segments are worked out is refused too', () => {
  for (const away of ['/.//evil.com', '/..//evil.com', '/%2e//evil.com']) assert.equal(safeNext(away), '/bagong-password', away);
});

test('the path after the email link is the parsed one, so no line break reaches the Location header', () => {
  const to = safeNext('/x\n');
  assert.equal(to, '/x');
  assert.doesNotMatch(to, /[\r\n]/);
});

test('only a session from the email link, in its first 15 minutes, may set a password without the current one', () => {
  const now = 2_000_000_000;
  assert.equal(RECOVERY_WINDOW_S, 900);
  assert.equal(cameFromEmailLink([{ method: 'recovery', timestamp: now - 60 }], now), true, 'the default ?code link');
  assert.equal(cameFromEmailLink([{ method: 'otp', timestamp: now - 60 }], now), true, 'the token_hash link');
  assert.equal(cameFromEmailLink([{ method: 'password', timestamp: now - 60 }, { method: 'recovery', timestamp: now - 600 }], now), true,
    'any entry counts');
  assert.equal(cameFromEmailLink([{ method: 'recovery', timestamp: now - 900 }], now), false, '15 minutes on, the link is old');
  assert.equal(cameFromEmailLink([{ method: 'recovery', timestamp: now - 3600 }], now), false);
  assert.equal(cameFromEmailLink([{ method: 'password', timestamp: now - 60 }], now), false, 'a password sign-in');
  assert.equal(cameFromEmailLink(['recovery'], now), false, 'the string form has no time');
  assert.equal(cameFromEmailLink([{ method: 'recovery', timestamp: String(now) }], now), false);
  assert.equal(cameFromEmailLink([null, 7], now), false);
  assert.equal(cameFromEmailLink(undefined, now), false);
  assert.equal(cameFromEmailLink({ method: 'recovery', timestamp: now }, now), false, 'not an array');
  assert.equal(cameFromEmailLink([{ method: 'recovery', timestamp: now + 30 }], now), true, 'a clock a little ahead');
});

test('a Supabase error is logged by its status and code, never its message (it may hold the email)', () => {
  const limited = { status: 429, code: 'over_email_send_rate_limit', message: 'owner@example.com' };
  const offline = { name: 'AuthRetryableFetchError', message: 'fetch failed' };
  assert.equal(authErrorLine('requestPasswordReset', limited), 'requestPasswordReset: Supabase 429 over_email_send_rate_limit');
  assert.equal(authErrorLine('confirm', offline), 'confirm: Supabase - AuthRetryableFetchError');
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
