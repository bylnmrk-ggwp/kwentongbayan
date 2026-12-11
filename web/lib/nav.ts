// The studio's pages, as the sidebar lists them.
export const NAV = [
  { href: '/', label: 'Mga reel', icon: '🎬' },
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/reports', label: 'Mga report', icon: '📜' },
  { href: '/account', label: 'Account', icon: '👤' },
] as const;

// Whether the sidebar marks this page as the one open: its own path and the pages under it. "Mga reel" also covers
// a reel's own page (/reels/…).
export function isCurrent(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/' || pathname.startsWith('/reels/');
  return pathname === href || pathname.startsWith(`${href}/`);
}
