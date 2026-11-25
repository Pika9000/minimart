import mysql.connector
from werkzeug.security import generate_password_hash
from dotenv import load_dotenv
import os

load_dotenv()

def create_admin():
    conn = mysql.connector.connect(
        host=os.environ.get('MYSQL_HOST', 'localhost'),
        user=os.environ.get('MYSQL_USER', 'root'),
        password=os.environ.get('MYSQL_PASSWORD', ''),
        database=os.environ.get('MYSQL_DB', 'mini_supermarket')
    )
    cursor = conn.cursor()

    # Thêm user admin
    username = 'admin'
    password = generate_password_hash('admin123')
    fullname = 'Quản trị viên'
    
    # Lấy id của role Manager
    cursor.execute("SELECT id FROM roles WHERE name = 'Manager'")
    role = cursor.fetchone()
    
    if role:
        role_id = role[0]
        try:
            cursor.execute(
                "INSERT INTO users (username, password, fullname, role_id) VALUES (%s, %s, %s, %s)",
                (username, password, fullname, role_id)
            )
            conn.commit()
            print("Đã tạo user admin thành công! (admin / admin123)")
        except mysql.connector.Error as err:
            print(f"Lỗi: {err}")
    else:
        print("Không tìm thấy role 'Manager'. Hãy đảm bảo bạn đã chạy script database/schema.sql")

    cursor.close()
    conn.close()

if __name__ == '__main__':
    create_admin()
