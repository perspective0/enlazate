// Service worker de ENLÁZATE: avisos push del equipo y caché básica PWA.
const CACHE_NAME = "enlazate-shell-v4";
const PRECACHE = [
  "/",
  "/brand-symbol.png",
  "/brand-lockup.png",
  "/favicon.ico",
  "/favicon-32.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Caché: navegación con red primero (respaldo en caché sin conexión) y
// recursos estáticos con caché primero. La API y los archivos subidos nunca
// se guardan.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/uploads/") ||
    url.pathname === "/staff-sw.js"
  )
    return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put("/", response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(request, { ignoreSearch: true });
          if (cached) return cached;
          const shell = await cache.match("/");
          if (shell) return shell;
          return new Response(
            "<!doctype html><meta charset=\"utf-8\"><title>Sin conexión</title><p>Sin conexión. Vuelve a intentarlo.</p>",
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }
      })(),
    );
    return;
  }

  const isStatic =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/muestras/") ||
    /\.(?:png|jpg|jpeg|webp|svg|ico|css|js|woff2?)$/i.test(url.pathname);
  if (!isStatic) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
        return response;
      } catch {
        return cached || Response.error();
      }
    })(),
  );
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
  const lang = payload.lang === "en" ? "en" : "es";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "",
    icon: "/brand-symbol.png",
    badge: "/brand-symbol.png",
    tag: typeof payload.tag === "string" && payload.tag ? payload.tag : "staff-notify",
    data: {
      url:
        typeof payload.url === "string" && payload.url.startsWith("/")
          ? payload.url
          : "/staff?tab=orders",
    },
    // Notificación nativa del sistema: suena, vibra y permanece visible
    // hasta que el equipo la toque. Se muestra siempre, aunque el panel esté
    // abierto, para que el aviso no se pierda.
    silent: false,
    vibrate: [300, 100, 300],
    requireInteraction: true,
    renotify: true,
    lang,
    dir: "auto",
    timestamp: Date.now(),
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const isStaff =
    typeof data.url === "string" && data.url.startsWith("/staff");
  const targetPath =
    typeof data.url === "string" && data.url.startsWith("/")
      ? data.url
      : "/staff?tab=orders";
  const targetUrl = new URL(targetPath, self.location.origin).href;
  const tab = new URL(targetPath, self.location.origin).searchParams.get("tab");
  const tabName = tab === "requests" || tab === "tables" ? tab : "orders";

  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const target = new URL(targetUrl);
      for (const client of list) {
        try {
          const url = new URL(client.url);
          if (isStaff && url.pathname.startsWith("/staff")) {
            await client.focus();
            client.postMessage({ type: "staff-tab", tab: tabName });
            return;
          }
          if (!isStaff && url.pathname === target.pathname) {
            await client.focus();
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
