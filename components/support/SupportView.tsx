'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LifeBuoy,
  MessageSquare,
  HelpCircle,
  CreditCard,
  AlertTriangle,
  Send,
  ChevronDown,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  FolderKanban,
  FileText,
  ShieldAlert,
} from 'lucide-react';
import { useToast } from '@/components/ToastContext';
import { AppShell } from '@/components/shell';
import { PageTitle } from '@/components/PageTitle';
import { VerqioWordmark } from '@/components/Logo';
import { CustomSelect, CustomSelectOption, ProjectSelect } from '@/components/ui';
import '@/app/support/support.css';

const ISSUE_TYPE_OPTIONS: CustomSelectOption<string>[] = [
  { value: 'general_question', label: 'General Question' },
  { value: 'technical_problem', label: 'Technical Problem' },
  { value: 'project_issue', label: 'Project Issue' },
  { value: 'billing_payments', label: 'Billing & Payments' },
  { value: 'account_issue', label: 'Account Issue' },
  { value: 'report_bug', label: 'Report a Bug' },
  { value: 'other', label: 'Other' },
];

export interface SupportUser {
  id: string;
  email?: string;
  name?: string;
  plan?: 'free' | 'pro';
}

export interface SupportProject {
  id: string;
  name: string;
}

export interface SupportRequestItem {
  id: string;
  user_id?: string | null;
  name: string;
  email: string;
  issue_type: string;
  subject: string;
  message: string;
  project_id?: string | null;
  priority: 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  created_at: string;
  projects?: { id: string; name: string } | null;
}

interface SupportViewProps {
  user?: SupportUser | null;
  projects?: SupportProject[];
  initialRequests?: SupportRequestItem[];
}

const FAQ_ITEMS = [
  {
    question: 'How do I create a project?',
    answer:
      'Navigate to Projects in your dashboard and click "New Project". You can define your project plan baseline, included/excluded deliverables, price, currency, and completion deadline.',
  },
  {
    question: 'How do I send a project to my client?',
    answer:
      'From your project workspace, click the "Send to Client" button. Your client receives a secure, tokenized review link to inspect deliverables without needing to create an account.',
  },
  {
    question: 'How does client approval work?',
    answer:
      'Clients open the private review link, review all baseline deliverables, and click "Approve Project Plan". Once approved, the project plan locks permanently to protect against unapproved scope creep.',
  },
  {
    question: 'How do project requests work?',
    answer:
      'Clients submit project briefs through your personalized brief intake link. You can review the request, ask for clarifications, or convert it directly into an active project in one click.',
  },
  {
    question: 'How do I manage change requests?',
    answer:
      'When additional client requests arise, create a Change Request specifying additional deliverables, price, and timeline impacts. Once approved by the client, it automatically updates your project baseline.',
  },
  {
    question: 'How do I update my account?',
    answer:
      'Visit Settings in your dashboard to update your profile name, email, preferred currency, and notification channels (email & in-app).',
  },
  {
    question: 'How does billing work?',
    answer:
      'Verqio offers a Free plan for starting out and a Pro plan with unlimited active projects and change requests. Manage subscriptions securely at any time under Settings > Billing.',
  },
];

const ISSUE_TYPE_LABELS: Record<string, string> = {
  general_question: 'General Question',
  technical_problem: 'Technical Problem',
  project_issue: 'Project Issue',
  billing_payments: 'Billing & Payments',
  account_issue: 'Account Issue',
  report_bug: 'Report a Bug',
  other: 'Other',
};

