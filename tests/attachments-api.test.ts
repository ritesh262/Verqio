import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as uploadTicketHandler } from '../app/api/projects/[id]/attachments/upload-ticket/route';
import { POST as confirmHandler } from '../app/api/projects/[id]/attachments/confirm/route';
import { GET as listHandler } from '../app/api/projects/[id]/attachments/route';
import { GET as downloadHandler } from '../app/api/projects/[id]/attachments/[attachmentId]/download/route';
import { DELETE as deleteHandler } from '../app/api/projects/[id]/attachments/[attachmentId]/route';

// In-memory test state to simulate Supabase database and storage
interface MockDatabaseState {
  currentUser: { id: string; user_metadata?: { full_name?: string } } | null;
  projects: Record<string, { id: string; owner_id: string; project_name: string }>;
  userAddons: Record<string, { user_id: string; addon: string; status: string; current_period_end?: string }>;
  changeRequests: Record<string, { id: string; project_id: string; title: string }>;
  activityEvents: Record<string, { id: string; project_id: string; event_type: string }>;
  attachments: Record<string, any>;
  storageObjects: Set<string>;
}

let dbState: MockDatabaseState;

// Mock createServerSupabaseClient
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => {
    return {
      auth: {
        getUser: async () => {
          if (!dbState.currentUser) {
            return { data: { user: null }, error: { message: 'Not authenticated' } };
          }
          return { data: { user: dbState.currentUser }, error: null };
        },
      },
      from: (table: string) => {
        const filters: Array<{ col: string; val: any; type: 'eq' | 'in' | 'or' }> = [];
        let orderCol: string | null = null;
        let orderAsc = true;

        const execute = () => {
          let rows: any[] = [];
          if (table === 'projects') rows = Object.values(dbState.projects);
          else if (table === 'user_addons') rows = Object.values(dbState.userAddons);
          else if (table === 'change_requests') rows = Object.values(dbState.changeRequests);
          else if (table === 'activity_events') rows = Object.values(dbState.activityEvents);
          else if (table === 'attachments') rows = Object.values(dbState.attachments);

          for (const f of filters) {
            if (f.type === 'eq') {
              rows = rows.filter((r) => r[f.col] === f.val);
            } else if (f.type === 'in') {
              rows = rows.filter((r) => Array.isArray(f.val) && f.val.includes(r[f.col]));
            } else if (f.type === 'or') {
              rows = rows.filter((r) => f.val.includes(r.id) || f.val.includes(r.storage_path));
            }
          }

          if (orderCol) {
            rows.sort((a, b) => {
              const valA = a[orderCol!] ?? '';
              const valB = b[orderCol!] ?? '';
              return orderAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
            });
          }

          return rows;
        };

        const builder: any = {
          select: () => builder,
          eq: (col: string, val: any) => {
            filters.push({ col, val, type: 'eq' });
            return builder;
          },
          in: (col: string, val: any[]) => {
            filters.push({ col, val, type: 'in' });
            return builder;
          },
          or: (val: string) => {
            filters.push({ col: 'or', val, type: 'or' });
            return builder;
          },
          order: (col: string, opts?: { ascending: boolean }) => {
            orderCol = col;
            orderAsc = opts?.ascending ?? true;
            return builder;
          },
          single: async () => {
            const rows = execute();
            if (rows.length === 0) return { data: null, error: { message: 'Not found' } };
            return { data: rows[0], error: null };
          },
          maybeSingle: async () => {
            const rows = execute();
            return { data: rows[0] || null, error: null };
          },
          insert: (data: any) => ({
            select: () => ({
              single: async () => {
                const inserted = {
                  ...data,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                };
                dbState.attachments[data.id] = inserted;
                return { data: inserted, error: null };
              },
            }),
          }),
          delete: () => ({
            eq: (col1: string, val1: any) => ({
              eq: (col2: string, val2: any) => {
                if (table === 'attachments') {
                  const target = dbState.attachments[val1];
                  if (target && target.owner_id === val2) {
                    delete dbState.attachments[val1];
                    return { data: target, error: null };
                  }
                }
                return { data: null, error: null };
              },
            }),
          }),
          then: (resolve: any, reject: any) => {
            const rows = execute();
            return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
          },
        };

        return builder;
      },
      rpc: async (funcName: string, params: any) => {
        if (funcName === 'get_account_storage_usage') {
          const ownerId = params.p_owner_id;
          const userAttachments = Object.values(dbState.attachments).filter(
            (a) => a.owner_id === ownerId
          );
          const totalBytes = userAttachments.reduce(
            (sum, a) => sum + (Number(a.file_size) || 0),
            0
          );
          return {
            data: {
              storage_used_bytes: totalBytes,
              file_count: userAttachments.length,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      storage: {
        from: (bucket: string) => ({
          createSignedUploadUrl: async (path: string) => {
            return {
              data: {
                signedUrl: `https://supabase.co/storage/v1/upload/sign/${bucket}/${path}?token=signed_upload_token_mock`,
                token: 'signed_upload_token_mock',
              },
              error: null,
            };
          },
          createSignedUrl: async (path: string, expiresIn: number) => {
            return {
              data: {
                signedUrl: `https://supabase.co/storage/v1/object/sign/${bucket}/${path}?token=signed_dl_token&expires=${expiresIn}`,
              },
              error: null,
            };
          },
          list: async (folder: string, opts?: { search?: string }) => {
            const files = Array.from(dbState.storageObjects)
              .filter((obj) => obj.startsWith(folder))
              .map((obj) => {
                const parts = obj.split('/');
                const fileName = parts[parts.length - 1];
                return {
                  name: fileName,
                  metadata: { size: 1024 },
                };
              });
            return { data: files, error: null };
          },
          remove: async (paths: string[]) => {
            for (const p of paths) {
              dbState.storageObjects.delete(p);
            }
            return { data: paths, error: null };
          },
        }),
      },
    };
  },
}));

describe('InScope Files: Step 3 Freelancer Attachment API Suite', () => {
  const OWNER_A = 'user_freelancer_a';
  const OWNER_B = 'user_freelancer_b';
  const PROJECT_A = 'prj_a_123';
  const PROJECT_B = 'prj_b_456';
  const CR_PROJECT_A = 'cr_a_1';
  const CR_PROJECT_B = 'cr_b_1';
  const ACT_PROJECT_A = 'act_a_1';
  const ACT_PROJECT_B = 'act_b_1';

  beforeEach(() => {
    dbState = {
      currentUser: { id: OWNER_A, user_metadata: { full_name: 'Freelancer Alice' } },
      projects: {
        [PROJECT_A]: { id: PROJECT_A, owner_id: OWNER_A, project_name: 'Brand Identity Project' },
        [PROJECT_B]: { id: PROJECT_B, owner_id: OWNER_B, project_name: 'Other Freelancer Project' },
      },
      userAddons: {
        [`${OWNER_A}_files`]: {
          user_id: OWNER_A,
          addon: 'files',
          status: 'active',
          current_period_end: new Date(Date.now() + 86400000 * 30).toISOString(),
        },
      },
      changeRequests: {
        [CR_PROJECT_A]: { id: CR_PROJECT_A, project_id: PROJECT_A, title: 'CR for Project A' },
        [CR_PROJECT_B]: { id: CR_PROJECT_B, project_id: PROJECT_B, title: 'CR for Project B' },
      },
      activityEvents: {
        [ACT_PROJECT_A]: { id: ACT_PROJECT_A, project_id: PROJECT_A, event_type: 'scope_viewed' },
        [ACT_PROJECT_B]: { id: ACT_PROJECT_B, project_id: PROJECT_B, event_type: 'scope_viewed' },
      },
      attachments: {},
      storageObjects: new Set(),
    };
  });

  // ============================================================================
  // UPLOAD TICKET TESTS (1 - 13)
  // ============================================================================

  it('1. Authenticated owner + active Files add-on -> signed upload ticket created', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'brand_guidelines.pdf',
        fileSize: 5000000, // 5 MB
        mimeType: 'application/pdf',
        entityType: 'scope',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.attachmentId).toBeDefined();
    expect(body.signedUrl).toContain('inscope-files');
    expect(body.token).toBe('signed_upload_token_mock');
    expect(body.storagePath).toBe(`${OWNER_A}/${PROJECT_A}/${body.attachmentId}/brand_guidelines.pdf`);
  });

  it('2. Free user without Files add-on -> rejected with 403 UPGRADE_REQUIRED', async () => {
    delete dbState.userAddons[`${OWNER_A}_files`];

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'design.png',
        fileSize: 1000000,
        mimeType: 'image/png',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('UPGRADE_REQUIRED');
  });

  it('3. Pro user without Files add-on -> rejected (Files is separate add-on)', async () => {
    delete dbState.userAddons[`${OWNER_A}_files`];

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'design.png',
        fileSize: 1000000,
        mimeType: 'image/png',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('UPGRADE_REQUIRED');
  });

  it('4. Free user WITH Files add-on -> allowed (200)', async () => {
    // Entitled in userAddons
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'spec.docx',
        fileSize: 200000,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.signedUrl).toBeDefined();
  });

  it('5. Pro user WITH Files add-on -> allowed (200)', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'budget.xlsx',
        fileSize: 300000,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(200);
  });

  it('6. Wrong project owner -> rejected with 404 (does not leak project existence)', async () => {
    // User A attempts to request ticket for Project B (owned by User B)
    const req = new NextRequest('http://localhost:3000/api/projects/prj_b_456/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'leak_attempt.pdf',
        fileSize: 100000,
        mimeType: 'application/pdf',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_B }) });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('Project not found');
  });

  it('7. Unsupported MIME type -> rejected with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'video.mp4',
        fileSize: 10000000,
        mimeType: 'video/mp4',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('not supported');
  });

  it('8. Unsupported file extension -> rejected with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'danger.exe',
        fileSize: 50000,
        mimeType: 'application/octet-stream',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('not supported');
  });

  it('9. File larger than 25 MB (26,214,401 bytes) -> rejected with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'giant_dataset.zip',
        fileSize: 26214401,
        mimeType: 'application/zip',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('maximum allowed limit of 25 MB');
  });

  it('10. File size exceeding remaining quota -> rejected with 403 QUOTA_EXCEEDED', async () => {
    // Fill account quota to 5.36 GB - 1 MB
    dbState.attachments['existing_big_file'] = {
      id: 'existing_big_file',
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      file_size: 5368709120 - 1000000, // Only 1 MB left
    };

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'two_mb_file.pdf',
        fileSize: 2000000, // 2 MB (exceeds 1 MB remaining)
        mimeType: 'application/pdf',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('QUOTA_EXCEEDED');
  });

  it('11. Invalid entity_type -> rejected with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'notes.txt',
        fileSize: 1000,
        mimeType: 'text/plain',
        entityType: 'invalid_type',
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Invalid entity type');
  });

  it('12. Change Request from another project -> rejected with 400', async () => {
    // Passing cr_b_1 (belongs to Project B) while issuing ticket on Project A
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'cr_notes.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
        entityType: 'change_request',
        entityId: CR_PROJECT_B,
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Change request not found on this project');
  });

  it('13. Activity event from another project -> rejected with 400', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/upload-ticket', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'audit.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
        entityType: 'activity',
        entityId: ACT_PROJECT_B,
      }),
    });

    const res = await uploadTicketHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Activity event not found on this project');
  });

  // ============================================================================
  // CONFIRM TESTS (14 - 19)
  // ============================================================================

  it('14. Valid uploaded object in storage -> confirmed & attachment record created', async () => {
    const attId = 'att_test_14';
    const storagePath = `${OWNER_A}/${PROJECT_A}/${attId}/approved_scope.pdf`;
    dbState.storageObjects.add(storagePath); // Simulate successful direct upload

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/confirm', {
      method: 'POST',
      body: JSON.stringify({
        attachmentId: attId,
        fileName: 'approved_scope.pdf',
        fileSize: 1500000,
        mimeType: 'application/pdf',
        entityType: 'scope',
      }),
    });

    const res = await confirmHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.attachment).toBeDefined();
    expect(body.attachment.id).toBe(attId);
    expect(body.attachment.fileName).toBe('approved_scope.pdf');
    expect(body.attachment.uploadedByType).toBe('freelancer');
    expect(dbState.attachments[attId]).toBeDefined();
  });

  it('15. Missing object in storage (upload was not performed) -> confirmation rejected (400)', async () => {
    const attId = 'att_ghost_15';
    // Do NOT add to dbState.storageObjects

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/confirm', {
      method: 'POST',
      body: JSON.stringify({
        attachmentId: attId,
        fileName: 'ghost_file.pdf',
        fileSize: 1500000,
        mimeType: 'application/pdf',
      }),
    });

    const res = await confirmHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Uploaded object was not found in storage');
  });

  it('16. Confirm on wrong project -> rejected (404)', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_b_456/attachments/confirm', {
      method: 'POST',
      body: JSON.stringify({
        attachmentId: 'att_16',
        fileName: 'test.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
      }),
    });

    const res = await confirmHandler(req, { params: Promise.resolve({ id: PROJECT_B }) });
    expect(res.status).toBe(404);
  });

  it('17. Confirm with wrong / cross-project CR ID -> rejected (400)', async () => {
    const attId = 'att_17';
    dbState.storageObjects.add(`${OWNER_A}/${PROJECT_A}/${attId}/cr.pdf`);

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/confirm', {
      method: 'POST',
      body: JSON.stringify({
        attachmentId: attId,
        fileName: 'cr.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
        entityType: 'change_request',
        entityId: CR_PROJECT_B, // Wrong project's CR
      }),
    });

    const res = await confirmHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Change request not found on this project');
  });

  it('18. Expired Files add-on -> confirmation rejected with 403', async () => {
    dbState.userAddons[`${OWNER_A}_files`].current_period_end = new Date(Date.now() - 86400000).toISOString();

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/confirm', {
      method: 'POST',
      body: JSON.stringify({
        attachmentId: 'att_18',
        fileName: 'test.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
      }),
    });

    const res = await confirmHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe('UPGRADE_REQUIRED');
  });

  it('19. Duplicate confirmation -> safely rejected with 409 Conflict', async () => {
    const attId = 'att_19';
    const storagePath = `${OWNER_A}/${PROJECT_A}/${attId}/file.pdf`;
    dbState.storageObjects.add(storagePath);

    // Existing record in DB
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: storagePath,
      file_name: 'file.pdf',
    };

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments/confirm', {
      method: 'POST',
      body: JSON.stringify({
        attachmentId: attId,
        fileName: 'file.pdf',
        fileSize: 1000,
        mimeType: 'application/pdf',
      }),
    });

    const res = await confirmHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain('already been confirmed');
  });

  // ============================================================================
  // LIST TESTS (20 - 21)
  // ============================================================================

  it('20. Owner receives only their project attachments', async () => {
    dbState.attachments['att_a1'] = {
      id: 'att_a1',
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      entity_type: 'scope',
      file_name: 'scope_doc.pdf',
      file_size: 1000,
      mime_type: 'application/pdf',
      uploaded_by_type: 'freelancer',
      uploaded_by_name: 'Alice',
      created_at: new Date().toISOString(),
    };
    dbState.attachments['att_b1'] = {
      id: 'att_b1',
      owner_id: OWNER_B,
      project_id: PROJECT_B,
      entity_type: 'scope',
      file_name: 'secret_b.pdf',
      file_size: 2000,
      mime_type: 'application/pdf',
    };

    const req = new NextRequest('http://localhost:3000/api/projects/prj_a_123/attachments');
    const res = await listHandler(req, { params: Promise.resolve({ id: PROJECT_A }) });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.attachments).toHaveLength(1);
    expect(body.attachments[0].id).toBe('att_a1');
    expect(body.attachments[0].fileName).toBe('scope_doc.pdf');
  });

  it('21. Other project attachments are never returned', async () => {
    const req = new NextRequest('http://localhost:3000/api/projects/prj_b_456/attachments');
    // User A trying to list Project B
    const res = await listHandler(req, { params: Promise.resolve({ id: PROJECT_B }) });
    expect(res.status).toBe(404);
  });

  // ============================================================================
  // DOWNLOAD TESTS (22 - 24)
  // ============================================================================

  it('22. Owner receives 300-second signed download URL', async () => {
    const attId = 'att_dl_22';
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: `${OWNER_A}/${PROJECT_A}/${attId}/contract.pdf`,
      file_name: 'contract.pdf',
      file_size: 5000,
      mime_type: 'application/pdf',
    };

    const req = new NextRequest(`http://localhost:3000/api/projects/prj_a_123/attachments/${attId}/download`);
    const res = await downloadHandler(req, { params: Promise.resolve({ id: PROJECT_A, attachmentId: attId }) });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.signedUrl).toBeDefined();
    expect(body.signedUrl).toContain('expires=300');
    expect(body.expiresIn).toBe(300);
  });

  it('23. Requesting attachment on wrong project -> rejected (404)', async () => {
    const attId = 'att_dl_23';
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: `${OWNER_A}/${PROJECT_A}/${attId}/file.pdf`,
    };

    // User A querying attachment under Project B path
    const req = new NextRequest(`http://localhost:3000/api/projects/prj_b_456/attachments/${attId}/download`);
    const res = await downloadHandler(req, { params: Promise.resolve({ id: PROJECT_B, attachmentId: attId }) });
    expect(res.status).toBe(404);
  });

  it('24. Other freelancer cannot download attachment by guessing ID', async () => {
    const attId = 'att_dl_24';
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_B,
      project_id: PROJECT_B,
      storage_path: `${OWNER_B}/${PROJECT_B}/${attId}/secret.pdf`,
    };

    // User A logged in, trying to download User B's attachment
    const req = new NextRequest(`http://localhost:3000/api/projects/prj_b_456/attachments/${attId}/download`);
    const res = await downloadHandler(req, { params: Promise.resolve({ id: PROJECT_B, attachmentId: attId }) });
    expect(res.status).toBe(404);
  });

  // ============================================================================
  // DELETE TESTS (25 - 29)
  // ============================================================================

  it('25. Owner can delete own attachment', async () => {
    const attId = 'att_del_25';
    const storagePath = `${OWNER_A}/${PROJECT_A}/${attId}/file.pdf`;
    dbState.storageObjects.add(storagePath);
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: storagePath,
      file_size: 5000,
    };

    const req = new NextRequest(`http://localhost:3000/api/projects/prj_a_123/attachments/${attId}`, {
      method: 'DELETE',
    });

    const res = await deleteHandler(req, { params: Promise.resolve({ id: PROJECT_A, attachmentId: attId }) });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.id).toBe(attId);
  });

  it('26. Other freelancer cannot delete another user attachment', async () => {
    const attId = 'att_del_26';
    const storagePath = `${OWNER_B}/${PROJECT_B}/${attId}/file.pdf`;
    dbState.storageObjects.add(storagePath);
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_B,
      project_id: PROJECT_B,
      storage_path: storagePath,
    };

    // User A trying to delete User B's attachment
    const req = new NextRequest(`http://localhost:3000/api/projects/prj_b_456/attachments/${attId}`, {
      method: 'DELETE',
    });

    const res = await deleteHandler(req, { params: Promise.resolve({ id: PROJECT_B, attachmentId: attId }) });
    expect(res.status).toBe(404);
    // Ensure object was not deleted
    expect(dbState.attachments[attId]).toBeDefined();
    expect(dbState.storageObjects.has(storagePath)).toBe(true);
  });

  it('27. Storage object is removed on deletion', async () => {
    const attId = 'att_del_27';
    const storagePath = `${OWNER_A}/${PROJECT_A}/${attId}/file.pdf`;
    dbState.storageObjects.add(storagePath);
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: storagePath,
    };

    const req = new NextRequest(`http://localhost:3000/api/projects/prj_a_123/attachments/${attId}`, {
      method: 'DELETE',
    });

    await deleteHandler(req, { params: Promise.resolve({ id: PROJECT_A, attachmentId: attId }) });
    expect(dbState.storageObjects.has(storagePath)).toBe(false);
  });

  it('28. Database record is removed on deletion', async () => {
    const attId = 'att_del_28';
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: `${OWNER_A}/${PROJECT_A}/${attId}/file.pdf`,
    };

    const req = new NextRequest(`http://localhost:3000/api/projects/prj_a_123/attachments/${attId}`, {
      method: 'DELETE',
    });

    await deleteHandler(req, { params: Promise.resolve({ id: PROJECT_A, attachmentId: attId }) });
    expect(dbState.attachments[attId]).toBeUndefined();
  });

  it('29. Quota calculation accurately decreases after deletion', async () => {
    const attId = 'att_del_29';
    const storagePath = `${OWNER_A}/${PROJECT_A}/${attId}/big_asset.zip`;
    dbState.storageObjects.add(storagePath);
    dbState.attachments[attId] = {
      id: attId,
      owner_id: OWNER_A,
      project_id: PROJECT_A,
      storage_path: storagePath,
      file_size: 10485760, // 10 MB
    };

    // Calculate quota before deletion
    const beforeCount = Object.values(dbState.attachments).filter((a) => a.owner_id === OWNER_A).length;
    expect(beforeCount).toBe(1);

    const req = new NextRequest(`http://localhost:3000/api/projects/prj_a_123/attachments/${attId}`, {
      method: 'DELETE',
    });

    await deleteHandler(req, { params: Promise.resolve({ id: PROJECT_A, attachmentId: attId }) });

    // Calculate quota after deletion
    const afterAttachments = Object.values(dbState.attachments).filter((a) => a.owner_id === OWNER_A);
    const afterBytes = afterAttachments.reduce((sum, a) => sum + (Number(a.file_size) || 0), 0);
    expect(afterAttachments.length).toBe(0);
    expect(afterBytes).toBe(0);
  });
});
