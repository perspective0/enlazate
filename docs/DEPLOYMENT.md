# Despliegue en Ubuntu VPS

1. Instalar Nginx, PHP 8.3+, extensiones `pdo_mysql`, `mbstring`, `fileinfo`, `gd` y MySQL/MariaDB.
2. Publicar el frontend compilado (`frontend/dist`) en el dominio público.
3. Configurar `api.enlazate.com.do` hacia `backend/public` mediante PHP-FPM.
4. Ejecutar `composer install --no-dev --optimize-autoloader` en `backend`.
5. Crear `.env` fuera de Git con credenciales de base de datos y dominios reales.
6. Ejecutar las migraciones SQL en orden, de `001_initial.sql` a `016_upload_files.sql`. En una base nueva:
   ```bash
   for f in database/migrations/*.sql; do mysql -u root -p enlazate < "$f"; done
   ```
   En una base existente aplica solo las pendientes antes de desplegar el código nuevo, por ejemplo:
   ```bash
   mysql -u root -p enlazate < database/migrations/011_staff_page_scope.sql
   ```
   La migración 011 agrega `admins.page_id`. Después de aplicarla, asigna un restaurante a cada acceso del equipo en `/admin/team`; hasta entonces ese acceso verá “Falta tu restaurante” en `/staff`.
   La migración 012 crea `php_sessions`, la tabla que guarda las sesiones cuando usas `SESSION_DRIVER=db`.
7. Crear el primer administrador usando `backend/bin/hash-password.php`.
8. Configurar HTTPS con Let's Encrypt y activar cookies Secure.
9. Otorgar al proceso PHP escritura únicamente en `storage/uploads` y `storage/rate`.
10. No exponer `backend/src`, `backend/vendor`, migraciones ni archivos privados.

El frontend debe usar `VITE_API_URL=https://api.enlazate.com.do`. Cambiar `FRONTEND_ORIGIN` y `APP_ENV=production` en el entorno de la API.

En Railway, mantener `backend` como directorio raíz del servicio PHP. `backend/composer.json` declara `ext-pdo_mysql` para que Railpack instale el controlador MySQL requerido por PDO.

## Render + TiDB Cloud

Render aloja solo el backend, con Docker: la API PHP, los enlaces cortos `/r/` y las imágenes de `/uploads`. El frontend se publica en Vercel (con `vercel.json` en la raíz) y su proxy `/api/*` y `/uploads/*` apuntan a Render. El contenedor no compila ni copia el frontend.

1. Crea una instancia **TiDB Cloud Starter** (la llamada antes Serverless). Anota el host, el puerto `4000`, el usuario con prefijo, la contraseña y el nombre de la base.
2. Crea la base en TiDB y aplica las migraciones en orden desde tu máquina:
   ```bash
   mysql -h HOST -P 4000 -u USUARIO -p --ssl-mode=VERIFY_IDENTITY -e "CREATE DATABASE IF NOT EXISTS enlazate"
   for f in database/migrations/*.sql; do mysql -h HOST -P 4000 -u USUARIO -p --ssl-mode=VERIFY_IDENTITY -D enlazate < "$f"; done
   ```
3. En Render, crea un **Blueprint** desde este repositorio. Toma `render.yaml` y el `Dockerfile`. Si prefieres hacerlo a mano, elige tipo **Web Service**, runtime **Docker**, plan **Free**, y salud en `/api/health`.
4. Define las variables:
   - `APP_ENV=production`
   - `APP_URL=https://enlazate.onrender.com`: es la base de `/uploads` y de los enlaces `/r/`. Debe ser la URL de Render.
   - `FRONTEND_ORIGIN=https://enlazate.vercel.app`: el dominio de Vercel. Permite CORS y las llamadas directas a la API. Si usas un dominio propio, pon ese dominio.
   - `VAPID_SUBJECT=https://enlazate.vercel.app`: debe coincidir con el dominio público del frontend. Si usas un dominio propio o el de Netlify, pon ese dominio.
   - `DB_HOST`, `DB_PORT=4000`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`.
   - `DB_SSL=true`. TiDB Cloud exige TLS; el contenedor ya trae el certificado del sistema.
   - `SESSION_DRIVER=db` para que un reinicio no cierre la sesión del equipo.
5. Primer despliegue. Abre `/api/health`; debe responder `{"ok":true}`.
6. Crea o migra tus datos: usuarios de `/admin`, páginas, mesas y productos.

Límites del plan Free de Render:

- El servicio se apaga tras 15 minutos sin tráfico y tarda cerca de un minuto en despertar.
- El disco es temporal. Las imágenes públicas de `/uploads` se guardan también en la tabla `upload_files` de TiDB y el contenedor las restaura al arrancar con `backend/bin/uploads-sync.php`. Los archivos privados de `storage/uploads` (sección Archivos del admin) siguen en el disco temporal. Las URLs externas o de terceros no se pierden.
- 750 horas de instancia al mes por cuenta.
- TiDB Cloud Starter gratis da 5 GiB de almacenamiento y 50 millones de unidades de petición al mes.

TiDB es compatible con MySQL. Estas diferencias ya están resueltas en las migraciones y en el código:

- El listado de QR usa `COUNT(*)` en vez de `SQL_CALC_FOUND_ROWS` y `FOUND_ROWS()`.
- TiDB no acepta claves foráneas en una tabla que tiene columnas generadas. Por eso `table_sessions` y `table_carts` no las llevan; el historial se borra con `table_purge_page()` al eliminar una página. En MySQL y MariaDB funciona igual, sin esas claves.
- TiDB no ve en el mismo `ALTER` la columna nueva, su índice ni su clave foránea. La migración 011 usa una sentencia por paso.
- El cliente `mysql` antiguo de XAMPP no acepta `--ssl-mode`. Usa `--ssl` en esa máquina.
- El servidor exige TLS. `DB_SSL=true` activa el cifrado y `bootstrap.php` busca el certificado en `DB_SSL_CA`, luego en `openssl.cafile` y al final en `/etc/ssl/certs/ca-certificates.crt`.
- No uses la base `sys`. Crea `enlazate` y pon ese nombre en `DB_NAME`.
- Así se cargan los datos de una base local existente. El `--insert-ignore` evita choques con los datos que ya crean las migraciones:
  ```bash
  mysqldump -u root --no-create-info --skip-triggers --complete-insert --insert-ignore \
    --ignore-table=enlazate.php_sessions enlazate > datos.sql
  ```

En Vercel: importa el repositorio y deja la configuración del proyecto por defecto. El **Root Directory** debe quedar vacío o en la raíz del repo (`./`). No pongas `frontend`, o el build busca `frontend/frontend/package.json` y falla. El archivo `vercel.json` de la raíz instala y compila `frontend`, publica `frontend/dist`, reenvía `/api/*` y `/uploads/*` a `https://enlazate.onrender.com`, y reescribe las rutas a `index.html` para que `/admin` y `/staff` funcionen al abrirlas directamente. No definas `VITE_API_URL`. Como el navegador ve un solo dominio, la cookie de sesión (`SameSite=Strict`) se envía sin problema.

Al cambiar de dominio, actualiza en Render `FRONTEND_ORIGIN` y `VAPID_SUBJECT` con el dominio nuevo. Si el dominio cambia otra vez, haz lo mismo.

Netlify sigue funcionando con el mismo repositorio: base directory `frontend`, build `npm run build`, publish `frontend/dist`. El archivo `frontend/public/_redirects` hace el mismo proxy y las mismas reescrituras, pero Vercel no lo usa.
