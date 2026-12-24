// The worker's view of Supabase. It uses the secret key, so row-level security does not apply here: every reel query
// is limited to the owner's reels by hand. A reel from any other account never reaches Claude, which runs with full
// rights on this PC.
import { readFileSync } from 'node:fs';
import { readRange } from './pieces.mjs';
import { brief } from './reel.mjs';

// An error keeps the HTTP status and code it came with, so an upload refused for space can be told apart
// (lib/room.mjs isOutOfSpace).
const must = ({ data, error }, what) => {
  if (error) throw Object.assign(new Error(`${what}: ${error.message}`), { status: error.status, statusCode: error.statusCode, code: error.code });
  return data;
};

// How many times the PC takes a Code message before one it keeps stopping on (a power cut each time) fails.
export const CODE_ATTEMPTS = 3;

export function supabaseStore(db, { owner } = {}) {
  if (!owner) throw new Error('supabaseStore needs the owner\'s user id (OWNER_ID in worker/.env)');
  const reels = () => db.from('reels');
  return {
    async heartbeat() {
      // the database stamps its own now() (migration 20261210010000), so the PC clock doesn't matter
      must(await db.from('worker_status').update({ seen_at: new Date().toISOString() }).eq('id', 1), 'heartbeat');
    },

    // Takes the oldest reel in one of the `from` states. The update only matches while the reel is still in one of
    // those states, so two takers (or a double tap on the website) can never both get it. A reel taken again starts
    // with no failed step (the one an earlier video stopped on, see stages.mjs runRenderStage).
    async claim(from, to) {
      const next = must(await reels().select('id').eq('owner', owner).in('status', from).order('created_at').limit(1), 'claim');
      if (!next.length) return null;
      const rows = must(await reels().update({ status: to, failed_step: null }).eq('id', next[0].id).eq('owner', owner).in('status', from).select(), 'claim');
      return rows[0] ?? null;
    },

    async update(id, fields) {
      must(await reels().update(fields).eq('id', id).eq('owner', owner), 'update');
    },

    // After a crash or a restart, work that was in progress goes back in line.
    async recover() {
      const back = { step: null, failed_step: null };
      const a = must(await reels().update({ status: 'queued', ...back }).eq('owner', owner).eq('status', 'scripting').select('id'), 'recover');
      const b = must(await reels().update({ status: 'approved', ...back }).eq('owner', owner).eq('status', 'rendering').select('id'), 'recover');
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

    // The finished reels, newest first, as the nightly report compares them with the page's numbers.
    async studioReels() {
      const rows = must(await reels().select('topic,title,engine,length,episode,post,created_at').eq('owner', owner)
        .eq('status', 'done').order('created_at', { ascending: false }).limit(100), 'studioReels');
      return rows.map(r => ({ story: brief(r.title || r.topic), style: r.engine, length: r.length, episode: r.episode,
        caption: r.post?.caption ?? null, made: r.created_at }));
    },

    // The newest report (or null), so the worker knows whether tonight's is written and can follow up on it.
    async latestReport() {
      const rows = must(await db.from('reports').select('created_at,for_date,followers,niche,suggestions').eq('owner', owner)
        .order('created_at', { ascending: false }).limit(1), 'latestReport');
      return rows[0] ?? null;
    },

    // One report a day: writing the same day again replaces it.
    async saveReport(row) {
      must(await db.from('reports').upsert({ ...row, owner }, { onConflict: 'owner,for_date' }), 'saveReport');
    },

    // When the page's numbers were last saved (or null), so the worker reads them about once an hour.
    async latestStatsAt() {
      const rows = must(await db.from('page_stats').select('taken_at').eq('owner', owner)
        .order('taken_at', { ascending: false }).limit(1), 'latestStatsAt');
      return rows[0]?.taken_at ?? null;
    },

    // The newest snapshot that still has its reels, for the next one to carry its numbers forward; null before the first.
    async latestStats() {
      const rows = must(await db.from('page_stats').select('plays,reels').eq('owner', owner).not('reels', 'is', null)
        .order('taken_at', { ascending: false }).limit(1), 'latestStats');
      return rows[0] ?? null;
    },

    // One snapshot of the page's numbers. Rows older than 2 days drop their per-reel numbers and keep only the
    // followers and plays the charts draw, so the table stays small.
    async saveStats(row) {
      must(await db.from('page_stats').insert({ ...row, owner }), 'saveStats');
      const old = new Date(Date.now() - 2 * 86_400_000).toISOString();
      must(await db.from('page_stats').update({ reels: null }).eq('owner', owner).lt('taken_at', old).not('reels', 'is', null), 'saveStats prune');
    },

    // A whole file, or with `range` only bytes [start, end) of it: one piece of a video too big for one upload
    // (lib/pieces.mjs). A re-upload on a retry overwrites.
    async upload(objectPath, localFile, contentType, range = null) {
      const body = range ? readRange(localFile, range.start, range.end) : readFileSync(localFile);
      must(await db.storage.from('reels').upload(objectPath, body, { contentType, upsert: true }), `upload ${objectPath}`);
    },

    // The names of the files in a reel's folder, so a new upload can clear out what an earlier one left.
    async files(folder) {
      return must(await db.storage.from('reels').list(folder, { limit: 1000 }), `list ${folder}`).map(f => f.name);
    },

    async remove(paths) {
      must(await db.storage.from('reels').remove(paths), `remove ${paths.join(', ')}`);
    },

    // --- Phone notifications (lib/notify.mjs) ---

    // The VAPID public key this PC signs its pushes with, for the website to subscribe phones with; null: no pushes.
    async publishPushKey(key) {
      must(await db.from('worker_status').update({ push_key: key }).eq('id', 1), 'publishPushKey');
    },

    // What a notification about a reel names it by.
    async reelTitle(id) {
      const rows = must(await reels().select('title,topic,episode').eq('id', id).eq('owner', owner).limit(1), 'reelTitle');
      return rows[0] ?? null;
    },

    // Every phone (browser) of the owner's that turned notifications on.
    async pushSubscriptions() {
      return must(await db.from('push_subscriptions').select('endpoint,p256dh,auth,test_requested_at').eq('owner', owner),
        'pushSubscriptions');
    },

    // A phone that turned notifications off, or a test sent: by endpoint, the push service's address for the phone.
    async dropPushSubscription(endpoint) {
      must(await db.from('push_subscriptions').delete().eq('owner', owner).eq('endpoint', endpoint), 'dropPushSubscription');
    },
    async clearPushTest(endpoint) {
      must(await db.from('push_subscriptions').update({ test_requested_at: null }).eq('owner', owner).eq('endpoint', endpoint),
        'clearPushTest');
    },

    // --- ElevenLabs (lib/eleven.mjs) ---

    // The keys the owner saved on the Settings page and the PC hasn't taken yet, oldest first.
    async elevenlabsInbox() {
      return must(await db.from('elevenlabs_inbox').select('id,api_key').eq('owner', owner).order('id'), 'elevenlabsInbox');
    },
    async clearElevenlabsInbox(ids) {
      if (ids.length) must(await db.from('elevenlabs_inbox').delete().eq('owner', owner).in('id', ids), 'clearElevenlabsInbox');
    },
    // On or off, the plan and the characters used, for the Settings card (never the key).
    async publishElevenlabs(status) {
      must(await db.from('worker_status').update({ elevenlabs: status }).eq('id', 1), 'publishElevenlabs');
    },

    // The thumbnail's look the owner picked on the Settings page (lib/media.mjs lookArgs): null when they never saved
    // their settings (the default look).
    async thumbnailLook() {
      const rows = must(await db.from('studio_settings').select('thumb_logo,thumb_kulay,thumb_font,thumb_puwesto').eq('owner', owner).limit(1),
        'thumbnailLook');
      return rows[0] ?? null;
    },

    // --- Storage cleanup (lib/cleanup.mjs) and the cloud's budget (lib/room.mjs) ---

    // How many days after a download the video leaves the bucket: undefined when the owner never picked (the default).
    async keepVideoDays() {
      const rows = must(await db.from('studio_settings').select('keep_video_days').eq('owner', owner).limit(1), 'keepVideoDays');
      return rows.length ? rows[0].keep_video_days : undefined;
    },

    // Finished reels whose video is still in the bucket and was downloaded or shared before `before`.
    async downloadedVideos(before) {
      return must(await reels().select('id,slug,pc_file,status,downloaded_at,video_removed_at,restore_requested_at').eq('owner', owner)
        .eq('status', 'done').lt('downloaded_at', before).is('video_removed_at', null).is('restore_requested_at', null)
        .order('downloaded_at').limit(100), 'downloadedVideos');
    },

    // Reels whose video the owner asked to have back ("Kunin mula sa PC").
    async restoreRequests() {
      return must(await reels().select('id,slug,pc_file,status,video_removed_at,restore_requested_at').eq('owner', owner)
        .not('restore_requested_at', 'is', null).order('restore_requested_at').limit(20), 'restoreRequests');
    },

    // The bytes of video each reel has in the bucket, every reel's (the plan counts them all), from the real object
    // sizes: [{ id, bytes }]. Only the secret key may call cloud_videos().
    async cloudVideos() {
      return must(await db.rpc('cloud_videos'), 'cloudVideos').map(r => ({ id: r.reel, bytes: Number(r.bytes) || 0 }));
    },

    // The owner's finished reels whose video the row says is in the bucket: what the budget may take out.
    async cloudReels() {
      return must(await reels().select('id,slug,pc_file,created_at,uploaded_at,downloaded_at,restore_requested_at').eq('owner', owner)
        .eq('status', 'done').is('video_removed_at', null).limit(1000), 'cloudReels');
    },

    // Whether a reel is still there (the owner may delete it while its video goes back up).
    async reelExists(id) {
      return must(await reels().select('id').eq('id', id).eq('owner', owner).limit(1), 'reelExists').length > 0;
    },

    // --- The PC's video folder (lib/pcfolder.mjs) ---

    // Finished reels not copied into the folder yet, oldest first, with what their files are named from.
    async unexportedReels() {
      return must(await reels().select('id,slug,title,topic,episode,created_at,post').eq('owner', owner).eq('status', 'done')
        .is('pc_file', null).order('created_at').limit(1000), 'unexportedReels');
    },

    // The file names the folder's copies were given, so a new copy never takes one.
    async pcFiles() {
      return must(await reels().select('pc_file').eq('owner', owner).not('pc_file', 'is', null).limit(5000), 'pcFiles').map(r => r.pc_file);
    },

    // The folder's numbers and the cloud's budget, for the website's meter (worker_status).
    async publishPc(fields) {
      must(await db.from('worker_status').update(fields).eq('id', 1), 'publishPc');
    },

    // --- The Code page (lib/code.mjs) ---

    // Takes the oldest message waiting, as claim does for reels: the update only matches while it still waits. Each
    // take counts (attempts), so recoverCode can tell a message that keeps stopping the PC.
    async claimCode() {
      const runs = () => db.from('code_runs');
      const next = must(await runs().select('id, attempts').eq('owner', owner).eq('status', 'queued').order('created_at').limit(1), 'claimCode');
      if (!next.length) return null;
      const rows = must(await runs().update({ status: 'running', started_at: new Date().toISOString(), attempts: next[0].attempts + 1 })
        .eq('id', next[0].id).eq('owner', owner).eq('status', 'queued').select(), 'claimCode');
      return rows[0] ?? null;
    },

    async updateCode(id, fields) {
      must(await db.from('code_runs').update(fields).eq('id', id).eq('owner', owner), 'updateCode');
    },

    // The steps the page shows live, in order.
    async addCodeSteps(run, steps) {
      if (steps.length) must(await db.from('code_events').insert(steps.map(s => ({ run, kind: s.kind, body: s.body }))), 'addCodeSteps');
    },

    // Whether the owner pressed Ihinto on the page.
    async codeStopAsked(id) {
      const rows = must(await db.from('code_runs').select('stop_requested_at').eq('id', id).eq('owner', owner).limit(1), 'codeStopAsked');
      return !!rows[0]?.stop_requested_at;
    },

    // The Claude session the conversation's last message ran in, before this one; null for a new conversation.
    async codeSession(run) {
      const rows = must(await db.from('code_runs').select('session_id').eq('owner', owner).eq('thread', run.thread)
        .neq('id', run.id).lt('created_at', run.created_at).not('session_id', 'is', null)
        .order('created_at', { ascending: false }).limit(1), 'codeSession');
      return rows[0]?.session_id ?? null;
    },

    // After a power cut, a crash or a restart, a message the PC was working on goes back in line, and lib/code.mjs
    // carries it on where it was (Claude's session, in the same copy). One already pushed is done; one stopped from the
    // page is stopped; one the PC has taken CODE_ATTEMPTS times fails, so a message that stops the PC every time is not
    // taken forever. Returns how many went back in line.
    async recoverCode() {
      const runs = must(await db.from('code_runs').select('id, attempts, commit_sha, stop_requested_at')
        .eq('owner', owner).eq('status', 'running'), 'recoverCode');
      const now = new Date().toISOString();
      let back = 0;
      for (const run of runs) {
        const ended = { activity: null, finished_at: now };
        const fields = run.commit_sha ? { ...ended, status: 'done' }
          : run.stop_requested_at ? { ...ended, status: 'stopped', error: 'Inihinto mo ito. Walang na-push; mag-reply para ituloy.' }
          : run.attempts >= CODE_ATTEMPTS ? { ...ended, status: 'failed',
            error: `${CODE_ATTEMPTS} beses nang huminto ang PC habang ginagawa ito, kaya hindi na itinuloy. Walang na-push; mag-reply para subukan ulit.` }
          : { status: 'queued', activity: 'Huminto ang PC; itutuloy ito pagbukas' };
        must(await db.from('code_runs').update(fields).eq('id', run.id).eq('owner', owner).eq('status', 'running'), 'recoverCode');
        if (fields.status === 'queued') back++;
      }
      return back;
    },

    // Whether a pushed message is still waiting for the PC's own folder to take it.
    async codeNotLive() {
      return must(await db.from('code_runs').select('id').eq('owner', owner).not('commit_sha', 'is', null).is('live_at', null)
        .limit(1), 'codeNotLive').length > 0;
    },

    // Every pushed message the PC's own folder had not taken yet now has.
    async markCodeLive(at) {
      must(await db.from('code_runs').update({ live_at: at }).eq('owner', owner).not('commit_sha', 'is', null)
        .is('live_at', null), 'markCodeLive');
    },

    // Finished messages whose files are still in the cloud, ended before `before` (lib/code.mjs removeOldFiles).
    async codeFilesDue(before) {
      return must(await db.from('code_runs').select('id,images,files,reply_files').eq('owner', owner)
        .in('status', ['done', 'failed', 'stopped']).lt('finished_at', before).is('files_removed_at', null)
        .order('finished_at').limit(200), 'codeFilesDue');
    },

    // Every file a message names that is still in the cloud: what the owner attached.
    async codeFilesNamed() {
      const rows = must(await db.from('code_runs').select('files').eq('owner', owner).is('files_removed_at', null)
        .limit(1000), 'codeFilesNamed');
      return rows.flatMap(r => r.files ?? []);
    },

    // What the phone put up on the Code page, code/<owner>/files/<uuid>/<name>, with when each went up; the folders in
    // `skip` (those a message names) are not looked into.
    async codeUploads(skip = new Set()) {
      const base = `code/${owner}/files`;
      const list = async folder => must(await db.storage.from('reels').list(folder, { limit: 1000 }), `list ${folder}`);
      const out = [];
      for (const dir of await list(base)) {
        const folder = `${base}/${dir.name}`;
        if (dir.id || skip.has(folder)) continue;
        for (const f of await list(folder)) if (f.id) out.push({ path: `${folder}/${f.name}`, created_at: f.created_at });
      }
      return out;
    },

    async markCodeFilesRemoved(ids, at) {
      if (ids.length) must(await db.from('code_runs').update({ files_removed_at: at }).eq('owner', owner).in('id', ids), 'markCodeFilesRemoved');
    },

    // A file from the bucket (one the owner attached to a message), as bytes.
    async download(objectPath) {
      const blob = must(await db.storage.from('reels').download(objectPath), `download ${objectPath}`);
      return Buffer.from(await blob.arrayBuffer());
    },
  };
}
