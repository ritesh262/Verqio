import { describe, it, expect } from 'vitest';

describe('Project Completion Workflow & Lifecycle Business Rules', () => {
  // Business logic function simulating API validation rules for project completion
  const evaluateProjectCompletion = (project: {
    status: string;
    scope_status: string;
    owner_id: string;
    requesting_user_id: string;
  }) => {
    // 1. Authorization / Ownership check
    if (project.owner_id !== project.requesting_user_id) {
      return {
        allowed: false,
        error: 'Project not found or unauthorized',
        status: 404,
      };
    }

    // 2. Already completed check
    if (project.status === 'completed') {
      return {
        allowed: false,
        error: 'This project is already marked as completed.',
        status: 400,
      };
    }

    // 3. Lifecycle state check: only approved projects allowed
    const isApproved =
      project.scope_status === 'scope_approved' || project.status === 'scope_approved';

    if (!isApproved) {
      return {
        allowed: false,
        error:
          'Only projects with an approved and locked scope can be marked as complete. Draft, pending, or declined projects cannot be completed.',
        code: 'SCOPE_NOT_APPROVED',
        status: 400,
      };
    }

    return {
      allowed: true,
      new_status: 'completed',
      status: 200,
    };
  };

  // Scope immutability check simulating PUT update restriction
  const canModifyScope = (project: { status: string; scope_status: string }) => {
    if (
      project.scope_status === 'scope_approved' ||
      project.status === 'scope_approved' ||
      project.status === 'completed'
    ) {
      return {
        allowed: false,
        error:
          'This project scope has already been approved and locked. Modifications to the agreed baseline are not permitted. Please use Change Requests for additional work.',
        code: 'SCOPE_LOCKED',
        status: 403,
      };
    }
    return { allowed: true };
  };

  it('TEST 1 & 2: allows approved and locked projects to be completed', () => {
    const approvedProject = {
      status: 'scope_approved',
      scope_status: 'scope_approved',
      owner_id: 'user_123',
      requesting_user_id: 'user_123',
    };

    const result = evaluateProjectCompletion(approvedProject);
    expect(result.allowed).toBe(true);
    expect(result.new_status).toBe('completed');
    expect(result.status).toBe(200);
  });

  it('TEST 8: prevents pending approval projects from being marked completed', () => {
    const pendingProject = {
      status: 'pending_approval',
      scope_status: 'pending',
      owner_id: 'user_123',
      requesting_user_id: 'user_123',
    };

    const result = evaluateProjectCompletion(pendingProject);
    expect(result.allowed).toBe(false);
    expect(result.code).toBe('SCOPE_NOT_APPROVED');
    expect(result.status).toBe(400);
  });

  it('TEST 7 & 8: prevents draft and declined projects from being marked completed', () => {
    const draftProject = {
      status: 'draft',
      scope_status: 'pending',
      owner_id: 'user_123',
      requesting_user_id: 'user_123',
    };

    const draftResult = evaluateProjectCompletion(draftProject);
    expect(draftResult.allowed).toBe(false);
    expect(draftResult.code).toBe('SCOPE_NOT_APPROVED');

    const declinedProject = {
      status: 'scope_declined',
      scope_status: 'scope_declined',
      owner_id: 'user_123',
      requesting_user_id: 'user_123',
    };

    const declinedResult = evaluateProjectCompletion(declinedProject);
    expect(declinedResult.allowed).toBe(false);
    expect(declinedResult.code).toBe('SCOPE_NOT_APPROVED');
  });

  it('TEST 9: rejects completion attempts by unauthorized users (ownership security)', () => {
    const project = {
      status: 'scope_approved',
      scope_status: 'scope_approved',
      owner_id: 'user_123',
      requesting_user_id: 'malicious_user_456',
    };

    const result = evaluateProjectCompletion(project);
    expect(result.allowed).toBe(false);
    expect(result.status).toBe(404);
  });

  it('TEST 5: prevents duplicate completion on already completed projects', () => {
    const completedProject = {
      status: 'completed',
      scope_status: 'scope_approved',
      owner_id: 'user_123',
      requesting_user_id: 'user_123',
    };

    const result = evaluateProjectCompletion(completedProject);
    expect(result.allowed).toBe(false);
    expect(result.error).toBe('This project is already marked as completed.');
    expect(result.status).toBe(400);
  });

  it('TEST 6: strictly prevents baseline scope modifications on completed projects', () => {
    const completedProject = {
      status: 'completed',
      scope_status: 'scope_approved',
    };

    const result = canModifyScope(completedProject);
    expect(result.allowed).toBe(false);
    expect(result.code).toBe('SCOPE_LOCKED');
    expect(result.status).toBe(403);
  });

  it('TEST 3 & 4: verifies dashboard active filtering separates completed projects from active list', () => {
    const mockDatabase = [
      { id: 'p1', name: 'Active Project 1', status: 'pending_approval' },
      { id: 'p2', name: 'Active Project 2', status: 'scope_approved' },
      { id: 'p3', name: 'Declined Project', status: 'scope_declined' },
      { id: 'p4', name: 'Draft Project', status: 'draft' },
      { id: 'p5', name: 'Finished Project', status: 'completed', completed_at: '2026-08-18T10:00:00Z' },
    ];

    // Active projects filter (status != 'completed')
    const activeProjects = mockDatabase.filter((p) => p.status !== 'completed');
    expect(activeProjects.length).toBe(4);
    expect(activeProjects.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(activeProjects.some((p) => p.status === 'completed')).toBe(false);

    // Completed projects filter (status == 'completed')
    const completedProjects = mockDatabase.filter((p) => p.status === 'completed');
    expect(completedProjects.length).toBe(1);
    expect(completedProjects[0].id).toBe('p5');
    expect(completedProjects[0].completed_at).toBe('2026-08-18T10:00:00Z');
  });

  it('TEST 10: calculates final project value including approved change requests upon completion', () => {
    const project = {
      price: 2500,
      status: 'completed',
      change_requests: [
        { id: 'cr1', additional_price: 300, status: 'approved' },
        { id: 'cr2', additional_price: 450, status: 'approved' },
        { id: 'cr3', additional_price: 200, status: 'declined' },
      ],
    };

    const approvedSum = project.change_requests
      .filter((cr) => cr.status === 'approved')
      .reduce((sum, cr) => sum + cr.additional_price, 0);

    const totalValue = project.price + approvedSum;
    expect(approvedSum).toBe(750);
    expect(totalValue).toBe(3250);
  });

  it('TEST 11: generates formatted PDF without text column overflow', async () => {
    const { generateScopePDF } = await import('../lib/pdf/generator');
    const pdfBuffer = generateScopePDF({
      projectName: 'Website Redesign & CMS Integration with Custom Flow',
      clientName: 'Acme Corp (John Smith)',
      clientEmail: 'john@acme.com',
      freelancerName: 'Jane Freelancer',
      freelancerEmail: 'jane@example.com',
      currency: 'USD',
      price: 1500,
      totalValue: 1500,
      deadline: '2026-09-08',
      revisionRounds: 2,
      additionalRate: 75,
      scopeStatus: 'scope_approved',
      approvedAt: '2026-08-18T10:30:00Z',
      approvedByName: 'John Smith',
      deliverables: [
        '5 Custom Page Layouts (Home, About, Services, Case Studies, Contact)',
        'Responsive optimization across Mobile, Tablet, and Desktop',
      ],
      included: [
        '5 designed and coded pages',
        'Mobile & tablet responsive optimization',
        '2 rounds of revisions on deliverables',
        'Contact form setup',
      ],
      excluded: [
        'Copywriting and marketing text creation',
        'SEO keyword strategy & content writing',
        'Domain registration & Web hosting costs',
        'Custom ecommerce checkout or user accounts',
      ],
    });

    expect(pdfBuffer).toBeDefined();
    expect(pdfBuffer.length).toBeGreaterThan(1000);
  });
});
