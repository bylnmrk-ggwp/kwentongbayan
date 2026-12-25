'use client';
import { Suspense, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, LogIn, LogOut, Menu, X } from 'lucide-react';
import { signOut } from '@/app/actions';
import { Brand } from '@/components/Brand';
import { NAV, OPEN_HOME, OPEN_NAV, isCurrent } from '@/lib/nav';

// The studio's menu as a sidebar. On a computer (lg and up) it stays on the left. On a phone it waits behind the menu
// button in a top bar and slides in as a native <dialog>: Escape, the X, a tap outside it or picking a page closes it,
// and focus stays inside while it is open. Each keeps clear of a notch or the phone's own bars (the safe-area insets).
// `open`: the sidebar of /mga-reel, for someone who may not be signed in.
export function StudioNav({ open = false }: { open?: boolean }) {
  const home = open ? OPEN_HOME : '/';
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-white/10 bg-night/85 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] backdrop-blur lg:hidden">
        <button type="button" onClick={() => menu.current?.showModal()} aria-label="Buksan ang menu" aria-haspopup="dialog"
          aria-controls="studio-menu" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-cream/80 hover:bg-white/10 hover:text-gold">
          <Menu aria-hidden="true" className="size-6" />
        </button>
        <Brand size={40} home={home} />
      </header>

      <dialog id="studio-menu" ref={menu} aria-label="Menu" onClick={e => { if (e.target === e.currentTarget) close(); }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-white/10 bg-night p-0 text-cream transition-transform duration-200 ease-out backdrop:bg-black/60 starting:-translate-x-full lg:hidden">
        <div className="flex h-full flex-col gap-6 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
          <div className="flex items-center justify-between gap-2">
            <Brand size={44} onClick={close} home={home} />
            <button type="button" onClick={close} aria-label="Isara ang menu"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-cream/60 hover:bg-white/10 hover:text-gold"><X aria-hidden="true" className="size-5" /></button>
          </div>
          <Suspense fallback={<Pages open={open} pathname={null} onPick={close} />}><OpenPage open={open} onPick={close} /></Suspense>
        </div>
      </dialog>

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 self-start overflow-y-auto border-r border-white/10 bg-night/60 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] backdrop-blur lg:flex">
        <Brand size={48} home={home} />
        <Suspense fallback={<Pages open={open} pathname={null} />}><OpenPage open={open} /></Suspense>
      </aside>
    </>
  );
}

// Which page is open comes from the address, which a reel's page (/reels/[id]) only has once someone opens it: the
// menu itself is built ahead, and only the highlight fills in when the page loads.
function OpenPage({ open, onPick }: { open: boolean; onPick?: () => void }) {
  return <Pages open={open} pathname={usePathname()} onPick={onPick} />;
}

const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] text-cream/60 transition hover:bg-white/10 hover:text-gold';

function Pages({ open, pathname, onPick }: { open: boolean; pathname: string | null; onPick?: () => void }) {
  return (
    <nav aria-label="Studio" className="flex flex-1 flex-col gap-1">
      {(open ? OPEN_NAV : NAV.map(page => ({ ...page, locked: false }))).map(page => {
        const here = pathname !== null && isCurrent(page.href, pathname);
        return (
          <Link key={page.href} href={page.href} onClick={onPick} aria-current={here ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] transition ${here ? 'bg-gold/15 font-semibold text-gold' : 'text-cream/75 hover:bg-white/10 hover:text-gold'}`}>
            <page.icon aria-hidden="true" className="size-5 shrink-0" />
            {page.label}
            {page.locked && <><Lock aria-hidden="true" className="ml-auto size-4 shrink-0 text-cream/40" /><span className="sr-only">(kailangan ng login)</span></>}
          </Link>
        );
      })}
      {open ? (
        <div className="mt-auto border-t border-white/10 pt-3">
          <Link href="/login" onClick={onPick} className={row}><LogIn aria-hidden="true" className="size-5 shrink-0" />Mag-login</Link>
        </div>
      ) : (
        <form action={signOut} className="mt-auto border-t border-white/10 pt-3">
          <button type="submit" className={row}><LogOut aria-hidden="true" className="size-5 shrink-0" />Sign out</button>
        </form>
      )}
    </nav>
  );
}
