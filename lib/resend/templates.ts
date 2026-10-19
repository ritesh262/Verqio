interface BaseEmailLayoutProps {
  previewText: string;
  badgeLabel?: string;
  badgeType?: 'emerald' | 'amber' | 'rose' | 'sky' | 'neutral';
  headline: string;
  salutation: string;
  bodyParagraphs: string[];
  calloutTitle?: string;
  calloutContent?: string;
  metrics?: Array<{ label: string; value: string }>;
  ctaText: string;
  ctaUrl: string;
  footerNote?: string;
}

export function renderEmailLayout(props: BaseEmailLayoutProps): string {
  const badgeColors: Record<string, { bg: string; border: string; text: string }> = {
    emerald: { bg: '#064e3b', border: '#059669', text: '#34d399' },
    amber: { bg: '#451a03', border: '#d97706', text: '#fbbf24' },
    rose: { bg: '#4c0519', border: '#e11d48', text: '#fb7185' },
    sky: { bg: '#082f49', border: '#0284c7', text: '#38bdf8' },
    neutral: { bg: '#1e293b', border: '#334155', text: '#94a3b8' },
  };

  const badgeStyle = badgeColors[props.badgeType || 'neutral'];

  const metricsHtml =
    props.metrics && props.metrics.length > 0
      ? `
      <div style="display: flex; gap: 12px; margin-top: 14px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08); flex-wrap: wrap;">
        ${props.metrics
        .map(
          (m) => `
          <div style="flex: 1; min-width: 120px;">
            <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin-bottom: 2px;">${m.label}</div>
            <div style="font-size: 14px; font-weight: 700; color: #f8fafc;">${m.value}</div>
          </div>
        `
        )
        .join('')}
      </div>
    `
      : '';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${props.headline}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #090d16; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f1f5f9; line-height: 1.6;">
  <div style="display: none; max-height: 0px; overflow: hidden;">
    ${props.previewText}
  </div>

  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #090d16; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #0f172a; border-radius: 12px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4);">
          
          <!-- Header -->
          <tr>
            <td style="padding: 24px 32px 20px; border-bottom: 1px solid #1e293b;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td align="left" valign="middle" style="vertical-align: middle;">
                    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 32px; font-weight: 800; letter-spacing: -0.04em; color: #ffffff; line-height: 1; mso-line-height-rule: exactly; margin: 0; padding: 0;">Verqio</div>
                  </td>
                  ${props.badgeLabel
      ? `
                  <td align="right" valign="middle" style="vertical-align: middle; text-align: right; white-space: nowrap; padding-left: 16px;">
                    <span style="display: inline-block; background-color: ${badgeStyle.bg}; border: 1px solid ${badgeStyle.border}; color: ${badgeStyle.text}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; padding: 5px 12px; border-radius: 9999px; white-space: nowrap; line-height: 1;">
                      ${props.badgeLabel}
                    </span>
                  </td>`
      : ''
    }
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 32px 32px 24px;">
              <h1 style="font-size: 20px; font-weight: 700; color: #f8fafc; margin: 0 0 16px; letter-spacing: -0.02em;">
                ${props.headline}
              </h1>

              <p style="font-size: 15px; color: #cbd5e1; margin: 0 0 16px;">
                ${props.salutation}
              </p>

              ${props.bodyParagraphs
      .map(
        (p) =>
          `<p style="font-size: 14px; color: #94a3b8; margin: 0 0 16px; line-height: 1.6;">${p}</p>`
      )
      .join('')}

              ${props.calloutContent
      ? `
              <div style="background-color: #131d33; border: 1px solid #1e293b; border-radius: 8px; padding: 16px 20px; margin: 20px 0 24px;">
                ${props.calloutTitle
        ? `<div style="font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin-bottom: 6px;">${props.calloutTitle}</div>`
        : ''
      }
                <div style="font-size: 14px; color: #e2e8f0; font-style: italic; line-height: 1.5;">
                  ${props.calloutContent}
                </div>
                ${metricsHtml}
              </div>`
      : ''
    }

              <!-- Action Button -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0 16px;">
                <tr>
                  <td>
                    <a href="${props.ctaUrl}" target="_blank" style="display: inline-block; background-color: #10b981; color: #022c22; font-size: 14px; font-weight: 600; text-decoration: none; padding: 12px 26px; border-radius: 6px; text-align: center; box-shadow: 0 2px 8px rgba(16, 185, 129, 0.25);">
                      ${props.ctaText} &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #0b1120; padding: 20px 32px; border-top: 1px solid #1e293b;">
              <p style="font-size: 12px; color: #64748b; margin: 0 0 4px; line-height: 1.5;">
                ${props.footerNote || 'This automated transactional notification was delivered by Verqio.'}
              </p>
              <p style="font-size: 11px; color: #475569; margin: 0;">
                Verqio — Scope protection & change management for freelancers.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

// 1. Client Submits Change Request (Notify Freelancer)
export function renderClientCreatedCREmail(props: {
  freelancerName: string;
  clientName: string;
  projectName: string;
  requestNumber: number;
  description: string;
  projectUrl: string;
}) {
  const reqNum = `#${String(props.requestNumber).padStart(3, '0')}`;
  const subject = `New Change Request ${reqNum} — ${props.projectName}`;
  const headline = `Client submitted Change Request ${reqNum}`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.clientName || 'Your client'}</strong> has requested additional work outside the baseline agreed scope for <strong>${props.projectName}</strong>.`,
    `Review the requested adjustments and send a proposal with pricing and timeline impact for client approval.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} submitted Change Request ${reqNum} for ${props.projectName}.`,
    badgeLabel: 'Needs Review',
    badgeType: 'amber',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: `Requested Scope Change (${reqNum})`,
    calloutContent: `"${props.description}"`,
    ctaText: 'Review & Quote Change Request',
    ctaUrl: `${props.projectUrl}?tab=changes`,
    footerNote: 'You received this email based on your Verqio notification preferences.',
  });

  const text = `${salutation}\n\n${props.clientName} submitted Change Request ${reqNum} for ${props.projectName}.\n\nRequested Details:\n"${props.description}"\n\nReview & Quote: ${props.projectUrl}?tab=changes\n\n— Verqio`;

  return { subject, html, text };
}

// 2. Client Approves Change Request (Notify Freelancer)
export function renderClientApprovedCREmail(props: {
  freelancerName: string;
  clientName: string;
  projectName: string;
  requestNumber: number;
  additionalPrice: number;
  additionalDays: number;
  currencySymbol: string;
  projectUrl: string;
}) {
  const reqNum = `#${String(props.requestNumber).padStart(3, '0')}`;
  const sym = props.currencySymbol || '$';
  const priceFormatted = `+${sym}${props.additionalPrice.toLocaleString()}`;
  const daysFormatted = props.additionalDays > 0 ? `+${props.additionalDays} days` : '+0 days';
  const subject = `Change Request ${reqNum} Approved! — ${props.projectName}`;
  const headline = `Change Request ${reqNum} Formally Approved`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `Great news! <strong>${props.clientName || 'Your client'}</strong> has accepted and approved Change Request ${reqNum} for <strong>${props.projectName}</strong>.`,
    `The contract total and timeline have been updated automatically in your project dashboard.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} approved Change Request ${reqNum} (${priceFormatted}) on ${props.projectName}.`,
    badgeLabel: '✓ Approved',
    badgeType: 'emerald',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: 'Approved Financial Impact',
    calloutContent: `Change Request ${reqNum} is now locked and incorporated into the confirmed project value.`,
    metrics: [
      { label: 'Additional Value', value: priceFormatted },
      { label: 'Timeline Extension', value: daysFormatted },
    ],
    ctaText: 'View Project Dashboard',
    ctaUrl: `${props.projectUrl}?tab=changes`,
  });

  const text = `${salutation}\n\n${props.clientName} approved Change Request ${reqNum} for ${props.projectName}.\n\nFinancial Impact: ${priceFormatted} (${daysFormatted})\n\nView details: ${props.projectUrl}?tab=changes\n\n— Verqio`;

  return { subject, html, text };
}

