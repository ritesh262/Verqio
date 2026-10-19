import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectActions } from '@/components/freelancer/ProjectActions';

describe('ProjectActions UI Component Regression Tests', () => {
  const defaultProps = {
    onRefresh: vi.fn(),
    onCopyLink: vi.fn(),
    previewUrl: '/scope/test-token',
    onDownloadPDF: vi.fn(),
    onOpenRevise: vi.fn(),
    onOpenNewCR: vi.fn(),
    onOpenComplete: vi.fn(),
    onDeleteProject: vi.fn(),
  };

  function extractButtonLabels(html: string): string[] {
    const regex = /<(?:button|a)[^>]*>(?:<[^>]+>)*\s*([^<]+?)\s*(?:<[^>]+>)*<\/(?:button|a)>/gi;
    const labels: string[] = [];
    let match;
    while ((match = regex.exec(html)) !== null) {
      const clean = match[1].trim();
      if (clean && !labels.includes(clean)) {
        labels.push(clean);
      }
    }
    return labels;
  }

  it('preserves exact required button order in unapproved state', () => {
    const html = renderToStaticMarkup(
      <ProjectActions
        {...defaultProps}
        canEditScope={true}
        canCreateCR={true}
        canMarkComplete={false}
      />
    );

    // Verify ordering in rendered HTML
    const refreshIndex = html.indexOf('Refresh');
    const copyLinkIndex = html.indexOf('Copy Client Link');
    const previewIndex = html.indexOf('Preview Client Page');
    const pdfIndex = html.indexOf('PDF Export');
    const editScopeIndex = html.indexOf('Edit Scope');
    const newCRIndex = html.indexOf('New Change Request');
    const deleteIndex = html.indexOf('Delete Project');

    expect(refreshIndex).toBeGreaterThan(-1);
    expect(copyLinkIndex).toBeGreaterThan(refreshIndex);
    expect(previewIndex).toBeGreaterThan(copyLinkIndex);
    expect(pdfIndex).toBeGreaterThan(previewIndex);
    expect(editScopeIndex).toBeGreaterThan(pdfIndex);
    expect(newCRIndex).toBeGreaterThan(editScopeIndex);
    expect(deleteIndex).toBeGreaterThan(newCRIndex);
  });

  it('preserves exact required button order in approved state', () => {
    const html = renderToStaticMarkup(
      <ProjectActions
        {...defaultProps}
        canEditScope={false}
        canCreateCR={true}
        canMarkComplete={true}
      />
    );

    const refreshIndex = html.indexOf('Refresh');
    const copyLinkIndex = html.indexOf('Copy Client Link');
    const previewIndex = html.indexOf('Preview Client Page');
    const pdfIndex = html.indexOf('PDF Export');
    const newCRIndex = html.indexOf('New Change Request');
    const markCompleteIndex = html.indexOf('Mark Project Complete');
    const deleteIndex = html.indexOf('Delete Project');

    expect(refreshIndex).toBeGreaterThan(-1);
    expect(copyLinkIndex).toBeGreaterThan(refreshIndex);
    expect(previewIndex).toBeGreaterThan(copyLinkIndex);
    expect(pdfIndex).toBeGreaterThan(previewIndex);
    expect(newCRIndex).toBeGreaterThan(pdfIndex);
    expect(markCompleteIndex).toBeGreaterThan(newCRIndex);
    expect(deleteIndex).toBeGreaterThan(markCompleteIndex);
  });

  it('preserves exact required button order when scope is declined', () => {
    const html = renderToStaticMarkup(
      <ProjectActions
        {...defaultProps}
        canEditScope={true}
        isDeclined={true}
        canCreateCR={true}
        canMarkComplete={false}
      />
    );

    const refreshIndex = html.indexOf('Refresh');
    const copyLinkIndex = html.indexOf('Copy Client Link');
    const previewIndex = html.indexOf('Preview Client Page');
    const pdfIndex = html.indexOf('PDF Export');
    const reviseIndex = html.indexOf('Revise &amp; Resend') !== -1 ? html.indexOf('Revise &amp; Resend') : html.indexOf('Revise & Resend');
    const newCRIndex = html.indexOf('New Change Request');
    const deleteIndex = html.indexOf('Delete Project');

    expect(refreshIndex).toBeGreaterThan(-1);
    expect(copyLinkIndex).toBeGreaterThan(refreshIndex);
    expect(previewIndex).toBeGreaterThan(copyLinkIndex);
    expect(pdfIndex).toBeGreaterThan(previewIndex);
    expect(reviseIndex).toBeGreaterThan(pdfIndex);
    expect(newCRIndex).toBeGreaterThan(reviseIndex);
    expect(deleteIndex).toBeGreaterThan(newCRIndex);
  });

  it('preserves exact required button order in completed state', () => {
    const html = renderToStaticMarkup(
      <ProjectActions
        {...defaultProps}
        canEditScope={false}
        canCreateCR={false}
        canMarkComplete={false}
      />
    );

    const refreshIndex = html.indexOf('Refresh');
    const copyLinkIndex = html.indexOf('Copy Client Link');
    const previewIndex = html.indexOf('Preview Client Page');
    const pdfIndex = html.indexOf('PDF Export');
    const deleteIndex = html.indexOf('Delete Project');

    expect(refreshIndex).toBeGreaterThan(-1);
    expect(copyLinkIndex).toBeGreaterThan(refreshIndex);
    expect(previewIndex).toBeGreaterThan(copyLinkIndex);
    expect(pdfIndex).toBeGreaterThan(previewIndex);
    expect(deleteIndex).toBeGreaterThan(pdfIndex);
    expect(html.indexOf('Edit Scope')).toBe(-1);
    expect(html.indexOf('New Change Request')).toBe(-1);
    expect(html.indexOf('Mark Project Complete')).toBe(-1);
  });
});
