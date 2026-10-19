'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { VerqioWordmark } from '@/components/Logo';
import { CURRENCIES_LIST } from '@/lib/currency';
import { COUNTRIES_CALLING_CODES, normalizeE164Phone } from '@/lib/countries';
import { CheckCircle2, AlertCircle, ArrowRight, ShieldCheck, Copy, Check } from 'lucide-react';
import { PageTitle } from '@/components/PageTitle';
import { getTodayDateString, isDateInPast } from '@/lib/date';
import { PublicWorkspaceSkeleton } from '@/components/skeletons/PublicWorkspaceSkeleton';

interface BriefMetadata {
  valid: boolean;
  freelancer_name?: string | null;
  currency?: string;
  error?: string;
  already_submitted?: boolean;
  client_name?: string;
  submitted_at?: string;
}

export default function PublicClientBriefPage({
  params,
}: {
  params: Promise<{ token: string }> | { token: string };
}) {
  const [token, setToken] = useState<string>('');
  const [metadata, setMetadata] = useState<BriefMetadata | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [submittedClientName, setSubmittedClientName] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string>('');
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    Promise.resolve(params).then((resolved) => {
      if (resolved?.token) {
        setToken(resolved.token);
      }
    });
  }, [params]);

  // Form state
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [countryDialCode, setCountryDialCode] = useState('+1');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectBrief, setProjectBrief] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [targetDeadline, setTargetDeadline] = useState('');
  const [estimatedBudget, setEstimatedBudget] = useState('');
  const [currency, setCurrency] = useState<string>('USD');
  const [additionalRequirements, setAdditionalRequirements] = useState('');

  // Field validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fetchBriefMetadata = useCallback(async (tokenToFetch: string) => {
    if (!tokenToFetch) return;
    try {
      setInitialLoading(true);

      // 1. Check local/session browser storage for immediate instant protection against refresh
      try {
        const localKey = `verqio_brief_submitted_${tokenToFetch}`;
        const storedJson = sessionStorage.getItem(localKey) || localStorage.getItem(localKey);
        if (storedJson) {
          const parsed = JSON.parse(storedJson);
          if (parsed.submitted) {
            setAlreadySubmitted(true);
            setSubmitted(true);
            if (parsed.clientName) setSubmittedClientName(parsed.clientName);
            if (parsed.submittedAt) setSubmittedAt(parsed.submittedAt);
            if (parsed.requestId) setRequestId(parsed.requestId);
            setInitialLoading(false);
            return;
          }
        }
      } catch {
        // Fallback
      }

      // 2. Fetch server authoritative state
      const res = await fetch(`/api/public/brief/${tokenToFetch}`);
      const data: BriefMetadata = await res.json();

      if (data.already_submitted) {
        setAlreadySubmitted(true);
        setSubmitted(true);
        if (data.client_name) setSubmittedClientName(data.client_name);
        if (data.submitted_at) setSubmittedAt(data.submitted_at);
        setMetadata(data);
      } else if (!res.ok || !data.valid) {
        setMetadata({ valid: false, error: data.error || 'This project brief link is no longer available or has expired.' });
      } else {
        setMetadata(data);
        if (data.currency) {
          setCurrency(data.currency);
        }
      }
    } catch {
      setMetadata({ valid: false, error: 'This project brief link is no longer available.' });
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      fetchBriefMetadata(token);

      // Back-Forward Cache (BFcache) Protection
      const handlePageShow = (e: PageTransitionEvent) => {
        if (e.persisted) {
          fetchBriefMetadata(token);
        }
      };

      window.addEventListener('pageshow', handlePageShow);
      return () => {
        window.removeEventListener('pageshow', handlePageShow);
      };
    }
  }, [token, fetchBriefMetadata]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!clientName.trim()) {
      newErrors.clientName = 'Your name is required';
    } else if (clientName.trim().length > 100) {
      newErrors.clientName = 'Name cannot exceed 100 characters';
    }

    if (!clientEmail.trim()) {
      newErrors.clientEmail = 'Your email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim())) {
      newErrors.clientEmail = 'Please enter a valid email address';
    }

    const cleanLocalPhone = whatsappNumber.replace(/[^\d]/g, '');
    if (!whatsappNumber.trim()) {
      newErrors.whatsappNumber = 'WhatsApp number is required for project notifications';
    } else if (cleanLocalPhone.length < 5 || cleanLocalPhone.length > 15) {
      newErrors.whatsappNumber = 'Please enter a valid phone number';
    }

    if (!projectName.trim()) {
      newErrors.projectName = 'Project name is required';
    } else if (projectName.trim().length > 100) {
      newErrors.projectName = 'Project name cannot exceed 100 characters';
    }

    if (!projectBrief.trim()) {
      newErrors.projectBrief = 'Project brief is required';
    } else if (projectBrief.trim().length > 2000) {
      newErrors.projectBrief = 'Project brief cannot exceed 2,000 characters';
    }

    if (estimatedBudget && (isNaN(Number(estimatedBudget)) || Number(estimatedBudget) < 0)) {
      newErrors.estimatedBudget = 'Please enter a valid non-negative budget';
    }

    if (targetDeadline && isDateInPast(targetDeadline)) {
      newErrors.targetDeadline = 'Target deadline cannot be in the past. Please select today or a future date.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitError(null);

    if (!validateForm()) {
      return;
    }

    try {
      setSubmitting(true);
      const normalizedPhone = normalizeE164Phone(countryDialCode, whatsappNumber);

      const payload = {
        client_name: clientName.trim(),
        client_email: clientEmail.trim(),
        client_phone: normalizedPhone,
        whatsapp_number: normalizedPhone,
        title: projectName.trim(),
        description: projectBrief.trim(),
        deliverables: deliverables.trim() || undefined,
        target_deadline: targetDeadline || undefined,
        estimated_budget: estimatedBudget ? Number(estimatedBudget) : undefined,
        currency,
        additional_requirements: additionalRequirements.trim() || undefined,
      };

      const res = await fetch(`/api/public/brief/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.status === 409 || data.error === 'REQUEST_ALREADY_SUBMITTED') {
        // Backend detected request already submitted
        setAlreadySubmitted(true);
        setSubmitted(true);
        if (data.client_name) setSubmittedClientName(data.client_name);
        if (data.submitted_at) setSubmittedAt(data.submitted_at);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "We couldn't submit your project brief. Please try again.");
      }

      const now = data.submitted_at || new Date().toISOString();
      const submissionRecord = {
        submitted: true,
        requestId: data.request_id || '',
        clientName: clientName.trim(),
        submittedAt: now,
        whatsappNumber: normalizedPhone,
      };

      try {
        sessionStorage.setItem(`verqio_brief_submitted_${token}`, JSON.stringify(submissionRecord));
        localStorage.setItem(`verqio_brief_submitted_${token}`, JSON.stringify(submissionRecord));
      } catch {
        // Fallback
      }

      setRequestId(data.request_id || '');
      setSubmittedClientName(clientName.trim());
      setSubmittedAt(now);
      setSubmitted(true);
    } catch (err: any) {
      console.error('Submission error:', err);
      setSubmitError(err.message || "We couldn't submit your project brief. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = async () => {
    if (!requestId) return;
    try {
      await navigator.clipboard.writeText(requestId);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 3000);
    } catch {
      // Ignore
    }
  };

  // 1. INITIAL LOADING STATE
  if (initialLoading) {
    return <PublicWorkspaceSkeleton type="brief" />;
  }

  // 2. INVALID / EXPIRED TOKEN STATE
  if (!metadata || !metadata.valid) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: 'var(--ds-bg-app, #080B12)',
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 1rem',
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
          boxSizing: 'border-box',
        }}
      >
        <PageTitle title="Submit Project Brief" />
        <div style={{ marginBottom: '2rem' }}>
          <VerqioWordmark height={26} />
        </div>

        <div
          style={{
            maxWidth: '480px',
            width: '100%',
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.1))',
            borderRadius: 'var(--ds-radius-xl, 16px)',
            padding: '2.5rem 2rem',
            textAlign: 'center',
            boxShadow: '0 20px 48px rgba(0, 0, 0, 0.6)',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
              color: 'var(--ds-rose-light, #F87171)',
            }}
          >
            <AlertCircle size={28} />
          </div>

          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ds-rose-light, #F87171)',
              display: 'block',
              marginBottom: '0.5rem',
            }}
          >
            Project Brief Unavailable
          </span>

          <h2
            style={{
              fontSize: '1.375rem',
              fontWeight: 700,
              color: 'var(--ds-text-primary, #F8FAFC)',
              margin: '0 0 0.75rem',
            }}
          >
            Link Expired or Invalid
          </h2>

          <p
            style={{
              fontSize: '0.9375rem',
              lineHeight: 1.5,
              color: 'var(--ds-text-secondary, #94A3B8)',
              margin: '0 0 1.75rem',
            }}
          >
            This project brief link is no longer available. Please reach out directly to your freelancer to receive an updated link.
          </p>
        </div>
      </div>
    );
  }

  // 3. SUBMITTED / CLOSED STATE (PERSISTENT & AUTHORITATIVE)
  if (submitted || alreadySubmitted) {
    const displayName = (submittedClientName || clientName).trim();
    const formattedDate = submittedAt
      ? new Date(submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: 'var(--ds-bg-app, #080B12)',
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 1rem',
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
          boxSizing: 'border-box',
        }}
      >
        <PageTitle title="Request Submitted" />
        <header style={{ marginBottom: '2rem' }}>
          <VerqioWordmark height={26} />
        </header>

        <div
          style={{
            maxWidth: '540px',
            width: '100%',
            backgroundColor: 'var(--ds-bg-surface, #0F1726)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: 'var(--ds-radius-xl, 16px)',
            padding: '2.5rem 2rem',
            textAlign: 'center',
            boxShadow: '0 24px 56px rgba(0, 0, 0, 0.7)',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
              color: 'var(--ds-emerald, #10B981)',
            }}
          >
            <CheckCircle2 size={32} />
          </div>

          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ds-emerald, #10B981)',
              display: 'block',
              marginBottom: '0.5rem',
            }}
          >
            {alreadySubmitted ? 'Request Already Submitted' : 'Request Submitted'}
          </span>

          <h2
            style={{
              fontSize: '1.5rem',
              fontWeight: 700,
              color: 'var(--ds-text-primary, #F8FAFC)',
              margin: '0 0 0.75rem',
            }}
          >
            {alreadySubmitted
              ? 'Request Already Submitted'
              : displayName
              ? `Thanks, ${displayName}!`
              : 'Request Submitted'}
          </h2>

          <p
            style={{
              fontSize: '0.9375rem',
              lineHeight: 1.55,
              color: 'var(--ds-text-secondary, #94A3B8)',
              margin: '0 0 1.25rem',
            }}
          >
            This project request has already been submitted. Your freelancer will review your requirements and prepare the official project for your review.
          </p>

          <p
            style={{
              fontSize: '0.85rem',
              lineHeight: 1.5,
              color: 'var(--ds-text-muted, #94A3B8)',
              margin: '0 0 1.5rem',
            }}
          >
            You don&apos;t need to stay on this page. We&apos;ll notify you through WhatsApp once your project scope is ready. We&apos;ll also send an email as a backup.
          </p>

          {/* STATUS PILL */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '12px',
              padding: '8px 14px',
              backgroundColor: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
              borderRadius: 'var(--ds-radius-full, 9999px)',
              fontSize: '0.75rem',
              color: 'var(--ds-text-secondary, #94A3B8)',
              marginBottom: '1.75rem',
            }}
          >
            <span>Submitted: {formattedDate}</span>
            <span style={{ color: 'rgba(255, 255, 255, 0.2)' }}>•</span>
            <span style={{ color: 'var(--ds-emerald-light, #34D399)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
              <ShieldCheck size={13} /> Under Freelancer Review
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {requestId && (
              <button
                type="button"
                onClick={handleCopyRef}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.8125rem',
                  padding: '8px 14px',
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.1))',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  cursor: 'pointer',
                }}
              >
                {copiedRef ? <Check size={14} /> : <Copy size={14} />}
                {copiedRef ? 'Reference Copied ✓' : 'Copy Request Reference'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.close();
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.8125rem',
                padding: '8px 18px',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.15))',
                borderRadius: 'var(--ds-radius-md, 8px)',
                color: 'var(--ds-text-primary, #F8FAFC)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. MAIN PROJECT BRIEF INTAKE FORM
  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--ds-bg-app, #080B12)',
        backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '2.5rem 1rem 4rem',
        fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        boxSizing: 'border-box',
      }}
    >
      <PageTitle title="Submit Project Brief" />
      <style>{`
        .brief-form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
          align-items: start;
        }
        .brief-budget-grid {
          display: grid;
          grid-template-columns: 110px 1fr;
          gap: 8px;
          width: 100%;
        }
        @media (max-width: 640px) {
          .brief-form-row-2 {
            grid-template-columns: 1fr;
            gap: 1.25rem;
          }
          .brief-budget-grid {
            grid-template-columns: 100px 1fr;
          }
        }
      `}</style>

      {/* BRAND LOGO HEADER */}
      <header style={{ marginBottom: '2rem', textAlign: 'center' }}>
        <VerqioWordmark height={26} />
      </header>

      {/* FORM CARD CONTAINER (MAX-WIDTH: 720PX) */}
      <main
        style={{
          maxWidth: '720px',
          width: '100%',
          backgroundColor: 'var(--ds-bg-surface, #0F1726)',
          border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.1))',
          borderRadius: 'var(--ds-radius-xl, 16px)',
          boxShadow: '0 20px 48px rgba(0, 0, 0, 0.6)',
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        {/* PAGE INTRO HEADER */}
        <div
          style={{
            padding: '2rem 2.25rem 1.75rem',
            borderBottom: '1px solid var(--ds-border-subtle, rgba(255, 255, 255, 0.08))',
            backgroundColor: 'rgba(255, 255, 255, 0.015)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--ds-primary, #38BDF8)',
              }}
            >
              Start a Project
            </span>
            {metadata.freelancer_name && (
              <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)' }}>
                • Project request for {metadata.freelancer_name}
              </span>
            )}
          </div>

          <h1
            style={{
              fontSize: '1.625rem',
              fontWeight: 700,
              color: 'var(--ds-text-primary, #F8FAFC)',
              margin: '0 0 0.5rem',
              lineHeight: 1.25,
            }}
          >
            Tell us what you&apos;re looking to build.
          </h1>

          <p
            style={{
              fontSize: '0.875rem',
              lineHeight: 1.5,
              color: 'var(--ds-text-secondary, #94A3B8)',
              margin: 0,
            }}
          >
            Share a few details about your project. Your freelancer will review your requirements before creating the official project.
          </p>
        </div>

        {/* SUBMISSION ERROR ALERT */}
        {submitError && (
          <div
            style={{
              margin: '1.25rem 2.25rem 0',
              padding: '12px 16px',
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              borderRadius: 'var(--ds-radius-md, 10px)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--ds-rose-light, #F87171)',
              fontSize: '0.875rem',
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{submitError}</span>
          </div>
        )}

        {/* INTAKE FORM */}
        <form onSubmit={handleSubmit} style={{ padding: '1.75rem 2.25rem 2.25rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* ROW 1: YOUR NAME & YOUR EMAIL */}
          <div
            className="brief-form-row-2"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '16px',
              width: '100%',
              boxSizing: 'border-box',
            }}
          >
            {/* YOUR NAME */}
            <div style={{ width: '100%', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '20px', marginBottom: '6px' }}>
                <label
                  htmlFor="client_name"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    color: 'var(--ds-text-primary, #F8FAFC)',
                  }}
                >
                  Your Name <span style={{ color: 'var(--ds-rose-light, #F87171)', marginLeft: '2px' }}>*</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span
                    style={{
                      fontSize: '0.75rem',
                      color: clientName.length >= 100 ? 'var(--ds-rose-light, #F87171)' : clientName.length >= 90 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                      fontFamily: 'monospace',
                    }}
                  >
                    {clientName.length} / 100
                  </span>
                </div>
              </div>
              <input
                id="client_name"
                type="text"
                maxLength={100}
                placeholder="e.g. Jane Doe"
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value);
                  if (errors.clientName) setErrors((prev) => ({ ...prev, clientName: '' }));
                }}
                style={{
                  width: '100%',
                  height: '42px',
                  minHeight: '42px',
                  padding: '0 12px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: errors.clientName ? '1px solid var(--ds-rose-light, #F87171)' : '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  fontSize: '0.875rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                  display: 'block',
                }}
              />
              {errors.clientName && (
                <span style={{ fontSize: '0.75rem', color: 'var(--ds-rose-light, #F87171)', marginTop: '4px', display: 'block' }}>
                  {errors.clientName}
                </span>
              )}
            </div>

            {/* YOUR EMAIL */}
            <div style={{ width: '100%', boxSizing: 'border-box' }}>
              <label
                htmlFor="client_email"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  height: '20px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  marginBottom: '6px',
                }}
              >
                Your Email <span style={{ color: 'var(--ds-rose-light, #F87171)', marginLeft: '2px' }}>*</span>
              </label>
              <input
                id="client_email"
                type="email"
                maxLength={255}
                placeholder="e.g. jane@company.com"
                value={clientEmail}
                onChange={(e) => {
                  setClientEmail(e.target.value);
                  if (errors.clientEmail) setErrors((prev) => ({ ...prev, clientEmail: '' }));
                }}
                style={{
                  width: '100%',
                  height: '42px',
                  minHeight: '42px',
                  padding: '0 12px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: errors.clientEmail ? '1px solid var(--ds-rose-light, #F87171)' : '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  fontSize: '0.875rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                  display: 'block',
                }}
              />
              {errors.clientEmail && (
                <span style={{ fontSize: '0.75rem', color: 'var(--ds-rose-light, #F87171)', marginTop: '4px', display: 'block' }}>
                  {errors.clientEmail}
                </span>
              )}
            </div>
          </div>

          {/* WHATSAPP NUMBER */}
          <div style={{ width: '100%', boxSizing: 'border-box' }}>
            <label
              htmlFor="whatsapp_number"
              style={{
                display: 'flex',
                alignItems: 'center',
                height: '20px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: 'var(--ds-text-primary, #F8FAFC)',
                marginBottom: '6px',
              }}
            >
              WhatsApp Number <span style={{ color: 'var(--ds-rose-light, #F87171)', marginLeft: '2px' }}>*</span>
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <select
                value={countryDialCode}
                onChange={(e) => setCountryDialCode(e.target.value)}
                style={{
                  width: '100px',
                  padding: '0 8px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  fontSize: '0.875rem',
                }}
              >
                {COUNTRIES_CALLING_CODES.map((c) => (
                  <option key={`${c.code}-${c.dialCode}`} value={c.dialCode}>
                    {c.dialCode}
                  </option>
                ))}
              </select>
              <input
                id="whatsapp_number"
                type="tel"
                placeholder="555 123 4567"
                value={whatsappNumber}
                onChange={(e) => {
                  setWhatsappNumber(e.target.value);
                  if (errors.whatsappNumber) setErrors((prev) => ({ ...prev, whatsappNumber: '' }));
                }}
                style={{
                  flex: 1,
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: errors.whatsappNumber ? '1px solid var(--ds-rose-light, #F87171)' : '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  fontSize: '0.875rem',
                }}
              />
            </div>
            {errors.whatsappNumber && (
              <span style={{ fontSize: '0.75rem', color: 'var(--ds-rose-light, #F87171)', marginTop: '4px', display: 'block' }}>
                {errors.whatsappNumber}
              </span>
            )}
          </div>

          {/* PROJECT NAME */}
          <div style={{ width: '100%', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '20px', marginBottom: '6px' }}>
              <label
                htmlFor="project_name"
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                }}
              >
                Project Name <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: projectName.length >= 100 ? 'var(--ds-rose-light, #F87171)' : projectName.length >= 90 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                    fontFamily: 'monospace',
                  }}
                >
                  {projectName.length} / 100
                </span>
              </div>
            </div>
            <input
              id="project_name"
              type="text"
              maxLength={100}
              placeholder="e.g. Website Redesign & Brand Refresh"
              value={projectName}
              onChange={(e) => {
                setProjectName(e.target.value);
                if (errors.projectName) setErrors((prev) => ({ ...prev, projectName: '' }));
              }}
              style={{
                width: '100%',
                height: '42px',
                minHeight: '42px',
                padding: '0 12px',
                borderRadius: 'var(--ds-radius-md, 8px)',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: errors.projectName ? '1px solid var(--ds-rose-light, #F87171)' : '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                color: 'var(--ds-text-primary, #F8FAFC)',
                fontSize: '0.875rem',
                boxSizing: 'border-box',
                outline: 'none',
                display: 'block',
              }}
            />
            {errors.projectName && (
              <span style={{ fontSize: '0.75rem', color: 'var(--ds-rose-light, #F87171)', marginTop: '4px', display: 'block' }}>
                {errors.projectName}
              </span>
            )}
          </div>

          {/* PROJECT BRIEF */}
          <div style={{ width: '100%', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '20px', marginBottom: '6px' }}>
              <label
                htmlFor="project_brief"
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                }}
              >
                Project Brief <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: projectBrief.length >= 2000 ? 'var(--ds-rose-light, #F87171)' : projectBrief.length >= 1800 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                    fontFamily: 'monospace',
                  }}
                >
                  {projectBrief.length} / 2000
                </span>
              </div>
            </div>
            <textarea
              id="project_brief"
              rows={4}
              maxLength={2000}
              placeholder="Tell us about your project, what you're trying to achieve, and what you need help with."
              value={projectBrief}
              onChange={(e) => {
                setProjectBrief(e.target.value);
                if (errors.projectBrief) setErrors((prev) => ({ ...prev, projectBrief: '' }));
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--ds-radius-md, 8px)',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: errors.projectBrief ? '1px solid var(--ds-rose-light, #F87171)' : '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                color: 'var(--ds-text-primary, #F8FAFC)',
                fontSize: '0.875rem',
                lineHeight: 1.5,
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical',
                minHeight: '96px',
                display: 'block',
              }}
            />
            {errors.projectBrief && (
              <span style={{ fontSize: '0.75rem', color: 'var(--ds-rose-light, #F87171)', marginTop: '4px', display: 'block' }}>
                {errors.projectBrief}
              </span>
            )}
          </div>

          {/* REQUESTED DELIVERABLES */}
          <div style={{ width: '100%', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '20px', marginBottom: '6px' }}>
              <label
                htmlFor="deliverables"
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                }}
              >
                Requested Deliverables <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', fontWeight: 400 }}>(Optional)</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: deliverables.length >= 1000 ? 'var(--ds-rose-light, #F87171)' : deliverables.length >= 900 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                    fontFamily: 'monospace',
                  }}
                >
                  {deliverables.length} / 1000
                </span>
              </div>
            </div>
            <textarea
              id="deliverables"
              rows={3}
              maxLength={1000}
              placeholder="What would you like delivered?"
              value={deliverables}
              onChange={(e) => {
                setDeliverables(e.target.value);
                if (errors.deliverables) setErrors((prev) => ({ ...prev, deliverables: '' }));
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--ds-radius-md, 8px)',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                color: 'var(--ds-text-primary, #F8FAFC)',
                fontSize: '0.875rem',
                lineHeight: 1.5,
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical',
                minHeight: '80px',
                display: 'block',
              }}
            />
          </div>

          {/* ROW 2: TARGET DEADLINE & ESTIMATED BUDGET */}
          <div
            className="brief-form-row-2"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '16px',
              width: '100%',
              boxSizing: 'border-box',
            }}
          >
            {/* TARGET DEADLINE */}
            <div style={{ width: '100%', boxSizing: 'border-box' }}>
              <label
                htmlFor="target_deadline"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  height: '20px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  marginBottom: '6px',
                }}
              >
                Target Deadline <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #64748B)', fontWeight: 400 }}>(Optional)</span>
              </label>
              <input
                id="target_deadline"
                type="date"
                className="date-picker-input"
                value={targetDeadline}
                min={getTodayDateString()}
                onClick={(e) => {
                  try {
                    (e.currentTarget as any).showPicker?.();
                  } catch {}
                }}
                onChange={(e) => setTargetDeadline(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  minHeight: '42px',
                  padding: '0 12px',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  fontSize: '0.875rem',
                  boxSizing: 'border-box',
                  outline: 'none',
                  colorScheme: 'dark',
                  cursor: 'pointer',
                  display: 'block',
                }}
              />
            </div>

            {/* ESTIMATED BUDGET & CURRENCY */}
            <div style={{ width: '100%', boxSizing: 'border-box' }}>
              <label
                htmlFor="estimated_budget"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  height: '20px',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                  marginBottom: '6px',
                }}
              >
                Estimated Budget <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted, #64748B)', fontWeight: 400 }}>(Optional)</span>
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  width: '100%',
                  height: '42px',
                  minHeight: '42px',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: errors.estimatedBudget ? '1px solid var(--ds-rose-light, #F87171)' : '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                  borderRadius: 'var(--ds-radius-md, 8px)',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                }}
              >
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  style={{
                    width: '105px',
                    minWidth: '105px',
                    height: '100%',
                    padding: '0 8px',
                    backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    border: 'none',
                    borderRight: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                    borderRadius: 0,
                    color: 'var(--ds-text-primary, #F8FAFC)',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer',
                    boxSizing: 'border-box',
                    display: 'block',
                  }}
                >
                  {CURRENCIES_LIST.map((c) => (
                    <option key={c.code} value={c.code} style={{ backgroundColor: '#0F1726', color: '#F8FAFC' }}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
                <input
                  id="estimated_budget"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="e.g. 2500"
                  value={estimatedBudget}
                  onChange={(e) => {
                    setEstimatedBudget(e.target.value);
                    if (errors.estimatedBudget) setErrors((prev) => ({ ...prev, estimatedBudget: '' }));
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    width: '100%',
                    height: '100%',
                    padding: '0 12px',
                    backgroundColor: 'transparent',
                    border: 'none',
                    color: 'var(--ds-text-primary, #F8FAFC)',
                    fontSize: '0.875rem',
                    boxSizing: 'border-box',
                    outline: 'none',
                    display: 'block',
                  }}
                />
              </div>
              {errors.estimatedBudget && (
                <span style={{ fontSize: '0.75rem', color: 'var(--ds-rose-light, #F87171)', marginTop: '4px', display: 'block' }}>
                  {errors.estimatedBudget}
                </span>
              )}
            </div>
          </div>

          {/* ADDITIONAL REQUIREMENTS */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '20px', marginBottom: '6px' }}>
              <label
                htmlFor="additional_requirements"
                style={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--ds-text-primary, #F8FAFC)',
                }}
              >
                Additional Requirements <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', fontWeight: 400 }}>(Optional)</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                <span
                  style={{
                    fontSize: '0.75rem',
                    color: additionalRequirements.length >= 1500 ? 'var(--ds-rose-light, #F87171)' : additionalRequirements.length >= 1350 ? 'var(--ds-amber, #F59E0B)' : 'var(--ds-text-muted, #64748B)',
                    fontFamily: 'monospace',
                  }}
                >
                  {additionalRequirements.length} / 1500
                </span>
              </div>
            </div>
            <textarea
              id="additional_requirements"
              rows={3}
              maxLength={1500}
              placeholder="Anything else we should know?"
              value={additionalRequirements}
              onChange={(e) => {
                setAdditionalRequirements(e.target.value);
                if (errors.additionalRequirements) setErrors((prev) => ({ ...prev, additionalRequirements: '' }));
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 'var(--ds-radius-md, 8px)',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--ds-border-default, rgba(255, 255, 255, 0.12))',
                color: 'var(--ds-text-primary, #F8FAFC)',
                fontSize: '0.875rem',
                lineHeight: 1.5,
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical',
                minHeight: '80px',
                display: 'block',
              }}
            />
          </div>

          {/* SUBMIT BUTTON & CONSENT NOTE */}
          <div style={{ paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <button
              type="submit"
              disabled={submitting}
              className="ds-btn ds-btn-primary ds-btn-lg"
              style={{
                width: '100%',
                height: '48px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                fontWeight: 700,
                fontSize: '0.9375rem',
                padding: '0 20px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                opacity: submitting ? 0.75 : 1,
              }}
            >
              {submitting ? (
                <>Submitting Request...</>
              ) : (
                <>
                  Submit Project Brief <ArrowRight size={16} />
                </>
              )}
            </button>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--ds-text-muted, #94A3B8)', fontSize: '0.75rem' }}>
                <ShieldCheck size={14} style={{ color: 'var(--ds-emerald, #10B981)' }} />
                <span>By submitting this request, you agree to receive project-related updates through WhatsApp and email.</span>
              </div>
            </div>
          </div>

        </form>
      </main>
    </div>
  );
}
