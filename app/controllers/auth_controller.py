from flask import Blueprint, render_template, request, redirect, url_for, session, flash
from werkzeug.security import check_password_hash, generate_password_hash
from app import get_db_connection

auth_bp = Blueprint('auth', __name__, url_prefix='/auth')

@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form['username']
        password = request.form['password']
        
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT users.*, roles.name as role_name FROM users JOIN roles ON users.role_id = roles.id WHERE username = %s", (username,))
        user = cursor.fetchone()
        cursor.close()
        conn.close()

        if user and check_password_hash(user['password'], password):
            session['user_id'] = user['id']
            session['username'] = user['username']
            session['role'] = user['role_name']
            
            flash('Đăng nhập thành công!', 'success')
            if user['role_name'] == 'Manager':
                return redirect(url_for('manager_dashboard')) # Sẽ tạo sau
            else:
                return redirect(url_for('staff_dashboard')) # Sẽ tạo sau
        else:
            flash('Sai tên đăng nhập hoặc mật khẩu', 'danger')

    return render_template('auth/login.html')

@auth_bp.route('/logout')
def logout():
    session.clear()
    flash('Đã đăng xuất', 'success')
    return redirect(url_for('auth.login'))
