# Instalación local

1. Crear la base de datos y ejecutar las migraciones de `database/migrations/` en orden, de `001_initial.sql` a `012_sessions.sql`, desde phpMyAdmin o MySQL:
   - `001_initial.sql`, `002_commerce.sql`: núcleo del panel, catálogo y pedidos.
   - `003_digital_pages.sql`, `004_production_design.sql`: páginas digitales y producción.
   - `005_linktree_pages.sql`: páginas de enlaces.
   - `006_digital_page_analytics.sql`: vistas y clics de páginas digitales.
   - `007_table_ordering.sql`: servicio en mesa (mesas, pedidos y solicitudes).
   - `008_participant_expiry.sql`: índice para participaciones vencidas.
   - `009_admin_roles.sql`: roles `owner` y `staff`.
   - `010_table_request_close.sql`: el cliente puede pedir el cierre de la mesa.
   - `011_staff_page_scope.sql`: cada acceso del equipo queda fijo a un restaurante.
   - `012_sessions.sql`: tabla `php_sessions` para guardar las sesiones en la base.

   Desde la raíz del proyecto:
   ```bash
   for f in database/migrations/*.sql; do mysql -u root -p enlazate < "$f"; done
   ```

   Las migraciones 007 a 012 empiezan con `USE enlazate;`. Si tu base tiene otro nombre, quita esa línea o cópiala sin ella:
   ```bash
   sed '1{/^USE /d;}' database/migrations/011_staff_page_scope.sql | mysql -u root -p NOMBRE_DB
   ```

   No repitas una migración ya aplicada: da error. La 011 deja `admins.page_id` en `NULL`, así que cada acceso del equipo debe recibir su restaurante en `/admin/team`.
2. Copiar `.env.example` a `.env` en la raíz y `frontend/.env.example` a `frontend/.env`.
3. Servir la API: `php -S localhost:8080 -t backend/public`.
4. Instalar y ejecutar el frontend: `cd frontend; npm install; npm run dev`.
5. Crear un hash de contraseña con `php backend/bin/hash-password.php "una-clave-larga"`; insertar el resultado en `admins` usando una conexión local segura.

En producción usar HTTPS, cookies Secure, un usuario de base de datos sin privilegios globales, secretos fuera de Git y backups cifrados.
