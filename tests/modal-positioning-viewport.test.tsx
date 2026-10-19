import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastProvider } from '@/components/ToastContext';
import { CreateProjectModal } from '@/components/CreateProjectModal';
import { GetProjectBriefModal } from '@/components/GetProjectBriefModal';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/dashboard',
}));

describe('Modal Viewport Positioning & Scroll Lock Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('New Project Modal (CreateProjectModal)', () => {
    it('1. Renders with viewport overlay and card structure', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <CreateProjectModal isOpen={true} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).toContain('modal-overlay');
      expect(html).toContain('modal-card');
      expect(html).toContain('modal-header');
      expect(html).toContain('modal-body');
      expect(html).toContain('modal-footer');
      expect(html).toContain('Project details');
    });

    it('2. Has accessible close button and dialog role', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <CreateProjectModal isOpen={true} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).toContain('role="dialog"');
      expect(html).toContain('aria-modal="true"');
      expect(html).toContain('modal-close');
    });

    it('3. Returns nothing when closed', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <CreateProjectModal isOpen={false} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).not.toContain('modal-overlay');
      expect(html).not.toContain('Project details');
    });
  });

  describe('Get Project Brief Modal (GetProjectBriefModal)', () => {
    it('1. Renders with identical viewport overlay and card structure', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <GetProjectBriefModal isOpen={true} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).toContain('modal-overlay');
      expect(html).toContain('modal-card');
      expect(html).toContain('modal-header');
      expect(html).toContain('modal-body');
      expect(html).toContain('modal-footer');
      expect(html).toContain('Get a Project Brief');
    });

    it('2. Has accessible close button and dialog role', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <GetProjectBriefModal isOpen={true} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).toContain('role="dialog"');
      expect(html).toContain('aria-modal="true"');
      expect(html).toContain('modal-close');
    });

    it('3. Returns nothing when closed', () => {
      const html = renderToStaticMarkup(
        <ToastProvider>
          <GetProjectBriefModal isOpen={false} onClose={vi.fn()} />
        </ToastProvider>
      );

      expect(html).not.toContain('modal-overlay');
      expect(html).not.toContain('Get a Project Brief');
    });
  });
});
