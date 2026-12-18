export type MenuLang = "es" | "en";

export type MenuItemMeta = {
  name_en?: string;
  description_en?: string;
  allergens?: string[];
};

export type MenuI18n = {
  language_enabled?: boolean;
  allergens_enabled?: boolean;
  categories?: Record<string, { name_en?: string }>;
  items?: Record<string, MenuItemMeta>;
};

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
};

export function tr(lang: MenuLang, text: string): string {
  if (lang !== "en") return text;
  return EN[text] ?? text;
}
