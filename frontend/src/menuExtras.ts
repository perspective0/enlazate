import { useEffect, useState } from "react";

export type MenuLang = "es" | "en";

export type MenuItemMeta = {
  name_en?: string;
  description_en?: string;
  allergens?: string[];
  tags?: string[];
  featured?: boolean;
};

export type MenuI18n = {
  language_enabled?: boolean;
  allergens_enabled?: boolean;
  categories?: Record<string, { name_en?: string }>;
  items?: Record<string, MenuItemMeta>;
};

export const ITEM_TAGS: { code: string; es: string; en: string }[] = [
  { code: "recommended", es: "Recomendado", en: "Recommended" },
  { code: "spicy", es: "Picante", en: "Spicy" },
  { code: "vegetarian", es: "Vegetariano", en: "Vegetarian" },
  { code: "new", es: "Nuevo", en: "New" },
];

export function itemTagLabel(code: string, lang: MenuLang): string {
  const found = ITEM_TAGS.find((tag) => tag.code === code);
  if (!found) return code;
  return lang === "en" ? found.en : found.es;
}

export const ALLERGENS: { code: string; es: string; en: string }[] = [
  { code: "gluten", es: "Gluten", en: "Gluten" },
  { code: "crustaceans", es: "Crustáceos", en: "Crustaceans" },
  { code: "eggs", es: "Huevos", en: "Eggs" },
  { code: "fish", es: "Pescado", en: "Fish" },
  { code: "peanuts", es: "Cacahuetes", en: "Peanuts" },
  { code: "soy", es: "Soja", en: "Soy" },
  { code: "milk", es: "Leche", en: "Milk" },
  { code: "nuts", es: "Frutos de cáscara", en: "Tree nuts" },
  { code: "celery", es: "Apio", en: "Celery" },
  { code: "mustard", es: "Mostaza", en: "Mustard" },
  { code: "sesame", es: "Sésamo", en: "Sesame" },
  { code: "sulphites", es: "Sulfitos", en: "Sulphites" },
  { code: "lupins", es: "Altramuces", en: "Lupins" },
  { code: "molluscs", es: "Moluscos", en: "Molluscs" },
];

export function getMenuI18n(content: unknown): MenuI18n {
  if (!content || typeof content !== "object") return {};
  const value = (content as Record<string, unknown>).menu_i18n;
  return value && typeof value === "object" ? (value as MenuI18n) : {};
}

export function allergenLabel(code: string, lang: MenuLang): string {
  const found = ALLERGENS.find((allergen) => allergen.code === code);
  if (!found) return code;
  return lang === "en" ? found.en : found.es;
}

