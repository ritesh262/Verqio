import { jsPDF } from 'jspdf';

export interface PDFScopeData {
  projectName: string;
  clientName: string;
  clientEmail?: string;
  freelancerName: string;
  freelancerEmail?: string;
  currency: string;
  price: number;
  totalValue: number;
  deadline?: string;
  revisionRounds: number;
  additionalRate?: number;
  scopeStatus: string;
  approvedAt?: string;
  approvedByName?: string;
  approvedByEmail?: string;
  completedAt?: string;
  deliverables: string[];
  included: string[];
  excluded: string[];
  changeRequests?: Array<{
    requestNumber: number;
    title: string;
    description: string;
    additionalPrice: number;
    additionalDays: number;
    status: string;
    approvedAt?: string;
  }>;
}

// Helper to draw clean vector checkmark in jsPDF (avoids font encoding issues with unicode ✓)
function drawCheckmarkIcon(doc: jsPDF, x: number, y: number, color = [16, 185, 129]) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(0.4);
  doc.line(x, y - 0.4, x + 0.9, y + 0.8);
  doc.line(x + 0.9, y + 0.8, x + 2.5, y - 1.6);
}

// Helper to draw clean vector cross in jsPDF (avoids font encoding issues with unicode ×)
function drawCrossIcon(doc: jsPDF, x: number, y: number, color = [239, 68, 68]) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(0.4);
  doc.line(x, y - 1.4, x + 2.0, y + 0.6);
  doc.line(x + 2.0, y - 1.4, x, y + 0.6);
}

export function generateScopePDF(data: PDFScopeData): Uint8Array {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const margin = 20;
  const pageWidth = 210;
  const contentWidth = pageWidth - margin * 2; // 170mm
  let y = 20;

  const currencySymbols: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    CAD: '$',
    AUD: '$',
    INR: 'Rs.',
  };
  const sym = currencySymbols[data.currency] || '$';

  // 1. BRAND HEADER
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text('Verqio', margin, y);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text('OFFICIAL PROJECT AGREEMENT', margin, y + 6);

  // Document Timestamp
  const nowStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  doc.text(`Generated: ${nowStr}`, pageWidth - margin, y + 6, { align: 'right' });

  y += 16;
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // 2. PROJECT OVERVIEW SUMMARY
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(data.projectName, contentWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 6 + 2;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Client: ${data.clientName} ${data.clientEmail ? `(${data.clientEmail})` : ''}`, margin, y);
  y += 5;
  doc.text(`Freelancer: ${data.freelancerName}`, margin, y);
  y += 8;

  // Price & Terms Table Box
  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.roundedRect(margin, y, contentWidth, 20, 2, 2, 'F');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('AGREED PRICE', margin + 8, y + 6);
  doc.text('DEADLINE', margin + 68, y + 6);
  doc.text('REVISION ROUNDS', margin + 124, y + 6);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`${sym}${data.price.toLocaleString()}`, margin + 8, y + 14);
  doc.text(data.deadline || 'Flexible', margin + 68, y + 14);
  doc.text(`${data.revisionRounds} rounds`, margin + 124, y + 14);

  y += 26;

  // 3. APPROVAL STATUS BADGE
  if (data.scopeStatus === 'scope_approved' && data.approvedAt) {
    doc.setFillColor(236, 253, 245); // #ECFDF5
    doc.setDrawColor(167, 243, 208); // #A7F3D0
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'FD');

    drawCheckmarkIcon(doc, margin + 6, y + 5.5, [6, 95, 70]);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70); // #065F46
    doc.text('PROJECT PLAN FORMALLY APPROVED', margin + 10.5, y + 5.5);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    const approvedDate = new Date(data.approvedAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    doc.text(`Approved by ${data.approvedByName || data.clientName} on ${approvedDate}`, margin + 6, y + 10.5);
    y += 19;
  }

  // 4. DELIVERABLES
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('DELIVERABLES', margin, y);
  y += 5.5;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  for (const item of data.deliverables) {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    const lines = doc.splitTextToSize(item, contentWidth - 8);
    doc.text('•', margin + 2, y);
    doc.text(lines, margin + 6, y);
    y += lines.length * 4.5 + 1;
  }
  y += 4;

  // 5. INCLUDED VS NOT INCLUDED (TWO BALANCED, NON-OVERLAPPING COLUMNS)
  const columnGap = 8;
  const colWidth = (contentWidth - columnGap) / 2; // 81mm
  const usableTextWidth = colWidth - 6; // 75mm text width inside column
  const col1X = margin;
  const col2X = margin + colWidth + columnGap;

  if (y > 230) {
    doc.addPage();
    y = 20;
  }

  const startSectionY = y;

  // Column 1: WHAT IS INCLUDED
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(16, 185, 129); // Green #10B981
  doc.text('WHAT IS INCLUDED', col1X, y);
  let y1 = y + 5.5;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  for (const item of data.included) {
    if (y1 > 270) {
      doc.addPage();
      y1 = 20;
    }
    const lines = doc.splitTextToSize(item, usableTextWidth);
    drawCheckmarkIcon(doc, col1X, y1);
    doc.text(lines, col1X + 4.5, y1);
    y1 += lines.length * 4.0 + 1.5;
  }

  // Column 2: WHAT IS NOT INCLUDED
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(239, 68, 68); // Red #EF4444
  doc.text('WHAT IS NOT INCLUDED (BOUNDARIES)', col2X, startSectionY);
  let y2 = startSectionY + 5.5;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  for (const item of data.excluded) {
    if (y2 > 270) {
      doc.addPage();
      y2 = 20;
    }
    const lines = doc.splitTextToSize(item, usableTextWidth);
    drawCrossIcon(doc, col2X, y2);
    doc.text(lines, col2X + 4.5, y2);
    y2 += lines.length * 4.0 + 1.5;
  }

  y = Math.max(y1, y2) + 4;

  // 6. APPROVED CHANGE REQUESTS (If any)
  const approvedCRs = data.changeRequests?.filter((cr) => cr.status === 'approved') || [];
  if (approvedCRs.length > 0) {
    if (y > 230) {
      doc.addPage();
      y = 20;
    }

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('APPROVED CHANGE REQUESTS', margin, y);
    y += 5.5;

    for (const cr of approvedCRs) {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(margin, y, contentWidth, 12, 1.5, 1.5, 'F');

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(`CR #${cr.requestNumber}: ${cr.description}`, margin + 4, y + 4.5);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(16, 185, 129);
      doc.text(`+${sym}${cr.additionalPrice.toLocaleString()} (+${cr.additionalDays} days)`, margin + 4, y + 9);

      y += 15;
    }

    // Grand Total Row
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`New Total Project Value: ${sym}${data.totalValue.toLocaleString()}`, margin, y);
    y += 8;
  }

  // 7. FOOTER LEGAL TERMS
  if (y > 260) {
    doc.addPage();
    y = 20;
  }
  y = Math.max(y, 260);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4.5;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184); // #94A3B8
  const legalText =
    'This document defines the binding baseline project deliverables. Any additional requests, revisions beyond the specified cap, or feature modifications requested by the client shall be handled formally via Verqio Change Requests prior to implementation.';
  const splitText = doc.splitTextToSize(legalText, contentWidth);
  doc.text(splitText, margin, y);

  return new Uint8Array(doc.output('arraybuffer'));
}
