// ==============================================================================
// VERQIO: Centralized Project & Portfolio Financial Calculations Engine
// ==============================================================================

export interface ChangeRequestFinancialItem {
  id?: string;
  status: string;
  additional_price?: number | string | null;
  additional_days?: number | string | null;
  requested_by?: string | null;
  declined_by?: string | null;
  title?: string;
  request_number?: number;
  [key: string]: any;
}

export interface ProjectFinancials {
  originalValue: number;
  approvedChangesTotal: number;
  pendingChangesTotal: number;
  confirmedValue: number;
  potentialValue: number;
  approvedCRList: ChangeRequestFinancialItem[];
  pendingCRList: ChangeRequestFinancialItem[];
  actionRequiredCRList: ChangeRequestFinancialItem[];
  waitingClientCRList: ChangeRequestFinancialItem[];
  declinedCRList: ChangeRequestFinancialItem[];
}

export interface PaymentItem {
  id: string;
  project_id: string;
  amount: number;
  received_amount?: number | null;
  date: string;
  description: string;
  status: 'received' | 'pending' | 'partial' | 'overdue';
  notes?: string;
  created_at?: string;
}

export interface ExpenseItem {
  id: string;
  owner_id?: string;
  project_id?: string | null;
  description: string;
  category: 'Software' | 'Hosting' | 'Domain' | 'Equipment' | 'Outsourcing' | 'Marketing' | 'Other';
  amount: number;
  date: string;
  notes?: string;
  created_at?: string;
}

export interface ProjectFinanceRecord {
  id: string;
  project_name: string;
  client_name: string;
  client_email?: string;
  currency: string;
  status: string;
  original_value: number;
  approved_changes_total: number;
  current_project_value: number; // original_value + approved_changes_total
  received_revenue: number;      // sum of actual payments with status === 'received' (+ partial received)
  pending_payments: number;      // sum of actual recorded pending / overdue / partial outstanding payments
  expenses: number;              // sum of expenses for this project
  net_earnings: number;          // received_revenue - expenses
  created_at?: string;
  approved_at?: string;
  completed_at?: string;
  change_requests?: ChangeRequestFinancialItem[];
  payments?: PaymentItem[];
}

export interface PortfolioFinancials {
  totalProjectValue: number;      // Total contract value across active/all projects (Base + Approved CRs)
  totalReceivedRevenue: number;   // Total actual money collected from payment records
  totalPendingPayments: number;   // Total actual pending/due amounts from payment records
  totalExpenses: number;          // Total business & project expenses
  netEarnings: number;            // Received Revenue - Total Expenses (NEVER including pending or unbilled project value)
}

/**
 * Calculates payment totals strictly from actual payment records.
 * Rules:
 * - 'received' -> Full amount contributes to Received Revenue (0 to pending)
 * - 'pending' -> Full amount contributes to Pending Payments (0 to received)
 * - 'overdue' -> Outstanding amount contributes to Pending Payments
 * - 'partial' -> Received portion to Received Revenue, outstanding portion to Pending Payments
 * - Zero payment records -> Received = 0, Pending = 0
 */
export function calculatePaymentBreakdown(payments: PaymentItem[] | undefined | null): {
  receivedRevenue: number;
  pendingPayments: number;
} {
  let receivedRevenue = 0;
  let pendingPayments = 0;

  (payments || []).forEach((pay) => {
    if (!pay) return;
    const totalAmt = Number(pay.amount) || 0;
    const recAmt =
      pay.received_amount !== undefined && pay.received_amount !== null
        ? Number(pay.received_amount)
        : pay.status === 'received'
        ? totalAmt
        : 0;

    if (pay.status === 'received') {
      receivedRevenue += totalAmt;
    } else if (pay.status === 'partial') {
      receivedRevenue += recAmt;
      pendingPayments += Math.max(0, totalAmt - recAmt);
    } else if (pay.status === 'pending' || pay.status === 'overdue') {
      receivedRevenue += recAmt;
      pendingPayments += Math.max(0, totalAmt - recAmt);
    }
  });

  return { receivedRevenue, pendingPayments };
}

