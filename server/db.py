import sqlite3
import os
import secrets
import hashlib
import time
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'inscope.db')

def get_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()

    # Users table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        name TEXT NOT NULL,
        currency TEXT DEFAULT 'USD',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Sessions table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    """)

    # Projects table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        client_name TEXT NOT NULL,
        client_email TEXT,
        price REAL NOT NULL,
        currency TEXT DEFAULT 'USD',
        deadline TEXT,
        status TEXT DEFAULT 'draft', -- draft, pending_approval, scope_approved
        revision_rounds INTEGER DEFAULT 2,
        additional_rate REAL DEFAULT 75.0,
        share_token TEXT UNIQUE NOT NULL,
        approved_at TIMESTAMP,
        approved_by_name TEXT,
        approved_by_email TEXT,
        declined_at TIMESTAMP,
        declined_by_name TEXT,
        declined_by_email TEXT,
        decline_reason TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    """)

    # Ensure decline columns exist if table was already created
    for col, col_type in [
        ('declined_at', 'TIMESTAMP'),
        ('declined_by_name', 'TEXT'),
        ('declined_by_email', 'TEXT'),
        ('decline_reason', 'TEXT'),
        ('scope_viewed_at', 'TIMESTAMP'),
    ]:
        try:
            cursor.execute(f"ALTER TABLE projects ADD COLUMN {col} {col_type}")
        except sqlite3.OperationalError:
            pass

    # Scope deliverables
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS scope_deliverables (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        item_text TEXT NOT NULL,
        sort_order INTEGER DEFAULT 0,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    """)

    # Scope included
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS scope_included (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        item_text TEXT NOT NULL,
        sort_order INTEGER DEFAULT 0,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    """)

    # Scope excluded
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS scope_excluded (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        item_text TEXT NOT NULL,
        sort_order INTEGER DEFAULT 0,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    """)

    # Change requests table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS change_requests (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        request_number INTEGER NOT NULL,
        description TEXT NOT NULL,
        price REAL NOT NULL,
        extra_days INTEGER DEFAULT 0,
        status TEXT DEFAULT 'pending', -- pending, approved, declined
        share_token TEXT UNIQUE NOT NULL,
        approved_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    """)

    # Activity logs
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        description TEXT NOT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    """)

    conn.commit()
    conn.close()

# Password hashing helpers
def hash_password(password, salt=None):
    if not salt:
        salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt.encode('utf-8'), 100000)
    return key.hex(), salt

def verify_password(password, stored_hash, salt):
    key, _ = hash_password(password, salt)
    return key == stored_hash

# User & Session helpers
def create_user(email, password, name, currency='USD'):
    conn = get_db()
    cursor = conn.cursor()
    user_id = f"usr_{secrets.token_hex(8)}"
    pwd_hash, salt = hash_password(password)
    try:
        cursor.execute(
            "INSERT INTO users (id, email, password_hash, salt, name, currency) VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, email.lower().strip(), pwd_hash, salt, name, currency)
        )
        conn.commit()
        return user_id
    except sqlite3.IntegrityError:
        return None
    finally:
        conn.close()

def authenticate_user(email, password):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE email = ?", (email.lower().strip(),))
    user = cursor.fetchone()
    conn.close()
    if user and verify_password(password, user['password_hash'], user['salt']):
        return dict(user)
    return None

def create_session(user_id):
    conn = get_db()
    cursor = conn.cursor()
    token = f"sess_{secrets.token_hex(24)}"
    expires_at = datetime.fromtimestamp(time.time() + 30 * 86400).strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", (token, user_id, expires_at))
    conn.commit()
    conn.close()
    return token

def get_user_by_session(token):
    if not token:
        return None
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT u.id, u.email, u.name, u.currency 
        FROM sessions s 
        JOIN users u ON s.user_id = u.id 
        WHERE s.token = ? AND datetime(s.expires_at) > datetime('now')
    """, (token,))
    user = cursor.fetchone()
    conn.close()
    return dict(user) if user else None

def delete_session(token):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM sessions WHERE token = ?", (token,))
    conn.commit()
    conn.close()

# Activity Logging
def log_activity(project_id, event_type, description):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO activity_logs (project_id, event_type, description) VALUES (?, ?, ?)",
        (project_id, event_type, description)
    )
    conn.commit()
    conn.close()

# Initialize DB on load
init_db()
