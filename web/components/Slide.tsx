'use client';
import { useLayoutEffect, useRef } from 'react';

// Where the owner was last, kept between pages: it says whether they are going in or coming back out.
let last: { place: string; depth: number } | null = null;

// Slides a page in when a folder or a reel is opened (from the right) or closed (from the left). It plays as the page
// comes on screen, not with React's <ViewTransition>: that one stays still on the phone's Back button, which is how
// most reels are closed. A page that only reloads its data, or the first one opened, doesn't move.
export function Slide({ place, depth, className, children }: {
  place: string;      // what is open: a folder's or a reel's id
  depth: number;      // how far in it is: 0 the top of the list, then the folders, then a reel
  className?: string; children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const from = last;
    last = { place, depth };
    if (!from || from.place === place) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const x = depth < from.depth ? -36 : 36;
    // No fill: once it ends, no transform is left behind.
    box.current?.animate(
      [{ opacity: 0, transform: still ? 'none' : `translateX(${x}px)` }, { opacity: 1, transform: 'none' }],
      { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, [place, depth]);
  return <div ref={box} className={className}>{children}</div>;
}

// What shows while a page's data loads: its cards, still empty, instead of a bare line of text.
export function LoadingCards({ label }: { label: string }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3].map(i => (
        <div key={i} aria-hidden="true" className="card flex gap-3 p-3 motion-safe:animate-pulse">
          <div className="h-24 w-[3.375rem] shrink-0 rounded-md bg-white/10" />
          <div className="flex-1 space-y-2.5 pt-1">
            <div className="h-4 w-4/5 rounded bg-white/10" />
            <div className="h-4 w-1/2 rounded bg-white/10" />
          </div>
        </div>
      ))}
    </div>
  );
}
