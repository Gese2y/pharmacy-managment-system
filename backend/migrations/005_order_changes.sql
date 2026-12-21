-- Supplier quantity proposals, partial deliveries and per-order messages.
ALTER TABLE order_lines
 ADD COLUMN proposed INT NULL CHECK(proposed IS NULL OR proposed>=0),
 ADD COLUMN received INT NOT NULL DEFAULT 0 CHECK(received>=0);
UPDATE order_lines l JOIN orders o ON o.code=l.po SET l.received=l.qty WHERE o.status='Received';
CREATE TABLE order_notes(
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 po VARCHAR(64) NOT NULL,author VARCHAR(70) NOT NULL,body VARCHAR(500) NOT NULL,
 FOREIGN KEY(po) REFERENCES orders(code),
 INDEX po_time(po,created_at)
) ENGINE=InnoDB;
