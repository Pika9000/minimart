# Tài liệu Hệ thống & API — Mini Mart Management

Hệ thống đã được đồng bộ hoàn chỉnh giữa **Frontend (React + Vite + Tailwind)** kéo từ Figma Make và **Backend (Python Flask MVC + RBAC)** kết nối **MySQL 8.0** (`STORAGE_BACKEND=mysql`, lược đồ `database/schema.sql`, seeder `database/seed_admin.py --reset`, kèm fallback JSON `database/mock_db.json`).

---

## 1. Cách chạy hệ thống

### Cách 1: Chạy gộp 1 lệnh (Khuyên dùng khi demo / nộp bài)
Backend Flask tự phục vụ luôn giao diện đã build trong `frontend/dist/`:
```bash
python run.py
```
Truy cập: **`http://127.0.0.1:5000`**

### Cách 2: Chạy chế độ phát triển Frontend (Vite Dev Server)
1. Terminal 1 chạy Backend:
   ```bash
   python run.py
   ```
2. Terminal 2 chạy Frontend (tự proxy `/api` sang `127.0.0.1:5000`):
   ```bash
   cd frontend
   npm run dev
   ```
   Truy cập: **`http://localhost:5173`**
3. Khi sửa giao diện xong, build lại để cập nhật bản chạy gộp:
   ```bash
   cd frontend
   npm run build
   ```

---

## 2. Tài khoản dùng thử & Phân quyền (RBAC)

| Username | Password | Vai trò (`role`) | Họ tên | Quyền truy cập |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `admin123` | `manager` | Nguyễn Thắng | Toàn bộ 12 màn hình & API quản trị |
| `nhanvien` | `123456` | `staff` | Trần Thị Mai | Tổng quan (ẩn doanh thu toàn CH), Bán hàng POS, Hóa đơn của mình, Sản phẩm (chỉ xem), Lịch sử xuất/nhập của mình + Nhận hàng theo đơn PO, Kiểm kho (nhập số lượng & gửi duyệt), Báo cáo lệch kho, Cảnh báo tồn kho |
| `tuyen` | `123456` | `staff` | Lê Văn Tuyến | Như `nhanvien` |

---

## 3. Danh sách API chính (Session Cookie RBAC)

| Nhóm | Method & URL | Quyền | Chức năng |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/auth/login` | Public | Đăng nhập (`{ username, password }`), kiểm tra trạng thái `active` |
| | `POST /api/auth/logout` | Public | Đăng xuất, xóa session |
| | `GET /api/auth/me` | Auth | Lấy thông tin người dùng đang đăng nhập |
| | `POST /api/auth/change-password` | Auth | Đổi mật khẩu cá nhân (`{ currentPassword, newPassword }`) |
| **Tổng quan & Báo cáo** | `GET /api/meta` | Auth | Danh sách `categories`, `suppliers`, `supplierItems` |
| | `GET /api/dashboard` | Auth | KPIs live & biểu đồ (Staff chỉ thấy chỉ số vận hành & đơn của mình, ẩn doanh thu CH) |
| | `GET /api/reports` | **Manager** | Dữ liệu báo cáo doanh thu, bán hàng (`saleOrders`), nhập/xuất, tồn kho |
| **Sản phẩm & NCC** | `GET /api/products` | Auth | Danh sách sản phẩm (hỗ trợ `?q=`, `?category=`, `?stock=low\|out`) |
| | `POST /api/products` | **Manager** | Thêm sản phẩm mới (`P###`), kiểm tra trùng `sku` |
| | `PUT /api/products/<id>` | **Manager** | Cập nhật thông tin sản phẩm, kiểm tra trùng `sku` |
| | `DELETE /api/products/<id>` | **Manager** | Xóa sản phẩm (chặn nếu đã phát sinh giao dịch) |
| | `GET /api/suppliers` | Auth | Danh sách nhà cung cấp (`NCC###`) |
| | `POST / PUT / DELETE /api/suppliers` | **Manager** | CRUD nhà cung cấp (kiểm tra trùng tên/SĐT, chặn xóa nếu đã có PO/phiếu nhập) |
| **Bán hàng (POS)** | `GET /api/orders` | Auth | Danh sách hóa đơn (Staff chỉ xem đơn của mình) |
| | `POST /api/orders` | Auth | Tạo hóa đơn (`DH###`, kèm `customerName`, `customerPhone` tùy chọn), kiểm tra đủ tồn & trừ kho |
| **Kho & Đặt hàng** | `GET /api/stock-history` | Auth | Lịch sử phiếu nhập (`NH###`) & phiếu xuất (`XH###`) (Staff chỉ xem phiếu mình tạo) |
| | `GET /api/purchase-orders` | **Manager** (Auth nếu `?receivable=1`) | Danh sách đơn đặt hàng NCC (`DDH###`); Staff chỉ xem được đơn `sent` qua `?receivable=1` |
| | `POST /api/purchase-orders` | **Manager** | Tạo đơn đặt hàng (`draft` / `sent`) |
| | `PATCH /api/purchase-orders/<id>/status` | **Manager** | Đổi trạng thái; chuyển `received` sẽ tự cộng tồn kho & tạo phiếu nhập |
| | `POST /api/purchase-orders/<id>/receive` | Auth | Nhận hàng theo đơn PO với số lượng thực nhận từng mặt hàng, tạo phiếu nhập `NH###` & cộng kho |
| **Kiểm kho & Lệch kho** | `GET /api/stocktaking` | Auth | Danh sách phiên kiểm kho (`KK###`) |
| | `POST /api/stocktaking` | **Manager** | Tạo phiên kiểm kho mới từ tồn hệ thống hiện tại |
| | `PUT /api/stocktaking/<id>` | Auth | Lưu tiến độ (`action=save`) hoặc gửi yêu cầu duyệt (`action=submit` -> `pending_approval`) kèm ghi chú từng SP |
| | `POST /api/stocktaking/<id>/review` | **Manager** | Trả phiếu về đếm lại (`action=reject` -> `in_progress`) hoặc chốt kiểm kê (`action=approve` -> `completed`, cân bằng tồn kho) |
| | `GET /api/discrepancies` | Auth | Danh sách báo cáo lệch kho (`LK###`) |
| | `POST /api/discrepancies` | Auth | Nhân viên/Quản lý tạo báo cáo lệch kho |
| | `PATCH /api/discrepancies/<id>/status` | **Manager** | Duyệt (`reviewed`), giải quyết (`resolved`, cập nhật tồn kho) hoặc từ chối (`rejected`) |
| **Nhân sự** | `GET /api/employees` | **Manager** | Danh sách nhân viên (ẩn mật khẩu) |
| | `POST /api/employees` | **Manager** | Thêm nhân viên mới (mật khẩu mặc định `123456` nếu bỏ trống) |
| | `PUT /api/employees/<id>` | **Manager** | Sửa thông tin & phân quyền nhân viên |
| | `PATCH /api/employees/<id>/status` | **Manager** | Bật / Vô hiệu hóa tài khoản |
| | `POST /api/employees/<id>/password` | **Manager** | Đặt lại mật khẩu nhân viên |
