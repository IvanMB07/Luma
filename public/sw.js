/* Luma service worker: handles visible Web Push notifications. */
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = typeof payload.title === "string" ? payload.title : "Un momento para ti";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "Si te apetece, dedica unos minutos a tu día en Luma.",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    tag: typeof payload.tag === "string" ? payload.tag : "luma-daily-reminder",
    renotify: false,
    data: { url: typeof payload.url === "string" ? payload.url : "/" }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});