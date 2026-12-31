#!/bin/sh
set -e

# Render entrega el puerto en $PORT. Apache escucha en ese puerto.
PORT="${PORT:-8080}"
sed -i "s/^Listen .*/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

# Render borra /uploads en cada reinicio: restaura las imágenes guardadas en la base.
timeout 30 php /var/www/html/backend/bin/uploads-sync.php || true

exec apache2-foreground
