import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PageTitle } from '@/components/PageTitle';
import fs from 'fs';
import path from 'path';

describe('Browser Tab Titles — Page-Specific Titles Architecture', () => {
  it('configures metadata title template in app/layout.tsx', () => {
    const layoutPath = path.join(process.cwd(), 'app', 'layout.tsx');
    const content = fs.readFileSync(layoutPath, 'utf8');

    expect(content).toContain("template: '%s | Verqio'");
  });

  it('renders PageTitle with [Page Name] | Verqio format', () => {
    const markup1 = renderToStaticMarkup(<PageTitle title="Dashboard" />);
    expect(markup1).toBe('<title>Dashboard | Verqio</title>');

    const markup2 = renderToStaticMarkup(<PageTitle title="Project Requests" />);
    expect(markup2).toBe('<title>Project Requests | Verqio</title>');

    const markup3 = renderToStaticMarkup(<PageTitle title="Finance | Verqio" />);
    expect(markup3).toBe('<title>Finance | Verqio</title>');
  });

  it('verifies all dashboard and workspace pages have PageTitle configured', () => {
    const pages = [
      { file: ['app', '(dashboard)', 'dashboard', 'page.tsx'], expectedTitle: 'Dashboard' },
      { file: ['app', '(dashboard)', 'projects', 'page.tsx'], expectedTitle: 'Projects' },
      { file: ['app', '(dashboard)', 'projects', 'completed', 'page.tsx'], expectedTitle: 'Completed Projects' },
      { file: ['app', '(dashboard)', 'projects', '[id]', 'page.tsx'], expectedTitle: 'project?.project_name' },
      { file: ['app', '(dashboard)', 'project-requests', 'page.tsx'], expectedTitle: 'Project Requests' },
      { file: ['app', '(dashboard)', 'finance', 'page.tsx'], expectedTitle: 'Finance' },
      { file: ['app', '(dashboard)', 'files', 'page.tsx'], expectedTitle: 'Files' },
      { file: ['app', '(dashboard)', 'activity', 'page.tsx'], expectedTitle: 'Activity' },
      { file: ['app', '(dashboard)', 'notifications', 'page.tsx'], expectedTitle: 'Notifications' },
      { file: ['app', '(dashboard)', 'settings', 'page.tsx'], expectedTitle: 'Settings' },
      { file: ['app', '(dashboard)', 'start-project', 'page.tsx'], expectedTitle: 'Start Project' },
    ];

    for (const p of pages) {
      const filePath = path.join(process.cwd(), ...p.file);
      const content = fs.readFileSync(filePath, 'utf8');
      expect(content, `${p.file.join('/')} should import PageTitle`).toContain('PageTitle');
      expect(content, `${p.file.join('/')} should render PageTitle with ${p.expectedTitle}`).toContain(p.expectedTitle);
    }
  });

  it('verifies all authentication pages have PageTitle configured', () => {
    const authPages = [
      { file: ['app', '(auth)', 'login', 'page.tsx'], expectedTitle: 'Login' },
      { file: ['app', '(auth)', 'signup', 'page.tsx'], expectedTitle: 'Sign Up' },
      { file: ['app', '(auth)', 'forgot-password', 'page.tsx'], expectedTitle: 'Forgot Password' },
      { file: ['app', '(auth)', 'update-password', 'page.tsx'], expectedTitle: 'Update Password' },
    ];

    for (const p of authPages) {
      const filePath = path.join(process.cwd(), ...p.file);
      const content = fs.readFileSync(filePath, 'utf8');
      expect(content, `${p.file.join('/')} should import PageTitle`).toContain('PageTitle');
      expect(content, `${p.file.join('/')} should render PageTitle with ${p.expectedTitle}`).toContain(p.expectedTitle);
    }
  });

  it('verifies all public client-facing pages have exact specified titles', () => {
    // 1. Public client request submission
    const reqPath = path.join(process.cwd(), 'app', 'request', '[token]', 'page.tsx');
    const reqContent = fs.readFileSync(reqPath, 'utf8');
    expect(reqContent).toContain('Submit Project Brief');
    expect(reqContent).toContain('Request Submitted');

    // 2. Public scope review
    const scopePath = path.join(process.cwd(), 'app', 'scope', '[token]', 'page.tsx');
    const scopeContent = fs.readFileSync(scopePath, 'utf8');
    expect(scopeContent).toContain('Review Project Plan');

    // 3. Public change request review
    const crPath = path.join(process.cwd(), 'app', 'change-request', '[token]', 'page.tsx');
    const crContent = fs.readFileSync(crPath, 'utf8');
    expect(crContent).toContain('Review Change Request');
  });
});
