import type { Metadata, Viewport } from 'next';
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

// The phone's address bar takes the studio's night blue, and the browser's own controls are dark.
export const viewport: Viewport = { themeColor: '#090c29', colorScheme: 'dark' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={lora.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
