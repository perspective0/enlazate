/// <reference lib="webworker" />

// Sondea pedidos y solicitudes del panel del equipo. Corre en un worker para
// que el navegador no lo frene tanto cuando la pestaña está en segundo plano.

type StartMessage = {
  type: "start";
  api: string;
  pageId: number;
  intervalMs?: number;
};

type StopMessage = { type: "stop" };
type PollMessage = { type: "poll" };

let timer: ReturnType<typeof setInterval> | undefined;
let apiBase = "";
let pageId = 0;
let running = false;

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiBase}${path}`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function poll() {
  if (running || !pageId) return;
  running = true;
  const currentPage = pageId;
  try {
    const [tables, orders, requests] = await Promise.all([
      getJson<{ items?: unknown[] }>(`/api/staff/tables?page_id=${currentPage}`),
      getJson<{ items?: unknown[]; counts?: { active?: number } }>(
        `/api/admin/digital-pages/${currentPage}/orders?status=active&date=all`,
      ),
      getJson<{ items?: unknown[]; counts?: { open?: number } }>(
        `/api/admin/digital-pages/${currentPage}/requests?status=open`,
      ),
    ]);
    self.postMessage({
      type: "snapshot",
      pageId: currentPage,
      tables: tables?.items ?? null,
      orders: orders?.items ?? null,
      ordersActive:
        typeof orders?.counts?.active === "number"
          ? orders.counts.active
          : null,
      requests: requests?.items ?? null,
      requestsOpen:
        typeof requests?.counts?.open === "number" ? requests.counts.open : null,
    });
  } finally {
    running = false;
  }
}

self.onmessage = (event: MessageEvent<StartMessage | StopMessage | PollMessage>) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "start") {
    if (timer !== undefined) clearInterval(timer);
    apiBase = data.api || "";
    pageId = data.pageId;
    running = false;
    void poll();
    timer = setInterval(
      () => void poll(),
      Math.max(3000, data.intervalMs ?? 10000),
    );
    return;
  }
  if (data.type === "poll") {
    void poll();
    return;
  }
  if (data.type === "stop") {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    pageId = 0;
  }
};