// 3. Client Declines Change Request (Notify Freelancer)
export function renderClientDeclinedCREmail(props: {
  freelancerName: string;
  clientName: string;
  projectName: string;
  requestNumber: number;
  declineReason?: string;
  projectUrl: string;
}) {
  const reqNum = `#${String(props.requestNumber).padStart(3, '0')}`;
  const subject = `Change Request ${reqNum} Declined — ${props.projectName}`;
  const headline = `Change Request ${reqNum} Declined by Client`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.clientName || 'Your client'}</strong> has declined Change Request ${reqNum} on <strong>${props.projectName}</strong>.`,
    `This change request has been marked as declined and adds 0 to the confirmed project value.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} declined Change Request ${reqNum} on ${props.projectName}.`,
    badgeLabel: '✕ Declined',
    badgeType: 'rose',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: 'Decline Reason / Notes',
    calloutContent: props.declineReason ? `"${props.declineReason}"` : 'No additional reason provided by client.',
    ctaText: 'View Change Request Details',
    ctaUrl: `${props.projectUrl}?tab=changes`,
  });

  const text = `${salutation}\n\n${props.clientName} declined Change Request ${reqNum} on ${props.projectName}.\n\nReason: ${props.declineReason || 'None provided'}\n\nView details: ${props.projectUrl}?tab=changes\n\n— Verqio`;

  return { subject, html, text };
}

// 4. Client Requests CR Revision (Notify Freelancer)
export function renderClientRevisionRequestedCREmail(props: {
  freelancerName: string;
  clientName: string;
  projectName: string;
  requestNumber: number;
  message?: string;
  projectUrl: string;
}) {
  const reqNum = `#${String(props.requestNumber).padStart(3, '0')}`;
  const subject = `Revision Requested on Change Request ${reqNum} — ${props.projectName}`;
  const headline = `Revision Requested on Change Request ${reqNum}`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.clientName || 'Your client'}</strong> requested adjustments on Change Request ${reqNum} for <strong>${props.projectName}</strong>.`,
    `Review their feedback and counter-proposal to send a revised quote.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} requested a revision on Change Request ${reqNum} for ${props.projectName}.`,
    badgeLabel: '↻ Revision Requested',
    badgeType: 'amber',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: "Client's Message",
    calloutContent: props.message ? `"${props.message}"` : 'The client requested price/timeline adjustments.',
    ctaText: 'Respond with Revised Quote',
    ctaUrl: `${props.projectUrl}?tab=changes`,
  });

  const text = `${salutation}\n\n${props.clientName} requested a revision on Change Request ${reqNum} for ${props.projectName}.\n\nMessage:\n"${props.message || 'No details provided'}"\n\nRespond: ${props.projectUrl}?tab=changes\n\n— Verqio`;

  return { subject, html, text };
}

// 5. Client Approves Scope (Notify Freelancer)
export function renderScopeApprovedEmail(props: {
  freelancerName: string;
  clientName: string;
  clientEmail?: string;
  projectName: string;
  approvedAt?: string;
  projectUrl: string;
}) {
  const subject = `Plan Approved & Locked! ${props.clientName} confirmed ${props.projectName}`;
  const headline = `Project Plan Formally Accepted & Locked`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.clientName || 'Your client'}</strong> has officially reviewed, accepted, and locked the baseline project plan for <strong>${props.projectName}</strong>.`,
    `The deliverables, exclusions, and agreed timeline are now legally documented. Any future modifications outside this baseline will be handled through formal Change Requests.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} accepted and locked the project plan for ${props.projectName}.`,
    badgeLabel: '🔒 Plan Locked',
    badgeType: 'emerald',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: 'Approval Confirmation',
    calloutContent: `Confirmed by ${props.clientName}${props.clientEmail ? ` (${props.clientEmail})` : ''} on ${props.approvedAt || new Date().toLocaleDateString()}.`,
    ctaText: 'Open Project Dashboard',
    ctaUrl: `${props.projectUrl}?tab=scope`,
  });

  const text = `${salutation}\n\nGreat news! ${props.clientName} approved and locked the project plan for ${props.projectName}.\n\nOpen Project Dashboard: ${props.projectUrl}\n\n— Verqio`;

  return { subject, html, text };
}

