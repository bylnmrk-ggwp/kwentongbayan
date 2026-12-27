'use client';
import { ActionButton } from '@/components/ActionButton';
import { CopyButton } from '@/components/CopyButton';
import { NextEpisode } from '@/components/NextEpisode';
import { PcFiles, WORKING, type Pc, type PcReel } from '@/components/PcStudio';
import { RenderProgress } from '@/components/RenderProgress';
import { ScriptEditor } from '@/components/ScriptEditor';
import { TryAgain } from '@/components/TryAgain';
import { ENGINES, LANGUAGES, URI, canContinue, canDelete, frameClass, headline, lengthOf } from '@/lib/reel';

const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });

// A reel made in the PC's studio, laid out like the website's reel page (app/(studio)/reels/[id]/page.tsx): its steps,
// the script to approve, then the video and the post kit.
export function PcReelPage({ reel, pc }: { reel: PcReel; pc: Pc }) {
  const { title, prompt } = headline(reel);
  const latest = !pc.reels.some(r => r.series === reel.series && (r.episode ?? 0) > (reel.episode ?? 0));
  // The owner's own stop (studio-pc/server.mjs STOPPED), not a fault: what to change comes first, before the steps.
  const stopped = reel.status === 'failed' && !!reel.error?.startsWith('Inihinto mo ito');
  const steps = (
    <RenderProgress reel={reel} pcOnline={pc.state === 'on'} action={pc.state === 'on' && WORKING.includes(reel.status) && reel.step !== 'upload' && (
        <ActionButton action={() => pc.cancel(reel.id)} className="btn-danger" confirm="Ihinto ang paggawa nito? Pagkahinto, puwede mong baguhin ang haba, istilo at iba pa.">Ihinto</ActionButton>
      )}>
      {pc.state === 'away' && <p className="text-sm text-[#f0a49b]">{pc.away}</p>}
    </RenderProgress>
  );
  const post = reel.post, tags = post?.hashtags.join(' ') ?? '';
  const kit = post ? [['Titles', post.titles.join('\n')], ['Caption', post.caption], ['Unang comment (i-pin)', post.first_comment ?? ''], ['Hashtags', tags]].filter(p => p[1]) : [];
  return (
    <article className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm text-cream/50">
          {ENGINES.find(e => e.value === reel.engine)?.label} · {LANGUAGES.find(l => l.value === reel.language)?.label}
          {reel.uri && <>{' · '}{URI.find(u => u.value === reel.uri)?.label}</>}
          {!reel.own_script && <>{' · '}{lengthOf(reel.length).label}</>}{' · '}{when.format(new Date(reel.created_at))}
        </p>
        <h1 className="text-2xl font-bold text-gold wrap-anywhere sm:text-3xl">
          {reel.episode && <span className="mr-2 rounded-md border border-gold/60 px-2 py-0.5 align-middle text-base">EPISODE {reel.episode}</span>}
          {title}
        </h1>
        {prompt && !reel.own_script && <p className="text-sm text-cream/60 wrap-anywhere">Prompt mo: “{prompt}”</p>}
      </header>

      {stopped && (
        <section aria-labelledby="babaguhin" className="card space-y-3 border-gold/40">
          <h2 id="babaguhin" className="text-lg font-bold text-gold">Nakahinto na. Ano ang gusto mong baguhin?</h2>
          <TryAgain reel={reel} pc={pc} startOpen />
        </section>
      )}
      {reel.status !== 'done' && reel.status !== 'script_ready' && steps}
      {reel.status === 'script_ready' && reel.hooks && reel.script && (
        <ScriptEditor key={reel.script.join('\n')} id={reel.id} hooks={reel.hooks} script={reel.script} hookIndex={reel.hook_index ?? 0} engine={reel.engine}
          length={reel.length} language={reel.language} uri={reel.uri} approve={pc.approve} change={pc.change} />
      )}
      {reel.status === 'done' && (
        <>
          {reel.pc_file && (
            <div className="max-w-xs space-y-3">
            <video controls playsInline preload="none" poster={pc.url(`reels/${reel.slug}/thumbnail.jpg`)} src={pc.url(encodeURIComponent(reel.pc_file))}
              className={`${frameClass(reel.ratio)} w-full rounded-xl bg-black`} />
            <PcFiles file={reel.pc_file} thumb={reel.slug && `reels/${reel.slug}/thumbnail.jpg`} pc={pc} />
            </div>
          )}
          {kit.map(([name, words]) => (
            <section key={name} className="card space-y-2">
              <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-gold">{name}</h2><CopyButton text={words} /></div>
              <p className="whitespace-pre-wrap wrap-anywhere">{words}</p>
            </section>
          ))}
        </>
      )}
      {reel.episode && canContinue(reel) && latest && <NextEpisode id={reel.id} episode={reel.episode} uri={reel.uri} kanta={reel.kanta} make={pc.next} />}
      {(reel.status === 'done' || reel.status === 'script_ready') && steps}
      {reel.status === 'failed' && !stopped && (
        <div className="card space-y-3 border-banig/60">
          <h2 className="text-lg font-bold text-[#f0a49b]">What went wrong</h2>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-night/80 p-3 text-xs text-cream/80 wrap-anywhere">{reel.error}</pre>
          <TryAgain reel={reel} pc={pc} />
        </div>
      )}
      {reel.script && reel.status !== 'script_ready' && (
        <details className="card">
          <summary className="-my-2.5 cursor-pointer py-2.5 font-semibold">{reel.own_script ? 'Ang script mo' : 'The approved script'}</summary>
          <ol className="mt-3 list-decimal space-y-1 pl-6 text-cream/85 wrap-anywhere">{reel.script.map((l, i) => <li key={i}>{l}</li>)}</ol>
        </details>
      )}
      {canDelete(reel.status) && (
        <ActionButton action={() => pc.remove(reel.id)} className="btn-danger" confirm="Alisin ito sa listahan? Hindi mabubura ang video sa PC.">Alisin sa listahan</ActionButton>
      )}
    </article>
  );
}
