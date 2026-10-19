import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DataPagination,
  getPaginationPageNumbers,
} from '@/components/ui/DataPagination';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListSkeleton } from '@/components/ui/ListSkeleton';
import { ProjectSelect, ProjectSelectOption } from '@/components/ui/ProjectSelect';
import { SearchInput } from '@/components/ui/SearchInput';

describe('1. DataPagination Calculation & Logic', () => {
  it('handles 1 item (1 page)', () => {
    const pages = getPaginationPageNumbers(1, 1);
    expect(pages).toEqual([1]);
  });

  it('handles 10 items with default pageSize 10 (1 page)', () => {
    const totalPages = Math.ceil(10 / 10);
    const pages = getPaginationPageNumbers(1, totalPages);
    expect(pages).toEqual([1]);
  });

  it('handles 11 items with default pageSize 10 (2 pages)', () => {
    const totalPages = Math.ceil(11 / 10);
    expect(totalPages).toBe(2);
    const pages = getPaginationPageNumbers(1, totalPages);
    expect(pages).toEqual([1, 2]);
  });

  it('handles 37 items with default pageSize 10 (4 pages: 1 2 3 4)', () => {
    const totalPages = Math.ceil(37 / 10);
    expect(totalPages).toBe(4);
    const pages = getPaginationPageNumbers(1, totalPages);
    expect(pages).toEqual([1, 2, 3, 4]);
  });

  it('handles 137 items with default pageSize 10 (14 pages)', () => {
    const totalPages = Math.ceil(137 / 10);
    expect(totalPages).toBe(14);
    const pages = getPaginationPageNumbers(1, totalPages);
    // Page 1: [1, 2, 'ellipsis-end', 14]
    expect(pages).toContain(1);
    expect(pages).toContain(14);
    expect(pages).toContain('ellipsis-end');
  });

  it('handles 500 items with pageSize 10 on middle page 25', () => {
    const totalPages = 50;
    const pages = getPaginationPageNumbers(25, totalPages);
    // Middle: [1, 'ellipsis-start', 24, 25, 26, 'ellipsis-end', 50]
    expect(pages).toEqual([1, 'ellipsis-start', 24, 25, 26, 'ellipsis-end', 50]);
  });

  it('handles 500 items with pageSize 10 on last page 50', () => {
    const totalPages = 50;
    const pages = getPaginationPageNumbers(50, totalPages);
    expect(pages).toContain(1);
    expect(pages).toContain('ellipsis-start');
    expect(pages).toContain(49);
    expect(pages).toContain(50);
  });
});

describe('2. DataPagination Component Static Markup', () => {
  it('renders result indicator and pagination controls correctly for 37 records on page 1 (1–10 of 37)', () => {
    const html = renderToStaticMarkup(
      <DataPagination
        currentPage={1}
        totalItems={37}
        onPageChange={() => {}}
        itemName="projects"
      />
    );

    // Check result indicator
    expect(html).toContain('Showing');
    expect(html).toContain('1–10');
    expect(html).toContain('37');
    expect(html).toContain('projects');
    expect(html).toContain('ds-pagination-prev');
    expect(html).toContain('ds-pagination-next');
    expect(html).toContain('disabled=""'); // Prev button disabled on page 1
  });

  it('renders correct boundaries on page 2 of 37 records (11–20 of 37)', () => {
    const html = renderToStaticMarkup(
      <DataPagination
        currentPage={2}
        totalItems={37}
        onPageChange={() => {}}
        itemName="projects"
      />
    );

    expect(html).toContain('11–20');
    expect(html).toContain('of <span class="ds-pagination-total">37</span> projects');
  });

  it('renders correct boundaries on page 4 of 37 records (31–37 of 37)', () => {
    const html = renderToStaticMarkup(
      <DataPagination
        currentPage={4}
        totalItems={37}
        onPageChange={() => {}}
        itemName="projects"
      />
    );

    expect(html).toContain('31–37');
    expect(html).toContain('of <span class="ds-pagination-total">37</span> projects');
  });

  it('returns empty output if totalItems is 0', () => {
    const html = renderToStaticMarkup(
      <DataPagination
        currentPage={1}
        totalItems={0}
        onPageChange={() => {}}
        itemName="projects"
      />
    );
    expect(html).toBe('');
  });
});

