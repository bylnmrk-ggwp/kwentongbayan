import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { CalendarDays, Download, Music, PenLine, TriangleAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { ENGINES, LANGUAGES, RATIOS, URI, WORKING, brief, frameClass, canContinue, canDelete, folderOptions, headline, lengthOf, readSeconds, retryStatus, type Folder, type Reel } from '@/lib/reel';
import { deleteReel, retryReel } from '@/app/actions';
import { PcStatus, readPcState } from '@/components/PcStatus';
import { AutoRefresh } from '@/components/AutoRefresh';
import { RenderProgress } from '@/components/RenderProgress';
import { ScriptEditor } from '@/components/ScriptEditor';
import { CopyButton } from '@/components/CopyButton';
import { ActionButton } from '@/components/ActionButton';
import { NextEpisode } from '@/components/NextEpisode';
import { FolderPicker } from '@/components/Folders';
import { FolderGlyph } from '@/components/FolderGlyph';
import { ReelVideo, VideoDownload, VideoPlayer, type VideoSource } from '@/components/ReelVideo';
import { PIECES_LIST, POST_KIT, THUMBNAIL, VIDEO, parsePieces, type Pieces } from '@/lib/pieces';
import { APP_STEPS } from '@/lib/kanta';
import { LongText } from '@/components/LongText';
import Link from 'next/link';
import { postedToday, postingPace, type ReelStat } from '@/lib/dashboard';
import { shareCaption } from '@/lib/share';
import type { StoredVideo } from '@/lib/storage';
import { markDownloaded } from '@/app/video-actions';
import { ShareButton } from '@/components/ShareButton';
import { LoadingCards, Slide } from '@/components/Slide';
import { KeepNote, VideoOnPc, readKeepDays, readPc } from '@/components/Storage';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const pill = 'inline-grid min-w-8 place-items-center rounded-full px-2.5 py-0.5 touch:min-h-11 touch:min-w-11';

export default function ReelPage({ params }: PageProps<'/reels/[id]'>) {
  return (
    <Suspense fallback={<LoadingCards label="Loading the reel…" />}>
      <ReelView params={params} />
    </Suspense>
  );
}

async function ReelView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from('reels').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const reel = data as Reel;
  const working = WORKING.includes(reel.status);
  // The other episodes of the story, to move between them; the next one can be made only from the latest.
  const { data: series } = reel.series
    ? await supabase.from('reels').select('id,episode,status').eq('series', reel.series).order('episode')
    : { data: null };
  const episodes = (series ?? []) as Pick<Reel, 'id' | 'episode' | 'status'>[];
  const latest = episodes.every(e => (e.episode ?? 0) <= (reel.episode ?? 0));
  const { data: folderRows } = await supabase.from('folders').select('id,name,parent,kulay,icon').order('name');
  const folderList = (folderRows ?? []) as Folder[];
  const options = folderOptions(folderList);
  const inFolder = options.find(o => o.id === reel.folder);
  const own = !!reel.own_script && Array.isArray(reel.script);
  const { prompt } = headline(reel);
  // An owner's script is as long as its words take to read, whatever length the PC plans its time by.
  const length = own ? `mga ${readSeconds(reel.script!, reel.language, reel.uri)} segundo` : lengthOf(reel.length).label;
  // Whether the PC is on, read once while it has work on this reel: said under the steps, and with it off they don't move.
  const pc = working ? await readPcState(supabase) : null;
  // Every step of the reel, numbered, with the one it is at (lib/reel.ts pipeline): at the top while it is being made or
  // has failed; under the script while it waits for the owner's approval, so on a phone the approval comes first; under
  // the video once it is done.
  const steps = (
    <RenderProgress reel={reel} pcOnline={pc?.online}>
      {pc && (
        <>
          <PcStatus pc={pc} />
          <p className="text-xs text-cream/55">This page updates by itself.</p>
          <AutoRefresh every={reel.status === 'rendering' ? 5_000 : 10_000} />
        </>
      )}
    </RenderProgress>
  );

  return (
    <Slide place={reel.id} depth={99}>
    <article className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm text-cream/50">
          {ENGINES.find(e => e.value === reel.engine)?.label} · {LANGUAGES.find(l => l.value === reel.language)?.label}
          {reel.uri && <>{' · '}{URI.find(u => u.value === reel.uri)?.label}</>}
          {reel.ratio && reel.ratio !== '9:16' && <>{' · '}{reel.ratio} ({RATIOS.find(r => r.value === reel.ratio)?.where})</>}
          {' · '}{length}{' · '}{when.format(new Date(reel.created_at))}
        </p>
        <h1 className="text-2xl font-bold text-gold wrap-anywhere sm:text-3xl">
          {reel.episode && <span className="mr-2 rounded-md border border-gold/60 px-2 py-0.5 align-middle text-base">EPISODE {reel.episode}</span>}
          {brief(headline(reel).title)}
        </h1>
        <LongText text={headline(reel).title} />
        {own && (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold">
            <PenLine aria-hidden="true" className="icon" /> Sariling script: gagamitin nang buo, walang babaguhin
          </p>
        )}
        {episodes.length > 1 && (
          <nav aria-label="Mga episode" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-cream/50">Mga episode:</span>
            {episodes.map(e => (e.id === reel.id
              ? <span key={e.id} aria-current="page" className={`${pill} bg-gold/20 font-semibold text-gold`}>{e.episode}</span>
              : <Link key={e.id} href={`/reels/${e.id}`} className={`${pill} bg-white/10 hover:bg-white/20`}>{e.episode}</Link>))}
          </nav>
        )}
        {prompt && !own && <p className="text-sm text-cream/60 wrap-anywhere">Prompt mo: “{brief(prompt)}”</p>}
        {prompt && !own && <LongText text={prompt} />}
        {reel.kanta && (
          <div className="space-y-1 text-sm text-cream/70">
            <p className="flex flex-wrap items-center gap-2">
              <Music aria-hidden="true" className="icon" />
              <span>Kanta (idagdag sa app pagpo-post): <span className="text-cream wrap-anywhere">{brief(reel.kanta)}</span></span>
              <CopyButton text={reel.kanta} />
            </p>
            <details>
              <summary className="cursor-pointer text-cream/60 hover:text-gold touch:min-h-11">Paano idagdag ang kanta</summary>
              <ul className="mt-1 space-y-1 pl-1 text-xs">
                {APP_STEPS.map(s => <li key={s.app}><span className="font-semibold text-cream">{s.app}:</span> {s.steps}</li>)}
              </ul>
            </details>
          </div>
        )}
        {inFolder && <Link href={`/?folder=${inFolder.id}`} className="inline-flex max-w-full items-center gap-1.5 text-sm text-cream/60 hover:text-gold touch:min-h-11"><FolderGlyph folder={folderList.find(f => f.id === inFolder.id)} /><span className="min-w-0 truncate">{inFolder.label}</span></Link>}
        {options.length > 0 && <div className="max-w-sm"><FolderPicker id={reel.id} folder={reel.folder} options={options} /></div>}
      </header>

      {reel.status !== 'done' && reel.status !== 'script_ready' && steps}

      {reel.status === 'script_ready' && reel.hooks && reel.script && (
        <ScriptEditor id={reel.id} hooks={reel.hooks} script={reel.script} hookIndex={reel.hook_index ?? 0} engine={reel.engine}
          length={reel.length} language={reel.language} uri={reel.uri} />
      )}

      {reel.status === 'script_ready' && steps}

      {reel.status === 'done' && <Done reel={reel} />}

      {reel.episode && canContinue(reel) && latest && <NextEpisode id={reel.id} episode={reel.episode} uri={reel.uri} kanta={reel.kanta} />}

      {reel.status === 'done' && steps}

      {reel.status === 'failed' && (
        <div className="card space-y-3 border-banig/60">
          <h2 className="text-lg font-bold text-[#f0a49b]">What went wrong</h2>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-night/80 p-3 text-xs text-cream/80 wrap-anywhere">{reel.error}</pre>
          <ActionButton action={retryReel.bind(null, reel.id)} className="btn-gold">
            {retryStatus(reel) === 'approved' ? 'Try the video again' : own ? 'Subukan ulit' : 'Try the script again'}
          </ActionButton>
        </div>
      )}

      {reel.script && reel.status !== 'script_ready' && (
        <details className="card" open={own && reel.script.length <= 200}>
          <summary className="-my-2.5 cursor-pointer py-2.5 font-semibold">
            {own ? `Ang script mo (${reel.script.length} linya)` : 'The approved script'}
          </summary>
          {own && (
            <p className="mt-2 text-xs text-cream/55">
              Ito ang babasahin: ang mga salita mo, walang binago. Ang [lola] at ibang boses sa simula ng linya ay hindi
              binabasa: pinipili lang nito kung sinong tauhan ang magsasalita.
            </p>
          )}
          <ol className="mt-3 list-decimal space-y-1 pl-6 text-cream/85 wrap-anywhere">{reel.script.map((l, i) => <li key={i}>{l}</li>)}</ol>
        </details>
      )}

      {canDelete(reel.status) && (
        <ActionButton action={deleteReel.bind(null, reel.id)} className="btn-danger"
          confirm="Delete this reel, its video and its thumbnail for good?">
          Delete reel
        </ActionButton>
      )}
    </article>
    </Slide>
  );
}

