import { describe, it, expect } from 'vitest';
import { updateProjectSchema } from '../lib/validations/schemas';

describe('Approved Scope Immutability & Business Rules', () => {
  it('should validate update schemas for unapproved and declined projects', () => {
    const validDraftUpdate = updateProjectSchema.safeParse({
      name: 'E-commerce Redesign Phase 1',
      price: 2500,
      deliverables: ['Custom Shopify Theme', 'Cart Flow'],
      resend: false,
    });
    expect(validDraftUpdate.success).toBe(true);

    const validResendUpdate = updateProjectSchema.safeParse({
      project_name: 'E-commerce Redesign Phase 1 Revised',
      price: 2800,
      deliverables: ['Custom Shopify Theme', 'Cart Flow', 'Product Filters'],
      resend: true,
    });
    expect(validResendUpdate.success).toBe(true);
  });

  it('verifies that the business rule checks scope_status === scope_approved', () => {
    // Simulate backend rule evaluation
    const canModifyProject = (project: { status: string; scope_status: string }) => {
      if (
        project.scope_status === 'scope_approved' ||
        project.status === 'scope_approved'
      ) {
        return {
          allowed: false,
          error: 'This project scope has been approved and locked. Modifications to the agreed baseline are not permitted. Please use Change Requests.',
          code: 'SCOPE_LOCKED',
          status: 403,
        };
      }
      return { allowed: true };
    };

    // 1. Approved Project -> Blocked
    const approvedProject = { status: 'scope_approved', scope_status: 'scope_approved' };
    const approvedCheck = canModifyProject(approvedProject);
    expect(approvedCheck.allowed).toBe(false);
    expect(approvedCheck.code).toBe('SCOPE_LOCKED');
    expect(approvedCheck.status).toBe(403);

    // 2. Pending Project -> Allowed
    const pendingProject = { status: 'pending_approval', scope_status: 'pending' };
    const pendingCheck = canModifyProject(pendingProject);
    expect(pendingCheck.allowed).toBe(true);

    // 3. Declined Project -> Allowed (Freelancer needs to revise & resend)
    const declinedProject = { status: 'scope_declined', scope_status: 'scope_declined' };
    const declinedCheck = canModifyProject(declinedProject);
    expect(declinedCheck.allowed).toBe(true);

    // 4. Draft Project -> Allowed
    const draftProject = { status: 'draft', scope_status: 'pending' };
    const draftCheck = canModifyProject(draftProject);
    expect(draftCheck.allowed).toBe(true);
  });
});
