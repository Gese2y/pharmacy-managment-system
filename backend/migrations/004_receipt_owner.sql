-- Run after checking that sales_ibfk_3 is the original sales.staff FK from 001.
ALTER TABLE sales ADD COLUMN staff_id INT NULL;
UPDATE sales s JOIN staff a ON s.staff=a.name SET s.staff_id=a.id;
ALTER TABLE sales DROP FOREIGN KEY sales_ibfk_3,
 MODIFY staff_id INT NOT NULL,
 ADD CONSTRAINT sales_owner FOREIGN KEY(staff_id) REFERENCES staff(id),
 ADD INDEX staff_day(staff_id,branch,created_at);
-- Keep the receipt's original staff label as a historical snapshot.
