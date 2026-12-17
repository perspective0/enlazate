import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Armchair,
  Bell,
  BellRing,
  ClipboardList,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import TableOrders from "./TableOrders";
import StaffRequests from "./StaffRequests";
import StaffTables from "./StaffTables";
import "./staffapp.css";

type Session = {
  authenticated: boolean;
  admin?: { id?: number; name: string; email: string; role?: string };
  csrf?: string;
};

async function request<T>(
  api: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.message || "No se pudo completar la operación");
  return data as T;
}

type PageOption = { id: number; title: string; slug: string; page_type: string };
type StaffTab = "orders" | "requests" | "tables";
type NotifyOrder = {
  id: number;
  order_number: string;
  table_label: string;
  participant_name: string | null;
  item_count: number;
};
type NotifyRequest = {
  id: number;
  type: "assistance" | "bill" | "close";
  table_label: string;
  participant_name: string | null;
  note: string | null;
};
type SnapshotMessage = {
  type: "snapshot";
  pageId: number;
  tables: { session_public_id: string | null }[] | null;
  orders: NotifyOrder[] | null;
  ordersActive: number | null;
  requests: NotifyRequest[] | null;
  requestsOpen: number | null;
};

function readInitialTab(): StaffTab {
  const value = new URLSearchParams(window.location.search).get("tab");
  return value === "requests" || value === "tables" ? value : "orders";
}

function notificationPermission(): NotificationPermission | "unsupported" {
  return "Notification" in window ? Notification.permission : "unsupported";
}

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1)
    bytes[index] = raw.charCodeAt(index);
  return bytes;
}

// Muestra una notificación del sistema. En móvil usa el service worker, que es
// la única forma de mostrarlas en Chrome para Android.
async function showStaffNotification(
  title: string,
  body: string,
  url: string,
  tag: string,
) {
  if (!("Notification" in window) || Notification.permission !== "granted")
    return;
  const options: NotificationOptions = {
    body,
    icon: "/brand-symbol.png",
    badge: "/brand-symbol.png",
    tag,
    data: { url },
    // Notificación del sistema con sonido y vibración, como la de otras apps.
    silent: false,
    vibrate: [300, 100, 300],
    requireInteraction: true,
    lang: "es",
    dir: "auto",
    timestamp: Date.now(),
  };
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.register(
        "/staff-sw.js",
      );
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    /* intenta con la API directa */
  }
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      window.location.assign(url);
      notification.close();
    };
  } catch {
    /* el panel sigue con el sonido y los contadores */
  }
}

