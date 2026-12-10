import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import localFont from 'next/font/local';
import './globals.css';

const lora = localFont({ src: './fonts/Lora-Variable.ttf', variable: '--font-lora', weight: '400 700' });

// The address link previews point at: the Vercel production domain once deployed.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: 'Kwentong Bayan Studio', template: '%s · Kwentong Bayan Studio' },
  description: 'Gumawa ng Kwentong Bayan reels at shorts: mga alamat at kwento ng ating bayan.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={lora.variable}>
      <body className="min-h-dvh antialiased">
        <header className="border-b border-white/10 bg-night/60 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
            <Link href="/" className="flex items-center gap-3">
              <Image src="/logo.png" alt="Kwentong Bayan logo" width={52} height={52} priority />
              <span className="font-serif text-xl font-bold tracking-wide text-gold">
                Kwentong Bayan <span className="font-normal text-cream/70">Studio</span>
              </span>
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
