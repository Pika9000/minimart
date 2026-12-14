"""REST API controller with session-based RBAC for Mini Supermarket."""

from __future__ import annotations

import re
from typing import Any

from flask import Blueprint, current_app, jsonify, request, session

api_bp = Blueprint('api', __name__, url_prefix='/api')


def _store():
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


def _parse_supplier_payload(data: dict[str, Any], partial: bool = False) -> tuple[dict[str, Any] | None, str | None]:
    fields: dict[str, Any] = {}
    if not partial or 'name' in data:
        name = str(data.get('name') or '').strip()
        if not name:
            return None, 'Tên nhà cung cấp không được để trống.'
        fields['name'] = name

    if not partial or 'phone' in data:
        phone = str(data.get('phone') or '').strip()
        if not phone:
            return None, 'Số điện thoại không được để trống.'
        if not re.fullmatch(r'0\d{9,10}', phone):
            return None, 'Số điện thoại phải gồm 10–11 chữ số và bắt đầu bằng 0.'
        fields['phone'] = phone

    if not partial or 'address' in data:
        address = str(data.get('address') or '').strip()
        if not address:
            return None, 'Địa chỉ nhà cung cấp không được để trống.'
        fields['address'] = address

    if not partial or 'email' in data:
        email = str(data.get('email') or '').strip()
        if email and ('@' not in email or '.' not in email.split('@')[-1]):
            return None, 'Email nhà cung cấp không hợp lệ.'
        fields['email'] = email

    if not partial or 'status' in data:
        status = str(data.get('status') or 'active').strip()
        if status not in ('active', 'inactive'):
            return None, 'Trạng thái nhà cung cấp không hợp lệ.'
        fields['status'] = status

    if not partial or 'note' in data:
        fields['note'] = str(data.get('note') or '').strip()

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
    return jsonify(_store().get_meta())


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


# --- Suppliers ---

@api_bp.route('/suppliers', methods=['GET'])
def list_suppliers():
    _, err = _require_auth()
    if err:
        return err
    return jsonify(_store().list_suppliers())


@api_bp.route('/suppliers', methods=['POST'])
def create_supplier():
    _, err = _require_manager()
    if err:
        return err
    fields, parse_err = _parse_supplier_payload(_json_body(), partial=False)
    if parse_err or fields is None:
        return jsonify({'error': parse_err}), 400
    supplier, msg, status = _store().create_supplier(fields)
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(supplier), status


@api_bp.route('/suppliers/<sup_id>', methods=['PUT'])
def update_supplier(sup_id: str):
    _, err = _require_manager()
    if err:
        return err
    fields, parse_err = _parse_supplier_payload(_json_body(), partial=True)
    if parse_err or fields is None:
        return jsonify({'error': parse_err}), 400
    supplier, msg, status = _store().update_supplier(sup_id, fields)
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(supplier)


@api_bp.route('/suppliers/<sup_id>', methods=['DELETE'])
def delete_supplier(sup_id: str):
    _, err = _require_manager()
    if err:
        return err
    ok, msg, status = _store().delete_supplier(sup_id)
    if not ok:
        return jsonify({'error': msg}), status
    return jsonify({'ok': True})


# --- Products ---

@api_bp.route('/products', methods=['GET'])
def list_products():
    _, err = _require_auth()
    if err:
        return err
    return jsonify(
        _store().list_products(
            q=str(request.args.get('q') or ''),
            category=str(request.args.get('category') or ''),
            stock_filter=str(request.args.get('stock') or ''),
        )
    )


@api_bp.route('/products', methods=['POST'])
def create_product():
    _, err = _require_manager()
    if err:
        return err
    fields, parse_err = _parse_product_payload(_json_body(), partial=False)
    if parse_err or not fields:
        return jsonify({'error': parse_err}), 400
    product, msg, status = _store().create_product(fields)
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(product), status


@api_bp.route('/products/<product_id>', methods=['PUT'])
def update_product(product_id: str):
    _, err = _require_manager()
    if err:
        return err
    fields, parse_err = _parse_product_payload(_json_body(), partial=True)
    if parse_err or fields is None:
        return jsonify({'error': parse_err}), 400
    product, msg, status = _store().update_product(product_id, fields)
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(product)


@api_bp.route('/products/<product_id>', methods=['DELETE'])
def delete_product(product_id: str):
    _, err = _require_manager()
    if err:
        return err
    ok, msg, status = _store().delete_product(product_id)
    if not ok:
        return jsonify({'error': msg}), status
    return jsonify({'ok': True})


# --- Sales & Orders ---

@api_bp.route('/orders', methods=['GET'])
def list_orders():
    user, err = _require_auth()
    if err:
        return err
    return jsonify(_store().list_orders(user))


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
        customer_name=str(data.get('customerName') or '').strip(),
        customer_phone=str(data.get('customerPhone') or '').strip(),
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(order), status


# --- Stock History ---

@api_bp.route('/stock-history', methods=['GET'])
def stock_history():
    user, err = _require_auth()
    if err:
        return err
    return jsonify(_store().get_stock_history(user))


