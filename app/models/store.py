"""Data model and JSON-backed store for Mini Supermarket Management System."""

from __future__ import annotations

import copy
import json
import os
import tempfile
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from werkzeug.security import check_password_hash, generate_password_hash

DEFAULT_DB_PATH = str(Path(__file__).resolve().parents[2] / 'database' / 'mock_db.json')
_DEFAULT_SENTINEL = '__default__'
_SEEDED_ORDER_IDS = {f'DH{i:03d}' for i in range(1, 11)}


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return 'U'
    if len(parts) == 1:
        return parts[0][0].upper()
    return (parts[-2][0] + parts[-1][0]).upper()


def _safe_employee(emp: dict[str, Any]) -> dict[str, Any]:
    return {
        'id': emp['id'],
        'name': emp['name'],
        'username': emp['username'],
        'phone': emp.get('phone', ''),
        'role': emp['role'],
        'status': emp.get('status', 'active'),
        'joinDate': emp.get('joinDate', ''),
        'email': emp.get('email', ''),
    }


def _safe_auth_user(emp: dict[str, Any]) -> dict[str, Any]:
    return {
        'id': emp['id'],
        'username': emp['username'],
        'name': emp['name'],
        'role': emp['role'],
        'phone': emp.get('phone', ''),
        'email': emp.get('email', ''),
        'avatar': emp.get('avatar') or _initials(emp['name']),
    }