// 6. Client Declines Scope / Requests Scope Revision (Notify Freelancer)
export function renderScopeDeclinedEmail(props: {
  freelancerName: string;
  clientName: string;
  projectName: string;
  feedback?: string;
  projectUrl: string;
}) {
  const subject = `Plan Revision Requested — ${props.projectName}`;
  const headline = `Client Requested Plan Revisions`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.clientName || 'Your client'}</strong> has reviewed the project plan for <strong>${props.projectName}</strong> and requested revisions before approval.`,
    `Review their feedback below and update the project deliverables or pricing accordingly.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} requested adjustments on the plan for ${props.projectName}.`,
    badgeLabel: 'Plan Revision',
    badgeType: 'rose',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: "Client's Requested Changes",
    calloutContent: props.feedback ? `"${props.feedback}"` : 'Client requested adjustments to the deliverables.',
    ctaText: 'Review & Revise Plan',
    ctaUrl: `${props.projectUrl}?tab=scope`,
  });

  const text = `${salutation}\n\n${props.clientName} requested revisions on the project plan for ${props.projectName}.\n\nFeedback:\n"${props.feedback || 'None provided'}"\n\nRevise Plan: ${props.projectUrl}?tab=scope\n\n— Verqio`;

  return { subject, html, text };
}

// 7. Client Views Scope (Notify Freelancer)
export function renderScopeViewedEmail(props: {
  freelancerName: string;
  clientName: string;
  projectName: string;
  viewedAt?: string;
  projectUrl: string;
}) {
  const subject = `Plan Viewed — ${props.clientName} opened ${props.projectName}`;
  const headline = `Client Opened Project Workspace`;
  const salutation = `Hi ${props.freelancerName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.clientName || 'Your client'}</strong> just opened and inspected the project workspace link for <strong>${props.projectName}</strong>.`,
    `They are currently reviewing the deliverables, exclusions, and agreement terms.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.clientName} is reviewing the project plan for ${props.projectName}.`,
    badgeLabel: 'Viewed by Client',
    badgeType: 'sky',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: 'Client Activity',
    calloutContent: `${props.clientName} accessed the shared workspace on ${props.viewedAt || new Date().toLocaleTimeString()}.`,
    ctaText: 'View Project Workspace',
    ctaUrl: `${props.projectUrl}?tab=scope`,
  });

  const text = `${salutation}\n\n${props.clientName} opened and viewed the project workspace for ${props.projectName}.\n\nView project: ${props.projectUrl}\n\n— Verqio`;

  return { subject, html, text };
}

// Legacy helper for scope invitation to client
export function renderScopeSentEmail(props: {
  clientName: string;
  freelancerName: string;
  projectName: string;
  price: string;
  scopeUrl: string;
}) {
  const subject = `Project Plan for Review: ${props.projectName}`;
  const headline = `Project Plan Ready for Review`;
  const salutation = `Hi ${props.clientName},`;
  const bodyParagraphs = [
    `<strong>${props.freelancerName}</strong> has prepared the project agreement for <strong>${props.projectName}</strong> (${props.price}).`,
    `Please review the deliverables, boundaries, and timeline before work begins:`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.freelancerName} sent the project plan for ${props.projectName}.`,
    badgeLabel: 'Plan Review',
    badgeType: 'emerald',
    headline,
    salutation,
    bodyParagraphs,
    ctaText: 'Review & Approve Plan',
    ctaUrl: props.scopeUrl,
    footerNote: 'This secure link was generated by Verqio. No password required.',
  });

  const text = `${salutation}\n\n${props.freelancerName} has prepared the project plan for ${props.projectName} (${props.price}).\n\nReview and approve here: ${props.scopeUrl}\n\n— Verqio`;

  return { subject, html, text };
}

