<?php
declare(strict_types=1);

// Mesas con QR permanente y acceso público al menú de cada mesa.
// Etapa 1: creación y gestión de mesas. Las sesiones y los pedidos se añaden
// sobre estas mismas tablas.

function table_code_alphabet(): string { return 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; }

function table_random_code(int $length): string {
    $alphabet = table_code_alphabet();
    $code = '';
    for ($i = 0; $i < $length; $i++) $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    return $code;
}

function table_unique_public_id(PDO $pdo): string {
    do {
        $code = table_random_code(10);
        $query = $pdo->prepare('SELECT 1 FROM restaurant_tables WHERE public_id = ?');
        $query->execute([$code]);
    } while ($query->fetchColumn());
    return $code;
}

// Misma configuración que los QR dinámicos: QR_BASE_URL, luego APP_URL, luego
// localhost. La base de QR termina en /r (el enlace permanente del QR), así que
// se quita para obtener la raíz del sitio.
function table_public_base(): string {
    $base = rtrim(getenv('QR_BASE_URL') ?: ((getenv('APP_URL') ?: 'http://localhost:8080') . '/r'), '/');
    if (str_ends_with($base, '/r')) $base = substr($base, 0, -2);
    return $base;
}

function table_public_link(string $slug, string $publicId): string {
    return '/r/' . $slug . '/mesa/' . $publicId;
}

function table_qr_payload(string $slug, string $publicId): string {
    return table_public_base() . table_public_link($slug, $publicId);
}

function table_payload(array $table, string $slug): array {
    return [
        'id' => (int)$table['id'],
        'public_id' => $table['public_id'],
        'label' => $table['label'],
        'zone' => $table['zone'],
        'seats' => $table['seats'] !== null ? (int)$table['seats'] : null,
        'sort_order' => (int)$table['sort_order'],
        'is_active' => (int)$table['is_active'],
        'link' => table_public_link($slug, $table['public_id']),
        'qr_value' => table_qr_payload($slug, $table['public_id']),
    ];
}

function table_valid_label(mixed $value): string {
    $label = trim((string)$value);
    if ($label === '') json_response(['message' => 'El nombre de la mesa es obligatorio'], 422);
    if (mb_strlen($label) > 80) json_response(['message' => 'El nombre de la mesa no puede superar 80 caracteres'], 422);
    return $label;
}

function table_valid_zone(mixed $value): ?string {
    $zone = trim((string)$value);
    if ($zone === '') return null;
    if (mb_strlen($zone) > 80) json_response(['message' => 'La zona no puede superar 80 caracteres'], 422);
    return $zone;
}

function table_valid_seats(mixed $value): ?int {
    if ($value === null || $value === '') return null;
    $seats = (int)$value;
    if ($seats < 1 || $seats > 99) json_response(['message' => 'Los asientos deben estar entre 1 y 99'], 422);
    return $seats;
}

function table_flag(mixed $value, int $fallback): int {
    if ($value === null) return $fallback;
    if (!in_array($value, [0, 1, '0', '1', false, true], true)) json_response(['message' => 'El estado de la mesa no es válido'], 422);
    return in_array($value, [1, '1', true], true) ? 1 : 0;
}

function table_page_or_404(PDO $pdo, int $pageId): array {
    $query = $pdo->prepare('SELECT id, slug, title, page_type FROM digital_pages WHERE id = ?');
    $query->execute([$pageId]);
    $page = $query->fetch();
    if (!$page) json_response(['message' => 'Página digital no encontrada'], 404);
    if ($page['page_type'] !== 'menu') json_response(['message' => 'Solo las páginas de menú pueden tener mesas'], 422);
    return $page;
}

function table_record_or_404(PDO $pdo, int $pageId, int $tableId): array {
    $query = $pdo->prepare('SELECT * FROM restaurant_tables WHERE id = ? AND page_id = ?');
    $query->execute([$tableId, $pageId]);
    $table = $query->fetch();
    if (!$table) json_response(['message' => 'Mesa no encontrada'], 404);
    return $table;
}

function table_has_sessions(PDO $pdo, int $tableId): bool {
    $query = $pdo->prepare('SELECT COUNT(*) FROM table_sessions WHERE table_id = ?');
    $query->execute([$tableId]);
    return (int)$query->fetchColumn() > 0;
}

// TiDB no permite claves foráneas en tablas con columnas generadas
// (table_sessions y table_carts). Antes de borrar una página se borra su
// historial de servicio en orden, para no dejar filas huérfanas.
function table_purge_page(PDO $pdo, int $pageId): void {
    foreach (['table_requests', 'table_orders', 'table_carts', 'table_sessions', 'table_participants', 'restaurant_tables'] as $table) {
        $pdo->prepare('DELETE FROM ' . $table . ' WHERE page_id = ?')->execute([$pageId]);
    }
}

function table_qr_image(array $table, string $slug, string $format): never {
    if (!class_exists('Endroid\\QrCode\\Builder\\Builder')) json_response(['message' => 'Generador QR no instalado'], 503);
    $writer = $format === 'svg' ? new Endroid\QrCode\Writer\SvgWriter() : new Endroid\QrCode\Writer\PngWriter();
    $result = (new Endroid\QrCode\Builder\Builder())->build(
        writer: $writer,
        data: table_qr_payload($slug, $table['public_id']),
        size: 800,
        margin: 40
    );
    header('Content-Type: ' . $result->getMimeType());
    header('Content-Disposition: attachment; filename="enlazate-mesa-' . $table['public_id'] . '.' . $format . '"');
    echo $result->getString();
    exit;
}

// Descarga todos los QR de las mesas de una página en un archivo ZIP.
function table_tables_qr_zip(int $pageId): never {
    $pdo = db();
    $page = table_page_or_404($pdo, $pageId);
    $query = $pdo->prepare('SELECT id, public_id FROM restaurant_tables WHERE page_id = ? ORDER BY sort_order, id');
    $query->execute([$pageId]);
    $tables = $query->fetchAll();
    if (!$tables) json_response(['message' => 'No hay mesas en esta página'], 404);
    if (!class_exists('Endroid\\QrCode\\Builder\\Builder')) json_response(['message' => 'Generador QR no instalado'], 503);
    $tmpFile = tempnam(sys_get_temp_dir(), 'enlazate-qr-');
    if ($tmpFile === false) json_response(['message' => 'No se pudo crear el archivo'], 500);
    $zip = new ZipArchive();
    if ($zip->open($tmpFile, ZipArchive::OVERWRITE) !== true) {
        @unlink($tmpFile);
        json_response(['message' => 'No se pudo crear el archivo ZIP'], 500);
    }
    foreach ($tables as $table) {
        $result = (new Endroid\QrCode\Builder\Builder())->build(
            writer: new Endroid\QrCode\Writer\PngWriter(),
            data: table_qr_payload($page['slug'], $table['public_id']),
            size: 800,
            margin: 40
        );
        $zip->addFromString('mesa-' . $table['public_id'] . '.png', $result->getString());
    }
    $zip->close();
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="enlazate-mesas-' . $page['slug'] . '.zip"');
    header('Content-Length: ' . filesize($tmpFile));
    readfile($tmpFile);
    @unlink($tmpFile);
    exit;
}

// ---------- Sesiones y participantes ----------

function table_session_ttl_hours(): int { return 12; }

// Un solo reloj para la caducidad: la hora se calcula en PHP y se guarda y se
// compara con ese mismo valor. La hora del servidor MySQL no cambia el resultado.
function table_now(): string { return date('Y-m-d H:i:s'); }

function table_expiry_at(): string {
    return date('Y-m-d H:i:s', time() + table_session_ttl_hours() * 3600);
}

// Marca como caducadas las participaciones vencidas cuando se detectan.
function table_expire_participants(PDO $pdo, ?int $sessionId = null): int {
    $now = table_now();
    if ($sessionId === null) {
        $query = $pdo->prepare("UPDATE table_participants SET status = 'expired' WHERE status = 'active' AND expires_at <= ?");
        $query->execute([$now]);
    } else {
        $query = $pdo->prepare("UPDATE table_participants SET status = 'expired' WHERE session_id = ? AND status = 'active' AND expires_at <= ?");
        $query->execute([$sessionId, $now]);
    }
    return $query->rowCount();
}

function table_resolve(string $slug, string $publicId): array {
    $query = db()->prepare('SELECT t.*, p.id page_id, p.slug, p.title, p.subtitle, p.logo_url, p.cover_url, p.content, p.page_type FROM restaurant_tables t JOIN digital_pages p ON p.id = t.page_id WHERE p.slug = ? AND t.public_id = ? AND p.is_public = 1 AND t.is_active = 1 LIMIT 1');
    $query->execute([$slug, strtoupper($publicId)]);
    $row = $query->fetch();
    if (!$row) json_response(['message' => 'Esta mesa no está disponible'], 404);
    return $row;
}

function table_client_token(): string {
    return trim((string)($_SERVER['HTTP_X_TABLE_TOKEN'] ?? ''));
}

function table_token_hash(string $token): string {
    return hash('sha256', $token . '|' . (getenv('APP_URL') ?: 'enlazate'));
}

function table_valid_participant_name(mixed $value): string {
    $name = preg_replace('/\s+/u', ' ', trim((string)$value)) ?? '';
    $name = preg_replace('/[\x00-\x1F\x7F]/', '', $name) ?? '';
    if ($name === '') json_response(['message' => 'Escribe tu nombre para entrar'], 422);
    if (mb_strlen($name) > 40) json_response(['message' => 'El nombre no puede superar 40 caracteres'], 422);
    return $name;
}

function table_open_session(PDO $pdo, int $tableId): ?array {
    $query = $pdo->prepare("SELECT * FROM table_sessions WHERE table_id = ? AND status = 'open' LIMIT 1");
    $query->execute([$tableId]);
    $session = $query->fetch();
    return $session ?: null;
}

function table_session_payload(PDO $pdo, array $session): array {
    table_expire_participants($pdo, (int)$session['id']);
    $query = $pdo->prepare("SELECT public_id, display_name, joined_at FROM table_participants WHERE session_id = ? AND status = 'active' AND expires_at > ? ORDER BY joined_at, id");
    $query->execute([(int)$session['id'], table_now()]);
    return [
        'public_id' => $session['public_id'],
        'started_at' => $session['started_at'],
        'participants' => $query->fetchAll(),
    ];
}

function table_participant_payload(array $participant): array {
    return [
        'public_id' => $participant['public_id'],
        'display_name' => $participant['display_name'],
        'joined_at' => $participant['joined_at'],
        'expires_at' => $participant['expires_at'],
    ];
}

