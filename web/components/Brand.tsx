import Image from 'next/image';
import Link from 'next/link';

// The logo and name, linking home: in the sidebar, the phone's top bar and the sign-in page.
export function Brand({ size = 52, onClick }: { size?: number; onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} className="flex items-center gap-3">
      <Image src="/logo.png" alt="Kwentong Bayan logo" width={size} height={size} priority />
      <span className="font-serif text-xl font-bold leading-tight tracking-wide text-gold">
        Kwentong Bayan <span className="font-normal text-cream/70">Studio</span>
      </span>
    </Link>
  );
}
