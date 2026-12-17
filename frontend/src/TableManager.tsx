import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Armchair,
  Check,
  Copy,
  Download,
  LogOut,
  Nfc,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import "./tablemanager.css";

type TableRow = {
  id: number;
  public_id: string;
  label: string;
  zone: string | null;
  seats: number | null;
  sort_order: number;
  is_active: number;
  link: string;
  qr_value: string;
  session_public_id?: string | null;
  session_started_at?: string | null;
  participant_count?: number | string | null;
};

async function request<T = any>(
  api: string,
  path: string,
  init: RequestInit = {},
  csrf?: string,
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.message || "No se pudo completar la operación");
  return data as T;
}

type PosterWifi = {
  wifi_enabled?: boolean | number | string;
  wifi_network?: string;
  wifi_password?: string;
};

function posterWifiOn(wifi?: PosterWifi) {
  if (!wifi) return false;
  const enabled =
    wifi.wifi_enabled === true ||
    wifi.wifi_enabled === 1 ||
    wifi.wifi_enabled === "1";
  return enabled && Boolean((wifi.wifi_network || "").trim());
}

function wifiQrValue(network: string, password: string) {
  const escape = (value: string) =>
    value
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/:/g, "\\:")
      .replace(/"/g, '\\"');
  const security = password ? "WPA" : "nopass";
  return `WIFI:T:${security};S:${escape(network)};P:${escape(password)};;`;
}

