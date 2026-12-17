import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Ban,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock3,
  RefreshCw,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import "./tableorders.css";

type Status =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "delivered"
  | "cancelled";
type FilterStatus = "active" | Status | "all";
type OrderItem = {
  name: string;
  unit_price_dop: number;
  quantity: number;
  notes: string | null;
  line_total_dop: number;
};
type HistoryRow = {
  status: string;
  note: string | null;
  created_at: string;
  admin_name: string | null;
};
type Order = {
  id: number;
  order_number: string;
  table_id: number;
  table_label: string;
  table_zone: string | null;
  participant_name: string | null;
  mode: "individual" | "shared";
  status: Status;
  total_dop: number;
  notes: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  item_count: number;
  next_status: Status | null;
  items?: OrderItem[];
  history?: HistoryRow[];
};
type Counts = Record<string, number>;
type TableOption = { id: number; label: string; zone: string | null };
type PageOption = { id: number; title: string; slug: string; page_type: string };
type OrdersResponse = {
  items: Order[];
  counts: Counts;
  tables: TableOption[];
};

const statusLabel: Record<Status, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const nextLabel: Record<Status, string> = {
  pending: "Aceptar pedido",
  accepted: "Empezar preparación",
  preparing: "Marcar listo",
  ready: "Marcar entregado",
  delivered: "",
  cancelled: "",
};

const filters: { id: FilterStatus; label: string }[] = [
  { id: "active", label: "Activos" },
  { id: "pending", label: "Pendientes" },
  { id: "accepted", label: "Aceptados" },
  { id: "preparing", label: "En preparación" },
  { id: "ready", label: "Listos" },
  { id: "delivered", label: "Entregados" },
  { id: "cancelled", label: "Cancelados" },
  { id: "all", label: "Todos" },
];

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

function money(value: number) {
  return `RD$ ${Number(value || 0).toLocaleString("es-DO", {
    minimumFractionDigits: 2,
  })}`;
}

function orderTime(value: string) {
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  const sameDay =
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();
  const time = date.toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return sameDay
    ? time
    : `${date.toLocaleDateString("es-DO", {
        day: "numeric",
        month: "short",
      })} · ${time}`;
}

