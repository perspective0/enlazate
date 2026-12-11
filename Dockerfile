# ENLÁZATE: PHP + Apache sirve solo la API y /uploads. El frontend vive en Netlify.

FROM composer:2 AS vendor
WORKDIR /app/backend
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --ignore-platform-reqs

FROM php:8.3-apache

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libpng-dev libjpeg62-turbo-dev libfreetype6-dev libzip-dev libonig-dev \
      pkg-config ca-certificates \
 && docker-php-ext-configure gd --with-freetype --with-jpeg \
 && docker-php-ext-install -j"$(nproc)" gd pdo_mysql mbstring opcache \
 && a2enmod rewrite headers \
 && rm -rf /var/lib/apt/lists/*

ENV APACHE_DOCUMENT_ROOT=/var/www/html/backend/public
RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
 && sed -ri -e 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf

WORKDIR /var/www/html
COPY backend/ /var/www/html/backend/
COPY --from=vendor /app/backend/vendor /var/www/html/backend/vendor

COPY docker/uploads.conf /etc/apache2/conf-available/uploads.conf
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh \
 && a2enconf uploads \
 && mkdir -p /var/www/html/storage/uploads /var/www/html/storage/rate /var/www/html/backend/uploads \
 && chown -R www-data:www-data /var/www/html/storage /var/www/html/backend/uploads

EXPOSE 8080
CMD ["/usr/local/bin/entrypoint.sh"]
