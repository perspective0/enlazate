import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Menu,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import ProductPhoto from "./ProductPhoto";
import { productIcon } from "./productIcon";
import { trackClick } from "./track";
import "./marketing.css";

type Product = {
  id: number;
  name: string;
  description: string;
  price_dop: number;
  category?: string;
  lead_time_days?: number;
  slug?: string;
};

type Card = {
  name: string;
  description: string;
  tag: string;
  price?: number;
  slug?: string;
};

const fallbackProducts: Card[] = [
  {
    name: "Menú digital",
    slug: "menu-digital",
    description:
      "Tu carta siempre al día. Actualiza precios y platos sin reimprimir nada.",
    tag: "GASTRONOMÍA",
  },
  {
    name: "Menú con pedidos en mesa",
    slug: "menu-pedidos-mesa",
    description:
      "Tus clientes piden desde el teléfono y el pedido llega directo a cocina.",
    tag: "PEDIDOS",
  },
  {
    name: "Displays para reseñas",
    slug: "displays-resenas",
    description:
      "Lleva a tus clientes directo a Google o a tus redes con un solo escaneo.",
    tag: "REPUTACIÓN",
  },
  {
    name: "Tarjetas NFC",
    slug: "tarjetas-nfc",
    description:
      "Comparte tu contacto, tu carta o tus redes con un toque al teléfono.",
    tag: "NETWORKING",
  },
  {
    name: "Página digital del negocio",
    slug: "pagina-digital-negocio",
    description:
      "Un solo enlace con tu menú, tus redes, tu ubicación y tu WhatsApp.",
    tag: "PRESENCIA",
  },
  {
    name: "Rótulos y displays QR",
    slug: "rotulos-displays-qr",
    description:
      "Acrílicos y soportes impresos con tu marca para mesas y mostrador.",
    tag: "DISEÑO",
  },
  {
    name: "QR para WiFi y redes",
    slug: "qr-wifi-redes",
    description:
      "Tus clientes se conectan al WiFi o te siguen sin escribir contraseñas.",
    tag: "CONEXIÓN",
  },
  {
    name: "Tarjetas de presentación digitales",
    slug: "tarjetas-presentacion-digitales",
    description:
      "Tu contacto completo en un QR o NFC. Sin repartir papeles.",
    tag: "CONTACTO",
  },
  {
    name: "Encuestas y formularios",
    slug: "encuestas-formularios",
    description:
      "Recoge opiniones y datos de tus clientes con un formulario en QR.",
    tag: "DATOS",
  },
];

const benefits = [
  {
    icon: QrCode,
    title: "Un código para todo",
    text: "Menú, redes, reseñas o contacto. Todo conectado a un mismo QR.",
  },
  {
    icon: RefreshCw,
    title: "Siempre actualizado",
    text: "Cambia el destino cuando quieras. El código impreso no cambia.",
  },
  {
    icon: Smartphone,
    title: "Sin apps ni registros",
    text: "Tus clientes solo escanean. No instalan nada ni crean cuentas.",
  },
  {
    icon: ShieldCheck,
    title: "Diseño que dura",
    text: "Materiales de calidad, pensados para el uso diario de tu negocio.",
  },
];

const bandItems = [
  "Menú digital",
  "Pedidos en mesa",
  "Tarjetas NFC",
  "Displays QR",
  "Reseñas",
  "WiFi y redes",
];

