-- 005_linktree_pages.sql
-- Añade el modelo de página de enlaces (tipo Linktree) al catálogo de páginas digitales.
ALTER TABLE digital_pages MODIFY page_type ENUM('menu','wifi','contact','reviews','maps','whatsapp','linktree') NOT NULL;
