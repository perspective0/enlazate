// Abre o enfoca el panel del equipo cuando se toca una notificación.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetPath =
    typeof data.url === "string" && data.url.startsWith("/staff")
      ? data.url
      : "/staff?tab=orders";
  const tab = new URL(targetPath, self.location.origin).searchParams.get("tab");
  const tabName = tab === "requests" || tab === "tables" ? tab : "orders";
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of list) {
        try {
          const url = new URL(client.url);
          if (url.pathname.startsWith("/staff")) {
            await client.focus();
            client.postMessage({ type: "staff-tab", tab: tabName });
            return;
          }
        } catch {
          /* ignora clientes con URL inválida */
        }
      }
      await self.clients.openWindow(targetUrl);
    })(),
  );
});
