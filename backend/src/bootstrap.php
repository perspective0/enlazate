<?php
declare(strict_types=1);

function pagination_params(array $queryParams): array {
    $page = max(1, (int)($queryParams['page'] ?? 1));
    $perPage = max(1, min(100, (int)($queryParams['per_page'] ?? 20)));
    $offset = ($page - 1) * $perPage;
    return [$page, $perPage, $offset];
}

$autoload = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'vendor' . DIRECTORY_SEPARATOR . 'autoload.php';
if (is_readable($autoload)) require_once $autoload;
$envFile = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . '.env';
if (is_readable($envFile)) { foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) { $line=trim($line); if ($line==='' || str_starts_with($line,'#') || !str_contains($line,'=')) continue; [$key,$value]=explode('=',$line,2); $key=trim($key); $value=trim($value," \t\n\r\0\x0B\""); if (getenv($key)===false) putenv($key.'='.$value); } }
// En producción los avisos van al log del servidor, no al cuerpo JSON.
if ((getenv('APP_ENV') ?: 'local') === 'production') { ini_set('display_errors', '0'); ini_set('log_errors', '1'); }
date_default_timezone_set(getenv('APP_TIMEZONE') ?: 'America/Santo_Domingo');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header('Content-Security-Policy: default-src \'self\'; frame-ancestors \'none\'; base-uri \'self\'; form-action \'self\'');
$origin = getenv('FRONTEND_ORIGIN') ?: 'http://localhost:5173';
header('Access-Control-Allow-Origin: ' . $origin);
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
session_name(getenv('SESSION_NAME') ?: 'enlazate_admin');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'domain' => '',
    'secure' => (getenv('APP_ENV') ?: 'local') === 'production',
    'httponly' => true,
    'samesite' => 'Strict'
]);
if ((getenv('SESSION_DRIVER') ?: 'files') === 'db') require __DIR__ . DIRECTORY_SEPARATOR . 'session_db.php';
session_start();
// Ruta del certificado de la CA: DB_SSL_CA, luego openssl.cafile y al final el
// paquete del sistema. Devuelve '' si ninguno existe.
function db_ca_path(): string {
    $candidates = [getenv('DB_SSL_CA') ?: '', ini_get('openssl.cafile') ?: '', '/etc/ssl/certs/ca-certificates.crt'];
    foreach ($candidates as $candidate) { if ($candidate !== '' && is_readable($candidate)) return $candidate; }
    return '';
}
// Corrige una sola vez las horas que guardó la base de datos antes de que su
// zona horaria se alineara con PHP. Solo toca filas antiguas: descarta las
// creadas después del corte y usa marcas de PHP (confirmed_at, expires_at) para
// separar las viejas de las nuevas cuando la hora coincide con el despliegue.
function db_fix_legacy_utc_times(PDO $pdo, int $offsetSeconds): void {
    if ($offsetSeconds === 0) return;
    $key = '_legacy_utc_shift_v1';
    try {
        $check = $pdo->prepare('SELECT 1 FROM settings WHERE setting_key = ? LIMIT 1');
        $check->execute([$key]);
        if ($check->fetchColumn()) return;
    } catch (Throwable $e) {
        error_log('enlazate db legacy times: ' . $e->getMessage());
        return;
    }
    // Corte: 2026-12-17 23:09:10 hora de Santo Domingo, cuando se desplegó la
    // corrección de zona horaria (commit 21abe4f). Una fila guardada antes de
    // esa hora con el código viejo está en UTC; después, ya está en hora local.
    $cutoff = '2026-12-17 23:09:10';
    $futureLimit = date('Y-m-d H:i:s', time() + 60);
    $seconds = abs($offsetSeconds);
    $expr = $offsetSeconds > 0
        ? "DATE_SUB(`%s`, INTERVAL $seconds SECOND)"
        : "DATE_ADD(`%s`, INTERVAL $seconds SECOND)";
    $targets = [
        // En table_orders, confirmed_at lo escribió PHP con la hora local. Si
        // created_at está 4 horas por delante, la fila es antigua.
        ['table_orders', 'created_at', ' OR (confirmed_at IS NOT NULL AND created_at BETWEEN DATE_ADD(confirmed_at, INTERVAL 230 MINUTE) AND DATE_ADD(confirmed_at, INTERVAL 250 MINUTE))'],
        ['table_order_status_history', 'created_at', ''],
        ['table_requests', 'created_at', ''],
        ['table_sessions', 'started_at', ''],
        // expires_at lo escribió PHP con la hora local: 12 horas después del
        // ingreso. Con el código viejo, joined_at quedaba 4 horas por delante
        // y la diferencia era de unas 8 horas.
        ['table_participants', 'joined_at', ' OR (expires_at IS NOT NULL AND TIMESTAMPDIFF(MINUTE, joined_at, expires_at) BETWEEN 455 AND 505)'],
        ['table_carts', 'created_at', ''],
        ['table_cart_items', 'created_at', ''],
        ['table_session_events', 'created_at', ''],
        ['orders', 'created_at', ''],
        ['order_status_history', 'created_at', ''],
        ['production_orders', 'created_at', ''],
        ['admins', 'last_login_at', ''],
        ['qr_scans', 'scanned_at', ''],
        ['qr_destination_history', 'created_at', ''],
        ['digital_page_views', 'viewed_at', ''],
        ['digital_page_clicks', 'clicked_at', ''],
        ['product_clicks', 'created_at', ''],
        ['audit_logs', 'created_at', ''],
        ['payments', 'created_at', ''],
        ['customers', 'created_at', ''],
    ];
    $pdo->beginTransaction();
    try {
        $mark = $pdo->prepare("INSERT INTO settings (setting_key, setting_value, is_secret) VALUES (?, 'done', 1)");
        $mark->execute([$key]);
        foreach ($targets as [$table, $column, $extra]) {
            $sql = "UPDATE `$table` SET `$column` = " . sprintf($expr, $column)
                . " WHERE `$column` IS NOT NULL AND (`$column` < ? OR `$column` > ?$extra)";
            $pdo->prepare($sql)->execute([$cutoff, $futureLimit]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('enlazate db legacy times: ' . $e->getMessage());
    }
}
function db(): PDO {
    static $pdo;
    if (!$pdo) {
        $options = [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC];
        // TiDB Cloud exige TLS en el punto de acceso público. Se activa también
        // cuando solo hay certificado, para no depender de DB_SSL.
        $ca = db_ca_path();
        $remote = !in_array(strtolower(getenv('DB_HOST') ?: '127.0.0.1'), ['127.0.0.1', 'localhost', '::1'], true);
        if (filter_var(getenv('DB_SSL') ?: '', FILTER_VALIDATE_BOOLEAN) || ($remote && $ca !== '')) {
            if ($ca !== '') $options[PDO::MYSQL_ATTR_SSL_CA] = $ca;
            $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = $ca !== '';
        }
        $pdo = new PDO(sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', getenv('DB_HOST') ?: '127.0.0.1', getenv('DB_PORT') ?: '3306', getenv('DB_NAME') ?: 'enlazate'), getenv('DB_USER') ?: 'root', getenv('DB_PASSWORD') ?: '', $options);
        // Mide la hora de la base de datos antes de cambiarla: si no coincide
        // con PHP, las filas antiguas se guardaron en otra zona horaria.
        $legacyOffset = null;
        try {
            $dbNow = (string)$pdo->query('SELECT NOW()')->fetchColumn();
            $parsed = strtotime($dbNow);
            if ($parsed !== false) $legacyOffset = $parsed - time();
        } catch (Throwable $e) {
            error_log('enlazate db clock: ' . $e->getMessage());
        }
        // Alinea NOW()/CURRENT_TIMESTAMP de la base de datos con la zona horaria de PHP.
        // Sin esto, en producción (TiDB en UTC) las horas salen 4 horas adelantadas.
        try {
            $offset = (new DateTimeImmutable('now'))->format('P');
            $pdo->exec("SET time_zone = '" . $offset . "'");
        } catch (Throwable $e) {
            error_log('enlazate db time_zone: ' . $e->getMessage());
        }
        if ($legacyOffset !== null && abs($legacyOffset) >= 1800) {
            db_fix_legacy_utc_times($pdo, $legacyOffset);
        }
    }
    return $pdo;
}
// Tareas lentas que se ejecutan después de enviar la respuesta (avisos push).
$GLOBALS['after_response_callbacks'] = [];
function after_response(callable $callback): void { $GLOBALS['after_response_callbacks'][] = $callback; }
register_shutdown_function(function (): void {
    if (empty($GLOBALS['after_response_callbacks'])) return;
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
    foreach ($GLOBALS['after_response_callbacks'] as $callback) {
        try { $callback(); } catch (Throwable $error) { error_log('enlazate after_response: ' . $error->getMessage()); }
    }
});
function json_response(mixed $data, int $status=200): never {
    http_response_code($status);
    $out = (string)json_encode($data, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    $pending = !empty($GLOBALS['after_response_callbacks']);
    // Con longitud fija el cliente sabe que la respuesta terminó y no espera
    // a que avance el envío del aviso en segundo plano.
    if ($pending) header('Content-Length: ' . strlen($out));
    echo $out;
    if ($pending) {
        if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
        while (ob_get_level() > 0) ob_end_flush();
        flush();
    }
    exit;
}
function body(): array { $data=json_decode(file_get_contents('php://input'), true); return is_array($data) ? $data : []; }
// Siempre se consulta la base: un acceso desactivado o con otro rol pierde su
// sesión abierta en la siguiente petición.
function admin_role(): string { if (empty($_SESSION['admin_id'])) return ''; try { $q=db()->prepare('SELECT role, is_active FROM admins WHERE id=? LIMIT 1'); $q->execute([(int)$_SESSION['admin_id']]); $row=$q->fetch(); } catch (Throwable $e) { return ''; } if ($row && (int)$row['is_active']===1 && in_array($row['role'],['owner','staff'],true)) { $_SESSION['admin_role']=$row['role']; return $row['role']; } unset($_SESSION['admin_id'],$_SESSION['admin_name'],$_SESSION['admin_email'],$_SESSION['admin_role'],$_SESSION['csrf']); return ''; }
// El propietario administra todo el panel.
function require_admin(): array { if (empty($_SESSION['admin_id'])) json_response(['message'=>'Autenticación requerida'],401); if (admin_role()!=='owner') json_response(['message'=>'Esta sección es solo para el propietario'],403); $s=$_SESSION['csrf'] ??= bin2hex(random_bytes(24)); return ['id'=>(int)$_SESSION['admin_id'],'csrf'=>$s,'role'=>'owner']; }
// El equipo atiende pedidos; el propietario también puede.
function require_staff(): array {
    if (empty($_SESSION['admin_id'])) json_response(['message'=>'Autenticación requerida'],401);
    $role=admin_role();
    if (!in_array($role,['owner','staff'],true)) json_response(['message'=>'No tienes permiso para esta sección'],403);
    $s=$_SESSION['csrf'] ??= bin2hex(random_bytes(24));
    $pageId=null;
    try { $q=db()->prepare('SELECT page_id FROM admins WHERE id=? LIMIT 1'); $q->execute([(int)$_SESSION['admin_id']]); $value=$q->fetchColumn(); $pageId=$value!==false&&$value!==null?(int)$value:null; } catch (Throwable $e) { $pageId=null; }
    return ['id'=>(int)$_SESSION['admin_id'],'csrf'=>$s,'role'=>$role,'page_id'=>$pageId];
}
// El equipo solo puede ver el restaurante que tiene asignado. El propietario
// (desarrollador) puede ver todos. Un acceso sin restaurante no ve ninguno.
function staff_page_scope(array $admin): ?int {
    if ($admin['role'] === 'owner') return null;
    return $admin['page_id'] !== null ? (int)$admin['page_id'] : -1;
}
function require_staff_page(array $admin, int $pageId): void {
    $scope = staff_page_scope($admin);
    if ($scope !== null && $scope !== $pageId) json_response(['message' => 'No tienes acceso a este restaurante'], 403);
}
function valid_destination(mixed $value): string { $url=trim((string)$value); if ($url==='' || strlen($url)>2048 || !filter_var($url,FILTER_VALIDATE_URL)) json_response(['message'=>'El destino no es una URL válida'],422); $scheme=strtolower((string)parse_url($url,PHP_URL_SCHEME)); if (!in_array($scheme,['http','https'],true)) json_response(['message'=>'Solo se permiten destinos HTTP o HTTPS'],422); if (preg_match('/[\x00-\x1F\x7F]/',$url) || preg_match('/^(javascript|data|vbscript):/i',$url)) json_response(['message'=>'Destino no permitido'],422); return $url; }
function public_qr_url(string $publicId): string { $base=rtrim(getenv('QR_BASE_URL') ?: ((getenv('APP_URL') ?: 'http://localhost:8080').'/r'),'/'); return $base.'/'.$publicId; }
// Directorio local de las imágenes públicas (/uploads). En Render es un disco
// temporal, así que cada imagen se guarda también en la tabla upload_files.
function uploads_dir(): string {
 $dir = dirname(__DIR__) . '/uploads';
 if (!is_dir($dir)) @mkdir($dir, 0755, true);
 return $dir;
}
// Guarda una imagen en disco y en la base de datos. Devuelve true solo si
// ambas copias quedaron escritas.
function upload_save(string $storage, string $binary, string $mime): bool {
 $written = @file_put_contents(uploads_dir() . '/' . $storage, $binary) !== false;
 $stored = false;
 try {
  $q = db()->prepare('INSERT INTO upload_files (name, mime_type, size_bytes, data) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE mime_type=VALUES(mime_type), size_bytes=VALUES(size_bytes), data=VALUES(data)');
  $q->bindValue(1, $storage);
  $q->bindValue(2, $mime);
  $q->bindValue(3, strlen($binary), PDO::PARAM_INT);
  $q->bindValue(4, $binary, PDO::PARAM_LOB);
  $q->execute();
  $stored = true;
 } catch (Throwable $e) {
  error_log('enlazate upload store: ' . $e->getMessage());
 }
 return $written && $stored;
}
// Copia a la base las imágenes que solo están en disco y devuelve a disco las
// que falten. Se ejecuta al arrancar el contenedor.
function uploads_sync_with_db(): array {
 $dir = uploads_dir();
 $known = [];
 foreach (db()->query('SELECT name FROM upload_files')->fetchAll(PDO::FETCH_COLUMN) as $name) $known[(string)$name] = true;
 $uploaded = 0;
 foreach (glob($dir . '/*') ?: [] as $path) {
  if (!is_file($path)) continue;
  $name = basename($path);
  if (isset($known[$name]) || !preg_match('/^[A-Za-z0-9._-]{1,190}$/', $name)) continue;
  $binary = @file_get_contents($path);
  if (!is_string($binary) || $binary === '' || strlen($binary) > 5242880) continue;
  $mime = (string)(new finfo(FILEINFO_MIME_TYPE))->buffer($binary);
  if (!str_starts_with($mime, 'image/')) continue;
  $q = db()->prepare('INSERT IGNORE INTO upload_files (name, mime_type, size_bytes, data) VALUES (?,?,?,?)');
  $q->bindValue(1, $name);
  $q->bindValue(2, $mime);
  $q->bindValue(3, strlen($binary), PDO::PARAM_INT);
  $q->bindValue(4, $binary, PDO::PARAM_LOB);
  $q->execute();
  if ($q->rowCount() > 0) $uploaded++;
 }
 $restored = 0;
 foreach (db()->query('SELECT name FROM upload_files')->fetchAll(PDO::FETCH_COLUMN) as $name) {
  $safe = basename((string)$name);
  $path = $dir . '/' . $safe;
  if ($safe === '' || is_file($path)) continue;
  $q = db()->prepare('SELECT data FROM upload_files WHERE name=?');
  $q->bindValue(1, $name);
  $q->execute();
  $binary = $q->fetchColumn();
  $q->closeCursor();
  if (is_string($binary) && $binary !== '' && @file_put_contents($path, $binary) !== false) $restored++;
 }
 return ['uploaded' => $uploaded, 'restored' => $restored];
}
// Copia una imagen externa al servidor y devuelve su ruta local (/uploads/...).
// Devuelve null si la descarga o el tipo de archivo fallan.
function copy_remote_image_to_uploads(string $url): ?string {
 $url = trim($url);
 if ($url === '' || !preg_match('#^https?://#i', $url)) return null;
 $parts = parse_url($url);
 $host = strtolower((string)($parts['host'] ?? ''));
 $path = (string)($parts['path'] ?? '');
 if ($host === '') return null;
 $selfHosts = array_filter([
  strtolower((string)parse_url((string)getenv('APP_URL'), PHP_URL_HOST)),
  strtolower((string)($_SERVER['HTTP_HOST'] ?? '')),
 ]);
 if (in_array($host, $selfHosts, true) && (str_starts_with($path, '/uploads/') || str_starts_with($path, '/muestras/'))) return $url;
 if ($host === 'localhost' || (filter_var($host, FILTER_VALIDATE_IP) && !filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE))) return null;
 $binary = null;
 if (function_exists('curl_init')) {
  $ch = curl_init($url);
  curl_setopt_array($ch, [
   CURLOPT_RETURNTRANSFER => true,
   CURLOPT_FOLLOWLOCATION => true,
   CURLOPT_MAXREDIRS => 3,
   CURLOPT_CONNECTTIMEOUT => 5,
   CURLOPT_TIMEOUT => 8,
   CURLOPT_MAXFILESIZE => 5242880,
   CURLOPT_USERAGENT => 'ENLAZATE/1.0',
  ]);
  $data = curl_exec($ch);
  $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  if (is_string($data) && $status >= 200 && $status < 300 && strlen($data) > 0 && strlen($data) <= 5242880) $binary = $data;
 } else {
  $context = stream_context_create(['http' => ['timeout' => 8, 'follow_location' => 1, 'max_redirects' => 3, 'user_agent' => 'ENLAZATE/1.0']]);
  $data = @file_get_contents($url, false, $context, 0, 5242881);
  if (is_string($data) && strlen($data) > 0 && strlen($data) <= 5242880) $binary = $data;
 }
 if ($binary === null) return null;
 $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($binary);
 $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'image/avif' => 'avif'];
 if (!isset($extensions[$mime])) return null;
 $storage = bin2hex(random_bytes(16)) . '-logo.' . $extensions[$mime];
 if (!upload_save($storage, $binary, $mime)) return null;
 return '/uploads/' . $storage;
}
// Limpia URLs guardadas: quita la doble barra tras el dominio y al inicio de rutas.
function normalize_asset_urls(mixed $value): mixed {
 if (is_array($value)) { foreach ($value as $key => $item) $value[$key] = normalize_asset_urls($item); return $value; }
 if (!is_string($value)) return $value;
 $text = trim($value);
 if ($text === '') return $text;
 if (str_starts_with($text, '//')) return str_starts_with($text, '//uploads/') ? substr($text, 1) : 'https:' . $text;
 return (string)preg_replace('#^(https?://[^/]+)/{2,}#i', '$1/', $text);
}
function new_public_id(PDO $pdo): string { do { $id=strtoupper(substr(bin2hex(random_bytes(8)),0,12)); $q=$pdo->prepare('SELECT 1 FROM qr_codes WHERE public_id=?'); $q->execute([$id]); } while ($q->fetchColumn()); return $id; }
function audit(int $adminId,string $action,string $entity,int $entityId,?array $metadata=null): void { $q=db()->prepare('INSERT INTO audit_logs (admin_id,action,entity_type,entity_id,metadata) VALUES (?,?,?,?,?)'); $q->execute([$adminId,$action,$entity,$entityId,$metadata ? json_encode($metadata,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES) : null]); }
function qr_type(string $type): string { $allowed=['url','menu','reviews','whatsapp','wifi','maps','contact','nfc']; if (!in_array($type,$allowed,true)) json_response(['message'=>'Tipo de QR inválido'],422); return $type; }
function qr_status(string $status): string { $allowed=['active','paused','expired','archived']; if (!in_array($status,$allowed,true)) json_response(['message'=>'Estado de QR inválido'],422); return $status; }
function user_device(): string { $ua=$_SERVER['HTTP_USER_AGENT'] ?? ''; return preg_match('/Mobile|Android|iPhone/i',$ua) ? 'mobile' : (preg_match('/Tablet|iPad/i',$ua) ? 'tablet' : 'desktop'); }
function storage_path(): string { $path=dirname(__DIR__,2).DIRECTORY_SEPARATOR.'storage'.DIRECTORY_SEPARATOR.'uploads'; if(!is_dir($path))mkdir($path,0750,true); return $path; }
function rate_limit(string $key,int $max,int $window): void { $dir=dirname(__DIR__,2).DIRECTORY_SEPARATOR.'storage'.DIRECTORY_SEPARATOR.'rate';if(!is_dir($dir))mkdir($dir,0750,true);$file=$dir.DIRECTORY_SEPARATOR.hash('sha256',$key).'.json';$now=time();$data=is_file($file)?json_decode((string)file_get_contents($file),true):[];if(!is_array($data)||($data['reset']??0)<$now)$data=['count'=>0,'reset'=>$now+$window];$data['count']++;file_put_contents($file,json_encode($data),LOCK_EX);if($data['count']>$max){header('Retry-After: '.max(1,$data['reset']-$now));json_response(['message'=>'Demasiados intentos. Intenta más tarde.'],429);}}

