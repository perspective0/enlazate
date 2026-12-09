USE enlazate;

-- El cliente puede pedir el cierre de la mesa; solo el personal lo confirma.
ALTER TABLE table_requests MODIFY COLUMN type ENUM('assistance','bill','close') NOT NULL;