export default function TableManager({
  api,
  csrf,
  pageId,
  businessName,
  wifi,
}: {
  api: string;
  csrf?: string;
  pageId: number;
  businessName?: string;
  wifi?: PosterWifi;
}) {
  const [items, setItems] = useState<TableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [copied, setCopied] = useState("");
  const [poster, setPoster] = useState<TableRow | null>(null);
  const path = `/api/admin/digital-pages/${pageId}/tables`;
  const wifiReady = posterWifiOn(wifi);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    request<{ items: TableRow[] }>(api, path)
      .then((data) => setItems(data.items || []))
      .catch((reason) =>
        setError(
          reason instanceof Error ? reason.message : "No se pudieron cargar las mesas",
        ),
      )
      .finally(() => setLoading(false));
  }, [api, path]);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    setNotice("");
    try {
      const row = await request<TableRow>(
        api,
        path,
        {
          method: "POST",
          body: JSON.stringify({
            label: String(data.get("label") || ""),
            zone: String(data.get("zone") || ""),
            seats: String(data.get("seats") || ""),
          }),
        },
        csrf,
      );
      setItems((current) => [...current, row]);
      form.reset();
      setAdding(false);
      setNotice(`Mesa “${row.label}” creada con su código permanente.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo crear la mesa");
    }
  };

  const update = async (table: TableRow, patch: Partial<TableRow>) => {
    setError("");
    setNotice("");
    try {
      const row = await request<TableRow>(
        api,
        `${path}/${table.id}`,
        { method: "PATCH", body: JSON.stringify(patch) },
        csrf,
      );
      setItems((current) =>
        current.map((item) => (item.id === row.id ? { ...item, ...row } : item)),
      );
      setEditing(null);
      setNotice("Mesa actualizada. Su código QR no cambia.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo actualizar la mesa");
    }
  };

  const remove = async (table: TableRow) => {
    if (!window.confirm(`¿Eliminar la mesa “${table.label}” y su código QR?`)) return;
    setError("");
    setNotice("");
    try {
      await request(api, `${path}/${table.id}`, { method: "DELETE" }, csrf);
      setItems((current) => current.filter((item) => item.id !== table.id));
      setNotice(`Mesa “${table.label}” eliminada.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo eliminar la mesa");
    }
  };

  const closeSession = async (table: TableRow) => {
    setError("");
    setNotice("");
    try {
      const detail = await request<{
        session: { participants: { display_name: string }[] } | null;
        open_orders: number;
        open_requests: number;
      }>(api, `${path}/${table.id}/session`);
      if (!detail.session) {
        setNotice("La mesa ya no tiene una sesión abierta.");
        load();
        return;
      }
      const names = detail.session.participants.map((person) => person.display_name).join(", ");
      const warning =
        detail.open_orders > 0 || detail.open_requests > 0
          ? `\n\nAtención: ${detail.open_orders} pedidos activos y ${detail.open_requests} solicitudes sin atender.`
          : "";
      if (
        !window.confirm(
          `¿Cerrar la sesión de ${table.label}?\n\nParticipantes: ${names || "sin participantes"}.${warning}`,
        )
      )
        return;
      const reason = window.prompt("Motivo del cierre (opcional)") || "";
      await request(api, `${path}/${table.id}/session/close`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }, csrf);
      setNotice(`Sesión de ${table.label} cerrada. Queda en el historial.`);
      load();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cerrar la sesión de la mesa",
      );
    }
  };

  const copyLink = async (table: TableRow) => {
    const value = `${window.location.origin}${table.link}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(String(table.id));
      window.setTimeout(
        () => setCopied((current) => (current === String(table.id) ? "" : current)),
        1800,
      );
    } catch {
      setError("El navegador no permite copiar. Copia el enlace desde el campo de la mesa.");
    }
  };

  const qrUrl = (table: TableRow, format: "svg" | "png") =>
    `${api}${path}/${table.id}/qr.${format}`;

  return (
    <section className="tm-admin">
      <div className="tm-admin-heading">
        <div>
          <p className="eyebrow">SERVICIO EN MESA</p>
          <h3>Mesas y códigos QR</h3>
          <p>
            Cada mesa tiene un código permanente. Cambia su nombre cuando quieras:
            el QR impreso sigue funcionando.
          </p>
        </div>
        <div className="tm-admin-actions">
          <button
            type="button"
            className="icon-button"
            onClick={load}
            disabled={loading}
            aria-label="Actualizar mesas"
            title="Actualizar"
          >
            <RefreshCw size={16} />
          </button>
          <button type="button" className="button secondary" onClick={() => setAdding(true)}>
            <Plus size={15} /> Añadir mesa
          </button>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="digital-pages-notice" role="status">
          <Check size={15} /> {notice}
        </div>
      )}

      {adding && (
        <form className="tm-add-form" onSubmit={create}>
          <label>
            Nombre de la mesa
            <input name="label" required maxLength={80} placeholder="Mesa 1" autoFocus />
          </label>
          <label>
            Zona
            <input name="zone" maxLength={80} placeholder="Terraza, salón…" />
          </label>
          <label>
            Asientos
            <input name="seats" type="number" min={1} max={99} placeholder="4" />
          </label>
          <div className="tm-add-actions">
            <button type="button" className="button secondary" onClick={() => setAdding(false)}>
              Cancelar
            </button>
            <button className="button">
              <Plus size={15} /> Crear mesa
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="tm-admin-state">Cargando mesas…</p>
      ) : items.length === 0 ? (
        <div className="tm-admin-empty">
          <Armchair size={24} />
          <strong>Aún no hay mesas</strong>
          <p>Añade cada mesa del local para generar su código QR.</p>
        </div>
      ) : (
        <>
        <p className="tm-table-link">
          <a href={`${api}/api/admin/digital-pages/${pageId}/tables/qr.zip`}>
            <Download size={14} /> Descargar todos los QR (ZIP)
          </a>
        </p>
        <ul className="tm-table-list">
          {items.map((table) => {
            const isEditing = editing === table.id;
            return (
              <li
                key={table.id}
                className={`tm-table-card ${table.is_active ? "" : "inactive"}`}
              >
                <img
                  className="tm-table-qr"
                  src={qrUrl(table, "svg")}
                  alt={`Código QR de ${table.label}`}
                  loading="lazy"
                />
                <div className="tm-table-info">
                  {isEditing ? (
                    <form
                      className="tm-edit-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        update(table, {
                          label: String(data.get("label") || ""),
                          zone: String(data.get("zone") || ""),
                          seats: data.get("seats") ? Number(data.get("seats")) : null,
                        });
                      }}
                    >
                      <input
                        name="label"
                        defaultValue={table.label}
                        required
                        maxLength={80}
                        aria-label="Nombre de la mesa"
                      />
                      <input
                        name="zone"
                        defaultValue={table.zone || ""}
                        maxLength={80}
                        placeholder="Zona"
                        aria-label="Zona"
                      />
                      <input
                        name="seats"
                        type="number"
                        min={1}
                        max={99}
                        defaultValue={table.seats ?? ""}
                        placeholder="Asientos"
                        aria-label="Asientos"
                      />
                      <button className="button small" type="submit">
                        <Check size={14} /> Guardar
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setEditing(null)}
                        aria-label="Cancelar edición"
                      >
                        <X size={15} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="tm-table-title">
                        <strong>{table.label}</strong>
                        <span className={`tm-table-status ${table.is_active ? "on" : "off"}`}>
                          {table.is_active ? "Activa" : "Inactiva"}
                        </span>
                      </div>
                      <p className="tm-table-meta">
                        {table.zone ? `${table.zone} · ` : ""}
                        {table.seats ? `${table.seats} asientos · ` : ""}
                        Código {table.public_id}
                      </p>
                      <p className={`tm-session-row ${table.session_public_id ? "open" : ""}`}>
                        {table.session_public_id
                          ? `Sesión abierta · ${Number(table.participant_count || 0)} ${Number(table.participant_count || 0) === 1 ? "participante" : "participantes"}`
                          : "Sin sesión abierta"}
                      </p>
                      <a className="tm-table-link" href={table.link} target="_blank" rel="noreferrer">
                        {table.link}
                      </a>
                    </>
                  )}
                </div>
                <div className="tm-table-actions">
                  <button
                    type="button"
                    onClick={() => copyLink(table)}
                    title="Copiar enlace de la mesa"
                    aria-label={`Copiar enlace de ${table.label}`}
                  >
                    {copied === String(table.id) ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                  <a
                    href={qrUrl(table, "svg")}
                    title="Descargar QR en SVG"
                    aria-label={`Descargar QR de ${table.label} en SVG`}
                  >
                    <QrCode size={16} />
                  </a>
                  <a
                    href={qrUrl(table, "png")}
                    title="Descargar QR en PNG"
                    aria-label={`Descargar QR de ${table.label} en PNG`}
                  >
                    <Download size={16} />
                  </a>
                  <button
                    type="button"
                    onClick={() => setPoster(table)}
                    disabled={!wifiReady}
                    title={
                      wifiReady
                        ? `Cartel imprimible de ${table.label}`
                        : "Activa el Wi-Fi en Enlaces del negocio y guarda los cambios"
                    }
                    aria-label={`Cartel imprimible de ${table.label}`}
                  >
                    <Printer size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => update(table, { is_active: table.is_active ? 0 : 1 })}
                    title={table.is_active ? "Desactivar mesa" : "Activar mesa"}
                    aria-label={table.is_active ? "Desactivar mesa" : "Activar mesa"}
                  >
                    {table.is_active ? <X size={16} /> : <Check size={16} />}
                  </button>
                  {table.session_public_id && (
                    <button
                      type="button"
                      onClick={() => closeSession(table)}
                      title="Cerrar sesión de la mesa"
                      aria-label={`Cerrar sesión de ${table.label}`}
                    >
                      <LogOut size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditing(isEditing ? null : table.id)}
                    title="Editar mesa"
                    aria-label={`Editar ${table.label}`}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => remove(table)}
                    title="Eliminar mesa"
                    aria-label={`Eliminar ${table.label}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}
      {poster && wifiReady && (
        <TablePoster
          api={api}
          pageId={pageId}
          table={poster}
          businessName={businessName || ""}
          network={(wifi?.wifi_network || "").trim()}
          password={wifi?.wifi_password || ""}
          onClose={() => setPoster(null)}
        />
      )}
    </section>
  );
}

