import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from '@/app/page';
import { CurrencyProvider } from '@/components/CurrencyContext';

describe('VERQIO — Homepage Fault-Tolerant Rendering & LAN Connectivity', () => {
  it('1. renders all homepage sections completely in SSR markup without missing nodes', () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <LandingPage />
      </CurrencyProvider>
    );

    // Hero section
    expect(html).toContain('hero-editorial-section');
    expect(html).toContain('Know exactly what you&#x27;re <span class="hero-title-accent">delivering</span>.');

    // Product tour intro
    expect(html).toContain('tour-intro-section');
    expect(html).toContain('EVERYTHING INSIDE VERQIO');

    // Feature tour sections
    expect(html).toContain('01 / SCOPE MANAGEMENT');
    expect(html).toContain('02 / CLIENT APPROVAL &amp; LOCKED SCOPE');
    expect(html).toContain('03 / CHANGE REQUESTS');
    expect(html).toContain('04 / PROJECT MANAGEMENT');
    expect(html).toContain('05 / FINANCE SYSTEM');
    expect(html).toContain('06 / CLIENT WORKSPACE');

    // Pipeline section
    expect(html).toContain('pipeline-section');
    expect(html).toContain('PROCESS PIPELINE');

    // Two-sided workspace section
    expect(html).toContain('two-sided-section');
    expect(html).toContain('TWO-SIDED EXPERIENCE');

    // Pricing section & Files Addon
    expect(html).toContain('pricing-section');
    expect(html).toContain('Free Tier');
    expect(html).toContain('Pro Tier');
    expect(html).toContain('Verqio Files');

    // Final CTA & Footer
    expect(html).toContain('final-cta-section');
    expect(html).toContain('minimal-footer');
  });

  it('2. includes reveal-on-scroll classes on all lower sections for progressive enhancement', () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <LandingPage />
      </CurrencyProvider>
    );

    // Ensure reveal-on-scroll is present on target sections
    expect(html).toContain('tour-intro-section reveal-on-scroll');
    expect(html).toContain('pipeline-section reveal-on-scroll');
    expect(html).toContain('pricing-section reveal-on-scroll');
    expect(html).toContain('final-cta-section reveal-on-scroll');
  });
});
