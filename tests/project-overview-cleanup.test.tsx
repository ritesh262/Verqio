import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Project Overview Cleanup — Remove Scope & Deliverables Overview Card', () => {
  it('confirms "Scope & Deliverables Overview" is completely removed from page.tsx', () => {
    const projectWorkspacePath = path.join(
      process.cwd(),
      'app',
      '(dashboard)',
      'projects',
      '[id]',
      'page.tsx'
    );
    const content = fs.readFileSync(projectWorkspacePath, 'utf8');

    expect(content).not.toContain('Scope & Deliverables Overview');
  });

  it('confirms the Overview tab contains Client Workspace Link, Attachments, and Recent Activity in a balanced layout', () => {
    const projectWorkspacePath = path.join(
      process.cwd(),
      'app',
      '(dashboard)',
      'projects',
      '[id]',
      'page.tsx'
    );
    const content = fs.readFileSync(projectWorkspacePath, 'utf8');

    expect(content).toContain('Client Workspace Link');
    expect(content).toContain('ProjectFilesSummary');
    expect(content).toContain('Recent Activity');
    expect(content).toContain('pd-attention-card');
  });

  it('confirms the dedicated Scope tab remains fully intact with all deliverables and scope management', () => {
    const projectWorkspacePath = path.join(
      process.cwd(),
      'app',
      '(dashboard)',
      'projects',
      '[id]',
      'page.tsx'
    );
    const content = fs.readFileSync(projectWorkspacePath, 'utf8');

    // Dedicated Scope Tab
    expect(content).toContain("activeTab === 'scope'");
    expect(content).toContain('Scope Specifications & Key Deliverables');
    expect(content).toContain('Key Deliverables');
    expect(content).toContain('What is Included');
    expect(content).toContain('What is Excluded');
    expect(content).toContain('Revision Rounds:');
  });

  it('confirms .pd-two-col in app-shell.css is configured for a balanced 2-column layout', () => {
    const cssPath = path.join(process.cwd(), 'app', 'app-shell.css');
    const cssContent = fs.readFileSync(cssPath, 'utf8');

    expect(cssContent).toContain('.pd-two-col {');
    expect(cssContent).toContain('repeat(2, minmax(0, 1fr))');
  });
});
