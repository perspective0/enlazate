<?php
declare(strict_types=1);

// Avisos push para el cliente del menú de mesa. Las suscripciones se guardan
// en settings (sin migraciones) y comparten las claves VAPID del panel.

function table_push_subscriptions(): array {
    $raw = staff_push_setting_get('table_push_subscriptions');
    if (!$raw) return [];
    $list = json_decode($raw, true);
    return is_array($list) ? $list : [];
}

function table_push_save_subscriptions(array $list): void {
    $list = array_values(array_slice($list, 0, 2000));
    staff_push_setting_put('table_push_subscriptions', json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]');
}

function table_push_public_base(): string {
    $configured = trim((string)(getenv('APP_URL') ?: ''));
    if ($configured !== '') return rtrim($configured, '/');
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = (string)($_SERVER['HTTP_HOST'] ?? 'localhost');
    return ($https ? 'https' : 'http') . '://' . $host;
}

// Envía el aviso de "pedido listo" o cancelado a los móviles suscritos.
function table_push_notify_order(PDO $pdo, array $order, string $status, ?string $reason = null): void {
    try {
        if (!in_array($status, ['ready', 'cancelled', 'delivered'], true)) return;
        if (!class_exists(\Minishlink\WebPush\WebPush::class)) return;
        $subs = table_push_subscriptions();
        if (!$subs) return;

        $orderId = (int)$order['id'];
        $participantId = $order['participant_id'] !== null ? (int)$order['participant_id'] : null;
        $sessionId = (int)$order['session_id'];
        $mode = (string)$order['mode'];
        $participantsQuery = $pdo->prepare("SELECT id FROM table_participants WHERE session_id = ? AND status = 'active'");
        $participantsQuery->execute([$sessionId]);
        $activeIds = array_map('intval', $participantsQuery->fetchAll(PDO::FETCH_COLUMN));

        $targets = array_values(array_filter($subs, function (array $sub) use ($order, $mode, $participantId, $sessionId, $activeIds): bool {
            if ((int)($sub['page_id'] ?? 0) !== (int)$order['page_id']) return false;
            if ($mode === 'shared') {
                if ((int)($sub['session_id'] ?? 0) !== $sessionId) return false;
                $subParticipant = (int)($sub['participant_id'] ?? 0);
                return $activeIds ? in_array($subParticipant, $activeIds, true) : true;
            }
            return $participantId !== null && (int)($sub['participant_id'] ?? 0) === $participantId;
        }));
        if (!$targets) return;

        $keys = staff_push_vapid_keys();
        if (!$keys) return;
        $subject = getenv('VAPID_SUBJECT') ?: 'https://enlazate.vercel.app';
        $slugQuery = $pdo->prepare('SELECT slug FROM digital_pages WHERE id = ? LIMIT 1');
        $slugQuery->execute([(int)$order['page_id']]);
        $slug = (string)$slugQuery->fetchColumn();
        $tableQuery = $pdo->prepare('SELECT public_id FROM restaurant_tables WHERE id = ? LIMIT 1');
        $tableQuery->execute([(int)$order['table_id']]);
        $tablePublicId = (string)$tableQuery->fetchColumn();
        $url = $slug !== '' && $tablePublicId !== ''
            ? '/r/' . $slug . '/mesa/' . $tablePublicId
            : '/';
        $orderNumber = (string)$order['order_number'];

        $webPush = new \Minishlink\WebPush\WebPush(
            ['VAPID' => ['subject' => $subject, 'publicKey' => $keys['public'], 'privateKey' => $keys['private']]],
            ['TTL' => 1800, 'urgency' => 'high'],
            new \GuzzleHttp\Client(['timeout' => 2, 'connect_timeout' => 1])
        );
        foreach ($targets as $subscription) {
            $lang = ($subscription['lang'] ?? 'es') === 'en' ? 'en' : 'es';
            if ($status === 'ready') {
                $title = $lang === 'en' ? 'Order #' . $orderNumber . ' is ready' : 'Pedido #' . $orderNumber . ' listo';
                $body = $lang === 'en'
                    ? 'The staff will bring it to your table.'
                    : 'El personal lo llevará a tu mesa.';
            } elseif ($status === 'delivered') {
                $title = $lang === 'en' ? 'Order #' . $orderNumber . ' delivered' : 'Pedido #' . $orderNumber . ' entregado';
                $body = $lang === 'en' ? 'Enjoy your meal!' : '¡Buen provecho!';
            } else {
                $title = $lang === 'en' ? 'Order #' . $orderNumber . ' cancelled' : 'Pedido #' . $orderNumber . ' cancelado';
                $body = $lang === 'en'
                    ? 'Ask the staff for details.'
                    : 'Pregunta al personal por el motivo.';
                if ($reason) $body = $reason;
            }
            $payload = json_encode([
                'title' => $title,
                'body' => $body,
                'url' => $url,
                'tag' => 'table-order-' . $orderNumber . '-' . $status,
                'lang' => $lang,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($payload === false) continue;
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
                    $payload
                );
            } catch (Throwable $error) {
                error_log('enlazate mesa push: suscripción inválida: ' . $error->getMessage());
            }
        }
        $expired = [];
        foreach ($webPush->flush() as $report) {
            if ($report->isSuccess()) continue;
            if ($report->isSubscriptionExpired()) $expired[] = $report->getEndpoint();
            else error_log('enlazate mesa push: ' . $report->getReason());
        }
        if ($expired) {
            $remaining = array_values(array_filter(
                table_push_subscriptions(),
                fn(array $subscription): bool => !in_array($subscription['endpoint'] ?? '', $expired, true)
            ));
            table_push_save_subscriptions($remaining);
        }
    } catch (Throwable $error) {
        error_log('enlazate mesa push: ' . $error->getMessage());
    }
}

