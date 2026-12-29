import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  LogOut,
  MapPin,
  Minus,
  Plus,
  DoorOpen,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingBag,
  StickyNote,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
  Wifi,
  Copy,
  Check,
  Camera,
  MessageCircle,
  Star,
  Phone,
  Globe,
  Link2,
} from "lucide-react";
import "./tablemenu.css";
import {
  allergenLabel,
  autoText,
  getMenuI18n,
  itemTagLabel,
  tr,
  useAutoTranslations,
  type MenuLang,
} from "./menuExtras";

type Item = {
  id: number;
  name: string;
  description: string | null;
  price_dop: number | string | null;
  image_url: string | null;
  is_available?: number | string;
  tags?: string[];
  featured?: boolean;
};
type Category = { id: number; name: string; items: Item[] };
type Participant = {
  public_id: string;
  display_name: string;
  joined_at: string;
  expires_at?: string;
};
type Data = {
  page: {
    slug: string;
    title: string;
    subtitle: string | null;
    logo_url: string | null;
    cover_url: string | null;
    content?: {
      theme?: string;
      logo_style?: string;
      business_links?: {
        wifi_enabled?: boolean | number | string;
        wifi_network?: string;
        wifi_password?: string;
        links?: { label?: string; url?: string }[];
      };
    } | null;
    categories: Category[];
  };
  table: { public_id: string; label: string; zone: string | null; link: string };
  session: {
    public_id: string;
    started_at: string;
    participants: Participant[];
  } | null;
  me: Participant | null;
};
type JoinResult = {
  token: string;
  recovery_code: string;
  joined: boolean;
  participant: Participant;
  session: NonNullable<Data["session"]>;
};
type CartMode = "individual" | "shared";
type CartLine = {
  id: number;
  item_id: number | null;
  name: string;
  unit_price_dop: number;
  quantity: number;
  notes: string | null;
  line_total_dop: number;
  available: boolean;
  added_by: string | null;
};
type Cart = {
  id: number | null;
  mode: CartMode;
  status: string;
  items: CartLine[];
  count: number;
  subtotal_dop: number;
};
type Carts = Record<CartMode, Cart>;
type TableRequest = {
  id: number;
  type: "assistance" | "bill" | "close";
  scope: "individual" | "shared";
  note: string | null;
  status: "open" | "attended" | "cancelled";
  participant_name: string | null;
  created_at: string;
  attended_at: string | null;
};

type BillSummary = {
  individual: {
    participant_name: string;
    orders: number;
    items: number;
    total_dop: number;
  };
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

type Order = {
  order_number: string;
  status: string;
  mode: CartMode;
  subtotal_dop: number;
  total_dop: number;
  notes: string | null;
  created_at: string;
  cancel_reason?: string | null;
  items?: {
    name: string;
    quantity: number;
    notes?: string | null;
    line_total_dop: number;
  }[];
  history?: { status: string; created_at: string }[];
};

const orderStatusKey: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

function orderStatusText(status: string, lang: MenuLang) {
  const key = orderStatusKey[status];
  return key ? tr(lang, key) : status;
}

const orderSteps = ["pending", "accepted", "preparing", "ready", "delivered"];

function orderTime(value: string) {
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function money(value: number | string | null) {
  if (value === null || value === "") return "";
  return `RD$ ${Number(value).toLocaleString("es-DO", {
    minimumFractionDigits: 2,
  })}`;
}

function readToken(key: string) {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeToken(key: string, token: string) {
  try {
    if (token) window.localStorage.setItem(key, token);
    else window.localStorage.removeItem(key);
  } catch {
    /* el navegador puede bloquear el almacenamiento */
  }
}

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function call<T>(
  url: string,
  init: RequestInit = {},
  token = "",
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "X-Table-Token": token } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      data.message || "No se pudo completar la operación",
      response.status,
    );
  return data as T;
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

async function subscribeOrderPush(
  api: string,
  base: string,
  token: string,
  lang: MenuLang,
): Promise<boolean> {
  void api;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  try {
    const keyResponse = await fetch(`${base}/push/key`, {
      headers: token ? { "X-Table-Token": token } : {},
    });
    const key = await keyResponse.json().catch(() => ({}));
    if (!keyResponse.ok || !key.enabled || !key.publicKey) return false;
    const registration = await navigator.serviceWorker.register("/staff-sw.js");
    await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(String(key.publicKey)),
      });
    }
    const data = subscription.toJSON();
    if (!data.endpoint || !data.keys?.p256dh || !data.keys?.auth) return false;
    const saved = await fetch(`${base}/push/subscribe`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "X-Table-Token": token } : {}),
      },
      body: JSON.stringify({
        lang,
        subscription: {
          endpoint: data.endpoint,
          keys: { p256dh: data.keys.p256dh, auth: data.keys.auth },
        },
      }),
    });
    return saved.ok;
  } catch {
    return false;
  }
}

async function showOrderSystemNotification(
  title: string,
  body: string,
  tag: string,
  url: string,
) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options: NotificationOptions = {
    body,
    icon: "/brand-symbol.png",
    badge: "/brand-symbol.png",
    tag,
    data: { url },
    silent: false,
    vibrate: [300, 100, 300],
    renotify: true,
    timestamp: Date.now(),
  };
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.register("/staff-sw.js");
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    /* intenta con la API directa */
  }
  try {
    new Notification(title, options);
  } catch {
    /* el aviso de la página sigue funcionando */
  }
}

function playOrderChime() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const context = new Ctx();
    const play = (frequency: number, start: number) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + 0.28);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(context.currentTime + start);
      oscillator.stop(context.currentTime + start + 0.3);
    };
    play(880, 0);
    play(1175, 0.18);
    window.setTimeout(() => void context.close().catch(() => {}), 900);
  } catch {
    /* sin sonido disponible */
  }
}

function safeLinkUrl(value: unknown) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^javascript:/i.test(raw)) return "";
  if (/^(https?:|mailto:|tel:)/i.test(raw)) return raw;
  return `https://${raw.replace(/^\/+/, "")}`;
}

function businessLinkIcon(label: string, url: string) {
  const text = `${label} ${url}`.toLowerCase();
  if (text.includes("instagram")) return <Camera size={15} />;
  if (text.includes("whatsapp") || text.includes("wa.me"))
    return <MessageCircle size={15} />;
  if (
    text.includes("map") ||
    text.includes("llegar") ||
    text.includes("ubicac")
  )
    return <MapPin size={15} />;
  if (
    text.includes("reseñ") ||
    text.includes("opinion") ||
    text.includes("google")
  )
    return <Star size={15} />;
  if (text.includes("tel:") || text.includes("llama") || text.includes("phone"))
    return <Phone size={15} />;
  if (
    text.includes("facebook") ||
    text.includes("tiktok") ||
    text.includes("web") ||
    text.includes(".com")
  )
    return <Globe size={15} />;
  return <Link2 size={15} />;
}

