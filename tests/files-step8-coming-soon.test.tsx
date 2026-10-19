import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

// Components under test
import { Sidebar } from '@/components/shell/Sidebar';
import { MobileDrawer } from '@/components/shell/MobileDrawer';
import FilesPage from '@/app/(dashboard)/files/page';
import { ProjectFilesSummary } from '@/components/freelancer/ProjectFilesSummary';
import { AttachmentButton } from '@/components/attachments/AttachmentButton';
import { FilesComingSoonModal } from '@/components/attachments/FilesComingSoonModal';
import { WorkspaceTabs } from '@/components/client-workspace/WorkspaceTabs';
import { ScopeTabContent } from '@/components/client-workspace/ScopeTabContent';
import { ChangeRequestsTabContent } from '@/components/client-workspace/ChangeRequestsTabContent';
import { CreateChangeRequestModal } from '@/components/CreateChangeRequestModal';

// Storage Constants
import { FILES_FEATURE_AVAILABLE } from '@/lib/storage/constants';

// Mock contexts and router
vi.mock('@/components/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('@/components/NotificationContext', () => ({
  useNotifications: () => ({ unreadCount: 0 }),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/files',
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe('InScope Files — STEP 8: Convert Files to "Coming Soon" Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================
  // 1. FEATURE FLAG & SIDEBAR
  // ==========================================
  describe('1. Feature Flag & Navigation', () => {
    it('1. FILES_FEATURE_AVAILABLE constant is false', () => {
      expect(FILES_FEATURE_AVAILABLE).toBe(false);
    });

    it('2. Freelancer sidebar displays Files with "Coming soon" badge', () => {
      const html = renderToStaticMarkup(
        <Sidebar
          user={{ id: 'usr-1', email: 'alex@example.com', name: 'Alex Freelancer', hasFilesAddon: false }}
        />
      );

      expect(html).toContain('Files');
      expect(html).toContain('Coming soon');
      expect(html).toContain('href="/files"');
    });

    it('3. Mobile navigation drawer displays Files with "Coming soon" badge', () => {
      const html = renderToStaticMarkup(
        <MobileDrawer
          isOpen={true}
          onClose={() => { }}
          user={{ id: 'usr-1', email: 'alex@example.com', name: 'Alex Freelancer', hasFilesAddon: false }}
        />
      );

      expect(html).toContain('Files');
      expect(html).toContain('Coming soon');
    });

    it('4. Client workspace tabs do NOT display Files navigation', () => {
      const html = renderToStaticMarkup(
        <WorkspaceTabs
          activeTab="scope"
          onTabChange={() => { }}
          changesCount={1}
          activityCount={0}
        />
      );

      expect(html).toContain('Scope');
      expect(html).toContain('Change Requests');
      expect(html).toContain('Activity');
      expect(html).not.toContain('Files');
    });
  });

  // ==========================================
  // 2. FREELANCER FILES HUB PAGE
  // ==========================================
  describe('2. Freelancer Files Page in Coming Soon Mode', () => {
    it('5. Files page displays clean Coming Soon state', () => {
      const html = renderToStaticMarkup(<FilesPage />);

      expect(html).toContain('Verqio Files');
      expect(html).toContain('Coming soon');
      expect(html).toContain('Keep project briefs, designs, references and documents together with your work.');
      expect(html).toContain('5 GB secure project storage');
      expect(html).toContain('preparing this feature');
    });

    it('6. Files page does NOT display ₹149 pricing', () => {
      const html = renderToStaticMarkup(<FilesPage />);

      expect(html).not.toContain('₹149');
      expect(html).not.toContain('149/month');
      expect(html).not.toContain('Enable InScope Files — ₹149');
    });

    it('7. Files page does NOT display Stripe checkout CTA or purchase button', () => {
      const html = renderToStaticMarkup(<FilesPage />);

      expect(html).not.toContain('Enable InScope Files');
      expect(html).not.toContain('Checkout');
      expect(html).not.toContain('Upgrade');
      expect(html).not.toContain('Subscribe');
    });

    it('8. Files page does NOT display active upload button or file dropzone', () => {
      const html = renderToStaticMarkup(<FilesPage />);

      expect(html).not.toContain('Add files');
      expect(html).not.toContain('Upload files');
      expect(html).not.toContain('Drop files here');
    });
  });

  // ==========================================
  // 3. PROJECT OVERVIEW & SUMMARY
  // ==========================================
  describe('3. Project Overview Attachments Card', () => {
    it('9. ProjectFilesSummary renders compact "InScope Files — Coming soon" card', () => {
      const html = renderToStaticMarkup(
        <ProjectFilesSummary projectId="proj-test-123" />
      );

      expect(html).toContain('Attachments');
      expect(html).toContain('Verqio Files — Coming soon');
      expect(html).toContain('Keep briefs, designs and documents with the project.');
      // Does not render active file upload or checkout CTA
      expect(html).not.toContain('+ Add file');
      expect(html).not.toContain('Unlock Files');
      expect(html).not.toContain('₹149');
    });
  });

  // ==========================================
  // 4. ATTACHMENT BUTTONS & MODALS
  // ==========================================
  describe('4. Attachment Controls & Modal Behavior', () => {
    it('10. AttachmentButton renders "Coming soon" pill in compact variant', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-1"
          entityType="scope"
          label="Attach files"
          variant="compact"
        />
      );

      expect(html).toContain('Attach files');
      expect(html).toContain('Coming soon');
      expect(html).not.toContain('Locked');
    });

    it('11. AttachmentButton renders "Coming soon" in link variant', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-1"
          entityType="change_request"
          label="Attach files"
          variant="link"
        />
      );

      expect(html).toContain('Attach files');
      expect(html).toContain('Coming soon');
    });

    it('12. CreateChangeRequestModal renders Coming Soon attachment control', () => {
      const html = renderToStaticMarkup(
        <CreateChangeRequestModal
          isOpen={true}
          onClose={() => { }}
          projectId="proj-1"
          currency="USD"
          onSuccess={() => { }}
        />
      );

      expect(html).toContain('Attachments');
      expect(html).toContain('Attach files');
      expect(html).toContain('Coming soon');
      // Zero pricing or purchase CTA
      expect(html).not.toContain('₹149');
      expect(html).not.toContain('Enable InScope Files');
    });

    it('13. FilesComingSoonModal renders clean title, badge, copy, and Got it button without pricing', () => {
      const html = renderToStaticMarkup(
        <FilesComingSoonModal
          isOpen={true}
          onClose={() => { }}
        />
      );

      expect(html).toContain('Verqio Files');
      expect(html).toContain('Coming soon');
      expect(html).toContain('Keep project briefs, designs, references and documents together with your projects.');
      expect(html).toContain('preparing secure project file storage for Verqio');
      expect(html).toContain('Got it');

      // Crucial: Zero pricing or payment leaks
      expect(html).not.toContain('₹149');
      expect(html).not.toContain('Stripe');
      expect(html).not.toContain('subscription');
      expect(html).not.toContain('payment');
      expect(html).not.toContain('upgrade');
      expect(html).not.toContain('storage costs');
    });
  });

  // ==========================================
  // 5. CLIENT WORKSPACE EXPERIENCE
  // ==========================================
  describe('5. Client Workspace Coming Soon Experience', () => {
    it('14. Client Scope view contains zero pricing or checkout prompts', () => {
      const scopeData = {
        project_name: 'Brand Identity Design',
        client_name: 'Acme Corp',
        freelancer_name: 'Alex Freelancer',
        currency: 'INR',
        price: 50000,
        total_value: 50000,
        status: 'in_progress',
        scope_status: 'approved',
        revision_rounds: 2,
        additional_rate: 1500,
        deliverables: ['Logo Design', 'Brand Guide'],
        included: ['Vector files'],
        excluded: ['Print production'],
      };

      const html = renderToStaticMarkup(
        <ScopeTabContent
          scope={scopeData}
          sym="₹"
          isApproved={true}
          isDeclined={false}
          isCompleted={false}
          onOpenApprove={() => { }}
          onOpenDecline={() => { }}
          feedbackText=""
          setFeedbackText={() => { }}
          onSubmitFeedback={() => { }}
          submittingFeedback={false}
        />
      );

      expect(html).not.toContain('₹149');
      expect(html).not.toContain('InScope Files');
      expect(html).not.toContain('Stripe');
      expect(html).not.toContain('checkout');
    });

    it('15. Client Change Requests view contains zero pricing or checkout prompts', () => {
      const changeRequests = [
        {
          id: 'cr-1',
          request_number: 1,
          title: 'Extra revision',
          description: 'Dark mode colors',
          additional_price: 2500,
          additional_days: 2,
          status: 'sent' as const,
          share_token: 'cr_token_123',
        },
      ];

      const html = renderToStaticMarkup(
        <ChangeRequestsTabContent
          changeRequests={changeRequests}
          sym="₹"
          isScopeApproved={true}
          isDeclined={false}
          isCompleted={false}
          token="token_files_123"
          onRespondCR={async () => { }}
          onRefresh={() => { }}
        />
      );

      expect(html).not.toContain('₹149');
      expect(html).not.toContain('InScope Files');
      expect(html).not.toContain('Stripe');
      expect(html).not.toContain('checkout');
    });
  });
});
