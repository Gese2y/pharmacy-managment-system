-- Who wrote each order message, and how far each staff member has read per order.
ALTER TABLE order_notes ADD COLUMN staff INT NULL, ADD CONSTRAINT note_author FOREIGN KEY(staff) REFERENCES staff(id);
UPDATE order_notes n JOIN staff s ON s.name=n.author SET n.staff=s.id;
CREATE TABLE note_reads(
 staff INT NOT NULL,po VARCHAR(64) NOT NULL,last_id BIGINT NOT NULL,
 PRIMARY KEY(staff,po),
 FOREIGN KEY(staff) REFERENCES staff(id),
 FOREIGN KEY(po) REFERENCES orders(code)
) ENGINE=InnoDB;
