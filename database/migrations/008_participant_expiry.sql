USE enlazate;

-- Acelera la detección de participaciones vencidas que se marca al consultarlas.
ALTER TABLE table_participants ADD INDEX idx_participants_expiry (status, expires_at);
