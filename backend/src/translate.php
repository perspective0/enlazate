<?php
declare(strict_types=1);

// Traducción automática de textos escritos a mano (platos, secciones y enlaces).
// Usa la API pública de MyMemory y guarda cada resultado en caché en disco para
// no repetir llamadas. Si la API falla, devuelve el texto original.

function translate_cache_dir(): string {
    $dir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'translate';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    return $dir;
}

function translate_normalize(string $text): string {
    $text = trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
    return mb_substr($text, 0, 400);
}

function translate_supported(string $lang): bool {
    return in_array($lang, ['es', 'en'], true);
}

function translate_cache_file(string $text, string $from, string $to): string {
    return translate_cache_dir() . DIRECTORY_SEPARATOR . hash('sha256', $from . '|' . $to . '|' . $text) . '.json';
}

function translate_cache_get(string $text, string $from, string $to): ?string {
    $file = translate_cache_file($text, $from, $to);
    if (!is_file($file)) return null;
    $cached = json_decode((string)@file_get_contents($file), true);
    if (is_array($cached) && isset($cached['translation']) && is_string($cached['translation'])) {
        return $cached['translation'];
    }
    return null;
}

function translate_cache_put(string $text, string $from, string $to, string $translation): void {
    $file = translate_cache_file($text, $from, $to);
    @file_put_contents($file, json_encode(['translation' => $translation], JSON_UNESCAPED_UNICODE), LOCK_EX);
}

// Consulta MyMemory para varios textos en paralelo. Devuelve solo los que se
// pudieron traducir.
function translate_fetch(array $texts, string $from, string $to): array {
    $result = [];
    if (!$texts) return $result;
    $pair = $from . '|' . $to;
    if (!function_exists('curl_multi_init')) {
        foreach ($texts as $text) {
            $url = 'https://api.mymemory.translated.net/get?q=' . rawurlencode($text) . '&langpair=' . rawurlencode($pair);
            $context = stream_context_create(['http' => ['timeout' => 6, 'ignore_errors' => true]]);
            $raw = @file_get_contents($url, false, $context);
            $value = translate_parse_response($raw, $text);
            if ($value !== null) $result[$text] = $value;
        }
        return $result;
    }
    $multi = curl_multi_init();
    $handles = [];
    foreach ($texts as $text) {
        $url = 'https://api.mymemory.translated.net/get?q=' . rawurlencode($text) . '&langpair=' . rawurlencode($pair);
        $handle = curl_init($url);
        curl_setopt_array($handle, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_USERAGENT => 'ENLAZATE/1.0',
        ]);
        curl_multi_add_handle($multi, $handle);
        $handles[] = [$handle, $text];
    }
    do {
        $status = curl_multi_exec($multi, $active);
        if ($active) curl_multi_select($multi, 0.5);
    } while ($active && $status === CURLM_OK);
    foreach ($handles as [$handle, $text]) {
        $raw = curl_multi_getcontent($handle);
        $value = translate_parse_response(is_string($raw) ? $raw : '', $text);
        if ($value !== null) $result[$text] = $value;
        curl_multi_remove_handle($multi, $handle);
        curl_close($handle);
    }
    curl_multi_close($multi);
    return $result;
}

function translate_parse_response(string $raw, string $source): ?string {
    if ($raw === '') return null;
    $data = json_decode($raw, true);
    if (!is_array($data)) return null;
    $status = (int)($data['responseStatus'] ?? 0);
    if ($status !== 200 || !empty($data['quotaFinished'])) return null;
    $value = $data['responseData']['translatedText'] ?? null;
    if (!is_string($value)) return null;
    $value = trim(html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    $value = trim(preg_replace('/^[\(\)\*\-–—•·\s]+/u', '', $value) ?? $value);
    if (mb_strtoupper($value) === $value && mb_strtolower($value) !== $value) {
        $value = mb_strtolower($value);
        $value = mb_strtoupper(mb_substr($value, 0, 1)) . mb_substr($value, 1);
    }
    if ($value === '' || strcasecmp($value, $source) === 0) return null;
    if (stripos($value, 'MYMEMORY WARNING') !== false) return null;
    return $value;
}

function translate_texts(array $rawTexts, string $from, string $to): array {
    $out = [];
    $texts = [];
    foreach ($rawTexts as $raw) {
        if (!is_string($raw)) continue;
        $text = translate_normalize($raw);
        if ($text === '' || in_array($text, $texts, true)) continue;
        $texts[] = $text;
        if (count($texts) >= 80) break;
    }
    $missing = [];
    foreach ($texts as $text) {
        if ($from === $to || preg_match('/^[\d\s.,:;\/%+-]+$/u', $text)) {
            $out[$text] = $text;
            continue;
        }
        $cached = translate_cache_get($text, $from, $to);
        if ($cached !== null) $out[$text] = $cached;
        else $missing[] = $text;
    }
    if ($missing) {
        $fetched = translate_fetch($missing, $from, $to);
        foreach ($missing as $text) {
            if (isset($fetched[$text])) {
                $out[$text] = $fetched[$text];
                translate_cache_put($text, $from, $to, $fetched[$text]);
            } else {
                $out[$text] = $text;
            }
        }
    }
    return $out;
}

function translate_routes(string $path, string $method): void {
    if ($path !== '/api/translate') return;
    if ($method !== 'POST') json_response(['message' => 'Método no permitido'], 405);
    rate_limit('translate:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 120, 300);
    $data = body();
    $from = translate_supported((string)($data['from'] ?? 'es')) ? (string)$data['from'] : 'es';
    $to = translate_supported((string)($data['to'] ?? 'en')) ? (string)$data['to'] : 'en';
    $texts = is_array($data['texts'] ?? null) ? $data['texts'] : [];
    json_response(['translations' => translate_texts($texts, $from, $to)]);
}
