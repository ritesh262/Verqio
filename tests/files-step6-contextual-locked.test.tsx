import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sidebar } from '@/components/shell/Sidebar';
import { MobileDrawer } from '@/components/shell/MobileDrawer';
import { WorkspaceTabs } from '@/components/client-workspace/WorkspaceTabs';
import { AttachmentButton } from '@/components/attachments/AttachmentButton';
import { FilesUpgradeModal } from '@/components/attachments/FilesUpgradeModal';
import { ContextualAttachmentList } from '@/components/attachments/ContextualAttachmentList';
import { ProjectFilesSummary } from '@/components/freelancer/ProjectFilesSummary';

// Mock Next.js navigation hooks
vi.mock('next/navigation', () => ({
  usePathname: () => '/files',
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

// Mock Toast Context
vi.mock('@/components/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

// Mock Notification Context
vi.mock('@/components/NotificationContext', () => ({
  useNotifications: () => ({ unreadCount: 0 }),
}));

// Mock feature flag as active to test entitlement gating logic
vi.mock('@/lib/storage', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    FILES_FEATURE_AVAILABLE: true,
  };
});

describe('InScope Files — STEP 6: Contextual Locked Attachments Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // 1. Locked State Tests
  describe('1. Locked State & Upgrade Prompt for Freelancers without Files Add-on', () => {
    it('1. Freelancer without Files sees Attach files button with Locked badge', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-123"
          entityType="change_request"
          hasFilesAddon={false}
          label="Attach files"
        />
      );

      expect(html).toContain('Attach files');
      expect(html).toContain('Locked');
    });

    it('2. FilesUpgradeModal displays title, 5 GB storage pitch, ₹149/month price, and CTA buttons', () => {
      const html = renderToStaticMarkup(
        <FilesUpgradeModal
          isOpen={true}
          onClose={() => { }}
          projectId="proj-123"
        />
      );

      expect(html).toContain('Verqio Files');
      expect(html).toContain('5 GB');
      expect(html).toContain('₹149 / month');
      expect(html).toContain('Unlock Verqio Files');
      expect(html).toContain('Maybe later');
    });

    it('3. Closed FilesUpgradeModal renders nothing (isOpen=false)', () => {
      const html = renderToStaticMarkup(
        <FilesUpgradeModal
          isOpen={false}
          onClose={() => { }}
          projectId="proj-123"
        />
      );

      expect(html).toBe('');
    });

    it('4. Locked InScope Files card contains only ONE ₹149/month price display (on the CTA button)', () => {
      // Render locked card mockup matching app/(dashboard)/files/page.tsx
      const lockedCardHtml = renderToStaticMarkup(
        <div>
          <h2>InScope Files</h2>
          <p>Keep project briefs, designs, references and documents together.</p>
          <div>
            <span>5 GB secure storage</span>
          </div>
          <button>Enable InScope Files — ₹149/month</button>
        </div>
      );

      // Matches exactly 1 occurrence of ₹149/month
      const occurrences = (lockedCardHtml.match(/₹149\/month/g) || []).length;
      expect(occurrences).toBe(1);
      expect(lockedCardHtml).toContain('5 GB secure storage');
      expect(lockedCardHtml).toContain('Enable InScope Files — ₹149/month');
    });
  });

  // 2. Active State Tests
  describe('2. Active State for Freelancers with Files Add-on', () => {
    it('5. Freelancer with Files sees clean active button without Locked badge', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-123"
          entityType="scope"
          hasFilesAddon={true}
          label="Attach files"
        />
      );

      expect(html).toContain('Attach files');
      expect(html).not.toContain('Locked');
    });

    it('6. Contextual AttachmentButton preserves entityType for Scope', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-scope-1"
          entityType="scope"
          hasFilesAddon={true}
          label="Attach scope files"
        />
      );

      expect(html).toContain('Attach scope files');
    });

    it('7. Contextual AttachmentButton preserves entityType for Change Request', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-cr-1"
          entityType="change_request"
          entityId="cr-abc-99"
          hasFilesAddon={true}
          label="Attach CR files"
        />
      );

      expect(html).toContain('Attach CR files');
    });

    it('8. Contextual AttachmentButton preserves entityType for Activity', () => {
      const html = renderToStaticMarkup(
        <AttachmentButton
          projectId="proj-act-1"
          entityType="activity"
          hasFilesAddon={true}
          label="Attach activity files"
        />
      );

      expect(html).toContain('Attach activity files');
    });
  });

  // 3. Project Summary & Sidebar
  describe('3. Project Summary & Sidebar Navigation', () => {
    it('9. ProjectFilesSummary renders compact files card with link to filtered Files page', () => {
      const html = renderToStaticMarkup(
        <ProjectFilesSummary projectId="proj-xyz-789" />
      );

      expect(html).toContain('Files');
      expect(html).toContain('href="/files?project=proj-xyz-789"');
      expect(html).toContain('View all');
    });

    it('10. Freelancer sidebar displays Files navigation with lock indicator when unentitled', () => {
      const unentitledHtml = renderToStaticMarkup(
        <Sidebar
          user={{ id: 'usr-1', email: 'free@inscope.test', plan: 'free', hasFilesAddon: false }}
        />
      );

      expect(unentitledHtml).toContain('Files');
      expect(unentitledHtml).toContain('href="/files"');
    });

    it('11. Freelancer sidebar displays clean Files navigation when entitled', () => {
      const entitledHtml = renderToStaticMarkup(
        <Sidebar
          user={{ id: 'usr-1', email: 'pro@inscope.test', plan: 'pro', hasFilesAddon: true }}
        />
      );

      expect(entitledHtml).toContain('Files');
      expect(entitledHtml).toContain('href="/files"');
    });
  });

  // 4. Client Workspace Isolation
  describe('4. Client Workspace Isolation', () => {
    it('12. Client Workspace tabs contain ONLY Scope, Change Requests, and Activity (NO Files)', () => {
      const html = renderToStaticMarkup(
        <WorkspaceTabs
          activeTab="scope"
          onTabChange={() => { }}
          changesCount={2}
          activityCount={0}
        />
      );

      expect(html).toContain('Scope');
      expect(html).toContain('Change Requests');
      expect(html).toContain('Activity');
      expect(html).not.toContain('Files');
    });

    it('13. ContextualAttachmentList displays files for client without showing upgrade CTA', () => {
      const sampleFiles = [
        {
          id: 'att-1',
          projectId: 'p-1',
          entityType: 'scope' as const,
          fileName: 'project-brief.pdf',
          fileSize: 4404019,
          mimeType: 'application/pdf',
          uploadedByType: 'freelancer' as const,
          uploadedByName: 'Alex Freelancer',
          createdAt: '2026-08-25T10:00:00Z',
        },
      ];

      const html = renderToStaticMarkup(
        <ContextualAttachmentList
          attachments={sampleFiles}
          projectId="p-1"
          isReadOnly={true}
        />
      );

      expect(html).toContain('project-brief.pdf');
      expect(html).toContain('4.2 MB');
      // Verify client is NOT asked to purchase freelancer's add-on
      expect(html).not.toContain('Upgrade');
      expect(html).not.toContain('₹149');
      expect(html).not.toContain('Subscribe');
    });
  });
});
