USE enlazate;

-- Cada acceso del equipo queda fijo a un restaurante (página de menú).
-- Los accesos del desarrollador no necesitan restaurante.
ALTER TABLE admins
  ADD COLUMN page_id BIGINT UNSIGNED NULL AFTER role,
  ADD INDEX idx_admins_page (page_id),
  ADD CONSTRAINT fk_admins_page FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE SET NULL;
