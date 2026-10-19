'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '@/lib/currency';
import { createClient } from '@/lib/supabase/client';
import { PageTitle } from '@/components/PageTitle';
import { CustomSelect, CustomSelectOption } from '@/components/ui';
import { getTodayDateString, isDateInPast } from '@/lib/date';

const CURRENCY_SELECT_OPTIONS: CustomSelectOption<SupportedCurrency>[] = Object.values(SUPPORTED_CURRENCIES).map((c) => ({
  value: c.code as SupportedCurrency,
  label: `${c.code} (${c.symbol})`,
}));

export default function StartProjectPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [freelancerId, setFreelancerId] = useState('');
  const [freelancersList, setFreelancersList] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [deadline, setDeadline] = useState('');
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>('USD');
  const [additionalReqs, setAdditionalReqs] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedRequestId, setSubmittedRequestId] = useState<string | null>(null);

  useEffect(() => {
    async function loadUserAndFreelancers() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setClientEmail(user.email || '');
        setClientName(user.user_metadata?.full_name || user.user_metadata?.name || '');
        setFreelancerId(user.id);
      }

      try {
        const { data: profiles } = await supabase.from('profiles').select('id, full_name, email').limit(20);
        if (profiles && profiles.length > 0) {
          setFreelancersList(
            profiles.map((p) => ({
              id: p.id,
              name: p.full_name || p.email.split('@')[0],
              email: p.email,
            }))
          );
          if (!freelancerId && profiles[0]) {
            setFreelancerId(profiles[0].id);
          }
        }
      } catch {
        // Fallback
      }
    }

    loadUserAndFreelancers();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      showToast('Project title is required', 'error');
      return;
    }
    if (!description.trim()) {
      showToast('Project brief is required', 'error');
      return;
    }
    if (!clientName.trim() || !clientEmail.trim()) {
      showToast('Your name and email are required', 'error');
      return;
    }
    if (deadline && isDateInPast(deadline)) {
      showToast('Target deadline cannot be set to a date in the past. Please select today or a future date.', 'error');
      return;
    }

    try {
      setIsSubmitting(true);

      const res = await fetch('/api/project-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          freelancer_id: freelancerId,
          client_name: clientName.trim(),
          client_email: clientEmail.trim(),
          title: title.trim(),
          description: description.trim(),
          deliverables: deliverables.trim() || undefined,
          target_deadline: deadline || undefined,
          estimated_budget: budget ? Number(budget) : undefined,
          currency,
          additional_requirements: additionalReqs.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit project request');
      }

      setIsSubmitted(true);
      setSubmittedRequestId(data.request.id);
      showToast('Project request submitted successfully!', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="app-main-container" style={{ maxWidth: '800px', margin: '0 auto', paddingBottom: '60px' }}>
      <PageTitle title={isSubmitted ? 'Request Submitted' : 'Start Project'} />
      <header className="page-header" style={{ marginBottom: '28px', textAlign: 'center' }}>
        <h1 className="page-title" style={{ fontSize: '1.75rem', marginBottom: '8px' }}>
          Start a Project
        </h1>
        <p className="page-subtitle" style={{ fontSize: '0.95rem', maxWidth: '520px', margin: '0 auto' }}>
          Tell us about what you would like to build. Submit your requirements and get an official scope proposal.
        </p>
      </header>

      {isSubmitted ? (
        <div
          style={{
            backgroundColor: 'var(--ds-surface-card)',
            borderRadius: 'var(--ds-radius-lg)',
            border: '1px solid var(--ds-border-subtle)',
            padding: '48px 32px',
            textAlign: 'center',
          }}
        >
          <CheckCircle2 size={56} style={{ color: 'var(--ds-emerald-light)', margin: '0 auto 20px' }} />
          <h2 style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--ds-text-primary)', marginBottom: '10px' }}>
            Project Request Submitted
          </h2>
          <p style={{ fontSize: '0.95rem', color: 'var(--ds-text-secondary)', maxWidth: '480px', margin: '0 auto 28px', lineHeight: 1.6 }}>
            Your request has been delivered to the freelancer for review. You'll receive notification as soon as the scope proposal is ready for your approval.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setIsSubmitted(false);
                setTitle('');
                setDescription('');
                setDeliverables('');
                setBudget('');
                setDeadline('');
                setAdditionalReqs('');
              }}
            >
              Submit Another Request
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => router.push('/dashboard')}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            backgroundColor: 'var(--ds-surface-card)',
            borderRadius: 'var(--ds-radius-lg)',
            border: '1px solid var(--ds-border-subtle)',
            padding: '32px',
          }}
        >
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Freelancer selector if available */}
            {freelancersList.length > 1 && (
              <div className="fin-form-group">
                <CustomSelect<string>
                  id="start-project-freelancer"
                  label="Select Freelancer *"
                  options={freelancersList.map((f) => ({
                    value: f.id,
                    label: `${f.name} (${f.email})`,
                  }))}
                  value={freelancerId}
                  onChange={setFreelancerId}
                  size="md"
                />
              </div>
            )}

            {/* Contact row */}
            <div className="fin-form-grid">
              <div className="fin-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="fin-label">
                    Your Name <span className="fin-required">*</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.75rem', color: clientName.length >= 140 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                      {clientName.length} / 150
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  className="fin-input"
                  placeholder="E.g. Alex Morgan"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  maxLength={150}
                  required
                />
              </div>

              <div className="fin-form-group">
                <label className="fin-label">
                  Your Email <span className="fin-required">*</span>
                </label>
                <input
                  type="email"
                  className="fin-input"
                  placeholder="alex@acmecorp.com"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  maxLength={255}
                  required
                />
              </div>
            </div>

            {/* Title */}
            <div className="fin-form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="fin-label">
                  Project Title <span className="fin-required">*</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.75rem', color: title.length >= 90 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {title.length} / 100
                  </span>
                </div>
              </div>
              <input
                type="text"
                className="fin-input"
                placeholder="E.g. Brand Identity & E-Commerce Web Application"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
              />
            </div>

            {/* Brief */}
            <div className="fin-form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="fin-label">
                  Project Brief / Problem Statement <span className="fin-required">*</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.75rem', color: description.length >= 1900 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {description.length} / 2000
                  </span>
                </div>
              </div>
              <textarea
                className="fin-input"
                rows={5}
                placeholder="Describe what you are looking to build, the target audience, timeline expectations, and core objectives..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                style={{ resize: 'vertical' }}
                required
              />
            </div>

            {/* Deliverables */}
            <div className="fin-form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="fin-label">
                  What would you like delivered? (Optional)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.75rem', color: deliverables.length >= 950 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {deliverables.length} / 1000
                  </span>
                </div>
              </div>
              <textarea
                className="fin-input"
                rows={3}
                placeholder="List expected deliverables or milestones (one item per line)..."
                value={deliverables}
                onChange={(e) => setDeliverables(e.target.value)}
                maxLength={1000}
                style={{ resize: 'vertical' }}
              />
            </div>

            {/* Budget and Deadline */}
            <div className="fin-form-grid">
              <div className="fin-form-group">
                <label className="fin-label">Estimated Budget (Optional)</label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <div style={{ width: '110px', flexShrink: 0 }}>
                    <CustomSelect<SupportedCurrency>
                      options={CURRENCY_SELECT_OPTIONS}
                      value={currency}
                      onChange={setCurrency}
                      size="md"
                      ariaLabel="Budget currency"
                    />
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="fin-input"
                    placeholder="E.g. 7500"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                  />
                </div>
              </div>

              <div className="fin-form-group">
                <label htmlFor="start-project-deadline" className="fin-label">Target Deadline (Optional)</label>
                <input
                  id="start-project-deadline"
                  type="date"
                  className="fin-input date-picker-input"
                  value={deadline}
                  min={getTodayDateString()}
                  onClick={(e) => {
                    try {
                      (e.currentTarget as any).showPicker?.();
                    } catch {}
                  }}
                  onChange={(e) => setDeadline(e.target.value)}
                  style={{ colorScheme: 'dark', cursor: 'pointer' }}
                />
              </div>
            </div>

            {/* Additional requirements */}
            <div className="fin-form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="fin-label">Additional Requirements & Notes (Optional)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                  <span style={{ fontSize: '0.75rem', color: additionalReqs.length >= 1400 ? 'var(--ds-rose-light)' : 'var(--ds-text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {additionalReqs.length} / 1500
                  </span>
                </div>
              </div>
              <textarea
                className="fin-input"
                rows={3}
                placeholder="Any technical requirements, third-party integrations, design files, or references..."
                value={additionalReqs}
                onChange={(e) => setAdditionalReqs(e.target.value)}
                maxLength={1500}
                style={{ resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => router.back()}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: '180px' }}
              >
                {isSubmitting ? 'Submitting...' : 'Submit Project Request →'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
