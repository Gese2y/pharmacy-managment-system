-- Apply once with privileged migration account during a maintenance window.
CREATE TABLE credentials (
 staff INT PRIMARY KEY, password_hash VARBINARY(100) NOT NULL,
 created_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6), updated_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
 FOREIGN KEY(staff) REFERENCES staff(id)
) ENGINE=InnoDB;
CREATE TABLE sessions (
 digest BINARY(32) PRIMARY KEY, family CHAR(32) NOT NULL, staff INT NOT NULL,
 expires DATETIME NOT NULL, consumed BOOLEAN NOT NULL DEFAULT 0, revoked BOOLEAN NOT NULL DEFAULT 0,
 created_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6), updated_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
 INDEX(family), INDEX(staff), INDEX(expires)
) ENGINE=InnoDB;
-- No FK to mutable identities. Historic events must survive account changes.
CREATE TABLE security_events (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, staff INT NULL, branch INT NULL,
 correlation CHAR(32) NOT NULL, action VARCHAR(80) NOT NULL, resource VARCHAR(100) NOT NULL, result VARCHAR(16) NOT NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX(created_at),INDEX(staff,created_at),INDEX(correlation)
) ENGINE=InnoDB;
CREATE TABLE payment_refs (
 method VARCHAR(32) NOT NULL, reference VARCHAR(64) NOT NULL, PRIMARY KEY(method,reference),
 created_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;
INSERT INTO payment_refs(method,reference)
 SELECT method,TRIM(reference) FROM tenders WHERE TRIM(reference)<>'' UNION
 SELECT method,TRIM(reference) FROM collections WHERE TRIM(reference)<>'';
CREATE TABLE customer_branches (
 customer VARCHAR(100) NOT NULL, branch INT NOT NULL, PRIMARY KEY(customer,branch),
 FOREIGN KEY(customer) REFERENCES customers(name),FOREIGN KEY(branch) REFERENCES branches(id),
 created_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;
INSERT INTO customer_branches(customer,branch)
 SELECT customer,branch FROM sales WHERE customer IS NOT NULL UNION SELECT customer,branch FROM prescriptions UNION SELECT customer,branch FROM collections;

