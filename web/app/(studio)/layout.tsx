import Link from 'next/link';
import { signOut } from '@/app/actions';

export default function StudioLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <nav className="mb-6 flex items-center justify-end gap-4 text-sm text-cream/70">
        <Link href="/" className="hover:text-gold">Mga reel</Link>
        <Link href="/account" className="hover:text-gold">Account</Link>
        <form action={signOut}><button type="submit" className="hover:text-gold">Sign out</button></form>
      </nav>
      {children}
    </>
  );
}
