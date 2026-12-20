<?php
declare(strict_types=1);

// Tarjeta para compartir una página digital y HTML con etiquetas Open Graph
// para que WhatsApp y las redes muestren una vista previa.

function digital_share_base(): string {
    $configured = trim((string)(getenv('APP_URL') ?: ''));
    if ($configured !== '') return rtrim($configured, '/');
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = (string)($_SERVER['HTTP_HOST'] ?? 'localhost');
    return ($https ? 'https' : 'http') . '://' . $host;
}

function digital_share_frontend_base(): string {
    $configured = trim((string)(getenv('FRONTEND_URL') ?: ''));
    if ($configured !== '') return rtrim($configured, '/');
    $host = (string)($_SERVER['HTTP_HOST'] ?? '');
    if (str_contains($host, 'localhost') || str_contains($host, '127.0.0.1')) return 'http://localhost:5173';
    return 'https://enlazate.vercel.app';
}

function digital_share_font(): string {
    $candidates = [
        dirname(__DIR__) . '/vendor/endroid/qr-code/assets/open_sans.ttf',
        'C:/Windows/Fonts/arialbd.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    ];
    foreach ($candidates as $path) if (is_file($path)) return $path;
    return '';
}

function digital_share_text(string $text, int $maxChars = 90): string {
    $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');
    if (mb_strlen($text) > $maxChars) $text = rtrim(mb_substr($text, 0, $maxChars - 1)) . '…';
    return $text;
}

function digital_share_hex(array $rgb): int {
    return ((int)$rgb[0] << 16) | ((int)$rgb[1] << 8) | (int)$rgb[2];
}

function digital_share_palette(string $hex): array {
    $hex = ltrim($hex, '#');
    if (strlen($hex) !== 6 || !ctype_xdigit($hex)) $hex = '19aaa6';
    $r = hexdec(substr($hex, 0, 2));
    $g = hexdec(substr($hex, 2, 2));
    $b = hexdec(substr($hex, 4, 2));
    $mix = fn(float $amount, array $target): array => [
        (int)round($r + ($target[0] - $r) * $amount),
        (int)round($g + ($target[1] - $g) * $amount),
        (int)round($b + ($target[2] - $b) * $amount),
    ];
    return [
        'accent' => [$r, $g, $b],
        'light' => $mix(0.55, [255, 255, 255]),
        'dark' => $mix(0.45, [10, 26, 44]),
    ];
}

function digital_share_card(string $slug): never {
    try {
        $query = db()->prepare('SELECT p.*, c.business_name FROM digital_pages p LEFT JOIN customers c ON c.id = p.customer_id WHERE p.slug = ? AND p.is_public = 1 LIMIT 1');
        $query->execute([$slug]);
        $page = $query->fetch();
    } catch (Throwable $error) {
        json_response(['message' => 'Página no disponible'], 503);
    }
    if (!$page) json_response(['message' => 'Página no encontrada'], 404);
    $content = $page['content'] ? json_decode((string)$page['content'], true) : [];
    if (!is_array($content)) $content = [];
    $accent = digital_share_palette((string)($content['accent_color'] ?? ''));

    $width = 1200;
    $height = 630;
    $image = imagecreatetruecolor($width, $height);
    imagealphablending($image, true);
    $navy = imagecolorallocate($image, 8, 26, 46);
    $navy2 = imagecolorallocate($image, 12, 52, 61);
    $white = imagecolorallocate($image, 255, 255, 255);
    $soft = imagecolorallocate($image, 205, 226, 236);
    $accentColor = imagecolorallocate($image, ...$accent['accent']);
    $accentDark = imagecolorallocate($image, ...$accent['dark']);
    $accentLight = imagecolorallocate($image, ...$accent['light']);
    $glass = imagecolorallocate($image, 23, 48, 72);

    // Fondo degradado diagonal.
    for ($y = 0; $y < $height; $y++) {
        $ratio = $y / $height;
        $r = (int)(8 + (12 - 8) * $ratio);
        $g = (int)(26 + (52 - 26) * $ratio);
        $b = (int)(46 + (61 - 46) * $ratio);
        imageline($image, 0, $y, $width, $y, imagecolorallocate($image, $r, $g, $b));
    }
    // Halos de acento.
    imagefilledellipse($image, 1080, 40, 520, 380, imagecolorallocatealpha($image, ...array_merge($accent['accent'], [80])));
    imagefilledellipse($image, 90, 620, 460, 300, imagecolorallocatealpha($image, ...array_merge($accent['dark'], [100])));

    // Borde de acento superior.
    imagefilledrectangle($image, 0, 0, $width, 12, $accentColor);

    $font = digital_share_font();
    $title = digital_share_text((string)$page['title'], 42);
    $business = digital_share_text((string)($page['business_name'] ?? ''), 42);
    $subtitle = digital_share_text((string)($page['subtitle'] ?? ''), 105);
    $typeLabels = [
        'menu' => 'MENÚ DIGITAL',
        'wifi' => 'ACCESO WI-FI',
        'contact' => 'CONTACTO',
        'reviews' => 'RESEÑAS',
        'maps' => 'UBICACIÓN',
        'whatsapp' => 'WHATSAPP',
        'linktree' => 'ENLACES',
    ];
    $typeLabel = $typeLabels[(string)$page['page_type']] ?? 'PÁGINA DIGITAL';

    if ($font !== '') {
        // Etiqueta del tipo.
        $label = $typeLabel . ' · ENLÁZATE';
        imagettftext($image, 15, 0, 76, 108, $accentLight, $font, $label);

        // Monograma circular.
        $initial = mb_strtoupper(mb_substr($business !== '' ? $business : (string)$page['title'], 0, 1));
        imagefilledellipse($image, 118, 196, 86, 86, $accentColor);
        imagettftext($image, 32, 0, 101, 208, $white, $font, $initial);

        // Título (hasta 2 líneas).
        $lines = [];
        $words = preg_split('/\s+/u', $title) ?: [];
        $current = '';
        foreach ($words as $word) {
            $try = trim($current . ' ' . $word);
            $box = imagettfbbox(38, 0, $font, $try);
            if ($box && ($box[2] - $box[0]) > 1010 && $current !== '') {
                $lines[] = $current;
                $current = $word;
            } else {
                $current = $try;
            }
        }
        if ($current !== '') $lines[] = $current;
        $lines = array_slice($lines, 0, 2);
        $ty = 278;
        foreach ($lines as $index => $line) {
            imagettftext($image, 38, 0, 76, $ty + $index * 52, $white, $font, $line);
        }
        $afterTitle = $ty + (count($lines) - 1) * 52 + 54;

        if ($business !== '') {
            imagettftext($image, 18, 0, 76, $afterTitle, $accentLight, $font, $business);
            $afterTitle += 38;
        }
        if ($subtitle !== '') {
            $subLines = [];
            $subWords = preg_split('/\s+/u', $subtitle) ?: [];
            $current = '';
            foreach ($subWords as $word) {
                $try = trim($current . ' ' . $word);
                $box = imagettfbbox(21, 0, $font, $try);
                if ($box && ($box[2] - $box[0]) > 1010 && $current !== '') {
                    $subLines[] = $current;
                    $current = $word;
                } else {
                    $current = $try;
                }
            }
            if ($current !== '') $subLines[] = $current;
            foreach (array_slice($subLines, 0, 2) as $index => $line) {
                imagettftext($image, 21, 0, 76, $afterTitle + 8 + $index * 32, $soft, $font, $line);
            }
        }

        // Pie con marca.
        imagettftext($image, 14, 0, 76, 578, $soft, $font, 'Escanea o comparte esta página');
        imagettftext($image, 18, 0, 918, 578, $white, $font, 'ENLÁZATE');
    } else {
        imagestring($image, 5, 76, 90, $typeLabel . ' · ENLÁZATE', $accentLight);
        imagestring($image, 5, 76, 180, mb_substr($title, 0, 42), $white);
        imagestring($image, 4, 76, 260, mb_substr($subtitle !== '' ? $subtitle : $business, 0, 70), $soft);
        imagestring($image, 4, 76, 580, 'ENLÁZATE', $white);
    }

    header('Content-Type: image/png');
    header('Cache-Control: public, max-age=3600');
    imagepng($image, null, 6);
    imagedestroy($image);
    exit;
}

function digital_share_page(string $slug): never {
    try {
        $query = db()->prepare('SELECT p.*, c.business_name FROM digital_pages p LEFT JOIN customers c ON c.id = p.customer_id WHERE p.slug = ? AND p.is_public = 1 LIMIT 1');
        $query->execute([$slug]);
        $page = $query->fetch();
    } catch (Throwable $error) {
        http_response_code(503);
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><meta charset="utf-8"><title>ENLÁZATE</title><p>Página no disponible.</p>';
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: public, max-age=300');
    if (!$page) {
        http_response_code(404);
        echo '<!doctype html><meta charset="utf-8"><title>Página no encontrada · ENLÁZATE</title><p>No encontramos esta página.</p>';
        exit;
    }
    $content = $page['content'] ? json_decode((string)$page['content'], true) : [];
    if (!is_array($content)) $content = [];
    $title = trim((string)$page['title']);
    $business = trim((string)($page['business_name'] ?? ''));
    $description = trim((string)($page['subtitle'] ?? ''));
    if ($description === '') $description = $business !== '' ? $business . ' · Enlace digital en ENLÁZATE' : 'Página digital en ENLÁZATE';
    $image = digital_share_base() . '/api/digital-pages/' . rawurlencode($slug) . '/card.png';
    $target = digital_share_frontend_base() . '/p/' . rawurlencode($slug);
    $e = fn(string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $titleFull = $title . ($business !== '' && stripos($title, $business) === false ? ' · ' . $business : '') . ' · ENLÁZATE';
    echo '<!doctype html><html lang="es"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<title>' . $e($titleFull) . '</title>'
        . '<meta name="description" content="' . $e($description) . '">'
        . '<meta property="og:type" content="website">'
        . '<meta property="og:site_name" content="ENLÁZATE">'
        . '<meta property="og:title" content="' . $e($titleFull) . '">'
        . '<meta property="og:description" content="' . $e($description) . '">'
        . '<meta property="og:image" content="' . $e($image) . '">'
        . '<meta property="og:image:width" content="1200">'
        . '<meta property="og:image:height" content="630">'
        . '<meta property="og:url" content="' . $e($target) . '">'
        . '<meta name="twitter:card" content="summary_large_image">'
        . '<meta name="twitter:title" content="' . $e($titleFull) . '">'
        . '<meta name="twitter:description" content="' . $e($description) . '">'
        . '<meta name="twitter:image" content="' . $e($image) . '">'
        . '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f2f7f9;color:#132c46;font-family:Inter,system-ui,sans-serif;text-align:center;padding:24px}a{display:inline-block;margin-top:14px;padding:14px 22px;border-radius:12px;background:#19aaa6;color:#fff;text-decoration:none;font-weight:700}img{width:min(100%,520px);border-radius:18px;box-shadow:0 18px 44px rgba(12,35,63,.15)}</style>'
        . '</head><body><main><img src="' . $e($image) . '" alt="' . $e($title) . '"><h1>' . $e($title) . '</h1><p>' . $e($description) . '</p>'
        . '<a href="' . $e($target) . '">Abrir página</a></main>'
        . '<script>setTimeout(function(){window.location.replace(' . json_encode($target) . ')},400)</script>'
        . '</body></html>';
    exit;
}

function digital_share_routes(string $path, string $method): void {
    if ($method !== 'GET') return;
    if (preg_match('#^/api/digital-pages/([a-z0-9-]+)/card\.png$#', $path, $match)) digital_share_card($match[1]);
    if (preg_match('#^/share/([a-z0-9-]+)/?$#', $path, $match)) digital_share_page($match[1]);
}
