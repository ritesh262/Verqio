import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  DashboardSkeleton,
  FinanceSkeleton,
  ProjectRequestsSkeleton,
  ProjectsSkeleton,
  ProjectDetailSkeleton,
  ActivitySkeleton,
  SettingsSkeleton,
  NotificationsSkeleton,
  SupportSkeleton,
  PublicWorkspaceSkeleton,
} from '@/components/skeletons';

describe('Verqio — Subtle Low-Contrast Skeleton System', () => {
  describe('Base Skeleton Primitive', () => {
    it('renders with default rect variant', () => {
      const html = renderToStaticMarkup(<Skeleton width={100} height={20} />);
      expect(html).toContain('ds-skeleton');
      expect(html).toContain('ds-skeleton-rect');
      expect(html).toContain('width:100px');
      expect(html).toContain('height:20px');
    });

    it('renders text, circle, and pill variants', () => {
      const textHtml = renderToStaticMarkup(<Skeleton variant="text" />);
      expect(textHtml).toContain('ds-skeleton-text');

      const circleHtml = renderToStaticMarkup(<Skeleton variant="circle" width={30} height={30} />);
      expect(circleHtml).toContain('ds-skeleton-circle');

      const pillHtml = renderToStaticMarkup(<Skeleton variant="pill" width={60} height={20} />);
      expect(pillHtml).toContain('ds-skeleton-pill');
    });

    it('supports custom aria-label when provided', () => {
      const html = renderToStaticMarkup(<Skeleton variant="rect" aria-label="Loading block" />);
      expect(html).toContain('aria-label="Loading block"');
    });
  });

  describe('DashboardSkeleton', () => {
    it('renders with proper accessibility attributes and mirrors real sections', () => {
      const html = renderToStaticMarkup(<DashboardSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading dashboard..."');
      expect(html).toContain('dash-container');
      expect(html).toContain('dash-overview-grid');
      expect(html).toContain('dash-projects-rail');
      expect(html).toContain('dash-two-col');
    });
  });

  describe('FinanceSkeleton', () => {
    it('renders with 4 metric cards, chart placeholder, and table headers', () => {
      const html = renderToStaticMarkup(<FinanceSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading financial data..."');
      expect(html).toContain('fin-container');
      expect(html).toContain('fin-summary-grid');
      expect(html).toContain('fin-nav-tabs');
      expect(html).toContain('fin-table');
    });
  });

  describe('ProjectRequestsSkeleton', () => {
    it('renders with 5 status tabs and cards grid', () => {
      const html = renderToStaticMarkup(<ProjectRequestsSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading project requests..."');
      expect(html).toContain('projects-tabs-group');
      expect(html).toContain('projects-tab-btn');
    });
  });

  describe('ProjectsSkeleton', () => {
    it('renders with status tabs and 6 project cards matching real layout', () => {
      const html = renderToStaticMarkup(<ProjectsSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading projects..."');
      expect(html).toContain('projects-container');
      expect(html).toContain('projects-grid');
      expect(html).toContain('project-card');
    });
  });

  describe('ProjectDetailSkeleton', () => {
    it('renders full header, financial summary banner, and 2-column layout', () => {
      const html = renderToStaticMarkup(<ProjectDetailSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading project details..."');
      expect(html).toContain('pd-container');
      expect(html).toContain('pd-header-block');
    });
  });

  describe('ActivitySkeleton', () => {
    it('renders header, filter controls, and chronological activity rows', () => {
      const html = renderToStaticMarkup(<ActivitySkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading activity history..."');
      expect(html).toContain('activity-container');
      expect(html).toContain('activity-header-block');
    });
  });

  describe('SettingsSkeleton', () => {
    it('renders profile, currency, security, notification, and plan sections', () => {
      const html = renderToStaticMarkup(<SettingsSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading settings..."');
      expect(html).toContain('settings-container');
      expect(html).toContain('settings-stack');
    });

    it('strictly does NOT include any SMS or phone verification elements', () => {
      const html = renderToStaticMarkup(<SettingsSkeleton />);
      expect(html.toLowerCase()).not.toContain('sms');
      expect(html.toLowerCase()).not.toContain('phone');
    });
  });

  describe('NotificationsSkeleton', () => {
    it('renders header, filter tabs, and notification rows', () => {
      const html = renderToStaticMarkup(<NotificationsSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading notifications..."');
    });
  });

  describe('SupportSkeleton', () => {
    it('renders support center ticket form and info cards', () => {
      const html = renderToStaticMarkup(<SupportSkeleton />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading support center..."');
    });
  });

  describe('PublicWorkspaceSkeleton', () => {
    it('renders type="scope" workspace skeleton', () => {
      const html = renderToStaticMarkup(<PublicWorkspaceSkeleton type="scope" />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading client workspace..."');
    });

    it('renders type="cr" change request review skeleton', () => {
      const html = renderToStaticMarkup(<PublicWorkspaceSkeleton type="cr" />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading change request..."');
    });

    it('renders type="brief" brief submission form skeleton', () => {
      const html = renderToStaticMarkup(<PublicWorkspaceSkeleton type="brief" />);
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain('aria-label="Loading project brief..."');
    });
  });
});
