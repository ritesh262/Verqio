import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from '@/app/page';

describe('Verqio Pricing — Core Product Value Positioning & Benefits Tests', () => {
  it('1. Renders Free Plan with core value benefits hierarchy and Start free CTA', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    // Free Plan header & positioning description
    expect(html).toContain('FREE</h3>');
    expect(html).toContain('For freelancers starting to bring structure to their projects.');
    expect(html).toContain('/month');
    expect(html).toContain('Free forever · No credit card required');

    // Free Primary CTA (placed right under price/billing context)
    expect(html).toContain('Start free');

    // Free Core Benefits (high product-value level)
    expect(html).toContain('Up to 3 active projects');
    expect(html).toContain('Project planning');
    expect(html).toContain('Client approval');
    expect(html).toContain('Revisions &amp; change requests');
    expect(html).toContain('2 client revision requests per project');
    expect(html).toContain('Client workspace');
  });

  it('2. Renders Pro Plan with core value benefits hierarchy and Get Started with Pro CTA', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    // Pro Plan header & positioning description
    expect(html).toContain('PRO</h3>');
    expect(html).toContain('For freelancers ready to run their client work professionally.');
    expect(html).toContain('Flexible month-to-month billing');

    // Pro Primary CTA
    expect(html).toContain('Get Started with Pro');

    // Pro Core Benefits (5 high product-value benefits)
    expect(html).toContain('Unlimited projects');
    expect(html).toContain('Unlimited clients');
    expect(html).toContain('Professional client workflow');
    expect(html).toContain('Plan, approve, revise and manage client projects from one workflow.');
    expect(html).toContain('Automated email notifications');
    expect(html).not.toContain('SMS notifications');
    expect(html).toContain('Complete financial control');
    expect(html).toContain('Track payments, expenses and project finances in one place.');
    expect(html).not.toContain('Professional branding');
    expect(html).not.toContain('Custom branding');
  });

  it('3. Renders Secondary Plan Comparison Table with all detailed capabilities', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    expect(html).toContain('Plan Comparison');
    expect(html).toContain('Complete side-by-side feature breakdown');
    expect(html).toContain('PROJECTS &amp; CLIENTS');
    expect(html).toContain('COLLABORATION &amp; APPROVALS');
    expect(html).toContain('NOTIFICATIONS');
    expect(html).toContain('FINANCE &amp; REPORTING');
    expect(html).toContain('SUPPORT');
    expect(html).toContain('Active projects');
    expect(html).toContain('3 active');
    expect(html).toContain('Unlimited');
    expect(html).toContain('Client workspace');
    expect(html).toContain('Revision allowance');
    expect(html).toContain('2 revision rounds / project');
    expect(html).toContain('Unlimited revision rounds');
    expect(html).toContain('Finance tracking');
    expect(html).toContain('Payment tracking');
    expect(html).toContain('Expense tracking');
    expect(html).toContain('Financial audit trail');
    expect(html).toContain('Activity/history');
    expect(html).not.toContain('pricing-comp-category-btn'); // Non-collapsible
    expect(html).not.toContain('Custom branding');
    expect(html).not.toContain('Professional branding');
  });

  it('4. Renders Global Currency Selector with USD default and clean pricing header', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    // Pricing Header
    expect(html).toContain('Simple, transparent tiers');
    expect(html).toContain('Choose the plan that fits your workflow.');
    expect(html).not.toContain('Displaying prices in Indian Rupee');

    // Billing toggle group
    expect(html).toContain('Monthly');
    expect(html).toContain('Annual (Save $24.00/year)');

    // Currency selector trigger
    expect(html).toContain('id="currency-selector-trigger"');
    expect(html).toContain('USD');
  });
});
