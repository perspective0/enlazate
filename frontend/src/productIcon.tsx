import {
  ClipboardList,
  Contact,
  CreditCard,
  Globe,
  MessageSquareQuote,
  Signpost,
  UtensilsCrossed,
  Wifi,
  QrCode,
  type LucideIcon,
} from "lucide-react";

const rules: [RegExp, LucideIcon][] = [
  [/encuesta|formulario/i, ClipboardList],
  [/men[uú]|carta|plato|pedido/i, UtensilsCrossed],
  [/rese[ñn]a|opini[oó]n|google/i, MessageSquareQuote],
  [/p[aá]gina|enlace|web/i, Globe],
  [/r[oó]tulo|se[ñn]aliza|display|acr[ií]lico/i, Signpost],
  [/wifi|wi-fi|redes|qr/i, Wifi],
  [/presentaci[oó]n|contacto/i, Contact],
  [/nfc|tarjeta/i, CreditCard],
];

// Elige un icono según el nombre y la categoría del producto.
export function productIcon(text: string): LucideIcon {
  const found = rules.find(([pattern]) => pattern.test(text));
  return found ? found[1] : QrCode;
}
