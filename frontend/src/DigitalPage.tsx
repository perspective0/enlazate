import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Star,
  Store,
  Wifi,
} from "lucide-react";
import { BrandMark, linkBrand } from "./brandMark";
import { cleanUrl } from "./cleanUrl";
import "./digitalpage.css";
import "./linktree.css";
import {
  allergenLabel,
  autoText,
  getMenuI18n,
  itemTagLabel,
  tr,
  useAutoTranslations,
  type MenuLang,
} from "./menuExtras";

const MENU_ITEMS_PER_PAGE = 6;

type MenuItem = {
  id: number;
  name: string;
  description: string | null;
  price_dop: number | string | null;
  image_url: string | null;
  is_available?: number | string;
  tags?: string[];
  featured?: boolean;
};

function accentStyle(value: unknown): CSSProperties | undefined {
  const raw = String(value || "").trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(raw)) return undefined;
  const r = parseInt(raw.slice(1, 3), 16);
  const g = parseInt(raw.slice(3, 5), 16);
  const b = parseInt(raw.slice(5, 7), 16);
  const mix = (amount: number, target: number[]) =>
    "#" +
    [r, g, b]
      .map((channel, index) =>
        Math.round(channel + (target[index] - channel) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const vars = {
    "--dp-accent": raw,
    "--dp-accent-dark": mix(0.45, [10, 26, 44]),
    "--dp-accent-light": mix(0.55, [255, 255, 255]),
    "--dp-accent-soft": mix(0.9, [255, 255, 255]),
    "--dp-accent-line": mix(0.72, [255, 255, 255]),
    "--dp-glow-1": `rgba(${r}, ${g}, ${b}, 0.42)`,
    "--dp-glow-2": `rgba(${r}, ${g}, ${b}, 0.28)`,
  };
  return vars as CSSProperties;
}

function isSoldOut(item: MenuItem) {
  return item.is_available === 0 || item.is_available === "0";
}
type MenuCategory = { id: number; name: string; items: MenuItem[] };
type Page = {
  page_type: string;
  title: string;
  subtitle: string | null;
  business_name: string | null;
  logo_url: string | null;
  cover_url: string | null;
  content: Record<string, any> | null;
  categories: MenuCategory[];
};

const typeMeta: Record<
  string,
  { label: string; Icon: typeof Wifi; tagline: string }
> = {
  menu: {
    label: "Menú digital",
    Icon: BookOpen,
    tagline: "Carta actualizada al instante",
  },
  wifi: {
    label: "Acceso Wi-Fi",
    Icon: Wifi,
    tagline: "Conéctate en un toque",
  },
  contact: {
    label: "Contacto",
    Icon: Phone,
    tagline: "Hablemos cuando quieras",
  },
  reviews: {
    label: "Reseñas",
    Icon: Star,
    tagline: "Tu opinión nos ayuda a crecer",
  },
  maps: {
    label: "Ubicación",
    Icon: MapPin,
    tagline: "Ven a visitarnos",
  },
  whatsapp: {
    label: "WhatsApp",
    Icon: MessageCircle,
    tagline: "Atención directa y rápida",
  },
  linktree: {
    label: "Enlaces",
    Icon: Link2,
    tagline: "Todo tu mundo en un solo lugar",
  },
  mall: {
    label: "Directorio de locales",
    Icon: Store,
    tagline: "Todos los locales en un solo lugar",
  },
};

function money(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return "";
  return `RD$ ${Number(value).toLocaleString("es-DO", {
    minimumFractionDigits: 2,
  })}`;
}

function prettyPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1"))
    return `+1 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  return `+${digits}`;
}

function initials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

type PageLink = { label?: string; url?: string };

function linkHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Enlace";
  }
}

function parseLinks(content: Record<string, any>): PageLink[] {
  if (!Array.isArray(content.links)) return [];
  return content.links
    .map((link: PageLink) => ({
      label: String(link?.label ?? "").trim(),
      url: String(link?.url ?? "").trim(),
    }))
    .filter((link: PageLink) => /^https?:\/\//i.test(link.url || ""));
}

async function copyValue(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    document.execCommand("copy");
    field.remove();
  }
}

function trackEvent(
  api: string,
  slug: string,
  event: "view" | "click",
  payload: Record<string, string> = {},
) {
  const url = `${api}/api/digital-pages/${encodeURIComponent(slug)}/${event}`;
  const body = JSON.stringify(payload);
  try {
    if (
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(
        url,
        new Blob([body], { type: "application/json" }),
      )
    )
      return;
  } catch {
    /* sendBeacon puede fallar; se intenta con fetch */
  }
  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

export default function DigitalPage({
  api,
  slug,
}: {
  api: string;
  slug: string;
}) {
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [categoryPages, setCategoryPages] = useState<Record<number, number>>(
    {},
  );
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [copied, setCopied] = useState("");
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
  const lang: MenuLang = langState;

  useEffect(() => {
    let cancelled = false;
    fetch(`${api}/api/digital-pages/${slug}`)
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(data.message || "Página no disponible");
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        if (data.page) {
          setPage(data.page);
          setCategoryPages({});
        } else setError("Página no encontrada");
      })
      .catch((reason) => {
        if (!cancelled)
          setError(
            reason instanceof Error
              ? reason.message
              : "No se pudo cargar esta página",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [api, slug]);

  useEffect(() => {
    if (!page) return;
    const brand = page.business_name || "ENLÁZATE";
    const shareUrl = `${window.location.origin}/share/${encodeURIComponent(slug)}`;
    const image = `${api}/api/digital-pages/${encodeURIComponent(slug)}/card.png`;
    document.title = `${page.title} · ${brand}`;
    const setMeta = (property: string, content: string, useName = false) => {
      const attr = useName ? "name" : "property";
      let tag = document.head.querySelector<HTMLMetaElement>(
        `meta[${attr}="${property}"]`,
      );
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute(attr, property);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };
    setMeta("og:title", `${page.title} · ${brand}`);
    setMeta("description", page.subtitle || brand, true);
    setMeta("og:description", page.subtitle || brand);
    setMeta("og:url", shareUrl);
    setMeta("og:image", image);
    setMeta("twitter:card", "summary_large_image", true);
    setMeta("twitter:image", image, true);
    return () => {
      document.title = "ENLÁZATE — Tu negocio, más conectado.";
    };
  }, [api, page, slug]);

  useEffect(() => {
    if (!page) return;
    const key = `enlazate:view:${slug}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      /* sessionStorage puede estar bloqueado */
    }
    trackEvent(api, slug, "view", { referrer: document.referrer || "" });
  }, [api, slug, page]);

  useEffect(() => {
    if (!page) return;
    const onClick = (event: MouseEvent) => {
      const element = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        "a[href], button",
      );
      if (!element || !element.closest(".digital-page")) return;
      if (element.hasAttribute("data-no-track")) return;
      const href = element.getAttribute("href") || "";
      const label = (element.getAttribute("aria-label") || element.textContent || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      if (!label) return;
      let type = "cta";
      if (element.classList.contains("lt-link")) type = "link";
      else if (element.classList.contains("lt-social")) type = "social";
      else if (element.classList.contains("dp-share-btn")) type = "share";
      else if (element.classList.contains("dp-icon-btn")) type = "copy";
      else if (element.matches(".dp-tab, .dp-pager button")) type = "section";
      else if (href.startsWith("tel:")) type = "call";
      else if (href.startsWith("mailto:")) type = "email";
      trackEvent(api, slug, "click", {
        label,
        url: /^https?:\/\//i.test(href) ? href : "",
        type,
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [api, slug, page]);

  const flashCopy = (value: string, key: string) => {
    void copyValue(value).then(() => {
      setCopied(key);
      window.setTimeout(() => setCopied(""), 1800);
    });
  };

  const autoTexts: string[] = [];
  if (page && langState === "en") {
    if (page.title) autoTexts.push(page.title);
    if (page.subtitle) autoTexts.push(page.subtitle);
    if (page.business_name) autoTexts.push(page.business_name);
    const pageContent = page.content || {};
    if (pageContent.address) autoTexts.push(String(pageContent.address));
    if (page.page_type === "linktree") {
      for (const link of parseLinks(pageContent)) {
        if (link.label) autoTexts.push(link.label);
      }
    }
    if (page.page_type === "menu") {
      const menuI18n = getMenuI18n(page.content);
      if (pageContent.menu_note) autoTexts.push(String(pageContent.menu_note));
      const rawLinks = pageContent.business_links?.links;
      if (Array.isArray(rawLinks))
        for (const link of rawLinks) {
          const label = String(link?.label || "").trim();
          if (label) autoTexts.push(label);
        }
      for (const category of page.categories || []) {
        if (!menuI18n.categories?.[String(category.id)]?.name_en?.trim())
          autoTexts.push(category.name);
        for (const item of category.items || []) {
          const meta = menuI18n.items?.[String(item.id)];
          if (!meta?.name_en?.trim()) autoTexts.push(item.name);
          if (item.description && !meta?.description_en?.trim())
            autoTexts.push(item.description);
        }
      }
    }
  }
  const autoTranslations = useAutoTranslations(
    api,
    autoTexts,
    Boolean(page) && langState === "en",
  );

  if (error)
    return (
      <div className="dp-state">
        <MapPin size={26} />
        <strong>{tr(langState, "No encontramos esta página")}</strong>
        <p>{error}</p>
      </div>
    );
  if (!page) return <div className="dp-state">{tr(langState, "Cargando…")}</div>;

  const meta = typeMeta[page.page_type] ?? typeMeta.contact;
  const content = page.content || {};
  const categories = page.categories || [];
  const i18n = getMenuI18n(content);
  const allergensEnabled = i18n.allergens_enabled === true;
  const t = (text: string | null | undefined) =>
    lang === "en" ? autoText(autoTranslations, text) : text || "";
  const shareUrl = `${window.location.origin}/share/${encodeURIComponent(slug)}`;
  const langSwitch = (
    <div className="dp-lang-switch" role="group" aria-label="Idioma / Language">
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
  );
  const catName = (category: MenuCategory) =>
    lang === "en" && i18n.categories?.[String(category.id)]?.name_en?.trim()
      ? String(i18n.categories[String(category.id)].name_en)
      : lang === "en"
        ? autoText(autoTranslations, category.name)
        : category.name;
  const itemName = (item: MenuItem) => {
    const meta = i18n.items?.[String(item.id)];
    if (lang === "en" && meta?.name_en?.trim()) return meta.name_en;
    return lang === "en" ? autoText(autoTranslations, item.name) : item.name;
  };
  const itemDescription = (item: MenuItem) => {
    const meta = i18n.items?.[String(item.id)];
    if (lang === "en" && meta?.description_en?.trim())
      return meta.description_en;
    if (lang === "en" && item.description)
      return autoText(autoTranslations, item.description);
    return item.description;
  };
  const itemAllergens = (item: MenuItem) => {
    if (!allergensEnabled) return [];
    const meta = i18n.items?.[String(item.id)];
    return Array.isArray(meta?.allergens) ? meta.allergens : [];
  };
  const itemTags = (item: MenuItem) => {
    const meta = i18n.items?.[String(item.id)];
    if (Array.isArray(meta?.tags)) return meta.tags;
    return Array.isArray(item.tags) ? item.tags : [];
  };
  const itemFeatured = (item: MenuItem) =>
    Boolean(item.featured || i18n.items?.[String(item.id)]?.featured);
  const externalUrl =
    content.url && /^https?:\/\//i.test(content.url) ? content.url : "";
  const brandName = page.business_name || page.title;
  const itemsCount = categories.reduce(
    (total, category) => total + (category.items?.length || 0),
    0,
  );
  const phoneNumber = content.phone || "";
  const menuNote =
    lang === "en"
      ? String(content.menu_note_en || "").trim() ||
        autoText(autoTranslations, String(content.menu_note || "").trim())
      : String(content.menu_note || "").trim();
  const menuLinks =
    content.business_links && Array.isArray(content.business_links.links)
      ? content.business_links.links
          .map((link: PageLink) => ({
            label: String(link?.label || "").trim().slice(0, 40),
            url: String(link?.url || "").trim(),
          }))
          .filter(
            (link: { label: string; url: string }) =>
              link.label && /^https?:\/\//i.test(link.url),
          )
          .slice(0, 6)
      : [];
  const waNumber = externalUrl.match(/wa\.me\/(\d+)/)?.[1] || "";
  const TypeIcon = meta.Icon;

  if (page.page_type === "linktree") {
    const links = parseLinks(content);
    const socials = links.filter((link) => linkBrand(link.url || "").key !== "web");
    return (
      <div
        className="digital-page dp linktree"
        style={accentStyle(content.accent_color)}
      >
        <div className="lt-hero">
          {page.cover_url && (
            <img className="lt-cover" src={page.cover_url} alt="" />
          )}
          <span className="lt-veil" aria-hidden="true" />
          <span className="lt-badge">
            <Link2 size={12} />
            {tr(lang, "Enlaces")}
          </span>
        </div>
        <div className="lt-body">
          <div className="lt-lang">{langSwitch}</div>
          {page.logo_url ? (
            <img className="lt-avatar" src={page.logo_url} alt="" />
          ) : (
            <span className="lt-avatar lt-avatar-fallback" aria-hidden="true">
              {initials(brandName)}
            </span>
          )}
          {page.business_name && (
            <p className="lt-eyebrow">{t(page.business_name)}</p>
          )}
          <h1 className="lt-name">{t(page.title)}</h1>
          {page.subtitle && <p className="lt-bio">{t(page.subtitle)}</p>}
          {links.length === 0 ? (
            <div className="dp-empty">
              <Link2 size={24} />
              <strong>{tr(lang, "Pronto tendremos enlaces aquí")}</strong>
              <p>{tr(lang, "Estamos preparando todos nuestros accesos directos.")}</p>
            </div>
          ) : (
            <nav className="lt-links" aria-label={`${tr(lang, "Enlaces")} · ${brandName}`}>
              {links.map((link, index) => {
                const brand = linkBrand(link.url || "");
                return (
                  <a
                    className="lt-link"
                    key={`${link.url}-${index}`}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ animationDelay: `${index * 45}ms` }}
                  >
                    <span className="lt-link-icon" data-brand={brand.key}>
                      <BrandMark name={brand.key} />
                    </span>
                    <span className="lt-link-copy">
                      <strong>
                        {link.label ? t(link.label) : linkHost(link.url || "")}
                      </strong>
                      <small>{linkHost(link.url || "")}</small>
                    </span>
                    <ArrowUpRight size={16} className="lt-link-arrow" />
                  </a>
                );
              })}
            </nav>
          )}
          {socials.length > 0 && (
            <div className="lt-socials" aria-label={tr(lang, "Redes sociales")}>
              {socials.map((link, index) => {
                const brand = linkBrand(link.url || "");
                return (
                  <a
                    className="lt-social"
                    key={`social-${link.url}-${index}`}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.label || brand.key}
                    data-brand={brand.key}
                  >
                    <BrandMark name={brand.key} />
                  </a>
                );
              })}
            </div>
          )}
        </div>
        <footer className="digital-footer dp-footer lt-footer">
          <span className="dp-footer-mark">ENLÁZATE</span>
          <span className="powered-by">Powered by Francisco Leocadio</span>
        </footer>
      </div>
    );
  }

  if (page.page_type === "mall") {
    const restaurants = Array.isArray(content.restaurants)
      ? content.restaurants
      : [];
    return (
      <div
        className={`digital-page dp mall${content.theme === "dark" ? " theme-dark" : ""}`}
        style={accentStyle(content.accent_color)}
      >
        <div className="dp-hero">
          {page.cover_url && (
            <img
              className="dp-hero-media"
              src={cleanUrl(page.cover_url)}
              alt=""
            />
          )}
          <span className="dp-hero-glow" aria-hidden="true" />
          <div className="dp-hero-inner">
            <div className="dp-topline">
              <span className="dp-badge">
                <Store size={13} />
                {tr(lang, "Directorio de locales")}
              </span>
              <span className="dp-tagline">
                {tr(lang, "Elige el local que prefieras")}
              </span>
            </div>
            <div className="dp-hero-lang">{langSwitch}</div>
            <div className="dp-identity">
              {page.logo_url ? (
                <img
                  className={`dp-logo${content.logo_style === "circle" ? " is-circle" : ""}`}
                  src={cleanUrl(page.logo_url)}
                  alt=""
                />
              ) : (
                <span className="dp-monogram" aria-hidden="true">
                  {initials(brandName)}
                </span>
              )}
              <div className="dp-heading">
                {page.business_name && (
                  <p className="dp-eyebrow">{t(page.business_name)}</p>
                )}
                <h1 className="dp-title">{t(page.title)}</h1>
                {page.subtitle && <p className="dp-sub">{t(page.subtitle)}</p>}
              </div>
            </div>
          </div>
        </div>
        <div className="dp-body">
          <main className="dp-mall">
            {restaurants.length === 0 ? (
              <div className="dp-empty">
                <Store size={24} />
                <strong>{tr(lang, "Pronto habrá locales aquí")}</strong>
                <p>
                  {tr(
                    lang,
                    "Estamos preparando el directorio de locales.",
                  )}
                </p>
              </div>
            ) : (
              <div className="dp-mall-grid">
                {restaurants.map((restaurant: any, index: number) => {
                  const name =
                    lang === "en" && restaurant.name_en
                      ? restaurant.name_en
                      : restaurant.name || "";
                  const rawLink = cleanUrl(
                    String(
                      restaurant.url ||
                        restaurant.page_slug ||
                        restaurant.link ||
                        "",
                    ),
                  );
                  const href =
                    rawLink === ""
                      ? "#"
                      : /^https?:\/\//i.test(rawLink)
                        ? rawLink
                        : rawLink.startsWith("/")
                          ? `${window.location.origin}${rawLink}`
                          : `${window.location.origin}/p/${rawLink}`;
                  const accent = restaurant.accent_color || "";
                  return (
                    <a
                      className="dp-mall-card"
                      key={`${restaurant.name}-${index}`}
                      href={href}
                      target={href.startsWith("http") ? "_blank" : undefined}
                      rel={
                        href.startsWith("http")
                          ? "noopener noreferrer"
                          : undefined
                      }
                      style={
                        accent && /^#[0-9a-fA-F]{6}$/.test(accent)
                          ? ({ "--mall-accent": accent } as any)
                          : undefined
                      }
                    >
                      <span className="dp-mall-logo">
                        <span className="dp-mall-monogram">
                          {initials(String(name || "?"))}
                        </span>
                        {restaurant.logo_url && (
                          <img
                            src={cleanUrl(restaurant.logo_url)}
                            alt=""
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        )}
                      </span>
                      <span className="dp-mall-copy">
                        <strong>{name}</strong>
                        {restaurant.description && (
                          <small>{restaurant.description}</small>
                        )}
                        {restaurant.place && (
                          <small className="dp-mall-place">
                            {restaurant.place}
                          </small>
                        )}
                      </span>
                      <ArrowUpRight size={16} className="dp-mall-arrow" />
                    </a>
                  );
                })}
              </div>
            )}
          </main>
        </div>
        <footer className="digital-footer dp-footer lt-footer">
          <span className="dp-footer-mark">ENLÁZATE</span>
          <span className="powered-by">Powered by Francisco Leocadio</span>
        </footer>
      </div>
    );
  }

  const chips: string[] = [];
  if (page.page_type === "menu") {
    chips.push(
      `${categories.length} ${tr(lang, categories.length === 1 ? "sección" : "secciones")}`,
      `${itemsCount} ${tr(lang, itemsCount === 1 ? "producto" : "productos")}`,
    );
  }
  if (page.page_type === "wifi" && content.network)
    chips.push(
      `${tr(lang, "Red:")} ${content.network}`,
      content.password ? tr(lang, "Con contraseña") : tr(lang, "Red abierta"),
    );
  if (page.page_type === "contact") {
    if (content.phone) chips.push(content.phone);
    if (content.email) chips.push(content.email);
  }
  if (page.page_type === "maps") chips.push(tr(lang, "Cómo llegar"), "Google Maps");
  if (page.page_type === "reviews")
    chips.push(tr(lang, "Reseñas verificadas"), "Google");
  if (page.page_type === "whatsapp")
    chips.push(
      waNumber ? prettyPhone(waNumber) : tr(lang, "Chat directo"),
      tr(lang, "Respuesta rápida"),
    );

  return (
    <div
      className={`digital-page dp ${page.page_type}${content.theme === "dark" ? " theme-dark" : ""}`}
      style={accentStyle(content.accent_color)}
    >
      <div className="dp-hero">
        {page.cover_url && (
          <img className="dp-hero-media" src={page.cover_url} alt="" />
        )}
        <span className="dp-hero-glow" aria-hidden="true" />
        <div className="dp-hero-inner">
          <div className="dp-topline">
            <span className="dp-badge">
              <TypeIcon size={13} />
              {tr(lang, meta.label)}
            </span>
            <span className="dp-tagline">{tr(lang, meta.tagline)}</span>
          </div>
          <div className="dp-hero-lang">{langSwitch}</div>
          <div className="dp-identity">
            {page.logo_url ? (
              <img
                className={`dp-logo${content.logo_style === "circle" ? " is-circle" : ""}`}
                src={page.logo_url}
                alt=""
              />
            ) : (
              <span className="dp-monogram" aria-hidden="true">
                {initials(brandName)}
              </span>
            )}
            <div className="dp-heading">
              {page.business_name && (
                <p className="dp-eyebrow">{t(page.business_name)}</p>
              )}
              <h1 className="dp-title">{t(page.title)}</h1>
              {page.subtitle && <p className="dp-sub">{t(page.subtitle)}</p>}
            </div>
          </div>
          {chips.length > 0 && (
            <ul className="dp-chips">
              {chips.map((chip) => (
                <li className="dp-chip" key={chip}>
                  <Check size={12} />
                  {chip}
                </li>
              ))}
            </ul>
          )}
          {page.page_type === "menu" && menuLinks.length > 0 && (
            <div
              className="dp-biz-links"
              aria-label={tr(lang, "Enlaces del negocio")}
            >
              {menuLinks.map((link, index) => (
                <a
                  key={`${link.url}-${index}`}
                  className="dp-biz-link"
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="dp-biz-icon">
                    <BrandMark name={linkBrand(link.url).key} size={15} />
                  </span>
                  <span>{t(link.label)}</span>
                  <ArrowUpRight size={13} className="dp-biz-arrow" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="dp-body">
        {page.page_type === "menu" && (
          <main className="dp-menu">
            {categories.length === 0 ? (
              <div className="dp-empty">
                <BookOpen size={24} />
                <strong>El menú se está preparando</strong>
                <p>Vuelve en un momento para descubrir la carta completa.</p>
              </div>
            ) : (
              <>
                {allergensEnabled && (
                  <p className="dp-allergen-note">
                    {tr(lang, "Si tienes alguna alergia, avisa al personal.")}
                  </p>
                )}
                <nav className="dp-tabs" aria-label={tr(lang, "Categorías")}>
                  {categories.map((category) => (
                    <a
                      className={`dp-tab${activeSection === category.id ? " is-active" : ""}`}
                      key={category.id}
                      href={`#seccion-${category.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        setActiveSection(category.id);
                        document
                          .getElementById(`seccion-${category.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    >
                      {catName(category)}
                      <span>{category.items?.length || 0}</span>
                    </a>
                  ))}
                </nav>
                {categories.map((category, categoryIndex) => {
                  const items = category.items || [];
                  const totalPages = Math.max(
                    Math.ceil(items.length / MENU_ITEMS_PER_PAGE),
                    1,
                  );
                  const currentPage = Math.min(
                    categoryPages[category.id] || 1,
                    totalPages,
                  );
                  const startIndex =
                    (currentPage - 1) * MENU_ITEMS_PER_PAGE;
                  return (
                    <section
                      className="dp-menu-section"
                      id={`seccion-${category.id}`}
                      key={category.id}
                    >
                      <header className="dp-menu-head">
                        <span className="dp-menu-index">
                          {String(categoryIndex + 1).padStart(2, "0")}
                        </span>
                        <h2>{catName(category)}</h2>
                        <span className="dp-menu-count">
                          {items.length}{" "}
                          {lang === "en"
                            ? items.length === 1
                              ? "item"
                              : "items"
                            : items.length === 1
                              ? "producto"
                              : "productos"}
                        </span>
                      </header>
                      {items.length === 0 ? (
                        <p className="dp-menu-empty">{tr(lang, "Próximamente")}</p>
                      ) : (
                        <div className="dp-items">
                          {[...items]
                            .sort(
                              (a, b) =>
                                Number(itemFeatured(b)) -
                                Number(itemFeatured(a)),
                            )
                            .slice(startIndex, startIndex + MENU_ITEMS_PER_PAGE)
                            .map((item) => {
                              const soldOut = isSoldOut(item);
                              const tags = itemTags(item);
                              const featured = itemFeatured(item);
                              return (
                              <article
                                className={`dp-item${item.image_url ? " with-image" : ""}${soldOut ? " is-sold-out" : ""}`}
                                key={item.id}
                              >
                                {item.image_url && (
                                  <img
                                    className="dp-item-img"
                                    src={item.image_url}
                                    alt={itemName(item)}
                                    loading="lazy"
                                  />
                                )}
                                <div className="dp-item-copy">
                                  <h3 className="dp-item-name">{itemName(item)}</h3>
                                  {(featured || tags.length > 0 || soldOut) && (
                                    <div className="dp-item-badges">
                                      {featured && (
                                        <span className="dp-item-badge featured">
                                          {tr(lang, "Destacado")}
                                        </span>
                                      )}
                                      {tags.map((code) => (
                                        <span
                                          className={`dp-item-badge tag-${code}`}
                                          key={code}
                                        >
                                          {itemTagLabel(code, lang)}
                                        </span>
                                      ))}
                                      {soldOut && (
                                        <span className="dp-item-badge soldout">
                                          {tr(lang, "Agotado")}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  {itemDescription(item) && (
                                    <p className="dp-item-desc">
                                      {itemDescription(item)}
                                    </p>
                                  )}
                                  {itemAllergens(item).length > 0 && (
                                    <p className="dp-item-allergens">
                                      {tr(lang, "Alérgenos")}:{" "}
                                      {itemAllergens(item)
                                        .map((code) => allergenLabel(code, lang))
                                        .join(" · ")}
                                    </p>
                                  )}
                                </div>
                                {money(item.price_dop) && (
                                  <strong className="dp-item-price">
                                    {money(item.price_dop)}
                                  </strong>
                                )}
                              </article>
                              );
                            })}
                        </div>
                      )}
                      {totalPages > 1 && (
                        <nav
                          className="dp-pager"
                          aria-label={`Páginas de ${catName(category)}`}
                        >
                          <button
                            type="button"
                            aria-label={`Página anterior de ${catName(category)}`}
                            disabled={currentPage === 1}
                            onClick={() =>
                              setCategoryPages((pages) => ({
                                ...pages,
                                [category.id]: currentPage - 1,
                              }))
                            }
                          >
                            <ChevronLeft size={15} /> {lang === "en" ? "Previous" : "Anterior"}
                          </button>
                          <span aria-live="polite">
                            {currentPage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            aria-label={`Página siguiente de ${catName(category)}`}
                            disabled={currentPage === totalPages}
                            onClick={() =>
                              setCategoryPages((pages) => ({
                                ...pages,
                                [category.id]: currentPage + 1,
                              }))
                            }
                          >
                            {lang === "en" ? "Next" : "Siguiente"}{" "}
                            <ChevronRight size={15} />
                          </button>
                        </nav>
                      )}
                    </section>
                  );
                })}
              </>
            )}
            {menuNote && <p className="dp-menu-note">{menuNote}</p>}
          </main>
        )}

        {page.page_type === "wifi" && (
          <main className="dp-panel dp-wifi">
            <div className="dp-wifi-head">
              <span className="dp-wifi-glyph">
                <Wifi size={26} />
              </span>
              <p className="dp-label">{tr(lang, "Red disponible")}</p>
              <h2 className="dp-wifi-ssid">{content.network || "Wi‑Fi"}</h2>
              <p className="dp-hint">
                {content.password
                  ? tr(lang, "Escanea el código o copia la contraseña para entrar.")
                  : tr(lang, "Esta red no requiere contraseña.")}
              </p>
            </div>
            {content.password && (
              <div className="dp-pass-block">
                <span className="dp-label">{tr(lang, "Contraseña")}</span>
                <div className="dp-pass-row">
                  <code className="dp-pass-value">
                    {showPass ? content.password : "•".repeat(Math.max(content.password.length, 8))}
                  </code>
                  <button
                    type="button"
                    className="dp-icon-btn"
                    onClick={() => setShowPass((value) => !value)}
                    aria-label={tr(lang, showPass ? "Ocultar contraseña" : "Mostrar contraseña")}
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  <button
                    type="button"
                    className="dp-icon-btn"
                    onClick={() => flashCopy(content.password, "pass")}
                    aria-label={tr(lang, "Copiar contraseña")}
                  >
                    {copied === "pass" ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </div>
                <span className={`dp-copied${copied === "pass" ? " show" : ""}`}>
                  {tr(lang, "Contraseña copiada")}
                </span>
              </div>
            )}
            <div className="dp-qr-block">
              <QrCode size={15} />
              <p className="dp-label">{tr(lang, "Escanea para conectar")}</p>
              <img
                className="dp-qr"
                alt={`Código QR para conectarse a ${content.network || "la red Wi-Fi"}`}
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                  `WIFI:T:WPA;S:${content.network || ""};P:${content.password || ""};;`,
                )}`}
              />
            </div>
            <ol className="dp-steps">
              <li>
                <span className="dp-step-num">1</span>
                {tr(lang, "Abre los ajustes de Wi-Fi en tu teléfono.")}
              </li>
              <li>
                <span className="dp-step-num">2</span>
                {tr(lang, "Escanea el código o elige la red")} {content.network || "Wi‑Fi"}.
              </li>
              <li>
                <span className="dp-step-num">3</span>
                {tr(lang, "Escribe la contraseña y listo.")}
              </li>
            </ol>
          </main>
        )}

        {page.page_type === "contact" && (
          <main className="dp-contact">
            <p className="dp-intro">{tr(lang, "Elige el canal que prefieras.")}</p>
            <div className="dp-methods">
              {content.phone && (
                <a className="dp-method" href={`tel:${content.phone.replace(/[^\d+]/g, "")}`}>
                  <span className="dp-method-icon">
                    <Phone size={19} />
                  </span>
                  <span className="dp-method-body">
                    <span className="dp-label">{tr(lang, "Teléfono")}</span>
                    <strong>{content.phone}</strong>
                    <span className="dp-method-cta">
                      {tr(lang, "Llamar ahora")} <ArrowUpRight size={13} />
                    </span>
                  </span>
                </a>
              )}
              {content.email && (
                <a className="dp-method" href={`mailto:${content.email}`}>
                  <span className="dp-method-icon">
                    <Mail size={19} />
                  </span>
                  <span className="dp-method-body">
                    <span className="dp-label">{tr(lang, "Correo")}</span>
                    <strong>{content.email}</strong>
                    <span className="dp-method-cta">
                      {tr(lang, "Escribir correo")} <ArrowUpRight size={13} />
                    </span>
                  </span>
                </a>
              )}
            </div>
            <div className="dp-cta-row">
              {content.phone && (
                <a className="dp-btn" href={`tel:${content.phone.replace(/[^\d+]/g, "")}`}>
                  <Phone size={16} /> {tr(lang, "Llamar")}
                </a>
              )}
              {content.email && (
                <button
                  type="button"
                  className="dp-btn dp-btn--ghost"
                  onClick={() => flashCopy(content.email, "email")}
                >
                  {copied === "email" ? <Check size={16} /> : <Copy size={16} />}
                  {copied === "email"
                    ? tr(lang, "Correo copiado")
                    : tr(lang, "Copiar correo")}
                </button>
              )}
            </div>
            {!content.phone && !content.email && (
              <div className="dp-empty">
                <Phone size={24} />
                <strong>{tr(lang, "Contacto en preparación")}</strong>
                <p>
                  {tr(lang, "Muy pronto publicaremos nuestros datos de contacto.")}
                </p>
              </div>
            )}
            <p className="dp-note">
              {tr(lang, "Te responderemos lo antes posible.")}
            </p>
          </main>
        )}

        {page.page_type === "reviews" && (
          <main className="dp-review">
            <div className="dp-stars" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((star) => (
                <Star key={star} size={20} fill="currentColor" />
              ))}
            </div>
            <h2>{tr(lang, "¿Disfrutaste tu visita?")}</h2>
            <blockquote className="dp-quote">
              “{tr(lang, "Cada reseña nos ayuda a mejorar y a que más personas nos encuentren.")}”
            </blockquote>
            {externalUrl ? (
              <a
                className="dp-btn dp-btn--lg"
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Star size={17} /> {tr(lang, "Dejar una reseña")}
              </a>
            ) : (
              <p className="dp-note">
                {tr(lang, "El enlace de reseñas estará disponible pronto.")}
              </p>
            )}
            <p className="dp-note">
              {tr(lang, "Solo te toma un minuto y significa mucho para nosotros.")}
            </p>
          </main>
        )}

        {page.page_type === "maps" && (
          <main className="dp-map-card">
            <div className="dp-map" aria-hidden="true">
              <span className="dp-map-grid" />
              <span className="dp-map-route" />
              <span className="dp-map-pin">
                <MapPin size={22} />
              </span>
            </div>
            <p className="dp-label">{tr(lang, "Estamos aquí")}</p>
            <h2>{t(page.business_name || page.title)}</h2>
            {content.address && <p className="dp-address">{t(content.address)}</p>}
            <div className="dp-cta-row">
              {externalUrl ? (
                <a
                  className="dp-btn"
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MapPin size={16} /> {tr(lang, "Abrir en Google Maps")}
                </a>
              ) : (
                <p className="dp-note">
                  {tr(lang, "La ubicación estará disponible pronto.")}
                </p>
              )}
              {externalUrl && (
                <button
                  type="button"
                  className="dp-btn dp-btn--ghost"
                  onClick={() => flashCopy(externalUrl, "maps")}
                >
                  {copied === "maps" ? <Check size={16} /> : <Copy size={16} />}
                  {copied === "maps"
                    ? tr(lang, "Enlace copiado")
                    : tr(lang, "Copiar enlace")}
                </button>
              )}
            </div>
            <p className="dp-note">
              {tr(lang, "Se abre tu app de mapas en una pestaña nueva.")}
            </p>
          </main>
        )}

        {page.page_type === "whatsapp" && (
          <main className="dp-whatsapp">
            <div className="dp-chat" aria-hidden="true">
              {page.logo_url ? (
                <img
                  className="dp-chat-avatar dp-chat-logo"
                  src={page.logo_url}
                  alt={`Logo de ${brandName}`}
                />
              ) : (
                <span className="dp-chat-avatar">
                  {initials(brandName) || <MessageCircle size={18} />}
                </span>
              )}
              <div className="dp-bubble">
                <strong>{t(page.business_name || brandName)}</strong>
                <p>{tr(lang, "¡Hola! 👋 ¿En qué te podemos ayudar hoy?")}</p>
                <span className="dp-bubble-time">{tr(lang, "En línea")}</span>
              </div>
            </div>
            <h2>{tr(lang, "Escríbenos por WhatsApp")}</h2>
            <p className="dp-hint">
              {waNumber
                ? `${tr(lang, "Conversación directa al")} ${prettyPhone(waNumber)}.`
                : tr(lang, "Atención personalizada al instante.")}
            </p>
            <div className="dp-cta-row">
              {externalUrl ? (
                <a
                  className="dp-btn dp-btn--wa dp-btn--lg"
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={17} /> {tr(lang, "Abrir chat")}
                </a>
              ) : (
                <p className="dp-note">{tr(lang, "El chat estará disponible pronto.")}</p>
              )}
              {waNumber && (
                <button
                  type="button"
                  className="dp-btn dp-btn--ghost"
                  onClick={() => flashCopy(prettyPhone(waNumber), "wa")}
                >
                  {copied === "wa" ? <Check size={16} /> : <Copy size={16} />}
                  {copied === "wa"
                    ? tr(lang, "Número copiado")
                    : tr(lang, "Copiar número")}
                </button>
              )}
            </div>
            <p className="dp-note">
              {tr(lang, "Respondemos normalmente en pocos minutos.")}
            </p>
          </main>
        )}

        <div className="dp-share">
          <span>{tr(lang, "Comparte esta página")}</span>
          <button
            type="button"
            className="dp-share-btn"
            onClick={() => flashCopy(shareUrl, "page")}
            aria-label={tr(lang, "Copiar enlace de esta página")}
          >
            {copied === "page" ? <Check size={14} /> : <ExternalLink size={14} />}
            {copied === "page"
              ? tr(lang, "Enlace copiado")
              : tr(lang, "Copiar enlace")}
          </button>
        </div>
      </div>

      <footer className="digital-footer dp-footer">
        <span className="dp-footer-mark">ENLÁZATE</span>
        <span className="powered-by">
          {tr(lang, "Tu negocio, más conectado.")}
        </span>
        <span className="footer-author">By Francisco Leocadio</span>
      </footer>
    </div>
  );
}
