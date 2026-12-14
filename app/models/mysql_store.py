"""MySQL 8.0 backed store for Mini Supermarket Management System."""

from __future__ import annotations

from contextlib import contextmanager
from datetime import date, datetime, timedelta
import re
from typing import Any, Iterator

import mysql.connector
from mysql.connector import errors as mysql_errors
from werkzeug.security import check_password_hash, generate_password_hash


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return 'U'
    if len(parts) == 1:
        return parts[0][0].upper()
    return (parts[-2][0] + parts[-1][0]).upper()


def _role_to_api(db_role: str) -> str:
    return 'manager' if str(db_role).strip().lower() == 'manager' else 'staff'


def _role_to_db(api_role: str) -> str:
    return 'Manager' if api_role == 'manager' else 'Staff'


def _iso_date(val: Any) -> str:
    if val is None:
        return ''
    if isinstance(val, datetime):
        return val.date().isoformat()
    if isinstance(val, date):
        return val.isoformat()
    return str(val)[:10]


def _iso_dt(val: Any) -> str:
    if val is None:
        return ''
    if isinstance(val, datetime):
        return val.strftime('%Y-%m-%d %H:%M')
    return str(val)[:16]


def _to_int(val: Any) -> int:
    if val is None:
        return 0
    return int(round(float(val)))


