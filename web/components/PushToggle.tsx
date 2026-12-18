'use client';
import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { Bell, Check } from 'lucide-react';
import { forgetPushSubscription, requestTestPush, savePushSubscription } from '@/app/push-actions';
import { PROMPT_ANSWERED, PUSH_CHOICE, PUSH_TEXT, keepPush, pushSupported, pushView, readPush, showPrompt, testSent, turnOff, turnOn,
  type PushNav, type PushPermission, type PushView } from '@/lib/push';

// Phone notifications on this phone (lib/push.ts): the switch on the Settings page, and a one-time prompt on the reel
// list. The PC sends them (worker/lib/notify.mjs); public/sw.js shows them.

const never = () => () => {};
const supportedHere = () => pushSupported(window as unknown as Parameters<typeof pushSupported>[0]);
const browser = () => ({ nav: navigator as unknown as PushNav, perm: Notification as unknown as PushPermission });
const KEPT = 'kb-push-kept';           // this browser session already renewed the subscription for this key

type Here = { permission: NotificationPermission; endpoint: string | null };
type Note = { text: string; alert?: boolean } | null;

// This phone's notification state, read once the page is open. On a phone that turned them on here, the subscription
// is renewed once a session: with the PC's new key if it changed, and saved again if the PC dropped it.
function usePush(pushKey: string | null) {
  const supported = useSyncExternalStore(never, supportedHere, () => null);
  const [here, setHere] = useState<Here | null>(null);
  useEffect(() => {
    if (!supportedHere()) return;
    let live = true;
    const { nav, perm } = browser();
    (async () => {
      const read = await readPush(nav, perm).catch(() => ({ permission: perm.permission, subscription: null }));
      let endpoint = read.subscription?.endpoint ?? null;
      if (pushKey && sessionStorage.getItem(KEPT) !== pushKey) {
        const kept = await keepPush({ key: pushKey, nav, perm, save: savePushSubscription, choice: localStorage.getItem(PUSH_CHOICE) })
          .catch(() => null);
        if (kept) {
          endpoint = kept;
          sessionStorage.setItem(KEPT, pushKey);
        }
      }
      if (live) setHere({ permission: read.permission, endpoint });
    })();
    return () => { live = false; };
  }, [pushKey]);
  const view: PushView | null = supported === false ? 'unsupported'
    : here ? pushView({ supported: true, key: pushKey, permission: here.permission, subscribed: !!here.endpoint }) : null;
  return { view, here, setHere };
}

// Turns notifications on, on the owner's tap: asks the browser, then saves this phone for the PC.
async function switchOn(pushKey: string): Promise<{ here: Here; note: Note }> {
  const { nav, perm } = browser();
  try {
    const r = await turnOn({ key: pushKey, nav, perm, save: savePushSubscription });
    if (r.error) return { here: { permission: r.permission, endpoint: null }, note: { text: r.error, alert: true } };
    if (!r.endpoint) {
      return { here: { permission: r.permission, endpoint: null },
        note: r.permission === 'denied' ? { text: PUSH_TEXT.denied, alert: true } : { text: 'Hindi pa naka-on: pindutin ang Allow kapag nagtanong ang phone.' } };
    }
    localStorage.setItem(PUSH_CHOICE, 'on');
    sessionStorage.setItem(KEPT, pushKey);
    return { here: { permission: 'granted', endpoint: r.endpoint }, note: { text: 'Naka-on na ang abiso sa phone na ito.' } };
  } catch (e) {
    return { here: { permission: perm.permission, endpoint: null }, note: { text: `Hindi ma-on ang abiso: ${(e as Error).message}`, alert: true } };
  }
}

function Message({ note }: { note: Note }) {
  if (!note) return null;
  return <p role={note.alert ? 'alert' : 'status'} className={`text-sm ${note.alert ? 'text-[#f0a49b]' : 'text-emerald-300'}`}>{!note.alert && <Check aria-hidden="true" className="icon mr-1" />}{note.text}</p>;
}

