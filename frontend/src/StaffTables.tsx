import { useCallback, useEffect, useRef, useState } from "react";
import {
  Armchair,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  DoorOpen,
  Receipt,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { useStaffEvents } from "./useStaffEvents";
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
type DetailOrder = {
  id: number;
  order_number: string;
  mode: "individual" | "shared";
  status: string;
  total_dop: number;
  notes: string | null;
  cancel_reason: string | null;
  created_at: string;
  participant_name: string | null;
  item_count: number;
};
type DetailRequest = {
  id: number;
  type: "assistance" | "bill" | "close";
  scope: "individual" | "shared";
  note: string | null;
  created_at: string;
  participant_name: string | null;
};
type DetailBill = {
  table: {
    orders: number;
    items: number;
    total_dop: number;
    shared_total_dop: number;
    participants: {
      name: string;
      orders: number;
      items: number;
      total_dop: number;
    }[];
  };
  note: string;
};
type TableDetail = {
  table: { id: number; label: string; zone: string | null; seats: number | null };
  session: { public_id: string; started_at: string } | null;
  participants: { public_id: string; name: string; joined_at: string }[];
  orders: DetailOrder[];
  requests: DetailRequest[];
  bill: DetailBill | null;
};

const orderStatusLabel: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const requestTypeLabel: Record<DetailRequest["type"], string> = {
  assistance: "Asistencia",
  bill: "Cuenta",
  close: "Cierre",
};

const openStatuses = ["pending", "accepted", "preparing", "ready"];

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

function money(value: number) {
  return `RD$ ${Number(value || 0).toLocaleString("es-DO", {
    minimumFractionDigits: 2,
  })}`;
}

export default function StaffTables({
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
  const [items, setItems] = useState<StaffTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [remoteNotice, setRemoteNotice] = useState<{
    title: string;
    detail: string;
  } | null>(null);
  const remoteNoticeTimer = useRef<number | undefined>(undefined);
  const refreshRef = useRef<() => void>(() => {});
  const [busy, setBusy] = useState<number | null>(null);
  const [closing, setClosing] = useState<StaffTable | null>(null);
  const [closeReason, setCloseReason] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [details, setDetails] = useState<Record<number, TableDetail>>({});
  const [detailLoading, setDetailLoading] = useState<number | null>(null);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    if (pages.length === 0) setLoading(false);
  }, [pages.length]);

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
    onBadge?.(items.filter((table) => table.session_public_id).length);
  }, [items, onBadge]);

  const loadDetail = useCallback(
    async (tableId: number) => {
      setDetailLoading(tableId);
      setDetailError("");
      try {
        const data = await request<TableDetail>(
          api,
          `/api/staff/tables/${tableId}`,
        );
        setDetails((current) => ({ ...current, [tableId]: data }));
      } catch (reason) {
        setDetailError(
          reason instanceof Error
            ? reason.message
            : "No se pudo cargar el detalle de la mesa",
        );
      } finally {
        setDetailLoading(null);
      }
    },
    [api],
  );

  useEffect(() => {
    if (!pageId) return;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void load(true);
      if (expanded) void loadDetail(expanded);
    };
    const timer = window.setInterval(refresh, 6000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, pageId, expanded, loadDetail]);

  refreshRef.current = () => {
    void load(true);
    if (expanded !== null) void loadDetail(expanded);
  };

  useEffect(
    () => () => {
      if (remoteNoticeTimer.current !== undefined)
        window.clearTimeout(remoteNoticeTimer.current);
    },
    [],
  );

  // Aviso instantáneo cuando otro miembro del equipo cierra una mesa.
  useStaffEvents(api, pageId, currentAdminId, (data) => {
    if (data.type !== "table-closed") return;
    const payload = data.payload as
      | { table_label?: string | null; reason?: string | null }
      | undefined;
    const by = data.admin_name
      ? `por ${data.admin_name}`
      : "por otro miembro del equipo";
    const reason = payload?.reason ? ` Motivo: ${payload.reason}.` : "";
    setRemoteNotice({
      title: `Mesa ${payload?.table_label || ""} cerrada`,
      detail: `Mesa cerrada ${by}.${reason}`.replace("  ", " "),
    });
    if (remoteNoticeTimer.current !== undefined)
      window.clearTimeout(remoteNoticeTimer.current);
    remoteNoticeTimer.current = window.setTimeout(
      () => setRemoteNotice(null),
      9000,
    );
    refreshRef.current();
  });

  const toggleDetail = (table: StaffTable) => {
    if (expanded === table.id) {
      setExpanded(null);
      return;
    }
    setExpanded(table.id);
    setDetailError("");
    if (!details[table.id]) void loadDetail(table.id);
  };

  const askClose = (table: StaffTable) => {
    setClosing(table);
    setCloseReason("");
    setError("");
    setNotice("");
  };

  const close = async (table: StaffTable) => {
    const pending = table.open_orders + table.open_requests;
    if (pending > 0) return;
    setBusy(table.id);
    setError("");
    setNotice("");
    try {
      await request(
        api,
        `/api/staff/tables/${table.id}/session/close`,
        {
          method: "POST",
          body: JSON.stringify({ reason: closeReason.trim() }),
        },
        csrf,
      );
      setNotice(`${table.label} cerrada.`);
      setClosing(null);
      setCloseReason("");
      if (expanded === table.id) {
        setExpanded(null);
        setDetails((current) => {
          const next = { ...current };
          delete next[table.id];
          return next;
        });
      }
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

  const renderDetail = (table: StaffTable) => {
    if (detailError) {
      return (
        <div className="st-detail">
          <p className="alert" role="alert">
            {detailError}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => void loadDetail(table.id)}
          >
            Reintentar
          </button>
        </div>
      );
    }
    const detail = details[table.id];
    if (!detail) {
      return (
        <div className="st-detail">
          <p className="staff-state">
            {detailLoading === table.id
              ? "Cargando el detalle de la mesa…"
              : "Sin datos de la mesa."}
          </p>
        </div>
      );
    }
    if (!detail.session) {
      return (
        <div className="st-detail">
          <p className="staff-state">
            La mesa ya no tiene una sesión abierta.
          </p>
        </div>
      );
    }
    const openOrders = detail.orders.filter((order) =>
      openStatuses.includes(order.status),
    );
    const bill = detail.bill;
    return (
      <div className="st-detail">
        <div className="st-detail-session">
          <span>
            Sesión desde {time(detail.session.started_at)}
          </span>
          {detailLoading === table.id && <small>Actualizando…</small>}
        </div>

        <section className="st-detail-block">
          <h3>
            <Users size={14} /> Participantes ({detail.participants.length})
          </h3>
          {detail.participants.length === 0 ? (
            <p className="st-detail-empty">Nadie activo en la mesa.</p>
          ) : (
            <ul className="st-people">
              {detail.participants.map((person) => (
                <li key={person.public_id}>
                  <span>{person.name}</span>
                  <small>Desde {time(person.joined_at)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="st-detail-block">
          <h3>
            <ClipboardList size={14} /> Pedidos abiertos (
            {openOrders.length})
          </h3>
          {openOrders.length === 0 ? (
            <p className="st-detail-empty">No hay pedidos abiertos.</p>
          ) : (
            <ul className="st-orders">
              {openOrders.map((order) => (
                <li key={order.id}>
                  <div className="st-order-top">
                    <strong>#{order.order_number}</strong>
                    <span className={`st-order-status ${order.status}`}>
                      {orderStatusLabel[order.status] || order.status}
                    </span>
                  </div>
                  <p>
                    {order.mode === "shared"
                      ? "Compartido"
                      : order.participant_name || "Individual"}{" "}
                    · {order.item_count}{" "}
                    {order.item_count === 1 ? "producto" : "productos"} ·{" "}
                    {time(order.created_at)}
                  </p>
                  {order.notes && (
                    <small className="st-order-note">Nota: {order.notes}</small>
                  )}
                  <strong className="st-order-total">
                    {money(order.total_dop)}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="st-detail-block">
          <h3>
            <Bell size={14} /> Solicitudes abiertas ({detail.requests.length})
          </h3>
          {detail.requests.length === 0 ? (
            <p className="st-detail-empty">No hay solicitudes abiertas.</p>
          ) : (
            <ul className="st-requests">
              {detail.requests.map((item) => (
                <li key={item.id}>
                  <span className={`st-request-type ${item.type}`}>
                    {item.type === "bill" ? (
                      <Receipt size={12} />
                    ) : item.type === "close" ? (
                      <DoorOpen size={12} />
                    ) : (
                      <Bell size={12} />
                    )}
                    {requestTypeLabel[item.type]}
                  </span>
                  <p>
                    {item.participant_name || "Cliente"} ·{" "}
                    {item.scope === "shared" ? "Toda la mesa" : "Individual"} ·{" "}
                    {time(item.created_at)}
                  </p>
                  {item.note && <small className="st-order-note">“{item.note}”</small>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="st-detail-block">
          <h3>
            <Receipt size={14} /> Consumo de la mesa
          </h3>
          {!bill ? (
            <p className="st-detail-empty">Sin consumo registrado.</p>
          ) : (
            <>
              <div className="st-bill-total">
                <span>
                  {bill.table.orders}{" "}
                  {bill.table.orders === 1 ? "pedido" : "pedidos"} ·{" "}
                  {bill.table.items}{" "}
                  {bill.table.items === 1 ? "producto" : "productos"}
                </span>
                <strong>{money(bill.table.total_dop)}</strong>
              </div>
              {bill.table.shared_total_dop > 0 && (
                <p className="st-bill-shared">
                  Compartido: {money(bill.table.shared_total_dop)}
                </p>
              )}
              {bill.table.participants.length > 0 && (
                <ul className="st-bill-people">
                  {bill.table.participants.map((person) => (
                    <li key={person.name}>
                      <span>{person.name}</span>
                      <small>
                        {person.orders}{" "}
                        {person.orders === 1 ? "pedido" : "pedidos"}
                      </small>
                      <strong>{money(person.total_dop)}</strong>
                    </li>
                  ))}
                </ul>
              )}
              <p className="st-bill-note">{bill.note}</p>
            </>
          )}
        </section>
      </div>
    );
  };

  return (
    <section className="staff-section">
      <div className="staff-section-head">
        <div>
          <p className="eyebrow">SERVICIO EN MESA</p>
          <h1>Mesas</h1>
          <p className="muted">
            Abre el detalle de una mesa para ver sus personas, pedidos,
            solicitudes y consumo.
          </p>
        </div>
        <div className="staff-section-actions">
          {pages.length > 1 && canSwitch ? (
            <label className="staff-page-select">
              Restaurante
              <select
                value={pageId ?? ""}
                onChange={(event) => {
                  onPageChange(Number(event.target.value));
                  setExpanded(null);
                  setDetails({});
                  setDetailError("");
                }}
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
              <Armchair size={13} />
              {pages[0]?.title || "Sin restaurante asignado"}
            </span>
          )}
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

      {loading ? (
        <div className="st-list" aria-label="Cargando mesas">
          {[0, 1, 2].map((key) => (
            <div className="st-card st-skeleton" key={key}>
              <i />
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>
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
            const isOpen = expanded === table.id;
            return (
              <article
                className={`st-card ${table.session_public_id ? "open" : ""} ${isOpen ? "expanded" : ""}`}
                key={table.id}
              >
                <div className="st-card-top">
                  <strong>{table.label}</strong>
                  <span
                    className={`st-state ${table.session_public_id ? "open" : ""}`}
                  >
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
                        <ClipboardList size={13} /> {table.open_orders}{" "}
                        {table.open_orders === 1 ? "pedido" : "pedidos"}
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
                    <div className="st-card-actions">
                      <button
                        type="button"
                        className="button secondary st-detail-toggle"
                        onClick={() => toggleDetail(table)}
                        aria-expanded={isOpen}
                      >
                        {isOpen ? "Ocultar detalle" : "Ver detalle"}
                        {isOpen ? (
                          <ChevronUp size={14} />
                        ) : (
                          <ChevronDown size={14} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="button secondary st-close"
                        onClick={() => askClose(table)}
                        disabled={busy === table.id || pending > 0}
                        aria-expanded={closing?.id === table.id}
                      >
                        <DoorOpen size={14} />
                        {busy === table.id ? "Cerrando…" : "Cerrar mesa"}
                      </button>
                    </div>
                    {closing?.id === table.id && (
                      <div className="st-close-form">
                        <label>
                          Motivo del cierre (opcional)
                          <textarea
                            value={closeReason}
                            onChange={(event) =>
                              setCloseReason(event.target.value)
                            }
                            rows={2}
                            maxLength={255}
                            placeholder="Ej. La mesa terminó y pagó"
                          />
                        </label>
                        <div>
                          <button
                            type="button"
                            className="button secondary"
                            onClick={() => setClosing(null)}
                            disabled={busy === table.id}
                          >
                            Volver
                          </button>
                          <button
                            type="button"
                            className="button danger"
                            onClick={() => void close(table)}
                            disabled={busy === table.id}
                          >
                            {busy === table.id
                              ? "Cerrando…"
                              : "Confirmar cierre"}
                          </button>
                        </div>
                      </div>
                    )}
                    {isOpen && renderDetail(table)}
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
