# Despliegue en Ubuntu VPS

1. Instalar Nginx, PHP 8.3+, extensiones `pdo_mysql`, `mbstring`, `fileinfo`, `gd` y MySQL/MariaDB.
2. Publicar el frontend compilado (`frontend/dist`) en el dominio público.
3. Configurar `api.enlazate.com.do` hacia `backend/public` mediante PHP-FPM.
4. Ejecutar `composer install --no-dev --optimize-autoloader` en `backend`.
5. Crear `.env` fuera de Git con credenciales de base de datos y dominios reales.
6. Ejecutar las migraciones SQL en orden, de `001_initial.sql` a `011_staff_page_scope.sql`. En una base nueva:
   ```bash
   for f in database/migrations/*.sql; do mysql -u root -p enlazate < "$f"; done
   ```
   En una base existente aplica solo las pendientes antes de desplegar el código nuevo, por ejemplo:
   ```bash
   mysql -u root -p enlazate < database/migrations/011_staff_page_scope.sql
   ```
   La migración 011 agrega `admins.page_id`. Después de aplicarla, asigna un restaurante a cada acceso del equipo en `/admin/team`; hasta entonces ese acceso verá “Falta tu restaurante” en `/staff`.
7. Crear el primer administrador usando `backend/bin/hash-password.php`.
8. Configurar HTTPS con Let's Encrypt y activar cookies Secure.
9. Otorgar al proceso PHP escritura únicamente en `storage/uploads` y `storage/rate`.
10. No exponer `backend/src`, `backend/vendor`, migraciones ni archivos privados.

El frontend debe usar `VITE_API_URL=https://api.enlazate.com.do`. Cambiar `FRONTEND_ORIGIN` y `APP_ENV=production` en el entorno de la API.

En Railway, mantener `backend` como directorio raíz del servicio PHP. `backend/composer.json` declara `ext-pdo_mysql` para que Railpack instale el controlador MySQL requerido por PDO.

En Netlify, publicar `frontend/dist`. El archivo `frontend/public/_redirects` conserva el proxy `/api/*` hacia Railway y reescribe las rutas de la aplicación a `index.html` para que URLs como `/admin` funcionen al abrirlas directamente.
