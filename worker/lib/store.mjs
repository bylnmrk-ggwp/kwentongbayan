// The worker's view of Supabase. It uses the secret key, so row-level security does not apply here.
import { readFileSync } from 'node:fs';

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

export function supabaseStore(db) {
  return {
    async heartbeat() {
      must(await db.from('worker_status').update({ seen_at: new Date().toISOString() }).eq('id', 1), 'heartbeat');
    },

    // Takes the oldest reel in one of the `from` states. The update only matches while the reel is still in one of
    // those states, so two takers (or a double tap on the website) can never both get it.
    async claim(from, to) {
      const next = must(await db.from('reels').select('id').in('status', from).order('created_at').limit(1), 'claim');
      if (!next.length) return null;
      const rows = must(await db.from('reels').update({ status: to }).eq('id', next[0].id).in('status', from).select(), 'claim');
      return rows[0] ?? null;
    },

    async update(id, fields) {
      must(await db.from('reels').update(fields).eq('id', id), 'update');
    },

    // After a crash or a restart, work that was in progress goes back in line.
    async recover() {
      const a = must(await db.from('reels').update({ status: 'queued' }).eq('status', 'scripting').select('id'), 'recover');
      const b = must(await db.from('reels').update({ status: 'approved' }).eq('status', 'rendering').select('id'), 'recover');
      return a.length + b.length;
    },

    async upload(objectPath, localFile, contentType) {
      must(await db.storage.from('reels').upload(objectPath, readFileSync(localFile), { contentType, upsert: true }), `upload ${objectPath}`);
    },
  };
}
