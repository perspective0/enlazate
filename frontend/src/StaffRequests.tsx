import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  DoorOpen,
  RefreshCw,
  Receipt,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useStaffEvents } from "./useStaffEvents";
import "./staffservice.css";

type StaffRequest = {
  id: number;
  type: "assistance" | "bill" | "close";
  scope: "individual" | "shared";
  note: string | null;
  status: "open" | "attended" | "cancelled";
  participant_name: string | null;
  table_label: string;
  table_zone: string | null;
  created_at: string;
  attended_at: string | null;
  attended_by_name: string | null;
};
type PageOption = { id: number; title: string; slug: string };
type Filter = "open" | "attended" | "all";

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

const typeLabels: Record<StaffRequest["type"], string> = {
  assistance: "Asistencia",
  bill: "Cuenta",
  close: "Cierre",
};

function time(value: string) {
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StaffRequests({
  api,
  csrf,
  pages,
  pageId,
  onPageChange,
  canSwitch,
  onBadge,
  currentAdminId,
}: {
  api: string;
  csrf?: string;
  pages: PageOption[];
  pageId: number | null;
  onPageChange: (id: number) => void;
  canSwitch: boolean;
  onBadge?: (count: number) => void;
  currentAdminId?: number | null;
}) {
  const [items, setItems] = useState<StaffRequest[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<Filter>("open");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [remoteNotice, setRemoteNotice] = useState<{
    title: string;
    detail: string;
  } | null>(null);
  const remoteNoticeTimer = useRef<number | undefined>(undefined);
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (pages.length === 0) setLoading(false);
  }, [pages.length]);

  const load = useCallback(
    async (quiet = false) => {
      if (!pageId) return;
      if (!quiet) setLoading(true);
      setError("");
      try {
        const data = await request<{
          items: StaffRequest[];
          counts: Record<string, number>;
        }>(
          api,
          `/api/admin/digital-pages/${pageId}/requests?status=${status}`,
        );
        setItems(data.items || []);
        setCounts(data.counts || {});
      } catch (reason) {
        if (!quiet)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudieron cargar las solicitudes",
          );
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [api, pageId, status],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    onBadge?.(counts.open ?? 0);
  }, [counts, onBadge]);

  useEffect(() => {
    if (!pageId) return;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void load(true);
    };
    const timer = window.setInterval(refresh, 6000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, pageId]);

  refreshRef.current = () => void load(true);

  useEffect(
    () => () => {
      if (remoteNoticeTimer.current !== undefined)
        window.clearTimeout(remoteNoticeTimer.current);
    },
    [],
  );

  // Aviso instantáneo cuando otro miembro del equipo atiende una solicitud.
  useStaffEvents(api, pageId, currentAdminId, (data) => {
    if (data.type !== "request-attended") return;
    const payload = data.payload as
      | { request_type?: string; table_label?: string | null }
      | undefined;
    const typeLabels: Record<string, string> = {
      assistance: "Asistencia",
      bill: "Cuenta",
      close: "Cierre",
    };
    const label = typeLabels[payload?.request_type || ""] || "Solicitud";
    const by = data.admin_name
      ? `por ${data.admin_name}`
      : "por otro miembro del equipo";
    setRemoteNotice({
      title: `${label} atendida`,
      detail: `Mesa ${payload?.table_label || ""} atendida ${by}.`.replace("  ", " "),
    });
    if (remoteNoticeTimer.current !== undefined)
      window.clearTimeout(remoteNoticeTimer.current);
    remoteNoticeTimer.current = window.setTimeout(
      () => setRemoteNotice(null),
      9000,
    );
    refreshRef.current();
  });

  const attend = async (item: StaffRequest) => {
    setBusy(item.id);
    setError("");
    setNotice("");
    try {
      await request(
        api,
        `/api/admin/digital-pages/${pageId}/requests/${item.id}/attend`,
        { method: "POST" },
        csrf,
      );
      setNotice(
        `${typeLabels[item.type]} de ${item.table_label} atendida.`,
      );
      await load(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo atender la solicitud",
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
          <h1>Solicitudes</h1>
          <p className="muted">
            Avisos de asistencia, cuenta y cierre de cada mesa.
          </p>
        </div>
        <div className="staff-section-actions">
          {pages.length > 1 && canSwitch ? (
            <label className="staff-page-select">
              Restaurante
              <select
                value={pageId ?? ""}
                onChange={(event) => onPageChange(Number(event.target.value))}
              >
                {pages.map((page) => (
                  <option key={page.id} value={page.id}>
                    {page.title}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="staff-fixed-page">
              <UtensilsCrossed size={13} />
              {pages[0]?.title || "Sin restaurante asignado"}
            </span>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Actualizar solicitudes"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {error && (
        <div className="alert staff-alert" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="button secondary"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw size={14} /> Reintentar
          </button>
        </div>
      )}
      {remoteNotice && (
        <div className="staff-remote-notice" role="status" aria-live="polite">
          <Bell size={16} />
          <div>
            <strong>{remoteNotice.title}</strong>
            <span>{remoteNotice.detail}</span>
          </div>
          <button
            type="button"
            onClick={() => setRemoteNotice(null)}
            aria-label="Cerrar aviso"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {notice && (
        <div className="digital-pages-notice" role="status">
          <Check size={15} /> {notice}
        </div>
      )}

      <div className="staff-chips" role="group" aria-label="Filtrar solicitudes">
        {(
          [
            ["open", "Abiertas"],
            ["attended", "Atendidas"],
            ["all", "Todas"],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button
            type="button"
            key={id}
            className={status === id ? "active" : ""}
            aria-pressed={status === id}
            onClick={() => setStatus(id)}
          >
            {label} <span>{counts[id] ?? 0}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="sr-list" aria-label="Cargando solicitudes">
          {[0, 1].map((key) => (
            <div className="sr-card st-skeleton" key={key}>
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="staff-empty">
          <Bell size={24} />
          <strong>No hay solicitudes con este filtro</strong>
          <span>Los avisos nuevos aparecen aquí.</span>
        </div>
      ) : (
        <div className="sr-list">
          {items.map((item) => (
            <article className={`sr-card ${item.status}`} key={item.id}>
              <div className="sr-card-top">
                <span className={`sr-type ${item.type}`}>
                  {item.type === "bill" ? (
                    <Receipt size={14} />
                  ) : item.type === "close" ? (
                    <DoorOpen size={14} />
                  ) : (
                    <Bell size={14} />
                  )}
                  {typeLabels[item.type]}
                </span>
                <span className={`sr-status ${item.status}`}>
                  {item.status === "open"
                    ? "Abierta"
                    : item.status === "attended"
                      ? "Atendida"
                      : "Cancelada"}
                </span>
              </div>
              <p className="sr-table">
                <UtensilsCrossed size={13} />
                {item.table_label}
                {item.table_zone ? ` · ${item.table_zone}` : ""}
              </p>
              <p className="sr-meta">
                {item.participant_name || "Cliente"} ·{" "}
                {item.scope === "shared" ? "Toda la mesa" : "Individual"} ·{" "}
                {time(item.created_at)}
              </p>
              {item.note && <p className="sr-note">“{item.note}”</p>}
              {item.status === "attended" && item.attended_by_name && (
                <small className="sr-attended">
                  Atendida por {item.attended_by_name}
                  {item.attended_at ? ` · ${time(item.attended_at)}` : ""}
                </small>
              )}
              {item.status === "open" && (
                <button
                  type="button"
                  className="button sr-attend"
                  onClick={() => void attend(item)}
                  disabled={busy === item.id}
                >
                  <Check size={14} />
                  {busy === item.id ? "Guardando…" : "Marcar atendida"}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
