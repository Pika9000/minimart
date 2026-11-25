"""REST API controller with session-based RBAC for Mini Supermarket."""

from __future__ import annotations

from datetime import date
from typing import Any

from flask import Blueprint, current_app, jsonify, request, session
from werkzeug.security import generate_password_hash

from app.models.store import Store, _initials, _safe_employee

api_bp = Blueprint('api', __name__, url_prefix='/api')


def _store() -> Store:
    return current_app.store


def _json_body() -> dict[str, Any]:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _require_auth():
    user = session.get('user')
    if not user:
        return None, (jsonify({'error': 'Vui lòng đăng nhập.'}), 401)
    return user, None


def _require_manager():
    user, err = _require_auth()
    if err:
        return None, err
    if user.get('role') != 'manager':
        return None, (jsonify({'error': 'Bạn không có quyền quản lý để thực hiện thao tác này.'}), 403)
    return user, None


def _parse_product_payload(data: dict[str, Any], partial: bool = False) -> tuple[dict[str, Any] | None, str | None]:
    fields: dict[str, Any] = {}
    if not partial or 'name' in data:
        name = str(data.get('name') or '').strip()
        if not name:
            return None, 'Tên sản phẩm không được để trống.'
        fields['name'] = name

    if not partial or 'sku' in data:
        sku = str(data.get('sku') or '').strip()
        if not sku:
            return None, 'Mã SKU không được để trống.'
        fields['sku'] = sku

    for key, label in (
        ('buyPrice', 'Giá nhập'),
        ('sellPrice', 'Giá bán'),
        ('stock', 'Tồn kho'),
        ('minStock', 'Tồn tối thiểu'),
    ):
        if not partial or key in data:
            raw = data.get(key)
            if raw is None or raw == '':
                return None, f'{label} không được để trống.'
            try:
                val = int(float(raw))
            except (TypeError, ValueError):
                return None, f'{label} không hợp lệ.'
            if val < 0:
                return None, f'{label} phải >= 0.'
            fields[key] = val

    if not partial or 'category' in data:
        fields['category'] = str(data.get('category') or 'Thực phẩm').strip() or 'Thực phẩm'
    if not partial or 'unit' in data:
        fields['unit'] = str(data.get('unit') or 'cái').strip() or 'cái'
    if not partial or 'barcode' in data:
        fields['barcode'] = str(data.get('barcode') or '').strip()
    if not partial or 'expiry' in data:
        expiry = str(data.get('expiry') or '').strip()
        fields['expiry'] = expiry or None

    return fields, None


# --- Auth ---

