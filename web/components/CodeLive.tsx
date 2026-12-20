'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Circle, Download, Square, X } from 'lucide-react';
import { codeUpdates, stopCode } from '@/app/code-actions';
import { STATUS_LABEL, blocks, commitUrl, doneText, elapsed, isActive, marks, mergeSteps, type CodeRun, type CodeStep } from '@/lib/code';
import { ActionButton } from '@/components/ActionButton';
import { CopyButton } from '@/components/CopyButton';

const LIVE_MS = 1500;          // while the PC works on a message: its steps come in as it goes
const SETTLE_MS = 15_000;      // after a push, until the PC's own folder has it
// Claude Code's own spinner, in stars that are never drawn as emoji (✱, not ✳, which a phone shows as a green emoji)
const SPINNER = ['·', '✢', '✱', '✶', '✻', '✽', '✻', '✶', '✱', '✢'];
const when = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });

// A conversation on the Code page, live: each message, then what Claude does with it the way Claude Code's terminal
// shows it (● Read(web/app/page.tsx), ⎿ notes, a spinner with what it is doing now and for how long), then its answer
// and where the change went. While the PC works, the page asks for new steps every second or two; it stops asking
// once nothing is left to change.
export function CodeLive({ thread, runs: firstRuns, steps: firstSteps, images }: {
  thread: string; runs: CodeRun[]; steps: CodeStep[]; images: Record<string, string>;
}) {
  const router = useRouter();
  const [runs, setRuns] = useState(firstRuns);
  const [steps, setSteps] = useState(firstSteps);
  const newest = useRef(firstSteps.at(-1)?.id ?? 0);
  const active = runs.some(isActive);
  const settling = runs.some(r => r.commit_sha && !r.live_at);
  const every = active ? LIVE_MS : settling ? SETTLE_MS : 0;

  useEffect(() => {
    if (!every) return;
    let gone = false, asking = false;
    const ask = async () => {
      if (asking || gone) return;
      asking = true;
      try {
        const next = await codeUpdates(thread, newest.current);
        if (gone) return;
        if (next.runs.length) setRuns(next.runs);
        if (next.steps.length) {
          newest.current = next.steps.at(-1)!.id;
          setSteps(have => mergeSteps(have, next.steps));
        }
      } catch {
        router.refresh();     // after a deploy, a page opened before it can't call the server: load it anew
      } finally {
        asking = false;
      }
    };
    const timer = setInterval(ask, every);
    // A phone back from its lock screen asks at once, not a tick later.
    const back = () => { if (document.visibilityState === 'visible') ask(); };
    document.addEventListener('visibilitychange', back);
    return () => { gone = true; clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [every, thread, router]);

  // The spinner and the clock turn only while Claude works; the clock starts after the page loads, so the server's and
  // the phone's first drawing agree.
  const [now, setNow] = useState(0);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setInterval(() => { setNow(Date.now()); if (!still) setFrame(f => (f + 1) % SPINNER.length); }, 200);
    return () => clearInterval(timer);
  }, [active]);

  // New steps keep the end in view while the owner is reading at the end; scrolled up, the page stays put.
  const end = useRef<HTMLDivElement>(null);
  const count = steps.length;
  useEffect(() => {
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 320;
    if (atEnd && count) end.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  const byRun = useMemo(() => {
    const m = new Map<string, CodeStep[]>();
    for (const s of steps) m.set(s.run, [...(m.get(s.run) ?? []), s]);
    return m;
  }, [steps]);

  return (
    <div className="space-y-8">
      {runs.map(run => (
        <Message key={run.id} run={run} steps={byRun.get(run.id) ?? []} images={images} now={now} spinner={SPINNER[frame]} />
      ))}
      <div ref={end} />
    </div>
  );
}

function Message({ run, steps, images, now, spinner }: {
  run: CodeRun; steps: CodeStep[]; images: Record<string, string>; now: number; spinner: string;
}) {
  const working = isActive(run);
  // Claude's last words are its answer, shown below the steps on their own: not twice.
  const reply = run.reply?.trim();
  const last = steps.at(-1);
  const shown = reply && last?.kind === 'text' && last.body.trim() === reply ? steps.slice(0, -1) : steps;
  const feed = (
    <div className="space-y-1.5">
      {shown.map(s => <Step key={s.id} step={s} />)}
      {run.status === 'queued' && (
        <p className="text-cream/60"><span className="text-gold">{spinner}</span> {run.stop_requested_at ? 'Inihihinto…' : `${(run.activity ?? 'Naghihintay na buksan ng PC').replace(/…$/, '')}…`}</p>
      )}
      {run.status === 'running' && (
        <p role="status" className="text-gold">
          <span aria-hidden="true" className="inline-block w-4">{spinner}</span>
          {run.stop_requested_at ? 'Inihihinto…' : `${(run.activity ?? 'Nag-iisip').replace(/…$/, '')}…`}
          {now > 0 && run.started_at && (
            <span className="text-cream/55"> ({elapsed(now - Date.parse(run.started_at))} · Ihinto para tumigil)</span>
          )}
        </p>
      )}
    </div>
  );
  return (
    <article className="space-y-3" aria-label={`Mensahe, ${STATUS_LABEL[run.status]}`}>
      <div className="ml-auto w-fit max-w-[92%] rounded-2xl rounded-br-sm bg-gold/15 px-4 py-3 ring-1 ring-gold/25">
        <p className="whitespace-pre-wrap text-[15px]">{run.prompt}</p>
        {run.images.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {run.images.map((path, i) => images[path] && (
              <a key={path} href={images[path]} target="_blank" rel="noreferrer">
                {/* a short-lived signed link to the private bucket: nothing for next/image to optimise */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={images[path]} alt={`Larawan ${i + 1}`} className="h-24 w-24 rounded-lg border border-white/15 object-cover" />
              </a>
            ))}
          </div>
        )}
        <p className="mt-1 text-right text-xs text-cream/55">{when.format(new Date(run.created_at))}</p>
      </div>

      {(shown.length > 0 || working) && (
        <section aria-label="Ginagawa ni Claude" className="overflow-x-auto rounded-2xl border border-white/10 bg-black/45 p-4 font-mono text-[13px] leading-relaxed">
          {working ? feed : (
            <details>
              <summary className="cursor-pointer text-cream/60 hover:text-gold">Mga hakbang ni Claude ({shown.length})</summary>
              <div className="mt-3">{feed}</div>
            </details>
          )}
        </section>
      )}

      {working && (
        <ActionButton action={() => stopCode(run.id)} className="btn-danger" confirm="Ihinto si Claude? Walang ipu-push."><Square aria-hidden="true" className="size-3.5 shrink-0" fill="currentColor" />Ihinto</ActionButton>
      )}

      {reply && (
        <div className="card space-y-3 text-[15px]">
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Sagot ni Claude</p>
          {blocks(reply).map((b, i) => b.kind === 'text'
            ? <p key={i} className="whitespace-pre-wrap"><Marked text={b.text} /></p>
            : <CodeBlock key={i} lang={b.lang} text={b.text} />)}
        </div>
      )}

      {run.app_zip && (
        // a file download (a redirect to the bucket), not a page: next/link would try to load it as one
        <a href={`/code/zip/${run.id}`} download className="btn-gold w-fit"><Download aria-hidden="true" className="icon" />I-download ang code (ZIP)</a>
      )}

      {run.status === 'done' && (
        <p className="text-sm text-emerald-300">
          <Check aria-hidden="true" className="icon mr-1" />{doneText(run)}
          {run.commit_sha && (
            <> <a href={commitUrl(run.commit_sha)} target="_blank" rel="noreferrer" className="font-mono underline hover:text-gold">{run.commit_sha.slice(0, 7)}</a></>
          )}
        </p>
      )}
      {(run.status === 'failed' || run.status === 'stopped') && run.error && (
        <p role={run.status === 'failed' ? 'alert' : undefined} className={`text-sm ${run.status === 'failed' ? 'text-[#f0a49b]' : 'text-cream/60'}`}>
          {run.status === 'failed' ? <X aria-hidden="true" className="icon mr-1" /> : <Square aria-hidden="true" className="mr-1.5 inline-block size-3 align-[-0.05em]" fill="currentColor" />}{run.error}
        </p>
      )}
    </article>
  );
}

// One step, as Claude Code shows it: a dot for what Claude says and does (the tool's name in bold), ⎿ under it for
// the PC's own notes and for what failed. The dot is drawn, not the ⏺ character, which a phone shows as an emoji.
const dot = (tone: string) => <Circle aria-hidden="true" className={`mr-1.5 inline-block size-[0.6em] align-[0.05em] ${tone}`} fill="currentColor" />;
function Step({ step }: { step: CodeStep }) {
  if (step.kind === 'tool') {
    const open = step.body.indexOf('(');
    const name = open > 0 ? step.body.slice(0, open) : step.body;
    return (
      <p className="break-words">{dot('text-emerald-400')}
        <span className="font-bold text-cream">{name}</span><span className="text-cream/70">{open > 0 ? step.body.slice(open) : ''}</span>
      </p>
    );
  }
  if (step.kind === 'text') {
    return <p className="whitespace-pre-wrap break-words text-cream">{dot('text-cream/80')}<Marked text={step.body} /></p>;
  }
  return (
    <p className={`whitespace-pre-wrap break-words pl-4 ${step.kind === 'error' ? 'text-[#f0a49b]' : 'text-cream/55'}`}>
      <span aria-hidden="true">⎿ </span>{step.body}
    </p>
  );
}

// A ``` block in Claude's answer: the code as it is, in its own scrolling box, with a Copy button for the phone.
function CodeBlock({ lang, text }: { lang: string; text: string }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-white/10 bg-black/45">
      <figcaption className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5 font-mono text-xs text-cream/55">
        {lang || 'code'}
        <CopyButton text={text} label="Kopyahin" />
      </figcaption>
      <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed text-cream"><code>{text}</code></pre>
    </figure>
  );
}

// Claude's words with their **bold**, `code` and headings shown as such (lib/code.ts marks), as text, never as HTML.
function Marked({ text }: { text: string }) {
  return marks(text).map((m, i) => m.kind === 'bold' ? <strong key={i} className="font-bold text-cream">{m.text}</strong>
    : m.kind === 'code' ? <code key={i} className="rounded bg-white/10 px-1 font-mono text-[0.92em] text-gold/90">{m.text}</code>
    : <span key={i}>{m.text}</span>);
}
