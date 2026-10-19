'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  DollarSign,
  TrendingUp,
  Clock,
  Receipt,
  Plus,
  Filter,
  RefreshCw,
  FolderKanban,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  Calendar,
  Layers,
  Trash2,
  Activity,
  FileCheck,
  Shield,
  CreditCard,
  Lock,
  Info,
  Search,
} from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { useCurrency } from '@/components/CurrencyContext';
import { createClient } from '@/lib/supabase/client';
import { FinanceModal } from '@/components/finance/FinanceModal';
import { ProjectSelect, DataPagination, EmptyState, ListSkeleton, SearchInput } from '@/components/ui';
import { PageTitle } from '@/components/PageTitle';
import { FinanceSkeleton } from '@/components/skeletons/FinanceSkeleton';
import { EXPENSE_CATEGORIES, PAYMENT_STATUSES } from '@/lib/validations/schemas';
import {
  calculateProjectFinancials,
  calculatePortfolioFinancials,
  calculatePaymentBreakdown,
  PortfolioFinancials,
  ProjectFinanceRecord,
  PaymentItem,
  ExpenseItem,
  ChangeRequestFinancialItem,
} from '@/lib/financials';
import '../../finance.css';

function getStatusBadgeClass(status?: string): string {
  if (!status) return 'pending_approval';
  const s = status.toLowerCase();
  if (s === 'scope_approved' || s === 'completed' || s === 'received') return 'scope_approved';
  if (s === 'pending_approval' || s === 'pending' || s === 'draft') return 'pending_approval';
  if (s === 'partial') return 'partial';
  if (s === 'scope_declined' || s === 'overdue' || s === 'archived') return 'scope_declined';
  return 'pending_approval';
}

function getStatusLabel(status?: string): string {
  if (!status) return 'Pending';
  return status.replace(/_/g, ' ').toUpperCase();
}

