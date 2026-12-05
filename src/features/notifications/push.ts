import { pushKey, supabase } from '../../services/supabase';

export function pushAvailable() {
  return Boolean(
    supabase &&
    pushKey &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window,
  );
}
function applicationKey(value: string) {
  const decoded = window.atob(
    (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'),
  );
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}
async function registration() {
  const worker = await navigator.serviceWorker.getRegistration();
  if (!worker?.active) throw new Error('Install or reload the production app to register this device.');
  return worker;
}
export async function enablePush() {
  if (!supabase || !pushAvailable())
    throw new Error('Push is unavailable on this device or Jarvis instance.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notification permission was declined or dismissed.');
  const worker = await registration();
  const subscription =
    (await worker.pushManager.getSubscription()) ??
    (await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationKey(pushKey),
    }));
  const value = subscription.toJSON();
  const { error } = await supabase.rpc('register_jarvis_push', {
    target_endpoint: subscription.endpoint,
    p256dh_key: value.keys?.p256dh,
    auth_key: value.keys?.auth,
  });
  if (error) throw new Error('Jarvis couldn’t register this device for push.');
}
export async function disablePush(skipUnavailable = false) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const worker = await navigator.serviceWorker.getRegistration();
  const subscription = await worker?.pushManager.getSubscription();
  if (!subscription) return;
  if (supabase) {
    const { error } = await supabase.rpc('remove_jarvis_push', {
      target_endpoint: subscription.endpoint,
    });
    if (error && !skipUnavailable) throw new Error('Jarvis couldn’t unregister this device.');
  }
  await subscription.unsubscribe();
}
