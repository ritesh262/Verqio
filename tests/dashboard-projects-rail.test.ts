import { describe, it, expect } from 'vitest';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';

interface ProjectItem {
  id: string;
  project_name: string;
  client_name: string;
  price: number;
  currency: string;
  status: string;
  scope_status: string;
  total_value?: number;
  change_count?: number;
  approved_changes_total?: number;
  pending_changes_total?: number;
  change_requests?: Array<{
    id: string;
    additional_price: number;
    status: string;
  }>;
  deadline?: string;
  completed_at?: string;
  scope_viewed_at?: string;
  created_at?: string;
}

function calculateDeadlineDays(deadlineStr?: string): {
  formatted: string;
  daysRemaining: number;
  label: string;
  urgency: 'good' | 'urgent' | 'overdue';
} | null {
  if (!deadlineStr) return null;
  try {
    const deadline = new Date(deadlineStr);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    deadline.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const formatted = deadline.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    let label = '';
    let urgency: 'good' | 'urgent' | 'overdue' = 'good';

    if (diffDays < 0) {
      label = `Overdue by ${Math.abs(diffDays)}d`;
      urgency = 'overdue';
    } else if (diffDays === 0) {
      label = 'Due today';
      urgency = 'urgent';
    } else if (diffDays === 1) {
      label = 'Due tomorrow';
      urgency = 'urgent';
    } else if (diffDays <= 5) {
      label = `Due in ${diffDays} days`;
      urgency = 'urgent';
    } else {
      label = `In ${diffDays} days`;
      urgency = 'good';
    }

    return { formatted, daysRemaining: diffDays, label, urgency };
  } catch {
    return null;
  }
}

function getCurrencySymbol(currencyStr?: string): string {
  const cfg = SUPPORTED_CURRENCIES[currencyStr as SupportedCurrency] || SUPPORTED_CURRENCIES.USD;
  return cfg.symbol;
}

function sortDashboardProjects(projects: ProjectItem[]): ProjectItem[] {
  const sorted = [...projects].sort((a, b) => {
    // 1. Projects requiring attention/action (highest priority)
    const aNeedsAction =
      a.scope_status === 'scope_declined' ||
      a.status === 'scope_declined' ||
      a.scope_status === 'pending' ||
      a.status === 'pending_approval' ||
      (a.change_requests &&
        a.change_requests.some(
          (cr) =>
            cr.status === 'pending_freelancer_review' ||
            cr.status === 'client_revision_requested' ||
            cr.status === 'sent'
        ));

    const bNeedsAction =
      b.scope_status === 'scope_declined' ||
      b.status === 'scope_declined' ||
      b.scope_status === 'pending' ||
      b.status === 'pending_approval' ||
      (b.change_requests &&
        b.change_requests.some(
          (cr) =>
            cr.status === 'pending_freelancer_review' ||
            cr.status === 'client_revision_requested' ||
            cr.status === 'sent'
        ));

    if (aNeedsAction && !bNeedsAction) return -1;
    if (!aNeedsAction && bNeedsAction) return 1;

    // 2. Active / in-progress projects vs completed/archived
    const aActive = a.status !== 'completed' && a.status !== 'archived';
    const bActive = b.status !== 'completed' && b.status !== 'archived';
    if (aActive && !bActive) return -1;
    if (!aActive && bActive) return 1;

    // 3. Projects with closest upcoming deadline
    const aDeadlineDays = a.deadline ? calculateDeadlineDays(a.deadline)?.daysRemaining ?? null : null;
    const bDeadlineDays = b.deadline ? calculateDeadlineDays(b.deadline)?.daysRemaining ?? null : null;

    if (aDeadlineDays !== null && bDeadlineDays !== null) {
      if (aDeadlineDays !== bDeadlineDays) return aDeadlineDays - bDeadlineDays;
    } else if (aDeadlineDays !== null && bDeadlineDays === null) {
      return -1;
    } else if (aDeadlineDays === null && bDeadlineDays !== null) {
      return 1;
    }

    // 4. Recently updated / created projects
    const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
    const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
    return bTime - aTime;
  });

  return sorted.slice(0, 4);
}

