import Image from 'next/image';
import Link from 'next/link';

// The logo and name, linking home: in the sidebar, the phone's top bar and the sign-in page.
export function Brand({ size = 52, onClick, home = '/' }: { size?: number; onClick?: () => void; home?: string }) {
  // On the open page the address after # says what is open: a plain link there, so the page hears it change.
  const To = home === '/' ? Link : 'a';
  return (
    <To href={home} onClick={onClick} className="flex min-h-11 min-w-0 items-center gap-3">
      <Image src="/logo.png" alt="Kwentong Bayan logo" width={size} height={size} priority className="shrink-0" />
      <span className="font-serif text-xl font-bold leading-tight tracking-wide text-gold">
        Kwentong Bayan <span className="font-normal text-cream/70">Studio</span>
      </span>
    </To>
  );
}
