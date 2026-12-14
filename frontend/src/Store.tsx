import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import ProductPhoto from "./ProductPhoto";
import { productIcon } from "./productIcon";
import { trackClick } from "./track";

const WHATSAPP = "18293861067";

type Product = {
  id: number;
  name: string;
  description: string;
  price_dop: number;
  category?: string;
  slug?: string;
};

const cleanTag = (value?: string) =>
  (value || "Solución").replace(/^Enlázate\s+/i, "");

export default function Store({ api }: { api: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [cart, setCart] = useState<Record<number, number>>({});
  const [checkout, setCheckout] = useState(false);
  const [done, setDone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [query, setQuery] = useState(
    () => new URLSearchParams(window.location.search).get("q") || ""
  );
  const [filter, setFilter] = useState("Todas");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetch(`${api}/api/products`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("api"))))
      .then((d) => {
        if (cancelled) return;
        setProducts(d.items || []);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const unavailable =
    status === "error" || (status === "ready" && products.length === 0);

  const total = useMemo(
    () =>
      products.reduce(
        (sum, p) => sum + (cart[p.id] || 0) * Number(p.price_dop),
        0
      ),
    [products, cart]
  );

  const count = Object.values(cart).reduce((a, b) => a + b, 0);

  const categories = useMemo(() => {
    const seen = new Map<string, number>();
    products.forEach((p) => {
      const tag = cleanTag(p.category);
      seen.set(tag, (seen.get(tag) || 0) + 1);
    });
    return [...seen.entries()];
  }, [products]);

  const visible = products.filter((p) => {
    const tag = cleanTag(p.category);
    const matchFilter = filter === "Todas" || tag === filter;
    const text = `${p.name} ${p.description || ""} ${tag}`.toLowerCase();
    return matchFilter && text.includes(query.trim().toLowerCase());
  });

  const add = (id: number) =>
    setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
  const remove = (id: number) =>
    setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] || 0) - 1) }));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const items = Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([id, quantity]) => ({ product_id: Number(id), quantity }));
    const r = await fetch(`${api}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: f.get("customer_name"),
        phone: f.get("phone"),
        notes: f.get("notes"),
        items,
      }),
    });
    const d = await r.json();
    if (r.ok) {
      const lines = items.map((item) => {
        const p = products.find((x) => x.id === item.product_id);
        return `- ${p?.name || "Solución"} x${item.quantity}`;
      });
      const text = [
        `Hola ENLÁZATE, envié el pedido ${d.order_number}.`,
        "Productos:",
        ...lines,
        `Nombre: ${f.get("customer_name")}`,
        `Teléfono: ${f.get("phone")}`,
      ].join("\n");
      const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
      setDone(`Pedido ${d.order_number} recibido.`);
      setWhatsapp(url);
      setCart({});
      setCheckout(false);
      window.open(url, "_blank", "noopener");
    } else {
      alert(d.message || "No se pudo crear el pedido");
    }
  };

  return (
    <div className="store">
      <header className="public-nav">
        <a href="/" className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </a>
        <span className="store-title">Catálogo</span>
        <button className="cart-button" onClick={() => setCheckout(true)}>
          <ShoppingBag size={17} /> Carrito
          <b className="cart-count">{count}</b>
        </button>
      </header>

      <main className="store-main">
        <p className="eyebrow">CATÁLOGO ENLÁZATE</p>
        <h1>Soluciones listas para conectar tu negocio.</h1>
        <p className="store-lead">
          Elige lo que necesitas y envía tu pedido sin crear una cuenta.
          Nosotros te contactamos para confirmar el diseño y la entrega.
        </p>

        {done && (
          <div className="notice">
            <strong>{done}</strong>
            <span>
              Acordamos el precio y la entrega por WhatsApp.
            </span>
            {whatsapp && (
              <a className="button" href={whatsapp} target="_blank" rel="noreferrer">
                Confirmar por WhatsApp <ArrowRight size={16} />
              </a>
            )}
          </div>
        )}

        {products.length > 0 && (
          <div className="catalog-tools">
            <label className="catalog-search">
              <Search size={16} />
              <input
                type="search"
                placeholder="Buscar una solución…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="catalog-filters">
              <button
                className={filter === "Todas" ? "active" : ""}
                onClick={() => setFilter("Todas")}
              >
                Todas ({products.length})
              </button>
              {categories.map(([tag, n]) => (
                <button
                  key={tag}
                  className={filter === tag ? "active" : ""}
                  onClick={() => setFilter(tag)}
                >
                  {tag} ({n})
                </button>
              ))}
            </div>
          </div>
        )}

        {unavailable ? (
          <div className="catalog-prep">
            <span className="catalog-prep-icon">
              <ShoppingBag size={22} />
            </span>
            <h2>Catálogo en preparación</h2>
            <p>
              Estamos cargando nuestras soluciones. Escríbenos por WhatsApp y
              te contamos qué tenemos para tu negocio.
            </p>
            <a
              className="button"
              href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
                "Hola ENLÁZATE, quiero información sobre sus soluciones."
              )}`}
              target="_blank"
              rel="noreferrer"
            >
              Escríbenos por WhatsApp <ArrowRight size={16} />
            </a>
          </div>
        ) : (
        <div className="store-grid">
          {visible.length ? (
            visible.map((p) => {
              const Icon = productIcon(`${p.name} ${p.category || ""}`);
              const qty = cart[p.id] || 0;
              return (
                <article
                  className={`store-card${qty ? " in-cart" : ""}`}
                  key={p.id}
                >
                  <ProductPhoto slug={p.slug} name={p.name} />
                  <div className="product-top">
                    <span className="product-icon">
                      <Icon size={18} />
                    </span>
                    <span className="product-tag">{cleanTag(p.category)}</span>
                  </div>
                  <h2>{p.name}</h2>
                  <p>
                    {p.description ||
                      "Una solución digital y física para tu negocio."}
                  </p>
                  {Number(p.price_dop) > 0 && (
                    <strong>
                      RD${" "}
                      {Number(p.price_dop).toLocaleString("es-DO", {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  )}
                  <button
                    className="button"
                    onClick={() => {
                      trackClick(api, p.slug, "catalogo");
                      add(p.id);
                    }}
                  >
                    <Plus size={15} /> {qty ? `En el carrito (${qty})` : "Agregar"}
                  </button>
                </article>
              );
            })
          ) : (
            <div className="empty">
              <h3>
                {products.length
                  ? "Ninguna solución coincide"
                  : "No hay productos disponibles"}
              </h3>
              <p>
                {products.length
                  ? "Prueba con otra palabra o quita el filtro."
                  : "El catálogo será publicado próximamente."}
              </p>
            </div>
          )}
        </div>
        )}
      </main>

      {checkout && (
        <div className="modal-backdrop">
          <div className="modal checkout">
            <button
              className="modal-close"
              onClick={() => setCheckout(false)}
            >
              <X size={18} />
            </button>
            <p className="eyebrow">PEDIDO SIN CUENTA</p>
            <h2>Finalizar pedido</h2>
            {count === 0 && (
              <p className="muted">
                Tu carrito está vacío. Agrega una solución para continuar.
              </p>
            )}
            {Object.entries(cart)
              .filter(([, q]) => q > 0)
              .map(([id, q]) => {
                const p = products.find((x) => x.id === Number(id))!;
                return (
                  <div className="cart-line" key={id}>
                    <span>{p.name}</span>
                    <span>
                      <button onClick={() => remove(p.id)}>
                        <Minus size={13} />
                      </button>
                      {q}
                      <button onClick={() => add(p.id)}>
                        <Plus size={13} />
                      </button>
                    </span>
                  </div>
                );
              })}
            {total > 0 && (
              <strong className="cart-total">
                Total RD${" "}
                {total.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
              </strong>
            )}
            <form onSubmit={submit}>
              <label>
                Nombre de contacto
                <input name="customer_name" required />
              </label>
              <label>
                Teléfono / WhatsApp
                <input name="phone" required placeholder="809 000 0000" />
              </label>
              <label>
                Comentario (opcional)
                <input name="notes" placeholder="¿Para qué negocio es?" />
              </label>
              <button className="button full" disabled={count === 0}>
                Enviar pedido <ArrowRight size={16} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
