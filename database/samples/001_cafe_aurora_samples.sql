-- Muestras permanentes del módulo de páginas digitales.
-- Negocio ficticio "Café Aurora". No incluye el modelo de menú.
-- Ejecutar: mysql -u root enlazate < database/samples/001_cafe_aurora_samples.sql

SET NAMES utf8mb4;

INSERT INTO digital_pages
  (customer_id, slug, page_type, title, subtitle, logo_url, cover_url, content, is_public)
VALUES
  (NULL, 'muestra-wifi', 'wifi',
   'Wi-Fi Café Aurora',
   'Internet gratis para clientes, sin registro y sin límite de tiempo.',
   '/muestras/cafe-aurora-logo.jpg', '/muestras/cafe-aurora-portada.jpg',
   '{"network":"CafeAurora_Guest","password":"aurora2026"}', 1),

  (NULL, 'muestra-contacto', 'contact',
   'Hablemos de tu próximo café',
   'Pedidos para llevar, reservas de mesa y eventos privados.',
   '/muestras/cafe-aurora-logo.jpg', '/muestras/cafe-aurora-portada.jpg',
   '{"phone":"+1 809 555 0142","email":"hola@cafeaurora.do"}', 1),

  (NULL, 'muestra-resenas', 'reviews',
   'Tu opinión cuenta',
   'Cuéntanos cómo fue tu visita y ayúdanos a seguir mejorando.',
   '/muestras/cafe-aurora-logo.jpg', '/muestras/cafe-aurora-portada.jpg',
   '{"url":"https://www.google.com/search?q=Caf%C3%A9+Aurora+Santo+Domingo+rese%C3%B1as"}', 1),

  (NULL, 'muestra-ubicacion', 'maps',
   'Ven a visitarnos',
   'Estamos en el corazón de la Zona Colonial, a pasos de la Plaza España.',
   '/muestras/cafe-aurora-logo.jpg', '/muestras/cafe-aurora-portada.jpg',
   '{"address":"Calle Las Damas 12, Zona Colonial, Santo Domingo","url":"https://maps.google.com/?q=Calle+Las+Damas+12+Santo+Domingo"}', 1),

  (NULL, 'muestra-whatsapp', 'whatsapp',
   'Escríbenos por WhatsApp',
   'Reservas, pedidos para llevar y entregas en menos de 10 minutos.',
   '/muestras/cafe-aurora-logo.jpg', '/muestras/cafe-aurora-portada.jpg',
   '{"phone":"+1 809 555 0142","url":"https://wa.me/18095550142?text=Hola%20Caf%C3%A9%20Aurora"}', 1),

  (NULL, 'muestra-enlaces', 'linktree',
   'Café Aurora',
   'Café de especialidad en la Zona Colonial. Todo lo que necesitas, a un toque.',
   '/muestras/cafe-aurora-logo.jpg', '/muestras/cafe-aurora-portada.jpg',
   '{"links":[{"label":"Síguenos en Instagram","url":"https://instagram.com/cafeaurora.do"},{"label":"Pide por WhatsApp","url":"https://wa.me/18095550142?text=Hola%20Caf%C3%A9%20Aurora"},{"label":"Cómo llegar","url":"https://maps.google.com/?q=Calle+Las+Damas+12+Santo+Domingo"},{"label":"Nuestro TikTok","url":"https://tiktok.com/@cafeaurora.do"},{"label":"Síguenos en Facebook","url":"https://facebook.com/cafeaurora.do"},{"label":"Reservar una mesa","url":"https://wa.me/18095550142?text=Quiero%20reservar%20una%20mesa"}]}', 1)
ON DUPLICATE KEY UPDATE
  page_type = VALUES(page_type),
  title = VALUES(title),
  subtitle = VALUES(subtitle),
  logo_url = VALUES(logo_url),
  cover_url = VALUES(cover_url),
  content = VALUES(content),
  is_public = VALUES(is_public);
