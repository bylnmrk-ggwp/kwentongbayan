'use server';
// Phone notifications: the phones (browsers) that get them. Each call runs as the signed-in owner, so row-level
// security keeps them to their own (supabase/migrations/20261216100000_push_notifications.sql). The PC sends the
// notifications itself (worker/lib/notify.mjs).
import { createClient } from '@/lib/supabase/server';
import { parseSubscription } from '@/lib/push';
import type { FormState } from '@/app/actions';

const AGAIN = 'Hindi na-save. Subukan ulit.';

// Saves this phone's subscription, once: saving the same one again (the website renews it now and then) changes
// nothing, and new keys for the same address replace the old ones.
export async function savePushSubscription(subscription: unknown): Promise<FormState> {
  const sub = parseSubscription(subscription);
  if (!sub) return { error: 'Hindi kaya ng browser na ito ang abiso.' };
  const supabase = await createClient();
  const { data: saved, error: readError } = await supabase.from('push_subscriptions').select('p256dh,auth')
    .eq('endpoint', sub.endpoint).maybeSingle();
  if (readError) return { error: AGAIN };
  if (saved && saved.p256dh === sub.p256dh && saved.auth === sub.auth) return null;
  if (saved) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  const { error } = await supabase.from('push_subscriptions').insert(sub);
  return error && error.code !== '23505' ? { error: AGAIN } : null;
}

// This phone turned notifications off: the PC stops sending to it.
export async function forgetPushSubscription(endpoint: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', String(endpoint ?? ''));
  return error ? { error: AGAIN } : null;
}

// "Subukan ang abiso": asks the PC to send this phone a test. The PC checks every 20 seconds while it is on.
export async function requestTestPush(endpoint: string): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('push_subscriptions').update({ test_requested_at: new Date().toISOString() })
    .eq('endpoint', String(endpoint ?? '')).select('endpoint');
  if (error) return { error: AGAIN };
  if (!data.length) return { error: 'Hindi naka-save ang phone na ito. I-off at i-on ulit ang abiso.' };
  return null;
}