class MySQLStore:
    """Relational MySQL data store implementing the unified Mini Mart Store API."""

    def __init__(
        self,
        host: str = 'localhost',
        port: int = 3306,
        user: str = 'root',
        password: str = '',
        database: str = 'mini_supermarket',
    ):
        self.conn_params = {
            'host': host,
            'port': port,
            'user': user,
            'password': password,
            'database': database,
            'charset': 'utf8mb4',
            'use_unicode': True,
        }

    @contextmanager
    def _connection(self, write: bool = False) -> Iterator[tuple[Any, Any]]:
        conn = mysql.connector.connect(**self.conn_params)
        cursor = conn.cursor(dictionary=True, buffered=True)
        try:
            yield conn, cursor
            if write:
                conn.commit()
        except Exception:
            if write:
                conn.rollback()
            raise
        finally:
            cursor.close()
            conn.close()

    def _next_code(self, cursor: Any, table: str, prefix: str, width: int = 3) -> str:
        cursor.execute(f"SELECT code FROM {table} WHERE code LIKE %s", (f"{prefix}%",))
        max_num = 0
        plen = len(prefix)
        for row in cursor.fetchall():
            raw = str(row.get('code') or '')
            if raw.startswith(prefix) and raw[plen:].isdigit():
                max_num = max(max_num, int(raw[plen:]))
        return f"{prefix}{max_num + 1:0{width}d}"

    def _get_user_row_by_code_or_name(self, cursor: Any, code: str | None = None, name: str | None = None) -> dict[str, Any] | None:
        if code:
            cursor.execute("SELECT id, code, fullname FROM users WHERE code = %s", (code,))
            row = cursor.fetchone()
            if row:
                return row
        if name:
            cursor.execute("SELECT id, code, fullname FROM users WHERE fullname = %s LIMIT 1", (name,))
            return cursor.fetchone()
        return None

    # --- Auth ---

    def authenticate(self, username: str, password: str) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection() as (_, cur):
            cur.execute(
                """
                SELECT u.code, u.username, u.password, u.fullname, u.phone, u.email,
                       u.status, u.avatar, r.name AS role_name
                FROM users u
                JOIN roles r ON u.role_id = r.id
                WHERE u.username = %s
                """,
                (username,),
            )
            emp = cur.fetchone()
        if not emp:
            return None, 'Tên đăng nhập không tồn tại.', 401
        if not check_password_hash(emp['password'], password):
            return None, 'Mật khẩu không đúng. Vui lòng thử lại.', 401
        if emp.get('status') != 'active':
            return None, 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản lý.', 403
        return {
            'id': emp['code'],
            'username': emp['username'],
            'name': emp['fullname'],
            'role': _role_to_api(emp['role_name']),
            'phone': emp.get('phone') or '',
            'email': emp.get('email') or '',
            'avatar': emp.get('avatar') or _initials(emp['fullname']),
        }, None, 200

    def change_own_password(self, emp_code: str, current_pw: str, new_pw: str) -> tuple[bool, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id, password FROM users WHERE code = %s", (emp_code,))
            emp = cur.fetchone()
            if not emp:
                return False, 'Không tìm thấy tài khoản.', 404
            if not current_pw:
                return False, 'Nhập mật khẩu hiện tại.', 400
            if not check_password_hash(emp['password'], current_pw):
                return False, 'Mật khẩu hiện tại không đúng.', 400
            if len(new_pw) < 4:
                return False, 'Mật khẩu mới phải ít nhất 4 ký tự.', 400
            cur.execute("UPDATE users SET password = %s WHERE id = %s", (generate_password_hash(new_pw), emp['id']))
            return True, None, 200

    # --- Meta ---

    def get_meta(self) -> dict[str, Any]:
        with self._connection() as (_, cur):
            cur.execute("SELECT name FROM categories ORDER BY id")
            categories = [r['name'] for r in cur.fetchall()]
        suppliers = self.list_suppliers()
        return {
            'categories': categories,
            'suppliers': [s['name'] for s in suppliers],
            'supplierItems': suppliers,
        }

    # --- Suppliers ---

    @staticmethod
    def _map_supplier(row: dict[str, Any]) -> dict[str, Any]:
        item: dict[str, Any] = {
            'id': row['code'],
            'name': row['name'],
            'phone': row.get('phone') or '',
            'email': row.get('email') or '',
            'address': row.get('address') or '',
            'status': row.get('status') or 'active',
        }
        if row.get('note'):
            item['note'] = row['note']
        return item

    def list_suppliers(self) -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            cur.execute("SELECT code, name, phone, email, address, note, status FROM suppliers ORDER BY id")
            return [self._map_supplier(r) for r in cur.fetchall()]

    def create_supplier(self, fields: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM suppliers WHERE LOWER(name) = LOWER(%s)", (fields['name'],))
            if cur.fetchone():
                return None, f"Nhà cung cấp '{fields['name']}' đã tồn tại.", 409
            if fields['phone']:
                cur.execute("SELECT id FROM suppliers WHERE phone = %s", (fields['phone'],))
                if cur.fetchone():
                    return None, f"Số điện thoại '{fields['phone']}' đã được sử dụng.", 409

            code = self._next_code(cur, 'suppliers', 'NCC')
            cur.execute(
                """
                INSERT INTO suppliers (code, name, phone, email, address, note, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    code,
                    fields['name'],
                    fields['phone'] or None,
                    fields.get('email', ''),
                    fields['address'],
                    fields.get('note') or None,
                    fields['status'],
                ),
            )
            cur.execute("SELECT code, name, phone, email, address, note, status FROM suppliers WHERE code = %s", (code,))
            return self._map_supplier(cur.fetchone()), None, 201

    def update_supplier(self, sup_code: str, fields: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT * FROM suppliers WHERE code = %s", (sup_code,))
            sup = cur.fetchone()
            if not sup:
                return None, 'Không tìm thấy nhà cung cấp.', 404

            new_name = fields.get('name', sup['name'])
            new_phone = fields['phone'] if 'phone' in fields else (sup.get('phone') or '')
            cur.execute("SELECT id FROM suppliers WHERE id != %s AND LOWER(name) = LOWER(%s)", (sup['id'], new_name))
            if cur.fetchone():
                return None, f"Nhà cung cấp '{new_name}' đã tồn tại.", 409
            if new_phone:
                cur.execute("SELECT id FROM suppliers WHERE id != %s AND phone = %s", (sup['id'], new_phone))
                if cur.fetchone():
                    return None, f"Số điện thoại '{new_phone}' đã được sử dụng.", 409

            new_email = fields['email'] if 'email' in fields else (sup.get('email') or '')
            new_address = fields['address'] if 'address' in fields else (sup.get('address') or '')
            new_status = fields.get('status', sup.get('status') or 'active')
            new_note = fields['note'] if 'note' in fields else (sup.get('note') or '')

            cur.execute(
                """
                UPDATE suppliers
                SET name = %s, phone = %s, email = %s, address = %s, note = %s, status = %s
                WHERE id = %s
                """,
                (new_name, new_phone or None, new_email, new_address, new_note or None, new_status, sup['id']),
            )
            cur.execute("SELECT code, name, phone, email, address, note, status FROM suppliers WHERE id = %s", (sup['id'],))
            return self._map_supplier(cur.fetchone()), None, 200

    def delete_supplier(self, sup_code: str) -> tuple[bool, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM suppliers WHERE code = %s", (sup_code,))
            sup = cur.fetchone()
            if not sup:
                return False, 'Không tìm thấy nhà cung cấp.', 404
            cur.execute("SELECT id FROM purchase_orders WHERE supplier_id = %s LIMIT 1", (sup['id'],))
            used_po = cur.fetchone()
            cur.execute("SELECT id FROM stock_in_receipts WHERE supplier_id = %s LIMIT 1", (sup['id'],))
            used_in = cur.fetchone()
            if used_po or used_in:
                return False, 'Không thể xóa nhà cung cấp đã phát sinh đơn đặt hàng hoặc phiếu nhập.', 400
            cur.execute("DELETE FROM suppliers WHERE id = %s", (sup['id'],))
            return True, None, 200

    # --- Products ---

    @staticmethod
    def _map_product(row: dict[str, Any]) -> dict[str, Any]:
        item: dict[str, Any] = {
            'id': row['code'],
            'name': row['name'],
            'sku': row['sku'],
            'barcode': row.get('barcode') or '',
            'category': row.get('category_name') or 'Thực phẩm',
            'buyPrice': _to_int(row['buy_price']),
            'sellPrice': _to_int(row['sell_price']),
            'stock': int(row['stock_quantity']),
            'minStock': int(row['min_stock']),
            'unit': row.get('unit') or 'cái',
        }
        if row.get('expiry_date'):
            item['expiry'] = _iso_date(row['expiry_date'])
        return item

    def _ensure_category_id(self, cursor: Any, category_name: str) -> int:
        cursor.execute("SELECT id FROM categories WHERE name = %s", (category_name,))
        row = cursor.fetchone()
        if row:
            return int(row['id'])
        cursor.execute("INSERT INTO categories (name) VALUES (%s)", (category_name,))
        return int(cursor.lastrowid)

    def list_products(self, q: str = '', category: str = '', stock_filter: str = '') -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            cur.execute(
                """
                SELECT p.code, p.sku, p.barcode, p.name, c.name AS category_name,
                       p.buy_price, p.sell_price, p.stock_quantity, p.min_stock, p.unit, p.expiry_date
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                ORDER BY p.id
                """
            )
            items = [self._map_product(r) for r in cur.fetchall()]

        ql = q.strip().lower()
        if ql:
            items = [
                p for p in items
                if ql in p['name'].lower() or ql in p['sku'].lower() or ql in p.get('barcode', '').lower()
            ]
        if category and category != 'Tất cả':
            items = [p for p in items if p['category'] == category]
        if stock_filter == 'out':
            items = [p for p in items if p['stock'] == 0]
        elif stock_filter == 'low':
            items = [p for p in items if 0 < p['stock'] <= p['minStock']]
        return items

    def create_product(self, fields: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM products WHERE LOWER(sku) = LOWER(%s)", (fields['sku'],))
            if cur.fetchone():
                return None, f"Mã SKU '{fields['sku']}' đã tồn tại.", 409

            barcode = (fields.get('barcode') or '').strip()
            if barcode:
                cur.execute("SELECT id FROM products WHERE barcode = %s", (barcode,))
                if cur.fetchone():
                    return None, f"Mã vạch '{barcode}' đã tồn tại.", 409

            code = self._next_code(cur, 'products', 'P')
            if not barcode:
                barcode = f"89348{int(code[1:]):08d}"
            cat_id = self._ensure_category_id(cur, fields.get('category', 'Thực phẩm'))

            try:
                cur.execute(
                    """
                    INSERT INTO products (code, sku, barcode, name, category_id, buy_price, sell_price,
                                          stock_quantity, min_stock, unit, expiry_date)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        code,
                        fields['sku'],
                        barcode,
                        fields['name'],
                        cat_id,
                        fields['buyPrice'],
                        fields['sellPrice'],
                        fields['stock'],
                        fields['minStock'],
                        fields['unit'],
                        fields.get('expiry') or None,
                    ),
                )
            except mysql_errors.IntegrityError as exc:
                return None, f'Dữ liệu sản phẩm bị trùng ({exc.msg}).', 409

            cur.execute(
                """
                SELECT p.code, p.sku, p.barcode, p.name, c.name AS category_name,
                       p.buy_price, p.sell_price, p.stock_quantity, p.min_stock, p.unit, p.expiry_date
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                WHERE p.code = %s
                """,
                (code,),
            )
            return self._map_product(cur.fetchone()), None, 201

    def update_product(self, product_code: str, fields: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT * FROM products WHERE code = %s", (product_code,))
            prod = cur.fetchone()
            if not prod:
                return None, 'Không tìm thấy sản phẩm.', 404

            if 'sku' in fields:
                cur.execute("SELECT id FROM products WHERE id != %s AND LOWER(sku) = LOWER(%s)", (prod['id'], fields['sku']))
                if cur.fetchone():
                    return None, f"Mã SKU '{fields['sku']}' đã tồn tại.", 409

            cat_id = prod['category_id']
            if 'category' in fields:
                cat_id = self._ensure_category_id(cur, fields['category'])

            barcode = fields['barcode'] if 'barcode' in fields else (prod.get('barcode') or '')
            expiry = fields['expiry'] if 'expiry' in fields else prod.get('expiry_date')
            if expiry == '':
                expiry = None

            cur.execute(
                """
                UPDATE products
                SET name = %s, sku = %s, barcode = %s, category_id = %s,
                    buy_price = %s, sell_price = %s, stock_quantity = %s,
                    min_stock = %s, unit = %s, expiry_date = %s
                WHERE id = %s
                """,
                (
                    fields.get('name', prod['name']),
                    fields.get('sku', prod['sku']),
                    barcode or None,
                    cat_id,
                    fields.get('buyPrice', prod['buy_price']),
                    fields.get('sellPrice', prod['sell_price']),
                    fields.get('stock', prod['stock_quantity']),
                    fields.get('minStock', prod['min_stock']),
                    fields.get('unit', prod['unit']),
                    expiry,
                    prod['id'],
                ),
            )
            cur.execute(
                """
                SELECT p.code, p.sku, p.barcode, p.name, c.name AS category_name,
                       p.buy_price, p.sell_price, p.stock_quantity, p.min_stock, p.unit, p.expiry_date
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                WHERE p.id = %s
                """,
                (prod['id'],),
            )
            return self._map_product(cur.fetchone()), None, 200

    def delete_product(self, product_code: str) -> tuple[bool, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM products WHERE code = %s", (product_code,))
            prod = cur.fetchone()
            if not prod:
                return False, 'Không tìm thấy sản phẩm.', 404

            for tbl in ('invoice_details', 'purchase_order_details', 'stock_in_items', 'stock_out_items'):
                cur.execute(f"SELECT id FROM {tbl} WHERE product_id = %s LIMIT 1", (prod['id'],))
                if cur.fetchone():
                    return False, 'Không thể xóa sản phẩm đã phát sinh giao dịch.', 400

            cur.execute("DELETE FROM products WHERE id = %s", (prod['id'],))
            return True, None, 200

    # --- Orders (POS) ---

    def _fetch_orders(self, cur: Any, cashier_filter_name: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT i.id, i.code, i.customer_name, i.customer_phone, i.subtotal, i.discount,
                   i.total_amount, i.payment_method, i.created_at, u.fullname AS cashier_name
            FROM invoices i
            JOIN users u ON i.user_id = u.id
        """
        params: list[Any] = []
        if cashier_filter_name is not None:
            sql += " WHERE u.fullname = %s"
            params.append(cashier_filter_name)
        sql += " ORDER BY i.created_at DESC, i.id DESC"
        cur.execute(sql, tuple(params))
        inv_rows = cur.fetchall()
        if not inv_rows:
            return []

        inv_ids = [r['id'] for r in inv_rows]
        placeholders = ','.join(['%s'] * len(inv_ids))
        cur.execute(
            f"""
            SELECT d.invoice_id, p.code AS product_code, d.product_name, d.quantity, d.unit_price
            FROM invoice_details d
            JOIN products p ON d.product_id = p.id
            WHERE d.invoice_id IN ({placeholders})
            ORDER BY d.id
            """,
            tuple(inv_ids),
        )
        items_by_inv: dict[int, list[dict[str, Any]]] = {}
        for d in cur.fetchall():
            items_by_inv.setdefault(d['invoice_id'], []).append({
                'productId': d['product_code'],
                'name': d['product_name'],
                'qty': int(d['quantity']),
                'price': _to_int(d['unit_price']),
            })

        orders: list[dict[str, Any]] = []
        for r in inv_rows:
            dt: datetime = r['created_at']
            order: dict[str, Any] = {
                'id': r['code'],
                'date': dt.strftime('%Y-%m-%d'),
                'time': dt.strftime('%H:%M'),
                'items': items_by_inv.get(r['id'], []),
                'subtotal': _to_int(r['subtotal']),
                'discount': _to_int(r['discount']),
                'total': _to_int(r['total_amount']),
                'cashier': r['cashier_name'],
                'paymentMethod': r['payment_method'],
            }
            if r.get('customer_name'):
                order['customerName'] = r['customer_name']
            if r.get('customer_phone'):
                order['customerPhone'] = r['customer_phone']
            orders.append(order)
        return orders

    def list_orders(self, user: dict[str, Any]) -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            filter_name = user['name'] if user.get('role') == 'staff' else None
            return self._fetch_orders(cur, cashier_filter_name=filter_name)

    def create_order(
        self,
        items: list[dict[str, Any]],
        discount_raw: Any,
        payment_method: str,
        cashier_name: str,
        customer_name: str = '',
        customer_phone: str = '',
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if not isinstance(items, list) or not items:
            return None, 'Đơn hàng phải có ít nhất 1 sản phẩm.', 400
        if payment_method not in ('cash', 'transfer'):
            return None, 'Phương thức thanh toán không hợp lệ.', 400

        clean_phone = customer_phone.strip()
        if clean_phone and not re.fullmatch(r'0\d{9,10}', clean_phone):
            return None, 'Số điện thoại khách hàng không hợp lệ (10-11 chữ số, bắt đầu bằng 0).', 400
        clean_customer = customer_name.strip()

        try:
            discount = int(discount_raw or 0)
        except (TypeError, ValueError):
            return None, 'Số tiền giảm giá không hợp lệ.', 400
        if discount < 0:
            return None, 'Giảm giá phải >= 0.', 400

        with self._connection(write=True) as (_, cur):
            user_row = self._get_user_row_by_code_or_name(cur, name=cashier_name)
            if not user_row:
                return None, 'Không tìm thấy thông tin thu ngân.', 404

            requested_by_pid: dict[str, int] = {}
            validated_lines: list[tuple[dict[str, Any], int, int]] = []
            for line in items:
                pcode = line.get('productId')
                cur.execute(
                    "SELECT id, code, name, sell_price, stock_quantity FROM products WHERE code = %s FOR UPDATE",
                    (pcode,),
                )
                product = cur.fetchone()
                if not product:
                    return None, f'Không tìm thấy sản phẩm {pcode}.', 404
                try:
                    qty = int(line.get('qty', 0))
                except (TypeError, ValueError):
                    return None, 'Số lượng sản phẩm không hợp lệ.', 400
                if qty <= 0:
                    return None, 'Số lượng bán phải > 0.', 400
                requested_by_pid[pcode] = requested_by_pid.get(pcode, 0) + qty
                if int(product['stock_quantity']) < requested_by_pid[pcode]:
                    return None, f"Sản phẩm '{product['name']}' không đủ tồn kho (còn {product['stock_quantity']}).", 400
                validated_lines.append((product, qty, _to_int(product['sell_price'])))

            for product, qty, _ in validated_lines:
                cur.execute(
                    "UPDATE products SET stock_quantity = stock_quantity - %s WHERE id = %s",
                    (qty, product['id']),
                )

            subtotal = sum(qty * price for _, qty, price in validated_lines)
            applied_discount = min(discount, subtotal)
            total = subtotal - applied_discount
            now = datetime.now()
            order_code = self._next_code(cur, 'invoices', 'DH')

            cur.execute(
                """
                INSERT INTO invoices (code, user_id, customer_name, customer_phone, subtotal, discount, total_amount, payment_method, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    order_code,
                    user_row['id'],
                    clean_customer or None,
                    clean_phone or None,
                    subtotal,
                    applied_discount,
                    total,
                    payment_method,
                    now,
                ),
            )
            invoice_id = cur.lastrowid

            for product, qty, price in validated_lines:
                cur.execute(
                    """
                    INSERT INTO invoice_details (invoice_id, product_id, product_name, quantity, unit_price, subtotal)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (invoice_id, product['id'], product['name'], qty, price, qty * price),
                )

            new_order: dict[str, Any] = {
                'id': order_code,
                'date': now.strftime('%Y-%m-%d'),
                'time': now.strftime('%H:%M'),
                'items': [
                    {'productId': p['code'], 'name': p['name'], 'qty': qty, 'price': price}
                    for p, qty, price in validated_lines
                ],
                'subtotal': subtotal,
                'discount': applied_discount,
                'total': total,
                'cashier': cashier_name,
                'paymentMethod': payment_method,
            }
            if clean_customer:
                new_order['customerName'] = clean_customer
            if clean_phone:
                new_order['customerPhone'] = clean_phone
            return new_order, None, 201

    # --- Stock History ---

    def _fetch_stock_in(self, cur: Any, creator_filter: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT r.id, r.code, r.total_amount, r.status, r.note, r.created_at,
                   s.name AS supplier_name, u.fullname AS creator_name, po.code AS po_code
            FROM stock_in_receipts r
            JOIN suppliers s ON r.supplier_id = s.id
            JOIN users u ON r.user_id = u.id
            LEFT JOIN purchase_orders po ON r.purchase_order_id = po.id
        """
        params: list[Any] = []
        if creator_filter is not None:
            sql += " WHERE u.fullname = %s"
            params.append(creator_filter)
        sql += " ORDER BY r.created_at DESC, r.id DESC"
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()
        if not rows:
            return []

        ids = [r['id'] for r in rows]
        ph = ','.join(['%s'] * len(ids))
        cur.execute(
            f"""
            SELECT si.receipt_id, p.code AS product_code, si.quantity, si.ordered_qty, si.unit_price
            FROM stock_in_items si
            JOIN products p ON si.product_id = p.id
            WHERE si.receipt_id IN ({ph})
            ORDER BY si.id
            """,
            tuple(ids),
        )
        items_map: dict[int, list[dict[str, Any]]] = {}
        for d in cur.fetchall():
            entry: dict[str, Any] = {
                'productId': d['product_code'],
                'qty': int(d['quantity']),
                'price': _to_int(d['unit_price']),
            }
            if d.get('ordered_qty') is not None:
                entry['orderedQty'] = int(d['ordered_qty'])
            items_map.setdefault(d['receipt_id'], []).append(entry)

        result: list[dict[str, Any]] = []
        for r in rows:
            rec: dict[str, Any] = {
                'id': r['code'],
                'date': _iso_date(r['created_at']),
                'supplier': r['supplier_name'],
                'items': items_map.get(r['id'], []),
                'total': _to_int(r['total_amount']),
                'status': r['status'],
                'createdBy': r['creator_name'],
            }
            if r.get('note'):
                rec['note'] = r['note']
            if r.get('po_code'):
                rec['purchaseOrderId'] = r['po_code']
            result.append(rec)
        return result

    def _fetch_stock_out(self, cur: Any, creator_filter: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT r.id, r.code, r.reason, r.total_amount, r.status, r.created_at, u.fullname AS creator_name
            FROM stock_out_receipts r
            JOIN users u ON r.user_id = u.id
        """
        params: list[Any] = []
        if creator_filter is not None:
            sql += " WHERE u.fullname = %s"
            params.append(creator_filter)
        sql += " ORDER BY r.created_at DESC, r.id DESC"
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()
        if not rows:
            return []

        ids = [r['id'] for r in rows]
        ph = ','.join(['%s'] * len(ids))
        cur.execute(
            f"""
            SELECT so.receipt_id, p.code AS product_code, so.quantity
            FROM stock_out_items so
            JOIN products p ON so.product_id = p.id
            WHERE so.receipt_id IN ({ph})
            ORDER BY so.id
            """,
            tuple(ids),
        )
        items_map: dict[int, list[dict[str, Any]]] = {}
        for d in cur.fetchall():
            items_map.setdefault(d['receipt_id'], []).append({
                'productId': d['product_code'],
                'qty': int(d['quantity']),
            })

        return [
            {
                'id': r['code'],
                'date': _iso_date(r['created_at']),
                'reason': r['reason'],
                'items': items_map.get(r['id'], []),
                'total': _to_int(r['total_amount']),
                'status': r['status'],
                'createdBy': r['creator_name'],
            }
            for r in rows
        ]

    def get_stock_history(self, user: dict[str, Any]) -> dict[str, Any]:
        creator = user['name'] if user.get('role') == 'staff' else None
        with self._connection() as (_, cur):
            return {
                'stockInReceipts': self._fetch_stock_in(cur, creator_filter=creator),
                'stockOutReceipts': self._fetch_stock_out(cur, creator_filter=creator),
            }

    # --- Purchase Orders ---

    def _fetch_purchase_orders(self, cur: Any, receivable_only: bool = False, code_filter: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT po.id, po.code, po.total_amount, po.status, po.expected_date, po.note, po.created_at,
                   s.name AS supplier_name, u.fullname AS creator_name
            FROM purchase_orders po
            JOIN suppliers s ON po.supplier_id = s.id
            JOIN users u ON po.user_id = u.id
        """
        clauses: list[str] = []
        params: list[Any] = []
        if receivable_only:
            clauses.append("po.status = 'sent'")
        if code_filter:
            clauses.append("po.code = %s")
            params.append(code_filter)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY po.created_at DESC, po.id DESC"
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()
        if not rows:
            return []

        ids = [r['id'] for r in rows]
        ph = ','.join(['%s'] * len(ids))
        cur.execute(
            f"""
            SELECT d.purchase_order_id, p.code AS product_code, d.quantity, d.unit_price
            FROM purchase_order_details d
            JOIN products p ON d.product_id = p.id
            WHERE d.purchase_order_id IN ({ph})
            ORDER BY d.id
            """,
            tuple(ids),
        )
        items_map: dict[int, list[dict[str, Any]]] = {}
        for d in cur.fetchall():
            items_map.setdefault(d['purchase_order_id'], []).append({
                'productId': d['product_code'],
                'qty': int(d['quantity']),
                'unitPrice': _to_int(d['unit_price']),
            })

        result: list[dict[str, Any]] = []
        for r in rows:
            po: dict[str, Any] = {
                'id': r['code'],
                'date': _iso_date(r['created_at']),
                'supplier': r['supplier_name'],
                'items': items_map.get(r['id'], []),
                'total': _to_int(r['total_amount']),
                'status': r['status'],
                'createdBy': r['creator_name'],
            }
            if r.get('expected_date'):
                po['expectedDate'] = _iso_date(r['expected_date'])
            if r.get('note'):
                po['note'] = r['note']
            result.append(po)
        return result

    def list_purchase_orders(self, receivable_only: bool = False) -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            return self._fetch_purchase_orders(cur, receivable_only=receivable_only)

    def create_purchase_order(
        self,
        supplier_name: str,
        items: list[dict[str, Any]],
        status: str,
        actor_name: str,
        expected_date: str | None = None,
        note: str | None = None,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if not supplier_name:
            return None, 'Vui lòng chọn nhà cung cấp.', 400
        if not isinstance(items, list) or not items:
            return None, 'Đơn đặt hàng phải có ít nhất 1 sản phẩm.', 400
        if status not in ('draft', 'sent'):
            return None, 'Trạng thái khởi tạo chỉ có thể là draft hoặc sent.', 400

        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM suppliers WHERE name = %s", (supplier_name,))
            sup = cur.fetchone()
            if not sup:
                return None, f"Không tìm thấy nhà cung cấp '{supplier_name}'.", 404

            user_row = self._get_user_row_by_code_or_name(cur, name=actor_name)
            if not user_row:
                return None, 'Không tìm thấy thông tin người tạo.', 404

            clean_items: list[tuple[int, str, int, int]] = []
            for line in items:
                pcode = line.get('productId')
                cur.execute("SELECT id, code FROM products WHERE code = %s", (pcode,))
                prod = cur.fetchone()
                if not prod:
                    return None, f'Không tìm thấy sản phẩm {pcode}.', 404
                try:
                    qty = int(line.get('qty', 0))
                    unit_price = int(float(line.get('unitPrice', 0)))
                except (TypeError, ValueError):
                    return None, 'Số lượng hoặc đơn giá nhập không hợp lệ.', 400
                if qty <= 0 or unit_price < 0:
                    return None, 'Số lượng phải > 0 và đơn giá >= 0.', 400
                clean_items.append((int(prod['id']), prod['code'], qty, unit_price))

            total = sum(qty * unit_price for _, _, qty, unit_price in clean_items)
            po_code = self._next_code(cur, 'purchase_orders', 'DDH')
            now = datetime.now()
            cur.execute(
                """
                INSERT INTO purchase_orders (code, user_id, supplier_id, total_amount, status, expected_date, note, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (po_code, user_row['id'], sup['id'], total, status, expected_date or None, note or None, now),
            )
            po_db_id = cur.lastrowid
            for prod_db_id, _, qty, unit_price in clean_items:
                cur.execute(
                    """
                    INSERT INTO purchase_order_details (purchase_order_id, product_id, quantity, unit_price)
                    VALUES (%s, %s, %s, %s)
                    """,
                    (po_db_id, prod_db_id, qty, unit_price),
                )

            created = self._fetch_purchase_orders(cur, code_filter=po_code)[0]
            return created, None, 201

    def update_purchase_order_status(
        self,
        po_code: str,
        new_status: str,
        actor_name: str,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if new_status not in ('draft', 'sent', 'received', 'cancelled'):
            return None, 'Trạng thái đơn đặt hàng không hợp lệ.', 400

        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id, code, supplier_id, total_amount, status FROM purchase_orders WHERE code = %s FOR UPDATE", (po_code,))
            po = cur.fetchone()
            if not po:
                return None, 'Không tìm thấy đơn đặt hàng.', 404

            if new_status == 'received' and po['status'] != 'received':
                cur.execute(
                    """
                    SELECT d.product_id, d.quantity, d.unit_price, p.code AS product_code
                    FROM purchase_order_details d
                    JOIN products p ON d.product_id = p.id
                    WHERE d.purchase_order_id = %s
                    """,
                    (po['id'],),
                )
                details = cur.fetchall()
                user_row = self._get_user_row_by_code_or_name(cur, name=actor_name)
                if not user_row:
                    return None, 'Không tìm thấy thông tin người nhận.', 404

                for d in details:
                    cur.execute(
                        "UPDATE products SET stock_quantity = stock_quantity + %s WHERE id = %s",
                        (int(d['quantity']), d['product_id']),
                    )

                rec_code = self._next_code(cur, 'stock_in_receipts', 'NH')
                cur.execute(
                    """
                    INSERT INTO stock_in_receipts (code, user_id, supplier_id, purchase_order_id, total_amount, status, note, created_at)
                    VALUES (%s, %s, %s, %s, %s, 'completed', %s, %s)
                    """,
                    (rec_code, user_row['id'], po['supplier_id'], po['id'], po['total_amount'], f"Nhập từ đơn đặt hàng {po['code']}", datetime.now()),
                )
                rec_id = cur.lastrowid
                for d in details:
                    cur.execute(
                        """
                        INSERT INTO stock_in_items (receipt_id, product_id, quantity, ordered_qty, unit_price)
                        VALUES (%s, %s, %s, %s, %s)
                        """,
                        (rec_id, d['product_id'], d['quantity'], d['quantity'], d['unit_price']),
                    )

            cur.execute("UPDATE purchase_orders SET status = %s WHERE id = %s", (new_status, po['id']))
            return self._fetch_purchase_orders(cur, code_filter=po_code)[0], None, 200

    def receive_purchase_order(
        self,
        po_code: str,
        items_payload: list[dict[str, Any]],
        actor_name: str,
        note: str = '',
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if not isinstance(items_payload, list):
            return None, 'Danh sách sản phẩm thực nhận không hợp lệ.', 400

        qty_by_pid: dict[str, Any] = {
            row.get('productId'): row.get('actualQty')
            for row in items_payload
            if isinstance(row, dict)
        }

        with self._connection(write=True) as (_, cur):
            cur.execute(
                "SELECT id, code, supplier_id, status FROM purchase_orders WHERE code = %s FOR UPDATE",
                (po_code,),
            )
            po = cur.fetchone()
            if not po:
                return None, 'Không tìm thấy đơn đặt hàng.', 404
            if po['status'] != 'sent':
                return None, 'Chỉ có thể nhận hàng cho đơn đặt hàng đang ở trạng thái Đã gửi.', 400

            user_row = self._get_user_row_by_code_or_name(cur, name=actor_name)
            if not user_row:
                return None, 'Không tìm thấy thông tin người nhận.', 404

            cur.execute(
                """
                SELECT d.product_id, d.quantity, d.unit_price, p.code AS product_code
                FROM purchase_order_details d
                JOIN products p ON d.product_id = p.id
                WHERE d.purchase_order_id = %s
                ORDER BY d.id
                """,
                (po['id'],),
            )
            po_lines = cur.fetchall()
            targets: list[tuple[int, str, int, int, int]] = []
            for line in po_lines:
                pcode = line['product_code']
                raw_qty = qty_by_pid.get(pcode, line['quantity'])
                if isinstance(raw_qty, bool) or isinstance(raw_qty, float) and not raw_qty.is_integer():
                    return None, 'Số lượng thực nhận phải là số nguyên >= 0.', 400
                try:
                    actual_qty = int(raw_qty)
                except (TypeError, ValueError):
                    return None, 'Số lượng thực nhận phải là số nguyên >= 0.', 400
                if isinstance(raw_qty, str) and not raw_qty.strip().lstrip('+-').isdigit():
                    return None, 'Số lượng thực nhận phải là số nguyên >= 0.', 400
                if actual_qty < 0:
                    return None, 'Số lượng thực nhận phải >= 0.', 400
                targets.append((int(line['product_id']), pcode, actual_qty, _to_int(line['unit_price']), int(line['quantity'])))

            if sum(actual_qty for _, _, actual_qty, _, _ in targets) <= 0:
                return None, 'Phải có ít nhất 1 sản phẩm có số lượng thực nhận > 0.', 400

            for prod_db_id, _, actual_qty, _, _ in targets:
                cur.execute(
                    "UPDATE products SET stock_quantity = stock_quantity + %s WHERE id = %s",
                    (actual_qty, prod_db_id),
                )

            rec_code = self._next_code(cur, 'stock_in_receipts', 'NH')
            receipt_total = sum(actual_qty * price for _, _, actual_qty, price, _ in targets)
            clean_note = note.strip() or f"Nhập từ đơn đặt hàng {po['code']}"
            cur.execute(
                """
                INSERT INTO stock_in_receipts (code, user_id, supplier_id, purchase_order_id, total_amount, status, note, created_at)
                VALUES (%s, %s, %s, %s, %s, 'completed', %s, %s)
                """,
                (rec_code, user_row['id'], po['supplier_id'], po['id'], receipt_total, clean_note, datetime.now()),
            )
            rec_id = cur.lastrowid
            for prod_db_id, _, actual_qty, price, ordered_qty in targets:
                cur.execute(
                    """
                    INSERT INTO stock_in_items (receipt_id, product_id, quantity, ordered_qty, unit_price)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (rec_id, prod_db_id, actual_qty, ordered_qty, price),
                )

            cur.execute("UPDATE purchase_orders SET status = 'received' WHERE id = %s", (po['id'],))
            updated_po = self._fetch_purchase_orders(cur, code_filter=po_code)[0]
            receipts = self._fetch_stock_in(cur)
            created_receipt = next(r for r in receipts if r['id'] == rec_code)
            return {'order': updated_po, 'receipt': created_receipt}, None, 200

    # --- Stocktaking ---

    def _fetch_stocktaking(self, cur: Any, code_filter: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT s.id, s.code, s.title, s.status, s.scheduled_date,
                   s.submitted_by, s.submitted_at, s.confirmed_by, s.confirmed_at,
                   s.review_note, s.created_at, u.fullname AS creator_name
            FROM stocktaking_sessions s
            JOIN users u ON s.user_id = u.id
        """
        params: list[Any] = []
        if code_filter:
            sql += " WHERE s.code = %s"
            params.append(code_filter)
        sql += " ORDER BY s.created_at DESC, s.id DESC"
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()
        if not rows:
            return []

        ids = [r['id'] for r in rows]
        ph = ','.join(['%s'] * len(ids))
        cur.execute(
            f"""
            SELECT si.session_id, p.code AS product_code, si.system_qty, si.actual_qty, si.note
            FROM stocktaking_items si
            JOIN products p ON si.product_id = p.id
            WHERE si.session_id IN ({ph})
            ORDER BY si.id
            """,
            tuple(ids),
        )
        items_map: dict[int, list[dict[str, Any]]] = {}
        for d in cur.fetchall():
            entry: dict[str, Any] = {
                'productId': d['product_code'],
                'systemQty': int(d['system_qty']),
                'actualQty': int(d['actual_qty']) if d['actual_qty'] is not None else None,
            }
            if d.get('note'):
                entry['note'] = d['note']
            items_map.setdefault(d['session_id'], []).append(entry)

        result: list[dict[str, Any]] = []
        for r in rows:
            sess: dict[str, Any] = {
                'id': r['code'],
                'date': _iso_date(r['created_at']),
                'title': r['title'],
                'createdBy': r['creator_name'],
                'status': r['status'],
                'items': items_map.get(r['id'], []),
            }
            if r.get('scheduled_date'):
                sess['scheduledDate'] = _iso_date(r['scheduled_date'])
            if r.get('submitted_by'):
                sess['submittedBy'] = r['submitted_by']
            if r.get('submitted_at'):
                sess['submittedAt'] = _iso_dt(r['submitted_at'])
            if r.get('confirmed_by'):
                sess['confirmedBy'] = r['confirmed_by']
            if r.get('confirmed_at'):
                sess['confirmedAt'] = _iso_dt(r['confirmed_at'])
            if r.get('review_note'):
                sess['reviewNote'] = r['review_note']
            result.append(sess)
        return result

    def list_stocktaking(self) -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            return self._fetch_stocktaking(cur)

    def create_stocktaking(
        self,
        title: str,
        product_codes: list[str],
        actor_name: str,
        scheduled_date: str | None = None,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if not title:
            return None, 'Tiêu đề phiên kiểm kho không được để trống.', 400
        if not isinstance(product_codes, list) or not product_codes:
            return None, 'Vui lòng chọn ít nhất 1 sản phẩm để kiểm.', 400

        with self._connection(write=True) as (_, cur):
            user_row = self._get_user_row_by_code_or_name(cur, name=actor_name)
            if not user_row:
                return None, 'Không tìm thấy thông tin người tạo.', 404

            seen: set[str] = set()
            targets: list[tuple[int, int]] = []
            for pcode in product_codes:
                if pcode in seen:
                    continue
                cur.execute("SELECT id, stock_quantity FROM products WHERE code = %s", (pcode,))
                prod = cur.fetchone()
                if not prod:
                    return None, f'Không tìm thấy sản phẩm {pcode}.', 404
                seen.add(pcode)
                targets.append((int(prod['id']), int(prod['stock_quantity'])))

            kk_code = self._next_code(cur, 'stocktaking_sessions', 'KK')
            now = datetime.now()
            sched = scheduled_date or now.strftime('%Y-%m-%d')
            cur.execute(
                """
                INSERT INTO stocktaking_sessions (code, title, user_id, status, scheduled_date, created_at)
                VALUES (%s, %s, %s, 'pending', %s, %s)
                """,
                (kk_code, title, user_row['id'], sched, now),
            )
            sess_id = cur.lastrowid
            for prod_db_id, stock_qty in targets:
                cur.execute(
                    """
                    INSERT INTO stocktaking_items (session_id, product_id, system_qty, actual_qty)
                    VALUES (%s, %s, %s, NULL)
                    """,
                    (sess_id, prod_db_id, stock_qty),
                )
            return self._fetch_stocktaking(cur, code_filter=kk_code)[0], None, 201

    def save_stocktaking(
        self,
        session_code: str,
        items_payload: list[dict[str, Any]],
        actor_name: str,
        action: str = 'save',
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if action not in ('save', 'submit'):
            return None, 'Hành động lưu kiểm kho không hợp lệ.', 400
        if not isinstance(items_payload, list):
            return None, 'Danh sách kiểm kê không hợp lệ.', 400

        actual_by_pid: dict[str, int | None] = {}
        note_by_pid: dict[str, str] = {}
        for row in items_payload:
            if not isinstance(row, dict):
                continue
            pid = row.get('productId')
            val = row.get('actualQty')
            if val is None or val == '':
                actual_by_pid[pid] = None
            else:
                if isinstance(val, bool) or isinstance(val, float) and not val.is_integer():
                    return None, 'Số lượng thực tế phải là số nguyên.', 400
                try:
                    parsed = int(val)
                except (TypeError, ValueError):
                    return None, 'Số lượng thực tế phải là số nguyên.', 400
                if parsed < 0:
                    return None, 'Số lượng thực tế phải >= 0.', 400
                actual_by_pid[pid] = parsed
            if 'note' in row:
                note_by_pid[pid] = str(row.get('note') or '').strip()

        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id, status FROM stocktaking_sessions WHERE code = %s FOR UPDATE", (session_code,))
            sess = cur.fetchone()
            if not sess:
                return None, 'Không tìm thấy phiên kiểm kho.', 404
            if sess['status'] == 'completed':
                return None, 'Phiên kiểm kho đã hoàn tất, không thể chỉnh sửa.', 400

            cur.execute(
                """
                SELECT si.id, si.actual_qty, si.note, p.code AS product_code
                FROM stocktaking_items si
                JOIN products p ON si.product_id = p.id
                WHERE si.session_id = %s
                """,
                (sess['id'],),
            )
            db_items = cur.fetchall()
            for item in db_items:
                pcode = item['product_code']
                new_actual = actual_by_pid[pcode] if pcode in actual_by_pid else item['actual_qty']
                new_note = (note_by_pid[pcode] or None) if pcode in note_by_pid else item['note']
                if pcode in actual_by_pid or pcode in note_by_pid:
                    cur.execute(
                        "UPDATE stocktaking_items SET actual_qty = %s, note = %s WHERE id = %s",
                        (new_actual, new_note, item['id']),
                    )
                    item['actual_qty'] = new_actual

            if action == 'submit':
                if any(item['actual_qty'] is None for item in db_items):
                    return None, 'Vui lòng nhập đầy đủ số lượng thực tế trước khi gửi duyệt.', 400
                cur.execute(
                    """
                    UPDATE stocktaking_sessions
                    SET status = 'pending_approval', submitted_by = %s, submitted_at = %s, review_note = NULL
                    WHERE id = %s
                    """,
                    (actor_name, datetime.now(), sess['id']),
                )
            else:
                cur.execute(
                    "UPDATE stocktaking_sessions SET status = 'in_progress' WHERE id = %s",
                    (sess['id'],),
                )

            return self._fetch_stocktaking(cur, code_filter=session_code)[0], None, 200

    def review_stocktaking(
        self,
        session_code: str,
        action: str,
        reviewer_name: str,
        review_note: str = '',
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if action not in ('approve', 'reject'):
            return None, 'Hành động duyệt kiểm kho không hợp lệ.', 400

        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id, status FROM stocktaking_sessions WHERE code = %s FOR UPDATE", (session_code,))
            sess = cur.fetchone()
            if not sess:
                return None, 'Không tìm thấy phiên kiểm kho.', 404
            if sess['status'] == 'completed':
                return None, 'Phiên kiểm kho đã hoàn tất trước đó.', 400

            if action == 'approve':
                cur.execute(
                    "SELECT product_id, actual_qty FROM stocktaking_items WHERE session_id = %s",
                    (sess['id'],),
                )
                items = cur.fetchall()
                if any(item['actual_qty'] is None for item in items):
                    return None, 'Vui lòng nhập đầy đủ số lượng thực tế trước khi chốt kiểm kê.', 400
                for item in items:
                    cur.execute(
                        "UPDATE products SET stock_quantity = %s WHERE id = %s",
                        (int(item['actual_qty']), item['product_id']),
                    )
                cur.execute(
                    """
                    UPDATE stocktaking_sessions
                    SET status = 'completed', confirmed_by = %s, confirmed_at = %s, review_note = %s
                    WHERE id = %s
                    """,
                    (reviewer_name, datetime.now(), review_note.strip() or None, sess['id']),
                )
            else:
                cur.execute(
                    """
                    UPDATE stocktaking_sessions
                    SET status = 'in_progress', review_note = %s
                    WHERE id = %s
                    """,
                    (review_note.strip() or 'Quản lý yêu cầu kiểm đếm lại.', sess['id']),
                )

            return self._fetch_stocktaking(cur, code_filter=session_code)[0], None, 200

    # --- Discrepancy Reports ---

    def _fetch_discrepancies(self, cur: Any, code_filter: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT d.code, d.location, d.system_qty, d.actual_qty, d.diff, d.reason, d.note,
                   d.status, d.created_at, p.code AS product_code,
                   rep.fullname AS reporter_name, rev.fullname AS reviewer_name
            FROM discrepancy_reports d
            JOIN products p ON d.product_id = p.id
            JOIN users rep ON d.reported_by = rep.id
            LEFT JOIN users rev ON d.reviewed_by = rev.id
        """
        params: list[Any] = []
        if code_filter:
            sql += " WHERE d.code = %s"
            params.append(code_filter)
        sql += " ORDER BY d.created_at DESC, d.id DESC"
        cur.execute(sql, tuple(params))
        result: list[dict[str, Any]] = []
        for r in cur.fetchall():
            item: dict[str, Any] = {
                'id': r['code'],
                'date': _iso_date(r['created_at']),
                'reportedBy': r['reporter_name'],
                'productId': r['product_code'],
                'location': r.get('location') or '',
                'systemQty': int(r['system_qty']),
                'actualQty': int(r['actual_qty']),
                'diff': int(r['diff']),
                'reason': r['reason'],
                'status': r['status'],
            }
            if r.get('note'):
                item['note'] = r['note']
            if r.get('reviewer_name'):
                item['reviewedBy'] = r['reviewer_name']
            result.append(item)
        return result

    def list_discrepancies(self) -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            return self._fetch_discrepancies(cur)

    def create_discrepancy(
        self,
        product_code: str,
        actual_qty_raw: Any,
        reason: str,
        location: str,
        note: str,
        reporter_name: str,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if not product_code or actual_qty_raw is None or actual_qty_raw == '':
            return None, 'Vui lòng chọn sản phẩm và nhập số lượng thực tế.', 400
        if not reason:
            return None, 'Vui lòng chọn lý do lệch kho.', 400
        try:
            actual_qty = int(actual_qty_raw)
        except (TypeError, ValueError):
            return None, 'Số lượng thực tế không hợp lệ.', 400
        if actual_qty < 0:
            return None, 'Số lượng thực tế phải >= 0.', 400

        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id, stock_quantity FROM products WHERE code = %s", (product_code,))
            prod = cur.fetchone()
            if not prod:
                return None, 'Không tìm thấy sản phẩm.', 404
            user_row = self._get_user_row_by_code_or_name(cur, name=reporter_name)
            if not user_row:
                return None, 'Không tìm thấy thông tin nhân viên báo cáo.', 404

            system_qty = int(prod['stock_quantity'])
            diff = actual_qty - system_qty
            lk_code = self._next_code(cur, 'discrepancy_reports', 'LK')
            cur.execute(
                """
                INSERT INTO discrepancy_reports
                (code, product_id, reported_by, location, system_qty, actual_qty, diff, reason, note, status, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'pending', %s)
                """,
                (lk_code, prod['id'], user_row['id'], location.strip(), system_qty, actual_qty, diff, reason, note.strip() or None, datetime.now()),
            )
            return self._fetch_discrepancies(cur, code_filter=lk_code)[0], None, 201

    def update_discrepancy_status(
        self,
        report_code: str,
        new_status: str,
        reviewer_name: str,
        note: str = '',
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if new_status not in ('reviewed', 'resolved', 'rejected'):
            return None, 'Trạng thái báo cáo lệch kho không hợp lệ.', 400

        with self._connection(write=True) as (_, cur):
            cur.execute(
                "SELECT id, product_id, actual_qty, status, note FROM discrepancy_reports WHERE code = %s FOR UPDATE",
                (report_code,),
            )
            rep = cur.fetchone()
            if not rep:
                return None, 'Không tìm thấy báo cáo lệch kho.', 404

            rev_user = self._get_user_row_by_code_or_name(cur, name=reviewer_name)
            if not rev_user:
                return None, 'Không tìm thấy thông tin quản lý duyệt.', 404

            if new_status == 'resolved' and rep['status'] != 'resolved':
                cur.execute(
                    "UPDATE products SET stock_quantity = %s WHERE id = %s",
                    (int(rep['actual_qty']), rep['product_id']),
                )

            final_note = note.strip() if note.strip() else rep.get('note')
            cur.execute(
                """
                UPDATE discrepancy_reports
                SET status = %s, reviewed_by = %s, note = %s
                WHERE id = %s
                """,
                (new_status, rev_user['id'], final_note, rep['id']),
            )
            return self._fetch_discrepancies(cur, code_filter=report_code)[0], None, 200

    # --- Employees ---

    @staticmethod
    def _map_employee(row: dict[str, Any]) -> dict[str, Any]:
        return {
            'id': row['code'],
            'name': row['fullname'],
            'username': row['username'],
            'phone': row.get('phone') or '',
            'role': _role_to_api(row['role_name']),
            'status': row.get('status') or 'active',
            'joinDate': _iso_date(row.get('join_date') or row.get('created_at')),
            'email': row.get('email') or '',
        }

    def list_employees(self) -> list[dict[str, Any]]:
        with self._connection() as (_, cur):
            cur.execute(
                """
                SELECT u.code, u.username, u.fullname, u.phone, u.email, u.status, u.join_date, u.created_at,
                       r.name AS role_name
                FROM users u
                JOIN roles r ON u.role_id = r.id
                ORDER BY u.id
                """
            )
            return [self._map_employee(r) for r in cur.fetchall()]

    def create_employee(self, data: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None, int]:
        name = str(data.get('name') or '').strip()
        username = str(data.get('username') or '').strip()
        role = str(data.get('role') or 'staff')
        status = str(data.get('status') or 'active')
        password = str(data.get('password') or '')

        if not name or not username:
            return None, 'Họ tên và username không được để trống.', 400
        if role not in ('manager', 'staff'):
            return None, 'Vai trò không hợp lệ.', 400
        if status not in ('active', 'inactive'):
            return None, 'Trạng thái không hợp lệ.', 400
        if password and len(password) < 4:
            return None, 'Mật khẩu phải có ít nhất 4 ký tự.', 400

        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM users WHERE username = %s", (username,))
            if cur.fetchone():
                return None, f"Username '{username}' đã tồn tại.", 409

            cur.execute("SELECT id FROM roles WHERE name = %s", (_role_to_db(role),))
            role_row = cur.fetchone()
            if not role_row:
                return None, 'Không tìm thấy vai trò trong hệ thống.', 500

            emp_code = self._next_code(cur, 'users', 'E')
            today = date.today()
            cur.execute(
                """
                INSERT INTO users (code, username, password, fullname, phone, email, role_id, status, join_date, avatar, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    emp_code,
                    username,
                    generate_password_hash(password or '123456'),
                    name,
                    str(data.get('phone') or '').strip(),
                    str(data.get('email') or '').strip(),
                    role_row['id'],
                    status,
                    today,
                    _initials(name),
                    datetime.now(),
                ),
            )
            cur.execute(
                """
                SELECT u.code, u.username, u.fullname, u.phone, u.email, u.status, u.join_date, u.created_at,
                       r.name AS role_name
                FROM users u
                JOIN roles r ON u.role_id = r.id
                WHERE u.code = %s
                """,
                (emp_code,),
            )
            return self._map_employee(cur.fetchone()), None, 201

    def update_employee(self, emp_code: str, data: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute(
                """
                SELECT u.*, r.name AS role_name
                FROM users u
                JOIN roles r ON u.role_id = r.id
                WHERE u.code = %s
                """,
                (emp_code,),
            )
            emp = cur.fetchone()
            if not emp:
                return None, 'Không tìm thấy nhân viên.', 404

            name = str(data.get('name') if 'name' in data else emp['fullname']).strip()
            username = str(data.get('username') if 'username' in data else emp['username']).strip()
            role = str(data.get('role') if 'role' in data else _role_to_api(emp['role_name']))
            status = str(data.get('status') if 'status' in data else emp['status'])

            if not name or not username:
                return None, 'Họ tên và username không được để trống.', 400
            if role not in ('manager', 'staff') or status not in ('active', 'inactive'):
                return None, 'Vai trò hoặc trạng thái không hợp lệ.', 400

            cur.execute("SELECT id FROM users WHERE username = %s AND id != %s", (username, emp['id']))
            if cur.fetchone():
                return None, f"Username '{username}' đã tồn tại.", 409

            cur.execute("SELECT id FROM roles WHERE name = %s", (_role_to_db(role),))
            role_row = cur.fetchone()

            cur.execute(
                """
                UPDATE users
                SET fullname = %s, username = %s, phone = %s, email = %s, role_id = %s, status = %s, avatar = %s
                WHERE id = %s
                """,
                (
                    name,
                    username,
                    str(data.get('phone', emp.get('phone') or '')).strip(),
                    str(data.get('email', emp.get('email') or '')).strip(),
                    role_row['id'],
                    status,
                    _initials(name),
                    emp['id'],
                ),
            )
            cur.execute(
                """
                SELECT u.code, u.username, u.fullname, u.phone, u.email, u.status, u.join_date, u.created_at,
                       r.name AS role_name
                FROM users u
                JOIN roles r ON u.role_id = r.id
                WHERE u.id = %s
                """,
                (emp['id'],),
            )
            return self._map_employee(cur.fetchone()), None, 200

    def toggle_employee_status(self, emp_code: str) -> tuple[dict[str, Any] | None, str | None, int]:
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id, status FROM users WHERE code = %s", (emp_code,))
            emp = cur.fetchone()
            if not emp:
                return None, 'Không tìm thấy nhân viên.', 404
            new_status = 'inactive' if emp['status'] == 'active' else 'active'
            cur.execute("UPDATE users SET status = %s WHERE id = %s", (new_status, emp['id']))
            cur.execute(
                """
                SELECT u.code, u.username, u.fullname, u.phone, u.email, u.status, u.join_date, u.created_at,
                       r.name AS role_name
                FROM users u
                JOIN roles r ON u.role_id = r.id
                WHERE u.id = %s
                """,
                (emp['id'],),
            )
            return self._map_employee(cur.fetchone()), None, 200

    def reset_employee_password(self, emp_code: str, new_pw: str) -> tuple[bool, str | None, int]:
        if len(new_pw) < 4:
            return False, 'Mật khẩu mới phải ít nhất 4 ký tự.', 400
        with self._connection(write=True) as (_, cur):
            cur.execute("SELECT id FROM users WHERE code = %s", (emp_code,))
            emp = cur.fetchone()
            if not emp:
                return False, 'Không tìm thấy nhân viên.', 404
            cur.execute("UPDATE users SET password = %s WHERE id = %s", (generate_password_hash(new_pw), emp['id']))
            return True, None, 200

    # --- Dashboard & Reports aggregations ---

    def _compute_analytics(self, cur: Any, products: list[dict[str, Any]], orders: list[dict[str, Any]]) -> dict[str, Any]:
        today = date.today()
        today_str = today.isoformat()
        month_prefix = today_str[:7]
        cost_map = {p['id']: p['buyPrice'] for p in products}

        def order_cost(o: dict[str, Any]) -> int:
            return sum(cost_map.get(i['productId'], 0) * i['qty'] for i in o['items'])

        today_orders_list = [o for o in orders if o['date'] == today_str]
        today_rev = sum(o['total'] for o in today_orders_list)
        today_cost = sum(order_cost(o) for o in today_orders_list)
        month_rev = sum(o['total'] for o in orders if o['date'].startswith(month_prefix))

        # 7-day rolling revenue
        day_buckets: list[dict[str, Any]] = []
        for offset in range(-6, 1):
            d = today + timedelta(days=offset)
            d_iso = d.isoformat()
            d_orders = [o for o in orders if o['date'] == d_iso]
            day_buckets.append({
                'date': f'{d.day}/{d.month}',
                'isoDate': d_iso,
                'revenue': sum(o['total'] for o in d_orders),
                'orders': len(d_orders),
                'cost': sum(order_cost(o) for o in d_orders),
            })

        # Monthly revenue for current year (last 7 months up to current month, or 1..12)
        year_prefix = f'{today.year}-'
        month_buckets: list[dict[str, Any]] = []
        start_month = max(1, today.month - 6)
        for m in range(start_month, today.month + 1):
            mk = f'{year_prefix}{m:02d}'
            m_orders = [o for o in orders if o['date'].startswith(mk)]
            month_buckets.append({
                'month': f'T{m}',
                'revenue': sum(o['total'] for o in m_orders),
                'cost': sum(order_cost(o) for o in m_orders),
            })

        # Weekday revenue (Mon..Sun of current week)
        monday = today - timedelta(days=today.weekday())
        weekday_labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
        week_buckets: list[dict[str, Any]] = []
        for idx, lbl in enumerate(weekday_labels):
            d_iso = (monday + timedelta(days=idx)).isoformat()
            w_orders = [o for o in orders if o['date'] == d_iso]
            week_buckets.append({
                'label': lbl,
                'revenue': sum(o['total'] for o in w_orders),
                'cost': sum(order_cost(o) for o in w_orders),
                'orders': len(w_orders),
            })

        # Top products aggregated from real sale orders
        prod_stats: dict[str, dict[str, Any]] = {}
        for o in orders:
            for item in o['items']:
                pid = item['productId']
                entry = prod_stats.setdefault(pid, {
                    'id': pid,
                    'name': item['name'],
                    'sold': 0,
                    'revenue': 0,
                    'cost': 0,
                    'avgSold': 0.0,
                })
                entry['sold'] += item['qty']
                entry['revenue'] += item['qty'] * item['price']
                entry['cost'] += cost_map.get(pid, 0) * item['qty']
        top_products = sorted(prod_stats.values(), key=lambda x: x['sold'], reverse=True)
        for tp in top_products:
            tp['avgSold'] = round(tp['sold'] / 7.0, 1)

        return {
            'todayRevenue': today_rev,
            'monthRevenue': month_rev,
            'todayOrders': len(today_orders_list),
            'todayCost': today_cost,
            'todayProfit': today_rev - today_cost,
            'revenueByDay': day_buckets,
            'revenueByMonth': month_buckets,
            'revenueByWeek': week_buckets,
            'topProducts': top_products,
        }

    def get_dashboard_data(self, user: dict[str, Any]) -> dict[str, Any]:
        products = self.list_products()
        with self._connection() as (_, cur):
            if user.get('role') == 'staff':
                staff_orders = self._fetch_orders(cur, cashier_filter_name=user['name'])
                staff_receipts = self._fetch_stock_in(cur, creator_filter=user['name'])
                today_str = date.today().isoformat()
                my_today_orders = sum(1 for o in staff_orders if o['date'] == today_str)
                low_stock_count = sum(1 for p in products if p['stock'] <= p['minStock'])
                cur.execute("SELECT COUNT(*) AS cnt FROM stocktaking_sessions WHERE status IN ('pending', 'in_progress')")
                open_kk = int(cur.fetchone()['cnt'])
                return {
                    'kpis': {
                        'todayRevenue': 0,
                        'monthRevenue': 0,
                        'todayOrders': my_today_orders,
                        'todayCost': 0,
                        'todayProfit': 0,
                        'inventoryValue': 0,
                    },
                    'staffMetrics': {
                        'myTodayOrders': my_today_orders,
                        'myTotalOrders': len(staff_orders),
                        'lowStockCount': low_stock_count,
                        'openStocktakingCount': open_kk,
                    },
                    'products': products,
                    'recentSales': staff_orders[:5],
                    'recentReceipts': staff_receipts[:3],
                    'revenueByDay': [],
                    'revenueByMonth': [],
                    'topProducts': [],
                }

            all_orders = self._fetch_orders(cur)
            all_receipts = self._fetch_stock_in(cur)
            analytics = self._compute_analytics(cur, products, all_orders)
            inventory_value = sum(p['stock'] * p['buyPrice'] for p in products)
            return {
                'kpis': {
                    'todayRevenue': analytics['todayRevenue'],
                    'monthRevenue': analytics['monthRevenue'],
                    'todayOrders': analytics['todayOrders'],
                    'todayCost': analytics['todayCost'],
                    'todayProfit': analytics['todayProfit'],
                    'inventoryValue': inventory_value,
                },
                'products': products,
                'recentSales': all_orders[:5],
                'recentReceipts': all_receipts[:3],
                'revenueByDay': analytics['revenueByDay'],
                'revenueByMonth': analytics['revenueByMonth'],
                'topProducts': analytics['topProducts'],
            }

    def get_reports_data(self) -> dict[str, Any]:
        products = self.list_products()
        with self._connection() as (_, cur):
            all_orders = self._fetch_orders(cur)
            stock_in = self._fetch_stock_in(cur)
            stock_out = self._fetch_stock_out(cur)
            analytics = self._compute_analytics(cur, products, all_orders)

        category_totals: dict[str, int] = {}
        for p in products:
            val = p['stock'] * p['sellPrice']
            category_totals[p['category']] = category_totals.get(p['category'], 0) + val
        total_cat_val = sum(category_totals.values()) or 1
        sorted_cats = sorted(category_totals.items(), key=lambda kv: kv[1], reverse=True)
        top_four = sorted_cats[:4]
        other_val = sum(v for _, v in sorted_cats[4:])
        cat_breakdown = [
            {'name': name, 'value': round(val * 100 / total_cat_val)}
            for name, val in top_four
        ]
        if other_val > 0:
            cat_breakdown.append({'name': 'Khác', 'value': max(1, 100 - sum(c['value'] for c in cat_breakdown))})

        return {
            'revenueByDay': analytics['revenueByDay'],
            'revenueByWeek': analytics['revenueByWeek'],
            'revenueByMonth': analytics['revenueByMonth'],
            'categoryBreakdown': cat_breakdown,
            'topProducts': analytics['topProducts'],
            'products': products,
            'saleOrders': all_orders,
            'stockInReceipts': stock_in,
            'stockOutReceipts': stock_out,
        }