// Devuelve la participación válida del dispositivo, o null. Sin token válido no
// se revela ninguna identidad.
function table_current_participant(PDO $pdo, array $table, bool $touch = false): ?array {
    $token = table_client_token();
    if ($token === '' || strlen($token) > 200) return null;
    $query = $pdo->prepare("SELECT p.*, s.status session_status, s.table_id session_table_id FROM table_participants p JOIN table_sessions s ON s.id = p.session_id WHERE p.token_hash = ? AND p.page_id = ? AND p.status = 'active' LIMIT 1");
    $query->execute([table_token_hash($token), (int)$table['page_id']]);
    $participant = $query->fetch();
    if (!$participant) return null;
    if ((int)$participant['session_table_id'] !== (int)$table['id']) return null;
    if ($participant['session_status'] !== 'open') return null;
    if (strtotime((string)$participant['expires_at']) <= time()) {
        // Detectada la caducidad: se marca en la base de datos y se pide entrar otra vez.
        $pdo->prepare("UPDATE table_participants SET status = 'expired' WHERE id = ? AND status = 'active'")->execute([(int)$participant['id']]);
        return null;
    }
    if ($touch) {
        // Con el sondeo en vivo no hace falta escribir en cada petición: se
        // renueva la actividad como máximo cada 15 segundos.
        $last = strtotime((string)$participant['last_activity_at']);
        if ($last === false || $last <= time() - 15) {
            $pdo->prepare('UPDATE table_participants SET last_activity_at = ?, expires_at = ? WHERE id = ?')->execute([table_now(), table_expiry_at(), (int)$participant['id']]);
            $fresh = $pdo->prepare('SELECT * FROM table_participants WHERE id = ?');
            $fresh->execute([(int)$participant['id']]);
            $participant = $fresh->fetch() ?: $participant;
        }
    }
    return $participant;
}

function table_join(string $slug, string $publicId): never {
    $data = body();
    $name = table_valid_participant_name($data['name'] ?? '');
    $table = table_resolve($slug, $publicId);
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    rate_limit('table-join:' . $ip . ':' . $table['public_id'], 15, 600);

    $pdo = db();
    $session = table_open_session($pdo, (int)$table['id']);
    $joined = $session !== null;
    if (!$session) {
        try {
            $insert = $pdo->prepare('INSERT INTO table_sessions (page_id, table_id, public_id) VALUES (?,?,?)');
            $insert->execute([(int)$table['page_id'], (int)$table['id'], strtoupper(table_random_code(12))]);
            $session = table_open_session($pdo, (int)$table['id']);
        } catch (PDOException $error) {
            // Otro cliente abrió la sesión al mismo tiempo: se une a esa.
            if ($error->getCode() !== '23000') throw $error;
            $session = table_open_session($pdo, (int)$table['id']);
            $joined = true;
        }
    }
    if (!$session) json_response(['message' => 'No se pudo abrir la mesa. Intenta otra vez.'], 503);

    $token = bin2hex(random_bytes(32));
    $recovery = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $insert = $pdo->prepare('INSERT INTO table_participants (session_id, page_id, public_id, display_name, token_hash, recovery_hash, expires_at) VALUES (?,?,?,?,?,?,?)');
    $insert->execute([
        (int)$session['id'],
        (int)$table['page_id'],
        strtoupper(table_random_code(16)),
        $name,
        table_token_hash($token),
        hash('sha256', $recovery . '|' . (getenv('APP_URL') ?: 'enlazate')),
        table_expiry_at(),
    ]);
    $participantId = (int)$pdo->lastInsertId();
    $pdo->prepare('INSERT INTO table_session_events (session_id, participant_id, type, detail) VALUES (?,?,?,?)')
        ->execute([(int)$session['id'], $participantId, $joined ? 'participant_joined' : 'session_started', json_encode(['name' => $name], JSON_UNESCAPED_UNICODE)]);

    $participant = $pdo->prepare('SELECT * FROM table_participants WHERE id = ?');
    $participant->execute([$participantId]);
    json_response([
        'token' => $token,
        'recovery_code' => $recovery,
        'joined' => $joined,
        'participant' => table_participant_payload($participant->fetch()),
        'session' => table_session_payload($pdo, $session),
    ], 201);
}

function table_recover(string $slug, string $publicId): never {
    $data = body();
    $name = table_valid_participant_name($data['name'] ?? '');
    $code = preg_replace('/\D/', '', (string)($data['code'] ?? '')) ?? '';
    if (strlen($code) !== 6) json_response(['message' => 'El código debe tener 6 dígitos'], 422);
    $table = table_resolve($slug, $publicId);
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    rate_limit('table-recover:' . $ip . ':' . $table['public_id'], 5, 600);

    $pdo = db();
    $session = table_open_session($pdo, (int)$table['id']);
    if (!$session) json_response(['message' => 'La mesa no tiene una sesión abierta'], 404);

    $query = $pdo->prepare('SELECT * FROM table_participants WHERE session_id = ?');
    $query->execute([(int)$session['id']]);
    $hashed = hash('sha256', $code . '|' . (getenv('APP_URL') ?: 'enlazate'));
    $found = null;
    foreach ($query->fetchAll() as $candidate) {
        $sameName = mb_strtolower($candidate['display_name']) === mb_strtolower($name);
        if ($sameName && hash_equals((string)$candidate['recovery_hash'], $hashed)) { $found = $candidate; break; }
    }
    if (!$found) json_response(['message' => 'El nombre y el código no coinciden con ninguna participación'], 422);

    $token = bin2hex(random_bytes(32));
    $pdo->prepare('UPDATE table_participants SET token_hash = ?, status = \'active\', last_activity_at = ?, expires_at = ? WHERE id = ?')
        ->execute([table_token_hash($token), table_now(), table_expiry_at(), (int)$found['id']]);
    $found['expires_at'] = table_expiry_at();
    $found['status'] = 'active';
    $pdo->prepare('INSERT INTO table_session_events (session_id, participant_id, type) VALUES (?,?,?)')
        ->execute([(int)$session['id'], (int)$found['id'], 'participant_recovered']);

    json_response([
        'token' => $token,
        'participant' => table_participant_payload($found),
        'session' => table_session_payload($pdo, $session),
    ]);
}

function table_resume(string $slug, string $publicId): never {
    $table = table_resolve($slug, $publicId);
    $participant = table_current_participant(db(), $table, true);
    if (!$participant) json_response(['message' => 'Tu participación terminó. Vuelve a entrar con tu nombre.'], 401);
    $session = db()->prepare('SELECT * FROM table_sessions WHERE id = ?');
    $session->execute([(int)$participant['session_id']]);
    json_response([
        'participant' => table_participant_payload($participant),
        'session' => table_session_payload(db(), $session->fetch()),
    ]);
}

// ---------- Carrito y pedidos (etapa 3) ----------

function table_valid_mode(mixed $value): string {
    $mode = (string)$value;
    if (!in_array($mode, ['individual', 'shared'], true)) json_response(['message' => 'El tipo de carrito no es válido'], 422);
    return $mode;
}

function table_valid_quantity(mixed $value): int {
    $quantity = (int)$value;
    if ($quantity < 1 || $quantity > 20) json_response(['message' => 'La cantidad debe estar entre 1 y 20'], 422);
    return $quantity;
}

function table_valid_notes(mixed $value): ?string {
    $notes = preg_replace('/[\x00-\x1F\x7F]/', '', trim((string)$value)) ?? '';
    if ($notes === '') return null;
    if (mb_strlen($notes) > 255) json_response(['message' => 'La nota no puede superar 255 caracteres'], 422);
    return $notes;
}

// Contexto del cliente de mesa: mesa activa, participación válida y sesión abierta.
function table_client_context(string $slug, string $publicId): array {
    $table = table_resolve($slug, $publicId);
    $pdo = db();
    $participant = table_current_participant($pdo, $table, true);
    if (!$participant) json_response(['message' => 'Tu participación terminó. Vuelve a entrar con tu nombre.'], 401);
    $query = $pdo->prepare('SELECT * FROM table_sessions WHERE id = ?');
    $query->execute([(int)$participant['session_id']]);
    $session = $query->fetch();
    if (!$session || $session['status'] !== 'open') json_response(['message' => 'La mesa ya está cerrada'], 409);
    return [$pdo, $table, $session, $participant];
}

function table_find_open_cart(PDO $pdo, array $session, array $participant, string $mode): ?array {
    $owner = $mode === 'shared' ? null : (int)$participant['id'];
    $query = $pdo->prepare("SELECT * FROM table_carts WHERE session_id = ? AND mode = ? AND status = 'open' AND participant_id <=> ? ORDER BY id DESC LIMIT 1");
    $query->execute([(int)$session['id'], $mode, $owner]);
    return $query->fetch() ?: null;
}

function table_find_latest_cart(PDO $pdo, array $session, array $participant, string $mode): ?array {
    $owner = $mode === 'shared' ? null : (int)$participant['id'];
    $query = $pdo->prepare('SELECT * FROM table_carts WHERE session_id = ? AND mode = ? AND participant_id <=> ? ORDER BY id DESC LIMIT 1');
    $query->execute([(int)$session['id'], $mode, $owner]);
    return $query->fetch() ?: null;
}

function table_open_cart(PDO $pdo, array $session, array $participant, string $mode, bool $create): ?array {
    $cart = table_find_open_cart($pdo, $session, $participant, $mode);
    if ($cart || !$create) return $cart;
    $owner = $mode === 'shared' ? null : (int)$participant['id'];
    try {
        $insert = $pdo->prepare('INSERT INTO table_carts (session_id, page_id, mode, participant_id) VALUES (?,?,?,?)');
        $insert->execute([(int)$session['id'], (int)$session['page_id'], $mode, $owner]);
        return table_find_open_cart($pdo, $session, $participant, $mode);
    } catch (PDOException $error) {
        // Otro dispositivo creó el mismo carrito al mismo tiempo.
        if ($error->getCode() !== '23000') throw $error;
        return table_find_open_cart($pdo, $session, $participant, $mode);
    }
}