export default function StaffApp({ api }: { api: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<StaffTab>(readInitialTab);
  const [pagesState, setPagesState] = useState<{
    assigned: number | null;
    items: PageOption[];
  } | null>(null);
  const [pageId, setPageId] = useState<number | null>(null);
  const [pagesError, setPagesError] = useState("");
  const [pagesAttempt, setPagesAttempt] = useState(0);
  const [alerts, setAlerts] = useState({ orders: 0, requests: 0, tables: 0 });
  const [notifyPermission, setNotifyPermission] = useState<
    NotificationPermission | "unsupported"
  >(notificationPermission);
  const [notifyDismissed, setNotifyDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem("staffNotifyDismissed") === "1";
    } catch {
      return false;
    }
  });
  const [notifyNotice, setNotifyNotice] = useState("");
  const audioRef = useRef<AudioContext | null>(null);

  const setOrdersBadge = useCallback(
    (count: number) =>
      setAlerts((current) =>
        current.orders === count ? current : { ...current, orders: count },
      ),
    [],
  );
  const setRequestsBadge = useCallback(
    (count: number) =>
      setAlerts((current) =>
        current.requests === count
          ? current
          : { ...current, requests: count },
      ),
    [],
  );
  const setTablesBadge = useCallback(
    (count: number) =>
      setAlerts((current) =>
        current.tables === count ? current : { ...current, tables: count },
      ),
    [],
  );

  // El navegador solo deja sonar audio después de un toque o una tecla.
  useEffect(() => {
    if (!session?.authenticated) return;
    const unlock = () => {
      try {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!Ctor) return;
        if (!audioRef.current) audioRef.current = new Ctor();
        if (audioRef.current.state === "suspended")
          void audioRef.current.resume();
      } catch {
        /* el navegador puede bloquear el audio */
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    unlock();
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [session?.authenticated]);

  const playAlert = useCallback(() => {
    try {
      const ctx = audioRef.current;
      if (!ctx) return;
      if (ctx.state === "suspended") void ctx.resume();
      const now = ctx.currentTime;
      [880, 1174.66].forEach((frequency, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + index * 0.16;
        osc.type = "sine";
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.32);
      });
    } catch {
      /* si el audio falla, el contador sigue avisando */
    }
  }, []);

  useEffect(() => {
    request<Session>(api, "/api/auth/me")
      .then(setSession)
      .catch(() => setSession({ authenticated: false }))
      .finally(() => setLoading(false));
  }, [api]);

  useEffect(() => {
    if (!session?.authenticated) {
      setPagesState(null);
      setPagesError("");
      return;
    }
    let active = true;
    setPagesState(null);
    setPagesError("");
    request<{ items: PageOption[]; assigned_page_id: number | null }>(
      api,
      "/api/staff/pages",
    )
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setPagesState({
          assigned: data.assigned_page_id ?? null,
          items,
        });
        setPageId((current) => current ?? items[0]?.id ?? null);
      })
      .catch((reason) => {
        if (!active) return;
        setPagesError(
          reason instanceof Error
            ? reason.message
            : "No se pudo cargar tu restaurante",
        );
      });
    return () => {
      active = false;
    };
  }, [api, session?.authenticated, pagesAttempt]);

  // Mantiene el permiso de notificaciones al día si el equipo lo cambia en
  // los ajustes del navegador.
  useEffect(() => {
    if (!("Notification" in window)) return;
    const sync = () => setNotifyPermission(Notification.permission);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  // Registra el service worker y escucha cuando se toca una notificación.
  useEffect(() => {
    if (session?.authenticated && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/staff-sw.js").catch(() => {});
  }, [session?.authenticated]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; tab?: string } | null;
      if (
        data?.type === "staff-tab" &&
        (data.tab === "orders" ||
          data.tab === "requests" ||
          data.tab === "tables")
      )
        setTab(data.tab);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);

  const dismissNotify = () => {
    try {
      window.sessionStorage.setItem("staffNotifyDismissed", "1");
    } catch {
      /* sin almacenamiento, solo oculta en esta vista */
    }
    setNotifyDismissed(true);
  };

  const enableNotifications = async () => {
    if (!("Notification" in window)) return;
    try {
      const result =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setNotifyPermission(result);
      if (result === "granted") {
        setNotifyDismissed(false);
        setNotifyNotice("Notificaciones del sistema activadas.");
        if ("serviceWorker" in navigator)
          await navigator.serviceWorker
            .register("/staff-sw.js")
            .catch(() => {});
        window.setTimeout(() => setNotifyNotice(""), 6000);
      }
    } catch {
      setNotifyNotice("No se pudieron activar las notificaciones del sistema.");
      window.setTimeout(() => setNotifyNotice(""), 6000);
    }
  };

  // El worker revisa mesas, pedidos y solicitudes cada 10 s. Actualiza los
  // contadores, suena si llega algo nuevo y muestra notificaciones del sistema
  // cuando la pestaña no está a la vista.
  useEffect(() => {
    if (!session?.authenticated || pagesState === null || !pageId) return;
    let active = true;
    const seen = {
      orders: new Set<number>(),
      requests: new Set<number>(),
      ordersReady: false,
      requestsReady: false,
    };
    const worker = new Worker(
      new URL("./staffNotifyWorker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (event: MessageEvent<SnapshotMessage>) => {
      if (!active) return;
      const data = event.data;
      if (!data || data.type !== "snapshot" || data.pageId !== pageId) return;
      setAlerts((current) => {
        const next = { ...current };
        if (data.tables)
          next.tables = data.tables.filter(
            (table) => table.session_public_id,
          ).length;
        if (data.orders)
          next.orders = data.ordersActive ?? data.orders.length;
        if (data.requests)
          next.requests = data.requestsOpen ?? data.requests.length;
        return next.orders === current.orders &&
          next.requests === current.requests &&
          next.tables === current.tables
          ? current
          : next;
      });
      const newOrders: NotifyOrder[] = [];
      const newRequests: NotifyRequest[] = [];
      if (data.orders) {
        if (seen.ordersReady)
          newOrders.push(
            ...data.orders.filter((order) => !seen.orders.has(order.id)),
          );
        seen.orders = new Set(data.orders.map((order) => order.id));
        seen.ordersReady = true;
      }
      if (data.requests) {
        if (seen.requestsReady)
          newRequests.push(
            ...data.requests.filter((item) => !seen.requests.has(item.id)),
          );
        seen.requests = new Set(data.requests.map((item) => item.id));
        seen.requestsReady = true;
      }
      if (newOrders.length === 0 && newRequests.length === 0) return;
      const canNotify =
        "Notification" in window && Notification.permission === "granted";
      // Si el navegador no deja mostrar la notificación del sistema, suena el
      // aviso de la página como respaldo.
      if (!canNotify) {
        playAlert();
        return;
      }
      for (const order of newOrders) {
        void showStaffNotification(
          `Nuevo pedido · ${order.table_label}`,
          `#${order.order_number}${order.participant_name ? ` · ${order.participant_name}` : ""} · ${order.item_count} ${order.item_count === 1 ? "producto" : "productos"}`,
          "/staff?tab=orders",
          `staff-order-${order.id}`,
        );
      }
      for (const item of newRequests) {
        const action =
          item.type === "bill"
            ? "Pide la cuenta"
            : item.type === "close"
              ? "Pide cerrar la mesa"
              : "Pide asistencia";
        void showStaffNotification(
          `Nueva solicitud · ${item.table_label}`,
          `${action}${item.participant_name ? ` · ${item.participant_name}` : ""}${item.note ? ` · “${item.note}”` : ""}`,
          "/staff?tab=requests",
          `staff-request-${item.id}`,
        );
      }
    };
    worker.postMessage({ type: "start", api, pageId, intervalMs: 6000 });
    return () => {
      active = false;
      worker.postMessage({ type: "stop" });
      worker.terminate();
    };
  }, [api, session?.authenticated, pagesState === null, pageId, playAlert]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request<Session>(api, "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setSession(result);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "No se pudo iniciar sesión",
      );
    } finally {
      setBusy(false);
    }
  };

  // Suscribe este dispositivo a las notificaciones push del servidor. Así el
  // aviso llega aunque el navegador duerma la pestaña o el worker.
  useEffect(() => {
    if (
      !session?.authenticated ||
      !pageId ||
      notifyPermission !== "granted"
    )
      return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    let active = true;
    const run = async () => {
      try {
        const key = await request<{ enabled: boolean; publicKey?: string | null }>(
          api,
          "/api/staff/push/key",
        );
        if (!active || !key.enabled || !key.publicKey) return;
        const registration = await navigator.serviceWorker.register(
          "/staff-sw.js",
        );
        await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(key.publicKey),
          });
        }
        if (!active) return;
        const data = subscription.toJSON();
        if (!data.endpoint || !data.keys?.p256dh || !data.keys?.auth) return;
        await request(api, "/api/staff/push/subscribe", {
          method: "POST",
          headers: session.csrf ? { "X-CSRF-Token": session.csrf } : {},
          body: JSON.stringify({
            page_id: pageId,
            subscription: {
              endpoint: data.endpoint,
              keys: { p256dh: data.keys.p256dh, auth: data.keys.auth },
            },
          }),
        });
      } catch {
        /* si el push falla o no está soportado, queda el sondeo normal */
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [
    api,
    pageId,
    notifyPermission,
    session?.authenticated,
    session?.csrf,
  ]);

  const logout = async () => {
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await request(api, "/api/staff/push/unsubscribe", {
            method: "POST",
            headers: session?.csrf
              ? { "X-CSRF-Token": session.csrf }
              : {},
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          }).catch(() => {});
          await subscription.unsubscribe().catch(() => {});
        }
      }
    } catch {
      /* sin suscripción que quitar */
    }
    await request(api, "/api/auth/logout", { method: "POST" }).catch(() => {});
    setSession({ authenticated: false });
  };

  if (loading)
    return (
      <div className="staff-loading">
        <span className="staff-spinner" aria-hidden="true" />
        <span>Cargando el panel del equipo…</span>
      </div>
    );

  if (!session?.authenticated)
    return (
      <div className="staff-login">
        <div className="staff-login-card">
          <img
            className="staff-login-brand"
            src="/brand-lockup.png"
            alt="ENLÁZATE"
          />
          <p className="eyebrow">ACCESO DEL EQUIPO</p>
          <h1>Pedidos de mesa</h1>
          <p className="muted">
            Entra con el correo y la contraseña que te dio el desarrollador.
          </p>
          {error && (
            <div className="alert staff-alert" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={login}>
            <label>
              Correo electrónico
              <input
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="equipo@minegocio.com"
              />
            </label>
            <label>
              Contraseña
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </label>
            <button className="button full" disabled={busy}>
              {busy ? "Entrando…" : "Entrar a pedidos"}
            </button>
          </form>
          <a className="staff-owner-link" href="/admin">
            Soy el desarrollador
          </a>
        </div>
      </div>
    );

  const isStaff = session.admin?.role === "staff";

  if (pagesError && pagesState === null)
    return (
      <div className="staff-login">
        <div className="staff-login-card">
          <p className="eyebrow">ACCESO DEL EQUIPO</p>
          <h1>
            {isStaff
              ? "No se pudo cargar tu restaurante"
              : "No se pudo cargar la lista de restaurantes"}
          </h1>
          <p className="muted">
            {isStaff
              ? "No pudimos consultar tu restaurante. Revisa la conexión y reintenta."
              : "No pudimos consultar los restaurantes. Revisa la conexión y reintenta."}
          </p>
          <div className="alert staff-alert" role="alert">
            {pagesError}
          </div>
          <button
            type="button"
            className="button full"
            onClick={() => setPagesAttempt((current) => current + 1)}
          >
            <RefreshCw size={15} /> Reintentar
          </button>
          <button
            type="button"
            className="staff-owner-link staff-logout-link"
            onClick={logout}
          >
            Salir
          </button>
        </div>
      </div>
    );

  if (pagesState === null)
    return (
      <div className="staff-loading">
        <span className="staff-spinner" aria-hidden="true" />
        <span>
          {isStaff ? "Cargando tu restaurante…" : "Cargando restaurantes…"}
        </span>
      </div>
    );

  if (isStaff && pagesState && pagesState.items.length === 0)
    return (
      <div className="staff-login">
        <div className="staff-login-card">
          <p className="eyebrow">ACCESO DEL EQUIPO</p>
          <h1>Falta tu restaurante</h1>
          <p className="muted">
            {pagesState.assigned === null
              ? "Tu acceso todavía no tiene un restaurante asignado. Pide al desarrollador que te asigne uno para ver pedidos, solicitudes y mesas."
              : "El restaurante asignado a tu acceso no tiene un menú disponible. Pide al desarrollador que lo revise."}
          </p>
          <button type="button" className="button full" onClick={logout}>
            <LogOut size={15} /> Salir
          </button>
          <a className="staff-owner-link" href="/admin">
            Soy el desarrollador
          </a>
        </div>
      </div>
    );

  return (
    <div className="staff-app">
      <div className="staff-chrome">
        <header className="staff-topbar">
          <a className="staff-brand" href="/staff" aria-label="ENLÁZATE, panel del equipo">
            <img src="/brand-lockup.png" alt="ENLÁZATE" />
            <small>EQUIPO</small>
          </a>
          <div className="staff-user">
            <span title={session.admin?.name}>
              <ShieldCheck size={13} /> {session.admin?.name}
            </span>
            <button type="button" onClick={logout}>
              <LogOut size={14} /> Salir
            </button>
          </div>
        </header>
        <nav className="staff-tabs" aria-label="Secciones del equipo">
          <button
            type="button"
            className={tab === "orders" ? "active" : ""}
            aria-current={tab === "orders" ? "page" : undefined}
            onClick={() => setTab("orders")}
          >
            <ClipboardList size={16} /> Pedidos
            {alerts.orders > 0 && (
              <span
                className="staff-tab-count"
                aria-label={`${alerts.orders} pedidos activos`}
              >
                {alerts.orders}
              </span>
            )}
          </button>
          <button
            type="button"
            className={tab === "requests" ? "active" : ""}
            aria-current={tab === "requests" ? "page" : undefined}
            onClick={() => setTab("requests")}
          >
            <Bell size={16} /> Solicitudes
            {alerts.requests > 0 && (
              <span
                className="staff-tab-count"
                aria-label={`${alerts.requests} solicitudes abiertas`}
              >
                {alerts.requests}
              </span>
            )}
          </button>
          <button
            type="button"
            className={tab === "tables" ? "active" : ""}
            aria-current={tab === "tables" ? "page" : undefined}
            onClick={() => setTab("tables")}
          >
            <Armchair size={16} /> Mesas
            {alerts.tables > 0 && (
              <span
                className="staff-tab-count"
                aria-label={`${alerts.tables} mesas abiertas`}
              >
                {alerts.tables}
              </span>
            )}
          </button>
        </nav>
      </div>
      {notifyNotice && (
        <div className="staff-notify-bar active" role="status">
          <BellRing size={15} />
          <span>{notifyNotice}</span>
        </div>
      )}
      {!notifyNotice &&
        notifyPermission === "default" &&
        !notifyDismissed && (
          <div
            className="staff-notify-bar"
            role="region"
            aria-label="Notificaciones del sistema"
          >
            <BellRing size={15} />
            <div className="staff-notify-copy">
              <strong>Notificaciones del sistema</strong>
              <span>
                Recibe pedidos y solicitudes con sonido, aunque la pestaña esté
                en segundo plano o cerrada.
              </span>
            </div>
            <button
              type="button"
              className="button staff-notify-enable"
              onClick={() => void enableNotifications()}
            >
              Activar notificaciones
            </button>
            <button
              type="button"
              className="staff-notify-close"
              onClick={dismissNotify}
              aria-label="Ahora no"
              title="Ahora no"
            >
              <X size={15} />
            </button>
          </div>
        )}
      {!notifyNotice &&
        notifyPermission === "denied" &&
        !notifyDismissed && (
          <div className="staff-notify-bar blocked" role="status">
            <BellRing size={15} />
            <span>
              Las notificaciones están bloqueadas. Permítelas en los ajustes
              del sitio para recibirlas.
            </span>
            <button
              type="button"
              className="staff-notify-close"
              onClick={dismissNotify}
              aria-label="Cerrar aviso"
              title="Cerrar aviso"
            >
              <X size={15} />
            </button>
          </div>
        )}
      <p className="staff-install-note">
        Instala la app desde esta página: abre <strong>/staff</strong> en el móvil y elige «Añadir a pantalla de inicio». Así puedes entrar al panel desde el inicio y recibir los avisos del sistema.
      </p>
      <main className="staff-main">
        {tab === "orders" && (
          <TableOrders
            api={api}
            csrf={session.csrf}
            pages={pagesState?.items || []}
            pageId={pageId}
            onPageChange={setPageId}
            canSwitch={!isStaff}
            onBadge={setOrdersBadge}
          />
        )}
        {tab === "requests" && (
          <StaffRequests
            api={api}
            csrf={session.csrf}
            pages={pagesState?.items || []}
            pageId={pageId}
            onPageChange={setPageId}
            canSwitch={!isStaff}
            onBadge={setRequestsBadge}
          />
        )}
        {tab === "tables" && (
          <StaffTables
            api={api}
            csrf={session.csrf}
            pages={pagesState?.items || []}
            pageId={pageId}
            onPageChange={setPageId}
            canSwitch={!isStaff}
            onBadge={setTablesBadge}
          />
        )}
      </main>
    </div>
  );
}
