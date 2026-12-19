import { signOutForNewLink } from '@/app/actions';

// Asking for a new email link starts with signing out: /login/nakalimutan is for signed-out browsers (proxy.ts).
export function SignOutForLink() {
  return (
    <form action={signOutForNewLink} className="space-y-3 text-left text-sm text-cream/80">
      <p>Nakalimutan mo ang password? Mag-sign out at humingi ng link sa email.</p>
      <button type="submit" className="btn-ghost w-full">Mag-sign out</button>
    </form>
  );
}
