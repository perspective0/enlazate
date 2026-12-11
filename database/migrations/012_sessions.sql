USE enlazate;

-- Guarda las sesiones del panel en la base para sobrevivir reinicios del contenedor.
CREATE TABLE IF NOT EXISTS php_sessions (
  id VARCHAR(128) NOT NULL PRIMARY KEY,
  data MEDIUMTEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_php_sessions_expires (expires_at)
);
