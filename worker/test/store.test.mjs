// supabaseStore's writes, against a stand-in for the Supabase client that records each query and answers it. The real
// database is tested in store.integration.test.mjs (it needs the project's keys).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { supabaseStore } from '../lib/store.mjs';

// Every db.from(table) is one query: its calls in order ([name, ...args]), answered with reply(query) when awaited.
function recordingDb(reply = () => []) {
  const queries = [];
  return {
    queries,
    from(table) {
      const query = { table, calls: [] };
      queries.push(query);
      const chain = new Proxy({}, {
        get(_, name) {
          if (name === 'then') return (ok, no) => Promise.resolve({ data: reply(query), error: null }).then(ok, no);
          return (...args) => { query.calls.push([name, ...args]); return chain; };
        },
      });
      return chain;
    },
  };
}
const updates = db => db.queries.flatMap(q => q.calls.filter(([name]) => name === 'update').map(([, fields]) => fields));

test('claim clears the step a failed video stopped on, so a reel taken again starts with none', async () => {
  const db = recordingDb(q => (q.calls.some(([name]) => name === 'update') ? [{ id: 'r1', status: 'rendering' }] : [{ id: 'r1' }]));
  const store = supabaseStore(db, { owner: 'me' });
  assert.deepEqual(await store.claim(['approved'], 'rendering'), { id: 'r1', status: 'rendering' });
  assert.deepEqual(updates(db), [{ status: 'rendering', failed_step: null }]);
});

test('recover puts interrupted jobs back in line with no step and no failed step', async () => {
  const db = recordingDb(() => [{ id: 'r1' }]);
  const store = supabaseStore(db, { owner: 'me' });
  assert.equal(await store.recover(), 2);
  assert.deepEqual(updates(db), [{ status: 'queued', step: null, failed_step: null }, { status: 'approved', step: null, failed_step: null }]);
});
