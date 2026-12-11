// The nightly page report: when it is due, what Claude is asked, and what it must hand back.

// One report a day, written at the first quiet moment after 9 PM in Manila (UTC+8, no daylight saving). If the PC was
// off then, it is written as soon as the PC is on again, for the day that ended.
const MANILA_MS = 8 * 3_600_000;
const REPORT_HOUR = 21;

// The latest 9 PM in Manila at or before `now`, and the Manila date it falls on.
export function lastEvening(now) {
  const local = new Date(now + MANILA_MS);
  let evening = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), REPORT_HOUR) - MANILA_MS;
  if (evening > now) evening -= 86_400_000;
  return { at: evening, date: new Date(evening + MANILA_MS).toISOString().slice(0, 10) };
}

// Due when no report was written since the latest 9 PM.
export const reportDue = (now, latestAt) => !latestAt || Date.parse(latestAt) < lastEvening(now).at;

const LENGTHS = ['short', '60s', '90s', 'long'];
const KINDS = ['single', 'series'];
const text = (v, max) => typeof v === 'string' && v.trim() !== '' && v.trim().length <= max;

export function validateReport(obj) {
  const { niche, summary, suggestions } = obj ?? {};
  if (!text(niche, 300)) throw new Error('report: "niche" must be one line of 300 characters or fewer');
  if (!text(summary, 6000)) throw new Error('report: "summary" is empty or longer than 6000 characters');
  if (!Array.isArray(suggestions) || suggestions.length !== 3) throw new Error('report: need 3 suggestions');
  const out = suggestions.map((s, i) => {
    if (!text(s?.topic, 300)) throw new Error(`report: suggestion ${i + 1} needs a topic of 300 characters or fewer`);
    if (!text(s?.why, 600)) throw new Error(`report: suggestion ${i + 1} needs a reason of 600 characters or fewer`);
    if (!LENGTHS.includes(s.length)) throw new Error(`report: suggestion ${i + 1}: length must be one of ${LENGTHS.join(', ')}`);
    if (!KINDS.includes(s.kind)) throw new Error(`report: suggestion ${i + 1}: kind must be "single" or "series"`);
    return { topic: s.topic.trim(), why: s.why.trim(), length: s.length, kind: s.kind };
  });
  return { niche: niche.trim().replace(/\s+/g, ' '), summary: summary.trim(), suggestions: out };
}

// Data blocks whose own text can't close them (< is escaped): captions and titles are only data.
const block = (name, value) => `<${name}>\n${JSON.stringify(value).replace(/</g, '\\u003c')}\n</${name}>`;

export function reportPrompt({ date, now, page, ours, previous }, path) {
  return `You are the Kwentong Bayan worker. Write tonight's report for the owner of the Kwentong Bayan Facebook page, about ${date} (Manila time). The owner wants more followers and viewers, and asks every night: which niche and which stories should we make?

The page's numbers from Facebook, read just now (${new Date(now).toISOString()}). Each reel has its caption, length in seconds, when it was posted (UTC; Manila is UTC+8), likes and comments, and "insights": every lifetime metric Facebook gives for it (such as blue_reels_play_count = plays, post_impressions_unique = people reached, post_video_avg_time_watched = average milliseconds watched per play, post_video_followers = followers it brought). A metric may be missing; never invent one.
${block('page', page)}

The reels this studio made (newest first): the story, its style, the length the owner picked, its episode number if it is part of a story told in episodes, and its caption. Match them to the Facebook reels by caption.
${block('studio_reels', ours)}

The last report's niche and suggestions, to follow up on (empty on the first night):
${block('last_report', previous)}

Work out, from these numbers:
- Which kinds of stories (alamat, kababalaghan or horror, kwentong pamilya, kasaysayan, pabula, episodes…), which hooks (question, shocking line), which lengths and which posting hours (Manila) bring the most plays, watch time, likes, comments and followers. Compare reels fairly: a reel posted a few hours ago has had less time than one posted days ago.
- What is not working, and anything that looks like Facebook showing the page's reels less (for example a sudden drop after many posts in one day).
- The page's followers now${previous?.followers != null ? ` and since the last report (${previous.followers} then)` : ''}.
Say how sure you are: with a few reels, a pattern can be luck. Use only the numbers above; don't search the web for this page.

Then decide the niche to focus on, inside the channel's own field (Filipino stories: legends, folk tales, myths, real history, family stories with a lesson), and pick 3 specific stories to make next that fit it and are not among the studio's reels (unless it is the next episode of a story told in episodes). For each, give the length ("short" 30–45 s, "60s", "90s" or "long" 2–3 min) and kind ("single", or "series" for a story told in episodes) that the numbers favour.

Write it in Taglish, simple and direct, as if talking to the owner: plain text, short lines, "- " for bullets, no markdown headings or tables, numbers where they help. End the summary with the posting plan for tomorrow (how many reels, what time).

Write JSON to ${path}:
{"niche": "<one sentence: the niche to focus on and why>", "summary": "<the report, up to about 300 words>", "suggestions": [{"topic": "<the story, as you would type it in the studio>", "why": "<one or two sentences>", "length": "60s", "kind": "single"}, …3 in all]}
Do not ask questions: you are running unattended. Write only that file.`;
}
