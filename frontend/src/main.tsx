import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Box,
  Command,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ScanLine,
  Settings,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import "./styles.css";
import QrManager from "./QrManager";
import Store from "./Store";
import DigitalPage from "./DigitalPage";
import NotFound from "./NotFound";
import TableMenu from "./TableMenu";
import Production from "./Production";
import Analytics from "./Analytics";
import { Analytics as VercelAnalytics } from "@vercel/analytics/react";
import Marketing from "./Marketing";
import AdminModules from "./AdminModules";
import AdminHome from "./AdminHome";
import AdminLayout from "./AdminLayout";
import StaffApp from "./StaffApp";
import "./brand-theme.css";
const api = import.meta.env.VITE_API_URL || "";
type Session = {
  authenticated: boolean;
  admin?: { id?: number; name: string; email: string; role?: string };
  csrf?: string;
};
async function request(path: string, options: RequestInit = {}) {
  const r = await fetch(`${api}${path}`, {
    ...options, // <-- ¡Importante! Las opciones van primero
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new Error(data.message || "No se pudo completar la solicitud");
  return data;
}
function Public() {
  return (
    <div className="public">
      <header className="public-nav">
        <div className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </div>
        <a href="#productos">Productos</a>
        <a href="#como-funciona">Cómo funciona</a>
        <a className="button small" href="mailto:hola@enlazate.com.do">
          Hablar con nosotros <ArrowRight size={15} />
        </a>
      </header>
      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">SOLUCIONES DIGITALES PARA NEGOCIOS</p>
            <h1>
              Conecta tu negocio con una sola <em>escaneada.</em>
            </h1>
            <p className="lead">
              Productos físicos con QR dinámicos y NFC para que tus clientes
              encuentren tu menú, tus reseñas y tus canales de contacto en
              segundos.
            </p>
            <div className="hero-actions">
              <a className="button" href="#productos">
                Ver soluciones <ArrowRight size={16} />
              </a>
              <a className="text-link" href="#como-funciona">
                Descubre cómo funciona
              </a>
            </div>
          </div>
          <div className="hero-card">
            <div className="qr-art">
              <div className="qr-grid">
                {Array.from({ length: 49 }, (_, i) => (
                  <i
                    key={i}
                    className={
                      i % 3 === 0 ||
                      [
                        0, 1, 2, 7, 14, 21, 28, 35, 42, 43, 44, 6, 13, 20, 27,
                        34, 41, 48,
                      ].includes(i)
                        ? "on"
                        : ""
                    }
                  />
                ))}
              </div>
            </div>
            <div className="hero-card-footer">
              <span>
                <ScanLine size={16} /> QR dinámico
              </span>
              <strong>Actualizable</strong>
            </div>
          </div>
        </section>
        <section id="como-funciona" className="strip">
          <div>
            <span className="number">01</span>
            <h3>Elige tu producto</h3>
            <p>Una solución diseñada para tu negocio.</p>
          </div>
          <div>
            <span className="number">02</span>
            <h3>Nosotros lo configuramos</h3>
            <p>Tu QR queda listo para imprimir y usar.</p>
          </div>
          <div>
            <span className="number">03</span>
            <h3>Actualiza cuando quieras</h3>
            <p>Cambia el destino sin reimprimir.</p>
          </div>
        </section>
        <section id="productos" className="products">
          <div className="section-heading">
            <div>
              <p className="eyebrow">SOLUCIONES ENLAZATE</p>
              <h2>Todo lo que tu negocio necesita para estar más conectado.</h2>
            </div>
            <a className="text-link" href="mailto:hola@enlazate.com.do">
              Solicitar catálogo <ArrowRight size={15} />
            </a>
          </div>
          <div className="product-grid">
            {[
              ["Menú digital", "Tu menú siempre actualizado.", "01"],
              [
                "Opiniones",
                "Facilita que te encuentren y te recomienden.",
                "02",
              ],
              ["Contacto + NFC", "Comparte tus datos con un toque.", "03"],
            ].map(([t, d, n]) => (
              <article className="product-card" key={n}>
                <span className="product-number">{n}</span>
                <h3>{t}</h3>
                <p>{d}</p>
                <ArrowRight className="product-arrow" size={20} />
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </div>
        <span>Tu negocio, más conectado.</span>
        <span>© 2026 ENLÁZATE</span>
      </footer>
    </div>
  );
}
const nav = [
  ["Resumen", LayoutDashboard],
  ["Pedidos", ShoppingBag],
  ["Productos", Package],
  ["Clientes", Users],
  ["Códigos QR", ScanLine],
  ["Configuración", Settings],
] as const;
function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const s = await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onLogin(s);
      // El personal no usa el panel del propietario.
      if (s.admin?.role === "staff") location.href = "/staff";
    } catch (x) {
      setError(x instanceof Error ? x.message : "Error de acceso");
    }
  };
  return (
    <div className="login-page">
      <div className="login-aside">
        <div className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </div>
        <div>
          <p className="eyebrow">CENTRO DE OPERACIONES</p>
          <h1>
            Tu negocio,
            <br />
            <em>más conectado.</em>
          </h1>
          <p>
            Administra productos, pedidos y códigos QR dinámicos desde un solo
            lugar.
          </p>
        </div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <p className="eyebrow">ACCESO ADMINISTRATIVO</p>
        <h2>Bienvenido de nuevo</h2>
        <p className="muted">Ingresa tus credenciales para continuar.</p>
        {error && <div className="alert">{error}</div>}
        <label>
          Correo electrónico
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@enlazate.com.do"
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
          />
        </label>
        <button className="button full">
          Iniciar sesión <ArrowRight size={16} />
        </button>
        <a className="back-link" href="/">
          ← Volver al sitio público
        </a>
      </form>
    </div>
  );
}
function Admin({
  session,
  onLogout,
}: {
  session: Session;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState({
    active_qr: "—",
    scans: "—",
    customers: "—",
    products: "—",
  });
  useEffect(() => {
    request("/api/admin/dashboard")
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, []);
  return (
    <div className="admin-shell">
      <aside className={open ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </div>
        <small>ADMINISTRACIÓN</small>
        <nav>
          {nav.map(([label, Icon], i) => (
            <a
              className={i === 0 ? "active" : ""}
              href="#"
              key={label}
              onClick={(e) => e.preventDefault()}
            >
              <Icon size={18} />
              <span>{label}</span>
              {i === 1 && <b>3</b>}
            </a>
          ))}
        </nav>
        <button className="logout" onClick={onLogout}>
          <LogOut size={17} /> Cerrar sesión
        </button>
      </aside>
      <div className="admin-main">
        <header className="admin-header">
          <button className="menu-btn" onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
          <div>
            <span className="breadcrumb">ENLAZATE / </span>Resumen
          </div>
          <div className="admin-profile">
            <div className="avatar">{session.admin?.name?.[0] || "A"}</div>
            <span>{session.admin?.name || "Administrador"}</span>
            <Command size={16} />
          </div>
        </header>
        <main className="dashboard">
          <div className="page-title">
            <div>
              <p className="eyebrow">MARTES, 10 NOVIEMBRE 2026</p>
              <h1>
                Buenos días,{" "}
                {session.admin?.name?.split(" ")[0] || "Administrador"}.
              </h1>
              <p className="muted">Aquí tienes el resumen de tu operación.</p>
            </div>
            <button className="button">
              Crear código QR <ArrowRight size={16} />
            </button>
          </div>
          <div className="stats">
            {(
              [
                ["Códigos QR activos", stats.active_qr, ScanLine],
                ["Escaneos totales", stats.scans, Activity],
                ["Clientes", stats.customers, Users],
                ["Productos activos", stats.products, Box],
              ] as const
            ).map(
              (
                [label, value, Icon], // <-- Agrega "as const" aquí
              ) => (
                <div className="stat" key={String(label)}>
                  <div className="stat-top">
                    <span>{label}</span>
                    <span className="stat-icon">
                      <Icon size={17} />
                    </span>
                  </div>
                  <strong>{value}</strong>
                  <small>Datos reales de la base de datos</small>
                </div>
              ),
            )}
          </div>
          <div className="dashboard-grid">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">OPERACIÓN</p>
                  <h2>Actividad reciente</h2>
                </div>
                <a href="#">
                  Ver todo <ArrowRight size={14} />
                </a>
              </div>
              <div className="empty">
                <div className="empty-icon">
                  <Activity size={22} />
                </div>
                <h3>Aún no hay actividad</h3>
                <p>Cuando registres pedidos o escaneos, aparecerán aquí.</p>
              </div>
            </section>
            <section className="panel quick">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">ACCIONES</p>
                  <h2>Accesos rápidos</h2>
                </div>
              </div>
              {[
                ["Crear producto", Package],
                ["Registrar cliente", Users],
                ["Configurar un QR", ScanLine],
              ].map(([label, Icon]) => (
                <a href="#" key={String(label)}>
                  <Icon size={18} />
                  <span>{String(label)}</span>
                  <ArrowRight size={16} />
                </a>
              ))}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
function BootScreen() {
  return (
    <div className="boot" role="status" aria-live="polite">
      <div className="boot-logo" aria-hidden="true">
        <span className="boot-logo-glow" />
      </div>
      <p className="boot-brand">ENLÁZATE</p>
      <p className="boot-tag">Tu negocio, más conectado.</p>
      <div className="boot-bar" aria-hidden="true"><span /></div>
      <span className="boot-sr">Cargando…</span>
    </div>
  );
}
function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    request("/api/auth/me")
      .then(setSession)
      .catch(() => setSession({ authenticated: false }))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <BootScreen />;
  if (location.pathname === "/catalogo") return <Store api={api} />;
  const tableRoute = location.pathname.match(
    /^\/r\/([a-z0-9-]+)\/mesa\/([A-Za-z0-9]{10})\/?$/,
  );
  if (tableRoute)
    return (
      <TableMenu
        api={api}
        slug={tableRoute[1]}
        code={tableRoute[2].toUpperCase()}
      />
    );
  if (location.pathname.startsWith("/p/"))
    return <DigitalPage api={api} slug={location.pathname.slice(3)} />;
  if (location.pathname.startsWith("/staff"))
    return <StaffApp api={api} />;
  if (location.pathname.startsWith("/admin"))
    return session?.authenticated && session.admin?.role === "owner" ? (
      <AdminLayout
        api={api}
        session={session}
        onLogout={async () => {
          await request("/api/auth/logout", { method: "POST" });
          setSession({ authenticated: false });
        }}
      />
    ) : session?.authenticated ? (
      <div className="login-page">
        <div className="login-card">
          <p className="eyebrow">ACCESO DEL DESARROLLADOR</p>
          <h2>Este panel es del desarrollador</h2>
          <p className="muted">
            Tu acceso es del equipo. Atiende los pedidos en el panel del
            equipo.
          </p>
          <a className="button full" href="/staff">
            Ir a Pedidos
          </a>
          <button
            type="button"
            className="button secondary full"
            onClick={async () => {
              await request("/api/auth/logout", { method: "POST" });
              setSession({ authenticated: false });
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    ) : (
      <Login onLogin={setSession} />
    );
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/index.html") return <Marketing api={api} />;
  return <NotFound />;
}
// Registra el service worker en todo el sitio para que la app se pueda
// instalar como PWA y abra sin conexión básica.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/staff-sw.js").catch(() => {});
  });
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <VercelAnalytics />
    </BrowserRouter>
  </React.StrictMode>,
);
