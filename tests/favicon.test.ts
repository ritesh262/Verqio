import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

vi.mock('next/font/google', () => ({
  Inter: () => ({
    variable: '--font-inter',
  }),
}));

describe('InScope Favicon & Brand Icon Tests', () => {
  it('1. verifies layout metadata specifies the official InScope shield mark in icons config', async () => {
    const layoutContent = fs.readFileSync(path.join(process.cwd(), 'app', 'layout.tsx'), 'utf-8');

    expect(layoutContent).toContain("url: '/verqio-logo.png'");
    expect(layoutContent).toContain("shortcut: '/favicon.ico'");
    expect(layoutContent).toContain("apple: [");
  });

  it('2. verifies favicon and icon assets exist in public/ and app/ directories', () => {
    const publicLogoPath = path.join(process.cwd(), 'public', 'inscope-logo.png');
    const appIconPath = path.join(process.cwd(), 'app', 'icon.png');
    const publicFaviconPath = path.join(process.cwd(), 'public', 'favicon.ico');
    const appFaviconPath = path.join(process.cwd(), 'app', 'favicon.ico');

    expect(fs.existsSync(publicLogoPath)).toBe(true);
    expect(fs.existsSync(appIconPath)).toBe(true);
    expect(fs.existsSync(publicFaviconPath)).toBe(true);
    expect(fs.existsSync(appFaviconPath)).toBe(true);

    const stat = fs.statSync(publicLogoPath);
    expect(stat.size).toBeGreaterThan(1000);
  });
});
