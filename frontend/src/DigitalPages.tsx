import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Globe2,
  Link2,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Wifi,
  X,
  Phone,
  Save,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  Building2,
  BarChart3,
  MousePointerClick,
  TrendingUp,
  Upload,
} from "lucide-react";
import "./digitalpages.css";
import "./digitalpagesmanagement.css";
import "./digitalpageform.css";
import TableManager from "./TableManager";
import { cleanUrl } from "./cleanUrl";
import { ALLERGENS, ITEM_TAGS, getMenuI18n, itemTagLabel } from "./menuExtras";

type PageType =
  | "menu"
  | "wifi"
  | "contact"
  | "reviews"
  | "maps"
  | "whatsapp"
  | "linktree"
  | "mall";
type PageFilter =
  | "all"
  | "menu"
  | "wifi"
  | "contact"
  | "links"
  | "linktree"
  | "private";
type PageLink = { label: string; url: string };
type BusinessLinks = {
  wifi_enabled?: boolean;
  wifi_network?: string;
  wifi_password?: string;
  links?: PageLink[];
};
type PageContent = Record<string, any>;
type MenuItem = {
  id: number;
  category_id: number;
  name: string;
  description: string | null;
  price_dop: number | string | null;
  image_url: string | null;
  sort_order: number;
  is_available: number | string;
  name_en?: string;
  description_en?: string;
  allergens?: string[];
  tags?: string[];
  featured?: boolean;
};
type MenuCategory = {
  id: number;
  page_id: number;
  name: string;
  name_en?: string;
  sort_order: number;
  is_active: number | string;
};
type DigitalPageRecord = {
  id: number;
  slug: string;
  page_type: PageType;
  title: string;
  subtitle: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  content: PageContent | string | null;
  is_public: number | string;
  created_at: string;
  category_count?: number | string;
  categories?: MenuCategory[];
  items?: MenuItem[];
};
type PageKind = {
  id: PageType;
  label: string;
  description: string;
  Icon: typeof Wifi;
};
const pageTypes: PageKind[] = [
  {
    id: "menu",
    label: "Menú digital",
    description: "Crea secciones y publica los productos de tu menú.",
    Icon: BookOpen,
  },
  {
    id: "wifi",
    label: "Acceso Wi-Fi",
    description: "Muestra la red y su contraseña.",
    Icon: Wifi,
  },
  {
    id: "contact",
    label: "Contacto",
    description: "Facilita llamadas y correos.",
    Icon: Phone,
  },
  {
    id: "reviews",
    label: "Reseñas",
    description: "Invita a tus clientes a opinar.",
    Icon: Star,
  },
  {
    id: "maps",
    label: "Ubicación",
    description: "Enlaza tu negocio en Maps.",
    Icon: MapPin,
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    description: "Abre una conversación directa.",
    Icon: MessageCircle,
  },
  {
    id: "linktree",
    label: "Enlaces",
    description: "Reúne todos tus links en una sola página.",
    Icon: Link2,
  },
  {
    id: "mall",
    label: "Directorio de locales",
    description: "Lista de restaurantes o locales con su logo y color.",
    Icon: Building2,
  },
];
const filters: { id: PageFilter; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "menu", label: "Menús" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "contact", label: "Contacto" },
  { id: "linktree", label: "Enlaces" },
  { id: "mall", label: "Locales" },
  { id: "links", label: "Enlaces externos" },
  { id: "private", label: "No públicas" },
];
const typeLabel: Record<PageType, string> = {
  menu: "Menú digital",
  wifi: "Acceso Wi-Fi",
  contact: "Contacto",
  reviews: "Reseñas",
  maps: "Ubicación",
  whatsapp: "WhatsApp",
  linktree: "Enlaces",
  mall: "Directorio de locales",
};

async function request<T = any>(
  api: string,
  path: string,
  options: RequestInit = {},
  csrf?: string,
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.message || "No se pudo completar la solicitud");
  return data as T;
}
function isPublic(page: DigitalPageRecord) {
  return page.is_public === 1 || page.is_public === "1";
}
function isEnabled(value: number | string) {
  return value === 1 || value === "1";
}
function normalize(value: string) {
  return value
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function pageContent(page: DigitalPageRecord): PageContent {
  if (typeof page.content === "string") {
    try {
      return JSON.parse(page.content) || {};
    } catch {
      return {};
    }
  }
  return page.content || {};
}
function pageKind(type: PageType) {
  return pageTypes.find((item) => item.id === type) || pageTypes[0];
}
function pageDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Fecha no disponible"
    : date.toLocaleDateString("es-DO", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}
async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    try {
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      if (!document.execCommand("copy")) {
        if (
          window.prompt(
            "No se pudo copiar automáticamente. Copia este enlace:",
            value,
          ) === null
        )
          throw new Error("No se copió el enlace.");
      }
    } finally {
      textarea.remove();
    }
  }
}

