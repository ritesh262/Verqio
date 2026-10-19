import fs from 'fs';
import path from 'path';

export interface StoredExpense {
  id: string;
  owner_id: string;
  project_id: string | null;
  description: string;
  category: string;
  amount: number;
  date: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface StoredPayment {
  id: string;
  owner_id: string;
  project_id: string;
  amount: number;
  received_amount: number;
  date: string;
  description: string;
  status: 'received' | 'pending' | 'partial' | 'overdue';
  notes: string;
  created_at: string;
  updated_at: string;
}

interface FinanceStorageData {
  expenses: StoredExpense[];
  payments: StoredPayment[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'finance_storage.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(
      STORE_PATH,
      JSON.stringify({ expenses: [], payments: [] }, null, 2),
      'utf8'
    );
  }
}

function readStore(): FinanceStorageData {
  try {
    ensureDataDir();
    const content = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(content);
    return {
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    };
  } catch (err) {
    console.error('Error reading local finance storage:', err);
    return { expenses: [], payments: [] };
  }
}

function writeStore(data: FinanceStorageData) {
  try {
    ensureDataDir();
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing local finance storage:', err);
  }
}

export const localFinanceStore = {
  // Expenses
  getExpenses(ownerId: string, projectId?: string | null, category?: string | null): StoredExpense[] {
    const store = readStore();
    return store.expenses
      .filter((e) => {
        if (e.owner_id !== ownerId) return false;
        if (projectId && e.project_id !== projectId) return false;
        if (category && e.category.toLowerCase() !== category.toLowerCase()) return false;
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  },

  addExpense(expense: Omit<StoredExpense, 'created_at' | 'updated_at'>): StoredExpense {
    const store = readStore();
    const now = new Date().toISOString();
    const newExpense: StoredExpense = {
      ...expense,
      created_at: now,
      updated_at: now,
    };
    store.expenses.unshift(newExpense);
    writeStore(store);
    return newExpense;
  },

  deleteExpense(id: string, ownerId: string): boolean {
    const store = readStore();
    const initLen = store.expenses.length;
    store.expenses = store.expenses.filter((e) => !(e.id === id && e.owner_id === ownerId));
    if (store.expenses.length !== initLen) {
      writeStore(store);
      return true;
    }
    return false;
  },

  // Payments
  getPayments(ownerId: string, projectId?: string | null, status?: string | null): StoredPayment[] {
    const store = readStore();
    return store.payments
      .filter((p) => {
        if (p.owner_id !== ownerId) return false;
        if (projectId && p.project_id !== projectId) return false;
        if (status && p.status !== status) return false;
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  },

  addPayment(payment: Omit<StoredPayment, 'created_at' | 'updated_at'>): StoredPayment {
    const store = readStore();
    const now = new Date().toISOString();
    const newPayment: StoredPayment = {
      ...payment,
      created_at: now,
      updated_at: now,
    };
    store.payments.unshift(newPayment);
    writeStore(store);
    return newPayment;
  },

  updatePayment(
    id: string,
    ownerId: string,
    updates: Partial<Omit<StoredPayment, 'id' | 'owner_id' | 'created_at'>>
  ): StoredPayment | null {
    const store = readStore();
    const idx = store.payments.findIndex((p) => p.id === id && p.owner_id === ownerId);
    if (idx === -1) return null;

    store.payments[idx] = {
      ...store.payments[idx],
      ...updates,
      updated_at: new Date().toISOString(),
    };
    writeStore(store);
    return store.payments[idx];
  },

  deletePayment(id: string, ownerId: string): boolean {
    const store = readStore();
    const initLen = store.payments.length;
    store.payments = store.payments.filter((p) => !(p.id === id && p.owner_id === ownerId));
    if (store.payments.length !== initLen) {
      writeStore(store);
      return true;
    }
    return false;
  },

  clearForUser(ownerId: string) {
    const store = readStore();
    store.expenses = store.expenses.filter((e) => e.owner_id !== ownerId);
    store.payments = store.payments.filter((p) => p.owner_id !== ownerId);
    writeStore(store);
  },
};
