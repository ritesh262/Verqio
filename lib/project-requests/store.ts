// ==============================================================================
// TEST-ONLY MOCK / FIXTURE STORE
// WARNING: NEVER IMPORT OR USE THIS STORE FOR PRODUCTION PERSISTENCE!
// Supabase / PostgreSQL public.project_requests is the authoritative single source of truth.
// This in-memory fixture exists exclusively for offline unit tests.
// ==============================================================================

import fs from 'fs';
import path from 'path';

export interface StoredProjectRequest {
  id: string;
  freelancer_id: string;
  client_id?: string | null;
  project_id?: string | null;
  client_name: string;
  client_email: string;
  client_phone?: string | null;
  whatsapp_number?: string | null;
  title: string;
  description: string;
  deliverables?: string;
  target_deadline?: string | null;
  estimated_budget?: number | null;
  currency: string;
  additional_requirements?: string;
  status: 'pending_review' | 'clarification_requested' | 'accepted' | 'declined' | 'converted';
  clarification_message?: string | null;
  client_response?: string | null;
  decline_reason?: string | null;
  created_at: string;
  updated_at: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __inScopeProjectRequestsStorage: Map<string, StoredProjectRequest> | undefined;
  // eslint-disable-next-line no-var
  var __inScopeFreelancerBriefTokens: Map<string, string> | undefined;
  // eslint-disable-next-line no-var
  var __inScopeSubmittedBriefTokens: Map<
    string,
    { requestId: string; clientName: string; submittedAt: string; freelancerId: string }
  > | undefined;
  // eslint-disable-next-line no-var
  var __inScopeStoreLoadedFromDisk: boolean | undefined;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'project_requests.json');

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // Non-blocking
  }
}

function saveToDisk() {
  try {
    ensureDataDir();
    const data = {
      requests: Array.from(getStore().values()),
      briefTokens: Object.fromEntries(getBriefTokenStore().entries()),
      submittedTokens: Object.fromEntries(getSubmittedTokensStore().entries()),
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Non-blocking
  }
}

function loadFromDiskOnce() {
  if (global.__inScopeStoreLoadedFromDisk) return;
  global.__inScopeStoreLoadedFromDisk = true;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const content = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed.requests)) {
        const store = getStore();
        for (const req of parsed.requests) {
          if (!store.has(req.id)) {
            store.set(req.id, req);
          }
        }
      }
      if (parsed.briefTokens && typeof parsed.briefTokens === 'object') {
        const tokenStore = getBriefTokenStore();
        for (const [k, v] of Object.entries(parsed.briefTokens)) {
          if (!tokenStore.has(k)) {
            tokenStore.set(k, v as string);
          }
        }
      }
      if (parsed.submittedTokens && typeof parsed.submittedTokens === 'object') {
        const submittedStore = getSubmittedTokensStore();
        for (const [k, v] of Object.entries(parsed.submittedTokens)) {
          if (!submittedStore.has(k)) {
            submittedStore.set(k, v as any);
          }
        }
      }
    }
  } catch {
    // Non-blocking
  }
}

function getStore(): Map<string, StoredProjectRequest> {
  if (!global.__inScopeProjectRequestsStorage) {
    global.__inScopeProjectRequestsStorage = new Map<string, StoredProjectRequest>();
  }
  loadFromDiskOnce();
  return global.__inScopeProjectRequestsStorage;
}

function getBriefTokenStore(): Map<string, string> {
  if (!global.__inScopeFreelancerBriefTokens) {
    global.__inScopeFreelancerBriefTokens = new Map<string, string>();
  }
  loadFromDiskOnce();
  return global.__inScopeFreelancerBriefTokens;
}

function getSubmittedTokensStore(): Map<
  string,
  { requestId: string; clientName: string; submittedAt: string; freelancerId: string }
> {
  if (!global.__inScopeSubmittedBriefTokens) {
    global.__inScopeSubmittedBriefTokens = new Map();
  }
  loadFromDiskOnce();
  return global.__inScopeSubmittedBriefTokens;
}

