import { useState } from "react";

/* Foto del producto en /images/products/<slug>.jpg.
   Si el archivo no existe, no muestra nada y la tarjeta sigue igual. */
export default function ProductPhoto({
  slug,
  name,
}: {
  slug?: string | null;
  name: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!slug || failed) return null;
  return (
    <img
      className="product-photo"
      src={`/images/products/${slug}.jpg`}
      alt={name}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