@api_bp.route('/auth/login', methods=['POST'])
def login():
    data = _json_body()
    username = str(data.get('username') or '').strip()
    password = str(data.get('password') or '')
    if not username or not password:
        return jsonify({'error': 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.'}), 400

    user, err, status = _store().authenticate(username, password)
    if err:
        return jsonify({'error': err}), status

    session['user'] = user
    return jsonify({'ok': True, 'user': user})


@api_bp.route('/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'ok': True})


@api_bp.route('/auth/me', methods=['GET'])
def me():
    user, err = _require_auth()
    if err:
        return err
    return jsonify({'user': user})


@api_bp.route('/auth/change-password', methods=['POST'])
def change_password():
    user, err = _require_auth()
    if err:
        return err
    data = _json_body()
    current_pw = str(data.get('currentPassword') or '')
    new_pw = str(data.get('newPassword') or '')
    ok, msg, status = _store().change_own_password(user['id'], current_pw, new_pw)
    if not ok:
        return jsonify({'error': msg}), status
    return jsonify({'ok': True})


# --- Metadata, Dashboard & Reports ---

@api_bp.route('/meta', methods=['GET'])
def meta():
    _, err = _require_auth()
    if err:
        return err
    store = _store()
    return jsonify({
        'categories': store.data['categories'],
        'suppliers': store.data['suppliers'],
    })


@api_bp.route('/dashboard', methods=['GET'])
def dashboard():
    user, err = _require_auth()
    if err:
        return err
    return jsonify(_store().get_dashboard_data(user))


@api_bp.route('/reports', methods=['GET'])
def reports():
    _, err = _require_manager()
    if err:
        return err
    return jsonify(_store().get_reports_data())


# --- Products ---

@api_bp.route('/products', methods=['GET'])
def list_products():
    _, err = _require_auth()
    if err:
        return err

    items = _store().data['products']
    q = str(request.args.get('q') or '').strip().lower()
    category = str(request.args.get('category') or '').strip()
    stock_filter = str(request.args.get('stock') or '').strip()

    if q:
        items = [
            p for p in items
            if q in p['name'].lower() or q in p['sku'].lower() or q in p.get('barcode', '').lower()
        ]
    if category and category != 'Tất cả':
        items = [p for p in items if p['category'] == category]
    if stock_filter == 'out':
        items = [p for p in items if p['stock'] == 0]
    elif stock_filter == 'low':
        items = [p for p in items if 0 < p['stock'] <= p['minStock']]

    return jsonify(items)


@api_bp.route('/products', methods=['POST'])
def create_product():
    _, err = _require_manager()
    if err:
        return err

    fields, parse_err = _parse_product_payload(_json_body(), partial=False)
    if parse_err or not fields:
        return jsonify({'error': parse_err}), 400

    store = _store()
    new_product = {
        'id': store.next_id('P', store.data['products']),
        **fields,
    }
    if not new_product.get('barcode'):
        new_product['barcode'] = f"89348{int(new_product['id'][1:]):08d}"
    if new_product.get('expiry') is None:
        new_product.pop('expiry', None)

    store.data['products'].append(new_product)
    store.save()
    return jsonify(new_product), 201


@api_bp.route('/products/<product_id>', methods=['PUT'])
def update_product(product_id: str):
    _, err = _require_manager()
    if err:
        return err

    store = _store()
    product = store.find('products', product_id)
    if not product:
        return jsonify({'error': 'Không tìm thấy sản phẩm.'}), 404

    fields, parse_err = _parse_product_payload(_json_body(), partial=True)
    if parse_err or fields is None:
        return jsonify({'error': parse_err}), 400

    for k, v in fields.items():
        if k == 'expiry' and v is None:
            product.pop('expiry', None)
        else:
            product[k] = v

    store.save()
    return jsonify(product)


@api_bp.route('/products/<product_id>', methods=['DELETE'])
def delete_product(product_id: str):
    _, err = _require_manager()
    if err:
        return err

    store = _store()
    product = store.find('products', product_id)
    if not product:
        return jsonify({'error': 'Không tìm thấy sản phẩm.'}), 404

    store.data['products'].remove(product)
    store.save()
    return jsonify({'ok': True})


# --- Sales & Orders ---

@api_bp.route('/orders', methods=['GET'])
def list_orders():
    user, err = _require_auth()
    if err:
        return err
    orders = _store().data['saleOrders']
    if user['role'] == 'staff':
        orders = [o for o in orders if o['cashier'] == user['name']]
    return jsonify(orders)


@api_bp.route('/orders', methods=['POST'])
def create_order():
    user, err = _require_auth()
    if err:
        return err
    data = _json_body()
    order, msg, status = _store().create_order(
        items=data.get('items') or [],
        discount_raw=data.get('discount', 0),
        payment_method=str(data.get('paymentMethod') or 'cash'),
        cashier_name=user['name'],
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(order), status


# --- Stock History ---

@api_bp.route('/stock-history', methods=['GET'])
def stock_history():
    _, err = _require_auth()
    if err:
        return err
    store = _store()
    return jsonify({
        'stockInReceipts': store.data['stockInReceipts'],
        'stockOutReceipts': store.data['stockOutReceipts'],
    })


# --- Purchase Orders ---

@api_bp.route('/purchase-orders', methods=['GET'])
def list_purchase_orders():
    _, err = _require_manager()
    if err:
        return err
    return jsonify(_store().data['purchaseOrders'])


@api_bp.route('/purchase-orders', methods=['POST'])
def create_purchase_order():
    user, err = _require_manager()
    if err:
        return err

    data = _json_body()
    supplier = str(data.get('supplier') or '').strip()
    items = data.get('items')
    status = str(data.get('status') or 'sent')

    if not supplier:
        return jsonify({'error': 'Vui lòng chọn nhà cung cấp.'}), 400
    if not isinstance(items, list) or not items:
        return jsonify({'error': 'Đơn đặt hàng phải có ít nhất 1 sản phẩm.'}), 400
    if status not in ('draft', 'sent'):
        return jsonify({'error': 'Trạng thái khởi tạo chỉ có thể là draft hoặc sent.'}), 400

    store = _store()
    clean_items: list[dict[str, Any]] = []
    for line in items:
        pid = line.get('productId')
        if not store.find('products', pid):
            return jsonify({'error': f'Không tìm thấy sản phẩm {pid}.'}), 404
        try:
            qty = int(line.get('qty', 0))
            unit_price = int(float(line.get('unitPrice', 0)))
        except (TypeError, ValueError):
            return jsonify({'error': 'Số lượng hoặc đơn giá nhập không hợp lệ.'}), 400
        if qty <= 0 or unit_price < 0:
            return jsonify({'error': 'Số lượng phải > 0 và đơn giá >= 0.'}), 400
        clean_items.append({'productId': pid, 'qty': qty, 'unitPrice': unit_price})

    total = sum(i['qty'] * i['unitPrice'] for i in clean_items)
    new_po: dict[str, Any] = {
        'id': store.next_id('DDH', store.data['purchaseOrders']),
        'date': date.today().isoformat(),
        'supplier': supplier,
        'items': clean_items,
        'total': total,
        'status': status,
        'createdBy': user['name'],
    }
    if data.get('expectedDate'):
        new_po['expectedDate'] = str(data['expectedDate'])
    if data.get('note'):
        new_po['note'] = str(data['note'])

    store.data['purchaseOrders'].insert(0, new_po)
    store.save()
    return jsonify(new_po), 201


@api_bp.route('/purchase-orders/<po_id>/status', methods=['PATCH'])
def update_po_status(po_id: str):
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    po, msg, status = _store().update_purchase_order_status(
        po_id=po_id,
        new_status=str(data.get('status') or ''),
        actor_name=user['name'],
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(po)


# --- Stocktaking ---

@api_bp.route('/stocktaking', methods=['GET'])
def list_stocktaking():
    _, err = _require_manager()
    if err:
        return err
    return jsonify(_store().data['stocktakingSessions'])


@api_bp.route('/stocktaking', methods=['POST'])
def create_stocktaking():
    user, err = _require_manager()
    if err:
        return err

    data = _json_body()
    title = str(data.get('title') or '').strip()
    product_ids = data.get('productIds')
    if not title:
        return jsonify({'error': 'Tiêu đề phiên kiểm kho không được để trống.'}), 400
    if not isinstance(product_ids, list) or not product_ids:
        return jsonify({'error': 'Vui lòng chọn ít nhất 1 sản phẩm để kiểm.'}), 400

    store = _store()
    session_items: list[dict[str, Any]] = []
    seen: set[str] = set()
    for pid in product_ids:
        if pid in seen:
            continue
        product = store.find('products', pid)
        if not product:
            return jsonify({'error': f'Không tìm thấy sản phẩm {pid}.'}), 404
        seen.add(pid)
        session_items.append({'productId': pid, 'systemQty': product['stock'], 'actualQty': None})

    today_str = date.today().isoformat()
    new_session = {
        'id': store.next_id('KK', store.data['stocktakingSessions']),
        'date': today_str,
        'title': title,
        'createdBy': user['name'],
        'status': 'pending',
        'items': session_items,
        'scheduledDate': str(data.get('scheduledDate') or today_str),
    }
    store.data['stocktakingSessions'].insert(0, new_session)
    store.save()
    return jsonify(new_session), 201


@api_bp.route('/stocktaking/<session_id>', methods=['PUT'])
def save_stocktaking(session_id: str):
    _, err = _require_manager()
    if err:
        return err
    data = _json_body()
    sess, msg, status = _store().save_stocktaking(session_id, data.get('items') or [])
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(sess)


# --- Discrepancy Reports ---

@api_bp.route('/discrepancies', methods=['GET'])
def list_discrepancies():
    _, err = _require_auth()
    if err:
        return err
    return jsonify(_store().data['discrepancyReports'])


@api_bp.route('/discrepancies', methods=['POST'])
def create_discrepancy():
    user, err = _require_auth()
    if err:
        return err

    data = _json_body()
    pid = str(data.get('productId') or '').strip()
    reason = str(data.get('reason') or '').strip()
    if not pid or data.get('actualQty') is None or data.get('actualQty') == '':
        return jsonify({'error': 'Vui lòng chọn sản phẩm và nhập số lượng thực tế.'}), 400
    if not reason:
        return jsonify({'error': 'Vui lòng chọn lý do lệch kho.'}), 400

    store = _store()
    product = store.find('products', pid)
    if not product:
        return jsonify({'error': 'Không tìm thấy sản phẩm.'}), 404

    try:
        actual_qty = int(data.get('actualQty'))
    except (TypeError, ValueError):
        return jsonify({'error': 'Số lượng thực tế không hợp lệ.'}), 400
    if actual_qty < 0:
        return jsonify({'error': 'Số lượng thực tế phải >= 0.'}), 400

    system_qty = int(product['stock'])
    new_report: dict[str, Any] = {
        'id': store.next_id('LK', store.data['discrepancyReports']),
        'date': date.today().isoformat(),
        'reportedBy': user['name'],
        'productId': pid,
        'location': str(data.get('location') or '').strip(),
        'systemQty': system_qty,
        'actualQty': actual_qty,
        'diff': actual_qty - system_qty,
        'reason': reason,
        'status': 'pending',
    }
    if data.get('note'):
        new_report['note'] = str(data['note']).strip()

    store.data['discrepancyReports'].insert(0, new_report)
    store.save()
    return jsonify(new_report), 201


@api_bp.route('/discrepancies/<report_id>/status', methods=['PATCH'])
def update_discrepancy_status(report_id: str):
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    report, msg, status = _store().update_discrepancy_status(
        report_id=report_id,
        new_status=str(data.get('status') or ''),
        reviewer_name=user['name'],
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(report)


# --- Employees ---

@api_bp.route('/employees', methods=['GET'])
def list_employees():
    _, err = _require_manager()
    if err:
        return err
    return jsonify([_safe_employee(e) for e in _store().data['employees']])


@api_bp.route('/employees', methods=['POST'])
def create_employee():
    _, err = _require_manager()
    if err:
        return err

    data = _json_body()
    name = str(data.get('name') or '').strip()
    username = str(data.get('username') or '').strip()
    role = str(data.get('role') or 'staff')
    status = str(data.get('status') or 'active')
    password = str(data.get('password') or '')

    if not name or not username:
        return jsonify({'error': 'Họ tên và username không được để trống.'}), 400
    if role not in ('manager', 'staff'):
        return jsonify({'error': 'Vai trò không hợp lệ.'}), 400
    if status not in ('active', 'inactive'):
        return jsonify({'error': 'Trạng thái không hợp lệ.'}), 400
    if password and len(password) < 4:
        return jsonify({'error': 'Mật khẩu phải có ít nhất 4 ký tự.'}), 400

    store = _store()
    if store.find_employee_by_username(username):
        return jsonify({'error': f"Username '{username}' đã tồn tại."}), 409

    emp = {
        'id': store.next_id('E', store.data['employees']),
        'name': name,
        'username': username,
        'passwordHash': generate_password_hash(password or '123456'),
        'phone': str(data.get('phone') or '').strip(),
        'role': role,
        'status': status,
        'joinDate': date.today().isoformat(),
        'email': str(data.get('email') or '').strip(),
        'avatar': _initials(name),
    }
    store.data['employees'].append(emp)
    store.save()
    return jsonify(_safe_employee(emp)), 201


@api_bp.route('/employees/<emp_id>', methods=['PUT'])
def update_employee(emp_id: str):
    _, err = _require_manager()
    if err:
        return err

    store = _store()
    emp = store.find('employees', emp_id)
    if not emp:
        return jsonify({'error': 'Không tìm thấy nhân viên.'}), 404

    data = _json_body()
    name = str(data.get('name') if 'name' in data else emp['name']).strip()
    username = str(data.get('username') if 'username' in data else emp['username']).strip()
    role = str(data.get('role') if 'role' in data else emp['role'])
    status = str(data.get('status') if 'status' in data else emp['status'])

    if not name or not username:
        return jsonify({'error': 'Họ tên và username không được để trống.'}), 400
    if role not in ('manager', 'staff') or status not in ('active', 'inactive'):
        return jsonify({'error': 'Vai trò hoặc trạng thái không hợp lệ.'}), 400

    existing_user = store.find_employee_by_username(username)
    if existing_user and existing_user['id'] != emp_id:
        return jsonify({'error': f"Username '{username}' đã tồn tại."}), 409

    emp['name'] = name
    emp['username'] = username
    emp['phone'] = str(data.get('phone', emp.get('phone', ''))).strip()
    emp['email'] = str(data.get('email', emp.get('email', ''))).strip()
    emp['role'] = role
    emp['status'] = status
    emp['avatar'] = _initials(name)
    store.save()
    return jsonify(_safe_employee(emp))


@api_bp.route('/employees/<emp_id>/status', methods=['PATCH'])
def toggle_employee_status(emp_id: str):
    _, err = _require_manager()
    if err:
        return err

    store = _store()
    emp = store.find('employees', emp_id)
    if not emp:
        return jsonify({'error': 'Không tìm thấy nhân viên.'}), 404

    emp['status'] = 'inactive' if emp.get('status') == 'active' else 'active'
    store.save()
    return jsonify(_safe_employee(emp))


@api_bp.route('/employees/<emp_id>/password', methods=['POST'])
def reset_employee_password(emp_id: str):
    _, err = _require_manager()
    if err:
        return err

    store = _store()
    emp = store.find('employees', emp_id)
    if not emp:
        return jsonify({'error': 'Không tìm thấy nhân viên.'}), 404

    data = _json_body()
    new_pw = str(data.get('password') or '')
    if len(new_pw) < 4:
        return jsonify({'error': 'Mật khẩu mới phải ít nhất 4 ký tự.'}), 400

    emp['passwordHash'] = generate_password_hash(new_pw)
    store.save()
    return jsonify({'ok': True})
