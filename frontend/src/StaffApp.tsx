import { FormEvent, useEffect, useState } from "react";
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
    return <div className="staff-loading">Cargando el panel del equipo…</div>;

  if (!session?.authenticated)
    return (
      <div className="staff-login">
        <div className="staff-login-card">
          <p className="eyebrow">ACCESO DEL EQUIPO</p>
          <h1>Pedidos de mesa</h1>
          <p className="muted">
            Entra con el correo y la contraseña que te dio el desarrollador.
          </p>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={login}>
            <label>
              Correo electrónico
              <input
                type="email"
                required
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
          <div className="alert" role="alert">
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
        {isStaff ? "Cargando tu restaurante…" : "Cargando restaurantes…"}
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
      <header className="staff-topbar">
        <a className="staff-brand" href="/staff">
          <strong>ENLÁZATE</strong>
          <small>EQUIPO</small>
        </a>
        <div className="staff-user">
          <span>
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
          <ClipboardList size={15} /> Pedidos
        </button>
        <button
          type="button"
          className={tab === "requests" ? "active" : ""}
          aria-current={tab === "requests" ? "page" : undefined}
          onClick={() => setTab("requests")}
        >
          <Bell size={15} /> Solicitudes
        </button>
        <button
          type="button"
          className={tab === "tables" ? "active" : ""}
          aria-current={tab === "tables" ? "page" : undefined}
          onClick={() => setTab("tables")}
        >
          <Armchair size={15} /> Mesas
        </button>
      </nav>
      <main className="staff-main">
        {tab === "orders" && (
          <TableOrders
            api={api}
            csrf={session.csrf}
            pages={pagesState?.items || []}
            pageId={pageId}
            onPageChange={setPageId}
            canSwitch={!isStaff}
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
          />
        )}
      </main>
    </div>
  );
}
