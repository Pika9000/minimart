from pathlib import Path

from flask import Flask, request, send_from_directory

from app.models.store import Store, _DEFAULT_SENTINEL
from config import Config

try:
    from flask_session import Session
except ImportError:
    Session = None

DIST_DIR = Path(__file__).resolve().parents[1] / 'frontend' / 'dist'


def get_db_connection():
    import mysql.connector
    return mysql.connector.connect(
        host=Config.MYSQL_HOST,
        port=Config.MYSQL_PORT,
        user=Config.MYSQL_USER,
        password=Config.MYSQL_PASSWORD,
        database=Config.MYSQL_DB,
    )


def create_app(config_class=Config, store_path: str | None = _DEFAULT_SENTINEL):
    app = Flask(__name__)
    app.config.from_object(config_class)

    if Session is not None:
        Session(app)

    backend = str(app.config.get('STORAGE_BACKEND', 'mysql')).lower()
    if store_path != _DEFAULT_SENTINEL or backend == 'json':
        app.store = Store(db_path=store_path)
    else:
        from app.models.mysql_store import MySQLStore
        app.store = MySQLStore(
            host=app.config['MYSQL_HOST'],
            port=int(app.config.get('MYSQL_PORT', 3306)),
            user=app.config['MYSQL_USER'],
            password=app.config['MYSQL_PASSWORD'],
            database=app.config['MYSQL_DB'],
        )

    @app.after_request
    def add_cors_headers(response):
        origin = request.headers.get('Origin')
        response.headers['Access-Control-Allow-Origin'] = origin or '*'
        if origin:
            response.headers['Access-Control-Allow-Credentials'] = 'true'
            response.headers['Vary'] = 'Origin'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-User-Role'
        response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        return response

    # Đăng ký Blueprints (Controllers)
    from app.controllers.auth_controller import auth_bp
    app.register_blueprint(auth_bp)

    from app.controllers.api_controller import api_bp
    app.register_blueprint(api_bp)

    @app.route('/')
    def index():
        if (DIST_DIR / 'index.html').exists():
            return send_from_directory(DIST_DIR, 'index.html')
        return (
            "<h2>Mini Supermarket API Server is running!</h2>"
            "<p>Chưa có bản build giao diện. Hãy chạy <code>cd frontend && npm run build</code>.</p>"
        )

    @app.route('/assets/<path:filename>')
    def frontend_assets(filename: str):
        return send_from_directory(DIST_DIR / 'assets', filename)

    @app.route('/manager')
    def manager_dashboard():
        from flask import session
        if session.get('role') != 'Manager':
            return "Unauthorized", 403
        return "Manager Dashboard - Welcome " + session.get('username') + " <a href='/auth/logout'>Logout</a>"

    @app.route('/staff')
    def staff_dashboard():
        from flask import session
        if session.get('role') != 'Staff':
            return "Unauthorized", 403
        return "Staff Dashboard - Welcome " + session.get('username') + " <a href='/auth/logout'>Logout</a>"

    return app
