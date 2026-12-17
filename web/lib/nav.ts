// The studio's pages, as the sidebar lists them. The reports page (/reports) is left off for now, at the owner's
// request: it still opens from the dashboard's "Basahin ang buong report" and a new report still pops up.
export const NAV = [
  { href: '/', label: 'Mga reel', icon: '🎬' },
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/code', label: 'Code', icon: '💻' },
  { href: '/account', label: 'Settings', icon: '⚙️' },
] as const;

// Whether the sidebar marks this page as the one open: its own path and the pages under it. "Mga reel" also covers
// a reel's own page (/reels/…).
export function isCurrent(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/' || pathname.startsWith('/reels/');
  return pathname === href || pathname.startsWith(`${href}/`);
}
