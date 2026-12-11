USE enlazate;

-- Cada acceso del equipo queda fijo a un restaurante (página de menú).
-- Los accesos del desarrollador no necesitan restaurante.
-- Tres sentencias: TiDB no ve en el mismo ALTER ni el índice ni la clave
-- foránea sobre la columna que se acaba de añadir.
ALTER TABLE admins
  ADD COLUMN page_id BIGINT UNSIGNED NULL AFTER role;

ALTER TABLE admins
  ADD INDEX idx_admins_page (page_id);

ALTER TABLE admins
  ADD CONSTRAINT fk_admins_page FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE SET NULL;
