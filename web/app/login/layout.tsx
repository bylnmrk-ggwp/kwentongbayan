import { Brand } from '@/components/Brand';

// The sign-in page keeps the plain header: the sidebar is for the studio once signed in.
export default function LoginLayout({ children }: LayoutProps<'/login'>) {
  return (
    <>
      <header className="border-b border-white/10 bg-night/60 backdrop-blur">
        <div className="mx-auto max-w-4xl px-4 py-3"><Brand /></div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </>
  );
}
