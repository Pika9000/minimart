CREATE DATABASE IF NOT EXISTS mini_supermarket CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mini_supermarket;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS discrepancy_reports;
DROP TABLE IF EXISTS stocktaking_items;
DROP TABLE IF EXISTS stocktaking_sessions;
DROP TABLE IF EXISTS stock_out_items;
DROP TABLE IF EXISTS stock_out_receipts;
DROP TABLE IF EXISTS stock_in_items;
DROP TABLE IF EXISTS stock_in_receipts;
DROP TABLE IF EXISTS purchase_order_details;
DROP TABLE IF EXISTS purchase_orders;
DROP TABLE IF EXISTS invoice_details;
DROP TABLE IF EXISTS invoices;
DROP TABLE IF EXISTS import_details;
DROP TABLE IF EXISTS imports;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS suppliers;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Bảng phân quyền (Roles)
CREATE TABLE roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO roles (name) VALUES ('Manager'), ('Staff');

-- 2. Bảng người dùng / nhân viên (Users)
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    fullname VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(120),
    role_id INT NOT NULL,
    status ENUM('active', 'inactive') DEFAULT 'active',
    join_date DATE,
    avatar VARCHAR(10),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles(id)
);

-- 3. Bảng danh mục sản phẩm (Categories)
CREATE TABLE categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT
);

-- 4. Bảng nhà cung cấp (Suppliers)
CREATE TABLE suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(20) UNIQUE,
    email VARCHAR(120),
    address VARCHAR(255),
    note TEXT,
    status ENUM('active', 'inactive') DEFAULT 'active'
);

-- 5. Bảng sản phẩm (Products / SKU)
CREATE TABLE products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    sku VARCHAR(50) NOT NULL UNIQUE,
    barcode VARCHAR(50) UNIQUE,
    name VARCHAR(150) NOT NULL,
    category_id INT,
    buy_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    sell_price DECIMAL(12, 2) NOT NULL,
    stock_quantity INT NOT NULL DEFAULT 0,
    min_stock INT NOT NULL DEFAULT 10,
    unit VARCHAR(30) DEFAULT 'cái',
    expiry_date DATE,
    status ENUM('Active', 'Inactive') DEFAULT 'Active',
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

-- 6. Bảng hóa đơn bán hàng (Invoices / Sale Orders)
CREATE TABLE invoices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    customer_name VARCHAR(120),
    customer_phone VARCHAR(20),
    subtotal DECIMAL(12, 2) NOT NULL,
    discount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(12, 2) NOT NULL,
    payment_method ENUM('cash', 'transfer') DEFAULT 'cash',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 7. Bảng chi tiết hóa đơn (Invoice Details)
CREATE TABLE invoice_details (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT NOT NULL,
    product_id INT NOT NULL,
    product_name VARCHAR(150) NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(12, 2) NOT NULL,
    subtotal DECIMAL(12, 2) NOT NULL,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 8. Bảng đơn đặt hàng nhà cung cấp (Purchase Orders)
CREATE TABLE purchase_orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    supplier_id INT NOT NULL,
    total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    status ENUM('draft', 'sent', 'received', 'cancelled') DEFAULT 'draft',
    expected_date DATE,
    note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

-- 9. Bảng chi tiết đơn đặt hàng (Purchase Order Details)
CREATE TABLE purchase_order_details (
    id INT AUTO_INCREMENT PRIMARY KEY,
    purchase_order_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(12, 2) NOT NULL,
    FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 10. Bảng phiếu nhập hàng (Stock In Receipts)
CREATE TABLE stock_in_receipts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    supplier_id INT NOT NULL,
    purchase_order_id INT,
    total_amount DECIMAL(12, 2) NOT NULL,
    status ENUM('completed', 'pending') DEFAULT 'completed',
    note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id)
);

-- 11. Bảng chi tiết phiếu nhập hàng (Stock In Items)
CREATE TABLE stock_in_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    receipt_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    ordered_qty INT,
    unit_price DECIMAL(12, 2) NOT NULL,
    FOREIGN KEY (receipt_id) REFERENCES stock_in_receipts(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 12. Bảng phiếu xuất hàng (Stock Out Receipts)
CREATE TABLE stock_out_receipts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    reason VARCHAR(255) NOT NULL,
    total_amount DECIMAL(12, 2) NOT NULL,
    status ENUM('completed') DEFAULT 'completed',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 13. Bảng chi tiết phiếu xuất hàng (Stock Out Items)
CREATE TABLE stock_out_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    receipt_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    FOREIGN KEY (receipt_id) REFERENCES stock_out_receipts(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 14. Bảng phiên kiểm kho (Stocktaking Sessions)
CREATE TABLE stocktaking_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    title VARCHAR(150) NOT NULL,
    user_id INT NOT NULL,
    status ENUM('pending', 'in_progress', 'pending_approval', 'completed') DEFAULT 'pending',
    scheduled_date DATE,
    submitted_by VARCHAR(100),
    submitted_at DATETIME,
    confirmed_by VARCHAR(100),
    confirmed_at DATETIME,
    review_note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 15. Bảng chi tiết kiểm kho (Stocktaking Items)
CREATE TABLE stocktaking_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    product_id INT NOT NULL,
    system_qty INT NOT NULL,
    actual_qty INT,
    note TEXT,
    FOREIGN KEY (session_id) REFERENCES stocktaking_sessions(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 16. Bảng báo cáo lệch kho (Discrepancy Reports)
CREATE TABLE discrepancy_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    product_id INT NOT NULL,
    reported_by INT NOT NULL,
    reviewed_by INT,
    location VARCHAR(100),
    system_qty INT NOT NULL,
    actual_qty INT NOT NULL,
    diff INT NOT NULL,
    reason VARCHAR(255) NOT NULL,
    note TEXT,
    status ENUM('pending', 'reviewed', 'resolved', 'rejected') DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (reported_by) REFERENCES users(id),
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
);
