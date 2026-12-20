<?php
declare(strict_types=1);

// Datos por página del menú bilingüe y alérgenos. Se guardan dentro del JSON
// `content` de la página para no necesitar cambios de esquema en la base.
function menu_meta_allergens(): array {
    return ['gluten','crustaceans','eggs','fish','peanuts','soy','milk','nuts','celery','mustard','sesame','sulphites','lupins','molluscs'];
}

function menu_meta_tags(): array {
    return ['recommended', 'spicy', 'vegetarian', 'new'];
}

function menu_meta_clean_category(array $meta): array {
    $name = trim((string)($meta['name_en'] ?? ''));
    if (mb_strlen($name) > 120) $name = mb_substr($name, 0, 120);
    return ['name_en' => $name];
}

function menu_meta_clean_item(array $meta): array {
    $name = trim((string)($meta['name_en'] ?? ''));
    $description = trim((string)($meta['description_en'] ?? ''));
    if (mb_strlen($name) > 190) $name = mb_substr($name, 0, 190);
    if (mb_strlen($description) > 1000) $description = mb_substr($description, 0, 1000);
    $allergens = [];
    $raw = is_array($meta['allergens'] ?? null) ? $meta['allergens'] : [];
    foreach (menu_meta_allergens() as $code) {
        if (in_array($code, $raw, true)) $allergens[] = $code;
    }
    $tags = [];
    $rawTags = is_array($meta['tags'] ?? null) ? $meta['tags'] : [];
    foreach (menu_meta_tags() as $code) {
        if (in_array($code, $rawTags, true)) $tags[] = $code;
    }
    $featured = in_array($meta['featured'] ?? false, [true, 1, '1'], true);
    return ['name_en' => $name, 'description_en' => $description, 'allergens' => $allergens, 'tags' => $tags, 'featured' => $featured];
}

function menu_meta_read(int $pageId): array {
    $query = db()->prepare('SELECT content FROM digital_pages WHERE id=?');
    $query->execute([$pageId]);
    $raw = $query->fetchColumn();
    $content = $raw ? json_decode((string)$raw, true) : [];
    return is_array($content) ? $content : [];
}

function menu_meta_get(int $pageId, string $section, int $id): array {
    $content = menu_meta_read($pageId);
    $meta = $content['menu_i18n'][$section][(string)$id] ?? [];
    return is_array($meta) ? $meta : [];
}

function menu_meta_update(int $pageId, string $section, int $id, array $meta): void {
    $content = menu_meta_read($pageId);
    if (!isset($content['menu_i18n']) || !is_array($content['menu_i18n'])) $content['menu_i18n'] = [];
    if (!isset($content['menu_i18n'][$section]) || !is_array($content['menu_i18n'][$section])) $content['menu_i18n'][$section] = [];
    $content['menu_i18n'][$section][(string)$id] = $meta;
    db()->prepare('UPDATE digital_pages SET content=? WHERE id=?')->execute([json_encode($content, JSON_UNESCAPED_UNICODE), $pageId]);
}

function menu_meta_delete(int $pageId, string $section, int $id): void {
    $content = menu_meta_read($pageId);
    if (!isset($content['menu_i18n'][$section]) || !is_array($content['menu_i18n'][$section])) return;
    unset($content['menu_i18n'][$section][(string)$id]);
    db()->prepare('UPDATE digital_pages SET content=? WHERE id=?')->execute([json_encode($content, JSON_UNESCAPED_UNICODE), $pageId]);
}

// Añade a las filas devueltas al panel los campos en inglés y los alérgenos.
function menu_meta_apply(array $page): array {
    $i18n = is_array($page['content']['menu_i18n'] ?? null) ? $page['content']['menu_i18n'] : [];
    if (isset($page['categories']) && is_array($page['categories'])) {
        foreach ($page['categories'] as &$category) {
            $meta = is_array($i18n['categories'][(string)$category['id']] ?? null) ? $i18n['categories'][(string)$category['id']] : [];
            $category['name_en'] = (string)($meta['name_en'] ?? '');
            if (isset($category['items']) && is_array($category['items'])) {
                foreach ($category['items'] as &$item) {
                    $itemMeta = is_array($i18n['items'][(string)$item['id']] ?? null) ? $i18n['items'][(string)$item['id']] : [];
                    $item['name_en'] = (string)($itemMeta['name_en'] ?? '');
                    $item['description_en'] = (string)($itemMeta['description_en'] ?? '');
                    $item['allergens'] = is_array($itemMeta['allergens'] ?? null) ? array_values(array_intersect(menu_meta_allergens(), $itemMeta['allergens'])) : [];
                    $item['tags'] = is_array($itemMeta['tags'] ?? null) ? array_values(array_intersect(menu_meta_tags(), $itemMeta['tags'])) : [];
                    $item['featured'] = in_array($itemMeta['featured'] ?? false, [true, 1, '1'], true);
                }
                unset($item);
            }
        }
        unset($category);
    }
    if (isset($page['items']) && is_array($page['items'])) {
        foreach ($page['items'] as &$item) {
            $itemMeta = is_array($i18n['items'][(string)$item['id']] ?? null) ? $i18n['items'][(string)$item['id']] : [];
            $item['name_en'] = (string)($itemMeta['name_en'] ?? '');
            $item['description_en'] = (string)($itemMeta['description_en'] ?? '');
            $item['allergens'] = is_array($itemMeta['allergens'] ?? null) ? array_values(array_intersect(menu_meta_allergens(), $itemMeta['allergens'])) : [];
            $item['tags'] = is_array($itemMeta['tags'] ?? null) ? array_values(array_intersect(menu_meta_tags(), $itemMeta['tags'])) : [];
            $item['featured'] = in_array($itemMeta['featured'] ?? false, [true, 1, '1'], true);
        }
        unset($item);
    }
    return $page;
}
