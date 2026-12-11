<?php
declare(strict_types=1);

// Equipo del panel. El panel /admin es solo del desarrollador (rol owner).
// Cada acceso del equipo (staff) queda fijo a un restaurante y solo atiende
// sus pedidos en /staff.

function team_valid_name(mixed $value): string {
    $name = trim((string)$value);
    if ($name === '') json_response(['message' => 'El nombre es obligatorio'], 422);
    if (mb_strlen($name) > 120) json_response(['message' => 'El nombre no puede superar 120 caracteres'], 422);
    return $name;
}

function team_valid_email(mixed $value): string {
    $email = filter_var(trim((string)$value), FILTER_VALIDATE_EMAIL);
    if (!$email) json_response(['message' => 'El correo no es válido'], 422);
    return $email;
}

function team_valid_password(mixed $value): string {
    $password = (string)$value;
    if (strlen($password) < 8) json_response(['message' => 'La contraseña debe tener al menos 8 caracteres'], 422);
    if (strlen($password) > 200) json_response(['message' => 'La contraseña es demasiado larga'], 422);
    return $password;
}

function team_valid_page(PDO $pdo, mixed $value): int {
    $pageId = (int)$value;
    if ($pageId < 1) json_response(['message' => 'Selecciona el restaurante del acceso'], 422);
    $query = $pdo->prepare("SELECT id FROM digital_pages WHERE id = ? AND page_type = 'menu' LIMIT 1");
    $query->execute([$pageId]);
    if (!$query->fetchColumn()) json_response(['message' => 'El restaurante no es válido'], 422);
    return $pageId;
}

function team_payload(array $row): array {
    return [
        'id' => (int)$row['id'],
        'name' => $row['name'],
        'email' => $row['email'],
        'role' => $row['role'],
        'page_id' => $row['page_id'] !== null ? (int)$row['page_id'] : null,
        'page_title' => $row['page_title'] ?? null,
        'is_active' => (int)$row['is_active'],
        'last_login_at' => $row['last_login_at'],
        'created_at' => $row['created_at'],
    ];
}

function team_select(): string {
    return 'SELECT a.id, a.name, a.email, a.role, a.page_id, a.is_active, a.last_login_at, a.created_at, p.title page_title FROM admins a LEFT JOIN digital_pages p ON p.id = a.page_id';
}

function team_active_owners(PDO $pdo, ?int $excludeId = null): int {
    $sql = "SELECT COUNT(*) FROM admins WHERE role = 'owner' AND is_active = 1";
    $params = [];
    if ($excludeId !== null) {
        $sql .= ' AND id <> ?';
        $params[] = $excludeId;
    }
    $query = $pdo->prepare($sql);
    $query->execute($params);
    return (int)$query->fetchColumn();
}

function team_routes(string $path, string $method): void {
    if (!preg_match('#^/api/admin/team(?:/(\d+))?$#', $path, $match)) return;

    $admin = require_admin();
    if (in_array($method, ['POST', 'PATCH'], true) && ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '') !== $admin['csrf']) {
        json_response(['message' => 'Token CSRF inválido'], 419);
    }
    $pdo = db();
    $memberId = isset($match[1]) && $match[1] !== '' ? (int)$match[1] : null;

    try {
        if ($memberId === null && $method === 'GET') {
            $query = $pdo->query(team_select() . ' ORDER BY a.role, p.title, a.name');
            json_response(['items' => array_map('team_payload', $query->fetchAll())]);
        }

        if ($memberId === null && $method === 'POST') {
            $data = body();
            $name = team_valid_name($data['name'] ?? '');
            $email = team_valid_email($data['email'] ?? '');
            $password = team_valid_password($data['password'] ?? '');
            // El panel completo queda reservado al desarrollador.
            if ((string)($data['role'] ?? 'staff') !== 'staff') {
                json_response(['message' => 'Los accesos nuevos son solo del equipo'], 422);
            }
            $pageId = team_valid_page($pdo, $data['page_id'] ?? 0);
            $exists = $pdo->prepare('SELECT 1 FROM admins WHERE email = ?');
            $exists->execute([$email]);
            if ($exists->fetchColumn()) json_response(['message' => 'Ya existe un acceso con ese correo'], 422);
            $insert = $pdo->prepare('INSERT INTO admins (email, password_hash, name, role, page_id, is_active) VALUES (?,?,?,?,?,1)');
            $insert->execute([$email, password_hash($password, PASSWORD_DEFAULT), $name, 'staff', $pageId]);
            $id = (int)$pdo->lastInsertId();
            audit($admin['id'], 'created', 'admin', $id, ['role' => 'staff', 'email' => $email, 'page_id' => $pageId]);
            $query = $pdo->prepare(team_select() . ' WHERE a.id = ?');
            $query->execute([$id]);
            json_response(['item' => team_payload($query->fetch())], 201);
        }

        if ($memberId !== null && $method === 'PATCH') {
            $query = $pdo->prepare('SELECT * FROM admins WHERE id = ?');
            $query->execute([$memberId]);
            $member = $query->fetch();
            if (!$member) json_response(['message' => 'Acceso no encontrado'], 404);
            $data = body();
            if (array_key_exists('role', $data) && (string)$data['role'] !== $member['role']) {
                json_response(['message' => 'El rol del acceso no se puede cambiar'], 422);
            }
            $fields = [];
            $params = [];
            if (array_key_exists('name', $data)) {
                $fields[] = 'name = ?';
                $params[] = team_valid_name($data['name']);
            }
            if (array_key_exists('page_id', $data)) {
                if ($member['role'] !== 'staff') {
                    json_response(['message' => 'El acceso del desarrollador no necesita restaurante'], 422);
                }
                $fields[] = 'page_id = ?';
                $params[] = team_valid_page($pdo, $data['page_id']);
            }
            if (array_key_exists('is_active', $data)) {
                $active = in_array($data['is_active'], [1, '1', true], true) ? 1 : 0;
                if ($memberId === (int)$admin['id'] && $active === 0) {
                    json_response(['message' => 'No puedes desactivar tu propio acceso'], 422);
                }
                if ($member['role'] === 'owner' && $active === 0 && team_active_owners($pdo, $memberId) === 0) {
                    json_response(['message' => 'Debe quedar al menos un propietario activo'], 422);
                }
                $fields[] = 'is_active = ?';
                $params[] = $active;
            }
            if (array_key_exists('password', $data) && (string)$data['password'] !== '') {
                $fields[] = 'password_hash = ?';
                $params[] = password_hash(team_valid_password($data['password']), PASSWORD_DEFAULT);
            }
            if (!$fields) json_response(['message' => 'No hay cambios para guardar'], 422);
            $params[] = $memberId;
            $pdo->prepare('UPDATE admins SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
            audit($admin['id'], 'updated', 'admin', $memberId, array_keys($data));
            $fresh = $pdo->prepare(team_select() . ' WHERE a.id = ?');
            $fresh->execute([$memberId]);
            json_response(['item' => team_payload($fresh->fetch())]);
        }
    } catch (Throwable $error) {
        json_response(['message' => 'No se pudo completar la operación del equipo'], 500);
    }

    json_response(['message' => 'Método no permitido'], 405);
}
