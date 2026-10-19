import os
import json
import secrets
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse
from datetime import datetime
import db

PORT = 8080
PUBLIC_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')

class InScopeHandler(BaseHTTPRequestHandler):

    def send_json(self, data, status=200, headers=None):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        if headers:
            for k, v in headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(json.dumps(data).encode('utf-8'))

    def send_error_msg(self, message, status=400):
        self.send_json({'error': message}, status=status)

    def serve_file(self, path, mime_type='text/html'):
        if not os.path.exists(path):
            # Fallback to index.html for SPA routing
            path = os.path.join(PUBLIC_DIR, 'index.html')
            mime_type = 'text/html'
            
        with open(path, 'rb') as f:
            content = f.read()
            
        self.send_response(200)
        self.send_header('Content-Type', mime_type)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        self.wfile.write(content)

    def get_auth_token(self):
        # Header Authorization: Bearer <token>
        auth = self.headers.get('Authorization')
        if auth and auth.startswith('Bearer '):
            return auth.split(' ')[1]
        
        # Cookie session
        cookie_header = self.headers.get('Cookie')
        if cookie_header:
            cookies = dict(item.strip().split('=', 1) for item in cookie_header.split(';') if '=' in item)
            return cookies.get('inscope_session')
        return None

    def get_current_user(self):
        token = self.get_auth_token()
        if not token:
            return None
        return db.get_user_by_session(token)

    def parse_json_body(self):
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length == 0:
            return {}
        body = self.rfile.read(content_length).decode('utf-8')
        try:
            return json.loads(body)
        except json.JSONDecodeError:
            return {}

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        # Static Assets & SPA Router
        if not path.startswith('/api/'):
            if path == '/' or not os.path.splitext(path)[1]:
                return self.serve_file(os.path.join(PUBLIC_DIR, 'index.html'), 'text/html')
            
            rel_path = path.lstrip('/')
            file_path = os.path.join(PUBLIC_DIR, rel_path)
            
            ext = os.path.splitext(path)[1].lower()
            mime_map = {
                '.css': 'text/css',
                '.js': 'application/javascript',
                '.json': 'application/json',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.svg': 'image/svg+xml',
                '.ico': 'image/x-icon'
            }
            mime = mime_map.get(ext, 'application/octet-stream')
            return self.serve_file(file_path, mime)

        # API Endpoints
        # 1. Auth Me
        if path == '/api/auth/me':
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)
            return self.send_json({'user': user})

        # 2. Get Projects
        if path == '/api/projects':
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)
            
            conn = db.get_db()
            cursor = conn.cursor()
            cursor.execute("""
                SELECT p.*, 
                    (SELECT COUNT(*) FROM change_requests cr WHERE cr.project_id = p.id) as change_count,
                    (SELECT COALESCE(SUM(price), 0) FROM change_requests cr WHERE cr.project_id = p.id AND cr.status = 'approved') as approved_changes_total
                FROM projects p 
                WHERE p.user_id = ? 
                ORDER BY p.created_at DESC
            """, (user['id'],))
            rows = cursor.fetchall()
            conn.close()

            projects = []
            for r in rows:
                p_dict = dict(r)
                p_dict['total_value'] = p_dict['price'] + p_dict['approved_changes_total']
                projects.append(p_dict)
            
            return self.send_json({'projects': projects})

        # 3. Get Single Project
        if path.startswith('/api/projects/'):
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)
            
            project_id = path.split('/')[3]
            conn = db.get_db()
            cursor = conn.cursor()
            
            cursor.execute("SELECT * FROM projects WHERE id = ? AND user_id = ?", (project_id, user['id']))
            p_row = cursor.fetchone()
            if not p_row:
                conn.close()
                return self.send_error_msg('Project not found', 404)
            
            project = dict(p_row)

            # Fetch Deliverables
            cursor.execute("SELECT item_text FROM scope_deliverables WHERE project_id = ? ORDER BY sort_order", (project_id,))
            deliverables = [r['item_text'] for r in cursor.fetchall()]

            # Fetch Included
            cursor.execute("SELECT item_text FROM scope_included WHERE project_id = ? ORDER BY sort_order", (project_id,))
            included = [r['item_text'] for r in cursor.fetchall()]

            # Fetch Excluded
            cursor.execute("SELECT item_text FROM scope_excluded WHERE project_id = ? ORDER BY sort_order", (project_id,))
            excluded = [r['item_text'] for r in cursor.fetchall()]

            # Fetch Change Requests
            cursor.execute("SELECT * FROM change_requests WHERE project_id = ? ORDER BY request_number ASC", (project_id,))
            change_requests = [dict(r) for r in cursor.fetchall()]

            # Fetch Activity Logs
            cursor.execute("SELECT * FROM activity_logs WHERE project_id = ? ORDER BY timestamp DESC", (project_id,))
            activities = [dict(r) for r in cursor.fetchall()]

            conn.close()

            approved_changes_sum = sum(cr['price'] for cr in change_requests if cr['status'] == 'approved')
            project['deliverables'] = deliverables
            project['included'] = included
            project['excluded'] = excluded
            project['change_requests'] = change_requests
            project['activities'] = activities
            project['approved_changes_total'] = approved_changes_sum
            project['total_value'] = project['price'] + approved_changes_sum

            return self.send_json({'project': project})

        # 4. Public Scope View
        if path.startswith('/api/public/scope/'):
            share_token = path.split('/')[4]
            conn = db.get_db()
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT p.*, u.name as freelancer_name, u.email as freelancer_email
                FROM projects p 
                JOIN users u ON p.user_id = u.id 
                WHERE p.share_token = ?
            """, (share_token,))
            p_row = cursor.fetchone()
            if not p_row:
                conn.close()
                return self.send_error_msg('Scope document not found', 404)
            
            project = dict(p_row)

            # Record first scope view if never viewed before
            if not project.get('scope_viewed_at'):
                now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                cursor.execute("UPDATE projects SET scope_viewed_at = ? WHERE id = ? AND scope_viewed_at IS NULL", (now_str, project['id']))
                conn.commit()
                project['scope_viewed_at'] = now_str

            # Deliverables, Included, Excluded
            cursor.execute("SELECT item_text FROM scope_deliverables WHERE project_id = ? ORDER BY sort_order", (project['id'],))
            project['deliverables'] = [r['item_text'] for r in cursor.fetchall()]

            cursor.execute("SELECT item_text FROM scope_included WHERE project_id = ? ORDER BY sort_order", (project['id'],))
            project['included'] = [r['item_text'] for r in cursor.fetchall()]

            cursor.execute("SELECT item_text FROM scope_excluded WHERE project_id = ? ORDER BY sort_order", (project['id'],))
            project['excluded'] = [r['item_text'] for r in cursor.fetchall()]

            conn.close()
            return self.send_json({'scope': project})

        # 5. Public Change Request View
        if path.startswith('/api/public/change-request/'):
            token = path.split('/')[4]
            conn = db.get_db()
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT cr.*, p.name as project_name, p.price as original_project_price, p.currency, p.client_name, u.name as freelancer_name,
                    (SELECT COALESCE(SUM(c.price), 0) FROM change_requests c WHERE c.project_id = p.id AND c.status = 'approved' AND c.id != cr.id) as previously_approved_changes
                FROM change_requests cr
                JOIN projects p ON cr.project_id = p.id
                JOIN users u ON p.user_id = u.id
                WHERE cr.share_token = ?
            """, (token,))
            cr_row = cursor.fetchone()
            if not cr_row:
                conn.close()
                return self.send_error_msg('Change request not found', 404)
            
            cr = dict(cr_row)
            baseline = cr['original_project_price'] + cr['previously_approved_changes']
            cr['baseline_price'] = baseline
            cr['new_total_price'] = baseline + cr['price']

            conn.close()
            return self.send_json({'change_request': cr})

        return self.send_error_msg('Endpoint not found', 404)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        body = self.parse_json_body()

        # 1. Auth Signup
        if path == '/api/auth/signup':
            email = body.get('email')
            password = body.get('password')
            name = body.get('name')
            currency = body.get('currency', 'USD')

            if not email or not password or not name:
                return self.send_error_msg('Please fill out all required fields')

            user_id = db.create_user(email, password, name, currency)
            if not user_id:
                return self.send_error_msg('An account with this email already exists')

            token = db.create_session(user_id)
            user = db.get_user_by_session(token)
            
            cookie = f"inscope_session={token}; Path=/; HttpOnly; SameSite=Lax"
            return self.send_json({'token': token, 'user': user}, headers={'Set-Cookie': cookie})

        # 2. Auth Login
        if path == '/api/auth/login':
            email = body.get('email')
            password = body.get('password')

            if not email or not password:
                return self.send_error_msg('Email and password are required')

            user = db.authenticate_user(email, password)
            if not user:
                return self.send_error_msg('Invalid email or password')

            token = db.create_session(user['id'])
            user_data = db.get_user_by_session(token)

            cookie = f"inscope_session={token}; Path=/; HttpOnly; SameSite=Lax"
            return self.send_json({'token': token, 'user': user_data}, headers={'Set-Cookie': cookie})

        # 3. Auth Logout
        if path == '/api/auth/logout':
            token = self.get_auth_token()
            if token:
                db.delete_session(token)
            cookie = "inscope_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"
            return self.send_json({'success': True}, headers={'Set-Cookie': cookie})

        # 4. Create Project Flow
        if path == '/api/projects':
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)

            name = body.get('name')
            client_name = body.get('client_name')
            client_email = body.get('client_email', '')
            price = float(body.get('price', 0))
            currency = body.get('currency', user.get('currency', 'USD'))
            deadline = body.get('deadline', '')
            revision_rounds = int(body.get('revision_rounds', 2))
            additional_rate = float(body.get('additional_rate', 75.0))
            
            deliverables = body.get('deliverables', [])
            included = body.get('included', [])
            excluded = body.get('excluded', [])

            if not name or not client_name or price <= 0:
                return self.send_error_msg('Project name, client name, and valid price are required')

            project_id = f"prj_{secrets.token_hex(8)}"
            share_token = f"sc_{secrets.token_hex(16)}"

            conn = db.get_db()
            cursor = conn.cursor()

            cursor.execute("""
                INSERT INTO projects (id, user_id, name, client_name, client_email, price, currency, deadline, status, revision_rounds, additional_rate, share_token)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?)
            """, (project_id, user['id'], name, client_name, client_email, price, currency, deadline, revision_rounds, additional_rate, share_token))

            for idx, item in enumerate(deliverables):
                if item and item.strip():
                    cursor.execute("INSERT INTO scope_deliverables (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, item.strip(), idx))

            for idx, item in enumerate(included):
                if item and item.strip():
                    cursor.execute("INSERT INTO scope_included (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, item.strip(), idx))

            for idx, item in enumerate(excluded):
                if item and item.strip():
                    cursor.execute("INSERT INTO scope_excluded (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, item.strip(), idx))

            conn.commit()
            conn.close()

            db.log_activity(project_id, 'project_created', f'Project scope created for {client_name}')
            db.log_activity(project_id, 'scope_sent', f'Scope link generated for {client_name}')

            return self.send_json({'project_id': project_id, 'share_token': share_token}, status=201)

        # 5. Create Demo Project
        if path == '/api/projects/demo':
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)

            project_id = f"prj_{secrets.token_hex(8)}"
            share_token = f"sc_demo_{secrets.token_hex(8)}"
            cr_share_token = f"cr_demo_{secrets.token_hex(8)}"

            conn = db.get_db()
            cursor = conn.cursor()

            cursor.execute("""
                INSERT INTO projects (id, user_id, name, client_name, client_email, price, currency, deadline, status, revision_rounds, additional_rate, share_token, approved_at, approved_by_name, approved_by_email)
                VALUES (?, ?, 'Website Redesign', 'John Smith', 'john@acme.com', 1500.00, 'USD', '2026-09-10', 'scope_approved', 2, 75.0, ?, ?, 'John Smith', 'john@acme.com')
            """, (project_id, user['id'], share_token, datetime.now().strftime('%Y-%m-%d %H:%M:%S')))

            deliverables = ["5-page website design", "Responsive mobile & desktop layout", "Custom contact form integration", "Basic analytics setup"]
            included = ["5 custom page layouts", "Mobile & Tablet responsive optimization", "Contact form with email notification", "2 revision rounds"]
            excluded = ["Copywriting and text creation", "SEO optimization & keyword research", "Website hosting and domain purchase", "Additional pages or blog setup"]

            for idx, d in enumerate(deliverables):
                cursor.execute("INSERT INTO scope_deliverables (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, d, idx))
            for idx, inc in enumerate(included):
                cursor.execute("INSERT INTO scope_included (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, inc, idx))
            for idx, exc in enumerate(excluded):
                cursor.execute("INSERT INTO scope_excluded (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, exc, idx))

            # Demo Change Request
            cr_id = f"cr_{secrets.token_hex(8)}"
            cursor.execute("""
                INSERT INTO change_requests (id, project_id, request_number, description, price, extra_days, status, share_token, approved_at)
                VALUES (?, ?, 1, 'Add blog section with CMS dynamic layout', 150.00, 2, 'approved', ?, ?)
            """, (cr_id, project_id, cr_share_token, datetime.now().strftime('%Y-%m-%d %H:%M:%S')))

            conn.commit()
            conn.close()

            db.log_activity(project_id, 'project_created', 'Project created for John Smith')
            db.log_activity(project_id, 'scope_sent', 'Scope sent to John Smith')
            db.log_activity(project_id, 'scope_approved', 'Scope approved by John Smith ($1,500 baseline set)')
            db.log_activity(project_id, 'change_request_created', 'Change Request #001 created: Add blog section (+$150)')
            db.log_activity(project_id, 'change_request_approved', 'Change Request #001 approved by John Smith. New Total: $1,650')

            return self.send_json({'project_id': project_id, 'share_token': share_token})

        # 6. Client Scope Approval
        if path.startswith('/api/public/scope/') and path.endswith('/approve'):
            parts = path.split('/')
            share_token = parts[4]

            client_name = body.get('client_name', 'Client')
            client_email = body.get('client_email', '')

            conn = db.get_db()
            cursor = conn.cursor()
            
            cursor.execute("SELECT id, name, client_name FROM projects WHERE share_token = ?", (share_token,))
            p_row = cursor.fetchone()
            if not p_row:
                conn.close()
                return self.send_error_msg('Scope document not found', 404)
            
            project_id = p_row['id']
            now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

            cursor.execute("""
                UPDATE projects 
                SET status = 'scope_approved', approved_at = ?, approved_by_name = ?, approved_by_email = ?, updated_at = ?
                WHERE id = ?
            """, (now_str, client_name, client_email, now_str, project_id))

            conn.commit()
            conn.close()

            db.log_activity(project_id, 'scope_approved', f'Scope formally approved by {client_name}')

            return self.send_json({'success': True, 'approved_at': now_str, 'client_name': client_name})

        # 7. Create Change Request (Freelancer)
        if path.startswith('/api/projects/') and path.endswith('/change-requests'):
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)

            project_id = path.split('/')[3]
            description = body.get('description')
            price = float(body.get('price', 0))
            extra_days = int(body.get('extra_days', 0))

            if not description or price <= 0:
                return self.send_error_msg('Valid description and price are required')

            conn = db.get_db()
            cursor = conn.cursor()

            cursor.execute("SELECT COUNT(*) as count FROM change_requests WHERE project_id = ?", (project_id,))
            req_num = cursor.fetchone()['count'] + 1

            cr_id = f"cr_{secrets.token_hex(8)}"
            share_token = f"cr_{secrets.token_hex(16)}"

            cursor.execute("""
                INSERT INTO change_requests (id, project_id, request_number, description, price, extra_days, status, share_token)
                VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
            """, (cr_id, project_id, req_num, description, price, extra_days, share_token))

            conn.commit()
            conn.close()

            db.log_activity(project_id, 'change_request_created', f'Change Request #{req_num:03d} created: {description} (+{user["currency"]} ${price})')

            return self.send_json({'change_request_id': cr_id, 'share_token': share_token}, status=201)

        # 8. Client Change Request Response (Approve / Decline)
        if path.startswith('/api/public/change-request/') and path.endswith('/respond'):
            token = path.split('/')[4]
            action = body.get('action') # 'approve' or 'decline'

            if action not in ['approve', 'decline']:
                return self.send_error_msg('Invalid action')

            conn = db.get_db()
            cursor = conn.cursor()

            cursor.execute("SELECT cr.*, p.id as p_id, p.client_name FROM change_requests cr JOIN projects p ON cr.project_id = p.id WHERE cr.share_token = ?", (token,))
            cr_row = cursor.fetchone()
            if not cr_row:
                conn.close()
                return self.send_error_msg('Change request not found', 404)

            cr = dict(cr_row)
            new_status = 'approved' if action == 'approve' else 'declined'
            now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

            cursor.execute("UPDATE change_requests SET status = ?, approved_at = ? WHERE id = ?", (new_status, now_str, cr['id']))
            conn.commit()
            conn.close()

            if action == 'approve':
                db.log_activity(cr['p_id'], 'change_request_approved', f'Change Request #{cr["request_number"]:03d} approved by client (+${cr["price"]})')
            else:
                db.log_activity(cr['p_id'], 'change_request_declined', f'Change Request #{cr["request_number"]:03d} declined by client')

            return self.send_json({'success': True, 'status': new_status, 'approved_at': now_str})

        return self.send_error_msg('Endpoint not found', 404)

    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        body = self.get_body_json()

        if path.startswith('/api/projects/'):
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)
            
            project_id = path.split('/')[3]
            conn = db.get_db()
            cursor = conn.cursor()

            cursor.execute("SELECT * FROM projects WHERE id = ? AND user_id = ?", (project_id, user['id']))
            project = cursor.fetchone()
            if not project:
                conn.close()
                return self.send_error_msg('Project not found', 404)

            if project['status'] == 'scope_approved':
                conn.close()
                return self.send_error_msg('This project scope has already been approved and locked. Modifications are not permitted.', 403)

            name = body.get('project_name') or body.get('name') or project['name']
            price = float(body.get('price', project['price']))
            deadline = body.get('deadline') or project['deadline']
            revision_rounds = int(body.get('revision_rounds', project['revision_rounds']))
            additional_rate = float(body.get('additional_rate', project['additional_rate']))
            resend = bool(body.get('resend', False))
            now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

            new_status = 'pending_approval' if resend else project['status']

            cursor.execute("""
                UPDATE projects
                SET name = ?, price = ?, deadline = ?, revision_rounds = ?, additional_rate = ?, status = ?, updated_at = ?
                WHERE id = ? AND user_id = ?
            """, (name, price, deadline, revision_rounds, additional_rate, new_status, now_str, project_id, user['id']))

            deliverables = body.get('deliverables')
            included = body.get('included')
            excluded = body.get('excluded')

            if deliverables is not None or included is not None:
                cursor.execute("DELETE FROM scope_deliverables WHERE project_id = ?", (project_id,))
                cursor.execute("DELETE FROM scope_included WHERE project_id = ?", (project_id,))
                if deliverables:
                    for idx, d in enumerate(deliverables):
                        if d.strip():
                            cursor.execute("INSERT INTO scope_deliverables (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, d.strip(), idx))
                if included:
                    for idx, inc in enumerate(included):
                        if inc.strip():
                            cursor.execute("INSERT INTO scope_included (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, inc.strip(), idx))

            if excluded is not None:
                cursor.execute("DELETE FROM scope_excluded WHERE project_id = ?", (project_id,))
                for idx, exc in enumerate(excluded):
                    if exc.strip():
                        cursor.execute("INSERT INTO scope_excluded (project_id, item_text, sort_order) VALUES (?, ?, ?)", (project_id, exc.strip(), idx))

            conn.commit()
            conn.close()

            if resend:
                db.log_activity(project_id, 'scope_sent', f'Scope revised and resent to {project["client_name"]}')
            else:
                db.log_activity(project_id, 'scope_updated', 'Scope details edited by freelancer')

            return self.send_json({'success': True, 'resent': resend})

        return self.send_error_msg('Endpoint not found', 404)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path.startswith('/api/projects/'):
            user = self.get_current_user()
            if not user:
                return self.send_error_msg('Unauthorized', 401)
            
            project_id = path.split('/')[3]
            conn = db.get_db()
            cursor = conn.cursor()
            cursor.execute("DELETE FROM projects WHERE id = ? AND user_id = ?", (project_id, user['id']))
            conn.commit()
            conn.close()
            return self.send_json({'success': True})

        return self.send_error_msg('Endpoint not found', 404)

def run_server():
    server_address = ('', PORT)
    httpd = HTTPServer(server_address, InScopeHandler)
    print(f"InScope Server running at http://localhost:{PORT}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer shutting down.")
        httpd.server_close()

if __name__ == '__main__':
    run_server()