export const localProjectRequestStore = {
  getOrCreateBriefToken(freelancerId: string): string {
    const tokenStore = getBriefTokenStore();
    if (tokenStore.has(freelancerId)) {
      return tokenStore.get(freelancerId)!;
    }
    // Generate stable, opaque, unpredictable token
    const token = `req_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`;
    tokenStore.set(freelancerId, token);
    saveToDisk();
    return token;
  },

  setBriefToken(freelancerId: string, token: string) {
    const tokenStore = getBriefTokenStore();
    tokenStore.set(freelancerId, token);
    saveToDisk();
  },

  getFreelancerByBriefToken(token: string): string | null {
    // 1. Check if token was already submitted
    const submittedStore = getSubmittedTokensStore();
    if (submittedStore.has(token)) {
      return submittedStore.get(token)!.freelancerId;
    }

    const tokenStore = getBriefTokenStore();
    for (const [freelancerId, t] of tokenStore.entries()) {
      if (t === token) return freelancerId;
    }
    return null;
  },

  markBriefTokenSubmitted(
    token: string,
    data: { requestId: string; clientName: string; submittedAt?: string; freelancerId: string }
  ) {
    const submittedStore = getSubmittedTokensStore();
    const now = data.submittedAt || new Date().toISOString();
    submittedStore.set(token, {
      requestId: data.requestId,
      clientName: data.clientName,
      submittedAt: now,
      freelancerId: data.freelancerId,
    });

    // Rotate active brief token for the freelancer so subsequent clients receive a new active session
    const tokenStore = getBriefTokenStore();
    const newToken = `req_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`;
    tokenStore.set(data.freelancerId, newToken);
    saveToDisk();
  },

  isBriefTokenSubmitted(token: string): {
    isSubmitted: boolean;
    submission?: { requestId: string; clientName: string; submittedAt: string; freelancerId: string };
  } {
    const submittedStore = getSubmittedTokensStore();
    if (submittedStore.has(token)) {
      return {
        isSubmitted: true,
        submission: submittedStore.get(token),
      };
    }
    return { isSubmitted: false };
  },

  getSubmissionByToken(
    token: string
  ): { requestId: string; clientName: string; submittedAt: string; freelancerId: string } | null {
    const submittedStore = getSubmittedTokensStore();
    return submittedStore.get(token) || null;
  },

  create(data: Omit<StoredProjectRequest, 'id' | 'created_at' | 'updated_at'>): StoredProjectRequest {
    const store = getStore();
    const now = new Date().toISOString();
    const id = `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const record: StoredProjectRequest = {
      ...data,
      id,
      deliverables: data.deliverables || '',
      additional_requirements: data.additional_requirements || '',
      created_at: now,
      updated_at: now,
    };

    store.set(id, record);
    saveToDisk();
    return record;
  },

  getById(id: string): StoredProjectRequest | null {
    const store = getStore();
    return store.get(id) || null;
  },

  get(id: string): StoredProjectRequest | null {
    return this.getById(id);
  },

  list(): StoredProjectRequest[] {
    const store = getStore();
    return Array.from(store.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  getByFreelancer(freelancerId: string, status?: string): StoredProjectRequest[] {
    const store = getStore();
    const results: StoredProjectRequest[] = [];
    for (const req of store.values()) {
      if (req.freelancer_id === freelancerId || !req.freelancer_id) {
        if (!status || status === 'all') {
          results.push(req);
        } else if (status === 'accepted') {
          if (req.status === 'accepted' || req.status === 'converted') {
            results.push(req);
          }
        } else if (req.status === status) {
          results.push(req);
        }
      }
    }
    return results.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  },

  getByClient(clientIdOrEmail: string, status?: string): StoredProjectRequest[] {
    const store = getStore();
    const results: StoredProjectRequest[] = [];
    for (const req of store.values()) {
      if (req.client_id === clientIdOrEmail || req.client_email === clientIdOrEmail) {
        if (!status || status === 'all') {
          results.push(req);
        } else if (status === 'accepted') {
          if (req.status === 'accepted' || req.status === 'converted') {
            results.push(req);
          }
        } else if (req.status === status) {
          results.push(req);
        }
      }
    }
    return results.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  },

  update(id: string, updates: Partial<StoredProjectRequest>): StoredProjectRequest | null {
    const store = getStore();
    const existing = store.get(id);
    if (!existing) return null;

    const updated: StoredProjectRequest = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    store.set(id, updated);
    saveToDisk();
    return updated;
  },

  delete(id: string): boolean {
    const store = getStore();
    const res = store.delete(id);
    if (res) saveToDisk();
    return res;
  },

  clearForFreelancer(freelancerId: string) {
    const store = getStore();
    for (const [id, req] of store.entries()) {
      if (req.freelancer_id === freelancerId) {
        store.delete(id);
      }
    }
    saveToDisk();
  },

  clearAll() {
    const store = getStore();
    store.clear();
    const tokenStore = getBriefTokenStore();
    tokenStore.clear();
    const submittedStore = getSubmittedTokensStore();
    submittedStore.clear();
    saveToDisk();
  },
};


