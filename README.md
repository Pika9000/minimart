# Mini Mart — Hệ thống Quản lý Siêu thị Mini

Ứng dụng web hỗ trợ quản lý bán hàng (POS), hóa đơn, sản phẩm, tồn kho, nhập hàng, kiểm kê, báo cáo lệch kho, thống kê doanh thu và phân quyền nhân sự cho siêu thị mini.

## Công nghệ & Kiến trúc
- **Kiến trúc:** MVC (Model – View – Controller) kèm phân quyền **RBAC** (`manager` / `staff`) qua Flask session.
- **Backend:** Python (Flask).
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Recharts (`frontend/`).
- **Cơ sở dữ liệu:** Kết nối **MySQL 8.0** qua `MySQLStore` (`STORAGE_BACKEND=mysql`, cấu hình trong `.env`, lược đồ tại [`database/schema.sql`](database/schema.sql) và seed mẫu tại [`database/seed_admin.py`](database/seed_admin.py)); có sẵn fallback JSON (`STORAGE_BACKEND=json` -> `database/mock_db.json`).

## Yêu cầu môi trường
- **Python** 3.10+
- **Node.js** 18+ (kèm `npm`)

## Hướng dẫn cài đặt & chạy nhanh (1 cổng duy nhất)

1. **Clone repository:**
   ```bash
   git clone https://github.com/Pika9000/minimart.git
   cd minimart
   ```

2. **Cài đặt thư viện Python:**
   ```bash
   python -m venv venv
   # Windows:
   venv\Scripts\activate
   # macOS / Linux:
   # source venv/bin/activate

   pip install -r requirements.txt
   ```
   *(Nếu chỉ chạy chế độ lưu file `database/mock_db.json` chưa nối MySQL, tối thiểu chỉ cần `pip install flask`.)*

3. **Nạp cấu trúc & dữ liệu mẫu vào MySQL:**
   Cấu hình thông tin kết nối MySQL trong `.env` (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DB`), sau đó chạy:
   ```bash
   python database/seed_admin.py --reset
   ```

4. **Build giao diện Frontend:**
   ```bash
   cd frontend
   npm install
   npm run build
   cd ..
   ```

5. **Khởi chạy ứng dụng:**
   ```bash
   python run.py
   ```
   Mở trình duyệt tại **`http://127.0.0.1:5000`**.

## Chế độ phát triển Frontend (tùy chọn)
Nếu đang chỉnh sửa giao diện React và muốn tự động tải lại trang khi sửa code:
- **Terminal 1 (Backend):**
  ```bash
  python run.py
  ```
- **Terminal 2 (Frontend Vite Dev Server — tự proxy `/api` sang `:5000`):**
  ```bash
  cd frontend
  npm run dev
  ```
  Mở trình duyệt tại **`http://localhost:5173`**. Sau khi sửa xong, chạy `npm run build` trong `frontend/` để cập nhật bản chạy gộp trên Flask.

## Tài khoản dùng thử (Demo Accounts)

| Username | Mật khẩu | Vai trò | Quyền hạn |
| :--- | :--- | :--- | :--- |
| `admin` | `admin123` | `manager` (Quản lý) | Toàn bộ 11 màn hình & API quản trị |
| `nhanvien` | `123456` | `staff` (Nhân viên) | Tổng quan, Bán hàng (POS), Hóa đơn cá nhân, Sản phẩm (chỉ xem), Lịch sử xuất/nhập, Báo cáo lệch kho, Cảnh báo tồn kho |
| `tuyen` | `123456` | `staff` (Nhân viên) | Giống `nhanvien` |

## Tài liệu tham khảo thêm
- Chi tiết các API endpoint: [`API_DOCS.md`](API_DOCS.md)
- Lược đồ cơ sở dữ liệu MySQL: [`database/schema.sql`](database/schema.sql)
