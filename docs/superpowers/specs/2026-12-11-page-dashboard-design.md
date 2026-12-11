# Page dashboard and niche suggestion: design

## Why

The owner wants more followers and more viewers on the Kwentong Bayan Facebook page. They want to:
- see how the page is doing,
- see what to fix,
- get a clear niche suggestion after every nightly report.

On 2026-12-10, 17 reels got about 20,400 plays but only 6 new followers. So the advice must aim at followers, not only views.

## Goals

1. **Niche suggestion in the report.** After the report text and before "Gawin bukas", every nightly report gets a section called "Suggestion ko: magandang niche". It has four parts:
   - **Ituloy:** the niche the numbers favour, and why.
   - **Subukan:** one niche the page has not tried yet, inside Filipino stories, and why. If no number supports it, the "why" says it is a guess.
   - **Iwasan muna:** the weakest niche, with its numbers. This part may be empty.
   - **Para sa followers:** one concrete way to turn viewers into followers.
2. **Dashboard page** at `/dashboard`, with a nav link. It shows the page's progress and what to fix.
   - The PC reads the page every hour while it is on. When the PC is off, the dashboard shows the last numbers and when they were read.
3. **Live pop-up.** The 9 PM report pops up even when the website was already open before 9 PM, with no refresh needed.

## Non-goals

- Posting to Facebook, or changing the page.
- Niches outside Filipino stories.
- Reading other creators' pages.

## Constraints

- The Page token stays on the PC (`worker\.env`). The website reads only what the worker saved in Supabase.
- The repo is public: no ids, tokens or personal paths in code or docs.

## Approaches

**How fresh the numbers are**
1. **Every hour while the PC is on.** The owner took this one; it was my recommendation.
2. Only with the 9 PM report. Simplest, but the day's reels show only the next day.
3. Live from the website. Fresh even when the PC is off, but the token would have to move to Vercel.

**Charts**
- Inline SVG. Picked: there are only a few simple charts, and it needs no new dependency.
- A chart library: more than this needs.

## Design

### Reports

- New column `reports.plan jsonb`, shaped like this:
  ```
  { keep:   { niche, why },
    try:    { niche, why },
    avoid:  { niche, why } | null,
    followers: string }
  ```
- `niche` stays and holds the "keep" niche. Older reports have no plan; they keep showing their one-line niche at the top, as before.
- The worker's report prompt asks for the plan and `validateReport` checks it:
  - niche: at most 120 characters;
  - why: at most 400 characters;
  - followers: at most 400 characters.

### Hourly snapshots

New table `page_stats`. RLS lets the owner read; only the worker writes. Columns:

| Column | Meaning |
|---|---|
| `id` | row id |
| `owner` | the owner |
| `taken_at` | when it was read |
| `followers` | page followers |
| `plays` | sum of all reels' plays |
| `reels jsonb` | the reels' numbers (below) |

- Each reel in `reels` is compact: `{id, posted, title, seconds, link, plays, avg_ms, followers, reactions, comments, shares, retention[]}`.
- Rows older than 2 days lose `reels`. They keep `followers` and `plays` for the charts.

How the worker takes them:
- When it has no reel job, and the last snapshot is an hour old or more, it reads the page and saves a snapshot.
- The nightly report also saves a snapshot from the same read.
- A read that fails is logged and tried again the next hour.

### Dashboard content

- "As of" time, and a note when the numbers are more than 2 hours old (the PC is off).
- Tiles:
  - followers now, with the change over 24 hours and over 7 days;
  - total plays, with the change over 24 hours;
  - followers the reels brought;
  - comments.
- Charts: followers over time, and total plays over time.
- **"Ano ang dapat ayusin"**: rules on the latest snapshot.
  - **Too many posts:** more than 3 reels in the last 24 hours.
  - **Weak watch time:** reels watched less than 30% of their length.
  - **Weak hook:** reels where under 70% are still watching at 3 seconds.
  - **Few comments:** fewer than 1 comment per 1,000 plays.
  - **Followers per 1,000 plays:** the rate is shown.
- The latest report's niche suggestion and its 3 stories, each with "Gawin ito".
- A reel table, newest first:
  - plays, and plays in the last 24 hours;
  - % watched;
  - followers, reactions, comments and shares;
  - a small retention line.

### Live pop-up

- A client watcher in the studio layout asks the server every 2 minutes whether there is a newer unseen report.
- When there is one, it refreshes the page, and the modal opens.

## Left to the builder

The thresholds above are starting points, and the exact layout and colours follow the site's theme.

## Follow-up: built for the phone, with bar charts

The owner opens the website only on a phone. They asked for charts "like a pie chart" ("or whatever fits better").

**Why bars, not pies.** Pies are hard to compare on a small screen. I chose ranked horizontal bars, one gold hue, with the name and figure on one line and the bar under it.

**The charts:**
- **Pinakapinanood:** the top 8 reels by plays.
- **Gaano katagal pinanood:** % of each reel an average play lasts, for reels with 50+ plays. Each bar runs against 100%, and a reel under 30% is marked ⚠.
- **Followers na dinala:** reels that brought followers.
- **Plays ayon sa oras ng post:** average plays per reel by the Manila time slot it was posted in, counting only reels at least 24 hours old, with how many reels are in each slot.

**Order on a phone (one column):**
1. last read
2. tiles (2×2)
3. what to fix
4. the bar charts
5. the line charts
6. the latest report's suggestion
7. the reels

The reels show as cards on a phone and as the table from `md` up.

**Studio nav:** wraps instead of running off the screen.
