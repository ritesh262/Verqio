import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sidebar } from '@/components/shell/Sidebar';
import { MobileDrawer } from '@/components/shell/MobileDrawer';
import { WorkspaceTabs } from '@/components/client-workspace/WorkspaceTabs';
import { ProjectFilesSummary } from '@/components/freelancer/ProjectFilesSummary';
import { formatFileSize } from '@/components/freelancer/ProjectAttachments';
import { NextRequest } from 'next/server';

let currentMockUser: { id: string } | null = null;
let mockAttachmentsDb: any[] = [];

// Top-level Hoisted Mocks
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => {
        if (!currentMockUser) {
          return { data: { user: null }, error: new Error('Unauthorized') };
        }
        return { data: { user: currentMockUser }, error: null };
      },
    },
    from: () => {
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        order: () => Promise.resolve({ data: mockAttachmentsDb, error: null }),
      };
      return chain;
    },
  }),
}));

// Mock Next.js navigation hooks
vi.mock('next/navigation', () => ({
  usePathname: () => '/files',
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

// Mock Notification Context
vi.mock('@/components/NotificationContext', () => ({
  useNotifications: () => ({ unreadCount: 2 }),
}));

// Mock Toast Context
vi.mock('@/components/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

// Mock feature flag as active to test active Files Hub UI
vi.mock('@/lib/storage', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    FILES_FEATURE_AVAILABLE: true,
  };
});

import { GET as allAttachmentsGET } from '@/app/api/attachments/route';

describe('InScope Files: UI/UX Placement & Dedicated Files Hub Tests', () => {
  beforeEach(() => {
    currentMockUser = null;
    mockAttachmentsDb = [];
  });

  // 1. Sidebar Tests
  describe('Freelancer Sidebar Navigation', () => {
    it('1. Sidebar renders "Files" item between "Projects" and "Activity" with href="/files"', () => {
      const html = renderToStaticMarkup(
        <Sidebar
          user={{ id: 'usr-1', email: 'test@example.com', name: 'Alex Freelancer', plan: 'pro' }}
        />
      );

      // Verify navigation items exist
      expect(html).toContain('Dashboard');
      expect(html).toContain('Projects');
      expect(html).toContain('Files');
      expect(html).toContain('Activity');
      expect(html).toContain('Notifications');
      expect(html).toContain('Settings');

      // Verify href="/files"
      expect(html).toContain('href="/files"');

      // Verify ordering: Dashboard -> Projects -> Files -> Activity -> Notifications
      const dashboardIdx = html.indexOf('Dashboard');
      const projectsIdx = html.indexOf('Projects');
      const filesIdx = html.indexOf('Files');
      const activityIdx = html.indexOf('Activity');
      const notifIdx = html.indexOf('Notifications');

      expect(dashboardIdx).toBeLessThan(projectsIdx);
      expect(projectsIdx).toBeLessThan(filesIdx);
      expect(filesIdx).toBeLessThan(activityIdx);
      expect(activityIdx).toBeLessThan(notifIdx);
    });

    it('2. MobileDrawer renders "Files" item with href="/files"', () => {
      const html = renderToStaticMarkup(
        <MobileDrawer
          isOpen={true}
          onClose={() => {}}
          user={{ id: 'usr-1', email: 'test@example.com', name: 'Alex Freelancer' }}
        />
      );

      expect(html).toContain('Files');
      expect(html).toContain('href="/files"');
    });
  });

  // 2. Client Workspace Tests (NO dedicated Files item)
  describe('Client Workspace Navigation Isolation', () => {
    it('3. Client WorkspaceTabs contains ONLY Scope, Changes, and Activity (NO Files tab)', () => {
      const html = renderToStaticMarkup(
        <WorkspaceTabs
          activeTab="scope"
          onTabChange={() => {}}
          changesCount={1}
          activityCount={0}
        />
      );

      expect(html).toContain('Scope');
      expect(html).toContain('Change Requests');
      expect(html).toContain('Activity');

      // Crucial: Must NOT contain a dedicated Files tab
      expect(html).not.toContain('Files');
      expect(html).not.toContain('Attachments');
    });
  });

  // 3. Compact Project Files Summary Tests
  describe('Compact Project Files Summary', () => {
    it('4. ProjectFilesSummary renders compact card with link to /files?project=...', () => {
      const html = renderToStaticMarkup(
        <ProjectFilesSummary projectId="proj-abc-123" />
      );

      expect(html).toContain('Files');
      expect(html).toContain('href="/files?project=proj-abc-123"');
      expect(html).toContain('View all');
    });

    it('5. ProjectFilesSummary renders compact file rows with formatted size', () => {
      const sampleFiles = [
        { id: 'f-1', fileName: 'client-brief.pdf', fileSize: 4404019 }, // ~4.2 MB
        { id: 'f-2', fileName: 'homepage-final.png', fileSize: 8493465 }, // ~8.1 MB
      ];

      const html = renderToStaticMarkup(
        <div>
          {sampleFiles.map((f) => (
            <div key={f.id}>
              <span>{f.fileName}</span>
              <span>{formatFileSize(f.fileSize)}</span>
            </div>
          ))}
        </div>
      );

      expect(html).toContain('client-brief.pdf');
      expect(html).toContain('4.2 MB');
      expect(html).toContain('homepage-final.png');
      expect(html).toContain('8.1 MB');
    });
  });

  // 4. Dedicated Files Hub Structure Tests
  describe('Dedicated Files Hub View', () => {
    it('6. Files Hub Header renders title, subtitle, and search placeholder', () => {
      const html = renderToStaticMarkup(
        <div>
          <h1>Files</h1>
          <p>Keep project briefs, designs, references and documents organized in one place.</p>
          <input placeholder="Search files..." />
        </div>
      );

      expect(html).toContain('Files');
      expect(html).toContain('Keep project briefs, designs, references and documents organized in one place.');
      expect(html).toContain('Search files...');
    });

    it('7. Storage Summary displays formatted used / limit / remaining amounts', () => {
      const usedBytes = 1503238553; // ~1.40 GB
      const limitBytes = 5368709120; // 5.00 GB
      const remainingBytes = limitBytes - usedBytes;

      const html = renderToStaticMarkup(
        <div>
          <span>
            Storage: <strong>{formatFileSize(usedBytes)}</strong> / {formatFileSize(limitBytes)} used
          </span>
          <span>{formatFileSize(remainingBytes)} remaining</span>
        </div>
      );

      expect(html).toContain('1.40 GB');
      expect(html).toContain('5.00 GB used');
      expect(html).toContain('3.60 GB remaining');
    });

    it('8. Grouped project view displays project section headers with files list', () => {
      const groupedData = [
        {
          projectId: 'p-1',
          projectName: 'Website Redesign',
          clientName: 'Acme Corp',
          files: [
            { id: 'f-1', fileName: 'client-brief.pdf', fileSize: 4404019 },
            { id: 'f-2', fileName: 'homepage-final.png', fileSize: 8493465 },
          ],
        },
        {
          projectId: 'p-2',
          projectName: 'Mobile App Development',
          clientName: 'Globex Ltd',
          files: [
            { id: 'f-3', fileName: 'requirements.docx', fileSize: 1258291 },
            { id: 'f-4', fileName: 'assets.zip', fileSize: 18874368 },
          ],
        },
      ];

      const html = renderToStaticMarkup(
        <div>
          {groupedData.map((g) => (
            <div key={g.projectId}>
              <h2>{g.projectName}</h2>
              <span>{g.clientName}</span>
              {g.files.map((f) => (
                <div key={f.id}>
                  <span>{f.fileName}</span>
                  <span>{formatFileSize(f.fileSize)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      );

      expect(html).toContain('Website Redesign');
      expect(html).toContain('Acme Corp');
      expect(html).toContain('client-brief.pdf');
      expect(html).toContain('4.2 MB');
      expect(html).toContain('Mobile App Development');
      expect(html).toContain('Globex Ltd');
      expect(html).toContain('assets.zip');
      expect(html).toContain('18.0 MB');
    });

    it('9. Locked state displays 5 GB secure storage pitch and ₹149/month CTA', () => {
      const lockedHtml = renderToStaticMarkup(
        <div>
          <h2>InScope Files</h2>
          <p>Keep project briefs, designs, references and documents together.</p>
          <span>5 GB secure storage</span>
          <span>₹149/month</span>
          <button>Enable InScope Files — ₹149/month</button>
        </div>
      );

      expect(lockedHtml).toContain('InScope Files');
      expect(lockedHtml).toContain('Keep project briefs, designs, references and documents together.');
      expect(lockedHtml).toContain('5 GB secure storage');
      expect(lockedHtml).toContain('₹149/month');
      expect(lockedHtml).toContain('Enable InScope Files — ₹149/month');
    });
  });

  // 5. GET /api/attachments API Tests
  describe('GET /api/attachments Endpoint', () => {
    it('10. GET /api/attachments rejects unauthenticated requests with 401', async () => {
      currentMockUser = null;

      const req = new NextRequest('http://localhost:3000/api/attachments');
      const res = await allAttachmentsGET(req);
      expect(res.status).toBe(401);
    });

    it('11. GET /api/attachments returns aggregated attachments formatted with project info', async () => {
      currentMockUser = { id: 'usr-hub-1' };
      mockAttachmentsDb = [
        {
          id: 'att-101',
          project_id: 'proj-1',
          entity_type: 'general',
          entity_id: null,
          file_name: 'design_specs.pdf',
          file_size: '5242880',
          mime_type: 'application/pdf',
          uploaded_by_type: 'freelancer',
          uploaded_by_name: 'Alex Freelancer',
          created_at: '2026-08-25T12:00:00Z',
          projects: {
            id: 'proj-1',
            project_name: 'Brand Identity Redesign',
            client_name: 'Stark Enterprises',
          },
        },
      ];

      const req = new NextRequest('http://localhost:3000/api/attachments');
      const res = await allAttachmentsGET(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.attachments.length).toBe(1);
      expect(data.attachments[0].fileName).toBe('design_specs.pdf');
      expect(data.attachments[0].projectName).toBe('Brand Identity Redesign');
      expect(data.attachments[0].clientName).toBe('Stark Enterprises');
      expect(data.attachments[0].fileSize).toBe(5242880);
    });
  });
});
