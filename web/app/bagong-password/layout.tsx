import { Brand } from '@/components/Brand';

// The plain header of /login, not the studio's sidebar: the email link opens this page only to set the password.
export default function NewPasswordLayout({ children }: LayoutProps<'/bagong-password'>) {
  return (
    <>
      <header className="border-b border-white/10 bg-night/60 backdrop-blur">
        <div className="mx-auto max-w-4xl px-4 py-3"><Brand /></div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </>
  );
}
