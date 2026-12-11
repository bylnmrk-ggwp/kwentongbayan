// The Facebook page's numbers, saved every hour while the PC is on, for the website's dashboard. Only what the
// dashboard shows is kept: per reel its plays, watch time, followers, reactions, comments, shares and retention.

const HOUR = 3_600_000;
const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places;
const sum = values => values.reduce((a, b) => a + b, 0);

function compactReel(r) {
  const i = r.insights ?? {};
  const plays = i.blue_reels_play_count ?? i.fb_reels_total_plays ?? null;
  const byType = Object.values(i.post_video_likes_by_reaction_type ?? {});
  const graph = i.post_video_retention_graph ?? {};
  return {
    id: r.id,
    posted: r.posted ?? null,
    title: (r.caption ?? '').split('\n')[0].trim().slice(0, 80),
    seconds: r.seconds == null ? null : round(r.seconds, 1),
    link: r.link ?? null,
    plays,
    avg_ms: i.post_video_avg_time_watched ?? null,
    followers: i.post_video_followers ?? null,
    reactions: byType.length ? sum(byType) : r.likes ?? null,
    comments: r.comments ?? i.post_video_social_actions?.COMMENT ?? null,
    shares: i.post_video_social_actions?.SHARE ?? 0,
    retention: Object.keys(graph).sort((a, b) => a - b).map(k => round(graph[k], 3)),
  };
}

// readPage's result, cut down to one snapshot row. `prev` is the snapshot before it ({plays, reels}, from
// store.latestStats), when there is one:
// - a reel Facebook gave no plays for this time keeps its plays from then, instead of counting as zero for an hour;
// - the total is the last total plus each reel's new plays, so a reel that has dropped out of readPage's newest 100
//   stays counted at its last plays. Without a snapshot before (the first one) it is the sum of the reels read.
export function compactPage({ page, reels }, prev = null) {
  const last = new Map((prev?.reels ?? []).map(r => [r.id, r.plays ?? null]));
  const out = reels.map(compactReel).map(r => (r.plays == null && last.get(r.id) != null ? { ...r, plays: last.get(r.id) } : r));
  const plays = prev?.plays != null && prev.reels
    ? prev.plays + sum(out.map(r => (r.plays ?? 0) - (last.get(r.id) ?? 0)))
    : sum(out.map(r => r.plays ?? 0));
  return { followers: page.followers ?? null, plays, reels: out };
}

// A failed read is tried again this much later: the PC's internet drops for minutes at a time, and an hour's wait
// after each drop left the dashboard empty for hours.
const RETRY = 10 * 60_000;

// Due when the last saved snapshot is an hour old or more, and the last try (which may have failed) 10 minutes old.
export const statsDue = (now, savedAt, triedAt) =>
  (!savedAt || now - Date.parse(savedAt) >= HOUR) && (!triedAt || now - triedAt >= RETRY);
