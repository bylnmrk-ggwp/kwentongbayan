// Stand-ins for the worker's dependencies, so the stages can be tested without Claude, ffmpeg or Supabase.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { isVideoFile, readRange } from '../lib/pieces.mjs';

// Same contract as supabaseStore (lib/store.mjs); its real behaviour is tested in store.integration.test.mjs.
export function memoryStore(rows = []) {
  const s = {
    rows, uploads: [], beats: 0,
    objects: new Map(),                     // the bucket: object path -> the bytes uploaded there
    async heartbeat() { s.beats++; },
    async claim(from, to) {
      const r = rows.filter(r => from.includes(r.status)).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
      if (!r) return null;
      Object.assign(r, { status: to, failed_step: null });
      return { ...r };
    },
    async update(id, fields) { Object.assign(rows.find(r => r.id === id), fields); },
    thumb: null,                            // the owner's thumbnail look (studio_settings), null until they pick
    async thumbnailLook() { return s.thumb; },
    async recover() {
      const back = { scripting: 'queued', rendering: 'approved' };
      const stuck = rows.filter(r => back[r.status]);
      for (const r of stuck) Object.assign(r, { status: back[r.status], step: null, failed_step: null });
      return stuck.length;
    },
    async upload(objectPath, localFile, contentType, range = null) {
      s.uploads.push({ objectPath, localFile, contentType, ...(range && { range }) });
      s.objects.set(objectPath, range ? readRange(localFile, range.start, range.end) : readFileSync(localFile));
    },
    async files(folder) {
      return [...s.objects.keys()].filter(p => p.startsWith(`${folder}/`)).map(p => p.slice(folder.length + 1));
    },
    async remove(paths) { for (const p of paths) s.objects.delete(p); },
    // The cloud's budget (lib/room.mjs): each reel's video bytes in the bucket, and the finished reels the row says
    // have a video there.
    async cloudVideos() {
      const bytes = new Map();
      for (const [path, body] of s.objects) {
        const [id, name] = path.split('/');
        if (isVideoFile(name)) bytes.set(id, (bytes.get(id) ?? 0) + body.length);
      }
      return [...bytes].map(([id, b]) => ({ id, bytes: b }));
    },
    async cloudReels() { return rows.filter(r => r.status === 'done' && !r.video_removed_at).map(r => ({ ...r })); },
    // The PC's video folder (lib/pcfolder.mjs).
    async unexportedReels() {
      return rows.filter(r => r.status === 'done' && !r.pc_file).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(r => ({ ...r }));
    },
    async pcFiles() { return rows.filter(r => r.pc_file).map(r => r.pc_file); },
    published: [],
    async publishPc(fields) { s.published.push(fields); },
    reports: [],
    async studioReels() {
      return rows.filter(r => r.status === 'done').map(r => ({ story: r.title || r.topic, style: r.engine, length: r.length,
        episode: r.episode ?? null, caption: r.post?.caption ?? null, made: r.created_at }));
    },
    async latestReport() { return s.reports.at(-1) ?? null; },
    stats: [],
    async latestStatsAt() { return s.stats.at(-1)?.taken_at ?? null; },
    async latestStats() { const r = s.stats.findLast(x => x.reels); return r ? { plays: r.plays, reels: r.reels } : null; },
    async saveStats(row) { s.stats.push({ taken_at: new Date(s.clock?.() ?? Date.now()).toISOString(), ...row }); },
    async saveReport(row) {
      s.reports = s.reports.filter(r => r.for_date !== row.for_date);
      s.reports.push({ created_at: new Date(s.clock?.() ?? Date.now()).toISOString(), ...row });   // the database stamps now()
    },
    async pastStories(except, series = null) {
      return rows.filter(r => r.id !== except && r.status !== 'failed' && !(series && r.series === series))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)).map(r => r.title || r.topic);
    },
    async episodes(series, before) {
      return rows.filter(r => r.series === series && r.episode < before && r.script).sort((a, b) => a.episode - b.episode)
        .map(({ episode, title, script }) => ({ episode, title, script }));
    },
  };
  return s;
}

// write(prompt) runs where Claude would, and can create the files Claude is asked for.
export function fakeClaude(write = () => {}, { code = 0, output = '{"result":"ok"}' } = {}) {
  const f = async (prompt, opts) => { f.prompts.push(prompt); f.stages.push(opts?.stage); await write(prompt); return { code, output }; };
  f.prompts = [];
  f.stages = [];
  return f;
}

export function fakeMedia({ seconds = 35.5, size = [1080, 1920] } = {}) {
  const m = {
    calls: [],
    async compress(src, dst, ...more) { m.calls.push(['compress', src, dst, ...more]); copyFileSync(src, dst); },
    async still(src, sec, dst) { m.calls.push(['still', src, sec, dst]); writeFileSync(dst, 'jpg'); },
    async thumbnail(frame, text, dst, look) { m.calls.push(['thumbnail', frame, text, dst, look]); writeFileSync(dst, 'jpg'); },
    async reframe(src, dst, ratio) { m.calls.push(['reframe', src, dst, ratio]); writeFileSync(dst, `${readFileSync(src)} ${ratio}`); },
    async frameSize() { return size; },
    async duration(file) { m.calls.push(['duration', file]); return seconds; },
  };
  return m;
}
