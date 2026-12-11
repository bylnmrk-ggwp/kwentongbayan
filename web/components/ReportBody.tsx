import { KINDS, lengthOf, type Report } from '@/lib/reel';
import { ActionButton } from '@/components/ActionButton';
import { makeSuggestion } from '@/app/actions';

const day = new Intl.DateTimeFormat('fil-PH', { dateStyle: 'full', timeZone: 'Asia/Manila' });

// One nightly report: the niche, what the numbers say, and the three stories to make next, each one tap from the
// queue. A night the page couldn't be read shows the reason and how to fix it instead.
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
            Kung tungkol ito sa token (“session has expired”, “permission”), gumawa ng bagong Page token ayon sa
            docs/facebook-page-token.md at palitan ang FB_PAGE_TOKEN sa worker/.env.
          </p>
        </div>
      ) : (
        <>
          <p className="rounded-lg border border-gold/40 bg-gold/10 p-3"><span className="font-semibold text-gold">Niche: </span>{report.niche}</p>
          <p className="whitespace-pre-wrap leading-relaxed text-cream/90">{report.body}</p>
          {report.suggestions && (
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
          )}
        </>
      )}
    </div>
  );
}
