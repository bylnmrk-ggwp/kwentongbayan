import { useSyncExternalStore } from 'react';

// What is open on /mga-reel is in the address after #, so the phone's Back button closes it.
const watch = (tell: () => void) => {
  window.addEventListener('hashchange', tell);
  return () => window.removeEventListener('hashchange', tell);
};
export const useHash = () => useSyncExternalStore(watch, () => location.hash.slice(1), () => '');
