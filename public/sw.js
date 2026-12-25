/* DECHIPHER OS service worker: shows push notifications and opens the right page when one is tapped.
   It deliberately caches nothing, so staff always see live data. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "DECHIPHER OS", body: event.data && event.data.text() }; }
  const title = d.title || "DECHIPHER OS";
  const call = d.type === "call";
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: d.tag || d.id || undefined,
    renotify: !!d.tag,
    requireInteraction: call,
    vibrate: call ? [400, 200, 400, 200, 400, 200, 400] : [120, 60, 120],
    data: { link: d.link || "/notifications" },
    actions: call ? [{ action: "open", title: "Answer" }, { action: "dismiss", title: "Ignore" }] : [],
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") return;
  const url = new URL(event.notification.data?.link || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) { await c.focus(); return c.navigate(url).catch(() => self.clients.openWindow(url)); }
    }
    return self.clients.openWindow(url);
  })());
});