def _build_seed_data() -> dict[str, Any]:
    today = date.today()
    d_str = lambda offset: (today + timedelta(days=offset)).isoformat()
    d_label = lambda offset: f"{(today + timedelta(days=offset)).day}/{(today + timedelta(days=offset)).month}"

    categories = [
        'Thực phẩm',
        'Đồ uống',
        'Bánh kẹo',
        'Gia dụng',
        'Vệ sinh',
        'Đông lạnh',
        'Rau củ quả',
    ]

    suppliers = [
        'Công ty CP Kinh Đô',
        'Metro Wholesale',
        'Vinamilk Distribution',
        'Tân Hiệp Phát',
        'Unilever VN',
        'Vissan',
        'Masan Consumer',
    ]

    employees = [
        {
            'id': 'E001',
            'name': 'Nguyễn Thắng',
            'username': 'admin',
            'passwordHash': generate_password_hash('admin123'),
            'phone': '0901234567',
            'role': 'manager',
            'status': 'active',
            'joinDate': '2022-01-15',
            'email': 'admin@minimart.vn',
            'avatar': 'NT',
        },
        {
            'id': 'E002',
            'name': 'Trần Thị Mai',
            'username': 'nhanvien',
            'passwordHash': generate_password_hash('123456'),
            'phone': '0912345678',
            'role': 'staff',
            'status': 'active',
            'joinDate': '2023-03-20',
            'email': 'mai@minimart.vn',
            'avatar': 'TM',
        },
        {
            'id': 'E003',
            'name': 'Lê Văn Tuyến',
            'username': 'tuyen',
            'passwordHash': generate_password_hash('123456'),
            'phone': '0923456789',
            'role': 'staff',
            'status': 'active',
            'joinDate': '2023-06-10',
            'email': 'tuyen@minimart.vn',
            'avatar': 'LT',
        },
        {
            'id': 'E004',
            'name': 'Phạm Thị Lan',
            'username': 'lan',
            'passwordHash': generate_password_hash('123456'),
            'phone': '0934567890',
            'role': 'staff',
            'status': 'inactive',
            'joinDate': '2022-08-05',
            'email': 'lan@minimart.vn',
            'avatar': 'TL',
        },
        {
            'id': 'E005',
            'name': 'Hoàng Minh Tuấn',
            'username': 'tuan',
            'passwordHash': generate_password_hash('123456'),
            'phone': '0945678901',
            'role': 'staff',
            'status': 'active',
            'joinDate': '2024-01-10',
            'email': 'tuan@minimart.vn',
            'avatar': 'MT',
        },
    ]

    products = [
        {'id': 'P001', 'name': 'Gạo ST25 Túi 5kg', 'sku': 'GAO-ST25-5K', 'barcode': '8934673123456', 'category': 'Thực phẩm', 'buyPrice': 65000, 'sellPrice': 79000, 'stock': 120, 'minStock': 20, 'unit': 'túi', 'expiry': d_str(280)},
        {'id': 'P002', 'name': 'Nước mắm Phú Quốc 500ml', 'sku': 'NMM-PQ-500', 'barcode': '8934801234567', 'category': 'Thực phẩm', 'buyPrice': 28000, 'sellPrice': 35000, 'stock': 85, 'minStock': 15, 'unit': 'chai', 'expiry': d_str(365)},
        {'id': 'P003', 'name': 'Dầu ăn Tường An 2L', 'sku': 'DA-TA-2L', 'barcode': '8934802345678', 'category': 'Thực phẩm', 'buyPrice': 52000, 'sellPrice': 65000, 'stock': 60, 'minStock': 10, 'unit': 'chai', 'expiry': d_str(180)},
        {'id': 'P004', 'name': 'Nước ngọt Coca-Cola 1.5L', 'sku': 'NC-COCA-1L5', 'barcode': '5449000111111', 'category': 'Đồ uống', 'buyPrice': 18000, 'sellPrice': 25000, 'stock': 200, 'minStock': 30, 'unit': 'chai', 'expiry': d_str(160)},
        {'id': 'P005', 'name': 'Sữa tươi Vinamilk 1L', 'sku': 'ST-VM-1L', 'barcode': '8934663456789', 'category': 'Đồ uống', 'buyPrice': 30000, 'sellPrice': 38000, 'stock': 150, 'minStock': 20, 'unit': 'hộp', 'expiry': d_str(25)},
        {'id': 'P006', 'name': 'Bánh quy Kinh Đô 200g', 'sku': 'BQ-KD-200', 'barcode': '8934803567890', 'category': 'Bánh kẹo', 'buyPrice': 22000, 'sellPrice': 28000, 'stock': 95, 'minStock': 15, 'unit': 'hộp', 'expiry': d_str(240)},
        {'id': 'P007', 'name': 'Kẹo dừa Bến Tre 200g', 'sku': 'KD-BT-200', 'barcode': '8934804678901', 'category': 'Bánh kẹo', 'buyPrice': 35000, 'sellPrice': 45000, 'stock': 40, 'minStock': 10, 'unit': 'hộp', 'expiry': d_str(120)},
        {'id': 'P008', 'name': 'Bột giặt OMO 3kg', 'sku': 'BG-OMO-3K', 'barcode': '8717163645612', 'category': 'Vệ sinh', 'buyPrice': 88000, 'sellPrice': 109000, 'stock': 55, 'minStock': 10, 'unit': 'túi', 'expiry': d_str(500)},
        {'id': 'P009', 'name': 'Nước rửa chén Sunlight 750ml', 'sku': 'NRC-SL-750', 'barcode': '8717163567890', 'category': 'Vệ sinh', 'buyPrice': 25000, 'sellPrice': 32000, 'stock': 75, 'minStock': 15, 'unit': 'chai', 'expiry': d_str(420)},
        {'id': 'P010', 'name': 'Cà phê G7 3in1 Hộp 21 gói', 'sku': 'CF-G7-21G', 'barcode': '8934674789012', 'category': 'Đồ uống', 'buyPrice': 48000, 'sellPrice': 59000, 'stock': 8, 'minStock': 10, 'unit': 'hộp', 'expiry': d_str(210)},
        {'id': 'P011', 'name': 'Mì tôm Hảo Hảo Thùng 30 gói', 'sku': 'MT-HH-30G', 'barcode': '8934805890123', 'category': 'Thực phẩm', 'buyPrice': 75000, 'sellPrice': 92000, 'stock': 45, 'minStock': 10, 'unit': 'thùng', 'expiry': d_str(100)},
        {'id': 'P012', 'name': 'Nước suối Lavie 500ml', 'sku': 'NS-LV-500', 'barcode': '8934806901234', 'category': 'Đồ uống', 'buyPrice': 5000, 'sellPrice': 7500, 'stock': 5, 'minStock': 50, 'unit': 'chai', 'expiry': d_str(320)},
        {'id': 'P013', 'name': 'Xúc xích Vissan 500g', 'sku': 'XX-VS-500', 'barcode': '8934807012345', 'category': 'Đông lạnh', 'buyPrice': 42000, 'sellPrice': 55000, 'stock': 30, 'minStock': 10, 'unit': 'gói', 'expiry': d_str(10)},
        {'id': 'P014', 'name': 'Cà chua bi Đà Lạt 500g', 'sku': 'CC-DL-500', 'barcode': '8934808123456', 'category': 'Rau củ quả', 'buyPrice': 12000, 'sellPrice': 18000, 'stock': 3, 'minStock': 10, 'unit': 'gói', 'expiry': d_str(2)},
        {'id': 'P015', 'name': 'Bia Heineken Lon 330ml', 'sku': 'BIA-HK-330', 'barcode': '8712000054244', 'category': 'Đồ uống', 'buyPrice': 15000, 'sellPrice': 22000, 'stock': 180, 'minStock': 48, 'unit': 'lon', 'expiry': d_str(190)},
        {'id': 'P016', 'name': 'Mì gói Omachi Tôm chua cay', 'sku': 'MG-OM-TCB', 'barcode': '8934809234567', 'category': 'Thực phẩm', 'buyPrice': 7000, 'sellPrice': 9500, 'stock': 0, 'minStock': 30, 'unit': 'gói', 'expiry': d_str(150)},
        {'id': 'P017', 'name': 'Nước tăng lực Redbull 250ml', 'sku': 'NTL-RB-250', 'barcode': '8710908101234', 'category': 'Đồ uống', 'buyPrice': 10000, 'sellPrice': 14000, 'stock': 9, 'minStock': 24, 'unit': 'lon', 'expiry': d_str(260)},
        {'id': 'P018', 'name': 'Trà xanh 0 độ 500ml', 'sku': 'TX-KDV-500', 'barcode': '8934810345678', 'category': 'Đồ uống', 'buyPrice': 8000, 'sellPrice': 12000, 'stock': 62, 'minStock': 20, 'unit': 'chai', 'expiry': d_str(130)},
    ]

    sale_orders = [
        {'id': 'DH001', 'date': d_str(0), 'time': '14:32', 'items': [{'productId': 'P001', 'name': 'Gạo ST25 Túi 5kg', 'qty': 2, 'price': 79000}, {'productId': 'P004', 'name': 'Nước ngọt Coca-Cola 1.5L', 'qty': 4, 'price': 25000}], 'subtotal': 258000, 'discount': 0, 'total': 258000, 'cashier': 'Trần Thị Mai', 'paymentMethod': 'cash'},
        {'id': 'DH002', 'date': d_str(0), 'time': '13:15', 'items': [{'productId': 'P005', 'name': 'Sữa tươi Vinamilk 1L', 'qty': 3, 'price': 38000}, {'productId': 'P006', 'name': 'Bánh quy Kinh Đô 200g', 'qty': 2, 'price': 28000}], 'subtotal': 170000, 'discount': 10000, 'total': 160000, 'cashier': 'Lê Văn Tuyến', 'paymentMethod': 'transfer'},
        {'id': 'DH003', 'date': d_str(0), 'time': '11:48', 'items': [{'productId': 'P008', 'name': 'Bột giặt OMO 3kg', 'qty': 1, 'price': 109000}, {'productId': 'P009', 'name': 'Nước rửa chén Sunlight 750ml', 'qty': 2, 'price': 32000}], 'subtotal': 173000, 'discount': 0, 'total': 173000, 'cashier': 'Trần Thị Mai', 'paymentMethod': 'cash'},
        {'id': 'DH004', 'date': d_str(0), 'time': '10:22', 'items': [{'productId': 'P015', 'name': 'Bia Heineken Lon 330ml', 'qty': 6, 'price': 22000}], 'subtotal': 132000, 'discount': 0, 'total': 132000, 'cashier': 'Lê Văn Tuyến', 'paymentMethod': 'cash'},
        {'id': 'DH005', 'date': d_str(0), 'time': '09:05', 'items': [{'productId': 'P011', 'name': 'Mì tôm Hảo Hảo Thùng 30 gói', 'qty': 2, 'price': 92000}, {'productId': 'P010', 'name': 'Cà phê G7 3in1 Hộp 21 gói', 'qty': 1, 'price': 59000}], 'subtotal': 243000, 'discount': 20000, 'total': 223000, 'cashier': 'Trần Thị Mai', 'paymentMethod': 'transfer'},
        {'id': 'DH006', 'date': d_str(-1), 'time': '16:55', 'items': [{'productId': 'P003', 'name': 'Dầu ăn Tường An 2L', 'qty': 2, 'price': 65000}, {'productId': 'P002', 'name': 'Nước mắm Phú Quốc 500ml', 'qty': 1, 'price': 35000}], 'subtotal': 165000, 'discount': 0, 'total': 165000, 'cashier': 'Hoàng Minh Tuấn', 'paymentMethod': 'cash'},
        {'id': 'DH007', 'date': d_str(-1), 'time': '15:30', 'items': [{'productId': 'P007', 'name': 'Kẹo dừa Bến Tre 200g', 'qty': 3, 'price': 45000}], 'subtotal': 135000, 'discount': 0, 'total': 135000, 'cashier': 'Trần Thị Mai', 'paymentMethod': 'cash'},
        {'id': 'DH008', 'date': d_str(-1), 'time': '14:10', 'items': [{'productId': 'P018', 'name': 'Trà xanh 0 độ 500ml', 'qty': 5, 'price': 12000}, {'productId': 'P017', 'name': 'Nước tăng lực Redbull 250ml', 'qty': 2, 'price': 14000}], 'subtotal': 88000, 'discount': 0, 'total': 88000, 'cashier': 'Lê Văn Tuyến', 'paymentMethod': 'cash'},
        {'id': 'DH009', 'date': d_str(-1), 'time': '11:00', 'items': [{'productId': 'P001', 'name': 'Gạo ST25 Túi 5kg', 'qty': 1, 'price': 79000}, {'productId': 'P015', 'name': 'Bia Heineken Lon 330ml', 'qty': 12, 'price': 22000}], 'subtotal': 343000, 'discount': 0, 'total': 343000, 'cashier': 'Hoàng Minh Tuấn', 'paymentMethod': 'transfer'},
        {'id': 'DH010', 'date': d_str(-2), 'time': '17:20', 'items': [{'productId': 'P004', 'name': 'Nước ngọt Coca-Cola 1.5L', 'qty': 6, 'price': 25000}, {'productId': 'P018', 'name': 'Trà xanh 0 độ 500ml', 'qty': 4, 'price': 12000}], 'subtotal': 198000, 'discount': 0, 'total': 198000, 'cashier': 'Trần Thị Mai', 'paymentMethod': 'cash'},
    ]

    stock_in_receipts = [
        {'id': 'NH001', 'date': d_str(-1), 'supplier': 'Công ty CP Kinh Đô', 'items': [{'productId': 'P006', 'qty': 50, 'price': 22000}, {'productId': 'P007', 'qty': 30, 'price': 35000}], 'total': 2150000, 'status': 'completed', 'createdBy': 'Nguyễn Thắng', 'note': 'Hàng đúng số lượng'},
        {'id': 'NH002', 'date': d_str(-2), 'supplier': 'Metro Wholesale', 'items': [{'productId': 'P001', 'qty': 100, 'price': 65000}, {'productId': 'P011', 'qty': 20, 'price': 75000}], 'total': 8000000, 'status': 'completed', 'createdBy': 'Nguyễn Thắng'},
        {'id': 'NH003', 'date': d_str(-3), 'supplier': 'Vinamilk Distribution', 'items': [{'productId': 'P005', 'qty': 80, 'price': 30000}], 'total': 2400000, 'status': 'completed', 'createdBy': 'Trần Thị Mai'},
        {'id': 'NH004', 'date': d_str(-4), 'supplier': 'Tân Hiệp Phát', 'items': [{'productId': 'P004', 'qty': 150, 'price': 18000}], 'total': 2700000, 'status': 'completed', 'createdBy': 'Nguyễn Thắng'},
        {'id': 'NH005', 'date': d_str(-5), 'supplier': 'Unilever VN', 'items': [{'productId': 'P008', 'qty': 40, 'price': 88000}, {'productId': 'P009', 'qty': 60, 'price': 25000}], 'total': 5020000, 'status': 'pending', 'createdBy': 'Lê Văn Tuyến', 'note': 'Chờ xác nhận'},
    ]

    stock_out_receipts = [
        {'id': 'XH001', 'date': d_str(-1), 'reason': 'Bán lẻ cuối ngày', 'items': [{'productId': 'P004', 'qty': 20}, {'productId': 'P005', 'qty': 15}], 'total': 1070000, 'status': 'completed', 'createdBy': 'Trần Thị Mai'},
        {'id': 'XH002', 'date': d_str(-2), 'reason': 'Hàng hỏng / hết hạn', 'items': [{'productId': 'P014', 'qty': 5}], 'total': 90000, 'status': 'completed', 'createdBy': 'Nguyễn Thắng'},
        {'id': 'XH003', 'date': d_str(-3), 'reason': 'Điều chuyển kho', 'items': [{'productId': 'P001', 'qty': 10}], 'total': 790000, 'status': 'completed', 'createdBy': 'Nguyễn Thắng'},
    ]

    purchase_orders = [
        {'id': 'DDH001', 'date': d_str(0), 'supplier': 'Metro Wholesale', 'items': [{'productId': 'P012', 'qty': 200, 'unitPrice': 5000}, {'productId': 'P016', 'qty': 100, 'unitPrice': 7000}, {'productId': 'P017', 'qty': 48, 'unitPrice': 10000}], 'total': 2180000, 'status': 'sent', 'createdBy': 'Nguyễn Thắng', 'expectedDate': d_str(3), 'note': 'Hàng thiếu cần nhập gấp'},
        {'id': 'DDH002', 'date': d_str(-1), 'supplier': 'Vinamilk Distribution', 'items': [{'productId': 'P005', 'qty': 60, 'unitPrice': 30000}], 'total': 1800000, 'status': 'received', 'createdBy': 'Nguyễn Thắng', 'expectedDate': d_str(1)},
        {'id': 'DDH003', 'date': d_str(-2), 'supplier': 'Tân Hiệp Phát', 'items': [{'productId': 'P004', 'qty': 100, 'unitPrice': 18000}, {'productId': 'P018', 'qty': 50, 'unitPrice': 8000}], 'total': 2200000, 'status': 'draft', 'createdBy': 'Nguyễn Thắng', 'expectedDate': d_str(4)},
        {'id': 'DDH004', 'date': d_str(-4), 'supplier': 'Công ty CP Kinh Đô', 'items': [{'productId': 'P006', 'qty': 60, 'unitPrice': 22000}, {'productId': 'P007', 'qty': 40, 'unitPrice': 35000}], 'total': 2720000, 'status': 'cancelled', 'createdBy': 'Nguyễn Thắng', 'note': 'Nhà cung cấp hết hàng'},
    ]

    drink_items = []
    for p in products:
        if p['category'] == 'Đồ uống':
            actual = p['stock'] - 2 if p['id'] == 'P012' else p['stock'] + 1 if p['id'] == 'P015' else p['stock']
            drink_items.append({'productId': p['id'], 'systemQty': p['stock'], 'actualQty': max(0, actual)})

    stocktaking_sessions = [
        {
            'id': 'KK001',
            'date': d_str(0),
            'title': 'Kiểm kho định kỳ tháng này',
            'createdBy': 'Nguyễn Thắng',
            'status': 'in_progress',
            'items': [{'productId': p['id'], 'systemQty': p['stock'], 'actualQty': None} for p in products[:8]],
            'scheduledDate': d_str(0),
        },
        {
            'id': 'KK002',
            'date': d_str(-6),
            'title': 'Kiểm kho đồ uống',
            'createdBy': 'Nguyễn Thắng',
            'status': 'completed',
            'items': drink_items,
            'scheduledDate': d_str(-6),
        },
        {
            'id': 'KK003',
            'date': d_str(-11),
            'title': 'Kiểm kho thực phẩm',
            'createdBy': 'Trần Thị Mai',
            'status': 'completed',
            'items': [{'productId': p['id'], 'systemQty': p['stock'], 'actualQty': p['stock']} for p in products if p['category'] == 'Thực phẩm'],
            'scheduledDate': d_str(-11),
        },
    ]

    discrepancy_reports = [
        {'id': 'LK001', 'date': d_str(0), 'reportedBy': 'Trần Thị Mai', 'productId': 'P012', 'location': 'Kệ A-03', 'systemQty': 15, 'actualQty': 5, 'diff': -10, 'reason': 'Không rõ nguyên nhân, có thể thất thoát', 'status': 'pending'},
        {'id': 'LK002', 'date': d_str(-1), 'reportedBy': 'Lê Văn Tuyến', 'productId': 'P014', 'location': 'Kho lạnh B-01', 'systemQty': 8, 'actualQty': 3, 'diff': -5, 'reason': 'Hàng hư hỏng không cập nhật kịp', 'status': 'reviewed', 'reviewedBy': 'Nguyễn Thắng', 'note': 'Đã xác nhận và điều chỉnh'},
        {'id': 'LK003', 'date': d_str(-2), 'reportedBy': 'Hoàng Minh Tuấn', 'productId': 'P016', 'location': 'Kệ C-05', 'systemQty': 0, 'actualQty': 5, 'diff': 5, 'reason': 'Hàng trả về chưa nhập hệ thống', 'status': 'resolved', 'reviewedBy': 'Nguyễn Thắng'},
        {'id': 'LK004', 'date': d_str(-3), 'reportedBy': 'Trần Thị Mai', 'productId': 'P010', 'location': 'Kệ A-07', 'systemQty': 15, 'actualQty': 8, 'diff': -7, 'reason': 'Hàng bị hết hạn đã bỏ, chưa cập nhật', 'status': 'pending'},
    ]

    revenue_by_day_baseline = [
        {'date': d_label(-6), 'isoDate': d_str(-6), 'revenue': 4200000, 'orders': 62, 'cost': 2850000},
        {'date': d_label(-5), 'isoDate': d_str(-5), 'revenue': 5100000, 'orders': 75, 'cost': 3460000},
        {'date': d_label(-4), 'isoDate': d_str(-4), 'revenue': 3800000, 'orders': 55, 'cost': 2580000},
        {'date': d_label(-3), 'isoDate': d_str(-3), 'revenue': 6200000, 'orders': 89, 'cost': 4210000},
        {'date': d_label(-2), 'isoDate': d_str(-2), 'revenue': 5500000, 'orders': 80, 'cost': 3730000},
        {'date': d_label(-1), 'isoDate': d_str(-1), 'revenue': 7100000, 'orders': 102, 'cost': 4820000},
        {'date': d_label(0), 'isoDate': d_str(0), 'revenue': 6800000, 'orders': 95, 'cost': 4620000},
    ]

    revenue_by_week = [
        {'label': 'T2', 'revenue': 5800000, 'cost': 3944000, 'orders': 82},
        {'label': 'T3', 'revenue': 6200000, 'cost': 4216000, 'orders': 91},
        {'label': 'T4', 'revenue': 4900000, 'cost': 3332000, 'orders': 68},
        {'label': 'T5', 'revenue': 7100000, 'cost': 4828000, 'orders': 102},
        {'label': 'T6', 'revenue': 8200000, 'cost': 5576000, 'orders': 118},
        {'label': 'T7', 'revenue': 9500000, 'cost': 6460000, 'orders': 135},
        {'label': 'CN', 'revenue': 7800000, 'cost': 5304000, 'orders': 110},
    ]

    revenue_by_month = [
        {'month': 'T5', 'revenue': 142000000, 'cost': 96560000},
        {'month': 'T6', 'revenue': 168000000, 'cost': 114240000},
        {'month': 'T7', 'revenue': 155000000, 'cost': 105400000},
        {'month': 'T8', 'revenue': 192000000, 'cost': 130560000},
        {'month': 'T9', 'revenue': 178000000, 'cost': 121000000},
        {'month': 'T10', 'revenue': 145000000, 'cost': 98600000},
        {'month': f'T{today.month}', 'revenue': 163000000, 'cost': 110840000},
    ]

    top_products_baseline = [
        {'id': 'P001', 'name': 'Gạo ST25 5kg', 'sold': 320, 'revenue': 25280000, 'cost': 20800000, 'avgSold': 45.7},
        {'id': 'P011', 'name': 'Mì tôm Hảo Hảo', 'sold': 285, 'revenue': 26220000, 'cost': 21375000, 'avgSold': 40.7},
        {'id': 'P004', 'name': 'Nước ngọt Coca-Cola', 'sold': 250, 'revenue': 6250000, 'cost': 4500000, 'avgSold': 35.7},
        {'id': 'P005', 'name': 'Sữa Vinamilk 1L', 'sold': 210, 'revenue': 7980000, 'cost': 6300000, 'avgSold': 30.0},
        {'id': 'P008', 'name': 'Bột giặt OMO 3kg', 'sold': 145, 'revenue': 15805000, 'cost': 12760000, 'avgSold': 20.7},
        {'id': 'P015', 'name': 'Bia Heineken Lon', 'sold': 138, 'revenue': 3036000, 'cost': 2070000, 'avgSold': 19.7},
        {'id': 'P018', 'name': 'Trà xanh 0 độ', 'sold': 125, 'revenue': 1500000, 'cost': 1000000, 'avgSold': 17.9},
    ]

    return {
        'categories': categories,
        'suppliers': suppliers,
        'employees': employees,
        'products': products,
        'saleOrders': sale_orders,
        'stockInReceipts': stock_in_receipts,
        'stockOutReceipts': stock_out_receipts,
        'purchaseOrders': purchase_orders,
        'stocktakingSessions': stocktaking_sessions,
        'discrepancyReports': discrepancy_reports,
        'revenueByDayBaseline': revenue_by_day_baseline,
        'revenueByWeek': revenue_by_week,
        'revenueByMonth': revenue_by_month,
        'topProductsBaseline': top_products_baseline,
    }


