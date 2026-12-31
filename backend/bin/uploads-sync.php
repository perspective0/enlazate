<?php
declare(strict_types=1);
// Sincroniza las imágenes públicas de /uploads con la tabla upload_files.
// Render borra el disco en cada reinicio o despliegue: la base conserva las
// imágenes y este script las devuelve a disco al arrancar el contenedor.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['HTTP_HOST'] = 'localhost';
putenv('SESSION_DRIVER=files');
require __DIR__ . '/../src/bootstrap.php';
try {
    $result = uploads_sync_with_db();
    echo 'Imágenes sincronizadas: ' . $result['uploaded'] . ' guardadas en la base, ' . $result['restored'] . " restauradas en disco.\n";
    exit(0);
} catch (Throwable $e) {
    fwrite(STDERR, 'No se pudo sincronizar /uploads: ' . $e->getMessage() . "\n");
    exit(1);
}