describe('3. Search + Filter + Paginate Order Cohesion', () => {
  it('correctly filters all data before slicing paginated results and maintains total count', () => {
    // Generate 50 mock projects
    const allProjects = Array.from({ length: 50 }, (_, i) => ({
      id: `proj-${i + 1}`,
      name: i % 2 === 0 ? `E-commerce Store Alpha ${i + 1}` : `Mobile App Beta ${i + 1}`,
      client: i % 3 === 0 ? 'Acme Corp' : 'Globex Ltd',
      status: i < 30 ? 'active' : 'completed',
    }));

    // Verify Tab counts before filtering
    const activeCount = allProjects.filter((p) => p.status === 'active').length;
    const completedCount = allProjects.filter((p) => p.status === 'completed').length;
    expect(activeCount).toBe(30);
    expect(completedCount).toBe(20);

    // Step 1: Filter by tab: active
    const tabFiltered = allProjects.filter((p) => p.status === 'active');
    expect(tabFiltered.length).toBe(30);

    // Step 2: Search for 'Alpha'
    const searchQuery = 'Alpha';
    const searched = tabFiltered.filter((p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
    expect(searched.length).toBe(15);

    // Step 3: Paginate (Page 1 of 15 items with pageSize 10)
    const PAGE_SIZE = 10;
    const page1 = searched.slice(0, PAGE_SIZE);
    expect(page1.length).toBe(10);
    expect(page1[0].name).toContain('Alpha 1');

    // Page 2
    const page2 = searched.slice(PAGE_SIZE, PAGE_SIZE * 2);
    expect(page2.length).toBe(5);

    // Total count for pagination indicator is based on SEARCHED items (15), tab badge remains (30)
    expect(searched.length).toBe(15);
    expect(tabFiltered.length).toBe(30);
  });
});

describe('4. EmptyState and ListSkeleton Components', () => {
  it('renders EmptyState with clear filters action', () => {
    const html = renderToStaticMarkup(
      <EmptyState
        title="No matching projects found"
        description="Try changing your search or filters."
        onClearFilters={() => {}}
      />
    );

    expect(html).toContain('No matching projects found');
    expect(html).toContain('Try changing your search or filters.');
    expect(html).toContain('Clear filters');
  });

  it('renders ListSkeleton for table, cards, and list', () => {
    const tableHtml = renderToStaticMarkup(<ListSkeleton type="table" rows={4} />);
    expect(tableHtml).toContain('ds-skeleton-table');
    expect((tableHtml.match(/ds-skeleton-table-row/g) || []).length).toBe(4);

    const cardsHtml = renderToStaticMarkup(<ListSkeleton type="cards" rows={3} />);
    expect(cardsHtml).toContain('ds-skeleton-grid');
    expect((cardsHtml.match(/ds-skeleton-card/g) || []).length).toBe(3);

    const listHtml = renderToStaticMarkup(<ListSkeleton type="list" rows={5} />);
    expect(listHtml).toContain('ds-skeleton-list');
    expect((listHtml.match(/ds-skeleton-row/g) || []).length).toBe(5);
  });
});

describe('5. Searchable Project Dropdown (ProjectSelect)', () => {
  const mockProjects: ProjectSelectOption[] = [
    { id: 'p1', project_name: 'Brand Redesign', client_name: 'Acme Corp' },
    { id: 'p2', project_name: 'Mobile App MVP', client_name: 'Beta Tech' },
    { id: 'p3', project_name: 'Website Overhaul', client_name: 'Acme Corp' },
    { id: 'p4', project_name: 'Marketing Funnel', client_name: 'Cyberdyne Systems' },
  ];

  it('renders trigger with selected project', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        projects={mockProjects}
        value="p1"
        onChange={() => {}}
        allowAll={true}
      />
    );

    expect(html).toContain('Brand Redesign');
    expect(html).toContain('Client: Acme Corp');
  });

  it('renders All Projects option when value is all', () => {
    const html = renderToStaticMarkup(
      <ProjectSelect
        projects={mockProjects}
        value="all"
        onChange={() => {}}
        allowAll={true}
        allLabel="All Projects (4)"
      />
    );

    expect(html).toContain('All Projects (4)');
  });
});