export default function TableMenu({
  api,
  slug,
  code,
}: {
  api: string;
  slug: string;
  code: string;
}) {
  const storageKey = `enlazate:mesa:${slug}:${code}`;
  const base = `${api}/api/table/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState("");
  const [showRecoveryForm, setShowRecoveryForm] = useState(false);
  const [carts, setCarts] = useState<Carts | null>(null);
  const [cartMode, setCartMode] = useState<CartMode>("individual");
  const [cartOpen, setCartOpen] = useState(false);
  const [cartNote, setCartNote] = useState("");
  const [cartError, setCartError] = useState("");
  const [cartBusy, setCartBusy] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [sentOrder, setSentOrder] = useState<Order | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<TableRequest[]>([]);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestType, setRequestType] = useState<"assistance" | "bill">("assistance");
  const [requestScope, setRequestScope] = useState<"individual" | "shared">("individual");
  const [requestNote, setRequestNote] = useState("");
  const [bill, setBill] = useState<BillSummary | null>(null);
  const [billLoading, setBillLoading] = useState(false);
  const [billError, setBillError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [noteLineId, setNoteLineId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [orderAlert, setOrderAlert] = useState<{
    number: string;
    title: string;
    detail: string;
    status: string;
  } | null>(null);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [wifiCopied, setWifiCopied] = useState(false);
  const [notifyPermission, setNotifyPermission] = useState<
    NotificationPermission | "unsupported"
  >(
    typeof Notification !== "undefined"
      ? Notification.permission
      : "unsupported",
  );
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyNotice, setNotifyNotice] = useState("");
  const [langState, setLangState] = useState<MenuLang>(() => {
    try {
      const saved = window.localStorage.getItem(`enlazate:lang:${slug}`);
      if (saved === "es" || saved === "en") return saved;
    } catch {
      // Sin almacenamiento local disponible.
    }
    return (navigator.language || "es").toLowerCase().startsWith("en")
      ? "en"
      : "es";
  });
  const setLang = (next: MenuLang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(`enlazate:lang:${slug}`, next);
    } catch {
      // Sin almacenamiento local disponible.
    }
  };
  const orderStatusRef = useRef<Record<string, string>>({});
  const orderAlertTimer = useRef<number | undefined>(undefined);
  const langRef = useRef<MenuLang>("es");

  const load = useCallback(
    async (quiet = false) => {
      try {
        const payload = await call<Data>(base, {}, readToken(storageKey));
        setData(payload);
        setError("");
        return payload;
      } catch (reason) {
        if (!quiet)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudo abrir esta mesa",
          );
        throw reason;
      }
    },
    [base],
  );

  // Compara el estado nuevo con el anterior y avisa cuando el pedido avanza.
  const applyOrders = useCallback((next: Order[]) => {
    const previous = orderStatusRef.current;
    const changes = next.filter(
      (order) => previous[order.order_number] && previous[order.order_number] !== order.status,
    );
    orderStatusRef.current = Object.fromEntries(
      next.map((order) => [order.order_number, order.status]),
    );
    if (changes.length === 0) return;
    const last = changes[changes.length - 1];
    const langNow = langRef.current;
    const reason = last.cancel_reason ? `: ${last.cancel_reason}` : ".";
    const details: Record<string, string> = {
      accepted: tr(langNow, "El personal aceptó tu pedido."),
      preparing: tr(langNow, "Tu pedido está en preparación."),
      ready: tr(langNow, "Tu pedido está listo. El personal lo llevará a la mesa."),
      delivered: tr(langNow, "Tu pedido fue entregado. ¡Buen provecho!"),
      cancelled: `${tr(langNow, "Tu pedido fue cancelado")}${reason}`,
    };
    const title =
      langNow === "en"
        ? changes.length === 1
          ? last.status === "cancelled"
            ? `Your order #${last.order_number} changed status`
            : `Your order #${last.order_number} advanced`
          : `${changes.length} of your orders changed status`
        : changes.length === 1
          ? last.status === "cancelled"
            ? `Tu pedido #${last.order_number} cambió de estado`
            : `Tu pedido #${last.order_number} avanzó`
          : `${changes.length} de tus pedidos cambiaron de estado`;
    const detail =
      changes.length === 1
        ? `${orderStatusText(last.status, langNow)}. ${
            details[last.status] || ""
          }`.trim()
        : changes
            .map(
              (order) =>
                `#${order.order_number}: ${orderStatusText(order.status, langNow)}`,
            )
            .join(" · ");
    setOrderAlert({
      number: last.order_number,
      title,
      detail,
      status: last.status,
    });
    if (last.status === "ready") playOrderChime();
    if (
      document.visibilityState === "hidden" &&
      (last.status === "ready" || last.status === "cancelled")
    ) {
      const pushTitle =
        langNow === "en"
          ? `Order #${last.order_number} ${last.status === "ready" ? "is ready" : "was cancelled"}`
          : `Pedido #${last.order_number} ${last.status === "ready" ? "listo" : "cancelado"}`;
      const pushBody =
        last.status === "cancelled" && last.cancel_reason
          ? last.cancel_reason
          : details[last.status] || orderStatusText(last.status, langNow);
      void showOrderSystemNotification(
        pushTitle,
        pushBody,
        `table-order-${last.order_number}-${last.status}`,
        window.location.pathname,
      );
    }
    if (orderAlertTimer.current !== undefined)
      window.clearTimeout(orderAlertTimer.current);
    orderAlertTimer.current = window.setTimeout(
      () => setOrderAlert(null),
      9000,
    );
  }, []);

  useEffect(
    () => () => {
      if (orderAlertTimer.current !== undefined)
        window.clearTimeout(orderAlertTimer.current);
    },
    [],
  );

  const loadOrders = useCallback(async () => {
    try {
      const payload = await call<{ orders: Order[] }>(
        `${base}/orders`,
        {},
        readToken(storageKey),
      );
      setOrders(payload.orders || []);
      applyOrders(payload.orders || []);
    } catch {
      /* el seguimiento se reintenta en el próximo ciclo */
    }
  }, [base, storageKey, applyOrders]);

  const loadRequests = useCallback(async () => {
    try {
      const payload = await call<{ requests: TableRequest[] }>(
        `${base}/requests`,
        {},
        readToken(storageKey),
      );
      setRequests(payload.requests || []);
    } catch {
      /* el seguimiento se reintenta en el próximo ciclo */
    }
  }, [base, storageKey]);

  useEffect(() => {
    let cancelled = false;
    call<Data>(base, {}, readToken(storageKey))
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        if (readToken(storageKey) && !payload.me) {
          writeToken(storageKey, "");
          setRecovery("");
          setNotice(
            tr(
              langRef.current,
              !payload.session
                ? "La mesa se cerró. Gracias por tu visita."
                : "Tu participación caducó. Entra otra vez con tu nombre.",
            ),
          );
        }
        document.title = `${payload.table.label} · ${payload.page.title}`;
      })
      .catch((reason) => {
        if (!cancelled)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudo abrir esta mesa",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [base, storageKey]);

  // Termina la participación en este móvil: borra el token y los datos
  // locales, y deja la pantalla lista para entrar de nuevo.
  const endSession = useCallback(
    (closed: boolean) => {
      writeToken(storageKey, "");
      setRecovery("");
      setData((current) =>
        current
          ? { ...current, me: null, session: closed ? null : current.session }
          : current,
      );
      setCarts(null);
      setCartOpen(false);
      setBill(null);
      setRequestOpen(false);
      setSentOrder(null);
      setOrderAlert(null);
      setNotice(
        tr(
          langRef.current,
          closed
            ? "La mesa se cerró. Gracias por tu visita."
            : "Tu participación caducó por inactividad. Entra otra vez.",
        ),
      );
    },
    [storageKey],
  );

  // Confirma con el servidor si la sesión de la mesa sigue abierta. Si el
  // personal la cerró, limpia la sesión del móvil.
  const checkSession = useCallback(async () => {
    if (!readToken(storageKey)) return;
    try {
      const payload = await load(true);
      if (readToken(storageKey) && !payload.me) {
        endSession(!payload.session);
      }
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) endSession(false);
    }
  }, [endSession, load, storageKey]);

  // Pide pedidos y solicitudes juntos para actualizar la pantalla en vivo.
  const loadLive = useCallback(async () => {
    try {
      const payload = await call<{ orders: Order[]; requests: TableRequest[] }>(
        `${base}/live`,
        {},
        readToken(storageKey),
      );
      setOrders(payload.orders || []);
      applyOrders(payload.orders || []);
      setRequests(payload.requests || []);
    } catch (reason) {
      // 401 o 409: la mesa se cerró o la participación caducó. Se confirma
      // con el estado público para mostrar el aviso correcto.
      if (
        reason instanceof ApiError &&
        (reason.status === 401 || reason.status === 409)
      ) {
        await checkSession();
      }
      /* otros fallos se reintentan en el próximo ciclo */
    }
  }, [base, storageKey, applyOrders, checkSession]);

  // Mantiene la sesión y el seguimiento al día mientras la mesa está abierta.
  // Los pedidos y solicitudes se refrescan cada 4 s, sin recargar la página.
  useEffect(() => {
    if (!data?.me) return;
    const liveTimer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void loadLive();
    }, 4000);
    const sessionTimer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void checkSession();
    }, 20000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void loadLive();
        void checkSession();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(liveTimer);
      window.clearInterval(sessionTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [data?.me?.public_id, checkSession, loadLive]);

  const meId = data?.me?.public_id || "";

  // Si el cliente ya dio permiso, registra su móvil para recibir el aviso de
  // pedido listo aunque la pantalla esté bloqueada o la pestaña dormida.
  useEffect(() => {
    if (!meId || notifyPermission !== "granted") return;
    let active = true;
    void subscribeOrderPush(
      api,
      base,
      readToken(storageKey),
      langState,
    ).then((ok) => {
      if (active && ok) setNotifyNotice("");
    });
    return () => {
      active = false;
    };
  }, [api, base, langState, meId, notifyPermission, storageKey]);

  const enableOrderNotifications = async () => {
    if (!("Notification" in window)) {
      setNotifyNotice(tr(langRef.current, "No se pudieron activar los avisos."));
      window.setTimeout(() => setNotifyNotice(""), 5000);
      return;
    }
    setNotifyBusy(true);
    try {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setNotifyPermission(permission);
      if (permission === "granted") {
        await subscribeOrderPush(
          api,
          base,
          readToken(storageKey),
          langRef.current,
        );
        setNotifyNotice(tr(langRef.current, "Avisos activados"));
      } else {
        setNotifyNotice(
          tr(langRef.current, "No se pudieron activar los avisos."),
        );
      }
      window.setTimeout(() => setNotifyNotice(""), 5000);
    } catch {
      setNotifyNotice(tr(langRef.current, "No se pudieron activar los avisos."));
      window.setTimeout(() => setNotifyNotice(""), 5000);
    } finally {
      setNotifyBusy(false);
    }
  };

  const loadCarts = useCallback(async () => {
    try {
      const payload = await call<Carts>(
        `${base}/cart`,
        {},
        readToken(storageKey),
      );
      setCarts(payload);
      return payload;
    } catch {
      setCarts(null);
      return null;
    }
  }, [base, storageKey]);

  useEffect(() => {
    if (!meId) {
      setCarts(null);
      setCartOpen(false);
      setOrders([]);
      setRequests([]);
      setOrderAlert(null);
      orderStatusRef.current = {};
      return;
    }
    loadCarts();
    loadOrders();
    loadRequests();
  }, [meId, loadCarts, loadOrders, loadRequests]);

  const enter = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") || "");
    setBusy(true);
    setError("");
    try {
      const result = await call<JoinResult>(`${base}/session`, {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      writeToken(storageKey, result.token);
      setRecovery(result.recovery_code);
      setNotice(
        langRef.current === "en"
          ? result.joined
            ? `You joined the open table as ${result.participant.display_name}.`
            : `You opened the table as ${result.participant.display_name}.`
          : result.joined
            ? `Te uniste a la mesa abierta como ${result.participant.display_name}.`
            : `Abriste la mesa como ${result.participant.display_name}.`,
      );
      await load(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudiste entrar");
    } finally {
      setBusy(false);
    }
  };

  const recover = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await call<JoinResult>(`${base}/recover`, {
        method: "POST",
        body: JSON.stringify({
          name: String(form.get("name") || ""),
          code: String(form.get("code") || ""),
        }),
      });
      writeToken(storageKey, result.token);
      setShowRecoveryForm(false);
      setNotice(
        langRef.current === "en"
          ? `You recovered your session as ${result.participant.display_name}.`
          : `Recuperaste tu participación como ${result.participant.display_name}.`,
      );
      await load(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos verificarte");
    } finally {
      setBusy(false);
    }
  };

  const leaveDevice = () => {
    if (
      !window.confirm(
        tr(
          langRef.current,
          "¿Quitar este dispositivo de la mesa? Podrás volver con tu código de recuperación.",
        ),
      )
    )
      return;
    writeToken(storageKey, "");
    setRecovery("");
    setData((current) => (current ? { ...current, me: null } : current));
    setNotice(
      tr(
        langRef.current,
        "Dispositivo desconectado. Usa tu código de recuperación para volver.",
      ),
    );
  };

  const addItem = async (itemId: number) => {
    setAddingId(itemId);
    setCartError("");
    try {
      const result = await call<{ cart: Cart }>(
        `${base}/cart/items`,
        {
          method: "POST",
          body: JSON.stringify({ item_id: itemId, quantity: 1, mode: cartMode }),
        },
        readToken(storageKey),
      );
      setCarts((current) =>
        current ? { ...current, [cartMode]: result.cart } : current,
      );
      setNotice(
        langRef.current === "en"
          ? cartMode === "shared"
            ? "Added to the shared table cart."
            : "Added to your cart."
          : cartMode === "shared"
            ? "Agregado al carrito compartido de la mesa."
            : "Agregado a tu carrito.",
      );
    } catch (reason) {
      setCartError(
        reason instanceof Error ? reason.message : "No se pudo agregar el producto",
      );
      setCartOpen(true);
    } finally {
      setAddingId(null);
    }
  };

  const changeQuantity = async (line: CartLine, next: number) => {
    if (next < 1 || next > 20) return;
    setCartBusy(true);
    setCartError("");
    try {
      const result = await call<{ cart: Cart }>(
        `${base}/cart/items/${line.id}`,
        { method: "PATCH", body: JSON.stringify({ quantity: next }) },
        readToken(storageKey),
      );
      setCarts((current) =>
        current ? { ...current, [cartMode]: result.cart } : current,
      );
    } catch (reason) {
      setCartError(
        reason instanceof Error ? reason.message : "No se pudo cambiar la cantidad",
      );
    } finally {
      setCartBusy(false);
    }
  };

  const removeLine = async (line: CartLine) => {
    setCartBusy(true);
    setCartError("");
    try {
      const result = await call<{ cart: Cart }>(
        `${base}/cart/items/${line.id}`,
        { method: "DELETE" },
        readToken(storageKey),
      );
      setCarts((current) =>
        current ? { ...current, [cartMode]: result.cart } : current,
      );
    } catch (reason) {
      setCartError(
        reason instanceof Error ? reason.message : "No se pudo quitar el producto",
      );
    } finally {
      setCartBusy(false);
    }
  };

  const saveNote = async (line: CartLine, notes: string) => {
    setNoteBusy(true);
    setCartError("");
    try {
      const result = await call<{ cart: Cart }>(
        `${base}/cart/items/${line.id}`,
        { method: "PATCH", body: JSON.stringify({ notes }) },
        readToken(storageKey),
      );
      setCarts((current) =>
        current ? { ...current, [cartMode]: result.cart } : current,
      );
      setNoteLineId(null);
      setNoteDraft("");
    } catch (reason) {
      setCartError(
        reason instanceof Error ? reason.message : "No se pudo guardar la nota",
      );
    } finally {
      setNoteBusy(false);
    }
  };

  const submitCart = async () => {
    const cart = carts?.[cartMode];
    if (!cart || cart.items.length === 0) return;
    if (
      !window.confirm(
        langRef.current === "en"
          ? `Send the order for ${money(cart.subtotal_dop)}? You cannot change it after sending.`
          : `¿Enviar el pedido por ${money(cart.subtotal_dop)}? Después no se puede cambiar.`,
      )
    )
      return;
    setCartBusy(true);
    setCartError("");
    try {
      const result = await call<{ order: Order; duplicate: boolean }>(
        `${base}/cart/submit`,
        {
          method: "POST",
          body: JSON.stringify({ mode: cartMode, notes: cartNote }),
        },
        readToken(storageKey),
      );
      setSentOrder(result.order);
      setCartOpen(false);
      setCartNote("");
      setNotice(
        langRef.current === "en"
          ? `Order #${result.order.order_number} ${
              result.duplicate ? "was already sent" : "sent"
            }. The staff will confirm it.`
          : `Pedido #${result.order.order_number} ${
              result.duplicate ? "ya estaba enviado" : "enviado"
            }. El personal lo confirmará.`,
      );
      await loadCarts();
      await loadOrders();
    } catch (reason) {
      setCartError(
        reason instanceof Error ? reason.message : "No se pudo enviar el pedido",
      );
      await loadCarts();
    } finally {
      setCartBusy(false);
    }
  };

  const loadBill = useCallback(async () => {
    setBillLoading(true);
    setBillError("");
    try {
      setBill(await call<BillSummary>(`${base}/bill`, {}, readToken(storageKey)));
    } catch (reason) {
      setBillError(
        reason instanceof Error
          ? reason.message
          : "No se pudo calcular el consumo",
      );
    } finally {
      setBillLoading(false);
    }
  }, [base, storageKey]);

  const openRequest = (type: "assistance" | "bill") => {
    setRequestType(type);
    setRequestScope(type === "bill" ? "shared" : "individual");
    setRequestNote("");
    setRequestError("");
    setRequestOpen(true);
    if (type === "bill") void loadBill();
  };

  const sendRequest = async (
    type = requestType,
    scope = requestScope,
    note = requestNote,
  ) => {
    setRequestBusy(true);
    setRequestError("");
    try {
      const result = await call<{ request: TableRequest; duplicate: boolean }>(
        `${base}/requests`,
        { method: "POST", body: JSON.stringify({ type, scope, note }) },
        readToken(storageKey),
      );
      setRequestOpen(false);
      setRequestNote("");
      setNotice(
        langRef.current === "en"
          ? result.duplicate
            ? "There is already an open request for the staff."
            : type === "close"
              ? "Close requested. The staff must confirm it."
              : type === "bill"
                ? "Bill request sent. The staff is coming to the table."
                : "Notice sent. The staff is coming to the table."
          : result.duplicate
            ? "Ya hay una solicitud abierta para el personal."
            : type === "close"
              ? "Cierre solicitado. El personal debe confirmarlo."
              : type === "bill"
                ? "Pedido de cuenta enviado. El personal viene a la mesa."
                : "Aviso enviado. El personal viene a la mesa.",
      );
      await loadRequests();
    } catch (reason) {
      setRequestError(
        reason instanceof Error
          ? reason.message
          : "No se pudo enviar la solicitud",
      );
    } finally {
      setRequestBusy(false);
    }
  };

  const autoTexts: string[] = [];
  if (data && langState === "en") {
    const menuI18n = getMenuI18n(data.page.content);
    for (const category of data.page.categories) {
      if (!menuI18n.categories?.[String(category.id)]?.name_en?.trim())
        autoTexts.push(category.name);
      for (const item of category.items) {
        const meta = menuI18n.items?.[String(item.id)];
        if (!meta?.name_en?.trim()) autoTexts.push(item.name);
        if (item.description && !meta?.description_en?.trim())
          autoTexts.push(item.description);
      }
    }
    const rawLinks = data.page.content?.business_links?.links;
    if (Array.isArray(rawLinks))
      for (const link of rawLinks) {
        const label = String(link?.label || "").trim().slice(0, 40);
        if (label) autoTexts.push(label);
      }
    for (const cart of Object.values(carts || {}))
      for (const line of cart?.items || []) autoTexts.push(line.name);
    for (const order of orders)
      for (const item of order.items || []) autoTexts.push(item.name);
  }
  const autoTranslations = useAutoTranslations(
    api,
    autoTexts,
    langState === "en",
  );

  if (error && !data)
    return (
      <div className="tm-page tm-state">
        <div className="tm-state-card">
          <UtensilsCrossed size={26} />
          <h1>{tr(langState, "Mesa no disponible")}</h1>
          <p>{tr(langState, error)}</p>
          <p className="tm-hint">
            {tr(
              langState,
              "Pide ayuda al personal del restaurante para volver a entrar.",
            )}
          </p>
        </div>
      </div>
    );

  if (!data)
    return (
      <div className="tm-page tm-state">
        <div className="tm-state-card">
          <p className="tm-eyebrow">ENLÁZATE</p>
          <p>{tr(langState, "Cargando el menú…")}</p>
        </div>
      </div>
    );

  const { page, table, session, me } = data;
  const participants = session?.participants || [];
  const activeCart = carts?.[cartMode];
  const savedCount = activeCart?.count || 0;
  const needle = query.trim().toLowerCase();
  const matches = (text: string | null | undefined) =>
    (text || "").toLowerCase().includes(needle);
  const i18n = getMenuI18n(page.content);
  const allergensEnabled = i18n.allergens_enabled === true;
  const lang: MenuLang = langState;
  langRef.current = lang;
  const lineName = (name: string) =>
    lang === "en" ? autoText(autoTranslations, name) : name;
  const categoryName = (category: Category) =>
    lang === "en" && i18n.categories?.[String(category.id)]?.name_en?.trim()
      ? String(i18n.categories[String(category.id)].name_en)
      : lang === "en"
        ? autoText(autoTranslations, category.name)
        : category.name;
  const menuCategories = page.categories
    .map((category) => {
      const displayName = categoryName(category);
      const items = [...category.items]
        .sort(
          (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
        )
        .map((item) => {
        const meta = i18n.items?.[String(item.id)];
        const displayItemName =
          lang === "en" && meta?.name_en?.trim()
            ? meta.name_en
            : lang === "en"
              ? autoText(autoTranslations, item.name)
              : item.name;
        const displayDescription =
          lang === "en" && meta?.description_en?.trim()
            ? meta.description_en
            : lang === "en" && item.description
              ? autoText(autoTranslations, item.description)
              : item.description;
        const allergens = allergensEnabled
          ? Array.isArray(meta?.allergens)
            ? meta.allergens
            : []
          : [];
        return {
          ...item,
          displayName: displayItemName,
          displayDescription,
          allergens,
          tags: Array.isArray(meta?.tags) ? meta.tags : [],
          featured: Boolean(meta?.featured || item.featured),
        };
      });
      let filtered = items;
      if (needle) {
        const categoryMatches =
          matches(category.name) || matches(displayName);
        filtered = categoryMatches
          ? items
          : items.filter(
              (item) =>
                matches(item.name) ||
                matches(item.displayName) ||
                matches(item.description) ||
                matches(item.displayDescription),
            );
      }
      return { ...category, displayName, items: filtered };
    })
    .filter((category) => category.items.length > 0);
  const business = page.content?.business_links || {};
  const wifiEnabled =
    business.wifi_enabled === true ||
    business.wifi_enabled === 1 ||
    business.wifi_enabled === "1";
  const wifiNetwork = String(business.wifi_network || "").trim();
  const wifiPassword = String(business.wifi_password || "").trim();
  const showWifi = wifiEnabled && wifiNetwork.length > 0;
  const businessLinks = (Array.isArray(business.links) ? business.links : [])
    .map((link) => ({
      label: String(link?.label || "").trim().slice(0, 40),
      url: safeLinkUrl(link?.url),
    }))
    .filter((link) => link.label && link.url)
    .slice(0, 8);
  const hasBusinessLinks = showWifi || businessLinks.length > 0;
  const copyWifi = async () => {
    if (!wifiPassword) return;
    try {
      await navigator.clipboard.writeText(wifiPassword);
    } catch {
      const area = document.createElement("textarea");
      area.value = wifiPassword;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {
        // Sin portapapeles disponible; el texto queda visible en pantalla.
      }
      area.remove();
    }
    setWifiCopied(true);
    window.setTimeout(() => setWifiCopied(false), 2000);
  };

  const darkTheme = page.content?.theme === "dark";
  const circleLogo = page.content?.logo_style === "circle";

  return (
    <div className={`tm-page${darkTheme ? " theme-dark" : ""}`}>
      <header className="tm-hero">
        {page.cover_url && (
          <img className="tm-cover" src={page.cover_url} alt="" aria-hidden="true" />
        )}
        <div className="tm-hero-body">
          <div className="tm-brand-row">
            {page.logo_url ? (
              <img
                className={`tm-logo${circleLogo ? " is-circle" : ""}`}
                src={page.logo_url}
                alt={page.title}
              />
            ) : (
              <span className="tm-logo tm-logo-fallback">
                {page.title.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="tm-table-badge">
              <span>{table.label}</span>
              {table.zone && (
                <small>
                  <MapPin size={11} /> {table.zone}
                </small>
              )}
            </span>
          </div>
          <h1>{page.title}</h1>
          {page.subtitle && <p className="tm-subtitle">{page.subtitle}</p>}
          <div className="tm-lang-switch" role="group" aria-label="Idioma / Language">
            <button
              type="button"
              className={lang === "es" ? "is-active" : ""}
              aria-pressed={lang === "es"}
              onClick={() => setLang("es")}
            >
              ES
            </button>
            <button
              type="button"
              className={lang === "en" ? "is-active" : ""}
              aria-pressed={lang === "en"}
              onClick={() => setLang("en")}
            >
              EN
            </button>
          </div>
          {me && (
            <div className="tm-me-bar">
              <span className="tm-me-name">
                <ShieldCheck size={13} /> {me.display_name}
              </span>
              {notifyPermission === "granted" ? (
                <span className="tm-notify-on">
                  <Bell size={11} /> {tr(lang, "Avisos activados")}
                </span>
              ) : (
                notifyPermission !== "unsupported" && (
                  <button
                    type="button"
                    className="tm-notify-btn"
                    onClick={() => void enableOrderNotifications()}
                    disabled={notifyBusy}
                  >
                    <Bell size={12} /> {tr(lang, "Activar avisos de pedido")}
                  </button>
                )
              )}
              <button type="button" className="tm-me-leave" onClick={leaveDevice}>
                <LogOut size={12} /> {tr(lang, "Quitar dispositivo")}
              </button>
            </div>
          )}
          {me && notifyNotice && (
            <p className="tm-notify-notice">{notifyNotice}</p>
          )}
        </div>
      </header>

      {!me && (
        <section className="tm-gate">
          {notice && <p className="tm-gate-notice">{tr(lang, notice)}</p>}
          {error && <p className="tm-gate-error">{tr(lang, error)}</p>}
          {!showRecoveryForm ? (
            <form className="tm-gate-card" onSubmit={enter}>
              <p className="tm-eyebrow">{tr(lang, "SERVICIO EN MESA")}</p>
              <h2>
                {session
                  ? tr(lang, "Únete a la mesa")
                  : tr(lang, "Abre esta mesa para pedir")}
              </h2>
              <p className="tm-gate-text">
                {session
                  ? lang === "en"
                    ? `The table is open with ${participants.length} ${
                        participants.length === 1 ? "person" : "people"
                      }. Enter your name to join.`
                    : `La mesa está abierta con ${participants.length} ${
                        participants.length === 1 ? "persona" : "personas"
                      }. Escribe tu nombre para entrar.`
                  : tr(lang, "Escribe tu nombre. No necesitas cuenta, correo ni contraseña.")}
              </p>
              {participants.length > 0 && (
                <p className="tm-people">
                  <Users size={13} />{" "}
                  {participants.map((person) => person.display_name).join(", ")}
                </p>
              )}
              <label className="tm-field">
                {tr(lang, "Tu nombre")}
                <input
                  name="name"
                  required
                  maxLength={40}
                  autoComplete="given-name"
                  placeholder="Ej. Ana"
                />
              </label>
              <button className="tm-primary" disabled={busy}>
                {busy ? tr(lang, "Entrando…") : tr(lang, "Entrar a mi mesa")}{" "}
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="tm-link-button"
                onClick={() => {
                  setShowRecoveryForm(true);
                  setError("");
                }}
              >
                {tr(lang, "¿Ya estabas en la mesa? Recupera tu participación")}
              </button>
            </form>
          ) : (
            <form className="tm-gate-card" onSubmit={recover}>
              <p className="tm-eyebrow">{tr(lang, "RECUPERAR PARTICIPACIÓN")}</p>
              <h2>{tr(lang, "Entrar desde otro dispositivo")}</h2>
              <p className="tm-gate-text">
                {tr(lang, "Usa el nombre y el código de 6 dígitos que viste al entrar.")}
              </p>
              <label className="tm-field">
                {tr(lang, "Tu nombre")}
                <input name="name" required maxLength={40} placeholder="Ej. Ana" />
              </label>
              <label className="tm-field">
                {tr(lang, "Código de recuperación")}
                <input
                  name="code"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                />
              </label>
              <button className="tm-primary" disabled={busy}>
                {busy ? tr(lang, "Verificando…") : tr(lang, "Recuperar mi participación")}
              </button>
              <button
                type="button"
                className="tm-link-button"
                onClick={() => {
                  setShowRecoveryForm(false);
                  setError("");
                }}
              >
                {tr(lang, "Volver")}
              </button>
            </form>
          )}
        </section>
      )}

      {me && (
        <main className="tm-main">
          {notice && <p className="tm-gate-notice">{tr(lang, notice)}</p>}
          {notifyPermission !== "granted" &&
            notifyPermission !== "unsupported" && (
              <p className="tm-notify-hint">
                <Bell size={12} />{" "}
                {tr(
                  lang,
                  "Te avisamos cuando tu pedido esté listo, aunque tengas el móvil bloqueado.",
                )}
              </p>
            )}
          {recovery && (
            <div className="tm-recovery" role="status">
              <ClipboardCheck size={18} />
              <div>
                <strong>
                  {tr(lang, "Guarda tu código:")} {recovery}
                </strong>
                <p>
                  {tr(
                    lang,
                    "Te sirve para volver a tu participación desde otro teléfono. No lo compartas.",
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setRecovery("")}>
                {tr(lang, "Entendido")}
              </button>
            </div>
          )}
          {orderAlert && (
            <div
              className={`tm-order-alert ${orderAlert.status}`}
              role="status"
              aria-live="polite"
            >
              <CheckCircle2 size={20} />
              <div>
                <strong>{orderAlert.title}</strong>
                <p>{orderAlert.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => setOrderAlert(null)}
                                  aria-label={tr(lang, "Cerrar aviso del pedido")}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {sentOrder && (
            <div className="tm-order-sent" role="status">
              <CheckCircle2 size={20} />
              <div>
                <strong>
                  {lang === "en"
                    ? `Order #${sentOrder.order_number} sent`
                    : `Pedido #${sentOrder.order_number} enviado`}
                </strong>
                <p>
                  {sentOrder.items.length}{" "}
                  {sentOrder.items.length === 1
                    ? tr(lang, "producto")
                    : tr(lang, "productos")}{" "}
                  · {money(sentOrder.total_dop)} ·{" "}
                  {tr(lang, "Queda pendiente hasta que el personal lo acepte.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSentOrder(null)}
                aria-label={tr(lang, "Cerrar confirmación")}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {orders.length > 0 && (
            <section className="tm-orders">
              <h2>{tr(lang, "Tus pedidos")}</h2>
              {orders.map((order) => {
                const stepIndex = orderSteps.indexOf(order.status);
                return (
                  <article
                    className={`tm-order-card ${order.status}`}
                    key={order.order_number}
                  >
                    <div className="tm-order-top">
                      <strong>#{order.order_number}</strong>
                      <span className={`tm-order-status ${order.status}`}>
                        {orderStatusText(order.status, lang)}
                      </span>
                    </div>
                    <p className="tm-order-meta">
                      {order.mode === "shared"
                        ? tr(lang, "Compartido de la mesa")
                        : tr(lang, "Mi pedido")}{" "}
                      · {orderTime(order.created_at)} ·{" "}
                      {money(order.total_dop)}
                    </p>
                    <ul className="tm-order-items">
                      {(order.items || []).map((item, index) => (
                        <li key={index}>
                          <span>
                            {item.quantity} ×{" "}
                            {lang === "en"
                              ? autoText(autoTranslations, item.name)
                              : item.name}
                          </span>
                          {item.notes && <small>{item.notes}</small>}
                        </li>
                      ))}
                    </ul>
                    {order.status === "cancelled" ? (
                      <p className="tm-order-cancel">
                        {tr(lang, "Cancelado")}
                        {order.cancel_reason
                          ? `: ${order.cancel_reason}`
                          : "."}
                      </p>
                    ) : (
                      <ol className="tm-order-steps">
                        {orderSteps.map((step, index) => (
                          <li
                            key={step}
                            className={
                              index < stepIndex
                                ? "done"
                                : index === stepIndex
                                  ? "current"
                                  : ""
                            }
                          >
                            <i />
                            <span>{orderStatusText(step, lang)}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </article>
                );
              })}
            </section>
          )}
          <section className="tm-service">
            <button type="button" onClick={() => openRequest("assistance")}>
              <Bell size={16} /> {tr(lang, "Llamar al personal")}
            </button>
            <button type="button" onClick={() => openRequest("bill")}>
              <Receipt size={16} /> {tr(lang, "Pedir la cuenta")}
            </button>
          </section>
          {hasBusinessLinks && (
            <section className="tm-biz" aria-label={tr(lang, "Enlaces del negocio")}>
              <div className="tm-biz-head">
                <h2>{tr(lang, "Enlaces del negocio")}</h2>
                <small>{tr(lang, "Wi‑Fi y contacto")}</small>
              </div>
              <div className="tm-biz-row">
                {showWifi && (
                  <button
                    type="button"
                    className="tm-biz-chip wifi"
                    onClick={() => {
                      setWifiCopied(false);
                      setWifiOpen(true);
                    }}
                  >
                    <Wifi size={15} /> Wi‑Fi
                  </button>
                )}
                {businessLinks.map((link, index) => (
                  <a
                    key={`${link.label}-${index}`}
                    className="tm-biz-chip"
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {businessLinkIcon(link.label, link.url)}
                    {lang === "en"
                      ? tr(lang, autoText(autoTranslations, link.label))
                      : link.label}
                  </a>
                ))}
              </div>
            </section>
          )}
          {requests.filter((request) => request.status === "open").length >
            0 && (
            <div className="tm-request-list">
              {requests
                .filter((request) => request.status === "open")
                .map((request) => (
                  <p className="tm-request-open" key={request.id}>
                    <span>
                      {request.type === "bill"
                        ? tr(lang, "Cuenta pedida")
                        : request.type === "close"
                          ? tr(lang, "Cierre pedido")
                          : tr(lang, "Asistencia pedida")}
                    </span>
                    <small>
                      {request.scope === "shared"
                        ? tr(lang, "Toda la mesa")
                        : tr(lang, "Solo para ti")}{" "}
                      · {orderTime(request.created_at)}
                    </small>
                  </p>
                ))}
            </div>
          )}
          {requestOpen && (
            <div className="tm-request-card">
              <header>
                <strong>
                  {requestType === "bill"
                    ? tr(lang, "Pedir la cuenta")
                    : tr(lang, "Llamar al personal")}
                </strong>
                <button
                  type="button"
                  onClick={() => setRequestOpen(false)}
                  aria-label={tr(lang, "Cerrar solicitud")}
                >
                  <X size={16} />
                </button>
              </header>
              {requestType === "bill" && (
                <div className="tm-bill">
                  {billLoading ? (
                    <p className="tm-bill-state">
                      {tr(lang, "Calculando el consumo…")}
                    </p>
                  ) : billError ? (
                    <p className="tm-bill-state">{tr(lang, billError)}</p>
                  ) : bill ? (
                    <>
                      <div className="tm-bill-row">
                        <span>{tr(lang, "Tu consumo")}</span>
                        <strong>{money(bill.individual.total_dop)}</strong>
                        <small>
                          {bill.individual.orders}{" "}
                          {bill.individual.orders === 1
                            ? tr(lang, "pedido")
                            : tr(lang, "pedidos")}
                        </small>
                      </div>
                      <div className="tm-bill-row total">
                        <span>{tr(lang, "Total de la mesa")}</span>
                        <strong>{money(bill.table.total_dop)}</strong>
                        <small>
                          {bill.table.orders}{" "}
                          {bill.table.orders === 1
                            ? tr(lang, "pedido")
                            : tr(lang, "pedidos")}{" "}
                          · {bill.table.participants.length}{" "}
                          {bill.table.participants.length === 1
                            ? tr(lang, "persona")
                            : tr(lang, "personas")}
                        </small>
                      </div>
                      {(bill.table.participants.length > 0 ||
                        bill.table.shared_total_dop > 0) && (
                        <ul className="tm-bill-people">
                          {bill.table.participants.map((person) => (
                            <li key={person.name}>
                              <span>{person.name}</span>
                              <strong>{money(person.total_dop)}</strong>
                            </li>
                          ))}
                          {bill.table.shared_total_dop > 0 && (
                            <li className="shared">
                              <span>{tr(lang, "Pedidos compartidos")}</span>
                              <strong>
                                {money(bill.table.shared_total_dop)}
                              </strong>
                            </li>
                          )}
                        </ul>
                      )}
                      <p className="tm-bill-note">
                        <ShieldCheck size={12} /> {tr(lang, bill.note)}
                      </p>
                      {requests.some(
                        (request) =>
                          request.type === "close" && request.status === "open",
                      ) ? (
                        <p className="tm-close-pending">
                          <DoorOpen size={13} />{" "}
                          {tr(
                            lang,
                            "Cierre solicitado. Espera a que el personal lo confirme.",
                          )}
                        </p>
                      ) : (
                        <button
                          type="button"
                          className="tm-close-request"
                          onClick={() =>
                            void sendRequest("close", "shared", "")
                          }
                          disabled={requestBusy}
                        >
                          <DoorOpen size={14} />{" "}
                          {tr(lang, "Solicitar el cierre de la mesa")}
                        </button>
                      )}
                      {requestError && (
                        <p className="tm-gate-error">
                          {tr(lang, requestError)}
                        </p>
                      )}
                    </>
                  ) : null}
                </div>
              )}
              <p>{tr(lang, "¿Para quién es la solicitud?")}</p>
              <div className="tm-request-scope">
                <button
                  type="button"
                  className={requestScope === "individual" ? "is-active" : ""}
                  onClick={() => setRequestScope("individual")}
                >
                  {tr(lang, "Solo para mí")}
                </button>
                <button
                  type="button"
                  className={requestScope === "shared" ? "is-active" : ""}
                  onClick={() => setRequestScope("shared")}
                >
                  {tr(lang, "Toda la mesa")}
                </button>
              </div>
              <label className="tm-field">
                {tr(lang, "Nota (opcional)")}
                <textarea
                  value={requestNote}
                  onChange={(event) => setRequestNote(event.target.value)}
                  maxLength={255}
                  rows={2}
                  placeholder={tr(lang, "Ej. Traer la cuenta por separado")}
                />
              </label>
              {requestError && (
                <p className="tm-gate-error">{tr(lang, requestError)}</p>
              )}
              <button
                type="button"
                className="tm-primary"
                onClick={() => void sendRequest()}
                disabled={requestBusy}
              >
                {requestBusy ? tr(lang, "Enviando…") : tr(lang, "Enviar solicitud")}
              </button>
            </div>
          )}
          {cartError && !cartOpen && (
            <p className="tm-gate-error">{tr(lang, cartError)}</p>
          )}
          {page.categories.length === 0 && (
            <p className="tm-empty">
              {tr(lang, "El menú todavía no tiene productos.")}
            </p>
          )}
          {allergensEnabled && page.categories.length > 0 && (
            <p className="tm-allergen-note">
              {tr(lang, "Si tienes alguna alergia, avisa al personal.")}
            </p>
          )}
          {page.categories.length > 0 && (
            <div className="tm-menu-tools">
              <label className="tm-search">
                <Search size={15} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={tr(lang, "Buscar en el menú")}
                  aria-label={tr(lang, "Buscar en el menú")}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={tr(lang, "Limpiar búsqueda")}
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
              {!needle && (
                <div className="tm-cats" role="group" aria-label={tr(lang, "Categorías")}>
                  {page.categories.map((category) => (
                    <button
                      type="button"
                      key={category.id}
                      onClick={() =>
                        document
                          .getElementById(`tm-cat-${category.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                    >
                      {categoryName(category)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {needle && menuCategories.length === 0 && (
            <p className="tm-empty">
              {tr(lang, "No encontramos platos con")} “{query.trim()}”.{" "}
              {tr(lang, "Prueba otra palabra.")}
            </p>
          )}
          {menuCategories.map((category) => (
            <section
              className="tm-section"
              id={`tm-cat-${category.id}`}
              key={category.id}
            >
              <h2>{category.displayName}</h2>
              <ul>
                {category.items.map((item) => {
                  const soldOut =
                    item.is_available === 0 || item.is_available === "0";
                  const tags = Array.isArray(item.tags) ? item.tags : [];
                  return (
                  <li
                    key={item.id}
                    className={`tm-item${soldOut ? " sold-out" : ""}`}
                  >
                    {item.image_url && (
                      <img className="tm-item-image" src={item.image_url} alt="" />
                    )}
                    <div className="tm-item-text">
                      <div className="tm-item-top">
                        <strong>{item.displayName}</strong>
                        <div className="tm-item-actions">
                          <span className="tm-price">{money(item.price_dop)}</span>
                          {soldOut ? (
                            <span className="tm-soldout">
                              {tr(lang, "Agotado")}
                            </span>
                          ) : item.price_dop !== null ? (
                            <button
                              type="button"
                              className="tm-add"
                              onClick={() => addItem(item.id)}
                              disabled={addingId === item.id}
                              aria-label={`${tr(lang, "Agregar")} ${item.displayName}`}
                            >
                              {addingId === item.id ? (
                                <span className="tm-add-busy" />
                              ) : (
                                <Plus size={15} />
                              )}
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {(item.featured || tags.length > 0) && (
                        <div className="tm-item-badges">
                          {item.featured && (
                            <span className="tm-item-badge featured">
                              {tr(lang, "Destacado")}
                            </span>
                          )}
                          {tags.map((code) => (
                            <span
                              className={`tm-item-badge tag-${code}`}
                              key={code}
                            >
                              {itemTagLabel(code, lang)}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.displayDescription && (
                        <p>{item.displayDescription}</p>
                      )}
                      {item.allergens.length > 0 && (
                        <p className="tm-allergens">
                          <span>{tr(lang, "Alérgenos")}:</span>{" "}
                          {item.allergens
                            .map((code) => allergenLabel(code, lang))
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                  </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </main>
      )}

      {me && activeCart && savedCount > 0 && (
        <button
          type="button"
          className="tm-cart-bar"
          onClick={() => {
            setCartOpen(true);
            setCartError("");
            loadCarts();
          }}
        >
          <span className="tm-cart-bar-icon">
            <ShoppingBag size={17} />
            {savedCount}
          </span>
          <span className="tm-cart-bar-text">
            {cartMode === "shared"
              ? tr(lang, "Carrito de la mesa")
              : tr(lang, "Mi carrito")}
          </span>
          <strong>{money(activeCart.subtotal_dop)}</strong>
        </button>
      )}

      {me && wifiOpen && showWifi && (
        <div
          className="tm-cart-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setWifiOpen(false);
          }}
        >
          <div
            className="tm-cart-sheet tm-wifi-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Wi‑Fi"
          >
            <header className="tm-cart-head">
              <div>
                <p className="tm-eyebrow">{tr(lang, "ENLACES DEL NEGOCIO")}</p>
                <h2>Wi‑Fi</h2>
              </div>
              <button
                type="button"
                className="tm-cart-close"
                onClick={() => setWifiOpen(false)}
                aria-label={tr(lang, "Cerrar Wi‑Fi")}
              >
                <X size={18} />
              </button>
            </header>
            <div className="tm-wifi-box">
              <span className="tm-wifi-icon" aria-hidden="true">
                <Wifi size={20} />
              </span>
              <div className="tm-wifi-info">
                <small>{tr(lang, "Red")}</small>
                <strong>{wifiNetwork}</strong>
                {wifiPassword && (
                  <div className="tm-wifi-pass">
                    <code>{wifiPassword}</code>
                    <button type="button" onClick={() => void copyWifi()}>
                      {wifiCopied ? <Check size={14} /> : <Copy size={14} />}
                      {wifiCopied ? tr(lang, "Copiada") : tr(lang, "Copiar")}
                    </button>
                  </div>
                )}
              </div>
            </div>
            <p className="tm-wifi-hint">
              {tr(
                lang,
                "Abre los ajustes de Wi‑Fi de tu teléfono, elige la red y escribe la contraseña.",
              )}
            </p>
          </div>
        </div>
      )}

      {me && cartOpen && activeCart && (
        <div className="tm-cart-overlay">
          <div
            className="tm-cart-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={tr(lang, "Carrito")}
          >
            <header className="tm-cart-head">
              <div>
                <p className="tm-eyebrow">{tr(lang, "TU PEDIDO")}</p>
                <h2>{table.label}</h2>
              </div>
              <button
                type="button"
                className="tm-cart-close"
                onClick={() => setCartOpen(false)}
                aria-label={tr(lang, "Cerrar carrito")}
              >
                <X size={18} />
              </button>
            </header>

            <div className="tm-cart-modes" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={cartMode === "individual"}
                className={cartMode === "individual" ? "is-active" : ""}
                onClick={() => {
                  setCartMode("individual");
                  setCartError("");
                  setNoteLineId(null);
                  setNoteDraft("");
                }}
              >
                {tr(lang, "Mi carrito")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cartMode === "shared"}
                className={cartMode === "shared" ? "is-active" : ""}
                onClick={() => {
                  setCartMode("shared");
                  setCartError("");
                  setNoteLineId(null);
                  setNoteDraft("");
                }}
              >
                {tr(lang, "Compartido de la mesa")}
              </button>
            </div>
            <p className="tm-cart-hint">
              {cartMode === "shared"
                ? tr(lang, "Todos en la mesa ven y editan este carrito.")
                : tr(lang, "Solo tú ves y editas este carrito.")}
            </p>

            {activeCart.items.length === 0 ? (
              <p className="tm-cart-empty">
                {tr(lang, "Todavía no hay productos aquí.")}
              </p>
            ) : (
              <ul className="tm-cart-lines">
                {activeCart.items.map((line) => (
                  <li key={line.id} className="tm-cart-line">
                    <div className="tm-cart-line-text">
                      <strong>{lineName(line.name)}</strong>
                      <span>
                        {money(line.unit_price_dop)} {tr(lang, "c/u")} ·{" "}
                        {money(line.line_total_dop)}
                      </span>
                      {cartMode === "shared" && line.added_by && (
                        <small>
                          {tr(lang, "Agregado por")} {line.added_by}
                        </small>
                      )}
                      {!line.available && (
                        <small className="tm-cart-warning">
                          {tr(
                            lang,
                            "Este producto ya no está disponible. Quítalo para enviar el pedido.",
                          )}
                        </small>
                      )}
                      {noteLineId === line.id ? (
                        <div className="tm-line-note">
                          <textarea
                            value={noteDraft}
                            onChange={(event) =>
                              setNoteDraft(event.target.value)
                            }
                            maxLength={255}
                            rows={2}
                            autoFocus
                            placeholder={tr(lang, "Ej. Sin cebolla, bien cocido")}
                            aria-label={`${tr(lang, "Nota para")} ${lineName(line.name)}`}
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteLineId(null);
                                setNoteDraft("");
                              }}
                              disabled={noteBusy}
                            >
                              {tr(lang, "Cancelar")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void saveNote(line, noteDraft)}
                              disabled={noteBusy}
                            >
                              {noteBusy
                                ? tr(lang, "Guardando…")
                                : tr(lang, "Guardar nota")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {line.notes && (
                            <small className="tm-line-note-text">
                              <StickyNote size={10} /> {line.notes}
                            </small>
                          )}
                          <button
                            type="button"
                            className="tm-line-note-open"
                            onClick={() => {
                              setNoteLineId(line.id);
                              setNoteDraft(line.notes || "");
                            }}
                          >
                            {line.notes
                              ? tr(lang, "Editar nota")
                              : tr(lang, "Agregar nota")}
                          </button>
                        </>
                      )}
                    </div>
                    <div className="tm-qty">
                      <button
                        type="button"
                        onClick={() => changeQuantity(line, line.quantity - 1)}
                        disabled={cartBusy || line.quantity <= 1}
                        aria-label={`${tr(lang, "Quitar uno de")} ${lineName(line.name)}`}
                      >
                        <Minus size={13} />
                      </button>
                      <span>{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line, line.quantity + 1)}
                        disabled={cartBusy || line.quantity >= 20}
                        aria-label={`${tr(lang, "Agregar uno de")} ${lineName(line.name)}`}
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="tm-cart-remove"
                      onClick={() => removeLine(line)}
                      disabled={cartBusy}
                      aria-label={`${tr(lang, "Quitar")} ${lineName(line.name)} ${tr(lang, "del carrito")}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {activeCart.items.length > 0 && (
              <label className="tm-field">
                {tr(lang, "Nota para el personal (opcional)")}
                <textarea
                  value={cartNote}
                  onChange={(event) => setCartNote(event.target.value)}
                  maxLength={255}
                  rows={2}
                  placeholder={tr(lang, "Ej. Sin cebolla, traer todo junto")}
                />
              </label>
            )}

            {cartError && (
              <p className="tm-gate-error">{tr(lang, cartError)}</p>
            )}

            <div className="tm-cart-total">
              <span>{tr(lang, "Total")}</span>
              <strong>{money(activeCart.subtotal_dop)}</strong>
            </div>
            <button
              type="button"
              className="tm-primary"
              onClick={submitCart}
              disabled={
                cartBusy ||
                activeCart.items.length === 0 ||
                activeCart.items.some((line) => !line.available)
              }
            >
              {cartBusy
                ? tr(lang, "Enviando…")
                : `${tr(lang, "Enviar pedido")} · ${money(activeCart.subtotal_dop)}`}
            </button>
            <p className="tm-cart-note">
              {tr(
                lang,
                "El pedido queda pendiente hasta que el personal lo acepte. Los precios se confirman en el restaurante.",
              )}
            </p>
          </div>
        </div>
      )}

      <footer className="tm-footer">
        <span className="tm-footer-table">{table.label}</span>
        <span>{tr(lang, "Menú digital · ENLÁZATE")}</span>
      </footer>
    </div>
  );
}
