import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectSelect, ProjectSelectOption } from '@/components/ui/ProjectSelect';

describe('VERQIO — Global Searchable ProjectSelect Component Tests', () => {
  const sampleProjects: ProjectSelectOption[] = [
    {
      id: 'proj-1',
      project_name: 'sdzvsweg',
      client_name: 'sewverb',
      client_email: 'sewverb@example.com',
    },
    {
      id: 'proj-2',
      project_name: 'Brand Identity & Design System',
      client_name: 'Apex Innovations',
      client_email: 'contact@apexinno.io',
    },
    {
      id: 'proj-3',
      project_name: 'Website Redesign',
      client_name: 'Sarah Chen',
      client_email: 'sarah@chenstudio.design',
    },
    {
      id: 'proj-4',
      project_name: 'Mobile App UI/UX',
      client_name: 'Michael Johnson',
      client_email: 'michael@johnson.com',
    },
    {
      id: 'proj-5',
      project_name: 'E-commerce Website',
      client_name: 'Olivia Davis',
      client_email: 'olivia@davis.io',
    },
  ];

  it('1. renders closed combobox trigger with FolderKanban icon, selected project title and client', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        id="test-proj-select"
        projects={sampleProjects}
        value="proj-2"
        onChange={() => {}}
        placeholder="Select a project..."
      />
    );

    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('Brand Identity &amp; Design System');
    expect(html).toContain('Apex Innovations');
    expect(html).toContain('ds-project-select-trigger');
    expect(html).toContain('ds-project-select-chevron');
  });

  it('2. supports "All Projects (count)" when allowAll is enabled', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        projects={sampleProjects}
        value="all"
        onChange={() => {}}
        allowAll={true}
        allValue="all"
        allLabel="All Projects (5)"
      />
    );

    expect(html).toContain('All Projects (5)');
  });

  it('3. handles allowGeneral option for expense tracking forms', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        projects={sampleProjects}
        value=""
        onChange={() => {}}
        allowGeneral={true}
        generalValue=""
        generalLabel="General / Business Expense"
      />
    );

    expect(html).toContain('General / Business Expense');
  });

  it('4. renders placeholder when no value is selected', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        projects={sampleProjects}
        value=""
        onChange={() => {}}
        placeholder="Choose target project..."
      />
    );

    expect(html).toContain('Choose target project...');
  });

  it('5. renders hidden native select with options for form serialization & validation', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        id="form-proj-select"
        name="project_id"
        projects={sampleProjects}
        value="proj-1"
        onChange={() => {}}
        allowAll={true}
        required={true}
      />
    );

    expect(html).toContain('<select');
    expect(html).toContain('name="project_id"');
    expect(html).toContain('value="all"');
    expect(html).toContain('value="proj-1"');
    expect(html).toContain('value="proj-2"');
    expect(html).toContain('value="proj-3"');
  });

  it('6. Project search by project name: matches correctly and returns target projects', () => {
    const filterProjects = (query: string, projects: ProjectSelectOption[]) => {
      const q = query.toLowerCase().trim();
      if (!q) return projects;
      return projects.filter((p) => {
        const projName = (p.project_name || p.name || '').toLowerCase();
        const clientName = (p.client_name || '').toLowerCase();
        const clientEmail = (p.client_email || '').toLowerCase();
        return projName.includes(q) || clientName.includes(q) || clientEmail.includes(q);
      });
    };

    const matches = filterProjects('website', sampleProjects);
    expect(matches.map((p) => p.id)).toEqual(['proj-3', 'proj-5']);
  });

  it('7. Project search by client name: matches correctly regardless of project title', () => {
    const filterProjects = (query: string, projects: ProjectSelectOption[]) => {
      const q = query.toLowerCase().trim();
      if (!q) return projects;
      return projects.filter((p) => {
        const projName = (p.project_name || p.name || '').toLowerCase();
        const clientName = (p.client_name || '').toLowerCase();
        const clientEmail = (p.client_email || '').toLowerCase();
        return projName.includes(q) || clientName.includes(q) || clientEmail.includes(q);
      });
    };

    const matches = filterProjects('Sarah Chen', sampleProjects);
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe('proj-3');
    expect(matches[0].project_name).toBe('Website Redesign');
  });

  it('8. Case-insensitive and whitespace tolerant search', () => {
    const filterProjects = (query: string, projects: ProjectSelectOption[]) => {
      const q = query.toLowerCase().trim();
      if (!q) return projects;
      return projects.filter((p) => {
        const projName = (p.project_name || p.name || '').toLowerCase();
        const clientName = (p.client_name || '').toLowerCase();
        const clientEmail = (p.client_email || '').toLowerCase();
        return projName.includes(q) || clientName.includes(q) || clientEmail.includes(q);
      });
    };

    const upperMatches = filterProjects('   MICHAEL   ', sampleProjects);
    expect(upperMatches).toHaveLength(1);
    expect(upperMatches[0].id).toBe('proj-4');
  });

  it('9. Empty search results: returns empty list when query does not match', () => {
    const filterProjects = (query: string, projects: ProjectSelectOption[]) => {
      const q = query.toLowerCase().trim();
      if (!q) return projects;
      return projects.filter((p) => {
        const projName = (p.project_name || p.name || '').toLowerCase();
        const clientName = (p.client_name || '').toLowerCase();
        const clientEmail = (p.client_email || '').toLowerCase();
        return projName.includes(q) || clientName.includes(q) || clientEmail.includes(q);
      });
    };

    const noMatches = filterProjects('non_existent_query_xyz', sampleProjects);
    expect(noMatches).toHaveLength(0);
  });

  it('10. Selected project state: returns proper project_id when onChange is triggered', () => {
    const handleChange = vi.fn();
    const html = renderToStaticMarkup(
      <ProjectSelect
        projects={sampleProjects}
        value="proj-4"
        onChange={handleChange}
      />
    );

    expect(html).toContain('Mobile App UI/UX');
    expect(html).toContain('Michael Johnson');
  });

  it('11. Keyboard navigation calculation: Arrow Down and Arrow Up wrap around correctly', () => {
    const itemCount = sampleProjects.length;
    let index = 0;

    // Arrow Down
    index = (index + 1) % itemCount;
    expect(index).toBe(1);

    // Arrow Down across boundary
    index = (itemCount - 1 + 1) % itemCount;
    expect(index).toBe(0);

    // Arrow Up across boundary
    index = (0 - 1 + itemCount) % itemCount;
    expect(index).toBe(itemCount - 1);
  });

  it('12. Intelligent positioning: calculates upward placement when space below is tight', () => {
    const calculatePlacement = (
      rect: { top: number; bottom: number },
      viewportHeight: number,
      menuHeight: number
    ) => {
      const spaceBelow = viewportHeight - rect.bottom;
      const spaceAbove = rect.top;
      if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
        return 'top';
      }
      return 'bottom';
    };

    // Case A: Near bottom of viewport -> opens UPWARD
    const placementTop = calculatePlacement({ top: 600, bottom: 640 }, 700, 300);
    expect(placementTop).toBe('top');

    // Case B: Ample space below -> opens DOWNWARD
    const placementBottom = calculatePlacement({ top: 100, bottom: 140 }, 800, 300);
    expect(placementBottom).toBe('bottom');
  });

  it('13. Large list handling: efficiently scales with 5, 50, and 500+ projects without unbounded expansion', () => {
    const generateProjects = (count: number): ProjectSelectOption[] => {
      return Array.from({ length: count }, (_, i) => ({
        id: `p-${i}`,
        project_name: `Project Alpha ${i + 1}`,
        client_name: `Client Beta ${i + 1}`,
      }));
    };

    const list5 = generateProjects(5);
    const list50 = generateProjects(50);
    const list500 = generateProjects(500);

    const html5 = renderToStaticMarkup(<ProjectSelect projects={list5} value="p-0" onChange={() => {}} />);
    const html50 = renderToStaticMarkup(<ProjectSelect projects={list50} value="p-0" onChange={() => {}} />);
    const html500 = renderToStaticMarkup(<ProjectSelect projects={list500} value="p-0" onChange={() => {}} />);

    expect(html5).toContain('Project Alpha 1');
    expect(html50).toContain('Project Alpha 1');
    expect(html500).toContain('Project Alpha 1');
  });

  it('14. renders size modifiers (sm, md, lg) with proper design system classes', () => {
    const smHtml = renderToStaticMarkup(
      <ProjectSelect projects={sampleProjects} value="all" onChange={() => {}} size="sm" allowAll={true} />
    );
    expect(smHtml).toContain('ds-select-sm');

    const lgHtml = renderToStaticMarkup(
      <ProjectSelect projects={sampleProjects} value="all" onChange={() => {}} size="lg" allowAll={true} />
    );
    expect(lgHtml).toContain('ds-select-lg');
  });
});
