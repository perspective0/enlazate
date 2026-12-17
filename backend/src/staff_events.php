<?php
declare(strict_types=1);

// Avisos en vivo para el panel del equipo. Cada restaurante tiene un archivo
// con sus últimos eventos y el panel los recibe por Server-Sent Events (SSE).

function staff_events_dir(): string {
    $dir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'staff-events';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    return $dir;
}

function staff_events_file(int $pageId): string {
    return staff_events_dir() . DIRECTORY_SEPARATOR . $pageId . '.json';
}

function staff_events_read(int $pageId): array {
    $file = staff_events_file($pageId);
    if (!is_file($file)) return [];
    $raw = @file_get_contents($file);
    $list = $raw ? json_decode($raw, true) : [];
    return is_array($list) ? $list : [];
}

// Guarda un evento con id creciente. Se conservan solo los últimos 40.
function staff_events_publish(int $pageId, string $type, array $payload, int $adminId, string $adminName): void {
    try {
        $lockFile = staff_events_dir() . DIRECTORY_SEPARATOR . $pageId . '.lock';
        $lock = @fopen($lockFile, 'c');
        if ($lock) flock($lock, LOCK_EX);
        $list = staff_events_read($pageId);
        $lastId = $list ? (int)($list[count($list) - 1]['id'] ?? 0) : 0;
        $list[] = [
            'id' => $lastId + 1,
            'type' => $type,
            'payload' => $payload,
            'admin_id' => $adminId,
            'admin_name' => $adminName,
            'at' => date('c'),
        ];
        if (count($list) > 40) $list = array_slice($list, -40);
        $file = staff_events_file($pageId);
        $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (@file_put_contents($tmp, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX) !== false) {
            @rename($tmp, $file);
        } else {
            @unlink($tmp);
        }
        if ($lock) {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    } catch (Throwable $error) {
        error_log('enlazate staff events: ' . $error->getMessage());
    }
}

// Mantiene abierta la conexión del panel y envía cada evento nuevo. La
// conexión dura pocos segundos para no ocupar un proceso de Apache mucho
// tiempo; el navegador la vuelve a abrir solo con Last-Event-ID.
function staff_events_stream(int $pageId): never {
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
    @ini_set('zlib.output_compression', '0');
    @ini_set('output_buffering', '0');
    @ini_set('implicit_flush', '1');
    @set_time_limit(0);
    while (ob_get_level() > 0) ob_end_clean();
    header('Content-Type: text/event-stream; charset=utf-8');
    header('Cache-Control: no-cache, no-store, must-revalidate');
    header('X-Accel-Buffering: no');
    header('Connection: keep-alive');

    $events = staff_events_read($pageId);
    $maxId = $events ? (int)($events[count($events) - 1]['id'] ?? 0) : 0;
    $lastId = isset($_SERVER['HTTP_LAST_EVENT_ID']) && $_SERVER['HTTP_LAST_EVENT_ID'] !== ''
        ? (int)$_SERVER['HTTP_LAST_EVENT_ID']
        : $maxId;
    echo "retry: 2500\n\n";
    @ob_flush();
    flush();

    $deadline = microtime(true) + 20;
    $lastPing = microtime(true);
    while (microtime(true) < $deadline) {
        $events = staff_events_read($pageId);
        foreach ($events as $event) {
            $id = (int)($event['id'] ?? 0);
            if ($id <= $lastId) continue;
            $lastId = $id;
            $data = json_encode($event, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($data === false) continue;
            echo 'id: ' . $id . "\n";
            echo "event: staff-event\n";
            echo 'data: ' . $data . "\n\n";
            @ob_flush();
            flush();
        }
        if (microtime(true) - $lastPing >= 5) {
            $lastPing = microtime(true);
            echo ": ping\n\n";
            @ob_flush();
            flush();
        }
        if (connection_aborted()) break;
        usleep(300000);
    }
    exit;
}

function staff_events_routes(string $path, string $method): void {
    if ($path !== '/api/staff/events') return;
    $admin = require_staff();
    if ($method !== 'GET') json_response(['message' => 'Método no permitido'], 405);
    $pageId = (int)($_GET['page_id'] ?? 0);
    if ($pageId < 1) json_response(['message' => 'Restaurante inválido'], 422);
    require_staff_page($admin, $pageId);
    try {
        table_page_or_404(db(), $pageId);
    } catch (Throwable $error) {
        json_response(['message' => 'No se pudo abrir el canal de avisos'], 500);
    }
    staff_events_stream($pageId);
}
