// Quita barras dobles al inicio y después del dominio en URLs guardadas.
export function cleanUrl(value: string): string {
  const text = String(value || "").trim();
  if (text === "") return "";
  if (text.startsWith("//uploads/")) return text.slice(1);
  if (text.startsWith("//")) return `https:${text}`;
  return text.replace(/^(https?:\/\/[^/]+)\/{2,}/i, "$1/");
}
