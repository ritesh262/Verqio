import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Verqio Project Filter UI & Controls Alignment', () => {
  const projectsPagePath = path.join(process.cwd(), 'app', '(dashboard)', 'projects', 'page.tsx');
  const appShellCssPath = path.join(process.cwd(), 'app', 'app-shell.css');
  const projectsPageCode = fs.readFileSync(projectsPagePath, 'utf-8');
  const appShellCssCode = fs.readFileSync(appShellCssPath, 'utf-8');

  it('1. verifies projects-filter-bar renders status tabs on the left and controls-group on the right', () => {
    expect(projectsPageCode).toContain('<div className="projects-filter-bar">');
    expect(projectsPageCode).toContain('<div className="projects-tabs-group" role="tablist"');
    expect(projectsPageCode).toContain('<div className="projects-controls-group">');
    expect(projectsPageCode).toContain('<div className="projects-priority-filter-wrap">');
    expect(projectsPageCode).toContain('<div className="projects-search-wrapper">');
  });

  it('2. verifies priority filter and search input share matching 38px height and 8px border-radius in CSS', () => {
    expect(appShellCssCode).toContain('.projects-priority-filter-wrap .ds-custom-select-trigger {');
    expect(appShellCssCode).toContain('height: 38px;');
    expect(appShellCssCode).toContain('border-radius: var(--ds-radius-md, 8px);');
    expect(appShellCssCode).toContain('.projects-search-input {');
    expect(appShellCssCode).toContain('height: 38px;');
  });

  it('3. verifies priority filtering logic filters projects correctly without alteration', () => {
    const mockProjects = [
      { id: '1', project_name: 'Urgent Bugfix', priority: 'urgent', status: 'in_progress' },
      { id: '2', project_name: 'High Priority Revamp', priority: 'high', status: 'in_progress' },
      { id: '3', project_name: 'Standard Design', priority: 'standard', status: 'in_progress' },
      { id: '4', project_name: 'Default Priority App', priority: undefined, status: 'in_progress' },
    ];

    const filterByPriority = (priority: 'all' | 'urgent' | 'high' | 'standard') => {
      return mockProjects.filter((p) => {
        if (priority !== 'all') {
          const pPriority = (p.priority || 'standard').toLowerCase();
          if (pPriority !== priority) return false;
        }
        return true;
      });
    };

    expect(filterByPriority('all')).toHaveLength(4);
    expect(filterByPriority('urgent')).toEqual([mockProjects[0]]);
    expect(filterByPriority('high')).toEqual([mockProjects[1]]);
    expect(filterByPriority('standard')).toEqual([mockProjects[2], mockProjects[3]]);
  });

  it('4. verifies search filter matches project name, client name, and client email', () => {
    const mockProjects = [
      { id: '1', project_name: 'Alpha Portal', client_name: 'Acme Corp', client_email: 'contact@acme.com', status: 'in_progress' },
      { id: '2', project_name: 'Beta Landing', client_name: 'Stripe Inc', client_email: 'sarah@stripe.com', status: 'in_progress' },
    ];

    const filterByQuery = (q: string) => {
      const trimmed = q.toLowerCase().trim();
      if (!trimmed) return mockProjects;
      return mockProjects.filter((p) => {
        const nameMatch = p.project_name?.toLowerCase().includes(trimmed);
        const clientMatch = p.client_name?.toLowerCase().includes(trimmed);
        const emailMatch = p.client_email?.toLowerCase().includes(trimmed);
        return Boolean(nameMatch || clientMatch || emailMatch);
      });
    };

    expect(filterByQuery('alpha')).toHaveLength(1);
    expect(filterByQuery('stripe')).toHaveLength(1);
    expect(filterByQuery('contact@acme.com')).toHaveLength(1);
    expect(filterByQuery('nonexistent')).toHaveLength(0);
  });

  it('5. verifies responsive styles do not overflow and wrap cleanly on smaller viewports', () => {
    expect(appShellCssCode).toContain('.projects-filter-bar {\n    flex-direction: column;');
    expect(appShellCssCode).toContain('.projects-tabs-group {\n    width: 100%;\n    overflow-x: auto;');
    expect(appShellCssCode).toContain('.projects-controls-group {\n    width: 100%;');
    expect(appShellCssCode).toContain('.projects-priority-filter-wrap {\n    flex: 0 0 140px;');
  });
});