class Store:
    """Thread-unsafe single-process JSON store matching the MySQL schema domain."""

    # shortcut: persists data in database/mock_db.json until MySQL is connected; replace methods in Store with MySQL queries using database/schema.sql
    def __init__(self, db_path: str | None = _DEFAULT_SENTINEL):
        self.db_path = DEFAULT_DB_PATH if db_path == _DEFAULT_SENTINEL else db_path
        if self.db_path and os.path.exists(self.db_path):
            with open(self.db_path, 'r', encoding='utf-8') as f:
                self.data: dict[str, Any] = json.load(f)
        else:
            self.data = _build_seed_data()
            self.save()

    def save(self) -> None:
        if not self.db_path:
            return
        parent = os.path.dirname(self.db_path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        # Write atomically via temp file in same directory to avoid half-written JSON
        fd, tmp_path = tempfile.mkstemp(prefix='mock_db_', suffix='.tmp', dir=parent or '.')
        try:
            with os.fdopen(fd, 'w', encoding='utf-8') as f:
                json.dump(self.data, f, ensure_ascii=False, indent=2)
            os.replace(tmp_path, self.db_path)
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    def reset(self) -> None:
        self.data = _build_seed_data()
        self.save()

    @staticmethod
    def next_id(prefix: str, items: list[dict[str, Any]], width: int = 3) -> str:
        max_num = 0
        for item in items:
            raw = str(item.get('id', ''))
            if raw.startswith(prefix) and raw[len(prefix):].isdigit():
                max_num = max(max_num, int(raw[len(prefix):]))
        return f'{prefix}{max_num + 1:0{width}d}'

    def find(self, collection: str, item_id: str) -> dict[str, Any] | None:
        return next((x for x in self.data[collection] if x.get('id') == item_id), None)

    def find_employee_by_username(self, username: str) -> dict[str, Any] | None:
        return next((e for e in self.data['employees'] if e.get('username') == username), None)

    # --- Auth operations ---

    def authenticate(self, username: str, password: str) -> tuple[dict[str, Any] | None, str | None, int]:
        emp = self.find_employee_by_username(username)
        if not emp:
            return None, 'Tên đăng nhập không tồn tại.', 401
        if not check_password_hash(emp['passwordHash'], password):
            return None, 'Mật khẩu không đúng. Vui lòng thử lại.', 401
        if emp.get('status') != 'active':
            return None, 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản lý.', 403
        return _safe_auth_user(emp), None, 200

    def change_own_password(self, emp_id: str, current_pw: str, new_pw: str) -> tuple[bool, str | None, int]:
        emp = self.find('employees', emp_id)
        if not emp:
            return False, 'Không tìm thấy tài khoản.', 404
        if not current_pw:
            return False, 'Nhập mật khẩu hiện tại.', 400
        if not check_password_hash(emp['passwordHash'], current_pw):
            return False, 'Mật khẩu hiện tại không đúng.', 400
        if len(new_pw) < 4:
            return False, 'Mật khẩu mới phải ít nhất 4 ký tự.', 400
        emp['passwordHash'] = generate_password_hash(new_pw)
        self.save()
        return True, None, 200

    # --- Dashboard & Reports aggregations ---

    def _live_order_deltas(self) -> tuple[int, int, int, dict[str, dict[str, Any]]]:
        today_str = date.today().isoformat()
        extra_today_rev = 0
        extra_today_orders = 0
        extra_today_cost = 0
        product_cost_map = {p['id']: p['buyPrice'] for p in self.data['products']}
        product_deltas: dict[str, dict[str, Any]] = {}

        for order in self.data['saleOrders']:
            if order['id'] in _SEEDED_ORDER_IDS:
                continue
            order_cost = sum(product_cost_map.get(i['productId'], 0) * i['qty'] for i in order['items'])
            if order['date'] == today_str:
                extra_today_rev += order['total']
                extra_today_orders += 1
                extra_today_cost += order_cost
            for item in order['items']:
                pid = item['productId']
                entry = product_deltas.setdefault(pid, {'sold': 0, 'revenue': 0, 'cost': 0})
                entry['sold'] += item['qty']
                entry['revenue'] += item['qty'] * item['price']
                entry['cost'] += product_cost_map.get(pid, 0) * item['qty']

        return extra_today_rev, extra_today_orders, extra_today_cost, product_deltas

    def get_dashboard_data(self, user: dict[str, Any]) -> dict[str, Any]:
        extra_rev, extra_orders, extra_cost, product_deltas = self._live_order_deltas()

        rev_day = copy.deepcopy(self.data['revenueByDayBaseline'])
        if rev_day:
            rev_day[-1]['revenue'] += extra_rev
            rev_day[-1]['orders'] += extra_orders
            rev_day[-1]['cost'] += extra_cost

        rev_month = copy.deepcopy(self.data['revenueByMonth'])
        if rev_month:
            rev_month[-1]['revenue'] += extra_rev
            rev_month[-1]['cost'] += extra_cost

        today_entry = rev_day[-1] if rev_day else {'revenue': 0, 'orders': 0, 'cost': 0}
        month_entry = rev_month[-1] if rev_month else {'revenue': 0}

        top_products = copy.deepcopy(self.data['topProductsBaseline'])
        for tp in top_products:
            delta = product_deltas.get(tp['id'])
            if delta:
                tp['sold'] += delta['sold']
                tp['revenue'] += delta['revenue']
                tp['cost'] += delta['cost']
        top_products.sort(key=lambda x: x['sold'], reverse=True)

        products = copy.deepcopy(self.data['products'])
        inventory_value = sum(p['stock'] * p['buyPrice'] for p in products)
        orders = self.data['saleOrders']
        if user['role'] == 'staff':
            orders = [o for o in orders if o['cashier'] == user['name']]

        return {
            'kpis': {
                'todayRevenue': today_entry['revenue'],
                'monthRevenue': month_entry['revenue'],
                'todayOrders': today_entry['orders'],
                'todayCost': today_entry['cost'],
                'todayProfit': today_entry['revenue'] - today_entry['cost'],
                'inventoryValue': inventory_value,
            },
            'products': products,
            'recentSales': copy.deepcopy(orders[:5]),
            'recentReceipts': copy.deepcopy(self.data['stockInReceipts'][:3]),
            'revenueByDay': rev_day,
            'revenueByMonth': rev_month,
            'topProducts': top_products,
        }

    def get_reports_data(self) -> dict[str, Any]:
        extra_rev, extra_orders, extra_cost, product_deltas = self._live_order_deltas()
        dash = self.get_dashboard_data({'role': 'manager', 'name': ''})

        rev_week = copy.deepcopy(self.data['revenueByWeek'])
        weekday_idx = date.today().weekday()  # 0=Mon..6=Sun
        if 0 <= weekday_idx < len(rev_week):
            rev_week[weekday_idx]['revenue'] += extra_rev
            rev_week[weekday_idx]['orders'] += extra_orders
            rev_week[weekday_idx]['cost'] += extra_cost

        category_totals: dict[str, int] = {}
        for p in self.data['products']:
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
            'revenueByDay': dash['revenueByDay'],
            'revenueByWeek': rev_week,
            'revenueByMonth': dash['revenueByMonth'],
            'categoryBreakdown': cat_breakdown,
            'topProducts': dash['topProducts'],
            'products': dash['products'],
            'stockInReceipts': copy.deepcopy(self.data['stockInReceipts']),
            'stockOutReceipts': copy.deepcopy(self.data['stockOutReceipts']),
        }

    # --- Atomic business operations ---

    def create_order(
        self,
        items: list[dict[str, Any]],
        discount_raw: Any,
        payment_method: str,
        cashier_name: str,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if not isinstance(items, list) or not items:
            return None, 'Đơn hàng phải có ít nhất 1 sản phẩm.', 400
        if payment_method not in ('cash', 'transfer'):
            return None, 'Phương thức thanh toán không hợp lệ.', 400

        try:
            discount = int(discount_raw or 0)
        except (TypeError, ValueError):
            return None, 'Số tiền giảm giá không hợp lệ.', 400
        if discount < 0:
            return None, 'Giảm giá phải >= 0.', 400

        requested_by_pid: dict[str, int] = {}
        validated_lines: list[tuple[dict[str, Any], int, int]] = []
        for line in items:
            pid = line.get('productId')
            product = self.find('products', pid)
            if not product:
                return None, f'Không tìm thấy sản phẩm {pid}.', 404
            try:
                qty = int(line.get('qty', 0))
            except (TypeError, ValueError):
                return None, 'Số lượng sản phẩm không hợp lệ.', 400
            if qty <= 0:
                return None, 'Số lượng bán phải > 0.', 400
            requested_by_pid[pid] = requested_by_pid.get(pid, 0) + qty
            if product['stock'] < requested_by_pid[pid]:
                return None, f"Sản phẩm '{product['name']}' không đủ tồn kho (còn {product['stock']}).", 400
            validated_lines.append((product, qty, int(product['sellPrice'])))

        for product, qty, _ in validated_lines:
            product['stock'] -= qty

        order_items = [
            {'productId': p['id'], 'name': p['name'], 'qty': qty, 'price': price}
            for p, qty, price in validated_lines
        ]
        subtotal = sum(i['qty'] * i['price'] for i in order_items)
        applied_discount = min(discount, subtotal)
        now = datetime.now()

        new_order = {
            'id': self.next_id('DH', self.data['saleOrders']),
            'date': now.strftime('%Y-%m-%d'),
            'time': now.strftime('%H:%M'),
            'items': order_items,
            'subtotal': subtotal,
            'discount': applied_discount,
            'total': subtotal - applied_discount,
            'cashier': cashier_name,
            'paymentMethod': payment_method,
        }
        self.data['saleOrders'].insert(0, new_order)
        self.save()
        return new_order, None, 201

    def update_purchase_order_status(
        self,
        po_id: str,
        new_status: str,
        actor_name: str,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if new_status not in ('draft', 'sent', 'received', 'cancelled'):
            return None, 'Trạng thái đơn đặt hàng không hợp lệ.', 400

        po = self.find('purchaseOrders', po_id)
        if not po:
            return None, 'Không tìm thấy đơn đặt hàng.', 404

        prev_status = po['status']
        if new_status == 'received' and prev_status != 'received':
            # Validate all products exist before incrementing stock atomically
            targets: list[tuple[dict[str, Any], int, int]] = []
            for item in po['items']:
                product = self.find('products', item['productId'])
                if not product:
                    return None, f"Sản phẩm {item['productId']} không còn tồn tại để nhập kho.", 400
                targets.append((product, int(item['qty']), int(item['unitPrice'])))

            for product, qty, _ in targets:
                product['stock'] += qty

            receipt = {
                'id': self.next_id('NH', self.data['stockInReceipts']),
                'date': date.today().isoformat(),
                'supplier': po['supplier'],
                'items': [{'productId': p['id'], 'qty': qty, 'price': price} for p, qty, price in targets],
                'total': po['total'],
                'status': 'completed',
                'createdBy': actor_name,
                'note': f"Nhập từ đơn đặt hàng {po['id']}",
            }
            self.data['stockInReceipts'].insert(0, receipt)

        po['status'] = new_status
        self.save()
        return po, None, 200

    def save_stocktaking(
        self,
        session_id: str,
        items_payload: list[dict[str, Any]],
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        sess = self.find('stocktakingSessions', session_id)
        if not sess:
            return None, 'Không tìm thấy phiên kiểm kho.', 404
        if not isinstance(items_payload, list):
            return None, 'Danh sách kiểm kê không hợp lệ.', 400

        actual_by_pid: dict[str, int | None] = {}
        for row in items_payload:
            pid = row.get('productId')
            val = row.get('actualQty')
            if val is None or val == '':
                actual_by_pid[pid] = None
            else:
                try:
                    parsed = int(val)
                except (TypeError, ValueError):
                    return None, 'Số lượng thực tế phải là số nguyên.', 400
                if parsed < 0:
                    return None, 'Số lượng thực tế phải >= 0.', 400
                actual_by_pid[pid] = parsed

        for item in sess['items']:
            if item['productId'] in actual_by_pid:
                item['actualQty'] = actual_by_pid[item['productId']]

        all_checked = all(item['actualQty'] is not None for item in sess['items'])
        sess['status'] = 'completed' if all_checked else 'in_progress'

        if all_checked:
            for item in sess['items']:
                product = self.find('products', item['productId'])
                if product and item['actualQty'] is not None:
                    product['stock'] = int(item['actualQty'])

        self.save()
        return sess, None, 200

    def update_discrepancy_status(
        self,
        report_id: str,
        new_status: str,
        reviewer_name: str,
    ) -> tuple[dict[str, Any] | None, str | None, int]:
        if new_status not in ('reviewed', 'resolved'):
            return None, 'Trạng thái báo cáo lệch kho không hợp lệ.', 400

        report = self.find('discrepancyReports', report_id)
        if not report:
            return None, 'Không tìm thấy báo cáo lệch kho.', 404

        prev_status = report['status']
        if new_status == 'resolved' and prev_status != 'resolved':
            product = self.find('products', report['productId'])
            if product:
                product['stock'] = int(report['actualQty'])

        report['status'] = new_status
        report['reviewedBy'] = reviewer_name
        self.save()
        return report, None, 200
