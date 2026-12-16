// Abre o enfoca el panel del equipo cuando se toca una notificación.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Avisos enviados por el servidor aunque la pestaña esté cerrada o dormida.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "ENLÁZATE";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "",
    icon: "/brand-symbol.png",
    badge: "/brand-symbol.png",
    tag: typeof payload.tag === "string" && payload.tag ? payload.tag : "staff-notify",
    data: {
      url:
        typeof payload.url === "string" && payload.url.startsWith("/staff")
          ? payload.url
          : "/staff?tab=orders",
    },
  };
  event.waitUntil(
    (async () => {
      // Si el panel está abierto y a la vista, ya suena y actualiza sus
      // contadores; no hace falta una notificación del sistema.
      const list = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const visible = list.some(
        (client) => client.visibilityState === "visible" && client.focused,
      );
      if (visible) return;
      await self.registration.showNotification(title, options);
    })(),
  );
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