# --- Purchase Orders ---

@api_bp.route('/purchase-orders', methods=['GET'])
def list_purchase_orders():
    user, err = _require_auth()
    if err:
        return err
    receivable = request.args.get('receivable') == '1'
    if user.get('role') != 'manager' and not receivable:
        return jsonify({'error': 'Bạn không có quyền quản lý để thực hiện thao tác này.'}), 403
    return jsonify(_store().list_purchase_orders(receivable_only=receivable))


@api_bp.route('/purchase-orders', methods=['POST'])
def create_purchase_order():
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    po, msg, status = _store().create_purchase_order(
        supplier_name=str(data.get('supplier') or '').strip(),
        items=data.get('items') or [],
        status=str(data.get('status') or 'sent'),
        actor_name=user['name'],
        expected_date=str(data['expectedDate']) if data.get('expectedDate') else None,
        note=str(data['note']) if data.get('note') else None,
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(po), status


@api_bp.route('/purchase-orders/<po_id>/status', methods=['PATCH'])
def update_po_status(po_id: str):
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    po, msg, status = _store().update_purchase_order_status(
        po_id,
        str(data.get('status') or ''),
        user['name'],
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(po)


@api_bp.route('/purchase-orders/<po_id>/receive', methods=['POST'])
def receive_purchase_order(po_id: str):
    user, err = _require_auth()
    if err:
        return err
    data = _json_body()
    result, msg, status = _store().receive_purchase_order(
        po_id,
        data.get('items') or [],
        user['name'],
        note=str(data.get('note') or ''),
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(result)


# --- Stocktaking ---

@api_bp.route('/stocktaking', methods=['GET'])
def list_stocktaking():
    _, err = _require_auth()
    if err:
        return err
    return jsonify(_store().list_stocktaking())


@api_bp.route('/stocktaking', methods=['POST'])
def create_stocktaking():
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    sess, msg, status = _store().create_stocktaking(
        str(data.get('title') or '').strip(),
        data.get('productIds') or [],
        user['name'],
        scheduled_date=str(data['scheduledDate']) if data.get('scheduledDate') else None,
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(sess), status


@api_bp.route('/stocktaking/<session_id>', methods=['PUT'])
def save_stocktaking(session_id: str):
    user, err = _require_auth()
    if err:
        return err
    data = _json_body()
    sess, msg, status = _store().save_stocktaking(
        session_id,
        data.get('items') or [],
        user['name'],
        action=str(data.get('action') or 'save'),
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(sess)


@api_bp.route('/stocktaking/<session_id>/review', methods=['POST'])
def review_stocktaking(session_id: str):
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    sess, msg, status = _store().review_stocktaking(
        session_id,
        str(data.get('action') or ''),
        user['name'],
        review_note=str(data.get('reviewNote') or ''),
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(sess)


# --- Discrepancy Reports ---

@api_bp.route('/discrepancies', methods=['GET'])
def list_discrepancies():
    _, err = _require_auth()
    if err:
        return err
    return jsonify(_store().list_discrepancies())


@api_bp.route('/discrepancies', methods=['POST'])
def create_discrepancy():
    user, err = _require_auth()
    if err:
        return err
    data = _json_body()
    report, msg, status = _store().create_discrepancy(
        str(data.get('productId') or '').strip(),
        data.get('actualQty'),
        str(data.get('reason') or '').strip(),
        str(data.get('location') or '').strip(),
        str(data.get('note') or '').strip(),
        user['name'],
    )
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(report), status


@api_bp.route('/discrepancies/<report_id>/status', methods=['PATCH'])
def update_discrepancy_status(report_id: str):
    user, err = _require_manager()
    if err:
        return err
    data = _json_body()
    report, msg, status = _store().update_discrepancy_status(
        report_id,
        str(data.get('status') or ''),
        user['name'],
        note=str(data.get('note') or ''),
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
    return jsonify(_store().list_employees())


@api_bp.route('/employees', methods=['POST'])
def create_employee():
    _, err = _require_manager()
    if err:
        return err
    emp, msg, status = _store().create_employee(_json_body())
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(emp), status


@api_bp.route('/employees/<emp_id>', methods=['PUT'])
def update_employee(emp_id: str):
    _, err = _require_manager()
    if err:
        return err
    emp, msg, status = _store().update_employee(emp_id, _json_body())
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(emp)


@api_bp.route('/employees/<emp_id>/status', methods=['PATCH'])
def toggle_employee_status(emp_id: str):
    _, err = _require_manager()
    if err:
        return err
    emp, msg, status = _store().toggle_employee_status(emp_id)
    if msg:
        return jsonify({'error': msg}), status
    return jsonify(emp)


@api_bp.route('/employees/<emp_id>/password', methods=['POST'])
def reset_employee_password(emp_id: str):
    _, err = _require_manager()
    if err:
        return err
    data = _json_body()
    ok, msg, status = _store().reset_employee_password(emp_id, str(data.get('password') or ''))
    if not ok:
        return jsonify({'error': msg}), status
    return jsonify({'ok': True})