type Bucket = ReturnType<Awaited<ReturnType<typeof createClient>>['storage']['from']>;
const HOUR = 3600;

// A video uploaded in pieces: a signed link for each, in the list's order, for the browser to download and join.
async function piecesSource(bucket: Bucket, id: string, list: Pieces, fileName: string): Promise<VideoSource> {
  const { data } = await bucket.createSignedUrls(list.pieces.map(p => `${id}/${p.name}`), HOUR);
  const byPath = new Map((data ?? []).map(d => [d.path, d.signedUrl]));
  const urls = list.pieces.map(p => byPath.get(`${id}/${p.name}`)).filter((u): u is string => !!u);
  return { kind: 'pieces', id, urls, list, fileName };
}

async function Done({ reel }: { reel: Reel }) {
  const supabase = await createClient();
  const bucket = supabase.storage.from('reels');
  const name = reel.slug ?? 'kwentong-bayan';
  const signed = (path: string, download?: string) =>
    bucket.createSignedUrl(`${reel.id}/${path}`, HOUR, download ? { download } : undefined).then(r => r.data?.signedUrl);
  // A video that is only on the PC (lib/storage.ts: taken out of the cloud, or never fitted) has no files to sign.
  const stored = reel as Reel & Partial<StoredVideo>;
  const removed = !!stored.video_removed_at;
  // The list of pieces is there only for a video too big for one upload; every other reel has one reel.mp4.
  const pieces = removed ? null
    : bucket.download(`${reel.id}/${PIECES_LIST}`).then(async r => (r.data ? parsePieces(await r.data.text()) : null));
  const [video, thumb, videoFile, thumbFile, postFile, list, keep, pc] = await Promise.all([
    removed ? undefined : signed(VIDEO), signed(THUMBNAIL),
    removed ? undefined : signed(VIDEO, `${name}.mp4`), signed(THUMBNAIL, `${name}-thumbnail.jpg`), signed(POST_KIT, `${name}-post.md`), pieces,
    readKeepDays(supabase), readPc(supabase),
  ]);
  const source: VideoSource = list ? await piecesSource(bucket, reel.id, list, `${name}.mp4`)
    : { kind: 'whole', play: video, download: videoFile };
  const post = reel.post;
  const tags = post?.hashtags.join(' ') ?? '';

  return (
    <div className="space-y-6">
      {removed ? (
        <>
          <VideoOnPc id={reel.id} thumb={thumb} keep={keep} folder={pc?.pc_folder} video={{ downloaded_at: stored.downloaded_at ?? null,
            video_removed_at: stored.video_removed_at ?? null, restore_requested_at: stored.restore_requested_at ?? null,
            restore_error: stored.restore_error ?? null, pc_file: stored.pc_file ?? null }} />
          <div className="grid gap-3 sm:flex sm:flex-wrap">
            <a href={thumbFile} className="btn-gold"><Download aria-hidden="true" className="icon" />Download thumbnail</a>
            <a href={postFile} className="btn-ghost"><Download aria-hidden="true" className="icon" />Download post kit</a>
          </div>
        </>
      ) : (
      <ReelVideo source={source} onSaved={markDownloaded.bind(null, reel.id)}>
        {/* On a phone the video fills the width, and the thumbnail sits small beside its caption under it. */}
        <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
          <figure className="space-y-2">
            <VideoPlayer poster={thumb} frame={frameClass(reel.ratio)} />
            <figcaption className="text-xs text-cream/50">Video{reel.duration ? ` · ${Math.round(reel.duration)} s` : ''}</figcaption>
          </figure>
          <figure className="grid grid-cols-[5.5rem_1fr] items-end gap-3 sm:block sm:space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- a signed URL that expires; not worth optimizing */}
            <img src={thumb} alt={`Thumbnail: ${post?.thumbnail_text ?? ''}`} className={`${frameClass(reel.ratio)} w-full rounded-xl object-cover`} />
            <figcaption className="text-xs text-cream/50">Thumbnail (cover)</figcaption>
          </figure>
        </div>

        <div className="grid gap-3 sm:flex sm:flex-wrap">
          <ShareButton caption={shareCaption(post)} fileName={`${name}.mp4`} />
          <VideoDownload />
          <a href={thumbFile} className="btn-gold"><Download aria-hidden="true" className="icon" />Download thumbnail</a>
          <a href={postFile} className="btn-ghost"><Download aria-hidden="true" className="icon" />Download post kit</a>
        </div>
        <KeepNote downloadedAt={stored.downloaded_at ?? null} keep={keep} pcFile={stored.pc_file} folder={pc?.pc_folder} />
      </ReelVideo>
      )}
      <Suspense fallback={null}>
        <PostingPace />
      </Suspense>

      {post && (
        <div className="card space-y-5">
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-gold">Titles</h2>
            <ol className="space-y-2">
              {post.titles.map((t, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-night/60 p-3">
                  <span className="min-w-0 wrap-anywhere"><span className="mr-2 text-cream/55">{i + 1}.</span>{t}</span>
                  <CopyButton text={t} />
                </li>
              ))}
            </ol>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-gold">Caption</h2>
            <div className="flex items-start justify-between gap-3 rounded-lg bg-night/60 p-3">
              <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">{post.caption}</p>
              <CopyButton text={post.caption} />
            </div>
          </section>
          {post.first_comment && (
            <section className="space-y-2">
              <h2 className="text-lg font-bold text-gold">Unang comment (i-pin)</h2>
              <p className="text-xs text-cream/50">Pagka-post, i-comment ito sa reel mo at i-pin, para may masagot agad ang nanonood.</p>
              <div className="flex items-start justify-between gap-3 rounded-lg bg-night/60 p-3">
                <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">{post.first_comment}</p>
                <CopyButton text={post.first_comment} />
              </div>
            </section>
          )}
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-gold">Hashtags</h2>
            <div className="flex items-start justify-between gap-3 rounded-lg bg-night/60 p-3">
              <p className="min-w-0 text-gold/90 wrap-anywhere">{tags}</p>
              <CopyButton text={tags} />
            </div>
          </section>
          <CopyButton text={`${post.caption}\n\n${tags}`} label="Copy caption and hashtags" />
        </div>
      )}
    </div>
  );
}

