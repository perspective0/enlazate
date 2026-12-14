// Envía un clic de solución sin bloquear la navegación.
export const trackClick = (api: string, slug: string | undefined, source: "home" | "catalogo") => {
  if (!slug) return;
  const url = `${api}/api/products/${encodeURIComponent(slug)}/click`;
  const payload = JSON.stringify({ source });
  if (navigator.sendBeacon) {
    navigator.sendBeacon(url, new Blob([payload], { type: "application/json" }));
    return;
  }
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
};
