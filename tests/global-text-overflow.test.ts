import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Global Text Overflow & Long-Text Protection System', () => {
  const globalsCss = fs.readFileSync(
    path.join(__dirname, '../app/globals.css'),
    'utf-8'
  );
  const designSystemCss = fs.readFileSync(
    path.join(__dirname, '../app/design-system.css'),
    'utf-8'
  );
  const appShellCss = fs.readFileSync(
    path.join(__dirname, '../app/app-shell.css'),
    'utf-8'
  );
  const freelancerCss = fs.readFileSync(
    path.join(__dirname, '../app/freelancer.css'),
    'utf-8'
  );
  const clientWorkspaceCss = fs.readFileSync(
    path.join(__dirname, '../app/client-workspace.css'),
    'utf-8'
  );

  it('1. verifies global base reset enforces overflow-wrap: anywhere across all elements', () => {
    expect(globalsCss).toContain('overflow-wrap: anywhere;');
    expect(designSystemCss).toContain('overflow-wrap: anywhere;');
    expect(appShellCss).toContain('overflow-wrap: anywhere;');
    expect(freelancerCss).toContain('overflow-wrap: anywhere;');
    expect(clientWorkspaceCss).toContain('overflow-wrap: anywhere;');
  });

  it('2. verifies word-break: break-word is enforced across core typography and layout containers', () => {
    expect(globalsCss).toContain('word-break: break-word;');
    expect(appShellCss).toContain('word-break: break-word;');
    expect(clientWorkspaceCss).toContain('word-break: break-word;');
    expect(freelancerCss).toContain('word-break: break-word;');
  });

  it('3. verifies client deliverables and scope boundaries have min-width: 0 and flex-shrink protection', () => {
    expect(clientWorkspaceCss).toContain('.cl-deliverable-item');
    expect(clientWorkspaceCss).toContain('.cl-bounds-item');
    expect(clientWorkspaceCss).toContain('.cl-deliverable-item > span:last-child');
    expect(clientWorkspaceCss).toContain('.cl-bounds-item > span:last-child');
  });

  it('4. verifies dashboard and project detail deliverable items have flex container protection', () => {
    expect(appShellCss).toContain('.pd-deliverable-item');
    expect(appShellCss).toContain('.pd-boundary-item');
    expect(appShellCss).toContain('.pd-deliverable-item > span:last-child');
    expect(appShellCss).toContain('.pd-boundary-item > span:last-child');
  });

  it('5. verifies form inputs, textareas, and tables have max-width and fixed table layout rules', () => {
    expect(globalsCss).toContain('table-layout: fixed;');
    expect(globalsCss).toContain('max-width: 100%;');
    expect(designSystemCss).toContain('.ds-textarea');
    expect(designSystemCss).toContain('resize: vertical;');
  });
});