describe('Dashboard Projects Rail — Prioritization & 4-Project Limit', () => {
  it('returns exactly 0 items when project list is empty', () => {
    const result = sortDashboardProjects([]);
    expect(result).toHaveLength(0);
  });

  it('returns exactly 1, 2, or 3 items when fewer than 4 projects exist', () => {
    const mockProjects: ProjectItem[] = [
      {
        id: '1',
        project_name: 'Project 1',
        client_name: 'Client 1',
        price: 1000,
        currency: 'USD',
        status: 'active',
        scope_status: 'scope_approved',
      },
      {
        id: '2',
        project_name: 'Project 2',
        client_name: 'Client 2',
        price: 2000,
        currency: 'INR',
        status: 'active',
        scope_status: 'scope_approved',
      },
    ];

    const result = sortDashboardProjects(mockProjects);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('1');
    expect(result[1].id).toBe('2');
  });

  it('caps the dashboard list to a maximum of 4 projects when 5+ exist', () => {
    const mockProjects: ProjectItem[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p-${i + 1}`,
      project_name: `Project ${i + 1}`,
      client_name: `Client ${i + 1}`,
      price: (i + 1) * 500,
      currency: 'USD',
      status: 'active',
      scope_status: 'scope_approved',
      created_at: new Date(Date.now() - i * 86400000).toISOString(),
    }));

    const result = sortDashboardProjects(mockProjects);
    expect(result).toHaveLength(4);
    expect(result.map((p) => p.id)).toEqual(['p-1', 'p-2', 'p-3', 'p-4']);
  });

  it('prioritizes projects requiring action (scope declined, pending review, pending approval) over normal active projects', () => {
    const normalActive: ProjectItem = {
      id: 'active-1',
      project_name: 'Normal Active',
      client_name: 'Client A',
      price: 1500,
      currency: 'USD',
      status: 'active',
      scope_status: 'scope_approved',
      created_at: '2026-08-01T00:00:00Z',
    };

    const scopeDeclined: ProjectItem = {
      id: 'declined-1',
      project_name: 'Scope Declined',
      client_name: 'Client B',
      price: 2000,
      currency: 'USD',
      status: 'scope_declined',
      scope_status: 'scope_declined',
      created_at: '2026-07-01T00:00:00Z',
    };

    const crPending: ProjectItem = {
      id: 'cr-pending-1',
      project_name: 'CR Pending Review',
      client_name: 'Client C',
      price: 3000,
      currency: 'INR',
      status: 'active',
      scope_status: 'scope_approved',
      change_requests: [{ id: 'cr-1', additional_price: 500, status: 'pending_freelancer_review' }],
      created_at: '2026-07-15T00:00:00Z',
    };

    const scopePending: ProjectItem = {
      id: 'scope-pending-1',
      project_name: 'Scope Awaiting Approval',
      client_name: 'Client D',
      price: 4000,
      currency: 'EUR',
      status: 'pending_approval',
      scope_status: 'pending',
      created_at: '2026-07-20T00:00:00Z',
    };

    const completed: ProjectItem = {
      id: 'completed-1',
      project_name: 'Finished Project',
      client_name: 'Client E',
      price: 5000,
      currency: 'GBP',
      status: 'completed',
      scope_status: 'scope_approved',
      created_at: '2026-08-10T00:00:00Z',
    };

    const result = sortDashboardProjects([completed, normalActive, scopeDeclined, crPending, scopePending]);
    expect(result).toHaveLength(4);

    // The top items must be the ones requiring action
    const topIds = result.map((p) => p.id);
    expect(topIds).toContain('declined-1');
    expect(topIds).toContain('cr-pending-1');
    expect(topIds).toContain('scope-pending-1');
    expect(topIds).toContain('active-1');
    expect(topIds).not.toContain('completed-1');
  });

  it('correctly handles currency symbols for compact cards', () => {
    expect(getCurrencySymbol('INR')).toBe('₹');
    expect(getCurrencySymbol('USD')).toBe('$');
    expect(getCurrencySymbol('EUR')).toBe('€');
    expect(getCurrencySymbol('GBP')).toBe('£');
    expect(getCurrencySymbol('CAD')).toBe('$');
    expect(getCurrencySymbol('JPY')).toBe('¥');
    expect(getCurrencySymbol(undefined)).toBe('$');
  });
});
