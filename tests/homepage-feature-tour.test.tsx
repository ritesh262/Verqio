import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from '@/app/page';

describe('Verqio Homepage — Comprehensive Product Showcase & Feature Tour Tests', () => {
  it('1. Renders Introduction & Core Message', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    expect(html).toContain('EVERYTHING INSIDE VERQIO');
    expect(html).toContain('Everything you need to manage a freelance project from agreement to delivery.');
    expect(html).toContain('From defining scope to tracking finances, approvals and project activity — keep the entire project in one place.');
  });

  it('2. Renders all 8 Feature Tour sections with exact headings & video infrastructure', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    // 1. Scope Management
    expect(html).toContain('Start with a clear scope.');
    expect(html).toContain('/videos/scope-management.mp4');
    expect(html).toContain('Define deliverables');
    expect(html).toContain('Set milestones');
    expect(html).toContain('Establish project expectations');
    expect(html).toContain('Get client approval');
    expect(html).toContain('Keep the agreed scope visible');

    // 2. Client Approval & Locked Scope
    expect(html).toContain('Get everyone on the same page.');
    expect(html).toContain('/videos/client-approval.mp4');
    expect(html).toContain('Plan review');
    expect(html).toContain('Approval status');
    expect(html).toContain('Locked plan');
    expect(html).toContain('Activity record');

    // 3. Change Requests
    expect(html).toContain('When requirements evolve, know exactly what changed.');
    expect(html).toContain('Know what&#x27;s included. Know what&#x27;s changed.');
    expect(html).toContain('/videos/change-requests.mp4');
    expect(html).toContain('Request description');
    expect(html).toContain('Plan comparison');
    expect(html).toContain('Additional cost');
    expect(html).toContain('Timeline impact');

    // 4. Project Management
    expect(html).toContain('See the whole project at a glance.');
    expect(html).toContain('/videos/project-management.mp4');
    expect(html).toContain('Project overview');
    expect(html).toContain('Deadlines');

    // 5. Finance System
    expect(html).toContain('Know where the money stands.');
    expect(html).toContain('/videos/finance-manager.mp4');
    expect(html).toContain('₹85,000');
    expect(html).toContain('₹50,000');
    expect(html).toContain('₹35,000');
    expect(html).toContain('+₹8,000');
    expect(html).toContain('Project value');
    expect(html).toContain('Amount paid');
    expect(html).toContain('Amount pending');
    expect(html).toContain('Payment history');

    // 6. Client Workspace
    expect(html).toContain('Give clients their own workspace.');
    expect(html).toContain('/videos/client-workspace.mp4');
    expect(html).toContain('Clients experience a tailored view without exposing freelancer-only functionality.');

    // 7. Activity & Notifications
    expect(html).toContain('Never lose track of what happened.');
    expect(html).toContain('/videos/activity-notifications.mp4');
    expect(html).toContain('Project activity');
    expect(html).toContain('Client actions');
    expect(html).toContain('Plan approvals');
    expect(html).toContain('Read/unread status');

    // 8. Verqio Files (Coming Soon)
    expect(html).toContain('Keep project files in one place.');
    expect(html).toContain('COMING SOON');
    expect(html).toContain('/videos/verqio-files.mp4');
    expect(html).not.toContain('₹149/month');
    expect(html).toContain('Optional add-on · Available with Free &amp; Pro');
    expect(html).not.toContain('Buy Files');
    expect(html).not.toContain('Subscribe to Files');

    // Ensure old screenshot text is completely absent
    expect(html).not.toContain('[SCOPE SCREENSHOT]');
    expect(html).not.toContain('[CLIENT APPROVAL SCREENSHOT]');
    expect(html).not.toContain('[CHANGE REQUEST SCREENSHOT]');
    expect(html).not.toContain('[PROJECT DASHBOARD SCREENSHOT]');
    expect(html).not.toContain('[FINANCE SCREENSHOT]');
    expect(html).not.toContain('[CLIENT WORKSPACE SCREENSHOT]');
    expect(html).not.toContain('[ACTIVITY / NOTIFICATIONS SCREENSHOT]');
    expect(html).not.toContain('[FILES SCREENSHOT]');
  });

  it('3. Renders Visual Workflow Pipeline (From agreement to delivery)', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    expect(html).toContain('From agreement to delivery.');
    expect(html).toContain('CAPTURE THE BRIEF');
    expect(html).toContain('BUILD THE SCOPE');
    expect(html).toContain('GET APPROVAL');
    expect(html).toContain('DELIVER');
  });

  it('4. Renders Two-Sided Platform Comparison (For Freelancers & For Clients)', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    expect(html).toContain('Built for both sides of the project.');
    expect(html).toContain('FOR FREELANCERS');
    expect(html).toContain('Stay organized. Protect your scope. Track your money. Keep every decision documented.');

    expect(html).toContain('FOR CLIENTS');
    expect(html).toContain('Know what&#x27;s included. Follow progress. Review changes. Approve with confidence.');

    // Ensure no old placeholder labels
    expect(html).not.toContain('[FREELANCER WORKSPACE VIEW]');
    expect(html).not.toContain('[CLIENT EXPERIENCE VIEW]');
  });

  it('5. Renders Updated Final CTA and 3-column Footer', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    expect(html).toContain('Know exactly what you&#x27;re delivering.');
    expect(html).toContain('Bring scope, projects, approvals and finances together in one workspace.');
    expect(html).toContain('Start free');
    expect(html).toContain('Know what&#x27;s in. Know what&#x27;s out.');
    expect(html).toContain('All rights reserved.');
  });
});