// Read once per request, after the request's cookies (createClient).
const clock = () => Date.now();
const time = new Intl.DateTimeFormat('en-PH', { timeStyle: 'short', timeZone: 'Asia/Manila' });

// How many reels went up in the last 24 hours, said right by the download buttons where the owner is about to post:
// past 3 a day, Facebook shows the next ones to fewer people.
async function PostingPace() {
  const supabase = await createClient();
  const now = clock();
  const { data } = await supabase.from('page_stats').select('taken_at,reels').not('reels', 'is', null)
    .order('taken_at', { ascending: false }).limit(1).maybeSingle();
  const pace = postingPace(data ? postedToday(data.reels as ReelStat[], now).length : null);
  return (
    <p role={pace.warn ? 'alert' : undefined}
      className={`rounded-lg border p-3 text-sm ${pace.warn ? 'border-gold/50 bg-gold/10 text-gold' : 'border-white/10 text-cream/70'}`}>
      {pace.warn ? <TriangleAlert aria-hidden="true" className="icon mr-1.5" /> : <CalendarDays aria-hidden="true" className="icon mr-1.5" />}{pace.text}
      {data && <span className="block text-xs text-cream/55">Ayon sa basa ng page, {time.format(new Date(data.taken_at))}.</span>}
    </p>
  );
}