function table_push_routes(string $path, string $method): void {
    if (!preg_match('#^/api/table/([a-z0-9-]+)/([A-Za-z0-9]{10})/push/(key|subscribe|unsubscribe)$#', $path, $match)) return;
    $slug = $match[1];
    $code = $match[2];
    $action = $match[3];
    if ($action === 'key' && $method === 'GET') {
        try {
            table_resolve($slug, $code);
        } catch (Throwable $error) {
            json_response(['message' => 'La mesa no está disponible'], 503);
        }
        $keys = staff_push_vapid_keys();
        json_response(['enabled' => $keys !== null, 'publicKey' => $keys['public'] ?? null]);
    }
    if ($method !== 'POST') json_response(['message' => 'Método no permitido'], 405);
    try {
        [$pdo, , $session, $participant] = table_client_context($slug, $code);
        $data = body();
        if ($action === 'unsubscribe') {
            $endpoint = trim((string)($data['endpoint'] ?? ''));
            if ($endpoint === '') json_response(['ok' => true]);
            $list = array_values(array_filter(
                table_push_subscriptions(),
                fn(array $item): bool => ($item['endpoint'] ?? '') !== $endpoint
            ));
            table_push_save_subscriptions($list);
            json_response(['ok' => true]);
        }
        $subscription = is_array($data['subscription'] ?? null) ? $data['subscription'] : [];
        $endpoint = trim((string)($subscription['endpoint'] ?? ''));
        $p256dh = trim((string)($subscription['keys']['p256dh'] ?? ''));
        $auth = trim((string)($subscription['keys']['auth'] ?? ''));
        if ($endpoint === '' || !str_starts_with($endpoint, 'https://') || strlen($endpoint) > 2048 || $p256dh === '' || $auth === '' || strlen($p256dh) > 255 || strlen($auth) > 255) {
            json_response(['message' => 'Suscripción de avisos inválida'], 422);
        }
        $lang = ($data['lang'] ?? 'es') === 'en' ? 'en' : 'es';
        $list = array_values(array_filter(
            table_push_subscriptions(),
            fn(array $item): bool => ($item['endpoint'] ?? '') !== $endpoint
        ));
        $list[] = [
            'endpoint' => $endpoint,
            'keys' => ['p256dh' => $p256dh, 'auth' => $auth],
            'page_id' => (int)$session['page_id'],
            'session_id' => (int)$session['id'],
            'participant_id' => (int)$participant['id'],
            'lang' => $lang,
            'created_at' => date('Y-m-d H:i:s'),
        ];
        table_push_save_subscriptions($list);
        json_response(['ok' => true]);
    } catch (Throwable $error) {
        json_response(['message' => 'No se pudo activar el aviso'], 500);
    }
}
