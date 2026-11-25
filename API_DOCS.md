# Tài liệu Hệ thống & API — Mini Mart Management

Hệ thống đã được đồng bộ hoàn chỉnh giữa **Frontend (React + Vite + Tailwind)** kéo từ Figma Make và **Backend (Python Flask MVC + RBAC)** lưu dữ liệu bền vững tại `database/mock_db.json` (kèm script MySQL chuẩn tại `database/schema.sql`).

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
| `admin` | `admin123` | `manager` | Nguyễn Thắng | Toàn bộ 11 màn hình & API quản trị |
| `nhanvien` | `123456` | `staff` | Trần Thị Mai | Tổng quan, Bán hàng POS, Hóa đơn của mình, Sản phẩm (chỉ xem), Lịch sử xuất/nhập, Báo cáo lệch kho, Cảnh báo tồn kho |
| `tuyen` | `123456` | `staff` | Lê Văn Tuyến | Như `nhanvien` |

---

## 3. Danh sách API chính (Session Cookie RBAC)

| Nhóm | Method & URL | Quyền | Chức năng |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/auth/login` | Public | Đăng nhập (`{ username, password }`), kiểm tra trạng thái `active` |
| | `POST /api/auth/logout` | Public | Đăng xuất, xóa session |
| | `GET /api/auth/me` | Auth | Lấy thông tin người dùng đang đăng nhập |
| | `POST /api/auth/change-password` | Auth | Đổi mật khẩu cá nhân (`{ currentPassword, newPassword }`) |
| **Tổng quan & Báo cáo** | `GET /api/meta` | Auth | Danh sách `categories`, `suppliers` |
| | `GET /api/dashboard` | Auth | KPIs live, biểu đồ 7 ngày / tháng, giao dịch & nhập hàng gần đây |
| | `GET /api/reports` | **Manager** | Dữ liệu báo cáo doanh thu, chi phí, lợi nhuận, tỷ trọng danh mục |
| **Sản phẩm** | `GET /api/products` | Auth | Danh sách sản phẩm (hỗ trợ `?q=`, `?category=`, `?stock=low\|out`) |
| | `POST /api/products` | **Manager** | Thêm sản phẩm mới (`P###`) |
| | `PUT /api/products/<id>` | **Manager** | Cập nhật thông tin sản phẩm |
| | `DELETE /api/products/<id>` | **Manager** | Xóa sản phẩm |
| **Bán hàng (POS)** | `GET /api/orders` | Auth | Danh sách hóa đơn (Staff chỉ xem đơn của mình) |
| | `POST /api/orders` | Auth | Tạo hóa đơn (`DH###`), kiểm tra đủ tồn kho và tự động trừ kho |
| **Kho & Đặt hàng** | `GET /api/stock-history` | Auth | Lịch sử phiếu nhập (`NH###`) & phiếu xuất (`XH###`) |
| | `GET /api/purchase-orders` | **Manager** | Danh sách đơn đặt hàng NCC (`DDH###`) |
| | `POST /api/purchase-orders` | **Manager** | Tạo đơn đặt hàng (`draft` / `sent`) |
| | `PATCH /api/purchase-orders/<id>/status` | **Manager** | Đổi trạng thái; chuyển `received` sẽ tự cộng tồn kho & tạo phiếu nhập |
| **Kiểm kho & Lệch kho** | `GET /api/stocktaking` | **Manager** | Danh sách phiên kiểm kho (`KK###`) |
| | `POST /api/stocktaking` | **Manager** | Tạo phiên kiểm kho mới từ tồn hệ thống hiện tại |
| | `PUT /api/stocktaking/<id>` | **Manager** | Lưu số thực tế; khi hoàn thành toàn bộ sẽ cập nhật lại tồn kho |
| | `GET /api/discrepancies` | Auth | Danh sách báo cáo lệch kho (`LK###`) |
| | `POST /api/discrepancies` | Auth | Nhân viên/Quản lý tạo báo cáo lệch kho |
| | `PATCH /api/discrepancies/<id>/status` | **Manager** | Duyệt (`reviewed`) hoặc giải quyết (`resolved`, tự cập nhật tồn kho) |
| **Nhân sự** | `GET /api/employees` | **Manager** | Danh sách nhân viên (ẩn mật khẩu) |
| | `POST /api/employees` | **Manager** | Thêm nhân viên mới (mật khẩu mặc định `123456` nếu bỏ trống) |
| | `PUT /api/employees/<id>` | **Manager** | Sửa thông tin & phân quyền nhân viên |
| | `PATCH /api/employees/<id>/status` | **Manager** | Bật / Vô hiệu hóa tài khoản |
| | `POST /api/employees/<id>/password` | **Manager** | Đặt lại mật khẩu nhân viên |
