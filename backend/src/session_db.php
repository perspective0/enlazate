<?php
declare(strict_types=1);

// Guarda las sesiones en la base para que un reinicio del contenedor no cierre
// la sesión del equipo. Se activa con SESSION_DRIVER=db.
final class DbSessionHandler implements SessionHandlerInterface
{
    private ?PDO $pdo = null;

    private function db(): ?PDO
    {
        if ($this->pdo === null) {
            try {
                $this->pdo = db();
            } catch (Throwable $e) {
                return null;
            }
        }
        return $this->pdo;
    }

    public function open(string $path, string $name): bool
    {
        return true;
    }

    public function close(): bool
    {
        return true;
    }

    public function read(string $id): string|false
    {
        $pdo = $this->db();
        if ($pdo === null) return '';
        try {
            $q = $pdo->prepare('SELECT data FROM php_sessions WHERE id=? AND expires_at>NOW() LIMIT 1');
            $q->execute([$id]);
            $value = $q->fetchColumn();
            return $value === false ? '' : (string)$value;
        } catch (Throwable $e) {
            return '';
        }
    }

    public function write(string $id, string $data): bool
    {
        $pdo = $this->db();
        if ($pdo === null) return false;
        $ttl = max(600, (int)(getenv('SESSION_TTL') ?: 86400));
        try {
            $q = $pdo->prepare(
                'INSERT INTO php_sessions (id, data, expires_at) VALUES (?,?,?) ' .
                'ON DUPLICATE KEY UPDATE data=VALUES(data), expires_at=VALUES(expires_at)'
            );
            return $q->execute([$id, $data, date('Y-m-d H:i:s', time() + $ttl)]);
        } catch (Throwable $e) {
            return false;
        }
    }

    public function destroy(string $id): bool
    {
        $pdo = $this->db();
        if ($pdo === null) return false;
        try {
            $q = $pdo->prepare('DELETE FROM php_sessions WHERE id=?');
            return $q->execute([$id]);
        } catch (Throwable $e) {
            return false;
        }
    }

    public function gc(int $max_lifetime): int|false
    {
        $pdo = $this->db();
        if ($pdo === null) return false;
        try {
            $q = $pdo->prepare('DELETE FROM php_sessions WHERE expires_at<NOW()');
            $q->execute();
            return $q->rowCount();
        } catch (Throwable $e) {
            return false;
        }
    }
}

session_set_save_handler(new DbSessionHandler(), true);