export function SupportView({
  user,
  projects = [],
  initialRequests = [],
}: SupportViewProps) {
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [issueType, setIssueType] = useState('general_question');
  const [projectId, setProjectId] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [requests, setRequests] = useState<SupportRequestItem[]>(initialRequests);
  const [selectedRequest, setSelectedRequest] = useState<SupportRequestItem | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Sync user values if user loads dynamically
  useEffect(() => {
    if (user?.name && !name) setName(user.name);
    if (user?.email && !email) setEmail(user.email);
  }, [user]);

  // Handle URL hash on initial load (e.g. #faq, #contact, #contact?issue=report_bug)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (hash.includes('issue=report_bug') || hash.includes('type=report_bug')) {
        setIssueType('report_bug');
      }
      if (hash.startsWith('#contact')) {
        const el = document.getElementById('contact');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      } else if (hash.startsWith('#faq')) {
        const el = document.getElementById('faq');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, []);

  const handleQuickCard = (type: string, targetId: string) => {
    setIssueType(type);
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (submitting) return;

    // Client-side validations
    if (!name.trim() || name.trim().length < 2) {
      showToast('Please enter your name (at least 2 characters).', 'error');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }

    if (!subject.trim() || subject.trim().length < 3) {
      showToast('Please enter a subject (at least 3 characters).', 'error');
      return;
    }

    if (!message.trim() || message.trim().length < 10) {
      showToast('Please enter a detailed message (at least 10 characters).', 'error');
      return;
    }

    setSubmitting(true);

    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          issue_type: issueType,
          subject: subject.trim(),
          message: message.trim(),
          project_id: projectId || null,
          priority,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        showToast(data.error || 'Unable to send your message. Please try again.', 'error');
        setSubmitting(false);
        return;
      }

      showToast('Message sent successfully.', 'success');

      // Reset form fields
      setSubject('');
      setMessage('');
      setProjectId('');
      if (!user) {
        setName('');
        setEmail('');
      }

      // If user is logged in, refresh support request history
      if (user) {
        try {
          const histRes = await fetch('/api/support');
          if (histRes.ok) {
            const histData = await histRes.json();
            if (histData.requests) {
              setRequests(histData.requests);
            }
          }
        } catch {
          // Non-blocking
        }
      }
    } catch (err: any) {
      showToast('Unable to send your message. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const renderContent = () => (
    <div className="support-page-container">
      <PageTitle title="Support Center" />

      {/* 1. HERO SECTION */}
      <section className="support-hero">
        <div className="support-hero-badge">
          <LifeBuoy size={14} />
          <span>HELP &amp; SUPPORT</span>
        </div>
        <h1 className="support-hero-title">Support Center</h1>
        <p className="support-hero-subtitle">
          Need help? We&apos;re here to help you get the most out of Verqio.
        </p>
      </section>

      {/* 2. QUICK HELP CARDS */}
      <section className="support-quick-grid" aria-label="Quick help shortcuts">
        <div className="support-quick-card">
          <div>
            <div className="support-card-icon">
              <MessageSquare size={20} />
            </div>
            <h2 className="support-card-title">Contact Support</h2>
            <p className="support-card-desc">
              Have a question or problem? Send our team a direct message.
            </p>
          </div>
          <button
            type="button"
            className="support-card-btn"
            onClick={() => handleQuickCard('general_question', 'contact')}
          >
            <span>Contact Support</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="support-quick-card">
          <div>
            <div className="support-card-icon">
              <FolderKanban size={20} />
            </div>
            <h2 className="support-card-title">Project Help</h2>
            <p className="support-card-desc">
              Get help with projects, plans, approvals and client communication.
            </p>
          </div>
          <button
            type="button"
            className="support-card-btn"
            onClick={() => handleQuickCard('project_issue', 'faq')}
          >
            <span>Project Help</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="support-quick-card">
          <div>
            <div className="support-card-icon">
              <CreditCard size={20} />
            </div>
            <h2 className="support-card-title">Account &amp; Billing</h2>
            <p className="support-card-desc">
              Need help with your account, plan, subscription, or payments?
            </p>
          </div>
          <button
            type="button"
            className="support-card-btn"
            onClick={() => handleQuickCard('billing_payments', 'faq')}
          >
            <span>Account &amp; Billing</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="support-quick-card">
          <div>
            <div className="support-card-icon">
              <AlertTriangle size={20} />
            </div>
            <h2 className="support-card-title">Report a Problem</h2>
            <p className="support-card-desc">
              Something isn&apos;t working correctly? Let us know right away.
            </p>
          </div>
          <button
            type="button"
            className="support-card-btn"
            onClick={() => handleQuickCard('report_bug', 'contact')}
          >
            <span>Report a Problem</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </section>

      {/* 3. MAIN DUAL-COLUMN LAYOUT: FORM & FAQ */}
      <div className="support-main-layout">
        {/* LEFT COLUMN: CONTACT SUPPORT FORM */}
        <section id="contact" className="support-form-section">
          <div className="support-section-header">
            <h2 className="support-section-title">
              <Send size={20} />
              <span>Contact Support</span>
            </h2>
            <p className="support-section-desc">
              Send us a message and our team will get back to you as soon as possible.
            </p>
          </div>

          <div className="support-form-card">
            {!user && (
              <div className="support-auth-notice">
                <span>Have an account? Sign in to track your request history.</span>
                <Link href="/login">Sign In</Link>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="support-form-row">
                <div className="support-form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label htmlFor="support-name" className="support-form-label">
                      Name *
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                      <span style={{ fontSize: '0.72rem', color: name.length >= 100 ? 'var(--ds-rose, #EF4444)' : 'var(--ds-text-muted, #94A3B8)', fontVariantNumeric: 'tabular-nums' }}>
                        {name.length} / 100
                      </span>
                    </div>
                  </div>
                  <input
                    id="support-name"
                    type="text"
                    className="support-form-input"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    required
                  />
                </div>

                <div className="support-form-group">
                  <label htmlFor="support-email" className="support-form-label">
                    Email *
                  </label>
                  <input
                    id="support-email"
                    type="email"
                    className="support-form-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={255}
                    disabled={!!user}
                    required
                  />
                </div>
              </div>

              <div className="support-form-row">
                <div className="support-form-group">
                  <CustomSelect<string>
                    id="support-issue-type"
                    label="Issue Type *"
                    options={ISSUE_TYPE_OPTIONS}
                    value={issueType}
                    onChange={setIssueType}
                  />
                </div>

                {user && projects.length > 0 ? (
                  <div className="support-form-group">
                    <ProjectSelect
                      id="support-project"
                      label="Associated Project (Optional)"
                      projects={projects}
                      value={projectId}
                      onChange={setProjectId}
                      allowGeneral={true}
                      generalValue=""
                      generalLabel="None / General"
                      placeholder="Select a project..."
                    />
                  </div>
                ) : (
                  <div className="support-form-group">
                    <label className="support-form-label">Priority</label>
                    <div className="support-priority-options">
                      <button
                        type="button"
                        className={`support-priority-pill ${priority === 'normal' ? 'selected' : ''}`}
                        onClick={() => setPriority('normal')}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        className={`support-priority-pill priority-high ${priority === 'high' ? 'selected' : ''}`}
                        onClick={() => setPriority('high')}
                      >
                        High
                      </button>
                      <button
                        type="button"
                        className={`support-priority-pill priority-urgent ${priority === 'urgent' ? 'selected' : ''}`}
                        onClick={() => setPriority('urgent')}
                      >
                        Urgent
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {user && projects.length > 0 && (
                <div className="support-form-group">
                  <label className="support-form-label">Priority</label>
                  <div className="support-priority-options">
                    <button
                      type="button"
                      className={`support-priority-pill ${priority === 'normal' ? 'selected' : ''}`}
                      onClick={() => setPriority('normal')}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      className={`support-priority-pill priority-high ${priority === 'high' ? 'selected' : ''}`}
                      onClick={() => setPriority('high')}
                    >
                      High
                    </button>
                    <button
                      type="button"
                      className={`support-priority-pill priority-urgent ${priority === 'urgent' ? 'selected' : ''}`}
                      onClick={() => setPriority('urgent')}
                    >
                      Urgent
                    </button>
                  </div>
                </div>
              )}

              <div className="support-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="support-subject" className="support-form-label">
                    Subject *
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.72rem', color: subject.length >= 200 ? 'var(--ds-rose, #EF4444)' : 'var(--ds-text-muted, #94A3B8)', fontVariantNumeric: 'tabular-nums' }}>
                      {subject.length} / 200
                    </span>
                  </div>
                </div>
                <input
                  id="support-subject"
                  type="text"
                  className="support-form-input"
                  placeholder="Brief summary of your inquiry"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={200}
                  required
                />
              </div>

              <div className="support-form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="support-message" className="support-form-label">
                    Message *
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '1px', height: '12px', backgroundColor: 'var(--ds-border-subtle, rgba(255, 255, 255, 0.14))' }} aria-hidden="true" />
                    <span style={{ fontSize: '0.72rem', color: message.length >= 5000 ? 'var(--ds-rose, #EF4444)' : 'var(--ds-text-muted, #94A3B8)', fontVariantNumeric: 'tabular-nums' }}>
                      {message.length} / 5,000
                    </span>
                  </div>
                </div>
                <textarea
                  id="support-message"
                  className="support-form-textarea"
                  placeholder="Please describe how we can assist you in detail..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={5000}
                  required
                />
              </div>

              <button
                type="submit"
                className="support-form-submit-btn"
                disabled={submitting}
              >
                {submitting ? (
                  <span>Sending...</span>
                ) : (
                  <>
                    <Send size={16} />
                    <span>Send Message</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT COLUMN: FAQ ACCORDION */}
        <section id="faq" className="support-faq-section">
          <div className="support-section-header">
            <h2 className="support-section-title">
              <HelpCircle size={20} />
              <span>Frequently Asked Questions</span>
            </h2>
            <p className="support-section-desc">
              Quick answers to common questions about Verqio and project management.
            </p>
          </div>

          <div className="support-faq-list">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={idx} className={`support-faq-item ${isOpen ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="support-faq-trigger"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                  >
                    <span>{item.question}</span>
                    <ChevronDown size={18} className="support-faq-icon" />
                  </button>
                  {isOpen && <div className="support-faq-answer">{item.answer}</div>}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 4. SUPPORT HISTORY (FOR LOGGED-IN USERS ONLY) */}
      {user && (
        <section id="history" className="support-history-section">
          <div className="support-section-header">
            <h2 className="support-section-title">
              <FileText size={20} />
              <span>Your Support Requests</span>
            </h2>
            <p className="support-section-desc">
              Track the status of your past inquiries and bug reports.
            </p>
          </div>

          <div className="support-history-card">
            {requests.length === 0 ? (
              <div className="support-history-empty">
                <p>You haven&apos;t submitted any support requests yet.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="support-history-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Issue Type</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((req) => (
                      <tr
                        key={req.id}
                        className="support-history-row"
                        onClick={() => setSelectedRequest(req)}
                        title="Click to view details"
                      >
                        <td style={{ fontWeight: 600, color: '#F8FAFC' }}>{req.subject}</td>
                        <td>{ISSUE_TYPE_LABELS[req.issue_type] || req.issue_type}</td>
                        <td>
                          <span className={`support-status-badge status-${req.status}`}>
                            {req.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td>
                          <span className={`support-priority-tag priority-${req.priority}`}>
                            {req.priority}
                          </span>
                        </td>
                        <td>
                          {new Date(req.created_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. STILL NEED HELP CARD */}
      <section className="support-still-help-box">
        <div className="support-still-help-content">
          <h2 className="support-still-help-title">Still need help?</h2>
          <p className="support-still-help-desc">
            Our support team is here to help. Send us a message using the form above and we will review your request promptly.
          </p>
        </div>
        <button
          type="button"
          className="ds-btn ds-btn-secondary"
          onClick={() => {
            const el = document.getElementById('contact');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          <span>Send a Message</span>
          <ArrowRight size={15} />
        </button>
      </section>

      {/* 6. SUPPORT REQUEST DETAIL MODAL */}
      {selectedRequest && (
        <div
          className="support-modal-backdrop"
          onClick={() => setSelectedRequest(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Support Request Details"
        >
          <div
            className="support-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="support-modal-header">
              <h3 className="support-modal-title">Request Details</h3>
              <button
                type="button"
                className="support-modal-close-btn"
                onClick={() => setSelectedRequest(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="support-modal-body">
              <div className="support-modal-meta-grid">
                <div className="support-modal-meta-item">
                  <span className="support-modal-meta-label">Subject</span>
                  <span className="support-modal-meta-val">{selectedRequest.subject}</span>
                </div>
                <div className="support-modal-meta-item">
                  <span className="support-modal-meta-label">Status</span>
                  <span className={`support-status-badge status-${selectedRequest.status}`}>
                    {selectedRequest.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="support-modal-meta-item">
                  <span className="support-modal-meta-label">Issue Type</span>
                  <span className="support-modal-meta-val">
                    {ISSUE_TYPE_LABELS[selectedRequest.issue_type] || selectedRequest.issue_type}
                  </span>
                </div>
                <div className="support-modal-meta-item">
                  <span className="support-modal-meta-label">Priority</span>
                  <span className={`support-priority-tag priority-${selectedRequest.priority}`}>
                    {selectedRequest.priority}
                  </span>
                </div>
                <div className="support-modal-meta-item">
                  <span className="support-modal-meta-label">Created Date</span>
                  <span className="support-modal-meta-val">
                    {new Date(selectedRequest.created_at).toLocaleString()}
                  </span>
                </div>
                {selectedRequest.projects && (
                  <div className="support-modal-meta-item">
                    <span className="support-modal-meta-label">Project</span>
                    <span className="support-modal-meta-val">
                      {selectedRequest.projects.name}
                    </span>
                  </div>
                )}
              </div>

              <div className="support-modal-message-box">
                <span className="support-modal-message-title">Your Message</span>
                <div className="support-modal-message-content">
                  {selectedRequest.message}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (user) {
    return <AppShell user={user}>{renderContent()}</AppShell>;
  }

  return (
    <div className="public-support-shell">
      <main className="public-support-main">{renderContent()}</main>
      <footer className="minimal-footer">
        <div className="landing-container">
          <div className="minimal-footer-grid">
            <div className="minimal-footer-brand-col">
              <Link href="/" className="minimal-footer-logo" aria-label="Verqio Home">
                <VerqioWordmark height={22} />
              </Link>
              <p className="minimal-footer-tagline">
                Know what&apos;s in. Know what&apos;s out.
              </p>
            </div>

            <div className="minimal-footer-nav-col">
              <span className="minimal-footer-col-title">Support</span>
              <ul className="minimal-footer-links">
                <li>
                  <Link href="/support#faq">Help Center</Link>
                </li>
                <li>
                  <Link href="/support#contact">Contact Support</Link>
                </li>
                <li>
                  <Link href="/support#contact?issue=report_bug">Report a Problem</Link>
                </li>
              </ul>
            </div>

            <div className="minimal-footer-nav-col">
              <span className="minimal-footer-col-title">Product</span>
              <ul className="minimal-footer-links">
                <li>
                  <Link href="/#features">Features</Link>
                </li>
                <li>
                  <Link href="/#how-it-works">How it works</Link>
                </li>
                <li>
                  <Link href="/#pricing">Pricing</Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="minimal-footer-bottom">
            <div className="minimal-footer-copy">
              &copy; {new Date().getFullYear()} Verqio. All rights reserved.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
