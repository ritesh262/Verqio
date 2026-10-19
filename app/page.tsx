'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Play,
  X,
  FileCheck,
  CheckCircle2,
  GitPullRequest,
  History,
  Bell,
  HardDrive,
  Clock,
  Check,
  Shield,
  Layers,
  DollarSign,
  Users,
  Eye,
  Lock,
  LifeBuoy,
  ChevronDown,
  ArrowRight as ArrowNext,
} from 'lucide-react';
import { useCurrency } from '@/components/CurrencyContext';
import { CurrencySelector } from '@/components/CurrencySelector';
import { VerqioWordmark } from '@/components/Logo';
import ProductVideo from '@/components/ProductVideo';
import { PageTitle } from '@/components/PageTitle';
import './landing.css';

const COMPARISON_CATEGORIES = [
  {
    id: 'projects',
    name: 'PROJECTS & CLIENTS',
    rows: [
      { name: 'Active projects', free: '3 active', pro: 'Unlimited' },
      { name: 'Clients', free: 'Included', pro: 'Unlimited' },
      { name: 'Project planning', free: '✓', pro: '✓' },
      { name: 'Client workspace', free: '✓', pro: '✓' },
    ],
  },
  {
    id: 'collaboration',
    name: 'COLLABORATION & APPROVALS',
    rows: [
      { name: 'Client plan sharing', free: '✓', pro: '✓' },
      { name: 'Client approval', free: '✓', pro: '✓' },
      { name: 'Revision allowance', free: '2 revision rounds / project', pro: 'Unlimited revision rounds' },
      { name: 'Change requests', free: '✓', pro: '✓' },
    ],
  },
  {
    id: 'notifications',
    name: 'NOTIFICATIONS',
    rows: [
      { name: 'Basic notifications', free: 'In-app', pro: 'In-app' },
      { name: 'Email notifications', free: '—', pro: '✓' },
    ],
  },
  {
    id: 'finance',
    name: 'FINANCE & REPORTING',
    rows: [
      { name: 'Finance tracking', free: 'Basic', pro: 'Complete' },
      { name: 'Payment tracking', free: '✓', pro: '✓' },
      { name: 'Expense tracking', free: '✓', pro: '✓' },
      { name: 'Financial audit trail', free: '✓', pro: '✓' },
      { name: 'Activity/history', free: '✓', pro: '✓' },
    ],
  },
  {
    id: 'support',
    name: 'SUPPORT',
    rows: [
      { name: 'Support', free: 'Standard support', pro: 'Priority email & dedicated support' },
    ],
  },
];

