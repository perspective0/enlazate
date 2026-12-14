-- Catálogo inicial de productos ENLÁZATE.
-- Los precios quedan en 0 hasta que se definan. Se pueden editar en el panel.
-- Ejecutar: mysql -u root enlazate < database/migrations/013_products_catalog.sql

SET NAMES utf8mb4;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Menú digital', 'menu-digital',
       'Tu carta siempre al día. Actualiza precios y platos sin reimprimir nada.', 0, 1
FROM product_categories c WHERE c.slug = 'menu'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Menú con pedidos en mesa', 'menu-pedidos-mesa',
       'Tus clientes piden desde el teléfono y el pedido llega directo a cocina.', 0, 1
FROM product_categories c WHERE c.slug = 'menu'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Displays para reseñas', 'displays-resenas',
       'Lleva a tus clientes directo a Google o a tus redes con un solo escaneo.', 0, 1
FROM product_categories c WHERE c.slug = 'opiniones'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Tarjetas NFC', 'tarjetas-nfc',
       'Comparte tu contacto, tu carta o tus redes con un toque al teléfono.', 0, 1
FROM product_categories c WHERE c.slug = 'nfc'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Página digital del negocio', 'pagina-digital-negocio',
       'Un solo enlace con tu menú, tus redes, tu ubicación y tu WhatsApp.', 0, 1
FROM product_categories c WHERE c.slug = 'contacto'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Rótulos y displays QR', 'rotulos-displays-qr',
       'Acrílicos y soportes impresos con tu marca para mesas y mostrador.', 0, 1
FROM product_categories c WHERE c.slug = 'senaliza'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'QR para WiFi y redes', 'qr-wifi-redes',
       'Tus clientes se conectan al WiFi o te siguen sin escribir contraseñas.', 0, 1
FROM product_categories c WHERE c.slug = 'wifi'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Tarjetas de presentación digitales', 'tarjetas-presentacion-digitales',
       'Tu contacto completo en un QR o NFC. Sin repartir papeles.', 0, 1
FROM product_categories c WHERE c.slug = 'contacto'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;

INSERT INTO products (category_id, name, slug, description, price_dop, is_active)
SELECT c.id, 'Encuestas y formularios', 'encuestas-formularios',
       'Recoge opiniones y datos de tus clientes con un formulario en QR.', 0, 1
FROM product_categories c WHERE c.slug = 'opiniones'
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id), is_active = 1;
