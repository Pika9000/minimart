"""Idempotent MySQL schema importer and full seed data loader for Mini Supermarket."""

from __future__ import annotations

import argparse
from datetime import datetime
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import mysql.connector

from app.models.store import _build_seed_data
from config import Config

SCHEMA_PATH = ROOT_DIR / 'database' / 'schema.sql'


def _connect(with_db: bool = True):
    kwargs = {
        'host': Config.MYSQL_HOST,
        'port': Config.MYSQL_PORT,
        'user': Config.MYSQL_USER,
        'password': Config.MYSQL_PASSWORD,
        'charset': 'utf8mb4',
        'use_unicode': True,
    }
    if with_db:
        kwargs['database'] = Config.MYSQL_DB
    return mysql.connector.connect(**kwargs)


def apply_schema() -> None:
    sql_text = SCHEMA_PATH.read_text(encoding='utf-8')
    conn = _connect(with_db=False)
    cur = conn.cursor()
    try:
        # Execute statements separated by ';' sequentially
        for stmt in [s.strip() for s in sql_text.split(';') if s.strip()]:
            cur.execute(stmt)
        conn.commit()
    finally:
        cur.close()
        conn.close()


def seed_all(reset: bool = False) -> None:
    if reset:
        apply_schema()

    conn = _connect(with_db=True)
    cur = conn.cursor(dictionary=True, buffered=True)
    try:
        cur.execute("SELECT COUNT(*) AS cnt FROM users")
        existing = int(cur.fetchone()['cnt'])
        if existing > 0 and not reset:
            print(f"Database '{Config.MYSQL_DB}' da co {existing} nhan vien. Dung '--reset' de tao lai tu dau.")
            return

        data = _build_seed_data()

        # 1. Roles
        cur.execute("SELECT id, name FROM roles")
        role_map = {r['name'].lower(): r['id'] for r in cur.fetchall()}

        # 2. Users (employees)
        user_id_by_name: dict[str, int] = {}
        for emp in data['employees']:
            cur.execute(
                """
                INSERT INTO users (code, username, password, fullname, phone, email, role_id, status, join_date, avatar, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    emp['id'],
                    emp['username'],
                    emp['passwordHash'],
                    emp['name'],
                    emp.get('phone', ''),
                    emp.get('email', ''),
                    role_map[emp['role']],
                    emp.get('status', 'active'),
                    emp.get('joinDate') or None,
                    emp.get('avatar', ''),
                    datetime.now(),
                ),
            )
            user_id_by_name[emp['name']] = cur.lastrowid

        # 3. Categories
        cat_id_by_name: dict[str, int] = {}
        for cat in data['categories']:
            cur.execute("INSERT INTO categories (name) VALUES (%s)", (cat,))
            cat_id_by_name[cat] = cur.lastrowid

        # 4. Suppliers
        sup_id_by_name: dict[str, int] = {}
        for sup in data['suppliers']:
            cur.execute(
                """
                INSERT INTO suppliers (code, name, phone, email, address, note, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    sup['id'],
                    sup['name'],
                    sup.get('phone') or None,
                    sup.get('email', ''),
                    sup.get('address', ''),
                    sup.get('note') or None,
                    sup.get('status', 'active'),
                ),
            )
            sup_id_by_name[sup['name']] = cur.lastrowid

        # 5. Products
        prod_id_by_code: dict[str, int] = {}
        for p in data['products']:
            cur.execute(
                """
                INSERT INTO products (code, sku, barcode, name, category_id, buy_price, sell_price,
                                      stock_quantity, min_stock, unit, expiry_date)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    p['id'],
                    p['sku'],
                    p.get('barcode') or None,
                    p['name'],
                    cat_id_by_name.get(p['category']),
                    p['buyPrice'],
                    p['sellPrice'],
                    p['stock'],
                    p['minStock'],
                    p.get('unit', 'cái'),
                    p.get('expiry') or None,
                ),
            )
            prod_id_by_code[p['id']] = cur.lastrowid

        # 6. Sale Orders (invoices)
        for o in data['saleOrders']:
            dt = datetime.strptime(f"{o['date']} {o['time']}", "%Y-%m-%d %H:%M")
            cur.execute(
                """
                INSERT INTO invoices (code, user_id, customer_name, customer_phone, subtotal, discount,
                                      total_amount, payment_method, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    o['id'],
                    user_id_by_name[o['cashier']],
                    o.get('customerName') or None,
                    o.get('customerPhone') or None,
                    o['subtotal'],
                    o['discount'],
                    o['total'],
                    o['paymentMethod'],
                    dt,
                ),
            )
            inv_id = cur.lastrowid
            for item in o['items']:
                cur.execute(
                    """
                    INSERT INTO invoice_details (invoice_id, product_id, product_name, quantity, unit_price, subtotal)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        inv_id,
                        prod_id_by_code[item['productId']],
                        item['name'],
                        item['qty'],
                        item['price'],
                        item['qty'] * item['price'],
                    ),
                )

        # 7. Purchase Orders
        po_id_by_code: dict[str, int] = {}
        for po in data['purchaseOrders']:
            dt = datetime.strptime(f"{po['date']} 09:00", "%Y-%m-%d %H:%M")
            cur.execute(
                """
                INSERT INTO purchase_orders (code, user_id, supplier_id, total_amount, status, expected_date, note, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    po['id'],
                    user_id_by_name[po['createdBy']],
                    sup_id_by_name[po['supplier']],
                    po['total'],
                    po['status'],
                    po.get('expectedDate') or None,
                    po.get('note') or None,
                    dt,
                ),
            )
            po_id = cur.lastrowid
            po_id_by_code[po['id']] = po_id
            for item in po['items']:
                cur.execute(
                    """
                    INSERT INTO purchase_order_details (purchase_order_id, product_id, quantity, unit_price)
                    VALUES (%s, %s, %s, %s)
                    """,
                    (po_id, prod_id_by_code[item['productId']], item['qty'], item['unitPrice']),
                )

        # 8. Stock In Receipts
        for rec in data['stockInReceipts']:
            dt = datetime.strptime(f"{rec['date']} 10:00", "%Y-%m-%d %H:%M")
            cur.execute(
                """
                INSERT INTO stock_in_receipts (code, user_id, supplier_id, purchase_order_id, total_amount, status, note, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    rec['id'],
                    user_id_by_name[rec['createdBy']],
                    sup_id_by_name[rec['supplier']],
                    po_id_by_code.get(rec.get('purchaseOrderId', '')),
                    rec['total'],
                    rec['status'],
                    rec.get('note') or None,
                    dt,
                ),
            )
            rec_id = cur.lastrowid
            for item in rec['items']:
                cur.execute(
                    """
                    INSERT INTO stock_in_items (receipt_id, product_id, quantity, ordered_qty, unit_price)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        rec_id,
                        prod_id_by_code[item['productId']],
                        item['qty'],
                        item.get('orderedQty'),
                        item['price'],
                    ),
                )

        # 9. Stock Out Receipts
        for rec in data['stockOutReceipts']:
            dt = datetime.strptime(f"{rec['date']} 18:00", "%Y-%m-%d %H:%M")
            cur.execute(
                """
                INSERT INTO stock_out_receipts (code, user_id, reason, total_amount, status, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (rec['id'], user_id_by_name[rec['createdBy']], rec['reason'], rec['total'], rec['status'], dt),
            )
            rec_id = cur.lastrowid
            for item in rec['items']:
                cur.execute(
                    "INSERT INTO stock_out_items (receipt_id, product_id, quantity) VALUES (%s, %s, %s)",
                    (rec_id, prod_id_by_code[item['productId']], item['qty']),
                )

        # 10. Stocktaking Sessions
        for sess in data['stocktakingSessions']:
            dt = datetime.strptime(f"{sess['date']} 08:30", "%Y-%m-%d %H:%M")
            cur.execute(
                """
                INSERT INTO stocktaking_sessions (code, title, user_id, status, scheduled_date, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    sess['id'],
                    sess['title'],
                    user_id_by_name[sess['createdBy']],
                    sess['status'],
                    sess.get('scheduledDate') or sess['date'],
                    dt,
                ),
            )
            sess_id = cur.lastrowid
            for item in sess['items']:
                cur.execute(
                    """
                    INSERT INTO stocktaking_items (session_id, product_id, system_qty, actual_qty, note)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        sess_id,
                        prod_id_by_code[item['productId']],
                        item['systemQty'],
                        item.get('actualQty'),
                        item.get('note') or None,
                    ),
                )

        # 11. Discrepancy Reports
        for rep in data['discrepancyReports']:
            dt = datetime.strptime(f"{rep['date']} 16:00", "%Y-%m-%d %H:%M")
            rev_id = user_id_by_name.get(rep.get('reviewedBy', ''))
            cur.execute(
                """
                INSERT INTO discrepancy_reports
                (code, product_id, reported_by, reviewed_by, location, system_qty, actual_qty, diff, reason, note, status, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    rep['id'],
                    prod_id_by_code[rep['productId']],
                    user_id_by_name[rep['reportedBy']],
                    rev_id,
                    rep.get('location', ''),
                    rep['systemQty'],
                    rep['actualQty'],
                    rep['diff'],
                    rep['reason'],
                    rep.get('note') or None,
                    rep['status'],
                    dt,
                ),
            )

        conn.commit()
        print(f"SEED_MYSQL_OK database={Config.MYSQL_DB} users={len(data['employees'])} products={len(data['products'])}")
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Seed Mini Supermarket MySQL database')
    parser.add_argument('--reset', action='store_true', help='Drop & recreate schema before seeding')
    args = parser.parse_args()
    seed_all(reset=args.reset)
