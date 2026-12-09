USE enlazate;

-- Mesas del restaurante. El public_id es permanente: cambiar el nombre o la
-- posición de la mesa no invalida su código QR.
CREATE TABLE IF NOT EXISTS restaurant_tables (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id BIGINT UNSIGNED NOT NULL,
  public_id CHAR(10) NOT NULL,
  label VARCHAR(80) NOT NULL,
  zone VARCHAR(80) NULL,
  seats TINYINT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_table_public (public_id),
  UNIQUE KEY uniq_table_label (page_id, label),
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Una sola sesión abierta por mesa: la columna generada vale NULL cuando la
-- sesión está cerrada y el índice único lo impone en la base de datos.
CREATE TABLE IF NOT EXISTS table_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id BIGINT UNSIGNED NOT NULL,
  table_id BIGINT UNSIGNED NOT NULL,
  public_id CHAR(12) NOT NULL,
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  closed_by BIGINT UNSIGNED NULL,
  close_reason VARCHAR(255) NULL,
  open_table_id BIGINT UNSIGNED GENERATED ALWAYS AS (IF(status = 'open', table_id, NULL)) STORED,
  UNIQUE KEY uniq_session_public (public_id),
  UNIQUE KEY uniq_open_session (open_table_id),
  INDEX idx_sessions_page (page_id, started_at),
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES restaurant_tables(id) ON DELETE CASCADE,
  FOREIGN KEY (closed_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_participants (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  page_id BIGINT UNSIGNED NOT NULL,
  public_id CHAR(16) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  recovery_hash CHAR(64) NOT NULL,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_activity_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  status ENUM('active','expired') NOT NULL DEFAULT 'active',
  UNIQUE KEY uniq_participant_public (public_id),
  UNIQUE KEY uniq_participant_token (token_hash),
  INDEX idx_participants_session (session_id, status),
  FOREIGN KEY (session_id) REFERENCES table_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Carrito activo: uno individual por participante y uno compartido por sesión.
CREATE TABLE IF NOT EXISTS table_carts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  page_id BIGINT UNSIGNED NOT NULL,
  mode ENUM('individual','shared') NOT NULL,
  participant_id BIGINT UNSIGNED NULL,
  status ENUM('open','submitted','cancelled') NOT NULL DEFAULT 'open',
  open_key VARCHAR(60) GENERATED ALWAYS AS (IF(status = 'open', CONCAT(mode, '-', IFNULL(participant_id, 0)), NULL)) STORED,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_open_cart (session_id, open_key),
  FOREIGN KEY (session_id) REFERENCES table_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE,
  FOREIGN KEY (participant_id) REFERENCES table_participants(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_cart_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cart_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  notes VARCHAR(255) NULL,
  added_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cart_items_cart (cart_id),
  FOREIGN KEY (cart_id) REFERENCES table_carts(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES digital_page_items(id) ON DELETE SET NULL,
  FOREIGN KEY (added_by) REFERENCES table_participants(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- El índice único sobre cart_id impide dos pedidos del mismo carrito, aunque
-- dos participantes confirmen al mismo tiempo.
CREATE TABLE IF NOT EXISTS table_orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(24) NOT NULL,
  page_id BIGINT UNSIGNED NOT NULL,
  table_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  cart_id BIGINT UNSIGNED NULL,
  participant_id BIGINT UNSIGNED NULL,
  mode ENUM('individual','shared') NOT NULL,
  status ENUM('pending','accepted','preparing','ready','delivered','cancelled') NOT NULL DEFAULT 'pending',
  subtotal_dop DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_dop DECIMAL(12,2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  confirmed_by_participant_id BIGINT UNSIGNED NULL,
  confirmed_at DATETIME NULL,
  cancel_reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_table_order_number (order_number),
  UNIQUE KEY uniq_cart_order (cart_id),
  INDEX idx_table_orders_session (session_id, status),
  INDEX idx_table_orders_table (table_id, created_at),
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES restaurant_tables(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES table_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (cart_id) REFERENCES table_carts(id) ON DELETE SET NULL,
  FOREIGN KEY (participant_id) REFERENCES table_participants(id) ON DELETE SET NULL,
  FOREIGN KEY (confirmed_by_participant_id) REFERENCES table_participants(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_order_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NULL,
  name VARCHAR(190) NOT NULL,
  unit_price_dop DECIMAL(12,2) NOT NULL DEFAULT 0,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  notes VARCHAR(255) NULL,
  line_total_dop DECIMAL(12,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (order_id) REFERENCES table_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES digital_page_items(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_order_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(40) NOT NULL,
  admin_id BIGINT UNSIGNED NULL,
  participant_id BIGINT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES table_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL,
  FOREIGN KEY (participant_id) REFERENCES table_participants(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  participant_id BIGINT UNSIGNED NULL,
  type ENUM('assistance','bill') NOT NULL,
  scope ENUM('individual','shared') NULL,
  note VARCHAR(255) NULL,
  status ENUM('open','attended','cancelled') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attended_by BIGINT UNSIGNED NULL,
  attended_at DATETIME NULL,
  INDEX idx_requests_session (session_id, status),
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES table_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (participant_id) REFERENCES table_participants(id) ON DELETE SET NULL,
  FOREIGN KEY (attended_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS table_session_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  participant_id BIGINT UNSIGNED NULL,
  admin_id BIGINT UNSIGNED NULL,
  type VARCHAR(60) NOT NULL,
  detail JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_session_events (session_id, created_at),
  FOREIGN KEY (session_id) REFERENCES table_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (participant_id) REFERENCES table_participants(id) ON DELETE SET NULL,
  FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;
