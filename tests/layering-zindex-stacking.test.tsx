import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Modal } from '@/components/ui/Modal';
import { Tooltip } from '@/components/ui/Tooltip';
import { Popover } from '@/components/ui/Popover';
import { ToastProvider } from '@/components/ToastContext';
import fs from 'fs';
import path from 'path';

describe('Global Layering and Z-Index Stacking Architecture', () => {
  it('defines an ordered, non-colliding z-index scale in app/design-system.css', () => {
    const cssPath = path.join(process.cwd(), 'app', 'design-system.css');
    const cssContent = fs.readFileSync(cssPath, 'utf8');

    const expectedTokens = [
      '--ds-z-base',
      '--ds-z-elevated',
      '--ds-z-sticky',
      '--ds-z-dropdown',
      '--ds-z-drawer-backdrop',
      '--ds-z-drawer',
      '--ds-z-modal-backdrop',
      '--ds-z-modal',
      '--ds-z-nested-backdrop',
      '--ds-z-nested-modal',
      '--ds-z-popover-modal',
      '--ds-z-tooltip',
      '--ds-z-toast',
    ];

    const values: Record<string, number> = {};
    for (const token of expectedTokens) {
      const regex = new RegExp(`${token}:\\s*(\\d+)`);
      const match = cssContent.match(regex);
      expect(match, `Token ${token} should be defined in design-system.css`).not.toBeNull();
      values[token] = parseInt(match![1], 10);
    }

    // Verify strict hierarchy:
    // Base < Sticky < Dropdowns < Drawer Backdrop < Drawer < Modal Backdrop < Modal < Nested Modal < Popovers in Modal < Tooltips/Info dialogues < Toasts
    expect(values['--ds-z-base']).toBeLessThan(values['--ds-z-sticky']);
    expect(values['--ds-z-sticky']).toBeLessThan(values['--ds-z-dropdown']);
    expect(values['--ds-z-dropdown']).toBeLessThan(values['--ds-z-drawer-backdrop']);
    expect(values['--ds-z-drawer-backdrop']).toBeLessThan(values['--ds-z-drawer']);
    expect(values['--ds-z-drawer']).toBeLessThan(values['--ds-z-modal-backdrop']);
    expect(values['--ds-z-modal-backdrop']).toBeLessThan(values['--ds-z-modal']);
    expect(values['--ds-z-modal']).toBeLessThan(values['--ds-z-nested-backdrop']);
    expect(values['--ds-z-nested-backdrop']).toBeLessThan(values['--ds-z-nested-modal']);
    expect(values['--ds-z-nested-modal']).toBeLessThan(values['--ds-z-popover-modal']);
    expect(values['--ds-z-popover-modal']).toBeLessThan(values['--ds-z-tooltip']);
    expect(values['--ds-z-tooltip']).toBeLessThan(values['--ds-z-toast']);
  });

  it('defines the same stacking tokens in app/globals.css and public/styles.css', () => {
    const globalsCss = fs.readFileSync(path.join(process.cwd(), 'app', 'globals.css'), 'utf8');
    const publicCss = fs.readFileSync(path.join(process.cwd(), 'public', 'styles.css'), 'utf8');

    expect(globalsCss).toContain('--ds-z-modal-backdrop: 1000;');
    expect(globalsCss).toContain('--ds-z-modal: 1050;');
    expect(globalsCss).toContain('--ds-z-tooltip: 1300;');
    expect(globalsCss).toContain('--ds-z-toast: 1400;');

    expect(publicCss).toContain('--ds-z-modal-backdrop: 1000;');
    expect(publicCss).toContain('--ds-z-tooltip: 1300;');
    expect(publicCss).toContain('--ds-z-toast: 1400;');
  });

  it('applies --ds-z-modal-backdrop to .ds-modal-backdrop and .modal-backdrop', () => {
    const dsCss = fs.readFileSync(path.join(process.cwd(), 'app', 'design-system.css'), 'utf8');
    const globalsCss = fs.readFileSync(path.join(process.cwd(), 'app', 'globals.css'), 'utf8');

    expect(dsCss).toMatch(/\.ds-modal-backdrop\s*\{[^}]*z-index:\s*var\(--ds-z-modal-backdrop,\s*1000\)/);
    expect(globalsCss).toMatch(/\.modal-backdrop\s*\{[^}]*z-index:\s*var\(--ds-z-modal-backdrop,\s*1000\)/);
  });

  it('applies --ds-z-toast to .toast-container in globals.css and public/styles.css', () => {
    const globalsCss = fs.readFileSync(path.join(process.cwd(), 'app', 'globals.css'), 'utf8');
    const publicCss = fs.readFileSync(path.join(process.cwd(), 'public', 'styles.css'), 'utf8');

    expect(globalsCss).toMatch(/\.toast-container\s*\{[^}]*z-index:\s*var\(--ds-z-toast,\s*1400\)/);
    expect(publicCss).toMatch(/\.toast-container\s*\{[^}]*z-index:\s*var\(--ds-z-toast,\s*1400\)/);
  });

  it('applies --ds-z-tooltip to .ds-tooltip-popup and .ds-popover-panel', () => {
    const dsCss = fs.readFileSync(path.join(process.cwd(), 'app', 'design-system.css'), 'utf8');

    expect(dsCss).toMatch(/\.ds-tooltip-popup\s*\{[^}]*z-index:\s*var\(--ds-z-tooltip,\s*1300\)/);
    expect(dsCss).toMatch(/\.ds-popover-panel\s*\{[^}]*z-index:\s*var\(--ds-z-tooltip,\s*1300\)/);
  });

  it('renders Modal markup cleanly with ds-modal-backdrop and ds-modal-container', () => {
    const html = renderToStaticMarkup(
      <Modal isOpen={true} onClose={() => {}} title="Test Modal" subtitle="Modal Subtitle">
        <p>Modal Body Content</p>
      </Modal>
    );

    expect(html).toContain('ds-modal-backdrop');
    expect(html).toContain('ds-modal-container');
    expect(html).toContain('Test Modal');
    expect(html).toContain('Modal Subtitle');
    expect(html).toContain('Modal Body Content');
  });

  it('renders Tooltip trigger markup cleanly', () => {
    const html = renderToStaticMarkup(
      <Tooltip content="Helper information">
        <button type="button">Trigger</button>
      </Tooltip>
    );

    expect(html).toContain('<button');
    expect(html).toContain('Trigger');
  });

  it('renders Popover trigger markup cleanly', () => {
    const html = renderToStaticMarkup(
      <Popover content={<div>Popover panel body</div>}>
        <button type="button">Open Popover</button>
      </Popover>
    );

    expect(html).toContain('<button');
    expect(html).toContain('Open Popover');
  });

  it('renders ToastProvider markup with toast container', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <div>Application content</div>
      </ToastProvider>
    );

    expect(html).toContain('Application content');
    expect(html).toContain('toast-container');
  });
});
