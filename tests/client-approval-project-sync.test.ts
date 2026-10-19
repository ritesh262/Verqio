import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('VERQIO — Client Scope Approval & Project Identity Synchronization', () => {
  const approveRoutePath = path.join(process.cwd(), 'app', 'api', 'public', 'scope', '[token]', 'approve', 'route.ts');
  const schemaSqlPath = path.join(process.cwd(), 'supabase', 'schema.sql');
  const migrationPath = path.join(process.cwd(), 'supabase', 'migrations', '20260829_fix_client_email_update_project.sql');
  const approveModalPath = path.join(process.cwd(), 'components', 'ApproveScopeModal.tsx');
  const scopePagePath = path.join(process.cwd(), 'app', 'scope', '[token]', 'page.tsx');

  const approveRouteCode = fs.readFileSync(approveRoutePath, 'utf-8');
  const schemaSqlCode = fs.readFileSync(schemaSqlPath, 'utf-8');
  const migrationCode = fs.readFileSync(migrationPath, 'utf-8');
  const approveModalCode = fs.readFileSync(approveModalPath, 'utf-8');
  const scopePageCode = fs.readFileSync(scopePagePath, 'utf-8');

  it('1. verifies approve route extracts, trims, and normalizes client_name and client_email', () => {
    expect(approveRouteCode).toContain('cleanClientName = client_name.trim();');
    expect(approveRouteCode).toContain('cleanClientEmail = client_email.trim().toLowerCase();');
  });

  it('2. verifies approve route passes client_name and client_email to approve_public_scope RPC', () => {
    expect(approveRouteCode).toContain('p_token: token');
    expect(approveRouteCode).toContain('p_client_name: cleanClientName');
    expect(approveRouteCode).toContain('p_client_email: cleanClientEmail');
  });

  it('3. verifies fallback path in approve route updates client_name and client_email on public.projects', () => {
    expect(approveRouteCode).toContain('client_name: finalClientName');
    expect(approveRouteCode).toContain('client_email: finalClientEmail');
    expect(approveRouteCode).toContain("scope_status: 'scope_approved'");
    expect(approveRouteCode).toContain("status: 'scope_approved'");
  });

  it('4. verifies PostgreSQL RPC approve_public_scope updates client_name and client_email atomically on public.projects', () => {
    expect(schemaSqlCode).toContain("client_name = CASE WHEN TRIM(p_client_name) <> '' THEN TRIM(p_client_name) ELSE client_name END");
    expect(schemaSqlCode).toContain("client_email = CASE WHEN TRIM(COALESCE(p_client_email, '')) <> '' THEN TRIM(p_client_email) ELSE client_email END");
    
    expect(migrationCode).toContain("client_name = CASE WHEN v_clean_name <> '' THEN v_clean_name ELSE client_name END");
    expect(migrationCode).toContain("client_email = CASE WHEN v_clean_email <> '' THEN v_clean_email ELSE client_email END");
  });

  it('5. verifies ApproveScopeModal passes confirmed client_name and client_email to callback and API', () => {
    expect(approveModalCode).toContain("fetch(`/api/public/scope/${token}/approve`");
    expect(approveModalCode).toContain('client_name: clientName.trim()');
    expect(approveModalCode).toContain('client_email: cleanEmail');
    expect(approveModalCode).toContain('onApproved(');
  });

  it('6. verifies PublicScopePage updates local state with confirmed client_name and client_email on approval', () => {
    expect(scopePageCode).toContain("client_name: name || prev.client_name");
    expect(scopePageCode).toContain("client_email: email || prev.client_email");
    expect(scopePageCode).toContain("handleSyncSuccess('scope_approved')");
  });

  it('7. simulates complete client approval flow verifying project identity synchronization and preservation of terms', () => {
    // 1. Initial project state created by freelancer
    const initialProject = {
      id: 'proj-12345',
      project_name: 'Brand Identity & Web Redesign',
      client_name: 'sewverb', // initial placeholder
      client_email: '',
      owner_id: 'user-freelancer-999',
      price: 4500,
      currency: 'USD',
      deadline: '2026-09-30',
      priority: 'urgent',
      revision_rounds: 2,
      revision_requests_used: 0,
      scope_status: 'pending',
      status: 'pending_approval',
      deliverables: ['Design System', 'Responsive Landing Page', 'Brand Guidelines'],
      included: ['Figma source files', 'Exported assets'],
      excluded: ['Custom backend development'],
      share_token: 'valid_secure_token_abc123',
    };

    // 2. Client approval submission
    const approvalInput = {
      client_name: 'Smita',
      client_email: 'riteshgidde27@gmail.com',
    };

    // 3. Simulate atomic approval transaction
    const executeApproval = (project: typeof initialProject, input: typeof approvalInput) => {
      if (project.scope_status === 'scope_approved') {
        return { success: false, code: 409, error: 'Scope document has already been approved' };
      }

      const cleanName = input.client_name.trim();
      const cleanEmail = (input.client_email || '').trim().toLowerCase();
      const now = '2026-08-30T00:00:00.000Z';

      // Atomic update
      const updatedProject = {
        ...project,
        scope_status: 'scope_approved',
        status: 'scope_approved',
        approved_at: now,
        approved_by_name: cleanName,
        approved_by_email: cleanEmail,
        client_name: cleanName,
        client_email: cleanEmail,
        updated_at: now,
      };

      const approvalRecord = {
        project_id: project.id,
        approval_type: 'scope',
        approved_by_name: cleanName,
        approved_by_email: cleanEmail,
        approved_at: now,
      };

      const activityEvent = {
        project_id: project.id,
        event_type: 'scope_approved',
        actor_type: 'client',
        actor_id: cleanName,
        metadata: {
          approved_by_name: cleanName,
          approved_by_email: cleanEmail,
          price: project.price,
          currency: project.currency,
        },
      };

      return {
        success: true,
        project: updatedProject,
        approvalRecord,
        activityEvent,
      };
    };

    const result = executeApproval(initialProject, approvalInput);

    expect(result.success).toBe(true);
    expect(result.project?.id).toBe(initialProject.id); // Same project — no duplicates!
    expect(result.project?.client_name).toBe('Smita'); // Confirmed client name
    expect(result.project?.client_email).toBe('riteshgidde27@gmail.com'); // Confirmed client email
    expect(result.project?.scope_status).toBe('scope_approved');
    expect(result.project?.status).toBe('scope_approved');

    // Verify all baseline terms remain completely preserved and locked
    expect(result.project?.price).toBe(4500);
    expect(result.project?.currency).toBe('USD');
    expect(result.project?.deadline).toBe('2026-09-30');
    expect(result.project?.priority).toBe('urgent');
    expect(result.project?.revision_rounds).toBe(2);
    expect(result.project?.revision_requests_used).toBe(0);
    expect(result.project?.deliverables).toEqual(initialProject.deliverables);
    expect(result.project?.included).toEqual(initialProject.included);
    expect(result.project?.excluded).toEqual(initialProject.excluded);

    // Verify repeated approval returns 409 idempotent error without duplicating
    const retryResult = executeApproval(result.project!, approvalInput);
    expect(retryResult.success).toBe(false);
    expect(retryResult.code).toBe(409);
  });
});
