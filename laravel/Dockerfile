FROM php:8.3-cli

# Install ekstensi wajib Laravel & MySQL/TiDB SSL
RUN apt-get update && apt-get install -y \
    git unzip libzip-dev libpng-dev libonig-dev libxml2-dev ca-certificates \
    && docker-php-ext-install pdo_mysql mbstring zip exif pcntl bcmath gd \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Composer
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html
COPY . .

# Install dependency production
RUN composer install --no-dev --optimize-autoloader --no-interaction

# Permission folder storage & cache
RUN chmod -R 775 storage bootstrap/cache
COPY start.sh /start.sh
RUN chmod +x /start.sh

EXPOSE 8000
CMD ["/start.sh"]