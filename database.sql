-- ============================================================================
-- Athenaeum / AJCE Library Management System - MySQL Database Schema & Seed
-- Database: library_management
-- ============================================================================

CREATE DATABASE IF NOT EXISTS library_management
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE library_management;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS fine_payments;
DROP TABLE IF EXISTS fines;
DROP TABLE IF EXISTS book_returns;
DROP TABLE IF EXISTS book_issues;
DROP TABLE IF EXISTS books;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS members;
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS admins;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Admins
CREATE TABLE admins (
  admin_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_title VARCHAR(120) NOT NULL DEFAULT 'Chief Librarian & Administrator',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_admins_email (email)
) ENGINE=InnoDB;

-- 2. Categories
CREATE TABLE categories (
  category_id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT NULL,
  accent_color VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  created_at DATE NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_categories_name (name)
) ENGINE=InnoDB;

-- 3. Books
CREATE TABLE books (
  book_id VARCHAR(20) PRIMARY KEY,
  isbn VARCHAR(32) NOT NULL,
  title VARCHAR(255) NOT NULL,
  author VARCHAR(180) NOT NULL,
  category_id VARCHAR(20) NOT NULL,
  publisher VARCHAR(160) NOT NULL,
  publication_year SMALLINT UNSIGNED NOT NULL,
  language VARCHAR(60) NOT NULL DEFAULT 'English',
  total_copies INT UNSIGNED NOT NULL DEFAULT 1,
  available_copies INT UNSIGNED NOT NULL DEFAULT 1,
  description TEXT NULL,
  cover_image VARCHAR(500) NOT NULL DEFAULT 'assets/images/cover-cs.svg',
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATE NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_books_isbn (isbn),
  KEY idx_books_title (title),
  KEY idx_books_author (author),
  KEY idx_books_category (category_id),
  CONSTRAINT fk_books_category
    FOREIGN KEY (category_id) REFERENCES categories(category_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_books_copies
    CHECK (available_copies <= total_copies)
) ENGINE=InnoDB;

-- 4. Members
CREATE TABLE members (
  member_id VARCHAR(24) PRIMARY KEY,
  full_name VARCHAR(140) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  address VARCHAR(255) NOT NULL,
  registration_date DATE NOT NULL,
  membership_status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_members_email (email),
  KEY idx_members_name (full_name),
  KEY idx_members_status (membership_status)
) ENGINE=InnoDB;

-- 5. Book Issues
CREATE TABLE book_issues (
  issue_id VARCHAR(24) PRIMARY KEY,
  member_id VARCHAR(24) NOT NULL,
  book_id VARCHAR(20) NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  issue_status ENUM('Issued', 'Returned') NOT NULL DEFAULT 'Issued',
  remarks VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_issues_member (member_id),
  KEY idx_issues_book (book_id),
  KEY idx_issues_status_due (issue_status, due_date),
  KEY idx_issues_date (issue_date),
  CONSTRAINT fk_issues_member
    FOREIGN KEY (member_id) REFERENCES members(member_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_issues_book
    FOREIGN KEY (book_id) REFERENCES books(book_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 6. Book Returns
CREATE TABLE book_returns (
  return_id VARCHAR(24) PRIMARY KEY,
  issue_id VARCHAR(24) NOT NULL,
  return_date DATE NOT NULL,
  overdue_days INT UNSIGNED NOT NULL DEFAULT 0,
  fine_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_returns_issue (issue_id),
  KEY idx_returns_date (return_date),
  CONSTRAINT fk_returns_issue
    FOREIGN KEY (issue_id) REFERENCES book_issues(issue_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 7. Fines
CREATE TABLE fines (
  fine_id VARCHAR(24) PRIMARY KEY,
  member_id VARCHAR(24) NOT NULL,
  issue_id VARCHAR(24) NOT NULL,
  overdue_days INT UNSIGNED NOT NULL DEFAULT 0,
  fine_amount DECIMAL(10, 2) NOT NULL,
  payment_status ENUM('Unpaid', 'Paid') NOT NULL DEFAULT 'Unpaid',
  notes VARCHAR(255) NULL,
  created_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fines_issue (issue_id),
  KEY idx_fines_member (member_id),
  KEY idx_fines_status (payment_status),
  CONSTRAINT fk_fines_member
    FOREIGN KEY (member_id) REFERENCES members(member_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_fines_issue
    FOREIGN KEY (issue_id) REFERENCES book_issues(issue_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 8. Fine Payments
CREATE TABLE fine_payments (
  payment_id VARCHAR(24) PRIMARY KEY,
  fine_id VARCHAR(24) NOT NULL,
  member_id VARCHAR(24) NOT NULL,
  paid_amount DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('Cash', 'UPI', 'Card') NOT NULL DEFAULT 'Cash',
  payment_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_fine (fine_id),
  KEY idx_payments_member (member_id),
  KEY idx_payments_date (payment_date),
  CONSTRAINT fk_payments_fine
    FOREIGN KEY (fine_id) REFERENCES fines(fine_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_payments_member
    FOREIGN KEY (member_id) REFERENCES members(member_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 9. Activity Logs
CREATE TABLE activity_logs (
  log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  activity_type ENUM('issue', 'return', 'book', 'member', 'fine', 'category', 'settings', 'auth') NOT NULL,
  title VARCHAR(120) NOT NULL,
  detail VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activity_created (created_at)
) ENGINE=InnoDB;

-- 10. Application Settings (single configuration row id = 1)
CREATE TABLE settings (
  setting_id TINYINT UNSIGNED PRIMARY KEY,
  library_name VARCHAR(140) NOT NULL DEFAULT 'Athenaeum LMS',
  institution_name VARCHAR(180) NOT NULL DEFAULT 'Amal Jyothi College of Engineering',
  admin_name VARCHAR(120) NOT NULL DEFAULT 'Mahadev G',
  admin_email VARCHAR(160) NOT NULL DEFAULT 'admin@ajce.in',
  admin_role VARCHAR(120) NOT NULL DEFAULT 'Chief Librarian & Administrator',
  max_borrow_limit INT UNSIGNED NOT NULL DEFAULT 4,
  default_borrow_days INT UNSIGNED NOT NULL DEFAULT 14,
  fine_per_day DECIMAL(10, 2) NOT NULL DEFAULT 10.00,
  low_stock_threshold INT UNSIGNED NOT NULL DEFAULT 2,
  notify_overdue TINYINT(1) NOT NULL DEFAULT 1,
  notify_low_stock TINYINT(1) NOT NULL DEFAULT 1,
  theme VARCHAR(20) NOT NULL DEFAULT 'light',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================================
-- SAMPLE DATA SEED
-- Note: Initial administrator account is created securely via `npm run setup:admin`
-- or the first-run setup endpoint using bcrypt password hashing (never hardcoded).
-- ============================================================================

INSERT INTO settings (
  setting_id, library_name, institution_name, admin_name, admin_email, admin_role,
  max_borrow_limit, default_borrow_days, fine_per_day, low_stock_threshold,
  notify_overdue, notify_low_stock, theme
) VALUES (
  1, 'Athenaeum LMS', 'Amal Jyothi College of Engineering', 'Mahadev G',
  'admin@ajce.in', 'Chief Librarian & Administrator', 4, 14, 10.00, 2, 1, 1, 'light'
);

INSERT INTO categories (category_id, name, description, accent_color, created_at) VALUES
  ('CAT-01', 'Computer Science', 'Algorithms, operating systems, computer architecture, and programming foundations.', '#2563eb', DATE_SUB(CURDATE(), INTERVAL 140 DAY)),
  ('CAT-02', 'Cloud & DevOps', 'Distributed cloud platforms, container orchestration, CI/CD, and SRE practices.', '#0284c7', DATE_SUB(CURDATE(), INTERVAL 130 DAY)),
  ('CAT-03', 'Data Science & AI', 'Machine learning, statistical modeling, deep neural networks, and big data.', '#059669', DATE_SUB(CURDATE(), INTERVAL 120 DAY)),
  ('CAT-04', 'Software Engineering', 'Software architecture, clean code, agile design patterns, and quality testing.', '#4f46e5', DATE_SUB(CURDATE(), INTERVAL 110 DAY)),
  ('CAT-05', 'Database Systems', 'Relational database design, SQL optimization, NoSQL, and transaction theory.', '#d97706', DATE_SUB(CURDATE(), INTERVAL 95 DAY)),
  ('CAT-06', 'Management & Literature', 'Technical leadership, research methodology, academic writing, and classics.', '#7c3aed', DATE_SUB(CURDATE(), INTERVAL 80 DAY));

INSERT INTO books (
  book_id, isbn, title, author, category_id, publisher, publication_year,
  language, total_copies, available_copies, description, cover_image, created_at
) VALUES
  ('BK-1001', '978-0-262-04630-5', 'Introduction to Algorithms (CLRS)', 'Thomas H. Cormen', 'CAT-01', 'MIT Press', 2022, 'English', 6, 4, 'Comprehensive textbook covering data structures, graph algorithms, dynamic programming, and NP-completeness.', 'assets/images/cover-cs.svg', DATE_SUB(CURDATE(), INTERVAL 115 DAY)),
  ('BK-1002', '978-0-13-235088-4', 'Clean Code: Agile Software Craftsmanship', 'Robert C. Martin', 'CAT-04', 'Pearson', 2020, 'English', 5, 4, 'Best practices and heuristics for writing readable, maintainable, and testable object-oriented software.', 'assets/images/cover-mgmt.svg', DATE_SUB(CURDATE(), INTERVAL 102 DAY)),
  ('BK-1003', '978-1-491-95035-7', 'Designing Data-Intensive Applications', 'Martin Kleppmann', 'CAT-05', 'O''Reilly Media', 2021, 'English', 4, 2, 'Deep exploration of distributed storage engines, replication, partitioning, and stream processing.', 'assets/images/cover-data.svg', DATE_SUB(CURDATE(), INTERVAL 90 DAY)),
  ('BK-1004', '978-1-492-05681-2', 'Kubernetes: Up and Running', 'Brendan Burns', 'CAT-02', 'O''Reilly Media', 2022, 'English', 4, 3, 'Practical guide to container orchestration, deployment patterns, and scalable cloud-native workloads.', 'assets/images/cover-cloud.svg', DATE_SUB(CURDATE(), INTERVAL 76 DAY)),
  ('BK-1005', '978-1-492-03264-9', 'Hands-On Machine Learning', 'Aurelien Geron', 'CAT-03', 'O''Reilly Media', 2023, 'English', 5, 4, 'Applied machine learning and deep learning workflows using Scikit-Learn, Keras, and TensorFlow.', 'assets/images/cover-data.svg', DATE_SUB(CURDATE(), INTERVAL 64 DAY)),
  ('BK-1006', '978-0-13-468599-1', 'Operating System Concepts', 'Abraham Silberschatz', 'CAT-01', 'Wiley', 2021, 'English', 7, 6, 'Foundational concepts of process scheduling, memory management, file systems, and concurrency.', 'assets/images/cover-cs.svg', DATE_SUB(CURDATE(), INTERVAL 52 DAY)),
  ('BK-1007', '978-0-07-802215-9', 'Database System Concepts', 'Henry F. Korth', 'CAT-05', 'McGraw Hill', 2020, 'English', 6, 5, 'Relational algebra, normalization, indexing, query optimization, and ACID transaction control.', 'assets/images/cover-data.svg', DATE_SUB(CURDATE(), INTERVAL 40 DAY)),
  ('BK-1008', '978-1-492-08126-5', 'Site Reliability Engineering', 'Niall Richard Murphy', 'CAT-02', 'O''Reilly Media', 2021, 'English', 3, 2, 'How production teams design, monitor, and operate resilient large-scale cloud services.', 'assets/images/cover-cloud.svg', DATE_SUB(CURDATE(), INTERVAL 28 DAY)),
  ('BK-1009', '978-0-201-63361-0', 'Design Patterns: Reusable OO Software', 'Erich Gamma', 'CAT-04', 'Addison-Wesley', 2019, 'English', 3, 3, 'Classic catalog of 23 creational, structural, and behavioral software design patterns.', 'assets/images/cover-mgmt.svg', DATE_SUB(CURDATE(), INTERVAL 19 DAY)),
  ('BK-1010', '978-0-262-03561-3', 'Deep Learning', 'Ian Goodfellow', 'CAT-03', 'MIT Press', 2020, 'English', 2, 1, 'Mathematical foundations of neural networks, optimization, convolutional nets, and generative models.', 'assets/images/cover-data.svg', DATE_SUB(CURDATE(), INTERVAL 11 DAY)),
  ('BK-1011', '978-0-13-475759-9', 'Refactoring: Improving Existing Code', 'Martin Fowler', 'CAT-04', 'Addison-Wesley', 2020, 'English', 4, 4, 'Systematic techniques to improve internal software structure without altering observable behavior.', 'assets/images/cover-mgmt.svg', DATE_SUB(CURDATE(), INTERVAL 6 DAY)),
  ('BK-1012', '978-0-14-312774-1', 'The Pragmatic Programmer', 'David Thomas', 'CAT-06', 'Addison-Wesley', 2021, 'English', 4, 4, 'Timeless career and engineering wisdom for modern software developers and team leads.', 'assets/images/cover-lit.svg', DATE_SUB(CURDATE(), INTERVAL 2 DAY));

INSERT INTO members (member_id, full_name, email, phone, address, registration_date, membership_status) VALUES
  ('MEM-2026-001', 'Ananya Krishnan', 'ananya.k@mca.ajce.in', '+91 98470 11223', 'Kanjirappally, Kottayam, Kerala', DATE_SUB(CURDATE(), INTERVAL 160 DAY), 'Active'),
  ('MEM-2026-002', 'Rohan Varghese', 'rohan.v@mca.ajce.in', '+91 98471 22334', 'Pala, Kottayam, Kerala', DATE_SUB(CURDATE(), INTERVAL 145 DAY), 'Active'),
  ('MEM-2026-003', 'Meera Nair', 'meera.nair@mca.ajce.in', '+91 94472 33445', 'Thiruvalla, Pathanamthitta, Kerala', DATE_SUB(CURDATE(), INTERVAL 120 DAY), 'Active'),
  ('MEM-2026-004', 'Arjun Sebastian', 'arjun.s@mca.ajce.in', '+91 97450 44556', 'Changanassery, Kottayam, Kerala', DATE_SUB(CURDATE(), INTERVAL 95 DAY), 'Active'),
  ('MEM-2026-005', 'Dr. Priya Mathew', 'priya.mathew@ajce.in', '+91 94460 55667', 'Faculty Quarters, AJCE Campus', DATE_SUB(CURDATE(), INTERVAL 88 DAY), 'Active'),
  ('MEM-2026-006', 'Siddharth Menon', 'siddharth.m@mca.ajce.in', '+91 95620 66778', 'Ernakulam, Kerala', DATE_SUB(CURDATE(), INTERVAL 60 DAY), 'Active'),
  ('MEM-2026-007', 'Lakshmi Thomas', 'lakshmi.t@mca.ajce.in', '+91 98950 77889', 'Mundakayam, Kottayam, Kerala', DATE_SUB(CURDATE(), INTERVAL 45 DAY), 'Inactive');

INSERT INTO book_issues (issue_id, member_id, book_id, issue_date, due_date, issue_status, remarks) VALUES
  ('ISS-2026-001', 'MEM-2026-001', 'BK-1001', DATE_SUB(CURDATE(), INTERVAL 112 DAY), DATE_SUB(CURDATE(), INTERVAL 98 DAY), 'Returned', 'Returned in good condition'),
  ('ISS-2026-002', 'MEM-2026-002', 'BK-1003', DATE_SUB(CURDATE(), INTERVAL 105 DAY), DATE_SUB(CURDATE(), INTERVAL 91 DAY), 'Returned', 'Returned 3 days past due date'),
  ('ISS-2026-003', 'MEM-2026-005', 'BK-1004', DATE_SUB(CURDATE(), INTERVAL 82 DAY), DATE_SUB(CURDATE(), INTERVAL 68 DAY), 'Returned', 'Faculty reference return'),
  ('ISS-2026-004', 'MEM-2026-003', 'BK-1006', DATE_SUB(CURDATE(), INTERVAL 75 DAY), DATE_SUB(CURDATE(), INTERVAL 61 DAY), 'Returned', 'On-time return'),
  ('ISS-2026-005', 'MEM-2026-004', 'BK-1002', DATE_SUB(CURDATE(), INTERVAL 52 DAY), DATE_SUB(CURDATE(), INTERVAL 38 DAY), 'Returned', 'Returned 4 days late'),
  ('ISS-2026-006', 'MEM-2026-006', 'BK-1007', DATE_SUB(CURDATE(), INTERVAL 44 DAY), DATE_SUB(CURDATE(), INTERVAL 30 DAY), 'Returned', 'On-time return'),
  ('ISS-2026-007', 'MEM-2026-001', 'BK-1005', DATE_SUB(CURDATE(), INTERVAL 35 DAY), DATE_SUB(CURDATE(), INTERVAL 21 DAY), 'Returned', 'Returned before due date'),
  ('ISS-2026-008', 'MEM-2026-002', 'BK-1001', DATE_SUB(CURDATE(), INTERVAL 24 DAY), DATE_SUB(CURDATE(), INTERVAL 10 DAY), 'Issued', 'Semester exam prep'),
  ('ISS-2026-009', 'MEM-2026-004', 'BK-1003', DATE_SUB(CURDATE(), INTERVAL 20 DAY), DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'Issued', 'Cloud lab project reference'),
  ('ISS-2026-010', 'MEM-2026-003', 'BK-1010', DATE_SUB(CURDATE(), INTERVAL 18 DAY), DATE_SUB(CURDATE(), INTERVAL 4 DAY), 'Issued', 'AI seminar preparation'),
  ('ISS-2026-011', 'MEM-2026-005', 'BK-1001', DATE_SUB(CURDATE(), INTERVAL 9 DAY), DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Issued', 'Course reference'),
  ('ISS-2026-012', 'MEM-2026-001', 'BK-1002', DATE_SUB(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'Issued', 'Software design assignment'),
  ('ISS-2026-013', 'MEM-2026-006', 'BK-1003', DATE_SUB(CURDATE(), INTERVAL 5 DAY), DATE_ADD(CURDATE(), INTERVAL 9 DAY), 'Issued', 'Distributed systems reading'),
  ('ISS-2026-014', 'MEM-2026-001', 'BK-1004', DATE_SUB(CURDATE(), INTERVAL 4 DAY), DATE_ADD(CURDATE(), INTERVAL 10 DAY), 'Issued', 'Cloud deployment lab'),
  ('ISS-2026-015', 'MEM-2026-005', 'BK-1008', DATE_SUB(CURDATE(), INTERVAL 3 DAY), DATE_ADD(CURDATE(), INTERVAL 11 DAY), 'Issued', 'SRE workshop reference'),
  ('ISS-2026-016', 'MEM-2026-003', 'BK-1005', DATE_SUB(CURDATE(), INTERVAL 2 DAY), DATE_ADD(CURDATE(), INTERVAL 12 DAY), 'Issued', 'ML lab exercise'),
  ('ISS-2026-017', 'MEM-2026-006', 'BK-1006', DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 13 DAY), 'Issued', 'OS internals study'),
  ('ISS-2026-018', 'MEM-2026-002', 'BK-1007', DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 13 DAY), 'Issued', 'DBMS normalization lab');

INSERT INTO book_returns (return_id, issue_id, return_date, overdue_days, fine_amount) VALUES
  ('RET-2026-001', 'ISS-2026-001', DATE_SUB(CURDATE(), INTERVAL 100 DAY), 0, 0.00),
  ('RET-2026-002', 'ISS-2026-002', DATE_SUB(CURDATE(), INTERVAL 88 DAY), 3, 30.00),
  ('RET-2026-003', 'ISS-2026-003', DATE_SUB(CURDATE(), INTERVAL 70 DAY), 0, 0.00),
  ('RET-2026-004', 'ISS-2026-004', DATE_SUB(CURDATE(), INTERVAL 62 DAY), 0, 0.00),
  ('RET-2026-005', 'ISS-2026-005', DATE_SUB(CURDATE(), INTERVAL 34 DAY), 4, 40.00),
  ('RET-2026-006', 'ISS-2026-006', DATE_SUB(CURDATE(), INTERVAL 31 DAY), 0, 0.00),
  ('RET-2026-007', 'ISS-2026-007', DATE_SUB(CURDATE(), INTERVAL 22 DAY), 0, 0.00);

INSERT INTO fines (fine_id, member_id, issue_id, overdue_days, fine_amount, payment_status, notes, created_date) VALUES
  ('FIN-2026-001', 'MEM-2026-002', 'ISS-2026-002', 3, 30.00, 'Paid', 'Settled at circulation desk', DATE_SUB(CURDATE(), INTERVAL 88 DAY)),
  ('FIN-2026-002', 'MEM-2026-004', 'ISS-2026-005', 4, 40.00, 'Unpaid', 'Late return fine pending', DATE_SUB(CURDATE(), INTERVAL 34 DAY));

INSERT INTO fine_payments (payment_id, fine_id, member_id, paid_amount, payment_method, payment_date) VALUES
  ('PAY-2026-001', 'FIN-2026-001', 'MEM-2026-002', 30.00, 'UPI', DATE_SUB(CURDATE(), INTERVAL 88 DAY));

INSERT INTO activity_logs (activity_type, title, detail, created_at) VALUES
  ('issue', 'Book Issued', 'Database System Concepts issued to Rohan Varghese (ISS-2026-018)', DATE_SUB(NOW(), INTERVAL 55 MINUTE)),
  ('issue', 'Book Issued', 'Operating System Concepts issued to Siddharth Menon (ISS-2026-017)', DATE_SUB(NOW(), INTERVAL 3 HOUR)),
  ('book', 'Catalog Updated', 'Added The Pragmatic Programmer (4 copies) to Management & Literature', DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('return', 'Book Returned', 'Hands-On Machine Learning returned by Ananya Krishnan (ISS-2026-007)', DATE_SUB(NOW(), INTERVAL 2 DAY)),
  ('fine', 'Fine Recorded', '₹40 overdue fine recorded for Arjun Sebastian (ISS-2026-005)', DATE_SUB(NOW(), INTERVAL 3 DAY));