const EN: Record<string, string> = {
  "Menú": "Menu",
  "Buscar en el menú": "Search the menu",
  "Buscar por plato o ingrediente…": "Search dishes or ingredients…",
  "Llamar al personal": "Call the waiter",
  "Pedir la cuenta": "Request the bill",
  "Enlaces del negocio": "Business links",
  "Wi‑Fi y contacto": "Wi‑Fi and contact",
  "El menú todavía no tiene productos.": "The menu has no items yet.",
  "No encontramos platos con": "No dishes found for",
  "Prueba otra palabra.": "Try another word.",
  "Agregar": "Add",
  "Carrito": "Cart",
  "Ver carrito": "View cart",
  "Tu nombre": "Your name",
  "Entrar a mi mesa": "Join my table",
  "Entrando…": "Joining…",
  "Únete a la mesa": "Join the table",
  "Abre esta mesa para pedir": "Open this table to order",
  "Volver": "Back",
  "Cerrar": "Close",
  "Enviar pedido": "Send order",
  "Enviando…": "Sending…",
  "Total": "Total",
  "Nota para el personal (opcional)": "Note for the staff (optional)",
  "Todavía no hay productos aquí.": "No items here yet.",
  "Quitar dispositivo": "Remove device",
  "Recuperar mi participación": "Recover my session",
  "¿Ya estabas en la mesa? Recupera tu participación": "Already at the table? Recover your session",
  "Solo para mí": "Just for me",
  "Toda la mesa": "Whole table",
  "Enviar solicitud": "Send request",
  "Nota (opcional)": "Note (optional)",
  "¿Para quién es la solicitud?": "Who is the request for?",
  "Calculando el consumo…": "Calculating your bill…",
  "Tu consumo": "Your total",
  "Total de la mesa": "Table total",
  "Pedidos compartidos": "Shared orders",
  "Solicitar el cierre de la mesa": "Request to close the table",
  "Cierre solicitado. Espera a que el personal lo confirme.": "Close requested. Wait for the staff to confirm.",
  "Cuenta pedida": "Bill requested",
  "Cierre pedido": "Close requested",
  "Asistencia pedida": "Assistance requested",
  "Menú digital · ENLÁZATE": "Digital menu · ENLÁZATE",
  "Si tienes alguna alergia, avisa al personal.": "If you have an allergy, tell the staff.",
  "Alérgenos": "Allergens",
  "Producto agotado": "Sold out",
  "Ver más": "See more",
  "Cerrar sesión": "Log out",
  "Quitar dispositivo": "Remove device",
  "SERVICIO EN MESA": "TABLE SERVICE",
  "La mesa está abierta con": "The table is open with",
  "persona": "person",
  "personas": "people",
  ". Escribe tu nombre para entrar.": ". Enter your name to join.",
  "Escribe tu nombre. No necesitas cuenta, correo ni contraseña.": "Enter your name. You do not need an account, email or password.",
  "RECUPERAR PARTICIPACIÓN": "RECOVER SESSION",
  "Entrar desde otro dispositivo": "Join from another device",
  "Usa el nombre y el código de 6 dígitos que viste al entrar.": "Use the name and 6-digit code you saw when you joined.",
  "Código de recuperación": "Recovery code",
  "Verificando…": "Checking…",
  "Recuperar mi participación": "Recover my session",
  "La mesa se cerró. Gracias por tu visita.": "The table is closed. Thank you for visiting.",
  "Tu participación caducó. Entra otra vez con tu nombre.": "Your session expired. Enter again with your name.",
  "Tu participación caducó por inactividad. Entra otra vez.": "Your session expired from inactivity. Enter again.",
  "¿Quitar este dispositivo de la mesa? Podrás volver con tu código de recuperación.": "Remove this device from the table? You can return with your recovery code.",
  "Dispositivo desconectado. Usa tu código de recuperación para volver.": "Device disconnected. Use your recovery code to return.",
  "¿Enviar el pedido por": "Send the order for",
  "Después no se puede cambiar.": "You cannot change it after sending.",
  "Pedido": "Order",
  "enviado": "sent",
  "producto": "item",
  "productos": "items",
  "Queda pendiente hasta que el personal lo acepte.": "It stays pending until the staff accepts it.",
  "Cerrar confirmación": "Close confirmation",
  "Cerrar aviso del pedido": "Close order notice",
  "Tus pedidos": "Your orders",
  "Compartido de la mesa": "Shared with the table",
  "Mi pedido": "My order",
  "Cancelado": "Cancelled",
  "Pendiente": "Pending",
  "Aceptado": "Accepted",
  "En preparación": "Preparing",
  "Listo": "Ready",
  "Entregado": "Delivered",
  "El personal aceptó tu pedido.": "The staff accepted your order.",
  "Tu pedido está en preparación.": "Your order is being prepared.",
  "Tu pedido está listo. El personal lo llevará a la mesa.": "Your order is ready. The staff will bring it to your table.",
  "Tu pedido fue entregado. ¡Buen provecho!": "Your order was delivered. Enjoy your meal!",
  "Tu pedido fue cancelado": "Your order was cancelled",
  "Tu pedido": "Your order",
  "cambió de estado": "changed status",
  "avanzó": "advanced",
  "de tus pedidos cambiaron de estado": "of your orders changed status",
  "Cuenta pedida": "Bill requested",
  "Cierre pedido": "Close requested",
  "Asistencia pedida": "Assistance requested",
  "Solo para ti": "Just for you",
  "Cerrar solicitud": "Close request",
  "Calculando el consumo…": "Calculating your bill…",
  "pedido": "order",
  "pedidos": "orders",
  "persona ": "person",
  "personas ": "people",
  "Pedidos compartidos": "Shared orders",
  "Cierre solicitado. Espera a que el personal lo confirme.": "Close requested. Wait for the staff to confirm.",
  "Solicitar el cierre de la mesa": "Request to close the table",
  "¿Para quién es la solicitud?": "Who is the request for?",
  "Solo para mí": "Just for me",
  "Nota (opcional)": "Note (optional)",
  "Ej. Traer la cuenta por separado": "E.g. Bring separate bills",
  "Enviar solicitud": "Send request",
  "TU PEDIDO": "YOUR ORDER",
  "Cerrar carrito": "Close cart",
  "Mi carrito": "My cart",
  "Carrito de la mesa": "Table cart",
  "Compartido de la mesa ": "Shared with the table ",
  "Todos en la mesa ven y editan este carrito.": "Everyone at the table sees and edits this cart.",
  "Solo tú ves y editas este carrito.": "Only you see and edit this cart.",
  "Todavía no hay productos aquí.": "No items here yet.",
  "c/u": "each",
  "Agregado por": "Added by",
  "Este producto ya no está disponible. Quítalo para enviar el pedido.": "This item is no longer available. Remove it to send the order.",
  "Ej. Sin cebolla, bien cocido": "E.g. No onion, well done",
  "Nota para": "Note for",
  "Cancelar": "Cancel",
  "Guardando…": "Saving…",
  "Guardar nota": "Save note",
  "Editar nota": "Edit note",
  "Agregar nota": "Add note",
  "Quitar uno de": "Remove one",
  "Agregar uno de": "Add one",
  "Quitar": "Remove",
  "del carrito": "from cart",
  "Nota para el personal (opcional)": "Note for the staff (optional)",
  "Ej. Sin cebolla, traer todo junto": "E.g. No onion, bring everything together",
  "Enviar pedido": "Send order",
  "El pedido queda pendiente hasta que el personal lo acepte. Los precios se confirman en el restaurante.": "The order stays pending until the staff accepts it. Prices are confirmed at the restaurant.",
  "ENLACES DEL NEGOCIO": "BUSINESS LINKS",
  "Cerrar Wi‑Fi": "Close Wi‑Fi",
  "Red": "Network",
  "Copiada": "Copied",
  "Copiar": "Copy",
  "Abre los ajustes de Wi‑Fi de tu teléfono, elige la red y escribe la contraseña.": "Open your phone Wi‑Fi settings, choose the network and enter the password.",
  "Limpiar búsqueda": "Clear search",
  "Categorías": "Categories",
  "No se pudo completar la operación": "Could not complete the operation",
  "No se pudo abrir esta mesa": "Could not open this table",
  "Esta mesa no está disponible": "This table is not available",
  "La mesa no está disponible": "The table is not available",
  "No se pudo abrir la mesa. Intenta otra vez.": "Could not open the table. Try again.",
  "Escribe tu nombre para entrar": "Enter your name to join",
  "El nombre no puede superar 40 caracteres": "The name cannot exceed 40 characters",
  "El código debe tener 6 dígitos": "The code must have 6 digits",
  "La mesa no tiene una sesión abierta": "The table does not have an open session",
  "El nombre y el código no coinciden con ninguna participación": "The name and code do not match any session",
  "Tu participación terminó. Vuelve a entrar con tu nombre.": "Your session ended. Enter again with your name.",
  "La mesa ya está cerrada": "The table is already closed",
  "El tipo de carrito no es válido": "The cart type is not valid",
  "La cantidad debe estar entre 1 y 20": "The quantity must be between 1 and 20",
  "La nota no puede superar 255 caracteres": "The note cannot exceed 255 characters",
  "Este producto no pertenece a este menú": "This item does not belong to this menu",
  "Este producto no está disponible ahora": "This item is not available now",
  "Este producto no tiene precio para pedir": "This item has no price to order",
  "No se pudo abrir el carrito": "Could not open the cart",
  "No puedes pedir más de 20 unidades de este producto": "You cannot order more than 20 units of this item",
  "Este producto ya no está en el carrito": "This item is no longer in the cart",
  "Este carrito es de otra persona": "This cart belongs to another person",
  "No hay cambios para guardar": "There are no changes to save",
  "Agrega productos antes de enviar el pedido": "Add items before sending the order",
  "Este carrito ya fue enviado": "This cart was already sent",
  "El carrito está vacío": "The cart is empty",
  "Un producto del carrito ya no está disponible. Quítalo para continuar.": "An item in the cart is no longer available. Remove it to continue.",
  "El tipo de solicitud no es válido": "The request type is not valid",
  "El alcance de la solicitud no es válido": "The request scope is not valid",
  "Demasiados intentos. Intenta más tarde.": "Too many attempts. Try again later.",
  "No pudiste entrar": "Could not join",
  "No pudimos verificarte": "Could not verify you",
  "No se pudo agregar el producto": "Could not add the item",
  "No se pudo cambiar la cantidad": "Could not change the quantity",
  "No se pudo quitar el producto": "Could not remove the item",
  "No se pudo guardar la nota": "Could not save the note",
  "No se pudo enviar el pedido": "Could not send the order",
  "No se pudo calcular el consumo": "Could not calculate the bill",
  "No se pudo enviar la solicitud": "Could not send the request",
  "Resumen informativo. El pago se realiza con el personal.": "Informational summary. Payment is made with the staff.",
  "Mesa no disponible": "Table not available",
  "Pide ayuda al personal del restaurante para volver a entrar.": "Ask the restaurant staff for help to join again.",
  "Cargando el menú…": "Loading the menu…",
  "Te uniste a la mesa abierta como": "You joined the open table as",
  "Abriste la mesa como": "You opened the table as",
  "Agregado al carrito compartido de la mesa.": "Added to the shared table cart.",
  "Agregado a tu carrito.": "Added to your cart.",
  "Guarda tu código:": "Save your code:",
  "Te sirve para volver a tu participación desde otro teléfono. No lo compartas.": "Use it to return to your session from another phone. Do not share it.",
  "Entendido": "Got it",
  "ya estaba enviado": "was already sent",
  "enviado": "sent",
  ". El personal lo confirmará.": ". The staff will confirm it.",
  "Ya hay una solicitud abierta para el personal.": "There is already an open request for the staff.",
  "Cierre solicitado. El personal debe confirmarlo.": "Close requested. The staff must confirm it.",
  "Pedido de cuenta enviado. El personal viene a la mesa.": "Bill request sent. The staff is coming to the table.",
  "Aviso enviado. El personal viene a la mesa.": "Notice sent. The staff is coming to the table.",
  "Reseña": "Review",
  "Reseñas": "Reviews",
  "Cómo llegar": "Directions",
  "Llamar": "Call",
  "Teléfono": "Phone",
  "Correo": "Email",
  "Sitio web": "Website",
  "Página web": "Website",
  "Menú": "Menu",
  "Pedir por WhatsApp": "Order on WhatsApp",
  "Pide por WhatsApp": "Order on WhatsApp",
  "Escríbenos": "Message us",
  "Contáctanos": "Contact us",
  "Contacto": "Contact",
  "Ubicación": "Location",
  "WhatsApp": "WhatsApp",
  "Instagram": "Instagram",
  "Facebook": "Facebook",
  "TikTok": "TikTok",
  "Delivery": "Delivery",
  "Domicilio": "Delivery",
  "Reservar": "Book",
  "Reservar mesa": "Book a table",
  "Reservar una mesa": "Book a table",
  "Reservas": "Reservations",
  "Horario": "Opening hours",
  "Horarios": "Opening hours",
  "Nosotros": "About us",
  "Nuestra historia": "Our story",
  "Visítanos": "Visit us",
  "Síguenos en Instagram": "Follow us on Instagram",
  "Síguenos en Facebook": "Follow us on Facebook",
  "Nuestro TikTok": "Our TikTok",
  "Eventos privados": "Private events",
  "Menú infantil": "Kids menu",
  "Carta actualizada al instante": "Menu updated instantly",
  "Acceso Wi-Fi": "Wi-Fi access",
  "Conéctate en un toque": "Connect in one tap",
  "Hablemos cuando quieras": "Let's talk anytime",
  "Tu opinión nos ayuda a crecer": "Your feedback helps us grow",
  "Ven a visitarnos": "Come visit us",
  "Atención directa y rápida": "Fast, direct service",
  "Enlaces": "Links",
  "Todo tu mundo en un solo lugar": "Your whole world in one place",
  "Pronto tendremos enlaces aquí": "Links coming soon",
  "Estamos preparando todos nuestros accesos directos.": "We are preparing all our quick links.",
  "Redes sociales": "Social networks",
  "Comparte esta página": "Share this page",
  "Copiar enlace": "Copy link",
  "Copiar enlace de esta página": "Copy this page link",
  "Enlace copiado": "Link copied",
  "No encontramos esta página": "We could not find this page",
  "Cargando…": "Loading…",
  "Destacado": "Featured",
  "Recomendado": "Recommended",
  "Picante": "Spicy",
  "Vegetariano": "Vegetarian",
  "Nuevo": "New",
  "Agotado": "Sold out",
  "sección": "section",
  "secciones": "sections",
  "Reseñas verificadas": "Verified reviews",
  "Respuesta rápida": "Quick reply",
  "Chat directo": "Direct chat",
  "Red:": "Network:",
  "Con contraseña": "Password protected",
  "Red abierta": "Open network",
  "Red disponible": "Available network",
  "Escanea el código o copia la contraseña para entrar.": "Scan the code or copy the password to join.",
  "Esta red no requiere contraseña.": "This network does not need a password.",
  "Contraseña": "Password",
  "Mostrar contraseña": "Show password",
  "Ocultar contraseña": "Hide password",
  "Copiar contraseña": "Copy password",
  "Contraseña copiada": "Password copied",
  "Escanea para conectar": "Scan to connect",
  "Abre los ajustes de Wi-Fi en tu teléfono.": "Open the Wi-Fi settings on your phone.",
  "Escanea el código o elige la red": "Scan the code or choose the network",
  "Escribe la contraseña y listo.": "Enter the password and you are done.",
  "Elige el canal que prefieras.": "Choose your preferred channel.",
  "Llamar ahora": "Call now",
  "Escribir correo": "Send email",
  "Correo copiado": "Email copied",
  "Copiar correo": "Copy email",
  "Contacto en preparación": "Contact details coming soon",
  "Muy pronto publicaremos nuestros datos de contacto.": "We will publish our contact details very soon.",
  "Te responderemos lo antes posible.": "We will reply as soon as possible.",
  "¿Disfrutaste tu visita?": "Did you enjoy your visit?",
  "Cada reseña nos ayuda a mejorar y a que más personas nos encuentren.": "Every review helps us improve and helps more people find us.",
  "Dejar una reseña": "Leave a review",
  "El enlace de reseñas estará disponible pronto.": "The review link will be available soon.",
  "Solo te toma un minuto y significa mucho para nosotros.": "It only takes a minute and means a lot to us.",
  "Estamos aquí": "We are here",
  "Abrir en Google Maps": "Open in Google Maps",
  "La ubicación estará disponible pronto.": "The location will be available soon.",
  "Se abre tu app de mapas en una pestaña nueva.": "Your maps app opens in a new tab.",
  "¡Hola! 👋 ¿En qué te podemos ayudar hoy?": "Hi! 👋 How can we help you today?",
  "En línea": "Online",
  "Escríbenos por WhatsApp": "Message us on WhatsApp",
  "Conversación directa al": "Direct chat with",
  "Atención personalizada al instante.": "Instant personal service.",
  "Abrir chat": "Open chat",
  "El chat estará disponible pronto.": "Chat will be available soon.",
  "Número copiado": "Number copied",
  "Copiar número": "Copy number",
  "Respondemos normalmente en pocos minutos.": "We usually reply in a few minutes.",
  "Próximamente": "Coming soon",
  "Anterior": "Previous",
  "Siguiente": "Next",
  "Avisos de pedido": "Order alerts",
  "Activar avisos de pedido": "Enable order alerts",
  "Te avisamos cuando tu pedido esté listo, aunque tengas el móvil bloqueado.": "We will notify you when your order is ready, even if your phone is locked.",
  "Avisos activados": "Alerts on",
  "No se pudieron activar los avisos.": "Could not enable alerts.",
  "Tu pedido está listo": "Your order is ready",
  "Tu negocio, más conectado.": "Your business, more connected.",
};

