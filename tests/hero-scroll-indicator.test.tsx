import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from '@/app/page';
import { CurrencyProvider } from '@/components/CurrencyContext';
import fs from 'fs';
import path from 'path';

describe('Homepage Hero Section Scroll Indicator Tests', () => {
  it('1. Renders subtle animated scroll indicator with accessible attributes in the hero section', () => {
    const html = renderToStaticMarkup(
      <CurrencyProvider>
        <LandingPage />
      </CurrencyProvider>
    );

    // Verify indicator element and text
    expect(html).toContain('hero-scroll-indicator-wrap');
    expect(html).toContain('hero-scroll-indicator');
    expect(html).toContain('Scroll to explore');
    expect(html).toContain('aria-label="Scroll to explore more"');
    expect(html).toContain('hero-scroll-icon-wrap');

    // Verify hero section and next destination section IDs
    expect(html).toContain('id="hero"');
    expect(html).toContain('id="how-it-works"');
    expect(html).toContain('id="features"');
  });

  it('2. Stylesheet defines keyframe animation, responsive rules, and reduced-motion fallback', () => {
    const landingCss = fs.readFileSync(path.join(process.cwd(), 'app', 'landing.css'), 'utf8');

    expect(landingCss).toContain('@keyframes scrollIndicatorBounce');
    expect(landingCss).toContain('.hero-scroll-indicator');
    expect(landingCss).toContain('.hero-scroll-icon-wrap');
    expect(landingCss).toContain('animation: scrollIndicatorBounce 1.8s ease-in-out infinite;');
    expect(landingCss).toContain('.hero-scroll-indicator:focus-visible');
    expect(landingCss).toContain('.hero-scroll-indicator-wrap');

    // Reduced motion overrides
    expect(landingCss).toContain('.hero-scroll-icon-wrap');
    expect(landingCss).toContain('animation: none !important;');
  });
});
