import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Authenticated Dashboard Back Navigation & Route Safety', () => {
  it('1. verifies AppShell.tsx does NOT hijack popstate back navigation to homepage', () => {
    const appShellPath = path.join(process.cwd(), 'components', 'shell', 'AppShell.tsx');
    const appShellCode = fs.readFileSync(appShellPath, 'utf-8');

    expect(appShellCode).not.toContain("window.location.replace('/');");
    expect(appShellCode).not.toContain("window.addEventListener('popstate'");
  });

  it('2. verifies Sidebar and MobileDrawer navigation links preserve browser history (no forced replace)', () => {
    const sidebarPath = path.join(process.cwd(), 'components', 'shell', 'Sidebar.tsx');
    const sidebarCode = fs.readFileSync(sidebarPath, 'utf-8');

    expect(sidebarCode).not.toContain('href="/projects"\n              replace');
    expect(sidebarCode).not.toContain('href="/project-requests"\n              replace');
    expect(sidebarCode).not.toContain('href="/finance"\n              replace');
    expect(sidebarCode).not.toContain('href="/activity"\n              replace');

    const drawerPath = path.join(process.cwd(), 'components', 'shell', 'MobileDrawer.tsx');
    const drawerCode = fs.readFileSync(drawerPath, 'utf-8');

    expect(drawerCode).not.toContain('href="/projects"\n                replace');
    expect(drawerCode).not.toContain('href="/project-requests"\n                replace');
    expect(drawerCode).not.toContain('href="/finance"\n                replace');
  });

  it('3. verifies Project Details page supports smart in-app back navigation', () => {
    const projectDetailPath = path.join(process.cwd(), 'app', '(dashboard)', 'projects', '[id]', 'page.tsx');
    const projectDetailCode = fs.readFileSync(projectDetailPath, 'utf-8');

    expect(projectDetailCode).toContain('router.back();');
    expect(projectDetailCode).toContain("router.push('/projects');");
  });

  it('4. verifies only dashboard layout mounts AppShell (scoping authenticated shell)', () => {
    const dashLayoutPath = path.join(process.cwd(), 'app', '(dashboard)', 'layout.tsx');
    const dashLayoutCode = fs.readFileSync(dashLayoutPath, 'utf-8');

    expect(dashLayoutCode).toContain('<AppShell');

    const rootLayoutPath = path.join(process.cwd(), 'app', 'layout.tsx');
    const rootLayoutCode = fs.readFileSync(rootLayoutPath, 'utf-8');

    expect(rootLayoutCode).not.toContain('<AppShell');
  });
});

