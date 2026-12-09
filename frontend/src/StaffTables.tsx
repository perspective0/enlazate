import { useCallback, useEffect, useState } from "react";
import {
  Armchair,
  Check,
  ClipboardList,
  DoorOpen,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import "./staffservice.css";

type StaffTable = {
  id: number;
  label: string;
  zone: string | null;
  seats: number | null;
  session_public_id: string | null;
  started_at: string | null;
  participant_count: number;
  open_orders: number;
  open_requests: number;
  close_requested: boolean;
};
type PageOption = { id: number; title: string; slug: string };

async function request<T>(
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

function time(value: string) {
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StaffTables({
  api,
  csrf,
}: {
  api: string;
  csrf?: string;
}) {
  const [pages, setPages] = useState<PageOption[]>([]);
  const [pageId, setPageId] = useState<number | null>(null);
  const [items, setItems] = useState<StaffTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    request<{ items: PageOption[] }>(api, "/api/staff/pages")
      .then((data) => {
        setPages(data.items || []);
        setPageId((current) => current ?? data.items?.[0]?.id ?? null);
        if (!data.items?.length) setLoading(false);
      })
      .catch((reason) => {
        setError(
          reason instanceof Error
            ? reason.message
            : "No se pudieron cargar los restaurantes",
        );
        setLoading(false);
      });
  }, [api]);

  const load = useCallback(
    async (quiet = false) => {
      if (!pageId) return;
      if (!quiet) setLoading(true);
      setError("");
      try {
        const data = await request<{ items: StaffTable[] }>(
          api,
          `/api/staff/tables?page_id=${pageId}`,
        );
        setItems(data.items || []);
      } catch (reason) {
        if (!quiet)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudieron cargar las mesas",
          );
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [api, pageId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!pageId) return;
    const timer = window.setInterval(() => {
      void load(true);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [load, pageId]);

  const close = async (table: StaffTable) => {
    const pending = table.open_orders + table.open_requests;
    if (pending > 0) return;
    const reason = window.prompt(
      `¿Cerrar la mesa ${table.label}?\n\nEscribe el motivo (opcional).`,
      "",
    );
    if (reason === null) return;
    setBusy(table.id);
    setError("");
    setNotice("");
    try {
      await request(
        api,
        `/api/staff/tables/${table.id}/session/close`,
        { method: "POST", body: JSON.stringify({ reason }) },
        csrf,
      );
      setNotice(`Mesa ${table.label} cerrada.`);
      await load(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cerrar la mesa",
      );
      await load(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="staff-section">
      <div className="staff-section-head">
        <div>
          <p className="eyebrow">SERVICIO EN MESA</p>
          <h1>Mesas</h1>
          <p className="muted">
            Cierra una mesa cuando no queden pedidos ni solicitudes abiertas.
          </p>
        </div>
        <div className="staff-section-actions">
          <label className="staff-page-select">
            Restaurante
            <select
              value={pageId ?? ""}
              onChange={(event) => setPageId(Number(event.target.value))}
            >
              {pages.map((page) => (
                <option key={page.id} value={page.id}>
                  {page.title}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="icon-button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Actualizar mesas"
          >
            <RefreshCw size={16} />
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

      {loading ? (
        <p className="staff-state">Cargando mesas…</p>
      ) : items.length === 0 ? (
        <div className="staff-empty">
          <Armchair size={24} />
          <strong>No hay mesas activas</strong>
          <span>El propietario puede crear mesas en Páginas digitales.</span>
        </div>
      ) : (
        <div className="st-list">
          {items.map((table) => {
            const pending = table.open_orders + table.open_requests;
            return (
              <article className={`st-card ${table.session_public_id ? "open" : ""}`} key={table.id}>
                <div className="st-card-top">
                  <strong>{table.label}</strong>
                  <span className={`st-state ${table.session_public_id ? "open" : ""}`}>
                    {table.session_public_id ? "Abierta" : "Sin sesión"}
                  </span>
                </div>
                {table.zone && <small className="st-zone">{table.zone}</small>}
                {table.session_public_id ? (
                  <>
                    <p className="st-meta">
                      <Users size={13} /> {table.participant_count}{" "}
                      {table.participant_count === 1 ? "persona" : "personas"}
                      {table.started_at ? ` · desde ${time(table.started_at)}` : ""}
                    </p>
                    <div className="st-counts">
                      <span>
                        <ClipboardList size={13} /> {table.open_orders} pedidos
                      </span>
                      <span>
                        <Armchair size={13} /> {table.open_requests}{" "}
                        {table.open_requests === 1 ? "solicitud" : "solicitudes"}
                      </span>
                    </div>
                    {table.close_requested && (
                      <p className="st-close-asked">
                        <DoorOpen size={13} /> La mesa pidió el cierre.
                      </p>
                    )}
                    {pending > 0 ? (
                      <p className="st-warning">
                        Atiende los pendientes antes de cerrar la mesa.
                      </p>
                    ) : (
                      <p className="st-ok">Todo atendido. Puedes cerrar la mesa.</p>
                    )}
                    <button
                      type="button"
                      className="button secondary st-close"
                      onClick={() => void close(table)}
                      disabled={busy === table.id || pending > 0}
                    >
                      <X size={14} />
                      {busy === table.id ? "Cerrando…" : "Cerrar mesa"}
                    </button>
                  </>
                ) : (
                  <p className="st-meta">
                    La próxima persona que escanee el QR abre la mesa.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
