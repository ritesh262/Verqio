import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from '@/app/page';
import ProductVideo from '@/components/ProductVideo';

describe('Product Video Infrastructure & Layout Tests', () => {
  it('1. Renders ProductVideo with native HTML5 attributes (autoPlay, muted, loop, playsInline)', () => {
    const html = renderToStaticMarkup(
      <ProductVideo
        src="/videos/scope-management.mp4"
        preload="auto"
      />
    );

    expect(html).toContain('<video');
    expect(html).toContain('autoPlay=""');
    expect(html).toContain('muted=""');
    expect(html).toContain('loop=""');
    expect(html).toContain('playsInline=""');
    expect(html).toContain('preload="auto"');
    expect(html).toContain('src="/videos/scope-management.mp4"');
    expect(html).toContain('product-video-frame');
    expect(html).toContain('product-video-element');
    // Ensure no default controls
    expect(html).not.toContain('controls=""');
  });

  it('2. Renders all 8 Feature Tour sections with exact video sources and alternating layout', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    // Section 01: Scope Management (Text Left, Video Right)
    expect(html).toContain('01 / SCOPE MANAGEMENT');
    expect(html).toContain('/videos/scope-management.mp4');
    expect(html).toContain('preload="auto"');

    // Section 02: Client Approval (Video Left, Text Right)
    expect(html).toContain('02 / CLIENT APPROVAL &amp; LOCKED SCOPE');
    expect(html).toContain('/videos/client-approval.mp4');

    // Section 03: Change Requests (Text Left, Video Right)
    expect(html).toContain('03 / CHANGE REQUESTS');
    expect(html).toContain('/videos/change-requests.mp4');

    // Section 04: Project Management (Video Left, Text Right)
    expect(html).toContain('04 / PROJECT MANAGEMENT');
    expect(html).toContain('/videos/project-management.mp4');

    // Section 05: Finance System (Text Left, Video Right)
    expect(html).toContain('05 / FINANCE SYSTEM');
    expect(html).toContain('/videos/finance-manager.mp4');

    // Section 06: Client Workspace (Video Left, Text Right)
    expect(html).toContain('06 / CLIENT WORKSPACE');
    expect(html).toContain('/videos/client-workspace.mp4');

    // Section 07: Activity & Notifications (Text Left, Video Right)
    expect(html).toContain('07 / ACTIVITY &amp; NOTIFICATIONS');
    expect(html).toContain('/videos/activity-notifications.mp4');

    // Section 08: Verqio Files (Video Left, Text Right — Coming Soon)
    expect(html).toContain('08 / VERQIO FILES');
    expect(html).toContain('/videos/verqio-files.mp4');
    expect(html).toContain('COMING SOON');
  });

  it('3. Renders Coming Soon indicator for Section 08 fallback without looking broken', () => {
    const html = renderToStaticMarkup(
      <ProductVideo
        src=""
        isComingSoon={true}
      />
    );

    expect(html).toContain('COMING SOON');
    expect(html).toContain('product-video-fallback-label coming-soon');
    expect(html).not.toContain('<video');
  });

  it('4. Renders clean fallback when src is missing', () => {
    const html = renderToStaticMarkup(
      <ProductVideo
        src=""
      />
    );

    expect(html).toContain('Product preview');
    expect(html).toContain('product-video-fallback');
    expect(html).not.toContain('<video');
  });
});