function table_cart_payload(PDO $pdo, array $session, array $participant, string $mode): array {
    $cart = table_find_open_cart($pdo, $session, $participant, $mode);
    $items = [];
    $subtotal = 0.0;
    $count = 0;
    if ($cart) {
        $query = $pdo->prepare("SELECT ci.id, ci.item_id, ci.quantity, ci.notes, i.name, i.price_dop, i.is_available, c.is_active category_active, p.display_name added_by_name
            FROM table_cart_items ci
            LEFT JOIN digital_page_items i ON i.id = ci.item_id
            LEFT JOIN digital_page_categories c ON c.id = i.category_id AND c.page_id = ?
            LEFT JOIN table_participants p ON p.id = ci.added_by
            WHERE ci.cart_id = ? ORDER BY ci.created_at, ci.id");
        $query->execute([(int)$session['page_id'], (int)$cart['id']]);
        foreach ($query->fetchAll() as $row) {
            $available = $row['item_id'] !== null
                && (int)($row['is_available'] ?? 0) === 1
                && (int)($row['category_active'] ?? 0) === 1
                && $row['price_dop'] !== null;
            $unit = $row['price_dop'] !== null ? (float)$row['price_dop'] : 0.0;
            $quantity = (int)$row['quantity'];
            $lineTotal = round($unit * $quantity, 2);
            $subtotal = round($subtotal + $lineTotal, 2);
            $count += $quantity;
            $items[] = [
                'id' => (int)$row['id'],
                'item_id' => $row['item_id'] !== null ? (int)$row['item_id'] : null,
                'name' => $row['name'] ?? 'Producto no disponible',
                'unit_price_dop' => $unit,
                'quantity' => $quantity,
                'notes' => $row['notes'],
                'line_total_dop' => $lineTotal,
                'available' => $available,
                'added_by' => $row['added_by_name'],
            ];
        }
    }
    return [
        'id' => $cart ? (int)$cart['id'] : null,
        'mode' => $mode,
        'status' => $cart ? $cart['status'] : 'open',
        'items' => $items,
        'count' => $count,
        'subtotal_dop' => $subtotal,
    ];
}

function table_item_for_page(PDO $pdo, int $itemId, int $pageId): array {
    $query = $pdo->prepare('SELECT i.id, i.name, i.price_dop, i.is_available, c.is_active category_active FROM digital_page_items i JOIN digital_page_categories c ON c.id = i.category_id WHERE i.id = ? AND c.page_id = ? LIMIT 1');
    $query->execute([$itemId, $pageId]);
    $item = $query->fetch();
    if (!$item) json_response(['message' => 'Este producto no pertenece a este menú'], 404);
    if ((int)$item['is_available'] !== 1 || (int)$item['category_active'] !== 1) json_response(['message' => 'Este producto no está disponible ahora'], 409);
    if ($item['price_dop'] === null) json_response(['message' => 'Este producto no tiene precio para pedir'], 409);
    return $item;
}

function table_cart_view(string $slug, string $publicId): never {
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    json_response([
        'individual' => table_cart_payload($pdo, $session, $participant, 'individual'),
        'shared' => table_cart_payload($pdo, $session, $participant, 'shared'),
    ]);
}

function table_cart_add(string $slug, string $publicId): never {
    $data = body();
    $mode = table_valid_mode($data['mode'] ?? 'individual');
    $quantity = table_valid_quantity($data['quantity'] ?? 1);
    $notes = table_valid_notes($data['notes'] ?? '');
    [$pdo, $table, $session, $participant] = table_client_context($slug, $publicId);
    rate_limit('table-cart:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . ':' . $table['public_id'], 120, 60);
    $item = table_item_for_page($pdo, (int)($data['item_id'] ?? 0), (int)$table['page_id']);
    $cart = table_open_cart($pdo, $session, $participant, $mode, true);
    if (!$cart) json_response(['message' => 'No se pudo abrir el carrito'], 503);
    $pdo->beginTransaction();
    try {
        // Bloquea el carrito para que dos personas que agregan a la vez no
        // creen líneas duplicadas ni pierdan cantidades.
        $lock = $pdo->prepare('SELECT id FROM table_carts WHERE id = ? FOR UPDATE');
        $lock->execute([(int)$cart['id']]);
        $find = $pdo->prepare('SELECT id, quantity FROM table_cart_items WHERE cart_id = ? AND item_id = ? AND notes <=> ? LIMIT 1');
        $find->execute([(int)$cart['id'], (int)$item['id'], $notes]);
        $line = $find->fetch();
        if ($line) {
            $total = (int)$line['quantity'] + $quantity;
            if ($total > 20) {
                $pdo->rollBack();
                json_response(['message' => 'No puedes pedir más de 20 unidades de este producto'], 422);
            }
            $pdo->prepare('UPDATE table_cart_items SET quantity = ? WHERE id = ?')->execute([$total, (int)$line['id']]);
        } else {
            $pdo->prepare('INSERT INTO table_cart_items (cart_id, item_id, quantity, notes, added_by) VALUES (?,?,?,?,?)')
                ->execute([(int)$cart['id'], (int)$item['id'], $quantity, $notes, (int)$participant['id']]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    json_response(['cart' => table_cart_payload($pdo, $session, $participant, $mode)], 201);
}

// Verifica que la línea esté en un carrito abierto de esta sesión y que el
// participante pueda editarla (el carrito individual es de su dueño).
function table_cart_line(PDO $pdo, array $session, array $participant, int $lineId): array {
    $query = $pdo->prepare("SELECT ci.*, c.mode cart_mode, c.participant_id cart_owner, c.status cart_status FROM table_cart_items ci JOIN table_carts c ON c.id = ci.cart_id WHERE ci.id = ? AND c.session_id = ? LIMIT 1");
    $query->execute([$lineId, (int)$session['id']]);
    $line = $query->fetch();
    if (!$line || $line['cart_status'] !== 'open') json_response(['message' => 'Este producto ya no está en el carrito'], 404);
    if ($line['cart_mode'] === 'individual' && (int)$line['cart_owner'] !== (int)$participant['id']) {
        json_response(['message' => 'Este carrito es de otra persona'], 403);
    }
    return $line;
}

function table_cart_update(string $slug, string $publicId, int $lineId): never {
    $data = body();
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    $line = table_cart_line($pdo, $session, $participant, $lineId);
    $fields = [];
    $params = [];
    if (array_key_exists('quantity', $data)) {
        $fields[] = 'quantity = ?';
        $params[] = table_valid_quantity($data['quantity']);
    }
    if (array_key_exists('notes', $data)) {
        $fields[] = 'notes = ?';
        $params[] = table_valid_notes($data['notes']);
    }
    if (!$fields) json_response(['message' => 'No hay cambios para guardar'], 422);
    $params[] = $lineId;
    $pdo->prepare('UPDATE table_cart_items SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
    json_response(['cart' => table_cart_payload($pdo, $session, $participant, $line['cart_mode'])]);
}

function table_cart_remove(string $slug, string $publicId, int $lineId): never {
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    $line = table_cart_line($pdo, $session, $participant, $lineId);
    $pdo->prepare('DELETE FROM table_cart_items WHERE id = ?')->execute([$lineId]);
    json_response(['cart' => table_cart_payload($pdo, $session, $participant, $line['cart_mode'])]);
}

function table_order_number(PDO $pdo): string {
    return strtoupper(date('ymd') . '-' . table_random_code(5));
}

function table_order_by_cart(PDO $pdo, int $cartId): ?array {
    $query = $pdo->prepare('SELECT * FROM table_orders WHERE cart_id = ? LIMIT 1');
    $query->execute([$cartId]);
    return $query->fetch() ?: null;
}

function table_order_payload(PDO $pdo, array $order): array {
    $query = $pdo->prepare('SELECT name, unit_price_dop, quantity, notes, line_total_dop FROM table_order_items WHERE order_id = ? ORDER BY id');
    $query->execute([(int)$order['id']]);
    $items = array_map(fn(array $row) => [
        'name' => $row['name'],
        'unit_price_dop' => (float)$row['unit_price_dop'],
        'quantity' => (int)$row['quantity'],
        'notes' => $row['notes'],
        'line_total_dop' => (float)$row['line_total_dop'],
    ], $query->fetchAll());
    return [
        'order_number' => $order['order_number'],
        'status' => $order['status'],
        'mode' => $order['mode'],
        'subtotal_dop' => (float)$order['subtotal_dop'],
        'total_dop' => (float)$order['total_dop'],
        'notes' => $order['notes'],
        'created_at' => $order['created_at'],
        'confirmed_at' => $order['confirmed_at'],
        'items' => $items,
    ];
}

function table_cart_submit(string $slug, string $publicId): never {
    $data = body();
    $mode = table_valid_mode($data['mode'] ?? 'individual');
    $notes = table_valid_notes($data['notes'] ?? '');
    [$pdo, $table, $session, $participant] = table_client_context($slug, $publicId);
    rate_limit('table-submit:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . ':' . $table['public_id'], 20, 60);
    $cart = table_find_latest_cart($pdo, $session, $participant, $mode);
    $pdo->beginTransaction();
    try {
        // Si el equipo cierra la mesa al mismo tiempo, la confirmación espera y
        // luego falla: no se crean pedidos en una sesión cerrada.
        $sessionLock = $pdo->prepare('SELECT status FROM table_sessions WHERE id = ? FOR UPDATE');
        $sessionLock->execute([(int)$session['id']]);
        if ($sessionLock->fetchColumn() !== 'open') {
            $pdo->rollBack();
            json_response(['message' => 'La mesa ya está cerrada'], 409);
        }
        if ($cart) {
            // El bloqueo serializa dos confirmaciones del mismo carrito.
            $lock = $pdo->prepare('SELECT * FROM table_carts WHERE id = ? FOR UPDATE');
            $lock->execute([(int)$cart['id']]);
            $cart = $lock->fetch() ?: $cart;
        }
        $existing = $cart ? table_order_by_cart($pdo, (int)$cart['id']) : null;
        if ($existing) {
            $payload = table_order_payload($pdo, $existing);
            $pdo->commit();
            json_response(['order' => $payload, 'duplicate' => true]);
        }
        if (!$cart) json_response(['message' => 'Agrega productos antes de enviar el pedido'], 422);
        if ($cart['status'] !== 'open') json_response(['message' => 'Este carrito ya fue enviado'], 409);
        $lines = $pdo->prepare('SELECT * FROM table_cart_items WHERE cart_id = ? ORDER BY id');
        $lines->execute([(int)$cart['id']]);
        $raw = $lines->fetchAll();
        if (!$raw) json_response(['message' => 'El carrito está vacío'], 422);
        $snapshot = [];
        $subtotal = 0.0;
        $findItem = $pdo->prepare('SELECT i.id, i.name, i.price_dop, i.is_available, c.page_id, c.is_active category_active FROM digital_page_items i JOIN digital_page_categories c ON c.id = i.category_id WHERE i.id = ? LIMIT 1');
        foreach ($raw as $line) {
            $findItem->execute([(int)$line['item_id']]);
            $product = $line['item_id'] !== null ? $findItem->fetch() : null;
            if (!$product
                || (int)$product['page_id'] !== (int)$table['page_id']
                || (int)$product['is_available'] !== 1
                || (int)$product['category_active'] !== 1
                || $product['price_dop'] === null) {
                $pdo->rollBack();
                json_response(['message' => 'Un producto del carrito ya no está disponible. Quítalo para continuar.'], 409);
            }
            $quantity = (int)$line['quantity'];
            $unit = (float)$product['price_dop'];
            $lineTotal = round($unit * $quantity, 2);
            $subtotal = round($subtotal + $lineTotal, 2);
            $snapshot[] = [
                'item_id' => (int)$product['id'],
                'name' => $product['name'],
                'unit_price_dop' => $unit,
                'quantity' => $quantity,
                'notes' => $line['notes'],
                'line_total_dop' => $lineTotal,
            ];
        }
        $insert =         $pdo->prepare('INSERT INTO table_orders (order_number, page_id, table_id, session_id, cart_id, participant_id, mode, status, subtotal_dop, total_dop, notes, confirmed_by_participant_id, confirmed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
        $orderNumber = table_order_number($pdo);
        $insert->execute([
            $orderNumber,
            (int)$table['page_id'],
            (int)$table['id'],
            (int)$session['id'],
            (int)$cart['id'],
            $mode === 'shared' ? null : (int)$participant['id'],
            $mode,
            'pending',
            number_format($subtotal, 2, '.', ''),
            number_format($subtotal, 2, '.', ''),
            $notes,
            (int)$participant['id'],
            table_now(),
        ]);
        $orderId = (int)$pdo->lastInsertId();
        $insertLine = $pdo->prepare('INSERT INTO table_order_items (order_id, item_id, name, unit_price_dop, quantity, notes, line_total_dop) VALUES (?,?,?,?,?,?,?)');
        foreach ($snapshot as $row) {
            $insertLine->execute([
                $orderId,
                $row['item_id'],
                $row['name'],
                number_format($row['unit_price_dop'], 2, '.', ''),
                $row['quantity'],
                $row['notes'],
                number_format($row['line_total_dop'], 2, '.', ''),
            ]);
        }
        $pdo->prepare('INSERT INTO table_order_status_history (order_id, status, participant_id) VALUES (?,?,?)')->execute([$orderId, 'pending', (int)$participant['id']]);
        $pdo->prepare("UPDATE table_carts SET status = 'submitted' WHERE id = ?")->execute([(int)$cart['id']]);
        $pdo->prepare('INSERT INTO table_session_events (session_id, participant_id, type, detail) VALUES (?,?,?,?)')
            ->execute([(int)$session['id'], (int)$participant['id'], 'order_submitted', json_encode(['order_id' => $orderId, 'mode' => $mode, 'total_dop' => $subtotal], JSON_UNESCAPED_UNICODE)]);
        $pdo->commit();
    } catch (PDOException $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        // El índice único sobre cart_id es la última defensa contra duplicados.
        if ($error->getCode() === '23000' && $cart) {
            $existing = table_order_by_cart($pdo, (int)$cart['id']);
            if ($existing) json_response(['order' => table_order_payload($pdo, $existing), 'duplicate' => true]);
        }
        throw $error;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    if (function_exists('staff_push_notify') && function_exists('staff_push_payload') && function_exists('after_response')) {
        // El aviso se envía después de responder: el cliente no espera al servicio de push.
        after_response(function () use ($pdo, $orderId, $table): void {
            try {
                $info = $pdo->prepare('SELECT o.order_number, t.label table_label, p.display_name participant_name, (SELECT COALESCE(SUM(i.quantity), 0) FROM table_order_items i WHERE i.order_id = o.id) item_count FROM table_orders o JOIN restaurant_tables t ON t.id = o.table_id LEFT JOIN table_participants p ON p.id = o.participant_id WHERE o.id = ? LIMIT 1');
                $info->execute([$orderId]);
                $row = $info->fetch();
                if ($row) {
                    $count = (int)$row['item_count'];
                    $bodyParts = ['#' . $row['order_number']];
                    if (!empty($row['participant_name'])) $bodyParts[] = (string)$row['participant_name'];
                    $bodyParts[] = $count . ($count === 1 ? ' producto' : ' productos');
                    staff_push_notify((int)$table['page_id'], staff_push_payload('order', (string)$row['table_label'], $bodyParts[0], implode(' · ', array_slice($bodyParts, 1)), '/staff?tab=orders', 'staff-order-' . $orderId));
                }
            } catch (Throwable $pushError) {
                error_log('enlazate push order: ' . $pushError->getMessage());
            }
        });
    }
    $query = $pdo->prepare('SELECT * FROM table_orders WHERE id = ?');
    $query->execute([$orderId]);
    json_response(['order' => table_order_payload($pdo, $query->fetch()), 'duplicate' => false], 201);
}

function public_table_menu(string $slug, string $publicId): never {
    try {
        $row = table_resolve($slug, $publicId);
        $page = [
            'id' => (int)$row['page_id'],
            'slug' => $row['slug'],
            'page_type' => $row['page_type'],
            'title' => $row['title'],
            'subtitle' => $row['subtitle'],
            'logo_url' => $row['logo_url'],
            'cover_url' => $row['cover_url'],
            'content' => $row['content'] ? json_decode($row['content'], true) : [],
        ];
        $categories = db()->prepare('SELECT * FROM digital_page_categories WHERE page_id = ? AND is_active = 1 ORDER BY sort_order, id');
        $categories->execute([$page['id']]);
        $page['categories'] = $categories->fetchAll();
        foreach ($page['categories'] as &$category) {
            $items = db()->prepare('SELECT * FROM digital_page_items WHERE category_id = ? ORDER BY sort_order, id');
            $items->execute([$category['id']]);
            $category['items'] = $items->fetchAll();
        }
        unset($category);
        $session = table_open_session(db(), (int)$row['id']);
        $me = table_current_participant(db(), $row);
        json_response([
            'page' => $page,
            'table' => table_payload($row, $row['slug']),
            'session' => $session ? table_session_payload(db(), $session) : null,
            'me' => $me ? table_participant_payload($me) : null,
        ]);
    } catch (Throwable $error) {
        json_response(['message' => 'La mesa no está disponible'], 503);
    }
}

// ---------- Solicitudes y cierre de mesa (etapa 5) ----------

function table_valid_request_type(mixed $value): string {
    $type = (string)$value;
    if (!in_array($type, ['assistance', 'bill', 'close'], true)) json_response(['message' => 'El tipo de solicitud no es válido'], 422);
    return $type;
}

function table_valid_request_scope(mixed $value): string {
    $scope = (string)$value;
    if (!in_array($scope, ['individual', 'shared'], true)) json_response(['message' => 'El alcance de la solicitud no es válido'], 422);
    return $scope;
}

function table_request_payload(array $row): array {
    return [
        'id' => (int)$row['id'],
        'type' => $row['type'],
        'scope' => $row['scope'],
        'note' => $row['note'],
        'status' => $row['status'],
        'participant_name' => $row['participant_name'] ?? null,
        'created_at' => $row['created_at'],
        'attended_at' => $row['attended_at'],
    ];
}

function table_request_create(string $slug, string $publicId): never {
    $data = body();
    $type = table_valid_request_type($data['type'] ?? '');
    // El cierre de mesa siempre afecta a toda la mesa.
    $scope = $type === 'close' ? 'shared' : table_valid_request_scope($data['scope'] ?? ($type === 'bill' ? 'shared' : 'individual'));
    $note = table_valid_notes($data['note'] ?? '');
    [$pdo, $table, $session, $participant] = table_client_context($slug, $publicId);
    rate_limit('table-request:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . ':' . $table['public_id'], 12, 600);
    $pdo->beginTransaction();
    try {
        // Serializa dos solicitudes del mismo tipo en la misma mesa.
        $lock = $pdo->prepare('SELECT id FROM table_sessions WHERE id = ? FOR UPDATE');
        $lock->execute([(int)$session['id']]);
        if ($scope === 'shared') {
            $find = $pdo->prepare("SELECT r.*, p.display_name participant_name FROM table_requests r LEFT JOIN table_participants p ON p.id = r.participant_id WHERE r.session_id = ? AND r.type = ? AND r.status = 'open' AND r.scope = 'shared' ORDER BY r.id DESC LIMIT 1");
            $find->execute([(int)$session['id'], $type]);
        } else {
            $find = $pdo->prepare("SELECT r.*, p.display_name participant_name FROM table_requests r LEFT JOIN table_participants p ON p.id = r.participant_id WHERE r.session_id = ? AND r.type = ? AND r.status = 'open' AND r.scope = 'individual' AND r.participant_id = ? ORDER BY r.id DESC LIMIT 1");
            $find->execute([(int)$session['id'], $type, (int)$participant['id']]);
        }
        $existing = $find->fetch();
        if ($existing) {
            $pdo->commit();
            json_response(['request' => table_request_payload($existing), 'duplicate' => true]);
        }
        $pdo->prepare('INSERT INTO table_requests (page_id, session_id, participant_id, type, scope, note) VALUES (?,?,?,?,?,?)')
            ->execute([(int)$table['page_id'], (int)$session['id'], (int)$participant['id'], $type, $scope, $note]);
        $id = (int)$pdo->lastInsertId();
        $pdo->prepare('INSERT INTO table_session_events (session_id, participant_id, type, detail) VALUES (?,?,?,?)')
            ->execute([(int)$session['id'], (int)$participant['id'], 'request_created', json_encode(['request_id' => $id, 'type' => $type, 'scope' => $scope], JSON_UNESCAPED_UNICODE)]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
    if (function_exists('staff_push_notify') && function_exists('staff_push_payload') && function_exists('after_response')) {
        // El aviso se envía después de responder: el cliente no espera al servicio de push.
        after_response(function () use ($table, $id, $type, $participant, $note): void {
            try {
                $action = $type === 'bill' ? 'Pide la cuenta' : ($type === 'close' ? 'Pide cerrar la mesa' : 'Pide asistencia');
                $primary = $action;
                if (!empty($participant['display_name'])) $primary .= ' · ' . $participant['display_name'];
                if ($note !== null && trim((string)$note) !== '') $primary .= ' · “' . trim((string)$note) . '”';
                staff_push_notify((int)$table['page_id'], staff_push_payload('request', (string)$table['label'], $primary, '', '/staff?tab=requests', 'staff-request-' . $id));
            } catch (Throwable $pushError) {
                error_log('enlazate push request: ' . $pushError->getMessage());
            }
        });
    }
    $query = $pdo->prepare('SELECT r.*, p.display_name participant_name FROM table_requests r LEFT JOIN table_participants p ON p.id = r.participant_id WHERE r.id = ?');
    $query->execute([$id]);
    json_response(['request' => table_request_payload($query->fetch()), 'duplicate' => false], 201);
}

function table_client_requests_payload(PDO $pdo, array $session, array $participant): array {
    $query = $pdo->prepare("SELECT r.*, p.display_name participant_name FROM table_requests r LEFT JOIN table_participants p ON p.id = r.participant_id WHERE r.session_id = ? AND r.status IN ('open','attended') AND (r.scope = 'shared' OR r.participant_id = ?) ORDER BY r.created_at DESC, r.id DESC LIMIT 20");
    $query->execute([(int)$session['id'], (int)$participant['id']]);
    return array_map('table_request_payload', $query->fetchAll());
}

function table_client_requests(string $slug, string $publicId): never {
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    json_response(['requests' => table_client_requests_payload($pdo, $session, $participant)]);
}

// Resumen informativo de consumos. No es una factura ni procesa pagos.
// Devuelve los totales de la mesa y el consumo por participante.
function table_bill_totals(PDO $pdo, array $session): array {
    $query = $pdo->prepare("SELECT o.participant_id, o.mode, o.total_dop, p.display_name participant_name, COALESCE((SELECT SUM(i.quantity) FROM table_order_items i WHERE i.order_id = o.id), 0) item_count FROM table_orders o LEFT JOIN table_participants p ON p.id = o.participant_id WHERE o.session_id = ? AND o.status <> 'cancelled' ORDER BY o.id");
    $query->execute([(int)$session['id']]);
    $table = ['orders' => 0, 'items' => 0, 'total_dop' => 0.0, 'shared_total_dop' => 0.0];
    $byParticipant = [];
    foreach ($query->fetchAll() as $row) {
        $total = (float)$row['total_dop'];
        $items = (int)$row['item_count'];
        $table['orders']++;
        $table['items'] += $items;
        $table['total_dop'] = round($table['total_dop'] + $total, 2);
        if ($row['mode'] === 'shared') {
            $table['shared_total_dop'] = round($table['shared_total_dop'] + $total, 2);
            continue;
        }
        $name = $row['participant_name'] ?: 'Cliente';
        $key = $row['participant_id'] !== null ? 'id:' . (int)$row['participant_id'] : 'name:' . $name;
        if (!isset($byParticipant[$key])) $byParticipant[$key] = ['name' => $name, 'orders' => 0, 'items' => 0, 'total_dop' => 0.0];
        $byParticipant[$key]['orders']++;
        $byParticipant[$key]['items'] += $items;
        $byParticipant[$key]['total_dop'] = round($byParticipant[$key]['total_dop'] + $total, 2);
    }
    $people = array_values($byParticipant);
    usort($people, fn(array $a, array $b) => strcasecmp($a['name'], $b['name']));
    return [
        'table' => $table + ['participants' => $people],
        'by_participant' => $byParticipant,
        'note' => 'Resumen informativo. El pago se realiza con el personal.',
    ];
}

function table_client_bill(string $slug, string $publicId): never {
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    $bill = table_bill_totals($pdo, $session);
    $own = $bill['by_participant']['id:' . (int)$participant['id']] ?? ['orders' => 0, 'items' => 0, 'total_dop' => 0.0];
    json_response([
        'individual' => [
            'participant_name' => $participant['display_name'],
            'orders' => $own['orders'],
            'items' => $own['items'],
            'total_dop' => $own['total_dop'],
        ],
        'table' => $bill['table'],
        'note' => $bill['note'],
    ]);
}

function table_admin_request_find(PDO $pdo, int $pageId, int $requestId): array {
    $query = $pdo->prepare("SELECT r.*, p.display_name participant_name, t.label table_label, t.zone table_zone, s.public_id session_public_id, a.name attended_by_name FROM table_requests r JOIN table_sessions s ON s.id = r.session_id JOIN restaurant_tables t ON t.id = s.table_id LEFT JOIN table_participants p ON p.id = r.participant_id LEFT JOIN admins a ON a.id = r.attended_by WHERE r.id = ? AND r.page_id = ? LIMIT 1");
    $query->execute([$requestId, $pageId]);
    $request = $query->fetch();
    if (!$request) json_response(['message' => 'Solicitud no encontrada'], 404);
    return $request;
}

function table_admin_request_payload(array $row): array {
    return [
        'id' => (int)$row['id'],
        'type' => $row['type'],
        'scope' => $row['scope'],
        'note' => $row['note'],
        'status' => $row['status'],
        'participant_name' => $row['participant_name'] ?? null,
        'table_label' => $row['table_label'] ?? null,
        'table_zone' => $row['table_zone'] ?? null,
        'session_public_id' => $row['session_public_id'] ?? null,
        'created_at' => $row['created_at'],
        'attended_at' => $row['attended_at'],
        'attended_by_name' => $row['attended_by_name'] ?? null,
    ];
}

function table_admin_requests_list(int $pageId): never {
    $pdo = db();
    $page = table_page_or_404($pdo, $pageId);
    $status = (string)($_GET['status'] ?? 'open');
    $where = ['r.page_id = ?'];
    $params = [$pageId];
    if ($status === 'open') {
        $where[] = "r.status = 'open'";
    } elseif (in_array($status, ['open', 'attended', 'cancelled'], true)) {
        $where[] = 'r.status = ?';
        $params[] = $status;
    }
    $query = $pdo->prepare("SELECT r.*, p.display_name participant_name, t.label table_label, t.zone table_zone, s.public_id session_public_id, a.name attended_by_name FROM table_requests r JOIN table_sessions s ON s.id = r.session_id JOIN restaurant_tables t ON t.id = s.table_id LEFT JOIN table_participants p ON p.id = r.participant_id LEFT JOIN admins a ON a.id = r.attended_by WHERE " . implode(' AND ', $where) . " ORDER BY r.status = 'open' DESC, r.created_at ASC, r.id ASC LIMIT 100");
    $query->execute($params);
    $items = array_map('table_admin_request_payload', $query->fetchAll());
    $countsQuery = $pdo->prepare('SELECT status, COUNT(*) total FROM table_requests WHERE page_id = ? GROUP BY status');
    $countsQuery->execute([$pageId]);
    $counts = ['open' => 0, 'attended' => 0, 'cancelled' => 0, 'all' => 0];
    foreach ($countsQuery->fetchAll() as $row) {
        $counts[$row['status']] = (int)$row['total'];
        $counts['all'] += (int)$row['total'];
    }
    json_response(['items' => $items, 'counts' => $counts, 'page' => ['id' => (int)$page['id'], 'title' => $page['title'], 'slug' => $page['slug']]]);
}

function table_admin_request_attend(int $pageId, int $requestId, array $admin): never {
    $pdo = db();
    $request = table_admin_request_find($pdo, $pageId, $requestId);
    $update = $pdo->prepare("UPDATE table_requests SET status = 'attended', attended_by = ?, attended_at = ? WHERE id = ? AND status = 'open'");
    $update->execute([$admin['id'], table_now(), $requestId]);
    if ($update->rowCount() === 0) json_response(['message' => 'Esta solicitud ya fue atendida'], 409);
    audit($admin['id'], 'attended', 'table_request', $requestId, ['page_id' => $pageId]);
    staff_events_publish($pageId, 'request-attended', [
        'request_id' => $requestId,
        'request_type' => $request['type'] ?? null,
        'table_label' => $request['table_label'] ?? null,
    ], (int)$admin['id'], (string)($_SESSION['admin_name'] ?? ''));
    json_response(['item' => table_admin_request_payload(table_admin_request_find($pdo, $pageId, $requestId))]);
}

// Cierra la sesión si no quedan pedidos ni solicitudes abiertas. El bloqueo de
// la sesión espera a las confirmaciones de pedidos en curso.
function table_close_session_record(PDO $pdo, array $session, int $adminId, string $reason): ?array {
    $ownTransaction = !$pdo->inTransaction();
    if ($ownTransaction) $pdo->beginTransaction();
    try {
        $lock = $pdo->prepare('SELECT status FROM table_sessions WHERE id = ? FOR UPDATE');
        $lock->execute([(int)$session['id']]);
        if ($lock->fetchColumn() !== 'open') {
            if ($ownTransaction) $pdo->commit();
            return ['open_requests' => 0, 'open_orders' => 0, 'already_closed' => true];
        }
        $requests = $pdo->prepare("SELECT COUNT(*) FROM table_requests WHERE session_id = ? AND status = 'open'");
        $requests->execute([(int)$session['id']]);
        $orders = $pdo->prepare("SELECT COUNT(*) FROM table_orders WHERE session_id = ? AND status IN ('pending','accepted','preparing','ready')");
        $orders->execute([(int)$session['id']]);
        $openRequests = (int)$requests->fetchColumn();
        $openOrders = (int)$orders->fetchColumn();
        if ($openRequests > 0 || $openOrders > 0) {
            if ($ownTransaction) $pdo->commit();
            return ['open_requests' => $openRequests, 'open_orders' => $openOrders];
        }
        $pdo->prepare("UPDATE table_sessions SET status = 'closed', closed_at = ?, closed_by = ?, close_reason = ? WHERE id = ?")
            ->execute([table_now(), $adminId, $reason !== '' ? $reason : null, (int)$session['id']]);
        $pdo->prepare("UPDATE table_participants SET status = 'expired' WHERE session_id = ? AND status = 'active'")
            ->execute([(int)$session['id']]);
        $pdo->prepare('INSERT INTO table_session_events (session_id, admin_id, type, detail) VALUES (?,?,?,?)')
            ->execute([(int)$session['id'], $adminId, 'session_closed', json_encode(['reason' => $reason], JSON_UNESCAPED_UNICODE)]);
        audit($adminId, 'closed', 'table_session', (int)$session['id'], ['table_id' => (int)$session['table_id'], 'reason' => $reason]);
        if ($ownTransaction) $pdo->commit();
        return null;
    } catch (Throwable $error) {
        if ($ownTransaction && $pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}

function table_staff_tables(array $admin): never {
    $pageId = (int)($_GET['page_id'] ?? 0);
    $pdo = db();
    require_staff_page($admin, $pageId);
    $page = table_page_or_404($pdo, $pageId);
    $query = $pdo->prepare("SELECT t.id, t.public_id, t.label, t.zone, t.seats, s.id session_id, s.public_id session_public_id, s.started_at session_started_at, (SELECT COUNT(*) FROM table_participants p WHERE p.session_id = s.id AND p.status = 'active' AND p.expires_at > ?) participant_count, (SELECT COUNT(*) FROM table_orders o WHERE o.session_id = s.id AND o.status IN ('pending','accepted','preparing','ready')) open_orders, (SELECT COUNT(*) FROM table_requests r WHERE r.session_id = s.id AND r.status = 'open') open_requests, EXISTS (SELECT 1 FROM table_requests c WHERE c.session_id = s.id AND c.status = 'open' AND c.type = 'close') close_requested FROM restaurant_tables t LEFT JOIN table_sessions s ON s.table_id = t.id AND s.status = 'open' WHERE t.page_id = ? AND t.is_active = 1 ORDER BY t.sort_order, t.id");
    $query->execute([table_now(), $pageId]);
    $items = array_map(fn(array $row) => [
        'id' => (int)$row['id'],
        'label' => $row['label'],
        'zone' => $row['zone'],
        'seats' => $row['seats'] !== null ? (int)$row['seats'] : null,
        'session_public_id' => $row['session_public_id'],
        'started_at' => $row['session_started_at'],
        'participant_count' => (int)$row['participant_count'],
        'open_orders' => (int)$row['open_orders'],
        'open_requests' => (int)$row['open_requests'],
        'close_requested' => (bool)$row['close_requested'],
    ], $query->fetchAll());
    json_response(['items' => $items, 'page' => ['id' => (int)$page['id'], 'title' => $page['title'], 'slug' => $page['slug']]]);
}

// Detalle de una mesa para el panel del equipo: participantes, pedidos,
// solicitudes abiertas y consumo. Solo lee datos.
function table_staff_table_detail(int $tableId, array $admin): never {
    $pdo = db();
    $query = $pdo->prepare('SELECT id, page_id, label, zone, seats FROM restaurant_tables WHERE id = ? LIMIT 1');
    $query->execute([$tableId]);
    $table = $query->fetch();
    if (!$table) json_response(['message' => 'Mesa no encontrada'], 404);
    require_staff_page($admin, (int)$table['page_id']);
    $payload = [
        'table' => [
            'id' => (int)$table['id'],
            'label' => $table['label'],
            'zone' => $table['zone'],
            'seats' => $table['seats'] !== null ? (int)$table['seats'] : null,
        ],
        'session' => null,
        'participants' => [],
        'orders' => [],
        'requests' => [],
        'bill' => null,
    ];
    $session = table_open_session($pdo, $tableId);
    if (!$session) json_response($payload);
    $payload['session'] = [
        'public_id' => $session['public_id'],
        'started_at' => $session['started_at'],
    ];
    $people = $pdo->prepare("SELECT public_id, display_name, joined_at FROM table_participants WHERE session_id = ? AND status = 'active' AND expires_at > ? ORDER BY joined_at, id");
    $people->execute([(int)$session['id'], table_now()]);
    $payload['participants'] = array_map(fn(array $row) => [
        'public_id' => $row['public_id'],
        'name' => $row['display_name'],
        'joined_at' => $row['joined_at'],
    ], $people->fetchAll());
    $orders = $pdo->prepare("SELECT o.id, o.order_number, o.mode, o.status, o.total_dop, o.notes, o.cancel_reason, o.created_at, p.display_name participant_name, COALESCE((SELECT SUM(i.quantity) FROM table_order_items i WHERE i.order_id = o.id), 0) item_count FROM table_orders o LEFT JOIN table_participants p ON p.id = o.participant_id WHERE o.session_id = ? ORDER BY FIELD(o.status,'pending','accepted','preparing','ready'), o.created_at ASC, o.id ASC LIMIT 40");
    $orders->execute([(int)$session['id']]);
    $payload['orders'] = array_map(fn(array $row) => [
        'id' => (int)$row['id'],
        'order_number' => $row['order_number'],
        'mode' => $row['mode'],
        'status' => $row['status'],
        'total_dop' => (float)$row['total_dop'],
        'notes' => $row['notes'],
        'cancel_reason' => $row['cancel_reason'],
        'created_at' => $row['created_at'],
        'participant_name' => $row['participant_name'],
        'item_count' => (int)$row['item_count'],
    ], $orders->fetchAll());
    $requests = $pdo->prepare("SELECT r.id, r.type, r.scope, r.note, r.created_at, p.display_name participant_name FROM table_requests r LEFT JOIN table_participants p ON p.id = r.participant_id WHERE r.session_id = ? AND r.status = 'open' ORDER BY r.created_at, r.id");
    $requests->execute([(int)$session['id']]);
    $payload['requests'] = array_map(fn(array $row) => [
        'id' => (int)$row['id'],
        'type' => $row['type'],
        'scope' => $row['scope'],
        'note' => $row['note'],
        'created_at' => $row['created_at'],
        'participant_name' => $row['participant_name'],
    ], $requests->fetchAll());
    $bill = table_bill_totals($pdo, $session);
    $payload['bill'] = ['table' => $bill['table'], 'note' => $bill['note']];
    json_response($payload);
}

function table_staff_close_table(int $tableId, array $admin): never {
    $data = body();
    $reason = trim((string)($data['reason'] ?? ''));
    if (mb_strlen($reason) > 255) json_response(['message' => 'El motivo no puede superar 255 caracteres'], 422);
    $pdo = db();
    $query = $pdo->prepare('SELECT * FROM restaurant_tables WHERE id = ?');
    $query->execute([$tableId]);
    $table = $query->fetch();
    if (!$table) json_response(['message' => 'Mesa no encontrada'], 404);
    require_staff_page($admin, (int)$table['page_id']);
    $session = table_open_session($pdo, $tableId);
    if (!$session) json_response(['message' => 'Esta mesa no tiene una sesión abierta'], 404);
    $blocked = table_close_session_record($pdo, $session, (int)$admin['id'], $reason);
    if ($blocked) {
        if (!empty($blocked['already_closed'])) json_response(['message' => 'La mesa ya está cerrada'], 409);
        json_response(['message' => 'Antes de cerrar la mesa atiende las solicitudes y los pedidos pendientes', 'open_requests' => $blocked['open_requests'], 'open_orders' => $blocked['open_orders']], 409);
    }
    staff_events_publish((int)$table['page_id'], 'table-closed', [
        'table_id' => $tableId,
        'table_label' => $table['label'],
        'reason' => $reason,
    ], (int)$admin['id'], (string)($_SESSION['admin_name'] ?? ''));
    json_response(['message' => 'Mesa cerrada. La próxima persona puede abrir una sesión nueva.']);
}

// ---------- Comandas del panel y seguimiento del cliente (etapa 4) ----------

function table_order_statuses(): array {
    return ['pending', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled'];
}

function table_order_next_status(string $status): ?string {
    return ['pending' => 'accepted', 'accepted' => 'preparing', 'preparing' => 'ready', 'ready' => 'delivered'][$status] ?? null;
}

function table_admin_order_payload(PDO $pdo, array $order, bool $detail = false): array {
    $payload = [
        'id' => (int)$order['id'],
        'order_number' => $order['order_number'],
        'table_id' => (int)$order['table_id'],
        'table_label' => $order['table_label'] ?? null,
        'table_zone' => $order['table_zone'] ?? null,
        'session_public_id' => $order['session_public_id'] ?? null,
        'participant_name' => $order['participant_name'] ?? null,
        'mode' => $order['mode'],
        'status' => $order['status'],
        'subtotal_dop' => (float)$order['subtotal_dop'],
        'total_dop' => (float)$order['total_dop'],
        'notes' => $order['notes'],
        'cancel_reason' => $order['cancel_reason'],
        'created_at' => $order['created_at'],
        'updated_at' => $order['updated_at'],
        'confirmed_at' => $order['confirmed_at'],
        'item_count' => (int)($order['item_count'] ?? 0),
        'next_status' => table_order_next_status($order['status']),
    ];
    if ($detail) {
        $items = $pdo->prepare('SELECT name, unit_price_dop, quantity, notes, line_total_dop FROM table_order_items WHERE order_id = ? ORDER BY id');
        $items->execute([(int)$order['id']]);
        $payload['items'] = array_map(fn(array $row) => [
            'name' => $row['name'],
            'unit_price_dop' => (float)$row['unit_price_dop'],
            'quantity' => (int)$row['quantity'],
            'notes' => $row['notes'],
            'line_total_dop' => (float)$row['line_total_dop'],
        ], $items->fetchAll());
        $history = $pdo->prepare('SELECT h.status, h.note, h.created_at, a.name admin_name FROM table_order_status_history h LEFT JOIN admins a ON a.id = h.admin_id WHERE h.order_id = ? ORDER BY h.id');
        $history->execute([(int)$order['id']]);
        $payload['history'] = $history->fetchAll();
    }
    return $payload;
}

function table_admin_order_find(PDO $pdo, int $pageId, int $orderId): array {
    $query = $pdo->prepare("SELECT o.*, t.label table_label, t.zone table_zone, s.public_id session_public_id, p.display_name participant_name, (SELECT COUNT(*) FROM table_order_items oi WHERE oi.order_id = o.id) item_count FROM table_orders o JOIN restaurant_tables t ON t.id = o.table_id JOIN table_sessions s ON s.id = o.session_id LEFT JOIN table_participants p ON p.id = o.participant_id WHERE o.id = ? AND o.page_id = ? LIMIT 1");
    $query->execute([$orderId, $pageId]);
    $order = $query->fetch();
    if (!$order) json_response(['message' => 'Pedido no encontrado'], 404);
    return $order;
}

function table_admin_orders_list(int $pageId): never {
    $pdo = db();
    $page = table_page_or_404($pdo, $pageId);
    $status = (string)($_GET['status'] ?? 'active');
    $where = ['o.page_id = ?'];
    $params = [$pageId];
    if ($status === 'active') {
        $where[] = "o.status IN ('pending','accepted','preparing','ready')";
    } elseif (in_array($status, table_order_statuses(), true)) {
        $where[] = 'o.status = ?';
        $params[] = $status;
    }
    $tableId = (int)($_GET['table_id'] ?? 0);
    if ($tableId > 0) {
        $where[] = 'o.table_id = ?';
        $params[] = $tableId;
    }
    $mode = (string)($_GET['mode'] ?? '');
    if (in_array($mode, ['individual', 'shared'], true)) {
        $where[] = 'o.mode = ?';
        $params[] = $mode;
    }
    if ((string)($_GET['date'] ?? 'all') === 'today') {
        $where[] = 'o.created_at >= ?';
        $params[] = date('Y-m-d') . ' 00:00:00';
    }
    $search = trim((string)($_GET['search'] ?? ''));
    if ($search !== '') {
        $where[] = '(o.order_number LIKE ? OR t.label LIKE ?)';
        $params[] = '%' . $search . '%';
        $params[] = '%' . $search . '%';
    }
    $query = $pdo->prepare("SELECT o.*, t.label table_label, t.zone table_zone, s.public_id session_public_id, p.display_name participant_name, (SELECT COUNT(*) FROM table_order_items oi WHERE oi.order_id = o.id) item_count FROM table_orders o JOIN restaurant_tables t ON t.id = o.table_id JOIN table_sessions s ON s.id = o.session_id LEFT JOIN table_participants p ON p.id = o.participant_id WHERE " . implode(' AND ', $where) . " ORDER BY FIELD(o.status,'pending','accepted','preparing','ready','delivered','cancelled'), o.created_at ASC, o.id ASC LIMIT 100");
    $query->execute($params);
    $items = array_map(fn(array $row) => table_admin_order_payload($pdo, $row), $query->fetchAll());
    $countsQuery = $pdo->prepare('SELECT status, COUNT(*) total FROM table_orders WHERE page_id = ? GROUP BY status');
    $countsQuery->execute([$pageId]);
    $counts = ['pending' => 0, 'accepted' => 0, 'preparing' => 0, 'ready' => 0, 'delivered' => 0, 'cancelled' => 0, 'active' => 0, 'all' => 0];
    foreach ($countsQuery->fetchAll() as $row) {
        $counts[$row['status']] = (int)$row['total'];
        $counts['all'] += (int)$row['total'];
        if (in_array($row['status'], ['pending', 'accepted', 'preparing', 'ready'], true)) $counts['active'] += (int)$row['total'];
    }
    $tables = $pdo->prepare('SELECT id, label, zone FROM restaurant_tables WHERE page_id = ? ORDER BY sort_order, id');
    $tables->execute([$pageId]);
    json_response([
        'items' => $items,
        'counts' => $counts,
        'tables' => $tables->fetchAll(),
        'page' => ['id' => (int)$page['id'], 'title' => $page['title'], 'slug' => $page['slug']],
    ]);
}

function table_admin_order_update(int $pageId, int $orderId, array $admin): never {
    $data = body();
    $status = (string)($data['status'] ?? '');
    if ($status === 'cancelled') json_response(['message' => 'Para cancelar un pedido indica el motivo'], 422);
    $pdo = db();
    $order = table_admin_order_find($pdo, $pageId, $orderId);
    $next = table_order_next_status($order['status']);
    if ($next === null) json_response(['message' => 'Este pedido ya está cerrado'], 409);
    if ($status !== $next) json_response(['message' => 'El pedido debe avanzar al estado siguiente'], 422);
    $update = $pdo->prepare('UPDATE table_orders SET status = ? WHERE id = ? AND status = ?');
    $update->execute([$status, $orderId, $order['status']]);
    if ($update->rowCount() === 0) json_response(['message' => 'El pedido cambió. Actualiza la lista.'], 409);
    $pdo->prepare('INSERT INTO table_order_status_history (order_id, status, admin_id) VALUES (?,?,?)')->execute([$orderId, $status, $admin['id']]);
    audit($admin['id'], 'updated', 'table_order', $orderId, ['status' => $status]);
    staff_events_publish($pageId, 'order-status', [
        'order_id' => $orderId,
        'order_number' => $order['order_number'],
        'table_label' => $order['table_label'] ?? null,
        'status' => $status,
        'cancel_reason' => null,
    ], (int)$admin['id'], (string)($_SESSION['admin_name'] ?? ''));
    if (in_array($status, ['ready', 'delivered'], true)) {
        $pushed = $order;
        $pushed['id'] = $orderId;
        after_response(function () use ($pdo, $pushed, $status): void {
            table_push_notify_order($pdo, $pushed, $status);
        });
    }
    json_response(['item' => table_admin_order_payload($pdo, table_admin_order_find($pdo, $pageId, $orderId), true)]);
}

function table_admin_order_cancel(int $pageId, int $orderId, array $admin): never {
    $data = body();
    $reason = trim((string)($data['reason'] ?? ''));
    if ($reason === '') json_response(['message' => 'Escribe el motivo de la cancelación'], 422);
    if (mb_strlen($reason) > 255) json_response(['message' => 'El motivo no puede superar 255 caracteres'], 422);
    $pdo = db();
    $order = table_admin_order_find($pdo, $pageId, $orderId);
    if (in_array($order['status'], ['delivered', 'cancelled'], true)) json_response(['message' => 'Este pedido ya está cerrado'], 409);
    $update = $pdo->prepare("UPDATE table_orders SET status = 'cancelled', cancel_reason = ? WHERE id = ? AND status = ?");
    $update->execute([$reason, $orderId, $order['status']]);
    if ($update->rowCount() === 0) json_response(['message' => 'El pedido cambió. Actualiza la lista.'], 409);
    $pdo->prepare('INSERT INTO table_order_status_history (order_id, status, admin_id, note) VALUES (?,?,?,?)')->execute([$orderId, 'cancelled', $admin['id'], $reason]);
    audit($admin['id'], 'cancelled', 'table_order', $orderId, ['reason' => $reason]);
    staff_events_publish($pageId, 'order-status', [
        'order_id' => $orderId,
        'order_number' => $order['order_number'],
        'table_label' => $order['table_label'] ?? null,
        'status' => 'cancelled',
        'cancel_reason' => $reason,
    ], (int)$admin['id'], (string)($_SESSION['admin_name'] ?? ''));
    $pushed = $order;
    $pushed['id'] = $orderId;
    after_response(function () use ($pdo, $pushed, $reason): void {
        table_push_notify_order($pdo, $pushed, 'cancelled', $reason);
    });
    json_response(['item' => table_admin_order_payload($pdo, table_admin_order_find($pdo, $pageId, $orderId), true)]);
}

// Seguimiento del cliente: pedidos compartidos de la mesa y los propios.
// Pedidos visibles para la participación: los compartidos de la mesa y los propios.
function table_client_orders_payload(PDO $pdo, array $session, array $participant): array {
    $query = $pdo->prepare("SELECT * FROM table_orders WHERE session_id = ? AND (mode = 'shared' OR participant_id = ?) ORDER BY created_at DESC, id DESC LIMIT 50");
    $query->execute([(int)$session['id'], (int)$participant['id']]);
    $orders = [];
    $itemsQuery = $pdo->prepare('SELECT name, quantity, notes, line_total_dop FROM table_order_items WHERE order_id = ? ORDER BY id');
    $historyQuery = $pdo->prepare('SELECT status, created_at FROM table_order_status_history WHERE order_id = ? ORDER BY id');
    foreach ($query->fetchAll() as $order) {
        $itemsQuery->execute([(int)$order['id']]);
        $historyQuery->execute([(int)$order['id']]);
        $orders[] = [
            'order_number' => $order['order_number'],
            'status' => $order['status'],
            'mode' => $order['mode'],
            'total_dop' => (float)$order['total_dop'],
            'notes' => $order['notes'],
            'cancel_reason' => $order['cancel_reason'],
            'created_at' => $order['created_at'],
            'updated_at' => $order['updated_at'],
            'items' => array_map(fn(array $row) => [
                'name' => $row['name'],
                'quantity' => (int)$row['quantity'],
                'notes' => $row['notes'],
                'line_total_dop' => (float)$row['line_total_dop'],
            ], $itemsQuery->fetchAll()),
            'history' => $historyQuery->fetchAll(),
        ];
    }
    return $orders;
}

function table_client_orders(string $slug, string $publicId): never {
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    json_response(['orders' => table_client_orders_payload($pdo, $session, $participant)]);
}

// Sondeo en vivo: pedidos y solicitudes en una sola petición, para que el
// cliente vea los cambios del equipo sin refrescar la página.
function table_client_live(string $slug, string $publicId): never {
    [$pdo, , $session, $participant] = table_client_context($slug, $publicId);
    json_response([
        'orders' => table_client_orders_payload($pdo, $session, $participant),
        'requests' => table_client_requests_payload($pdo, $session, $participant),
    ]);
}

function table_routes(string $path, string $method): void {
    // El equipo necesita los restaurantes con menú, sin acceso al panel completo.
    if ($path === '/api/staff/pages' && $method === 'GET') {
        $admin = require_staff();
        $scope = staff_page_scope($admin);
        $sql = "SELECT id, title, slug, page_type FROM digital_pages WHERE page_type = 'menu'";
        $params = [];
        if ($scope !== null) {
            if ($scope < 1) json_response(['items' => [], 'assigned_page_id' => null]);
            $sql .= ' AND id = ?';
            $params[] = $scope;
        }
        $sql .= ' ORDER BY title';
        $query = db()->prepare($sql);
        $query->execute($params);
        json_response(['items' => $query->fetchAll(), 'assigned_page_id' => $admin['page_id']]);
    }

    if (preg_match('#^/api/staff/tables(?:/(\d+)(/session/close)?)?$#', $path, $match)) {
        $admin = require_staff();
        if ($method === 'POST' && ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $admin['csrf']) {
            json_response(['message' => 'Token CSRF inválido'], 419);
        }
        try {
            if (($match[1] ?? '') === '' && $method === 'GET') table_staff_tables($admin);
            if (($match[1] ?? '') !== '' && ($match[2] ?? '') === '' && $method === 'GET') table_staff_table_detail((int)$match[1], $admin);
            if (($match[1] ?? '') !== '' && ($match[2] ?? '') === '/session/close' && $method === 'POST') table_staff_close_table((int)$match[1], $admin);
        } catch (Throwable $error) {
            json_response(['message' => 'No se pudo completar la operación de mesas'], 500);
        }
        json_response(['message' => 'Método no permitido'], 405);
    }

    if (preg_match('#^/api/table/([a-z0-9-]+)/([A-Za-z0-9]{10})(/cart(?:/items(?:/(\d+))?|/submit)?|/orders|/requests|/live|/bill|/session|/me|/recover)?/?$#', $path, $match)) {
        $slug = $match[1];
        $code = $match[2];
        $action = $match[3] ?? '';
        $lineId = isset($match[4]) && $match[4] !== '' ? (int)$match[4] : null;
        try {
            if ($action === '') {
                if ($method !== 'GET') json_response(['message' => 'Método no permitido'], 405);
                rate_limit('table-view:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 120, 60);
                public_table_menu($slug, $code);
            }
            if ($action === '/session' && $method === 'POST') table_join($slug, $code);
            if ($action === '/me' && $method === 'GET') table_resume($slug, $code);
            if ($action === '/recover' && $method === 'POST') table_recover($slug, $code);
            if ($action === '/cart') {
                if ($method !== 'GET') json_response(['message' => 'Método no permitido'], 405);
                table_cart_view($slug, $code);
            }
            if ($action === '/cart/items') {
                if ($method !== 'POST') json_response(['message' => 'Método no permitido'], 405);
                table_cart_add($slug, $code);
            }
            if ($lineId !== null && str_starts_with($action, '/cart/items/')) {
                if ($method === 'PATCH') table_cart_update($slug, $code, $lineId);
                if ($method === 'DELETE') table_cart_remove($slug, $code, $lineId);
            }
            if ($action === '/cart/submit' && $method === 'POST') table_cart_submit($slug, $code);
            if ($action === '/orders' && $method === 'GET') table_client_orders($slug, $code);
            if ($action === '/live' && $method === 'GET') table_client_live($slug, $code);
            if ($action === '/requests' && $method === 'GET') table_client_requests($slug, $code);
            if ($action === '/bill' && $method === 'GET') table_client_bill($slug, $code);
            if ($action === '/requests' && $method === 'POST') table_request_create($slug, $code);
        } catch (Throwable $error) {
            json_response(['message' => 'No se pudo completar la operación de la mesa'], 500);
        }
        json_response(['message' => 'Método no permitido'], 405);
    }

    if (preg_match('#^/api/admin/digital-pages/(\d+)/requests(?:/(\d+))?(/attend)?$#', $path, $match)) {
        $admin = require_staff();
        if ($method === 'POST' && ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $admin['csrf']) {
            json_response(['message' => 'Token CSRF inválido'], 419);
        }
        $requestsPageId = (int)$match[1];
        $requestId = isset($match[2]) && $match[2] !== '' ? (int)$match[2] : null;
        $requestAction = $match[3] ?? null;
        try {
            require_staff_page($admin, $requestsPageId);
            table_page_or_404(db(), $requestsPageId);
            if ($requestId === null && $method === 'GET') table_admin_requests_list($requestsPageId);
            if ($requestId !== null && $requestAction === null && $method === 'GET') {
                json_response(['item' => table_admin_request_payload(table_admin_request_find(db(), $requestsPageId, $requestId))]);
            }
            if ($requestId !== null && $requestAction === '/attend' && $method === 'POST') table_admin_request_attend($requestsPageId, $requestId, $admin);
        } catch (Throwable $error) {
            json_response(['message' => 'No se pudo completar la operación de solicitudes'], 500);
        }
        json_response(['message' => 'Método no permitido'], 405);
    }

    if (preg_match('#^/api/admin/digital-pages/(\d+)/orders(?:/(\d+))?(/cancel)?$#', $path, $match)) {
        $admin = require_staff();
        if (in_array($method, ['PATCH', 'POST'], true) && ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $admin['csrf']) {
            json_response(['message' => 'Token CSRF inválido'], 419);
        }
        $ordersPageId = (int)$match[1];
        $orderId = isset($match[2]) && $match[2] !== '' ? (int)$match[2] : null;
        $orderAction = $match[3] ?? null;
        try {
            require_staff_page($admin, $ordersPageId);
            table_page_or_404(db(), $ordersPageId);
            if ($orderId === null && $method === 'GET') table_admin_orders_list($ordersPageId);
            if ($orderId !== null && $orderAction === null && $method === 'GET') {
                json_response(['item' => table_admin_order_payload(db(), table_admin_order_find(db(), $ordersPageId, $orderId), true)]);
            }
            if ($orderId !== null && $orderAction === null && $method === 'PATCH') table_admin_order_update($ordersPageId, $orderId, $admin);
            if ($orderId !== null && $orderAction === '/cancel' && $method === 'POST') table_admin_order_cancel($ordersPageId, $orderId, $admin);
        } catch (Throwable $error) {
            json_response(['message' => 'No se pudo completar la operación de comandas'], 500);
        }
        json_response(['message' => 'Método no permitido'], 405);
    }

    if (!preg_match('#^/api/admin/digital-pages/(\d+)/tables(?:/(\d+))?(/qr\.(?:svg|png)|/qr\.zip|/session|/session/close)?$#', $path, $match)) return;

    $admin = require_admin();
    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true) && ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $admin['csrf']) {
        json_response(['message' => 'Token CSRF inválido'], 419);
    }
    $pdo = db();
    $pageId = (int)$match[1];
    $tableId = isset($match[2]) && $match[2] !== '' ? (int)$match[2] : null;
    $action = $match[3] ?? null;
    $qrFormat = $action !== null && str_starts_with($action, '/qr.') ? substr($action, -3) : null;

    try {
        $page = table_page_or_404($pdo, $pageId);

        if ($tableId === null && $action === '/qr.zip' && $method === 'GET') {
            table_tables_qr_zip($pageId);
        }

        if ($tableId === null && $method === 'GET') {
            table_expire_participants($pdo);
            $query = $pdo->prepare("SELECT t.*, s.public_id session_public_id, s.started_at session_started_at, (SELECT COUNT(*) FROM table_participants p WHERE p.session_id = s.id AND p.status = 'active' AND p.expires_at > ?) participant_count FROM restaurant_tables t LEFT JOIN table_sessions s ON s.table_id = t.id AND s.status = 'open' WHERE t.page_id = ? ORDER BY t.sort_order, t.id");
            $query->execute([table_now(), $pageId]);
            $items = array_map(fn(array $row) => table_payload($row, $page['slug']), $query->fetchAll());
            json_response(['items' => $items, 'page' => ['id' => (int)$page['id'], 'slug' => $page['slug'], 'title' => $page['title']]]);
        }

        if ($tableId === null && $method === 'POST') {
            $data = body();
            $label = table_valid_label($data['label'] ?? '');
            $zone = table_valid_zone($data['zone'] ?? '');
            $seats = table_valid_seats($data['seats'] ?? null);
            $order = (int)$pdo->query('SELECT COALESCE(MAX(sort_order), 0) + 10 FROM restaurant_tables WHERE page_id = ' . (int)$pageId)->fetchColumn();
            try {
                $insert = $pdo->prepare('INSERT INTO restaurant_tables (page_id, public_id, label, zone, seats, sort_order) VALUES (?,?,?,?,?,?)');
                $insert->execute([$pageId, table_unique_public_id($pdo), $label, $zone, $seats, $order]);
            } catch (PDOException $error) {
                if ($error->getCode() === '23000') json_response(['message' => 'Ya existe una mesa con ese nombre en esta página'], 422);
                throw $error;
            }
            $id = (int)$pdo->lastInsertId();
            audit($admin['id'], 'created', 'restaurant_table', $id, ['page_id' => $pageId, 'label' => $label]);
            json_response(table_payload(table_record_or_404($pdo, $pageId, $id), $page['slug']), 201);
        }

        $table = table_record_or_404($pdo, $pageId, (int)$tableId);

        if ($qrFormat !== null && $method === 'GET') table_qr_image($table, $page['slug'], $qrFormat);

        if ($action === '/session' && $method === 'GET') {
            $session = table_open_session($pdo, (int)$tableId);
            if (!$session) json_response(['session' => null]);
            $requests = $pdo->prepare("SELECT COUNT(*) FROM table_requests WHERE session_id = ? AND status = 'open'");
            $requests->execute([(int)$session['id']]);
            $orders = $pdo->prepare("SELECT COUNT(*) FROM table_orders WHERE session_id = ? AND status IN ('pending','accepted','preparing')");
            $orders->execute([(int)$session['id']]);
            json_response([
                'session' => table_session_payload($pdo, $session),
                'open_requests' => (int)$requests->fetchColumn(),
                'open_orders' => (int)$orders->fetchColumn(),
            ]);
        }

        if ($action === '/session/close' && $method === 'POST') {
            $session = table_open_session($pdo, (int)$tableId);
            if (!$session) json_response(['message' => 'Esta mesa no tiene una sesión abierta'], 404);
            $data = body();
            $reason = trim((string)($data['reason'] ?? ''));
            if (mb_strlen($reason) > 255) json_response(['message' => 'El motivo no puede superar 255 caracteres'], 422);
            $blocked = table_close_session_record($pdo, $session, (int)$admin['id'], $reason);
            if ($blocked) {
                if (!empty($blocked['already_closed'])) json_response(['message' => 'La mesa ya está cerrada'], 409);
                json_response(['message' => 'Antes de cerrar la mesa atiende las solicitudes y los pedidos pendientes', 'open_requests' => $blocked['open_requests'], 'open_orders' => $blocked['open_orders']], 409);
            }
            staff_events_publish($pageId, 'table-closed', [
                'table_id' => (int)$tableId,
                'table_label' => $table['label'],
                'reason' => $reason,
            ], (int)$admin['id'], (string)($_SESSION['admin_name'] ?? ''));
            json_response(['message' => 'Sesión de mesa cerrada. La próxima persona puede abrir una nueva.']);
        }

        if ($method === 'PATCH') {
            $data = body();
            $label = array_key_exists('label', $data) ? table_valid_label($data['label']) : $table['label'];
            $zone = array_key_exists('zone', $data) ? table_valid_zone($data['zone']) : $table['zone'];
            $seats = array_key_exists('seats', $data) ? table_valid_seats($data['seats']) : ($table['seats'] !== null ? (int)$table['seats'] : null);
            $active = table_flag($data['is_active'] ?? null, (int)$table['is_active']);
            $order = array_key_exists('sort_order', $data) ? max(0, (int)$data['sort_order']) : (int)$table['sort_order'];
            try {
                $update = $pdo->prepare('UPDATE restaurant_tables SET label = ?, zone = ?, seats = ?, is_active = ?, sort_order = ? WHERE id = ? AND page_id = ?');
                $update->execute([$label, $zone, $seats, $active, $order, (int)$tableId, $pageId]);
            } catch (PDOException $error) {
                if ($error->getCode() === '23000') json_response(['message' => 'Ya existe una mesa con ese nombre en esta página'], 422);
                throw $error;
            }
            audit($admin['id'], 'updated', 'restaurant_table', (int)$tableId, ['is_active' => $active]);
            json_response(table_payload(table_record_or_404($pdo, $pageId, (int)$tableId), $page['slug']));
        }

        if ($method === 'DELETE') {
            if (table_has_sessions($pdo, (int)$tableId)) json_response(['message' => 'Esta mesa tiene historial de sesiones. Desactívala en lugar de eliminarla.'], 409);
            $pdo->prepare('DELETE FROM restaurant_tables WHERE id = ? AND page_id = ?')->execute([(int)$tableId, $pageId]);
            audit($admin['id'], 'deleted', 'restaurant_table', (int)$tableId, ['label' => $table['label'], 'public_id' => $table['public_id']]);
            json_response(['message' => 'Mesa eliminada']);
        }

        json_response(['message' => 'Método no permitido'], 405);
    } catch (Throwable $error) {
        json_response(['message' => 'No se pudo completar la operación de mesas'], 500);
    }
}