export default function TableOrders({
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
  const [items, setItems] = useState<Order[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const [tables, setTables] = useState<TableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<FilterStatus>("active");
  const [tableId, setTableId] = useState("");
  const [date, setDate] = useState<"all" | "today">("all");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [details, setDetails] = useState<Record<number, Order>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [remoteNotice, setRemoteNotice] = useState<{
    title: string;
    detail: string;
    status: string;
  } | null>(null);
  const remoteNoticeTimer = useRef<number | undefined>(undefined);
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (pages.length === 0) setLoading(false);
  }, [pages.length]);

  const load = useCallback(
    async (quiet = false) => {
      if (!pageId) return;
      if (!quiet) setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ status, date });
        if (tableId) params.set("table_id", tableId);
        if (search) params.set("search", search);
        const data = await request<OrdersResponse>(
          api,
          `/api/admin/digital-pages/${pageId}/orders?${params.toString()}`,
        );
        setItems(data.items || []);
        setCounts(data.counts || {});
        setTables(data.tables || []);
        setDetails((current) => {
          const next = { ...current };
          for (const order of data.items || []) {
            const cached = next[order.id];
            if (cached && cached.status !== order.status) {
              next[order.id] = {
                ...cached,
                status: order.status,
                next_status: order.next_status,
                updated_at: order.updated_at,
              };
            }
          }
          return next;
        });
      } catch (reason) {
        if (!quiet)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudieron cargar los pedidos",
          );
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [api, pageId, status, tableId, date, search],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    onBadge?.(counts.active ?? 0);
  }, [counts, onBadge]);

  const loadDetail = useCallback(
    async (orderId: number, quiet = false) => {
      if (!pageId) return;
      try {
        const data = await request<{ item: Order }>(
          api,
          `/api/admin/digital-pages/${pageId}/orders/${orderId}`,
        );
        setDetails((current) => ({ ...current, [orderId]: data.item }));
      } catch (reason) {
        if (!quiet)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudo cargar el detalle del pedido",
          );
      }
    },
    [api, pageId],
  );

  // Los pedidos y el detalle abierto se refrescan cada 6 s para ver los
  // cambios de estado hechos por otro miembro del equipo. Se pausa si la
  // pestaña está oculta y se actualiza al volver.
  useEffect(() => {
    if (!pageId) return;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void load(true);
      if (expanded !== null) void loadDetail(expanded, true);
    };
    const timer = window.setInterval(refresh, 6000);
    const onVisible = () => refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, loadDetail, pageId, expanded]);

  refreshRef.current = () => {
    void load(true);
    if (expanded !== null) void loadDetail(expanded, true);
  };

  // Recibe al instante los cambios de estado hechos por otro miembro del
  // equipo. El sondeo de 6 s sigue activo como respaldo.
  useEffect(() => {
    if (!pageId || !("EventSource" in window)) return;
    const source = new EventSource(
      `${api}/api/staff/events?page_id=${pageId}`,
      { withCredentials: true },
    );
    const onEvent = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          admin_id?: number;
          admin_name?: string;
          payload?: {
            order_number?: string;
            table_label?: string | null;
            status?: Status;
            cancel_reason?: string | null;
          };
        };
        if (data.type !== "order-status" || !data.payload?.status) return;
        if (currentAdminId != null && data.admin_id === currentAdminId) return;
        const payload = data.payload;
        const status = payload.status;
        const reason = payload.cancel_reason ? ` Motivo: ${payload.cancel_reason}.` : "";
        const by = data.admin_name
          ? ` por ${data.admin_name}`
          : " por otro miembro del equipo";
        setRemoteNotice({
          title: `Pedido #${payload.order_number || ""} · ${statusLabel[status] || status}`,
          detail:
            status === "cancelled"
              ? `Pedido de ${payload.table_label || "la mesa"} cancelado${by}.${reason}`
              : `Pedido de ${payload.table_label || "la mesa"} actualizado${by}.`,
          status,
        });
        if (remoteNoticeTimer.current !== undefined)
          window.clearTimeout(remoteNoticeTimer.current);
        remoteNoticeTimer.current = window.setTimeout(
          () => setRemoteNotice(null),
          9000,
        );
        refreshRef.current();
      } catch {
        /* ignora eventos mal formados */
      }
    };
    source.addEventListener("staff-event", onEvent as EventListener);
    return () => {
      source.removeEventListener("staff-event", onEvent as EventListener);
      source.close();
    };
  }, [api, pageId, currentAdminId]);

  useEffect(
    () => () => {
      if (remoteNoticeTimer.current !== undefined)
        window.clearTimeout(remoteNoticeTimer.current);
    },
    [],
  );

  const toggle = async (order: Order) => {
    if (expanded === order.id) {
      setExpanded(null);
      return;
    }
    setExpanded(order.id);
    await loadDetail(order.id);
  };

  const advance = async (order: Order) => {
    if (!order.next_status) return;
    setBusy(order.id);
    setError("");
    setNotice("");
    try {
      const data = await request<{ item: Order }>(
        api,
        `/api/admin/digital-pages/${pageId}/orders/${order.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: order.next_status }),
        },
        csrf,
      );
      setDetails((current) => ({ ...current, [order.id]: data.item }));
      setNotice(
        `Pedido #${order.order_number}: ${statusLabel[data.item.status]}.`,
      );
      await load(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cambiar el estado del pedido",
      );
      await load(true);
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (order: Order) => {
    const reason = cancelReason.trim();
    if (!reason) {
      setError("Escribe el motivo de la cancelación.");
      return;
    }
    setBusy(order.id);
    setError("");
    setNotice("");
    try {
      const data = await request<{ item: Order }>(
        api,
        `/api/admin/digital-pages/${pageId}/orders/${order.id}/cancel`,
        { method: "POST", body: JSON.stringify({ reason }) },
        csrf,
      );
      setDetails((current) => ({ ...current, [order.id]: data.item }));
      setCancelId(null);
      setCancelReason("");
      setNotice(`Pedido #${order.order_number} cancelado.`);
      await load(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cancelar el pedido",
      );
    } finally {
      setBusy(null);
    }
  };

  const activeCount = useMemo(() => counts.active || 0, [counts]);

  if (pages.length === 0)
    return (
      <section className="to-admin">
        <div className="to-head">
          <div>
            <p className="eyebrow">SERVICIO EN MESA</p>
            <h1>Pedidos</h1>
          </div>
        </div>
        <div className="to-empty">
          <ClipboardList size={26} />
          <strong>No hay páginas de menú</strong>
          <span>
            Crea una página de menú y sus mesas para recibir comandas.
          </span>
        </div>
      </section>
    );

  return (
    <section className="to-admin">
      <div className="to-head">
        <div>
          <p className="eyebrow">SERVICIO EN MESA</p>
          <h1>Pedidos</h1>
          <p className="muted">
            Acepta, prepara y entrega los pedidos de cada mesa.{" "}
            {activeCount > 0
              ? `${activeCount} ${activeCount === 1 ? "pedido activo" : "pedidos activos"}.`
              : "No hay pedidos activos."}
          </p>
        </div>
        <div className="to-head-actions">
          {pages.length > 1 && canSwitch ? (
            <label className="to-page-select">
              Restaurante
              <select
                value={pageId ?? ""}
                onChange={(event) => {
                  onPageChange(Number(event.target.value));
                  setExpanded(null);
                  setDetails({});
                  setCancelId(null);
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
            <span className="to-fixed-page">
              <UtensilsCrossed size={13} />
              {pages[0]?.title || "Sin restaurante asignado"}
            </span>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Actualizar pedidos"
            title="Actualizar pedidos"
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
        <div
          className={`to-remote-notice ${remoteNotice.status}`}
          role="status"
          aria-live="polite"
        >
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

      <div className="to-filters" role="group" aria-label="Filtrar pedidos">
        {filters.map((filter) => (
          <button
            type="button"
            key={filter.id}
            className={status === filter.id ? "active" : ""}
            aria-pressed={status === filter.id}
            onClick={() => setStatus(filter.id)}
          >
            {filter.label}
            <span>{counts[filter.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="to-toolbar">
        <label className="to-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por número o mesa"
            aria-label="Buscar pedidos"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpiar búsqueda"
            >
              <X size={14} />
            </button>
          )}
        </label>
        <label className="to-select">
          Mesa
          <select
            value={tableId}
            onChange={(event) => setTableId(event.target.value)}
          >
            <option value="">Todas</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id}>
                {table.label}
                {table.zone ? ` · ${table.zone}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="to-select">
          Fecha
          <select
            value={date}
            onChange={(event) =>
              setDate(event.target.value === "today" ? "today" : "all")
            }
          >
            <option value="all">Todas</option>
            <option value="today">Hoy</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className="to-list" aria-label="Cargando pedidos">
          {[0, 1, 2].map((key) => (
            <div className="to-card st-skeleton" key={key}>
              <div className="to-card-main">
                <i />
                <i />
                <i />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="to-empty">
          <ClipboardList size={26} />
          <strong>No hay pedidos con este filtro</strong>
          <span>Los pedidos nuevos aparecen aquí.</span>
        </div>
      ) : (
        <div className="to-list">
          {items.map((order) => {
            const detail = details[order.id];
            const open = expanded === order.id;
            return (
              <article className={`to-card ${order.status}`} key={order.id}>
                <div className="to-card-main">
                  <div className="to-card-id">
                    <strong>#{order.order_number}</strong>
                    <span className={`to-status ${order.status}`}>
                      {statusLabel[order.status]}
                    </span>
                    <span className="to-mode">
                      {order.mode === "shared" ? "Compartido" : "Individual"}
                    </span>
                  </div>
                  <div className="to-card-meta">
                    <span>
                      <UtensilsCrossed size={13} />
                      {order.table_label}
                      {order.table_zone ? ` · ${order.table_zone}` : ""}
                    </span>
                    <span>
                      <Clock3 size={13} />
                      {orderTime(order.created_at)}
                    </span>
                    {order.participant_name && (
                      <span>{order.participant_name}</span>
                    )}
                  </div>
                  <div className="to-card-summary">
                    <span>
                      {order.item_count}{" "}
                      {order.item_count === 1 ? "producto" : "productos"}
                    </span>
                    <strong>{money(order.total_dop)}</strong>
                  </div>
                  {order.notes && (
                    <p className="to-card-note">Nota: {order.notes}</p>
                  )}
                  {order.cancel_reason && (
                    <p className="to-card-note cancel">
                      Cancelado: {order.cancel_reason}
                    </p>
                  )}
                  <div className="to-card-actions">
                    {order.next_status && (
                      <button
                        type="button"
                        className="button"
                        onClick={() => void advance(order)}
                        disabled={busy === order.id}
                      >
                        {nextLabel[order.status]} <ArrowRight size={14} />
                      </button>
                    )}
                    {!["delivered", "cancelled"].includes(order.status) && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => {
                          setCancelId(order.id);
                          setCancelReason("");
                          setError("");
                        }}
                        disabled={busy === order.id}
                      >
                        <Ban size={14} /> Cancelar
                      </button>
                    )}
                    <button
                      type="button"
                      className="to-detail-toggle"
                      onClick={() => void toggle(order)}
                      aria-expanded={open}
                    >
                      {open ? "Ocultar detalle" : "Ver detalle"}{" "}
                      {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                  {cancelId === order.id && (
                    <div className="to-cancel-form">
                      <label>
                        Motivo de la cancelación
                        <textarea
                          value={cancelReason}
                          onChange={(event) =>
                            setCancelReason(event.target.value)
                          }
                          maxLength={255}
                          rows={2}
                          placeholder="Ej. El cliente cambió de opinión"
                        />
                      </label>
                      <div>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => {
                            setCancelId(null);
                            setCancelReason("");
                          }}
                        >
                          Volver
                        </button>
                        <button
                          type="button"
                          className="button danger"
                          onClick={() => void cancel(order)}
                          disabled={busy === order.id || !cancelReason.trim()}
                        >
                          Confirmar cancelación
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {open && (
                  <div className="to-detail">
                    {!detail ? (
                      <p className="to-state">Cargando detalle…</p>
                    ) : (
                      <>
                        <ul className="to-items">
                          {detail.items?.map((item, index) => (
                            <li key={index}>
                              <span>
                                {item.quantity} × {item.name}
                              </span>
                              {item.notes && <small>{item.notes}</small>}
                              <strong>{money(item.line_total_dop)}</strong>
                            </li>
                          ))}
                        </ul>
                        <div className="to-history">
                          <strong>Historial</strong>
                          <ol>
                            {detail.history?.map((row, index) => (
                              <li key={index}>
                                <span>
                                  {statusLabel[row.status as Status] ||
                                    row.status}
                                </span>
                                <small>
                                  {orderTime(row.created_at)}
                                  {row.admin_name ? ` · ${row.admin_name}` : ""}
                                  {row.note ? ` · ${row.note}` : ""}
                                </small>
                              </li>
                            ))}
                          </ol>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