export default function DigitalPages({
  api,
  csrf,
}: {
  api: string;
  csrf?: string;
}) {
  const [items, setItems] = useState<DigitalPageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PageFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [manageId, setManageId] = useState<number | null>(null);
  const load = useCallback(() => {
    setLoading(true);
    setError("");
    request<{ items: DigitalPageRecord[] }>(api, "/api/admin/digital-pages")
      .then((data) => setItems(data.items || []))
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "No se pudieron cargar las páginas digitales",
        ),
      )
      .finally(() => setLoading(false));
  }, [api]);
  useEffect(() => {
    load();
  }, [load]);
  const counts = useMemo(
    () => ({
      all: items.length,
      menu: items.filter((page) => page.page_type === "menu").length,
      wifi: items.filter((page) => page.page_type === "wifi").length,
      contact: items.filter((page) => page.page_type === "contact").length,
      linktree: items.filter((page) => page.page_type === "linktree").length,
      mall: items.filter((page) => page.page_type === "mall").length,
      links: items.filter((page) =>
        ["reviews", "maps", "whatsapp"].includes(page.page_type),
      ).length,
      private: items.filter((page) => !isPublic(page)).length,
    }),
    [items],
  );
  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return items.filter((page) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "links"
          ? ["reviews", "maps", "whatsapp"].includes(page.page_type)
          : filter === "private"
            ? !isPublic(page)
            : page.page_type === filter);
      return (
        matchesFilter &&
        (!q ||
          normalize(
            `${page.title} ${page.subtitle || ""} ${page.slug} ${typeLabel[page.page_type]}`,
          ).includes(q))
      );
    });
  }, [filter, items, query]);
  const pageUrl = (page: DigitalPageRecord) =>
    `${window.location.origin}/p/${page.slug}`;
  const copyUrl = async (page: DigitalPageRecord) => {
    try {
      await copyText(pageUrl(page));
      setError("");
      setNotice(`Enlace de “${page.title}” copiado.`);
      window.setTimeout(() => setNotice(""), 3000);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo copiar el enlace. Comprueba los permisos del navegador.",
      );
    }
  };
  return (
    <section className="digital-pages">
      <div className="digital-pages-heading">
        <div>
          <p className="eyebrow">EXPERIENCIAS QR</p>
          <h1>Páginas digitales</h1>
          <p className="muted">
            Diseña y administra lo que tus clientes ven al abrir cada enlace.
          </p>
        </div>
        <div className="digital-pages-actions">
          <button
            type="button"
            className="icon-button digital-pages-refresh"
            onClick={load}
            disabled={loading}
            aria-label="Actualizar páginas"
            title="Actualizar páginas"
          >
            <RefreshCw size={17} />
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              setCreateOpen(true);
              setError("");
              setNotice("");
            }}
          >
            <Plus size={16} /> Crear página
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
          <Check size={16} />
          {notice}
        </div>
      )}
      <div className="digital-pages-callout">
        <span>
          <ShieldCheck size={18} />
        </span>
        <p>
          <strong>Crea y mantén cada experiencia al día.</strong> Administra
          páginas públicas, edita su contenido y usa sus enlaces como destino de
          códigos QR dinámicos.
        </p>
      </div>
      <div className="digital-pages-overview">
        <div className="digital-pages-metric">
          <span className="digital-pages-metric-icon blue">
            <Globe2 size={18} />
          </span>
          <div>
            <small>Páginas creadas</small>
            <strong>{loading ? "—" : counts.all}</strong>
          </div>
        </div>
        <div className="digital-pages-metric">
          <span className="digital-pages-metric-icon green">
            <Check size={18} />
          </span>
          <div>
            <small>Públicas</small>
            <strong>{loading ? "—" : items.filter(isPublic).length}</strong>
          </div>
        </div>
        <div className="digital-pages-metric">
          <span className="digital-pages-metric-icon violet">
            <BookOpen size={18} />
          </span>
          <div>
            <small>Menús digitales</small>
            <strong>{loading ? "—" : counts.menu}</strong>
          </div>
        </div>
        <div className="digital-pages-metric">
          <span className="digital-pages-metric-icon amber">
            <Link2 size={18} />
          </span>
          <div>
            <small>Contacto y enlaces</small>
            <strong>{loading ? "—" : counts.contact + counts.links}</strong>
          </div>
        </div>
      </div>
      <div className="digital-pages-list">
        <div className="digital-pages-list-heading">
          <div>
            <h2>Tu biblioteca de páginas</h2>
            <p>
              {loading
                ? "Cargando páginas…"
                : `${visible.length} ${visible.length === 1 ? "página" : "páginas"}`}
            </p>
          </div>
          <label className="digital-pages-search">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por título o enlace"
              aria-label="Buscar páginas digitales"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
              >
                <X size={15} />
              </button>
            )}
          </label>
        </div>
        <div
          className="digital-pages-filters"
          role="group"
          aria-label="Filtrar páginas"
        >
          {filters.map((item) => (
            <button
              type="button"
              key={item.id}
              className={filter === item.id ? "active" : ""}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
              <span>{counts[item.id]}</span>
            </button>
          ))}
        </div>
        {loading ? (
          <div className="digital-pages-loading">
            Cargando páginas digitales…
          </div>
        ) : visible.length === 0 ? (
          <div className="digital-pages-empty">
            <Globe2 size={27} />
            <strong>
              {items.length
                ? "No encontramos páginas"
                : "Aún no tienes páginas digitales"}
            </strong>
            <span>
              {items.length
                ? "Prueba con otra búsqueda o filtro."
                : "Crea una página y prepara el contenido que verán tus clientes."}
            </span>
            {items.length === 0 && (
              <button
                type="button"
                className="button"
                onClick={() => setCreateOpen(true)}
              >
                <Plus size={15} /> Crear primera página
              </button>
            )}
          </div>
        ) : (
          <div className="digital-pages-grid">
            {visible.map((page) => {
              const kind = pageKind(page.page_type);
              const Icon = kind.Icon;
              const content = pageContent(page);
              return (
                <article className="digital-page-card" key={page.id}>
                  <div className={`digital-page-card-icon ${page.page_type}`}>
                    <Icon size={20} />
                  </div>
                  <div className="digital-page-card-top">
                    <span
                      className={`digital-page-status ${isPublic(page) ? "public" : "private"}`}
                    >
                      <i />
                      {isPublic(page) ? "Pública" : "No pública"}
                    </span>
                    <span className="digital-page-kind">
                      {typeLabel[page.page_type]}
                    </span>
                  </div>
                  <h3>{page.title}</h3>
                  {page.subtitle && (
                    <p className="digital-page-subtitle">{page.subtitle}</p>
                  )}
                  {page.page_type === "menu" && (
                    <p className="digital-page-preview">
                      <BookOpen size={14} />
                      {Number(page.category_count || 0)} secciones en el menú
                    </p>
                  )}
                  {page.page_type === "wifi" && (
                    <p className="digital-page-preview">
                      <Wifi size={14} />
                      {content.network || "Red Wi-Fi sin configurar"}
                    </p>
                  )}
                  {page.page_type === "contact" && (
                    <p className="digital-page-preview">
                      <Phone size={14} />
                      {content.phone ||
                        content.email ||
                        "Datos de contacto sin configurar"}
                    </p>
                  )}
                  {["reviews", "maps", "whatsapp"].includes(page.page_type) && (
                    <p className="digital-page-preview">
                      <ExternalLink size={14} />
                      {content.url
                        ? "Enlace configurado"
                        : "Enlace sin configurar"}
                    </p>
                  )}
                  {page.page_type === "linktree" && (
                    <p className="digital-page-preview">
                      <Link2 size={14} />
                      {Array.isArray(content.links) ? content.links.length : 0}{" "}
                      enlaces configurados
                    </p>
                  )}
                  {page.page_type === "mall" && (
                    <p className="digital-page-preview">
                      <Building2 size={14} />
                      {Array.isArray(content.restaurants)
                        ? content.restaurants.length
                        : 0}{" "}
                      {Array.isArray(content.restaurants) &&
                      content.restaurants.length === 1
                        ? "local configurado"
                        : "locales configurados"}
                    </p>
                  )}
                  <div className="digital-page-card-link">
                    <span>ENLACE DE LA PÁGINA</span>
                    <code title={pageUrl(page)}>{pageUrl(page)}</code>
                  </div>
                  <div className="digital-page-card-footer">
                    <span>{pageDate(page.created_at)}</span>
                    <div>
                      <button
                        type="button"
                        className="digital-page-action manage"
                        onClick={() => {
                          setManageId(page.id);
                          setError("");
                        }}
                        aria-label={`Gestionar ${page.title}`}
                        title="Gestionar contenido"
                      >
                        <Edit3 size={15} />
                        <span>Gestionar</span>
                      </button>
                      {isPublic(page) && (
                        <a
                          className="digital-page-action"
                          href={pageUrl(page)}
                          aria-label={`Abrir ${page.title}`}
                          title="Vista pública"
                        >
                          <ExternalLink size={15} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="digital-page-action"
                        onClick={() => copyUrl(page)}
                        aria-label={`Copiar enlace de ${page.title}`}
                        title="Copiar enlace"
                      >
                        <Copy size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {createOpen && (
        <CreateDigitalPage
          api={api}
          csrf={csrf}
          onClose={() => setCreateOpen(false)}
          onDone={(page) => {
            setCreateOpen(false);
            void load();
            setManageId(page.id);
          }}
        />
      )}
      {manageId !== null && (
        <ManagePage
          api={api}
          csrf={csrf}
          pageId={manageId}
          pages={items}
          onClose={() => setManageId(null)}
          onUpdated={(updated) => {
            setItems((current) =>
              current.map((page) =>
                page.id === updated.id ? { ...page, ...updated } : page,
              ),
            );
          }}
          onDeleted={(deleted) => {
            setItems((current) =>
              current.filter((page) => page.id !== deleted.id),
            );
            setManageId(null);
            setNotice(`Se eliminó “${deleted.title}”.`);
          }}
        />
      )}
    </section>
  );
}

const ACCENT_PRESETS = [
  { label: "Turquesa", value: "#19aaa6" },
  { label: "Azul", value: "#0ea5e9" },
  { label: "Índigo", value: "#6366f1" },
  { label: "Ámbar", value: "#d97706" },
  { label: "Rojo", value: "#e0524d" },
  { label: "Verde", value: "#16a34a" },
  { label: "Marino", value: "#0c233f" },
  { label: "Rosa", value: "#be185d" },
];

async function uploadCroppedImage(
  api: string,
  csrf: string | undefined,
  file: File,
  kind: "logo" | "cover",
): Promise<string> {
  const targetWidth = kind === "logo" ? 600 : 1200;
  const targetHeight = kind === "logo" ? 600 : 630;
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("No se pudo leer la imagen"));
      element.src = bitmapUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la imagen");
    const scale = Math.max(
      targetWidth / image.naturalWidth,
      targetHeight / image.naturalHeight,
    );
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.drawImage(
      image,
      (targetWidth - drawWidth) / 2,
      (targetHeight - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob) throw new Error("No se pudo preparar la imagen");
    const form = new FormData();
    form.append("image", blob, kind === "logo" ? "logo.jpg" : "portada.jpg");
    const response = await fetch(`${api}/api/upload-image`, {
      method: "POST",
      headers: csrf ? { "X-CSRF-Token": csrf } : {},
      credentials: "include",
      body: form,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.url)
      throw new Error(data.message || "No se pudo subir la imagen");
    return cleanUrl(String(data.url));
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

function ImageUploadField({
  api,
  csrf,
  kind,
  label,
  value,
  onChange,
}: {
  api: string;
  csrf?: string;
  kind: "logo" | "cover";
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  useEffect(() => setPreviewFailed(false), [value]);
  const pick = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Elige una imagen (JPG, PNG o WebP).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const url = await uploadCroppedImage(api, csrf, file, kind);
      onChange(url);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "No se pudo subir la imagen",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="digital-image-field">
      <label>
        {label} <span className="optional">(opcional)</span>
        <input
          type="text"
          inputMode="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="https://… o /ruta"
        />
      </label>
      <div className="digital-image-field-row">
        {value && !previewFailed ? (
          <img
            className={`digital-image-preview ${kind}`}
            src={value}
            alt="Vista previa"
            onError={() => setPreviewFailed(true)}
          />
        ) : (
          <span className={`digital-image-preview placeholder ${kind}`}>
            {kind === "logo" ? "Logo" : "Portada"}
          </span>
        )}
        <label className="button secondary digital-image-upload">
          <Upload size={14} />
          {busy ? "Subiendo…" : "Subir y recortar"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void pick(file);
            }}
          />
        </label>
        {value && (
          <button
            type="button"
            className="digital-image-clear"
            onClick={() => onChange("")}
          >
            Quitar
          </button>
        )}
      </div>
      <small className="digital-image-hint">
        {kind === "logo"
          ? "Se recorta en cuadrado. También puedes pegar una URL."
          : "Se recorta en horizontal (1200 × 630). También puedes pegar una URL."}
      </small>
      {value && previewFailed && (
        <small className="digital-image-error">
          La imagen no carga. Revisa la URL o sube una imagen.
        </small>
      )}
      {error && <small className="digital-image-error">{error}</small>}
    </div>
  );
}

function BrandStyleEditor({
  content,
  onChange,
}: {
  content: PageContent;
  onChange: (key: string, value: string) => void;
}) {
  const current = String(content.accent_color || "").toLowerCase();
  const darkTheme = content.theme === "dark";
  const circleLogo = content.logo_style === "circle";
  return (
    <section className="brand-style-editor">
      <div className="digital-builder-heading">
        <div>
          <p className="eyebrow">IDENTIDAD DE MARCA</p>
          <h3>Color de acento</h3>
          <p>
            Cambia el color de botones, precios y tarjetas. Si lo dejas vacío se
            usa el color del tipo de página.
          </p>
        </div>
      </div>
      <div className="brand-accent-options">
        {ACCENT_PRESETS.map((preset) => (
          <button
            type="button"
            key={preset.value}
            className={current === preset.value ? "selected" : ""}
            aria-pressed={current === preset.value}
            onClick={() => onChange("accent_color", preset.value)}
            title={preset.label}
          >
            <span style={{ background: preset.value }} />
            {preset.label}
          </button>
        ))}
      </div>
      <div className="brand-accent-custom">
        <label>
          Color personalizado
          <input
            type="color"
            value={current || "#19aaa6"}
            onChange={(event) => onChange("accent_color", event.target.value)}
          />
        </label>
        <label>
          Código hexadecimal
          <input
            value={current}
            maxLength={7}
            placeholder="#19aaa6"
            onChange={(event) => {
              const value = event.target.value.trim();
              if (value === "" || /^#[0-9a-fA-F]{0,6}$/.test(value))
                onChange("accent_color", value);
            }}
          />
        </label>
        {current && (
          <button
            type="button"
            className="button secondary"
            onClick={() => onChange("accent_color", "")}
          >
            Usar color del tipo
          </button>
        )}
      </div>
      <div className="digital-builder-heading brand-theme-heading">
        <div>
          <p className="eyebrow">APARIENCIA</p>
          <h3>Tema y logo</h3>
          <p>
            Elige fondo claro u oscuro y si el logo se muestra circular y sin
            borde.
          </p>
        </div>
      </div>
      <div className="brand-accent-options" role="group" aria-label="Tema de la página">
        <button
          type="button"
          className={darkTheme ? "" : "selected"}
          aria-pressed={!darkTheme}
          onClick={() => onChange("theme", "")}
        >
          <span
            style={{ background: "#ffffff", boxShadow: "inset 0 0 0 1px #d5dce2" }}
          />
          Claro
        </button>
        <button
          type="button"
          className={darkTheme ? "selected" : ""}
          aria-pressed={darkTheme}
          onClick={() => onChange("theme", "dark")}
        >
          <span style={{ background: "#08262b" }} />
          Oscuro
        </button>
      </div>
      <div className="digital-publish-control">
        <div>
          <strong>Logo circular sin borde</strong>
          <small>Recorta el logo en círculo y quita el marco.</small>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={circleLogo}
          className={`digital-switch ${circleLogo ? "on" : ""}`}
          onClick={() => onChange("logo_style", circleLogo ? "" : "circle")}
          aria-label={
            circleLogo ? "Quitar estilo circular del logo" : "Logo circular sin borde"
          }
        >
          <span />
        </button>
      </div>
    </section>
  );
}

function CreateDigitalPage({
  api,
  csrf,
  onClose,
  onDone,
}: {
  api: string;
  csrf?: string;
  onClose: () => void;
  onDone: (page: DigitalPageRecord) => void;
}) {
  const [type, setType] = useState<PageType>("menu");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [fields, setFields] = useState({
    network: "",
    password: "",
    phone: "",
    email: "",
    url: "",
    address: "",
  });
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [content, setContent] = useState<PageContent>({});
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const setField = (key: keyof typeof fields, value: string) =>
    setFields((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const nextContent: PageContent = {};
    if (type === "wifi") {
      nextContent.network = fields.network.trim();
      nextContent.password = fields.password;
    }
    if (type === "contact") {
      nextContent.phone = fields.phone.trim();
      nextContent.email = fields.email.trim();
    }
    if (["reviews", "maps", "whatsapp"].includes(type))
      nextContent.url = fields.url.trim();
    if (type === "maps" && fields.address.trim())
      nextContent.address = fields.address.trim();
    if (content.accent_color) nextContent.accent_color = content.accent_color;
    try {
      const result = await request<{ id: number; slug: string }>(
        api,
        "/api/admin/digital-pages",
        {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            subtitle: subtitle.trim(),
            page_type: type,
            content: nextContent,
            logo_url: cleanUrl(logoUrl),
            cover_url: cleanUrl(coverUrl),
            is_public: published ? 1 : 0,
          }),
        },
        csrf,
      );
      onDone({
        id: result.id,
        slug: result.slug,
        page_type: type,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        logo_url: cleanUrl(logoUrl) || null,
        cover_url: cleanUrl(coverUrl) || null,
        content: nextContent,
        is_public: published ? 1 : 0,
        created_at: new Date().toISOString(),
      });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo crear la página digital",
      );
    } finally {
      setSaving(false);
    }
  };
  const selected = pageKind(type);
  const Icon = selected.Icon;
  return (
    <div className="modal-backdrop digital-pages-backdrop">
      <form
        className="modal digital-page-form"
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="digital-page-form-title"
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Cerrar formulario"
          disabled={saving}
        >
          <X size={18} />
        </button>
        <p className="eyebrow">NUEVA EXPERIENCIA</p>
        <h2 id="digital-page-form-title">Crear página digital</h2>
        <p className="digital-page-form-intro">
          Elige un formato y agrega los datos iniciales. Después podrás
          gestionar todo su contenido.
        </p>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <fieldset className="digital-page-type-picker">
          <legend>Tipo de página</legend>
          <div>
            {pageTypes.map((item) => (
              <button
                type="button"
                key={item.id}
                className={type === item.id ? "selected" : ""}
                aria-pressed={type === item.id}
                onClick={() => setType(item.id)}
              >
                <item.Icon size={17} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="digital-page-form-section">
          <strong>
            <Icon size={16} />
            {selected.label}
          </strong>
          <span>{selected.description}</span>
        </div>
        <label>
          Título
          <input
            required
            maxLength={190}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ej. Café La Esquina"
          />
        </label>
        <label>
          Descripción breve <span className="optional">(opcional)</span>
          <input
            maxLength={255}
            value={subtitle}
            onChange={(event) => setSubtitle(event.target.value)}
            placeholder="Una frase que describa esta página"
          />
        </label>
        <div className="digital-page-form-grid">
          <ImageUploadField
            api={api}
            csrf={csrf}
            kind="logo"
            label="Logo del negocio"
            value={logoUrl}
            onChange={setLogoUrl}
          />
          <ImageUploadField
            api={api}
            csrf={csrf}
            kind="cover"
            label="Imagen de portada"
            value={coverUrl}
            onChange={setCoverUrl}
          />
        </div>
        <BrandStyleEditor
          content={content}
          onChange={(key, value) =>
            setContent((current) => ({ ...current, [key]: value }))
          }
        />
        <label className="digital-page-publish-option">
          <input
            type="checkbox"
            checked={published}
            onChange={(event) => setPublished(event.target.checked)}
          />
          <span>Publicar al crear</span>
        </label>
        {type === "wifi" && (
          <div className="digital-page-form-grid">
            <label>
              Nombre de la red
              <input
                required
                value={fields.network}
                onChange={(event) => setField("network", event.target.value)}
                placeholder="Wi-Fi del negocio"
              />
            </label>
            <label>
              Contraseña
              <input
                value={fields.password}
                onChange={(event) => setField("password", event.target.value)}
                placeholder="Contraseña de la red"
              />
            </label>
          </div>
        )}
        {type === "contact" && (
          <div className="digital-page-form-grid">
            <label>
              Teléfono
              <input
                type="tel"
                required={!fields.email.trim()}
                value={fields.phone}
                onChange={(event) => setField("phone", event.target.value)}
                placeholder="+1 809 555 0100"
              />
            </label>
            <label>
              Correo electrónico
              <input
                type="email"
                required={!fields.phone.trim()}
                value={fields.email}
                onChange={(event) => setField("email", event.target.value)}
                placeholder="hola@minegocio.com"
              />
            </label>
          </div>
        )}
        {["reviews", "maps", "whatsapp"].includes(type) && (
          <label>
            {type === "reviews"
              ? "Enlace para reseñas"
              : type === "maps"
                ? "Enlace de Google Maps"
                : "Enlace de WhatsApp"}
            <input
              type="url"
              required
              value={fields.url}
              onChange={(event) => setField("url", event.target.value)}
                          placeholder={
              type === "whatsapp" ? "https://wa.me/18095550100" : "https://…"
            }
          />
        </label>
        )}
        {type === "maps" && (
          <label>
            Dirección <span className="optional">(opcional)</span>
            <input
              value={fields.address}
              onChange={(event) => setField("address", event.target.value)}
              placeholder="Calle, sector y ciudad"
            />
          </label>
        )}
        {type === "menu" && (
          <div className="digital-page-hint">
            <BookOpen size={16} />
            <span>
              Después de crear la página podrás agregar secciones y productos
              con descripción, imagen y precio.
            </span>
          </div>
        )}
        {type === "linktree" && (
          <div className="digital-page-hint">
            <Link2 size={16} />
            <span>
              Después de crear la página podrás agregar, ordenar y eliminar tus
              enlaces desde la lista de enlaces.
            </span>
          </div>
        )}
        {type === "mall" && (
          <div className="digital-page-hint">
            <Building2 size={16} />
            <span>
              Después de crear la página podrás agregar, ordenar y eliminar los
              locales con su logo y color.
            </span>
          </div>
        )}
        <div className="digital-page-form-hint">
          <Link2 size={15} />
          <span>
            Se generará un enlace público único que podrás abrir, copiar o usar
            como destino de un QR.
          </span>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="button secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </button>
          <button type="submit" className="button" disabled={saving}>
            {saving ? "Creando…" : "Crear página"} <Plus size={15} />
          </button>
        </div>
      </form>
    </div>
  );
}

function manageSnapshot(values: {
  title: string;
  subtitle: string;
  logoUrl: string;
  coverUrl: string;
  content: PageContent;
  published: boolean;
}) {
  return JSON.stringify([
    values.title,
    values.subtitle,
    values.logoUrl,
    values.coverUrl,
    values.content,
    values.published,
  ]);
}

function ManagePage({
  api,
  csrf,
  pageId,
  pages = [],
  onClose,
  onUpdated,
  onDeleted,
}: {
  api: string;
  csrf?: string;
  pageId: number;
  pages?: DigitalPageRecord[];
  onClose: () => void;
  onUpdated: (page: DigitalPageRecord) => void;
  onDeleted: (page: DigitalPageRecord) => void;
}) {
  const [page, setPage] = useState<DigitalPageRecord | null>(null);
  const [mallFocus, setMallFocus] = useState<{
    index: number;
    nonce: number;
  } | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [content, setContent] = useState<PageContent>({});
  const [published, setPublished] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [itemCategory, setItemCategory] = useState<number | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deletePageConfirm, setDeletePageConfirm] = useState(false);
  const [baseline, setBaseline] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await request<{ item: DigitalPageRecord }>(
        api,
        `/api/admin/digital-pages/${pageId}`,
      );
      const item = response.item;
      item.items = item.items || [];
      item.categories = item.categories || [];
      item.category_count = item.categories.length;
      const itemContent = pageContent(item);
      const itemPublished = isPublic(item);
      setPage(item);
      setTitle(item.title);
      setSubtitle(item.subtitle || "");
      setLogoUrl(item.logo_url || "");
      setCoverUrl(item.cover_url || "");
      setContent(itemContent);
      setPublished(itemPublished);
      setBaseline(
        manageSnapshot({
          title: item.title,
          subtitle: item.subtitle || "",
          logoUrl: item.logo_url || "",
          coverUrl: item.cover_url || "",
          content: itemContent,
          published: itemPublished,
        }),
      );
      onUpdated(item);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cargar la página digital",
      );
    } finally {
      setLoading(false);
    }
  }, [api, pageId]);
  useEffect(() => {
    void load();
  }, [load]);
  const pagePath = `/api/admin/digital-pages/${pageId}`;
  const savePage = async (event: FormEvent) => {
    event.preventDefault();
    if (!page) return;
    const nextContent = normalizePageContent(page.page_type, content);
    const nextLogo = cleanUrl(logoUrl);
    const nextCover = cleanUrl(coverUrl);
    if (page.page_type === "mall") {
      const list = Array.isArray(nextContent.restaurants)
        ? nextContent.restaurants
        : [];
      for (let index = 0; index < list.length; index++) {
        const local = list[index] || {};
        if (!local.name) {
          setMallFocus({ index, nonce: Date.now() });
          setError(`Escribe el nombre del local ${index + 1}.`);
          return;
        }
        if (!local.url) {
          setMallFocus({ index, nonce: Date.now() });
          setError(
            `Agrega el enlace del menú para “${local.name}” (local ${index + 1}).`,
          );
          return;
        }
        const localUrl = String(local.url || "");
        if (
          pages.length > 0 &&
          !/^https?:\/\//i.test(localUrl) &&
          !(localUrl.startsWith("/") && !localUrl.startsWith("/p/"))
        ) {
          const slug = localUrl
            .replace(/^\/p\//, "")
            .replace(/^\/+|\/+$/g, "");
          const target = pages.find((item) => item.slug === slug);
          if (!target) {
            setMallFocus({ index, nonce: Date.now() });
            setError(
              `El enlace de “${local.name}” apunta a una página que no existe. Usa el slug o elige una página de la lista.`,
            );
            return;
          }
          if (!isPublic(target)) {
            setMallFocus({ index, nonce: Date.now() });
            setError(
              `El enlace de “${local.name}” apunta a una página que no es pública.`,
            );
            return;
          }
        }
      }
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{
        content?: PageContent;
        logo_url?: string | null;
        cover_url?: string | null;
        warnings?: string[];
      }>(
        api,
        pagePath,
        {
          method: "PATCH",
          body: JSON.stringify({
            title: title.trim(),
            subtitle: subtitle.trim(),
            logo_url: nextLogo,
            cover_url: nextCover,
            content: nextContent,
            is_public: published ? 1 : 0,
          }),
        },
        csrf,
      );
      const savedContent =
        result && result.content && typeof result.content === "object"
          ? result.content
          : nextContent;
      const savedLogo =
        result && "logo_url" in result
          ? cleanUrl(String(result.logo_url || ""))
          : nextLogo;
      const savedCover =
        result && "cover_url" in result
          ? cleanUrl(String(result.cover_url || ""))
          : nextCover;
      const cleanTitle = title.trim();
      const cleanSubtitle = subtitle.trim();
      const updated = {
        ...page,
        title: cleanTitle,
        subtitle: cleanSubtitle || null,
        logo_url: savedLogo || null,
        cover_url: savedCover || null,
        content: savedContent,
        is_public: published ? 1 : 0,
      };
      setTitle(cleanTitle);
      setSubtitle(cleanSubtitle);
      setLogoUrl(savedLogo);
      setCoverUrl(savedCover);
      setContent(savedContent);
      setPage(updated);
      onUpdated(updated);
      setBaseline(
        manageSnapshot({
          title: cleanTitle,
          subtitle: cleanSubtitle,
          logoUrl: savedLogo,
          coverUrl: savedCover,
          content: savedContent,
          published,
        }),
      );
      const warnings = Array.isArray(result?.warnings)
        ? result.warnings.filter(Boolean)
        : [];
      setNotice(
        warnings.length
          ? `Cambios guardados. ${warnings.join(" ")}`
          : "Cambios de la página guardados.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudieron guardar los cambios",
      );
    } finally {
      setSaving(false);
    }
  };
  const addCategory = async (event: FormEvent) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) return;
    setAddingCategory(true);
    setError("");
    try {
      await request(
        api,
        `${pagePath}/categories`,
        { method: "POST", body: JSON.stringify({ name }) },
        csrf,
      );
      setCategoryName("");
      await load();
      setNotice("Sección añadida al menú.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo añadir la sección",
      );
    } finally {
      setAddingCategory(false);
    }
  };
  const updateCategory = async (
    category: MenuCategory,
    changes: Partial<MenuCategory>,
  ) => {
    setError("");
    try {
      await request(
        api,
        `${pagePath}/categories/${category.id}`,
        { method: "PATCH", body: JSON.stringify(changes) },
        csrf,
      );
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo actualizar la sección",
      );
    }
  };
  const moveCategory = async (index: number, direction: -1 | 1) => {
    const reordered = [...categories];
    const target = index + direction;
    if (target < 0 || target >= reordered.length) return;
    [reordered[index], reordered[target]] = [
      reordered[target],
      reordered[index],
    ];
    setError("");
    try {
      await request(
        api,
        `${pagePath}/categories/order`,
        {
          method: "PUT",
          body: JSON.stringify({
            ids: reordered.map((category) => category.id),
          }),
        },
        csrf,
      );
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo reordenar la sección",
      );
    }
  };
  const deleteCategory = async (category: MenuCategory) => {
    if (
      !window.confirm(
        `¿Eliminar la sección “${category.name}” y todos los productos que contiene?`,
      )
    )
      return;
    setError("");
    try {
      await request(
        api,
        `${pagePath}/categories/${category.id}`,
        { method: "DELETE" },
        csrf,
      );
      await load();
      setNotice("Sección y productos eliminados.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo eliminar la sección",
      );
    }
  };
  const saveItem = async (
    categoryId: number,
    itemData: Partial<MenuItem>,
    itemId?: number,
  ) => {
    const path = itemId
      ? `${pagePath}/categories/${categoryId}/items/${itemId}`
      : `${pagePath}/categories/${categoryId}/items`;
    await request(
      api,
      path,
      { method: itemId ? "PATCH" : "POST", body: JSON.stringify(itemData) },
      csrf,
    );
    setItemCategory(null);
    setEditingItem(null);
    await load();
    setNotice(itemId ? "Producto actualizado." : "Producto añadido al menú.");
  };
  const moveItem = async (
    categoryId: number,
    index: number,
    direction: -1 | 1,
  ) => {
    const reordered = menuItems.filter(
      (item) => item.category_id === categoryId,
    );
    const target = index + direction;
    if (target < 0 || target >= reordered.length) return;
    [reordered[index], reordered[target]] = [
      reordered[target],
      reordered[index],
    ];
    setError("");
    try {
      await request(
        api,
        `${pagePath}/categories/${categoryId}/items/order`,
        {
          method: "PUT",
          body: JSON.stringify({ ids: reordered.map((item) => item.id) }),
        },
        csrf,
      );
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo reordenar el producto",
      );
    }
  };
  const deleteItem = async (item: MenuItem) => {
    if (!page) return;
    if (!window.confirm(`¿Eliminar “${item.name}” del menú?`)) return;
    setError("");
    try {
      await request(
        api,
        `${pagePath}/categories/${item.category_id}/items/${item.id}`,
        { method: "DELETE" },
        csrf,
      );
      await load();
      setNotice("Producto eliminado del menú.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo eliminar el producto",
      );
    }
  };
  const deletePage = async () => {
    if (!page) return;
    setSaving(true);
    setError("");
    try {
      await request(api, pagePath, { method: "DELETE" }, csrf);
      onDeleted(page);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo eliminar la página",
      );
    } finally {
      setSaving(false);
    }
  };
  const categories = page?.categories || [];
  const menuItems = page?.items || [];
  const isMenu = page?.page_type === "menu";
  const isLinktree = page?.page_type === "linktree";
  const isMall = page?.page_type === "mall";
  const pageLinks: PageLink[] = Array.isArray(content.links)
    ? (content.links as PageLink[])
    : [];
  const setPageLinks = (next: PageLink[]) =>
    setContent((current) => ({ ...current, links: next }));
  const pageRestaurants: any[] = Array.isArray(content.restaurants)
    ? (content.restaurants as any[])
    : [];
  const setPageRestaurants = (next: any[]) =>
    setContent((current) => ({ ...current, restaurants: next }));
  const businessLinks: BusinessLinks =
    content.business_links && typeof content.business_links === "object"
      ? (content.business_links as BusinessLinks)
      : {};
  const dirty =
    !loading &&
    baseline !== "" &&
    manageSnapshot({ title, subtitle, logoUrl, coverUrl, content, published }) !==
      baseline;
  const closeManage = () => {
    if (
      dirty &&
      !window.confirm("Tienes cambios sin guardar. ¿Cerrar de todos modos?")
    )
      return;
    onClose();
  };
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  return (
    <div className="modal-backdrop digital-pages-backdrop digital-manage-backdrop">
      <section
        className="digital-manage-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="digital-manage-title"
      >
        <button
          type="button"
          className="modal-close"
          onClick={closeManage}
          aria-label="Cerrar gestión"
        >
          <X size={18} />
        </button>
        {loading ? (
          <div className="digital-manage-state">
            Cargando contenido de la página…
          </div>
        ) : !page ? (
          <div className="digital-manage-state">
            <strong>No se pudo abrir esta página</strong>
            {error && <p>{error}</p>}
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
            >
              Cerrar
            </button>
          </div>
        ) : (
          <>
            <div className="digital-manage-header">
              <p className="eyebrow">GESTIÓN DE CONTENIDO</p>
              <h2 id="digital-manage-title">{page.title}</h2>
              <div className="digital-manage-header-links">
                <span
                  className={`digital-page-status ${published ? "public" : "private"}`}
                >
                  <i />
                  {published ? "Pública" : "Borrador"}
                </span>
                <a
                  href={`${window.location.origin}/p/${page.slug}`}
                  onClick={(event) => {
                    if (
                      dirty &&
                      !window.confirm(
                        "Tienes cambios sin guardar. ¿Abrir la página de todos modos?",
                      )
                    )
                      event.preventDefault();
                  }}
                >
                  <ExternalLink size={13} /> Ver página
                </a>
              </div>
            </div>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="digital-pages-notice" role="status">
                <Check size={15} />
                {notice}
              </div>
            )}
            <form className="digital-manage-page-form" onSubmit={savePage}>
              <h3>Datos de la página</h3>
              <div className="digital-manage-two-col">
                <label>
                  Título
                  <input
                    required
                    maxLength={190}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>
                <label>
                  Descripción breve
                  <input
                    maxLength={255}
                    value={subtitle}
                    onChange={(event) => setSubtitle(event.target.value)}
                    placeholder="Opcional"
                  />
                </label>
                <ImageUploadField
                  api={api}
                  csrf={csrf}
                  kind="logo"
                  label="Logo del negocio"
                  value={logoUrl}
                  onChange={setLogoUrl}
                />
                <ImageUploadField
                  api={api}
                  csrf={csrf}
                  kind="cover"
                  label="Imagen de portada"
                  value={coverUrl}
                  onChange={setCoverUrl}
                />
              </div>
              <BrandStyleEditor
                content={content}
                onChange={(key, value) =>
                  setContent((current) => ({ ...current, [key]: value }))
                }
              />
              <ContentFields
                type={page.page_type}
                content={content}
                onChange={(key, value) =>
                  setContent((current) => ({ ...current, [key]: value }))
                }
              />
              {isMenu && (
                <BusinessLinksEditor
                  value={businessLinks}
                  onChange={(next) =>
                    setContent((current) => ({
                      ...current,
                      business_links: next,
                    }))
                  }
                />
              )}
              {isMenu && (
                <MenuTranslationsEditor
                  content={content}
                  onChange={(next) =>
                    setContent((current) => ({
                      ...current,
                      menu_i18n: next,
                    }))
                  }
                />
              )}
              {isLinktree && (
                <LinkListEditor links={pageLinks} onChange={setPageLinks} />
              )}
              {isMall && (
                <MallRestaurantEditor
                  restaurants={pageRestaurants}
                  onChange={setPageRestaurants}
                  api={api}
                  csrf={csrf}
                  pages={pages}
                  focus={mallFocus}
                />
              )}
              <div className="digital-publish-control">
                <div>
                  <strong>Publicar página</strong>
                  <small>
                    {published
                      ? "El enlace es visible para todos."
                      : "Solo administradores pueden verla en el panel."}
                  </small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={published}
                  className={`digital-switch ${published ? "on" : ""}`}
                  onClick={() => setPublished((value) => !value)}
                  aria-label={
                    published ? "Despublicar página" : "Publicar página"
                  }
                >
                  <span />
                </button>
              </div>
              <div className="digital-manage-save">
                <button type="submit" className="button" disabled={saving}>
                  {saving ? "Guardando…" : "Guardar cambios"} <Save size={15} />
                </button>
              </div>
            </form>
            <PageAnalytics api={api} pageId={pageId} />
            {isMenu && (
              <TableManager
                api={api}
                csrf={csrf}
                pageId={pageId}
                businessName={page.title}
                wifi={businessLinks}
              />
            )}
            {isMenu && (
              <section className="digital-menu-builder">
                <div className="digital-builder-heading">
                  <div>
                    <p className="eyebrow">EDITOR DE MENÚ</p>
                    <h3>Secciones y productos</h3>
                    <p>Ordena el contenido que aparecerá en el menú público.</p>
                  </div>
                  <span className="digital-builder-count">
                    {categories.length}{" "}
                    {categories.length === 1 ? "sección" : "secciones"} ·{" "}
                    {menuItems.length}{" "}
                    {menuItems.length === 1 ? "producto" : "productos"}
                  </span>
                </div>
                <form className="digital-add-category" onSubmit={addCategory}>
                  <label className="sr-only" htmlFor="new-menu-category">
                    Nombre de la sección
                  </label>
                  <input
                    id="new-menu-category"
                    maxLength={120}
                    required
                    value={categoryName}
                    onChange={(event) => setCategoryName(event.target.value)}
                    placeholder="Ej. Entradas, Platos principales…"
                  />
                  <button
                    className="button"
                    type="submit"
                    disabled={addingCategory || !categoryName.trim()}
                  >
                    <Plus size={15} />
                    {addingCategory ? "Añadiendo…" : "Añadir sección"}
                  </button>
                </form>
                {categories.length === 0 ? (
                  <div className="digital-builder-empty">
                    <BookOpen size={21} />
                    <strong>Empieza por crear una sección</strong>
                    <span>
                      Luego podrás añadir productos con descripción, precio e
                      imagen.
                    </span>
                  </div>
                ) : (
                  <div className="digital-category-list">
                    {categories.map((category, index) => {
                      const entries = menuItems.filter(
                        (item) => item.category_id === category.id,
                      );
                      return (
                        <article
                          className={`digital-category ${isEnabled(category.is_active) ? "" : "inactive"}`}
                          key={category.id}
                        >
                          <div className="digital-category-heading">
                            <div className="digital-category-order">
                              <button
                                type="button"
                                aria-label={`Subir ${category.name}`}
                                disabled={index === 0}
                                onClick={() => void moveCategory(index, -1)}
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Bajar ${category.name}`}
                                disabled={index === categories.length - 1}
                                onClick={() => void moveCategory(index, 1)}
                              >
                                <ArrowDown size={13} />
                              </button>
                            </div>
                            <label className="digital-category-name">
                              <span className="sr-only">Nombre de sección</span>
                              <input
                                key={`${category.id}-${category.name}`}
                                defaultValue={category.name}
                                maxLength={120}
                                onBlur={(event) => {
                                  const name = event.target.value.trim();
                                  if (name && name !== category.name)
                                    void updateCategory(category, { name });
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    event.currentTarget.blur();
                                  }
                                }}
                              />
                              <small>
                                {entries.length}{" "}
                                {entries.length === 1
                                  ? "producto"
                                  : "productos"}
                              </small>
                            </label>
                            <label className="digital-category-name digital-category-name-en">
                              <span className="sr-only">Nombre en inglés</span>
                              <input
                                key={`${category.id}-en-${category.name_en || ""}`}
                                defaultValue={category.name_en || ""}
                                maxLength={120}
                                placeholder="English name (optional)"
                                onBlur={(event) => {
                                  const nameEn = event.target.value.trim();
                                  if (nameEn !== (category.name_en || ""))
                                    void updateCategory(category, {
                                      name_en: nameEn,
                                    });
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    event.currentTarget.blur();
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              className={`digital-inline-toggle ${isEnabled(category.is_active) ? "enabled" : ""}`}
                              onClick={() =>
                                void updateCategory(category, {
                                  is_active: isEnabled(category.is_active)
                                    ? 0
                                    : 1,
                                })
                              }
                            >
                              {isEnabled(category.is_active)
                                ? "Visible"
                                : "Oculta"}
                            </button>
                            <button
                              type="button"
                              className="digital-icon-danger"
                              onClick={() => void deleteCategory(category)}
                              aria-label={`Eliminar sección ${category.name}`}
                              title="Eliminar sección y sus productos"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          {entries.length > 0 && (
                            <div className="digital-menu-items">
                              {entries.map((item, itemIndex) => (
                                <article
                                  className={`digital-menu-item ${isEnabled(item.is_available) ? "" : "unavailable"}`}
                                  key={item.id}
                                >
                                  {item.image_url ? (
                                    <img
                                      src={item.image_url}
                                      alt=""
                                      loading="lazy"
                                    />
                                  ) : (
                                    <span className="digital-menu-item-placeholder">
                                      <BookOpen size={15} />
                                    </span>
                                  )}
                                  <div className="digital-menu-item-info">
                                    <strong>{item.name}</strong>
                                    {(item.featured ||
                                      (item.tags || []).length > 0) && (
                                      <span className="digital-item-tags">
                                        {item.featured && (
                                          <em className="featured">Destacado</em>
                                        )}
                                        {(item.tags || []).map((code) => (
                                          <em key={code}>
                                            {itemTagLabel(code, "es")}
                                          </em>
                                        ))}
                                      </span>
                                    )}
                                    <small>
                                      {item.description || "Sin descripción"}
                                      {item.price_dop !== null &&
                                      item.price_dop !== ""
                                        ? ` · RD$ ${Number(item.price_dop).toLocaleString("es-DO", { minimumFractionDigits: 2 })}`
                                        : ""}
                                    </small>
                                  </div>
                                  <div className="digital-menu-item-actions">
                                    <button
                                      type="button"
                                      aria-label={`Subir ${item.name}`}
                                      disabled={itemIndex === 0}
                                      onClick={() =>
                                        void moveItem(
                                          category.id,
                                          itemIndex,
                                          -1,
                                        )
                                      }
                                    >
                                      <ArrowUp size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Bajar ${item.name}`}
                                      disabled={
                                        itemIndex === entries.length - 1
                                      }
                                      onClick={() =>
                                        void moveItem(category.id, itemIndex, 1)
                                      }
                                    >
                                      <ArrowDown size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className={`digital-item-visibility ${isEnabled(item.is_available) ? "enabled" : ""}`}
                                      onClick={() =>
                                        void request(
                                          api,
                                          `${pagePath}/categories/${category.id}/items/${item.id}`,
                                          {
                                            method: "PATCH",
                                            body: JSON.stringify({
                                              is_available: isEnabled(
                                                item.is_available,
                                              )
                                                ? 0
                                                : 1,
                                            }),
                                          },
                                          csrf,
                                        )
                                          .then(load)
                                          .catch((reason) =>
                                            setError(
                                              reason instanceof Error
                                                ? reason.message
                                                : "No se pudo cambiar la disponibilidad",
                                            ),
                                          )
                                      }
                                      aria-label={
                                        isEnabled(item.is_available)
                                          ? `Marcar ${item.name} como agotado`
                                          : `Marcar ${item.name} como disponible`
                                      }
                                      title={
                                        isEnabled(item.is_available)
                                          ? "Disponible · pulsa para marcar agotado"
                                          : "Agotado · pulsa para marcar disponible"
                                      }
                                    >
                                      {isEnabled(item.is_available) ? (
                                        <Eye size={14} />
                                      ) : (
                                        <EyeOff size={14} />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingItem(item)}
                                      aria-label={`Editar ${item.name}`}
                                    >
                                      <Edit3 size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="danger"
                                      onClick={() => void deleteItem(item)}
                                      aria-label={`Eliminar ${item.name}`}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </article>
                              ))}
                            </div>
                          )}
                          <button
                            type="button"
                            className="digital-add-item"
                            onClick={() => {
                              setItemCategory(category.id);
                              setEditingItem(null);
                            }}
                          >
                            <Plus size={14} /> Añadir producto a {category.name}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
            <div className="digital-manage-footer">
              <button
                type="button"
                className="digital-delete-page-link"
                onClick={() => setDeletePageConfirm(true)}
              >
                <Trash2 size={14} /> Eliminar página
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={onClose}
              >
                Cerrar gestión
              </button>
            </div>
            {deletePageConfirm && (
              <div className="digital-confirm-layer">
                <div
                  className="digital-confirm-card"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="delete-page-title"
                >
                  <span>
                    <Trash2 size={18} />
                  </span>
                  <h3 id="delete-page-title">¿Eliminar “{page.title}”?</h3>
                  <p>
                    Se eliminarán la página y todo su contenido. El enlace
                    dejará de estar disponible. Esta acción no se puede
                    deshacer.
                  </p>
                  {error && (
                    <div className="alert" role="alert">
                      {error}
                    </div>
                  )}
                  <div>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setDeletePageConfirm(false)}
                      disabled={saving}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="button danger"
                      onClick={() => void deletePage()}
                      disabled={saving}
                    >
                      {saving ? "Eliminando…" : "Eliminar página"}{" "}
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}
            {itemCategory !== null && (
              <MenuItemForm
                category={
                  categories.find((category) => category.id === itemCategory)!
                }
                onClose={() => setItemCategory(null)}
                onSave={(data) => saveItem(itemCategory, data)}
              />
            )}
            {editingItem && (
              <MenuItemForm
                category={
                  categories.find(
                    (category) => category.id === editingItem.category_id,
                  )!
                }
                item={editingItem}
                onClose={() => setEditingItem(null)}
                onSave={(data) =>
                  saveItem(editingItem.category_id, data, editingItem.id)
                }
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}

type PageAnalyticsData = {
  days: number;
  views: { total: number; unique: number };
  clicks: { total: number; unique: number };
  ctr: number;
  by_day: { day: string; views: number | string; clicks: number | string }[];
  top_targets: { label: string; type: string; total: number | string }[];
  last_view: string | null;
};

const clickTypeLabel: Record<string, string> = {
  link: "Enlace",
  cta: "Botón",
  copy: "Copiar",
  section: "Sección",
  share: "Compartir",
  social: "Red social",
  call: "Llamada",
  email: "Correo",
};

function analyticsSeries(data: PageAnalyticsData) {
  const map = new Map<string, { views: number; clicks: number }>();
  data.by_day.forEach((row) => {
    map.set(String(row.day).slice(0, 10), {
      views: Number(row.views) || 0,
      clicks: Number(row.clicks) || 0,
    });
  });
  const series: {
    key: string;
    label: string;
    views: number;
    clicks: number;
  }[] = [];
  const today = new Date();
  for (let offset = data.days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const found = map.get(key);
    series.push({
      key,
      label: date.toLocaleDateString("es-DO", {
        day: "numeric",
        month: "short",
      }),
      views: found?.views || 0,
      clicks: found?.clicks || 0,
    });
  }
  return series;
}

function PageAnalytics({ api, pageId }: { api: string; pageId: number }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<PageAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setLoading(true);
    setError("");
    request<PageAnalyticsData>(
      api,
      `/api/admin/digital-pages/${pageId}/analytics?days=${days}`,
    )
      .then(setData)
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "No se pudo cargar el rendimiento de la página",
        ),
      )
      .finally(() => setLoading(false));
  }, [api, pageId, days]);
  useEffect(() => {
    void load();
  }, [load]);
  const series = useMemo(() => (data ? analyticsSeries(data) : []), [data]);
  const max = Math.max(
    ...series.map((point) => Math.max(point.views, point.clicks)),
    1,
  );
  const viewTotal = data?.views.total || 0;
  const clickTotal = data?.clicks.total || 0;
  const step = Math.max(1, Math.ceil(series.length / 6));
  return (
    <section className="digital-analytics">
      <div className="digital-analytics-head">
        <div>
          <p className="eyebrow">RENDIMIENTO</p>
          <h3>Vistas y clics</h3>
          <p>Actividad registrada en esta página digital.</p>
        </div>
        <div className="digital-analytics-actions">
          <div
            className="digital-analytics-range"
            role="group"
            aria-label="Periodo de analítica"
          >
            {[7, 30, 90].map((value) => (
              <button
                type="button"
                key={value}
                className={days === value ? "active" : ""}
                aria-pressed={days === value}
                onClick={() => setDays(value)}
              >
                {value} días
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={load}
            disabled={loading}
            aria-label="Actualizar rendimiento"
            title="Actualizar rendimiento"
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="digital-analytics-metrics">
        <div>
          <span className="blue">
            <BarChart3 size={15} />
          </span>
          <small>Vistas</small>
          <strong>{loading && !data ? "—" : viewTotal}</strong>
        </div>
        <div>
          <span className="green">
            <Globe2 size={15} />
          </span>
          <small>Visitantes únicos</small>
          <strong>{loading && !data ? "—" : data?.views.unique || 0}</strong>
        </div>
        <div>
          <span className="violet">
            <MousePointerClick size={15} />
          </span>
          <small>Clics</small>
          <strong>{loading && !data ? "—" : clickTotal}</strong>
        </div>
        <div>
          <span className="amber">
            <TrendingUp size={15} />
          </span>
          <small>Clics por vista</small>
          <strong>{loading && !data ? "—" : `${data?.ctr || 0}%`}</strong>
        </div>
      </div>
      <div className="digital-analytics-legend">
        <span>
          <i className="views" /> Vistas
        </span>
        <span>
          <i className="clicks" /> Clics
        </span>
      </div>
      <div className="digital-analytics-chart">
        {series.map((point, index) => (
          <div
            className="digital-analytics-col"
            key={point.key}
            title={`${point.label}: ${point.views} vistas · ${point.clicks} clics`}
          >
            <div>
              <i
                className="views"
                style={{
                  height: point.views
                    ? `${Math.max(4, (point.views / max) * 100)}%`
                    : "0%",
                }}
              />
              <i
                className="clicks"
                style={{
                  height: point.clicks
                    ? `${Math.max(4, (point.clicks / max) * 100)}%`
                    : "0%",
                }}
              />
            </div>
            <small>{days <= 7 || index % step === 0 ? point.label : ""}</small>
          </div>
        ))}
        {!loading && data && viewTotal === 0 && clickTotal === 0 && (
          <p className="digital-analytics-chart-empty">
            Sin visitas en este periodo.
          </p>
        )}
      </div>
      <div className="digital-analytics-targets">
        <div>
          <h4>Qué están abriendo</h4>
          <p>Objetivos con más clics en el periodo.</p>
        </div>
        {data && data.top_targets.length > 0 ? (
          <ol>
            {data.top_targets.map((target) => (
              <li key={`${target.type}-${target.label}`}>
                <span>{clickTypeLabel[target.type] || "Clic"}</span>
                <strong>{target.label}</strong>
                <b>{Number(target.total)}</b>
              </li>
            ))}
          </ol>
        ) : (
          <p className="digital-analytics-empty">
            {loading
              ? "Cargando actividad…"
              : viewTotal === 0 && clickTotal === 0
                ? "Aún no hay actividad en este periodo. Comparte el enlace o úsalo como destino de un QR."
                : "Todavía no se han registrado clics en este periodo."}
          </p>
        )}
      </div>
    </section>
  );
}

function ContentFields({
  type,
  content,
  onChange,
}: {
  type: PageType;
  content: PageContent;
  onChange: (key: string, value: string) => void;
}) {
  if (type === "menu")
    return (
      <>
        <p className="digital-content-note">
          <BookOpen size={15} />
          El contenido del menú se administra abajo en Secciones y productos.
        </p>
        <div className="digital-content-fields">
          <label>
            Nota del menú <span className="optional">(opcional)</span>
            <input
              value={content.menu_note || ""}
              maxLength={190}
              onChange={(event) => onChange("menu_note", event.target.value)}
              placeholder="Ej. No incluye impuestos"
            />
          </label>
          <label>
            Nota del menú en inglés <span className="optional">(opcional)</span>
            <input
              value={content.menu_note_en || ""}
              maxLength={190}
              onChange={(event) => onChange("menu_note_en", event.target.value)}
              placeholder="Ej. Taxes not included"
            />
          </label>
        </div>
      </>
    );
  if (type === "linktree")
    return (
      <p className="digital-content-note">
        <Link2 size={15} />
        Los enlaces se administran abajo en Lista de enlaces.
      </p>
    );
  if (type === "mall")
    return (
      <p className="digital-content-note">
        <Building2 size={15} />
        Los locales se administran abajo en Directorio de locales.
      </p>
    );
  if (type === "wifi")
    return (
      <div className="digital-content-fields">
        <label>
          Nombre de la red Wi-Fi
          <input
            value={content.network || ""}
            onChange={(event) => onChange("network", event.target.value)}
            placeholder="Wi-Fi del negocio"
          />
        </label>
        <label>
          Contraseña
          <input
            value={content.password || ""}
            onChange={(event) => onChange("password", event.target.value)}
            placeholder="Contraseña de acceso"
          />
        </label>
      </div>
    );
  if (type === "contact")
    return (
      <div className="digital-content-fields">
        <label>
          Teléfono
          <input
            type="tel"
            value={content.phone || ""}
            onChange={(event) => onChange("phone", event.target.value)}
            placeholder="+1 809 555 0100"
          />
        </label>
        <label>
          Correo electrónico
          <input
            type="email"
            value={content.email || ""}
            onChange={(event) => onChange("email", event.target.value)}
            placeholder="hola@minegocio.com"
          />
        </label>
      </div>
    );
  const title =
    type === "reviews"
      ? "Enlace para reseñas"
      : type === "maps"
        ? "Enlace de Google Maps"
        : "Enlace de WhatsApp";
  return (
    <div className="digital-content-fields">
      <label>
        {title}
        <input
          type="url"
          value={content.url || ""}
          onChange={(event) => onChange("url", event.target.value)}
          placeholder={
            type === "whatsapp" ? "https://wa.me/18095550100" : "https://…"
          }
        />
      </label>
      {type === "maps" && (
        <label>
          Dirección <span className="optional">(opcional)</span>
          <input
            value={content.address || ""}
            onChange={(event) => onChange("address", event.target.value)}
            placeholder="Calle, sector y ciudad"
          />
        </label>
      )}
    </div>
  );
}

function localInitials(value: string) {
  const text = value.trim();
  if (!text) return "?";
  return (
    text
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0] || "")
      .join("") || "?"
  ).toUpperCase();
}

function normalizePageContent(type: PageType, content: PageContent): PageContent {
  if (type !== "mall") return content;
  const list = Array.isArray(content.restaurants) ? content.restaurants : [];
  return {
    ...content,
    restaurants: list.map((item: any) => {
      const local = item && typeof item === "object" ? item : {};
      return {
        ...local,
        name: String(local.name || "").trim(),
        description: String(local.description || "").trim(),
        place: String(local.place || "").trim(),
        url: cleanUrl(String(local.url || "")),
        logo_url: cleanUrl(String(local.logo_url || "")),
        accent_color: String(local.accent_color || "").trim(),
      };
    }),
  };
}

function MallRestaurantEditor({
  restaurants,
  onChange,
  api,
  csrf,
  pages = [],
  focus,
}: {
  restaurants: any[];
  onChange: (next: any[]) => void;
  api: string;
  csrf?: string;
  pages?: DigitalPageRecord[];
  focus?: { index: number; nonce: number } | null;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [brokenLogos, setBrokenLogos] = useState<string[]>([]);
  const focusNonce = focus?.nonce;
  useEffect(() => {
    if (!focus || focusNonce === undefined) return;
    setOpenIndex(focus.index);
    window.setTimeout(() => {
      document
        .getElementById(`mall-local-${focus.index}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 60);
  }, [focusNonce]);
  const linkablePages = pages.filter(
    (page) => page.page_type !== "mall" && isPublic(page),
  );
  const update = (index: number, key: string, value: any) =>
    onChange(
      restaurants.map((restaurant, position) =>
        position === index ? { ...restaurant, [key]: value } : restaurant,
      ),
    );
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= restaurants.length) return;
    const next = [...restaurants];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
    setOpenIndex((current) => {
      if (current === index) return target;
      if (current === target) return index;
      return current;
    });
  };
  const duplicate = (index: number) => {
    const source = restaurants[index] || {};
    const next = [...restaurants];
    next.splice(index + 1, 0, {
      ...source,
      name: source.name ? `${source.name} (copia)` : "",
    });
    onChange(next);
    setOpenIndex(index + 1);
  };
  const remove = (index: number) => {
    const local = restaurants[index] || {};
    if (
      String(local.name || "").trim() &&
      !window.confirm(`¿Quitar “${local.name}” del directorio?`)
    )
      return;
    onChange(restaurants.filter((_, position) => position !== index));
    setOpenIndex((current) => {
      if (current === null || current === index) return null;
      return current > index ? current - 1 : current;
    });
  };
  const add = () => {
    onChange([
      ...restaurants,
      {
        name: "",
        description: "",
        place: "",
        url: "",
        logo_url: "",
        accent_color: "",
      },
    ]);
    setOpenIndex(restaurants.length);
  };
  const pending = restaurants.filter(
    (restaurant) =>
      !String(restaurant?.name || "").trim() ||
      !String(restaurant?.url || "").trim(),
  ).length;
  return (
    <section className="mall-restaurant-editor" id="mall-restaurant-editor">
      <div className="digital-builder-heading">
        <div>
          <p className="eyebrow">DIRECTORIO DE LOCALES</p>
          <h3>Locales</h3>
          <p>
            Toca un local para editarlo. El orden de la lista es el que verán
            tus clientes.
          </p>
        </div>
        <span className="digital-builder-count">
          {restaurants.length} {restaurants.length === 1 ? "local" : "locales"}
        </span>
      </div>
      {pending > 0 && (
        <p className="mall-local-warning">
          {pending === 1
            ? "1 local tiene datos pendientes (nombre o enlace)."
            : `${pending} locales tienen datos pendientes (nombre o enlace).`}
        </p>
      )}
      {restaurants.length === 0 ? (
        <div className="digital-builder-empty">
          <Building2 size={21} />
          <strong>Aún no hay locales</strong>
          <span>Agrega tu primer local con su nombre, logo y color.</span>
        </div>
      ) : (
        <ol className="mall-local-list">
          {restaurants.map((restaurant, index) => {
            const name = String(restaurant?.name || "").trim();
            const url = String(restaurant?.url || "").trim();
            const accent = /^#[0-9a-fA-F]{6}$/.test(
              restaurant?.accent_color || "",
            )
              ? restaurant.accent_color
              : "";
            const open = openIndex === index;
            const needs = !name || !url;
            const logoUrl = restaurant?.logo_url
              ? cleanUrl(String(restaurant.logo_url))
              : "";
            const logoBroken = logoUrl !== "" && brokenLogos.includes(logoUrl);
            const linkLabel = url
              ? /^https?:\/\//i.test(url)
                ? "Enlace externo"
                : `Página /p/${url.replace(/^\/+/, "")}`
              : "Sin enlace";
            return (
              <li
                key={`mall-local-${index}`}
                id={`mall-local-${index}`}
                className={`mall-local ${open ? "open" : ""}${needs ? " needs" : ""}`}
              >
                <div className="mall-local-summary">
                  <button
                    type="button"
                    className="mall-local-toggle"
                    aria-expanded={open}
                    onClick={() => setOpenIndex(open ? null : index)}
                  >
                    <span className="mall-local-order">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span
                      className="mall-local-mark"
                      style={
                        accent
                          ? ({ "--local-accent": accent } as any)
                          : undefined
                      }
                    >
                      <span className="mall-local-monogram">
                        {localInitials(name)}
                      </span>
                      {logoUrl !== "" && (
                        <img
                          src={logoUrl}
                          alt=""
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                            setBrokenLogos((current) =>
                              current.includes(logoUrl)
                                ? current
                                : [...current, logoUrl],
                            );
                          }}
                          onLoad={(event) => {
                            event.currentTarget.style.display = "";
                            setBrokenLogos((current) =>
                              current.filter((item) => item !== logoUrl),
                            );
                          }}
                        />
                      )}
                    </span>
                    <span className="mall-local-info">
                      <strong>{name || "Local sin nombre"}</strong>
                      <small>
                        {[restaurant?.place, linkLabel]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    {needs && <span className="mall-local-flag">Pendiente</span>}
                    {logoBroken && (
                      <span className="mall-local-flag">Logo no carga</span>
                    )}
                    <ChevronDown size={15} className="mall-local-chevron" />
                  </button>
                  <div className="mall-local-actions">
                    <button
                      type="button"
                      aria-label={`Subir local ${index + 1}`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Bajar local ${index + 1}`}
                      disabled={index === restaurants.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Duplicar local ${index + 1}`}
                      title="Duplicar"
                      onClick={() => duplicate(index)}
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      className="digital-icon-danger"
                      aria-label={`Eliminar local ${index + 1}`}
                      onClick={() => remove(index)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {open && (
                  <div className="mall-local-fields">
                    <label>
                      Nombre del local
                      <input
                        maxLength={80}
                        value={restaurant.name || ""}
                        onChange={(event) =>
                          update(index, "name", event.target.value)
                        }
                        placeholder="Ej. Café La Esquina"
                      />
                    </label>
                    <label>
                      Lugar / identificador{" "}
                      <span className="optional">(opcional)</span>
                      <input
                        maxLength={60}
                        value={restaurant.place || ""}
                        onChange={(event) =>
                          update(index, "place", event.target.value)
                        }
                        placeholder="Ej. Local 12, Planta 2"
                      />
                    </label>
                    <label className="mall-local-wide">
                      Descripción <span className="optional">(opcional)</span>
                      <input
                        maxLength={120}
                        value={restaurant.description || ""}
                        onChange={(event) =>
                          update(index, "description", event.target.value)
                        }
                        placeholder="Una frase corta"
                      />
                    </label>
                    <div className="mall-local-wide mall-local-link">
                      <label>
                        Enlace del menú (slug o URL)
                        <input
                          inputMode="url"
                          value={restaurant.url || ""}
                          onChange={(event) =>
                            update(index, "url", event.target.value)
                          }
                          placeholder="milag-bar o https://…"
                        />
                      </label>
                      <label>
                        O elige una página existente
                        <select
                          aria-label={`Elegir página para el local ${index + 1}`}
                          value={
                            linkablePages.some((page) => page.slug === url)
                              ? url
                              : ""
                          }
                          onChange={(event) => {
                            if (event.target.value)
                              update(index, "url", event.target.value);
                          }}
                        >
                          <option value="">Elegir página…</option>
                          {linkablePages.map((page) => (
                            <option key={page.id} value={page.slug}>
                              {page.title} — /p/{page.slug}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="mall-local-wide">
                      <ImageUploadField
                        api={api}
                        csrf={csrf}
                        kind="logo"
                        label="Logo del local"
                        value={restaurant.logo_url || ""}
                        onChange={(value) => update(index, "logo_url", value)}
                      />
                    </div>
                    <label className="mall-local-wide">
                      Color de acento{" "}
                      <span className="optional">(opcional)</span>
                      <div className="mall-color-row">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(
                              restaurant.accent_color || "",
                            )
                              ? restaurant.accent_color
                              : "#19aaa6"
                          }
                          onChange={(event) =>
                            update(index, "accent_color", event.target.value)
                          }
                        />
                        <input
                          maxLength={7}
                          value={restaurant.accent_color || ""}
                          onChange={(event) =>
                            update(index, "accent_color", event.target.value)
                          }
                          placeholder="#19aaa6"
                        />
                        <div
                          className="mall-local-swatches"
                          role="group"
                          aria-label="Colores sugeridos"
                        >
                          {ACCENT_PRESETS.map((preset) => (
                            <button
                              type="button"
                              key={preset.value}
                              title={preset.label}
                              aria-label={preset.label}
                              className={
                                (restaurant.accent_color || "").toLowerCase() ===
                                preset.value
                                  ? "selected"
                                  : ""
                              }
                              style={{ background: preset.value }}
                              onClick={() =>
                                update(index, "accent_color", preset.value)
                              }
                            />
                          ))}
                        </div>
                      </div>
                    </label>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <button
        type="button"
        className="button secondary mall-restaurant-add"
        onClick={add}
      >
        <Plus size={15} /> Añadir local
      </button>
    </section>
  );
}

function LinkListEditor({
  links,
  onChange,
}: {
  links: PageLink[];
  onChange: (links: PageLink[]) => void;
}) {
  const update = (index: number, key: keyof PageLink, value: string) =>
    onChange(
      links.map((link, position) =>
        position === index ? { ...link, [key]: value } : link,
      ),
    );
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= links.length) return;
    const next = [...links];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  return (
    <section className="linktree-editor">
      <div className="digital-builder-heading">
        <div>
          <p className="eyebrow">EDITOR DE ENLACES</p>
          <h3>Lista de enlaces</h3>
          <p>El orden de esta lista es el que verán tus clientes.</p>
        </div>
        <span className="digital-builder-count">
          {links.length} {links.length === 1 ? "enlace" : "enlaces"}
        </span>
      </div>
      {links.length === 0 ? (
        <div className="digital-builder-empty">
          <Link2 size={21} />
          <strong>Aún no hay enlaces</strong>
          <span>Agrega tu primer enlace: Instagram, WhatsApp, tu web…</span>
        </div>
      ) : (
        <ol className="linktree-editor-list">
          {links.map((link, index) => (
            <li key={`link-${index}`}>
              <span className="linktree-editor-order">
                {String(index + 1).padStart(2, "0")}
              </span>
              <input
                aria-label={`Título del enlace ${index + 1}`}
                maxLength={80}
                value={link.label}
                onChange={(event) => update(index, "label", event.target.value)}
                placeholder="Ej. Instagram"
              />
              <input
                aria-label={`URL del enlace ${index + 1}`}
                inputMode="url"
                value={link.url}
                onChange={(event) => update(index, "url", event.target.value)}
                placeholder="https://…"
              />
              <div className="linktree-editor-actions">
                <button
                  type="button"
                  aria-label={`Subir enlace ${index + 1}`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Bajar enlace ${index + 1}`}
                  disabled={index === links.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  className="digital-icon-danger"
                  aria-label={`Eliminar enlace ${index + 1}`}
                  onClick={() =>
                    onChange(links.filter((_, position) => position !== index))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        className="button secondary linktree-editor-add"
        onClick={() => onChange([...links, { label: "", url: "" }])}
      >
        <Plus size={15} /> Añadir enlace
      </button>
    </section>
  );
}

function BusinessLinksEditor({
  value,
  onChange,
}: {
  value: BusinessLinks;
  onChange: (next: BusinessLinks) => void;
}) {
  const links = Array.isArray(value.links) ? value.links : [];
  const wifiOn = value.wifi_enabled === true;
  const setLinks = (next: PageLink[]) => onChange({ ...value, links: next });
  const update = (index: number, key: keyof PageLink, val: string) =>
    setLinks(
      links.map((link, position) =>
        position === index ? { ...link, [key]: val } : link,
      ),
    );
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= links.length) return;
    const next = [...links];
    [next[index], next[target]] = [next[target], next[index]];
    setLinks(next);
  };
  return (
    <section className="biz-links-editor">
      <div className="digital-builder-heading">
        <div>
          <p className="eyebrow">ENLACES DEL NEGOCIO</p>
          <h3>Enlaces del negocio</h3>
          <p>
            Aparecen como botones en el menú de mesa. Si no hay nada
            configurado, la sección no se muestra.
          </p>
        </div>
        <span className="digital-builder-count">
          {links.length} {links.length === 1 ? "enlace" : "enlaces"}
        </span>
      </div>
      {links.length === 0 ? (
        <div className="digital-builder-empty biz-links-empty">
          <Link2 size={21} />
          <strong>Aún no hay enlaces</strong>
          <span>Agrega Instagram, WhatsApp, cómo llegar o reseñas.</span>
        </div>
      ) : (
        <ol className="biz-links-list">
          {links.map((link, index) => (
            <li key={`biz-link-${index}`}>
              <span className="biz-links-order">
                {String(index + 1).padStart(2, "0")}
              </span>
              <input
                aria-label={`Título del enlace ${index + 1}`}
                maxLength={40}
                value={link.label || ""}
                onChange={(event) =>
                  update(index, "label", event.target.value)
                }
                placeholder="Ej. Instagram"
              />
              <input
                aria-label={`URL del enlace ${index + 1}`}
                inputMode="url"
                value={link.url || ""}
                onChange={(event) => update(index, "url", event.target.value)}
                placeholder="https://…"
              />
              <div className="biz-links-actions">
                <button
                  type="button"
                  aria-label={`Subir enlace ${index + 1}`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Bajar enlace ${index + 1}`}
                  disabled={index === links.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  className="digital-icon-danger"
                  aria-label={`Eliminar enlace ${index + 1}`}
                  onClick={() =>
                    setLinks(links.filter((_, position) => position !== index))
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        className="button secondary biz-links-add"
        onClick={() => setLinks([...links, { label: "", url: "" }])}
      >
        <Plus size={15} /> Añadir enlace
      </button>
      <div className="biz-links-wifi">
        <div className="digital-publish-control">
          <div>
            <strong>Mostrar Wi‑Fi en el menú</strong>
            <small>
              Apagado por defecto. Muestra solo la red y la contraseña; sin
              código QR.
            </small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={wifiOn}
            className={`digital-switch ${wifiOn ? "on" : ""}`}
            onClick={() => onChange({ ...value, wifi_enabled: !wifiOn })}
            aria-label={
              wifiOn ? "Ocultar Wi‑Fi del menú" : "Mostrar Wi‑Fi en el menú"
            }
          >
            <span />
          </button>
        </div>
        {wifiOn && (
          <div className="digital-content-fields">
            <label>
              Nombre de la red Wi‑Fi
              <input
                maxLength={60}
                value={value.wifi_network || ""}
                onChange={(event) =>
                  onChange({ ...value, wifi_network: event.target.value })
                }
                placeholder="Wi‑Fi del negocio"
              />
            </label>
            <label>
              Contraseña
              <input
                maxLength={80}
                value={value.wifi_password || ""}
                onChange={(event) =>
                  onChange({ ...value, wifi_password: event.target.value })
                }
                placeholder="Contraseña de acceso"
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}

function MenuTranslationsEditor({
  content,
  onChange,
}: {
  content: PageContent;
  onChange: (next: PageContent["menu_i18n"]) => void;
}) {
  const value = getMenuI18n(content);
  const allergensOn = value.allergens_enabled === true;
  return (
    <section className="biz-links-editor menu-i18n-editor">
      <div className="biz-links-head">
        <div>
          <p className="eyebrow">IDIOMA Y ALÉRGENOS</p>
          <h3>Opciones del menú</h3>
          <p className="muted">
            El selector de idioma (Español / English) aparece siempre en todas
            las páginas digitales. Los textos escritos en español se traducen
            automáticamente; si escribes el texto en inglés de una sección o
            producto, se usa ese texto. Los alérgenos se activan solo en esta
            página.
          </p>
        </div>
      </div>
      <div className="digital-publish-control">
        <div>
          <strong>Mostrar alérgenos en el menú</strong>
          <small>Muestra los alérgenos marcados en cada producto.</small>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={allergensOn}
          className={`digital-switch ${allergensOn ? "on" : ""}`}
          onClick={() => onChange({ ...value, allergens_enabled: !allergensOn })}
          aria-label={
            allergensOn ? "Ocultar alérgenos" : "Mostrar alérgenos"
          }
        >
          <span />
        </button>
      </div>
    </section>
  );
}

function MenuItemForm({
  category,
  item,
  onClose,
  onSave,
}: {
  category: MenuCategory;
  item?: MenuItem;
  onClose: () => void;
  onSave: (data: Partial<MenuItem>) => Promise<void>;
}) {
  const [name, setName] = useState(item?.name || "");
  const [description, setDescription] = useState(item?.description || "");
  const [price, setPrice] = useState(
    item?.price_dop === null || item?.price_dop === undefined
      ? ""
      : String(item.price_dop),
  );
  const [image, setImage] = useState(item?.image_url || "");
  const [nameEn, setNameEn] = useState(item?.name_en || "");
  const [descriptionEn, setDescriptionEn] = useState(
    item?.description_en || "",
  );
  const [allergens, setAllergens] = useState<string[]>(
    Array.isArray(item?.allergens) ? item.allergens : [],
  );
  const [tags, setTags] = useState<string[]>(
    Array.isArray(item?.tags) ? item.tags : [],
  );
  const [featured, setFeatured] = useState(Boolean(item?.featured));
  const toggleTag = (code: string) =>
    setTags((current) =>
      current.includes(code)
        ? current.filter((value) => value !== code)
        : [...current, code],
    );
  const toggleAllergen = (code: string) =>
    setAllergens((current) =>
      current.includes(code)
        ? current.filter((value) => value !== code)
        : [...current, code],
    );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        price_dop: price === "" ? null : Number(price),
        image_url: image.trim() || null,
        name_en: nameEn.trim(),
        description_en: descriptionEn.trim(),
        allergens,
        tags,
        featured,
      });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo guardar el producto",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="modal-backdrop digital-item-backdrop">
      <form
        className="modal digital-item-form"
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="digital-item-form-title"
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Cerrar producto"
          disabled={saving}
        >
          <X size={18} />
        </button>
        <p className="eyebrow">{category.name.toLocaleUpperCase()}</p>
        <h2 id="digital-item-form-title">
          {item ? "Editar producto" : "Añadir producto"}
        </h2>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <label>
          Nombre del producto
          <input
            required
            maxLength={190}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Mangú con los tres golpes"
          />
        </label>
        <label>
          Descripción
          <textarea
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ingredientes, tamaño o detalles importantes"
          />
        </label>
        <div className="digital-item-form-grid">
          <label>
            Precio (DOP)
            <input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            URL de imagen
            <input
              type="url"
              value={image}
              onChange={(event) => setImage(event.target.value)}
              placeholder="https://…"
            />
          </label>
        </div>
        <div className="digital-item-form-grid">
          <label>
            Nombre en inglés (opcional)
            <input
              maxLength={190}
              value={nameEn}
              onChange={(event) => setNameEn(event.target.value)}
              placeholder="Ej. Mashed plantains with three sides"
            />
          </label>
          <label>
            Descripción en inglés (opcional)
            <textarea
              rows={2}
              value={descriptionEn}
              onChange={(event) => setDescriptionEn(event.target.value)}
              placeholder="Ingredients and details in English"
            />
          </label>
        </div>
        <fieldset className="digital-allergens-field digital-tags-field">
          <legend>Etiquetas y destacado</legend>
          <p>
            Las etiquetas se muestran como distintivos en la carta. Los platos
            destacados aparecen primero en su sección.
          </p>
          <div className="digital-allergens-grid">
            {ITEM_TAGS.map((tag) => (
              <label key={tag.code}>
                <input
                  type="checkbox"
                  checked={tags.includes(tag.code)}
                  onChange={() => toggleTag(tag.code)}
                />
                <span>{tag.es}</span>
              </label>
            ))}
          </div>
          <label className="digital-featured-check">
            <input
              type="checkbox"
              checked={featured}
              onChange={(event) => setFeatured(event.target.checked)}
            />
            <span>Destacado (aparece primero en su sección)</span>
          </label>
        </fieldset>
        <fieldset className="digital-allergens-field">
          <legend>Alérgenos</legend>
          <p>Marca los que contiene este producto. Se muestran si la página los activa.</p>
          <div className="digital-allergens-grid">
            {ALLERGENS.map((allergen) => (
              <label key={allergen.code}>
                <input
                  type="checkbox"
                  checked={allergens.includes(allergen.code)}
                  onChange={() => toggleAllergen(allergen.code)}
                />
                <span>{allergen.es}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {image && (
          <div className="digital-item-image-preview">
            <img
              src={image}
              alt="Vista previa del producto"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          </div>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </button>
          <button type="submit" className="button" disabled={saving}>
            {saving
              ? "Guardando…"
              : item
                ? "Guardar cambios"
                : "Añadir producto"}{" "}
            <Save size={15} />
          </button>
        </div>
      </form>
    </div>
  );
}
