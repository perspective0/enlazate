import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Box,
  LayoutDashboard,
  LogOut,
  Package,
  ScanLine,
  Settings,
  ShoppingBag,
  Users,
  Factory,
} from "lucide-react";
export default function AdminHome({
  api,
  session,
  onLogout,
}: {
  api: string;
  session: any;
  onLogout: () => void;
}) {
  const [stats, setStats] = useState<any>({});
  useEffect(() => {
    fetch(`${api}/api/admin/dashboard`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setStats(d.stats || {}));
  }, [api]);
  const links = [
    ["Resumen", "/admin", LayoutDashboard],
    ["Pedidos", "/admin/orders", ShoppingBag],
    ["Productos", "/admin/products", Package],
    ["Clientes", "/admin/customers", Users],
    ["Códigos QR", "/admin/qr", ScanLine],
    ["Producción", "/admin/production", Factory],
    ["Analítica", "/admin/analytics", BarChart3],
    ["Páginas digitales", "/admin/digital-pages", Box],
    ["Configuración", "/admin/settings", Settings],
  ] as const;
  return (
    <div className="admin-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </div>
        <small>ADMINISTRACIÓN</small>
        <nav>
          {links.map(([label, href, Icon]) => (
            <a
              className={location.pathname === href ? "active" : ""}
              href={href}
              key={label}
            >
              <Icon size={17} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <button className="logout" onClick={onLogout}>
          <LogOut size={17} /> Cerrar sesión
        </button>
      </aside>
      <div className="admin-main">
        <header className="admin-header">
          <span>ENLÁZATE / Resumen</span>
          <div className="admin-profile">
            <div className="avatar">{session.admin?.name?.[0] || "A"}</div>
            {session.admin?.name}
          </div>
        </header>
        <main className="dashboard">
          <div className="page-title">
            <div>
              <p className="eyebrow">CENTRO DE OPERACIONES</p>
              <h1>Resumen de tu negocio.</h1>
              <p className="muted">
                Accede a todos los módulos desde la navegación.
              </p>
            </div>
            <a href="/admin/orders" className="button">
              Ver pedidos <ShoppingBag size={16} />
            </a>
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
          <div className="panel quick module-links">
            <div className="panel-head">
              <div>
                <p className="eyebrow">MÓDULOS</p>
                <h2>Accesos directos</h2>
              </div>
            </div>
            <div className="quick-grid">
              {links.slice(1).map(([label, href, Icon]) => (
                <a href={href} key={label}>
                  <Icon size={18} />
                  <span>{label}</span>
                  <span>→</span>
                </a>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
