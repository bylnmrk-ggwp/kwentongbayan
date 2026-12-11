import { KINDS, lengthOf, type NichePlan, type Report } from '@/lib/reel';
import { ActionButton } from '@/components/ActionButton';
import { makeSuggestion } from '@/app/actions';

const day = new Intl.DateTimeFormat('fil-PH', { dateStyle: 'full', timeZone: 'Asia/Manila' });

// One nightly report: what the numbers say, then the niche suggestion and the three stories to make next, each one
// tap from the queue. A night the page couldn't be read shows the reason and how to fix it instead.
export function ReportBody({ report }: { report: Report }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-cream/60">
        {day.format(new Date(`${report.for_date}T12:00:00+08:00`))}
        {report.followers !== null && <> · <span className="font-semibold text-cream">{report.followers}</span> followers</>}
      </p>
      {report.error ? (
        <div className="space-y-2">
          <p className="font-semibold text-[#f0a49b]">Hindi nabasa ang Facebook page ngayong gabi.</p>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-night/80 p-3 text-xs text-cream/80">{report.error}</pre>
          <p className="text-sm text-cream/70">
            Kung tungkol ito sa token (“session has expired”, “permission”), i-double-click ang
            worker\connect-facebook.cmd sa PC at i-paste ang bagong extended token.
          </p>
        </div>
      ) : (
        <>
          {!report.plan && report.niche && (
            <p className="rounded-lg border border-gold/40 bg-gold/10 p-3"><span className="font-semibold text-gold">Niche: </span>{report.niche}</p>
          )}
          <p className="whitespace-pre-wrap leading-relaxed text-cream/90">{report.body}</p>
          {report.plan && <NicheSuggestion plan={report.plan} />}
          <Suggestions report={report} />
        </>
      )}
    </div>
  );
}

const ROWS = [
  { key: 'keep', label: 'Ituloy', tone: 'text-[#9fd99b]' },
  { key: 'try', label: 'Subukan', tone: 'text-gold' },
  { key: 'avoid', label: 'Iwasan muna', tone: 'text-[#f0a49b]' },
] as const;

// The niche suggestion that closes the report: aimed at followers, not only views.
export function NicheSuggestion({ plan }: { plan: NichePlan }) {
  return (
    <section className="space-y-2 rounded-lg border border-gold/40 bg-gold/10 p-3">
      <h3 className="font-serif text-lg font-bold text-gold">Suggestion ko: magandang niche</h3>
      <dl className="space-y-2">
        {ROWS.map(({ key, label, tone }) => {
          const pick = plan[key];
          if (!pick) return null;
          return (
            <div key={key}>
              <dt><span className={`font-semibold ${tone}`}>{label}:</span> <span className="font-semibold">{pick.niche}</span></dt>
              <dd className="text-sm text-cream/70">{pick.why}</dd>
            </div>
          );
        })}
        <div>
          <dt className="font-semibold text-gold">Para sa followers:</dt>
          <dd className="text-sm text-cream/80">{plan.followers}</dd>
        </div>
      </dl>
    </section>
  );
}

// The report's three stories to make next, each queued with one tap.
export function Suggestions({ report }: { report: Pick<Report, 'id' | 'suggestions'> }) {
  if (!report.suggestions) return null;
  return (
    <section className="space-y-2">
      <h3 className="font-serif text-lg font-bold text-gold">Gawin bukas</h3>
      <ol className="space-y-2">
        {report.suggestions.map((s, i) => (
          <li key={i} className="space-y-2 rounded-lg bg-night/60 p-3">
            <p className="font-semibold">{s.topic}</p>
            <p className="text-sm text-cream/70">{s.why}</p>
            <p className="text-xs text-cream/50">{lengthOf(s.length).label} · {KINDS.find(k => k.value === s.kind)?.label}</p>
            <ActionButton action={makeSuggestion.bind(null, report.id, i)} className="btn-gold">Gawin ito</ActionButton>
          </li>
        ))}
      </ol>
    </section>
  );
}
