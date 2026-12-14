import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { productIcon } from "./productIcon";

type Product = {
  id: number;
  name: string;
  description: string;
  price_dop: number;
  category?: string;
};

const cleanTag = (value?: string) =>
  (value || "Solución").replace(/^Enlázate\s+/i, "");

export default function Store({ api }: { api: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [checkout, setCheckout] = useState(false);
  const [done, setDone] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Todas");

  useEffect(() => {
    fetch(`${api}/api/products`)
      .then((r) => r.json())
      .then((d) => setProducts(d.items || []))
      .catch(() => {});
  }, [api]);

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
        business_name: f.get("business_name"),
        phone: f.get("phone"),
        email: f.get("email"),
        delivery_address: f.get("delivery_address"),
        notes: f.get("notes"),
        payment_method: f.get("payment_method"),
        items,
      }),
    });
    const d = await r.json();
    if (r.ok) {
      setDone(
        `Pedido ${d.order_number} recibido. Total: RD$ ${Number(
          d.total_dop
        ).toLocaleString("es-DO", { minimumFractionDigits: 2 })}`
      );
      setCart({});
      setCheckout(false);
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

        {done && <div className="notice">{done}</div>}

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
                  <button className="button" onClick={() => add(p.id)}>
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
                Negocio
                <input name="business_name" />
              </label>
              <label>
                Teléfono
                <input name="phone" required />
              </label>
              <label>
                Correo electrónico
                <input name="email" type="email" />
              </label>
              <label>
                Dirección de entrega
                <input name="delivery_address" />
              </label>
              <label>
                Método de pago
                <select name="payment_method">
                  <option value="pending">Por confirmar</option>
                  <option value="manual_transfer">Transferencia manual</option>
                  <option value="cash">Efectivo</option>
                </select>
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