// The Settings page's card: on, off, and "Subukan ang abiso", which has the PC send this phone a test.
export function PushToggle({ pushKey, pcOnline }: { pushKey: string | null; pcOnline: boolean }) {
  const { view, here, setHere } = usePush(pushKey);
  const [note, setNote] = useState<Note>(null);
  const [pending, start] = useTransition();

  const on = () => start(async () => {
    const r = await switchOn(pushKey!);
    localStorage.setItem(PROMPT_ANSWERED, '1');
    setHere(r.here);
    setNote(r.note);
  });
  const off = () => start(async () => {
    try {
      await turnOff({ nav: browser().nav, forget: forgetPushSubscription });
      localStorage.setItem(PUSH_CHOICE, 'off');
      setHere(h => ({ permission: h?.permission ?? 'default', endpoint: null }));
      setNote({ text: 'Naka-off na ang abiso sa phone na ito.' });
    } catch (e) {
      setNote({ text: `Hindi ma-off: ${(e as Error).message}`, alert: true });
    }
  });
  const test = () => start(async () => {
    const r = await requestTestPush(here?.endpoint ?? '');
    setNote(r?.error ? { text: r.error, alert: true } : { text: testSent(pcOnline) });
  });

  return (
    <section className="card space-y-4" aria-labelledby="push-title">
      <h2 id="push-title" className="font-serif text-lg font-bold text-gold"><Bell aria-hidden="true" className="icon mr-1.5" />Abiso sa phone</h2>
      <p className="text-sm text-cream/75">{view ? PUSH_TEXT[view] : 'Tinitingnan ang phone…'}</p>
      {view === 'off' && (
        <button type="button" onClick={on} disabled={pending} className="btn-gold w-full sm:w-auto">
          {pending ? 'Sandali…' : 'I-on ang abiso sa phone'}
        </button>
      )}
      {view === 'on' && (
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          <button type="button" onClick={test} disabled={pending} className="btn-gold">{pending ? 'Sandali…' : 'Subukan ang abiso'}</button>
          <button type="button" onClick={off} disabled={pending} className="btn-ghost">I-off ang abiso</button>
        </div>
      )}
      <Message note={note} />
      {view === 'on' && <p className="text-xs text-cream/45">Bawat phone o browser ay ino-on nang hiwalay.</p>}
    </section>
  );
}

// The gentle prompt on the reel list: once, while notifications could be turned on here and the browser hasn't asked
// yet. Either answer hides it for good; the Settings page keeps the switch.
const answeredHere = () => localStorage.getItem(PROMPT_ANSWERED) === '1';
export function PushPrompt({ pushKey }: { pushKey: string | null }) {
  const { view, here, setHere } = usePush(pushKey);
  const answered = useSyncExternalStore(never, answeredHere, () => true);
  const [note, setNote] = useState<Note>(null);
  const [closed, setClosed] = useState(false);
  const [pending, start] = useTransition();
  const asking = view !== null && here !== null && showPrompt(view, here.permission, answered);
  if (closed || (!asking && !note)) return null;

  const answer = () => localStorage.setItem(PROMPT_ANSWERED, '1');
  const on = () => start(async () => {
    const r = await switchOn(pushKey!);
    answer();
    setHere(r.here);
    setNote(r.note?.alert ? r.note : { text: 'Naka-on na ang abiso. Mapapalitan mo ito sa Settings.' });
  });
  const later = () => {
    answer();
    setClosed(true);
  };

  return (
    <aside aria-label="Abiso sa phone" className="card flex flex-col gap-3 border-gold/30 p-4 sm:flex-row sm:items-center">
      {note ? (
        <>
          <div className="flex-1"><Message note={note} /></div>
          <button type="button" onClick={() => setClosed(true)} className="btn-ghost">Sige</button>
        </>
      ) : (
        <>
          <p className="flex-1 text-sm text-cream/85">
            <Bell aria-hidden="true" className="icon mr-1.5 text-gold" />Gusto mo bang may abiso sa phone kapag handa na ang script o tapos na ang video? Darating ito kahit sarado ang studio.
          </p>
          <div className="grid shrink-0 grid-cols-[1fr_auto] gap-2">
            <button type="button" onClick={on} disabled={pending} className="btn-gold">{pending ? 'Sandali…' : 'I-on ang abiso sa phone'}</button>
            <button type="button" onClick={later} disabled={pending} className="btn-ghost">Huwag muna</button>
          </div>
        </>
      )}
    </aside>
  );
}