// Revela el texto palabra por palabra cuando entra en pantalla.
function KineticText({
  text,
  highlight,
  as: Tag = "h2",
  className = "",
}: {
  text: string;
  highlight?: string;
  as?: "h1" | "h2";
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const words = text.split(" ");
  const Heading = Tag as "h1" | "h2";
  return (
    <Heading
      ref={ref}
      className={`kinetic${seen ? " is-in" : ""} ${className}`.trim()}
    >
      {words.map((word, i) => (
        <span key={`${word}-${i}`}>
          <span className="kw">
            <span className="kw-in" style={{ ["--i" as string]: i }}>
              {highlight && word.replace(/[.,]$/, "") === highlight ? (
                <em>{word}</em>
              ) : (
                word
              )}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </Heading>
  );
}

export default function Marketing({ api }: { api: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    fetch(`${api}/api/products`)
      .then((r) => r.json())
      .then((d) => setProducts(d.items || []))
      .catch(() => {});
  }, [api]);

  const cards: Card[] = products.length
    ? products.slice(0, 9).map((p) => ({
        name: p.name,
        description:
          p.description || "Una solución conectada para tu negocio.",
        tag: (p.category || "ENLÁZATE").replace(/^Enlázate\s+/i, ""),
        price: p.price_dop,
        slug: p.slug,
      }))
    : fallbackProducts;

  return (
    <div className="marketing">
      <header className="marketing-nav">
        <a href="/" className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </a>
        <nav className={mobile ? "mobile-open" : ""}>
          <a href="#soluciones" onClick={() => setMobile(false)}>
            Soluciones
          </a>
          <a href="#como-funciona" onClick={() => setMobile(false)}>
            Cómo funciona
          </a>
          <a href="#faq" onClick={() => setMobile(false)}>
            Preguntas frecuentes
          </a>
          <a
            className="button small"
            href="https://wa.me/18293861067"
            target="_blank"
            rel="noreferrer"
          >
            Hablar por WhatsApp <ArrowRight size={14} />
          </a>
        </nav>
        <button
          className="mobile-menu"
          aria-label="Abrir menú"
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? <X /> : <Menu />}
        </button>
      </header>

      <main>
        <section className="marketing-hero">
          <div className="hero-copy">
            <p className="eyebrow">SOLUCIONES DIGITALES PARA NEGOCIOS</p>
            <KineticText
              as="h1"
              text="Tu negocio, a un escaneo de distancia."
              highlight="escaneo"
            />
            <p className="lead">
              Tarjetas QR, menús digitales y displays NFC que conectan a tus
              clientes con tu marca en segundos. Sin apps, sin registros y sin
              complicaciones.
            </p>
            <div className="hero-actions">
              <a className="button" href="#soluciones">
                Ver soluciones <ArrowRight size={16} />
              </a>
              <a className="text-link" href="#como-funciona">
                Así funciona
              </a>
            </div>
            <div className="trust-line">
              <ShieldCheck size={16} /> QR permanente · Actualizable · Sin cuenta
              para tus clientes
            </div>
          </div>
          <div className="hero-media">
            <img
              src="/images/escaneame-acrilico.webp"
              alt="Display acrílico ENLÁZATE con código QR"
            />
            <div className="hero-badge">
              <ScanLine size={16} />
              <span>Escanea y listo</span>
            </div>
          </div>
        </section>

        <section className="marketing-benefits">
          {benefits.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <span className="benefit-icon">
                <Icon size={20} />
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </section>

        <div className="kinetic-band" aria-hidden="true">
          <div className="kinetic-track">
            {[0, 1].map((copy) => (
              <span key={copy}>
                {bandItems.map((item) => (
                  <span key={item}>
                    {item} <i>✦</i>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>

        <section id="como-funciona" className="how">
          <p className="eyebrow">SIMPLE PARA TI, FÁCIL PARA TUS CLIENTES</p>
          <KineticText text="Del papel a la experiencia digital." />
          <p className="how-lead">
            Tres pasos. Tú eliges el producto y nosotros hacemos el resto.
          </p>
          <ol className="how-grid">
            <li>
              <div className="how-step">
                <span className="how-icon">
                  <QrCode size={18} />
                </span>
                <b>01</b>
              </div>
              <h3>Elige una solución</h3>
              <p>Selecciona el producto que mejor encaja con tu negocio.</p>
            </li>
            <li>
              <div className="how-step">
                <span className="how-icon">
                  <Sparkles size={18} />
                </span>
                <b>02</b>
              </div>
              <h3>Nosotros lo configuramos</h3>
              <p>Preparamos tu QR dinámico y el diseño para producción.</p>
            </li>
            <li>
              <div className="how-step">
                <span className="how-icon">
                  <RefreshCw size={18} />
                </span>
                <b>03</b>
              </div>
              <h3>Actualiza cuando quieras</h3>
              <p>Cambia el destino sin imprimir un código nuevo.</p>
            </li>
          </ol>
          <a className="button how-cta" href="#soluciones">
            Ver soluciones <ArrowRight size={16} />
          </a>
        </section>

        <section id="soluciones" className="marketing-products">
          <div className="section-heading">
            <div>
              <p className="eyebrow">CATÁLOGO</p>
              <KineticText text="Soluciones listas para usar." />
            </div>
            <a className="text-link" href="/catalogo">
              Ver catálogo completo <ArrowRight size={15} />
            </a>
          </div>
          <div className="marketing-product-grid">
            {cards.map((c) => {
              const Icon = productIcon(`${c.name} ${c.tag}`);
              return (
              <article key={c.name}>
                <ProductPhoto slug={c.slug} name={c.name} />
                <div className="product-top">
                  <span className="product-icon">
                    <Icon size={18} />
                  </span>
                  <span className="product-tag">{c.tag}</span>
                </div>
                <h3>{c.name}</h3>
                <p>{c.description}</p>
                {"price" in c && Number(c.price) > 0 ? (
                  <strong>
                    Desde RD${" "}
                    {Number(c.price).toLocaleString("es-DO", {
                      minimumFractionDigits: 2,
                    })}
                  </strong>
                ) : null}
                <a
                  href={
                    c.slug ? `/catalogo?q=${encodeURIComponent(c.name)}` : "/catalogo"
                  }
                  onClick={() => trackClick(api, c.slug, "home")}
                >
                  Ver producto <ArrowRight size={14} />
                </a>
              </article>
              );
            })}
          </div>
        </section>

        <section className="showcase">
          <article className="showcase-row">
            <div className="showcase-media portrait">
              <img
                src="/images/menu-digital-sistema.webp"
                alt="Menú digital de un negocio visto en un teléfono"
              />
            </div>
            <div className="showcase-copy">
              <p className="eyebrow">MENÚS DIGITALES</p>
              <KineticText text="Tu carta, siempre al día." />
              <p>
                Cambia precios, agrega platos o marca lo que se agotó en
                minutos. El QR de tu mesa sigue siendo el mismo.
              </p>
              <ul>
                <li>
                  <Check size={16} /> Actualización al instante
                </li>
                <li>
                  <Check size={16} /> Diseño a la medida de tu marca
                </li>
                <li>
                  <Check size={16} /> Funciona en cualquier teléfono
                </li>
              </ul>
            </div>
          </article>
          <article className="showcase-row reverse">
            <div className="showcase-media">
              <img
                src="/images/tarjeta-nfc-enlazate.webp"
                alt="Tarjeta NFC ENLÁZATE por el frente y por detrás"
              />
            </div>
            <div className="showcase-copy">
              <p className="eyebrow">NFC Y QR</p>
              <KineticText text="Comparte más con un toque." />
              <p>
                Tarjetas y displays que acercan a tus clientes a tu contacto,
                tus reseñas y tus redes sin escribir nada.
              </p>
              <ul>
                <li>
                  <Check size={16} /> Un toque o un escaneo
                </li>
                <li>
                  <Check size={16} /> Destino editable cuando quieras
                </li>
                <li>
                  <Check size={16} /> Acabado profesional y duradero
                </li>
              </ul>
            </div>
          </article>
        </section>

        <section id="faq" className="faq">
          <div>
            <p className="eyebrow">PREGUNTAS FRECUENTES</p>
            <h2>Lo importante, claro.</h2>
          </div>
          <div>
            <details open>
              <summary>¿Qué pasa si cambio mi menú o enlace?</summary>
              <p>
                Actualizamos el destino desde ENLÁZATE. Tu código impreso sigue
                funcionando.
              </p>
            </details>
            <details>
              <summary>¿Mis clientes necesitan registrarse?</summary>
              <p>
                No. Tus clientes solo escanean y acceden a la experiencia
                pública.
              </p>
            </details>
            <details>
              <summary>¿Puedo pedir por WhatsApp?</summary>
              <p>
                Sí. También puedes crear un pedido desde nuestro catálogo sin
                crear una cuenta.
              </p>
            </details>
            <details>
              <summary>¿Cuánto tarda mi pedido?</summary>
              <p>
                Depende del producto. Te confirmamos el tiempo de entrega al
                recibir tu solicitud.
              </p>
            </details>
          </div>
        </section>

        <section className="marketing-cta">
          <div>
            <Sparkles size={22} />
            <KineticText text="¿Listo para conectar tu negocio?" />
            <p>
              Cuéntanos qué necesitas y te ayudamos a elegir la mejor solución.
            </p>
          </div>
          <div className="cta-actions">
            <a
              className="button"
              href="https://wa.me/18293861067"
              target="_blank"
              rel="noreferrer"
            >
              Escríbenos por WhatsApp <ArrowRight size={16} />
            </a>
            <a className="text-link light" href="/catalogo">
              Explorar catálogo
            </a>
          </div>
        </section>
      </main>

      <footer className="marketing-footer">
        <div className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </div>
        <span>Tu negocio, más conectado.</span>
        <span>
          <a href="mailto:hola@enlazate.com.do">hola@enlazate.com.do</a>
        </span>
        <span>© 2026 ENLÁZATE</span>
      </footer>
    </div>
  );
}
