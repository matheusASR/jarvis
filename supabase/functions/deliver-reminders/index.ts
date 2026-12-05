import { createClient } from 'npm:@supabase/supabase-js@2.89.0';
import webpush from 'npm:web-push@3.6.7';
import { timingSafeEqual } from 'node:crypto';

const config = {
  token: Deno.env.get('JARVIS_SCHEDULER_TOKEN'),
  project: Deno.env.get('SUPABASE_URL'),
  key: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  publicKey: Deno.env.get('VAPID_PUBLIC_KEY'),
  privateKey: Deno.env.get('VAPID_PRIVATE_KEY'),
  contact: Deno.env.get('VAPID_SUBJECT'),
};
type Delivery = { delivery_id: string; endpoint: string; p256dh: string; auth_secret: string };
function authorized(request: Request) {
  const candidate = request.headers.get('x-jarvis-scheduler') ?? '';
  const expected = config.token ?? '';
  const encoder = new TextEncoder();
  const left = encoder.encode(candidate);
  const right = encoder.encode(expected);
  return right.length >= 32 && left.length === right.length && timingSafeEqual(left, right);
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!authorized(request)) return new Response(null, { status: 401 });
  if (!(config.project && config.key && config.publicKey && config.privateKey && config.contact))
    return new Response(null, { status: 503 });
  const client = createClient(config.project, config.key, { auth: { persistSession: false } });
  webpush.setVapidDetails(config.contact, config.publicKey, config.privateKey);
  const { data, error } = await client.rpc('claim_jarvis_push', { batch_size: 50 });
  if (error || !Array.isArray(data)) return new Response(null, { status: 500 });
  await Promise.all(
    (data as Delivery[]).map(async (item) => {
      let outcome = 'sent';
      try {
        await webpush.sendNotification(
          { endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth_secret } },
          JSON.stringify({ tag: item.delivery_id }),
          { TTL: 300, topic: item.delivery_id.replaceAll('-', ''), timeout: 7500 },
        );
      } catch (reason) {
        const status = (reason as { statusCode?: number })?.statusCode;
        if (!status || status === 429 || status >= 500) return;
        outcome = status === 404 || status === 410 ? 'expired' : 'failed';
      }
      await client.rpc('finish_jarvis_push', { delivery_id: item.delivery_id, result: outcome });
    }),
  );
  return Response.json({ processed: data.length });
});
