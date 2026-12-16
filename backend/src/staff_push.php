<?php
declare(strict_types=1);

// Notificaciones Web Push para el panel del equipo. Las suscripciones y las
// claves VAPID se guardan en la tabla settings para no necesitar migraciones.

function staff_push_b64url(string $value): string {
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function staff_push_setting_get(string $key): ?string {
    $query = db()->prepare('SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1');
    $query->execute([$key]);
    $value = $query->fetchColumn();
    return $value === false ? null : (string)$value;
}

function staff_push_setting_put(string $key, string $value, bool $secret = true): void {
    $query = db()->prepare('INSERT INTO settings (setting_key, setting_value, is_secret) VALUES (?,?,?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), is_secret = VALUES(is_secret)');
    $query->execute([$key, $value, $secret ? 1 : 0]);
}

// Devuelve las claves VAPID. Si no existen, las crea una sola vez.
// Se pueden fijar también con las variables VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY.
function staff_push_vapid_keys(): ?array {
    $public = trim((string)(getenv('VAPID_PUBLIC_KEY') ?: ''));
    $private = trim((string)(getenv('VAPID_PRIVATE_KEY') ?: ''));
    if ($public !== '' && $private !== '') return ['public' => $public, 'private' => $private];
    $public = staff_push_setting_get('staff_push_vapid_public');
    $private = staff_push_setting_get('staff_push_vapid_private');
    if ($public && $private) return ['public' => $public, 'private' => $private];
    if (!function_exists('openssl_pkey_new')) return null;
    $options = ['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1'];
    $key = @openssl_pkey_new($options);
    if (!$key) {
        foreach ([ini_get('openssl.cnf') ?: '', 'C:/xampp/php/extras/openssl/openssl.cnf', '/etc/ssl/openssl.cnf'] as $candidate) {
            if ($candidate !== '' && is_readable($candidate)) {
                $key = @openssl_pkey_new($options + ['config' => $candidate]);
                if ($key) break;
            }
        }
    }
    if (!$key) {
        error_log('enlazate push: no se pudo crear la clave VAPID: ' . openssl_error_string());
        return null;
    }
    $details = openssl_pkey_get_details($key);
    if (!$details || empty($details['ec']['x']) || empty($details['ec']['y']) || empty($details['ec']['d'])) {
        error_log('enlazate push: clave VAPID sin datos EC');
        return null;
    }
    $public = staff_push_b64url("\x04" . $details['ec']['x'] . $details['ec']['y']);
    $private = staff_push_b64url($details['ec']['d']);
    try {
        staff_push_setting_put('staff_push_vapid_private', $private);
        staff_push_setting_put('staff_push_vapid_public', $public);
        // Si otra petición las creó a la vez, gana la que quedó guardada.
        $storedPublic = staff_push_setting_get('staff_push_vapid_public');
        $storedPrivate = staff_push_setting_get('staff_push_vapid_private');
        if ($storedPublic && $storedPrivate) return ['public' => $storedPublic, 'private' => $storedPrivate];
    } catch (Throwable $error) {
        error_log('enlazate push: no se pudieron guardar las claves VAPID: ' . $error->getMessage());
    }
    return ['public' => $public, 'private' => $private];
}

function staff_push_subscriptions(): array {
    $raw = staff_push_setting_get('staff_push_subscriptions');
    if (!$raw) return [];
    $list = json_decode($raw, true);
    return is_array($list) ? $list : [];
}

function staff_push_save_subscriptions(array $list): void {
    $list = array_values(array_slice($list, 0, 500));
    staff_push_setting_put('staff_push_subscriptions', json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]');
}

// Envía un aviso a los dispositivos suscritos a un restaurante. Si el envío
// falla, el pedido o la solicitud ya quedó guardada y el panel sigue con el
// sondeo normal.
function staff_push_notify(int $pageId, array $payload): void {
    try {
        if (!class_exists(\Minishlink\WebPush\WebPush::class)) return;
        $subscriptions = array_values(array_filter(
            staff_push_subscriptions(),
            fn(array $subscription): bool => (int)($subscription['page_id'] ?? 0) === $pageId
        ));
        if (!$subscriptions) return;
        $keys = staff_push_vapid_keys();
        if (!$keys) return;
        $subject = getenv('VAPID_SUBJECT') ?: 'https://enlazate.netlify.app';
        $webPush = new \Minishlink\WebPush\WebPush(
            ['VAPID' => ['subject' => $subject, 'publicKey' => $keys['public'], 'privateKey' => $keys['private']]],
            ['TTL' => 3600, 'urgency' => 'high'],
            new \GuzzleHttp\Client(['timeout' => 4, 'connect_timeout' => 2])
        );
        $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($body === false) return;
        foreach ($subscriptions as $subscription) {
            try {
                $webPush->queueNotification(
                    \Minishlink\WebPush\Subscription::create([
                        'endpoint' => (string)($subscription['endpoint'] ?? ''),
                        'keys' => [
                            'p256dh' => (string)($subscription['keys']['p256dh'] ?? ''),
                            'auth' => (string)($subscription['keys']['auth'] ?? ''),
                        ],
                        'contentEncoding' => 'aes128gcm',
                    ]),
                    $body
                );
            } catch (Throwable $error) {
                error_log('enlazate push: suscripción inválida: ' . $error->getMessage());
            }
        }
        $expired = [];
        foreach ($webPush->flush() as $report) {
            if ($report->isSuccess()) continue;
            if ($report->isSubscriptionExpired()) {
                $expired[] = $report->getEndpoint();
            } else {
                error_log('enlazate push: ' . $report->getReason());
            }
        }
        if ($expired) {
            $remaining = array_values(array_filter(
                staff_push_subscriptions(),
                fn(array $subscription): bool => !in_array($subscription['endpoint'] ?? '', $expired, true)
            ));
            staff_push_save_subscriptions($remaining);
        }
    } catch (Throwable $error) {
        error_log('enlazate push: ' . $error->getMessage());
    }
}

function staff_push_routes(string $path, string $method): void {
    if (!str_starts_with($path, '/api/staff/push')) return;
    $admin = require_staff();
    if ($method === 'POST' && ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $admin['csrf']) {
        json_response(['message' => 'Token CSRF inválido'], 419);
    }
    try {
        if ($path === '/api/staff/push/key' && $method === 'GET') {
            $keys = staff_push_vapid_keys();
            json_response(['enabled' => $keys !== null, 'publicKey' => $keys['public'] ?? null]);
        }
        if ($path === '/api/staff/push/subscribe' && $method === 'POST') {
            $data = body();
            $pageId = (int)($data['page_id'] ?? 0);
            require_staff_page($admin, $pageId);
            table_page_or_404(db(), $pageId);
            $subscription = is_array($data['subscription'] ?? null) ? $data['subscription'] : [];
            $endpoint = trim((string)($subscription['endpoint'] ?? ''));
            $p256dh = trim((string)($subscription['keys']['p256dh'] ?? ''));
            $auth = trim((string)($subscription['keys']['auth'] ?? ''));
            if ($endpoint === '' || !str_starts_with($endpoint, 'https://') || strlen($endpoint) > 2048 || $p256dh === '' || $auth === '' || strlen($p256dh) > 255 || strlen($auth) > 255) {
                json_response(['message' => 'Suscripción de avisos inválida'], 422);
            }
            $list = array_values(array_filter(
                staff_push_subscriptions(),
                fn(array $item): bool => ($item['endpoint'] ?? '') !== $endpoint
            ));
            $list[] = [
                'endpoint' => $endpoint,
                'keys' => ['p256dh' => $p256dh, 'auth' => $auth],
                'page_id' => $pageId,
                'admin_id' => (int)$admin['id'],
                'created_at' => date('Y-m-d H:i:s'),
            ];
            staff_push_save_subscriptions($list);
            json_response(['ok' => true]);
        }
        if ($path === '/api/staff/push/unsubscribe' && $method === 'POST') {
            $data = body();
            $endpoint = trim((string)($data['endpoint'] ?? ''));
            if ($endpoint === '') json_response(['ok' => true]);
            $list = array_values(array_filter(
                staff_push_subscriptions(),
                fn(array $item): bool => ($item['endpoint'] ?? '') !== $endpoint
            ));
            staff_push_save_subscriptions($list);
            json_response(['ok' => true]);
        }
    } catch (Throwable $error) {
        json_response(['message' => 'No se pudo completar la operación de avisos'], 500);
    }
    json_response(['message' => 'Método no permitido'], 405);
}

// Payload listo para la notificación del sistema al equipo.
function staff_push_payload(string $kind, string $tableLabel, string $primary, string $secondary = '', string $url = '/staff', string $tag = ''): array {
    $title = $kind === 'order'
        ? 'Nuevo pedido · ' . $tableLabel
        : ($kind === 'request' ? 'Nueva solicitud · ' . $tableLabel : $tableLabel);
    return [
        'title' => $title,
        'body' => trim($primary . ($secondary !== '' ? ' · ' . $secondary : '')),
        'url' => $url,
        'tag' => $tag !== '' ? $tag : 'staff-' . $kind,
    ];
}
