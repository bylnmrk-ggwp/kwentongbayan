import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// The text: Plus Jakarta Sans (SIL Open Font License, fonts/PlusJakartaSans-OFL.txt), its Latin letters as Google Fonts
// serves them, kept here so a build needs no network. Lora is only for the Kwentong Bayan wordmark (Brand.tsx).
const jakarta = localFont({ src: './fonts/PlusJakartaSans-Variable-latin.woff2', variable: '--font-jakarta', weight: '400 800', display: 'swap' });
const lora = localFont({ src: './fonts/Lora-Variable.ttf', variable: '--font-lora', weight: '400 700' });

// The address link previews point at: the Vercel production domain once deployed.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: 'Kwentong Bayan Studio', template: '%s · Kwentong Bayan Studio' },
  description: 'Gumawa ng Kwentong Bayan reels at shorts: mga alamat at kwento ng ating bayan.',
  robots: { index: false, follow: false },
};

// The phone's address bar takes the studio's near-black, and the browser's own controls are dark.
export const viewport: Viewport = { themeColor: '#09090b', colorScheme: 'dark' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${lora.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
