import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Armchair,
  Bell,
  ClipboardList,
  LogOut,
  RefreshCw,
  ShieldCheck,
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

export default function StaffApp({ api }: { api: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"orders" | "requests" | "tables">("orders");
  const [pagesState, setPagesState] = useState<{
    assigned: number | null;
    items: PageOption[];
  } | null>(null);
  const [pageId, setPageId] = useState<number | null>(null);
  const [pagesError, setPagesError] = useState("");
  const [pagesAttempt, setPagesAttempt] = useState(0);
  const [alerts, setAlerts] = useState({ orders: 0, requests: 0, tables: 0 });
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

  // Revisa mesas cada 10 s: actualiza los contadores y suena si llega algo nuevo.
  useEffect(() => {
    if (!session?.authenticated || pagesState === null || !pageId) return;
    let active = true;
    let lastPending: number | null = null;
    const refresh = async () => {
      try {
        const data = await request<{
          items: {
            session_public_id: string | null;
            open_orders: number;
            open_requests: number;
          }[];
        }>(api, `/api/staff/tables?page_id=${pageId}`);
        if (!active) return;
        const items = data.items || [];
        const orders = items.reduce(
          (total, table) => total + (table.open_orders || 0),
          0,
        );
        const requests = items.reduce(
          (total, table) => total + (table.open_requests || 0),
          0,
        );
        const tables = items.filter((table) => table.session_public_id).length;
        setAlerts({ orders, requests, tables });
        const pending = orders + requests;
        if (lastPending !== null && pending > lastPending) playAlert();
        lastPending = pending;
      } catch {
        /* sin conexión: se conserva lo último que se mostró */
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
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

  const logout = async () => {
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