// 8. Freelancer Quotes Change Request (Notify Client)
export function renderChangeRequestQuotedEmail(props: {
  clientName: string;
  freelancerName: string;
  projectName: string;
  requestNumber: number;
  additionalPrice: number;
  additionalDays: number;
  currencySymbol: string;
  scopeUrl: string;
}) {
  const reqNum = `#${String(props.requestNumber).padStart(3, '0')}`;
  const sym = props.currencySymbol || '$';
  const priceFormatted = `+${sym}${props.additionalPrice.toLocaleString()}`;
  const daysFormatted = props.additionalDays > 0 ? `+${props.additionalDays} days` : '+0 days';
  const subject = `Quote for Change Request ${reqNum} — ${props.projectName}`;
  const headline = `Quote Prepared for Change Request ${reqNum}`;
  const salutation = `Hi ${props.clientName || 'there'},`;
  const bodyParagraphs = [
    `<strong>${props.freelancerName || 'Your freelancer'}</strong> has prepared a formal quote for Change Request ${reqNum} on <strong>${props.projectName}</strong>.`,
    `Review the proposed pricing and timeline impact to approve or request adjustments.`,
  ];

  const html = renderEmailLayout({
    previewText: `${props.freelancerName} sent a quote for Change Request ${reqNum} (${priceFormatted}) on ${props.projectName}.`,
    badgeLabel: 'Quote Ready',
    badgeType: 'emerald',
    headline,
    salutation,
    bodyParagraphs,
    calloutTitle: 'Proposed Scope & Pricing',
    calloutContent: `Change Request ${reqNum} proposed with ${priceFormatted} (${daysFormatted}).`,
    metrics: [
      { label: 'Proposed Amount', value: priceFormatted },
      { label: 'Timeline Impact', value: daysFormatted },
    ],
    ctaText: 'Review & Approve Quote',
    ctaUrl: props.scopeUrl,
    footerNote: 'This secure link was generated by Verqio. No password required.',
  });

  const text = `${salutation}\n\n${props.freelancerName} sent a quote for Change Request ${reqNum} on ${props.projectName}.\n\nPricing: ${priceFormatted} (${daysFormatted})\n\nReview & Approve: ${props.scopeUrl}\n\n— Verqio`;

  return { subject, html, text };
}

export const renderChangeRequestEmail = renderClientCreatedCREmail;
export const renderChangeRequestRespondedEmail = renderClientRevisionRequestedCREmail;

