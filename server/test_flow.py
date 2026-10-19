import urllib.request
import json
import time
import subprocess
import sys
import os

BASE_URL = 'http://127.0.0.1:8080'

def request(path, method='GET', data=None, headers=None):
    url = f"{BASE_URL}{path}"
    req_headers = {'Content-Type': 'application/json'}
    if headers:
        req_headers.update(headers)
    
    body = json.dumps(data).encode('utf-8') if data else None
    req = urllib.request.Request(url, data=body, headers=req_headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as resp:
            resp_body = resp.read().decode('utf-8')
            return resp.status, json.loads(resp_body) if resp_body else {}
    except urllib.error.HTTPError as e:
        resp_body = e.read().decode('utf-8')
        return e.code, json.loads(resp_body) if resp_body else {}

def run_test():
    print("=== STARTING INSCOPE AUTOMATED INTEGRATION TEST ===")
    
    # 1. Signup test user
    signup_data = {
        "email": f"test_freelancer_{int(time.time())}@example.com",
        "password": "Password123!",
        "name": "Sarah Miller",
        "currency": "USD"
    }
    status, res = request('/api/auth/signup', 'POST', signup_data)
    assert status == 200, f"Signup failed: {res}"
    token = res['token']
    user = res['user']
    print(f"[OK] Step 1: User Signup Successful -> User ID: {user['id']}")

    auth_header = {'Authorization': f"Bearer {token}"}

    # 2. Auth Me check
    status, res = request('/api/auth/me', 'GET', headers=auth_header)
    assert status == 200 and res['user']['name'] == 'Sarah Miller', f"Auth me failed: {res}"
    print("[OK] Step 2: Auth Me check passed")

    # 3. Create Project: Website Redesign ($1,500)
    project_payload = {
        "name": "Website Redesign",
        "client_name": "John Smith",
        "client_email": "john@acme.com",
        "price": 1500.0,
        "currency": "USD",
        "deadline": "2026-09-10",
        "revision_rounds": 2,
        "additional_rate": 75.0,
        "deliverables": ["5 pages", "Responsive design", "Contact form"],
        "included": ["5 pages", "Responsive design", "Contact form"],
        "excluded": ["Copywriting", "SEO", "Hosting", "Additional pages"]
    }
    status, res = request('/api/projects', 'POST', project_payload, headers=auth_header)
    assert status == 201, f"Project creation failed: {res}"
    project_id = res['project_id']
    share_token = res['share_token']
    print(f"[OK] Step 3: Project Created -> Project ID: {project_id}, Share Token: {share_token}")

    # 4. Unauthenticated Client Views Scope Document
    status, res = request(f'/api/public/scope/{share_token}', 'GET')
    assert status == 200 and res['scope']['name'] == 'Website Redesign', f"Public scope fetch failed: {res}"
    print("[OK] Step 4: Unauthenticated Client fetched scope document successfully")

    # 5. Client Approves Scope Document
    approve_payload = {"client_name": "John Smith", "client_email": "john@acme.com"}
    status, res = request(f'/api/public/scope/{share_token}/approve', 'POST', approve_payload)
    assert status == 200 and res['success'] is True, f"Scope approval failed: {res}"
    print("[OK] Step 5: Client approved scope baseline successfully")

    # 6. Verify Freelancer Sees Scope Approved Status
    status, res = request(f'/api/projects/{project_id}', 'GET', headers=auth_header)
    assert status == 200 and res['project']['status'] == 'scope_approved', f"Project status check failed: {res}"
    assert res['project']['price'] == 1500.0, f"Project baseline price mismatch: {res['project']['price']}"
    print("[OK] Step 6: Freelancer Dashboard confirms 'Scope Approved' status")

    # 7. Freelancer Creates Change Request: "Add blog section" (+ $150, + 2 days)
    cr_payload = {
        "description": "Add blog section",
        "price": 150.0,
        "extra_days": 2
    }
    status, res = request(f'/api/projects/{project_id}/change-requests', 'POST', cr_payload, headers=auth_header)
    assert status == 201, f"Change request creation failed: {res}"
    cr_share_token = res['share_token']
    print(f"[OK] Step 7: Change Request Created -> CR Token: {cr_share_token}")

    # 8. Unauthenticated Client Views Change Request
    status, res = request(f'/api/public/change-request/{cr_share_token}', 'GET')
    assert status == 200 and res['change_request']['price'] == 150.0, f"CR public fetch failed: {res}"
    assert res['change_request']['new_total_price'] == 1650.0, f"New total calculation failed: {res['change_request']['new_total_price']}"
    print(f"[OK] Step 8: Client views change request -> Original: $1,500, Extra: $150, Calculated Total: $1,650")

    # 9. Client Approves Change Request
    status, res = request(f'/api/public/change-request/{cr_share_token}/respond', 'POST', {'action': 'approve'})
    assert status == 200 and res['status'] == 'approved', f"CR approval failed: {res}"
    print("[OK] Step 9: Client approved Change Request")

    # 10. Verify Project Total Value is Updated to $1,650
    status, res = request(f'/api/projects/{project_id}', 'GET', headers=auth_header)
    assert status == 200 and res['project']['total_value'] == 1650.0, f"Updated project value mismatch: {res['project']['total_value']}"
    print("[OK] Step 10: Verified Project Total Value successfully updated to $1,650.00!")

    print("\nALL 10 AUTOMATED VERIFICATION CHECKS PASSED PERFECTLY!")

if __name__ == '__main__':
    run_test()
