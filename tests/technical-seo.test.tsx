import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'fs';
import path from 'path';

vi.mock('next/font/google', () => ({
  Inter: () => ({
    variable: '--font-inter',
  }),
}));

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import LandingPage, { metadata as homepageMetadata } from '@/app/page';
import { metadata as layoutMetadata } from '@/app/layout';
import { metadata as supportMetadata } from '@/app/support/page';
import { metadata as dashboardMetadata } from '@/app/(dashboard)/layout';
import { metadata as authMetadata } from '@/app/(auth)/layout';
import { metadata as scopeMetadata } from '@/app/scope/layout';
import { metadata as changeRequestMetadata } from '@/app/change-request/layout';
import { metadata as requestMetadata } from '@/app/request/layout';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/url';

describe('Technical SEO — Robots, Sitemap, Canonical, Schema & Indexing Policy', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    delete process.env.NEXT_PUBLIC_VERCEL_URL;
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('1. Robots.txt Metadata Route (app/robots.ts)', () => {
    it('generates valid robots rules with production sitemap URL', () => {
      (process.env as any).NODE_ENV = 'production';
      const robotsData = robots();

      expect(robotsData).toHaveProperty('rules');
      expect(robotsData).toHaveProperty('sitemap', `${CANONICAL_PRODUCTION_ORIGIN}/sitemap.xml`);

      const rules = Array.isArray(robotsData.rules) ? robotsData.rules[0] : robotsData.rules;
      expect(rules.userAgent).toBe('*');
      expect(rules.allow).toBe('/');

      const disallows = Array.isArray(rules.disallow) ? rules.disallow : [rules.disallow];
      expect(disallows).toContain('/dashboard/');
      expect(disallows).toContain('/account/');
      expect(disallows).toContain('/billing/');
      expect(disallows).toContain('/settings/');
      expect(disallows).toContain('/projects/');
      expect(disallows).toContain('/api/');
      expect(disallows).toContain('/auth/');

      // Preserves client review pages from accidental robots blocking (so noindex headers can be parsed)
      expect(disallows).not.toContain('/scope/');
      expect(disallows).not.toContain('/change-request/');
      expect(disallows).not.toContain('/request/');
    });
  });

  describe('2. XML Sitemap Metadata Route (app/sitemap.ts)', () => {
    it('returns only canonical, public marketing URLs with valid properties', () => {
      (process.env as any).NODE_ENV = 'production';
      const sitemapEntries = sitemap();

      expect(Array.isArray(sitemapEntries)).toBe(true);
      expect(sitemapEntries.length).toBe(2);

      const urls = sitemapEntries.map((e) => e.url);
      expect(urls).toContain(CANONICAL_PRODUCTION_ORIGIN);
      expect(urls).toContain(`${CANONICAL_PRODUCTION_ORIGIN}/support`);

      // Does not contain private, query, or share-token routes
      for (const entry of sitemapEntries) {
        expect(entry.url).not.toContain('/dashboard');
        expect(entry.url).not.toContain('/projects');
        expect(entry.url).not.toContain('/scope');
        expect(entry.url).not.toContain('/api');
        expect(entry.url).not.toContain('?');
        expect(entry.priority).toBeGreaterThanOrEqual(0.0);
        expect(entry.priority).toBeLessThanOrEqual(1.0);
        expect(entry.lastModified).toBeInstanceOf(Date);
        expect(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']).toContain(
          entry.changeFrequency
        );
      }
    });
  });

  describe('3. Canonical URLs & Metadata Architecture', () => {
    it('configures homepage-specific canonical without global root pollution', () => {
      expect((homepageMetadata as any)?.alternates?.canonical).toBe('/');
      expect((layoutMetadata as any)?.alternates?.canonical).toBeUndefined();
    });

    it('configures support page canonical URL', () => {
      expect((supportMetadata as any)?.alternates?.canonical).toBe('/support');
    });

    it('preserves official title and refined description with target keywords', () => {
      expect(layoutMetadata.title).toEqual({
        default: "Verqio · Know what's included. Before the work begins.",
        template: '%s | Verqio',
      });

      const desc = layoutMetadata.description as string;
      expect(desc.length).toBeGreaterThanOrEqual(140);
      expect(desc.length).toBeLessThanOrEqual(170);
      expect(desc).toContain('freelance project management');
      expect(desc).toContain('deliverables');
      expect(desc).toContain('client approvals');
      expect(desc).toContain('change requests');
    });
  });

  describe('4. Structured Data (JSON-LD)', () => {
    it('renders valid Schema.org Organization and WebSite JSON-LD in LandingPage', () => {
      (process.env as any).NODE_ENV = 'production';
      const html = renderToStaticMarkup(<LandingPage />);

      expect(html).toContain('application/ld+json');
      const jsonMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      expect(jsonMatch).not.toBeNull();

      const schema = JSON.parse(jsonMatch![1]);
      expect(schema['@context']).toBe('https://schema.org');
      expect(Array.isArray(schema['@graph'])).toBe(true);

      const org = schema['@graph'].find((item: any) => item['@type'] === 'Organization');
      expect(org).toBeDefined();
      expect(org.name).toBe('Verqio');
      expect(org.url).toBe(CANONICAL_PRODUCTION_ORIGIN);
      expect(org.logo.url).toBe(`${CANONICAL_PRODUCTION_ORIGIN}/verqio-logo.png`);

      const website = schema['@graph'].find((item: any) => item['@type'] === 'WebSite');
      expect(website).toBeDefined();
      expect(website.name).toBe('Verqio');
      expect(website.url).toBe(CANONICAL_PRODUCTION_ORIGIN);
      expect(website.publisher['@id']).toBe(org['@id']);

      // Guarantees no hallucinated attributes or invalid LocalBusiness schema
      expect(org.telephone).toBeUndefined();
      expect(org.address).toBeUndefined();
      expect(schema['@graph'].some((item: any) => item['@type'] === 'LocalBusiness')).toBe(false);
    });
  });

  describe('5. Private Route & Dynamic Client Link Indexing Policies', () => {
    it('excludes private dashboard routes from indexing', () => {
      expect(dashboardMetadata.robots).toEqual({
        index: false,
        follow: false,
      });
    });

    it('excludes authentication routes from search index', () => {
      expect(authMetadata.robots).toEqual({
        index: false,
        follow: true,
      });
    });

    it('excludes dynamic client share-token routes from indexing', () => {
      expect(scopeMetadata.robots).toEqual({
        index: false,
        follow: false,
      });
      expect(changeRequestMetadata.robots).toEqual({
        index: false,
        follow: false,
      });
      expect(requestMetadata.robots).toEqual({
        index: false,
        follow: false,
      });
    });
  });

  describe('6. llms.txt Implementation', () => {
    it('serves a concise, accurate public llms.txt document', () => {
      const llmsPath = path.join(process.cwd(), 'public', 'llms.txt');
      expect(fs.existsSync(llmsPath)).toBe(true);

      const content = fs.readFileSync(llmsPath, 'utf8');
      expect(content).toContain('# Verqio');
      expect(content).toContain("Know what's included. Before the work begins.");
      expect(content).toContain('https://verqio1.vercel.app/');
      expect(content).toContain('https://verqio1.vercel.app/support');
      expect(content).toContain('Scope Definition');
      expect(content).toContain('Change Requests');

      // Security check: Never expose secrets, database tokens, or internal routes
      expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(content).not.toContain('STRIPE_SECRET_KEY');
      expect(content).not.toContain('/api/');
      expect(content).not.toContain('/dashboard/');
    });
  });

  describe('7. Inline Styles Cleanup & Semantic Layout', () => {
    it('ensures app-viewport is styled without inline style attribute in layout.tsx', () => {
      const layoutPath = path.join(process.cwd(), 'app', 'layout.tsx');
      const content = fs.readFileSync(layoutPath, 'utf8');
      expect(content).toContain('<main id="app-viewport">');
      expect(content).not.toContain('<main id="app-viewport" style');
    });

    it('ensures landing page tour elements do not use inline styles for spacing/colors', () => {
      const landingViewPath = path.join(process.cwd(), 'components', 'landing', 'LandingView.tsx');
      const content = fs.readFileSync(landingViewPath, 'utf8');
      expect(content).not.toContain('style={{ marginTop: \'1rem\' }}');
      expect(content).not.toContain('style={{ marginBottom: 0 }}');
      expect(content).not.toContain('style={{ color: \'#34D399\'');
      expect(content).not.toContain('style={{ fontSize: \'1.45rem\' }}');
    });
  });
});
