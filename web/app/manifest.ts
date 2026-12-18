import type { MetadataRoute } from 'next';

// Lets Android add the studio to the home screen as its own app, which opens the reel a notification points to in it.
// proxy.ts lets the browser fetch it without signing in, as it must.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kwentong Bayan Studio',
    short_name: 'Kwentong Bayan',
    description: 'Gumawa ng Kwentong Bayan reels at shorts.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#09090b',
    lang: 'fil',
    icons: [
      { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
  };
}
