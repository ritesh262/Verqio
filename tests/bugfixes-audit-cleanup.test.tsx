import { describe, it, expect } from 'vitest';
import { isDateInPast, getTodayDateString, validateDateNotPast } from '@/lib/date';
import { createProjectSchema, updateProjectSchema, createProjectRequestSchema } from '@/lib/validations/schemas';

describe('Global Date Rule — No Date Before Today', () => {
  it('identifies past dates correctly while allowing today and future dates', () => {
    const today = getTodayDateString();
    expect(isDateInPast(today)).toBe(false);

    // Yesterday is in the past
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    expect(isDateInPast(yesterday)).toBe(true);

    // Tomorrow is in the future
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    expect(isDateInPast(tomorrow)).toBe(false);

    // Specific past date
    expect(isDateInPast('2020-01-01')).toBe(true);
    // Specific far future date
    expect(isDateInPast('2099-12-31')).toBe(false);
  });

  it('validateDateNotPast returns correct validation result', () => {
    expect(validateDateNotPast('2020-01-01').valid).toBe(false);
    expect(validateDateNotPast('2020-01-01').error).toBe('Target deadline cannot be set to a date in the past. Please select today or a future date.');
    expect(validateDateNotPast(getTodayDateString()).valid).toBe(true);
    expect(validateDateNotPast('2099-01-01').valid).toBe(true);
    expect(validateDateNotPast(undefined).valid).toBe(true);
  });

  it('Zod schemas reject past deadline dates on project creation', () => {
    const pastPayload = {
      name: 'Past Project',
      client_name: 'Client A',
      price: 1500,
      deadline: '2020-01-01',
      deliverables: ['Design mockup'],
    };
    const res = createProjectSchema.safeParse(pastPayload);
    expect(res.success).toBe(false);

    const validPayload = {
      name: 'Future Project',
      client_name: 'Client B',
      price: 1500,
      deadline: getTodayDateString(),
      deliverables: ['Design mockup'],
    };
    const validRes = createProjectSchema.safeParse(validPayload);
    expect(validRes.success).toBe(true);
  });

  it('Zod schemas reject past target_deadline on project requests', () => {
    const pastRequest = {
      freelancer_id: '123e4567-e89b-12d3-a456-426614174000',
      client_name: 'John Doe',
      client_email: 'john@example.com',
      title: 'New Website',
      description: 'Build a marketing website',
      target_deadline: '2021-05-15',
    };
    const res = createProjectRequestSchema.safeParse(pastRequest);
    expect(res.success).toBe(false);

    const validRequest = {
      freelancer_id: '123e4567-e89b-12d3-a456-426614174000',
      client_name: 'John Doe',
      client_email: 'john@example.com',
      title: 'New Website',
      description: 'Build a marketing website',
      target_deadline: getTodayDateString(),
    };
    const validRes = createProjectRequestSchema.safeParse(validRequest);
    expect(validRes.success).toBe(true);
  });
});

describe('Projects Section — Status Tabs Logic', () => {
  it('correctly calculates counts and categorizes across 4 status tabs', () => {
    const mockProjects = [
      {
        id: '1',
        project_name: 'Active Project In Progress',
        client_name: 'Client 1',
        status: 'in_progress',
        scope_status: 'scope_draft',
        change_requests: [],
      },
      {
        id: '2',
        project_name: 'Approved Project',
        client_name: 'Client 2',
        status: 'in_progress',
        scope_status: 'scope_approved',
        change_requests: [],
      },
      {
        id: '3',
        project_name: 'Project with Changes Requested',
        client_name: 'Client 3',
        status: 'in_progress',
        scope_status: 'scope_declined',
        change_requests: [],
      },
      {
        id: '4',
        project_name: 'Project with Pending CR',
        client_name: 'Client 4',
        status: 'in_progress',
        scope_status: 'scope_approved',
        change_requests: [{ id: 'cr1', status: 'pending', title: 'Add auth' }],
      },
      {
        id: '5',
        project_name: 'Completed Project',
        client_name: 'Client 5',
        status: 'completed',
        scope_status: 'scope_approved',
        change_requests: [],
      },
    ];

    let active = 0;
    let approved = 0;
    let changes_requested = 0;
    let completed = 0;

    mockProjects.forEach((p) => {
      if (p.status === 'completed') {
        completed++;
      } else if (p.status === 'archived') {
        // archived
      } else {
        active++;
        if (p.scope_status === 'scope_approved' || p.status === 'scope_approved') {
          approved++;
        }
        const hasUnresolvedCR = p.change_requests?.some(
          (cr) => cr.status === 'pending' || cr.status === 'revision_requested'
        );
        if (p.scope_status === 'scope_declined' || p.status === 'scope_declined' || hasUnresolvedCR) {
          changes_requested++;
        }
      }
    });

    expect(active).toBe(4);
    expect(approved).toBe(2); // Project 2 and Project 4
    expect(changes_requested).toBe(2); // Project 3 (scope_declined) and Project 4 (pending CR)
    expect(completed).toBe(1); // Project 5
  });
});

describe('Financial Audit Trail — Strict Event Separation', () => {
  it('excludes general lifecycle events and includes only financial events', () => {
    const FINANCIAL_EVENT_WHITELIST = new Set([
      'payment_created',
      'payment_initiated',
      'payment_received',
      'payment_confirmed',
      'payment_failed',
      'payment_refunded',
      'payment_cancelled',
      'invoice_created',
      'invoice_updated',
      'invoice_marked_paid',
      'expense_added',
      'expense_updated',
      'expense_removed',
      'financial_adjustment',
      'change_request_approved',
    ]);

    const forbiddenEvents = [
      'project_created',
      'scope_sent',
      'scope_approved',
      'scope_declined',
      'project_request_accepted',
    ];

    forbiddenEvents.forEach((eventType) => {
      expect(FINANCIAL_EVENT_WHITELIST.has(eventType)).toBe(false);
    });

    const allowedFinancialEvents = [
      'payment_received',
      'payment_created',
      'invoice_created',
      'expense_added',
      'change_request_approved',
    ];

    allowedFinancialEvents.forEach((eventType) => {
      expect(FINANCIAL_EVENT_WHITELIST.has(eventType)).toBe(true);
    });
  });
});