function getTodayLocalDate(): string {
  try {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function CharCounter({ current, max }: { current: number; max: number }) {
  const ratio = current / max;
  const statusClass = ratio >= 1 ? 'limit' : ratio >= 0.8 ? 'warning' : '';
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
      <span className={`fin-char-counter ${statusClass}`.trim()} aria-live="polite">
        {current} / {max}
      </span>
    </div>
  );
}

export default function FinancePage({
  initialTab = 'projects',
  initialExpenses = [],
  initialProjects = [],
  initialPayments = [],
  initialOpenPaymentModal = false,
  initialOpenExpenseModal = false,
}: {
  initialTab?: 'projects' | 'payments' | 'expenses' | 'activity';
  initialExpenses?: ExpenseItem[];
  initialProjects?: ProjectFinanceRecord[];
  initialPayments?: PaymentItem[];
  initialOpenPaymentModal?: boolean;
  initialOpenExpenseModal?: boolean;
} = {}) {
  const { showToast } = useToast();
  const { formatPrice, currencyConfig } = useCurrency();
  const supabase = createClient();

  const [loading, setLoading] = useState(
    initialExpenses.length === 0 && initialProjects.length === 0 && initialPayments.length === 0
  );
  const [refreshing, setRefreshing] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioFinancials>(() =>
    calculatePortfolioFinancials(
      initialProjects.map((p) => ({ price: p.price, change_requests: p.change_requests })),
      initialPayments,
      initialExpenses
    )
  );
  const [projects, setProjects] = useState<ProjectFinanceRecord[]>(initialProjects);
  const [payments, setPayments] = useState<PaymentItem[]>(initialPayments);
  const [expenses, setExpenses] = useState<ExpenseItem[]>(initialExpenses);
  const [activities, setActivities] = useState<any[]>([]);
  const [monthlyRevenue, setMonthlyRevenue] = useState<Array<{ period: string; label: string; amount: number }>>([]);
  const [hasFinancialData, setHasFinancialData] = useState(
    initialExpenses.length > 0 || initialProjects.length > 0 || initialPayments.length > 0
  );

  // Active view tab
  const [activeTab, setActiveTab] = useState<'projects' | 'payments' | 'expenses' | 'activity'>(initialTab);

  // Chart time-grain selector
  const [chartGrain, setChartGrain] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');

  // Multi-dimensional filters & Search
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'received' | 'pending' | 'partial'>('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('all');

  // Tab Pagination states (20 items per page)
  const [projectPage, setProjectPage] = useState<number>(1);
  const [paymentPage, setPaymentPage] = useState<number>(1);
  const [expensePage, setExpensePage] = useState<number>(1);
  const [activityPage, setActivityPage] = useState<number>(1);

  // Modals state
  const [selectedProjectDetail, setSelectedProjectDetail] = useState<ProjectFinanceRecord | null>(null);
  const [selectedExpenseDetail, setSelectedExpenseDetail] = useState<ExpenseItem | null>(null);
  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<PaymentItem | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(initialOpenPaymentModal);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(initialOpenExpenseModal);
  const [paymentModalError, setPaymentModalError] = useState<string | null>(null);
  const [expenseModalError, setExpenseModalError] = useState<string | null>(null);

  // Form states
  const [paymentForm, setPaymentForm] = useState({
    project_id: '',
    amount: '',
    received_amount: '',
    date: getTodayLocalDate(),
    description: 'Milestone / Project Payment',
    status: 'received' as const,
    notes: '',
  });

  const [expenseForm, setExpenseForm] = useState({
    description: '',
    category: 'Software' as (typeof EXPENSE_CATEGORIES)[number] | string,
    customCategory: '',
    amount: '',
    date: getTodayLocalDate(),
    project_id: '',
    notes: '',
  });

  const [submitting, setSubmitting] = useState(false);

  // Fetch Finance Data (Resilient: /api/finance + direct client fallback)
  const fetchFinanceData = useCallback(
    async (isBackground = false) => {
      try {
        if (!isBackground) setLoading(true);
        else setRefreshing(true);

        let loadedProjects: ProjectFinanceRecord[] = [];
        let loadedPortfolio: PortfolioFinancials | null = null;
        let loadedPayments: PaymentItem[] = [];
        let loadedExpenses: ExpenseItem[] = [];
        let loadedActivities: any[] = [];
        let loadedMonthlyRevenue: Array<{ period: string; label: string; amount: number }> = [];

        // 1. Primary: Fetch aggregated data from /api/finance
        try {
          const res = await fetch('/api/finance');
          if (res.ok) {
            const data = await res.json();
            loadedProjects = Array.isArray(data.projects) ? data.projects : [];
            loadedPortfolio = data.portfolio || null;
            loadedPayments = Array.isArray(data.payments) ? data.payments : [];
            loadedExpenses = Array.isArray(data.expenses) ? data.expenses : [];
            loadedActivities = Array.isArray(data.activities) ? data.activities : [];
            loadedMonthlyRevenue = Array.isArray(data.monthlyRevenue) ? data.monthlyRevenue : [];
          }
        } catch (apiErr) {
          console.warn('Finance API fetch notice:', apiErr);
        }

        // 2. Direct Supabase Fallback if projects list was empty
        if (loadedProjects.length === 0) {
          try {
            const { data: directProjects } = await supabase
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

            if (directProjects && directProjects.length > 0) {
              loadedProjects = directProjects.map((p) => {
                const crs = Array.isArray(p.change_requests) ? p.change_requests : [];
                const financials = calculateProjectFinancials(p.price, crs);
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
                  original_value: financials.originalValue,
                  approved_changes_total: financials.approvedChangesTotal,
                  pending_changes_total: financials.pendingChangesTotal,
                  current_project_value: financials.confirmedValue,
                  received_revenue: 0,
                  pending_payments: 0,
                  expenses: 0,
                  net_earnings: 0,
                  change_requests: crs,
                  payments: [],
                };
              });

              if (!loadedPortfolio) {
                loadedPortfolio = calculatePortfolioFinancials(
                  directProjects.map((p) => ({ price: p.price, change_requests: p.change_requests })),
                  loadedPayments,
                  loadedExpenses
                );
              }
            }
          } catch (directErr) {
            console.warn('Direct projects query failed:', directErr);
          }
        }

        // Apply final loaded data
        setProjects(loadedProjects);
        setPortfolio(
          loadedPortfolio || {
            totalProjectValue: loadedProjects.reduce((sum, p) => sum + p.current_project_value, 0),
            totalReceivedRevenue: 0,
            totalPendingPayments: 0,
            totalExpenses: 0,
            netEarnings: 0,
          }
        );
        setPayments(loadedPayments);
        setExpenses(loadedExpenses);
        setActivities(loadedActivities);
        setMonthlyRevenue(loadedMonthlyRevenue);
        setHasFinancialData(loadedPayments.length > 0 || loadedExpenses.length > 0 || loadedProjects.length > 0);

        // Default payment form project_id if empty
        if (Array.isArray(loadedProjects) && loadedProjects.length > 0) {
          setPaymentForm((prev) => {
            if (!prev.project_id) {
              return { ...prev, project_id: loadedProjects[0]?.id || '' };
            }
            return prev;
          });
        }
      } catch (err: any) {
        if (!isBackground) {
          showToast(err.message || 'Failed to load finances', 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast, supabase]
  );

  useEffect(() => {
    fetchFinanceData();
  }, [fetchFinanceData]);

  // Handle Record Payment
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentModalError(null);

    if (!paymentForm.project_id || !paymentForm.project_id.trim()) {
      const errText = 'Please select a project';
      setPaymentModalError(errText);
      showToast(errText, 'error');
      return;
    }

    const numAmount = Number(paymentForm.amount);
    if (isNaN(numAmount) || !isFinite(numAmount) || numAmount <= 0) {
      const errText = 'Enter a valid payment amount.';
      setPaymentModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (!paymentForm.description || !paymentForm.description.trim()) {
      const errText = 'Please enter a payment description';
      setPaymentModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (paymentForm.description.trim().length > 100) {
      const errText = 'Payment description cannot exceed 100 characters';
      setPaymentModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (paymentForm.notes && paymentForm.notes.trim().length > 500) {
      const errText = 'Notes cannot exceed 500 characters';
      setPaymentModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (paymentForm.status === 'partial') {
      const numReceived = Number(paymentForm.received_amount || 0);
      if (isNaN(numReceived) || !isFinite(numReceived) || numReceived < 0 || numReceived > numAmount) {
        const errText = 'Received amount must be between 0 and the total payment amount';
        setPaymentModalError(errText);
        showToast(errText, 'error');
        return;
      }
    }

    try {
      setSubmitting(true);
      const payload: any = {
        project_id: paymentForm.project_id.trim(),
        amount: numAmount,
        date: paymentForm.date || getTodayLocalDate(),
        description: paymentForm.description.trim(),
        status: paymentForm.status,
        notes: (paymentForm.notes || '').trim() || null,
      };

      if (paymentForm.status === 'partial') {
        payload.received_amount = Number(paymentForm.received_amount || 0);
      } else if (paymentForm.status === 'received') {
        payload.received_amount = numAmount;
      } else {
        payload.received_amount = 0;
      }

      const res = await fetch('/api/finance/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Couldn't record payment. Please try again.");
      }

      setPaymentModalError(null);
      showToast('Payment recorded successfully', 'success');
      setIsPaymentModalOpen(false);
      setPaymentForm({
        project_id: (Array.isArray(projects) && projects[0]?.id) || '',
        amount: '',
        received_amount: '',
        date: getTodayLocalDate(),
        description: 'Milestone / Project Payment',
        status: 'received',
        notes: '',
      });

      // Safely revalidate finance data without failing
      try {
        await fetchFinanceData(true);
      } catch {
        // Revalidation is non-blocking
      }
    } catch (err: any) {
      console.error('Payment save error:', err);
      const msg = err?.message || "Couldn't prepare the payment. Please check the project and payment details.";
      setPaymentModalError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Add Expense
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseModalError(null);

    if (!expenseForm.description || !expenseForm.description.trim()) {
      const errText = 'Please enter an expense description';
      setExpenseModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (expenseForm.description.trim().length > 100) {
      const errText = 'Expense description cannot exceed 100 characters';
      setExpenseModalError(errText);
      showToast(errText, 'error');
      return;
    }

    const resolvedCategory =
      expenseForm.category === 'Other'
        ? (expenseForm.customCategory || '').trim()
        : expenseForm.category;

    if (!resolvedCategory) {
      const errText = 'Please specify a custom category';
      setExpenseModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (expenseForm.category === 'Other' && (expenseForm.customCategory || '').trim().length > 50) {
      const errText = 'Custom category cannot exceed 50 characters';
      setExpenseModalError(errText);
      showToast(errText, 'error');
      return;
    }

    if (expenseForm.notes && expenseForm.notes.trim().length > 500) {
      const errText = 'Notes cannot exceed 500 characters';
      setExpenseModalError(errText);
      showToast(errText, 'error');
      return;
    }

    const numAmount = Number(expenseForm.amount);
    if (isNaN(numAmount) || !isFinite(numAmount) || numAmount <= 0) {
      const errText = 'Please enter a valid expense amount greater than 0';
      setExpenseModalError(errText);
      showToast(errText, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/finance/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: expenseForm.description.trim(),
          category: resolvedCategory,
          amount: numAmount,
          date: expenseForm.date || getTodayLocalDate(),
          project_id: expenseForm.project_id ? expenseForm.project_id : null,
          notes: (expenseForm.notes || '').trim() || null,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Couldn't save expense. Please try again.");
      }

      setExpenseModalError(null);
      showToast('Expense recorded successfully', 'success');
      setIsExpenseModalOpen(false);
      setExpenseForm({
        description: '',
        category: 'Software',
        customCategory: '',
        amount: '',
        date: getTodayLocalDate(),
        project_id: '',
        notes: '',
      });

      // Safely revalidate finance data
      try {
        await fetchFinanceData(true);
      } catch {
        // Revalidation is non-blocking
      }
    } catch (err: any) {
      console.error('Expense save error:', err);
      const msg = err?.message || "Couldn't save expense. Please try again.";
      setExpenseModalError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Delete Expense
  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Are you sure you want to delete this expense?')) return;
    try {
      const res = await fetch(`/api/finance/expenses?id=${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete expense');
      showToast('Expense deleted', 'success');
      setSelectedExpenseDetail(null);
      fetchFinanceData(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete expense', 'error');
    }
  };

  // Handle Delete Payment
  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm('Are you sure you want to delete this payment record?')) return;
    try {
      setSubmitting(true);
      const res = await fetch(`/api/finance/payments?id=${paymentId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error("Couldn't delete payment.");
      showToast('Payment deleted successfully', 'success');
      setSelectedPaymentDetail(null);
      fetchFinanceData(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete payment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Real-time authoritative computation of project-level financials
  const computedProjectFinances = useMemo(() => {
    return projects.map((p) => {
      const crs = Array.isArray(p.change_requests) ? p.change_requests : [];
      const financials = calculateProjectFinancials(p.price !== undefined ? p.price : p.original_value, crs);

      // Filter payments specific to this project
      const projPayments = payments.filter((pay) => pay && pay.project_id === p.id);
      const { receivedRevenue, pendingPayments } = calculatePaymentBreakdown(projPayments);

      // Filter expenses specific to this project
      const projExpenses = expenses.filter((exp) => exp && exp.project_id === p.id);
      const projExpensesSum = projExpenses.reduce(
        (sum, exp) => sum + (Number(exp.amount) || 0),
        0
      );

      // STRICT: Net = Received payments for that project - Project Expenses
      const netEarnings = receivedRevenue - projExpensesSum;

      return {
        ...p,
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
        expenses: projExpensesSum,
        net_earnings: netEarnings,
        change_requests: crs,
        payments: projPayments,
      };
    });
  }, [projects, payments, expenses]);

  // Real-time authoritative computation of portfolio summary
  const computedPortfolio = useMemo(() => {
    return calculatePortfolioFinancials(
      projects.map((p) => ({
        price: p.price !== undefined ? p.price : p.original_value,
        change_requests: p.change_requests,
      })),
      payments,
      expenses
    );
  }, [projects, payments, expenses]);

  const PAGE_SIZE = 10;

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return computedProjectFinances.filter((p) => {
      if (projectFilter !== 'all' && p.id !== projectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = (p.project_name || '').toLowerCase().includes(q);
        const clientMatch = (p.client_name || '').toLowerCase().includes(q);
        if (!nameMatch && !clientMatch) return false;
      }
      return true;
    });
  }, [computedProjectFinances, projectFilter, searchQuery]);

  // Filtered payments
  const filteredPayments = useMemo(() => {
    return payments.filter((pay) => {
      if (projectFilter !== 'all' && pay.project_id !== projectFilter) return false;
      if (paymentStatusFilter !== 'all' && pay.status !== paymentStatusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const descMatch = (pay.description || '').toLowerCase().includes(q);
        const notesMatch = (pay.notes || '').toLowerCase().includes(q);
        const proj = projects.find((p) => p.id === pay.project_id);
        const projMatch = proj ? (proj.project_name || '').toLowerCase().includes(q) : false;
        const clientMatch = proj ? (proj.client_name || '').toLowerCase().includes(q) : false;
        if (!descMatch && !notesMatch && !projMatch && !clientMatch) return false;
      }
      return true;
    });
  }, [payments, projectFilter, paymentStatusFilter, searchQuery, projects]);

  // Filtered expenses
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (projectFilter !== 'all' && exp.project_id !== projectFilter) return false;
      if (expenseCategoryFilter !== 'all' && exp.category !== expenseCategoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const descMatch = (exp.description || '').toLowerCase().includes(q);
        const catMatch = (exp.category || '').toLowerCase().includes(q);
        const notesMatch = (exp.notes || '').toLowerCase().includes(q);
        const proj = projects.find((p) => p.id === exp.project_id);
        const projMatch = proj ? (proj.project_name || '').toLowerCase().includes(q) : false;
        const clientMatch = proj ? (proj.client_name || '').toLowerCase().includes(q) : false;
        if (!descMatch && !catMatch && !notesMatch && !projMatch && !clientMatch) return false;
      }
      return true;
    });
  }, [expenses, projectFilter, expenseCategoryFilter, searchQuery, projects]);

  // Filtered activities
  const filteredActivities = useMemo(() => {
    return activities.filter((act) => {
      if (projectFilter !== 'all' && act.project_id !== projectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = (act.title || '').toLowerCase().includes(q);
        const descMatch = (act.description || '').toLowerCase().includes(q);
        const proj = projects.find((p) => p.id === act.project_id);
        const projMatch = proj ? (proj.project_name || '').toLowerCase().includes(q) : false;
        const clientMatch = proj ? (proj.client_name || '').toLowerCase().includes(q) : false;
        if (!titleMatch && !descMatch && !projMatch && !clientMatch) return false;
      }
      return true;
    });
  }, [activities, projectFilter, searchQuery, projects]);

  // Paginated Slices (20 per page)
  const paginatedProjects = useMemo(() => {
    const start = (projectPage - 1) * PAGE_SIZE;
    return filteredProjects.slice(start, start + PAGE_SIZE);
  }, [filteredProjects, projectPage]);

  const paginatedPayments = useMemo(() => {
    const start = (paymentPage - 1) * PAGE_SIZE;
    return filteredPayments.slice(start, start + PAGE_SIZE);
  }, [filteredPayments, paymentPage]);

  const paginatedExpenses = useMemo(() => {
    const start = (expensePage - 1) * PAGE_SIZE;
    return filteredExpenses.slice(start, start + PAGE_SIZE);
  }, [filteredExpenses, expensePage]);

  const paginatedActivities = useMemo(() => {
    const start = (activityPage - 1) * PAGE_SIZE;
    return filteredActivities.slice(start, start + PAGE_SIZE);
  }, [filteredActivities, activityPage]);

  // Reset pagination when search / filters change
  useEffect(() => {
    setProjectPage(1);
    setPaymentPage(1);
    setExpensePage(1);
    setActivityPage(1);
  }, [activeTab, searchQuery, projectFilter, paymentStatusFilter, expenseCategoryFilter]);

  // Dynamic Revenue Overview Chart data strictly based on received payment records & selected grain
  const chartData = useMemo(() => {
    const receivedPayments = filteredPayments.filter((p) => {
      const recAmt =
        p.received_amount !== undefined && p.received_amount !== null
          ? Number(p.received_amount)
          : p.status === 'received'
          ? Number(p.amount)
          : 0;
      return recAmt > 0;
    });

    if (receivedPayments.length === 0) return [];

    const grouped: Record<string, { label: string; amount: number; sortKey: string }> = {};

    receivedPayments.forEach((pay) => {
      const recAmt =
        pay.received_amount !== undefined && pay.received_amount !== null
          ? Number(pay.received_amount)
          : pay.status === 'received'
          ? Number(pay.amount)
          : 0;
      const d = new Date(pay.date || pay.created_at || getTodayLocalDate());
      if (isNaN(d.getTime())) return;

      if (chartGrain === 'yearly') {
        const yearStr = `${d.getFullYear()}`;
        if (!grouped[yearStr]) {
          grouped[yearStr] = { label: yearStr, amount: 0, sortKey: yearStr };
        }
        grouped[yearStr].amount += recAmt;
      } else if (chartGrain === 'weekly') {
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const mon = new Date(d.getFullYear(), d.getMonth(), diff);
        const weekKey = `${mon.getFullYear()}-W${String(Math.ceil((d.getDate() - 1) / 7) + 1).padStart(2, '0')}-${mon.getMonth() + 1}-${mon.getDate()}`;
        const label = `Week of ${mon.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
        const sortKey = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
        if (!grouped[weekKey]) {
          grouped[weekKey] = { label, amount: 0, sortKey };
        }
        grouped[weekKey].amount += recAmt;
      } else {
        // Monthly
        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        if (!grouped[monthKey]) {
          grouped[monthKey] = { label, amount: 0, sortKey: monthKey };
        }
        grouped[monthKey].amount += recAmt;
      }
    });

    return Object.values(grouped).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [filteredPayments, chartGrain]);

  // Max value for revenue chart
  const maxChartValue = useMemo(() => {
    if (!chartData || chartData.length === 0) return 1;
    return Math.max(...chartData.map((d) => d.amount), 1);
  }, [chartData]);

  // Clean modal openers that clear previous errors and initialize clean states
  const openExpenseModal = (initialProjId?: string) => {
    setExpenseModalError(null);
    setExpenseForm({
      description: '',
      category: 'Software',
      customCategory: '',
      amount: '',
      date: getTodayLocalDate(),
      project_id: initialProjId || (projectFilter !== 'all' ? projectFilter : ''),
      notes: '',
    });
    setIsExpenseModalOpen(true);
  };

  const openPaymentModal = (initialProjId?: string) => {
    setPaymentModalError(null);
    const defaultPid =
      initialProjId ||
      (projectFilter !== 'all' ? projectFilter : '') ||
      (Array.isArray(projects) && projects[0]?.id) ||
      '';
    setPaymentForm({
      project_id: defaultPid,
      amount: '',
      received_amount: '',
      date: getTodayLocalDate(),
      description: 'Milestone / Project Payment',
      status: 'received',
      notes: '',
    });
    setIsPaymentModalOpen(true);
  };

  if (loading) {
    return <FinanceSkeleton />;
  }

  return (
    <div className="fin-container">
      <PageTitle title="Finance" />
      {/* ====================================================================
          1. HEADER SECTION
          ==================================================================== */}
      <div className="fin-header">
        <div className="fin-header-left">
          <h1 className="fin-header-title">
            <DollarSign size={24} className="text-emerald-400" />
            Finance
          </h1>
          <p className="fin-header-subtitle">
            Keep track of what you&apos;re earning, what&apos;s pending, and how your projects are performing.
          </p>
        </div>

        <div className="fin-header-actions">
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={() => fetchFinanceData(true)}
            disabled={refreshing}
            aria-label="Refresh financial data"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="ds-btn ds-btn-outline ds-btn-sm"
            onClick={() => openExpenseModal()}
          >
            <Receipt size={14} />
            <span>Add Expense</span>
          </button>

          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => openPaymentModal()}
          >
            <Plus size={14} />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          2. TOP 4 SUMMARY METRIC CARDS (STRICT SEPARATION)
          ==================================================================== */}
      <div className="fin-summary-grid">
        {/* Card 1: TOTAL REVENUE (Received payments only) */}
        <div className="fin-metric-card">
          <div className="fin-metric-top">
            <span className="fin-metric-label">TOTAL REVENUE</span>
            <div className="fin-metric-icon-wrap revenue">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="fin-metric-value emerald">
            {formatPrice(computedPortfolio.totalReceivedRevenue)}
          </div>
          <p className="fin-metric-subtext">
            Actual payments marked received
          </p>
        </div>

        {/* Card 2: PENDING PAYMENTS (Actual recorded pending amounts) */}
        <div className="fin-metric-card">
          <div className="fin-metric-top">
            <span className="fin-metric-label">PENDING PAYMENTS</span>
            <div className="fin-metric-icon-wrap pending">
              <Clock size={16} />
            </div>
          </div>
          <div className="fin-metric-value amber">
            {formatPrice(computedPortfolio.totalPendingPayments)}
          </div>
          <p className="fin-metric-subtext">
            Recorded payment dues &amp; pending invoices
          </p>
        </div>

        {/* Card 3: TOTAL EXPENSES */}
        <div className="fin-metric-card">
          <div className="fin-metric-top">
            <span className="fin-metric-label">TOTAL EXPENSES</span>
            <div className="fin-metric-icon-wrap expenses">
              <Receipt size={16} />
            </div>
          </div>
          <div className="fin-metric-value">
            {formatPrice(computedPortfolio.totalExpenses)}
          </div>
          <p className="fin-metric-subtext">
            Recorded project &amp; business expenses
          </p>
        </div>

        {/* Card 4: NET EARNINGS (Received Revenue - Total Expenses) */}
        <div className="fin-metric-card">
          <div className="fin-metric-top">
            <span className="fin-metric-label">NET EARNINGS</span>
            <div className="fin-metric-icon-wrap net">
              <DollarSign size={16} />
            </div>
          </div>
          <div className={`fin-metric-value ${computedPortfolio.netEarnings >= 0 ? 'emerald' : 'red'}`}>
            {formatPrice(computedPortfolio.netEarnings)}
          </div>
          <p className="fin-metric-subtext">
            Received revenue minus expenses
          </p>
        </div>
      </div>

      {/* ====================================================================
          3. REVENUE OVERVIEW CHART
          ==================================================================== */}
      <section className="fin-section-card" aria-label="Revenue Overview Chart">
        <div className="fin-section-header">
          <div className="fin-section-title-wrap">
            <h2 className="fin-section-title">
              <TrendingUp size={18} className="text-emerald-400" />
              Revenue Overview
            </h2>
            <p className="fin-section-desc">
              Actual money earned from completed project payments over time.
            </p>
          </div>

          <div className="fin-filter-tabs">
            <button
              type="button"
              className={`fin-filter-tab-btn ${chartGrain === 'monthly' ? 'active' : ''}`}
              onClick={() => setChartGrain('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              className={`fin-filter-tab-btn ${chartGrain === 'weekly' ? 'active' : ''}`}
              onClick={() => setChartGrain('weekly')}
            >
              Weekly
            </button>
            <button
              type="button"
              className={`fin-filter-tab-btn ${chartGrain === 'yearly' ? 'active' : ''}`}
              onClick={() => setChartGrain('yearly')}
            >
              Yearly
            </button>
          </div>
        </div>

        {chartData.length > 0 ? (
          <div className="fin-chart-container">
            <div className="fin-chart-bars-wrap">
              {chartData.map((d, i) => {
                const heightPercent = Math.max(8, (d.amount / maxChartValue) * 100);
                return (
                  <div key={d.label || i} className="fin-chart-col">
                    <span className="fin-chart-col-amount">{formatPrice(d.amount)}</span>
                    <div
                      className="fin-chart-bar"
                      style={{ height: `${heightPercent}%` }}
                      title={`${d.label}: ${formatPrice(d.amount)}`}
                    />
                    <span className="fin-chart-col-label">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="fin-empty-box">
            <Clock size={36} className="fin-empty-icon" />
            <h3 className="fin-empty-title">No financial activity yet.</h3>
            <p className="fin-empty-sub">
              Your project payments and earnings will appear here once received.
            </p>
          </div>
        )}
      </section>

      {/* ====================================================================
          4. MULTI-DIMENSIONAL FILTER & SEARCH BAR
          ==================================================================== */}
      <div className="fin-filter-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div className="fin-filter-left" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: '1 1 auto', flexWrap: 'wrap' }}>
          {/* A. Search Input */}
          <div style={{ minWidth: '220px', maxWidth: '320px', flex: '1 1 220px' }}>
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search projects or clients..."
              size="sm"
              ariaLabel="Search projects, clients, and finance records"
            />
          </div>

          {/* B. Project Filter */}
          <div style={{ minWidth: '200px', maxWidth: '280px', flex: '1 1 200px' }}>
            <ProjectSelect
              id="fin-proj-filter"
              projects={projects}
              value={projectFilter}
              onChange={setProjectFilter}
              allowAll={true}
              allValue="all"
              allLabel={`All Projects (${projects.length})`}
              size="sm"
              ariaLabel="Filter finance records by project"
            />
          </div>

          {/* C. Tab-Specific Filters */}
          {activeTab === 'payments' && (
            <select
              className="fin-form-select ds-select-sm"
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value as any)}
              style={{ width: 'auto', height: '32px', fontSize: '0.78rem', padding: '0 0.75rem' }}
              aria-label="Filter by payment status"
            >
              <option value="all">All Payment Statuses</option>
              <option value="received">Received</option>
              <option value="pending">Pending</option>
              <option value="partial">Partial</option>
            </select>
          )}

          {activeTab === 'expenses' && (
            <select
              className="fin-form-select ds-select-sm"
              value={expenseCategoryFilter}
              onChange={(e) => setExpenseCategoryFilter(e.target.value)}
              style={{ width: 'auto', height: '32px', fontSize: '0.78rem', padding: '0 0.75rem' }}
              aria-label="Filter by expense category"
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          {/* Clear Filters Indicator */}
          {(searchQuery || projectFilter !== 'all' || (activeTab === 'payments' && paymentStatusFilter !== 'all') || (activeTab === 'expenses' && expenseCategoryFilter !== 'all')) && (
            <button
              type="button"
              className="ds-btn ds-btn-ghost ds-btn-sm"
              onClick={() => {
                setSearchQuery('');
                setProjectFilter('all');
                setPaymentStatusFilter('all');
                setExpenseCategoryFilter('all');
              }}
              style={{ color: '#F87171', fontSize: '0.75rem', padding: '0 0.5rem', height: '32px' }}
            >
              <X size={12} />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          <span style={{ fontSize: '0.78rem', color: '#64748B' }}>
            Currency: <strong style={{ color: '#F8FAFC' }}>{currencyConfig.code} ({currencyConfig.symbol})</strong>
          </span>
        </div>
      </div>

      {/* ====================================================================
          5. NAVIGATION TABS (Projects / Payments / Expenses / Activity)
          ==================================================================== */}
      <div className="fin-nav-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'projects'}
          className={`fin-nav-tab ${activeTab === 'projects' ? 'active' : ''}`}
          onClick={() => setActiveTab('projects')}
        >
          <FolderKanban size={16} />
          <span>Project Finances ({filteredProjects.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'payments'}
          className={`fin-nav-tab ${activeTab === 'payments' ? 'active' : ''}`}
          onClick={() => setActiveTab('payments')}
        >
          <TrendingUp size={16} />
          <span>Income &amp; Payments ({filteredPayments.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'expenses'}
          className={`fin-nav-tab ${activeTab === 'expenses' ? 'active' : ''}`}
          onClick={() => setActiveTab('expenses')}
        >
          <Receipt size={16} />
          <span>Expenses ({filteredExpenses.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'activity'}
          className={`fin-nav-tab ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => setActiveTab('activity')}
        >
          <Activity size={16} />
          <span>Financial Activity ({filteredActivities.length})</span>
        </button>
      </div>

      {/* ====================================================================
          6. TAB CONTENT: 1. PROJECT FINANCES TABLE (SEPARATE DEDICATED COLUMNS)
          ==================================================================== */}
      {activeTab === 'projects' && (
        <div className="fin-section-card">
          <div className="fin-section-header">
            <div className="fin-section-title-wrap">
              <h2 className="fin-section-title">
                <FolderKanban size={18} className="text-emerald-400" />
                Project Financials Breakdown
              </h2>
              <p className="fin-section-desc">
                Derived directly from original base contracts and approved change requests.
              </p>
            </div>
          </div>

          <div className="fin-info-callout" role="note">
            <Info size={16} />
            <span>
              <strong>Project values</strong> represent agreed or potential revenue, not actual earnings. <strong>Actual earnings</strong> are calculated from recorded payments marked Received.
            </span>
          </div>

          {filteredProjects.length > 0 ? (
            <>
              <div className="fin-table-wrapper">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th className="fin-col-project">Project</th>
                      <th className="fin-col-val">Project Value</th>
                      <th className="fin-col-num">Paid</th>
                      <th className="fin-col-num">Pending</th>
                      <th className="fin-col-num">Expenses</th>
                      <th className="fin-col-num">Net</th>
                      <th className="fin-col-status">Status</th>
                      <th className="fin-col-action">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedProjects.map((p) => (
                      <tr key={p.id}>
                        <td className="fin-col-project">
                          <div className="fin-project-name-cell">
                            <Link href={`/projects/${p.id}`} className="fin-project-title" title={p.project_name}>
                              {p.project_name}
                            </Link>
                            <span className="fin-client-name" title={p.client_name}>
                              {p.client_name}
                            </span>
                          </div>
                        </td>
                        <td className="fin-col-val">
                          <span className="fin-value-pill">
                            {formatPrice(p.current_project_value)}
                          </span>
                        </td>
                        <td className="fin-col-num">
                          <span className="fin-value-pill emerald">
                            {formatPrice(p.received_revenue)}
                          </span>
                        </td>
                        <td className="fin-col-num">
                          <span className="fin-value-pill amber">
                            {formatPrice(p.pending_payments)}
                          </span>
                        </td>
                        <td className="fin-col-num">
                          <span className="fin-value-pill muted">
                            {formatPrice(p.expenses)}
                          </span>
                        </td>
                        <td className="fin-col-num">
                          <span className={`fin-value-pill ${p.net_earnings >= 0 ? 'emerald' : 'red'}`}>
                            {formatPrice(p.net_earnings)}
                          </span>
                        </td>
                        <td className="fin-col-status">
                          <span className={`fin-status-badge ${getStatusBadgeClass(p.status)}`}>
                            {getStatusLabel(p.status)}
                          </span>
                        </td>
                        <td className="fin-col-action">
                          <button
                            type="button"
                            className="fin-table-btn"
                            onClick={() => setSelectedProjectDetail(p)}
                            aria-label={`View financial breakdown for ${p.project_name}`}
                          >
                            <span>Breakdown</span>
                            <ArrowRight size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <DataPagination
                currentPage={projectPage}
                totalItems={filteredProjects.length}
                pageSize={PAGE_SIZE}
                onPageChange={setProjectPage}
                itemName="projects"
              />
            </>
          ) : (
            <EmptyState
              icon={<FolderKanban size={36} className="ds-empty-icon" />}
              title="No project finances found"
              description={
                searchQuery || projectFilter !== 'all'
                  ? 'No projects match your current search or project filter.'
                  : 'Create a project and approve deliverables to see project financial metrics.'
              }
              onClearFilters={
                searchQuery || projectFilter !== 'all'
                  ? () => {
                      setSearchQuery('');
                      setProjectFilter('all');
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}

      {/* ====================================================================
          7. TAB CONTENT: 2. INCOME & PAYMENTS
          ==================================================================== */}
      {activeTab === 'payments' && (
        <div className="fin-section-card">
          <div className="fin-section-header">
            <div className="fin-section-title-wrap">
              <h2 className="fin-section-title">
                <TrendingUp size={18} className="text-emerald-400" />
                Income &amp; Payment Transactions
              </h2>
              <p className="fin-section-desc">
                Log and monitor incoming client deposits, milestones, and invoice payments.
              </p>
            </div>

            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => openPaymentModal()}
            >
              <Plus size={14} />
              <span>Record Payment</span>
            </button>
          </div>

          {filteredPayments.length > 0 ? (
            <>
              <div className="fin-table-wrapper">
                <table className="fin-table fin-payments-table">
                  <thead>
                    <tr>
                      <th className="fin-col-pay-date">Date</th>
                      <th className="fin-col-pay-desc">Description</th>
                      <th className="fin-col-pay-proj">Project</th>
                      <th className="fin-col-pay-amt">Amount</th>
                      <th className="fin-col-pay-status">Payment Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedPayments.map((pay) => {
                      const linkedProj = projects.find((p) => p.id === pay.project_id);
                      return (
                        <tr key={pay.id}>
                          <td className="fin-col-pay-date">{pay.date || getTodayLocalDate()}</td>
                          <td className="fin-col-pay-desc">
                            <div className="fin-payment-cell-wrap">
                              <button
                                type="button"
                                className="fin-payment-desc-btn"
                                onClick={() => setSelectedPaymentDetail(pay)}
                                title="Click to view full payment details"
                              >
                                <span className="fin-payment-desc-text">{pay.description}</span>
                              </button>
                              {pay.notes && pay.notes.trim() ? (
                                <span className="fin-payment-notes-preview" title={pay.notes}>
                                  {pay.notes}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="fin-col-pay-proj">
                            <div className="fin-expense-project-cell">
                              {linkedProj ? (
                                <Link
                                  href={`/projects/${linkedProj.id}`}
                                  className="fin-project-title"
                                  title={linkedProj.project_name}
                                >
                                  {linkedProj.project_name}
                                </Link>
                              ) : (
                                <span className="fin-client-name">Project</span>
                              )}
                            </div>
                          </td>
                          <td className="fin-col-pay-amt">
                            <span className="fin-value-pill emerald">
                              {formatPrice(pay.amount)}
                            </span>
                            {pay.status === 'partial' && pay.received_amount !== undefined && (
                              <span
                                className="fin-payment-partial-sub"
                                title={`Collected: ${formatPrice(pay.received_amount)} / Due: ${formatPrice(pay.amount)}`}
                              >
                                Rec: {formatPrice(pay.received_amount)}
                              </span>
                            )}
                          </td>
                          <td className="fin-col-pay-status">
                            <span className={`fin-status-badge ${pay.status}`}>
                              {pay.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <DataPagination
                currentPage={paymentPage}
                totalItems={filteredPayments.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPaymentPage}
                itemName="payment records"
              />
            </>
          ) : (
            <EmptyState
              icon={<CreditCard size={36} className="ds-empty-icon" />}
              title="No payment records found"
              description={
                searchQuery || projectFilter !== 'all' || paymentStatusFilter !== 'all'
                  ? 'No payments match your current search or status filter.'
                  : 'Track client deposits, milestone payments, and invoice settlements.'
              }
              onClearFilters={
                searchQuery || projectFilter !== 'all' || paymentStatusFilter !== 'all'
                  ? () => {
                      setSearchQuery('');
                      setProjectFilter('all');
                      setPaymentStatusFilter('all');
                    }
                  : undefined
              }
              action={
                !searchQuery && projectFilter === 'all' && paymentStatusFilter === 'all' ? (
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={() => openPaymentModal()}
                  >
                    <Plus size={14} />
                    <span>Record First Payment</span>
                  </button>
                ) : undefined
              }
            />
          )}
        </div>
      )}

      {/* ====================================================================
          8. TAB CONTENT: 3. EXPENSES
          ==================================================================== */}
      {activeTab === 'expenses' && (
        <div className="fin-section-card">
          <div className="fin-section-header">
            <div className="fin-section-title-wrap">
              <h2 className="fin-section-title">
                <Receipt size={18} className="text-emerald-400" />
                Expenses &amp; Operating Costs
              </h2>
              <p className="fin-section-desc">
                Track software, domain, hosting, and contractor expenses tied to your work.
              </p>
            </div>

            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => openExpenseModal()}
            >
              <Plus size={14} />
              <span>Add Expense</span>
            </button>
          </div>

          {filteredExpenses.length > 0 ? (
            <>
              <div className="fin-table-wrapper">
                <table className="fin-table fin-expenses-table">
                  <thead>
                    <tr>
                      <th className="fin-col-exp-date">Date</th>
                      <th className="fin-col-exp-cat">Category</th>
                      <th className="fin-col-exp-desc">Description</th>
                      <th className="fin-col-exp-proj">Project</th>
                      <th className="fin-col-exp-amt">Amount</th>
                      <th className="fin-col-exp-action">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedExpenses.map((exp) => {
                      const linkedProj = projects.find((p) => p.id === exp.project_id);
                      return (
                        <tr key={exp.id}>
                          <td className="fin-col-exp-date">{exp.date}</td>
                          <td className="fin-col-exp-cat">
                            <span className="fin-category-badge" title={exp.category}>{exp.category}</span>
                          </td>
                          <td className="fin-col-exp-desc">
                            <div className="fin-expense-cell-wrap">
                              <button
                                type="button"
                                className="fin-expense-desc-btn"
                                onClick={() => setSelectedExpenseDetail(exp)}
                                title="Click to view full expense details"
                                aria-label={`View details for ${exp.description}`}
                              >
                                <span className="fin-expense-desc-text">{exp.description}</span>
                              </button>
                              {exp.notes && exp.notes.trim() && (
                                <span className="fin-expense-notes-preview" title={exp.notes}>
                                  {exp.notes}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="fin-col-exp-proj">
                            <div className="fin-expense-project-cell">
                              {linkedProj ? (
                                <Link href={`/projects/${linkedProj.id}`} className="fin-project-title" title={linkedProj.project_name}>
                                  {linkedProj.project_name}
                                </Link>
                              ) : (
                                <span className="fin-client-name" title="General / Business Expense">General / Business</span>
                              )}
                            </div>
                          </td>
                          <td className="fin-col-exp-amt">
                            <span className="fin-value-pill">
                              {formatPrice(exp.amount)}
                            </span>
                          </td>
                          <td className="fin-col-exp-action">
                            <button
                              type="button"
                              className="fin-table-btn delete"
                              onClick={() => handleDeleteExpense(exp.id)}
                              aria-label={`Delete expense ${exp.description}`}
                            >
                              <Trash2 size={12} />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <DataPagination
                currentPage={expensePage}
                totalItems={filteredExpenses.length}
                pageSize={PAGE_SIZE}
                onPageChange={setExpensePage}
                itemName="expense records"
              />
            </>
          ) : (
            <EmptyState
              icon={<Receipt size={36} className="ds-empty-icon" />}
              title="No expense records found"
              description={
                searchQuery || projectFilter !== 'all' || expenseCategoryFilter !== 'all'
                  ? 'No expenses match your current search or category filter.'
                  : 'Log domain, hosting, software subscriptions, and project costs to calculate true net profit.'
              }
              onClearFilters={
                searchQuery || projectFilter !== 'all' || expenseCategoryFilter !== 'all'
                  ? () => {
                      setSearchQuery('');
                      setProjectFilter('all');
                      setExpenseCategoryFilter('all');
                    }
                  : undefined
              }
              action={
                !searchQuery && projectFilter === 'all' && expenseCategoryFilter === 'all' ? (
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={() => openExpenseModal()}
                  >
                    <Plus size={14} />
                    <span>Add First Expense</span>
                  </button>
                ) : undefined
              }
            />
          )}
        </div>
      )}

      {/* ====================================================================
          9. TAB CONTENT: 4. FINANCIAL AUDIT TIMELINE
          ==================================================================== */}
      {activeTab === 'activity' && (
        <div className="fin-section-card">
          <div className="fin-section-header">
            <div className="fin-section-title-wrap">
              <h2 className="fin-section-title">
                <Activity size={18} className="text-emerald-400" />
                Financial Audit Trail &amp; Events
              </h2>
              <p className="fin-section-desc">
                Permanent chronological record of verified payments, invoices, operating expenses, and approved change-request financial impacts.
              </p>
            </div>
          </div>

          {filteredActivities.length > 0 ? (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {paginatedActivities.map((act) => {
                  const isExpense = String(act.event_type).toLowerCase().includes('expense');
                  const formattedAmount = act.amount !== undefined && act.amount !== null
                    ? formatPrice(act.amount)
                    : null;

                  return (
                    <div
                      key={act.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.9rem 1.25rem',
                        backgroundColor: '#0F1726',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: '6px',
                        fontSize: '0.84rem',
                        gap: '1rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.875rem' }}>
                        <div
                          style={{
                            marginTop: '2px',
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            backgroundColor: isExpense ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <CheckCircle2
                            size={14}
                            color={isExpense ? '#F87171' : '#34D399'}
                          />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <strong
                              style={{
                                color: '#F8FAFC',
                                letterSpacing: '0.04em',
                                fontSize: '0.8125rem',
                              }}
                            >
                              {act.event_type.replace(/_/g, ' ').toUpperCase()}
                            </strong>
                            {act.description && act.description !== act.event_type && (
                              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                                &bull; {act.description}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '0.35rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#94A3B8' }}>
                            <div>
                              <span style={{ color: '#64748B' }}>Project: </span>
                              <span style={{ color: '#CBD5E1', fontWeight: 600 }}>
                                {act.projects?.project_name || 'General / Business'}
                              </span>
                            </div>

                            {formattedAmount && (
                              <div>
                                <span style={{ color: '#64748B' }}>Amount: </span>
                                <span style={{ color: isExpense ? '#F87171' : '#34D399', fontWeight: 700 }}>
                                  {isExpense ? `-${formattedAmount}` : formattedAmount}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <span style={{ fontSize: '0.75rem', color: '#64748B', flexShrink: 0 }}>
                        {new Date(act.created_at).toLocaleString('en-US', {
                          month: 'numeric',
                          day: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              <DataPagination
                currentPage={activityPage}
                totalItems={filteredActivities.length}
                pageSize={PAGE_SIZE}
                onPageChange={setActivityPage}
                itemName="activity events"
              />
            </>
          ) : (
            <EmptyState
              icon={<Activity size={36} className="ds-empty-icon" />}
              title="No financial activity found"
              description={
                searchQuery || projectFilter !== 'all'
                  ? 'No financial events match your current search or project filter.'
                  : 'Recorded payments, invoices, operating expenses, and approved change-request financial additions will appear here.'
              }
              onClearFilters={
                searchQuery || projectFilter !== 'all'
                  ? () => {
                      setSearchQuery('');
                      setProjectFilter('all');
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}

      {/* ====================================================================
          10. PROJECT FINANCE DETAIL MODAL / DRAWER (EXPLICIT SEPARATION)
          ==================================================================== */}
      <FinanceModal
        isOpen={Boolean(selectedProjectDetail)}
        onClose={() => setSelectedProjectDetail(null)}
        title={selectedProjectDetail?.project_name || 'Project Financial Breakdown'}
        subtitle={selectedProjectDetail ? `Client: ${selectedProjectDetail.client_name}` : ''}
        className="fin-breakdown-modal"
        maxWidth="760px"
        footer={
          selectedProjectDetail ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setSelectedProjectDetail(null)}
              >
                Close
              </button>
              <Link
                href={`/projects/${selectedProjectDetail.id}`}
                className="ds-btn ds-btn-primary ds-btn-sm"
              >
                <span>Go to Project</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          ) : null
        }
      >
        {selectedProjectDetail && (() => {
          const activeProject =
            computedProjectFinances.find((p) => p.id === selectedProjectDetail.id) ||
            selectedProjectDetail;
          const approvedCRs = (activeProject.change_requests || []).filter(
            (cr) => cr.status === 'approved'
          );
          const projectPayments = payments.filter((p) => p.project_id === activeProject.id);
          const projectExpenses = expenses.filter((e) => e.project_id === activeProject.id);

          return (
            <div className="fin-breakdown-container">
              {/* 1. TOP FINANCIAL GRID (2 COLUMNS) */}
              <div className="fin-breakdown-grid-2">
                {/* LEFT CARD: PROJECT PLAN & CONTRACT VALUE */}
                <div className="fin-breakdown-card">
                  <span className="fin-breakdown-card-title emerald">
                    1. Project Plan &amp; Contract Value
                  </span>
                  <div className="fin-detail-box">
                    <div className="fin-detail-row">
                      <span>Original Contract Value:</span>
                      <strong>{formatPrice(activeProject.original_value)}</strong>
                    </div>

                    <div className="fin-detail-row">
                      <span>
                        + Approved Change Requests ({approvedCRs.length}):
                      </span>
                      <strong className="emerald">
                        +{formatPrice(activeProject.approved_changes_total)}
                      </strong>
                    </div>

                    <div className="fin-detail-row total">
                      <span>= Current Project Value:</span>
                      <strong className="highlight">
                        {formatPrice(activeProject.current_project_value)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* RIGHT CARD: CASH & NET PERFORMANCE */}
                <div className="fin-breakdown-card">
                  <span className="fin-breakdown-card-title sky">
                    2. Cash &amp; Net Performance
                  </span>
                  <div className="fin-detail-box">
                    <div className="fin-detail-row">
                      <span>Received Payments:</span>
                      <strong className="emerald">
                        {formatPrice(activeProject.received_revenue)}
                      </strong>
                    </div>

                    <div className="fin-detail-row">
                      <span>Pending Payments:</span>
                      <strong className="amber">
                        {formatPrice(activeProject.pending_payments)}
                      </strong>
                    </div>

                    <div className="fin-detail-row">
                      <span>Project Expenses:</span>
                      <strong className="red">
                        -{formatPrice(activeProject.expenses)}
                      </strong>
                    </div>

                    <div className="fin-detail-row total">
                      <span>Net Earnings:</span>
                      <strong
                        className={
                          activeProject.net_earnings >= 0 ? 'emerald' : 'red'
                        }
                      >
                        {formatPrice(activeProject.net_earnings)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. APPROVED CHANGE REQUESTS (FULL WIDTH) */}
              <div className="fin-breakdown-section">
                <span className="fin-breakdown-section-title">
                  Approved Change Requests Breakdown
                </span>
                {approvedCRs.length > 0 ? (
                  <div className="fin-breakdown-list">
                    {approvedCRs.map((cr, idx) => (
                      <div key={cr.id || idx} className="fin-breakdown-item">
                        <span>
                          CR #{cr.request_number || idx + 1}: {cr.title || 'Change Request'}
                        </span>
                        <strong className="emerald">
                          +{formatPrice(Number(cr.additional_price || 0))}
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="fin-breakdown-empty">
                    <p>No approved change requests yet.</p>
                    <span>Approved project changes will appear here.</span>
                  </div>
                )}
              </div>

              {/* 3. PAYMENT HISTORY + EXPENSES (2 COLUMNS) */}
              <div className="fin-breakdown-grid-2">
                {/* LEFT: PAYMENT HISTORY */}
                <div className="fin-breakdown-card">
                  <span className="fin-breakdown-card-title slate">
                    Payment History
                  </span>
                  {projectPayments.length > 0 ? (
                    <div className="fin-breakdown-list">
                      {projectPayments.map((pay, idx) => (
                        <div key={pay.id || idx} className="fin-breakdown-item">
                          <div className="fin-breakdown-item-info">
                            <span className="fin-breakdown-item-title">
                              {pay.description || 'Payment'}
                            </span>
                            <span className="fin-breakdown-item-sub">
                              {pay.date} · {pay.status}
                            </span>
                          </div>
                          <strong
                            className={pay.status === 'received' ? 'emerald' : 'amber'}
                          >
                            {formatPrice(Number(pay.amount || 0))}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="fin-breakdown-empty">
                      <p>No payments recorded yet.</p>
                    </div>
                  )}
                </div>

                {/* RIGHT: EXPENSES */}
                <div className="fin-breakdown-card">
                  <span className="fin-breakdown-card-title slate">
                    Expenses
                  </span>
                  {projectExpenses.length > 0 ? (
                    <div className="fin-breakdown-list">
                      {projectExpenses.map((exp, idx) => (
                        <div key={exp.id || idx} className="fin-breakdown-item">
                          <div className="fin-breakdown-item-info">
                            <span className="fin-breakdown-item-title">
                              {exp.description || 'Expense'}
                            </span>
                            <span className="fin-breakdown-item-sub">
                              {exp.date} · {exp.category}
                            </span>
                          </div>
                          <strong className="red">
                            -{formatPrice(Number(exp.amount || 0))}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="fin-breakdown-empty">
                      <p>No expenses recorded yet.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </FinanceModal>

      {/* ====================================================================
          10B. EXPENSE DETAILS MODAL / DRAWER
          ==================================================================== */}
      <FinanceModal
        isOpen={Boolean(selectedExpenseDetail)}
        onClose={() => setSelectedExpenseDetail(null)}
        title="Expense Details"
        subtitle={selectedExpenseDetail ? `Recorded on ${selectedExpenseDetail.date}` : ''}
        maxWidth="560px"
        footer={
          selectedExpenseDetail ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setSelectedExpenseDetail(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-danger ds-btn-sm"
                onClick={() => {
                  const expId = selectedExpenseDetail.id;
                  setSelectedExpenseDetail(null);
                  handleDeleteExpense(expId);
                }}
                style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#F87171',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <Trash2 size={13} />
                <span>Delete Expense</span>
              </button>
            </div>
          ) : null
        }
      >
        {selectedExpenseDetail && (() => {
          const linkedProj = projects.find((p) => p.id === selectedExpenseDetail.project_id);
          return (
            <div className="fin-expense-detail-modal">
              <div className="fin-expense-detail-group full">
                <span className="fin-expense-detail-label">Description</span>
                <div className="fin-expense-detail-value desc">
                  {selectedExpenseDetail.description}
                </div>
              </div>

              <div className="fin-expense-detail-grid">
                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Category</span>
                  <div className="fin-expense-detail-value">
                    <span className="fin-category-badge">{selectedExpenseDetail.category}</span>
                  </div>
                </div>

                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Amount</span>
                  <div className="fin-expense-detail-value amount">
                    {formatPrice(selectedExpenseDetail.amount)}
                  </div>
                </div>

                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Associated Project</span>
                  <div className="fin-expense-detail-value">
                    {linkedProj ? (
                      <Link
                        href={`/projects/${linkedProj.id}`}
                        className="fin-project-title"
                        style={{ display: 'inline', color: '#38BDF8' }}
                      >
                        {linkedProj.project_name}
                      </Link>
                    ) : (
                      <span style={{ color: '#94A3B8' }}>General / Business Expense</span>
                    )}
                  </div>
                </div>

                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Date</span>
                  <div className="fin-expense-detail-value">
                    {selectedExpenseDetail.date}
                  </div>
                </div>
              </div>

              <div className="fin-expense-detail-group full">
                <span className="fin-expense-detail-label">Notes</span>
                <div className="fin-expense-detail-value notes">
                  {selectedExpenseDetail.notes && selectedExpenseDetail.notes.trim()
                    ? selectedExpenseDetail.notes
                    : 'No additional notes.'}
                </div>
              </div>
            </div>
          );
        })()}
      </FinanceModal>

      {/* ====================================================================
          10.5 PAYMENT DETAILS MODAL
          ==================================================================== */}
      <FinanceModal
        isOpen={!!selectedPaymentDetail}
        onClose={() => setSelectedPaymentDetail(null)}
        title="Payment Details"
        subtitle={selectedPaymentDetail ? `Recorded on ${selectedPaymentDetail.date || getTodayLocalDate()}` : undefined}
        maxWidth="560px"
        footer={
          selectedPaymentDetail && (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-danger ds-btn-sm"
                onClick={() => handleDeletePayment(selectedPaymentDetail.id)}
                disabled={submitting}
              >
                Delete Payment
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setSelectedPaymentDetail(null)}
              >
                Close
              </button>
            </>
          )
        }
      >
        {selectedPaymentDetail && (() => {
          const linkedProj = projects.find((p) => p.id === selectedPaymentDetail.project_id);
          return (
            <div className="fin-expense-detail-modal">
              <div className="fin-expense-detail-group full">
                <span className="fin-expense-detail-label">Description</span>
                <div className="fin-expense-detail-value desc">
                  {selectedPaymentDetail.description}
                </div>
              </div>

              <div className="fin-expense-detail-grid">
                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Payment Status</span>
                  <div className="fin-expense-detail-value">
                    <span className={`fin-status-badge ${selectedPaymentDetail.status}`}>
                      {selectedPaymentDetail.status}
                    </span>
                  </div>
                </div>

                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Total Amount</span>
                  <div className="fin-expense-detail-value amount">
                    {formatPrice(selectedPaymentDetail.amount)}
                  </div>
                </div>

                {selectedPaymentDetail.status === 'partial' && (
                  <>
                    <div className="fin-expense-detail-group">
                      <span className="fin-expense-detail-label">Received Amount</span>
                      <div className="fin-expense-detail-value" style={{ color: '#34D399', fontWeight: 600 }}>
                        {formatPrice(selectedPaymentDetail.received_amount || 0)}
                      </div>
                    </div>
                    <div className="fin-expense-detail-group">
                      <span className="fin-expense-detail-label">Pending Balance</span>
                      <div className="fin-expense-detail-value" style={{ color: '#F59E0B', fontWeight: 600 }}>
                        {formatPrice(Math.max(0, selectedPaymentDetail.amount - (selectedPaymentDetail.received_amount || 0)))}
                      </div>
                    </div>
                  </>
                )}

                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Associated Project</span>
                  <div className="fin-expense-detail-value">
                    {linkedProj ? (
                      <Link
                        href={`/projects/${linkedProj.id}`}
                        className="fin-project-title"
                        style={{ display: 'inline', color: '#38BDF8' }}
                      >
                        {linkedProj.project_name}
                      </Link>
                    ) : (
                      <span style={{ color: '#94A3B8' }}>Project</span>
                    )}
                  </div>
                </div>

                <div className="fin-expense-detail-group">
                  <span className="fin-expense-detail-label">Date</span>
                  <div className="fin-expense-detail-value">
                    {selectedPaymentDetail.date || getTodayLocalDate()}
                  </div>
                </div>
              </div>

              <div className="fin-expense-detail-group full">
                <span className="fin-expense-detail-label">Notes</span>
                <div className="fin-expense-detail-value notes">
                  {selectedPaymentDetail.notes && selectedPaymentDetail.notes.trim()
                    ? selectedPaymentDetail.notes
                    : 'No additional notes.'}
                </div>
              </div>
            </div>
          );
        })()}
      </FinanceModal>

      {/* ====================================================================
          11. RECORD PAYMENT MODAL (WITH PARTIAL PAYMENT SUPPORT)
          ==================================================================== */}
      <FinanceModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        title="Record Project Payment"
        subtitle="Log confirmed or pending milestone and invoice payments."
        maxWidth="680px"
        footer={
          <>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => setIsPaymentModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="record-payment-form"
              className="ds-btn ds-btn-primary ds-btn-sm"
              disabled={submitting}
            >
              {submitting ? 'Recording...' : 'Record Payment'}
            </button>
          </>
        }
      >
        <form id="record-payment-form" onSubmit={handleRecordPayment} className="fin-form-grid">
          {paymentModalError && (
            <div className="fin-modal-error-banner fin-form-row-full" role="alert">
              <AlertCircle size={15} />
              <span>{paymentModalError}</span>
            </div>
          )}

          {/* Row 1: Project (Full Width) */}
          <div className="fin-form-group fin-form-row-full">
            <label htmlFor="pay-proj-select" className="fin-form-label">
              Project *
            </label>
            {(!Array.isArray(projects) || projects.length === 0) ? (
              <div
                style={{
                  padding: '0.85rem 1rem',
                  backgroundColor: '#131E30',
                  borderRadius: '6px',
                  border: '1px dashed #283C50',
                  color: '#94A3B8',
                  fontSize: '0.8125rem',
                }}
              >
                No active projects found. Please create a project first before recording payments.
              </div>
            ) : (
              <ProjectSelect
                id="pay-proj-select"
                projects={projects}
                value={paymentForm.project_id}
                onChange={(projId) => setPaymentForm((prev) => ({ ...prev, project_id: projId }))}
                allowGeneral={false}
                placeholder="Select project to record payment for..."
                required
              />
            )}
          </div>

          {/* Row 2: Status & Amount (2 Columns) */}
          <div className="fin-form-row-2">
            <div className="fin-form-group">
              <label htmlFor="pay-status" className="fin-form-label">
                Payment Status *
              </label>
              <select
                id="pay-status"
                className="fin-form-select"
                value={paymentForm.status}
                onChange={(e) =>
                  setPaymentForm({
                    ...paymentForm,
                    status: e.target.value as any,
                  })
                }
              >
                <option value="received">Received (Fully Confirmed)</option>
                <option value="pending">Pending (Awaiting Payment)</option>
                <option value="partial">Partial (Partially Paid)</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>

            <div className="fin-form-group">
              <label htmlFor="pay-amount" className="fin-form-label">
                {paymentForm.status === 'partial' ? 'Total Due Amount' : 'Payment Amount'} ({currencyConfig.symbol}) *
              </label>
              <input
                id="pay-amount"
                type="number"
                step="0.01"
                min="1"
                placeholder="e.g. 25000"
                className="fin-form-input"
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                required
              />
            </div>
          </div>

          {paymentForm.status === 'partial' && (
            <div className="fin-form-group fin-form-row-full">
              <label htmlFor="pay-rec-amount" className="fin-form-label">
                Amount Collected / Received So Far ({currencyConfig.symbol}) *
              </label>
              <input
                id="pay-rec-amount"
                type="number"
                step="0.01"
                min="0"
                max={paymentForm.amount || undefined}
                placeholder="e.g. 10000"
                className="fin-form-input"
                value={paymentForm.received_amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, received_amount: e.target.value })}
                required
              />
              {paymentForm.amount && paymentForm.received_amount && (
                <span style={{ fontSize: '0.72rem', color: '#F59E0B', marginTop: '0.2rem' }}>
                  Outstanding pending balance: {formatPrice(Math.max(0, Number(paymentForm.amount) - Number(paymentForm.received_amount)))}
                </span>
              )}
            </div>
          )}

          {/* Row 3: Description & Date (2 Columns) */}
          <div className="fin-form-row-2">
            <div className="fin-form-group">
              <div className="fin-form-label-row">
                <label htmlFor="pay-desc" className="fin-form-label">
                  Description *
                </label>
                <CharCounter current={(paymentForm.description || '').length} max={100} />
              </div>
              <input
                id="pay-desc"
                type="text"
                placeholder="e.g. Initial 50% Deposit"
                className="fin-form-input"
                value={paymentForm.description}
                onChange={(e) => setPaymentForm({ ...paymentForm, description: e.target.value })}
                maxLength={100}
                required
              />
            </div>

            <div className="fin-form-group">
              <label htmlFor="pay-date" className="fin-form-label">
                Date *
              </label>
              <input
                id="pay-date"
                type="date"
                className="fin-form-input"
                value={paymentForm.date}
                onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
                required
              />
            </div>
          </div>

          {/* Row 4: Notes (Full Width) */}
          <div className="fin-form-group fin-form-row-full">
            <div className="fin-form-label-row">
              <label htmlFor="pay-notes" className="fin-form-label">
                Notes (Optional)
              </label>
              <CharCounter current={(paymentForm.notes || '').length} max={500} />
            </div>
            <textarea
              id="pay-notes"
              placeholder="Reference, transaction ID or payment method..."
              className="fin-form-textarea"
              value={paymentForm.notes}
              onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
              maxLength={500}
            />
          </div>
        </form>
      </FinanceModal>

      {/* ====================================================================
          12. ADD EXPENSE MODAL
          ==================================================================== */}
      <FinanceModal
        isOpen={isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title="Add Expense"
        subtitle="Track software, tools, domain, and operating costs."
        maxWidth="680px"
        footer={
          <>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => setIsExpenseModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-expense-form"
              className="ds-btn ds-btn-primary ds-btn-sm"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save Expense'}
            </button>
          </>
        }
      >
        <form id="add-expense-form" onSubmit={handleAddExpense} className="fin-form-grid">
          {expenseModalError && (
            <div className="fin-modal-error-banner fin-form-row-full" role="alert">
              <AlertCircle size={15} />
              <span>{expenseModalError}</span>
            </div>
          )}

          {/* 1. FULL WIDTH: Associated Project (Optional) */}
          <div className="fin-form-group fin-form-row-full">
            <label htmlFor="exp-proj" className="fin-form-label">
              Associated Project (Optional)
            </label>
            <ProjectSelect
              id="exp-proj"
              projects={projects}
              value={expenseForm.project_id}
              onChange={(projId) => setExpenseForm({ ...expenseForm, project_id: projId })}
              allowGeneral={true}
              generalLabel="General / Business Expense"
            />
          </div>

          {/* 2. TWO COLUMN: Category * | Amount ($) * */}
          <div className="fin-form-row-2">
            <div className="fin-form-group">
              <label htmlFor="exp-cat" className="fin-form-label">
                Category *
              </label>
              <select
                id="exp-cat"
                className="fin-form-select"
                value={expenseForm.category}
                onChange={(e) => {
                  const newCat = e.target.value;
                  setExpenseForm({
                    ...expenseForm,
                    category: newCat,
                    customCategory: newCat === 'Other' ? expenseForm.customCategory : '',
                  });
                }}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="fin-form-group">
              <label htmlFor="exp-amount" className="fin-form-label">
                Amount ({currencyConfig.symbol}) *
              </label>
              <input
                id="exp-amount"
                type="number"
                step="0.01"
                min="1"
                placeholder="e.g. 1500"
                className="fin-form-input"
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                required
              />
            </div>
          </div>

          {/* 3. FULL WIDTH (CONDITIONAL): Custom Category when "Other" is selected */}
          {expenseForm.category === 'Other' && (
            <div className="fin-form-group fin-form-row-full">
              <div className="fin-form-label-row">
                <label htmlFor="exp-custom-cat" className="fin-form-label">
                  Custom Category *
                </label>
                <CharCounter current={(expenseForm.customCategory || '').length} max={50} />
              </div>
              <input
                id="exp-custom-cat"
                type="text"
                placeholder="e.g. Travel, Insurance, Bank fees"
                className="fin-form-input"
                value={expenseForm.customCategory}
                onChange={(e) => setExpenseForm({ ...expenseForm, customCategory: e.target.value })}
                maxLength={50}
                required
              />
            </div>
          )}

          {/* 4. TWO COLUMN: Description * | Date * */}
          <div className="fin-form-row-2">
            <div className="fin-form-group">
              <div className="fin-form-label-row">
                <label htmlFor="exp-desc" className="fin-form-label">
                  Description *
                </label>
                <CharCounter current={(expenseForm.description || '').length} max={100} />
              </div>
              <input
                id="exp-desc"
                type="text"
                placeholder="e.g. Figma Pro Monthly, Domain registration"
                className="fin-form-input"
                value={expenseForm.description}
                onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                maxLength={100}
                required
              />
            </div>

            <div className="fin-form-group">
              <label htmlFor="exp-date" className="fin-form-label">
                Date *
              </label>
              <input
                id="exp-date"
                type="date"
                className="fin-form-input"
                value={expenseForm.date}
                onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                required
              />
            </div>
          </div>

          {/* 5. FULL WIDTH: Notes (Optional) */}
          <div className="fin-form-group fin-form-row-full">
            <div className="fin-form-label-row">
              <label htmlFor="exp-notes" className="fin-form-label">
                Notes (Optional)
              </label>
              <CharCounter current={(expenseForm.notes || '').length} max={500} />
            </div>
            <textarea
              id="exp-notes"
              placeholder="Vendor, receipt or notes..."
              className="fin-form-textarea"
              value={expenseForm.notes}
              onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
              maxLength={500}
            />
          </div>
        </form>
      </FinanceModal>
    </div>
  );
}