export function tr(lang: MenuLang, text: string): string {
  if (lang !== "en") return text;
  return EN[text] ?? text;
}

export function hasFixedTranslation(text: string): boolean {
  return Object.prototype.hasOwnProperty.call(EN, text);
}

// Traducción automática de textos libres (platos, secciones, enlaces).
// Se consulta /api/translate una sola vez por texto y se guarda en el navegador.
const AUTO_TRANSLATION_KEY = "enlazate:auto-translations:v1";
let autoTranslations: Record<string, string> = (() => {
  try {
    const raw = window.localStorage.getItem(AUTO_TRANSLATION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object")
      return parsed as Record<string, string>;
  } catch {
    // Sin almacenamiento local disponible.
  }
  return {};
})();
const pendingTranslations = new Set<string>();
let persistTimer: number | undefined;

function persistAutoTranslations() {
  if (persistTimer) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = undefined;
    try {
      const entries = Object.entries(autoTranslations).slice(-1500);
      autoTranslations = Object.fromEntries(entries);
      window.localStorage.setItem(
        AUTO_TRANSLATION_KEY,
        JSON.stringify(autoTranslations),
      );
    } catch {
      // Sin almacenamiento local disponible.
    }
  }, 250);
}

export function useAutoTranslations(
  api: string,
  texts: string[],
  enabled: boolean,
): Record<string, string> {
  const [, setTick] = useState(0);
  const key = texts.join("\u0001");
  useEffect(() => {
    if (!enabled) return;
    const missing = Array.from(
      new Set(
        texts
          .map((text) => (text || "").trim())
          .filter(
            (text) =>
              text !== "" &&
              !hasFixedTranslation(text) &&
              !(text in autoTranslations) &&
              !pendingTranslations.has(text),
          ),
      ),
    );
    if (!missing.length) return;
    const chunks: string[][] = [];
    for (let index = 0; index < missing.length; index += 30)
      chunks.push(missing.slice(index, index + 30));
    for (const chunk of chunks) chunk.forEach((text) => pendingTranslations.add(text));
    let cancelled = false;
    void (async () => {
      let changed = false;
      for (const chunk of chunks) {
        try {
          const response = await fetch(`${api}/api/translate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texts: chunk, from: "es", to: "en" }),
          });
          const data = await response.json().catch(() => ({}));
          const map =
            data && typeof data.translations === "object" && data.translations
              ? (data.translations as Record<string, unknown>)
              : {};
          for (const text of chunk) {
            const value = typeof map[text] === "string" ? String(map[text]).trim() : "";
            if (value && value !== text) {
              autoTranslations[text] = value;
              changed = true;
            }
          }
        } catch {
          // Si falla la traducción, se muestra el texto original.
        } finally {
          chunk.forEach((text) => pendingTranslations.delete(text));
        }
      }
      if (changed) {
        persistAutoTranslations();
        if (!cancelled) setTick((value) => value + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
    // El contenido de `texts` queda representado por `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, enabled, key]);
  return autoTranslations;
}

export function autoText(
  translations: Record<string, string>,
  text: string | null | undefined,
): string {
  const value = (text || "").trim();
  if (!value) return "";
  return EN[value] ?? (translations[value] || value);
}

export function hasAutoText(translations: Record<string, string>, text: string): boolean {
  const value = (text || "").trim();
  return value !== "" && Boolean(translations[value]);
}
