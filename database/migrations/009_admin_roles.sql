USE enlazate;

-- Roles de acceso: el propietario administra todo; el equipo solo atiende pedidos.
ALTER TABLE admins ADD COLUMN role ENUM('owner','staff') NOT NULL DEFAULT 'owner' AFTER name;
