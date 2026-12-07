self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = typeof payload.title === 'string' ? payload.title : 'Luma';
  const options = {
    body: typeof payload.body === 'string' ? payload.body : 'Tienes un momento para ti.',
    icon: '/icons/luma.svg',
    badge: '/icons/luma.svg',
    tag: 'luma-daily-reminder',
    renotify: false,
    data: { url: typeof payload.url === 'string' ? payload.url : '/' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      if ('focus' in client) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});

self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    let subscription = event.newSubscription;

    if (!subscription) {
      const keyResponse = await fetch('/api/notifications/public-key', {
        credentials: 'include',
        cache: 'no-store'
      });
      if (!keyResponse.ok) {
        throw new Error(`Unable to refresh push key: ${keyResponse.status}`);
      }

      const { publicKey } = await keyResponse.json();
      const base64 = publicKey.replace(/-/g, '+').replace(/_/g, '/')
        + '='.repeat((4 - publicKey.length % 4) % 4);
      const applicationServerKey = Uint8Array.from(atob(base64), character => character.charCodeAt(0));

      subscription = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey
      });
    }

    const response = await fetch('/api/notifications/subscriptions', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subscription)
    });
    if (!response.ok) {
      throw new Error(`Unable to save renewed push subscription: ${response.status}`);
    }
  })().catch(error => {
    console.error('[Luma] Push subscription renewal failed', error);
  }));
});
