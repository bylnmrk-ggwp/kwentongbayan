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

// readPage's result, cut down to one snapshot row.
export function compactPage({ page, reels }) {
  const out = reels.map(compactReel);
  return { followers: page.followers ?? null, plays: sum(out.map(r => r.plays ?? 0)), reels: out };
}

// Due when the last saved snapshot, and the last try (which may have failed), are both an hour old or more.
export const statsDue = (now, savedAt, triedAt) =>
  (!savedAt || now - Date.parse(savedAt) >= HOUR) && (!triedAt || now - triedAt >= HOUR);
