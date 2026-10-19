import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Sidebar } from '@/components/shell/Sidebar';
import fs from 'fs';
import path from 'path';

describe('UI Enhancement — Collapsible Hover Sidebar', () => {
  it('renders all navigation items with data-tooltip attributes for collapsed state', () => {
    const html = renderToStaticMarkup(
      <Sidebar
        user={{ id: 'usr_test', name: 'Rituu Pro', plan: 'pro', email: 'rituu@example.com' }}
        pendingCRCount={2}
        pendingRequestCount={1}
      />
    );

    // Verify all tooltips are present
    expect(html).toContain('data-tooltip="Dashboard"');
    expect(html).toContain('data-tooltip="Projects"');
    expect(html).toContain('data-tooltip="Requests"');
    expect(html).toContain('data-tooltip="Finance"');
    expect(html).toContain('data-tooltip="Files"');
    expect(html).toContain('data-tooltip="Activity"');
    expect(html).toContain('data-tooltip="Notifications"');
    expect(html).toContain('data-tooltip="Support"');
    expect(html).toContain('data-tooltip="Settings"');
  });

  it('renders the official Verqio wordmark and logo icon, without any standalone V placeholder text mark', () => {
    const html = renderToStaticMarkup(<Sidebar user={{ id: 'usr_test' }} />);

    expect(html).toContain('app-sidebar-brand');
    expect(html).toContain('app-sidebar-brand-text');
    expect(html).toContain('verqio-icon-img');
    // Ensure no random standalone V text placeholder exists
    expect(html).not.toContain('app-sidebar-brand-mark');
  });

  it('renders notification and pending request mini badges on icons for collapsed visibility', () => {
    const html = renderToStaticMarkup(
      <Sidebar
        user={{ id: 'usr_test' }}
        pendingCRCount={3}
        pendingRequestCount={2}
      />
    );

    expect(html).toContain('app-sidebar-mini-badge');
  });

  it('renders avatar and signout button with tooltips and user info', () => {
    const html = renderToStaticMarkup(
      <Sidebar
        user={{ id: 'usr_test', name: 'Alex Freelancer', plan: 'pro' }}
        onSignOut={() => {}}
      />
    );

    expect(html).toContain('app-sidebar-avatar');
    expect(html).toContain('Alex Freelancer');
    expect(html).toContain('Pro Freelancer');
    expect(html).toContain('data-tooltip="Sign out"');
  });

  it('verifies CSS rules in app-shell.css for collapsible hover state and smooth transitions', () => {
    const cssPath = path.join(process.cwd(), 'app', 'app-shell.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Variables
    expect(css).toContain('--app-sidebar-collapsed-width: 64px;');
    expect(css).toContain('--app-sidebar-width: 260px;');

    // Hover & Focus-Within expansion rules
    expect(css).toContain('.app-sidebar:hover .app-sidebar-inner');
    expect(css).toContain('.app-sidebar:focus-within .app-sidebar-inner');

    // Tooltip rules
    expect(css).toContain('.app-sidebar-item[data-tooltip]::after');
    expect(css).toContain('z-index: 1000');

    // Smooth cubic-bezier transitions
    expect(css).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
  });
});