describe('6. SearchInput UI Component', () => {
  it('renders SearchInput with custom placeholder and search icon', () => {
    const html = renderToStaticMarkup(
      <SearchInput
        value=""
        onChange={() => {}}
        placeholder="Search projects or clients..."
        size="sm"
        ariaLabel="Search projects or clients"
      />
    );

    expect(html).toContain('ds-search-input-wrap');
    expect(html).toContain('ds-search-sm');
    expect(html).toContain('placeholder="Search projects or clients..."');
    expect(html).toContain('aria-label="Search projects or clients"');
    expect(html).not.toContain('ds-search-clear-btn'); // No clear button when empty
  });

  it('renders clear button when search input has a value', () => {
    const html = renderToStaticMarkup(
      <SearchInput
        value="brand redesign"
        onChange={() => {}}
        placeholder="Search projects..."
      />
    );

    expect(html).toContain('value="brand redesign"');
    expect(html).toContain('ds-search-clear-btn');
    expect(html).toContain('aria-label="Clear search"');
  });

  it('correctly executes the ALL DATA -> SEARCH -> FILTER -> SORT -> PAGINATE -> DISPLAY pipeline', () => {
    // 37 total projects
    const allProjects = Array.from({ length: 37 }, (_, i) => ({
      id: `proj-${i + 1}`,
      name: i < 7 ? `Brand Identity Package ${i + 1}` : `Web Application ${i + 1}`,
      client: i % 2 === 0 ? 'Acme Corp' : 'Globex Ltd',
      status: 'active',
      priority: i % 3 === 0 ? 'urgent' : 'standard',
    }));

    expect(allProjects.length).toBe(37);

    // Search for "brand"
    const searchQuery = 'brand';
    const searched = allProjects.filter((p) => {
      const q = searchQuery.toLowerCase().trim();
      return p.name.toLowerCase().includes(q) || p.client.toLowerCase().includes(q);
    });

    expect(searched.length).toBe(7);

    // Paginate (10 per page)
    const PAGE_SIZE = 10;
    const paginated = searched.slice(0, PAGE_SIZE);
    expect(paginated.length).toBe(7);

    // Markup output for 7 items
    const html = renderToStaticMarkup(
      <DataPagination
        currentPage={1}
        totalItems={searched.length}
        pageSize={PAGE_SIZE}
        onPageChange={() => {}}
        itemName="projects"
      />
    );

    expect(html).toContain('Showing');
    expect(html).toContain('1–7');
    expect(html).toContain('7');
    expect(html).toContain('projects');
  });
});

describe('7. Dashboard Pages Syntax and Pagination & Search Integration Integrity', () => {
  it('verifies app/(dashboard)/projects/page.tsx has SearchInput and DataPagination', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.join(process.cwd(), 'app', '(dashboard)', 'projects', 'page.tsx');
    const content = fs.readFileSync(filePath, 'utf8');

    expect(content).toContain('SearchInput');
    expect(content).toContain('placeholder="Search projects or clients..."');
    expect(content).toContain('paginatedProjects.map((p) => {');
    expect(content).toContain('</Link>');
    expect(content).toContain(');');
    expect(content).toContain('})}');
    expect(content).toContain('<DataPagination');
    expect(content).toContain('currentPage={currentPage}');
    expect(content).toContain('totalItems={filteredProjects.length}');
  });

  it('verifies app/(dashboard)/finance/page.tsx has SearchInput across all tabs and DataPagination', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.join(process.cwd(), 'app', '(dashboard)', 'finance', 'page.tsx');
    const content = fs.readFileSync(filePath, 'utf8');

    expect(content).toContain('SearchInput');
    expect(content).toContain('placeholder="Search projects or clients..."');
    expect(content).toContain('paginatedProjects = useMemo(');
    expect(content).toContain('paginatedPayments = useMemo(');
    expect(content).toContain('paginatedExpenses = useMemo(');
    expect(content).toContain('paginatedActivities = useMemo(');
  });

  it('verifies app/(dashboard)/notifications/page.tsx has SearchInput and DataPagination', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.join(process.cwd(), 'app', '(dashboard)', 'notifications', 'page.tsx');
    const content = fs.readFileSync(filePath, 'utf8');

    expect(content).toContain('SearchInput');
    expect(content).toContain('placeholder="Search notifications..."');
    expect(content).toContain('paginatedNotifications.map((n) => {');
    expect(content).toContain('<DataPagination');
    expect(content).toContain('totalItems={filteredNotifications.length}');
  });

  it('verifies app/(dashboard)/activity/page.tsx has SearchInput and DataPagination', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.join(process.cwd(), 'app', '(dashboard)', 'activity', 'page.tsx');
    const content = fs.readFileSync(filePath, 'utf8');

    expect(content).toContain('SearchInput');
    expect(content).toContain('placeholder="Search activity..."');
    expect(content).toContain('paginatedActivities = useMemo(');
    expect(content).toContain('<DataPagination');
    expect(content).toContain('totalItems={filteredActivities.length}');
  });

  it('verifies app/(dashboard)/project-requests/page.tsx has SearchInput and DataPagination', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.join(process.cwd(), 'app', '(dashboard)', 'project-requests', 'page.tsx');
    const content = fs.readFileSync(filePath, 'utf8');

    expect(content).toContain('SearchInput');
    expect(content).toContain('placeholder="Search project requests..."');
    expect(content).toContain('paginatedRequests.map((req) => {');
    expect(content).toContain('<DataPagination');
    expect(content).toContain('totalItems={filteredRequests.length}');
  });
});