export default function LandingPage() {
  const [billingPeriod, setBillingPeriod] = useState<'month' | 'year'>('month');
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const { formatPrice, currencyConfig, pricingDetails } = useCurrency();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const elements = document.querySelectorAll('.reveal-on-scroll');
    const revealAll = () => {
      elements.forEach((el) => el.classList.add('is-revealed'));
    };

    // If reduced motion is preferred or IntersectionObserver is unsupported, reveal immediately
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      revealAll();
      return;
    }

    // Enable animation styles progressively
    const rootContainer = document.querySelector('.inscope-landing');
    if (rootContainer) {
      rootContainer.classList.add('js-reveal-active');
    }

    const revealEl = (el: Element) => {
      el.classList.add('is-revealed');
    };

    // Reveal elements already in or near the viewport immediately
    elements.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + 100) {
        revealEl(el);
      }
    });

    let observer: IntersectionObserver | null = null;
    try {
      // Threshold 0 triggers as soon as 1px enters; rootMargin pre-triggers 60px before view
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting || entry.intersectionRatio > 0) {
              revealEl(entry.target);
              observer?.unobserve(entry.target);
            }
          });
        },
        { threshold: 0, rootMargin: '0px 0px 60px 0px' }
      );

      elements.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          observer?.observe(el);
        }
      });
    } catch {
      revealAll();
    }

    // Scroll fallback for low-power or mobile devices where observers might throttle
    const handleScrollFallback = () => {
      elements.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight + 120) {
            revealEl(el);
            observer?.unobserve(el);
          }
        }
      });
    };
    window.addEventListener('scroll', handleScrollFallback, { passive: true });

    // Safety timeout: Guarantee all content is visible even if scroll events or observers stall
    const safetyTimer = setTimeout(() => {
      revealAll();
    }, 1500);

    return () => {
      observer?.disconnect();
      clearTimeout(safetyTimer);
      window.removeEventListener('scroll', handleScrollFallback);
    };
  }, []);

  return (
    <div className="inscope-landing">
      <PageTitle title="Verqio · Know what's included. Before the work begins." />
      {/* ====================================================================
          1. HERO SECTION (Clean Two-Column Hero)
          ==================================================================== */}
      <section className="hero-editorial-section" id="hero">
        {/* Ambient decorative elements */}
        <div className="hero-ambient-orb" aria-hidden="true" />
        <div className="hero-accent-line" aria-hidden="true" />

        <div className="hero-container">
          <div className="hero-editorial-grid">
            {/* Left Column: Direct Product Messaging */}
            <div className="hero-editorial-left">
              <span className="hero-editorial-label">
                SCOPE MANAGEMENT
              </span>

              <h1 className="hero-editorial-title">
                Know exactly what you&apos;re <span className="hero-title-accent">delivering</span>.
              </h1>

              <h2 className="hero-supporting-headline">
                Define the scope. Get client approval. Manage changes.
              </h2>

              <p className="hero-editorial-description">
                Verqio gives freelancers a clear scope agreement, client approval workflow, and change-request system so projects stay aligned from start to finish.
              </p>

              <div className="hero-editorial-actions">
                <Link href="/signup" className="ds-btn ds-btn-primary ds-btn-lg">
                  <span>Start Your Project</span>
                  <ArrowRight size={16} />
                </Link>
                <button
                  type="button"
                  onClick={() => setVideoModalOpen(true)}
                  className="ds-btn ds-btn-secondary ds-btn-lg"
                  aria-label="Watch the product tour"
                >
                  <Play size={15} fill="currentColor" />
                  <span>Watch the Tour</span>
                </button>
              </div>

              <div className="hero-editorial-meta">
                <span>Everything agreed. Nothing assumed.</span>
              </div>
            </div>

            {/* Right Column: Polished Verqio Freelancer Dashboard Screenshot */}
            <div className="hero-editorial-right">
              <div className="dashboard-screenshot-wrapper">
                <Image
                  src="/dashboard-preview.jpg"
                  alt="Verqio Dashboard"
                  width={1400}
                  height={1030}
                  className="dashboard-hero-image"
                  priority
                />
              </div>
            </div>
          </div>

          {/* Bottom-Center Animated Scroll Indicator */}
          <div className="hero-scroll-indicator-wrap">
            <button
              type="button"
              className="hero-scroll-indicator"
              aria-label="Scroll to explore more"
              onClick={() => {
                const target = document.getElementById('how-it-works') || document.getElementById('features');
                target?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <span className="hero-scroll-text">Scroll to explore</span>
              <span className="hero-scroll-icon-wrap" aria-hidden="true">
                <ChevronDown size={14} className="hero-scroll-chevron" />
              </span>
            </button>
          </div>
        </div>
      </section>
      <div className="section-separator" aria-hidden="true" />

      {/* ====================================================================
          2. PRODUCT TOUR INTRODUCTION ("Everything inside Verqio")
          ==================================================================== */}
      <section className="tour-intro-section reveal-on-scroll" id="how-it-works">
        <span id="features" className="sr-only" aria-hidden="true" />
        <div className="landing-container">
          <div className="tour-intro-box">
            <span className="tour-eyebrow">
              <Layers size={13} />
              EVERYTHING INSIDE VERQIO
            </span>
            <h2 className="tour-intro-title">
              Everything you need to manage a freelance project from agreement to delivery.
            </h2>
            <p className="tour-intro-subtitle">
              From defining scope to tracking finances, approvals and project activity — keep the entire project in one place.
            </p>
            <div className="tour-intro-tagline">
              Visual Tour of the Real Product
            </div>
          </div>
        </div>
      </section>
      <div className="section-separator" aria-hidden="true" />

      {/* ====================================================================
          3. FEATURE TOUR: 1. SCOPE MANAGEMENT (Text Left, Image Right)
          ==================================================================== */}
      <section className="tour-feature-section main-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid">
            <div className="tour-content">
              <span className="tour-step-badge">01 / SCOPE MANAGEMENT</span>
              <h2 className="tour-feature-heading">Start with a clear scope.</h2>
              <p className="tour-feature-desc">
                Define exactly what&apos;s included before the work begins. Set deliverables, milestones and expectations in one shared workspace.
              </p>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Define deliverables</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Set milestones</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Establish project expectations</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Get client approval</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Keep the agreed scope visible</span>
                </li>
              </ul>
            </div>

            <ProductVideo
              src="/videos/scope-management.mp4"
              preload="auto"
            />
          </div>
        </div>
      </section>

      {/* ====================================================================
          4. FEATURE TOUR: 2. CLIENT APPROVAL & LOCKED SCOPE (Image Left, Text Right)
          ==================================================================== */}
      <section className="tour-feature-section alt-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid reverse">
            <ProductVideo
              src="/videos/client-approval.mp4"
              preload="metadata"
            />

            <div className="tour-content">
              <span className="tour-step-badge">02 / CLIENT APPROVAL &amp; LOCKED SCOPE</span>
              <h2 className="tour-feature-heading">Get everyone on the same page.</h2>
              <p className="tour-feature-desc">
                Clients can review and approve the agreed project plan, creating a clear reference point for the work ahead.
              </p>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Plan review</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Client approval</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Approval status</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Locked plan</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Activity record</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          5. FEATURE TOUR: 3. CHANGE REQUESTS (Text Left, Image Right)
          ==================================================================== */}
      <section className="tour-feature-section main-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid">
            <div className="tour-content">
              <span className="tour-step-badge">03 / CHANGE REQUESTS</span>
              <h2 className="tour-feature-heading">When requirements evolve, know exactly what changed.</h2>

              <div className="tour-feature-callout">
                <GitPullRequest size={15} />
                <span>Know what&apos;s included. Know what&apos;s changed.</span>
              </div>

              <p className="tour-feature-desc">
                Turn new client requests into documented change requests instead of losing them in messages.
              </p>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Request description</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Plan comparison</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Additional cost</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Timeline impact</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Client approval</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Request status</span>
                </li>
              </ul>
            </div>

            <ProductVideo
              src="/videos/change-requests.mp4"
              preload="metadata"
            />
          </div>
        </div>
      </section>

      {/* ====================================================================
          6. FEATURE TOUR: 4. PROJECT MANAGEMENT (Image Left, Text Right)
          ==================================================================== */}
      <section className="tour-feature-section alt-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid reverse">
            <ProductVideo
              src="/videos/project-management.mp4"
              preload="metadata"
            />

            <div className="tour-content">
              <span className="tour-step-badge">04 / PROJECT MANAGEMENT</span>
              <h2 className="tour-feature-heading">See the whole project at a glance.</h2>
              <p className="tour-feature-desc">
                Track project progress, milestones, deadlines and important activity from one workspace.
              </p>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project overview</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Progress</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Milestones</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Deadlines</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project status</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Activity</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          7. FEATURE TOUR: 5. FINANCE SYSTEM (Text Left, Image Right)
          ==================================================================== */}
      <section className="tour-feature-section main-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid">
            <div className="tour-content">
              <span className="tour-step-badge">05 / FINANCE SYSTEM</span>
              <h2 className="tour-feature-heading">Know where the money stands.</h2>
              <p className="tour-feature-desc">
                Keep project finances connected to the work. Track project value, payments, pending amounts and financial changes as the project evolves.
              </p>

              {/* Illustrative Financial Metric Example Cards */}
              <div className="tour-finance-metric-grid">
                <div className="tour-finance-card">
                  <span className="tour-finance-card-label">Project value</span>
                  <span className="tour-finance-card-val">₹85,000</span>
                </div>
                <div className="tour-finance-card">
                  <span className="tour-finance-card-label">Paid</span>
                  <span className="tour-finance-card-val accent">₹50,000</span>
                </div>
                <div className="tour-finance-card">
                  <span className="tour-finance-card-label">Pending</span>
                  <span className="tour-finance-card-val amber">₹35,000</span>
                </div>
                <div className="tour-finance-card">
                  <span className="tour-finance-card-label">Change request</span>
                  <span className="tour-finance-card-val accent">+₹8,000</span>
                </div>
              </div>

              <ul className="tour-highlights-list" style={{ marginTop: '1rem' }}>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project value</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Amount paid</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Amount pending</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Payment history</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Financial overview</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Change request financial impact</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Currency</span>
                </li>
              </ul>
            </div>

            <ProductVideo
              src="/videos/finance-manager.mp4"
              preload="metadata"
            />
          </div>
        </div>
      </section>

      {/* ====================================================================
          8. FEATURE TOUR: 6. CLIENT WORKSPACE (Image Left, Text Right)
          ==================================================================== */}
      <section className="tour-feature-section alt-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid reverse">
            <ProductVideo
              src="/videos/client-workspace.mp4"
              preload="metadata"
            />

            <div className="tour-content">
              <span className="tour-step-badge">06 / CLIENT WORKSPACE</span>
              <h2 className="tour-feature-heading">Give clients their own workspace.</h2>
              <p className="tour-feature-desc">
                Clients get a clean place to review projects, see the agreed project plan, follow progress and respond to requests.
              </p>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project overview</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project plan</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Milestones</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Change requests</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Approvals</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Activity</span>
                </li>
              </ul>

              <div className="tour-client-privacy-pill">
                <Lock size={13} />
                <span>Clients experience a tailored view without exposing freelancer-only functionality.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          9. FEATURE TOUR: 7. ACTIVITY & NOTIFICATIONS (Text Left, Image Right)
          ==================================================================== */}
      <section className="tour-feature-section main-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid">
            <div className="tour-content">
              <span className="tour-step-badge">07 / ACTIVITY &amp; NOTIFICATIONS</span>
              <h2 className="tour-feature-heading">Never lose track of what happened.</h2>
              <p className="tour-feature-desc">
                Keep important project events, approvals, changes and notifications organized in one place.
              </p>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project activity</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Client actions</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Plan approvals</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Change request updates</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Notifications</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Read/unread status</span>
                </li>
              </ul>
            </div>

            <ProductVideo
              src="/videos/activity-notifications.mp4"
              preload="metadata"
            />
          </div>
        </div>
      </section>

      {/* ====================================================================
          10. FEATURE TOUR: 8. VERQIO FILES (Image Left, Text Right — COMING SOON)
          ==================================================================== */}
      <section className="tour-feature-section alt-bg reveal-on-scroll">
        <div className="landing-container">
          <div className="tour-grid reverse">
            <ProductVideo
              src="/videos/verqio-files.mp4"
              preload="metadata"
              isComingSoon={true}
            />

            <div className="tour-content">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                <span className="tour-step-badge" style={{ marginBottom: 0 }}>08 / VERQIO FILES</span>
                <span className="files-addon-badge-soon">
                  <Clock size={12} />
                  COMING SOON
                </span>
              </div>

              <h2 className="tour-feature-heading">Keep project files in one place.</h2>
              <p className="tour-feature-desc">
                Secure project storage for briefs, designs, references and documents.
              </p>

              <div className="tour-feature-callout" style={{ color: '#34D399', backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.25)' }}>
                <HardDrive size={15} />
                <span>Optional add-on · Available with Free &amp; Pro</span>
              </div>

              <ul className="tour-highlights-list">
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>5 GB secure cloud storage (Planned)</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Project briefs &amp; specifications</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Designs, mockups &amp; assets</span>
                </li>
                <li className="tour-highlight-item">
                  <span className="tour-highlight-icon"><Check size={16} /></span>
                  <span>Client references &amp; documents</span>
                </li>
              </ul>

              <div className="tour-client-privacy-pill" style={{ borderColor: 'rgba(14, 165, 233, 0.25)' }}>
                <Clock size={13} style={{ color: '#38BDF8' }} />
                <span>Coming soon — currently in development. Not available for purchase yet.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          11. HOW VERQIO WORKS (4-Step Process Pipeline)
          ==================================================================== */}
      <div className="section-separator" aria-hidden="true" />
      <section className="pipeline-section reveal-on-scroll" id="how-it-works">
        <div className="landing-container">
          <div className="pipeline-head">
            <span className="section-eyebrow">PROCESS PIPELINE</span>
            <h2 className="section-heading">From agreement to delivery.</h2>
            <p className="section-subheading">
              A clean, structured workflow that keeps every stage of your freelance project aligned and protected.
            </p>
          </div>

          <div className="pipeline-steps-grid four-steps">
            <div className="pipeline-step-card">
              <div className="pipeline-step-top">
                <span className="pipeline-step-number">01</span>
                <span className="pipeline-step-accent-dot" />
              </div>
              <h3 className="pipeline-step-title">CAPTURE THE BRIEF</h3>
              <p className="pipeline-step-desc">Gather client requirements, timelines, and budgets into clear, structured parameters.</p>
            </div>

            <div className="pipeline-step-card">
              <div className="pipeline-step-top">
                <span className="pipeline-step-number">02</span>
                <span className="pipeline-step-accent-dot" />
              </div>
              <h3 className="pipeline-step-title">BUILD THE SCOPE</h3>
              <p className="pipeline-step-desc">Itemize deliverables, milestones, inclusions, and exclusions with complete precision.</p>
            </div>

            <div className="pipeline-step-card">
              <div className="pipeline-step-top">
                <span className="pipeline-step-number">03</span>
                <span className="pipeline-step-accent-dot" />
              </div>
              <h3 className="pipeline-step-title">GET APPROVAL</h3>
              <p className="pipeline-step-desc">Clients review and sign off via a secure shareable link to create an immutable baseline.</p>
            </div>

            <div className="pipeline-step-card">
              <div className="pipeline-step-top">
                <span className="pipeline-step-number">04</span>
                <CheckCircle2 size={16} className="text-emerald-400" />
              </div>
              <h3 className="pipeline-step-title">DELIVER</h3>
              <p className="pipeline-step-desc">Build with confidence, convert changes into priced requests, and close finances cleanly.</p>
            </div>
          </div>
        </div>
      </section>
      <div className="section-separator" aria-hidden="true" />

      {/* ====================================================================
          12. FREELANCER + CLIENT (Two-Sided Platform Comparison)
          ==================================================================== */}
      <section className="two-sided-section reveal-on-scroll">
        <div className="landing-container">
          <div className="two-sided-head">
            <span className="section-eyebrow">TWO-SIDED EXPERIENCE</span>
            <h2 className="section-heading">Built for both sides of the project.</h2>
            <p className="section-subheading">
              A collaborative workspace designed for complete transparency between freelancer and client.
            </p>
          </div>

          <div className="two-sided-grid">
            {/* Column 1: For Freelancers */}
            <div className="two-sided-card">
              <span className="two-sided-badge">
                <Users size={13} />
                FOR FREELANCERS
              </span>
              <h3 className="two-sided-quote">
                &ldquo;Stay organized. Protect your scope. Track your money. Keep every decision documented.&rdquo;
              </h3>

              <div className="two-sided-placeholder-wrap">
                <ProductVideo
                  src="/videos/project-management.mp4"
                  preload="metadata"
                />
              </div>

              <ul className="two-sided-checklist">
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Project Protection:</strong> Deliverables and boundaries clearly stated</span>
                </li>
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Change Request Hub:</strong> Convert new requests into priced adjustments</span>
                </li>
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Financial Overview:</strong> Track paid, pending and additional request value</span>
                </li>
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Audit Trail:</strong> Full timestamped history of every client sign-off</span>
                </li>
              </ul>
            </div>

            {/* Column 2: For Clients */}
            <div className="two-sided-card">
              <span className="two-sided-badge client">
                <Users size={13} />
                FOR CLIENTS
              </span>
              <h3 className="two-sided-quote">
                &ldquo;Know what&apos;s included. Follow progress. Review changes. Approve with confidence.&rdquo;
              </h3>

              <div className="two-sided-placeholder-wrap">
                <ProductVideo
                  src="/videos/client-workspace.mp4"
                  preload="metadata"
                />
              </div>

              <ul className="two-sided-checklist">
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Clear Expectations:</strong> Exactly what is being delivered without jargon</span>
                </li>
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>One-Click Sign-Off:</strong> Fast approvals via secure unguessable links</span>
                </li>
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Transparent Changes:</strong> Review cost and deadline impacts easily</span>
                </li>
                <li className="two-sided-check-item">
                  <span className="tour-highlight-icon"><Check size={15} /></span>
                  <span><strong>Live Milestones:</strong> Track project stage and status in real-time</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
      <div className="section-separator" aria-hidden="true" />

      {/* ====================================================================
          13. PRICING SECTION
          ==================================================================== */}
      <section className="pricing-section reveal-on-scroll" id="pricing">
        <div className="landing-container">
          <div className="pricing-controls">
            <div className="section-head" style={{ marginBottom: 0 }}>
              <span className="section-eyebrow">PRICING</span>
              <h2 className="section-heading">Simple, transparent tiers</h2>
              <p className="section-subheading">
                Choose the plan that fits your workflow.
              </p>
            </div>

            {/* Pricing Controls Bar: Billing Switcher + Global Currency Selector */}
            <div className="pricing-bar">
              <div className="pricing-toggle-group">
                <button
                  type="button"
                  className={`pricing-toggle-button ${billingPeriod === 'month' ? 'active' : ''}`}
                  onClick={() => setBillingPeriod('month')}
                  aria-pressed={billingPeriod === 'month'}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  className={`pricing-toggle-button ${billingPeriod === 'year' ? 'active' : ''}`}
                  onClick={() => setBillingPeriod('year')}
                  aria-pressed={billingPeriod === 'year'}
                >
                  Annual (Save {pricingDetails.annualSavings}/year)
                </button>
              </div>

              <CurrencySelector variant="pricing" />
            </div>
          </div>

          <div className="pricing-grid">
            {/* Free Tier */}
            <div className="pricing-card">
              <span className="sr-only">Free Tier</span>
              <h3 className="pricing-card-tier">FREE</h3>
              <p className="pricing-card-sub">For freelancers starting to bring structure to their projects.</p>

              <div className="pricing-num-row">
                <span className="pricing-figure">{formatPrice(0)}</span>
                <span className="pricing-interval">/month</span>
              </div>
              <div className="pricing-annual-subtext is-muted">Free forever · No credit card required</div>

              <div className="pricing-cta-wrap" style={{ marginBottom: '1.75rem' }}>
                <Link href="/signup" className="ds-btn ds-btn-outline ds-btn-block ds-btn-md">
                  Start free
                </Link>
              </div>

              {/* Core Benefits */}
              <ul className="pricing-checklist">
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Up to 3 active projects</strong></span>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Project planning</strong></span>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Client approval</strong></span>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Revisions &amp; change requests</strong></span>
                    <div className="pricing-benefit-sub">2 client revision requests per project</div>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Client workspace</strong></span>
                  </div>
                </li>
              </ul>
            </div>

            {/* Pro Tier */}
            <div className="pricing-card featured">
              <span className="sr-only">Pro Tier</span>
              <h3 className="pricing-card-tier">PRO</h3>
              <p className="pricing-card-sub">For freelancers ready to run their client work professionally.</p>

              {billingPeriod === 'month' ? (
                <>
                  <div className="pricing-num-row">
                    <span className="pricing-figure">{pricingDetails.monthlyPrice}</span>
                    <span className="pricing-interval">/month</span>
                  </div>
                  <div className="pricing-annual-subtext">Flexible month-to-month billing</div>
                </>
              ) : (
                <>
                  <div className="pricing-num-row">
                    <span className="pricing-figure">{pricingDetails.annualPrice}</span>
                    <span className="pricing-interval">/year</span>
                  </div>
                  <div className="pricing-annual-subtext">
                    {pricingDetails.annualEffectiveMonthly}/month equivalent · Save {pricingDetails.annualSavings}/year
                  </div>
                </>
              )}

              <div className="pricing-cta-wrap" style={{ marginBottom: '1.75rem' }}>
                <Link href="/signup" className="ds-btn ds-btn-primary ds-btn-block ds-btn-md">
                  Get Started with Pro
                </Link>
              </div>

              {/* Core Benefits */}
              <ul className="pricing-checklist">
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Unlimited projects</strong></span>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Unlimited clients</strong></span>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Professional client workflow</strong></span>
                    <div className="pricing-benefit-sub">Plan, approve, revise and manage client projects from one workflow.</div>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Automated email notifications</strong></span>
                  </div>
                </li>
                <li>
                  <span className="check">✓</span>
                  <div>
                    <span><strong>Complete financial control</strong></span>
                    <div className="pricing-benefit-sub">Track payments, expenses and project finances in one place.</div>
                  </div>
                </li>
              </ul>
            </div>
          </div>

          {/* ====================================================================
              COLLAPSIBLE FEATURE COMPARISON TABLE
              ==================================================================== */}
          <div className="pricing-comparison-wrapper reveal-on-scroll">
            <div className="pricing-comparison-header">
              <div>
                <h3 className="pricing-comparison-title">Plan Comparison</h3>
                <p className="pricing-comparison-subtitle">Complete side-by-side feature breakdown</p>
              </div>
            </div>

            <div className="pricing-comparison-table-scroll">
              <table className="pricing-comparison-table">
                <thead>
                  <tr>
                    <th className="col-feature">Feature</th>
                    <th className="col-free">Free</th>
                    <th className="col-pro">Pro</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_CATEGORIES.map((category) => (
                    <React.Fragment key={category.id}>
                      <tr className="pricing-comp-category-row">
                        <td colSpan={3} className="pricing-comp-category-cell">
                          <span className="pricing-comp-category-name">{category.name}</span>
                        </td>
                      </tr>
                      {category.rows.map((row) => (
                        <tr key={row.name} className="pricing-comp-data-row">
                          <td className="pricing-comp-feature-name">{row.name}</td>
                          <td>
                            {row.free === '✓' ? (
                              <span className="pricing-comp-check">✓</span>
                            ) : row.free === '—' ? (
                              <span className="pricing-comp-dash">—</span>
                            ) : (
                              <span>{row.free}</span>
                            )}
                          </td>
                          <td className="pricing-comp-pro-cell">
                            {row.pro === '✓' ? (
                              <span className="pricing-comp-check">✓</span>
                            ) : row.pro === '—' ? (
                              <span className="pricing-comp-dash">—</span>
                            ) : (
                              <span>{row.pro}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pricing Note: Add-ons Mention */}
          <div className="pricing-addon-note">
            Optional add-ons coming soon, including <strong>Verqio Files</strong>.
          </div>

          {/* ====================================================================
              TRANSPARENT VERQIO FILES ADD-ON INFORMATION — COMING SOON
              ==================================================================== */}
          <div className="files-addon-wrapper reveal-on-scroll">
            <div className="files-addon-header">
              <div>
                <div className="files-addon-meta">
                  <span className="files-addon-badge-soon">
                    <Clock size={12} />
                    Coming soon
                  </span>
                  <span className="files-addon-badge">
                    <HardDrive size={13} />
                    Optional add-on · Available with Free &amp; Pro
                  </span>
                </div>
                <h3 className="files-addon-title">Verqio Files</h3>
                <p className="files-addon-eyebrow">Need to keep your project files in Verqio?</p>
              </div>

              <div className="files-addon-price-box">
                <div className="files-addon-price-row">
                  <span className="files-addon-price" style={{ fontSize: '1.45rem' }}>Coming soon</span>
                </div>
                <span className="files-addon-subtext">Optional add-on · Available with Free &amp; Pro</span>
              </div>
            </div>

            <div className="files-addon-body">
              <div className="files-addon-info">
                <p className="files-addon-description">
                  5 GB secure project storage for briefs, designs, references and documents.
                </p>
                <p className="files-addon-transparency">
                  Coming soon — we&apos;re preparing secure project storage for your work. Secure project storage has ongoing storage and infrastructure costs, so Files will be offered separately — allowing you to pay for storage only if you need it.
                </p>
              </div>

              <ul className="files-addon-checklist">
                <li>
                  <span className="check">✓</span>
                  <span><strong>5 GB secure cloud storage</strong> (Planned)</span>
                </li>
                <li>
                  <span className="check">✓</span>
                  <span>Store project briefs &amp; documentation</span>
                </li>
                <li>
                  <span className="check">✓</span>
                  <span>Attach designs, mockups &amp; references</span>
                </li>
                <li>
                  <span className="check">✓</span>
                  <span>Will be available to Free &amp; Pro users</span>
                </li>
              </ul>
            </div>

            <div className="files-addon-action">
              <div className="files-addon-status-pill">
                <span className="files-addon-dot"></span>
                <span>Coming Soon · In Active Development</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          14. FINAL CTA (Open Layout with Ambient Glow)
          ==================================================================== */}
      <div className="section-separator" aria-hidden="true" />
      <section className="final-cta-section reveal-on-scroll">
        <div className="final-cta-ambient" aria-hidden="true" />
        <div className="landing-container">
          <div className="final-cta-content">
            <span className="section-eyebrow">GET STARTED TODAY</span>
            <h2 className="final-cta-heading">Know exactly what you&apos;re delivering.</h2>
            <p className="final-cta-subheading">
              Bring scope, projects, approvals and finances together in one workspace.
            </p>
            <div className="final-cta-actions">
              <Link href="/signup" className="ds-btn ds-btn-primary ds-btn-lg">
                <span>Start Your Project</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          15. FOOTER (Multi-column with Brand + Support + Copyright)
          ==================================================================== */}
      <div className="footer-accent-line" aria-hidden="true" />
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
              <span className="minimal-footer-col-title">Product</span>
              <ul className="minimal-footer-links">
                <li>
                  <Link href="/#how-it-works">How it works</Link>
                </li>
                <li>
                  <Link href="/#features">Features</Link>
                </li>
                <li>
                  <Link href="/#pricing">Pricing</Link>
                </li>
              </ul>
            </div>

            <div className="minimal-footer-nav-col">
              <span className="minimal-footer-col-title">Company</span>
              <ul className="minimal-footer-links">
                <li>
                  <Link href="/#hero">About</Link>
                </li>
                <li>
                  <Link href="/support">Contact &amp; Support</Link>
                </li>
              </ul>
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
          </div>

          <div className="minimal-footer-bottom">
            <div className="minimal-footer-copy">
              &copy; {new Date().getFullYear()} Verqio. All rights reserved.
            </div>
          </div>
        </div>
      </footer>

      {/* ====================================================================
          VIDEO WALKTHROUGH MODAL
          ==================================================================== */}
      {videoModalOpen && (
        <div
          className="video-modal-backdrop"
          onClick={() => setVideoModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Product Walkthrough Video"
        >
          <div
            className="video-modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="video-modal-close"
              onClick={() => setVideoModalOpen(false)}
              aria-label="Close video"
            >
              <X size={20} />
            </button>
            <div className="video-player-container">
              <div className="video-player-placeholder">
                <Play size={40} className="video-placeholder-icon" />
                <p className="video-placeholder-title">Verqio Product Walkthrough</p>
                <p className="video-placeholder-sub">Video walkthrough player will connect here.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
