'use client';
import { useEffect, useRef, useTransition } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { closeReport } from '@/app/actions';
import type { Report } from '@/lib/reel';

// Tonight's report, popped up over the studio until the owner closes it. A native <dialog>: Escape and the close
// button both mark it seen, and focus stays inside it while it is open.
export function ReportModal({ report, children }: { report: Pick<Report, 'id'>; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  useEffect(() => { ref.current?.showModal(); }, []);
  const close = () => start(async () => {
    ref.current?.close();
    await closeReport(report.id);
  });
  return (
    <dialog ref={ref} onCancel={e => { e.preventDefault(); close(); }} aria-labelledby="report-title"
      className="m-auto max-h-[90dvh] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/10 bg-dusk p-5 text-cream shadow-2xl shadow-black/60 backdrop:bg-black/75 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 id="report-title" className="text-2xl font-bold text-gold">Report ngayong gabi</h2>
        <button type="button" onClick={close} disabled={pending} aria-label="Isara" className="btn-ghost shrink-0 px-3 py-1 touch:min-w-11"><X aria-hidden="true" className="size-4" /></button>
      </div>
      {children}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={close} disabled={pending} className="btn-ghost">Isara</button>
        <Link href="/reports" onClick={close} className="btn-ghost">Lahat ng report</Link>
      </div>
    </dialog>
  );
}
