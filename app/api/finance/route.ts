import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  calculateProjectFinancials,
  calculatePortfolioFinancials,
  calculatePaymentBreakdown,
} from '@/lib/financials';
import { localFinanceStore } from '@/lib/finance/store';

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 1. Fetch user projects with change requests join
    let projectsData: any[] = [];
    try {
      const { data: projWithCRs, error: projectsError } = await supabase
        .from('projects')
        .select(`
          *,
          change_requests (
            id,
            request_number,
            title,
            additional_price,
            status
          )
        `)
        .order('created_at', { ascending: false });

      if (!projectsError && projWithCRs) {
        projectsData = projWithCRs;
      } else {
        const { data: simpleProjects } = await supabase
          .from('projects')
          .select('*')
          .order('created_at', { ascending: false });

        if (simpleProjects) {
          projectsData = simpleProjects;
        }
      }
    } catch (projErr) {
      console.warn('Finance API: Projects query error:', projErr);
    }

    // Ensure change_requests is populated on all projects
    const hasMissingCRs = projectsData.some((p) => !p.change_requests || !Array.isArray(p.change_requests));
    if (projectsData.length > 0 && hasMissingCRs) {
      try {
        const projectIds = projectsData.map((p) => p.id);
        const { data: allCRs } = await supabase
          .from('change_requests')
          .select('id, project_id, request_number, title, additional_price, status')
          .in('project_id', projectIds);

        if (allCRs) {
          projectsData = projectsData.map((p) => ({
            ...p,
            change_requests: p.change_requests && Array.isArray(p.change_requests)
              ? p.change_requests
              : allCRs.filter((cr) => cr.project_id === p.id),
          }));
        }
      } catch (crErr) {
        console.warn('Finance API: Fallback CR fetch failed:', crErr);
      }
    }

    // 2. Fetch all payments for this user (Supabase + Local persistent store)
    let payments: any[] = [];
    try {
      const { data: paymentsData, error: paymentsError } = await supabase
        .from('project_payments')
        .select('*')
        .eq('owner_id', user.id)
        .order('date', { ascending: false });

      if (!paymentsError && paymentsData) {
        payments = paymentsData;
      }
    } catch {
      // Fallback
    }

    const localPayments = localFinanceStore.getPayments(user.id);
    if (payments.length === 0) {
      payments = localPayments;
    } else {
      const seenPaymentIds = new Set(payments.map((p) => p.id));
      for (const loc of localPayments) {
        if (!seenPaymentIds.has(loc.id)) {
          payments.push(loc);
          seenPaymentIds.add(loc.id);
        }
      }
      payments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    // 3. Fetch all expenses for this user (Supabase + Local persistent store)
    let expenses: any[] = [];
    try {
      const { data: expensesData, error: expensesError } = await supabase
        .from('expenses')
        .select('*')
        .eq('owner_id', user.id)
        .order('date', { ascending: false });

      if (!expensesError && expensesData) {
        expenses = expensesData;
      }
    } catch {
      // Fallback
    }

    const localExpenses = localFinanceStore.getExpenses(user.id);
    if (expenses.length === 0) {
      expenses = localExpenses;
    } else {
      const seenExpenseIds = new Set(expenses.map((e) => e.id));
      for (const loc of localExpenses) {
        if (!seenExpenseIds.has(loc.id)) {
          expenses.push(loc);
          seenExpenseIds.add(loc.id);
        }
      }
      expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    // 4. Fetch and synthesize ONLY pure financial audit trail events
    const financialActivities: any[] = [];

    // A. Financial events from payments
    for (const pay of payments) {
      const proj = projectsData.find((p) => p.id === pay.project_id);
      const isReceived = pay.status === 'received';
      financialActivities.push({
        id: `pay-${pay.id}`,
        event_type: isReceived ? 'payment_received' : 'payment_created',
        created_at: pay.date ? `${pay.date}T12:00:00.000Z` : pay.created_at || new Date().toISOString(),
        amount: Number(pay.amount || pay.received_amount || 0),
        currency: proj?.currency || 'USD',
        description: pay.description || 'Project Payment',
        status: pay.status,
        project_id: pay.project_id,
        projects: proj
          ? {
              id: proj.id,
              project_name: proj.project_name,
              client_name: proj.client_name,
              currency: proj.currency,
            }
          : null,
      });
    }

    // B. Financial events from expenses
    for (const exp of expenses) {
      const proj = projectsData.find((p) => p.id === exp.project_id);
      financialActivities.push({
        id: `exp-${exp.id}`,
        event_type: 'expense_added',
        created_at: exp.date ? `${exp.date}T12:00:00.000Z` : exp.created_at || new Date().toISOString(),
        amount: Number(exp.amount || 0),
        currency: proj?.currency || 'USD',
        description: exp.description || exp.category || 'Expense',
        category: exp.category,
        project_id: exp.project_id,
        projects: proj
          ? {
              id: proj.id,
              project_name: proj.project_name,
              client_name: proj.client_name,
              currency: proj.currency,
            }
          : null,
      });
    }

    // C. Financial events from approved change requests with additional price > 0
    for (const proj of projectsData) {
      const crs = Array.isArray(proj.change_requests) ? proj.change_requests : [];
      for (const cr of crs) {
        if (cr.status === 'approved' && Number(cr.additional_price || 0) > 0) {
          financialActivities.push({
            id: `cr-approved-${cr.id}`,
            event_type: 'change_request_approved',
            created_at: cr.created_at || new Date().toISOString(),
            amount: Number(cr.additional_price),
            currency: proj.currency || 'USD',
            description: `CR #${cr.request_number || ''}: ${cr.title}`,
            project_id: proj.id,
            projects: {
              id: proj.id,
              project_name: proj.project_name,
              client_name: proj.client_name,
              currency: proj.currency,
            },
          });
        }
      }
    }

    // D. Explicit financial activity_events from database (strictly filtered)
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
    ]);

    try {
      const { data: actData } = await supabase
        .from('activity_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (actData) {
        for (const act of actData) {
          if (FINANCIAL_EVENT_WHITELIST.has(act.event_type)) {
            const proj = projectsData.find((p) => p.id === act.project_id);
            financialActivities.push({
              ...act,
              amount: act.metadata?.amount || act.metadata?.price,
              currency: act.metadata?.currency || proj?.currency || 'USD',
              projects: proj
                ? {
                    id: proj.id,
                    project_name: proj.project_name,
                    client_name: proj.client_name,
                    currency: proj.currency,
                  }
                : null,
            });
          }
        }
      }
    } catch {
      // Non-blocking
    }

    // Sort descending by timestamp and deduplicate
    financialActivities.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const activities = financialActivities.slice(0, 30);

    // 5. Map and calculate project-level financial metrics strictly from records
    const projectFinances = projectsData.map((p) => {
      const crs = Array.isArray(p.change_requests) ? p.change_requests : [];
      const financials = calculateProjectFinancials(p.price, crs);

      // Filter payments specific to this project
      const projectPayments = payments.filter((pay) => pay.project_id === p.id);
      const { receivedRevenue, pendingPayments } = calculatePaymentBreakdown(projectPayments);

      // Filter expenses specific to this project
      const projectExpenses = expenses.filter((exp) => exp.project_id === p.id);
      const projectExpensesSum = projectExpenses.reduce(
        (sum, exp) => sum + (Number(exp.amount) || 0),
        0
      );

      // Net earnings = received revenue - expenses (Strictly excludes project value and pending)
      const netEarnings = receivedRevenue - projectExpensesSum;

      return {
        id: p.id,
        project_name: p.project_name || 'Untitled Project',
        client_name: p.client_name || 'Client',
        client_email: p.client_email || '',
        currency: p.currency || 'USD',
        status: p.status || 'draft',
        scope_status: p.scope_status || 'pending',
        created_at: p.created_at,
        approved_at: p.approved_at,
        completed_at: p.completed_at,
        price: financials.originalValue,
        original_value: financials.originalValue,
        approved_changes_total: financials.approvedChangesTotal,
        pending_changes_total: financials.pendingChangesTotal,
        current_project_value: financials.confirmedValue,
        confirmed_value: financials.confirmedValue,
        total_value: financials.confirmedValue,
        potential_project_value: financials.potentialValue,
        potential_value: financials.potentialValue,
        received_revenue: receivedRevenue,
        pending_payments: pendingPayments,
        expenses: projectExpensesSum,
        net_earnings: netEarnings,
        change_requests: crs,
        payments: projectPayments,
      };
    });

    // 6. Calculate portfolio summary strictly from actual records
    const portfolio = calculatePortfolioFinancials(
      projectsData.map((p) => ({ price: p.price, change_requests: p.change_requests })),
      payments,
      expenses
    );

    // 7. Calculate time-series revenue over time for charts
    const monthlyRevenueMap: Record<string, number> = {};

    payments.forEach((pay) => {
      const recAmt =
        pay.received_amount !== undefined && pay.received_amount !== null
          ? Number(pay.received_amount)
          : pay.status === 'received'
          ? Number(pay.amount)
          : 0;

      if (recAmt > 0) {
        const payDate = new Date(pay.date || pay.created_at);
        const monthKey = `${payDate.getFullYear()}-${String(payDate.getMonth() + 1).padStart(2, '0')}`;
        monthlyRevenueMap[monthKey] = (monthlyRevenueMap[monthKey] || 0) + recAmt;
      }
    });

    // Build chronological monthly points
    const monthlyPoints = Object.entries(monthlyRevenueMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, amount]) => {
        const [year, month] = period.split('-');
        const dateObj = new Date(parseInt(year), parseInt(month) - 1, 1);
        const label = dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        return { period, label, amount };
      });

    return NextResponse.json({
      portfolio,
      projects: projectFinances,
      payments,
      expenses,
      activities,
      monthlyRevenue: monthlyPoints,
      hasFinancialData: payments.length > 0 || expenses.length > 0 || projectFinances.length > 0,
    });
  } catch (err: any) {
    console.error('Finance API GET fatal error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
