import { ArrowRight, Compass } from "lucide-react";

const WHATSAPP = "18293861067";

const waLink = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
  "Hola ENLÁZATE, no encontré una página de su web y quiero información."
)}`;

export default function NotFound() {
  return (
    <div className="store not-found">
      <header className="public-nav">
        <a href="/" className="brand">
          <span className="brand-mark">↗</span> ENLÁZATE
        </a>
        <span className="store-title">Página no encontrada</span>
      </header>

      <main className="not-found-main">
        <span className="not-found-badge">
          <Compass size={20} />
        </span>
        <p className="eyebrow">ERROR 404</p>
        <h1>Esta página no existe.</h1>
        <p className="not-found-lead">
          El enlace puede estar mal escrito o la página cambió de lugar. Tu
          negocio sigue a un escaneo de distancia.
        </p>
        <div className="not-found-actions">
          <a className="button" href="/">
            Ir a la home <ArrowRight size={16} />
          </a>
          <a className="button secondary" href="/catalogo">
            Ver catálogo
          </a>
        </div>
        <a className="not-found-wa" href={waLink} target="_blank" rel="noreferrer">
          ¿Buscabas algo? Escríbenos por WhatsApp
        </a>
      </main>
    </div>
  );
}