/**
 * Authoritatively calculates all financial metrics for a single project from its base price
 * and change-request records.
 *
 * Rules:
 * 1. Original Value: Always equal to project's original base contract value.
 * 2. Approved Changes: Sum ONLY price impact of CRs with status === 'approved'.
 * 3. Pending Changes: Sum price impact of active/unresolved CRs ('sent', 'client_revision_requested', 'pending_freelancer_review', 'draft') with price > 0.
 * 4. Confirmed Value (Current Project Value): Original Value + Approved Changes.
 * 5. Potential Value: Original Value + Approved Changes + Pending Changes.
 * 6. Declined/Cancelled CRs: Contribute 0 to both Approved and Pending.
 */
export function calculateProjectFinancials(
  basePrice: number | string | undefined | null,
  changeRequests: ChangeRequestFinancialItem[] | undefined | null
): ProjectFinancials {
  const originalValue = Number(basePrice) || 0;
  const crList = Array.isArray(changeRequests) ? changeRequests : [];

  // 1. Approved Change Requests
  const approvedCRList = crList.filter((cr) => cr && cr.status === 'approved');
  const approvedChangesTotal = approvedCRList.reduce(
    (sum, cr) => sum + (Number(cr.additional_price) || 0),
    0
  );

  // 2. Pending / Active Change Requests
  const pendingCRList = crList.filter(
    (cr) =>
      cr &&
      (cr.status === 'sent' ||
        cr.status === 'client_revision_requested' ||
        cr.status === 'pending_freelancer_review' ||
        cr.status === 'draft') &&
      (Number(cr.additional_price) || 0) > 0
  );
  const pendingChangesTotal = pendingCRList.reduce(
    (sum, cr) => sum + (Number(cr.additional_price) || 0),
    0
  );

  // 3. Confirmed & Potential Totals
  const confirmedValue = originalValue + approvedChangesTotal;
  const potentialValue = confirmedValue + pendingChangesTotal;

  // 4. Action categories for badges and status banners
  const actionRequiredCRList = crList.filter(
    (cr) =>
      cr &&
      (cr.status === 'pending_freelancer_review' ||
        cr.status === 'client_revision_requested')
  );

  const waitingClientCRList = crList.filter(
    (cr) => cr && cr.status === 'sent'
  );

  const declinedCRList = crList.filter(
    (cr) => cr && (cr.status === 'declined' || cr.status === 'cancelled')
  );

  return {
    originalValue,
    approvedChangesTotal,
    pendingChangesTotal,
    confirmedValue,
    potentialValue,
    approvedCRList,
    pendingCRList,
    actionRequiredCRList,
    waitingClientCRList,
    declinedCRList,
  };
}

/**
 * Calculates portfolio-wide financials strictly enforcing:
 * - Project Value = Original Value + Approved Change Requests (Never treated as pending payments or revenue)
 * - Received Revenue = Actual payment records marked 'received' (or received portion of partial)
 * - Pending Payments = Actual recorded pending/partial/overdue payments (Zero if no payment records exist)
 * - Expenses = All recorded expenses
 * - Net Earnings = Received Revenue - Expenses (Strict: never includes pending or project values)
 */
export function calculatePortfolioFinancials(
  projects: Array<{
    price: number | string;
    status?: string;
    change_requests?: ChangeRequestFinancialItem[];
  }>,
  payments: PaymentItem[],
  expenses: ExpenseItem[]
): PortfolioFinancials {
  let totalProjectValue = 0;

  (projects || []).forEach((p) => {
    const fin = calculateProjectFinancials(p.price, p.change_requests);
    totalProjectValue += fin.confirmedValue;
  });

  // Calculate actual received revenue and pending payments strictly from payment records
  const { receivedRevenue, pendingPayments } = calculatePaymentBreakdown(payments);

  // Calculate total expenses (project specific + general business expenses)
  const totalExpenses = (expenses || []).reduce(
    (sum, exp) => sum + (Number(exp.amount) || 0),
    0
  );

  // STRICT RULE: Net Earnings = Received Revenue - Total Expenses (never includes pending revenue or project values)
  const netEarnings = receivedRevenue - totalExpenses;

  return {
    totalProjectValue,
    totalReceivedRevenue: receivedRevenue,
    totalPendingPayments: pendingPayments,
    totalExpenses,
    netEarnings,
  };
}
