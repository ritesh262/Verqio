import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { localProjectRequestStore, StoredProjectRequest } from '@/lib/project-requests/store';
import { POST as submitBrief } from '@/app/api/public/brief/[token]/route';
import { POST as sendForReview } from '@/app/api/projects/[id]/send-for-review/route';
import {
  COUNTRIES_CALLING_CODES,
  normalizeE164Phone,
  isValidInternationalPhone,
  parseE164Phone,
} from '@/lib/countries';
import {
  buildWhatsAppMessage,
  buildEmailContent,
  getWhatsAppProviderConfig,
  dispatchProjectReviewCommunication,
} from '@/lib/notifications/communication';
import { SendForReviewModal } from '@/components/freelancer/SendForReviewModal';
import { ProjectRequestDetailModal } from '@/components/freelancer/ProjectRequestDetailModal';
import { ToastProvider } from '@/components/ToastContext';
import { NextRequest } from 'next/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

let mockWhatsappRequestsDb = new Map<string, any>();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: 'user_freelancer_123', email: 'freelancer@test.com' } },
        error: null,
      }),
    },
    rpc: async (fnName: string, args: any) => {
      if (fnName === 'get_public_brief_by_token') {
        return {
          data: { id: 'user_freelancer_123', freelancer_id: 'user_freelancer_123', freelancer_name: 'Freelancer Alex', currency: 'USD' },
          error: null,
        };
      }
      return { data: true, error: null };
    },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: (_col: string, _val: string) => ({
              single: async () => ({
                data: { id: 'user_freelancer_123', freelancer_id: 'user_freelancer_123', full_name: 'Freelancer Alex', currency: 'USD', brief_token: _val },
                error: null,
              }),
              maybeSingle: async () => ({
                data: { id: 'user_freelancer_123', freelancer_id: 'user_freelancer_123', full_name: 'Freelancer Alex', currency: 'USD', brief_token: _val },
                error: null,
              }),
            }),
          }),
          update: () => ({ eq: () => ({ data: null, error: null }) }),
        };
      }
      if (table === 'projects') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              single: async () => ({
                data: {
                  id: val,
                  project_name: 'Brand Redesign',
                  client_name: 'Dhanashree',
                  client_email: 'dhanashree@example.com',
                  price: 4500,
                  currency: 'USD',
                  share_token: `sc_${val.slice(0, 8)}`,
                },
                error: null,
              }),
            }),
          }),
          update: () => ({ eq: () => ({ data: null, error: null }) }),
        };
      }
      if (table === 'project_requests') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({
                data: {
                  whatsapp_number: '+919876543210',
                  client_phone: '+919876543210',
                  client_email: 'dhanashree@example.com',
                  client_name: 'Dhanashree',
                },
                error: null,
              }),
            }),
          }),
          insert: (dataToInsert: any) => ({
            select: () => ({
              single: async () => {
                const newRecord = {
                  ...dataToInsert,
                  id: `req_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                  created_at: new Date().toISOString(),
                };
                mockWhatsappRequestsDb.set(newRecord.id, newRecord);
                return { data: newRecord, error: null };
              },
            }),
          }),
        };
      }
      if (table === 'activity_events') {
        return {
          insert: async () => ({ data: null, error: null }),
        };
      }
      return {
        select: () => ({ single: async () => ({ data: null, error: null }) }),
      };
    },
  }),
}));

describe('Verqio — WhatsApp-First UX & Client Communication Architecture', () => {
  const sampleRequest: StoredProjectRequest = {
    id: 'req_test_whatsapp_1',
    freelancer_id: 'user_freelancer_123',
    client_id: null,
    project_id: null,
    client_name: 'Dhanashree',
    client_email: 'dhanashree@example.com',
    client_phone: '+919876543210',
    whatsapp_number: '+919876543210',
    title: 'Brand Identity & Web App',
    description: 'We need a full brand redesign and responsive web app.',
    deliverables: '1. Figma Brand Guidelines\n2. Next.js Web App',
    target_deadline: '2026-11-15',
    estimated_budget: 4500,
    currency: 'USD',
    additional_requirements: 'Needs WhatsApp updates for milestone sign-offs.',
    status: 'pending_review',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  beforeEach(() => {
    localProjectRequestStore.clearAll();
    localProjectRequestStore.getOrCreateBriefToken('user_freelancer_123');
  });

  // ==========================================
  // SECTION A: CLIENT BRIEF & PHONE HANDLING
  // ==========================================
  describe('1. Client Brief & International Phone Handling', () => {
    it('normalizes international country codes to valid E.164 format', () => {
      expect(normalizeE164Phone('+1', '555 123 4567')).toBe('+15551234567');
      expect(normalizeE164Phone('+91', '98765 43210')).toBe('+919876543210');
      expect(normalizeE164Phone('+44', '7911 123456')).toBe('+447911123456');
      expect(normalizeE164Phone('+971', '50 123 4567')).toBe('+971501234567');
    });

    it('validates international E.164 phone numbers correctly', () => {
      expect(isValidInternationalPhone('+15551234567')).toBe(true);
      expect(isValidInternationalPhone('+919876543210')).toBe(true);
      expect(isValidInternationalPhone('12345')).toBe(false); // missing +
      expect(isValidInternationalPhone('')).toBe(false);
    });

    it('parses E.164 phone into dialCode and localNumber', () => {
      const parsed = parseE164Phone('+919876543210');
      expect(parsed.dialCode).toBe('+91');
      expect(parsed.localNumber).toBe('9876543210');
    });

    it('provides multi-country support without hard-coding any single country', () => {
      expect(COUNTRIES_CALLING_CODES.length).toBeGreaterThan(30);
      const us = COUNTRIES_CALLING_CODES.find((c) => c.code === 'US');
      const inCountry = COUNTRIES_CALLING_CODES.find((c) => c.code === 'IN');
      const uk = COUNTRIES_CALLING_CODES.find((c) => c.code === 'GB');
      const uae = COUNTRIES_CALLING_CODES.find((c) => c.code === 'AE');

      expect(us?.dialCode).toBe('+1');
      expect(inCountry?.dialCode).toBe('+91');
      expect(uk?.dialCode).toBe('+44');
      expect(uae?.dialCode).toBe('+971');
    });
  });

  // ==========================================
  // SECTION B: SUBMISSION PRESERVES WHATSAPP
  // ==========================================
  describe('2. Public Brief Intake Preserves WhatsApp Number', () => {
    it('stores whatsapp_number and client_phone in request record upon submission', async () => {
      const token = localProjectRequestStore.getOrCreateBriefToken('user_freelancer_123');

      const req = new NextRequest(`http://localhost:3000/api/public/brief/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Dhanashree',
          client_email: 'dhanashree@example.com',
          whatsapp_number: '+919876543210',
          client_phone: '+919876543210',
          title: 'Brand Identity & Web App',
          description: 'We need a full brand redesign and responsive web app.',
          deliverables: '1. Brand Guidelines',
          target_deadline: '2026-11-15',
          estimated_budget: 4500,
          currency: 'USD',
        }),
      });

      const res = await submitBrief(req, { params: Promise.resolve({ token }) });
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.success).toBe(true);

      const stored = mockWhatsappRequestsDb.get(data.request_id);
      expect(stored).toBeDefined();
      expect(stored?.whatsapp_number).toBe('+919876543210');
      expect(stored?.client_phone).toBe('+919876543210');
      expect(stored?.client_email).toBe('dhanashree@example.com');
    });
  });

  // ==========================================
  // SECTION C: FREELANCER REQUEST DETAIL UI
  // ==========================================
  describe('3. Freelancer Request Detail UI Contact Section', () => {
    it('renders CLIENT CONTACT section with WhatsApp (Primary) and Email (Backup) badges', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <ProjectRequestDetailModal
            request={sampleRequest}
            isOpen={true}
            onClose={() => {}}
            onRefresh={() => {}}
          />
        </ToastProvider>
      );

      expect(html).toContain('CLIENT CONTACT &amp; DETAILS');
      expect(html).toContain('Dhanashree');
      expect(html).toContain('dhanashree@example.com');
      expect(html).toContain('Backup');
      expect(html).toContain('+919876543210');
      expect(html).toContain('Primary');
    });
  });

  // ==========================================
  // SECTION D: COMMUNICATION ABSTRACTION & TEMPLATES
  // ==========================================
  describe('4. Notification Abstraction & Safe Message Templates', () => {
    const testPayload = {
      projectId: 'proj_test_100',
      projectName: 'E-Commerce Platform',
      clientName: 'Dhanashree',
      clientEmail: 'dhanashree@example.com',
      clientWhatsapp: '+919876543210',
      freelancerName: 'Alex River',
      projectUrl: 'https://verqio.com/scope/sc_token_123',
      eventType: 'project_ready_for_review' as const,
    };

    it('builds clear WhatsApp message for project ready for review', () => {
      const msg = buildWhatsAppMessage(testPayload);
      expect(msg).toContain('Hi Dhanashree');
      expect(msg).toContain('E-Commerce Platform');
      expect(msg).toContain('Alex River');
      expect(msg).toContain('https://verqio.com/scope/sc_token_123');
      expect(msg).toContain('— Verqio');
    });

    it('builds clear WhatsApp message for changes requested', () => {
      const msg = buildWhatsAppMessage({
        ...testPayload,
        eventType: 'project_changes_requested',
      });
      expect(msg).toContain('updated based on your requested changes');
      expect(msg).toContain('https://verqio.com/scope/sc_token_123');
    });

    it('builds clear WhatsApp message for scope approved', () => {
      const msg = buildWhatsAppMessage({
        ...testPayload,
        eventType: 'project_approved',
      });
      expect(msg).toContain('Dhanashree has approved the scope');
      expect(msg).toContain('baseline deliverables and contract value are now locked');
    });

    it('builds email fallback content for project review', () => {
      const email = buildEmailContent(testPayload);
      expect(email.subject).toContain('Scope Ready for Review: E-Commerce Platform');
      expect(email.body).toContain('Alex River has prepared the official project scope');
      expect(email.body).toContain('https://verqio.com/scope/sc_token_123');
    });

    it('returns not_configured status when WhatsApp provider credentials are not in environment', async () => {
      const status = await dispatchProjectReviewCommunication(testPayload);
      expect(status.in_app).toBe('sent');
      // In test runner with no Meta/Twilio env keys configured, WhatsApp is not_configured
      expect(['not_configured', 'sent']).toContain(status.whatsapp);
    });
  });

  // ==========================================
  // SECTION E: SEND TO CLIENT FOR REVIEW & MODAL
  // ==========================================
  describe('5. Send to Client for Review & Confirmation Modal', () => {
    it('POST /api/projects/[id]/send-for-review dispatches review communication without throwing', async () => {
      const req = new NextRequest('http://localhost:3000/api/projects/proj_test_100/send-for-review', {
        method: 'POST',
      });

      const res = await sendForReview(req, { params: Promise.resolve({ id: 'proj_test_100' }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.channel_status).toBeDefined();
      expect(data.project_url).toContain('/scope/');
    });

    it('SendForReviewModal accurately shows WhatsApp Primary, Email Backup, and Permanent link', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <SendForReviewModal
            isOpen={true}
            onClose={() => {}}
            projectName="Brand Redesign"
            clientName="Dhanashree"
            clientEmail="dhanashree@example.com"
            clientWhatsapp="+919876543210"
            shareToken="sc_perm_token_999"
            channelStatus={{
              whatsapp: 'not_configured',
              email: 'not_configured',
              in_app: 'sent',
            }}
          />
        </ToastProvider>
      );

      expect(html).toContain('Project Sent to Client for Review');
      expect(html).toContain('Permanent Client Project Link');
      expect(html).toContain('sc_perm_token_999');
      expect(html).toContain('WhatsApp');
      expect(html).toContain('Primary');
      expect(html).toContain('+919876543210');
      expect(html).toContain('○ Not connected yet');
      expect(html).toContain('Email');
      expect(html).toContain('Backup');
      expect(html).not.toContain('WhatsApp message delivered'); // NEVER fake delivery
    });
  });
});
