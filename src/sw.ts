/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
self.addEventListener('push', (event) => {
  let tag = 'jarvis-reminder';
  try {
    const payload = event.data?.json();
    if (typeof payload?.tag === 'string') tag = payload.tag;
  } catch {
    /* A generic reminder is still safe to show. */
  }
  event.waitUntil(
    self.registration.showNotification('Jarvis reminder', {
      body: 'Open Jarvis to review your reminders.',
      icon: '/icons/icon-192.png',
      tag,
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = clients.find((client) => client.url.startsWith(self.location.origin + '/'));
      if (existing) {
        await existing.navigate('/settings#reminders');
        await existing.focus();
      } else await self.clients.openWindow('/settings#reminders');
    })(),
  );
});