function TablePoster({
  api,
  pageId,
  table,
  businessName,
  network,
  password,
  onClose,
}: {
  api: string;
  pageId: number;
  table: TableRow;
  businessName: string;
  network: string;
  password: string;
  onClose: () => void;
}) {
  const wifiQr = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=10&data=${encodeURIComponent(
    wifiQrValue(network, password),
  )}`;
  const menuLink = `${window.location.origin}${table.link}`;
  return (
    <div
      className="tbl-poster-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Cartel imprimible de ${table.label}`}
    >
      <div className="tbl-poster-toolbar">
        <button type="button" className="button secondary" onClick={onClose}>
          <X size={15} /> Cerrar
        </button>
        <button type="button" className="button" onClick={() => window.print()}>
          <Printer size={15} /> Imprimir cartel
        </button>
      </div>
      <article className="tbl-poster">
        <header className="tbl-poster-head">
          <span className="tbl-poster-brand">ENLÁZATE</span>
          {businessName && (
            <h2 className="tbl-poster-business">{businessName}</h2>
          )}
          <p className="tbl-poster-table">{table.label}</p>
        </header>
        <p className="tbl-poster-lead">
          Escanea el QR para entrar al <strong>Wi‑Fi</strong>. Luego toca el
          tag NFC de la mesa para abrir el menú.
        </p>
        <section className="tbl-poster-step">
          <div className="tbl-poster-step-head">
            <span className="tbl-poster-num">1</span>
            <div>
              <h3>
                <Wifi size={17} /> Conéctate al Wi‑Fi
              </h3>
              <p>Escanea este código con la cámara del teléfono.</p>
            </div>
          </div>
          <img
            className="tbl-poster-qr"
            src={wifiQr}
            alt={`Código QR para conectarse a la red ${network}`}
          />
          <dl className="tbl-poster-wifi">
            <div>
              <dt>Red</dt>
              <dd>{network}</dd>
            </div>
            {password && (
              <div>
                <dt>Contraseña</dt>
                <dd>{password}</dd>
              </div>
            )}
          </dl>
        </section>
        <section className="tbl-poster-step tbl-poster-nfc-step">
          <div className="tbl-poster-step-head">
            <span className="tbl-poster-num">2</span>
            <div>
              <h3>
                <Nfc size={17} /> Abre el menú con NFC
              </h3>
              <p>
                Acerca la parte superior de tu teléfono al tag NFC de la mesa.
              </p>
            </div>
          </div>
          <div className="tbl-poster-nfc">
            <span className="tbl-poster-nfc-icon">
              <Nfc size={42} />
            </span>
            <div>
              <strong>Toca aquí con tu teléfono</strong>
              <span>Se abrirá el menú de la mesa.</span>
            </div>
          </div>
          <p className="tbl-poster-url">{menuLink}</p>
        </section>
        <footer className="tbl-poster-foot">
          <span>¿No tienes NFC? Pide ayuda a nuestro equipo.</span>
          <span className="tbl-poster-foot-brand">ENLÁZATE</span>
        </footer>
      </article>
    </div>
  );
}
