// The worker's view of Supabase. It uses the secret key, so row-level security does not apply here: every reel query
// is limited to the owner's reels by hand. A reel from any other account never reaches Claude, which runs with full
// rights on this PC.
import { readFileSync } from 'node:fs';

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

export function supabaseStore(db, { owner } = {}) {
  if (!owner) throw new Error('supabaseStore needs the owner\'s user id (OWNER_ID in worker/.env)');
  const reels = () => db.from('reels');
  return {
    async heartbeat() {
      // the database stamps its own now() (migration 20261210010000), so the PC clock doesn't matter
      must(await db.from('worker_status').update({ seen_at: new Date().toISOString() }).eq('id', 1), 'heartbeat');
    },

    // Takes the oldest reel in one of the `from` states. The update only matches while the reel is still in one of
    // those states, so two takers (or a double tap on the website) can never both get it.
    async claim(from, to) {
      const next = must(await reels().select('id').eq('owner', owner).in('status', from).order('created_at').limit(1), 'claim');
      if (!next.length) return null;
      const rows = must(await reels().update({ status: to }).eq('id', next[0].id).eq('owner', owner).in('status', from).select(), 'claim');
      return rows[0] ?? null;
    },

    async update(id, fields) {
      must(await reels().update(fields).eq('id', id).eq('owner', owner), 'update');
    },

    // After a crash or a restart, work that was in progress goes back in line.
    async recover() {
      const a = must(await reels().update({ status: 'queued', step: null }).eq('owner', owner).eq('status', 'scripting').select('id'), 'recover');
      const b = must(await reels().update({ status: 'approved', step: null }).eq('owner', owner).eq('status', 'rendering').select('id'), 'recover');
      return a.length + b.length;
    },

    // The stories of the owner's other reels, newest first (the one Claude chose, else the owner's topic), so Claude
    // doesn't choose one again. Failed reels don't count: their story was never made. Nor do the other episodes of
    // the story this reel continues.
    async pastStories(except, series = null) {
      let q = reels().select('topic,title').eq('owner', owner).neq('id', except).neq('status', 'failed');
      if (series) q = q.or(`series.is.null,series.neq.${series}`);
      const rows = must(await q.order('created_at', { ascending: false }).limit(100), 'pastStories');
      return rows.map(r => r.title || r.topic);
    },

    // The episodes of a story before episode `before`, oldest first, with the scripts the owner approved; an episode
    // with no script yet is left out.
    async episodes(series, before) {
      return must(await reels().select('episode,title,script').eq('owner', owner).eq('series', series).lt('episode', before)
        .not('script', 'is', null).order('episode'), 'episodes');
    },

    async upload(objectPath, localFile, contentType) {
      must(await db.storage.from('reels').upload(objectPath, readFileSync(localFile), { contentType, upsert: true }), `upload ${objectPath}`);
    },
  };
}
