-- Analítica propia de páginas digitales: vistas y clics por objetivo.
CREATE TABLE IF NOT EXISTS digital_page_views (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id BIGINT UNSIGNED NOT NULL,
  viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  device_type VARCHAR(20) NULL,
  referrer VARCHAR(255) NULL,
  ip_hash CHAR(64) NULL,
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE,
  INDEX idx_dpv_page_date (page_id, viewed_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS digital_page_clicks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  page_id BIGINT UNSIGNED NOT NULL,
  target_type VARCHAR(20) NOT NULL DEFAULT 'link',
  target_label VARCHAR(190) NOT NULL,
  target_url VARCHAR(500) NULL,
  clicked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  device_type VARCHAR(20) NULL,
  ip_hash CHAR(64) NULL,
  FOREIGN KEY (page_id) REFERENCES digital_pages(id) ON DELETE CASCADE,
  INDEX idx_dpc_page_date (page_id, clicked_at),
  INDEX idx_dpc_page_label (page_id, target_label)
) ENGINE=InnoDB;
